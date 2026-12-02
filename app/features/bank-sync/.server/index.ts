import { PlaidClient } from "plaid";

import { BankSync } from "./bank-sync";
import { plaidBaseUrl, readPlaidConfig, type PlaidConfig } from "./config";
import { InMemoryBankSyncStore, type BankSyncStore } from "./store";

export { BankItemNotFoundError, type SyncResult } from "./bank-sync";

export function createPlaidClient(
  config: PlaidConfig,
  fetchImpl?: typeof fetch,
): PlaidClient {
  return new PlaidClient({
    environment: plaidBaseUrl(config.environment),
    clientId: config.clientId,
    secret: config.secret,
    timeoutInSeconds: 30,
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  });
}

// Keep one instance per server process. Storing it on globalThis keeps the
// in-memory data when the dev server reloads this module.
const globalForBankSync = globalThis as typeof globalThis & {
  __teamBudgetBankSync?: { store: BankSyncStore; bankSync: BankSync | null };
};

/**
 * Returns the bank sync service, or null when Plaid keys are not set.
 *
 * TODO(Firebase): replace InMemoryBankSyncStore with a Firestore store once
 * the Firestore setup is merged. In-memory data is lost when the server restarts.
 */
export function getBankSync(): BankSync | null {
  if (!globalForBankSync.__teamBudgetBankSync) {
    const config = readPlaidConfig();
    const store = new InMemoryBankSyncStore();
    globalForBankSync.__teamBudgetBankSync = {
      store,
      bankSync: config
        ? new BankSync({ plaid: createPlaidClient(config), store, config })
        : null,
    };
  }
  return globalForBankSync.__teamBudgetBankSync.bankSync;
}

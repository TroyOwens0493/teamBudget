import type { Plaid } from "plaid";

import { BankSync } from "../bank-sync";
import type { PlaidConfig } from "../config";
import { createPlaidClient } from "../index";
import { InMemoryBankSyncStore } from "../store";

export interface RecordedRequest {
  path: string;
  body: Record<string, unknown>;
}

type Handler = (body: Record<string, unknown>) => FakeResponse | Promise<FakeResponse>;

export interface FakeResponse {
  status?: number;
  body: unknown;
}

/**
 * A stand-in for the Plaid API. It answers the Plaid SDK's fetch calls, so
 * tests run the real SDK code without network access.
 */
export class FakePlaidApi {
  readonly requests: RecordedRequest[] = [];
  private readonly handlers = new Map<string, Handler[]>();
  private readonly lastHandlers = new Map<string, Handler>();

  /**
   * Answers the next call to `path` with `handler`. Queue several for several
   * calls. When the queue is empty, the last handler used answers again.
   */
  on(path: string, handler: Handler | FakeResponse): this {
    const queue = this.handlers.get(path) ?? [];
    queue.push(typeof handler === "function" ? handler : () => handler);
    this.handlers.set(path, queue);
    return this;
  }

  requestsTo(path: string): Record<string, unknown>[] {
    return this.requests.filter((r) => r.path === path).map((r) => r.body);
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const text =
      typeof init?.body === "string"
        ? init.body
        : input instanceof Request
          ? await input.text()
          : "{}";
    const body = JSON.parse(text || "{}") as Record<string, unknown>;
    this.requests.push({ path: url.pathname, body });

    const handler =
      this.handlers.get(url.pathname)?.shift() ?? this.lastHandlers.get(url.pathname);
    if (!handler) {
      return Response.json(
        plaidErrorBody("INVALID_REQUEST", `No fake handler for ${url.pathname}`),
        { status: 400 },
      );
    }
    this.lastHandlers.set(url.pathname, handler);
    const response = await handler(body);
    return Response.json(response.body, { status: response.status ?? 200 });
  };
}

export function plaidErrorBody(
  errorCode: string,
  message = errorCode,
  displayMessage: string | null = null,
): Plaid.PlaidError {
  return {
    error_type: "ITEM_ERROR",
    error_code: errorCode,
    error_message: message,
    display_message: displayMessage,
    request_id: "req_test",
  };
}

export function plaidError(
  errorCode: string,
  displayMessage: string | null = null,
): FakeResponse {
  return { status: 400, body: plaidErrorBody(errorCode, errorCode, displayMessage) };
}

export function makePlaidTransaction(
  overrides: Partial<Plaid.Transaction> & { transaction_id: string },
): Plaid.Transaction {
  return {
    account_id: "acc_checking",
    account_owner: null,
    amount: 12.5,
    authorized_date: null,
    authorized_datetime: null,
    date: "2026-11-20",
    datetime: null,
    iso_currency_code: "USD",
    location: {
      address: null,
      city: null,
      region: null,
      postal_code: null,
      country: null,
      lat: null,
      lon: null,
      store_number: null,
    },
    merchant_name: "Corner Cafe",
    name: "CORNER CAFE #12",
    payment_channel: "in store",
    payment_meta: {
      by_order_of: null,
      payee: null,
      payer: null,
      payment_method: null,
      payment_processor: null,
      ppd_id: null,
      reason: null,
      reference_number: null,
    },
    pending: false,
    pending_transaction_id: null,
    personal_finance_category: {
      primary: "FOOD_AND_DRINK",
      detailed: "FOOD_AND_DRINK_COFFEE",
    },
    transaction_code: null,
    unofficial_currency_code: null,
    ...overrides,
  };
}

export function makePlaidAccount(
  overrides: Partial<Plaid.AccountBase> = {},
): Plaid.AccountBase {
  return {
    account_id: "acc_checking",
    balances: {
      available: 100,
      current: 110.25,
      limit: null,
      iso_currency_code: "USD",
      unofficial_currency_code: null,
    },
    mask: "0000",
    name: "Plaid Checking",
    official_name: null,
    type: "depository",
    subtype: "checking",
    ...overrides,
  };
}

export function syncPage(
  page: Partial<Plaid.TransactionsSyncResponse> & { next_cursor: string },
): FakeResponse {
  const body: Plaid.TransactionsSyncResponse = {
    transactions_update_status: "HISTORICAL_UPDATE_COMPLETE",
    accounts: [makePlaidAccount()],
    added: [],
    modified: [],
    removed: [],
    has_more: false,
    request_id: "req_test",
    ...page,
  };
  return { body };
}

export const TEST_CONFIG: PlaidConfig = {
  clientId: "test-client-id",
  secret: "test-secret",
  environment: "sandbox",
  webhookUrl: null,
  countryCodes: ["US"],
  clientName: "Team Budget",
};

export function createTestBankSync(
  options: { config?: Partial<PlaidConfig>; now?: () => Date } = {},
) {
  const api = new FakePlaidApi();
  const store = new InMemoryBankSyncStore();
  const config = { ...TEST_CONFIG, ...options.config };
  const logger = { warn: () => undefined, error: () => undefined };
  const bankSync = new BankSync({
    plaid: createPlaidClient(config, api.fetch),
    store,
    config,
    now: options.now,
    logger,
  });
  return { api, store, bankSync };
}

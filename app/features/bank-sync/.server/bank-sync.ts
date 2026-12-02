import type { Plaid, PlaidClient } from "plaid";

import type { BankConnection, BankConnectionStatus, BankTransaction } from "../types";
import type { PlaidConfig } from "./config";
import {
  describeErrorForLog,
  getPlaidErrorDetails,
  needsReconnect,
} from "./errors";
import { toBankAccount, toBankTransaction } from "./mapping";
import type { BankSyncStore, StoredBankItem } from "./store";
import { verifyPlaidWebhook } from "./webhook-verification";

/** Thrown when a user asks for a bank connection they do not own. */
export class BankItemNotFoundError extends Error {
  constructor() {
    super("Bank connection not found.");
    this.name = "BankItemNotFoundError";
  }
}

export interface SyncResult {
  status: BankConnectionStatus;
  added: number;
  modified: number;
  removed: number;
}

export interface BankSyncLogger {
  warn(message: string): void;
  error(message: string): void;
}

export interface BankSyncOptions {
  plaid: PlaidClient;
  store: BankSyncStore;
  config: PlaidConfig;
  now?: () => Date;
  logger?: BankSyncLogger;
}

const SYNC_PAGE_SIZE = 500;
/** How many times to restart a sync when Plaid's data changes mid-sync. */
const MAX_SYNC_ATTEMPTS = 3;
/** How much history to ask for when a user connects a bank. */
const DAYS_OF_HISTORY = 90;

const RECONNECT_MESSAGE = "Your bank needs you to sign in again.";
const PENDING_EXPIRATION_MESSAGE =
  "Your bank connection expires soon. Reconnect to keep syncing.";
const SYNC_ERROR_MESSAGE =
  "We could not sync this bank. We'll try again later.";

interface PlaidWebhook {
  webhook_type: string;
  webhook_code: string;
  item_id: string | null;
  error_code: string | null;
}

function parseWebhook(payload: unknown): PlaidWebhook | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (
    typeof record.webhook_type !== "string" ||
    typeof record.webhook_code !== "string"
  ) {
    return null;
  }
  const error = record.error;
  const errorCode =
    typeof error === "object" &&
    error !== null &&
    typeof (error as Record<string, unknown>).error_code === "string"
      ? ((error as Record<string, unknown>).error_code as string)
      : null;
  return {
    webhook_type: record.webhook_type,
    webhook_code: record.webhook_code,
    item_id: typeof record.item_id === "string" ? record.item_id : null,
    error_code: errorCode,
  };
}

/**
 * Connects bank accounts with Plaid and keeps their transactions up to date.
 *
 * Access tokens stay on the server. Methods that take a userId check that the
 * user owns the bank connection before they use it.
 */
export class BankSync {
  private readonly plaid: PlaidClient;
  private readonly store: BankSyncStore;
  private readonly config: PlaidConfig;
  private readonly now: () => Date;
  private readonly logger: BankSyncLogger;
  /** One queue per item, so two syncs of the same item never run at once. */
  private readonly syncQueues = new Map<string, Promise<SyncResult>>();
  private readonly verificationKeys = new Map<string, Plaid.JwkPublicKey>();

  constructor({ plaid, store, config, now, logger }: BankSyncOptions) {
    this.plaid = plaid;
    this.store = store;
    this.config = config;
    this.now = now ?? (() => new Date());
    this.logger = logger ?? console;
  }

  get environment(): PlaidConfig["environment"] {
    return this.config.environment;
  }

  /** True when Plaid sends webhooks, so the app does not need to poll. */
  get usesWebhooks(): boolean {
    return this.config.webhookUrl !== null;
  }

  /**
   * Creates a Plaid Link token. Pass an itemId to open Link in update mode,
   * which lets the user sign in to a bank again.
   */
  async createLinkToken(userId: string, itemId?: string): Promise<string> {
    const request: Plaid.LinkTokenCreateRequest = {
      client_name: this.config.clientName,
      language: "en",
      country_codes: this.config.countryCodes,
      user: { client_user_id: userId },
    };
    if (this.config.webhookUrl) {
      request.webhook = this.config.webhookUrl;
    }

    if (itemId) {
      const item = await this.getOwnedItem(userId, itemId);
      request.access_token = item.accessToken;
    } else {
      request.products = ["transactions"];
      request.transactions = { days_requested: DAYS_OF_HISTORY };
    }

    const response = await this.plaid.link.createToken(request);
    return response.link_token;
  }

  /** Exchanges the public token from Plaid Link and saves the new connection. */
  async connect(
    userId: string,
    publicToken: string,
    institutionName: string | null,
  ): Promise<string> {
    const response = await this.plaid.item.exchangePublicToken({
      public_token: publicToken,
    });

    await this.store.saveItem({
      itemId: response.item_id,
      userId,
      accessToken: response.access_token,
      institutionName: institutionName?.trim() || "Bank",
      status: "healthy",
      statusMessage: null,
      cursor: null,
      lastSyncedAt: null,
      createdAt: this.now().toISOString(),
    });

    await this.syncItem(response.item_id);
    return response.item_id;
  }

  /** Call after the user finishes Plaid Link in update mode. */
  async markReconnected(userId: string, itemId: string): Promise<SyncResult> {
    await this.getOwnedItem(userId, itemId);
    await this.store.updateItem(itemId, {
      status: "healthy",
      statusMessage: null,
    });
    return this.syncItem(itemId);
  }

  /** Removes the connection at Plaid and deletes its stored data. */
  async disconnect(userId: string, itemId: string): Promise<void> {
    const item = await this.getOwnedItem(userId, itemId);
    try {
      await this.plaid.item.remove({ access_token: item.accessToken });
    } catch (error) {
      // Delete the local data anyway. The user asked for it to be gone.
      this.logger.warn(
        `Could not remove item ${itemId} at Plaid: ${describeErrorForLog(error)}`,
      );
    }
    await this.store.deleteItem(itemId);
  }

  /**
   * Sandbox only: makes the bank ask for a new login, so the reconnect flow
   * can be tested and demonstrated.
   */
  async simulateLoginExpired(userId: string, itemId: string): Promise<SyncResult> {
    if (this.config.environment !== "sandbox") {
      throw new Error("Simulating an expired login only works in the Plaid sandbox.");
    }
    const item = await this.getOwnedItem(userId, itemId);
    await this.plaid.sandbox.resetItemLogin({ access_token: item.accessToken });
    return this.syncItem(itemId);
  }

  async syncUser(userId: string): Promise<SyncResult[]> {
    const items = await this.store.listItems(userId);
    return Promise.all(items.map((item) => this.syncItem(item.itemId)));
  }

  /**
   * Syncs items that have not synced in `maxAgeMs`. Use it when Plaid webhooks
   * are not set up (for example on localhost), so data still updates.
   */
  async syncStaleItems(userId: string, maxAgeMs: number): Promise<void> {
    const cutoff = this.now().getTime() - maxAgeMs;
    const items = await this.store.listItems(userId);
    await Promise.all(
      items
        .filter(
          (item) =>
            item.status !== "needs_reconnect" &&
            !this.syncQueues.has(item.itemId) &&
            (item.lastSyncedAt === null ||
              Date.parse(item.lastSyncedAt) < cutoff),
        )
        .map((item) => this.syncItem(item.itemId)),
    );
  }

  /** Gets new, changed, and removed transactions from Plaid for one item. */
  syncItem(itemId: string): Promise<SyncResult> {
    const previous = this.syncQueues.get(itemId);
    const next = (previous ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.runSync(itemId));
    this.syncQueues.set(itemId, next);
    const clear = () => {
      if (this.syncQueues.get(itemId) === next) {
        this.syncQueues.delete(itemId);
      }
    };
    next.then(clear, clear);
    return next;
  }

  async listConnections(userId: string): Promise<BankConnection[]> {
    const items = await this.store.listItems(userId);
    return Promise.all(
      items.map(async (item) => ({
        itemId: item.itemId,
        institutionName: item.institutionName,
        status: item.status,
        statusMessage: item.statusMessage,
        lastSyncedAt: item.lastSyncedAt,
        accounts: await this.store.listAccounts(item.itemId),
      })),
    );
  }

  listTransactions(userId: string, limit = 100): Promise<BankTransaction[]> {
    return this.store.listTransactions(userId, limit);
  }

  /** Checks the Plaid-Verification header of a webhook request. */
  verifyWebhook(body: string, signedJwt: string | null): Promise<boolean> {
    return verifyPlaidWebhook({
      body,
      signedJwt,
      getVerificationKey: (keyId) => this.getVerificationKey(keyId),
      nowMs: this.now().getTime(),
    });
  }

  /** Acts on a verified Plaid webhook. Unknown webhooks are ignored. */
  async handleWebhook(payload: unknown): Promise<void> {
    const webhook = parseWebhook(payload);
    if (!webhook?.item_id) {
      return;
    }
    const item = await this.store.getItem(webhook.item_id);
    if (!item) {
      return;
    }

    const { webhook_type: type, webhook_code: code } = webhook;
    if (type === "TRANSACTIONS" && code === "SYNC_UPDATES_AVAILABLE") {
      await this.syncItem(item.itemId);
    } else if (type === "ITEM" && code === "ERROR") {
      if (webhook.error_code && needsReconnect(webhook.error_code)) {
        await this.store.updateItem(item.itemId, {
          status: "needs_reconnect",
          statusMessage: RECONNECT_MESSAGE,
        });
      }
    } else if (
      type === "ITEM" &&
      (code === "PENDING_EXPIRATION" || code === "PENDING_DISCONNECT")
    ) {
      await this.store.updateItem(item.itemId, {
        status: "needs_reconnect",
        statusMessage: PENDING_EXPIRATION_MESSAGE,
      });
    } else if (type === "ITEM" && code === "LOGIN_REPAIRED") {
      await this.store.updateItem(item.itemId, {
        status: "healthy",
        statusMessage: null,
      });
      await this.syncItem(item.itemId);
    } else if (
      type === "ITEM" &&
      (code === "USER_PERMISSION_REVOKED" || code === "USER_ACCOUNT_REVOKED")
    ) {
      // The user withdrew access at the bank or at Plaid. Delete their data.
      await this.store.deleteItem(item.itemId);
    }
  }

  private async getOwnedItem(
    userId: string,
    itemId: string,
  ): Promise<StoredBankItem> {
    const item = await this.store.getItem(itemId);
    if (!item || item.userId !== userId) {
      throw new BankItemNotFoundError();
    }
    return item;
  }

  private async getVerificationKey(keyId: string): Promise<Plaid.JwkPublicKey> {
    const cached = this.verificationKeys.get(keyId);
    if (cached && cached.expired_at === null) {
      return cached;
    }
    const response = await this.plaid.webhook.getVerificationKey({
      key_id: keyId,
    });
    this.verificationKeys.set(keyId, response.key);
    return response.key;
  }

  private async runSync(itemId: string): Promise<SyncResult> {
    const item = await this.store.getItem(itemId);
    if (!item) {
      throw new BankItemNotFoundError();
    }

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.fetchAndApplyUpdates(item);
      } catch (error) {
        const details = getPlaidErrorDetails(error);

        // Plaid's data changed while we paged through it. Plaid says to
        // restart from the first cursor of this update.
        if (
          details?.code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" &&
          attempt < MAX_SYNC_ATTEMPTS
        ) {
          continue;
        }

        if (details && needsReconnect(details.code)) {
          await this.store.updateItem(itemId, {
            status: "needs_reconnect",
            statusMessage: RECONNECT_MESSAGE,
          });
          return { status: "needs_reconnect", added: 0, modified: 0, removed: 0 };
        }

        this.logger.error(
          `Sync failed for item ${itemId}: ${describeErrorForLog(error)}`,
        );
        await this.store.updateItem(itemId, {
          status: "error",
          statusMessage: details?.displayMessage ?? SYNC_ERROR_MESSAGE,
        });
        return { status: "error", added: 0, modified: 0, removed: 0 };
      }
    }
  }

  private async fetchAndApplyUpdates(item: StoredBankItem): Promise<SyncResult> {
    let cursor = item.cursor ?? undefined;
    let accounts: Plaid.AccountBase[] = [];
    const added: Plaid.Transaction[] = [];
    const modified: Plaid.Transaction[] = [];
    const removedIds: string[] = [];

    let hasMore = true;
    while (hasMore) {
      const page = await this.plaid.transactions.sync({
        access_token: item.accessToken,
        cursor,
        count: SYNC_PAGE_SIZE,
      });
      added.push(...page.added);
      modified.push(...page.modified);
      removedIds.push(...page.removed.map((removed) => removed.transaction_id));
      accounts = page.accounts;
      cursor = page.next_cursor;
      hasMore = page.has_more;
    }

    // Save the whole update at once, only after every page has arrived.
    await this.store.applySync(item.itemId, {
      accounts: accounts.map((account) => toBankAccount(account, item.itemId)),
      added: added.map((transaction) => toBankTransaction(transaction, item.itemId)),
      modified: modified.map((transaction) =>
        toBankTransaction(transaction, item.itemId),
      ),
      removedIds,
      nextCursor: cursor || null,
      syncedAt: this.now().toISOString(),
    });

    // Clear an earlier sync error. Keep "needs_reconnect": a bank can still
    // sync for a while after it warns that the login will expire.
    if (item.status === "error") {
      await this.store.updateItem(item.itemId, {
        status: "healthy",
        statusMessage: null,
      });
    }

    return {
      status: "healthy",
      added: added.length,
      modified: modified.length,
      removed: removedIds.length,
    };
  }
}

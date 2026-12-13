import type {
  BankAccount,
  BankConnectionStatus,
  BankTransaction,
} from "../types";

/** A bank connection as the server stores it. Never send this to the browser. */
export interface StoredBankItem {
  itemId: string;
  userId: string;
  /** The Plaid access token. It is a secret, like a password to the bank data. */
  accessToken: string;
  institutionName: string;
  status: BankConnectionStatus;
  statusMessage: string | null;
  /** The /transactions/sync cursor after the last complete sync. */
  cursor: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

export type BankItemUpdate = Partial<
  Pick<StoredBankItem, "status" | "statusMessage" | "lastSyncedAt">
>;

/** One complete /transactions/sync update, applied all at once. */
export interface SyncBatch {
  previousCursor: string | null;
  accounts: BankAccount[];
  added: BankTransaction[];
  modified: BankTransaction[];
  removedIds: string[];
  /** Null when Plaid has no transactions ready yet. */
  nextCursor: string | null;
  syncedAt: string;
}

/**
 * Storage for bank connections and transactions.
 *
 * Bank sync code only talks to this interface. The in-memory version below is
 * for local development and tests. When Firebase is ready, add a Firestore
 * version that implements the same interface and swap it in
 * `getBankSync()`. `BankSync` never runs two writes for the same item at
 * once, but `applySync` must still save the batch and cursor atomically, and
 * must not recreate an item that was deleted. Store access tokens only where the server can read
 * them. Firestore security rules must block every client read of them.
 */
export interface BankSyncStore {
  saveItem(item: StoredBankItem): Promise<void>;
  getItem(itemId: string): Promise<StoredBankItem | null>;
  listItems(userId: string): Promise<StoredBankItem[]>;
  updateItem(itemId: string, update: BankItemUpdate): Promise<void>;
  /** Deletes the item with its accounts and transactions. */
  deleteItem(itemId: string): Promise<void>;
  /** Deletes one account and its transactions, and keeps the rest of the item. */
  deleteAccount(itemId: string, accountId: string): Promise<void>;
  /** Saves a sync batch and its cursor together, so a failure cannot save only part of it. */
  applySync(itemId: string, batch: SyncBatch): Promise<void>;
  listAccounts(itemId: string): Promise<BankAccount[]>;
  /** Lists a user's transactions, newest first. */
  listTransactions(userId: string, limit: number): Promise<BankTransaction[]>;
}

export class InMemoryBankSyncStore implements BankSyncStore {
  private readonly deletedItemIds = new Set<string>();
  private readonly items = new Map<string, StoredBankItem>();
  private readonly accounts = new Map<string, Map<string, BankAccount>>();
  private readonly transactions = new Map<string, Map<string, BankTransaction>>();

  async saveItem(item: StoredBankItem): Promise<void> {
    if (this.deletedItemIds.has(item.itemId)) {
      throw new Error(`Bank item ${item.itemId} was deleted and cannot be recreated.`);
    }
    this.items.set(item.itemId, { ...item });
  }

  async getItem(itemId: string): Promise<StoredBankItem | null> {
    const item = this.items.get(itemId);
    return item ? { ...item } : null;
  }

  async listItems(userId: string): Promise<StoredBankItem[]> {
    return [...this.items.values()]
      .filter((item) => item.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((item) => ({ ...item }));
  }

  async updateItem(itemId: string, update: BankItemUpdate): Promise<void> {
    const item = this.items.get(itemId);
    if (!item) {
      throw new Error(`Bank item ${itemId} does not exist.`);
    }
    this.items.set(itemId, { ...item, ...update });
  }

  async deleteItem(itemId: string): Promise<void> {
    this.deletedItemIds.add(itemId);
    this.items.delete(itemId);
    this.accounts.delete(itemId);
    this.transactions.delete(itemId);
  }

  async deleteAccount(itemId: string, accountId: string): Promise<void> {
    this.accounts.get(itemId)?.delete(accountId);
    const transactions = this.transactions.get(itemId);
    for (const [id, transaction] of transactions ?? []) {
      if (transaction.accountId === accountId) {
        transactions?.delete(id);
      }
    }
  }

  async applySync(itemId: string, batch: SyncBatch): Promise<void> {
    const item = this.items.get(itemId);
    if (!item) {
      throw new Error(`Bank item ${itemId} does not exist.`);
    }
    if (item.cursor !== batch.previousCursor) {
      throw new Error(`Bank item ${itemId} changed concurrently.`);
    }

    const accounts = this.accounts.get(itemId) ?? new Map<string, BankAccount>();
    for (const account of batch.accounts) {
      accounts.set(account.id, { ...account });
    }
    this.accounts.set(itemId, accounts);

    const transactions =
      this.transactions.get(itemId) ?? new Map<string, BankTransaction>();
    for (const transaction of [...batch.added, ...batch.modified]) {
      transactions.set(transaction.id, { ...transaction });
    }
    for (const id of batch.removedIds) {
      transactions.delete(id);
    }
    this.transactions.set(itemId, transactions);

    this.items.set(itemId, {
      ...item,
      cursor: batch.nextCursor,
      lastSyncedAt: batch.syncedAt,
    });
  }

  async listAccounts(itemId: string): Promise<BankAccount[]> {
    return [...(this.accounts.get(itemId)?.values() ?? [])].map((account) => ({
      ...account,
    }));
  }

  async listTransactions(
    userId: string,
    limit: number,
  ): Promise<BankTransaction[]> {
    const itemIds = [...this.items.values()]
      .filter((item) => item.userId === userId)
      .map((item) => item.itemId);

    return itemIds
      .flatMap((itemId) => [...(this.transactions.get(itemId)?.values() ?? [])])
      .sort(
        (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
      )
      .slice(0, limit)
      .map((transaction) => ({ ...transaction }));
  }
}

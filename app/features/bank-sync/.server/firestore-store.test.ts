import { describe, expect, it } from "vitest";

import type { StoredBankItem, SyncBatch } from "./store";
import { FirestoreBankSyncStore } from "./firestore-store";

class FakeSnapshot {
  constructor(
    readonly exists: boolean,
    readonly id: string,
    readonly dataValue: unknown = undefined,
  ) {}

  data() {
    return this.dataValue;
  }

  get ref() {
    return undefined;
  }
}

class FakeRef {
  constructor(
    readonly db: FakeFirestore,
    readonly collectionName: string,
    readonly id: string,
    readonly parentPath = "",
  ) {}

  get key() {
    return `${this.parentPath}/${this.collectionName}/${this.id}`;
  }

  async get() {
    const value = this.db.data.get(this.key);
    return new FakeSnapshot(value !== undefined, this.id, value);
  }

  collection(subName: string) {
    return new FakeCollection(this.db, subName, this.key);
  }
}

class FakeQuery {
  constructor(
    readonly db: FakeFirestore,
    readonly collectionName: string,
    readonly parentPath: string,
    readonly field: string,
    readonly operator: string,
    readonly value: unknown,
  ) {}

  async get() {
    const prefix = `${this.parentPath}/${this.collectionName}/`;
    const docs = [...this.db.data.entries()]
      .filter(([key, data]) => key.startsWith(prefix) && (data as Record<string, unknown>)?.[this.field] === this.value)
      .map(([key, data]) => new FakeSnapshot(true, key.split("/").at(-1) ?? "", data));
    return { docs, empty: docs.length === 0 };
  }
}

class FakeCollection {
  constructor(
    readonly db: FakeFirestore,
    readonly name: string,
    readonly parentPath = "",
  ) {}

  doc(id: string) {
    return new FakeRef(this.db, this.name, id, this.parentPath);
  }

  where(field: string, operator: string, value: unknown) {
    return new FakeQuery(this.db, this.name, this.parentPath, field, operator, value);
  }

  async get() {
    const prefix = `${this.parentPath}/${this.name}/`;
    const docs = [...this.db.data.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, data]) => new FakeSnapshot(true, key.split("/").at(-1) ?? "", data));
    return { docs, empty: docs.length === 0 };
  }
}

class FakeFirestore {
  readonly data = new Map<string, unknown>();

  collection(name: string) {
    return new FakeCollection(this, name);
  }

  async recursiveDelete(ref: FakeRef) {
    const prefix = ref.key;
    for (const key of [...this.data.keys()]) {
      if (key === prefix || key.startsWith(`${prefix}/`)) {
        this.data.delete(key);
      }
    }
  }

  async runTransaction<T>(callback: (transaction: FakeTransaction) => Promise<T>): Promise<T> {
    const transaction = new FakeTransaction(this);
    return callback(transaction);
  }

  batch() {
    return new FakeBatch(this);
  }
}

class FakeTransaction {
  readonly pendingSets = new Map<string, unknown>();
  readonly pendingDeletes = new Set<string>();

  constructor(private readonly db: FakeFirestore) {}

  async get(refOrQuery: FakeRef | FakeQuery) {
    if (refOrQuery instanceof FakeQuery) {
      return refOrQuery.get();
    }
    const value = this.db.data.get(refOrQuery.key);
    return new FakeSnapshot(value !== undefined, refOrQuery.id, value);
  }

  set(ref: FakeRef, value: unknown) {
    this.pendingSets.set(ref.key, value);
  }

  update(ref: FakeRef, value: unknown) {
    const existing = (this.db.data.get(ref.key) ?? {}) as Record<string, unknown>;
    this.pendingSets.set(ref.key, { ...existing, ...(value as Record<string, unknown>) });
  }

  delete(ref: FakeRef) {
    this.pendingDeletes.add(ref.key);
  }

  async commit() {
    for (const key of this.pendingDeletes) this.db.data.delete(key);
    for (const [key, value] of this.pendingSets) this.db.data.set(key, value);
  }
}

class FakeBatch {
  readonly deletes = new Set<string>();

  constructor(private readonly db: FakeFirestore) {}

  delete(ref: FakeRef) {
    this.deletes.add(ref.key);
    return this;
  }

  async commit() {
    for (const key of this.deletes) this.db.data.delete(key);
  }
}

class FakeStoreFirestore {
  readonly fake = new FakeFirestore();

  collection(name: string) {
    return this.fake.collection(name);
  }

  recursiveDelete(ref: FakeRef) {
    return this.fake.recursiveDelete(ref);
  }

  async runTransaction<T>(callback: (transaction: FakeTransaction) => Promise<T>): Promise<T> {
    const transaction = new FakeTransaction(this.fake);
    const result = await callback(transaction);
    await transaction.commit();
    return result;
  }
}

function item(itemId = "item_1", userId = "user_1"): StoredBankItem {
  return {
    itemId,
    userId,
    accessToken: "access-sandbox-secret",
    institutionName: "Sandbox Bank",
    status: "healthy",
    statusMessage: null,
    cursor: null,
    lastSyncedAt: null,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

describe("FirestoreBankSyncStore", () => {
  it("separates access tokens from public bank item documents", async () => {
    const db = new FakeStoreFirestore();
    const store = new FirestoreBankSyncStore(db as never);

    await store.saveItem(item());

    const itemDocument = db.fake.data.get("/bankItems/item_1") as Record<string, unknown>;
    const secretDocument = db.fake.data.get("/bankItemSecrets/item_1") as Record<string, unknown>;

    expect(itemDocument).not.toHaveProperty("accessToken");
    expect(secretDocument.accessToken).toBe("access-sandbox-secret");
  });

  it("isolates listed items and transaction data by Firebase UID", async () => {
    const db = new FakeStoreFirestore();
    const store = new FirestoreBankSyncStore(db as never);

    await store.saveItem(item("item_1", "user_1"));
    await store.saveItem(item("item_2", "user_2"));

    await expect(store.listItems("user_1").then((items) => items.map((entry) => entry.itemId))).resolves.toEqual(["item_1"]);
    await expect(store.listItems("user_2").then((items) => items.map((entry) => entry.itemId))).resolves.toEqual(["item_2"]);
  });

  it("deduplicates transaction documents and rejects stale cursors", async () => {
    const db = new FakeStoreFirestore();
    const store = new FirestoreBankSyncStore(db as never);
    await store.saveItem(item());

    const first: SyncBatch = {
      previousCursor: null,
      accounts: [],
      added: [{
        id: "tx_1",
        itemId: "item_1",
        accountId: "acc_1",
        date: "2026-12-01",
        name: "Sandbox Purchase",
        merchantName: null,
        amountCents: 1250,
        currency: "USD",
        pending: false,
        category: null,
        categoryDetailed: null,
      }],
      modified: [],
      removedIds: [],
      nextCursor: "cursor_1",
      syncedAt: "2026-12-01T01:00:00Z",
    };

    await store.applySync("item_1", first);
    await expect(store.applySync("item_1", {
      ...first,
      nextCursor: "cursor_2",
    })).rejects.toThrow(/changed concurrently/);

    await expect(store.listTransactions("user_1", 10)).resolves.toEqual([
      expect.objectContaining({ id: "tx_1", amountCents: 1250 }),
    ]);
  });

  it("adds a tombstone and removes credentials and item data on disconnect", async () => {
    const db = new FakeStoreFirestore();
    const store = new FirestoreBankSyncStore(db as never);
    await store.saveItem(item());

    await store.deleteItem("item_1");

    expect(db.fake.data.has("/bankItemSecrets/item_1")).toBe(false);
    expect(db.fake.data.has("/bankItems/item_1")).toBe(false);
    expect(db.fake.data.has("/bankDeletedItems/item_1")).toBe(true);
    await expect(store.saveItem(item())).rejects.toThrow(/deleted/);
  });
});

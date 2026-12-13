import { describe, expect, it } from "vitest";

import type { BankTransaction } from "../types";
import { InMemoryBankSyncStore, type StoredBankItem } from "./store";

function item(itemId: string, userId: string): StoredBankItem {
  return {
    itemId,
    userId,
    accessToken: `access-${itemId}`,
    institutionName: "Bank",
    status: "healthy",
    statusMessage: null,
    cursor: null,
    lastSyncedAt: null,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

function transaction(id: string, itemId: string, date: string): BankTransaction {
  return {
    id,
    itemId,
    accountId: "acc",
    date,
    name: id,
    merchantName: null,
    amountCents: 100,
    currency: "USD",
    pending: false,
    category: null,
    categoryDetailed: null,
  };
}

describe("InMemoryBankSyncStore", () => {
  it("lists one user's transactions newest first, up to the limit", async () => {
    const store = new InMemoryBankSyncStore();
    await store.saveItem(item("item_a", "user_1"));
    await store.saveItem(item("item_b", "user_1"));
    await store.saveItem(item("item_c", "user_2"));
    const batch = { previousCursor: null, accounts: [], added: [], modified: [], removedIds: [], nextCursor: "c", syncedAt: "now" };
    await store.applySync("item_a", { ...batch, added: [transaction("old", "item_a", "2026-10-01")] });
    await store.applySync("item_b", { ...batch, added: [transaction("new", "item_b", "2026-11-30")] });
    await store.applySync("item_c", { ...batch, added: [transaction("other", "item_c", "2026-12-01")] });

    const all = await store.listTransactions("user_1", 10);
    expect(all.map((t) => t.id)).toEqual(["new", "old"]);
    const limited = await store.listTransactions("user_1", 1);
    expect(limited.map((t) => t.id)).toEqual(["new"]);
  });

  it("returns copies, so callers cannot change stored data by accident", async () => {
    const store = new InMemoryBankSyncStore();
    await store.saveItem(item("item_a", "user_1"));
    const copy = await store.getItem("item_a");
    if (!copy) throw new Error("missing item");
    copy.status = "error";
    expect((await store.getItem("item_a"))?.status).toBe("healthy");
  });

  it("fails loudly when asked to update an item that does not exist", async () => {
    const store = new InMemoryBankSyncStore();
    await expect(store.updateItem("missing", { status: "error" })).rejects.toThrow();
    await expect(
      store.applySync("missing", {
        previousCursor: null,
        accounts: [],
        added: [],
        modified: [],
        removedIds: [],
        nextCursor: null,
        syncedAt: "now",
      }),
    ).rejects.toThrow();
  });

  it("rejects stale sync batches and disconnected item recreation", async () => {
    const store = new InMemoryBankSyncStore();
    await store.saveItem(item("item_a", "user_1"));

    await store.applySync("item_a", {
      previousCursor: null,
      accounts: [],
      added: [],
      modified: [],
      removedIds: [],
      nextCursor: "cursor_1",
      syncedAt: "now",
    });

    await expect(
      store.applySync("item_a", {
        previousCursor: null,
        accounts: [],
        added: [],
        modified: [],
        removedIds: [],
        nextCursor: "cursor_2",
        syncedAt: "later",
      }),
    ).rejects.toThrow(/changed concurrently/);

    await store.deleteItem("item_a");
    await expect(store.saveItem(item("item_a", "user_1"))).rejects.toThrow(/deleted/);
  });

  it("deduplicates repeated transactions by Plaid transaction ID", async () => {
    const store = new InMemoryBankSyncStore();
    await store.saveItem(item("item_a", "user_1"));
    const tx = transaction("tx_1", "item_a", "2026-12-01");

    await store.applySync("item_a", {
      previousCursor: null,
      accounts: [],
      added: [tx],
      modified: [],
      removedIds: [],
      nextCursor: "cursor_1",
      syncedAt: "now",
    });
    await store.applySync("item_a", {
      previousCursor: "cursor_1",
      accounts: [],
      added: [],
      modified: [{ ...tx, amountCents: 250 }],
      removedIds: [],
      nextCursor: "cursor_2",
      syncedAt: "later",
    });

    await expect(store.listTransactions("user_1", 10)).resolves.toEqual([
      expect.objectContaining({ id: "tx_1", amountCents: 250 }),
    ]);
  });
});

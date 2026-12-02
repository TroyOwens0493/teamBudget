import { describe, expect, it, vi } from "vitest";

import { BankItemNotFoundError } from "./bank-sync";
import {
  createTestBankSync,
  makePlaidAccount,
  makePlaidTransaction,
  plaidError,
  syncPage,
} from "./testing/fake-plaid";

const USER = "user_1";
const OTHER_USER = "user_2";
const ITEM = "item_1";

/** Connects a sandbox bank with one transaction and returns the test objects. */
async function connectedBank() {
  const setup = createTestBankSync();
  setup.api
    .on("/item/public_token/exchange", {
      body: { access_token: "access-sandbox-1", item_id: ITEM, request_id: "r" },
    })
    .on(
      "/transactions/sync",
      syncPage({
        added: [makePlaidTransaction({ transaction_id: "tx_1" })],
        next_cursor: "cursor_1",
      }),
    );
  await setup.bankSync.connect(USER, "public-sandbox-1", "First Platypus Bank");
  return setup;
}

describe("BankSync.createLinkToken", () => {
  it("asks for transactions when connecting a new bank", async () => {
    const { api, bankSync } = createTestBankSync({
      config: { webhookUrl: "https://example.com/api/plaid/webhook" },
    });
    api.on("/link/token/create", {
      body: { link_token: "link-sandbox-1", expiration: "x", request_id: "r" },
    });

    await expect(bankSync.createLinkToken(USER)).resolves.toBe("link-sandbox-1");

    const [request] = api.requestsTo("/link/token/create");
    expect(request).toMatchObject({
      client_name: "Team Budget",
      country_codes: ["US"],
      language: "en",
      products: ["transactions"],
      user: { client_user_id: USER },
      webhook: "https://example.com/api/plaid/webhook",
    });
    expect(request).not.toHaveProperty("access_token");
  });

  it("uses update mode with the item's access token to reconnect", async () => {
    const { api, bankSync } = await connectedBank();
    api.on("/link/token/create", {
      body: { link_token: "link-update", expiration: "x", request_id: "r" },
    });

    await bankSync.createLinkToken(USER, ITEM);

    const [request] = api.requestsTo("/link/token/create");
    expect(request.access_token).toBe("access-sandbox-1");
    expect(request).not.toHaveProperty("products");
  });

  it("refuses to reconnect another user's bank", async () => {
    const { bankSync } = await connectedBank();
    await expect(bankSync.createLinkToken(OTHER_USER, ITEM)).rejects.toBeInstanceOf(
      BankItemNotFoundError,
    );
  });
});

describe("BankSync.connect", () => {
  it("saves the connection and its first transactions", async () => {
    const { bankSync, store } = await connectedBank();

    const [connection] = await bankSync.listConnections(USER);
    expect(connection).toMatchObject({
      itemId: ITEM,
      institutionName: "First Platypus Bank",
      status: "healthy",
      lastSyncedAt: expect.any(String),
    });
    expect(connection.accounts).toHaveLength(1);
    expect(connection.accounts[0]).toMatchObject({
      currentBalanceCents: 11025,
      mask: "0000",
    });

    const transactions = await bankSync.listTransactions(USER);
    expect(transactions).toEqual([
      expect.objectContaining({ id: "tx_1", amountCents: 1250, category: "FOOD_AND_DRINK" }),
    ]);
    expect((await store.getItem(ITEM))?.cursor).toBe("cursor_1");
  });

  it("never returns the access token to callers that render pages", async () => {
    const { bankSync } = await connectedBank();
    const connections = await bankSync.listConnections(USER);
    expect(JSON.stringify(connections)).not.toContain("access-sandbox");
  });

  it("keeps each user's banks separate", async () => {
    const { bankSync } = await connectedBank();
    await expect(bankSync.listConnections(OTHER_USER)).resolves.toEqual([]);
    await expect(bankSync.listTransactions(OTHER_USER)).resolves.toEqual([]);
  });
});

describe("BankSync.syncItem", () => {
  it("follows pages and applies added, modified, and removed transactions", async () => {
    const { api, bankSync, store } = await connectedBank();
    api
      .on(
        "/transactions/sync",
        syncPage({
          added: [makePlaidTransaction({ transaction_id: "tx_2", amount: -2500 })],
          has_more: true,
          next_cursor: "cursor_2",
        }),
      )
      .on(
        "/transactions/sync",
        syncPage({
          modified: [makePlaidTransaction({ transaction_id: "tx_1", amount: 13 })],
          removed: [{ transaction_id: "tx_gone", account_id: "acc_checking" }],
          next_cursor: "cursor_3",
        }),
      );

    const result = await bankSync.syncItem(ITEM);

    expect(result).toEqual({ status: "healthy", added: 1, modified: 1, removed: 1 });
    const cursors = api.requestsTo("/transactions/sync").map((body) => body.cursor);
    expect(cursors).toEqual([undefined, "cursor_1", "cursor_2"]);
    expect((await store.getItem(ITEM))?.cursor).toBe("cursor_3");

    const amounts = Object.fromEntries(
      (await bankSync.listTransactions(USER)).map((t) => [t.id, t.amountCents]),
    );
    expect(amounts).toEqual({ tx_1: 1300, tx_2: -250000 });
  });

  it("removes a pending transaction when Plaid replaces it with the posted one", async () => {
    const { api, bankSync } = await connectedBank();
    api.on(
      "/transactions/sync",
      syncPage({
        added: [
          makePlaidTransaction({
            transaction_id: "tx_posted",
            pending_transaction_id: "tx_1",
          }),
        ],
        removed: [{ transaction_id: "tx_1", account_id: "acc_checking" }],
        next_cursor: "cursor_2",
      }),
    );

    await bankSync.syncItem(ITEM);

    const ids = (await bankSync.listTransactions(USER)).map((t) => t.id);
    expect(ids).toEqual(["tx_posted"]);
  });

  it("restarts from the first cursor when Plaid's data changes mid-sync", async () => {
    const { api, bankSync, store } = await connectedBank();
    api
      .on(
        "/transactions/sync",
        syncPage({
          added: [makePlaidTransaction({ transaction_id: "tx_partial" })],
          has_more: true,
          next_cursor: "cursor_2",
        }),
      )
      .on("/transactions/sync", plaidError("TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION"))
      .on(
        "/transactions/sync",
        syncPage({
          added: [makePlaidTransaction({ transaction_id: "tx_final" })],
          next_cursor: "cursor_final",
        }),
      );

    const result = await bankSync.syncItem(ITEM);

    expect(result.status).toBe("healthy");
    const cursors = api.requestsTo("/transactions/sync").map((body) => body.cursor);
    // Connect, then page 1, the failed page 2, and the restart from cursor_1.
    expect(cursors).toEqual([undefined, "cursor_1", "cursor_2", "cursor_1"]);
    const ids = (await bankSync.listTransactions(USER)).map((t) => t.id).sort();
    // The partial page was thrown away, so tx_partial was never saved.
    expect(ids).toEqual(["tx_1", "tx_final"]);
    expect((await store.getItem(ITEM))?.cursor).toBe("cursor_final");
  });

  it("does not save a cursor before Plaid has transactions ready", async () => {
    const { api, bankSync, store } = createTestBankSync();
    api
      .on("/item/public_token/exchange", {
        body: { access_token: "access-1", item_id: ITEM, request_id: "r" },
      })
      .on("/transactions/sync", syncPage({ next_cursor: "", accounts: [] }));

    await bankSync.connect(USER, "public-1", null);

    const item = await store.getItem(ITEM);
    expect(item?.cursor).toBeNull();
    expect(item?.institutionName).toBe("Bank");
  });

  it("marks the bank as needing reconnection when the login expires", async () => {
    const { api, bankSync } = await connectedBank();
    api.on("/transactions/sync", plaidError("ITEM_LOGIN_REQUIRED"));

    const result = await bankSync.syncItem(ITEM);

    expect(result.status).toBe("needs_reconnect");
    const [connection] = await bankSync.listConnections(USER);
    expect(connection.status).toBe("needs_reconnect");
    expect(connection.statusMessage).toMatch(/sign in again/);
  });

  it("records other Plaid errors and clears them after the next good sync", async () => {
    const { api, bankSync } = await connectedBank();
    api
      .on("/transactions/sync", plaidError("INSTITUTION_DOWN", "The bank is down."))
      .on("/transactions/sync", syncPage({ next_cursor: "cursor_2" }));

    await expect(bankSync.syncItem(ITEM)).resolves.toMatchObject({ status: "error" });
    let [connection] = await bankSync.listConnections(USER);
    expect(connection).toMatchObject({ status: "error", statusMessage: "The bank is down." });

    await bankSync.syncItem(ITEM);
    [connection] = await bankSync.listConnections(USER);
    expect(connection).toMatchObject({ status: "healthy", statusMessage: null });
  });

  it("runs syncs of the same bank one at a time", async () => {
    const { api, bankSync } = await connectedBank();
    let running = 0;
    let maxRunning = 0;
    const slowPage = async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running -= 1;
      return syncPage({ next_cursor: "cursor_n" });
    };
    api.on("/transactions/sync", slowPage);

    await Promise.all([bankSync.syncItem(ITEM), bankSync.syncItem(ITEM)]);

    expect(maxRunning).toBe(1);
  });
});

describe("reconnecting and disconnecting", () => {
  it("returns to healthy after the user reconnects", async () => {
    const { api, bankSync } = await connectedBank();
    api.on("/transactions/sync", plaidError("ITEM_LOGIN_REQUIRED"));
    await bankSync.syncItem(ITEM);

    api.on("/transactions/sync", syncPage({ next_cursor: "cursor_2" }));
    const result = await bankSync.markReconnected(USER, ITEM);

    expect(result.status).toBe("healthy");
    const [connection] = await bankSync.listConnections(USER);
    expect(connection.status).toBe("healthy");
  });

  it("simulates an expired login in the sandbox", async () => {
    const { api, bankSync } = await connectedBank();
    api
      .on("/sandbox/item/reset_login", { body: { reset_login: true, request_id: "r" } })
      .on("/transactions/sync", plaidError("ITEM_LOGIN_REQUIRED"));

    const result = await bankSync.simulateLoginExpired(USER, ITEM);

    expect(result.status).toBe("needs_reconnect");
    expect(api.requestsTo("/sandbox/item/reset_login")).toEqual([
      { access_token: "access-sandbox-1" },
    ]);
  });

  it("will not simulate an expired login in production", async () => {
    const { bankSync } = createTestBankSync({ config: { environment: "production" } });
    await expect(bankSync.simulateLoginExpired(USER, ITEM)).rejects.toThrow(/sandbox/);
  });

  it("deletes local data even if Plaid cannot remove the item", async () => {
    const { api, bankSync } = await connectedBank();
    api.on("/item/remove", plaidError("INTERNAL_SERVER_ERROR"));

    await bankSync.disconnect(USER, ITEM);

    expect(api.requestsTo("/item/remove")).toHaveLength(1);
    await expect(bankSync.listConnections(USER)).resolves.toEqual([]);
    await expect(bankSync.listTransactions(USER)).resolves.toEqual([]);
  });

  it("waits for a running sync before deleting, so the sync cannot write data back", async () => {
    const { api, bankSync } = await connectedBank();
    let finishSync: () => void = () => undefined;
    api.on("/transactions/sync", async () => {
      await new Promise<void>((resolve) => {
        finishSync = resolve;
      });
      return syncPage({
        added: [makePlaidTransaction({ transaction_id: "tx_late" })],
        next_cursor: "cursor_2",
      });
    });
    api.on("/item/remove", { body: { request_id: "r" } });

    const sync = bankSync.syncItem(ITEM);
    await vi.waitFor(() => expect(api.requestsTo("/transactions/sync")).toHaveLength(2));
    const disconnect = bankSync.disconnect(USER, ITEM);
    finishSync();

    await expect(sync).resolves.toMatchObject({ status: "healthy" });
    await disconnect;
    await expect(bankSync.listConnections(USER)).resolves.toEqual([]);
    await expect(bankSync.listTransactions(USER)).resolves.toEqual([]);
  });

  it("refuses to disconnect another user's bank", async () => {
    const { bankSync } = await connectedBank();
    await expect(bankSync.disconnect(OTHER_USER, ITEM)).rejects.toBeInstanceOf(
      BankItemNotFoundError,
    );
    await expect(bankSync.listConnections(USER)).resolves.toHaveLength(1);
  });
});

describe("BankSync.syncStaleItems", () => {
  it("syncs only banks that have not synced recently", async () => {
    let now = new Date("2026-12-01T12:00:00Z");
    const setup = createTestBankSync({ now: () => now });
    setup.api
      .on("/item/public_token/exchange", {
        body: { access_token: "access-1", item_id: ITEM, request_id: "r" },
      })
      .on("/transactions/sync", syncPage({ next_cursor: "cursor_1" }));
    await setup.bankSync.connect(USER, "public-1", "Bank");
    const syncCount = () => setup.api.requestsTo("/transactions/sync").length;

    await setup.bankSync.syncStaleItems(USER, 60_000);
    expect(syncCount()).toBe(1);

    now = new Date("2026-12-01T12:02:00Z");
    await setup.bankSync.syncStaleItems(USER, 60_000);
    expect(syncCount()).toBe(2);
  });
});

describe("BankSync.handleWebhook", () => {
  it("syncs when Plaid says new transactions are available", async () => {
    const { api, bankSync } = await connectedBank();
    api.on(
      "/transactions/sync",
      syncPage({
        added: [makePlaidTransaction({ transaction_id: "tx_new" })],
        next_cursor: "cursor_2",
      }),
    );

    await bankSync.handleWebhook({
      webhook_type: "TRANSACTIONS",
      webhook_code: "SYNC_UPDATES_AVAILABLE",
      item_id: ITEM,
    });

    const ids = (await bankSync.listTransactions(USER)).map((t) => t.id).sort();
    expect(ids).toEqual(["tx_1", "tx_new"]);
  });

  it("asks the user to reconnect after an ITEM_LOGIN_REQUIRED error", async () => {
    const { bankSync } = await connectedBank();
    await bankSync.handleWebhook({
      webhook_type: "ITEM",
      webhook_code: "ERROR",
      item_id: ITEM,
      error: { error_code: "ITEM_LOGIN_REQUIRED" },
    });
    const [connection] = await bankSync.listConnections(USER);
    expect(connection.status).toBe("needs_reconnect");
  });

  it("warns before the bank connection expires", async () => {
    const { bankSync } = await connectedBank();
    await bankSync.handleWebhook({
      webhook_type: "ITEM",
      webhook_code: "PENDING_EXPIRATION",
      item_id: ITEM,
    });
    const [connection] = await bankSync.listConnections(USER);
    expect(connection).toMatchObject({
      status: "needs_reconnect",
      statusMessage: expect.stringMatching(/expires soon/),
    });
  });

  it("removes the item at Plaid and deletes its data when the user revokes access", async () => {
    const { api, bankSync } = await connectedBank();
    api.on("/item/remove", { body: { request_id: "r" } });

    await bankSync.handleWebhook({
      webhook_type: "ITEM",
      webhook_code: "USER_PERMISSION_REVOKED",
      item_id: ITEM,
    });

    // Removing the item at Plaid stops billing and webhooks for it.
    expect(api.requestsTo("/item/remove")).toEqual([{ access_token: "access-sandbox-1" }]);
    await expect(bankSync.listConnections(USER)).resolves.toEqual([]);
    await expect(bankSync.listTransactions(USER)).resolves.toEqual([]);
  });

  it("deletes only the revoked account when the user revokes one account", async () => {
    const { api, bankSync } = createTestBankSync();
    api
      .on("/item/public_token/exchange", {
        body: { access_token: "access-1", item_id: ITEM, request_id: "r" },
      })
      .on(
        "/transactions/sync",
        syncPage({
          accounts: [
            makePlaidAccount(),
            makePlaidAccount({ account_id: "acc_savings", name: "Plaid Saving" }),
          ],
          added: [
            makePlaidTransaction({ transaction_id: "tx_checking" }),
            makePlaidTransaction({ transaction_id: "tx_savings", account_id: "acc_savings" }),
          ],
          next_cursor: "cursor_1",
        }),
      );
    await bankSync.connect(USER, "public-1", "Bank");

    await bankSync.handleWebhook({
      webhook_type: "ITEM",
      webhook_code: "USER_ACCOUNT_REVOKED",
      item_id: ITEM,
      account_id: "acc_savings",
    });

    const [connection] = await bankSync.listConnections(USER);
    expect(connection.accounts.map((a) => a.id)).toEqual(["acc_checking"]);
    const ids = (await bankSync.listTransactions(USER)).map((t) => t.id);
    expect(ids).toEqual(["tx_checking"]);
    expect(api.requestsTo("/item/remove")).toEqual([]);
  });

  it("applies a status webhook after a running sync, so the sync cannot undo it", async () => {
    const { api, bankSync } = await connectedBank();
    // Put the bank in the error state first.
    api.on("/transactions/sync", plaidError("INSTITUTION_DOWN"));
    await bankSync.syncItem(ITEM);

    let finishSync: () => void = () => undefined;
    api.on("/transactions/sync", async () => {
      await new Promise<void>((resolve) => {
        finishSync = resolve;
      });
      return syncPage({ next_cursor: "cursor_2" });
    });
    const sync = bankSync.syncItem(ITEM);
    await vi.waitFor(() => expect(api.requestsTo("/transactions/sync")).toHaveLength(3));

    const webhook = bankSync.handleWebhook({
      webhook_type: "ITEM",
      webhook_code: "ERROR",
      item_id: ITEM,
      error: { error_code: "ITEM_LOGIN_REQUIRED" },
    });
    finishSync();
    await Promise.all([sync, webhook]);

    const [connection] = await bankSync.listConnections(USER);
    expect(connection.status).toBe("needs_reconnect");
  });

  it("ignores webhooks for unknown items and malformed payloads", async () => {
    const { api, bankSync } = await connectedBank();
    const before = api.requests.length;

    await bankSync.handleWebhook({
      webhook_type: "TRANSACTIONS",
      webhook_code: "SYNC_UPDATES_AVAILABLE",
      item_id: "item_unknown",
    });
    await bankSync.handleWebhook("not an object");
    await bankSync.handleWebhook({ webhook_code: 5 });

    expect(api.requests.length).toBe(before);
  });
});

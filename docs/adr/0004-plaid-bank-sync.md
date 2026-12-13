# 0004. Use Plaid `/transactions/sync` with webhooks for bank sync

- Status: Accepted
- Date: 2026-12-01
- Owner: Troy

## Context

Users should not have to type in transactions. The plan asks for a connection
to a sandbox bank account with Plaid, real-time sync with the bank, and
handling of bank logins that expire.

## Decision

- Use **Plaid Link** in the browser to connect a bank and **`/transactions/sync`**
  on the server to get added, changed, and removed transactions with a cursor.
- **Access tokens never leave the server.** Only server code (`.server`
  folders) reads them. The browser gets a summary without the token.
- **Real time:** Plaid calls `POST /api/plaid/webhook` with
  `SYNC_UPDATES_AVAILABLE` when there is new data. The server checks the
  webhook's signature (an ES256 JWT with a hash of the body), then syncs. The
  bank page reloads its data every 15 seconds while it is visible. When
  Firestore is ready, a Firestore listener can replace that timer.
  Without a webhook URL (for example on localhost), the server syncs a bank when
  someone views the page and the last sync is over a minute old.
- **Expired logins:** sync errors such as `ITEM_LOGIN_REQUIRED`, and the
  `PENDING_EXPIRATION` webhook, mark the connection "needs reconnect". The page
  then opens Plaid Link in update mode. In the sandbox, a button simulates an
  expired login, for testing and for the demo.
- Each sync pages through all updates and saves them, with the new cursor, in
  one step. If Plaid reports `TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION`, the
  sync restarts from the first cursor, as Plaid's docs say to.
- Storage uses the `BankSyncStore` interface. Production uses `FirestoreBankSyncStore`; tests retain `InMemoryBankSyncStore` for isolation.
- Use the Plaid Node SDK v51 (the new SDK, not `plaid/legacy`).

## Consequences

- Plaid only offers webhooks to a public https URL, so real-time updates need
  the deployed site (or a tunnel such as ngrok for local testing).
- Amounts are stored as integer cents, with Plaid's sign (positive = money
  spent), so budget totals add up exactly.
- Bank data persists across server restarts through server-only Firestore storage and access-token secrets.

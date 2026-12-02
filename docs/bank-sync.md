# Bank sync (Plaid)

Bank sync connects a user's bank with [Plaid](https://plaid.com) and keeps
their transactions up to date. The page is at `/bank`. The decision record is
[ADR 0004](adr/0004-plaid-bank-sync.md).

## Run it locally

1. Create a free Plaid account at <https://dashboard.plaid.com/signup>.
2. Open **Developers → Keys** and copy the `client_id` and the **Sandbox** secret.
3. Copy `.env.example` to `.env` and fill in `PLAID_CLIENT_ID` and `PLAID_SECRET`.
   Keep `PLAID_ENV=sandbox`.
4. Run `npm run dev` and open <http://localhost:5173/bank>.
5. Click **Connect a bank**. In Plaid Link, pick any bank (for example
   "First Platypus Bank") and sign in with:
   - Username: `user_good`
   - Password: `pass_good`

The sandbox has fake banks and fake transactions. No real account is used.
Without keys, the page says that bank sync is not set up, and the rest of the
app works as usual.

### Test an expired login

On a connected bank in the sandbox, click **Simulate expired login**. The bank
changes to "needs reconnect" and shows **Reconnect**. Click it and sign in
again with `user_good` / `pass_good`.

### Test webhooks locally

Plaid only sends webhooks to a public https URL. To try them on your machine,
run a tunnel such as `ngrok http 5173`, then set
`PLAID_WEBHOOK_URL=https://<your-tunnel>/api/plaid/webhook` and restart the
dev server. Then connect a new bank. A bank connected before you set the URL
keeps sending webhooks to its old URL, or to none.

## How it works

```mermaid
sequenceDiagram
    participant U as Browser (/bank)
    participant S as Team Budget server
    participant P as Plaid
    U->>S: POST /api/plaid/link-token
    S->>P: /link/token/create
    P-->>S: link_token
    S-->>U: linkToken
    U->>P: Plaid Link (user signs in to the bank)
    P-->>U: public_token
    U->>S: POST /bank (intent=connect, publicToken)
    S->>P: /item/public_token/exchange
    P-->>S: access_token (stays on the server)
    S->>P: /transactions/sync
    S-->>U: Page data (no access token)
    P->>S: POST /api/plaid/webhook (SYNC_UPDATES_AVAILABLE)
    S->>P: /transactions/sync with the saved cursor
    U->>S: Reloads page data every 15 s while visible
```

### Files

| File | What it does |
| --- | --- |
| `app/features/bank-sync/types.ts` | Types that are safe to send to the browser: `BankConnection`, `BankAccount`, `BankTransaction`. |
| `app/features/bank-sync/money.ts` | Cents conversion and currency formatting. |
| `app/features/bank-sync/.server/bank-sync.ts` | The `BankSync` service: Link tokens, connect, sync, reconnect, disconnect, webhooks. |
| `app/features/bank-sync/.server/store.ts` | The `BankSyncStore` interface and the in-memory store. |
| `app/features/bank-sync/.server/webhook-verification.ts` | Checks Plaid's webhook signature. |
| `app/features/bank-sync/.server/config.ts` | Reads the `PLAID_*` environment variables. |
| `app/features/bank-sync/components/` | The connect button, connection card, and transaction list. |
| `app/routes/bank.tsx` | The `/bank` page and its actions. |
| `app/routes/api.plaid.link-token.ts` | Creates Plaid Link tokens. |
| `app/routes/api.plaid.webhook.ts` | Receives Plaid webhooks. |
| `app/.server/current-user.ts` | A temporary user ID until Firebase Auth is ready. |

Code in a `.server` folder never goes to the browser. React Router stops the
build if browser code imports it.

## Transaction data for the budget and charts

`BankTransaction.amountCents` is an integer number of cents. It keeps Plaid's
sign: **positive is money spent, negative is money received.** `category` is
Plaid's primary category, such as `FOOD_AND_DRINK` or `INCOME`. Use
`formatCents()` from `money.ts` to show amounts.

To compare spending with the budget, group transactions by month (`date` is
`YYYY-MM-DD`) and match Plaid categories to the user's budget categories. That
mapping needs the budget category model (Teammate 2).

## Work that waits for Firebase

These parts use temporary code until the Firebase work is merged:

1. **User ID.** `requireUserId()` in `app/.server/current-user.ts` gives each
   browser an anonymous ID in a signed cookie. Replace its body with the signed-in
   Firebase user's UID. Callers do not change.
2. **Storage.** `InMemoryBankSyncStore` loses data on restart. Add a
   `FirestoreBankSyncStore` that implements `BankSyncStore` and return it from
   `getBankSync()` in `app/features/bank-sync/.server/index.ts`. Suggested layout:
   - `bankItems/{itemId}`: `userId`, `institutionName`, `status`,
     `statusMessage`, `cursor`, `lastSyncedAt`, `createdAt`. **Put the access
     token in a separate collection, for example `bankItemSecrets/{itemId}`,
     that security rules close to every client.** Only the server (Admin SDK)
     reads it.
   - `bankItems/{itemId}/accounts/{accountId}`
   - `bankItems/{itemId}/transactions/{transactionId}`
   - `applySync()` must write the batch and the cursor in one Firestore batch
     write, so a failure cannot save the cursor without the data.
3. **Shared budgets.** When budgets are shared, decide whether a partner can
   see the owner's bank transactions. Right now only the user who connected the
   bank can see them.
4. **Real-time updates.** With Firestore, the page can listen to the
   transactions collection instead of reloading every 15 seconds.

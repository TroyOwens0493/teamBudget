# Server API

React Router serves the pages. These are the server endpoints outside the
normal page loaders.

All bank endpoints identify the user with the session cookie. They return 503
when Plaid keys are not set.

## `POST /api/plaid/link-token`

Creates a token for Plaid Link.

Request body (JSON):

| Field | Type | Notes |
| --- | --- | --- |
| `itemId` | string, optional | Reconnect this bank (Plaid Link update mode). Leave it out to connect a new bank. |

Responses:

| Status | Body |
| --- | --- |
| 200 | `{ "linkToken": "link-sandbox-…" }` |
| 400 | `{ "error": "The request body must be JSON." }` |
| 404 | `{ "error": "Bank connection not found." }` — the item is not the user's. |
| 502 | `{ "error": "…" }` — Plaid returned an error. |
| 503 | `{ "error": "Bank sync is not set up on this server." }` |

## `POST /api/plaid/webhook`

Receives [Plaid webhooks](https://plaid.com/docs/api/webhooks/). Only Plaid
calls it. The `Plaid-Verification` header must hold a valid signature.

| Status | Meaning |
| --- | --- |
| 200 | Accepted. The work (for example a sync) continues after the response. |
| 400 | The body is not JSON. |
| 401 | The signature is missing or does not match. |
| 503 | Bank sync is not set up. |

Webhooks the app acts on:

| Type | Code | Action |
| --- | --- | --- |
| `TRANSACTIONS` | `SYNC_UPDATES_AVAILABLE` | Sync the bank. |
| `ITEM` | `ERROR` with `ITEM_LOGIN_REQUIRED` | Mark "needs reconnect". |
| `ITEM` | `PENDING_EXPIRATION`, `PENDING_DISCONNECT` | Mark "needs reconnect" with an "expires soon" message. |
| `ITEM` | `LOGIN_REPAIRED` | Mark healthy and sync. |
| `ITEM` | `USER_PERMISSION_REVOKED` | Remove the item at Plaid and delete the bank's data. |
| `ITEM` | `USER_ACCOUNT_REVOKED` | Delete that one account and its transactions. |

## `POST /bank` (page action)

The `/bank` page's form actions. Send form data with an `intent` field.

| `intent` | Other fields | Does |
| --- | --- | --- |
| `connect` | `publicToken`, `institutionName` | Exchanges the token from Plaid Link and runs the first sync. |
| `reconnected` | `itemId` | Marks the bank healthy after update mode and syncs. |
| `sync` | — | Syncs all of the user's banks. |
| `disconnect` | `itemId` | Removes the bank at Plaid and deletes its data. |
| `simulate-expired-login` | `itemId` | Sandbox only. Forces an expired login. |

Returns `{ "ok": true }`, or `{ "ok": false, "error": "…" }` with status 400,
404, 502, or 503.

## `GET /healthz`

Returns `{ "status": "ok", "version": "<commit SHA or dev>" }`. The host's health
check and the deploy workflow use it.

## Sessions

All browser state-changing Bank Sync endpoints require a valid HttpOnly Firebase `__session` cookie and matching CSRF protection. Signed Plaid webhooks do not require browser sessions or CSRF.

Session endpoints:

- `GET /api/auth/csrf` returns a CSRF token and sets the `team_budget_csrf` cookie.
- `POST /api/auth/session` exchanges a verified Firebase ID token for an HttpOnly session cookie.
- `POST /api/auth/logout` verifies/revokes the current Firebase session and clears `__session`.

# Team Budget

Team Budget is a React Router v7 + TypeScript web application for authenticated monthly budgeting with Firebase and optional Plaid bank synchronization.

The app keeps the existing Firebase-authenticated budgeting experience and adds:
- optional bank connection and transaction sync (Plaid)
- installable PWA support
- CI/CD, Docker, and deployment automation

## Core features

### Budgeting and account flows
- Firebase email/password authentication (register, login, reset password, logout)
- Protected routes and authenticated header/navigation
- Monthly budget planning with:
  - income entry
  - category create/edit/delete
  - assigned and remaining totals
  - month-to-month navigation with custom MonthPicker
  - unsaved-change protection when switching months
- Firestore-backed persistence for budget data
- Dashboard and budget analytics panels (allocation and trend views)

### Bank sync (optional)
- Plaid Link connection and reconnection flows
- Connected bank account cards and transaction list
- Manual sync controls
- Plaid webhook verification
- Sandbox simulation controls for reconnect testing

When Plaid is not configured, budgeting still works and bank sync shows an unconfigured state.

### PWA
- Web app manifest and installable metadata
- Service worker registration in production builds
- Offline fallback page
- Cache policy that avoids caching private API or personalized page data

## Local setup

Prerequisites:
- Node.js 24+
- npm

Install:

```bash
npm ci
cp .env.example .env
```

Start development server:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Required environment variables

See [.env.example](.env.example) for placeholders.

### Firebase client (required for auth + budget data)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

### Build-time Firebase client variables (required for Docker/browser builds)
- `VITE_FIREBASE_API_KEY`

### Firebase Admin (required for server-side bank endpoint auth)
Use one of these:
- `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`
- `FIREBASE_SERVICE_ACCOUNT_JSON`

### Plaid (optional)
- `PLAID_CLIENT_ID`
- `PLAID_SECRET`
- `PLAID_ENV` (`sandbox` or `production`)
- `PLAID_COUNTRY_CODES` (optional, defaults to `US`)
- `PLAID_WEBHOOK_URL` (optional but recommended for deployed environments)
- `APP_ORIGIN` (public HTTPS origin used for CSRF validation)

## Firebase and security notes

- Firebase client SDK is initialized in browser-only code.
- Firestore rules remain deny-by-default and are validated with emulator tests.
- Server-side bank endpoints do not trust user IDs from client form data.
- Server verifies Firebase identity tokens before allowing bank API access.
- Plaid secrets and access tokens remain server-side.

## Plaid sandbox setup

For local testing, use Plaid sandbox keys and `PLAID_ENV=sandbox`.

Typical sandbox credentials in Plaid Link:
- username: `user_good`
- password: `pass_good`

Do not connect real financial accounts in local/dev test runs.

## Testing and verification

Run the full suite:

```bash
npm test
npm run test:money
npm run rules:test
npm run typecheck
npm run build
```

E2E (Playwright):

```bash
npx playwright install chromium
npm run test:e2e
```

## PWA behavior

- Static assets and public install files are cached.
- API responses, route data payloads, and personalized pages are never cached.
- Logout clears runtime caches and registered user-data cleanup hooks.

See [docs/pwa.md](docs/pwa.md).

## CI/CD and deployment

- CI workflow runs typecheck, unit/component tests, Playwright, and Docker build.
- Deploy workflow publishes Docker image and can trigger host deploy hook.
- Health endpoint: `/healthz` returns status and build version.

See [docs/deployment.md](docs/deployment.md).

## Documentation index

- [Testing](docs/testing.md)
- [Bank sync](docs/bank-sync.md)
- [Server API](docs/api.md)
- [PWA](docs/pwa.md)
- [Deployment](docs/deployment.md)
- [ADRs](docs/adr/README.md)
- [Firestore architecture](docs/firestore-architecture.md)
- [Firestore services](docs/firestore-services.md)

## Current limitations

- Bank Sync is restricted to Plaid Sandbox and is not intended for real financial accounts.
- Owner transfer and group deletion are not implemented; owners cannot leave a group without another owner.
- Plaid webhooks are optional and require a public HTTPS URL.
- Bearer ID-token fallback is limited to development/E2E use and is not enabled for production.
- The current dependency audit reports seven moderate Firebase Admin transitive `uuid` vulnerabilities; upgrading Firebase Admin is a potential breaking major change.
- Four credential-dependent Playwright Plaid Sandbox tests are skipped unless Plaid and E2E Firebase credentials are configured.

## Shared budgeting implementation status

Shared budgeting is implemented for group creation, invitations, accept/decline/revoke flows, member role management, shared monthly budgets, category management, and revision conflict detection. Owner transfer and group deletion are not implemented yet.

### Shared budgets
- Create shared budget groups from the protected `/shared` route.
- Invite registered users by email to an editor or viewer role.
- Accept or decline invitations and revoke pending outgoing invitations.
- View group members, update editor/viewer roles, and remove or leave permitted memberships.
- Share the existing monthly income, category, MonthPicker, allocation, and utilization budgeting experience.
- Shared saves use a monthly budget revision to detect concurrent edit conflicts and avoid silent overwrites.

Shared invitations do not expose a public user email directory. An invitation is readable and accepted only by the matching authenticated email address or by the owner/inviter according to the rules.

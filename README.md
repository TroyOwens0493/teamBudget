# Team Budget

Team Budget is a responsive monthly budgeting application built with React Router v7, TypeScript, Vite, Firebase Authentication, and Cloud Firestore.

The app supports authenticated monthly budget planning with Firestore-backed persistence and secure, rules-tested data access.

## Current functionality

- Firebase email/password authentication:
  - Registration
  - Login
  - Logout
  - Password reset
- Protected application routes with unauthenticated redirects.
- Authenticated monthly budgeting workflow:
  - Set monthly income
  - Create, edit, and delete budget categories
  - See assigned and remaining balance calculations
  - Save and reopen month budgets
- Firestore-backed persistence using shared service modules (no localStorage persistence for core budget data).
- Authenticated header with responsive navigation and account actions.
- Account dashboard route for signed-in user context.

## UI and analytics experience

The budget interface includes visual budget insights inspired by teammate UI exploration:

- Month navigation controls
- Allocation-focused summary cards
- Category allocation breakdown with percentages
- Multi-month utilization trend view based on saved budget months

These visualizations are connected to the existing authenticated Firestore data flow.

## Local development

Use Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Verification commands

```bash
npm run test
npm run test:money
npm run rules:test
npm run typecheck
npm run build
npm start
```

## Firebase setup (Spark plan)

This project uses the Firebase JavaScript client SDK for Authentication and Cloud Firestore on the free Spark plan.

### 1) Configure local environment variables

1. Copy `.env.example` to `.env.local`.
2. Fill in the Firebase Web App values from the Firebase Console.

Required keys:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

`.env.local` is gitignored to keep credentials out of source control.

### 2) Firebase client module

Firebase is initialized in `app/lib/firebase.client.ts`.

- Reuses an existing Firebase app instance when available.
- Prevents duplicate initialization.
- Exposes `auth` and `db` from a single reusable function.
- Guards against server-side execution for SSR safety.

### 3) Use in browser code only

```ts
import { getFirebaseClientServices } from "~/lib/firebase.client";

const { auth, db } = getFirebaseClientServices();
```

Do not call this from server-only code.

## Architecture references

- Firestore architecture and security: `docs/firestore-architecture.md`
- Firestore services and teammate handoff notes: `docs/firestore-services.md`
- Firestore security rules: `firestore.rules`

## Security and rules validation

Security rules are deny-by-default and validated with the emulator harness.

```bash
npm run rules:test
```

This command uses:

- `firebase.emulators.phase3.json`
- demo project ID `demo-team-budget-security`
- isolated rules test harness in `tools/firestore-rules-tests/`

## Notes on unfinished or future work

The following are planned and not yet complete in this branch:

- Bank synchronization workflows
- Shared budgeting collaboration workflows
- Invitation acceptance and member-management flows
- Full accessibility and Lighthouse audit pass for release certification

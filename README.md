# Team Budget

Team Budget is a web app for monthly zero-based budgeting. Users enter their planned income, create their own categories, and assign every dollar to a category. The final project is due December 15, 2026.

## Project requirements

- Let users enter the total income they expect for a month.
- Let users create their own budget categories and set an amount for each category.
- Show the difference between planned income and the total assigned to categories. A positive balance means there is money left to assign. A negative balance means the plan is over budget. The budget is balanced when the difference is zero.
- Save each monthly budget so users can open it again.

## Technical plan

- Use React Router v7 in Framework Mode for the frontend and backend. The starter includes TypeScript, Vite, Tailwind CSS, and server-side rendering.
- Use Firebase for budget storage. Cloud Firestore is the starting choice. The team can consider a relational option if the data model calls for it.

The first version focuses on planning a monthly budget. Bank transaction imports and recurring bill calculations by payday are ideas for later. Offline PWA support and WebSockets were discussed as optional course features. The team still needs to confirm the course rubric and divide the work.

## Local development

Use Node.js 24 and npm. Install dependencies and start the development server.

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The starter displays the default React Router welcome page and runs without Firebase credentials.

To check types, build the app, and run the production build locally, use these commands.

```bash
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

- It reuses an existing Firebase app instance when available.
- It prevents duplicate initialization.
- It exposes `auth` and `db` from a single reusable function.
- It guards against server-side execution so it is safe with React Router SSR.

### 3) Use in browser code only

Use the Firebase client module from client-side code paths (for example, in React effects, event handlers, or browser-only modules):

```ts
import { getFirebaseClientServices } from "~/lib/firebase.client";

const { auth, db } = getFirebaseClientServices();
```

Do not call this from server-only code.

## Authentication architecture (Phase 2)

Authentication is implemented with Firebase Authentication and client-side route guards for UX.

- `app/auth/AuthProvider.tsx`
	- Initializes Firebase Auth in the browser only.
	- Sets local persistence for session continuity across refreshes.
	- Subscribes to `onAuthStateChanged` and cleans up listener on unmount.
	- Exposes `register`, `login`, `logout`, and `resetPassword` methods through context.
- `app/lib/auth.client.ts`
	- Encapsulates Firebase auth operations.
	- Updates user display name after registration via `updateProfile`.
- `app/components/auth/RouteGuards.tsx`
	- `ProtectedRouteGate` redirects unauthenticated users to `/login`.
	- `PublicOnlyRouteGate` redirects authenticated users away from `/login`, `/register`, and `/forgot-password`.
	- Both gates use an initialization loading state to prevent protected-content flashes before auth resolves.

### Using AuthProvider and useAuth

`AuthProvider` is mounted in `app/root.tsx`, so route modules can call `useAuth()` directly.

Example:

```tsx
import { useAuth } from "~/auth/AuthProvider";

export default function Example() {
	const { user, login, logout, register, resetPassword, initializing } = useAuth();

	if (initializing) {
		return <p>Loading...</p>;
	}

	return <p>{user ? "Signed in" : "Signed out"}</p>;
}
```

## Authentication routes

- `/login`
- `/register`
- `/forgot-password`
- `/dashboard` (temporary protected route)

## Manual authentication test checklist

1. Registration
	 - Open `/register`.
	 - Validate required fields and password rules.
	 - Submit valid values.
	 - Confirm account creation and redirect away from public auth pages.

2. Login
	 - Open `/login`.
	 - Test invalid credentials and verify friendly error output.
	 - Submit valid credentials and confirm redirect to `/dashboard`.

3. Logout
	 - From `/dashboard`, click **Log out**.
	 - Confirm redirect to `/login` and no protected dashboard content is shown.

4. Password reset
	 - Open `/forgot-password`.
	 - Submit an email.
	 - Confirm generic response message: "If an account exists for that email, a password reset link has been sent."

5. Protected route behavior
	 - While logged out, navigate directly to `/dashboard`; verify redirect to `/login`.
	 - While logged in, navigate to `/login` or `/register`; verify redirect to `/dashboard`.
	 - Refresh on `/dashboard`; verify auth state persists and content does not flash while auth initializes.

## Firestore architecture and security (Phase 3)

Phase 3 adds typed Firestore models, typed reference helpers, idempotent user profile initialization, and version-controlled Firestore security rules.

- Architecture document: `docs/firestore-architecture.md`
- Firestore rules file: `firestore.rules`

### Profile initialization behavior

- Each authenticated user maps to `users/{uid}` where `uid` is the Firebase Auth UID.
- Newly registered users get a Firestore user profile during registration flow.
- Existing authenticated users from before Phase 3 get a profile created on next auth-state initialization if one does not already exist.
- Profile creation is idempotent and does not overwrite existing profile data on each login.

### Local rules testing guidance

Before deploying rules, validate them with the Firebase Emulator Suite.

Recommended checks are documented in the security rules testing matrix inside `docs/firestore-architecture.md`.

Rules are intentionally conservative in this phase:

- Deny-by-default access model.
- Invitations are fully denied until secure acceptance workflow is implemented in Phase 5.

### Emulator rules test command (isolated)

Security rules tests run with an isolated demo project ID so they cannot touch live Firebase data:

```bash
npm run rules:test
```

This command uses:

- `firebase.emulators.phase3.json`
- project ID `demo-team-budget-security`
- isolated test harness in `tools/firestore-rules-tests/`

## Firestore CRUD services (Phase 4)

Phase 4 adds reusable browser-only Firestore service modules for budget groups, monthly budgets, categories, and profiles.

- Service entrypoint: `app/lib/firestore-services/index.ts`
- Architecture and security details: `docs/firestore-architecture.md`
- Service API details and teammate handoff notes: `docs/firestore-services.md`

### Group discovery strategy

- Group discovery uses a user-scoped index at `users/{uid}/groupMemberships/{groupId}`.
- Index reads are self-only.
- Index writes are restricted to atomic owner bootstrap creation alongside:
	- `budgetGroups/{groupId}`
	- `budgetGroups/{groupId}/members/{uid}`

Authorization remains authoritative on membership documents under each group.

### Development-only Firestore test route

A dev-only route is available to manually test CRUD flows:

- `/dev/firestore-test`

This route is registered only when running in development mode.

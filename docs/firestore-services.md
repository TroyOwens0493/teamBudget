# Firestore CRUD Services (Phase 4)

This document describes the reusable client-side Firestore service layer added in Phase 4.

## Location and exports

- Source directory: `app/lib/firestore-services/`
- Public entrypoint: `app/lib/firestore-services/index.ts`

Modules:

- `budget-groups.client.ts`
- `monthly-budgets.client.ts`
- `budget-categories.client.ts`
- `user-profiles.client.ts`

Shared utilities:

- `app/lib/firestore-errors.ts`
- `app/lib/money.ts`

## Runtime constraints

- Services are browser-only and throw an `invalid-input` service error if called during SSR/server runtime.
- Services rely on Firebase client initialization from `app/lib/firebase.client.ts`.
- Security is enforced by Firestore Rules. Client checks are convenience and validation only.

## Error model

All service modules throw `DatabaseServiceError`.

Codes:

- `permission-denied`
- `not-found`
- `unavailable`
- `invalid-input`
- `already-exists`
- `conflict`
- `unknown`

Recommended usage pattern:

1. Wrap service calls in `try/catch`.
2. Convert unknown errors via `toDatabaseServiceError(...)` if needed.
3. Display user-safe messages from `DatabaseServiceError.message`.

## Money utilities

`app/lib/money.ts` provides integer-cent helpers:

- `dollarsToCents(input)`
- `centsToDollars(cents)`
- `calculateTotalAllocatedCents(amounts)`
- `calculateRemainingCents(totalIncomeCents, allocatedCents)`
- `isFullyAllocated(totalIncomeCents, allocatedCents)`
- `isOverAllocated(totalIncomeCents, allocatedCents)`

Conventions:

- Store money as integer cents only.
- Permit negative remaining amounts for over-allocation states.

## Budget group services

`budget-groups.client.ts`

- `createBudgetGroup({ uid, name })`
  - Atomic batch write:
    - `budgetGroups/{groupId}`
    - `budgetGroups/{groupId}/members/{uid}` (owner)
    - `users/{uid}/groupMemberships/{groupId}`
- `getBudgetGroupById(groupId)`
- `getMyBudgetGroupMembership(groupId, uid)`
- `listMyBudgetGroups(uid)`
  - Reads index docs then resolves authoritative group/member docs.
- `updateBudgetGroupName(groupId, name)`

## Monthly budget services

`monthly-budgets.client.ts`

- `initializeMonthlyBudget(input)`
  - Idempotent create via transaction; returns `{ budget, created }`.
- `getMonthlyBudget(groupId, monthId)`
- `listMonthlyBudgets(groupId)`
- `listMonthlyBudgetHistory(groupId, beforeMonthId)`
- `updateMonthlyBudget(groupId, monthId, updates)`
- `updateMonthlyIncome(groupId, monthId, totalIncomeCents)`

## Category services

`budget-categories.client.ts`

- `createBudgetCategory(groupId, monthId, input)`
- `getBudgetCategory(groupId, monthId, categoryId)`
- `listBudgetCategories(groupId, monthId)`
- `updateBudgetCategory(groupId, monthId, categoryId, updates)`
- `deleteBudgetCategory(groupId, monthId, categoryId)`

## User profile services

`user-profiles.client.ts`

- `getCurrentUserProfile(uid)`
- `updateCurrentUserProfile(authUser, updates)`
  - Ensures profile existence before update.
  - Syncs Firebase Auth display name when updated.

## Security alignment notes

- Group discovery index docs are self-readable only.
- Index creation is restricted to owner bootstrap path in the same commit as group+owner member creation.
- Group/member docs remain the authoritative source for permissions.
- Group delete and monthly budget delete remain denied.

## Manual verification route

Development-only route:

- `/dev/firestore-test`

Capabilities:

- Create and list budget groups
- Initialize and update monthly budgets
- Create/update/delete categories
- Verify allocation calculations

## Teammate integration handoff

For teammate integration (Jared):

1. Import from `app/lib/firestore-services` only (avoid deep module paths).
2. Use `dollarsToCents` and `centsToDollars` for all money form I/O.
3. Do not rely on index docs for authorization decisions.
4. Handle `DatabaseServiceError` in UI to present safe error feedback.
5. Keep all Firestore writes in browser-side event handlers/components.

## Deferred follow-up work

- Invitation acceptance flow for safe member add/remove.
- Membership index maintenance when members are added/removed post-bootstrap.
- Optional service-level caching/listener abstractions for realtime UX.

## Import and usage examples

Import browser-only database services from the public barrel:

```ts
import {
  createBudgetGroup,
  getBudgetGroupById,
  listMyBudgetGroups,
  initializeMonthlyBudget,
  getMonthlyBudget,
  listMonthlyBudgetHistory,
  updateMonthlyIncome,
  createBudgetCategory,
  updateBudgetCategory,
  deleteBudgetCategory,
  dollarsToCents,
  centsToDollars,
  calculateRemainingCents,
  DatabaseServiceError,
} from "~/lib/firestore-services";
```

### Loading, empty, and error UI pattern

```tsx
const [loading, setLoading] = useState(true);
const [empty, setEmpty] = useState(false);
const [error, setError] = useState<string | null>(null);

try {
  setLoading(true);
  setError(null);
  const groups = await listMyBudgetGroups(uid);
  setEmpty(groups.length === 0);
} catch (caught) {
  setError(caught instanceof DatabaseServiceError ? caught.message : "Unexpected database error.");
} finally {
  setLoading(false);
}
```

Use a separate state for loading and empty data; do not treat an empty array as a loading or error state.

### Create and retrieve budget groups

```ts
const group = await createBudgetGroup({ uid, name: "Carter Household" });
const loadedGroup = await getBudgetGroupById(group.groupId);
const myGroups = await listMyBudgetGroups(uid);
```

Create group operations include atomic owner membership and discovery-index writes. `myGroups` may be empty for a valid user with no groups.

### Create and retrieve monthly budgets

```ts
const result = await initializeMonthlyBudget({
  groupId,
  monthId: "2026-12",
  totalIncomeCents: dollarsToCents("2500.00"),
  currencyCode: "USD",
  notes: null,
  createdByUid: uid,
});

const budget = await getMonthlyBudget(groupId, "2026-12");
```

`result.created` distinguishes initial creation from an already-existing month. The existing document is never overwritten by duplicate initialization.

### Update income

```ts
await updateMonthlyIncome(groupId, "2026-12", dollarsToCents("2750.50"));
```

Display values using `centsToDollars(...)`.

### Create, edit, and delete categories

```ts
const category = await createBudgetCategory(groupId, "2026-12", {
  name: "Groceries",
  plannedAmountCents: dollarsToCents("450.25"),
  sortOrder: 1,
});

await updateBudgetCategory(groupId, "2026-12", category.categoryId, {
  name: "Groceries & Household",
  plannedAmountCents: dollarsToCents("475.00"),
});

await deleteBudgetCategory(groupId, "2026-12", category.categoryId);
```

### Retrieve budget history

```ts
const olderMonths = await listMonthlyBudgetHistory(groupId, "2026-12");
```

The history result is sorted newest-to-oldest and contains only months earlier than `2026-12`. It is an empty array when no prior month exists.

### Calculate money and balances

```ts
const incomeCents = dollarsToCents("19.99");
const totalAllocatedCents = calculateTotalAllocatedCents([100, 1999]);
const remainingCents = calculateRemainingCents(incomeCents, totalAllocatedCents);
```

Money fields use integer cents. Avoid floating-point arithmetic in application budget state. Negative remaining cents indicate over-allocation.

# Firestore Architecture (Phase 4)

## Structure review and decision

The proposed structure is retained because it supports both personal and shared budgeting while keeping permission checks local to group data:

- users/{uid}
- users/{uid}/groupMemberships/{groupId}
- budgetGroups/{groupId}
- budgetGroups/{groupId}/members/{uid}
- budgetGroups/{groupId}/budgets/{YYYY-MM}
- budgetGroups/{groupId}/budgets/{YYYY-MM}/categories/{categoryId}
- invitations/{invitationId}

Notes:

- Member documents use `uid` as the document ID for direct membership checks in security rules.
- Monthly budgets use `YYYY-MM` as the document ID for predictable monthly history lookups.
- Invitations remain top-level for future acceptance flows, but are fully denied in rules until Phase 5.

## Collection hierarchy

1. users/{uid}
   - One profile per authenticated user.
2. budgetGroups/{groupId}
   - A budgeting workspace (personal or shared).
3. users/{uid}/groupMemberships/{groupId}
   - User-scoped discovery index for groups the user belongs to.
4. budgetGroups/{groupId}/members/{uid}
   - Membership and role within a group.
5. budgetGroups/{groupId}/budgets/{YYYY-MM}
   - Monthly budget summary (income and metadata).
6. budgetGroups/{groupId}/budgets/{YYYY-MM}/categories/{categoryId}
   - Planned category allocations for the month.
7. invitations/{invitationId}
   - Future invite workflow entry point.

## Document fields and types

### users/{uid}

- displayName: string
- email: string | null
- createdAt: Timestamp
- updatedAt: Timestamp

### budgetGroups/{groupId}

- name: string
- ownerUid: string
- createdAt: Timestamp
- updatedAt: Timestamp

### users/{uid}/groupMemberships/{groupId}

- groupId: string
- role: owner | editor | viewer
- groupName: string
- createdAt: Timestamp
- updatedAt: Timestamp

### budgetGroups/{groupId}/members/{uid}

- uid: string
- role: owner | editor | viewer
- joinedAt: Timestamp
- addedByUid: string

### budgetGroups/{groupId}/budgets/{YYYY-MM}

- monthId: string (same as doc ID, format YYYY-MM)
- totalIncomeCents: integer
- currencyCode: string
- notes: string | null
- createdByUid: string
- createdAt: Timestamp
- updatedAt: Timestamp

### budgetGroups/{groupId}/budgets/{YYYY-MM}/categories/{categoryId}

- name: string
- plannedAmountCents: integer
- sortOrder: integer
- createdAt: Timestamp
- updatedAt: Timestamp

### invitations/{invitationId}

- groupId: string
- invitedEmail: string
- role: owner | editor | viewer
- status: pending | accepted | revoked | expired
- invitedByUid: string
- createdAt: Timestamp
- expiresAt: Timestamp
- acceptedAt: Timestamp | null

## Example documents (fictional)

### users/uid_amy_123456

```json
{
  "displayName": "Amy Carter",
  "email": "amy@example.test",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

### budgetGroups/group_home_2026

```json
{
  "name": "Carter Household",
  "ownerUid": "uid_amy_123456",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

### budgetGroups/group_home_2026/members/uid_amy_123456

```json
{
  "uid": "uid_amy_123456",
  "role": "owner",
  "joinedAt": "Timestamp",
  "addedByUid": "uid_amy_123456"
}
```

### budgetGroups/group_home_2026/budgets/2026-12

```json
{
  "monthId": "2026-12",
  "totalIncomeCents": 620000,
  "currencyCode": "USD",
  "notes": "Base monthly planning",
  "createdByUid": "uid_amy_123456",
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

### budgetGroups/group_home_2026/budgets/2026-12/categories/cat_groceries

```json
{
  "name": "Groceries",
  "plannedAmountCents": 75000,
  "sortOrder": 1,
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

## Relationships and access flow

- `users/{uid}` is keyed by Firebase Auth UID.
- `budgetGroups/{groupId}` owns the workspace metadata.
- `members/{uid}` provides role resolution for all group-level authorization decisions.
- `budgets/{YYYY-MM}` and nested categories inherit group membership constraints.
- `invitations/{invitationId}` will connect users to groups in a future controlled workflow.

## Monetary amount convention

- All monetary values are stored as integer cents.
- Example: `$1250.45` is stored as `125045`.
- Derived balances (like remaining amount) are computed in application code, not stored.

## Role-based permission matrix

| Resource | Owner | Editor | Viewer | Non-member | Unauthenticated |
| --- | --- | --- | --- | --- | --- |
| Own user profile | Read/Update | Read/Update (self only) | Read/Update (self only) | No | No |
| Group document | Read/Update/Delete | Read | Read | No | No |
| Membership documents | Read | Read | Read | No | No |
| Monthly budgets | Read/Create/Update/Delete | Read/Create/Update/Delete | Read | No | No |
| Budget categories | Read/Create/Update/Delete | Read/Create/Update/Delete | Read | No | No |
| Invitations (Phase 3) | No direct access | No direct access | No direct access | No | No |

## Security rules overview

Rules file: `firestore.rules`

Security strategy:

- Deny by default.
- Require authentication for all private app data.
- Restrict profile access to `users/{uid}` where `uid == request.auth.uid`.
- Require group membership for all group reads.
- Restrict budget writes to `owner` and `editor` roles.
- Keep `ownerUid` and creation timestamps immutable where appropriate.
- Validate allowed fields, types, month IDs, role values, and integer-cent amounts.
- Prevent unrestricted membership writes.
- Permit membership discovery reads only from `users/{uid}/groupMemberships` where `uid == request.auth.uid`.
- Require atomic owner bootstrap writes for new group creation:
   - `budgetGroups/{groupId}`
   - `budgetGroups/{groupId}/members/{ownerUid}`
   - `users/{ownerUid}/groupMemberships/{groupId}`
- Keep `invitations` fully denied until secure acceptance flow is implemented.

Group bootstrap rule design:

- Group creation is allowed only when an owner membership doc for the requester is written atomically in the same commit.
- Membership creation is otherwise denied in Phase 3.

Important query note:

- Firestore rules are not filters. Queries must only target documents the caller can read, and rules must authorize all candidate documents.

## Group discovery and query strategy

Recommended query patterns for future phases:

1. Load a known group directly by ID and then query within that group (`members`, `budgets`, `categories`).
2. Load one month via direct document lookup: `budgets/{YYYY-MM}`.
3. List categories within a month from the categories subcollection.

Phase 4 strategy:

- Collection-group discovery stays denied.
- Group discovery is supported through user-scoped index documents at `users/{uid}/groupMemberships/{groupId}`.
- Authorization remains authoritative on `budgetGroups/{groupId}/members/{uid}`. The index is for discovery and UX navigation.

## Teammate usage guidance

Key files added in Phase 3:

- `app/models/firestore.ts` (shared data types, creation/update input types, and parsers)
- `app/lib/firestore-refs.ts` (typed path and ref helpers with ID guards)
- `app/lib/user-profile.client.ts` (idempotent profile initialization and retrieval)
- `firestore.rules` (version-controlled security rules)
- `app/lib/firestore-services/*` (Phase 4 CRUD service layer)

When writing Firestore services in future phases:

1. Use typed refs from `firestore-refs.ts`.
2. Validate incoming document data with parsers from `models/firestore.ts` before use.
3. Keep browser-only Firestore calls behind `getFirebaseClientServices()`.
4. Use role checks from membership docs; do not rely on client UI alone.

## Security rules testing matrix (for Emulator Suite)

| Scenario | Expected result |
| --- | --- |
| Unauthenticated read users/{uid} | Denied |
| Authenticated user read own users/{uid} | Allowed |
| Authenticated user read another users/{uid} | Denied |
| Authenticated owner read group and budgets | Allowed |
| Authenticated editor update budget/category | Allowed |
| Authenticated viewer update budget/category | Denied |
| Non-member read group data | Denied |
| Member self-escalate role to owner | Denied |
| Direct invitation read/write by any client user | Denied |
| Group create without owner membership bootstrap doc | Denied |
| Group create with atomic owner membership bootstrap doc | Allowed |
| Self membership index list/read (`users/{uid}/groupMemberships`) | Allowed |
| Cross-user membership index access | Denied |
| Fraudulent standalone index creation | Denied |
| Atomic group+member+index bootstrap create | Allowed |
| Group delete and monthly budget delete | Denied in Phase 4 |

## Deferred decisions (future phases)

- Invitation acceptance and secure membership provisioning.
- Membership management UI and owner-to-owner transfer workflow.
- Real-time listeners and optimistic UI behavior.
- Invitation-driven membership index maintenance for add/remove member workflows.
- Server-side enforcement for future backend endpoints (client guards remain UX-only).

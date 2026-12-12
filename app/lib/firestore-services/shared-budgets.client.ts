import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";

import { toDatabaseServiceError, throwInvalidInput } from "~/lib/firestore-errors";
import {
  assertGroupId,
  assertInvitationId,
  assertMonthId,
  budgetGroupDocRef,
  budgetMemberDocRef,
  budgetMembersCollectionRef,
  budgetCategoriesCollectionRef,
  invitationDocRef,
  invitationsCollectionRef,
  monthlyBudgetDocRef,
  monthlyBudgetsCollectionRef,
  userGroupMembershipDocRef,
} from "~/lib/firestore-refs";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import {
  parseBudgetCategoryDoc,
  parseBudgetInvitationDoc,
  parseBudgetMemberDoc,
  parseBudgetGroupDoc,
  parseMonthlyBudgetDoc,
  type BudgetCategory,
  type BudgetInvitation,
  type BudgetMember,
  type BudgetGroup,
  type MemberRole,
  type MonthlyBudget,
  type UserProfile,
  type GroupMembershipIndex,
} from "~/models/firestore";

import { createBudgetGroup, listMyBudgetGroups, type BudgetGroupSummary } from "./budget-groups.client";

export type SharedBudgetCategoryInput = {
  id: string;
  name: string;
  amountCents: number;
};

export type SharedMonthlyBudgetSaveInput = {
  groupId: string;
  monthId: string;
  incomeCents: number;
  categories: SharedBudgetCategoryInput[];
  baseRevision: number;
  uid: string;
};

export type SharedMonthlyBudgetSnapshot = {
  budget: MonthlyBudget;
  categories: BudgetCategory[];
};

export class SharedBudgetConflictError extends Error {
  constructor() {
    super("This shared budget changed while you were editing. Reload the latest version, then save again.");
    this.name = "SharedBudgetConflictError";
  }
}

function assertClient(): void {
  if (!isFirebaseClientAvailable()) {
    throwInvalidInput("Firestore services are only available in browser runtime.");
  }
}

function assertEmail(email: string): string {
  const normalized = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) {
    throwInvalidInput("Enter a valid email address.");
  }
  return normalized;
}

function mapInvitation(snapshot: QueryDocumentSnapshot): BudgetInvitation {
  return {
    invitationId: snapshot.id,
    ...parseBudgetInvitationDoc(snapshot.data()),
  };
}

export async function createSharedBudgetGroup(uid: string, name: string): Promise<BudgetGroup> {
  assertClient();
  return createBudgetGroup({ uid, name, kind: "shared" });
}

export async function listSharedBudgetGroups(uid: string): Promise<BudgetGroupSummary[]> {
  const groups = await listMyBudgetGroups(uid);
  return groups.filter(({ group }) =>
    group.kind === "shared" ||
    (group.kind === undefined && group.ownerUid !== uid)
  );
}

export async function listIncomingBudgetInvitations(
  email: string | null,
  emailVerified = false
): Promise<BudgetInvitation[]> {
  assertClient();
  if (!email || !emailVerified) {
    return [];
  }

  const normalizedEmail = assertEmail(email);
  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(
      query(invitationsCollectionRef(db), where("invitedEmail", "==", normalizedEmail), where("status", "==", "pending"))
    );
    return snapshots.docs.map(mapInvitation);
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load invitations.");
  }
}

export async function listOutgoingBudgetInvitations(uid: string): Promise<BudgetInvitation[]> {
  assertClient();
  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(
      query(invitationsCollectionRef(db), where("invitedByUid", "==", uid), where("status", "==", "pending"))
    );
    return snapshots.docs.map(mapInvitation);
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load outgoing invitations.");
  }
}

export async function createBudgetInvitation(input: {
  groupId: string;
  invitedEmail: string;
  role: "editor" | "viewer";
  invitedByUid: string;
}): Promise<BudgetInvitation> {
  assertClient();
  assertGroupId(input.groupId);
  const invitedEmail = assertEmail(input.invitedEmail);

  try {
    const { db } = getFirebaseClientServices();
    const groupSnapshot = await getDoc(budgetGroupDocRef(db, input.groupId));
    if (!groupSnapshot.exists()) {
      throwInvalidInput("Shared budget group was not found.");
    }

    const invitationRef = doc(collection(db, "invitations"));
    assertInvitationId(invitationRef.id);

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await runTransaction(db, async (transaction) => {
      const existingMembership = await transaction.get(budgetMemberDocRef(db, input.groupId, input.invitedByUid));
      if (!existingMembership.exists() || existingMembership.data().role !== "owner") {
        throwInvalidInput("Only the group owner can invite members.");
      }

      transaction.set(invitationRef, {
        groupId: input.groupId,
        groupName: parseBudgetGroupDoc(groupSnapshot.data()).name,
        invitedEmail,
        role: input.role,
        status: "pending",
        invitedByUid: input.invitedByUid,
        createdAt: serverTimestamp(),
        expiresAt,
        acceptedAt: null,
      });
    });

    const snapshot = await getDoc(invitationRef);
    if (!snapshot.exists()) {
      throwInvalidInput("Invitation creation did not complete.");
    }

    return mapInvitation(snapshot);
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not create invitation.");
  }
}

export async function acceptBudgetInvitation(input: {
  invitationId: string;
  uid: string;
  email: string | null;
  displayName?: string;
}): Promise<void> {
  assertClient();
  assertInvitationId(input.invitationId);
  if (!input.email) {
    throwInvalidInput("This invitation requires an email address.");
  }

  const email = assertEmail(input.email);

  try {
    const { db } = getFirebaseClientServices();
    const invitationRef = invitationDocRef(db, input.invitationId);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(invitationRef);
      if (!snapshot.exists()) {
        throwInvalidInput("Invitation was not found.");
      }

      const invitation = parseBudgetInvitationDoc(snapshot.data());
      if (invitation.status !== "pending") {
        throwInvalidInput("This invitation is no longer pending.");
      }
      if (invitation.invitedEmail !== email) {
        throwInvalidInput("This invitation belongs to another email address.");
      }
      if (invitation.expiresAt.toMillis() <= Date.now()) {
        throwInvalidInput("This invitation has expired.");
      }

      transaction.update(invitationRef, {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      });
      transaction.set(budgetMemberDocRef(db, invitation.groupId, input.uid), {
        uid: input.uid,
        role: invitation.role,
        joinedAt: serverTimestamp(),
        addedByUid: invitation.invitedByUid,
        invitationId: input.invitationId,
        ...(input.displayName ? { displayName: input.displayName.trim().slice(0, 80) } : {}),
      });
      transaction.set(userGroupMembershipDocRef(db, input.uid, invitation.groupId), {
        groupId: invitation.groupId,
        role: invitation.role,
        groupName: invitation.groupName ?? "Shared Budget",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not accept invitation.");
  }
}

export async function declineBudgetInvitation(invitationId: string, uid: string, email: string | null): Promise<void> {
  assertClient();
  assertInvitationId(invitationId);
  if (!email) {
    throwInvalidInput("This invitation requires an email address.");
  }

  try {
    const { db } = getFirebaseClientServices();
    const invitationRef = invitationDocRef(db, invitationId);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(invitationRef);
      if (!snapshot.exists()) {
        throwInvalidInput("Invitation was not found.");
      }
      const invitation = parseBudgetInvitationDoc(snapshot.data());
      if (invitation.status !== "pending") {
        throwInvalidInput("This invitation is no longer pending.");
      }
      if (invitation.invitedEmail !== assertEmail(email)) {
        throwInvalidInput("This invitation belongs to another email address.");
      }

      transaction.update(invitationRef, { status: "revoked", acceptedAt: null });
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not decline invitation.");
  }
}

export async function revokeBudgetInvitation(invitationId: string): Promise<void> {
  assertClient();
  assertInvitationId(invitationId);
  try {
    const { db } = getFirebaseClientServices();
    await runTransaction(db, async (transaction) => {
      const ref = invitationDocRef(db, invitationId);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) {
        throwInvalidInput("Invitation was not found.");
      }
      transaction.update(ref, { status: "revoked", acceptedAt: null });
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not revoke invitation.");
  }
}

export async function listBudgetGroupMembers(groupId: string): Promise<Array<BudgetMember & { uid: string }>> {
  assertClient();
  assertGroupId(groupId);
  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(budgetMembersCollectionRef(db, groupId));
    return snapshots.docs.map((snapshot) => ({ ...parseBudgetMemberDoc(snapshot.data()), uid: snapshot.id }));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load group members.");
  }
}

export async function updateBudgetMemberRole(groupId: string, targetUid: string, role: "editor" | "viewer"): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  try {
    const { db } = getFirebaseClientServices();
    const memberRef = budgetMemberDocRef(db, groupId, targetUid);
    const indexRef = userGroupMembershipDocRef(db, targetUid, groupId);
    const batch = writeBatch(db);
    batch.update(memberRef, { role });
    batch.update(indexRef, { role, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not update member role.");
  }
}

export async function removeBudgetMember(groupId: string, targetUid: string): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  try {
    const { db } = getFirebaseClientServices();
    const batch = writeBatch(db);
    batch.delete(budgetMemberDocRef(db, groupId, targetUid));
    batch.delete(userGroupMembershipDocRef(db, targetUid, groupId));
    await batch.commit();
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not remove member.");
  }
}

export async function leaveBudgetGroup(groupId: string, uid: string): Promise<void> {
  await removeBudgetMember(groupId, uid);
}

export async function getSharedMonthlyBudgetSnapshot(groupId: string, monthId: string): Promise<SharedMonthlyBudgetSnapshot | null> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);
  try {
    const { db } = getFirebaseClientServices();
    const budgetSnapshot = await getDoc(monthlyBudgetDocRef(db, groupId, monthId));
    if (!budgetSnapshot.exists()) {
      return null;
    }

    const categorySnapshots = await getDocs(budgetCategoriesCollectionRef(db, groupId, monthId));
    return {
      budget: parseMonthlyBudgetDoc(budgetSnapshot.data()),
      categories: categorySnapshots.docs
        .map((snapshot) => ({ categoryId: snapshot.id, ...parseBudgetCategoryDoc(snapshot.data()) }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load shared monthly budget.");
  }
}

export async function listSharedMonthlyBudgets(groupId: string): Promise<MonthlyBudget[]> {
  assertClient();
  assertGroupId(groupId);
  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(monthlyBudgetsCollectionRef(db, groupId));
    return snapshots.docs
      .map((snapshot) => parseMonthlyBudgetDoc(snapshot.data()))
      .sort((a, b) => b.monthId.localeCompare(a.monthId));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load shared budget history.");
  }
}

export async function saveSharedMonthlyBudget(input: SharedMonthlyBudgetSaveInput): Promise<void> {
  assertClient();
  assertGroupId(input.groupId);
  assertMonthId(input.monthId);
  if (!Number.isSafeInteger(input.incomeCents) || input.incomeCents < 0) {
    throwInvalidInput("Income must be a non-negative integer cents value.");
  }

  try {
    const { db } = getFirebaseClientServices();
    const budgetRef = monthlyBudgetDocRef(db, input.groupId, input.monthId);
    const categoryCollection = budgetCategoriesCollectionRef(db, input.groupId, input.monthId);
    const categorySnapshots = await getDocs(categoryCollection);

    await runTransaction(db, async (transaction) => {
      const budgetSnapshot = await transaction.get(budgetRef);
      if (budgetSnapshot.exists()) {
        const existing = parseMonthlyBudgetDoc(budgetSnapshot.data());
        const currentRevision = existing.revision ?? 0;
        if (currentRevision !== input.baseRevision) {
          throw new SharedBudgetConflictError();
        }

        transaction.update(budgetRef, {
          totalIncomeCents: input.incomeCents,
          notes: null,
          revision: currentRevision + 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (input.baseRevision !== 0) {
          throw new SharedBudgetConflictError();
        }
        transaction.set(budgetRef, {
          monthId: input.monthId,
          totalIncomeCents: input.incomeCents,
          currencyCode: "USD",
          notes: null,
          createdByUid: input.uid,
          revision: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const existingById = new Map<string, unknown>(
        categorySnapshots.docs.map((snapshot) => [snapshot.id, snapshot.data()])
      );
      const retained = new Set<string>();

      for (const [index, category] of input.categories.entries()) {
        const existingCategoryId = category.id && existingById.has(category.id) ? category.id : null;
        const categoryRef = existingCategoryId
          ? doc(categoryCollection, existingCategoryId)
          : doc(categoryCollection);
        retained.add(categoryRef.id);
        const existingCategory = existingCategoryId
          ? parseBudgetCategoryDoc(existingById.get(categoryRef.id))
          : null;

        transaction.set(categoryRef, {
          name: category.name.trim(),
          plannedAmountCents: category.amountCents,
          sortOrder: index,
          revision: (existingCategory?.revision ?? 0) + 1,
          createdAt: existingCategory?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: existingCategoryId !== null });
      }

      for (const existingId of existingById.keys()) {
        if (!retained.has(existingId)) {
          transaction.delete(doc(categoryCollection, existingId));
        }
      }
    });
  } catch (error: unknown) {
    if (error instanceof SharedBudgetConflictError) {
      throw error;
    }
    throw toDatabaseServiceError(error, "Could not save shared monthly budget.");
  }
}

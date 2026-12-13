import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

import { toDatabaseServiceError, throwInvalidInput, type DatabaseServiceError } from "~/lib/firestore-errors";
import {
  assertGroupId,
  budgetGroupDocRef,
  budgetGroupsCollectionRef,
  budgetMemberDocRef,
  userGroupMembershipDocRef,
  userGroupMembershipsCollectionRef,
} from "~/lib/firestore-refs";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import {
  parseBudgetGroupDoc,
  parseBudgetMemberDoc,
  parseGroupMembershipIndexDoc,
  type BudgetGroup,
  type BudgetMember,
  type GroupMembershipIndex,
} from "~/models/firestore";

export type CreateBudgetGroupInput = {
  uid: string;
  name: string;
  kind?: "personal" | "shared";
};

export type BudgetGroupSummary = {
  group: BudgetGroup;
  membership: BudgetMember;
  index: GroupMembershipIndex;
};

function assertClient(): void {
  if (!isFirebaseClientAvailable()) {
    throwInvalidInput("Firestore services are only available in browser runtime.");
  }
}

function assertGroupName(name: string): void {
  if (!name.trim()) {
    throwInvalidInput("Group name is required.");
  }

  if (name.trim().length > 80) {
    throwInvalidInput("Group name must be 80 characters or less.");
  }
}

export async function createBudgetGroup(input: CreateBudgetGroupInput): Promise<BudgetGroup> {
  assertClient();
  assertGroupName(input.name);

  try {
    const { db } = getFirebaseClientServices();
    const groupRef = doc(collection(db, "budgetGroups"));
    assertGroupId(groupRef.id);

    const memberRef = budgetMemberDocRef(db, groupRef.id, input.uid);
    const groupDocRef = budgetGroupDocRef(db, groupRef.id);
    const indexRef = userGroupMembershipDocRef(db, input.uid, groupRef.id);

    const batch = writeBatch(db);
    const kind = input.kind ?? "shared";

    batch.set(groupDocRef, {
      name: input.name.trim(),
      ownerUid: input.uid,
      kind,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: input.uid,
      role: "owner",
      joinedAt: serverTimestamp(),
      addedByUid: input.uid,
    });
    batch.set(indexRef, {
      groupId: groupRef.id,
      role: "owner",
      groupName: input.name.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const groupSnapshot = await getDoc(groupDocRef);
    if (!groupSnapshot.exists()) {
      throwInvalidInput("Group creation did not complete successfully.");
    }

    return {
      groupId: groupSnapshot.id,
      ...parseBudgetGroupDoc(groupSnapshot.data()),
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not create budget group.");
  }
}

export async function getBudgetGroupById(groupId: string): Promise<BudgetGroup | null> {
  assertClient();
  assertGroupId(groupId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshot = await getDoc(budgetGroupDocRef(db, groupId));

    if (!snapshot.exists()) {
      return null;
    }

    return {
      groupId: snapshot.id,
      ...parseBudgetGroupDoc(snapshot.data()),
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load budget group.");
  }
}

export async function getMyBudgetGroupMembership(groupId: string, uid: string): Promise<BudgetMember | null> {
  assertClient();
  assertGroupId(groupId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshot = await getDoc(budgetMemberDocRef(db, groupId, uid));

    if (!snapshot.exists()) {
      return null;
    }

    return parseBudgetMemberDoc(snapshot.data());
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load group membership.");
  }
}

export async function listMyBudgetGroups(uid: string): Promise<BudgetGroupSummary[]> {
  assertClient();

  try {
    const { db } = getFirebaseClientServices();
    const indexSnapshots = await getDocs(query(userGroupMembershipsCollectionRef(db, uid)));

    const results: BudgetGroupSummary[] = [];

    for (const indexSnapshot of indexSnapshots.docs) {
      const index = parseGroupMembershipIndexDoc(indexSnapshot.data());
      const [groupSnapshot, membershipSnapshot] = await Promise.all([
        getDoc(budgetGroupDocRef(db, index.groupId)),
        getDoc(budgetMemberDocRef(db, index.groupId, uid)),
      ]);

      if (!groupSnapshot.exists() || !membershipSnapshot.exists()) {
        continue;
      }

      results.push({
        group: {
          groupId: groupSnapshot.id,
          ...parseBudgetGroupDoc(groupSnapshot.data()),
        },
        membership: parseBudgetMemberDoc(membershipSnapshot.data()),
        index,
      });
    }

    return results;
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not list budget groups.");
  }
}

export async function updateBudgetGroupName(groupId: string, name: string): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  assertGroupName(name);

  try {
    const { db } = getFirebaseClientServices();
    const existing = await getDoc(budgetGroupDocRef(db, groupId));
    if (!existing.exists()) {
      throwInvalidInput("Budget group was not found.");
    }

    const existingKind = parseBudgetGroupDoc(existing.data()).kind;
    await updateDoc(budgetGroupDocRef(db, groupId), {
      name: name.trim(),
      ...(existingKind ? { kind: existingKind } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not update budget group name.");
  }
}

export async function deleteBudgetGroup(groupId: string): Promise<void> {
  assertClient();
  assertGroupId(groupId);

  try {
    const { db } = getFirebaseClientServices();
    const batch = writeBatch(db);
    const groupRef = budgetGroupDocRef(db, groupId);

    const memberSnapshot = await getDocs(query(collection(groupRef, "members")));
    for (const member of memberSnapshot.docs) {
      batch.delete(member.ref);
    }

    const budgetSnapshot = await getDocs(query(collection(groupRef, "budgets")));
    for (const budget of budgetSnapshot.docs) {
      batch.delete(budget.ref);
    }

    batch.delete(groupRef);
    await batch.commit();
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not delete budget group.");
  }
}

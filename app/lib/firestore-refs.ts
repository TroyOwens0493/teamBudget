import {
  collection,
  doc,
  type CollectionReference,
  type DocumentReference,
  type Firestore,
} from "firebase/firestore";

import type {
  BudgetCategoryDoc,
  BudgetGroupDoc,
  BudgetInvitationDoc,
  BudgetMemberDoc,
  GroupMembershipIndexDoc,
  MonthlyBudgetDoc,
  UserProfileDoc,
} from "~/models/firestore";

const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const GROUP_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;
const CATEGORY_ID_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;
const INVITATION_ID_PATTERN = /^[A-Za-z0-9_-]{10,128}$/;
const MONTH_ID_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function assertId(name: string, value: string, pattern: RegExp): void {
  if (!pattern.test(value)) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
}

export function assertUid(uid: string): void {
  assertId("uid", uid, UID_PATTERN);
}

export function assertGroupId(groupId: string): void {
  assertId("groupId", groupId, GROUP_ID_PATTERN);
}

export function assertMonthId(monthId: string): void {
  assertId("monthId", monthId, MONTH_ID_PATTERN);
}

export function assertCategoryId(categoryId: string): void {
  assertId("categoryId", categoryId, CATEGORY_ID_PATTERN);
}

export function assertInvitationId(invitationId: string): void {
  assertId("invitationId", invitationId, INVITATION_ID_PATTERN);
}

export function usersCollectionRef(db: Firestore): CollectionReference<UserProfileDoc> {
  return collection(db, "users") as CollectionReference<UserProfileDoc>;
}

export function userProfileDocRef(db: Firestore, uid: string): DocumentReference<UserProfileDoc> {
  assertUid(uid);
  return doc(usersCollectionRef(db), uid);
}

export function budgetGroupsCollectionRef(db: Firestore): CollectionReference<BudgetGroupDoc> {
  return collection(db, "budgetGroups") as CollectionReference<BudgetGroupDoc>;
}

export function budgetGroupDocRef(db: Firestore, groupId: string): DocumentReference<BudgetGroupDoc> {
  assertGroupId(groupId);
  return doc(budgetGroupsCollectionRef(db), groupId);
}

export function budgetMembersCollectionRef(db: Firestore, groupId: string): CollectionReference<BudgetMemberDoc> {
  return collection(budgetGroupDocRef(db, groupId), "members") as CollectionReference<BudgetMemberDoc>;
}

export function budgetMemberDocRef(
  db: Firestore,
  groupId: string,
  uid: string
): DocumentReference<BudgetMemberDoc> {
  assertUid(uid);
  return doc(budgetMembersCollectionRef(db, groupId), uid);
}

export function monthlyBudgetsCollectionRef(
  db: Firestore,
  groupId: string
): CollectionReference<MonthlyBudgetDoc> {
  return collection(budgetGroupDocRef(db, groupId), "budgets") as CollectionReference<MonthlyBudgetDoc>;
}

export function monthlyBudgetDocRef(
  db: Firestore,
  groupId: string,
  monthId: string
): DocumentReference<MonthlyBudgetDoc> {
  assertMonthId(monthId);
  return doc(monthlyBudgetsCollectionRef(db, groupId), monthId);
}

export function budgetCategoriesCollectionRef(
  db: Firestore,
  groupId: string,
  monthId: string
): CollectionReference<BudgetCategoryDoc> {
  return collection(monthlyBudgetDocRef(db, groupId, monthId), "categories") as CollectionReference<BudgetCategoryDoc>;
}

export function budgetCategoryDocRef(
  db: Firestore,
  groupId: string,
  monthId: string,
  categoryId: string
): DocumentReference<BudgetCategoryDoc> {
  assertCategoryId(categoryId);
  return doc(budgetCategoriesCollectionRef(db, groupId, monthId), categoryId);
}

export function invitationsCollectionRef(db: Firestore): CollectionReference<BudgetInvitationDoc> {
  return collection(db, "invitations") as CollectionReference<BudgetInvitationDoc>;
}

export function invitationDocRef(
  db: Firestore,
  invitationId: string
): DocumentReference<BudgetInvitationDoc> {
  assertInvitationId(invitationId);
  return doc(invitationsCollectionRef(db), invitationId);
}

export function userGroupMembershipsCollectionRef(
  db: Firestore,
  uid: string
): CollectionReference<GroupMembershipIndexDoc> {
  return collection(userProfileDocRef(db, uid), "groupMemberships") as CollectionReference<GroupMembershipIndexDoc>;
}

export function userGroupMembershipDocRef(
  db: Firestore,
  uid: string,
  groupId: string
): DocumentReference<GroupMembershipIndexDoc> {
  assertGroupId(groupId);
  return doc(userGroupMembershipsCollectionRef(db, uid), groupId);
}

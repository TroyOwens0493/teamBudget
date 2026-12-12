import { Timestamp } from "firebase/firestore";

export const MEMBER_ROLES = ["owner", "editor", "viewer"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const INVITATION_STATUSES = ["pending", "accepted", "revoked", "expired"] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const BUDGET_GROUP_KINDS = ["personal", "shared"] as const;
export type BudgetGroupKind = (typeof BUDGET_GROUP_KINDS)[number];

export type UserProfileDoc = {
  displayName: string;
  email: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type UserProfile = UserProfileDoc & {
  uid: string;
};

export type BudgetGroupDoc = {
  name: string;
  ownerUid: string;
  kind?: BudgetGroupKind;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type BudgetGroup = BudgetGroupDoc & {
  groupId: string;
};

export type BudgetMemberDoc = {
  uid: string;
  role: MemberRole;
  joinedAt: Timestamp;
  addedByUid: string;
  invitationId?: string;
  displayName?: string;
};

export type BudgetMember = BudgetMemberDoc;

export type MonthlyBudgetDoc = {
  monthId: string;
  totalIncomeCents: number;
  currencyCode: string;
  notes: string | null;
  createdByUid: string;
  revision?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type MonthlyBudget = MonthlyBudgetDoc;

export type BudgetCategoryDoc = {
  name: string;
  plannedAmountCents: number;
  sortOrder: number;
  revision?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type BudgetCategory = BudgetCategoryDoc & {
  categoryId: string;
};

export type BudgetInvitationDoc = {
  groupId: string;
  groupName?: string;
  invitedEmail: string;
  role: MemberRole;
  status: InvitationStatus;
  invitedByUid: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  acceptedAt: Timestamp | null;
};

export type BudgetInvitation = BudgetInvitationDoc & {
  invitationId: string;
};

export type GroupMembershipIndexDoc = {
  groupId: string;
  role: MemberRole;
  groupName: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type GroupMembershipIndex = GroupMembershipIndexDoc;

export type UserProfileCreateInput = {
  uid: string;
  displayName: string;
  email: string | null;
};

export type UserProfileUpdateInput = {
  displayName?: string;
  email?: string | null;
};

export type BudgetGroupCreateInput = {
  name: string;
  kind?: BudgetGroupKind;
};

export type MonthlyBudgetCreateInput = {
  monthId: string;
  totalIncomeCents: number;
  currencyCode: string;
  notes?: string | null;
};

export type MonthlyBudgetUpdateInput = {
  totalIncomeCents?: number;
  notes?: string | null;
};

export type BudgetCategoryCreateInput = {
  name: string;
  plannedAmountCents: number;
  sortOrder?: number;
};

export type BudgetCategoryUpdateInput = {
  name?: string;
  plannedAmountCents?: number;
  sortOrder?: number;
};

export type BudgetInvitationCreateInput = {
  groupId: string;
  invitedEmail: string;
  role: MemberRole;
};

export type BudgetGroupUpdateInput = {
  name: string;
};

export type UserGroupIndexCreateInput = {
  uid: string;
  groupId: string;
  role: MemberRole;
  groupName: string;
};

export type UpdateBudgetMemberInput = {
  role: "editor" | "viewer";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTimestampValue(value: unknown): value is Timestamp {
  return value instanceof Timestamp;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isCurrencyCode(value: unknown): value is string {
  return isString(value) && /^[A-Z]{3}$/.test(value);
}

function isMemberRole(value: unknown): value is MemberRole {
  return isString(value) && MEMBER_ROLES.includes(value as MemberRole);
}

function isInvitationStatus(value: unknown): value is InvitationStatus {
  return isString(value) && INVITATION_STATUSES.includes(value as InvitationStatus);
}

function assertValidDocument(
  data: unknown,
  validator: (value: Record<string, unknown>) => boolean,
  documentName: string
): Record<string, unknown> {
  if (!isRecord(data) || !validator(data)) {
    throw new Error(`Invalid ${documentName} document data.`);
  }

  return data;
}

export function parseUserProfileDoc(data: unknown): UserProfileDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.displayName) &&
      isNullableString(candidate.email) &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.updatedAt),
    "user profile"
  );

  return data as UserProfileDoc;
}

export function parseBudgetGroupDoc(data: unknown): BudgetGroupDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.name) &&
      isNonEmptyString(candidate.ownerUid) &&
      (candidate.kind === undefined || candidate.kind === "personal" || candidate.kind === "shared") &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.updatedAt),
    "budget group"
  );

  return data as BudgetGroupDoc;
}

export function parseBudgetMemberDoc(data: unknown): BudgetMemberDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.uid) &&
      isMemberRole(candidate.role) &&
      isTimestampValue(candidate.joinedAt) &&
      isNonEmptyString(candidate.addedByUid) &&
      (candidate.invitationId === undefined || isNonEmptyString(candidate.invitationId)) &&
      (candidate.displayName === undefined || isString(candidate.displayName)),
    "budget member"
  );

  return data as BudgetMemberDoc;
}

export function parseMonthlyBudgetDoc(data: unknown): MonthlyBudgetDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.monthId) &&
      isPositiveInteger(candidate.totalIncomeCents) &&
      isCurrencyCode(candidate.currencyCode) &&
      (candidate.notes === null || isString(candidate.notes)) &&
      isNonEmptyString(candidate.createdByUid) &&
      (candidate.revision === undefined || isPositiveInteger(candidate.revision)) &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.updatedAt),
    "monthly budget"
  );

  return data as MonthlyBudgetDoc;
}

export function parseBudgetCategoryDoc(data: unknown): BudgetCategoryDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.name) &&
      isPositiveInteger(candidate.plannedAmountCents) &&
      isPositiveInteger(candidate.sortOrder) &&
      (candidate.revision === undefined || isPositiveInteger(candidate.revision)) &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.updatedAt),
    "budget category"
  );

  return data as BudgetCategoryDoc;
}

export function parseBudgetInvitationDoc(data: unknown): BudgetInvitationDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.groupId) &&
      (candidate.groupName === undefined || (isString(candidate.groupName) && candidate.groupName.trim().length > 0)) &&
      isNonEmptyString(candidate.invitedEmail) &&
      isMemberRole(candidate.role) &&
      isInvitationStatus(candidate.status) &&
      isNonEmptyString(candidate.invitedByUid) &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.expiresAt) &&
      (candidate.acceptedAt === null || isTimestampValue(candidate.acceptedAt)),
    "budget invitation"
  );

  return data as BudgetInvitationDoc;
}

export function parseGroupMembershipIndexDoc(data: unknown): GroupMembershipIndexDoc {
  assertValidDocument(
    data,
    (candidate) =>
      isNonEmptyString(candidate.groupId) &&
      isMemberRole(candidate.role) &&
      isNonEmptyString(candidate.groupName) &&
      isTimestampValue(candidate.createdAt) &&
      isTimestampValue(candidate.updatedAt),
    "group membership index"
  );

  return data as GroupMembershipIndexDoc;
}

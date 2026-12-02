import {
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";

import { toDatabaseServiceError, throwInvalidInput } from "~/lib/firestore-errors";
import {
  assertGroupId,
  assertMonthId,
  monthlyBudgetDocRef,
  monthlyBudgetsCollectionRef,
} from "~/lib/firestore-refs";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import {
  parseMonthlyBudgetDoc,
  type MonthlyBudget,
  type MonthlyBudgetUpdateInput,
} from "~/models/firestore";

export type InitializeMonthlyBudgetInput = {
  groupId: string;
  monthId: string;
  totalIncomeCents: number;
  currencyCode: string;
  notes?: string | null;
  createdByUid: string;
};

function assertClient(): void {
  if (!isFirebaseClientAvailable()) {
    throwInvalidInput("Firestore services are only available in browser runtime.");
  }
}

function assertIncomeCents(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throwInvalidInput("Income must be a non-negative integer cents value.");
  }
}

function assertCurrencyCode(currencyCode: string): void {
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throwInvalidInput("Currency code must be a 3-letter uppercase value.");
  }
}

function toMonthlyBudget(snapshot: QueryDocumentSnapshot): MonthlyBudget {
  return parseMonthlyBudgetDoc(snapshot.data());
}

export async function initializeMonthlyBudget(
  input: InitializeMonthlyBudgetInput
): Promise<{ budget: MonthlyBudget; created: boolean }> {
  assertClient();
  assertGroupId(input.groupId);
  assertMonthId(input.monthId);
  assertIncomeCents(input.totalIncomeCents);
  assertCurrencyCode(input.currencyCode);

  try {
    const { db } = getFirebaseClientServices();
    const ref = monthlyBudgetDocRef(db, input.groupId, input.monthId);
    let created = false;

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (snapshot.exists()) {
        return;
      }

      created = true;
      transaction.set(ref, {
        monthId: input.monthId,
        totalIncomeCents: input.totalIncomeCents,
        currencyCode: input.currencyCode,
        notes: input.notes ?? null,
        createdByUid: input.createdByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const snapshot = await getDoc(ref);
    if (!snapshot.exists()) {
      throwInvalidInput("Monthly budget initialization did not complete.");
    }

    return {
      budget: parseMonthlyBudgetDoc(snapshot.data()),
      created,
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not initialize monthly budget.");
  }
}

export async function getMonthlyBudget(groupId: string, monthId: string): Promise<MonthlyBudget | null> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshot = await getDoc(monthlyBudgetDocRef(db, groupId, monthId));

    if (!snapshot.exists()) {
      return null;
    }

    return parseMonthlyBudgetDoc(snapshot.data());
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load monthly budget.");
  }
}

export async function listMonthlyBudgets(groupId: string): Promise<MonthlyBudget[]> {
  assertClient();
  assertGroupId(groupId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(query(monthlyBudgetsCollectionRef(db, groupId)));

    return snapshots.docs
      .map(toMonthlyBudget)
      .sort((a, b) => b.monthId.localeCompare(a.monthId));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not list monthly budgets.");
  }
}

export async function listMonthlyBudgetHistory(groupId: string, beforeMonthId: string): Promise<MonthlyBudget[]> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(beforeMonthId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(
      query(monthlyBudgetsCollectionRef(db, groupId), where("monthId", "<", beforeMonthId))
    );

    return snapshots.docs
      .map(toMonthlyBudget)
      .sort((a, b) => b.monthId.localeCompare(a.monthId));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load budget history.");
  }
}

export async function updateMonthlyBudget(
  groupId: string,
  monthId: string,
  updates: MonthlyBudgetUpdateInput & { currencyCode?: string }
): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);

  const hasChanges =
    updates.totalIncomeCents !== undefined ||
    updates.notes !== undefined ||
    updates.currencyCode !== undefined;

  if (!hasChanges) {
    throwInvalidInput("At least one field is required to update budget.");
  }

  if (updates.totalIncomeCents !== undefined) {
    assertIncomeCents(updates.totalIncomeCents);
  }

  if (updates.currencyCode !== undefined) {
    assertCurrencyCode(updates.currencyCode);
  }

  if (updates.notes !== undefined && updates.notes !== null && updates.notes.length > 200) {
    throwInvalidInput("Notes must be 200 characters or less.");
  }

  try {
    const { db } = getFirebaseClientServices();
    await updateDoc(monthlyBudgetDocRef(db, groupId, monthId), {
      ...(updates.totalIncomeCents !== undefined ? { totalIncomeCents: updates.totalIncomeCents } : {}),
      ...(updates.currencyCode !== undefined ? { currencyCode: updates.currencyCode } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not update monthly budget.");
  }
}

export async function updateMonthlyIncome(groupId: string, monthId: string, totalIncomeCents: number): Promise<void> {
  await updateMonthlyBudget(groupId, monthId, { totalIncomeCents });
}

import { addDoc, deleteDoc, getDoc, getDocs, query, serverTimestamp, updateDoc } from "firebase/firestore";

import { toDatabaseServiceError, throwInvalidInput } from "~/lib/firestore-errors";
import {
  assertCategoryId,
  assertGroupId,
  assertMonthId,
  budgetCategoriesCollectionRef,
  budgetCategoryDocRef,
} from "~/lib/firestore-refs";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import {
  parseBudgetCategoryDoc,
  type BudgetCategory,
  type BudgetCategoryCreateInput,
  type BudgetCategoryUpdateInput,
} from "~/models/firestore";

function assertClient(): void {
  if (!isFirebaseClientAvailable()) {
    throwInvalidInput("Firestore services are only available in browser runtime.");
  }
}

function assertCategoryName(name: string): void {
  if (!name.trim()) {
    throwInvalidInput("Category name is required.");
  }

  if (name.trim().length > 80) {
    throwInvalidInput("Category name must be 80 characters or less.");
  }
}

function assertCents(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throwInvalidInput("Category amount must be a non-negative integer cents value.");
  }
}

export async function createBudgetCategory(
  groupId: string,
  monthId: string,
  input: BudgetCategoryCreateInput
): Promise<BudgetCategory> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);
  assertCategoryName(input.name);
  assertCents(input.plannedAmountCents);

  if (input.sortOrder !== undefined && (!Number.isInteger(input.sortOrder) || input.sortOrder < 0)) {
    throwInvalidInput("Sort order must be a non-negative integer.");
  }

  try {
    const { db } = getFirebaseClientServices();
    const collectionRef = budgetCategoriesCollectionRef(db, groupId, monthId);
    const docRef = await addDoc(collectionRef, {
      name: input.name.trim(),
      plannedAmountCents: input.plannedAmountCents,
      sortOrder: input.sortOrder ?? 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const snapshot = await getDoc(docRef);
    if (!snapshot.exists()) {
      throwInvalidInput("Category creation did not complete.");
    }

    return {
      categoryId: snapshot.id,
      ...parseBudgetCategoryDoc(snapshot.data()),
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not create category.");
  }
}

export async function getBudgetCategory(
  groupId: string,
  monthId: string,
  categoryId: string
): Promise<BudgetCategory | null> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);
  assertCategoryId(categoryId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshot = await getDoc(budgetCategoryDocRef(db, groupId, monthId, categoryId));

    if (!snapshot.exists()) {
      return null;
    }

    return {
      categoryId: snapshot.id,
      ...parseBudgetCategoryDoc(snapshot.data()),
    };
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load category.");
  }
}

export async function listBudgetCategories(groupId: string, monthId: string): Promise<BudgetCategory[]> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);

  try {
    const { db } = getFirebaseClientServices();
    const snapshots = await getDocs(query(budgetCategoriesCollectionRef(db, groupId, monthId)));

    return snapshots.docs
      .map((snapshot) => ({
        categoryId: snapshot.id,
        ...parseBudgetCategoryDoc(snapshot.data()),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not list categories.");
  }
}

export async function updateBudgetCategory(
  groupId: string,
  monthId: string,
  categoryId: string,
  updates: BudgetCategoryUpdateInput
): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);
  assertCategoryId(categoryId);

  const hasChanges =
    updates.name !== undefined ||
    updates.plannedAmountCents !== undefined ||
    updates.sortOrder !== undefined;

  if (!hasChanges) {
    throwInvalidInput("At least one category field is required.");
  }

  if (updates.name !== undefined) {
    assertCategoryName(updates.name);
  }

  if (updates.plannedAmountCents !== undefined) {
    assertCents(updates.plannedAmountCents);
  }

  if (updates.sortOrder !== undefined && (!Number.isInteger(updates.sortOrder) || updates.sortOrder < 0)) {
    throwInvalidInput("Sort order must be a non-negative integer.");
  }

  try {
    const { db } = getFirebaseClientServices();
    await updateDoc(budgetCategoryDocRef(db, groupId, monthId, categoryId), {
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
      ...(updates.plannedAmountCents !== undefined ? { plannedAmountCents: updates.plannedAmountCents } : {}),
      ...(updates.sortOrder !== undefined ? { sortOrder: updates.sortOrder } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not update category.");
  }
}

export async function deleteBudgetCategory(groupId: string, monthId: string, categoryId: string): Promise<void> {
  assertClient();
  assertGroupId(groupId);
  assertMonthId(monthId);
  assertCategoryId(categoryId);

  try {
    const { db } = getFirebaseClientServices();
    await deleteDoc(budgetCategoryDocRef(db, groupId, monthId, categoryId));
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not delete category.");
  }
}

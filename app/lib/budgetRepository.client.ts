import {
  createBudgetCategory,
  createBudgetGroup,
  deleteBudgetCategory,
  initializeMonthlyBudget,
  listBudgetCategories,
  listMonthlyBudgets,
  listMyBudgetGroups,
  updateBudgetCategory,
  updateMonthlyIncome,
} from "~/lib/firestore-services";
import type { BudgetCategory as FirestoreBudgetCategory, MonthlyBudget as FirestoreMonthlyBudget } from "~/models/firestore";

import { isMonthlyBudget, type MonthlyBudget } from "./budgets";

export interface BudgetRepository {
  list(uid: string): Promise<MonthlyBudget[]>;
  save(uid: string, budget: MonthlyBudget): Promise<MonthlyBudget>;
}

const userGroupCache = new Map<string, string>();

function toMonthlyBudget(
  monthlyBudget: FirestoreMonthlyBudget,
  categories: FirestoreBudgetCategory[]
): MonthlyBudget {
  return {
    month: monthlyBudget.monthId,
    incomeCents: monthlyBudget.totalIncomeCents,
    categories: categories.map((category) => ({
      id: category.categoryId,
      name: category.name,
      amountCents: category.plannedAmountCents,
    })),
    updatedAt: monthlyBudget.updatedAt.toDate().toISOString(),
  };
}

async function ensureUserGroupId(uid: string): Promise<string> {
  const cached = userGroupCache.get(uid);
  if (cached) {
    return cached;
  }

  const groups = await listMyBudgetGroups(uid);
  const personal = groups.find(({ group }) =>
    group.kind === "personal" ||
    (group.kind === undefined && group.ownerUid === uid && group.name === "My Budget")
  );

  if (personal) {
    const groupId = personal.group.groupId;
    userGroupCache.set(uid, groupId);
    return groupId;
  }

  const createdGroup = await createBudgetGroup({
    uid,
    name: "My Budget",
    kind: "personal",
  });
  userGroupCache.set(uid, createdGroup.groupId);
  return createdGroup.groupId;
}

export const firestoreBudgetRepository: BudgetRepository = {
  async list(uid) {
    const groupId = await ensureUserGroupId(uid);
    const monthlyBudgets = await listMonthlyBudgets(groupId);

    const budgets = await Promise.all(
      monthlyBudgets.map(async (monthlyBudget) => {
        const categories = await listBudgetCategories(groupId, monthlyBudget.monthId);
        return toMonthlyBudget(monthlyBudget, categories);
      })
    );

    return budgets.sort((a, b) => b.month.localeCompare(a.month));
  },

  async save(uid, budget) {
    if (!isMonthlyBudget(budget)) {
      throw new Error("Cannot save an invalid monthly budget.");
    }

    const groupId = await ensureUserGroupId(uid);

    await initializeMonthlyBudget({
      groupId,
      monthId: budget.month,
      totalIncomeCents: budget.incomeCents,
      currencyCode: "USD",
      notes: null,
      createdByUid: uid,
    });

    await updateMonthlyIncome(groupId, budget.month, budget.incomeCents);

    const existingCategories = await listBudgetCategories(groupId, budget.month);
    const existingById = new Map(existingCategories.map((category) => [category.categoryId, category]));
    const retainedCategoryIds = new Set<string>();
    const resolvedCategories: MonthlyBudget["categories"] = [];

    for (const [index, category] of budget.categories.entries()) {
      const existing = existingById.get(category.id);

      if (existing) {
        retainedCategoryIds.add(existing.categoryId);
        await updateBudgetCategory(groupId, budget.month, existing.categoryId, {
          name: category.name,
          plannedAmountCents: category.amountCents,
          sortOrder: index,
        });
        resolvedCategories.push({
          id: existing.categoryId,
          name: category.name,
          amountCents: category.amountCents,
        });
        continue;
      }

      const created = await createBudgetCategory(groupId, budget.month, {
        name: category.name,
        plannedAmountCents: category.amountCents,
        sortOrder: index,
      });

      retainedCategoryIds.add(created.categoryId);
      resolvedCategories.push({
        id: created.categoryId,
        name: created.name,
        amountCents: created.plannedAmountCents,
      });
    }

    for (const existing of existingCategories) {
      if (retainedCategoryIds.has(existing.categoryId)) {
        continue;
      }

      await deleteBudgetCategory(groupId, budget.month, existing.categoryId);
    }

    return {
      ...budget,
      categories: resolvedCategories,
      updatedAt: new Date().toISOString(),
    };
  },
};

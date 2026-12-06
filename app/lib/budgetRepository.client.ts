import { isMonthlyBudget, type MonthlyBudget } from "./budgets";

export interface BudgetRepository {
  list(): Promise<MonthlyBudget[]>;
  save(budget: MonthlyBudget): Promise<void>;
}

const STORAGE_KEY = "teamBudget.monthlyBudgets.v1";

function readBudgets(): MonthlyBudget[] {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === null) {
    return [];
  }

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isMonthlyBudget)) {
    throw new Error("Saved budgets have an invalid format.");
  }

  return parsed;
}

export const localBudgetRepository: BudgetRepository = {
  async list() {
    return readBudgets();
  },

  async save(budget) {
    if (!isMonthlyBudget(budget)) {
      throw new Error("Cannot save an invalid monthly budget.");
    }

    const budgets = readBudgets();
    const existingIndex = budgets.findIndex(
      (savedBudget) => savedBudget.month === budget.month,
    );

    if (existingIndex === -1) {
      budgets.push(budget);
    } else {
      budgets[existingIndex] = budget;
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(budgets));
  },
};

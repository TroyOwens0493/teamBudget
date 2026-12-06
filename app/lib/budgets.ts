export interface BudgetCategory {
  id: string;
  name: string;
  amountCents: number;
}

export interface MonthlyBudget {
  month: string;
  incomeCents: number;
  categories: BudgetCategory[];
  updatedAt: string;
}

export type BudgetStatus = "balanced" | "under-budget" | "over-budget";

export interface BudgetTotals {
  assignedCents: number;
  remainingCents: number;
  status: BudgetStatus;
}

export function parseMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) {
    return null;
  }

  const [whole = "0", fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatMoneyInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function calculateBudgetTotals(
  incomeCents: number,
  categories: Pick<BudgetCategory, "amountCents">[],
): BudgetTotals {
  const assignedCents = categories.reduce(
    (total, category) => total + category.amountCents,
    0,
  );
  const remainingCents = incomeCents - assignedCents;

  return {
    assignedCents,
    remainingCents,
    status:
      remainingCents === 0
        ? "balanced"
        : remainingCents > 0
          ? "under-budget"
          : "over-budget",
  };
}

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function isMonthlyBudget(value: unknown): value is MonthlyBudget {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const budget = value as Partial<MonthlyBudget>;
  return (
    typeof budget.month === "string" &&
    /^\d{4}-\d{2}$/.test(budget.month) &&
    Number.isSafeInteger(budget.incomeCents) &&
    (budget.incomeCents ?? -1) >= 0 &&
    typeof budget.updatedAt === "string" &&
    Array.isArray(budget.categories) &&
    budget.categories.every(
      (category) =>
        typeof category.id === "string" &&
        typeof category.name === "string" &&
        category.name.trim().length > 0 &&
        Number.isSafeInteger(category.amountCents) &&
        category.amountCents >= 0,
    )
  );
}

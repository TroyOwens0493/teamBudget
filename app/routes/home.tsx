import { type FormEvent, useEffect, useMemo, useState } from "react";
import type { Route } from "./+types/home";
import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { AuthenticatedHeader } from "~/components/navigation/AuthenticatedHeader";
import {
  calculateBudgetTotals,
  formatCurrency,
  formatMoneyInput,
  parseMoneyInput,
  type BudgetCategory,
  type MonthlyBudget,
} from "../lib/budgets";
import { firestoreBudgetRepository } from "../lib/budgetRepository.client";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Monthly budget | Team Budget" },
    {
      name: "description",
      content: "Plan your monthly income and give every dollar a purpose.",
    },
  ];
}

interface EditableCategory {
  id: string;
  name: string;
  amount: string;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return "";
  }

  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function newId(): string {
  return crypto.randomUUID();
}

function toEditableCategories(
  categories: BudgetCategory[] | undefined,
): EditableCategory[] {
  return (categories ?? []).map((category) => ({
    id: category.id,
    name: category.name,
    amount: formatMoneyInput(category.amountCents),
  }));
}

export default function Home() {
  const { user } = useAuth();
  const [month, setMonth] = useState("");
  const [income, setIncome] = useState("0.00");
  const [categories, setCategories] = useState<EditableCategory[]>([]);
  const [savedBudgets, setSavedBudgets] = useState<MonthlyBudget[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setMonth(currentMonth());
  }, []);

  useEffect(() => {
    if (!month || !user?.uid) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError("");

    void firestoreBudgetRepository
      .list(user.uid)
      .then((budgets) => {
        if (cancelled) {
          return;
        }

        const sortedBudgets = [...budgets].sort((a, b) =>
          b.month.localeCompare(a.month),
        );
        const selectedBudget = sortedBudgets.find(
          (budget) => budget.month === month,
        );

        setSavedBudgets(sortedBudgets);
        setIncome(
          selectedBudget ? formatMoneyInput(selectedBudget.incomeCents) : "0.00",
        );
        setCategories(toEditableCategories(selectedBudget?.categories));
        setIsSaved(Boolean(selectedBudget));
        setSaveMessage("");
        setSaveError("");
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load saved budgets.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [month, reloadKey, user?.uid]);

  const incomeCents = parseMoneyInput(income);
  const parsedCategories = useMemo(
    () =>
      categories.map((category) => ({
        ...category,
        amountCents: parseMoneyInput(category.amount),
      })),
    [categories],
  );
  const validParsedCategories = parsedCategories.filter(
    (category): category is typeof category & { amountCents: number } =>
      category.amountCents !== null,
  );
  const budgetCategories: BudgetCategory[] | null =
    validParsedCategories.length === categories.length
      ? validParsedCategories.map((category) => ({
          id: category.id,
          name: category.name.trim(),
          amountCents: category.amountCents,
        }))
      : null;
  const amountsAreValid =
    incomeCents !== null && budgetCategories !== null;
  const totals = amountsAreValid && incomeCents !== null
    ? calculateBudgetTotals(incomeCents, validParsedCategories)
    : null;
  const canSave = amountsAreValid && !isLoading && !isSaving;

  function updateCategory(
    id: string,
    field: "name" | "amount",
    value: string,
  ) {
    setCategories((existing) =>
      existing.map((category) =>
        category.id === id ? { ...category, [field]: value } : category,
      ),
    );
    setIsSaved(false);
    setSaveMessage("");
    setSaveError("");
  }

  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) {
      return;
    }

    setCategories((existing) => [
      ...existing,
      { id: newId(), name, amount: "0.00" },
    ]);
    setNewCategoryName("");
    setIsSaved(false);
    setSaveMessage("");
    setSaveError("");
  }

  function removeCategory(id: string) {
    setCategories((existing) =>
      existing.filter((category) => category.id !== id),
    );
    setIsSaved(false);
    setSaveMessage("");
    setSaveError("");
  }

  async function saveBudget() {
    if (!user?.uid || !canSave || incomeCents === null || budgetCategories === null) {
      return;
    }

    const invalidName = categories.some(
      (category) => category.name.trim().length === 0,
    );
    if (invalidName) {
      setSaveError("Every category needs a name.");
      return;
    }

    const budget: MonthlyBudget = {
      month,
      incomeCents,
      categories: budgetCategories,
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setSaveError("");
    setSaveMessage("");
    try {
      const savedBudget = await firestoreBudgetRepository.save(user.uid, budget);
      setSavedBudgets((existing) =>
        [savedBudget, ...existing.filter((saved) => saved.month !== month)].sort(
          (a, b) => b.month.localeCompare(a.month),
        ),
      );
      setCategories(toEditableCategories(savedBudget.categories));
      setIsSaved(true);
      setSaveMessage(`${monthLabel(month)} budget saved.`);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save this budget.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  const statusLabel =
    totals?.status === "balanced"
      ? "Every dollar is assigned"
      : totals?.status === "over-budget"
        ? "Over budget"
        : "Money left to assign";

  return (
    <ProtectedRouteGate>
      <main className="app-shell">
      <AuthenticatedHeader />

      <section className="page-heading" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">YOUR PLAN, YOUR PACE</p>
          <h1 id="page-title">Monthly budget</h1>
          <p className="page-description">
            Give every dollar a purpose, one month at a time.
          </p>
        </div>
        <div className="month-picker">
          <label htmlFor="budget-month">Budget month</label>
          <input
            id="budget-month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            disabled={isLoading || isSaving}
          />
        </div>
      </section>

      {loadError ? (
        <div className="notice notice-error" role="alert">
          <span>{loadError}</span>
          <button
            className="text-button"
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : null}

      <section className="summary-grid" aria-label="Budget summary">
        <article className="summary-card income-card">
          <div className="summary-card-heading">
            <label htmlFor="monthly-income">Monthly income</label>
            <span className="summary-icon" aria-hidden="true">
              +
            </span>
          </div>
          <div className="money-input-wrap">
            <span aria-hidden="true">$</span>
            <input
              id="monthly-income"
              inputMode="decimal"
              aria-describedby="income-help"
              value={income}
              onChange={(event) => {
                setIncome(event.target.value);
                setIsSaved(false);
                setSaveMessage("");
                setSaveError("");
              }}
              disabled={isLoading || isSaving}
            />
          </div>
          <p id="income-help" className="summary-caption">
            Planned take-home income
          </p>
        </article>

        <article className="summary-card">
          <div className="summary-card-heading">
            <span>Assigned</span>
            <span className="summary-icon assigned-icon" aria-hidden="true">
              =
            </span>
          </div>
          <strong className="summary-amount">
            {totals ? formatCurrency(totals.assignedCents) : "—"}
          </strong>
          <p className="summary-caption">Across {categories.length} categories</p>
        </article>

        <article
          className={`summary-card balance-card ${totals ? totals.status : ""}`}
        >
          <div className="summary-card-heading">
            <span>{totals?.status === "over-budget" ? "Over by" : "Remaining"}</span>
            <span className="summary-icon balance-icon" aria-hidden="true">
              ↗
            </span>
          </div>
          <strong className="summary-amount">
            {totals ? formatCurrency(Math.abs(totals.remainingCents)) : "—"}
          </strong>
          <p className="summary-caption">{totals ? statusLabel : "Check your amounts"}</p>
        </article>
      </section>

      <section className="budget-workspace" aria-labelledby="categories-title">
        <div className="workspace-heading">
          <div>
            <p className="eyebrow">{monthLabel(month).toUpperCase()}</p>
            <h2 id="categories-title">Budget categories</h2>
          </div>
          <div className={`save-state ${isSaved ? "is-saved" : ""}`}>
            <span className="save-state-dot" aria-hidden="true" />
            {isLoading
              ? "Loading"
              : isSaved
                ? "Saved"
                : savedBudgets.some((budget) => budget.month === month)
                  ? "Unsaved changes"
                  : "Not saved"}
          </div>
        </div>

        {categories.length === 0 && !isLoading ? (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">
              $
            </span>
            <h3>Start with a blank slate</h3>
            <p>Add your first category to begin assigning your income.</p>
          </div>
        ) : (
          <div className="category-list">
            {categories.map((category, index) => {
              const parsedAmount = parseMoneyInput(category.amount);
              return (
                <div className="category-row" key={category.id}>
                  <span className="category-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <label className="category-name-label">
                    <span className="sr-only">Category name</span>
                    <input
                      value={category.name}
                      onChange={(event) =>
                        updateCategory(category.id, "name", event.target.value)
                      }
                      aria-label={`Category ${index + 1} name`}
                      placeholder="Category name"
                      disabled={isLoading || isSaving}
                    />
                  </label>
                  <label className="category-amount-label">
                    <span className="sr-only">Amount for {category.name}</span>
                    <span aria-hidden="true">$</span>
                    <input
                      inputMode="decimal"
                      value={category.amount}
                      onChange={(event) =>
                        updateCategory(category.id, "amount", event.target.value)
                      }
                      aria-label={`Amount for ${category.name || `category ${index + 1}`}`}
                      aria-invalid={parsedAmount === null}
                      disabled={isLoading || isSaving}
                    />
                  </label>
                  <button
                    className="remove-button"
                    type="button"
                    onClick={() => removeCategory(category.id)}
                    aria-label={`Remove ${category.name || `category ${index + 1}`}`}
                    disabled={isLoading || isSaving}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form className="add-category-form" onSubmit={addCategory}>
          <label className="sr-only" htmlFor="new-category">
            New category name
          </label>
          <input
            id="new-category"
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            placeholder="Add a category, like groceries or rent"
            disabled={isLoading || isSaving}
          />
          <button
            className="add-button"
            type="submit"
            disabled={isLoading || isSaving || !newCategoryName.trim()}
          >
            <span aria-hidden="true">+</span> Add category
          </button>
        </form>

        <div className="workspace-footer">
          <div className="saved-budgets">
            <label htmlFor="saved-budgets">Open a saved month</label>
            <select
              id="saved-budgets"
              value={
                savedBudgets.some((budget) => budget.month === month) ? month : ""
              }
              onChange={(event) => {
                if (event.target.value) {
                  setMonth(event.target.value);
                }
              }}
              disabled={isLoading || isSaving || savedBudgets.length === 0}
            >
              <option value="">
                {savedBudgets.length === 0 ? "No saved budgets yet" : "Choose a month"}
              </option>
              {savedBudgets.map((budget) => (
                <option key={budget.month} value={budget.month}>
                  {monthLabel(budget.month)}
                </option>
              ))}
            </select>
          </div>
          <button
            className="save-button"
            type="button"
            onClick={saveBudget}
            disabled={!canSave}
          >
            {isSaving
              ? "Saving…"
              : savedBudgets.some((budget) => budget.month === month)
                ? "Save changes"
                : "Save budget"}
          </button>
        </div>

        {incomeCents === null ? (
          <p className="field-error" role="alert">
            Enter a valid non-negative amount with up to two decimal places for income.
          </p>
        ) : null}
        {parsedCategories.some((category) => category.amountCents === null) ? (
          <p className="field-error" role="alert">
            Each category amount must be a non-negative amount with up to two decimal
            places.
          </p>
        ) : null}
        {saveError ? (
          <p className="field-error" role="alert">
            {saveError}
          </p>
        ) : null}
        {saveMessage ? (
          <p className="success-message" role="status">
            {saveMessage}
          </p>
        ) : null}
      </section>

      <footer className="page-footer">
        <span>Plan intentionally. Adjust anytime.</span>
        <span>Amounts are stored as whole cents for accurate totals.</span>
      </footer>
      </main>
    </ProtectedRouteGate>
  );
}

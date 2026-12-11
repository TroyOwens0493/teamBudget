import { type CSSProperties, type FormEvent, useEffect, useMemo, useState } from "react";
import type { Route } from "./+types/home";

import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { MonthPicker } from "~/components/inputs/MonthPicker";
import { AuthenticatedHeader } from "~/components/navigation/AuthenticatedHeader";
import { firestoreBudgetRepository } from "~/lib/budgetRepository.client";
import {
  calculateBudgetTotals,
  formatCurrency,
  formatMoneyInput,
  parseMoneyInput,
  type BudgetCategory,
  type MonthlyBudget,
} from "~/lib/budgets";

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

interface MonthDraftSnapshot {
  month: string;
  income: string;
  categories: EditableCategory[];
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(year, value - 1 + offset, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string, format: "long" | "short" = "long"): string {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return "";
  }

  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", {
    month: format,
    year: "numeric",
  });
}

function newId(): string {
  return crypto.randomUUID();
}

function toEditableCategories(categories: BudgetCategory[] | undefined): EditableCategory[] {
  return (categories ?? []).map((category) => ({
    id: category.id,
    name: category.name,
    amount: formatMoneyInput(category.amountCents),
  }));
}

function snapshotsEqual(left: MonthDraftSnapshot, right: MonthDraftSnapshot): boolean {
  if (left.month !== right.month || left.income !== right.income) {
    return false;
  }

  if (left.categories.length !== right.categories.length) {
    return false;
  }

  return left.categories.every((category, index) => {
    const candidate = right.categories[index];
    return (
      category.id === candidate?.id &&
      category.name === candidate?.name &&
      category.amount === candidate?.amount
    );
  });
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
  const [loadedSnapshot, setLoadedSnapshot] = useState<MonthDraftSnapshot | null>(null);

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

        const sortedBudgets = [...budgets].sort((a, b) => b.month.localeCompare(a.month));
        const selectedBudget = sortedBudgets.find((entry) => entry.month === month);

        const nextIncome = selectedBudget ? formatMoneyInput(selectedBudget.incomeCents) : "0.00";
        const nextCategories = toEditableCategories(selectedBudget?.categories);

        setSavedBudgets(sortedBudgets);
        setIncome(nextIncome);
        setCategories(nextCategories);
        setIsSaved(Boolean(selectedBudget));
        setLoadedSnapshot({
          month,
          income: nextIncome,
          categories: nextCategories,
        });
        setSaveMessage("");
        setSaveError("");
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Could not load saved budgets.");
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
    [categories]
  );

  const validParsedCategories = parsedCategories.filter(
    (category): category is typeof category & { amountCents: number } => category.amountCents !== null
  );

  const budgetCategories: BudgetCategory[] | null =
    validParsedCategories.length === categories.length
      ? validParsedCategories.map((category) => ({
          id: category.id,
          name: category.name.trim(),
          amountCents: category.amountCents,
        }))
      : null;

  const amountsAreValid = incomeCents !== null && budgetCategories !== null;

  const totals = amountsAreValid && incomeCents !== null
    ? calculateBudgetTotals(incomeCents, validParsedCategories)
    : null;

  const canSave = amountsAreValid && !isLoading && !isSaving;

  const hasUnsavedChanges = useMemo(() => {
    if (!loadedSnapshot || !month || isLoading || isSaving) {
      return false;
    }

    return !snapshotsEqual(loadedSnapshot, {
      month,
      income,
      categories,
    });
  }, [categories, income, isLoading, isSaving, loadedSnapshot, month]);

  const allocationGradient = useMemo(() => {
    if (!budgetCategories || budgetCategories.length === 0) {
      return "conic-gradient(#e8ebe6 0% 100%)";
    }

    const palette = ["#397e66", "#dfaa55", "#7893a8", "#c87961", "#8275a8", "#7d9c64", "#d4809b", "#9d8b72"];
    const total = budgetCategories.reduce((sum, item) => sum + item.amountCents, 0);
    if (total <= 0) {
      return "conic-gradient(#e8ebe6 0% 100%)";
    }

    let start = 0;
    const segments = budgetCategories.map((item, index) => {
      const end = start + (item.amountCents / total) * 100;
      const segment = `${palette[index % palette.length]} ${start}% ${end}%`;
      start = end;
      return segment;
    });

    return `conic-gradient(${segments.join(", ")})`;
  }, [budgetCategories]);

  const trendData = useMemo(() => {
    const draftBudget =
      incomeCents !== null && budgetCategories
        ? {
            month,
            incomeCents,
            categories: budgetCategories,
            updatedAt: new Date().toISOString(),
          }
        : null;

    const map = new Map(savedBudgets.map((entry) => [entry.month, entry]));
    if (draftBudget) {
      map.set(month, draftBudget);
    }

    return [...map.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6)
      .map((entry) => {
        const assigned = entry.categories.reduce((sum, category) => sum + category.amountCents, 0);
        const utilization = entry.incomeCents > 0 ? Math.min(1, assigned / entry.incomeCents) : 0;
        return {
          month: entry.month,
          incomeCents: entry.incomeCents,
          assignedCents: assigned,
          utilization,
        };
      });
  }, [budgetCategories, incomeCents, month, savedBudgets]);

  function updateCategory(id: string, field: "name" | "amount", value: string) {
    setCategories((existing) =>
      existing.map((category) => (category.id === id ? { ...category, [field]: value } : category))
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

    setCategories((existing) => [...existing, { id: newId(), name, amount: "0.00" }]);
    setNewCategoryName("");
    setIsSaved(false);
    setSaveMessage("");
    setSaveError("");
  }

  function removeCategory(id: string) {
    setCategories((existing) => existing.filter((category) => category.id !== id));
    setIsSaved(false);
    setSaveMessage("");
    setSaveError("");
  }

  async function saveBudget() {
    if (!user?.uid || !canSave || incomeCents === null || budgetCategories === null) {
      return;
    }

    const invalidName = categories.some((category) => category.name.trim().length === 0);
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
        [savedBudget, ...existing.filter((saved) => saved.month !== month)].sort((a, b) => b.month.localeCompare(a.month))
      );
      const savedCategories = toEditableCategories(savedBudget.categories);
      setCategories(savedCategories);
      setLoadedSnapshot({
        month,
        income: formatMoneyInput(savedBudget.incomeCents),
        categories: savedCategories,
      });
      setIsSaved(true);
      setSaveMessage(`${monthLabel(month)} budget saved.`);
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : "Could not save this budget.");
    } finally {
      setIsSaving(false);
    }
  }

  function requestMonthChange(nextMonth: string) {
    if (!nextMonth || nextMonth === month || isLoading || isSaving) {
      return;
    }

    if (hasUnsavedChanges) {
      const shouldContinue = window.confirm(
        "You have unsaved budget changes for this month. Switch months and discard those edits?"
      );
      if (!shouldContinue) {
        return;
      }
    }

    setMonth(nextMonth);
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
            <p className="page-description">Give every dollar a purpose, one month at a time.</p>
            <div className="month-controls" aria-label="Month navigation">
              <button
                type="button"
                className="month-control-button"
                onClick={() => requestMonthChange(shiftMonth(month || currentMonth(), -1))}
                disabled={isLoading || isSaving}
              >
                Previous month
              </button>
              <button
                type="button"
                className="month-control-button"
                onClick={() => requestMonthChange(shiftMonth(month || currentMonth(), 1))}
                disabled={isLoading || isSaving}
              >
                Next month
              </button>
            </div>
          </div>
          <MonthPicker
            id="budget-month"
            label="Budget month"
            value={month}
            onChange={requestMonthChange}
            disabled={isLoading || isSaving}
          />
        </section>

        {loadError ? (
          <div className="notice notice-error" role="alert">
            <span>{loadError}</span>
            <button className="text-button" type="button" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </button>
          </div>
        ) : null}

        <section className="summary-grid" aria-label="Budget summary">
          <article className="summary-card income-card">
            <div className="summary-card-heading">
              <label htmlFor="monthly-income">Monthly income</label>
              <span className="summary-icon" aria-hidden="true">+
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
            <p id="income-help" className="summary-caption">Planned take-home income</p>
          </article>

          <article className="summary-card">
            <div className="summary-card-heading">
              <span>Assigned</span>
              <span className="summary-icon assigned-icon" aria-hidden="true">=
              </span>
            </div>
            <strong className="summary-amount">{totals ? formatCurrency(totals.assignedCents) : "—"}</strong>
            <p className="summary-caption">Across {categories.length} categories</p>
          </article>

          <article className={`summary-card balance-card ${totals ? totals.status : ""}`}>
            <div className="summary-card-heading">
              <span>{totals?.status === "over-budget" ? "Over by" : "Remaining"}</span>
              <span className="summary-icon balance-icon" aria-hidden="true">↗
              </span>
            </div>
            <strong className="summary-amount">
              {totals ? formatCurrency(Math.abs(totals.remainingCents)) : "—"}
            </strong>
            <p className="summary-caption">{totals ? statusLabel : "Check your amounts"}</p>
          </article>
        </section>

        <section className="budget-layout" aria-label="Budget workspace and insights">
          <section className="budget-workspace" aria-labelledby="categories-title">
            <div className="workspace-heading">
              <div>
                <p className="eyebrow">{monthLabel(month, "long").toUpperCase()}</p>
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
                <span className="empty-state-icon" aria-hidden="true">$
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
                      <span className="category-number">{String(index + 1).padStart(2, "0")}</span>
                      <label className="category-name-label">
                        <span className="sr-only">Category name</span>
                        <input
                          value={category.name}
                          onChange={(event) => updateCategory(category.id, "name", event.target.value)}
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
                          onChange={(event) => updateCategory(category.id, "amount", event.target.value)}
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
              <label className="sr-only" htmlFor="new-category">New category name</label>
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
                  value={savedBudgets.some((budget) => budget.month === month) ? month : ""}
                  onChange={(event) => {
                    if (event.target.value) {
                      requestMonthChange(event.target.value);
                    }
                  }}
                  disabled={isLoading || isSaving || savedBudgets.length === 0}
                >
                  <option value="">{savedBudgets.length === 0 ? "No saved budgets yet" : "Choose a month"}</option>
                  {savedBudgets.map((budget) => (
                    <option key={budget.month} value={budget.month}>
                      {monthLabel(budget.month)}
                    </option>
                  ))}
                </select>
              </div>
              <button className="save-button" type="button" onClick={saveBudget} disabled={!canSave}>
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
                Each category amount must be a non-negative amount with up to two decimal places.
              </p>
            ) : null}
            {saveError ? (
              <p className="field-error" role="alert">{saveError}</p>
            ) : null}
            {saveMessage ? (
              <p className="success-message" role="status">{saveMessage}</p>
            ) : null}
          </section>

          <aside className="insights-panel" aria-labelledby="insights-title">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">ALLOCATION INSIGHTS</p>
                <h2 id="insights-title">Category breakdown</h2>
              </div>
            </div>

            <div className="allocation-ring-wrap">
              <div className="allocation-ring" style={{ background: allocationGradient } as CSSProperties} aria-hidden="true" />
              <div className="allocation-list">
                {(budgetCategories ?? []).slice(0, 6).map((category, index) => {
                  const palette = ["#397e66", "#dfaa55", "#7893a8", "#c87961", "#8275a8", "#7d9c64", "#d4809b", "#9d8b72"];
                  const total = (budgetCategories ?? []).reduce((sum, item) => sum + item.amountCents, 0);
                  const percent = total > 0 ? Math.round((category.amountCents / total) * 100) : 0;

                  return (
                    <div className="allocation-row" key={category.id}>
                      <span className="allocation-label">
                        <span className="allocation-dot" style={{ background: palette[index % palette.length] } as CSSProperties} aria-hidden="true" />
                        {category.name}
                      </span>
                      <span>{percent}%</span>
                    </div>
                  );
                })}
                {(budgetCategories ?? []).length === 0 ? (
                  <p className="summary-caption">Add categories to view allocation breakdown.</p>
                ) : null}
              </div>
            </div>
          </aside>
        </section>

        <section className="trend-panel" id="analytics" aria-labelledby="trend-title">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">MONTHLY ANALYTICS</p>
              <h2 id="trend-title">Budget utilization trend</h2>
            </div>
          </div>

          <div className="trend-list">
            {trendData.map((entry) => (
              <div className="trend-item" key={entry.month}>
                <button type="button" onClick={() => requestMonthChange(entry.month)} aria-label={`Open ${monthLabel(entry.month)} budget`}>
                  <div className="trend-item-header">
                    <span className="trend-item-month">{monthLabel(entry.month, "short")}</span>
                    <span>{formatCurrency(entry.assignedCents)} / {formatCurrency(entry.incomeCents)}</span>
                  </div>
                  <div className="trend-meter" aria-hidden="true">
                    <div className="trend-meter-fill" style={{ width: `${Math.min(100, Math.round(entry.utilization * 100))}%` } as CSSProperties} />
                  </div>
                  <p className="trend-item-footer">{Math.round(entry.utilization * 100)}% allocated</p>
                </button>
              </div>
            ))}
            {trendData.length === 0 ? (
              <p className="summary-caption">Save a budget month to build trend history.</p>
            ) : null}
          </div>
        </section>

        <footer className="page-footer">
          <span>Plan intentionally. Adjust anytime.</span>
          <span>Amounts are stored as whole cents for accurate totals.</span>
        </footer>
      </main>
    </ProtectedRouteGate>
  );
}

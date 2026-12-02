import { useMemo, useState } from "react";

import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import {
  calculateRemainingCents,
  calculateTotalAllocatedCents,
  centsToDollars,
  createBudgetCategory,
  createBudgetGroup,
  deleteBudgetCategory,
  dollarsToCents,
  initializeMonthlyBudget,
  isFullyAllocated,
  isOverAllocated,
  listBudgetCategories,
  listMonthlyBudgetHistory,
  listMonthlyBudgets,
  listMyBudgetGroups,
  toDatabaseServiceError,
  updateBudgetCategory,
  updateMonthlyIncome,
} from "~/lib/firestore-services";
import type { BudgetGroupSummary } from "~/lib/firestore-services/budget-groups.client";
import type { BudgetCategory, MonthlyBudget } from "~/models/firestore";

function defaultMonth(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

function errorToMessage(error: unknown): string {
  return toDatabaseServiceError(error, "Operation failed.").message;
}

export default function FirestoreDevTestRoute() {
  const { user } = useAuth();
  const [message, setMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [groupName, setGroupName] = useState<string>("");
  const [groups, setGroups] = useState<BudgetGroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");

  const [monthId, setMonthId] = useState<string>(defaultMonth());
  const [incomeInput, setIncomeInput] = useState<string>("0.00");
  const [budgets, setBudgets] = useState<MonthlyBudget[]>([]);
  const [history, setHistory] = useState<MonthlyBudget[]>([]);

  const [categoryName, setCategoryName] = useState<string>("");
  const [categoryAmount, setCategoryAmount] = useState<string>("0.00");
  const [categories, setCategories] = useState<BudgetCategory[]>([]);
  const [editingCategoryId, setEditingCategoryId] = useState<string>("");
  const [editingCategoryName, setEditingCategoryName] = useState<string>("");
  const [editingCategoryAmount, setEditingCategoryAmount] = useState<string>("0.00");

  const selectedBudget = useMemo(() => budgets.find((budget) => budget.monthId === monthId) ?? null, [budgets, monthId]);

  const allocation = useMemo(() => {
    if (!selectedBudget) {
      return null;
    }

    const allocated = calculateTotalAllocatedCents(categories.map((category) => category.plannedAmountCents));
    const remaining = calculateRemainingCents(selectedBudget.totalIncomeCents, allocated);

    return {
      allocated,
      remaining,
      fullyAllocated: isFullyAllocated(selectedBudget.totalIncomeCents, allocated),
      overAllocated: isOverAllocated(selectedBudget.totalIncomeCents, allocated),
    };
  }, [categories, selectedBudget]);

  const clearAlerts = () => {
    setMessage("");
    setErrorMessage("");
  };

  const requireUser = (): string => {
    if (!user?.uid) {
      throw new Error("You must be signed in.");
    }

    return user.uid;
  };

  const onCreateGroup = async () => {
    clearAlerts();

    try {
      const uid = requireUser();
      await createBudgetGroup({
        uid,
        name: groupName,
      });
      setGroupName("");
      setMessage("Budget group created.");
      await onLoadGroups();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onLoadGroups = async () => {
    clearAlerts();

    try {
      const uid = requireUser();
      const nextGroups = await listMyBudgetGroups(uid);
      setGroups(nextGroups);
      if (!selectedGroupId && nextGroups[0]) {
        setSelectedGroupId(nextGroups[0].group.groupId);
      }
      setMessage("Loaded budget groups.");
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onInitializeMonth = async () => {
    clearAlerts();

    try {
      const uid = requireUser();
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      const { created } = await initializeMonthlyBudget({
        groupId: selectedGroupId,
        monthId,
        totalIncomeCents: dollarsToCents(incomeInput),
        currencyCode: "USD",
        notes: null,
        createdByUid: uid,
      });

      setMessage(created ? "Monthly budget created." : "Monthly budget already exists.");
      await onLoadBudgets();
      await onLoadCategories();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onLoadBudgets = async () => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      const nextBudgets = await listMonthlyBudgets(selectedGroupId);
      setBudgets(nextBudgets);

      const nextHistory = await listMonthlyBudgetHistory(selectedGroupId, monthId);
      setHistory(nextHistory);
      setMessage("Loaded monthly budgets.");
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onUpdateIncome = async () => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      await updateMonthlyIncome(selectedGroupId, monthId, dollarsToCents(incomeInput));
      setMessage("Monthly income updated.");
      await onLoadBudgets();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onCreateCategory = async () => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      await createBudgetCategory(selectedGroupId, monthId, {
        name: categoryName,
        plannedAmountCents: dollarsToCents(categoryAmount),
      });
      setCategoryName("");
      setCategoryAmount("0.00");
      setMessage("Category created.");
      await onLoadCategories();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onLoadCategories = async () => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      const nextCategories = await listBudgetCategories(selectedGroupId, monthId);
      setCategories(nextCategories);
      setMessage("Loaded categories.");
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onSaveCategoryEdit = async () => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      await updateBudgetCategory(selectedGroupId, monthId, editingCategoryId, {
        name: editingCategoryName,
        plannedAmountCents: dollarsToCents(editingCategoryAmount),
      });
      setEditingCategoryId("");
      setEditingCategoryName("");
      setEditingCategoryAmount("0.00");
      setMessage("Category updated.");
      await onLoadCategories();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  const onDeleteCategory = async (categoryId: string) => {
    clearAlerts();

    try {
      if (!selectedGroupId) {
        throw new Error("Select a group first.");
      }

      await deleteBudgetCategory(selectedGroupId, monthId, categoryId);
      setMessage("Category deleted.");
      await onLoadCategories();
    } catch (error: unknown) {
      setErrorMessage(errorToMessage(error));
    }
  };

  return (
    <ProtectedRouteGate>
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        <header>
          <h1 className="text-2xl font-semibold">Firestore Dev Test</h1>
          <p className="text-sm text-gray-600">
            Development-only route for Phase 4 CRUD verification.
          </p>
        </header>

        {message ? <p className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-700">{message}</p> : null}
        {errorMessage ? <p className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">{errorMessage}</p> : null}

        <section className="space-y-3 rounded border p-4">
          <h2 className="text-lg font-medium">1) Budget groups</h2>
          <div className="flex gap-2">
            <input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="Group name"
              className="w-full rounded border px-3 py-2"
            />
            <button type="button" className="rounded bg-blue-600 px-4 py-2 text-white" onClick={onCreateGroup}>
              Create
            </button>
            <button type="button" className="rounded bg-gray-700 px-4 py-2 text-white" onClick={onLoadGroups}>
              Load Mine
            </button>
          </div>
          <select
            value={selectedGroupId}
            onChange={(event) => setSelectedGroupId(event.target.value)}
            className="w-full rounded border px-3 py-2"
          >
            <option value="">Select group</option>
            {groups.map((item) => (
              <option key={item.group.groupId} value={item.group.groupId}>
                {item.group.name} ({item.membership.role})
              </option>
            ))}
          </select>
        </section>

        <section className="space-y-3 rounded border p-4">
          <h2 className="text-lg font-medium">2) Monthly budgets</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <input
              value={monthId}
              onChange={(event) => setMonthId(event.target.value)}
              placeholder="YYYY-MM"
              className="rounded border px-3 py-2"
            />
            <input
              value={incomeInput}
              onChange={(event) => setIncomeInput(event.target.value)}
              placeholder="Income (e.g. 2500.00)"
              className="rounded border px-3 py-2"
            />
            <div className="flex gap-2">
              <button type="button" className="rounded bg-blue-600 px-3 py-2 text-white" onClick={onInitializeMonth}>
                Init Month
              </button>
              <button type="button" className="rounded bg-gray-700 px-3 py-2 text-white" onClick={onLoadBudgets}>
                Load
              </button>
            </div>
          </div>
          <button type="button" className="rounded bg-indigo-600 px-4 py-2 text-white" onClick={onUpdateIncome}>
            Update Income
          </button>

          <div className="rounded border p-3 text-sm">
            <p>
              Current month income: {selectedBudget ? `$${centsToDollars(selectedBudget.totalIncomeCents)}` : "N/A"}
            </p>
            <p>Allocated: {allocation ? `$${centsToDollars(allocation.allocated)}` : "N/A"}</p>
            <p>
              Remaining: {allocation
                ? `$${centsToDollars(Math.abs(allocation.remaining))}${allocation.remaining < 0 ? " (over)" : ""}`
                : "N/A"}
            </p>
            <p>Fully allocated: {allocation ? (allocation.fullyAllocated ? "Yes" : "No") : "N/A"}</p>
            <p>Overallocated: {allocation ? (allocation.overAllocated ? "Yes" : "No") : "N/A"}</p>
          </div>

          <div>
            <h3 className="font-medium">Budget history before {monthId}</h3>
            <ul className="list-disc pl-5 text-sm">
              {history.map((entry) => (
                <li key={entry.monthId}>
                  {entry.monthId}: ${centsToDollars(entry.totalIncomeCents)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="space-y-3 rounded border p-4">
          <h2 className="text-lg font-medium">3) Categories</h2>
          <div className="grid gap-2 md:grid-cols-3">
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="Category name"
              className="rounded border px-3 py-2"
            />
            <input
              value={categoryAmount}
              onChange={(event) => setCategoryAmount(event.target.value)}
              placeholder="Amount (e.g. 125.00)"
              className="rounded border px-3 py-2"
            />
            <div className="flex gap-2">
              <button type="button" className="rounded bg-blue-600 px-3 py-2 text-white" onClick={onCreateCategory}>
                Add
              </button>
              <button type="button" className="rounded bg-gray-700 px-3 py-2 text-white" onClick={onLoadCategories}>
                Load
              </button>
            </div>
          </div>

          <ul className="space-y-2">
            {categories.map((category) => (
              <li key={category.categoryId} className="rounded border p-3">
                {editingCategoryId === category.categoryId ? (
                  <div className="grid gap-2 md:grid-cols-3">
                    <input
                      value={editingCategoryName}
                      onChange={(event) => setEditingCategoryName(event.target.value)}
                      className="rounded border px-3 py-2"
                    />
                    <input
                      value={editingCategoryAmount}
                      onChange={(event) => setEditingCategoryAmount(event.target.value)}
                      className="rounded border px-3 py-2"
                    />
                    <div className="flex gap-2">
                      <button type="button" className="rounded bg-indigo-600 px-3 py-2 text-white" onClick={onSaveCategoryEdit}>
                        Save
                      </button>
                      <button
                        type="button"
                        className="rounded bg-gray-500 px-3 py-2 text-white"
                        onClick={() => setEditingCategoryId("")}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <p>
                      {category.name}: ${centsToDollars(category.plannedAmountCents)}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="rounded bg-indigo-600 px-3 py-2 text-white"
                        onClick={() => {
                          setEditingCategoryId(category.categoryId);
                          setEditingCategoryName(category.name);
                          setEditingCategoryAmount(centsToDollars(category.plannedAmountCents));
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="rounded bg-red-600 px-3 py-2 text-white"
                        onClick={() => onDeleteCategory(category.categoryId)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </ProtectedRouteGate>
  );
}

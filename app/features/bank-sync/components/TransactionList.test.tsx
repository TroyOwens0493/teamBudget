import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { BankTransaction } from "../types";
import { formatCategory, TransactionList } from "./TransactionList";

function transaction(overrides: Partial<BankTransaction>): BankTransaction {
  return {
    id: "tx",
    itemId: "item",
    accountId: "acc",
    date: "2026-11-20",
    name: "RAW NAME",
    merchantName: null,
    amountCents: 1250,
    currency: "USD",
    pending: false,
    category: "FOOD_AND_DRINK",
    categoryDetailed: null,
    ...overrides,
  };
}

describe("TransactionList", () => {
  it("shows a message when there are no transactions", () => {
    render(<TransactionList transactions={[]} />);
    expect(screen.getByText(/no transactions yet/i)).toBeInTheDocument();
  });

  it("shows spending, income, and pending transactions", () => {
    render(
      <TransactionList
        transactions={[
          transaction({ id: "a", merchantName: "Corner Cafe", pending: true }),
          transaction({ id: "b", name: "PAYROLL", amountCents: -250000, category: "INCOME" }),
        ]}
      />,
    );

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);

    const spending = within(rows[0]);
    expect(spending.getByText("Corner Cafe")).toBeInTheDocument();
    expect(spending.getByText("Pending")).toBeInTheDocument();
    expect(spending.getByText("Food and drink")).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("−$12.50");
    expect(rows[0]).toHaveTextContent("Nov 20, 2026");

    const income = within(rows[1]);
    expect(income.getByText("PAYROLL")).toBeInTheDocument();
    expect(income.queryByText("Pending")).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("+$2,500.00");
  });
});

describe("formatCategory", () => {
  it("turns Plaid category IDs into readable text", () => {
    expect(formatCategory("GENERAL_MERCHANDISE")).toBe("General merchandise");
    expect(formatCategory(null)).toBe("Uncategorized");
  });
});

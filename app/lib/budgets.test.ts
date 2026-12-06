import { describe, expect, it } from "vitest";
import {
  calculateBudgetTotals,
  parseMoneyInput,
} from "./budgets";

describe("parseMoneyInput", () => {
  it.each([
    ["0", 0],
    ["14.5", 1450],
    ["14.50", 1450],
    [".09", 9],
    [" 1200.00 ", 120000],
  ])("converts %s to whole cents", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });

  it.each(["", "-1", "1.234", "1e3", "abc", "90071992547410"])(
    "rejects invalid amount %s",
    (input) => {
      expect(parseMoneyInput(input)).toBeNull();
    },
  );
});

describe("calculateBudgetTotals", () => {
  it("reports money left to assign", () => {
    expect(
      calculateBudgetTotals(100_000, [
        { amountCents: 45_000 },
        { amountCents: 25_000 },
      ]),
    ).toEqual({
      assignedCents: 70_000,
      remainingCents: 30_000,
      status: "under-budget",
    });
  });

  it("distinguishes a balanced plan from an over-budget plan", () => {
    expect(calculateBudgetTotals(100, [{ amountCents: 100 }]).status).toBe(
      "balanced",
    );
    expect(calculateBudgetTotals(100, [{ amountCents: 101 }])).toEqual({
      assignedCents: 101,
      remainingCents: -1,
      status: "over-budget",
    });
  });
});

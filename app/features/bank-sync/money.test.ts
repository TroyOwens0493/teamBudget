import { describe, expect, it } from "vitest";

import { formatCents, toCents, toCentsOrNull } from "./money";

describe("toCents", () => {
  it("rounds away floating point error", () => {
    expect(toCents(10.29)).toBe(1029);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(-4.35)).toBe(-435);
    expect(toCents(0)).toBe(0);
  });

  it("keeps null balances as null", () => {
    expect(toCentsOrNull(null)).toBeNull();
    expect(toCentsOrNull(undefined)).toBeNull();
    expect(toCentsOrNull(1.5)).toBe(150);
  });
});

describe("formatCents", () => {
  it("formats cents as dollars", () => {
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(-500)).toBe("-$5.00");
    expect(formatCents(100, null)).toBe("$1.00");
  });

  it("uses the transaction's currency", () => {
    expect(formatCents(1000, "CAD")).toBe("CA$10.00");
  });
});

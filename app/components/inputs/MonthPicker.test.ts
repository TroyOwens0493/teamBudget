import { describe, expect, it } from "vitest";

import {
  formatMonthLabel,
  monthKeyFromDate,
  parseMonthKey,
  shiftMonthByYears,
  toMonthKey,
} from "./MonthPicker";

describe("MonthPicker date helpers", () => {
  it("parses and formats month keys", () => {
    expect(parseMonthKey("2026-03")).toEqual({ year: 2026, monthIndex: 2 });
    expect(toMonthKey(2026, 2)).toBe("2026-03");
    expect(formatMonthLabel("2026-03")).toBe("March 2026");
  });

  it("rejects malformed or out-of-range month keys", () => {
    expect(parseMonthKey("2026-13")).toBeNull();
    expect(parseMonthKey("2026-00")).toBeNull();
    expect(parseMonthKey("26-03")).toBeNull();
  });

  it("shifts month keys by years without changing month", () => {
    expect(shiftMonthByYears("2026-11", -1)).toBe("2025-11");
    expect(shiftMonthByYears("2026-11", 2)).toBe("2028-11");
  });

  it("builds month key from Date", () => {
    expect(monthKeyFromDate(new Date(2026, 11, 1))).toBe("2026-12");
  });
});

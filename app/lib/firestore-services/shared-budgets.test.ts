import { describe, expect, it } from "vitest";

import { SharedBudgetConflictError } from "./shared-budgets.client";

describe("shared budget concurrency", () => {
  it("reports a conflict when the shared budget revision changed", () => {
    const error = new SharedBudgetConflictError();
    expect(error.name).toBe("SharedBudgetConflictError");
    expect(error.message).toContain("changed while you were editing");
  });

  it("can distinguish conflict errors from ordinary save failures", () => {
    const conflict = new SharedBudgetConflictError();
    const ordinary = new Error("network unavailable");
    expect(conflict).toBeInstanceOf(SharedBudgetConflictError);
    expect(ordinary).not.toBeInstanceOf(SharedBudgetConflictError);
  });
});

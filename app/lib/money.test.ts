import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateRemainingCents,
  calculateTotalAllocatedCents,
  centsToDollars,
  dollarsToCents,
  isFullyAllocated,
  isOverAllocated,
} from "~/lib/money";
import { DatabaseServiceError } from "~/lib/firestore-errors";

function assertInvalidInput(action: () => unknown): void {
  assert.throws(action, (error: unknown) => {
    return error instanceof DatabaseServiceError && error.code === "invalid-input";
  });
}

test("dollar-to-cent conversion uses integer cents", () => {
  assert.equal(dollarsToCents("0.01"), 1);
  assert.equal(dollarsToCents("19.99"), 1999);
  assert.equal(dollarsToCents("1250"), 125000);
  assert.equal(dollarsToCents(42.5), 4250);
  assert.equal(centsToDollars(1999), "19.99");
});

test("invalid, negative, and imprecise monetary inputs are rejected", () => {
  assertInvalidInput(() => dollarsToCents("-1.00"));
  assertInvalidInput(() => dollarsToCents("abc"));
  assertInvalidInput(() => dollarsToCents("1.234"));
  assertInvalidInput(() => dollarsToCents(""));
  assertInvalidInput(() => dollarsToCents(Number.NaN));
  assertInvalidInput(() => dollarsToCents(Number.POSITIVE_INFINITY));
  assertInvalidInput(() => dollarsToCents(Number.NEGATIVE_INFINITY));
  assert.equal(centsToDollars(Number.MAX_SAFE_INTEGER), (Number.MAX_SAFE_INTEGER / 100).toFixed(2));
  assertInvalidInput(() => centsToDollars(-1));
});

test("unsafe monetary values are rejected", () => {
  assertInvalidInput(() => dollarsToCents("9007199254740992"));
  assertInvalidInput(() => centsToDollars(Number.MAX_SAFE_INTEGER + 1));
  assertInvalidInput(() => centsToDollars(Number.NaN));
});

test("allocated total and remaining balance calculations are correct", () => {
  assert.equal(calculateTotalAllocatedCents([1, 1999, 5000]), 7000);
  assert.equal(calculateRemainingCents(10000, 7000), 3000);
  assert.equal(calculateRemainingCents(7000, 10000), -3000);
  assert.equal(calculateRemainingCents(1999, 1999), 0);
});

test("fully allocated and overallocated states are detected", () => {
  assert.equal(isFullyAllocated(10000, 10000), true);
  assert.equal(isFullyAllocated(10000, 9999), false);
  assert.equal(isOverAllocated(10000, 10001), true);
  assert.equal(isOverAllocated(10000, 10000), false);
});

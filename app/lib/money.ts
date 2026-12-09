import { throwInvalidInput } from "~/lib/firestore-errors";

const MAX_CENTS = Number.MAX_SAFE_INTEGER;

function assertSafeCents(cents: number): void {
  if (!Number.isSafeInteger(cents)) {
    throwInvalidInput("Monetary amount is outside supported range.");
  }

  if (cents < 0) {
    throwInvalidInput("Monetary amount cannot be negative.");
  }
}

export function dollarsToCents(input: string | number): number {
  const normalized = typeof input === "number" ? input.toFixed(2) : input.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);

  if (!match) {
    throwInvalidInput("Enter a valid dollar amount with up to 2 decimal places.");
  }

  const wholePart = Number(match[1]);
  const decimalPart = Number((match[2] ?? "").padEnd(2, "0") || "0");

  if (!Number.isFinite(wholePart) || !Number.isFinite(decimalPart)) {
    throwInvalidInput("Dollar amount must be finite.");
  }

  const cents = wholePart * 100 + decimalPart;
  assertSafeCents(cents);

  return cents;
}

export function centsToDollars(cents: number): string {
  assertSafeCents(cents);
  return (cents / 100).toFixed(2);
}

export function calculateTotalAllocatedCents(categoryAmounts: readonly number[]): number {
  const total = categoryAmounts.reduce((sum, amount) => {
    assertSafeCents(amount);
    return sum + amount;
  }, 0);

  assertSafeCents(total);
  return total;
}

export function calculateRemainingCents(totalIncomeCents: number, allocatedCents: number): number {
  assertSafeCents(totalIncomeCents);
  assertSafeCents(allocatedCents);

  const remaining = totalIncomeCents - allocatedCents;

  if (!Number.isSafeInteger(remaining)) {
    throwInvalidInput("Calculated amount is outside supported range.");
  }

  return remaining;
}

export function isFullyAllocated(totalIncomeCents: number, allocatedCents: number): boolean {
  return calculateRemainingCents(totalIncomeCents, allocatedCents) === 0;
}

export function isOverAllocated(totalIncomeCents: number, allocatedCents: number): boolean {
  return calculateRemainingCents(totalIncomeCents, allocatedCents) < 0;
}

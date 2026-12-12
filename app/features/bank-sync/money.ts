/** Converts a decimal dollar amount from Plaid into integer cents. */
export function toCents(amount: number): number {
  // Plaid amounts have at most two decimal places, but floating point can
  // store 10.29 as 10.289999…, so round instead of truncating.
  return Math.round(amount * 100);
}

/** Converts a nullable Plaid balance into cents. */
export function toCentsOrNull(amount: number | null | undefined): number | null {
  return amount === null || amount === undefined ? null : toCents(amount);
}

/** Formats integer cents as currency, for example 123456 → "$1,234.56". */
export function formatCents(cents: number, currency: string | null = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
  }).format(cents / 100);
}

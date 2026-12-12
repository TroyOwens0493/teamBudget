/**
 * Bank sync types that are safe to send to the browser.
 *
 * Money is stored as integer cents so that sums are exact. Plaid's sign
 * convention is kept: a positive amount is money leaving the account
 * (spending), and a negative amount is money coming in (a refund or a paycheck).
 */

/** The health of one bank connection (a Plaid "Item"). */
export type BankConnectionStatus =
  /** Syncing works. */
  | "healthy"
  /** The bank needs the user to sign in again (Plaid update mode). */
  | "needs_reconnect"
  /** Plaid returned an error that reconnecting will not fix. */
  | "error";

export interface BankAccount {
  id: string;
  itemId: string;
  name: string;
  /** The last 2–4 digits of the account number, if the bank provides them. */
  mask: string | null;
  type: string;
  subtype: string | null;
  currentBalanceCents: number | null;
  availableBalanceCents: number | null;
  currency: string | null;
}

export interface BankConnection {
  itemId: string;
  institutionName: string;
  status: BankConnectionStatus;
  /** A message to show the user when the status is not "healthy". */
  statusMessage: string | null;
  /** ISO 8601 timestamp of the last successful sync, or null if none yet. */
  lastSyncedAt: string | null;
  accounts: BankAccount[];
}

export interface BankTransaction {
  id: string;
  itemId: string;
  accountId: string;
  /** The date the transaction posted, or the expected date if pending (YYYY-MM-DD). */
  date: string;
  name: string;
  merchantName: string | null;
  /** Positive = money out (spending). Negative = money in. */
  amountCents: number;
  currency: string | null;
  pending: boolean;
  /** Plaid's primary personal finance category, for example "FOOD_AND_DRINK". */
  category: string | null;
  /** Plaid's detailed category, for example "FOOD_AND_DRINK_COFFEE". */
  categoryDetailed: string | null;
}

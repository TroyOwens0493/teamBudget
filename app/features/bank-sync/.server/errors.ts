import { PlaidError } from "plaid";

/**
 * Plaid error codes that the user can fix by signing in to the bank again
 * with Plaid Link in update mode.
 */
const RECONNECT_ERROR_CODES = new Set([
  "ITEM_LOGIN_REQUIRED",
  "INVALID_UPDATED_USERNAME",
  "ITEM_LOCKED",
  "ACCESS_NOT_GRANTED",
  "NO_ACCOUNTS",
  "PENDING_EXPIRATION",
  "PENDING_DISCONNECT",
]);

export interface PlaidErrorDetails {
  code: string;
  /** A message from Plaid that is safe to show the user, if Plaid sent one. */
  displayMessage: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Reads Plaid's error code from an error the Plaid SDK threw. */
export function getPlaidErrorDetails(error: unknown): PlaidErrorDetails | null {
  if (!(error instanceof PlaidError) || !isRecord(error.body)) {
    return null;
  }
  const code = error.body.error_code;
  if (typeof code !== "string") {
    return null;
  }
  const displayMessage = error.body.display_message;
  return {
    code,
    displayMessage: typeof displayMessage === "string" ? displayMessage : null,
  };
}

export function needsReconnect(errorCode: string): boolean {
  return RECONNECT_ERROR_CODES.has(errorCode);
}

/**
 * Describes an error for logs. Never log the error object itself: the Plaid SDK
 * can attach the request, and the request has the Plaid secret in a header.
 */
export function describeErrorForLog(error: unknown): string {
  const details = getPlaidErrorDetails(error);
  if (details) {
    return `Plaid error ${details.code}`;
  }
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return "Unknown error";
}

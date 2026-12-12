import { PlaidError } from "plaid";
import { describe, expect, it } from "vitest";

import { describeErrorForLog, getPlaidErrorDetails, needsReconnect } from "./errors";

const plaidError = new PlaidError({
  statusCode: 400,
  body: {
    error_type: "ITEM_ERROR",
    error_code: "ITEM_LOGIN_REQUIRED",
    error_message: "the login details of this item have changed",
    display_message: "Please sign in again.",
  },
});

describe("getPlaidErrorDetails", () => {
  it("reads the error code and display message from a Plaid error", () => {
    expect(getPlaidErrorDetails(plaidError)).toEqual({
      code: "ITEM_LOGIN_REQUIRED",
      displayMessage: "Please sign in again.",
    });
  });

  it("returns null for other errors", () => {
    expect(getPlaidErrorDetails(new Error("network down"))).toBeNull();
    expect(getPlaidErrorDetails(new PlaidError({ statusCode: 500, body: "oops" }))).toBeNull();
  });
});

describe("needsReconnect", () => {
  it("is true only for errors the user can fix by signing in again", () => {
    expect(needsReconnect("ITEM_LOGIN_REQUIRED")).toBe(true);
    expect(needsReconnect("PENDING_EXPIRATION")).toBe(true);
    expect(needsReconnect("INSTITUTION_DOWN")).toBe(false);
    expect(needsReconnect("RATE_LIMIT_EXCEEDED")).toBe(false);
  });
});

describe("describeErrorForLog", () => {
  it("never includes the error's request details", () => {
    expect(describeErrorForLog(plaidError)).toBe("Plaid error ITEM_LOGIN_REQUIRED");
    expect(describeErrorForLog(new TypeError("bad"))).toBe("TypeError: bad");
    expect(describeErrorForLog("string")).toBe("Unknown error");
  });
});

import { describe, expect, it } from "vitest";

import { plaidBaseUrl, readPlaidConfig } from "./config";

const KEYS = { PLAID_CLIENT_ID: "client", PLAID_SECRET: "secret" };

describe("readPlaidConfig", () => {
  it("returns null when the Plaid keys are missing", () => {
    expect(readPlaidConfig({})).toBeNull();
    expect(readPlaidConfig({ PLAID_CLIENT_ID: "client" })).toBeNull();
    expect(readPlaidConfig({ PLAID_CLIENT_ID: " ", PLAID_SECRET: "secret" })).toBeNull();
  });

  it("uses the sandbox and US banks by default", () => {
    expect(readPlaidConfig(KEYS)).toEqual({
      clientId: "client",
      secret: "secret",
      environment: "sandbox",
      webhookUrl: null,
      countryCodes: ["US"],
      clientName: "Team Budget",
    });
  });

  it("reads optional settings", () => {
    const config = readPlaidConfig({
      ...KEYS,
      PLAID_ENV: "production",
      PLAID_COUNTRY_CODES: "us, ca",
      PLAID_WEBHOOK_URL: "https://budget.example.com/api/plaid/webhook",
    });
    expect(config).toMatchObject({
      environment: "production",
      countryCodes: ["US", "CA"],
      webhookUrl: "https://budget.example.com/api/plaid/webhook",
    });
  });

  it("rejects settings that would fail later at Plaid", () => {
    expect(() => readPlaidConfig({ ...KEYS, PLAID_ENV: "development" })).toThrow(/PLAID_ENV/);
    expect(() => readPlaidConfig({ ...KEYS, PLAID_COUNTRY_CODES: "XX" })).toThrow(/XX/);
    expect(() =>
      readPlaidConfig({ ...KEYS, PLAID_WEBHOOK_URL: "http://localhost:5173/api/plaid/webhook" }),
    ).toThrow(/https/);
  });
});

describe("plaidBaseUrl", () => {
  it("points at the matching Plaid host", () => {
    expect(plaidBaseUrl("sandbox")).toBe("https://sandbox.plaid.com");
    expect(plaidBaseUrl("production")).toBe("https://production.plaid.com");
  });
});

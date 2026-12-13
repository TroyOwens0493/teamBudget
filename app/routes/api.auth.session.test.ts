import { describe, expect, it, vi } from "vitest";

import { action } from "./api.auth.session";

vi.mock("~/.server/firebase-admin", () => ({
  FIREBASE_SESSION_COOKIE_NAME: "__session",
  FIREBASE_SESSION_MAX_AGE_SECONDS: 43200,
  verifyFirebaseIdToken: vi.fn(async (token: string) => {
    if (token === "valid-id-token") return "user_1";
    throw new Error("invalid");
  }),
  createFirebaseSessionCookie: vi.fn(async () => "session-cookie-value"),
}));

describe("POST /api/auth/session", () => {
  it("rejects missing or mismatched CSRF", async () => {
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/session", {
        method: "POST",
        headers: { Origin: "http://localhost:5173", "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "valid-id-token" }),
      }),
    });

    const init = (response as unknown as { init?: ResponseInit }).init;
    expect(init?.status).toBe(403);
  });

  it("sets an HttpOnly session cookie for a valid ID token", async () => {
    const token = "csrf-token";
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:5173",
          Cookie: `team_budget_csrf=${token}`,
          "x-team-budget-csrf": token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken: "valid-id-token" }),
      }),
    });

    const init = (response as unknown as { init?: ResponseInit }).init;
    const headers = init?.headers instanceof Headers
      ? init.headers
      : new Headers(init?.headers);
    const setCookie = headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("__session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
  });

  it("rejects an invalid Firebase ID token", async () => {
    const token = "csrf-token";
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:5173",
          Cookie: `team_budget_csrf=${token}`,
          "x-team-budget-csrf": token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken: "invalid-id-token" }),
      }),
    });

    expect((response as unknown as { init?: ResponseInit }).init?.status).toBe(401);
  });
});

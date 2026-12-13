import { describe, expect, it, vi } from "vitest";

import { action } from "./api.auth.logout";

vi.mock("~/.server/current-user", () => ({
  AuthError: class AuthError extends Error {
    status = 401;
  },
  requireUserId: vi.fn(async () => "user_1"),
}));

vi.mock("~/.server/firebase-admin", () => ({
  FIREBASE_SESSION_COOKIE_NAME: "__session",
  revokeFirebaseUserSessions: vi.fn(async () => undefined),
}));

describe("POST /api/auth/logout", () => {
  it("rejects logout without CSRF", async () => {
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/logout", {
        method: "POST",
        headers: { Origin: "http://localhost:5173" },
      }),
    });

    expect((response as unknown as { init?: ResponseInit }).init?.status).toBe(403);
  });

  it("revokes the user and clears the HttpOnly session cookie", async () => {
    const token = "csrf-token";
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/logout", {
        method: "POST",
        headers: {
          Origin: "http://localhost:5173",
          Cookie: `team_budget_csrf=${token}; __session=session-token`,
          "x-team-budget-csrf": token,
        },
      }),
    });

    const init = (response as unknown as { init?: ResponseInit }).init;
    const headers = init?.headers instanceof Headers
      ? init.headers
      : new Headers(init?.headers);
    const setCookie = headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("__session=");
    expect(setCookie).toContain("Max-Age=0");
    expect(setCookie).toContain("HttpOnly");
  });

  it("clears the session cookie even if refresh-token revocation fails", async () => {
    const { revokeFirebaseUserSessions } = await import("~/.server/firebase-admin");
    vi.mocked(revokeFirebaseUserSessions).mockRejectedValueOnce(new Error("revocation unavailable"));

    const token = "csrf-token";
    const response = await action({
      request: new Request("http://localhost:5173/api/auth/logout", {
        method: "POST",
        headers: {
          Origin: "http://localhost:5173",
          Cookie: `team_budget_csrf=${token}; __session=session-token`,
          "x-team-budget-csrf": token,
        },
      }),
    });

    const init = (response as unknown as { init?: ResponseInit }).init;
    const headers = init?.headers instanceof Headers ? init.headers : new Headers(init?.headers);
    expect(headers.get("Set-Cookie") ?? "").toContain("Max-Age=0");
  });
});

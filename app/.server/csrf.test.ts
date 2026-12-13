import { describe, expect, it, vi } from "vitest";

import { CsrfError, createCsrfToken, requireCsrf, validateBrowserOrigin } from "./csrf";

describe("CSRF protection", () => {
  it("creates different random CSRF tokens", () => {
    expect(createCsrfToken()).not.toBe(createCsrfToken());
  });

  it("accepts matching cookie and header tokens for same-origin requests", () => {
    vi.stubEnv("NODE_ENV", "test");
    const token = createCsrfToken();
    const request = new Request("http://localhost:5173/api/auth/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:5173",
        Cookie: `team_budget_csrf=${token}`,
        "x-team-budget-csrf": token,
      },
    });

    expect(() => requireCsrf(request)).not.toThrow();
  });

  it("accepts matching submitted form token", () => {
    vi.stubEnv("NODE_ENV", "test");
    const token = createCsrfToken();
    const request = new Request("http://localhost:5173/bank", {
      method: "POST",
      headers: {
        Origin: "http://localhost:5173",
        Cookie: `team_budget_csrf=${token}`,
      },
    });

    expect(() => requireCsrf(request, token)).not.toThrow();
  });

  it("rejects mismatched tokens", () => {
    vi.stubEnv("NODE_ENV", "test");
    const request = new Request("http://localhost:5173/bank", {
      method: "POST",
      headers: {
        Origin: "http://localhost:5173",
        Cookie: `team_budget_csrf=${createCsrfToken()}`,
        "x-team-budget-csrf": createCsrfToken(),
      },
    });

    expect(() => requireCsrf(request)).toThrow(CsrfError);
  });

  it("rejects cross-origin state changes", () => {
    vi.stubEnv("NODE_ENV", "test");
    const token = createCsrfToken();
    const request = new Request("http://localhost:5173/bank", {
      method: "POST",
      headers: {
        Origin: "https://attacker.example",
        Cookie: `team_budget_csrf=${token}`,
        "x-team-budget-csrf": token,
      },
    });

    expect(() => validateBrowserOrigin(request)).toThrow(CsrfError);
  });
});

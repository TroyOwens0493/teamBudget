import { describe, expect, it, vi } from "vitest";

import { AuthError, requireUserId } from "./current-user";
import { verifyFirebaseIdToken, verifyFirebaseSessionCookie } from "./firebase-admin";

vi.mock("./firebase-admin", () => ({
  FIREBASE_SESSION_COOKIE_NAME: "__session",
  verifyFirebaseIdToken: vi.fn(),
  verifyFirebaseSessionCookie: vi.fn(),
}));

describe("requireUserId", () => {
  it("rejects requests without Firebase credentials", async () => {
    await expect(requireUserId(new Request("http://localhost/bank"))).rejects.toMatchObject({
      name: "AuthError",
      status: 401,
    });
  });

  it("rejects the obsolete JavaScript ID-token cookie", async () => {
    const request = new Request("http://localhost/bank", {
      headers: { Cookie: "team_budget_id_token=test-token" },
    });
    await expect(requireUserId(request)).rejects.toMatchObject({ status: 401 });
  });

  it("verifies a Firebase session cookie with revocation checks", async () => {
    vi.mocked(verifyFirebaseSessionCookie).mockResolvedValueOnce("user_123");
    const request = new Request("http://localhost/bank", {
      headers: { Cookie: "__session=session-token" },
    });

    await expect(requireUserId(request)).resolves.toBe("user_123");
    expect(verifyFirebaseSessionCookie).toHaveBeenCalledWith("session-token");
  });

  it("supports bearer ID-token fallback for isolated API clients", async () => {
    vi.mocked(verifyFirebaseIdToken).mockResolvedValueOnce("user_bearer");
    const request = new Request("http://localhost/bank", {
      headers: { Authorization: "Bearer token-from-header" },
    });

    await expect(requireUserId(request)).resolves.toBe("user_bearer");
    expect(verifyFirebaseIdToken).toHaveBeenCalledWith("token-from-header");
  });

  it("returns AuthError when session verification fails or is revoked", async () => {
    vi.mocked(verifyFirebaseSessionCookie).mockRejectedValueOnce(new Error("invalid or revoked"));
    const request = new Request("http://localhost/bank", {
      headers: { Cookie: "__session=bad-token" },
    });

    await expect(requireUserId(request)).rejects.toBeInstanceOf(AuthError);
  });
});

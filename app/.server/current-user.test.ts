import { describe, expect, it, vi } from "vitest";

import { AuthError, requireUserId } from "./current-user";
import { verifyFirebaseIdToken } from "./firebase-admin";

vi.mock("./firebase-admin", () => ({
  verifyFirebaseIdToken: vi.fn(),
}));

describe("requireUserId", () => {
  it("rejects requests without Firebase credentials", async () => {
    await expect(requireUserId(new Request("http://localhost/bank"))).rejects.toMatchObject({
      name: "AuthError",
      status: 401,
    });
  });

  it("verifies a Firebase token from the auth cookie", async () => {
    vi.mocked(verifyFirebaseIdToken).mockResolvedValueOnce("user_123");

    const request = new Request("http://localhost/bank", {
      headers: {
        Cookie: "team_budget_id_token=test-token",
      },
    });

    await expect(requireUserId(request)).resolves.toBe("user_123");
    expect(verifyFirebaseIdToken).toHaveBeenCalledWith("test-token");
  });

  it("prefers bearer tokens when present", async () => {
    vi.mocked(verifyFirebaseIdToken).mockResolvedValueOnce("user_bearer");

    const request = new Request("http://localhost/bank", {
      headers: {
        Authorization: "Bearer token-from-header",
        Cookie: "team_budget_id_token=ignored-cookie",
      },
    });

    await expect(requireUserId(request)).resolves.toBe("user_bearer");
    expect(verifyFirebaseIdToken).toHaveBeenCalledWith("token-from-header");
  });

  it("returns AuthError when verification fails", async () => {
    vi.mocked(verifyFirebaseIdToken).mockRejectedValueOnce(new Error("invalid"));

    const request = new Request("http://localhost/bank", {
      headers: {
        Cookie: "team_budget_id_token=bad-token",
      },
    });

    let caught: unknown;
    try {
      await requireUserId(request);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AuthError);
    expect((caught as AuthError).status).toBe(401);
  });
});

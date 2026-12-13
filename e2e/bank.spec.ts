import { expect, test } from "@playwright/test";

const hasPlaidKeys = Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
const e2eFirebaseIdToken = process.env.E2E_FIREBASE_ID_TOKEN;

test.describe("bank page without Plaid keys", () => {
  test.skip(hasPlaidKeys, "Plaid keys are set, so bank sync is configured.");

  test("requires authentication before showing bank data", async ({ page }) => {
    await page.goto("/bank");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  });

  test("the Link token API rejects unauthenticated requests", async ({ request }) => {
    const csrfResponse = await request.get("/api/auth/csrf");
    expect(csrfResponse.ok()).toBe(true);
    const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };

    const response = await request.post("/api/plaid/link-token", {
      data: {},
      headers: {
        "x-team-budget-csrf": csrfToken,
        Origin: `http://localhost:${process.env.E2E_PORT ?? 4173}`,
      },
    });
    expect(response.status()).toBe(401);
  });
});

test.describe("bank page with Plaid sandbox keys", () => {
  test.skip(
    !hasPlaidKeys || !e2eFirebaseIdToken,
    "Set PLAID_CLIENT_ID, PLAID_SECRET, and E2E_FIREBASE_ID_TOKEN to run authenticated sandbox tests.",
  );

  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({
      Authorization: `Bearer ${e2eFirebaseIdToken ?? ""}`,
    });
  });

  test("shows the connect button and sandbox hint", async ({ page }) => {
    await page.goto("/bank");
    await expect(page.getByRole("button", { name: "Connect a bank" })).toBeVisible();
    await expect(page.getByText("user_good")).toBeVisible();
    await expect(page.getByText("No banks connected yet.")).toBeVisible();
  });

  test("the Link token API returns a sandbox token", async ({ request }) => {
    const csrfResponse = await request.get("/api/auth/csrf");
    const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };

    const response = await request.post("/api/plaid/link-token", {
      data: {},
      headers: {
        Authorization: `Bearer ${e2eFirebaseIdToken ?? ""}`,
        "x-team-budget-csrf": csrfToken,
        Origin: `http://localhost:${process.env.E2E_PORT ?? 4173}`,
      },
    });
    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { linkToken: string };
    expect(body.linkToken).toMatch(/^link-sandbox-/);
  });
});

test("the webhook endpoint rejects unsigned requests", async ({ request }) => {
  const response = await request.post("/api/plaid/webhook", {
    data: { webhook_type: "TRANSACTIONS", webhook_code: "SYNC_UPDATES_AVAILABLE" },
  });
  // 503 when bank sync is off, 401 when it is on but the signature is missing.
  expect([401, 503]).toContain(response.status());
});

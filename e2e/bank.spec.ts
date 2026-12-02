import { expect, test } from "@playwright/test";

const hasPlaidKeys = Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);

test.describe("bank page without Plaid keys", () => {
  test.skip(hasPlaidKeys, "Plaid keys are set, so bank sync is configured.");

  test("explains that bank sync is not set up", async ({ page }) => {
    await page.goto("/bank");
    await expect(page.getByRole("heading", { name: "Bank accounts" })).toBeVisible();
    await expect(page.getByRole("status")).toContainText("not set up");
    await expect(page.getByRole("button", { name: "Connect a bank" })).toHaveCount(0);
  });

  test("the Link token API refuses requests when bank sync is off", async ({ request }) => {
    const response = await request.post("/api/plaid/link-token", { data: {} });
    expect(response.status()).toBe(503);
  });
});

test.describe("bank page with Plaid sandbox keys", () => {
  test.skip(!hasPlaidKeys, "Set PLAID_CLIENT_ID and PLAID_SECRET to run these tests.");

  test("shows the connect button and sandbox hint", async ({ page }) => {
    await page.goto("/bank");
    await expect(page.getByRole("button", { name: "Connect a bank" })).toBeVisible();
    await expect(page.getByText("user_good")).toBeVisible();
    await expect(page.getByText("No banks connected yet.")).toBeVisible();
  });

  test("the Link token API returns a sandbox token", async ({ request }) => {
    const response = await request.post("/api/plaid/link-token", { data: {} });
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

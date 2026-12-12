import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;
const isCI = Boolean(process.env.CI);

/**
 * End-to-end tests run against a production build, because the service
 * worker only runs in production. Playwright builds the app and starts its
 * own server on E2E_PORT (default 4173). It never reuses a running server.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: process.env.E2E_SKIP_BUILD
      ? "npm run start"
      : "npm run build && npm run start",
    url: `${baseURL}/healthz`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      PORT: String(port),
      NODE_ENV: "production",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e-only-session-secret",
      // Bank sync tests need Plaid sandbox keys. Without them, the tests
      // check that the app explains that bank sync is not set up.
      PLAID_CLIENT_ID: process.env.PLAID_CLIENT_ID ?? "",
      PLAID_SECRET: process.env.PLAID_SECRET ?? "",
      PLAID_ENV: "sandbox",
    },
  },
});

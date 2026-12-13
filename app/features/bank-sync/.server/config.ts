import { PlaidEnvironment, type Plaid } from "plaid";

export type PlaidEnvironmentName = "sandbox" | "production";

export interface PlaidConfig {
  clientId: string;
  secret: string;
  environment: PlaidEnvironmentName;
  /** The public URL Plaid sends webhooks to. Without it, sync only runs on demand. */
  webhookUrl: string | null;
  countryCodes: Plaid.CountryCode[];
  clientName: string;
}

const SUPPORTED_COUNTRY_CODES = new Set<string>(["US", "CA", "GB"]);

/**
 * Reads Plaid settings from environment variables.
 *
 * Returns null when PLAID_CLIENT_ID or PLAID_SECRET is missing, so the rest of
 * the app still runs on machines without Plaid keys (for example in CI).
 */
export function readPlaidConfig(
  env: Record<string, string | undefined> = process.env,
): PlaidConfig | null {
  const clientId = env.PLAID_CLIENT_ID?.trim();
  const secret = env.PLAID_SECRET?.trim();
  if (!clientId || !secret) {
    return null;
  }

  const environment = env.PLAID_ENV?.trim() || "sandbox";
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error(
      `PLAID_ENV must be "sandbox" or "production", but it is "${environment}".`,
    );
  }

  const countryCodes = (env.PLAID_COUNTRY_CODES ?? "US")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code.length > 0);
  for (const code of countryCodes) {
    if (!SUPPORTED_COUNTRY_CODES.has(code)) {
      throw new Error(`PLAID_COUNTRY_CODES has an unsupported code: "${code}".`);
    }
  }

  const webhookUrl = env.PLAID_WEBHOOK_URL?.trim() || null;
  if (webhookUrl !== null && !webhookUrl.startsWith("https://")) {
    throw new Error("PLAID_WEBHOOK_URL must be an https:// URL.");
  }

  return {
    clientId,
    secret,
    environment,
    webhookUrl,
    countryCodes: countryCodes as Plaid.CountryCode[],
    clientName: "Team Budget",
  };
}

export function plaidBaseUrl(environment: PlaidEnvironmentName): string {
  return environment === "production"
    ? PlaidEnvironment.Production
    : PlaidEnvironment.Sandbox;
}

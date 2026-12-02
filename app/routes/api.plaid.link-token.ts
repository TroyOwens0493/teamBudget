import { data } from "react-router";

import { requireUserId } from "~/.server/current-user";
import { BankItemNotFoundError, getBankSync } from "~/features/bank-sync/.server";
import { describeErrorForLog } from "~/features/bank-sync/.server/errors";
import type { Route } from "./+types/api.plaid.link-token";

/**
 * POST /api/plaid/link-token
 * Body: {} to connect a new bank, or { "itemId": "..." } to reconnect one.
 * Returns { linkToken } for Plaid Link.
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return data({ error: "Method not allowed." }, { status: 405 });
  }

  const { userId, headers } = await requireUserId(request);
  const bankSync = getBankSync();
  if (!bankSync) {
    return data(
      { error: "Bank sync is not set up on this server." },
      { status: 503, headers },
    );
  }

  let itemId: string | undefined;
  try {
    const body: unknown = await request.json();
    if (typeof body === "object" && body !== null && "itemId" in body) {
      itemId = typeof body.itemId === "string" ? body.itemId : undefined;
    }
  } catch {
    return data({ error: "The request body must be JSON." }, { status: 400, headers });
  }

  try {
    const linkToken = await bankSync.createLinkToken(userId, itemId);
    return data({ linkToken }, { headers });
  } catch (error) {
    if (error instanceof BankItemNotFoundError) {
      return data({ error: error.message }, { status: 404, headers });
    }
    console.error(`Could not create a Link token: ${describeErrorForLog(error)}`);
    return data(
      { error: "Could not start the bank connection. Please try again." },
      { status: 502, headers },
    );
  }
}

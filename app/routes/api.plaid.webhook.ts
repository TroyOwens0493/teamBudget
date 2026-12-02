import { getBankSync } from "~/features/bank-sync/.server";
import { describeErrorForLog } from "~/features/bank-sync/.server/errors";
import type { Route } from "./+types/api.plaid.webhook";

/**
 * POST /api/plaid/webhook
 * Plaid calls this when an Item has new transactions or needs attention.
 * Set PLAID_WEBHOOK_URL to this route's public https URL.
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }
  const bankSync = getBankSync();
  if (!bankSync) {
    return new Response(null, { status: 503 });
  }

  const body = await request.text();
  const verified = await bankSync.verifyWebhook(
    body,
    request.headers.get("Plaid-Verification"),
  );
  if (!verified) {
    return new Response(null, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }

  // Answer right away. Plaid expects a reply within a few seconds, and a sync
  // can take longer. The work continues after the response is sent.
  void bankSync
    .handleWebhook(payload)
    .catch((error: unknown) =>
      console.error(`Webhook handling failed: ${describeErrorForLog(error)}`),
    );
  return new Response(null, { status: 200 });
}

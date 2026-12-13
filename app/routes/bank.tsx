import { data, redirect, useFetcher } from "react-router";

import { AuthError, requireUserId } from "~/.server/current-user";
import { CsrfError, requireCsrf } from "~/.server/csrf";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { AuthenticatedHeader } from "~/components/navigation/AuthenticatedHeader";
import { BankConnectionCard } from "~/features/bank-sync/components/BankConnectionCard";
import { ConnectBankButton } from "~/features/bank-sync/components/ConnectBankButton";
import { TransactionList } from "~/features/bank-sync/components/TransactionList";
import { BankItemNotFoundError, getBankSync } from "~/features/bank-sync/.server";
import { describeErrorForLog } from "~/features/bank-sync/.server/errors";
import { useAutoRevalidate } from "~/features/bank-sync/use-auto-revalidate";
import { getCsrfToken } from "~/lib/csrf.client";
import type { Route } from "./+types/bank";

/** Without webhooks, sync each bank at most this often while someone views the page. */
const POLL_SYNC_MAX_AGE_MS = 60_000;
const REVALIDATE_INTERVAL_MS = 15_000;

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Bank accounts · Team Budget" },
    { name: "description", content: "Connect a bank and see its transactions." },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  let userId: string;
  try {
    userId = await requireUserId(request);
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        throw redirect(`/login?redirect=${encodeURIComponent("/bank")}`);
      }

      return data(
        {
          configured: false as const,
          isSandbox: false,
          connections: [],
          transactions: [],
        },
        { status: error.status },
      );
    }
    console.error("Server auth is not configured for bank loader:", error);
    return data(
      {
        configured: false as const,
        isSandbox: false,
        connections: [],
        transactions: [],
      },
      { status: 503 },
    );
  }

  const bankSync = getBankSync();

  if (!bankSync) {
    return data(
      {
        configured: false as const,
        isSandbox: false,
        connections: [],
        transactions: [],
      },
    );
  }

  if (!bankSync.usesWebhooks) {
    // No webhooks (for example on localhost): refresh in the background.
    // The page revalidates on a timer and shows the results.
    void bankSync
      .syncStaleItems(userId, POLL_SYNC_MAX_AGE_MS)
      .catch((error: unknown) =>
        console.error(`Background sync failed: ${describeErrorForLog(error)}`),
      );
  }

  const [connections, transactions] = await Promise.all([
    bankSync.listConnections(userId),
    bankSync.listTransactions(userId, 100),
  ]);

  return data(
    {
      configured: true as const,
      isSandbox: bankSync.environment === "sandbox",
      connections,
      transactions,
    },
  );
}

type ActionResult = { ok: true } | { ok: false; error: string };

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const submittedCsrf = field(form, "__csrf");

  try {
    requireCsrf(request, submittedCsrf);
  } catch (error) {
    if (error instanceof CsrfError) {
      return data<ActionResult>({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }

  let userId: string;
  try {
    userId = await requireUserId(request);
  } catch (error) {
    if (error instanceof AuthError) {
      return data<ActionResult>({ ok: false, error: error.message }, { status: error.status });
    }
    console.error("Server auth is not configured for bank action:", error);
    return data<ActionResult>(
      { ok: false, error: "Authentication is not configured on this server." },
      { status: 503 }
    );
  }

  const bankSync = getBankSync();
  if (!bankSync) {
    return data<ActionResult>(
      { ok: false, error: "Bank sync is not set up on this server." },
      { status: 503 },
    );
  }

  const intent = field(form, "intent");
  const itemId = field(form, "itemId");

  try {
    switch (intent) {
      case "connect": {
        const publicToken = field(form, "publicToken");
        if (!publicToken) {
          return data<ActionResult>(
            { ok: false, error: "Missing public token." },
            { status: 400 },
          );
        }
        await bankSync.connect(userId, publicToken, field(form, "institutionName"));
        break;
      }
      case "reconnected":
        await bankSync.markReconnected(userId, itemId);
        break;
      case "sync":
        await bankSync.syncUser(userId);
        break;
      case "disconnect":
        await bankSync.disconnect(userId, itemId);
        break;
      case "simulate-expired-login":
        await bankSync.simulateLoginExpired(userId, itemId);
        break;
      default:
        return data<ActionResult>(
          { ok: false, error: "Unknown action." },
          { status: 400 },
        );
    }
  } catch (error) {
    if (error instanceof BankItemNotFoundError) {
      return data<ActionResult>(
        { ok: false, error: error.message },
        { status: 404 },
      );
    }
    console.error(`Bank action "${intent}" failed: ${describeErrorForLog(error)}`);
    return data<ActionResult>(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 502 },
    );
  }

  return data<ActionResult>({ ok: true });
}

export default function BankPage({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  const { configured, isSandbox, connections, transactions } = loaderData;

  useAutoRevalidate(REVALIDATE_INTERVAL_MS, configured && connections.length > 0);

  const submit = async (values: Record<string, string>) => {
    const csrfToken = await getCsrfToken();
    fetcher.submit({ ...values, __csrf: csrfToken }, { method: "post" });
  };

  return (
    <ProtectedRouteGate>
      <main className="app-shell">
        <AuthenticatedHeader />

        <section className="page-heading" aria-labelledby="bank-title">
          <div>
            <p className="eyebrow">CONNECTED ACCOUNTS</p>
            <h1 id="bank-title">Bank sync</h1>
            <p className="page-description">Connect a bank and keep transactions in sync.</p>
          </div>
        </section>

        <section className="budget-workspace bank-workspace" aria-labelledby="connections-heading">
          {!configured ? (
            <p role="status" className="notice notice-error bank-notice">
              Bank sync is not set up on this server. Add Plaid and Firebase Admin credentials from
              the setup guide, then restart the app.
            </p>
          ) : (
            <>
              <div className="bank-actions">
                <ConnectBankButton
                  className="save-button bank-connect-button"
                  disabled={busy}
                  onSuccess={(publicToken, metadata) =>
                    submit({
                      intent: "connect",
                      publicToken,
                      institutionName: metadata.institution?.name ?? "",
                    })
                  }
                >
                  Connect a bank
                </ConnectBankButton>
                {isSandbox ? (
                  <p className="summary-caption">
                    Sandbox sign-in: <strong>user_good</strong> / <strong>pass_good</strong>
                  </p>
                ) : null}
              </div>

              {fetcher.data && !fetcher.data.ok ? (
                <p role="alert" className="field-error">
                  {fetcher.data.error}
                </p>
              ) : null}

              <section aria-labelledby="connections-heading" className="bank-section">
                <h2 id="connections-heading">Connected banks</h2>
                {connections.length === 0 ? (
                  <p className="summary-caption">No banks connected yet.</p>
                ) : (
                  <div className="bank-card-list">
                    {connections.map((connection) => (
                      <BankConnectionCard
                        key={connection.itemId}
                        connection={connection}
                        isSandbox={isSandbox}
                        busy={busy}
                        onSync={() => submit({ intent: "sync" })}
                        onReconnected={() => submit({ intent: "reconnected", itemId: connection.itemId })}
                        onDisconnect={() => {
                          if (
                            window.confirm(
                              `Disconnect ${connection.institutionName}? Its transactions will be deleted from Team Budget.`
                            )
                          ) {
                            submit({ intent: "disconnect", itemId: connection.itemId });
                          }
                        }}
                        onSimulateExpiredLogin={() =>
                          submit({
                            intent: "simulate-expired-login",
                            itemId: connection.itemId,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </section>

              <section aria-labelledby="transactions-heading" className="bank-section">
                <h2 id="transactions-heading">Recent transactions</h2>
                <TransactionList transactions={transactions} />
              </section>
            </>
          )}
        </section>
      </main>
    </ProtectedRouteGate>
  );
}

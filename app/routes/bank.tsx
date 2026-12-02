import { data, useFetcher } from "react-router";

import { requireUserId } from "~/.server/current-user";
import { BankConnectionCard } from "~/features/bank-sync/components/BankConnectionCard";
import { ConnectBankButton } from "~/features/bank-sync/components/ConnectBankButton";
import { TransactionList } from "~/features/bank-sync/components/TransactionList";
import { BankItemNotFoundError, getBankSync } from "~/features/bank-sync/.server";
import { describeErrorForLog } from "~/features/bank-sync/.server/errors";
import { useAutoRevalidate } from "~/features/bank-sync/use-auto-revalidate";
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
  const { userId, headers } = await requireUserId(request);
  const bankSync = getBankSync();

  if (!bankSync) {
    return data(
      {
        configured: false as const,
        isSandbox: false,
        connections: [],
        transactions: [],
      },
      { headers },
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
    { headers },
  );
}

type ActionResult = { ok: true } | { ok: false; error: string };

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function action({ request }: Route.ActionArgs) {
  const { userId, headers } = await requireUserId(request);
  const bankSync = getBankSync();
  if (!bankSync) {
    return data<ActionResult>(
      { ok: false, error: "Bank sync is not set up on this server." },
      { status: 503, headers },
    );
  }

  const form = await request.formData();
  const intent = field(form, "intent");
  const itemId = field(form, "itemId");

  try {
    switch (intent) {
      case "connect": {
        const publicToken = field(form, "publicToken");
        if (!publicToken) {
          return data<ActionResult>(
            { ok: false, error: "Missing public token." },
            { status: 400, headers },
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
          { status: 400, headers },
        );
    }
  } catch (error) {
    if (error instanceof BankItemNotFoundError) {
      return data<ActionResult>(
        { ok: false, error: error.message },
        { status: 404, headers },
      );
    }
    console.error(`Bank action "${intent}" failed: ${describeErrorForLog(error)}`);
    return data<ActionResult>(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 502, headers },
    );
  }

  return data<ActionResult>({ ok: true }, { headers });
}

export default function BankPage({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  const { configured, isSandbox, connections, transactions } = loaderData;

  useAutoRevalidate(REVALIDATE_INTERVAL_MS, configured && connections.length > 0);

  const submit = (values: Record<string, string>) =>
    fetcher.submit(values, { method: "post" });

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">Bank accounts</h1>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        Connect a bank to bring in your transactions automatically.
      </p>

      {!configured ? (
        <p
          role="status"
          className="mt-6 rounded-md bg-gray-100 p-4 text-sm dark:bg-gray-900"
        >
          Bank sync is not set up on this server. Add the Plaid keys described in{" "}
          <code>docs/bank-sync.md</code> and restart the server.
        </p>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ConnectBankButton
              className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-50"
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
            {isSandbox && (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Sandbox: sign in with <code>user_good</code> / <code>pass_good</code>.
              </p>
            )}
          </div>

          {fetcher.data && !fetcher.data.ok && (
            <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
              {fetcher.data.error}
            </p>
          )}

          <section aria-labelledby="connections-heading" className="mt-8">
            <h2 id="connections-heading" className="text-xl font-semibold">
              Connected banks
            </h2>
            {connections.length === 0 ? (
              <p className="mt-2 text-gray-600 dark:text-gray-400">
                No banks connected yet.
              </p>
            ) : (
              <div className="mt-3 space-y-4">
                {connections.map((connection) => (
                  <BankConnectionCard
                    key={connection.itemId}
                    connection={connection}
                    isSandbox={isSandbox}
                    busy={busy}
                    onSync={() => submit({ intent: "sync" })}
                    onReconnected={() =>
                      submit({ intent: "reconnected", itemId: connection.itemId })
                    }
                    onDisconnect={() => {
                      if (
                        window.confirm(
                          `Disconnect ${connection.institutionName}? Its transactions will be deleted from Team Budget.`,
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

          <section aria-labelledby="transactions-heading" className="mt-8">
            <h2 id="transactions-heading" className="mb-3 text-xl font-semibold">
              Recent transactions
            </h2>
            <TransactionList transactions={transactions} />
          </section>
        </>
      )}
    </main>
  );
}

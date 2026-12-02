import { formatCents } from "../money";
import type { BankConnection } from "../types";
import { ConnectBankButton } from "./ConnectBankButton";

export interface BankConnectionCardProps {
  connection: BankConnection;
  isSandbox: boolean;
  busy: boolean;
  onSync: () => void;
  onReconnected: () => void;
  onDisconnect: () => void;
  onSimulateExpiredLogin: () => void;
}

const buttonClass =
  "rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-900";

function formatSyncTime(iso: string | null): string {
  if (!iso) {
    return "Not synced yet";
  }
  return `Last synced ${new Date(iso).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  })}`;
}

export function BankConnectionCard({
  connection,
  isSandbox,
  busy,
  onSync,
  onReconnected,
  onDisconnect,
  onSimulateExpiredLogin,
}: BankConnectionCardProps) {
  const needsReconnect = connection.status === "needs_reconnect";

  return (
    <article
      aria-labelledby={`bank-${connection.itemId}`}
      className="rounded-lg border border-gray-200 p-4 dark:border-gray-800"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`bank-${connection.itemId}`} className="text-lg font-semibold">
          {connection.institutionName}
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {formatSyncTime(connection.lastSyncedAt)}
        </p>
      </header>

      {connection.status !== "healthy" && (
        <div
          role="status"
          className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
        >
          {connection.statusMessage ?? "This bank needs attention."}
        </div>
      )}

      {connection.accounts.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {connection.accounts.map((account) => (
            <li key={account.id} className="flex justify-between gap-4">
              <span>
                {account.name}
                {account.mask && (
                  <span className="text-gray-500"> ••{account.mask}</span>
                )}
              </span>
              <span className="tabular-nums">
                {account.currentBalanceCents === null
                  ? "—"
                  : formatCents(account.currentBalanceCents, account.currency)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {needsReconnect ? (
          <ConnectBankButton
            itemId={connection.itemId}
            className={`${buttonClass} border-amber-500 font-medium`}
            disabled={busy}
            onSuccess={onReconnected}
          >
            Reconnect
          </ConnectBankButton>
        ) : (
          <button type="button" className={buttonClass} onClick={onSync} disabled={busy}>
            Sync now
          </button>
        )}
        <button type="button" className={buttonClass} onClick={onDisconnect} disabled={busy}>
          Disconnect
        </button>
        {isSandbox && !needsReconnect && (
          <button
            type="button"
            className={buttonClass}
            onClick={onSimulateExpiredLogin}
            disabled={busy}
            title="Sandbox only: makes the bank ask for a new login"
          >
            Simulate expired login
          </button>
        )}
      </div>
    </article>
  );
}

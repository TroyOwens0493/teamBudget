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
  "bank-card-button";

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
      className="bank-connection-card"
    >
      <header className="bank-connection-header">
        <h3 id={`bank-${connection.itemId}`} className="bank-connection-title">
          {connection.institutionName}
        </h3>
        <p className="bank-connection-sync-time">
          {formatSyncTime(connection.lastSyncedAt)}
        </p>
      </header>

      {connection.status !== "healthy" && (
        <div
          role="status"
          className="bank-connection-warning"
        >
          {connection.statusMessage ?? "This bank needs attention."}
        </div>
      )}

      {connection.accounts.length > 0 && (
        <ul className="bank-account-list">
          {connection.accounts.map((account) => (
            <li key={account.id} className="bank-account-row">
              <span>
                {account.name}
                {account.mask && (
                  <span className="bank-account-mask"> ••{account.mask}</span>
                )}
              </span>
              <span className="bank-account-balance">
                {account.currentBalanceCents === null
                  ? "—"
                  : formatCents(account.currentBalanceCents, account.currency)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="bank-card-actions">
        {needsReconnect ? (
          <ConnectBankButton
            itemId={connection.itemId}
            className={`${buttonClass} bank-card-button-reconnect`}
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

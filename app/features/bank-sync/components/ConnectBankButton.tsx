import { useCallback, useEffect, useState } from "react";
import {
  usePlaidLink,
  type PlaidLinkOnSuccessMetadata,
} from "react-plaid-link";
import { csrfHeaders } from "~/lib/csrf.client";

export interface ConnectBankButtonProps {
  /** Opens Plaid Link in update mode for this connection, to sign in again. */
  itemId?: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  onSuccess: (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => void;
}

type LinkTokenResponse = { linkToken: string } | { error: string };

async function fetchLinkToken(itemId: string | undefined): Promise<string> {
  const response = await fetch("/api/plaid/link-token", {
    method: "POST",
    credentials: "same-origin",
    headers: await csrfHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(itemId ? { itemId } : {}),
  });
  const body = (await response.json()) as LinkTokenResponse;
  if (!response.ok || !("linkToken" in body)) {
    throw new Error("error" in body ? body.error : "Could not start Plaid Link.");
  }
  return body.linkToken;
}

/**
 * A button that opens Plaid Link. It asks the server for a Link token only
 * when clicked, because Link tokens expire after a few hours.
 */
export function ConnectBankButton({
  itemId,
  children,
  className,
  disabled,
  onSuccess,
}: ConnectBankButtonProps) {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setLinkToken(null);
    setLoading(false);
  }, []);

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: (publicToken, metadata) => {
      reset();
      onSuccess(publicToken ?? "", metadata);
    },
    onExit: (exitError) => {
      reset();
      if (exitError) {
        setError(exitError.display_message ?? "The bank connection did not finish.");
      }
    },
  });

  // Open Link as soon as the token has loaded.
  useEffect(() => {
    if (linkToken && ready) {
      open();
    }
  }, [linkToken, ready, open]);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      setLinkToken(await fetchLinkToken(itemId));
    } catch (caught) {
      setLoading(false);
      setError(caught instanceof Error ? caught.message : "Could not start Plaid Link.");
    }
  }

  return (
    <span className="bank-connect-wrap">
      <button
        type="button"
        className={className}
        onClick={handleClick}
        disabled={disabled || loading}
        aria-busy={loading}
      >
        {children}
      </button>
      {error && (
        <span role="alert" className="field-error bank-inline-error">
          {error}
        </span>
      )}
    </span>
  );
}

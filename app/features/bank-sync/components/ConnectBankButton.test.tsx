import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlaidLinkOptionsWithLinkToken } from "react-plaid-link";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectBankButton } from "./ConnectBankButton";
import { clearCsrfToken } from "~/lib/csrf.client";

const plaid = vi.hoisted(() => ({
  open: vi.fn(),
  lastOptions: null as PlaidLinkOptionsWithLinkToken | null,
}));

vi.mock("react-plaid-link", () => ({
  usePlaidLink: (options: PlaidLinkOptionsWithLinkToken) => {
    plaid.lastOptions = options;
    return { open: plaid.open, ready: options.token !== null, error: null };
  },
}));

beforeEach(() => {
  clearCsrfToken();
});

function bankFetchMock(linkResponse: (input: RequestInfo | URL) => Response | Promise<Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url === "/api/auth/csrf") {
      return Response.json({ csrfToken: "test-csrf-token" });
    }
    return linkResponse(input);
  });
}

describe("ConnectBankButton", () => {
  it("gets a Link token when clicked and opens Plaid Link", async () => {
    const fetchMock = bankFetchMock(async () => Response.json({ linkToken: "link-sandbox-1" }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<ConnectBankButton onSuccess={vi.fn()}>Connect a bank</ConnectBankButton>);

    await user.click(screen.getByRole("button", { name: "Connect a bank" }));

    await waitFor(() => expect(plaid.open).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/plaid/link-token",
      expect.objectContaining({ method: "POST", body: "{}" }),
    );
    expect(plaid.lastOptions?.token).toBe("link-sandbox-1");
  });

  it("asks for an update-mode token when reconnecting a bank", async () => {
    const fetchMock = bankFetchMock(vi.fn(async () => Response.json({ linkToken: "link-update" })));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(
      <ConnectBankButton itemId="item_1" onSuccess={vi.fn()}>
        Reconnect
      </ConnectBankButton>,
    );

    await user.click(screen.getByRole("button", { name: "Reconnect" }));

    await waitFor(() => expect(plaid.open).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/plaid/link-token",
      expect.objectContaining({ body: JSON.stringify({ itemId: "item_1" }) }),
    );
  });

  it("passes the public token to onSuccess", async () => {
    vi.stubGlobal("fetch", bankFetchMock(async () => Response.json({ linkToken: "link-1" })));
    const onSuccess = vi.fn();
    const user = userEvent.setup();
    render(<ConnectBankButton onSuccess={onSuccess}>Connect</ConnectBankButton>);
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(plaid.open).toHaveBeenCalled());

    const metadata = {
      institution: { name: "First Platypus Bank", institution_id: "ins_109508" },
      accounts: [],
      link_session_id: "session",
    };
    plaid.lastOptions?.onSuccess("public-sandbox-1", metadata);

    expect(onSuccess).toHaveBeenCalledWith("public-sandbox-1", metadata);
  });

  it("shows the server's error when it cannot create a token", async () => {
    vi.stubGlobal(
      "fetch",
      bankFetchMock(async () =>
        Response.json({ error: "Bank sync is not set up on this server." }, { status: 503 }),
      ),
    );
    const user = userEvent.setup();
    render(<ConnectBankButton onSuccess={vi.fn()}>Connect</ConnectBankButton>);

    await user.click(screen.getByRole("button", { name: "Connect" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("not set up");
    expect(plaid.open).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Connect" })).toBeEnabled();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { BankConnection } from "../types";
import { BankConnectionCard, type BankConnectionCardProps } from "./BankConnectionCard";

// Plaid Link loads a script from Plaid's CDN. Tests do not need it.
vi.mock("react-plaid-link", () => ({
  usePlaidLink: () => ({ open: vi.fn(), ready: false, error: null }),
}));

const healthy: BankConnection = {
  itemId: "item_1",
  institutionName: "First Platypus Bank",
  status: "healthy",
  statusMessage: null,
  lastSyncedAt: "2026-12-01T12:00:00Z",
  accounts: [
    {
      id: "acc_1",
      itemId: "item_1",
      name: "Plaid Checking",
      mask: "0000",
      type: "depository",
      subtype: "checking",
      currentBalanceCents: 11025,
      availableBalanceCents: 10000,
      currency: "USD",
    },
  ],
};

function renderCard(overrides: Partial<BankConnectionCardProps> = {}) {
  const props: BankConnectionCardProps = {
    connection: healthy,
    isSandbox: false,
    busy: false,
    onSync: vi.fn(),
    onReconnected: vi.fn(),
    onDisconnect: vi.fn(),
    onSimulateExpiredLogin: vi.fn(),
    ...overrides,
  };
  render(<BankConnectionCard {...props} />);
  return props;
}

describe("BankConnectionCard", () => {
  it("shows the bank, its accounts, and balances", () => {
    renderCard();
    expect(
      screen.getByRole("heading", { name: "First Platypus Bank" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Plaid Checking")).toBeInTheDocument();
    expect(screen.getByText("••0000")).toBeInTheDocument();
    expect(screen.getByText("$110.25")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("calls onSync and onDisconnect from its buttons", async () => {
    const user = userEvent.setup();
    const props = renderCard();

    await user.click(screen.getByRole("button", { name: "Sync now" }));
    await user.click(screen.getByRole("button", { name: "Disconnect" }));

    expect(props.onSync).toHaveBeenCalledOnce();
    expect(props.onDisconnect).toHaveBeenCalledOnce();
  });

  it("offers Reconnect instead of Sync when the bank needs a new login", () => {
    renderCard({
      connection: {
        ...healthy,
        status: "needs_reconnect",
        statusMessage: "Your bank needs you to sign in again.",
      },
      isSandbox: true,
    });

    expect(screen.getByRole("status")).toHaveTextContent("sign in again");
    expect(screen.getByRole("button", { name: "Reconnect" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync now" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Simulate expired login" }),
    ).not.toBeInTheDocument();
  });

  it("shows the sandbox-only test button only in the sandbox", () => {
    renderCard({ isSandbox: true });
    expect(
      screen.getByRole("button", { name: "Simulate expired login" }),
    ).toBeInTheDocument();
  });

  it("disables its buttons while another action runs", () => {
    renderCard({ busy: true });
    expect(screen.getByRole("button", { name: "Sync now" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeDisabled();
  });
});

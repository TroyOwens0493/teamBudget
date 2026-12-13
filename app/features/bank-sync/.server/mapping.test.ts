import { describe, expect, it } from "vitest";

import { toBankAccount, toBankTransaction } from "./mapping";
import { makePlaidAccount, makePlaidTransaction } from "./testing/fake-plaid";

describe("toBankTransaction", () => {
  it("keeps the fields the app uses and converts the amount to cents", () => {
    const transaction = toBankTransaction(
      makePlaidTransaction({ transaction_id: "tx_1", amount: 10.29, pending: true }),
      "item_1",
    );
    expect(transaction).toEqual({
      id: "tx_1",
      itemId: "item_1",
      accountId: "acc_checking",
      date: "2026-11-20",
      name: "CORNER CAFE #12",
      merchantName: "Corner Cafe",
      amountCents: 1029,
      currency: "USD",
      pending: true,
      category: "FOOD_AND_DRINK",
      categoryDetailed: "FOOD_AND_DRINK_COFFEE",
    });
  });

  it("handles missing optional fields", () => {
    const transaction = toBankTransaction(
      makePlaidTransaction({
        transaction_id: "tx_2",
        merchant_name: undefined,
        personal_finance_category: null,
        iso_currency_code: null,
        unofficial_currency_code: "BTC",
      }),
      "item_1",
    );
    expect(transaction).toMatchObject({
      merchantName: null,
      category: null,
      categoryDetailed: null,
      currency: "BTC",
    });
  });
});

describe("toBankAccount", () => {
  it("converts balances to cents and keeps nulls", () => {
    const account = toBankAccount(
      makePlaidAccount({
        balances: {
          available: null,
          current: 1234.56,
          limit: null,
          iso_currency_code: "USD",
          unofficial_currency_code: null,
        },
      }),
      "item_1",
    );
    expect(account).toEqual({
      id: "acc_checking",
      itemId: "item_1",
      name: "Plaid Checking",
      mask: "0000",
      type: "depository",
      subtype: "checking",
      currentBalanceCents: 123456,
      availableBalanceCents: null,
      currency: "USD",
    });
  });
});

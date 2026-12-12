import type { Plaid } from "plaid";

import { toCents, toCentsOrNull } from "../money";
import type { BankAccount, BankTransaction } from "../types";

export function toBankTransaction(
  transaction: Plaid.Transaction,
  itemId: string,
): BankTransaction {
  return {
    id: transaction.transaction_id,
    itemId,
    accountId: transaction.account_id,
    date: transaction.date,
    name: transaction.name,
    merchantName: transaction.merchant_name ?? null,
    amountCents: toCents(transaction.amount),
    currency:
      transaction.iso_currency_code ?? transaction.unofficial_currency_code,
    pending: transaction.pending,
    category: transaction.personal_finance_category?.primary ?? null,
    categoryDetailed: transaction.personal_finance_category?.detailed ?? null,
  };
}

export function toBankAccount(
  account: Plaid.AccountBase,
  itemId: string,
): BankAccount {
  return {
    id: account.account_id,
    itemId,
    name: account.name,
    mask: account.mask,
    type: account.type,
    subtype: account.subtype,
    currentBalanceCents: toCentsOrNull(account.balances.current),
    availableBalanceCents: toCentsOrNull(account.balances.available),
    currency:
      account.balances.iso_currency_code ??
      account.balances.unofficial_currency_code,
  };
}

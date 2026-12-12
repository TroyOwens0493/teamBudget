import { formatCents } from "../money";
import type { BankTransaction } from "../types";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Turns a Plaid category such as "FOOD_AND_DRINK" into "Food and drink". */
export function formatCategory(category: string | null): string {
  if (!category) {
    return "Uncategorized";
  }
  const words = category.toLowerCase().split("_").join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function TransactionList({
  transactions,
}: {
  transactions: BankTransaction[];
}) {
  if (transactions.length === 0) {
    return (
      <p className="summary-caption">
        No transactions yet. New connections can take a minute to load.
      </p>
    );
  }

  return (
    <div className="bank-transactions-wrap">
      <table className="bank-transactions-table">
        <caption className="sr-only">Bank transactions, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Category</th>
            <th scope="col" className="bank-amount-column">Amount</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((transaction) => {
            const isIncome = transaction.amountCents < 0;
            return (
              <tr
                key={transaction.id}
                className="bank-transaction-row"
              >
                <td className="bank-date-cell">
                  {dateFormatter.format(new Date(`${transaction.date}T00:00:00Z`))}
                </td>
                <td>
                  {transaction.merchantName ?? transaction.name}
                  {transaction.pending && (
                    <span className="bank-pending-pill">
                      Pending
                    </span>
                  )}
                </td>
                <td>{formatCategory(transaction.category)}</td>
                <td
                  className={`bank-amount-cell ${
                    isIncome ? "is-income" : ""
                  }`}
                >
                  {isIncome ? "+" : "−"}
                  {formatCents(Math.abs(transaction.amountCents), transaction.currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

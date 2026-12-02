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
      <p className="text-gray-600 dark:text-gray-400">
        No transactions yet. New connections can take a minute to load.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Bank transactions, newest first</caption>
        <thead className="border-b border-gray-200 dark:border-gray-800">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">Date</th>
            <th scope="col" className="py-2 pr-4 font-medium">Description</th>
            <th scope="col" className="py-2 pr-4 font-medium">Category</th>
            <th scope="col" className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((transaction) => {
            const isIncome = transaction.amountCents < 0;
            return (
              <tr
                key={transaction.id}
                className="border-b border-gray-100 dark:border-gray-900"
              >
                <td className="py-2 pr-4 whitespace-nowrap">
                  {dateFormatter.format(new Date(`${transaction.date}T00:00:00Z`))}
                </td>
                <td className="py-2 pr-4">
                  {transaction.merchantName ?? transaction.name}
                  {transaction.pending && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                      Pending
                    </span>
                  )}
                </td>
                <td className="py-2 pr-4">{formatCategory(transaction.category)}</td>
                <td
                  className={`py-2 text-right whitespace-nowrap tabular-nums ${
                    isIncome ? "text-green-700 dark:text-green-400" : ""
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

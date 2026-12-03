import { transactionViewSchema, type Transaction } from "@spendwise/contracts";
import { civilDateAt, deriveDisplayStatus, type ConfirmedTransaction } from "@spendwise/domain";
import { HttpError } from "../../lib/http-error.js";

export function transactionView(
  transaction: Transaction,
  timeZone: string,
): ReturnType<typeof transactionViewSchema.parse> {
  const accountLocalToday = civilDateAt(new Date(), timeZone);
  return transactionViewSchema.parse({
    ...transaction,
    accountLocalToday,
    displayStatus: deriveDisplayStatus(transaction.status, transaction.dueDate, accountLocalToday),
  });
}

export function confirmedDomainTransaction(transaction: Transaction): ConfirmedTransaction {
  if (
    transaction.status !== "CONFIRMED" ||
    transaction.confirmedAmountMinor === undefined ||
    transaction.effectiveDate === undefined
  ) {
    throw new HttpError(
      409,
      "invalid_transaction_state",
      "Only confirmed transactions can be adjusted.",
    );
  }
  return {
    id: transaction.id,
    currency: transaction.currency,
    direction: transaction.type === "income" ? "INCOME" : "EXPENSE",
    expectedAmountMinor: transaction.expectedAmountMinor,
    dueDate: transaction.dueDate,
    status: "CONFIRMED",
    confirmedAmountMinor: transaction.confirmedAmountMinor,
    effectiveDate: transaction.effectiveDate,
    sameDaySnapshotAcknowledged: transaction.sameDaySnapshotAcknowledgedAt !== undefined,
    version: transaction.version,
  };
}

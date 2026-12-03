import {
  transactionSchema,
  transactionViewSchema,
  entityIdSchema,
  walletSchema,
  type Transaction,
} from "@spendwise/contracts";
import { civilDateAt, deriveDisplayStatus, type ConfirmedTransaction } from "@spendwise/domain";
import { firestore } from "../../lib/firebase-admin.js";
import { HttpError } from "../../lib/http-error.js";

export const accountTransactionLimit = 400;

export function getRefs(uid: string, id?: string) {
  const userRef = firestore.collection("users").doc(uid);
  const transactionCollection = userRef.collection("transactions");
  return {
    walletRef: userRef.collection("wallets").doc("current"),
    transactionCollection,
    transactionRef: id === undefined ? undefined : transactionCollection.doc(id),
    auditCollection: userRef.collection("auditLog"),
  };
}

export function requireWallet(
  snapshot: FirebaseFirestore.DocumentSnapshot,
): ReturnType<typeof walletSchema.parse> {
  if (!snapshot.exists) {
    throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
  }
  return walletSchema.parse(snapshot.data());
}

export function requireTransaction(snapshot: FirebaseFirestore.DocumentSnapshot): Transaction {
  if (!snapshot.exists) {
    throw new HttpError(404, "transaction_not_found", "The transaction was not found.");
  }
  return transactionSchema.parse(snapshot.data());
}

export function nextVersion(version: number, label: string): number {
  if (version >= Number.MAX_SAFE_INTEGER) {
    throw new HttpError(409, "version_exhausted", `The ${label} version limit was reached.`);
  }
  return version + 1;
}

export function getPathId(value: string | string[] | undefined): string {
  const parsedId = entityIdSchema.safeParse(value);
  if (!parsedId.success) {
    throw new HttpError(400, "invalid_transaction_id", "A valid transaction ID is required.");
  }
  return parsedId.data;
}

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

export function assertWalletCurrency(
  wallet: ReturnType<typeof walletSchema.parse>,
  currency: string,
): void {
  if (wallet.currency !== currency) {
    throw new HttpError(
      422,
      "currency_mismatch",
      "Transaction currency must match the wallet currency.",
      { currency: ["Transaction currency must match the wallet currency."] },
    );
  }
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

export function buildViewBody(transaction: Transaction, timeZone: string) {
  return transactionView(transaction, timeZone);
}

import { assertCivilDate, type CivilDate } from "./civil-date.mjs";
import {
  assertCurrencyCode,
  assertMinorUnits,
  assertNonNegativeMinorUnits,
  toSafeMinorUnits,
  type CurrencyCode,
} from "./money.mjs";
import {
  assertEffectiveDateAllowed,
  assertExpectedVersion,
  type TransactionDirection,
  type TransactionStatus,
} from "./transaction-rules.mjs";

export interface WalletSnapshot {
  readonly currency: CurrencyCode;
  readonly openingBalanceMinor: number;
  readonly snapshotLocalDate: CivilDate;
}

export interface FinancialTransaction {
  readonly id: string;
  readonly currency: CurrencyCode;
  readonly direction: TransactionDirection;
  readonly expectedAmountMinor: number;
  readonly dueDate: CivilDate;
  readonly status: TransactionStatus;
  readonly version: number;
  readonly confirmedAmountMinor?: number;
  readonly effectiveDate?: CivilDate;
  readonly sameDaySnapshotAcknowledged?: boolean;
  readonly reversedByAdjustmentId?: string;
}

export interface ReversalEntry {
  readonly id: string;
  readonly transactionId: string;
}

export interface CurrentBalanceInput {
  readonly wallet: WalletSnapshot;
  readonly transactions: readonly FinancialTransaction[];
  readonly reversals?: readonly ReversalEntry[];
}

export interface ConfirmedTransaction extends FinancialTransaction {
  readonly status: "CONFIRMED";
  readonly confirmedAmountMinor: number;
  readonly effectiveDate: CivilDate;
}

export interface TransactionCorrection {
  readonly expectedVersion: number;
  readonly confirmedAmountMinor: number;
  readonly effectiveDate: CivilDate;
  readonly sameDaySnapshotAcknowledged?: boolean;
}

export function calculateCurrentBalance(input: CurrentBalanceInput): number {
  const { wallet } = input;
  assertCurrencyCode(wallet.currency);
  assertMinorUnits(wallet.openingBalanceMinor, "openingBalanceMinor");
  assertCivilDate(wallet.snapshotLocalDate, "snapshotLocalDate");

  const transactionsById = new Map<string, FinancialTransaction>();
  let balance = BigInt(wallet.openingBalanceMinor);

  for (const transaction of input.transactions) {
    if (transaction.id.trim().length === 0 || transactionsById.has(transaction.id)) {
      throw new RangeError("Transaction IDs must be non-empty and unique");
    }
    if (transaction.currency !== wallet.currency) {
      throw new RangeError("Transaction currency must match wallet currency");
    }
    assertNonNegativeMinorUnits(transaction.expectedAmountMinor, "expectedAmountMinor");
    assertCivilDate(transaction.dueDate, "dueDate");
    transactionsById.set(transaction.id, transaction);

    if (transaction.status !== "CONFIRMED") continue;
    if (transaction.confirmedAmountMinor === undefined || transaction.effectiveDate === undefined) {
      throw new RangeError("Confirmed transactions require an actual amount and effective date");
    }
    assertNonNegativeMinorUnits(transaction.confirmedAmountMinor, "confirmedAmountMinor");
    assertCivilDate(transaction.effectiveDate, "effectiveDate");
    assertEffectiveDateAllowed(
      transaction.effectiveDate,
      wallet.snapshotLocalDate,
      transaction.sameDaySnapshotAcknowledged,
    );
    if (transaction.reversedByAdjustmentId === undefined) {
      const amount = BigInt(transaction.confirmedAmountMinor);
      balance += transaction.direction === "INCOME" ? amount : -amount;
    }
  }

  const reversedTransactionIds = new Set<string>();
  const reversalIds = new Set<string>();
  for (const reversal of input.reversals ?? []) {
    if (reversal.id.trim().length === 0 || reversalIds.has(reversal.id)) {
      throw new RangeError("Reversal IDs must be non-empty and unique");
    }
    reversalIds.add(reversal.id);
    if (reversedTransactionIds.has(reversal.transactionId)) {
      throw new RangeError("A confirmed transaction can only be reversed once");
    }
    reversedTransactionIds.add(reversal.transactionId);
    const transaction = transactionsById.get(reversal.transactionId);
    if (transaction?.status !== "CONFIRMED") {
      throw new RangeError("A reversal must reference an existing confirmed transaction");
    }
    if (transaction.confirmedAmountMinor === undefined) {
      throw new RangeError("Reversed transactions require a confirmed amount");
    }
    const amount = BigInt(transaction.confirmedAmountMinor);
    balance += transaction.direction === "INCOME" ? -amount : amount;
  }

  return toSafeMinorUnits(balance, "currentBalanceMinor");
}

export function correctConfirmedTransaction<T extends ConfirmedTransaction>(
  transaction: T,
  correction: TransactionCorrection,
  snapshotLocalDate: CivilDate,
): T {
  if (transaction.status !== "CONFIRMED") {
    throw new RangeError("Only confirmed transactions can be corrected");
  }
  assertExpectedVersion(transaction, correction.expectedVersion);
  assertNonNegativeMinorUnits(correction.confirmedAmountMinor, "confirmedAmountMinor");
  if (correction.confirmedAmountMinor === 0) {
    throw new RangeError("confirmedAmountMinor must be greater than zero");
  }
  assertEffectiveDateAllowed(
    correction.effectiveDate,
    snapshotLocalDate,
    correction.sameDaySnapshotAcknowledged,
  );
  if (transaction.version >= Number.MAX_SAFE_INTEGER) {
    throw new RangeError("transaction version exceeds the safe integer range");
  }
  return {
    ...transaction,
    confirmedAmountMinor: correction.confirmedAmountMinor,
    effectiveDate: correction.effectiveDate,
    sameDaySnapshotAcknowledged: correction.sameDaySnapshotAcknowledged,
    version: transaction.version + 1,
  };
}

export function assertReversibleTransaction(
  transaction: FinancialTransaction,
  expectedVersion: number,
  alreadyReversed: boolean,
): asserts transaction is ConfirmedTransaction {
  if (transaction.status !== "CONFIRMED") {
    throw new RangeError("Only confirmed transactions can be reversed");
  }
  assertExpectedVersion(
    { status: transaction.status, version: transaction.version },
    expectedVersion,
  );
  if (transaction.confirmedAmountMinor === undefined || transaction.effectiveDate === undefined) {
    throw new RangeError("Confirmed transactions require an actual amount and effective date");
  }
  assertNonNegativeMinorUnits(transaction.confirmedAmountMinor, "confirmedAmountMinor");
  if (alreadyReversed) {
    throw new RangeError("Transaction has already been reversed");
  }
}

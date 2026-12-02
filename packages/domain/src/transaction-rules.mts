import { assertCivilDate, type CivilDate } from "./civil-date.mjs";
import {
  assertMinorUnits,
  assertNonNegativeMinorUnits,
} from "./money.mjs";

export type TransactionStatus = "PENDING" | "CONFIRMED" | "CANCELED";
export type TransactionDisplayStatus = TransactionStatus | "OVERDUE";
export type TransactionDirection = "INCOME" | "EXPENSE";

export interface ConfirmedAmountDate {
  readonly amountMinor: number;
  readonly effectiveDate: CivilDate;
  readonly sameDaySnapshotAcknowledged?: boolean;
}

export interface TransactionVersion {
  readonly status: TransactionStatus;
  readonly version: number;
}

export interface PendingMovement extends TransactionVersion {
  readonly status: "PENDING";
  readonly direction: TransactionDirection;
  readonly expectedAmountMinor: number;
  readonly dueDate: CivilDate;
}

export interface ConfirmedMovement extends TransactionVersion {
  readonly status: "CONFIRMED";
  readonly direction: TransactionDirection;
  readonly expectedAmountMinor: number;
  readonly confirmedAmountMinor: number;
  readonly dueDate: CivilDate;
  readonly effectiveDate: CivilDate;
}

export function deriveDisplayStatus(
  status: TransactionStatus,
  dueDate: CivilDate,
  accountLocalToday: CivilDate,
): TransactionDisplayStatus {
  assertCivilDate(dueDate, "dueDate");
  assertCivilDate(accountLocalToday, "accountLocalToday");
  if (status === "PENDING" && dueDate < accountLocalToday) {
    return "OVERDUE";
  }
  if (status === "PENDING" || status === "CONFIRMED" || status === "CANCELED") {
    return status;
  }
  throw new RangeError("Unsupported transaction status");
}

export function assertEffectiveDateAllowed(
  effectiveDate: CivilDate,
  snapshotLocalDate: CivilDate,
  sameDaySnapshotAcknowledged = false,
): void {
  assertCivilDate(effectiveDate, "effectiveDate");
  assertCivilDate(snapshotLocalDate, "snapshotLocalDate");
  if (effectiveDate < snapshotLocalDate) {
    throw new RangeError("Confirmed effective date cannot be before the opening snapshot date");
  }
  if (effectiveDate === snapshotLocalDate && !sameDaySnapshotAcknowledged) {
    throw new RangeError("Same-day confirmation requires opening snapshot acknowledgement");
  }
}

export function confirmPendingMovement(
  movement: PendingMovement,
  confirmation: ConfirmedAmountDate,
  snapshotLocalDate: CivilDate,
): ConfirmedMovement {
  if (movement.status !== "PENDING") {
    throw new RangeError("Only pending movements can be confirmed");
  }
  assertMinorUnits(movement.version, "version");
  if (movement.version < 0 || movement.version >= Number.MAX_SAFE_INTEGER) {
    throw new RangeError("version is outside the supported range");
  }
  assertNonNegativeMinorUnits(movement.expectedAmountMinor, "expectedAmountMinor");
  assertNonNegativeMinorUnits(confirmation.amountMinor, "confirmedAmountMinor");
  if (confirmation.amountMinor === 0) {
    throw new RangeError("confirmedAmountMinor must be greater than zero");
  }
  assertEffectiveDateAllowed(
    confirmation.effectiveDate,
    snapshotLocalDate,
    confirmation.sameDaySnapshotAcknowledged,
  );
  return {
    ...movement,
    status: "CONFIRMED",
    confirmedAmountMinor: confirmation.amountMinor,
    effectiveDate: confirmation.effectiveDate,
    version: movement.version + 1,
  };
}

export function assertExpectedVersion(current: TransactionVersion, expectedVersion: number): void {
  assertMinorUnits(expectedVersion, "expectedVersion");
  if (expectedVersion < 0) {
    throw new RangeError("expectedVersion must not be negative");
  }
  if (!Number.isSafeInteger(current.version) || current.version < 0) {
    throw new RangeError("current version is invalid");
  }
  if (current.version !== expectedVersion) {
    throw new Error("Transaction version conflict");
  }
}

export function cashEffectMinor(
  direction: TransactionDirection,
  status: TransactionStatus,
  amountMinor: number,
): number {
  assertNonNegativeMinorUnits(amountMinor, "amountMinor");
  if (direction !== "INCOME" && direction !== "EXPENSE") {
    throw new RangeError("Unsupported transaction direction");
  }
  if (status !== "PENDING" && status !== "CONFIRMED" && status !== "CANCELED") {
    throw new RangeError("Unsupported transaction status");
  }
  if (status !== "CONFIRMED") {
    return 0;
  }
  return direction === "INCOME" ? amountMinor : -amountMinor;
}

import { addCivilDays, assertCivilDate, type CivilDate } from "./civil-date.mjs";
import {
  assertCurrencyCode,
  assertNonNegativeMinorUnits,
  assertMinorUnits,
  toSafeMinorUnits,
  type CurrencyCode,
} from "./money.mjs";
import { recurrenceOccurrencesBetween, type RecurrenceFrequency } from "./recurrence.mjs";

export interface ProjectionTransaction {
  readonly id: string;
  readonly type: "income" | "expense";
  readonly expectedAmountMinor: number;
  readonly dueDate: CivilDate;
  readonly status: "PENDING" | "CONFIRMED" | "CANCELED";
  readonly occurrenceId?: string;
}

export interface ProjectionRecurrence {
  readonly id: string;
  readonly type: "income" | "expense";
  readonly expectedAmountMinor: number;
  readonly frequency: RecurrenceFrequency;
  readonly startDate: CivilDate;
  readonly anchorDate: CivilDate;
  readonly twiceMonthlyDays?: readonly [number, number];
  readonly endDate?: CivilDate;
  readonly status: "ACTIVE" | "CANCELED";
}

export interface CashflowProjectionInput {
  readonly currency: CurrencyCode;
  readonly currentBalanceMinor: number;
  readonly today: CivilDate;
  readonly horizonDays: number;
  readonly transactions: readonly ProjectionTransaction[];
  readonly recurrences: readonly ProjectionRecurrence[];
}

export interface CashflowProjectionPoint {
  readonly date: CivilDate;
  readonly balanceMinor: number;
}

export function calculateCashflowProjection(
  input: CashflowProjectionInput,
): readonly CashflowProjectionPoint[] {
  assertCurrencyCode(input.currency);
  assertMinorUnits(input.currentBalanceMinor, "currentBalanceMinor");
  assertCivilDate(input.today, "today");
  if (
    !Number.isSafeInteger(input.horizonDays) ||
    input.horizonDays < 1 ||
    input.horizonDays > 366
  ) {
    throw new RangeError("horizonDays must be an integer from 1 to 366");
  }

  const endDate = addCivilDays(input.today, input.horizonDays);
  const materializedOccurrences = new Set<string>();
  const deltasByDate = new Map<CivilDate, bigint>();

  for (const transaction of input.transactions) {
    if (!transaction.id.trim()) throw new RangeError("Transaction IDs must not be empty");
    assertNonNegativeMinorUnits(transaction.expectedAmountMinor, "expectedAmountMinor");
    assertCivilDate(transaction.dueDate, "dueDate");
    if (transaction.occurrenceId) materializedOccurrences.add(transaction.occurrenceId);
    if (transaction.status !== "PENDING") continue;

    const date = laterCivilDate(transaction.dueDate, input.today);
    if (date > endDate) continue;
    addDelta(
      deltasByDate,
      date,
      transaction.type === "income"
        ? BigInt(transaction.expectedAmountMinor)
        : -BigInt(transaction.expectedAmountMinor),
    );
  }

  for (const recurrence of input.recurrences) {
    assertNonNegativeMinorUnits(recurrence.expectedAmountMinor, "expectedAmountMinor");
    assertCivilDate(recurrence.startDate, "recurrence.startDate");
    assertCivilDate(recurrence.anchorDate, "recurrence.anchorDate");
    if (recurrence.endDate !== undefined) assertCivilDate(recurrence.endDate, "recurrence.endDate");
    if (recurrence.status !== "ACTIVE" || recurrence.startDate > endDate) continue;

    const occurrences = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      ...(recurrence.twiceMonthlyDays === undefined
        ? {}
        : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
      fromDate: laterCivilDate(recurrence.startDate, input.today),
      toDate: endDate,
      ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
    });
    for (const occurrence of occurrences) {
      if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
      addDelta(
        deltasByDate,
        occurrence.date,
        recurrence.type === "income"
          ? BigInt(recurrence.expectedAmountMinor)
          : -BigInt(recurrence.expectedAmountMinor),
      );
    }
  }

  const points: CashflowProjectionPoint[] = [];
  let balance = BigInt(input.currentBalanceMinor);
  for (let day = 0; day <= input.horizonDays; day += 1) {
    const date = addCivilDays(input.today, day);
    balance += deltasByDate.get(date) ?? 0n;
    points.push({
      date,
      balanceMinor: toSafeMinorUnits(balance, "projectedBalanceMinor"),
    });
  }
  return points;
}

function addDelta(deltas: Map<CivilDate, bigint>, date: CivilDate, amount: bigint): void {
  deltas.set(date, (deltas.get(date) ?? 0n) + amount);
}

function laterCivilDate(first: CivilDate, second: CivilDate): CivilDate {
  return first > second ? first : second;
}

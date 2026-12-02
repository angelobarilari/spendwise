import { assertCivilDate, daysBetweenCivilDates, type CivilDate } from "./civil-date.mjs";
import {
  assertCurrencyCode,
  assertMinorUnits,
  assertNonNegativeMinorUnits,
  toSafeMinorUnits,
  type CurrencyCode,
} from "./money.mjs";

export interface PendingExpense {
  readonly amountMinor: number;
  readonly dueDate: CivilDate;
  readonly status: "PENDING" | "CONFIRMED" | "CANCELED";
}

export interface DailyBudgetInput {
  readonly currency: CurrencyCode;
  readonly currentBalanceMinor: number;
  readonly reserveMinor: number;
  readonly today: CivilDate;
  readonly targetDate: CivilDate;
  readonly expenses: readonly PendingExpense[];
}

export interface DailyBudgetResult {
  readonly currency: CurrencyCode;
  readonly today: CivilDate;
  readonly targetDate: CivilDate;
  readonly currentBalanceMinor: number;
  readonly commitmentsMinor: number;
  readonly reserveMinor: number;
  readonly freeBalanceMinor: number;
  readonly deficitMinor: number;
  readonly eligibleSpendingDays: number;
  readonly dailyBudgetMinor: number | null;
  readonly remainderMinor: number | null;
}

export function calculateDailyBudget(input: DailyBudgetInput): DailyBudgetResult {
  assertCurrencyCode(input.currency);
  assertMinorUnits(input.currentBalanceMinor, "currentBalanceMinor");
  assertNonNegativeMinorUnits(input.reserveMinor, "reserveMinor");
  assertCivilDate(input.today, "today");
  assertCivilDate(input.targetDate, "targetDate");

  const eligibleSpendingDays = daysBetweenCivilDates(input.today, input.targetDate);
  if (eligibleSpendingDays < 0) {
    throw new RangeError("targetDate must not be before today");
  }

  let commitments = 0n;
  for (const expense of input.expenses) {
    assertNonNegativeMinorUnits(expense.amountMinor, "expense.amountMinor");
    assertCivilDate(expense.dueDate, "expense.dueDate");
    if (!["PENDING", "CONFIRMED", "CANCELED"].includes(expense.status)) {
      throw new RangeError("expense.status must be a supported transaction status");
    }
    if (
      expense.status === "PENDING" &&
      expense.dueDate <= input.targetDate
    ) {
      commitments += BigInt(expense.amountMinor);
    }
  }

  const commitmentsMinor = toSafeMinorUnits(commitments, "commitmentsMinor");
  const freeBalance = BigInt(input.currentBalanceMinor) - commitments - BigInt(input.reserveMinor);
  const freeBalanceMinor = toSafeMinorUnits(freeBalance, "freeBalanceMinor");
  const deficitMinor = toSafeMinorUnits(freeBalance < 0n ? -freeBalance : 0n, "deficitMinor");
  const available = freeBalance > 0n ? freeBalance : 0n;

  return {
    currency: input.currency,
    today: input.today,
    targetDate: input.targetDate,
    currentBalanceMinor: input.currentBalanceMinor,
    commitmentsMinor,
    reserveMinor: input.reserveMinor,
    freeBalanceMinor,
    deficitMinor,
    eligibleSpendingDays,
    dailyBudgetMinor:
      eligibleSpendingDays === 0
        ? null
        : toSafeMinorUnits(available / BigInt(eligibleSpendingDays), "dailyBudgetMinor"),
    remainderMinor:
      eligibleSpendingDays === 0
        ? null
        : toSafeMinorUnits(available % BigInt(eligibleSpendingDays), "remainderMinor"),
  };
}

import {
  addCivilDays,
  assertCivilDate,
  maxCivilDate,
  type CivilDate,
} from "./civil-date.mjs";
import {
  calculateDailyBudget,
  type DailyBudgetInput,
  type DailyBudgetResult,
  type PendingExpense,
} from "./daily-budget.mjs";
import {
  assertCurrencyCode,
  assertMinorUnits,
  assertNonNegativeMinorUnits,
  toSafeMinorUnits,
  type CurrencyCode,
} from "./money.mjs";

export interface PaymentDelayInput {
  readonly currency: CurrencyCode;
  readonly currentBalanceMinor: number;
  readonly reserveMinor: number;
  readonly today: CivilDate;
  readonly expectedIncomeDate: CivilDate;
  readonly expectedIncomeAmountMinor: number;
  readonly delayDays: number;
  readonly expenses: readonly PendingExpense[];
}

export interface PaymentDelayResult {
  readonly currency: CurrencyCode;
  readonly originalTargetDate: CivilDate;
  readonly delayedIncomeDate: CivilDate;
  readonly baselineBudget: DailyBudgetResult;
  readonly delayedBudget: DailyBudgetResult;
  readonly dailyBudgetChangeMinor: number | null;
  readonly firstShortfallDate: CivilDate | null;
  readonly closingBalanceAfterDelayedIncomeMinor: number;
  readonly delayedIncomeIsForecastOnly: true;
}

function makeBudgetInput(
  input: PaymentDelayInput,
  targetDate: CivilDate,
): DailyBudgetInput {
  return {
    currency: input.currency,
    currentBalanceMinor: input.currentBalanceMinor,
    reserveMinor: input.reserveMinor,
    today: input.today,
    targetDate,
    expenses: input.expenses,
  };
}

export function calculatePaymentDelay(input: PaymentDelayInput): PaymentDelayResult {
  assertCurrencyCode(input.currency);
  assertMinorUnits(input.currentBalanceMinor, "currentBalanceMinor");
  assertNonNegativeMinorUnits(input.reserveMinor, "reserveMinor");
  assertNonNegativeMinorUnits(input.expectedIncomeAmountMinor, "expectedIncomeAmountMinor");
  assertCivilDate(input.today, "today");
  assertCivilDate(input.expectedIncomeDate, "expectedIncomeDate");
  if (!Number.isSafeInteger(input.delayDays) || input.delayDays < 0) {
    throw new RangeError("delayDays must be a non-negative safe integer");
  }

  const delayedIncomeDate = addCivilDays(input.expectedIncomeDate, input.delayDays);
  if (delayedIncomeDate < input.today) {
    throw new RangeError("Delayed income date must not be before today");
  }

  const originalTargetDate = maxCivilDate(input.today, input.expectedIncomeDate);
  const baselineBudget = calculateDailyBudget(makeBudgetInput(input, originalTargetDate));
  const delayedBudget = calculateDailyBudget(makeBudgetInput(input, delayedIncomeDate));

  let dailyBudgetChangeMinor: number | null = null;
  if (baselineBudget.dailyBudgetMinor !== null && delayedBudget.dailyBudgetMinor !== null) {
    dailyBudgetChangeMinor = toSafeMinorUnits(
      BigInt(delayedBudget.dailyBudgetMinor) - BigInt(baselineBudget.dailyBudgetMinor),
      "dailyBudgetChangeMinor",
    );
  }

  const expensesByDate = new Map<CivilDate, bigint>();
  for (const expense of input.expenses) {
    if (expense.status !== "PENDING" || expense.dueDate > delayedIncomeDate) {
      continue;
    }
    assertCivilDate(expense.dueDate, "expense.dueDate");
    assertNonNegativeMinorUnits(expense.amountMinor, "expense.amountMinor");
    const eventDate = maxCivilDate(input.today, expense.dueDate);
    expensesByDate.set(
      eventDate,
      (expensesByDate.get(eventDate) ?? 0n) + BigInt(expense.amountMinor),
    );
  }

  const eventDates = new Set<CivilDate>([...expensesByDate.keys(), delayedIncomeDate]);
  const orderedEventDates = [...eventDates].sort();
  let closingBalance = BigInt(input.currentBalanceMinor);
  const reserve = BigInt(input.reserveMinor);
  let firstShortfallDate: CivilDate | null =
    closingBalance < reserve ? input.today : null;

  for (const eventDate of orderedEventDates) {
    closingBalance -= expensesByDate.get(eventDate) ?? 0n;
    if (eventDate === delayedIncomeDate) {
      closingBalance += BigInt(input.expectedIncomeAmountMinor);
    }
    if (firstShortfallDate === null && closingBalance < reserve) {
      firstShortfallDate = eventDate;
    }
  }

  const commitmentsThroughDelay = delayedBudget.commitmentsMinor;
  const closingAfterIncome =
    BigInt(input.currentBalanceMinor) -
    BigInt(commitmentsThroughDelay) +
    BigInt(input.expectedIncomeAmountMinor);

  return {
    currency: input.currency,
    originalTargetDate,
    delayedIncomeDate,
    baselineBudget,
    delayedBudget,
    dailyBudgetChangeMinor,
    firstShortfallDate,
    closingBalanceAfterDelayedIncomeMinor: toSafeMinorUnits(
      closingAfterIncome,
      "closingBalanceAfterDelayedIncomeMinor",
    ),
    delayedIncomeIsForecastOnly: true,
  };
}

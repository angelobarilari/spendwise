import {
  assertCurrencyCode,
  assertNonNegativeMinorUnits,
  toSafeMinorUnits,
  type CurrencyCode,
} from "./money.mjs";

export interface FinancialRunwayInput {
  readonly currency: CurrencyCode;
  readonly availableFundsMinor: number;
  readonly monthlyEssentialExpensesMinor: number | null;
}

export interface FinancialRunwayResult {
  readonly currency: CurrencyCode;
  readonly status: "ESTIMATED" | "NEEDS_MONTHLY_COST";
  readonly availableFundsMinor: number;
  readonly monthlyEssentialExpensesMinor: number | null;
  readonly estimatedDays: number | null;
  readonly estimateUsesThirtyDayMonth: true;
}

export function calculateFinancialRunway(input: FinancialRunwayInput): FinancialRunwayResult {
  assertCurrencyCode(input.currency);
  assertNonNegativeMinorUnits(input.availableFundsMinor, "availableFundsMinor");

  if (input.monthlyEssentialExpensesMinor === null || input.monthlyEssentialExpensesMinor === 0) {
    if (input.monthlyEssentialExpensesMinor === 0) {
      assertNonNegativeMinorUnits(
        input.monthlyEssentialExpensesMinor,
        "monthlyEssentialExpensesMinor",
      );
    }
    return {
      currency: input.currency,
      status: "NEEDS_MONTHLY_COST",
      availableFundsMinor: input.availableFundsMinor,
      monthlyEssentialExpensesMinor: input.monthlyEssentialExpensesMinor,
      estimatedDays: null,
      estimateUsesThirtyDayMonth: true,
    };
  }

  assertNonNegativeMinorUnits(input.monthlyEssentialExpensesMinor, "monthlyEssentialExpensesMinor");
  const estimatedDays = toSafeMinorUnits(
    (BigInt(input.availableFundsMinor) * 30n) / BigInt(input.monthlyEssentialExpensesMinor),
    "estimatedDays",
  );

  return {
    currency: input.currency,
    status: "ESTIMATED",
    availableFundsMinor: input.availableFundsMinor,
    monthlyEssentialExpensesMinor: input.monthlyEssentialExpensesMinor,
    estimatedDays,
    estimateUsesThirtyDayMonth: true,
  };
}

import { calculateDailyBudget, type DailyBudgetInput } from "./daily-budget.mjs";
import { assertNonNegativeMinorUnits, assertMinorUnits, toSafeMinorUnits } from "./money.mjs";

export interface PurchaseImpactInput extends DailyBudgetInput {
  readonly purchaseAmountMinor: number;
}

export interface PurchaseImpactResult {
  readonly before: ReturnType<typeof calculateDailyBudget>;
  readonly after: ReturnType<typeof calculateDailyBudget>;
  readonly dailyBudgetChangeMinor: number | null;
  readonly createsDeficit: boolean;
}

export function calculatePurchaseImpact(input: PurchaseImpactInput): PurchaseImpactResult {
  assertNonNegativeMinorUnits(input.purchaseAmountMinor, "purchaseAmountMinor");
  if (input.purchaseAmountMinor === 0) {
    throw new RangeError("purchaseAmountMinor must be greater than zero");
  }

  const before = calculateDailyBudget(input);
  const afterBalance = BigInt(input.currentBalanceMinor) - BigInt(input.purchaseAmountMinor);
  const after = calculateDailyBudget({
    ...input,
    currentBalanceMinor: toSafeMinorUnits(afterBalance, "currentBalanceAfterPurchaseMinor"),
  });

  let dailyBudgetChangeMinor: number | null = null;
  if (before.dailyBudgetMinor !== null && after.dailyBudgetMinor !== null) {
    const change = BigInt(after.dailyBudgetMinor) - BigInt(before.dailyBudgetMinor);
    assertMinorUnits(Number(change), "dailyBudgetChangeMinor");
    dailyBudgetChangeMinor = Number(change);
  }

  return {
    before,
    after,
    dailyBudgetChangeMinor,
    createsDeficit: before.freeBalanceMinor >= 0 && after.freeBalanceMinor < 0,
  };
}

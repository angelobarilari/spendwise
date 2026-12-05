import { z } from "zod";
import { civilDateSchema, currencySchema, moneyMinorSchema } from "./common.js";

export const financialOverviewSchema = z
  .object({
    status: z.enum(["READY", "NEEDS_TARGET"]),
    currency: currencySchema,
    accountLocalToday: civilDateSchema,
    currentBalanceMinor: moneyMinorSchema,
    reserveMinor: moneyMinorSchema.nonnegative(),
    targetDate: civilDateSchema.nullable(),
    expectedIncomeMinor: moneyMinorSchema.nonnegative(),
    commitmentsMinor: moneyMinorSchema.nonnegative(),
    freeBalanceMinor: moneyMinorSchema,
    deficitMinor: moneyMinorSchema.nonnegative(),
    eligibleSpendingDays: z.number().int().nonnegative(),
    dailyBudgetMinor: moneyMinorSchema.nonnegative().nullable(),
    remainderMinor: moneyMinorSchema.nonnegative().nullable(),
  })
  .strict();

export type FinancialOverview = z.infer<typeof financialOverviewSchema>;

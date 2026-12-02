import { z } from "zod";
import { assertCivilDate } from "@spendwise/domain";

export { z };

function isValidCivilDate(value) {
  try {
    assertCivilDate(value);
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export const civilDate = z.string().refine(isValidCivilDate, {
  message: "Expected a valid YYYY-MM-DD civil date",
});
export const idempotencyKey = z.string().min(8).max(128);
export const moneyMinor = z.number().int().positive().safe();

export const transactionDetailsSchema = z
  .object({
    direction: z.enum(["INCOME", "EXPENSE"]),
    expectedAmountMinor: moneyMinor,
    dueDate: civilDate,
  })
  .strict();

export const walletSchema = z
  .object({
    openingBalanceMinor: z.number().int().safe(),
    snapshotLocalDate: civilDate,
    timeZone: z.string().trim().min(1).max(64),
  })
  .strict();

export const timeZoneSchema = z
  .object({
    timeZone: z.string().trim().min(1).max(64),
  })
  .strict();

export const createTransactionSchema = transactionDetailsSchema.extend({
  idempotencyKey,
});

export const updatePendingTransactionSchema = transactionDetailsSchema.extend({
  idempotencyKey,
  expectedVersion: z.number().int().positive().safe(),
});

export const confirmSchema = z
  .object({
    idempotencyKey,
    expectedVersion: z.number().int().positive().safe(),
    actualAmountMinor: moneyMinor,
    effectiveDate: civilDate,
    sameDaySnapshotAcknowledged: z.boolean(),
  })
  .strict();

export const rescheduleSchema = z
  .object({
    idempotencyKey,
    expectedVersion: z.number().int().positive().safe(),
    dueDate: civilDate,
  })
  .strict();

export const cancelSchema = z
  .object({
    idempotencyKey,
    expectedVersion: z.number().int().positive().safe(),
  })
  .strict();

export const correctSchema = confirmSchema
  .extend({
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

export const voidSchema = z
  .object({
    idempotencyKey,
    expectedVersion: z.number().int().positive().safe(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

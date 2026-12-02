import type { z } from "zod";

export { z };
export declare const civilDate: z.ZodString;
export declare const idempotencyKey: z.ZodString;
export declare const moneyMinor: z.ZodNumber;
export declare const transactionDetailsSchema: z.ZodObject<{
  direction: z.ZodEnum<{ INCOME: "INCOME"; EXPENSE: "EXPENSE" }>;
  expectedAmountMinor: typeof moneyMinor;
  dueDate: typeof civilDate;
}>;
export declare const walletSchema: z.ZodObject<{
  openingBalanceMinor: z.ZodNumber;
  snapshotLocalDate: typeof civilDate;
  timeZone: z.ZodString;
}>;
export declare const timeZoneSchema: z.ZodObject<{
  timeZone: z.ZodString;
}>;
export declare const createTransactionSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  direction: z.ZodEnum<{ INCOME: "INCOME"; EXPENSE: "EXPENSE" }>;
  expectedAmountMinor: typeof moneyMinor;
  dueDate: typeof civilDate;
}>;
export declare const updatePendingTransactionSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
  direction: z.ZodEnum<{ INCOME: "INCOME"; EXPENSE: "EXPENSE" }>;
  expectedAmountMinor: typeof moneyMinor;
  dueDate: typeof civilDate;
}>;
export declare const confirmSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
  actualAmountMinor: typeof moneyMinor;
  effectiveDate: typeof civilDate;
  sameDaySnapshotAcknowledged: z.ZodBoolean;
}>;
export declare const rescheduleSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
  dueDate: typeof civilDate;
}>;
export declare const cancelSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
}>;
export declare const correctSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
  actualAmountMinor: typeof moneyMinor;
  effectiveDate: typeof civilDate;
  sameDaySnapshotAcknowledged: z.ZodBoolean;
  reason: z.ZodOptional<z.ZodString>;
}>;
export declare const voidSchema: z.ZodObject<{
  idempotencyKey: typeof idempotencyKey;
  expectedVersion: z.ZodNumber;
  reason: z.ZodOptional<z.ZodString>;
}>;

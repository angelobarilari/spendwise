import { z } from "zod";
import { assertCivilDate } from "@spendwise/domain";

const isCivilDate = (value: string): boolean => {
  try {
    assertCivilDate(value);
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
};

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
};

export const civilDateSchema = z.string().refine(isCivilDate, {
  message: "Expected a valid YYYY-MM-DD civil date",
});

export const idempotencyKeySchema = z.string().min(8).max(128);
export const moneyMinorSchema = z.number().int().safe();
export const positiveMoneyMinorSchema = moneyMinorSchema.positive();

export const walletSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(80),
    currency: z.enum(["BRL", "USD", "EUR", "GBP"]),
    openingBalanceMinor: moneyMinorSchema,
    snapshotLocalDate: civilDateSchema,
    timeZone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isTimeZone, { message: "Expected a valid IANA timezone" }),
    version: z.number().int().positive().safe(),
  })
  .strict();

export const transactionSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(["income", "expense"]),
    description: z.string().trim().min(1).max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: z.enum(["BRL", "USD", "EUR", "GBP"]),
    dueDate: civilDateSchema,
    status: z.enum(["PENDING", "CONFIRMED", "CANCELED"]),
    confirmedAmountMinor: positiveMoneyMinorSchema.optional(),
    effectiveDate: civilDateSchema.optional(),
    version: z.number().int().positive().safe(),
  })
  .strict()
  .superRefine((transaction, context) => {
    if (transaction.status === "CONFIRMED") {
      if (transaction.confirmedAmountMinor === undefined) {
        context.addIssue({
          code: "custom",
          message: "Confirmed transactions require an actual amount",
          path: ["confirmedAmountMinor"],
        });
      }
      if (transaction.effectiveDate === undefined) {
        context.addIssue({
          code: "custom",
          message: "Confirmed transactions require an effective date",
          path: ["effectiveDate"],
        });
      }
    }
  });

export const createTransactionSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(["income", "expense"]),
    description: z.string().trim().min(1).max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: z.enum(["BRL", "USD", "EUR", "GBP"]),
    dueDate: civilDateSchema,
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export const confirmTransactionSchema = z
  .object({
    expectedVersion: z.number().int().positive().safe(),
    actualAmountMinor: positiveMoneyMinorSchema,
    effectiveDate: civilDateSchema,
    sameDaySnapshotAcknowledged: z.boolean(),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

const accountDataSchema = z
  .object({
    formatVersion: z.literal(1),
    wallet: walletSchema,
    transactions: z.array(transactionSchema).max(400),
  })
  .strict()
  .superRefine((account, context) => {
    const transactionIds = new Set<string>();
    for (const [index, transaction] of account.transactions.entries()) {
      if (transaction.currency !== account.wallet.currency) {
        context.addIssue({
          code: "custom",
          message: "Transaction currency must match the wallet currency",
          path: ["transactions", index, "currency"],
        });
      }
      if (transactionIds.has(transaction.id)) {
        context.addIssue({
          code: "custom",
          message: "Transaction IDs must be unique",
          path: ["transactions", index, "id"],
        });
      }
      transactionIds.add(transaction.id);
    }
  });

export const accountExportSchema = accountDataSchema
  .extend({ exportedAt: z.string().datetime() })
  .strict();

export const accountImportSchema = accountDataSchema
  .extend({ confirmImport: z.literal(true) })
  .strict();

export const accountImportResultSchema = z
  .object({
    status: z.literal("imported"),
    importedTransactions: z.number().int().min(0).max(400),
  })
  .strict();

export const apiErrorSchema = z
  .object({
    requestId: z.string().uuid(),
    code: z.string().min(1),
    message: z.string().min(1),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  })
  .strict();

export type Wallet = z.infer<typeof walletSchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type CreateTransaction = z.infer<typeof createTransactionSchema>;
export type ConfirmTransaction = z.infer<typeof confirmTransactionSchema>;
export type AccountExport = z.infer<typeof accountExportSchema>;
export type AccountImport = z.infer<typeof accountImportSchema>;
export type AccountImportResult = z.infer<typeof accountImportResultSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

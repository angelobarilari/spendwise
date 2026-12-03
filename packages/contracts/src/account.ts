import { z } from "zod";
import { recurrenceSchema } from "./recurrences.js";
import { transactionAdjustmentSchema, transactionSchema } from "./transactions.js";
import { walletSchema } from "./wallet.js";

const transactionListSchema = z.array(transactionSchema).max(400);

function validateTransactions(
  account: {
    wallet: z.infer<typeof walletSchema>;
    transactions: z.infer<typeof transactionListSchema>;
  },
  context: z.RefinementCtx,
): void {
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
    if (
      transaction.status === "CONFIRMED" &&
      transaction.effectiveDate === account.wallet.snapshotLocalDate &&
      transaction.sameDaySnapshotAcknowledgedAt === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "Same-day confirmed transactions require opening snapshot acknowledgement",
        path: ["transactions", index, "sameDaySnapshotAcknowledgedAt"],
      });
    }
  }
}

const accountDataV1Schema = z
  .object({
    formatVersion: z.literal(1),
    wallet: walletSchema,
    transactions: transactionListSchema,
  })
  .strict()
  .superRefine(validateTransactions);

const accountDataV2Schema = z
  .object({
    formatVersion: z.literal(2),
    wallet: walletSchema,
    transactions: transactionListSchema,
    recurrences: z.array(recurrenceSchema).max(400),
    adjustments: z.array(transactionAdjustmentSchema).max(400),
  })
  .strict()
  .superRefine((account, context) => {
    validateTransactions(account, context);

    if (
      account.transactions.length + account.recurrences.length + account.adjustments.length >
      498
    ) {
      context.addIssue({
        code: "custom",
        message: "The complete account contains more records than one atomic import can write",
        path: ["transactions"],
      });
    }

    const recurrenceIds = new Set<string>();
    for (const [index, recurrence] of account.recurrences.entries()) {
      if (recurrence.currency !== account.wallet.currency) {
        context.addIssue({
          code: "custom",
          message: "Recurrence currency must match the wallet currency",
          path: ["recurrences", index, "currency"],
        });
      }
      if (recurrenceIds.has(recurrence.id)) {
        context.addIssue({
          code: "custom",
          message: "Recurrence IDs must be unique",
          path: ["recurrences", index, "id"],
        });
      }
      recurrenceIds.add(recurrence.id);
    }

    const transactionsById = new Map(
      account.transactions.map((transaction) => [transaction.id, transaction]),
    );
    for (const [index, transaction] of account.transactions.entries()) {
      if (
        transaction.recurrenceId !== undefined &&
        (!recurrenceIds.has(transaction.recurrenceId) ||
          !transaction.occurrenceId?.startsWith(`${transaction.recurrenceId}:`))
      ) {
        context.addIssue({
          code: "custom",
          message: "Recurring transactions must reference an included recurrence and occurrence",
          path: ["transactions", index, "recurrenceId"],
        });
      }
    }

    const adjustmentIds = new Set<string>();
    const reversedTransactions = new Set<string>();
    for (const [index, adjustment] of account.adjustments.entries()) {
      const original = transactionsById.get(adjustment.transactionId);
      if (!original) {
        context.addIssue({
          code: "custom",
          message: "Adjustments must reference an included transaction",
          path: ["adjustments", index, "transactionId"],
        });
        continue;
      }
      if (adjustmentIds.has(adjustment.id)) {
        context.addIssue({
          code: "custom",
          message: "Adjustment IDs must be unique",
          path: ["adjustments", index, "id"],
        });
      }
      adjustmentIds.add(adjustment.id);
      if (adjustment.action === "REVERSE") {
        if (reversedTransactions.has(adjustment.transactionId)) {
          context.addIssue({
            code: "custom",
            message: "A transaction may have only one reversal",
            path: ["adjustments", index, "transactionId"],
          });
        }
        reversedTransactions.add(adjustment.transactionId);
        if (original.reversedByAdjustmentId !== adjustment.id) {
          context.addIssue({
            code: "custom",
            message: "Reversal records must match the transaction reversal reference",
            path: ["adjustments", index, "id"],
          });
        }
      } else if (adjustment.after === undefined) {
        context.addIssue({
          code: "custom",
          message: "Corrections must include their resulting financial values",
          path: ["adjustments", index, "after"],
        });
      }
    }
    for (const [index, transaction] of account.transactions.entries()) {
      if (
        transaction.reversedByAdjustmentId !== undefined &&
        !account.adjustments.some(
          (adjustment) =>
            adjustment.id === transaction.reversedByAdjustmentId &&
            adjustment.action === "REVERSE" &&
            adjustment.transactionId === transaction.id,
        )
      ) {
        context.addIssue({
          code: "custom",
          message: "Reversed transactions must include their reversal audit record",
          path: ["transactions", index, "reversedByAdjustmentId"],
        });
      }
    }
  });

export const accountExportSchema = z.union([
  accountDataV1Schema.extend({ exportedAt: z.string().datetime() }).strict(),
  accountDataV2Schema.extend({ exportedAt: z.string().datetime() }).strict(),
]);

export const accountImportSchema = z.union([
  accountDataV1Schema.extend({ confirmImport: z.literal(true) }).strict(),
  accountDataV2Schema.extend({ confirmImport: z.literal(true) }).strict(),
]);

export const accountImportResultSchema = z
  .object({
    status: z.literal("imported"),
    importedTransactions: z.number().int().min(0).max(400),
    importedRecurrences: z.number().int().min(0).max(400).optional(),
    importedAdjustments: z.number().int().min(0).max(400).optional(),
  })
  .strict();

export const accountDeletionRequestSchema = z
  .object({
    confirmation: z.literal("DELETE"),
  })
  .strict();

export const accountDeletionResponseSchema = z
  .object({
    status: z.literal("scheduled"),
    requestedAt: z.string().datetime(),
  })
  .strict();

export type AccountExport = z.infer<typeof accountExportSchema>;
export type AccountImport = z.infer<typeof accountImportSchema>;
export type AccountImportResult = z.infer<typeof accountImportResultSchema>;
export type AccountDeletionRequest = z.infer<typeof accountDeletionRequestSchema>;
export type AccountDeletionResponse = z.infer<typeof accountDeletionResponseSchema>;

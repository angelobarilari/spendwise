import { z } from "zod";
import {
  civilDateSchema,
  currencySchema,
  entityIdSchema,
  idempotencyKeySchema,
  positiveMoneyMinorSchema,
  versionSchema,
} from "./common.js";

export const transactionSchema = z
  .object({
    id: entityIdSchema,
    type: z.enum(["income", "expense"]),
    description: z.string().trim().min(1).max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: currencySchema,
    dueDate: civilDateSchema,
    status: z.enum(["PENDING", "CONFIRMED", "CANCELED"]),
    confirmedAmountMinor: positiveMoneyMinorSchema.optional(),
    effectiveDate: civilDateSchema.optional(),
    confirmedAt: z.string().datetime().optional(),
    sameDaySnapshotAcknowledgedAt: z.string().datetime().optional(),
    reversedByAdjustmentId: entityIdSchema.optional(),
    recurrenceId: entityIdSchema.optional(),
    occurrenceId: z.string().min(1).max(256).optional(),
    note: z.string().trim().max(500).optional(),
    version: versionSchema,
    createdAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .strict()
  .superRefine((transaction, context) => {
    if ((transaction.recurrenceId === undefined) !== (transaction.occurrenceId === undefined)) {
      context.addIssue({
        code: "custom",
        message: "recurrenceId and occurrenceId must be provided together",
        path: ["occurrenceId"],
      });
    }
    const confirmedFieldsPresent =
      transaction.confirmedAmountMinor !== undefined && transaction.effectiveDate !== undefined;
    if (transaction.status === "CONFIRMED" && !confirmedFieldsPresent) {
      context.addIssue({
        code: "custom",
        message: "Confirmed transactions require an actual amount and effective date",
        path: ["confirmedAmountMinor"],
      });
    }
    if (transaction.status !== "CONFIRMED" && confirmedFieldsPresent) {
      context.addIssue({
        code: "custom",
        message: "Only confirmed transactions may include actual amounts and effective dates",
        path: ["status"],
      });
    }
  });

export const createTransactionSchema = z
  .object({
    id: entityIdSchema,
    idempotencyKey: idempotencyKeySchema,
    type: z.enum(["income", "expense"]),
    description: z.string().trim().min(1).max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: currencySchema,
    dueDate: civilDateSchema,
    status: z.enum(["PENDING", "CONFIRMED"]).default("PENDING"),
    confirmedAmountMinor: positiveMoneyMinorSchema.optional(),
    effectiveDate: civilDateSchema.optional(),
    sameDaySnapshotAcknowledged: z.boolean().optional(),
    recurrenceId: entityIdSchema.optional(),
    occurrenceId: z.string().min(1).max(256).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((transaction, context) => {
    if ((transaction.recurrenceId === undefined) !== (transaction.occurrenceId === undefined)) {
      context.addIssue({
        code: "custom",
        message: "recurrenceId and occurrenceId must be provided together",
        path: ["occurrenceId"],
      });
    }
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
    } else if (
      transaction.confirmedAmountMinor !== undefined ||
      transaction.effectiveDate !== undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "Pending transactions may not include actual amounts or effective dates",
        path: ["status"],
      });
    }
  });

export const updateTransactionSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    expectedVersion: versionSchema,
    type: z.enum(["income", "expense"]).optional(),
    description: z.string().trim().min(1).max(160).optional(),
    expectedAmountMinor: positiveMoneyMinorSchema.optional(),
    dueDate: civilDateSchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.type !== undefined ||
      value.description !== undefined ||
      value.expectedAmountMinor !== undefined ||
      value.dueDate !== undefined ||
      value.note !== undefined,
    { message: "At least one transaction field must be updated" },
  );

export const confirmTransactionSchema = z
  .object({
    expectedVersion: versionSchema,
    actualAmountMinor: positiveMoneyMinorSchema,
    effectiveDate: civilDateSchema,
    sameDaySnapshotAcknowledged: z.boolean().default(false),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export const rescheduleTransactionSchema = z
  .object({
    expectedVersion: versionSchema,
    dueDate: civilDateSchema,
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export const cancelTransactionSchema = z
  .object({
    expectedVersion: versionSchema,
    idempotencyKey: idempotencyKeySchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const correctTransactionSchema = z
  .object({
    expectedVersion: versionSchema,
    actualAmountMinor: positiveMoneyMinorSchema,
    effectiveDate: civilDateSchema,
    sameDaySnapshotAcknowledged: z.boolean().default(false),
    idempotencyKey: idempotencyKeySchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const reverseTransactionSchema = z
  .object({
    expectedVersion: versionSchema,
    idempotencyKey: idempotencyKeySchema,
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export const transactionStatusFilterSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "CANCELED",
  "OVERDUE",
]);

export const transactionViewSchema = transactionSchema.extend({
  displayStatus: transactionStatusFilterSchema,
  accountLocalToday: civilDateSchema,
});

export const transactionListSchema = z
  .object({
    transactions: z.array(transactionViewSchema).max(400),
    accountLocalToday: civilDateSchema,
    nextCursor: z.string().optional(),
  })
  .strict();

export const transactionAdjustmentSchema = z
  .object({
    id: entityIdSchema,
    transactionId: entityIdSchema,
    action: z.enum(["CORRECT", "REVERSE"]),
    priorVersion: versionSchema,
    actorUid: z.string().min(1),
    createdAt: z.string().datetime(),
    reason: z.string().max(500).optional(),
    before: z
      .object({
        confirmedAmountMinor: positiveMoneyMinorSchema,
        effectiveDate: civilDateSchema,
      })
      .strict(),
    after: z
      .object({
        confirmedAmountMinor: positiveMoneyMinorSchema,
        effectiveDate: civilDateSchema,
      })
      .strict()
      .optional(),
  })
  .strict();

export type Transaction = z.infer<typeof transactionSchema>;
export type CreateTransaction = z.infer<typeof createTransactionSchema>;
export type UpdateTransaction = z.infer<typeof updateTransactionSchema>;
export type ConfirmTransaction = z.infer<typeof confirmTransactionSchema>;
export type RescheduleTransaction = z.infer<typeof rescheduleTransactionSchema>;
export type CancelTransaction = z.infer<typeof cancelTransactionSchema>;
export type CorrectTransaction = z.infer<typeof correctTransactionSchema>;
export type ReverseTransaction = z.infer<typeof reverseTransactionSchema>;
export type TransactionView = z.infer<typeof transactionViewSchema>;
export type TransactionList = z.infer<typeof transactionListSchema>;
export type TransactionAdjustment = z.infer<typeof transactionAdjustmentSchema>;
export type TransactionStatusFilter = z.infer<typeof transactionStatusFilterSchema>;

import { z } from "zod";
import {
  civilDateSchema,
  currencySchema,
  entityIdSchema,
  idempotencyKeySchema,
  positiveMoneyMinorSchema,
  versionSchema,
} from "./common.js";
import { transactionViewSchema } from "./transactions.js";

export const recurrenceSchema = z
  .object({
    id: entityIdSchema,
    type: z.enum(["income", "expense"]),
    description: z.string().trim().max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: currencySchema,
    frequency: z.enum(["WEEKLY", "BIWEEKLY", "TWICE_MONTHLY", "MONTHLY"]),
    startDate: civilDateSchema,
    anchorDate: civilDateSchema,
    twiceMonthlyDays: z
      .tuple([z.number().int().min(1).max(28), z.number().int().min(1).max(28)])
      .optional(),
    endDate: civilDateSchema.optional(),
    status: z.enum(["ACTIVE", "CANCELED"]),
    note: z.string().trim().max(500).optional(),
    version: versionSchema,
    createdAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .strict()
  .superRefine((recurrence, context) => {
    if (recurrence.anchorDate < recurrence.startDate) {
      context.addIssue({
        code: "custom",
        message: "anchorDate may not precede startDate",
        path: ["anchorDate"],
      });
    }
    if (recurrence.frequency === "TWICE_MONTHLY") {
      if (
        recurrence.twiceMonthlyDays === undefined ||
        recurrence.twiceMonthlyDays[0] >= recurrence.twiceMonthlyDays[1]
      ) {
        context.addIssue({
          code: "custom",
          message: "Twice-monthly days must be distinct and ascending",
          path: ["twiceMonthlyDays"],
        });
      }
    } else if (recurrence.twiceMonthlyDays !== undefined) {
      context.addIssue({
        code: "custom",
        message: "twiceMonthlyDays is only valid for twice-monthly recurrences",
        path: ["twiceMonthlyDays"],
      });
    }
    if (recurrence.endDate !== undefined && recurrence.endDate < recurrence.startDate) {
      context.addIssue({
        code: "custom",
        message: "endDate may not precede startDate",
        path: ["endDate"],
      });
    }
  });

export const createRecurrenceSchema = z
  .object({
    id: entityIdSchema,
    idempotencyKey: idempotencyKeySchema,
    type: z.enum(["income", "expense"]),
    description: z.string().trim().max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: currencySchema,
    frequency: z.enum(["WEEKLY", "BIWEEKLY", "TWICE_MONTHLY", "MONTHLY"]),
    startDate: civilDateSchema,
    anchorDate: civilDateSchema,
    twiceMonthlyDays: z
      .tuple([z.number().int().min(1).max(28), z.number().int().min(1).max(28)])
      .optional(),
    endDate: civilDateSchema.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((recurrence, context) => {
    if (recurrence.anchorDate < recurrence.startDate) {
      context.addIssue({
        code: "custom",
        message: "anchorDate may not precede startDate",
        path: ["anchorDate"],
      });
    }
    if (recurrence.frequency === "TWICE_MONTHLY") {
      if (
        recurrence.twiceMonthlyDays === undefined ||
        recurrence.twiceMonthlyDays[0] >= recurrence.twiceMonthlyDays[1]
      ) {
        context.addIssue({
          code: "custom",
          message: "Twice-monthly days must be distinct and ascending",
          path: ["twiceMonthlyDays"],
        });
      }
    } else if (recurrence.twiceMonthlyDays !== undefined) {
      context.addIssue({
        code: "custom",
        message: "twiceMonthlyDays is only valid for twice-monthly recurrences",
        path: ["twiceMonthlyDays"],
      });
    }
    if (recurrence.endDate !== undefined && recurrence.endDate < recurrence.startDate) {
      context.addIssue({
        code: "custom",
        message: "endDate may not precede startDate",
        path: ["endDate"],
      });
    }
  });

export const updateRecurrenceSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    expectedVersion: versionSchema,
    expectedAmountMinor: positiveMoneyMinorSchema.optional(),
    description: z.string().trim().max(160).optional(),
    anchorDate: civilDateSchema.optional(),
    twiceMonthlyDays: z
      .tuple([z.number().int().min(1).max(28), z.number().int().min(1).max(28)])
      .optional(),
    endDate: civilDateSchema.nullable().optional(),
    status: z.enum(["ACTIVE", "CANCELED"]).optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.twiceMonthlyDays !== undefined &&
      value.twiceMonthlyDays[0] >= value.twiceMonthlyDays[1]
    ) {
      context.addIssue({
        code: "custom",
        message: "Twice-monthly days must be distinct and ascending",
        path: ["twiceMonthlyDays"],
      });
    }
  })
  .refine(
    (value) =>
      value.expectedAmountMinor !== undefined ||
      value.description !== undefined ||
      value.anchorDate !== undefined ||
      value.twiceMonthlyDays !== undefined ||
      value.endDate !== undefined ||
      value.status !== undefined ||
      value.note !== undefined,
    { message: "At least one recurrence field must be updated" },
  );

export const recurrenceOccurrenceSchema = z
  .object({
    occurrenceId: z.string().min(1).max(256),
    recurrenceId: entityIdSchema,
    date: civilDateSchema,
    type: z.enum(["income", "expense"]),
    description: z.string().trim().max(160),
    expectedAmountMinor: positiveMoneyMinorSchema,
    currency: currencySchema,
    note: z.string().trim().max(500).optional(),
    transaction: transactionViewSchema.optional(),
  })
  .strict();

export const recurrenceOccurrenceListSchema = z
  .object({
    occurrences: z.array(recurrenceOccurrenceSchema).max(400),
  })
  .strict();

export const recurrenceListSchema = z.array(recurrenceSchema).max(400);

export type Recurrence = z.infer<typeof recurrenceSchema>;
export type CreateRecurrence = z.infer<typeof createRecurrenceSchema>;
export type UpdateRecurrence = z.infer<typeof updateRecurrenceSchema>;
export type RecurrenceOccurrenceView = z.infer<typeof recurrenceOccurrenceSchema>;

import { civilDateSchema } from "@spendwise/contracts";
import { z } from "zod";

const moneyInputPattern = /^\d+(?:\.\d{0,2})?$/;

export function createTransactionFormSchema(snapshotDate: string) {
  return z
    .object({
      type: z.enum(["income", "expense"]),
      description: z.string().trim().min(1).max(160),
      expectedAmount: z.string().regex(moneyInputPattern),
      dueDate: civilDateSchema,
      note: z.string().max(500),
      completed: z.boolean(),
      actualAmount: z.string(),
      effectiveDate: civilDateSchema,
      sameDaySnapshotAcknowledged: z.boolean(),
    })
    .superRefine((values, context) => {
      if (!values.completed) return;
      if (!moneyInputPattern.test(values.actualAmount)) {
        context.addIssue({
          code: "custom",
          message: "Enter the actual amount.",
          path: ["actualAmount"],
        });
      }
      if (values.effectiveDate < snapshotDate) {
        context.addIssue({
          code: "custom",
          message: "A completed movement cannot be dated before the opening snapshot.",
          path: ["effectiveDate"],
        });
      }
      if (values.effectiveDate === snapshotDate && !values.sameDaySnapshotAcknowledged) {
        context.addIssue({
          code: "custom",
          message: "Confirm that this movement happened after the opening snapshot.",
          path: ["sameDaySnapshotAcknowledged"],
        });
      }
    });
}

export type TransactionFormValues = z.infer<ReturnType<typeof createTransactionFormSchema>>;

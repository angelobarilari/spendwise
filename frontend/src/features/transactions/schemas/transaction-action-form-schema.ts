import { civilDateSchema } from "@spendwise/contracts";
import { z } from "zod";

export type TransactionAction = "confirm" | "reschedule" | "cancel" | "correct" | "reverse";

const moneyInputPattern = /^\d+(?:\.\d{0,2})?$/;

export function createTransactionActionFormSchema(action: TransactionAction, snapshotDate: string) {
  return z
    .object({
      amount: z.string(),
      date: civilDateSchema,
      sameDaySnapshotAcknowledged: z.boolean(),
      reason: z.string().max(500),
    })
    .superRefine((values, context) => {
      if (action === "confirm" || action === "correct") {
        if (!moneyInputPattern.test(values.amount)) {
          context.addIssue({
            code: "custom",
            message: "Enter the actual amount.",
            path: ["amount"],
          });
        }
        if (values.date < snapshotDate) {
          context.addIssue({
            code: "custom",
            message: "A completed movement cannot be dated before the opening snapshot.",
            path: ["date"],
          });
        }
        if (values.date === snapshotDate && !values.sameDaySnapshotAcknowledged) {
          context.addIssue({
            code: "custom",
            message: "Confirm that this movement happened after the opening snapshot.",
            path: ["sameDaySnapshotAcknowledged"],
          });
        }
      }
      if (action === "reverse" && values.reason.trim().length === 0) {
        context.addIssue({
          code: "custom",
          message: "Explain why this confirmation is being voided.",
          path: ["reason"],
        });
      }
    });
}

export type TransactionActionFormValues = z.infer<
  ReturnType<typeof createTransactionActionFormSchema>
>;

import { civilDateSchema } from "@spendwise/contracts";
import { z } from "zod";

export function createRecurrenceFormSchema({
  accountLocalToday,
  isEditing,
  currentNextDate,
}: {
  accountLocalToday: string;
  isEditing: boolean;
  currentNextDate: string | undefined;
}) {
  return z
    .object({
      type: z.enum(["income", "expense"]),
      description: z.string().trim().max(160),
      expectedAmount: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
      frequency: z.enum(["WEEKLY", "BIWEEKLY", "TWICE_MONTHLY", "MONTHLY"]),
      startDate: civilDateSchema,
      anchorDate: civilDateSchema,
      firstDay: z.string(),
      secondDay: z.string(),
      endDate: z.string(),
      note: z.string().max(500),
    })
    .superRefine((values, context) => {
      if (values.anchorDate < values.startDate) {
        context.addIssue({
          code: "custom",
          message: "The recurrence anchor cannot precede its start date.",
          path: ["anchorDate"],
        });
      }
      if (
        isEditing &&
        values.frequency !== "TWICE_MONTHLY" &&
        values.anchorDate <= accountLocalToday
      ) {
        context.addIssue({
          code: "custom",
          message: "Choose a future date for the next occurrence.",
          path: ["anchorDate"],
        });
      }
      if (values.endDate) {
        const endDate = civilDateSchema.safeParse(values.endDate);
        if (!endDate.success || values.endDate < values.startDate) {
          context.addIssue({
            code: "custom",
            message: "Choose an end date on or after the start date.",
            path: ["endDate"],
          });
        }
        if (
          isEditing &&
          values.anchorDate !== currentNextDate &&
          values.anchorDate > values.endDate
        ) {
          context.addIssue({
            code: "custom",
            message: "The next occurrence must be on or before the end date.",
            path: ["endDate"],
          });
        }
      }
      if (values.frequency === "TWICE_MONTHLY") {
        const firstDay = Number(values.firstDay);
        const secondDay = Number(values.secondDay);
        if (
          !Number.isInteger(firstDay) ||
          !Number.isInteger(secondDay) ||
          firstDay < 1 ||
          firstDay > 28 ||
          secondDay < 1 ||
          secondDay > 28 ||
          firstDay >= secondDay
        ) {
          context.addIssue({
            code: "custom",
            message: "Choose two different days from 1 through 28, in ascending order.",
            path: ["secondDay"],
          });
        }
      }
    });
}

export type RecurrenceFormValues = z.infer<ReturnType<typeof createRecurrenceFormSchema>>;

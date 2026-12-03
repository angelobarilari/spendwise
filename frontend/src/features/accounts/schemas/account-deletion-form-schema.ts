import { z } from "zod";

export function createAccountDeletionFormSchema(requiresPassword: boolean) {
  return z
    .object({
      currentPassword: z.string(),
      confirmation: z.string(),
      confirmed: z.boolean(),
    })
    .superRefine((values, context) => {
      if (requiresPassword && !values.currentPassword) {
        context.addIssue({
          code: "custom",
          message: "Enter your current password.",
          path: ["currentPassword"],
        });
      }
      if (values.confirmation !== "DELETE") {
        context.addIssue({
          code: "custom",
          message: "Type DELETE exactly to confirm.",
          path: ["confirmation"],
        });
      }
      if (!values.confirmed) {
        context.addIssue({
          code: "custom",
          message: "Confirm that you understand this action.",
          path: ["confirmed"],
        });
      }
    });
}

export type AccountDeletionFormValues = z.infer<ReturnType<typeof createAccountDeletionFormSchema>>;

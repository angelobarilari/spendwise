import { z } from "zod";

export type AuthMode = "sign-in" | "sign-up" | "recovery";

export function getAuthFormSchema(mode: AuthMode, isPasswordRecovery = false) {
  return z
    .object({
      email: isPasswordRecovery ? z.string() : z.string().email(),
      password: z.string(),
      confirmPassword: z.string(),
    })
    .superRefine((values, context) => {
      if ((mode === "sign-up" || isPasswordRecovery) && values.password.length < 8) {
        context.addIssue({
          code: "custom",
          message: "Choose a password with at least eight characters.",
          path: ["password"],
        });
      }
      if (
        (mode === "sign-up" || isPasswordRecovery) &&
        values.password !== values.confirmPassword
      ) {
        context.addIssue({
          code: "custom",
          message: "The passwords do not match.",
          path: ["confirmPassword"],
        });
      }
    });
}

export type AuthFormValues = z.infer<ReturnType<typeof getAuthFormSchema>>;

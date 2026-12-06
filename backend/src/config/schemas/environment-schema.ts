import { z } from "zod";

const corsAllowedOriginsSchema = z
  .string()
  .optional()
  .transform(
    (value) =>
      value
        ?.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean) ?? [],
  )
  .pipe(z.array(z.string().url()))
  .superRefine((origins, context) => {
    origins.forEach((origin, index) => {
      const url = new URL(origin);
      if (
        url.origin !== origin ||
        (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      ) {
        context.addIssue({
          code: "custom",
          message: "Origins must be HTTPS origins without paths or trailing slashes.",
          path: [index],
        });
      }
    });
  });

export const environmentSchema = z.object({
  GCLOUD_PROJECT: z.string().optional(),
  FIREBASE_CONFIG: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FUNCTIONS_EMULATOR: z.string().optional(),
  CORS_ALLOWED_ORIGINS: corsAllowedOriginsSchema,
  CRON_SECRET: z.string().min(32).optional(),
  VERCEL: z.string().optional(),
  VERCEL_URL: z.string().optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
});

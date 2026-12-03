import { z } from "zod";
import { assertCivilDate } from "@spendwise/domain";

function isCivilDate(value: string): boolean {
  try {
    assertCivilDate(value);
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export const civilDateSchema = z.string().refine(isCivilDate, {
  message: "Expected a valid YYYY-MM-DD civil date",
});
export const entityIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/, "IDs may not contain path separators");
export const idempotencyKeySchema = z.string().min(8).max(128);
export const moneyMinorSchema = z.number().int().safe();
export const positiveMoneyMinorSchema = moneyMinorSchema.positive();
export const currencySchema = z.enum(["BRL", "USD", "EUR", "GBP"]);
export const versionSchema = z.number().int().positive().safe();
export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isTimeZone, { message: "Expected a valid IANA timezone" });

export const apiErrorSchema = z
  .object({
    requestId: z.string().uuid(),
    code: z.string().min(1),
    message: z.string().min(1),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  })
  .strict();

export const apiHealthResponseSchema = z
  .object({
    status: z.literal("ok"),
    requestId: z.string().uuid(),
  })
  .strict();

export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiHealthResponse = z.infer<typeof apiHealthResponseSchema>;

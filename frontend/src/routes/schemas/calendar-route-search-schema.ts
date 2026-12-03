import { z } from "zod";
import { civilDateSchema } from "@spendwise/contracts";

export const calendarSearchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  date: civilDateSchema.optional(),
});

import { z } from "zod";

export const calculatorIdSchema = z.enum([
  "daily-budget",
  "affordability",
  "runway",
  "payment-delay",
]);

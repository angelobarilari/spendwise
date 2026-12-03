import { z } from "zod";

export const walletFormSchema = z.object({
  name: z.string().trim().min(1).max(80),
  timeZone: z.string().trim().min(1),
});

export const reserveFormSchema = z.object({
  amount: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
  label: z.string().max(80),
});

export type WalletFormValues = z.infer<typeof walletFormSchema>;
export type ReserveFormValues = z.infer<typeof reserveFormSchema>;

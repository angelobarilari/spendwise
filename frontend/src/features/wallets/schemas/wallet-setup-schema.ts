import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@spendwise/domain";

export const walletSetupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  openingBalance: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timeZone: z.string().trim().min(1),
});

export type WalletSetupValues = z.infer<typeof walletSetupSchema>;

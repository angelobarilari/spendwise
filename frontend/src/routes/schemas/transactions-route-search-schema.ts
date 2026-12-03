import { z } from "zod";
import { transactionStatusFilterSchema } from "@spendwise/contracts";

export const transactionsRouteSearchSchema = z.object({
  status: transactionStatusFilterSchema.optional(),
});

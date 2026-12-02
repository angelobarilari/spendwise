import { z } from "zod";

const dashboardSearchSchema = z
  .object({
    view: z.enum(["week", "month"]).default("month"),
  })
  .strict();

export function parseDashboardSearch(search: Record<string, unknown>) {
  return dashboardSearchSchema.parse(search);
}

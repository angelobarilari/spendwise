import { createRoute } from "@tanstack/react-router";
import { civilDateSchema } from "@spendwise/contracts";
import { DashboardPage } from "../features/dashboard/dashboard-page/DashboardPage";
import { appRoute } from "./app-route";

export const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/dashboard",
  validateSearch: (search) => ({
    targetDate: civilDateSchema.optional().parse(search.targetDate),
  }),
  component: DashboardPage,
});

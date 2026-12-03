import { createRoute } from "@tanstack/react-router";
import { TransactionsPage } from "../features/transactions/transactions-page/TransactionsPage";
import { appRoute } from "./app-route";
import { transactionsRouteSearchSchema } from "./schemas/transactions-route-search-schema";

export const transactionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/transactions",
  validateSearch: (search) => transactionsRouteSearchSchema.parse(search),
  component: TransactionsPage,
});

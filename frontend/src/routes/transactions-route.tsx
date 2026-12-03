import { createRoute } from "@tanstack/react-router";
import { z } from "zod";
import { TransactionsPage } from "../features/transactions/transactions-page/TransactionsPage";
import { appRoute } from "./app-route";

const transactionStatusSchema = z.enum(["PENDING", "CONFIRMED", "CANCELED", "OVERDUE"]).optional();

export const transactionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/transactions",
  validateSearch: (search) => ({
    status: transactionStatusSchema.parse(search.status),
  }),
  component: TransactionsPage,
});

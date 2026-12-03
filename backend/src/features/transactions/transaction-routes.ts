import { Router } from "express";
import { transactionAdjustmentRouter } from "./transaction-adjustment-routes.js";
import { transactionCommandRouter } from "./transaction-command-routes.js";
import { transactionQueryRouter } from "./transaction-query-routes.js";

const router = Router();
router.use(transactionQueryRouter, transactionCommandRouter, transactionAdjustmentRouter);

export { router as transactionRouter };

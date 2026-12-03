import { Router } from "express";
import { listTransactionsRouter } from "./routes/list-transactions.js";
import { getTransactionRouter } from "./routes/get-transaction.js";
import { createTransactionRouter } from "./routes/create-transaction.js";
import { updateTransactionRouter } from "./routes/update-transaction.js";
import { confirmTransactionRouter } from "./routes/confirm-transaction.js";
import { rescheduleTransactionRouter } from "./routes/reschedule-transaction.js";
import { cancelTransactionRouter } from "./routes/cancel-transaction.js";
import { correctTransactionRouter } from "./routes/correct-transaction.js";
import { reverseTransactionRouter } from "./routes/reverse-transaction.js";

const router = Router();
router.use(
  listTransactionsRouter,
  getTransactionRouter,
  createTransactionRouter,
  updateTransactionRouter,
  confirmTransactionRouter,
  rescheduleTransactionRouter,
  cancelTransactionRouter,
  correctTransactionRouter,
  reverseTransactionRouter,
);

export { router as transactionRouter };

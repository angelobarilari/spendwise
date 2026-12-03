import { Router } from "express";
import { civilDateSchema, transactionListSchema, transactionSchema } from "@spendwise/contracts";
import { civilDateAt } from "@spendwise/domain";
import { authenticate } from "../../middleware/authenticate.js";
import { getUid } from "../../lib/auth-context.js";
import { HttpError } from "../../lib/http-error.js";
import {
  accountTransactionLimit,
  buildViewBody,
  getPathId,
  getRefs,
  requireTransaction,
  requireWallet,
} from "./transaction-common.js";

const router = Router();

router.get("/transactions", authenticate, async (request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, transactionCollection } = getRefs(uid);
  const [walletSnapshot, transactionSnapshot] = await Promise.all([
    walletRef.get(),
    transactionCollection.limit(accountTransactionLimit + 1).get(),
  ]);
  const wallet = requireWallet(walletSnapshot);
  if (transactionSnapshot.size > accountTransactionLimit) {
    throw new HttpError(
      413,
      "account_history_limit_exceeded",
      "The account exceeds the current transaction history response limit.",
    );
  }

  const today = civilDateAt(new Date(), wallet.timeZone);
  const requestedStatus = request.query.status;
  if (
    requestedStatus !== undefined &&
    (typeof requestedStatus !== "string" ||
      !["PENDING", "CONFIRMED", "CANCELED", "OVERDUE"].includes(requestedStatus))
  ) {
    throw new HttpError(
      400,
      "invalid_status",
      "status must be PENDING, CONFIRMED, CANCELED, or OVERDUE.",
    );
  }
  const from = request.query.from;
  const to = request.query.to;
  if (from !== undefined && typeof from !== "string") {
    throw new HttpError(400, "invalid_date_range", "from must be a single YYYY-MM-DD value.");
  }
  if (to !== undefined && typeof to !== "string") {
    throw new HttpError(400, "invalid_date_range", "to must be a single YYYY-MM-DD value.");
  }
  if (
    (from !== undefined && !civilDateSchema.safeParse(from).success) ||
    (to !== undefined && !civilDateSchema.safeParse(to).success) ||
    (from !== undefined && to !== undefined && from > to)
  ) {
    throw new HttpError(
      400,
      "invalid_date_range",
      "from and to must be valid ordered civil dates.",
    );
  }
  const parsedTransactions = transactionSnapshot.docs.map((document) =>
    transactionSchema.parse(document.data()),
  );
  const views = parsedTransactions
    .map((item) => buildViewBody(item, wallet.timeZone))
    .filter((item) => {
      const date = item.effectiveDate ?? item.dueDate;
      if (from !== undefined && date < from) return false;
      if (to !== undefined && date > to) return false;
      if (requestedStatus === "OVERDUE") return item.displayStatus === "OVERDUE";
      if (requestedStatus !== undefined) return item.status === requestedStatus;
      return true;
    })
    .sort((left, right) => {
      const leftDate = left.effectiveDate ?? left.dueDate;
      const rightDate = right.effectiveDate ?? right.dueDate;
      return leftDate.localeCompare(rightDate) || left.id.localeCompare(right.id);
    });
  response
    .status(200)
    .json(transactionListSchema.parse({ transactions: views, accountLocalToday: today }));
});

router.get("/transactions/:id", authenticate, async (request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, transactionRef } = getRefs(uid, getPathId(request.params.id));
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const [walletSnapshot, transactionSnapshot] = await Promise.all([
    walletRef.get(),
    transactionRef.get(),
  ]);
  const wallet = requireWallet(walletSnapshot);
  const current = requireTransaction(transactionSnapshot);
  response.status(200).json(buildViewBody(current, wallet.timeZone));
});

export { router as transactionQueryRouter };

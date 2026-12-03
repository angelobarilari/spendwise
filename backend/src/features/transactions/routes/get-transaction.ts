import { Router } from "express";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { HttpError } from "../../../lib/http-error.js";
import { transactionView } from "../transaction-mapping.js";
import { getPathId } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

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
  response.status(200).json(transactionView(current, wallet.timeZone));
});

export { router as getTransactionRouter };

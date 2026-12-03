import { Router } from "express";
import { rescheduleTransactionSchema, transactionSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import {
  buildViewBody,
  getPathId,
  getRefs,
  nextVersion,
  requireTransaction,
  requireWallet,
} from "../transaction-common.js";

const router = Router();

router.post("/transactions/:id/reschedule", authenticate, async (request, response) => {
  const input = parseBody(rescheduleTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.reschedule",
    key: input.idempotencyKey,
    payload: { id, ...input },
    execute: async (transaction) => {
      const [walletSnapshot, transactionSnapshot] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(transactionRef),
      ]);
      const wallet = requireWallet(walletSnapshot);
      const current = requireTransaction(transactionSnapshot);
      if (current.status !== "PENDING") {
        throw new HttpError(
          409,
          "transaction_not_pending",
          "Only pending transactions can be rescheduled.",
        );
      }
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed; reload before rescheduling.",
        );
      }
      const updated = transactionSchema.parse({
        ...current,
        dueDate: input.dueDate,
        version: nextVersion(current.version, "transaction"),
        updatedAt: new Date().toISOString(),
      });
      const body = buildViewBody(updated, wallet.timeZone);
      transaction.update(transactionRef, updated);
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as rescheduleTransactionRouter };

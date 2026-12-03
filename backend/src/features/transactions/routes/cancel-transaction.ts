import { Router } from "express";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { cancelTransactionSchema, transactionSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { transactionView } from "../transaction-mapping.js";
import { getPathId, nextVersion } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

router.post("/transactions/:id/cancel", authenticate, async (request, response) => {
  const input = parseBody(cancelTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef, auditCollection } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.cancel",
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
          "Only pending transactions can be canceled.",
        );
      }
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed; reload before canceling.",
        );
      }
      const now = new Date().toISOString();
      const updated = transactionSchema.parse({
        ...current,
        status: "CANCELED",
        version: nextVersion(current.version, "transaction"),
        updatedAt: now,
      });
      const body = transactionView(updated, wallet.timeZone);
      const auditRef = auditCollection.doc(randomUUID());
      transaction.update(transactionRef, updated);
      transaction.create(auditRef, {
        action: "TRANSACTION_CANCEL",
        transactionId: id,
        actorUid: uid,
        ...(input.reason === undefined ? {} : { reason: input.reason }),
        requestId: response.locals.requestId,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { status: 200, body };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as cancelTransactionRouter };

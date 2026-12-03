import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  reverseTransactionSchema,
  transactionAdjustmentSchema,
  transactionSchema,
} from "@spendwise/contracts";
import { assertReversibleTransaction } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { hashIdempotencyKey } from "../../../lib/idempotency/hash.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { confirmedDomainTransaction, transactionView } from "../transaction-mapping.js";
import { getPathId, nextVersion } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

router.post("/transactions/:id/reversals", authenticate, async (request, response) => {
  const input = parseBody(reverseTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.reverse",
    key: input.idempotencyKey,
    payload: { id, ...input },
    execute: async (transaction) => {
      const [walletSnapshot, transactionSnapshot, existingReversals] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(transactionRef),
        transaction.get(
          transactionRef.collection("adjustments").where("action", "==", "REVERSE").limit(1),
        ),
      ]);
      const wallet = requireWallet(walletSnapshot);
      const current = requireTransaction(transactionSnapshot);
      const movement = confirmedDomainTransaction(current);
      try {
        assertReversibleTransaction(
          movement,
          input.expectedVersion,
          current.reversedByAdjustmentId !== undefined || !existingReversals.empty,
        );
      } catch (error) {
        if (error instanceof Error && error.message.includes("version conflict")) {
          throw new HttpError(
            409,
            "version_conflict",
            "The transaction changed; reload before reversing.",
          );
        }
        if (error instanceof RangeError) {
          throw new HttpError(409, "transaction_not_reversible", error.message);
        }
        throw error;
      }
      const now = new Date().toISOString();
      const auditId = randomUUID();
      const updated = transactionSchema.parse({
        ...current,
        reversedByAdjustmentId: auditId,
        version: nextVersion(current.version, "transaction"),
        updatedAt: now,
      });
      const audit = transactionAdjustmentSchema.parse({
        id: auditId,
        transactionId: id,
        action: "REVERSE",
        priorVersion: current.version,
        actorUid: uid,
        createdAt: now,
        reason: input.reason,
        before: {
          confirmedAmountMinor: current.confirmedAmountMinor,
          effectiveDate: current.effectiveDate,
        },
      });
      const adjustmentRef = transactionRef.collection("adjustments").doc(auditId);
      const body = transactionView(updated, wallet.timeZone);
      transaction.update(transactionRef, updated);
      transaction.create(adjustmentRef, {
        ...audit,
        ownerUid: uid,
        idempotencyKeyHash: hashIdempotencyKey(input.idempotencyKey),
        requestId: response.locals.requestId,
      });
      return { status: 200, body };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as reverseTransactionRouter };

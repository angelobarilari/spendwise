import { Router } from "express";
import { confirmTransactionSchema, transactionSchema } from "@spendwise/contracts";
import { assertEffectiveDateAllowed } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { transactionView } from "../transaction-mapping.js";
import { getPathId, nextVersion } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

router.post("/transactions/:id/confirm", authenticate, async (request, response) => {
  const input = parseBody(confirmTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.confirm",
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
          "Only pending transactions can be confirmed.",
        );
      }
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed; reload before confirming.",
        );
      }
      try {
        assertEffectiveDateAllowed(
          input.effectiveDate,
          wallet.snapshotLocalDate,
          input.sameDaySnapshotAcknowledged,
        );
      } catch (error) {
        if (error instanceof RangeError) {
          throw new HttpError(422, "invalid_effective_date", error.message);
        }
        throw error;
      }
      const now = new Date().toISOString();
      const updated = transactionSchema.parse({
        ...current,
        status: "CONFIRMED",
        confirmedAmountMinor: input.actualAmountMinor,
        effectiveDate: input.effectiveDate,
        confirmedAt: now,
        ...(input.sameDaySnapshotAcknowledged && input.effectiveDate === wallet.snapshotLocalDate
          ? { sameDaySnapshotAcknowledgedAt: now }
          : {}),
        version: nextVersion(current.version, "transaction"),
        updatedAt: now,
      });
      const body = transactionView(updated, wallet.timeZone);
      transaction.update(transactionRef, updated);
      return { status: 200, body };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as confirmTransactionRouter };

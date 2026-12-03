import { Router } from "express";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import {
  correctTransactionSchema,
  transactionAdjustmentSchema,
  transactionSchema,
} from "@spendwise/contracts";
import { correctConfirmedTransaction } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { hashIdempotencyKey } from "../../../lib/idempotency/hash.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { confirmedDomainTransaction, transactionView } from "../transaction-mapping.js";
import { getPathId } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

router.post("/transactions/:id/corrections", authenticate, async (request, response) => {
  const input = parseBody(correctTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.correct",
    key: input.idempotencyKey,
    payload: { id, ...input },
    execute: async (transaction) => {
      const [walletSnapshot, transactionSnapshot] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(transactionRef),
      ]);
      const wallet = requireWallet(walletSnapshot);
      const current = requireTransaction(transactionSnapshot);
      if (current.reversedByAdjustmentId !== undefined) {
        throw new HttpError(
          409,
          "transaction_reversed",
          "A reversed transaction cannot be corrected.",
        );
      }
      const before = confirmedDomainTransaction(current);
      let corrected: ReturnType<typeof correctConfirmedTransaction>;
      try {
        corrected = correctConfirmedTransaction(
          before,
          {
            expectedVersion: input.expectedVersion,
            confirmedAmountMinor: input.actualAmountMinor,
            effectiveDate: input.effectiveDate,
            sameDaySnapshotAcknowledged: input.sameDaySnapshotAcknowledged,
          },
          wallet.snapshotLocalDate,
        );
      } catch (error) {
        if (error instanceof Error && error.message.includes("version conflict")) {
          throw new HttpError(
            409,
            "version_conflict",
            "The transaction changed; reload before correcting.",
          );
        }
        if (error instanceof RangeError) {
          throw new HttpError(422, "invalid_correction", error.message);
        }
        throw error;
      }
      const now = new Date().toISOString();
      const updated = transactionSchema.parse({
        ...current,
        confirmedAmountMinor: corrected.confirmedAmountMinor,
        effectiveDate: corrected.effectiveDate,
        ...(input.sameDaySnapshotAcknowledged && input.effectiveDate === wallet.snapshotLocalDate
          ? { sameDaySnapshotAcknowledgedAt: now }
          : {}),
        version: corrected.version,
        updatedAt: now,
      });
      const clearSnapshotAcknowledgement =
        !input.sameDaySnapshotAcknowledged || input.effectiveDate !== wallet.snapshotLocalDate;
      if (clearSnapshotAcknowledgement) {
        delete updated.sameDaySnapshotAcknowledgedAt;
      }
      const auditId = randomUUID();
      const audit = transactionAdjustmentSchema.parse({
        id: auditId,
        transactionId: id,
        action: "CORRECT",
        priorVersion: current.version,
        actorUid: uid,
        createdAt: now,
        ...(input.reason === undefined ? {} : { reason: input.reason }),
        before: {
          confirmedAmountMinor: current.confirmedAmountMinor,
          effectiveDate: current.effectiveDate,
        },
        after: {
          confirmedAmountMinor: updated.confirmedAmountMinor,
          effectiveDate: updated.effectiveDate,
        },
      });
      const adjustmentRef = transactionRef.collection("adjustments").doc(auditId);
      const body = transactionView(updated, wallet.timeZone);
      transaction.update(transactionRef, {
        ...updated,
        ...(clearSnapshotAcknowledgement
          ? { sameDaySnapshotAcknowledgedAt: FieldValue.delete() }
          : {}),
      });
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

export { router as correctTransactionRouter };

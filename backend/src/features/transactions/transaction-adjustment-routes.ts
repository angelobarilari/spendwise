import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { Router } from "express";
import {
  correctTransactionSchema,
  reverseTransactionSchema,
  transactionAdjustmentSchema,
  transactionSchema,
} from "@spendwise/contracts";
import { assertReversibleTransaction, correctConfirmedTransaction } from "@spendwise/domain";
import { authenticate } from "../../middleware/authenticate.js";
import { getUid } from "../../lib/auth-context.js";
import { hashIdempotencyKey, idempotentResult, runIdempotent } from "../../lib/idempotency.js";
import { HttpError } from "../../lib/http-error.js";
import { parseBody } from "../../lib/request-validation.js";
import {
  buildViewBody,
  confirmedDomainTransaction,
  getPathId,
  getRefs,
  nextVersion,
  requireTransaction,
  requireWallet,
} from "./transaction-common.js";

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
      const body = buildViewBody(updated, wallet.timeZone);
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
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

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
      const body = buildViewBody(updated, wallet.timeZone);
      transaction.update(transactionRef, updated);
      transaction.create(adjustmentRef, {
        ...audit,
        ownerUid: uid,
        idempotencyKeyHash: hashIdempotencyKey(input.idempotencyKey),
        requestId: response.locals.requestId,
      });
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as transactionAdjustmentRouter };

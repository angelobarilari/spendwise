import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { Router } from "express";
import {
  cancelTransactionSchema,
  confirmTransactionSchema,
  createTransactionSchema,
  recurrenceSchema,
  rescheduleTransactionSchema,
  transactionSchema,
  updateTransactionSchema,
} from "@spendwise/contracts";
import { assertEffectiveDateAllowed, recurrenceOccurrencesBetween } from "@spendwise/domain";
import { authenticate } from "../../middleware/authenticate.js";
import { getUid } from "../../lib/auth-context.js";
import { firestore } from "../../lib/firebase-admin.js";
import { idempotentResult, runIdempotent } from "../../lib/idempotency.js";
import { HttpError } from "../../lib/http-error.js";
import { parseBody } from "../../lib/request-validation.js";
import {
  accountTransactionLimit,
  assertWalletCurrency,
  buildViewBody,
  getPathId,
  getRefs,
  nextVersion,
  requireTransaction,
  requireWallet,
} from "./transaction-common.js";

const router = Router();

router.post("/transactions", authenticate, async (request, response) => {
  const input = parseBody(createTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef, transactionCollection } = getRefs(uid);
  const transactionRef = transactionCollection.doc(input.id);

  const result = await runIdempotent({
    uid,
    operation: "transaction.create",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const [walletSnapshot, existingTransaction, currentTransactions] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(transactionRef),
        transaction.get(transactionCollection.limit(accountTransactionLimit + 1)),
      ]);
      const wallet = requireWallet(walletSnapshot);
      if (existingTransaction.exists) {
        throw new HttpError(
          409,
          "transaction_already_exists",
          "This transaction ID already exists.",
        );
      }
      if (currentTransactions.size >= accountTransactionLimit) {
        throw new HttpError(
          409,
          "account_history_limit_exceeded",
          "This account reached the current transaction history limit.",
        );
      }
      assertWalletCurrency(wallet, input.currency);
      if (input.recurrenceId !== undefined && input.occurrenceId !== undefined) {
        const userRef = firestore.collection("users").doc(uid);
        const [recurrenceSnapshot, existingOccurrence] = await Promise.all([
          transaction.get(userRef.collection("recurrences").doc(input.recurrenceId)),
          transaction.get(
            transactionCollection.where("occurrenceId", "==", input.occurrenceId).limit(1),
          ),
        ]);
        if (!recurrenceSnapshot.exists) {
          throw new HttpError(404, "recurrence_not_found", "The recurrence was not found.");
        }
        const recurrence = recurrenceSchema.parse(recurrenceSnapshot.data());
        const expectedOccurrences = recurrenceOccurrencesBetween({
          seriesId: recurrence.id,
          frequency: recurrence.frequency,
          anchorDate: recurrence.anchorDate,
          ...(recurrence.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
          fromDate: input.dueDate,
          toDate: input.dueDate,
          ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
        });
        if (
          recurrence.status !== "ACTIVE" ||
          recurrence.type !== input.type ||
          recurrence.expectedAmountMinor !== input.expectedAmountMinor ||
          recurrence.currency !== input.currency ||
          recurrence.description !== input.description ||
          expectedOccurrences[0]?.occurrenceId !== input.occurrenceId
        ) {
          throw new HttpError(
            422,
            "invalid_recurrence_occurrence",
            "The transaction does not match an active occurrence in this recurrence.",
          );
        }
        if (!existingOccurrence.empty) {
          throw new HttpError(
            409,
            "occurrence_already_exists",
            "A transaction already exists for this recurrence occurrence.",
          );
        }
      }

      const now = new Date().toISOString();
      const confirmed = input.status === "CONFIRMED";
      if (confirmed) {
        if (input.confirmedAmountMinor === undefined || input.effectiveDate === undefined) {
          throw new HttpError(
            400,
            "invalid_confirmation",
            "Confirmed transactions require actual values.",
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
      }

      const created = transactionSchema.parse({
        id: input.id,
        type: input.type,
        description: input.description,
        expectedAmountMinor: input.expectedAmountMinor,
        currency: input.currency,
        dueDate: input.dueDate,
        status: input.status,
        ...(confirmed
          ? {
              confirmedAmountMinor: input.confirmedAmountMinor,
              effectiveDate: input.effectiveDate,
              confirmedAt: now,
              ...(input.sameDaySnapshotAcknowledged &&
              input.effectiveDate === wallet.snapshotLocalDate
                ? { sameDaySnapshotAcknowledgedAt: now }
                : {}),
            }
          : {}),
        ...(input.recurrenceId === undefined ? {} : { recurrenceId: input.recurrenceId }),
        ...(input.occurrenceId === undefined ? {} : { occurrenceId: input.occurrenceId }),
        ...(input.note === undefined ? {} : { note: input.note }),
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      const body = buildViewBody(created, wallet.timeZone);
      transaction.create(transactionRef, created);
      return idempotentResult(201, body);
    },
  });
  response.status(result.status).json(result.body);
});

router.patch("/transactions/:id", authenticate, async (request, response) => {
  const input = parseBody(updateTransactionSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const { walletRef, transactionRef } = getRefs(uid, id);
  if (!transactionRef)
    throw new HttpError(400, "invalid_transaction_id", "A transaction ID is required.");
  const result = await runIdempotent({
    uid,
    operation: "transaction.update",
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
          "Only pending transactions can be edited.",
        );
      }
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The transaction changed; reload before updating.",
        );
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The transaction version limit was reached.");
      }
      const updated = transactionSchema.parse({
        ...current,
        ...(input.type === undefined ? {} : { type: input.type }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.expectedAmountMinor === undefined
          ? {}
          : { expectedAmountMinor: input.expectedAmountMinor }),
        ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
        ...(input.note === undefined || input.note === null ? {} : { note: input.note }),
        version: nextVersion(current.version, "transaction"),
        updatedAt: new Date().toISOString(),
      });
      if (input.note === null) delete updated.note;
      const body = buildViewBody(updated, wallet.timeZone);
      transaction.update(transactionRef, {
        ...updated,
        ...(input.note === null ? { note: FieldValue.delete() } : {}),
      });
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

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
      const body = buildViewBody(updated, wallet.timeZone);
      transaction.update(transactionRef, updated);
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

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
      const body = buildViewBody(updated, wallet.timeZone);
      const auditRef = auditCollection.doc(randomUUID());
      transaction.update(transactionRef, updated);
      transaction.create(auditRef, {
        action: "TRANSACTION_CANCEL",
        transactionId: id,
        actorUid: uid,
        reason: input.reason,
        requestId: response.locals.requestId,
        createdAt: FieldValue.serverTimestamp(),
      });
      return idempotentResult(200, body);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as transactionCommandRouter };

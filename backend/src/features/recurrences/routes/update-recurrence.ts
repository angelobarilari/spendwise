import { Router } from "express";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import {
  recurrenceSchema,
  transactionSchema,
  updateRecurrenceSchema,
  walletSchema,
} from "@spendwise/contracts";
import { civilDateAt } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { maxRecurrences, getPathId, requireRecurrence } from "../recurrence-common.js";

const router = Router();

router.patch("/recurrences/:id", authenticate, async (request, response) => {
  const input = parseBody(updateRecurrenceSchema, request.body);
  const uid = getUid(response.locals);
  const id = getPathId(request.params.id);
  const userRef = firestore.collection("users").doc(uid);
  const document = userRef.collection("recurrences").doc(id);
  const walletRef = userRef.collection("wallets").doc("current");
  const transactionsQuery = userRef
    .collection("transactions")
    .where("recurrenceId", "==", id)
    .limit(maxRecurrences + 1);
  const auditRef = userRef.collection("auditLog").doc(randomUUID());
  const result = await runIdempotent({
    uid,
    operation: "recurrence.update",
    key: input.idempotencyKey,
    payload: { id, ...input },
    execute: async (transaction) => {
      const [snapshot, walletSnapshot, transactionsSnapshot] = await Promise.all([
        transaction.get(document),
        transaction.get(walletRef),
        transaction.get(transactionsQuery),
      ]);
      const current = requireRecurrence(snapshot);
      if (!walletSnapshot.exists) {
        throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
      }
      if (transactionsSnapshot.size > maxRecurrences) {
        throw new HttpError(
          413,
          "account_history_limit_exceeded",
          "This recurrence exceeds the current occurrence update limit.",
        );
      }
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The recurrence changed; reload before updating.",
        );
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The recurrence version limit was reached.");
      }
      const updated = recurrenceSchema.parse({
        ...current,
        ...(input.expectedAmountMinor === undefined
          ? {}
          : { expectedAmountMinor: input.expectedAmountMinor }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.endDate === undefined || input.endDate === null
          ? {}
          : { endDate: input.endDate }),
        ...(input.status === undefined ? {} : { status: input.status }),
        ...(input.note === undefined || input.note === null ? {} : { note: input.note }),
        version: current.version + 1,
        updatedAt: new Date().toISOString(),
      });
      if (input.endDate === null) delete updated.endDate;
      if (input.note === null) delete updated.note;
      const wallet = walletSchema.parse(walletSnapshot.data());
      const today = civilDateAt(new Date(), wallet.timeZone);
      const now = new Date().toISOString();
      let updatedFutureOccurrences = 0;
      for (const snapshot of transactionsSnapshot.docs) {
        const occurrence = transactionSchema.parse(snapshot.data());
        if (occurrence.status !== "PENDING" || occurrence.dueDate <= today) continue;

        const shouldCancel =
          input.status === "CANCELED" ||
          (updated.endDate !== undefined && occurrence.dueDate > updated.endDate);
        const shouldUpdateSeriesDetails =
          input.description !== undefined ||
          input.expectedAmountMinor !== undefined ||
          input.note !== undefined;
        if (!shouldCancel && !shouldUpdateSeriesDetails) continue;
        const updatedOccurrence = transactionSchema.parse({
          ...occurrence,
          ...(shouldCancel ? { status: "CANCELED" } : {}),
          ...(!shouldCancel && input.description !== undefined
            ? { description: updated.description }
            : {}),
          ...(!shouldCancel && input.expectedAmountMinor !== undefined
            ? { expectedAmountMinor: updated.expectedAmountMinor }
            : {}),
          ...(!shouldCancel && input.note !== undefined && input.note !== null
            ? { note: updated.note }
            : {}),
          version: occurrence.version + 1,
          updatedAt: now,
        });
        if (occurrence.version >= Number.MAX_SAFE_INTEGER) {
          throw new HttpError(
            409,
            "version_exhausted",
            "A future occurrence version limit was reached.",
          );
        }
        transaction.update(snapshot.ref, {
          ...updatedOccurrence,
          ...(!shouldCancel && input.note === null ? { note: FieldValue.delete() } : {}),
        });
        updatedFutureOccurrences += 1;
      }
      transaction.update(document, {
        ...updated,
        ...(input.endDate === null ? { endDate: FieldValue.delete() } : {}),
        ...(input.note === null ? { note: FieldValue.delete() } : {}),
        updatedAt: now,
      });
      transaction.create(auditRef, {
        action: "RECURRENCE_UPDATE",
        recurrenceId: id,
        actorUid: uid,
        updatedFutureOccurrences,
        requestId: response.locals.requestId,
        createdAt: FieldValue.serverTimestamp(),
      });
      return idempotentResult(200, updated);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as updateRecurrenceRouter };

import { Router } from "express";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import {
  recurrenceSchema,
  transactionSchema,
  updateRecurrenceSchema,
  walletSchema,
} from "@spendwise/contracts";
import { addCivilDays, civilDateAt, recurrenceOccurrencesBetween } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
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
      const wallet = walletSchema.parse(walletSnapshot.data());
      const today = civilDateAt(new Date(), wallet.timeZone);
      if (input.anchorDate !== undefined && input.anchorDate <= today) {
        throw new HttpError(
          400,
          "invalid_recurrence_anchor",
          "The next occurrence date must be after account-local today.",
        );
      }
      if (input.anchorDate !== undefined && input.anchorDate < current.startDate) {
        throw new HttpError(
          400,
          "invalid_recurrence_anchor",
          "The next occurrence date must be on or after the series start date.",
        );
      }
      if (input.twiceMonthlyDays !== undefined && current.frequency !== "TWICE_MONTHLY") {
        throw new HttpError(
          400,
          "invalid_recurrence_schedule",
          "Twice-monthly days can only be changed on twice-monthly recurrences.",
        );
      }
      const updated = recurrenceSchema.parse({
        ...current,
        ...(input.expectedAmountMinor === undefined
          ? {}
          : { expectedAmountMinor: input.expectedAmountMinor }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.anchorDate === undefined ? {} : { anchorDate: input.anchorDate }),
        ...(input.twiceMonthlyDays === undefined
          ? {}
          : { twiceMonthlyDays: input.twiceMonthlyDays }),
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
      if (
        input.anchorDate !== undefined &&
        updated.endDate !== undefined &&
        input.anchorDate > updated.endDate
      ) {
        throw new HttpError(
          400,
          "invalid_recurrence_end_date",
          "The next occurrence date must be on or before the recurrence end date.",
        );
      }
      const now = new Date().toISOString();
      let updatedFutureOccurrences = 0;
      const scheduleChanged =
        input.anchorDate !== undefined || input.twiceMonthlyDays !== undefined;
      const storedOccurrences = transactionsSnapshot.docs
        .map((snapshot) => ({
          snapshot,
          occurrence: transactionSchema.parse(snapshot.data()),
        }))
        .sort((left, right) => left.occurrence.dueDate.localeCompare(right.occurrence.dueDate));
      const futurePendingOccurrences = storedOccurrences.filter(
        ({ occurrence }) => occurrence.status === "PENDING" && occurrence.dueDate > today,
      );
      const reservedOccurrenceIds = new Set(
        storedOccurrences
          .filter(
            ({ occurrence }) => occurrence.status !== "PENDING" || occurrence.dueDate <= today,
          )
          .flatMap(({ occurrence }) =>
            occurrence.occurrenceId === undefined ? [] : [occurrence.occurrenceId],
          ),
      );
      const remappedOccurrences = new Map<string, { dueDate: string; occurrenceId: string }>();
      if (scheduleChanged && updated.status === "ACTIVE" && futurePendingOccurrences.length > 0) {
        const latestPendingOccurrence = futurePendingOccurrences.at(-1);
        if (latestPendingOccurrence === undefined) {
          throw new Error("A future pending occurrence was expected for this schedule update.");
        }
        const latestPendingDate = latestPendingOccurrence.occurrence.dueDate;
        const scheduleHorizon = addCivilDays(today, 3660);
        const anchorHorizon =
          updated.anchorDate > scheduleHorizon
            ? updated.anchorDate > addCivilDays("9999-12-31", -3660)
              ? "9999-12-31"
              : addCivilDays(updated.anchorDate, 3660)
            : scheduleHorizon;
        const toDate = [anchorHorizon, latestPendingDate].sort().at(-1);
        if (toDate === undefined) {
          throw new Error("Unable to determine the recurrence schedule horizon.");
        }
        const newOccurrences = recurrenceOccurrencesBetween({
          seriesId: updated.id,
          frequency: updated.frequency,
          anchorDate: updated.anchorDate,
          ...(updated.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: updated.twiceMonthlyDays }),
          fromDate: addCivilDays(today, 1),
          toDate,
          ...(updated.endDate === undefined ? {} : { endDate: updated.endDate }),
        });
        let occurrenceIndex = 0;
        for (const { snapshot } of futurePendingOccurrences) {
          while (occurrenceIndex < newOccurrences.length) {
            const candidate = newOccurrences[occurrenceIndex];
            if (candidate !== undefined && !reservedOccurrenceIds.has(candidate.occurrenceId)) {
              break;
            }
            occurrenceIndex += 1;
          }
          const nextOccurrence = newOccurrences[occurrenceIndex];
          if (nextOccurrence === undefined) break;
          remappedOccurrences.set(snapshot.id, {
            dueDate: nextOccurrence.date,
            occurrenceId: nextOccurrence.occurrenceId,
          });
          reservedOccurrenceIds.add(nextOccurrence.occurrenceId);
          occurrenceIndex += 1;
        }
      }
      for (const { snapshot, occurrence } of storedOccurrences) {
        if (occurrence.status !== "PENDING" || occurrence.dueDate <= today) continue;

        const shouldCancel =
          updated.status === "CANCELED" ||
          (updated.endDate !== undefined && occurrence.dueDate > updated.endDate) ||
          (scheduleChanged && !remappedOccurrences.has(snapshot.id));
        const shouldUpdateSeriesDetails =
          input.description !== undefined ||
          input.expectedAmountMinor !== undefined ||
          input.note !== undefined;
        if (!shouldCancel && !shouldUpdateSeriesDetails && !scheduleChanged) continue;
        const remapped = remappedOccurrences.get(snapshot.id);
        const updatedOccurrence = transactionSchema.parse({
          ...occurrence,
          ...(shouldCancel ? { status: "CANCELED" } : {}),
          ...(!shouldCancel && remapped
            ? { dueDate: remapped.dueDate, occurrenceId: remapped.occurrenceId }
            : {}),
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
      return { status: 200, body: updated };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as updateRecurrenceRouter };

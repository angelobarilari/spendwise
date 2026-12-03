import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { Router } from "express";
import {
  civilDateSchema,
  createRecurrenceSchema,
  recurrenceListSchema,
  recurrenceOccurrenceListSchema,
  recurrenceSchema,
  transactionSchema,
  updateRecurrenceSchema,
  walletSchema,
  transactionViewSchema,
  type Recurrence,
} from "@spendwise/contracts";
import {
  daysBetweenCivilDates,
  recurrenceOccurrencesBetween,
  civilDateAt,
} from "@spendwise/domain";
import { authenticate } from "../../middleware/authenticate.js";
import { getUid } from "../../lib/auth-context.js";
import { firestore } from "../../lib/firebase-admin.js";
import { idempotentResult, runIdempotent } from "../../lib/idempotency.js";
import { HttpError } from "../../lib/http-error.js";
import { parseBody } from "../../lib/request-validation.js";

const router = Router();
const maxRecurrences = 400;
const maxOccurrenceRangeDays = 3660;

function getPathId(value: string | string[] | undefined): string {
  if (typeof value !== "string" || value.length === 0 || value.includes("/")) {
    throw new HttpError(400, "invalid_recurrence_id", "A valid recurrence ID is required.");
  }
  return value;
}

function requireRecurrence(snapshot: FirebaseFirestore.DocumentSnapshot): Recurrence {
  if (!snapshot.exists) {
    throw new HttpError(404, "recurrence_not_found", "The recurrence was not found.");
  }
  return recurrenceSchema.parse(snapshot.data());
}

function parseDateQuery(value: unknown, name: string): string {
  if (typeof value !== "string" || !civilDateSchema.safeParse(value).success) {
    throw new HttpError(400, "invalid_date_range", `${name} must be a YYYY-MM-DD civil date.`);
  }
  return value;
}

router.post("/recurrences", authenticate, async (request, response) => {
  const input = parseBody(createRecurrenceSchema, request.body);
  const uid = getUid(response.locals);
  const userRef = firestore.collection("users").doc(uid);
  const walletRef = userRef.collection("wallets").doc("current");
  const recurrenceCollection = userRef.collection("recurrences");
  const recurrenceDocument = recurrenceCollection.doc(input.id);
  const result = await runIdempotent({
    uid,
    operation: "recurrence.create",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const [walletSnapshot, existingRecurrence, currentRecurrences] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(recurrenceDocument),
        transaction.get(recurrenceCollection.limit(maxRecurrences + 1)),
      ]);
      if (!walletSnapshot.exists) {
        throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
      }
      const wallet = walletSchema.parse(walletSnapshot.data());
      if (wallet.currency !== input.currency) {
        throw new HttpError(
          422,
          "currency_mismatch",
          "Recurrence currency must match the wallet currency.",
        );
      }
      if (existingRecurrence.exists) {
        throw new HttpError(409, "recurrence_already_exists", "This recurrence ID already exists.");
      }
      if (currentRecurrences.size >= maxRecurrences) {
        throw new HttpError(
          409,
          "recurrence_limit_exceeded",
          "This account reached the current recurrence limit.",
        );
      }
      const now = new Date().toISOString();
      const recurrence = recurrenceSchema.parse({
        id: input.id,
        type: input.type,
        description: input.description,
        expectedAmountMinor: input.expectedAmountMinor,
        currency: input.currency,
        frequency: input.frequency,
        startDate: input.startDate,
        anchorDate: input.anchorDate,
        ...(input.twiceMonthlyDays === undefined
          ? {}
          : { twiceMonthlyDays: input.twiceMonthlyDays }),
        ...(input.endDate === undefined ? {} : { endDate: input.endDate }),
        ...(input.note === undefined ? {} : { note: input.note }),
        status: "ACTIVE",
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      transaction.create(recurrenceDocument, recurrence);
      return idempotentResult(201, recurrence);
    },
  });
  response.status(result.status).json(result.body);
});

router.get("/recurrences", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const snapshot = await firestore
    .collection("users")
    .doc(uid)
    .collection("recurrences")
    .limit(maxRecurrences + 1)
    .get();
  if (snapshot.size > maxRecurrences) {
    throw new HttpError(
      413,
      "recurrence_limit_exceeded",
      "This account exceeds the current recurrence response limit.",
    );
  }
  response
    .status(200)
    .json(
      recurrenceListSchema.parse(
        snapshot.docs.map((document) => recurrenceSchema.parse(document.data())),
      ),
    );
});

router.get("/recurrences/:id/occurrences", authenticate, async (request, response) => {
  const id = getPathId(request.params.id);
  const fromDate = parseDateQuery(request.query.from, "from");
  const toDate = parseDateQuery(request.query.to, "to");
  const range = daysBetweenCivilDates(fromDate, toDate);
  if (range < 0 || range > maxOccurrenceRangeDays) {
    throw new HttpError(
      400,
      "invalid_date_range",
      `The occurrence date range must be ordered and no longer than ${maxOccurrenceRangeDays} days.`,
    );
  }

  const uid = getUid(response.locals);
  const userRef = firestore.collection("users").doc(uid);
  const seriesDocument = userRef.collection("recurrences").doc(id);
  const walletRef = userRef.collection("wallets").doc("current");
  const transactionsQuery = userRef
    .collection("transactions")
    .where("recurrenceId", "==", id)
    .limit(maxRecurrences + 1);
  const [recurrenceSnapshot, walletSnapshot, transactionSnapshot] = await Promise.all([
    seriesDocument.get(),
    walletRef.get(),
    transactionsQuery.get(),
  ]);
  const recurrence = requireRecurrence(recurrenceSnapshot);
  if (!walletSnapshot.exists) {
    throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
  }
  const wallet = walletSchema.parse(walletSnapshot.data());
  if (transactionSnapshot.size > maxRecurrences) {
    throw new HttpError(
      413,
      "account_history_limit_exceeded",
      "This recurrence exceeds the current occurrence response limit.",
    );
  }

  const today = civilDateAt(new Date(), wallet.timeZone);
  const generatedEndDate =
    recurrence.status === "CANCELED" && today < toDate && today < (recurrence.endDate ?? toDate)
      ? today
      : toDate;
  const generated =
    fromDate > generatedEndDate
      ? []
      : recurrenceOccurrencesBetween({
          seriesId: recurrence.id,
          frequency: recurrence.frequency,
          anchorDate: recurrence.anchorDate,
          ...(recurrence.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
          fromDate,
          toDate: generatedEndDate,
          ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
        });
  const occurrenceMap = new Map(
    generated.map((occurrence) => [occurrence.occurrenceId, occurrence]),
  );
  const storedTransactions = transactionSnapshot.docs.map((document) =>
    transactionSchema.parse(document.data()),
  );
  for (const transaction of storedTransactions) {
    if (transaction.occurrenceId === undefined) continue;
    const occurrenceDate = transaction.occurrenceId.slice(-10);
    if (
      transaction.occurrenceId.startsWith(`${id}:`) &&
      civilDateSchema.safeParse(occurrenceDate).success &&
      occurrenceDate >= fromDate &&
      occurrenceDate <= toDate
    ) {
      occurrenceMap.set(transaction.occurrenceId, {
        occurrenceId: transaction.occurrenceId,
        date: occurrenceDate,
      });
    }
  }

  const transactionsByOccurrence = new Map(
    storedTransactions
      .filter((transaction) => transaction.occurrenceId !== undefined)
      .map((transaction) => [transaction.occurrenceId as string, transaction]),
  );
  const occurrences = [...occurrenceMap.values()]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((occurrence) => {
      const transaction = transactionsByOccurrence.get(occurrence.occurrenceId);
      return {
        occurrenceId: occurrence.occurrenceId,
        recurrenceId: recurrence.id,
        date: occurrence.date,
        type: recurrence.type,
        description: recurrence.description,
        expectedAmountMinor: recurrence.expectedAmountMinor,
        currency: recurrence.currency,
        ...(recurrence.note === undefined ? {} : { note: recurrence.note }),
        ...(transaction === undefined
          ? {}
          : {
              transaction: transactionViewSchema.parse({
                ...transaction,
                accountLocalToday: today,
                displayStatus:
                  transaction.status === "PENDING" && transaction.dueDate < today
                    ? "OVERDUE"
                    : transaction.status,
              }),
            }),
      };
    });

  response.status(200).json(recurrenceOccurrenceListSchema.parse({ occurrences }));
});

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

export { router as recurrenceRouter };

import { Router } from "express";
import {
  civilDateSchema,
  recurrenceOccurrenceListSchema,
  transactionSchema,
  walletSchema,
  transactionViewSchema,
} from "@spendwise/contracts";
import {
  daysBetweenCivilDates,
  recurrenceOccurrencesBetween,
  civilDateAt,
} from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { HttpError } from "../../../lib/http-error.js";
import {
  maxRecurrences,
  maxOccurrenceRangeDays,
  getPathId,
  requireRecurrence,
  parseDateQuery,
} from "../recurrence-common.js";

const router = Router();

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

export { router as listRecurrenceOccurrencesRouter };

import { Router } from "express";
import { createTransactionSchema, recurrenceSchema, transactionSchema } from "@spendwise/contracts";
import { assertEffectiveDateAllowed, recurrenceOccurrencesBetween } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { maxAccountTransactions } from "../../../config/limits.js";
import { transactionView } from "../transaction-mapping.js";
import { assertWalletCurrency } from "../transaction-validation.js";
import { getRefs, requireWallet } from "../transaction-firestore.js";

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
        transaction.get(transactionCollection.limit(maxAccountTransactions + 1)),
      ]);
      const wallet = requireWallet(walletSnapshot);
      if (existingTransaction.exists) {
        throw new HttpError(
          409,
          "transaction_already_exists",
          "This transaction ID already exists.",
        );
      }
      if (currentTransactions.size >= maxAccountTransactions) {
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
      const body = transactionView(created, wallet.timeZone);
      transaction.create(transactionRef, created);
      return { status: 201, body };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as createTransactionRouter };

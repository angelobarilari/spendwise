import { Router } from "express";
import { createRecurrenceSchema, recurrenceSchema, walletSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { maxRecurrences } from "../recurrence-common.js";

const router = Router();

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

export { router as createRecurrenceRouter };

import { Router } from "express";
import { FieldValue } from "firebase-admin/firestore";
import { transactionSchema, updateTransactionSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { runIdempotent } from "../../../lib/idempotency/run-idempotent.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { transactionView } from "../transaction-mapping.js";
import { getPathId, nextVersion } from "../transaction-validation.js";
import { getRefs, requireTransaction, requireWallet } from "../transaction-firestore.js";

const router = Router();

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
      const body = transactionView(updated, wallet.timeZone);
      transaction.update(transactionRef, {
        ...updated,
        ...(input.note === null ? { note: FieldValue.delete() } : {}),
      });
      return { status: 200, body };
    },
  });
  response.status(result.status).json(result.body);
});

export { router as updateTransactionRouter };

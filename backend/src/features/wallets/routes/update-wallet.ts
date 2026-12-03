import { Router } from "express";
import { updateWalletSchema, walletSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { getRefs, missingWallet } from "../wallet-common.js";

const router = Router();

router.patch("/wallet", authenticate, async (request, response) => {
  const input = parseBody(updateWalletSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef } = getRefs(uid);
  const result = await runIdempotent({
    uid,
    operation: "wallet.update",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const walletSnapshot = await transaction.get(walletRef);
      if (!walletSnapshot.exists) missingWallet();
      const current = walletSchema.parse(walletSnapshot.data());
      if (current.version !== input.expectedVersion) {
        throw new HttpError(409, "version_conflict", "The wallet changed; reload before updating.");
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The wallet version limit was reached.");
      }
      const updated = walletSchema.parse({
        ...current,
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.timeZone === undefined ? {} : { timeZone: input.timeZone }),
        version: current.version + 1,
      });
      transaction.update(walletRef, {
        ...updated,
        updatedAt: new Date().toISOString(),
      });
      return idempotentResult(200, updated);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as updateWalletRouter };

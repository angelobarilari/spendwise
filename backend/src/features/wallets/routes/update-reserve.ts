import { Router } from "express";
import { reserveSchema, updateReserveSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { getRefs, missingWallet } from "../wallet-common.js";

const router = Router();

router.patch("/reserve", authenticate, async (request, response) => {
  const input = parseBody(updateReserveSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const result = await runIdempotent({
    uid,
    operation: "reserve.update",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const [walletSnapshot, reserveSnapshot] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(reserveRef),
      ]);
      if (!walletSnapshot.exists) missingWallet();
      const current = reserveSnapshot.exists
        ? reserveSchema.parse(reserveSnapshot.data())
        : reserveSchema.parse({ amountMinor: 0, version: 1 });
      if (current.version !== input.expectedVersion) {
        throw new HttpError(
          409,
          "version_conflict",
          "The reserve changed; reload before updating.",
        );
      }
      if (current.version >= Number.MAX_SAFE_INTEGER) {
        throw new HttpError(409, "version_exhausted", "The reserve version limit was reached.");
      }
      const updated = reserveSchema.parse({
        amountMinor: input.amountMinor,
        ...(input.label === undefined ? {} : { label: input.label }),
        version: current.version + 1,
      });
      transaction.set(reserveRef, {
        ...updated,
        updatedAt: new Date().toISOString(),
      });
      return idempotentResult(200, updated);
    },
  });
  response.status(result.status).json(result.body);
});

export { router as updateReserveRouter };

import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  createWalletResponseSchema,
  createWalletSchema,
  reserveSchema,
  walletSchema,
} from "@spendwise/contracts";
import { civilDateAt, civilDateTimeAt } from "@spendwise/domain";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { idempotentResult, runIdempotent } from "../../../lib/idempotency.js";
import { HttpError } from "../../../lib/http-error.js";
import { parseBody } from "../../../lib/request-validation.js";
import { getRefs } from "../wallet-common.js";

const router = Router();

router.post("/wallet", authenticate, async (request, response) => {
  const input = parseBody(createWalletSchema, request.body);
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const now = new Date();
  const wallet = walletSchema.parse({
    id: randomUUID(),
    name: input.name,
    currency: input.currency,
    openingBalanceMinor: input.openingBalanceMinor,
    snapshotAtUtc: input.snapshotAtUtc,
    snapshotLocalDate: civilDateAt(new Date(input.snapshotAtUtc), input.timeZone),
    snapshotLocalDateTime: civilDateTimeAt(new Date(input.snapshotAtUtc), input.timeZone),
    snapshotTimeZone: input.timeZone,
    timeZone: input.timeZone,
    version: 1,
  });
  const result = await runIdempotent({
    uid,
    operation: "wallet.create",
    key: input.idempotencyKey,
    payload: input,
    execute: async (transaction) => {
      const currentWallet = await transaction.get(walletRef);
      if (currentWallet.exists) {
        throw new HttpError(409, "wallet_already_exists", "This account already has a wallet.");
      }
      const reserve = reserveSchema.parse({ amountMinor: 0, version: 1 });
      transaction.create(walletRef, { ...wallet, createdAt: now.toISOString() });
      transaction.create(reserveRef, { ...reserve, updatedAt: now.toISOString() });
      return idempotentResult(201, { wallet });
    },
  });
  response.status(result.status).json(createWalletResponseSchema.parse(result.body));
});

export { router as createWalletRouter };

import { Router } from "express";
import { reserveSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { getRefs, missingWallet } from "../wallet-common.js";

const router = Router();

router.get("/reserve", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const { walletRef, reserveRef } = getRefs(uid);
  const [walletSnapshot, reserveSnapshot] = await Promise.all([walletRef.get(), reserveRef.get()]);
  if (!walletSnapshot.exists) missingWallet();
  const reserve = reserveSnapshot.exists
    ? reserveSchema.parse(reserveSnapshot.data())
    : reserveSchema.parse({ amountMinor: 0, version: 1 });
  response.status(200).json(reserve);
});

export { router as getReserveRouter };

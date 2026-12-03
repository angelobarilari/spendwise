import { Router } from "express";
import { walletSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { getUid } from "../../../lib/auth-context.js";
import { getRefs, missingWallet } from "../wallet-common.js";

const router = Router();

router.get("/wallet", authenticate, async (_request, response) => {
  const uid = getUid(response.locals);
  const { walletRef } = getRefs(uid);
  const snapshot = await walletRef.get();
  if (!snapshot.exists) missingWallet();
  response.status(200).json(walletSchema.parse(snapshot.data()));
});

export { router as getWalletRouter };

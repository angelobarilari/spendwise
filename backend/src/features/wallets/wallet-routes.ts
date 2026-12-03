import { Router } from "express";
import { createWalletRouter } from "./routes/create-wallet.js";
import { getWalletRouter } from "./routes/get-wallet.js";
import { updateWalletRouter } from "./routes/update-wallet.js";
import { getReserveRouter } from "./routes/get-reserve.js";
import { updateReserveRouter } from "./routes/update-reserve.js";
import { getFinancialOverviewRouter } from "./routes/get-financial-overview.js";

const router = Router();
router.use(
  createWalletRouter,
  getWalletRouter,
  updateWalletRouter,
  getReserveRouter,
  updateReserveRouter,
  getFinancialOverviewRouter,
);

export { router as walletRouter };

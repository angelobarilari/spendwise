import { Router } from "express";
import { exportAccountRouter } from "./routes/export-account.js";
import { importAccountRouter } from "./routes/import-account.js";

const router = Router();
router.use(exportAccountRouter, importAccountRouter);

export { router as accountRouter };

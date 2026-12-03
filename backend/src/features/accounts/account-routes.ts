import { Router } from "express";
import { deleteAccountRouter } from "./routes/delete-account.js";
import { exportAccountRouter } from "./routes/export-account.js";
import { importAccountRouter } from "./routes/import-account.js";

const router = Router();
router.use(deleteAccountRouter, exportAccountRouter, importAccountRouter);

export { router as accountRouter };

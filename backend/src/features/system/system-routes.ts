import { Router } from "express";
import { getHealthRouter } from "./routes/get-health.js";
import { getOpenApiDocumentRouter } from "./routes/get-openapi-document.js";

const router = Router();
router.use(getHealthRouter, getOpenApiDocumentRouter);

export { router as systemRouter };

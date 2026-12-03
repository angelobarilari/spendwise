import { fileURLToPath } from "node:url";
import { Router } from "express";

const router = Router();

router.get("/openapi.json", (_request, response) => {
  response.sendFile("openapi.json", {
    root: fileURLToPath(new URL("../../../../../packages/contracts", import.meta.url)),
  });
});

export { router as getOpenApiDocumentRouter };

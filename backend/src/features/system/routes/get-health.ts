import { Router } from "express";
import { apiHealthResponseSchema } from "@spendwise/contracts";

const router = Router();

router.get("/health", (_request, response) => {
  response
    .status(200)
    .json(apiHealthResponseSchema.parse({ status: "ok", requestId: response.locals.requestId }));
});

export { router as getHealthRouter };

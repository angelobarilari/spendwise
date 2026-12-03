import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import { apiHealthResponseSchema } from "@spendwise/contracts";
import { accountRouter } from "./features/accounts/account-routes.js";
import { recurrenceRouter } from "./features/recurrences/recurrence-routes.js";
import { transactionRouter } from "./features/transactions/transaction-routes.js";
import { walletRouter } from "./features/wallets/wallet-routes.js";
import { HttpError } from "./lib/http-error.js";
import { sendApiError } from "./lib/api-error.js";

export const app = express();
app.disable("x-powered-by");
app.use((_request, response, next) => {
  response.locals.requestId = randomUUID();
  next();
});
app.use(express.json({ limit: "1mb", strict: true }));

app.get("/api/v1/health", (_request, response) => {
  response
    .status(200)
    .json(apiHealthResponseSchema.parse({ status: "ok", requestId: response.locals.requestId }));
});

app.get("/api/v1/openapi.json", (_request, response) => {
  response.sendFile("openapi.json", {
    root: fileURLToPath(new URL("../../packages/contracts", import.meta.url)),
  });
});

app.use("/api/v1", accountRouter);
app.use("/api/v1", walletRouter);
app.use("/api/v1", transactionRouter);
app.use("/api/v1", recurrenceRouter);

app.use((_request, response) => {
  const requestId = response.locals.requestId as string;
  response.status(404).json({
    requestId,
    code: "not_found",
    message: "The requested resource was not found.",
  });
});

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const requestId = response.locals.requestId as string | undefined;
  if (!requestId) {
    console.error("API error occurred before request tracking middleware", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    response.status(500).json({
      code: "internal_error",
      message: "The request could not be completed.",
    });
    return;
  }

  if (error instanceof HttpError) {
    sendApiError(response, error.status, error.code, error.message, error.fieldErrors);
    return;
  }

  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({
      requestId,
      code: "invalid_json",
      message: "Request body must contain valid JSON.",
    });
    return;
  }

  console.error("Unhandled API error", { requestId });
  response.status(500).json({
    requestId,
    code: "internal_error",
    message: "The request could not be completed.",
  });
};

app.use(errorHandler);

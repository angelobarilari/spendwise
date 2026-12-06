import { randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import { accountRouter } from "./features/accounts/account-routes.js";
import { recurrenceRouter } from "./features/recurrences/recurrence-routes.js";
import { systemRouter } from "./features/system/system-routes.js";
import { transactionRouter } from "./features/transactions/transaction-routes.js";
import { walletRouter } from "./features/wallets/wallet-routes.js";
import { HttpError } from "./lib/http-error.js";
import { sendApiError } from "./lib/api-error.js";
import { environment } from "./config/environment.js";

export const app = express();
app.disable("x-powered-by");
app.use((_request, response, next) => {
  response.locals.requestId = randomUUID();
  next();
});
const emulatorOrigins =
  environment.FUNCTIONS_EMULATOR === "true"
    ? ["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:4173"]
    : [];
const vercelOrigins = [environment.VERCEL_URL, environment.VERCEL_PROJECT_PRODUCTION_URL]
  .filter((hostname): hostname is string => Boolean(hostname))
  .map((hostname) => `https://${hostname}`);
const allowedOrigins = new Set([
  ...emulatorOrigins,
  ...vercelOrigins,
  ...environment.CORS_ALLOWED_ORIGINS,
]);
app.use((request, response, next) => {
  const origin = request.get("origin");
  if (!origin) {
    next();
    return;
  }

  response.vary("Origin");
  if (!allowedOrigins.has(origin)) {
    sendApiError(response, 403, "origin_not_allowed", "This origin is not allowed.");
    return;
  }

  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type");
  response.setHeader("Access-Control-Max-Age", "600");
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: "1mb", strict: true }));

app.use("/api/v1", systemRouter);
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

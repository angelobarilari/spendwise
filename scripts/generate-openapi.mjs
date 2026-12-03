import { readFile, writeFile } from "node:fs/promises";
import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { format } from "prettier";
import { z } from "zod";

extendZodWithOpenApi(z);
const contracts = await import("@spendwise/contracts");
const registry = new OpenAPIRegistry();
const {
  accountExportSchema,
  accountImportSchema,
  accountImportResultSchema,
  accountDeletionRequestSchema,
  accountDeletionResponseSchema,
  apiHealthResponseSchema,
  cancelTransactionSchema,
  civilDateSchema,
  confirmTransactionSchema,
  correctTransactionSchema,
  createRecurrenceSchema,
  createTransactionSchema,
  createWalletSchema,
  createWalletResponseSchema,
  entityIdSchema,
  financialOverviewSchema,
  recurrenceListSchema,
  recurrenceOccurrenceListSchema,
  recurrenceSchema,
  reserveSchema,
  reverseTransactionSchema,
  rescheduleTransactionSchema,
  transactionListSchema,
  transactionStatusFilterSchema,
  transactionViewSchema,
  updateRecurrenceSchema,
  updateTransactionSchema,
  updateWalletSchema,
  updateReserveSchema,
  walletSchema,
} = contracts;

for (const [name, schema] of [
  ["Wallet", walletSchema],
  ["CreateWallet", createWalletSchema],
  ["CreateWalletResponse", createWalletResponseSchema],
  ["UpdateWallet", updateWalletSchema],
  ["Reserve", reserveSchema],
  ["UpdateReserve", updateReserveSchema],
  ["FinancialOverview", financialOverviewSchema],
  ["Transaction", contracts.transactionSchema],
  ["TransactionView", transactionViewSchema],
  ["TransactionList", transactionListSchema],
  ["CreateTransaction", createTransactionSchema],
  ["UpdateTransaction", updateTransactionSchema],
  ["ConfirmTransaction", confirmTransactionSchema],
  ["RescheduleTransaction", rescheduleTransactionSchema],
  ["CancelTransaction", cancelTransactionSchema],
  ["CorrectTransaction", correctTransactionSchema],
  ["ReverseTransaction", reverseTransactionSchema],
  ["Recurrence", recurrenceSchema],
  ["RecurrenceList", recurrenceListSchema],
  ["RecurrenceOccurrenceList", recurrenceOccurrenceListSchema],
  ["CreateRecurrence", createRecurrenceSchema],
  ["UpdateRecurrence", updateRecurrenceSchema],
  ["AccountExport", accountExportSchema],
  ["AccountImport", accountImportSchema],
  ["AccountImportResult", accountImportResultSchema],
  ["AccountDeletionRequest", accountDeletionRequestSchema],
  ["AccountDeletionResponse", accountDeletionResponseSchema],
  ["ApiHealthResponse", apiHealthResponseSchema],
  ["TransactionStatusFilter", transactionStatusFilterSchema],
]) {
  registry.register(name, schema.openapi(name));
}

const bearer = [{ bearerAuth: [] }];
const pathId = {
  name: "id",
  in: "path",
  required: true,
  schema: entityIdSchema,
};
const queryDate = (name, required = false) => ({
  name,
  in: "query",
  required,
  schema: civilDateSchema,
});
const querySchema = (name, schema) => ({
  name,
  in: "query",
  required: false,
  schema,
});

function registerEndpoint({
  method,
  path,
  summary,
  requestSchema,
  responseSchema,
  successStatus = 200,
  parameters = [],
  additionalResponses = {},
  authenticated = true,
}) {
  const request = requestSchema
    ? {
        request: {
          body: {
            content: { "application/json": { schema: requestSchema } },
          },
        },
      }
    : {};
  registry.registerPath({
    method,
    path,
    summary,
    ...(parameters.length === 0 ? {} : { parameters }),
    ...(authenticated ? { security: bearer } : {}),
    ...request,
    responses: {
      [successStatus]: {
        description: summary,
        ...(responseSchema ? { content: { "application/json": { schema: responseSchema } } } : {}),
      },
      ...(authenticated
        ? {
            401: { description: "Authentication required" },
            410: { description: "Account access is blocked pending deletion" },
          }
        : {}),
      ...additionalResponses,
    },
  });
}

registerEndpoint({
  method: "get",
  path: "/api/v1/health",
  summary: "API health status",
  responseSchema: apiHealthResponseSchema,
  authenticated: false,
});
registerEndpoint({
  method: "get",
  path: "/api/v1/wallet",
  summary: "Get the authenticated wallet",
  responseSchema: walletSchema,
});
registerEndpoint({
  method: "post",
  path: "/api/v1/wallet",
  summary: "Create the authenticated wallet",
  requestSchema: createWalletSchema,
  responseSchema: createWalletResponseSchema,
  successStatus: 201,
  additionalResponses: { 409: { description: "Wallet already exists or idempotency conflict" } },
});
registerEndpoint({
  method: "patch",
  path: "/api/v1/wallet",
  summary: "Update wallet settings",
  requestSchema: updateWalletSchema,
  responseSchema: walletSchema,
  additionalResponses: { 409: { description: "Version or idempotency conflict" } },
});
registerEndpoint({
  method: "get",
  path: "/api/v1/reserve",
  summary: "Get the account reserve",
  responseSchema: reserveSchema,
});
registerEndpoint({
  method: "patch",
  path: "/api/v1/reserve",
  summary: "Update the account reserve",
  requestSchema: updateReserveSchema,
  responseSchema: reserveSchema,
  additionalResponses: { 409: { description: "Version or idempotency conflict" } },
});
registerEndpoint({
  method: "get",
  path: "/api/v1/financial-overview",
  summary: "Calculate the authoritative financial overview",
  responseSchema: financialOverviewSchema,
  parameters: [queryDate("targetDate")],
});
registerEndpoint({
  method: "get",
  path: "/api/v1/transactions",
  summary: "List bounded account transactions",
  responseSchema: transactionListSchema,
  parameters: [
    queryDate("from"),
    queryDate("to"),
    querySchema("status", transactionStatusFilterSchema),
  ],
});
registerEndpoint({
  method: "post",
  path: "/api/v1/transactions",
  summary: "Create a pending or already-confirmed transaction",
  requestSchema: createTransactionSchema,
  responseSchema: transactionViewSchema,
  successStatus: 201,
  additionalResponses: { 409: { description: "Version, ID, or idempotency conflict" } },
});
registerEndpoint({
  method: "get",
  path: "/api/v1/transactions/{id}",
  summary: "Get a transaction",
  responseSchema: transactionViewSchema,
  parameters: [pathId],
});
registerEndpoint({
  method: "patch",
  path: "/api/v1/transactions/{id}",
  summary: "Update a pending transaction",
  requestSchema: updateTransactionSchema,
  responseSchema: transactionViewSchema,
  parameters: [pathId],
  additionalResponses: { 409: { description: "Version or lifecycle conflict" } },
});

for (const [suffix, schema, summary] of [
  ["confirm", confirmTransactionSchema, "Confirm a pending transaction"],
  ["reschedule", rescheduleTransactionSchema, "Reschedule a pending transaction"],
  ["cancel", cancelTransactionSchema, "Cancel a pending transaction"],
  ["corrections", correctTransactionSchema, "Correct a confirmed transaction"],
  ["reversals", reverseTransactionSchema, "Append a compensating reversal"],
]) {
  registerEndpoint({
    method: "post",
    path: `/api/v1/transactions/{id}/${suffix}`,
    summary,
    requestSchema: schema,
    responseSchema: transactionViewSchema,
    parameters: [pathId],
    additionalResponses: {
      409: { description: "Version, lifecycle, or idempotency conflict" },
      422: { description: "Invalid financial operation" },
    },
  });
}
registerEndpoint({
  method: "get",
  path: "/api/v1/recurrences",
  summary: "List recurrence series",
  responseSchema: recurrenceListSchema,
});
registerEndpoint({
  method: "post",
  path: "/api/v1/recurrences",
  summary: "Create a recurrence series",
  requestSchema: createRecurrenceSchema,
  responseSchema: recurrenceSchema,
  successStatus: 201,
  additionalResponses: { 409: { description: "Recurrence ID or idempotency conflict" } },
});
registerEndpoint({
  method: "get",
  path: "/api/v1/recurrences/{id}/occurrences",
  summary: "Expand stable occurrences within a bounded date range",
  responseSchema: recurrenceOccurrenceListSchema,
  parameters: [pathId, queryDate("from", true), queryDate("to", true)],
  additionalResponses: { 400: { description: "Invalid or oversized date range" } },
});
registerEndpoint({
  method: "patch",
  path: "/api/v1/recurrences/{id}",
  summary: "Update a recurrence series",
  requestSchema: updateRecurrenceSchema,
  responseSchema: recurrenceSchema,
  parameters: [pathId],
  additionalResponses: { 409: { description: "Version or idempotency conflict" } },
});
registerEndpoint({
  method: "get",
  path: "/api/v1/account/export",
  summary: "Export the authenticated account and its adjustment history",
  responseSchema: accountExportSchema,
});
registerEndpoint({
  method: "post",
  path: "/api/v1/account/import",
  summary: "Validate and atomically import account data",
  requestSchema: accountImportSchema,
  responseSchema: accountImportResultSchema,
  additionalResponses: {
    400: { description: "Invalid account data" },
    409: { description: "Account already contains data" },
    413: { description: "Account data exceeds the atomic import limit" },
  },
});
registerEndpoint({
  method: "post",
  path: "/api/v1/account/deletion",
  summary: "Block access and schedule deletion of the authenticated account",
  requestSchema: accountDeletionRequestSchema,
  responseSchema: accountDeletionResponseSchema,
  successStatus: 202,
  additionalResponses: {
    400: { description: "Invalid deletion confirmation" },
    403: { description: "Recent authentication required" },
  },
});

const document = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "Spendwise API", version: "1.0.0" },
});
document.components.securitySchemes = {
  bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
};
const output = await format(`${JSON.stringify(document)}\n`, {
  parser: "json",
  printWidth: 100,
});
const outputPath = new URL("../packages/contracts/openapi.json", import.meta.url);

if (process.argv.includes("--check")) {
  const checkedIn = await readFile(outputPath, "utf8").catch((error) => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  if (checkedIn !== output) {
    console.error(
      "OpenAPI document is stale. Run `npm run contracts:generate` and commit the result.",
    );
    process.exitCode = 1;
  } else {
    console.log("OpenAPI document matches the shared Zod contracts.");
  }
} else {
  await writeFile(outputPath, output);
  console.log("Generated packages/contracts/openapi.json.");
}

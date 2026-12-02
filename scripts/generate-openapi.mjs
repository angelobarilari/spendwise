import { readFile, writeFile } from "node:fs/promises";
import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { format } from "prettier";
import { z } from "zod";

extendZodWithOpenApi(z);
const {
  accountExportSchema,
  accountImportSchema,
  accountImportResultSchema,
  confirmTransactionSchema,
  createTransactionSchema,
  walletSchema,
} = await import("@spendwise/contracts");

const registry = new OpenAPIRegistry();
registry.register("Wallet", walletSchema.openapi("Wallet"));
registry.register("CreateTransaction", createTransactionSchema.openapi("CreateTransaction"));
registry.register("ConfirmTransaction", confirmTransactionSchema.openapi("ConfirmTransaction"));
registry.register("AccountExport", accountExportSchema.openapi("AccountExport"));
registry.register("AccountImport", accountImportSchema.openapi("AccountImport"));
registry.register("AccountImportResult", accountImportResultSchema.openapi("AccountImportResult"));
registry.registerPath({
  method: "get",
  path: "/api/v1/health",
  responses: { 200: { description: "API health status" } },
});
registry.registerPath({
  method: "get",
  path: "/api/v1/account/export",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Authenticated account export",
      content: { "application/json": { schema: accountExportSchema } },
    },
    401: { description: "Authentication required" },
  },
});
registry.registerPath({
  method: "post",
  path: "/api/v1/account/import",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: accountImportSchema } } } },
  responses: {
    200: {
      description: "Validated account data imported",
      content: { "application/json": { schema: accountImportResultSchema } },
    },
    400: { description: "Invalid import data" },
    401: { description: "Authentication required" },
    409: { description: "Account already contains data" },
  },
});
registry.registerPath({
  method: "post",
  path: "/api/v1/transactions",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: createTransactionSchema } } } },
  responses: {
    201: { description: "Transaction created" },
    401: { description: "Authentication required" },
  },
});
registry.registerPath({
  method: "post",
  path: "/api/v1/transactions/{id}/confirm",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: confirmTransactionSchema } } } },
  responses: {
    200: { description: "Transaction confirmed" },
    401: { description: "Authentication required" },
    409: { description: "Version conflict" },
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

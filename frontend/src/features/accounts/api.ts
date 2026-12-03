import {
  accountDeletionRequestSchema,
  accountDeletionResponseSchema,
  accountExportSchema,
  accountImportResultSchema,
  type AccountImport,
  type AccountDeletionRequest,
} from "@spendwise/contracts";
import { apiRequest } from "../../lib/api/client";

export function exportAccount(signal?: AbortSignal) {
  return apiRequest(
    "/api/v1/account/export",
    { auth: "required", ...(signal ? { signal } : {}) },
    accountExportSchema.parse,
  );
}

export function importAccount(input: AccountImport) {
  return apiRequest(
    "/api/v1/account/import",
    { method: "POST", auth: "required", body: JSON.stringify(input) },
    accountImportResultSchema.parse,
  );
}

export function startAccountDeletion(input: AccountDeletionRequest) {
  return apiRequest(
    "/api/v1/account/deletion",
    {
      method: "POST",
      auth: "required",
      body: JSON.stringify(accountDeletionRequestSchema.parse(input)),
    },
    accountDeletionResponseSchema.parse,
  );
}

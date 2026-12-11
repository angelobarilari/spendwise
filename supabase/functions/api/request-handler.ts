import { createClient } from "@supabase/supabase-js";
import { apiErrorResponse } from "./api-error-response.ts";
import { isTransientServiceError, transientDependencyFault } from "./dependency-errors.ts";
import {
  accountDeletionRequestSchema,
  accountDeletionResponseSchema,
  accountExportSchema,
  accountImportResultSchema,
  accountImportSchema,
  apiHealthResponseSchema,
  cancelTransactionSchema,
  confirmTransactionSchema,
  correctTransactionSchema,
  createRecurrenceSchema,
  createTransactionSchema,
  createWalletResponseSchema,
  createWalletSchema,
  civilDateSchema,
  entityIdSchema,
  financialOverviewSchema,
  recurrenceListSchema,
  recurrenceOccurrenceListSchema,
  recurrenceSchema,
  reserveSchema,
  rescheduleTransactionSchema,
  reverseTransactionSchema,
  transactionListSchema,
  transactionSchema,
  transactionAdjustmentSchema,
  transactionStatusFilterSchema,
  transactionViewSchema,
  updateTransactionSchema,
  updateRecurrenceSchema,
  updateReserveSchema,
  updateWalletSchema,
  walletSchema,
} from "@spendwise/contracts";
import {
  addCivilDays,
  calculateCurrentBalance,
  calculateDailyBudget,
  civilDateAt,
  civilDateTimeAt,
  daysBetweenCivilDates,
  deriveDisplayStatus,
  recurrenceOccurrencesBetween,
  toSafeMinorUnits,
} from "@spendwise/domain";
import type { ZodType } from "zod";
import type { Database } from "../_shared/database.types.ts";

type WalletRow = Database["public"]["Tables"]["wallets"]["Row"];
type ReserveRow = Database["public"]["Tables"]["reserves"]["Row"];
type TransactionRow = Database["public"]["Tables"]["transactions"]["Row"];
type RecurrenceRow = Database["public"]["Tables"]["recurrences"]["Row"];
const maxAccountHistory = 400;
const maxOccurrenceRangeDays = 3660;
type FinancialTransaction = Parameters<typeof calculateCurrentBalance>[0]["transactions"][number];
class ApiFault extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiFault";
  }
}

function requiredEnvironmentVariable(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} must be configured for the API function.`);
  }
  return value;
}

function requiredSupabaseKey(): string {
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!key) {
    throw new Error("A Supabase anon or publishable key must be configured for the API function.");
  }
  return key;
}

const supabaseUrl = requiredEnvironmentVariable("SUPABASE_URL");
const supabaseKey = requiredSupabaseKey();

const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
  ...(Deno.env.get("CORS_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

function responseHeaders(requestId: string, origin: string | null): Headers {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "x-request-id": requestId,
    vary: "Origin",
  });

  if (origin && allowedOrigins.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "GET, POST, PATCH, DELETE, OPTIONS");
    headers.set("access-control-allow-headers", "Accept, Apikey, Authorization, Content-Type");
    headers.set("access-control-expose-headers", "Retry-After, X-Request-Id");
    headers.set("access-control-max-age", "600");
  }

  return headers;
}

function jsonResponse(
  body: unknown,
  status: number,
  requestId: string,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: responseHeaders(requestId, origin),
  });
}

function errorResponse(
  fault: Pick<ApiFault, "status" | "code" | "message" | "fieldErrors" | "retryAfterSeconds">,
  requestId: string,
  origin: string | null,
): Response {
  return apiErrorResponse(fault, requestId, responseHeaders(requestId, origin));
}

function apiPath(pathname: string): string {
  const apiPrefix = pathname.indexOf("/api/v1");
  if (apiPrefix >= 0) {
    return pathname.slice(apiPrefix + "/api/v1".length) || "/";
  }

  return pathname;
}

function mapWallet(row: WalletRow) {
  return {
    id: row.id,
    name: row.name,
    currency: row.currency,
    openingBalanceMinor: row.opening_balance_minor,
    snapshotLocalDate: row.snapshot_local_date,
    ...(row.snapshot_at_utc ? { snapshotAtUtc: new Date(row.snapshot_at_utc).toISOString() } : {}),
    ...(row.snapshot_local_date_time
      ? { snapshotLocalDateTime: row.snapshot_local_date_time }
      : {}),
    ...(row.snapshot_time_zone ? { snapshotTimeZone: row.snapshot_time_zone } : {}),
    timeZone: row.time_zone,
    version: row.version,
    ...(row.created_at ? { createdAt: new Date(row.created_at).toISOString() } : {}),
    ...(row.updated_at ? { updatedAt: new Date(row.updated_at).toISOString() } : {}),
  };
}

function mapReserve(row: ReserveRow) {
  return {
    amountMinor: row.amount_minor,
    ...(row.label !== null ? { label: row.label } : {}),
    version: row.version,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapTransaction(row: TransactionRow) {
  return transactionSchema.parse({
    id: row.id,
    type: row.type,
    description: row.description,
    expectedAmountMinor: row.expected_amount_minor,
    currency: row.currency,
    dueDate: row.due_date,
    status: row.status,
    ...(row.confirmed_amount_minor !== null
      ? { confirmedAmountMinor: row.confirmed_amount_minor }
      : {}),
    ...(row.effective_date !== null ? { effectiveDate: row.effective_date } : {}),
    ...(row.confirmed_at !== null ? { confirmedAt: new Date(row.confirmed_at).toISOString() } : {}),
    ...(row.same_day_snapshot_acknowledged_at !== null
      ? {
          sameDaySnapshotAcknowledgedAt: new Date(
            row.same_day_snapshot_acknowledged_at,
          ).toISOString(),
        }
      : {}),
    ...(row.reversed_by_adjustment_id !== null
      ? { reversedByAdjustmentId: row.reversed_by_adjustment_id }
      : {}),
    ...(row.recurrence_id !== null ? { recurrenceId: row.recurrence_id } : {}),
    ...(row.occurrence_id !== null ? { occurrenceId: row.occurrence_id } : {}),
    ...(row.note !== null ? { note: row.note } : {}),
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  });
}

function mapRecurrence(row: RecurrenceRow) {
  return recurrenceSchema.parse({
    id: row.id,
    type: row.type,
    description: row.description,
    expectedAmountMinor: row.expected_amount_minor,
    currency: row.currency,
    frequency: row.frequency,
    startDate: row.start_date,
    anchorDate: row.anchor_date,
    ...(row.twice_monthly_days !== null ? { twiceMonthlyDays: row.twice_monthly_days } : {}),
    ...(row.end_date !== null ? { endDate: row.end_date } : {}),
    status: row.status,
    ...(row.note !== null ? { note: row.note } : {}),
    version: row.version,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  });
}

function objectRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Supabase returned an invalid ${label} record.`);
  }
  return value as Record<string, unknown>;
}

function mapWalletValue(value: unknown) {
  const row = objectRecord(value, "wallet");
  return walletSchema.parse({
    id: row.id,
    name: row.name,
    currency: row.currency,
    openingBalanceMinor: row.opening_balance_minor,
    snapshotLocalDate: row.snapshot_local_date,
    ...(typeof row.snapshot_at_utc === "string"
      ? { snapshotAtUtc: new Date(row.snapshot_at_utc).toISOString() }
      : {}),
    ...(typeof row.snapshot_local_date_time === "string"
      ? { snapshotLocalDateTime: row.snapshot_local_date_time }
      : {}),
    ...(typeof row.snapshot_time_zone === "string"
      ? { snapshotTimeZone: row.snapshot_time_zone }
      : {}),
    timeZone: row.time_zone,
    version: row.version,
    ...(typeof row.created_at === "string"
      ? { createdAt: new Date(row.created_at).toISOString() }
      : {}),
    ...(typeof row.updated_at === "string"
      ? { updatedAt: new Date(row.updated_at).toISOString() }
      : {}),
  });
}

function mapReserveValue(value: unknown) {
  const row = objectRecord(value, "reserve");
  return reserveSchema.parse({
    amountMinor: row.amount_minor,
    ...(typeof row.label === "string" ? { label: row.label } : {}),
    version: row.version,
    ...(typeof row.updated_at === "string"
      ? { updatedAt: new Date(row.updated_at).toISOString() }
      : {}),
  });
}

function mapTransactionValue(value: unknown) {
  const row = objectRecord(value, "transaction");
  return transactionSchema.parse({
    id: row.id,
    type: row.type,
    description: row.description,
    expectedAmountMinor: row.expected_amount_minor,
    currency: row.currency,
    dueDate: row.due_date,
    status: row.status,
    ...(row.confirmed_amount_minor !== null
      ? { confirmedAmountMinor: row.confirmed_amount_minor }
      : {}),
    ...(row.effective_date !== null ? { effectiveDate: row.effective_date } : {}),
    ...(typeof row.confirmed_at === "string"
      ? { confirmedAt: new Date(row.confirmed_at).toISOString() }
      : {}),
    ...(typeof row.same_day_snapshot_acknowledged_at === "string"
      ? {
          sameDaySnapshotAcknowledgedAt: new Date(
            row.same_day_snapshot_acknowledged_at,
          ).toISOString(),
        }
      : {}),
    ...(typeof row.reversed_by_adjustment_id === "string"
      ? { reversedByAdjustmentId: row.reversed_by_adjustment_id }
      : {}),
    ...(typeof row.recurrence_id === "string" ? { recurrenceId: row.recurrence_id } : {}),
    ...(typeof row.occurrence_id === "string" ? { occurrenceId: row.occurrence_id } : {}),
    ...(typeof row.note === "string" ? { note: row.note } : {}),
    version: row.version,
    ...(typeof row.created_at === "string"
      ? { createdAt: new Date(row.created_at).toISOString() }
      : {}),
    ...(typeof row.updated_at === "string"
      ? { updatedAt: new Date(row.updated_at).toISOString() }
      : {}),
  });
}

function mapRecurrenceValue(value: unknown) {
  const row = objectRecord(value, "recurrence");
  return recurrenceSchema.parse({
    id: row.id,
    type: row.type,
    description: row.description,
    expectedAmountMinor: row.expected_amount_minor,
    currency: row.currency,
    frequency: row.frequency,
    startDate: row.start_date,
    anchorDate: row.anchor_date,
    ...(row.twice_monthly_days !== null ? { twiceMonthlyDays: row.twice_monthly_days } : {}),
    ...(row.end_date !== null ? { endDate: row.end_date } : {}),
    status: row.status,
    ...(row.note !== null ? { note: row.note } : {}),
    version: row.version,
    ...(typeof row.created_at === "string"
      ? { createdAt: new Date(row.created_at).toISOString() }
      : {}),
    ...(typeof row.updated_at === "string"
      ? { updatedAt: new Date(row.updated_at).toISOString() }
      : {}),
  });
}

function mapAdjustmentValue(value: unknown) {
  const row = objectRecord(value, "transaction adjustment");
  return transactionAdjustmentSchema.parse({
    id: row.id,
    transactionId: row.transaction_id,
    action: row.action,
    priorVersion: row.prior_version,
    actorUid: row.actor_uid,
    createdAt:
      typeof row.created_at === "string" ? new Date(row.created_at).toISOString() : row.created_at,
    ...(typeof row.reason === "string" ? { reason: row.reason } : {}),
    before: {
      confirmedAmountMinor: row.before_confirmed_amount_minor,
      effectiveDate: row.before_effective_date,
    },
    ...(row.after_confirmed_amount_minor === null
      ? {}
      : {
          after: {
            confirmedAmountMinor: row.after_confirmed_amount_minor,
            effectiveDate: row.after_effective_date,
          },
        }),
  });
}

function mapTransactionView(row: TransactionRow, timeZone: string, today: string) {
  const transaction = mapTransaction(row);
  return transactionViewSchema.parse({
    ...transaction,
    accountLocalToday: today,
    displayStatus: deriveDisplayStatus(transaction.status, transaction.dueDate, today),
  });
}

const maxRequestBodyBytes = 512 * 1024;

async function requestBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null && Number(contentLength) > maxRequestBodyBytes) {
    throw new ApiFault(413, "request_too_large", "Request body exceeds the allowed size.");
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new ApiFault(400, "invalid_json", "Request body must contain valid JSON.");
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxRequestBodyBytes) {
        try {
          await reader.cancel();
        } catch (error) {
          console.warn("Could not cancel oversized API request body", {
            errorName: error instanceof Error ? error.name : "unknown",
          });
        }
        throw new ApiFault(413, "request_too_large", "Request body exceeds the allowed size.");
      }
      chunks.push(value);
    }

    const body = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch (error) {
    if (error instanceof ApiFault) {
      throw error;
    }
    if (error instanceof SyntaxError) {
      throw new ApiFault(400, "invalid_json", "Request body must contain valid JSON.");
    }
    if (error instanceof TypeError) {
      throw new ApiFault(400, "invalid_json", "Request body must contain valid JSON.");
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function supabaseFailure(error: unknown, operation: string, upstreamStatus?: number): Error {
  const fault =
    transientDependencyFault({ status: upstreamStatus }) ?? transientDependencyFault(error);
  if (fault) {
    return new ApiFault(
      fault.status,
      fault.code,
      fault.message,
      undefined,
      fault.retryAfterSeconds,
    );
  }

  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : "unknown";
  return new Error(`${operation} (${code}).`);
}

function isRateLimitDecision(
  value: unknown,
): value is { allowed: boolean; retry_after_seconds: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "allowed" in value &&
    typeof value.allowed === "boolean" &&
    "retry_after_seconds" in value &&
    typeof value.retry_after_seconds === "number" &&
    Number.isSafeInteger(value.retry_after_seconds) &&
    value.retry_after_seconds >= 1
  );
}

function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (parsed.success) {
    return parsed.data;
  }

  const fieldErrors = parsed.error.issues.reduce<Record<string, string[]>>((errors, issue) => {
    const field = issue.path.map(String).join(".") || "_root";
    errors[field] = [...(errors[field] ?? []), issue.message];
    return errors;
  }, {});
  throw new ApiFault(
    400,
    "invalid_request",
    "The request does not match the supported format.",
    fieldErrors,
  );
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
      .join(",")}}`;
  }
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError("Idempotency payload contains an unsupported value.");
  }
  return serialized;
}

async function sha256(value: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function idempotencyHashes(operation: string, key: string, payload: unknown) {
  return {
    keyHash: await sha256(key),
    requestHash: await sha256(stableStringify({ operation, payload })),
  };
}

type OperationResult =
  { status: number; code: string; message: string } | { status: number; body: unknown };

function parseOperationResult(value: unknown): OperationResult {
  if (typeof value !== "object" || value === null || !("status" in value)) {
    throw new Error("Supabase mutation returned an invalid response envelope.");
  }

  const result: Record<string, unknown> = value;
  if (typeof result.status !== "number") {
    throw new Error("Supabase mutation returned an invalid HTTP status.");
  }

  if (result.status >= 400) {
    if (typeof result.code !== "string" || typeof result.message !== "string") {
      throw new Error("Supabase mutation returned an invalid error envelope.");
    }
    return {
      status: result.status,
      code: result.code,
      message: result.message,
    };
  }

  if (!("body" in result)) {
    throw new Error("Supabase mutation did not return a response body.");
  }
  return { status: result.status, body: result.body };
}

async function executeMutation(
  operation: PromiseLike<{ data: unknown; error: { code: string } | null; status?: number }>,
  requestId: string,
  origin: string | null,
  responseSchema: ZodType<unknown>,
): Promise<Response> {
  const { data, error, status } = await operation;
  if (error) {
    throw supabaseFailure(error, "Supabase mutation failed", status);
  }

  const result = parseOperationResult(data);
  if ("code" in result) {
    return errorResponse(
      new ApiFault(result.status, result.code, result.message),
      requestId,
      origin,
    );
  }

  return jsonResponse(responseSchema.parse(result.body), result.status, requestId, origin);
}

async function executeTransactionMutation(
  client: Awaited<ReturnType<typeof authenticatedClient>>["client"],
  operation:
    | "transaction.update"
    | "transaction.confirm"
    | "transaction.reschedule"
    | "transaction.cancel"
    | "transaction.correct"
    | "transaction.reverse",
  id: string,
  idempotencyKey: string,
  input: Record<string, unknown>,
  requestId: string,
  origin: string | null,
): Promise<Response> {
  const payload = { id, ...input };
  const { keyHash, requestHash } = await idempotencyHashes(operation, idempotencyKey, payload);
  const rpcPayload = JSON.parse(JSON.stringify(payload));
  return await executeMutation(
    client.rpc("transaction_mutate", {
      p_operation: operation,
      p_id: id,
      p_payload: rpcPayload,
      p_key_hash: keyHash,
      p_request_hash: requestHash,
      p_request_id: requestId,
      p_audit_id: crypto.randomUUID(),
    }),
    requestId,
    origin,
    transactionViewSchema,
  );
}

async function authenticatedClient(request: Request, allowPendingDeletion = false) {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    throw new ApiFault(401, "unauthenticated", "Authentication is required.");
  }

  const client = createClient<Database, "public">(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: { headers: { Authorization: `Bearer ${match[1]}` } },
  });
  const { data, error } = await client.auth.getUser(match[1]);
  if (error && isTransientServiceError(error)) {
    throw supabaseFailure(error, "Could not verify the authentication token");
  }
  if (error || !data.user) {
    throw new ApiFault(401, "unauthenticated", "The authentication token is invalid.");
  }

  const bucket = request.method === "GET" ? "read" : "write";
  const {
    data: rateLimit,
    error: rateLimitError,
    status: rateLimitStatus,
  } = await client.rpc("consume_api_rate_limit", {
    p_bucket: bucket,
  });
  if (rateLimitError) {
    throw supabaseFailure(rateLimitError, "Could not apply the API rate limit", rateLimitStatus);
  }
  const decision = Array.isArray(rateLimit) && rateLimit.length === 1 ? rateLimit[0] : undefined;
  if (!isRateLimitDecision(decision)) {
    throw new ApiFault(
      503,
      "service_unavailable",
      "A temporary service problem is preventing this request.",
      undefined,
      30,
    );
  }
  if (!decision.allowed) {
    throw new ApiFault(
      429,
      "rate_limited",
      "Too many requests. Retry after the indicated delay.",
      undefined,
      decision.retry_after_seconds,
    );
  }

  if (!allowPendingDeletion) {
    const {
      data: active,
      error: accessError,
      status: accessStatus,
    } = await client.rpc("account_access_is_active");
    if (accessError) {
      throw supabaseFailure(accessError, "Could not verify account access", accessStatus);
    }
    if (!active) {
      throw new ApiFault(
        410,
        "account_deletion_pending",
        "Access to this account has been blocked because deletion was requested.",
      );
    }
  }

  return { client, userId: data.user.id, accessToken: match[1] };
}

export async function handleApiRequest(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  const origin = request.headers.get("origin");

  if (origin && !allowedOrigins.has(origin)) {
    return errorResponse(
      { status: 403, code: "origin_not_allowed", message: "This origin is not allowed." },
      requestId,
      null,
    );
  }

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: responseHeaders(requestId, origin),
    });
  }

  const path = apiPath(new URL(request.url).pathname);
  if (request.method === "GET" && path === "/health") {
    return jsonResponse(
      apiHealthResponseSchema.parse({ status: "ok", requestId }),
      200,
      requestId,
      origin,
    );
  }

  try {
    const { client, accessToken } = await authenticatedClient(
      request,
      path === "/account/deletion",
    );

    if (request.method === "GET" && path === "/account/export") {
      const { data, error, status } = await client.rpc("account_export_data");
      if (error) {
        throw supabaseFailure(error, "Could not export account data", status);
      }
      const snapshot = objectRecord(data, "account export");
      if (snapshot.wallet === null) {
        return errorResponse(
          {
            status: 404,
            code: "account_not_found",
            message: "No account data is available to export.",
          },
          requestId,
          origin,
        );
      }
      const transactionCount = snapshot.transactionCount;
      const recurrenceCount = snapshot.recurrenceCount;
      const adjustmentCount = snapshot.adjustmentCount;
      if (
        typeof transactionCount !== "number" ||
        typeof recurrenceCount !== "number" ||
        typeof adjustmentCount !== "number" ||
        !Number.isSafeInteger(transactionCount) ||
        !Number.isSafeInteger(recurrenceCount) ||
        !Number.isSafeInteger(adjustmentCount) ||
        !Array.isArray(snapshot.transactions) ||
        !Array.isArray(snapshot.recurrences) ||
        !Array.isArray(snapshot.adjustments)
      ) {
        throw new Error("Supabase returned an invalid account export snapshot.");
      }
      if (
        transactionCount > maxAccountHistory ||
        recurrenceCount > maxAccountHistory ||
        adjustmentCount > maxAccountHistory ||
        transactionCount + recurrenceCount + adjustmentCount > 498
      ) {
        throw new ApiFault(
          413,
          "export_limit_exceeded",
          "This account contains more history than the current atomic export format supports.",
        );
      }

      return jsonResponse(
        accountExportSchema.parse({
          formatVersion: 2,
          exportedAt: new Date().toISOString(),
          wallet: mapWalletValue(snapshot.wallet),
          transactions: snapshot.transactions.map(mapTransactionValue),
          recurrences: snapshot.recurrences.map(mapRecurrence),
          adjustments: snapshot.adjustments.map(mapAdjustmentValue),
        }),
        200,
        requestId,
        origin,
      );
    }

    if (request.method === "POST" && path === "/account/import") {
      const input = parseBody(accountImportSchema, await requestBody(request));
      const recurrences = input.formatVersion === 2 ? input.recurrences : [];
      const adjustments = input.formatVersion === 2 ? input.adjustments : [];
      const wallet = input.wallet;
      return await executeMutation(
        client.rpc("account_import", {
          p_wallet: {
            id: wallet.id,
            name: wallet.name,
            currency: wallet.currency,
            opening_balance_minor: wallet.openingBalanceMinor,
            snapshot_local_date: wallet.snapshotLocalDate,
            snapshot_at_utc: wallet.snapshotAtUtc ?? null,
            snapshot_local_date_time: wallet.snapshotLocalDateTime ?? null,
            snapshot_time_zone: wallet.snapshotTimeZone ?? null,
            time_zone: wallet.timeZone,
            version: wallet.version,
            created_at: wallet.createdAt ?? null,
            updated_at: wallet.updatedAt ?? null,
          },
          p_transactions: input.transactions.map((transaction) => ({
            id: transaction.id,
            type: transaction.type,
            description: transaction.description,
            expected_amount_minor: transaction.expectedAmountMinor,
            currency: transaction.currency,
            due_date: transaction.dueDate,
            status: transaction.status,
            confirmed_amount_minor: transaction.confirmedAmountMinor ?? null,
            effective_date: transaction.effectiveDate ?? null,
            confirmed_at: transaction.confirmedAt ?? null,
            same_day_snapshot_acknowledged_at: transaction.sameDaySnapshotAcknowledgedAt ?? null,
            reversed_by_adjustment_id: transaction.reversedByAdjustmentId ?? null,
            recurrence_id: transaction.recurrenceId ?? null,
            occurrence_id: transaction.occurrenceId ?? null,
            note: transaction.note ?? null,
            version: transaction.version,
            created_at: transaction.createdAt ?? null,
            updated_at: transaction.updatedAt ?? null,
          })),
          p_recurrences: recurrences.map((recurrence) => ({
            id: recurrence.id,
            type: recurrence.type,
            description: recurrence.description,
            expected_amount_minor: recurrence.expectedAmountMinor,
            currency: recurrence.currency,
            frequency: recurrence.frequency,
            start_date: recurrence.startDate,
            anchor_date: recurrence.anchorDate,
            twice_monthly_days: recurrence.twiceMonthlyDays ?? null,
            end_date: recurrence.endDate ?? null,
            status: recurrence.status,
            note: recurrence.note ?? null,
            version: recurrence.version,
            created_at: recurrence.createdAt ?? null,
            updated_at: recurrence.updatedAt ?? null,
          })),
          p_adjustments: adjustments.map((adjustment) => ({
            id: adjustment.id,
            transaction_id: adjustment.transactionId,
            action: adjustment.action,
            prior_version: adjustment.priorVersion,
            actor_uid: adjustment.actorUid,
            created_at: adjustment.createdAt,
            reason: adjustment.reason ?? null,
            before_confirmed_amount_minor: adjustment.before.confirmedAmountMinor,
            before_effective_date: adjustment.before.effectiveDate,
            after_confirmed_amount_minor: adjustment.after?.confirmedAmountMinor ?? null,
            after_effective_date: adjustment.after?.effectiveDate ?? null,
          })),
          p_format_version: input.formatVersion,
          p_request_id: requestId,
          p_audit_id: crypto.randomUUID(),
        }),
        requestId,
        origin,
        accountImportResultSchema,
      );
    }

    if (request.method === "POST" && path === "/account/deletion") {
      const input = accountDeletionRequestSchema.safeParse(await requestBody(request));
      if (!input.success) {
        throw new ApiFault(
          400,
          "invalid_deletion_confirmation",
          "Confirm account deletion by sending the required confirmation.",
        );
      }

      const { data: claimsData, error: claimsError } = await client.auth.getClaims(accessToken);
      if (claimsError) {
        throw new Error("Could not verify the account deletion authentication timestamp.");
      }
      const authenticationMethods = claimsData?.claims.amr;
      const authTime = Array.isArray(authenticationMethods)
        ? authenticationMethods.reduce<number | undefined>((latest, method) => {
            if (
              typeof method !== "object" ||
              method === null ||
              !("timestamp" in method) ||
              typeof method.timestamp !== "number"
            ) {
              return latest;
            }
            return latest === undefined ? method.timestamp : Math.max(latest, method.timestamp);
          }, undefined)
        : undefined;
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (
        typeof authTime !== "number" ||
        authTime > nowSeconds + 60 ||
        nowSeconds - authTime > 5 * 60
      ) {
        throw new ApiFault(
          403,
          "recent_authentication_required",
          "Reauthenticate within the last five minutes before deleting your account.",
        );
      }

      return await executeMutation(
        client.rpc("request_account_deletion", {
          p_request_id: requestId,
          p_audit_id: crypto.randomUUID(),
        }),
        requestId,
        origin,
        accountDeletionResponseSchema,
      );
    }

    if (request.method === "GET" && path === "/wallet") {
      const { data, error, status } = await client.from("wallets").select("*").maybeSingle();
      if (error) {
        throw supabaseFailure(error, "Could not load wallet", status);
      }
      if (!data) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      return jsonResponse(walletSchema.parse(mapWallet(data)), 200, requestId, origin);
    }

    if (request.method === "GET" && path === "/financial-overview") {
      const { data, error, status } = await client.rpc("financial_overview_data");
      if (error) {
        throw supabaseFailure(error, "Could not load financial overview", status);
      }

      const snapshot = objectRecord(data, "financial overview");
      if (snapshot.wallet === null) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      const wallet = mapWalletValue(snapshot.wallet);
      const transactionCount = snapshot.transactionCount;
      const recurrenceCount = snapshot.recurrenceCount;
      if (
        typeof transactionCount !== "number" ||
        !Number.isSafeInteger(transactionCount) ||
        typeof recurrenceCount !== "number" ||
        !Number.isSafeInteger(recurrenceCount) ||
        !Array.isArray(snapshot.transactions) ||
        !Array.isArray(snapshot.recurrences)
      ) {
        throw new Error("Supabase returned an invalid financial overview snapshot.");
      }
      if (transactionCount > maxAccountHistory) {
        throw new ApiFault(
          413,
          "account_history_limit_exceeded",
          "The account exceeds the current overview history limit.",
        );
      }
      if (recurrenceCount > maxAccountHistory) {
        throw new ApiFault(
          413,
          "recurrence_limit_exceeded",
          "The account exceeds the current recurrence history limit.",
        );
      }

      const transactions = snapshot.transactions.map(mapTransactionValue);
      const recurrences = snapshot.recurrences.map(mapRecurrenceValue);
      const financialTransactions: FinancialTransaction[] = transactions.map((value) => ({
        id: value.id,
        currency: wallet.currency,
        direction: value.type === "income" ? "INCOME" : "EXPENSE",
        expectedAmountMinor: value.expectedAmountMinor,
        dueDate: value.dueDate,
        status: value.status,
        ...(value.confirmedAmountMinor === undefined
          ? {}
          : { confirmedAmountMinor: value.confirmedAmountMinor }),
        ...(value.effectiveDate === undefined ? {} : { effectiveDate: value.effectiveDate }),
        ...(value.sameDaySnapshotAcknowledgedAt === undefined
          ? {}
          : { sameDaySnapshotAcknowledged: true }),
        ...(value.reversedByAdjustmentId === undefined
          ? {}
          : { reversedByAdjustmentId: value.reversedByAdjustmentId }),
        version: value.version,
      }));
      const currentBalanceMinor = calculateCurrentBalance({
        wallet,
        transactions: financialTransactions,
      });
      const today = civilDateAt(new Date(), wallet.timeZone);
      const pendingIncomeDates = transactions
        .filter(
          (value) => value.type === "income" && value.status === "PENDING" && value.dueDate > today,
        )
        .map((value) => value.dueDate);
      const materializedOccurrences = new Set(
        transactions.flatMap((value) =>
          value.occurrenceId === undefined ? [] : [value.occurrenceId],
        ),
      );
      const recurringIncomeDates: string[] = [];
      const incomeHorizon = addCivilDays(today, 62);
      for (const recurrence of recurrences) {
        if (recurrence.status !== "ACTIVE" || recurrence.type !== "income") continue;
        const occurrences = recurrenceOccurrencesBetween({
          seriesId: recurrence.id,
          frequency: recurrence.frequency,
          anchorDate: recurrence.anchorDate,
          ...(recurrence.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
          fromDate: addCivilDays(today, 1),
          toDate: incomeHorizon,
          ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
        });
        for (const occurrence of occurrences) {
          if (!materializedOccurrences.has(occurrence.occurrenceId)) {
            recurringIncomeDates.push(occurrence.date);
          }
        }
      }

      const search = new URL(request.url).searchParams;
      const targetDateValues = search.getAll("targetDate");
      const requestedTargetDate = targetDateValues[0];
      if (
        targetDateValues.length > 1 ||
        (requestedTargetDate !== undefined &&
          !civilDateSchema.safeParse(requestedTargetDate).success)
      ) {
        throw new ApiFault(
          400,
          "invalid_target_date",
          "targetDate must be a valid YYYY-MM-DD civil date.",
        );
      }
      const automaticTargetDate = [...pendingIncomeDates, ...recurringIncomeDates].sort()[0];
      const targetDate = requestedTargetDate ?? automaticTargetDate;
      if (targetDate !== undefined && targetDate < today) {
        throw new ApiFault(
          400,
          "invalid_target_date",
          "targetDate may not be before account-local today.",
        );
      }
      if (targetDate !== undefined && targetDate > addCivilDays(today, maxOccurrenceRangeDays)) {
        throw new ApiFault(
          400,
          "invalid_target_date",
          "targetDate may not be more than 3,660 days ahead.",
        );
      }

      const reserve =
        snapshot.reserve === null
          ? reserveSchema.parse({ amountMinor: 0, version: 1 })
          : mapReserveValue(snapshot.reserve);
      const budgetTargetDate = targetDate ?? today;
      let expectedIncomeTotal = 0n;
      for (const transaction of transactions) {
        if (
          transaction.type === "income" &&
          transaction.status === "PENDING" &&
          transaction.dueDate > today &&
          transaction.dueDate <= budgetTargetDate
        ) {
          expectedIncomeTotal += BigInt(transaction.expectedAmountMinor);
        }
      }
      let generatedIncomeCount = 0;
      if (budgetTargetDate > today) {
        for (const recurrence of recurrences) {
          if (recurrence.status !== "ACTIVE" || recurrence.type !== "income") continue;
          const occurrences = recurrenceOccurrencesBetween({
            seriesId: recurrence.id,
            frequency: recurrence.frequency,
            anchorDate: recurrence.anchorDate,
            ...(recurrence.twiceMonthlyDays === undefined
              ? {}
              : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
            fromDate: addCivilDays(today, 1),
            toDate: budgetTargetDate,
            ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
          });
          for (const occurrence of occurrences) {
            if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
            generatedIncomeCount += 1;
            if (generatedIncomeCount > maxAccountHistory) {
              throw new ApiFault(
                413,
                "recurrence_occurrence_limit_exceeded",
                "The selected target contains too many unmaterialized recurring incomes.",
              );
            }
            expectedIncomeTotal += BigInt(recurrence.expectedAmountMinor);
          }
        }
      }
      const expectedIncomeMinor = toSafeMinorUnits(expectedIncomeTotal, "expectedIncomeMinor");
      const expenses = transactions
        .filter((value) => value.type === "expense")
        .map((value) => {
          if (value.status === "CONFIRMED") {
            if (value.confirmedAmountMinor === undefined) {
              throw new ApiFault(
                500,
                "invalid_transaction_record",
                "A confirmed transaction is missing its actual amount.",
              );
            }
            return {
              amountMinor: value.confirmedAmountMinor,
              dueDate: value.dueDate,
              status: value.status,
            };
          }
          return {
            amountMinor: value.expectedAmountMinor,
            dueDate: value.dueDate,
            status: value.status,
          };
        });
      let generatedExpenseCount = 0;
      for (const recurrence of recurrences) {
        if (recurrence.type !== "expense") continue;
        const recurrenceTargetDate =
          recurrence.status === "CANCELED" && budgetTargetDate > today ? today : budgetTargetDate;
        if (recurrence.startDate > recurrenceTargetDate) continue;
        const occurrences = recurrenceOccurrencesBetween({
          seriesId: recurrence.id,
          frequency: recurrence.frequency,
          anchorDate: recurrence.anchorDate,
          ...(recurrence.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
          fromDate: recurrence.startDate,
          toDate: recurrenceTargetDate,
          ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
        });
        for (const occurrence of occurrences) {
          if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
          generatedExpenseCount += 1;
          if (generatedExpenseCount > maxAccountHistory) {
            throw new ApiFault(
              413,
              "recurrence_occurrence_limit_exceeded",
              "The selected target contains too many unmaterialized recurring expenses.",
            );
          }
          expenses.push({
            amountMinor: recurrence.expectedAmountMinor,
            dueDate: occurrence.date,
            status: "PENDING",
          });
        }
      }

      const budget = calculateDailyBudget({
        currency: wallet.currency,
        currentBalanceMinor,
        reserveMinor: reserve.amountMinor,
        today,
        targetDate: budgetTargetDate,
        expenses,
      });
      return jsonResponse(
        financialOverviewSchema.parse({
          status: targetDate === undefined ? "NEEDS_TARGET" : "READY",
          currency: wallet.currency,
          accountLocalToday: today,
          currentBalanceMinor,
          reserveMinor: reserve.amountMinor,
          targetDate: targetDate ?? null,
          expectedIncomeMinor,
          commitmentsMinor: budget.commitmentsMinor,
          freeBalanceMinor: budget.freeBalanceMinor,
          deficitMinor: budget.deficitMinor,
          eligibleSpendingDays: budget.eligibleSpendingDays,
          dailyBudgetMinor: targetDate === undefined ? null : budget.dailyBudgetMinor,
          remainderMinor: targetDate === undefined ? null : budget.remainderMinor,
        }),
        200,
        requestId,
        origin,
      );
    }

    if (request.method === "GET" && path === "/reserve") {
      const { data, error, status } = await client.from("reserves").select("*").maybeSingle();
      if (error) {
        throw supabaseFailure(error, "Could not load reserve", status);
      }
      if (!data) {
        return errorResponse(
          {
            status: 404,
            code: "reserve_not_found",
            message: "No reserve is available for this account.",
          },
          requestId,
          origin,
        );
      }
      return jsonResponse(reserveSchema.parse(mapReserve(data)), 200, requestId, origin);
    }

    if (request.method === "GET" && path === "/transactions") {
      const {
        data: wallet,
        error: walletError,
        status: walletStatus,
      } = await client.from("wallets").select("*").maybeSingle();
      if (walletError) {
        throw supabaseFailure(walletError, "Could not load wallet", walletStatus);
      }
      if (!wallet) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      const accountWallet = walletSchema.parse(mapWallet(wallet));
      const today = civilDateAt(new Date(), accountWallet.timeZone);
      const search = new URL(request.url).searchParams;
      const statusValues = search.getAll("status");
      const parsedStatus =
        statusValues.length === 0
          ? { success: true as const, data: undefined }
          : statusValues.length === 1
            ? transactionStatusFilterSchema.safeParse(statusValues[0])
            : { success: false as const };
      if (!parsedStatus.success) {
        throw new ApiFault(
          400,
          "invalid_status",
          "status must be PENDING, CONFIRMED, CANCELED, or OVERDUE.",
        );
      }
      const fromValues = search.getAll("from");
      const toValues = search.getAll("to");
      const from = fromValues.length === 1 ? fromValues[0] : undefined;
      const to = toValues.length === 1 ? toValues[0] : undefined;
      if (
        fromValues.length > 1 ||
        toValues.length > 1 ||
        (from !== undefined && !civilDateSchema.safeParse(from).success) ||
        (to !== undefined && !civilDateSchema.safeParse(to).success) ||
        (from !== undefined && to !== undefined && from > to)
      ) {
        throw new ApiFault(
          400,
          "invalid_date_range",
          "from and to must be valid ordered civil dates.",
        );
      }

      const { data, error, count, status } = await client
        .from("transactions")
        .select("*", { count: "exact" })
        .limit(400);
      if (error) {
        throw supabaseFailure(error, "Could not load transactions", status);
      }
      if ((count ?? 0) > 400) {
        throw new ApiFault(
          413,
          "account_history_limit_exceeded",
          "The account exceeds the current transaction history response limit.",
        );
      }

      const views = (data ?? [])
        .map((row) => mapTransactionView(row, accountWallet.timeZone, today))
        .filter((item) => {
          const date = item.effectiveDate ?? item.dueDate;
          if (from !== undefined && date < from) return false;
          if (to !== undefined && date > to) return false;
          if (parsedStatus.data === "OVERDUE") return item.displayStatus === "OVERDUE";
          if (parsedStatus.data !== undefined) return item.status === parsedStatus.data;
          return true;
        })
        .sort((left, right) => {
          const leftDate = left.effectiveDate ?? left.dueDate;
          const rightDate = right.effectiveDate ?? right.dueDate;
          return leftDate.localeCompare(rightDate) || left.id.localeCompare(right.id);
        });
      return jsonResponse(
        transactionListSchema.parse({ transactions: views, accountLocalToday: today }),
        200,
        requestId,
        origin,
      );
    }

    if (request.method === "GET" && path === "/recurrences") {
      const { data, error, count, status } = await client
        .from("recurrences")
        .select("*", { count: "exact" })
        .limit(maxAccountHistory + 1);
      if (error) {
        throw supabaseFailure(error, "Could not load recurrences", status);
      }
      if ((count ?? 0) > maxAccountHistory) {
        throw new ApiFault(
          413,
          "recurrence_limit_exceeded",
          "The account exceeds the current recurrence response limit.",
        );
      }
      return jsonResponse(
        recurrenceListSchema.parse((data ?? []).map(mapRecurrence)),
        200,
        requestId,
        origin,
      );
    }

    if (request.method === "POST" && path === "/recurrences") {
      const input = parseBody(createRecurrenceSchema, await requestBody(request));
      const { keyHash, requestHash } = await idempotencyHashes(
        "recurrence.create",
        input.idempotencyKey,
        input,
      );
      return await executeMutation(
        client.rpc("recurrence_create", {
          p_id: input.id,
          p_type: input.type,
          p_description: input.description,
          p_expected_amount_minor: input.expectedAmountMinor,
          p_currency: input.currency,
          p_frequency: input.frequency,
          p_start_date: input.startDate,
          p_anchor_date: input.anchorDate,
          p_twice_monthly_days: input.twiceMonthlyDays ? [...input.twiceMonthlyDays] : [],
          p_twice_monthly_days_provided: input.twiceMonthlyDays !== undefined,
          p_end_date: input.endDate ?? "0001-01-01",
          p_end_date_provided: input.endDate !== undefined,
          p_note: input.note ?? "",
          p_note_provided: input.note !== undefined,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
        }),
        requestId,
        origin,
        recurrenceSchema,
      );
    }

    const occurrencePath = path.match(/^\/recurrences\/([^/]+)\/occurrences$/);
    if (request.method === "GET" && occurrencePath) {
      let recurrenceId: string;
      try {
        recurrenceId = decodeURIComponent(occurrencePath[1]);
      } catch {
        throw new ApiFault(400, "invalid_recurrence_id", "The recurrence ID is invalid.");
      }
      const parsedId = entityIdSchema.safeParse(recurrenceId);
      if (!parsedId.success) {
        throw new ApiFault(400, "invalid_recurrence_id", "The recurrence ID is invalid.");
      }

      const search = new URL(request.url).searchParams;
      const fromValues = search.getAll("from");
      const toValues = search.getAll("to");
      const fromDate = fromValues[0];
      const toDate = toValues[0];
      const parsedFromDate = civilDateSchema.safeParse(fromDate);
      const parsedToDate = civilDateSchema.safeParse(toDate);
      if (
        fromValues.length !== 1 ||
        toValues.length !== 1 ||
        !parsedFromDate.success ||
        !parsedToDate.success ||
        daysBetweenCivilDates(parsedFromDate.data, parsedToDate.data) < 0 ||
        daysBetweenCivilDates(parsedFromDate.data, parsedToDate.data) > maxOccurrenceRangeDays
      ) {
        throw new ApiFault(
          400,
          "invalid_date_range",
          `The occurrence date range must be ordered and no longer than ${maxOccurrenceRangeDays} days.`,
        );
      }
      const from = parsedFromDate.data;
      const to = parsedToDate.data;

      const [recurrenceResult, walletResult, transactionResult] = await Promise.all([
        client.from("recurrences").select("*").eq("id", parsedId.data).maybeSingle(),
        client.from("wallets").select("*").maybeSingle(),
        client
          .from("transactions")
          .select("*", { count: "exact" })
          .eq("recurrence_id", parsedId.data)
          .limit(maxAccountHistory + 1),
      ]);
      if (recurrenceResult.error) {
        throw supabaseFailure(
          recurrenceResult.error,
          "Could not load recurrence",
          recurrenceResult.status,
        );
      }
      if (walletResult.error) {
        throw supabaseFailure(walletResult.error, "Could not load wallet", walletResult.status);
      }
      if (transactionResult.error) {
        throw supabaseFailure(
          transactionResult.error,
          "Could not load recurrence transactions",
          transactionResult.status,
        );
      }
      if (!recurrenceResult.data) {
        return errorResponse(
          {
            status: 404,
            code: "recurrence_not_found",
            message: "No recurrence is available for this account.",
          },
          requestId,
          origin,
        );
      }
      if (!walletResult.data) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      if ((transactionResult.count ?? 0) > maxAccountHistory) {
        throw new ApiFault(
          413,
          "account_history_limit_exceeded",
          "This recurrence exceeds the current occurrence response limit.",
        );
      }

      const recurrence = mapRecurrence(recurrenceResult.data);
      const wallet = walletSchema.parse(mapWallet(walletResult.data));
      const today = civilDateAt(new Date(), wallet.timeZone);
      const generatedEndDate =
        recurrence.status === "CANCELED" && today < to && today < (recurrence.endDate ?? to)
          ? today
          : to;
      const generated =
        from > generatedEndDate
          ? []
          : recurrenceOccurrencesBetween({
              seriesId: recurrence.id,
              frequency: recurrence.frequency,
              anchorDate: recurrence.anchorDate,
              ...(recurrence.twiceMonthlyDays === undefined
                ? {}
                : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
              fromDate: from,
              toDate: generatedEndDate,
              ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
            });
      const occurrenceMap = new Map(
        generated.map((occurrence) => [occurrence.occurrenceId, occurrence]),
      );
      const storedTransactions = (transactionResult.data ?? []).map(mapTransaction);
      for (const transaction of storedTransactions) {
        if (transaction.occurrenceId === undefined) continue;
        const occurrenceDate = transaction.occurrenceId.slice(-10);
        if (
          transaction.occurrenceId.startsWith(`${recurrence.id}:`) &&
          civilDateSchema.safeParse(occurrenceDate).success &&
          occurrenceDate >= from &&
          occurrenceDate <= to
        ) {
          occurrenceMap.set(transaction.occurrenceId, {
            occurrenceId: transaction.occurrenceId,
            date: occurrenceDate,
          });
        }
      }
      const transactionsByOccurrence = new Map(
        storedTransactions
          .filter(
            (transaction): transaction is typeof transaction & { occurrenceId: string } =>
              transaction.occurrenceId !== undefined,
          )
          .map((transaction) => [transaction.occurrenceId, transaction]),
      );
      const occurrences = [...occurrenceMap.values()]
        .sort((left, right) => left.date.localeCompare(right.date))
        .map((occurrence) => {
          const transaction = transactionsByOccurrence.get(occurrence.occurrenceId);
          return {
            occurrenceId: occurrence.occurrenceId,
            recurrenceId: recurrence.id,
            date: occurrence.date,
            type: recurrence.type,
            description: recurrence.description,
            expectedAmountMinor: recurrence.expectedAmountMinor,
            currency: recurrence.currency,
            ...(recurrence.note === undefined ? {} : { note: recurrence.note }),
            ...(transaction === undefined
              ? {}
              : {
                  transaction: transactionViewSchema.parse({
                    ...transaction,
                    accountLocalToday: today,
                    displayStatus: deriveDisplayStatus(
                      transaction.status,
                      transaction.dueDate,
                      today,
                    ),
                  }),
                }),
          };
        });
      if (occurrences.length > maxAccountHistory) {
        throw new ApiFault(
          413,
          "recurrence_occurrence_limit_exceeded",
          "The selected range exceeds the current occurrence response limit.",
        );
      }
      return jsonResponse(
        recurrenceOccurrenceListSchema.parse({ occurrences }),
        200,
        requestId,
        origin,
      );
    }

    const recurrenceMutationPath = path.match(/^\/recurrences\/([^/]+)$/);
    if (request.method === "PATCH" && recurrenceMutationPath) {
      let recurrenceId: string;
      try {
        recurrenceId = decodeURIComponent(recurrenceMutationPath[1]);
      } catch {
        throw new ApiFault(400, "invalid_recurrence_id", "The recurrence ID is invalid.");
      }
      const parsedId = entityIdSchema.safeParse(recurrenceId);
      if (!parsedId.success) {
        throw new ApiFault(400, "invalid_recurrence_id", "The recurrence ID is invalid.");
      }

      const input = parseBody(updateRecurrenceSchema, await requestBody(request));
      const [recurrenceResult, walletResult, transactionsResult] = await Promise.all([
        client.from("recurrences").select("*").eq("id", parsedId.data).maybeSingle(),
        client.from("wallets").select("*").maybeSingle(),
        client
          .from("transactions")
          .select("*", { count: "exact" })
          .eq("recurrence_id", parsedId.data)
          .limit(maxAccountHistory + 1),
      ]);
      if (recurrenceResult.error) {
        throw supabaseFailure(
          recurrenceResult.error,
          "Could not load recurrence",
          recurrenceResult.status,
        );
      }
      if (!recurrenceResult.data) {
        return errorResponse(
          {
            status: 404,
            code: "recurrence_not_found",
            message: "The recurrence was not found.",
          },
          requestId,
          origin,
        );
      }
      if (walletResult.error) {
        throw supabaseFailure(walletResult.error, "Could not load wallet", walletResult.status);
      }
      if (!walletResult.data) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      if (transactionsResult.error) {
        throw supabaseFailure(
          transactionsResult.error,
          "Could not load recurrence transactions",
          transactionsResult.status,
        );
      }
      if ((transactionsResult.count ?? 0) > maxAccountHistory) {
        throw new ApiFault(
          413,
          "account_history_limit_exceeded",
          "This recurrence exceeds the current occurrence update limit.",
        );
      }

      const current = mapRecurrence(recurrenceResult.data);
      const wallet = walletSchema.parse(mapWallet(walletResult.data));
      const today = civilDateAt(new Date(), wallet.timeZone);
      if (input.anchorDate !== undefined && input.anchorDate <= today) {
        throw new ApiFault(
          400,
          "invalid_recurrence_anchor",
          "The next occurrence date must be after account-local today.",
        );
      }
      if (input.anchorDate !== undefined && input.anchorDate < current.startDate) {
        throw new ApiFault(
          400,
          "invalid_recurrence_anchor",
          "The next occurrence date must be on or after the series start date.",
        );
      }
      if (input.twiceMonthlyDays !== undefined && current.frequency !== "TWICE_MONTHLY") {
        throw new ApiFault(
          400,
          "invalid_recurrence_schedule",
          "Twice-monthly days can only be changed on twice-monthly recurrences.",
        );
      }
      const updated = recurrenceSchema.parse({
        ...current,
        ...(input.expectedAmountMinor === undefined
          ? {}
          : { expectedAmountMinor: input.expectedAmountMinor }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.anchorDate === undefined ? {} : { anchorDate: input.anchorDate }),
        ...(input.twiceMonthlyDays === undefined
          ? {}
          : { twiceMonthlyDays: input.twiceMonthlyDays }),
        ...(input.endDate === undefined || input.endDate === null
          ? {}
          : { endDate: input.endDate }),
        ...(input.status === undefined ? {} : { status: input.status }),
        ...(input.note === undefined || input.note === null ? {} : { note: input.note }),
        version: current.version,
        updatedAt: current.updatedAt,
      });
      if (input.endDate === null) delete updated.endDate;
      if (input.note === null) delete updated.note;
      if (
        input.anchorDate !== undefined &&
        updated.endDate !== undefined &&
        input.anchorDate > updated.endDate
      ) {
        throw new ApiFault(
          400,
          "invalid_recurrence_end_date",
          "The next occurrence date must be on or before the recurrence end date.",
        );
      }

      const storedOccurrences = (transactionsResult.data ?? [])
        .map((row) => mapTransaction(row))
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate));
      const futurePendingOccurrences = storedOccurrences.filter(
        (occurrence) => occurrence.status === "PENDING" && occurrence.dueDate > today,
      );
      const reservedOccurrenceIds = new Set(
        storedOccurrences
          .filter((occurrence) => occurrence.status !== "PENDING" || occurrence.dueDate <= today)
          .flatMap((occurrence) =>
            occurrence.occurrenceId === undefined ? [] : [occurrence.occurrenceId],
          ),
      );
      const remappedOccurrences = new Map<string, { dueDate: string; occurrenceId: string }>();
      const scheduleChanged =
        input.anchorDate !== undefined || input.twiceMonthlyDays !== undefined;
      if (scheduleChanged && updated.status === "ACTIVE" && futurePendingOccurrences.length > 0) {
        const latestPendingDate = futurePendingOccurrences.at(-1)?.dueDate;
        if (latestPendingDate === undefined) {
          throw new Error("A future pending occurrence was expected for this schedule update.");
        }
        const scheduleHorizon = addCivilDays(today, maxOccurrenceRangeDays);
        const anchorHorizon =
          updated.anchorDate > scheduleHorizon
            ? updated.anchorDate > addCivilDays("9999-12-31", -maxOccurrenceRangeDays)
              ? "9999-12-31"
              : addCivilDays(updated.anchorDate, maxOccurrenceRangeDays)
            : scheduleHorizon;
        const toDate = [anchorHorizon, latestPendingDate].sort().at(-1);
        if (toDate === undefined) {
          throw new Error("Unable to determine the recurrence schedule horizon.");
        }
        const newOccurrences = recurrenceOccurrencesBetween({
          seriesId: updated.id,
          frequency: updated.frequency,
          anchorDate: updated.anchorDate,
          ...(updated.twiceMonthlyDays === undefined
            ? {}
            : { twiceMonthlyDays: updated.twiceMonthlyDays }),
          fromDate: addCivilDays(today, 1),
          toDate,
          ...(updated.endDate === undefined ? {} : { endDate: updated.endDate }),
        });
        let occurrenceIndex = 0;
        for (const occurrence of futurePendingOccurrences) {
          while (occurrenceIndex < newOccurrences.length) {
            const candidate = newOccurrences[occurrenceIndex];
            if (candidate !== undefined && !reservedOccurrenceIds.has(candidate.occurrenceId)) {
              break;
            }
            occurrenceIndex += 1;
          }
          const nextOccurrence = newOccurrences[occurrenceIndex];
          if (nextOccurrence === undefined) break;
          remappedOccurrences.set(occurrence.id, {
            dueDate: nextOccurrence.date,
            occurrenceId: nextOccurrence.occurrenceId,
          });
          reservedOccurrenceIds.add(nextOccurrence.occurrenceId);
          occurrenceIndex += 1;
        }
      }

      const occurrenceUpdates = futurePendingOccurrences.flatMap((occurrence) => {
        const remapped = remappedOccurrences.get(occurrence.id);
        const shouldCancel =
          updated.status === "CANCELED" ||
          (updated.endDate !== undefined && occurrence.dueDate > updated.endDate) ||
          (scheduleChanged && remapped === undefined);
        const shouldUpdateDetails =
          input.description !== undefined ||
          input.expectedAmountMinor !== undefined ||
          input.note !== undefined;
        if (!shouldCancel && !shouldUpdateDetails && !scheduleChanged) return [];
        if (occurrence.occurrenceId === undefined) {
          throw new Error("A recurrence transaction is missing its occurrence identity.");
        }
        return [
          shouldCancel
            ? { id: occurrence.id, expectedVersion: occurrence.version, cancel: true }
            : {
                id: occurrence.id,
                expectedVersion: occurrence.version,
                cancel: false,
                dueDate: remapped?.dueDate ?? occurrence.dueDate,
                occurrenceId: remapped?.occurrenceId ?? occurrence.occurrenceId,
              },
        ];
      });
      const { idempotencyKey, expectedVersion, ...payload } = input;
      const { keyHash, requestHash } = await idempotencyHashes(
        "recurrence.update",
        idempotencyKey,
        { id: parsedId.data, ...input },
      );
      return await executeMutation(
        client.rpc("recurrence_update", {
          p_id: parsedId.data,
          p_expected_version: expectedVersion,
          p_payload: payload,
          p_expected_transactions: storedOccurrences.map(({ id, version }) => ({ id, version })),
          p_occurrence_updates: occurrenceUpdates,
          p_today: today,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
          p_request_id: requestId,
          p_audit_id: crypto.randomUUID(),
        }),
        requestId,
        origin,
        recurrenceSchema,
      );
    }

    if (request.method === "POST" && path === "/transactions") {
      const input = parseBody(createTransactionSchema, await requestBody(request));
      const { keyHash, requestHash } = await idempotencyHashes(
        "transaction.create",
        input.idempotencyKey,
        input,
      );
      return await executeMutation(
        client.rpc("transaction_create", {
          p_id: input.id,
          p_type: input.type,
          p_description: input.description,
          p_expected_amount_minor: input.expectedAmountMinor,
          p_currency: input.currency,
          p_due_date: input.dueDate,
          p_status: input.status,
          p_confirmed_amount_minor: input.confirmedAmountMinor ?? 0,
          p_effective_date: input.effectiveDate ?? "0001-01-01",
          p_confirmed_fields_provided:
            input.confirmedAmountMinor !== undefined && input.effectiveDate !== undefined,
          p_same_day_snapshot_acknowledged: input.sameDaySnapshotAcknowledged ?? false,
          p_recurrence_id: input.recurrenceId ?? "",
          p_occurrence_id: input.occurrenceId ?? "",
          p_recurrence_provided: input.recurrenceId !== undefined,
          p_note: input.note ?? "",
          p_note_provided: input.note !== undefined,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
        }),
        requestId,
        origin,
        transactionViewSchema,
      );
    }

    const transactionMutationPath = path.match(
      /^\/transactions\/([^/]+)\/(confirm|reschedule|cancel|corrections|reversals)$/,
    );
    if (request.method === "PATCH" && /^\/transactions\/[^/]+$/.test(path)) {
      const transactionId = decodeURIComponent(path.slice("/transactions/".length));
      const parsedId = entityIdSchema.safeParse(transactionId);
      if (!parsedId.success) {
        throw new ApiFault(400, "invalid_transaction_id", "A valid transaction ID is required.");
      }
      const input = parseBody(updateTransactionSchema, await requestBody(request));
      return await executeTransactionMutation(
        client,
        "transaction.update",
        parsedId.data,
        input.idempotencyKey,
        input,
        requestId,
        origin,
      );
    }

    if (request.method === "POST" && transactionMutationPath) {
      let transactionId: string;
      try {
        transactionId = decodeURIComponent(transactionMutationPath[1]);
      } catch {
        throw new ApiFault(400, "invalid_transaction_id", "A valid transaction ID is required.");
      }
      const parsedId = entityIdSchema.safeParse(transactionId);
      if (!parsedId.success) {
        throw new ApiFault(400, "invalid_transaction_id", "A valid transaction ID is required.");
      }
      const operation = transactionMutationPath[2];
      if (operation === "confirm") {
        const input = parseBody(confirmTransactionSchema, await requestBody(request));
        return await executeTransactionMutation(
          client,
          "transaction.confirm",
          parsedId.data,
          input.idempotencyKey,
          input,
          requestId,
          origin,
        );
      }
      if (operation === "reschedule") {
        const input = parseBody(rescheduleTransactionSchema, await requestBody(request));
        return await executeTransactionMutation(
          client,
          "transaction.reschedule",
          parsedId.data,
          input.idempotencyKey,
          input,
          requestId,
          origin,
        );
      }
      if (operation === "corrections") {
        const input = parseBody(correctTransactionSchema, await requestBody(request));
        return await executeTransactionMutation(
          client,
          "transaction.correct",
          parsedId.data,
          input.idempotencyKey,
          input,
          requestId,
          origin,
        );
      }
      if (operation === "reversals") {
        const input = parseBody(reverseTransactionSchema, await requestBody(request));
        return await executeTransactionMutation(
          client,
          "transaction.reverse",
          parsedId.data,
          input.idempotencyKey,
          input,
          requestId,
          origin,
        );
      }
      const input = parseBody(cancelTransactionSchema, await requestBody(request));
      return await executeTransactionMutation(
        client,
        "transaction.cancel",
        parsedId.data,
        input.idempotencyKey,
        input,
        requestId,
        origin,
      );
    }

    const transactionPath = path.match(/^\/transactions\/([^/]+)$/);
    if (request.method === "GET" && transactionPath) {
      let transactionId: string;
      try {
        transactionId = decodeURIComponent(transactionPath[1]);
      } catch {
        throw new ApiFault(400, "invalid_transaction_id", "A valid transaction ID is required.");
      }
      const parsedTransactionId = entityIdSchema.safeParse(transactionId);
      if (!parsedTransactionId.success) {
        throw new ApiFault(400, "invalid_transaction_id", "A valid transaction ID is required.");
      }
      transactionId = parsedTransactionId.data;
      const {
        data: wallet,
        error: walletError,
        status: walletStatus,
      } = await client.from("wallets").select("*").maybeSingle();
      if (walletError) {
        throw supabaseFailure(walletError, "Could not load wallet", walletStatus);
      }
      if (!wallet) {
        return errorResponse(
          {
            status: 404,
            code: "wallet_not_found",
            message: "No wallet is available for this account.",
          },
          requestId,
          origin,
        );
      }
      const accountWallet = walletSchema.parse(mapWallet(wallet));
      const { data, error, status } = await client
        .from("transactions")
        .select("*")
        .eq("id", transactionId)
        .maybeSingle();
      if (error) {
        throw supabaseFailure(error, "Could not load transaction", status);
      }
      if (!data) {
        return errorResponse(
          { status: 404, code: "transaction_not_found", message: "The transaction was not found." },
          requestId,
          origin,
        );
      }
      const today = civilDateAt(new Date(), accountWallet.timeZone);
      return jsonResponse(
        mapTransactionView(data, accountWallet.timeZone, today),
        200,
        requestId,
        origin,
      );
    }

    if (request.method === "POST" && path === "/wallet") {
      const input = parseBody(createWalletSchema, await requestBody(request));
      const snapshotInstant = new Date(input.snapshotAtUtc);
      const walletId = crypto.randomUUID();
      const { keyHash, requestHash } = await idempotencyHashes(
        "wallet.create",
        input.idempotencyKey,
        input,
      );
      return await executeMutation(
        client.rpc("wallet_create", {
          p_id: walletId,
          p_name: input.name,
          p_currency: input.currency,
          p_opening_balance_minor: input.openingBalanceMinor,
          p_snapshot_at_utc: input.snapshotAtUtc,
          p_snapshot_local_date: civilDateAt(snapshotInstant, input.timeZone),
          p_snapshot_local_date_time: civilDateTimeAt(snapshotInstant, input.timeZone),
          p_snapshot_time_zone: input.timeZone,
          p_time_zone: input.timeZone,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
        }),
        requestId,
        origin,
        createWalletResponseSchema,
      );
    }

    if (request.method === "PATCH" && path === "/wallet") {
      const input = parseBody(updateWalletSchema, await requestBody(request));
      const { keyHash, requestHash } = await idempotencyHashes(
        "wallet.update",
        input.idempotencyKey,
        input,
      );
      return await executeMutation(
        client.rpc("wallet_update", {
          p_expected_version: input.expectedVersion,
          p_name: input.name ?? "",
          p_time_zone: input.timeZone ?? "",
          p_name_provided: input.name !== undefined,
          p_time_zone_provided: input.timeZone !== undefined,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
        }),
        requestId,
        origin,
        walletSchema,
      );
    }

    if (request.method === "PATCH" && path === "/reserve") {
      const input = parseBody(updateReserveSchema, await requestBody(request));
      const { keyHash, requestHash } = await idempotencyHashes(
        "reserve.update",
        input.idempotencyKey,
        input,
      );
      return await executeMutation(
        client.rpc("reserve_update", {
          p_expected_version: input.expectedVersion,
          p_amount_minor: input.amountMinor,
          p_label: input.label ?? "",
          p_label_provided: input.label !== undefined,
          p_key_hash: keyHash,
          p_request_hash: requestHash,
        }),
        requestId,
        origin,
        reserveSchema,
      );
    }

    return errorResponse(
      { status: 404, code: "not_found", message: "The requested resource was not found." },
      requestId,
      origin,
    );
  } catch (error) {
    if (error instanceof ApiFault) {
      return errorResponse(error, requestId, origin);
    }

    const dependencyFault = transientDependencyFault(error);
    if (dependencyFault) {
      return errorResponse(dependencyFault, requestId, origin);
    }

    console.error("Supabase API request failed", {
      requestId,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return errorResponse(
      { status: 500, code: "internal_error", message: "The request could not be completed." },
      requestId,
      origin,
    );
  }
}

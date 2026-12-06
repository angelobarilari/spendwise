import { createClient } from "@supabase/supabase-js";
import {
  processDeletionBatch,
  type DeletionJob,
  type DeletionWorkerOperations,
} from "./processor.ts";

function requiredEnvironmentVariable(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} must be configured for the deletion worker.`);
  }
  return value;
}

const supabaseUrl = requiredEnvironmentVariable("SUPABASE_URL");
const serviceRoleKey = requiredEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY");
const workerSecret = requiredEnvironmentVariable("DELETION_WORKER_SECRET");
const localFailureInjectionAccountId =
  supabaseUrl === "http://kong:8000"
    ? Deno.env.get("DELETION_WORKER_TEST_FAIL_AUTH_DELETE_ACCOUNT_ID")
    : undefined;
const client = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
});

function secretsMatch(received: string, expected: string): boolean {
  let difference = received.length ^ expected.length;
  const length = Math.max(received.length, expected.length);
  for (let index = 0; index < length; index += 1) {
    difference |=
      (index < received.length ? received.charCodeAt(index) : 0) ^
      (index < expected.length ? expected.charCodeAt(index) : 0);
  }
  return difference === 0;
}

const operations: DeletionWorkerOperations = {
  async claimJobs(batchSize) {
    const { data, error } = await client.rpc("claim_account_deletion_jobs", {
      p_batch_size: batchSize,
    });
    return { data: data as DeletionJob[] | null, error };
  },
  async prepareDeletion(accountId) {
    const { data, error } = await client.rpc("prepare_account_deletion", {
      p_account_id: accountId,
    });
    return { data, error };
  },
  async deleteAuthUser(accountId) {
    if (accountId === localFailureInjectionAccountId) {
      return { error: { code: "auth_unavailable", status: 503 } };
    }
    const { error } = await client.auth.admin.deleteUser(accountId);
    return { error };
  },
  async completeDeletion(accountId) {
    const { data, error } = await client.rpc("complete_account_deletion", {
      p_account_id: accountId,
    });
    return { data, error };
  },
  async retryDeletion(accountId, errorCode, retryAfterSeconds) {
    const { error } = await client.rpc("retry_account_deletion", {
      p_account_id: accountId,
      p_error_code: errorCode,
      p_retry_after_seconds: retryAfterSeconds,
    });
    return { error };
  },
};

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }

  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match || !secretsMatch(match[1], workerSecret)) {
    return Response.json({ code: "unauthenticated" }, { status: 401 });
  }

  try {
    const result = await processDeletionBatch(operations);
    return Response.json(result);
  } catch (error) {
    console.error("Account deletion batch failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ code: "worker_failed" }, { status: 500 });
  }
});

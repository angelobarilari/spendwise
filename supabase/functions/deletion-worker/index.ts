import { createClient } from "@supabase/supabase-js";

type DeletionJob = {
  account_id: string;
  attempts: number;
};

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

function retryDelaySeconds(attempts: number): number {
  return Math.min(60 * 2 ** Math.min(attempts, 10), 24 * 60 * 60);
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    if (typeof code === "string" && /^[A-Za-z0-9_.-]{1,80}$/.test(code)) return code;
  }
  if (error instanceof Error && /^[A-Za-z0-9_.-]{1,80}$/.test(error.name)) return error.name;
  return "UnknownError";
}

function isMissingAuthUser(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "user_not_found") return true;
  return "status" in error && error.status === 404;
}

async function processBatch(): Promise<{ processed: number; retried: number }> {
  const { data, error } = await client.rpc("claim_account_deletion_jobs", {
    p_batch_size: 5,
  });
  if (error) {
    throw new Error(`Could not claim account deletion jobs (${error.code}).`);
  }

  const jobs = (data ?? []) as DeletionJob[];
  let processed = 0;
  let retried = 0;
  for (const job of jobs) {
    try {
      const { data: prepared, error: prepareError } = await client.rpc("prepare_account_deletion", {
        p_account_id: job.account_id,
      });
      if (prepareError) {
        throw new Error(`Could not prepare account deletion (${prepareError.code}).`);
      }
      if (!prepared) {
        throw new Error("The claimed deletion job is no longer processing.");
      }

      const { error: deleteError } = await client.auth.admin.deleteUser(job.account_id);
      if (deleteError && !isMissingAuthUser(deleteError)) {
        throw deleteError;
      }

      const { data: completed, error: completeError } = await client.rpc(
        "complete_account_deletion",
        { p_account_id: job.account_id },
      );
      if (completeError) {
        throw new Error(`Could not complete account deletion (${completeError.code}).`);
      }
      if (!completed) {
        throw new Error("The deletion job could not be marked complete.");
      }
      processed += 1;
    } catch (error) {
      const { error: retryError } = await client.rpc("retry_account_deletion", {
        p_account_id: job.account_id,
        p_error_code: errorCode(error),
        p_retry_after_seconds: retryDelaySeconds(job.attempts),
      });
      if (retryError) {
        throw new Error(
          `Account deletion failed and its retry could not be scheduled (${retryError.code}).`,
        );
      }
      console.error("Account deletion will be retried.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      retried += 1;
    }
  }

  return { processed, retried };
}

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
    const result = await processBatch();
    return Response.json(result);
  } catch (error) {
    console.error("Account deletion batch failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ code: "worker_failed" }, { status: 500 });
  }
});

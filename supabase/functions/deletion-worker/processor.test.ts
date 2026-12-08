import {
  processDeletionBatch,
  type DeletionWorkerOperations,
  type WorkerError,
} from "./processor.ts";

const job = { account_id: "00000000-0000-4000-8000-000000000001", attempts: 1 };

function assertEquals<T>(actual: T, expected: T): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}.`);
  }
}

function createOperations(
  overrides: Partial<DeletionWorkerOperations> = {},
): DeletionWorkerOperations {
  return {
    claimJobs: async () => ({ data: [], error: null }),
    prepareDeletion: async () => ({ data: true, error: null }),
    deleteAuthUser: async () => ({ error: null }),
    completeDeletion: async () => ({ data: true, error: null }),
    retryDeletion: async () => ({ error: null }),
    ...overrides,
  };
}

Deno.test("transient Auth deletion failure records a retry with bounded backoff", async () => {
  let retry: { accountId: string; errorCode: string; retryAfterSeconds: number } | undefined;
  const operations = createOperations({
    claimJobs: async () => ({ data: [job], error: null }),
    deleteAuthUser: async () => ({ error: { code: "auth_unavailable", status: 503 } }),
    retryDeletion: async (accountId, errorCode, retryAfterSeconds) => {
      retry = { accountId, errorCode, retryAfterSeconds };
      return { error: null };
    },
  });

  const result = await processDeletionBatch(operations);

  assertEquals(result, { processed: 0, retried: 1 });
  assertEquals(retry, {
    accountId: job.account_id,
    errorCode: "auth_unavailable",
    retryAfterSeconds: 120,
  });
});

Deno.test("missing Auth users complete deletion and do not schedule retries", async () => {
  let completionCount = 0;
  let retryCount = 0;
  const operations = createOperations({
    claimJobs: async () => ({ data: [job], error: null }),
    deleteAuthUser: async () => ({ error: { code: "user_not_found", status: 404 } }),
    completeDeletion: async () => {
      completionCount += 1;
      return { data: true, error: null };
    },
    retryDeletion: async () => {
      retryCount += 1;
      return { error: null };
    },
  });

  const result = await processDeletionBatch(operations);

  assertEquals(result, { processed: 1, retried: 0 });
  assertEquals(completionCount, 1);
  assertEquals(retryCount, 0);
});

Deno.test("an unschedulable retry surfaces a worker failure", async () => {
  const operations = createOperations({
    claimJobs: async () => ({ data: [job], error: null }),
    deleteAuthUser: async () => ({ error: { status: 503 } }),
    retryDeletion: async () => ({ error: { code: "database_unavailable" } satisfies WorkerError }),
  });

  let failure: unknown;
  try {
    await processDeletionBatch(operations);
  } catch (error) {
    failure = error;
  }

  if (!(failure instanceof Error)) {
    throw new Error("Expected the worker to surface a failure when retry scheduling fails.");
  }
  if (!failure.message.includes("database_unavailable")) {
    throw new Error("The retry scheduling error code should be included in the surfaced failure.");
  }
});

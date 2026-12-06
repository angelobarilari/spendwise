export type DeletionJob = {
  account_id: string;
  attempts: number;
};

export type WorkerError = {
  code?: unknown;
  name?: unknown;
  status?: unknown;
};

type OperationResult<T> = {
  data: T | null;
  error: WorkerError | null;
};

export interface DeletionWorkerOperations {
  claimJobs(batchSize: number): Promise<OperationResult<DeletionJob[]>>;
  prepareDeletion(accountId: string): Promise<OperationResult<boolean>>;
  deleteAuthUser(accountId: string): Promise<{ error: WorkerError | null }>;
  completeDeletion(accountId: string): Promise<OperationResult<boolean>>;
  retryDeletion(
    accountId: string,
    errorCode: string,
    retryAfterSeconds: number,
  ): Promise<{ error: WorkerError | null }>;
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

function retryDelaySeconds(attempts: number): number {
  return Math.min(60 * 2 ** Math.min(attempts, 10), 24 * 60 * 60);
}

export async function processDeletionBatch(
  operations: DeletionWorkerOperations,
): Promise<{ processed: number; retried: number }> {
  const { data, error } = await operations.claimJobs(5);
  if (error) {
    throw new Error(`Could not claim account deletion jobs (${errorCode(error)}).`);
  }

  const jobs = data ?? [];
  let processed = 0;
  let retried = 0;
  for (const job of jobs) {
    try {
      const { data: prepared, error: prepareError } = await operations.prepareDeletion(
        job.account_id,
      );
      if (prepareError) {
        throw new Error(`Could not prepare account deletion (${errorCode(prepareError)}).`);
      }
      if (!prepared) {
        throw new Error("The claimed deletion job is no longer processing.");
      }

      const { error: deleteError } = await operations.deleteAuthUser(job.account_id);
      if (deleteError && !isMissingAuthUser(deleteError)) {
        throw deleteError;
      }

      const { data: completed, error: completeError } = await operations.completeDeletion(
        job.account_id,
      );
      if (completeError) {
        throw new Error(`Could not complete account deletion (${errorCode(completeError)}).`);
      }
      if (!completed) {
        throw new Error("The deletion job could not be marked complete.");
      }
      processed += 1;
    } catch (error) {
      const { error: retryError } = await operations.retryDeletion(
        job.account_id,
        errorCode(error),
        retryDelaySeconds(job.attempts),
      );
      if (retryError) {
        throw new Error(
          `Account deletion failed and its retry could not be scheduled (${errorCode(retryError)}).`,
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

export type TransientDependencyFault = {
  status: 503;
  code: "service_unavailable";
  message: string;
  retryAfterSeconds: 30;
};

export function isTransientServiceError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const status = "status" in error ? error.status : undefined;
  const code = "code" in error ? error.code : undefined;
  const name = "name" in error ? error.name : undefined;
  const message = "message" in error ? error.message : undefined;

  if (typeof status === "number" && (status === 408 || status === 429 || status >= 500)) {
    return true;
  }

  if (typeof code === "string") {
    if (
      code.startsWith("08") ||
      ["53300", "57P01", "57P02", "57P03", "PGRST000", "PGRST001", "PGRST002", "PGRST003"].includes(
        code,
      )
    ) {
      return true;
    }
  }

  if (name === "AuthRetryableFetchError") {
    return true;
  }

  // PostgREST serializes a failed fetch as an error envelope, rather than a TypeError.
  if (
    code === "" &&
    typeof message === "string" &&
    /^TypeError:\s*(failed to fetch|fetch failed|networkerror|network request failed|error sending request)/i.test(
      message,
    )
  ) {
    return true;
  }

  return (
    name === "TypeError" &&
    typeof message === "string" &&
    /fetch|network|connection|timed?\s*out/i.test(message)
  );
}

export function transientDependencyFault(error: unknown): TransientDependencyFault | undefined {
  if (!isTransientServiceError(error)) {
    return undefined;
  }

  return {
    status: 503,
    code: "service_unavailable",
    message: "A temporary service problem is preventing this request.",
    retryAfterSeconds: 30,
  };
}

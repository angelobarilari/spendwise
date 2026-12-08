import { apiErrorResponse } from "./api-error-response.ts";
import { isTransientServiceError, transientDependencyFault } from "./dependency-errors.ts";

Deno.test("transient Supabase HTTP failures are recognized", () => {
  for (const status of [408, 429, 500, 502, 503, 504]) {
    if (!isTransientServiceError({ status })) {
      throw new Error(`Expected HTTP ${status} to be transient.`);
    }
  }
});

Deno.test("transient PostgreSQL and PostgREST failures are recognized", () => {
  for (const code of ["08006", "53300", "57P03", "PGRST000", "PGRST003"]) {
    if (!isTransientServiceError({ code })) {
      throw new Error(`Expected ${code} to be transient.`);
    }
  }
});

Deno.test("authentication and validation failures are not treated as outages", () => {
  for (const error of [
    { status: 400, code: "invalid_credentials" },
    { status: 401, code: "PGRST301" },
    { status: 403, code: "42501" },
    { status: 404, code: "PGRST116" },
  ]) {
    if (isTransientServiceError(error)) {
      throw new Error(`Expected ${JSON.stringify(error)} not to be transient.`);
    }
  }
});

Deno.test("fetch failures are recognized without classifying unrelated type errors", () => {
  if (!isTransientServiceError(new TypeError("Failed to fetch"))) {
    throw new Error("Expected a failed fetch to be transient.");
  }
  if (isTransientServiceError(new TypeError("Cannot read properties of undefined"))) {
    throw new Error("An unrelated type error must not be treated as an outage.");
  }
});

Deno.test(
  "serialized PostgREST network failures remain retryable without hiding unrelated errors",
  () => {
    for (const message of [
      "TypeError: Failed to fetch",
      "TypeError: fetch failed",
      "TypeError: error sending request for url",
    ]) {
      if (!isTransientServiceError({ code: "", message }))
        throw new Error("Expected a transport failure.");
    }
    for (const error of [
      { code: "", message: "TypeError: Cannot read properties of undefined" },
      { code: "22023", message: "TypeError: Failed to fetch" },
    ]) {
      if (isTransientServiceError(error)) throw new Error("Unrelated errors must remain failures.");
    }
  },
);

Deno.test("transient dependency failures serialize as safe retryable API errors", async () => {
  const requestId = "756b234e-4535-45a6-bc03-66906c51db42";
  const fault = transientDependencyFault(new TypeError("Failed to fetch"));
  if (!fault) {
    throw new Error("Expected a transient dependency fault.");
  }

  const response = apiErrorResponse(
    fault,
    requestId,
    new Headers({
      "content-type": "application/json; charset=utf-8",
      "x-request-id": requestId,
    }),
  );
  const body = await response.json();

  if (response.status !== 503 || response.headers.get("retry-after") !== "30") {
    throw new Error("Transient dependency responses must be retryable 503 errors.");
  }
  if (
    body.requestId !== requestId ||
    body.code !== "service_unavailable" ||
    body.message !== "A temporary service problem is preventing this request." ||
    "stack" in body
  ) {
    throw new Error("Transient dependency responses must use the safe API error envelope.");
  }
});

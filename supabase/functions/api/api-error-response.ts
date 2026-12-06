import { apiErrorSchema } from "@spendwise/contracts";

type ApiError = {
  status: number;
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  retryAfterSeconds?: number;
};

export function apiErrorResponse(fault: ApiError, requestId: string, headers: Headers): Response {
  const body = apiErrorSchema.parse({
    requestId,
    code: fault.code,
    message: fault.message,
    ...(fault.fieldErrors ? { fieldErrors: fault.fieldErrors } : {}),
  });
  const response = new Response(JSON.stringify(body), {
    status: fault.status,
    headers,
  });
  if (fault.retryAfterSeconds !== undefined) {
    response.headers.set("retry-after", String(fault.retryAfterSeconds));
  }
  return response;
}

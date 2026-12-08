import { apiErrorSchema } from "@spendwise/contracts";
import { getSupabaseClient } from "../../features/auth/supabase";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly requestId: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function resolveApiUrl(path: `/api/v1/${string}`, baseUrl = getDefaultApiBaseUrl()): string {
  if (!baseUrl) return path;

  const parsedBaseUrl = new URL(baseUrl);
  const isLocalHttp =
    parsedBaseUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(parsedBaseUrl.hostname);
  if (
    (parsedBaseUrl.protocol !== "https:" && !isLocalHttp) ||
    parsedBaseUrl.username ||
    parsedBaseUrl.password ||
    parsedBaseUrl.search ||
    parsedBaseUrl.hash
  ) {
    throw new Error(
      "VITE_API_BASE_URL must use HTTPS and cannot include credentials, a query, or a fragment.",
    );
  }

  return `${baseUrl.replace(/\/+$/u, "")}${path}`;
}

function getDefaultApiBaseUrl(): string {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;
  if (configuredBaseUrl) return configuredBaseUrl;

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  return supabaseUrl ? `${supabaseUrl.replace(/\/+$/u, "")}/functions/v1/api` : "";
}

export async function apiRequest<T>(
  path: `/api/v1/${string}`,
  options: RequestInit & { auth?: "none" | "required" } = {},
  parse: (value: unknown) => T,
): Promise<T> {
  const { auth = "none", ...requestOptions } = options;
  let authorization: string | undefined;
  if (auth === "required") {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error("Sign in is required for this request.");
    authorization = `Bearer ${data.session.access_token}`;
  }

  const response = await fetch(resolveApiUrl(path), {
    ...requestOptions,
    headers: {
      accept: "application/json",
      ...(requestOptions.body ? { "content-type": "application/json" } : {}),
      ...(authorization ? { authorization } : {}),
      ...requestOptions.headers,
    },
  });

  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = apiErrorSchema.parse(payload);
    if ((response.status === 401 || response.status === 410) && auth === "required") {
      const { error: signOutError } = await getSupabaseClient().auth.signOut();
      if (signOutError) {
        throw new Error(
          `The API rejected the session and it could not be cleared: ${signOutError.message}`,
        );
      }
    }
    throw new ApiRequestError(error.message, response.status, error.code, error.requestId);
  }
  return parse(payload);
}

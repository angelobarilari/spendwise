import { apiErrorSchema } from "@spendwise/contracts";
import { signOut } from "firebase/auth";
import { getFirebaseAuth } from "../../features/auth/firebase";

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

export async function apiRequest<T>(
  path: `/api/v1/${string}`,
  options: RequestInit & { auth?: "none" | "required" } = {},
  parse: (value: unknown) => T,
): Promise<T> {
  const { auth = "none", ...requestOptions } = options;
  let authorization: string | undefined;
  if (auth === "required") {
    const user = getFirebaseAuth().currentUser;
    if (!user) throw new Error("Sign in is required for this request.");
    authorization = `Bearer ${await user.getIdToken()}`;
  }

  const response = await fetch(path, {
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
      await signOut(getFirebaseAuth());
    }
    throw new ApiRequestError(error.message, response.status, error.code, error.requestId);
  }
  return parse(payload);
}

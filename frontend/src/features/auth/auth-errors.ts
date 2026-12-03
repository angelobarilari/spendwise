export class AuthFlowError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "AuthFlowError";
  }
}

export function getAuthErrorCode(error: unknown): string {
  if (error instanceof AuthFlowError) return error.code;
  if (typeof error === "object" && error !== null && "code" in error) {
    return typeof error.code === "string" ? error.code : "unknown";
  }
  return "unknown";
}

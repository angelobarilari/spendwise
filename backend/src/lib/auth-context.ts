import { HttpError } from "./http-error.js";

export function getUid(locals: Record<string, unknown>): string {
  const uid = locals.uid;
  if (typeof uid !== "string" || uid.length === 0) {
    throw new HttpError(401, "unauthenticated", "Authentication is required.");
  }
  return uid;
}

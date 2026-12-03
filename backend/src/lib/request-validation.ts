import { HttpError } from "./http-error.js";

export function parseBody<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  },
  body: unknown,
): T {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  const fieldErrors = parsed.error.issues.reduce<Record<string, string[]>>((errors, issue) => {
    const field = issue.path.map(String).join(".") || "_root";
    errors[field] = [...(errors[field] ?? []), issue.message];
    return errors;
  }, {});
  throw new HttpError(
    400,
    "invalid_request",
    "The request does not match the supported format.",
    fieldErrors,
  );
}

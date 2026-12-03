import {
  civilDateSchema,
  entityIdSchema,
  recurrenceSchema,
  type Recurrence,
} from "@spendwise/contracts";
import { HttpError } from "../../lib/http-error.js";

export const maxRecurrences = 400;
export const maxOccurrenceRangeDays = 3660;

export function getPathId(value: string | string[] | undefined): string {
  const parsedId = entityIdSchema.safeParse(value);
  if (!parsedId.success) {
    throw new HttpError(400, "invalid_recurrence_id", "A valid recurrence ID is required.");
  }
  return parsedId.data;
}

export function requireRecurrence(snapshot: FirebaseFirestore.DocumentSnapshot): Recurrence {
  if (!snapshot.exists) {
    throw new HttpError(404, "recurrence_not_found", "The recurrence was not found.");
  }
  return recurrenceSchema.parse(snapshot.data());
}

export function parseDateQuery(value: unknown, name: string): string {
  if (typeof value !== "string" || !civilDateSchema.safeParse(value).success) {
    throw new HttpError(400, "invalid_date_range", `${name} must be a YYYY-MM-DD civil date.`);
  }
  return value;
}

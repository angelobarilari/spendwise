import { Temporal } from "@js-temporal/polyfill";

const CIVIL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type CivilDate = string;
export type CivilDateTime = string;

export function civilDateAt(instant: Date, timeZone: string): CivilDate {
  if (!Number.isFinite(instant.getTime())) {
    throw new RangeError("instant must be a valid date");
  }
  if (timeZone.trim().length === 0) {
    throw new RangeError("timeZone must not be empty");
  }

  const civilDate = Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .toString();
  assertCivilDate(civilDate);
  return civilDate;
}

export function civilDateTimeAt(instant: Date, timeZone: string): CivilDateTime {
  if (!Number.isFinite(instant.getTime())) {
    throw new RangeError("instant must be a valid date");
  }
  if (timeZone.trim().length === 0) {
    throw new RangeError("timeZone must not be empty");
  }

  return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime()
    .toString({ smallestUnit: "second" });
}

export function assertCivilDate(value: string, label = "date"): asserts value is CivilDate {
  if (!CIVIL_DATE_PATTERN.test(value) || value.startsWith("0000-")) {
    throw new RangeError(`${label} must be a valid YYYY-MM-DD civil date`);
  }

  try {
    Temporal.PlainDate.from(value);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new RangeError(`${label} must be a valid YYYY-MM-DD civil date`);
    }
    throw error;
  }
}

export function daysBetweenCivilDates(startDate: CivilDate, endDate: CivilDate): number {
  assertCivilDate(startDate, "startDate");
  assertCivilDate(endDate, "endDate");
  return Temporal.PlainDate.from(startDate).until(Temporal.PlainDate.from(endDate)).days;
}

export function addCivilDays(date: CivilDate, days: number): CivilDate {
  assertCivilDate(date);
  if (!Number.isSafeInteger(days)) {
    throw new RangeError("days must be a safe integer");
  }

  const resultDate = Temporal.PlainDate.from(date).add({ days }).toString();
  assertCivilDate(resultDate);
  return resultDate;
}

export function maxCivilDate(left: CivilDate, right: CivilDate): CivilDate {
  assertCivilDate(left);
  assertCivilDate(right);
  return Temporal.PlainDate.compare(left, right) >= 0 ? left : right;
}

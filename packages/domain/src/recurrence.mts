import { Temporal } from "@js-temporal/polyfill";
import { addCivilDays, assertCivilDate, type CivilDate } from "./civil-date.mjs";

export type RecurrenceFrequency = "WEEKLY" | "BIWEEKLY" | "TWICE_MONTHLY" | "MONTHLY";

export interface RecurrenceInput {
  readonly seriesId: string;
  readonly frequency: RecurrenceFrequency;
  readonly anchorDate: CivilDate;
  readonly count: number;
  readonly twiceMonthlyDays?: readonly [number, number];
}

export interface RecurrenceOccurrence {
  readonly occurrenceId: string;
  readonly date: CivilDate;
}

function assertCount(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("count must be a non-negative safe integer");
  }
}

function dateInMonth(month: Temporal.PlainYearMonth, day: number): CivilDate {
  const date = Temporal.PlainDate.from(
    { year: month.year, month: month.month, day },
    { overflow: "constrain" },
  ).toString();
  assertCivilDate(date);
  return date;
}

function assertTwiceMonthlyDays(
  days: readonly [number, number] | undefined,
): asserts days is readonly [number, number] {
  if (
    days === undefined ||
    !Number.isInteger(days[0]) ||
    !Number.isInteger(days[1]) ||
    days[0] < 1 ||
    days[1] > 28 ||
    days[0] >= days[1]
  ) {
    throw new RangeError(
      "twiceMonthlyDays must contain two distinct ascending day numbers from 1 to 28",
    );
  }
}

function makeOccurrence(seriesId: string, date: CivilDate): RecurrenceOccurrence {
  if (seriesId.trim().length === 0) {
    throw new RangeError("seriesId must not be empty");
  }
  return { occurrenceId: `${encodeURIComponent(seriesId)}:${date}`, date };
}

export function generateRecurrenceOccurrences(input: RecurrenceInput): RecurrenceOccurrence[] {
  assertCivilDate(input.anchorDate, "anchorDate");
  assertCount(input.count);

  if (input.frequency === "WEEKLY" || input.frequency === "BIWEEKLY") {
    const intervalDays = input.frequency === "WEEKLY" ? 7 : 14;
    return Array.from({ length: input.count }, (_, index) =>
      makeOccurrence(input.seriesId, addCivilDays(input.anchorDate, intervalDays * index)),
    );
  }

  if (input.frequency === "MONTHLY") {
    const anchor = Temporal.PlainDate.from(input.anchorDate);
    const anchorMonth = anchor.toPlainYearMonth();
    return Array.from({ length: input.count }, (_, index) => {
      const month = anchorMonth.add({ months: index });
      return makeOccurrence(input.seriesId, dateInMonth(month, anchor.day));
    });
  }

  if (input.frequency === "TWICE_MONTHLY") {
    assertTwiceMonthlyDays(input.twiceMonthlyDays);
    const occurrences: RecurrenceOccurrence[] = [];
    const anchor = Temporal.PlainDate.from(input.anchorDate);
    const anchorMonth = anchor.toPlainYearMonth();
    for (let monthOffset = 0; occurrences.length < input.count; monthOffset += 1) {
      const month = anchorMonth.add({ months: monthOffset });
      for (const day of input.twiceMonthlyDays) {
        const date = dateInMonth(month, day);
        if (date >= input.anchorDate && occurrences.length < input.count) {
          occurrences.push(makeOccurrence(input.seriesId, date));
        }
      }
    }
    return occurrences;
  }

  throw new RangeError(`Unsupported recurrence frequency: ${input.frequency}`);
}

export function futureOccurrences(
  occurrences: readonly RecurrenceOccurrence[],
  today: CivilDate,
): RecurrenceOccurrence[] {
  assertCivilDate(today, "today");
  return occurrences.filter((occurrence) => {
    assertCivilDate(occurrence.date, "occurrence.date");
    return occurrence.date > today;
  });
}

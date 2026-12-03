import { Temporal } from "@js-temporal/polyfill";
import type { CivilDate } from "./civil-date.mjs";

export function calendarMonthGrid(
  yearMonth: string,
  weekStartsOn: 1 | 7 = 1,
): readonly CivilDate[] {
  const month = Temporal.PlainYearMonth.from(yearMonth);
  const firstDay = month.toPlainDate({ day: 1 });
  const offset = (firstDay.dayOfWeek - weekStartsOn + 7) % 7;
  const gridStart = firstDay.subtract({ days: offset });
  return Array.from({ length: 42 }, (_, index) => gridStart.add({ days: index }).toString());
}

export function shiftCalendarMonth(yearMonth: string, months: number): string {
  if (!Number.isSafeInteger(months)) throw new RangeError("months must be a safe integer");
  return Temporal.PlainYearMonth.from(yearMonth).add({ months }).toString();
}

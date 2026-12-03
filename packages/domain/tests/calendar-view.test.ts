import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarMonthGrid, shiftCalendarMonth } from "../.build/index.mjs";

test("calendar month grid is a fixed six-week civil-date range with configurable week starts", () => {
  const mondayFirst = calendarMonthGrid("2026-03");
  assert.equal(mondayFirst.length, 42);
  assert.equal(mondayFirst[0], "2026-02-23");
  assert.equal(mondayFirst[6], "2026-03-01");
  assert.equal(mondayFirst[41], "2026-04-05");

  const sundayFirst = calendarMonthGrid("2026-03", 7);
  assert.equal(sundayFirst[0], "2026-03-01");
  assert.equal(sundayFirst[41], "2026-04-11");
});

test("calendar month navigation crosses year boundaries and rejects invalid increments", () => {
  assert.equal(shiftCalendarMonth("2027-01", -1), "2026-12");
  assert.equal(shiftCalendarMonth("2026-12", 1), "2027-01");
  assert.throws(() => shiftCalendarMonth("2027-01", 0.5), /safe integer/);
});

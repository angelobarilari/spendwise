import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateCashflowProjection } from "../.build/index.mjs";

test("cashflow projection applies pending movements once and skips confirmed or canceled items", () => {
  const projection = calculateCashflowProjection({
    currency: "BRL",
    currentBalanceMinor: 10_000,
    today: "2027-01-01",
    horizonDays: 3,
    transactions: [
      {
        id: "due-today",
        type: "expense",
        expectedAmountMinor: 3_000,
        dueDate: "2027-01-01",
        status: "PENDING",
      },
      {
        id: "overdue",
        type: "expense",
        expectedAmountMinor: 500,
        dueDate: "2026-12-31",
        status: "PENDING",
      },
      {
        id: "already-counted",
        type: "income",
        expectedAmountMinor: 6_000,
        dueDate: "2027-01-01",
        status: "CONFIRMED",
      },
      {
        id: "canceled",
        type: "expense",
        expectedAmountMinor: 2_000,
        dueDate: "2027-01-01",
        status: "CANCELED",
      },
      {
        id: "materialized-bill",
        type: "expense",
        expectedAmountMinor: 1_000,
        dueDate: "2027-01-02",
        status: "PENDING",
        occurrenceId: "weekly-bill:2027-01-02",
      },
    ],
    recurrences: [
      {
        id: "weekly-bill",
        type: "expense",
        expectedAmountMinor: 1_000,
        frequency: "WEEKLY",
        startDate: "2027-01-02",
        anchorDate: "2027-01-02",
        status: "ACTIVE",
      },
      {
        id: "weekly-income",
        type: "income",
        expectedAmountMinor: 5_000,
        frequency: "WEEKLY",
        startDate: "2027-01-02",
        anchorDate: "2027-01-02",
        status: "ACTIVE",
      },
      {
        id: "stopped",
        type: "expense",
        expectedAmountMinor: 8_000,
        frequency: "WEEKLY",
        startDate: "2027-01-02",
        anchorDate: "2027-01-02",
        status: "CANCELED",
      },
    ],
  });

  assert.deepEqual(
    projection.map(({ date, balanceMinor }) => [date, balanceMinor]),
    [
      ["2027-01-01", 6_500],
      ["2027-01-02", 10_500],
      ["2027-01-03", 10_500],
      ["2027-01-04", 10_500],
    ],
  );
});

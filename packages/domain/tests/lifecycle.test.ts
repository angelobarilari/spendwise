import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertEffectiveDateAllowed,
  assertExpectedVersion,
  cashEffectMinor,
  calculateCurrentBalance,
  confirmPendingMovement,
  correctConfirmedTransaction,
  deriveDisplayStatus,
  futureOccurrences,
  generateRecurrenceOccurrences,
  recurrenceOccurrencesBetween,
  assertReversibleTransaction,
  type PendingMovement,
  type TransactionVersion,
} from "../.build/index.mjs";

test("monthly recurrence clamps February without drifting the original anchor", () => {
  const normalYear = generateRecurrenceOccurrences({
    seriesId: "rent-series",
    frequency: "MONTHLY",
    anchorDate: "2026-01-31",
    count: 3,
  });
  const leapYear = generateRecurrenceOccurrences({
    seriesId: "rent-series",
    frequency: "MONTHLY",
    anchorDate: "2024-01-31",
    count: 3,
  });

  assert.deepEqual(
    normalYear.map(({ date }) => date),
    ["2026-01-31", "2026-02-28", "2026-03-31"],
  );
  assert.deepEqual(
    leapYear.map(({ date }) => date),
    ["2024-01-31", "2024-02-29", "2024-03-31"],
  );
  assert.equal(normalYear[1].occurrenceId, "rent-series:2026-02-28");
  assert.equal(
    generateRecurrenceOccurrences({
      seriesId: "rent-series",
      frequency: "MONTHLY",
      anchorDate: "2026-01-31",
      count: 3,
    })[1].occurrenceId,
    normalYear[1].occurrenceId,
  );
});

test("weekly, biweekly, and twice-monthly recurrences follow their civil-date anchors", () => {
  assert.deepEqual(
    generateRecurrenceOccurrences({
      seriesId: "weekly",
      frequency: "WEEKLY",
      anchorDate: "2026-12-28",
      count: 3,
    }).map(({ date }) => date),
    ["2026-12-28", "2027-01-04", "2027-01-11"],
  );
  assert.deepEqual(
    generateRecurrenceOccurrences({
      seriesId: "biweekly",
      frequency: "BIWEEKLY",
      anchorDate: "2026-12-28",
      count: 3,
    }).map(({ date }) => date),
    ["2026-12-28", "2027-01-11", "2027-01-25"],
  );
  assert.deepEqual(
    generateRecurrenceOccurrences({
      seriesId: "twice-monthly",
      frequency: "TWICE_MONTHLY",
      anchorDate: "2026-01-20",
      twiceMonthlyDays: [5, 20],
      count: 4,
    }).map(({ date }) => date),
    ["2026-01-20", "2026-02-05", "2026-02-20", "2026-03-05"],
  );
});

test("future series changes exclude today and overdue occurrences", () => {
  const occurrences = generateRecurrenceOccurrences({
    seriesId: "income",
    frequency: "WEEKLY",
    anchorDate: "2026-12-13",
    count: 4,
  });

  assert.deepEqual(
    futureOccurrences(occurrences, "2026-12-20").map(({ date }) => date),
    ["2026-12-27", "2027-01-03"],
  );
});

test("twice-monthly day pairs must be distinct and within 1..28", () => {
  assert.throws(
    () =>
      generateRecurrenceOccurrences({
        seriesId: "invalid",
        frequency: "TWICE_MONTHLY",
        anchorDate: "2026-01-01",
        twiceMonthlyDays: [1, 29],
        count: 2,
      }),
    /1 to 28/,
  );
});

test("recurrence range expansion returns stable, bounded occurrence identities", () => {
  const monthly = recurrenceOccurrencesBetween({
    seriesId: "rent-series",
    frequency: "MONTHLY",
    anchorDate: "2026-01-31",
    fromDate: "2026-02-01",
    toDate: "2026-03-31",
  });
  assert.deepEqual(
    monthly.map(({ date }) => date),
    ["2026-02-28", "2026-03-31"],
  );
  assert.equal(monthly[0].occurrenceId, "rent-series:2026-02-28");

  const twiceMonthly = recurrenceOccurrencesBetween({
    seriesId: "salary",
    frequency: "TWICE_MONTHLY",
    anchorDate: "2026-01-20",
    twiceMonthlyDays: [5, 20],
    fromDate: "2026-02-06",
    toDate: "2026-03-05",
  });
  assert.deepEqual(
    twiceMonthly.map(({ date }) => date),
    ["2026-02-20", "2026-03-05"],
  );
  assert.throws(
    () =>
      recurrenceOccurrencesBetween({
        seriesId: "weekly",
        frequency: "WEEKLY",
        anchorDate: "2026-01-01",
        fromDate: "2026-02-01",
        toDate: "2026-01-31",
      }),
    /fromDate must not be after toDate/,
  );
});

test("overdue is derived only after the due date and confirmed items never become overdue", () => {
  assert.equal(deriveDisplayStatus("PENDING", "2026-12-15", "2026-12-15"), "PENDING");
  assert.equal(deriveDisplayStatus("PENDING", "2026-12-14", "2026-12-15"), "OVERDUE");
  assert.equal(deriveDisplayStatus("CONFIRMED", "2026-12-14", "2026-12-15"), "CONFIRMED");
});

test("confirmation enforces opening snapshot boundary and preserves expected amount", () => {
  const pending: PendingMovement = {
    status: "PENDING",
    direction: "INCOME",
    expectedAmountMinor: 50_000,
    dueDate: "2026-12-15",
    version: 3,
  };

  assert.throws(
    () => assertEffectiveDateAllowed("2026-12-14", "2026-12-15"),
    /before the opening snapshot/,
  );
  assert.throws(
    () => assertEffectiveDateAllowed("2026-12-15", "2026-12-15"),
    /requires opening snapshot acknowledgement/,
  );
  assert.doesNotThrow(() => assertEffectiveDateAllowed("2026-12-15", "2026-12-15", true));

  const confirmed = confirmPendingMovement(
    pending,
    {
      amountMinor: 48_000,
      effectiveDate: "2026-12-15",
      sameDaySnapshotAcknowledged: true,
    },
    "2026-12-15",
  );
  assert.equal(confirmed.status, "CONFIRMED");
  assert.equal(confirmed.expectedAmountMinor, 50_000);
  assert.equal(confirmed.confirmedAmountMinor, 48_000);
  assert.equal(confirmed.version, 4);
});

test("version conflicts are explicit and only confirmed movements change cash", () => {
  const current: TransactionVersion = { status: "CONFIRMED", version: 4 };
  assert.doesNotThrow(() => assertExpectedVersion(current, 4));
  assert.throws(() => assertExpectedVersion(current, 3), /version conflict/);

  assert.equal(cashEffectMinor("INCOME", "PENDING", 500), 0);
  assert.equal(cashEffectMinor("INCOME", "CONFIRMED", 500), 500);
  assert.equal(cashEffectMinor("EXPENSE", "CONFIRMED", 200), -200);
  assert.equal(cashEffectMinor("EXPENSE", "CANCELED", 200), 0);
});

test("current balance uses the opening snapshot and only confirmed cash movements", () => {
  const wallet = {
    currency: "BRL" as const,
    openingBalanceMinor: 125_000,
    snapshotLocalDate: "2026-12-01",
  };
  const transactions = [
    {
      id: "salary",
      currency: "BRL" as const,
      direction: "INCOME" as const,
      expectedAmountMinor: 500_000,
      dueDate: "2026-12-05",
      status: "CONFIRMED" as const,
      confirmedAmountMinor: 480_000,
      effectiveDate: "2026-12-05",
      version: 2,
    },
    {
      id: "rent",
      currency: "BRL" as const,
      direction: "EXPENSE" as const,
      expectedAmountMinor: 100_000,
      dueDate: "2026-12-10",
      status: "PENDING" as const,
      version: 1,
    },
    {
      id: "snapshot-day-expense",
      currency: "BRL" as const,
      direction: "EXPENSE" as const,
      expectedAmountMinor: 1_000,
      dueDate: "2026-12-01",
      status: "CONFIRMED" as const,
      confirmedAmountMinor: 1_000,
      effectiveDate: "2026-12-01",
      sameDaySnapshotAcknowledged: true,
      version: 1,
    },
  ];

  assert.equal(calculateCurrentBalance({ wallet, transactions }), 604_000);
  assert.equal(
    calculateCurrentBalance({
      wallet,
      transactions,
      reversals: [{ id: "reverse-salary", transactionId: "salary" }],
    }),
    124_000,
  );
  assert.equal(
    calculateCurrentBalance({
      wallet,
      transactions: [
        { ...transactions[0], reversedByAdjustmentId: "reverse-salary" },
        ...transactions.slice(1),
      ],
    }),
    124_000,
  );
  assert.throws(
    () =>
      calculateCurrentBalance({ wallet, transactions: [{ ...transactions[0], currency: "USD" }] }),
    /must match wallet currency/,
  );
});

test("corrections enforce version and snapshot rules, while reversals are one-time", () => {
  const confirmed = {
    id: "bill",
    currency: "BRL" as const,
    direction: "EXPENSE" as const,
    expectedAmountMinor: 20_000,
    dueDate: "2026-12-10",
    status: "CONFIRMED" as const,
    confirmedAmountMinor: 21_000,
    effectiveDate: "2026-12-11",
    version: 3,
  };

  const corrected = correctConfirmedTransaction(
    confirmed,
    {
      expectedVersion: 3,
      confirmedAmountMinor: 19_500,
      effectiveDate: "2026-12-12",
    },
    "2026-12-01",
  );
  assert.equal(corrected.confirmedAmountMinor, 19_500);
  assert.equal(corrected.expectedAmountMinor, confirmed.expectedAmountMinor);
  assert.equal(corrected.version, 4);
  assert.throws(
    () =>
      correctConfirmedTransaction(
        confirmed,
        { expectedVersion: 2, confirmedAmountMinor: 19_500, effectiveDate: "2026-12-12" },
        "2026-12-01",
      ),
    /version conflict/,
  );
  assert.throws(
    () =>
      correctConfirmedTransaction(
        confirmed,
        { expectedVersion: 3, confirmedAmountMinor: 19_500, effectiveDate: "2026-12-01" },
        "2026-12-01",
      ),
    /requires opening snapshot acknowledgement/,
  );
  assert.doesNotThrow(() => assertReversibleTransaction(confirmed, 3, false));
  assert.throws(() => assertReversibleTransaction(confirmed, 3, true), /already been reversed/);
});

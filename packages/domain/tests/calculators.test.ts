import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addCivilDays,
  assertCurrencyCode,
  calculateDailyBudget,
  calculateFinancialRunway,
  calculatePaymentDelay,
  calculatePurchaseImpact,
  civilDateAt,
  daysBetweenCivilDates,
  formatCurrencyMinorUnits,
  type DailyBudgetInput,
} from "../.build/index.mjs";

const brl: DailyBudgetInput = {
  currency: "BRL",
  currentBalanceMinor: 215_000,
  reserveMinor: 0,
  today: "2026-12-15",
  targetDate: "2026-12-22",
  expenses: [{ amountMinor: 80_000, dueDate: "2026-12-20", status: "PENDING" }],
};

test("daily budget includes today, excludes target date, includes target-date bills, and rounds down", () => {
  const result = calculateDailyBudget({
    ...brl,
    targetDate: "2026-12-22",
    expenses: [
      { amountMinor: 80_000, dueDate: "2026-12-22", status: "PENDING" },
      { amountMinor: 50_000, dueDate: "2026-12-14", status: "PENDING" },
      { amountMinor: 90_000, dueDate: "2026-12-18", status: "CONFIRMED" },
      { amountMinor: 40_000, dueDate: "2026-12-19", status: "CANCELED" },
    ],
  });

  assert.equal(result.eligibleSpendingDays, 7);
  assert.equal(result.commitmentsMinor, 130_000);
  assert.equal(result.freeBalanceMinor, 85_000);
  assert.equal(result.dailyBudgetMinor, 12_142);
  assert.equal(result.remainderMinor, 6);
});

test("daily budget exposes deficits and suppresses division when the horizon has zero days", () => {
  const deficit = calculateDailyBudget({
    ...brl,
    currentBalanceMinor: 100_000,
    reserveMinor: 40_000,
    targetDate: "2026-12-22",
    expenses: [{ amountMinor: 65_000, dueDate: "2026-12-21", status: "PENDING" }],
  });
  assert.equal(deficit.freeBalanceMinor, -5_000);
  assert.equal(deficit.deficitMinor, 5_000);
  assert.equal(deficit.dailyBudgetMinor, 0);

  const sameDay = calculateDailyBudget({
    ...brl,
    targetDate: "2026-12-15",
    expenses: [],
  });
  assert.equal(sameDay.eligibleSpendingDays, 0);
  assert.equal(sameDay.dailyBudgetMinor, null);
  assert.equal(sameDay.remainderMinor, null);
});

test("daily budget rejects past targets, malformed dates, and unsafe money values", () => {
  assert.throws(() => calculateDailyBudget({ ...brl, targetDate: "2026-12-14" }), /before today/);
  assert.throws(() => calculateDailyBudget({ ...brl, today: "2026-02-30" }), /valid YYYY-MM-DD/);
  assert.throws(
    () => calculateDailyBudget({ ...brl, currentBalanceMinor: Number.MAX_SAFE_INTEGER + 1 }),
    /safe integer/,
  );
});

test("purchase impact subtracts a hypothetical purchase once without mutating its input", () => {
  const result = calculatePurchaseImpact({ ...brl, purchaseAmountMinor: 50_000 });

  assert.equal(result.before.freeBalanceMinor, 135_000);
  assert.equal(result.after.freeBalanceMinor, 85_000);
  assert.equal(result.before.dailyBudgetMinor, 19_285);
  assert.equal(result.after.dailyBudgetMinor, 12_142);
  assert.equal(result.dailyBudgetChangeMinor, -7_143);
  assert.equal(result.createsDeficit, false);
  assert.equal(brl.currentBalanceMinor, 215_000);
});

test("runway returns an explicit clarification state for a missing or zero monthly cost", () => {
  assert.equal(
    calculateFinancialRunway({
      currency: "USD",
      availableFundsMinor: 50_000,
      monthlyEssentialExpensesMinor: null,
    }).estimatedDays,
    null,
  );
  assert.equal(
    calculateFinancialRunway({
      currency: "USD",
      availableFundsMinor: 50_000,
      monthlyEssentialExpensesMinor: 0,
    }).status,
    "NEEDS_MONTHLY_COST",
  );
  assert.equal(
    calculateFinancialRunway({
      currency: "USD",
      availableFundsMinor: 50_000,
      monthlyEssentialExpensesMinor: 100_000,
    }).estimatedDays,
    15,
  );
});

test("payment delay extends the horizon, includes delayed-period commitments, and finds first shortfall", () => {
  const result = calculatePaymentDelay({
    currency: "BRL",
    currentBalanceMinor: 70_000,
    reserveMinor: 10_000,
    today: "2026-12-15",
    expectedIncomeDate: "2026-12-17",
    expectedIncomeAmountMinor: 80_000,
    delayDays: 3,
    expenses: [
      { amountMinor: 40_000, dueDate: "2026-12-16", status: "PENDING" },
      { amountMinor: 30_000, dueDate: "2026-12-19", status: "PENDING" },
      { amountMinor: 50_000, dueDate: "2026-12-20", status: "PENDING" },
    ],
  });

  assert.equal(result.originalTargetDate, "2026-12-17");
  assert.equal(result.delayedIncomeDate, "2026-12-20");
  assert.equal(result.baselineBudget.commitmentsMinor, 40_000);
  assert.equal(result.delayedBudget.commitmentsMinor, 120_000);
  assert.equal(result.firstShortfallDate, "2026-12-19");
  assert.equal(result.closingBalanceAfterDelayedIncomeMinor, 30_000);
  assert.equal(result.delayedIncomeIsForecastOnly, true);
});

test("payment delay rejects a date that remains in the past and a negative delay", () => {
  assert.throws(
    () =>
      calculatePaymentDelay({
        currency: "BRL",
        currentBalanceMinor: 10_000,
        reserveMinor: 0,
        today: "2026-12-15",
        expectedIncomeDate: "2026-12-10",
        expectedIncomeAmountMinor: 5_000,
        delayDays: 2,
        expenses: [],
      }),
    /must not be before today/,
  );
  assert.throws(
    () =>
      calculatePaymentDelay({
        currency: "BRL",
        currentBalanceMinor: 10_000,
        reserveMinor: 0,
        today: "2026-12-15",
        expectedIncomeDate: "2026-12-20",
        expectedIncomeAmountMinor: 5_000,
        delayDays: -1,
        expenses: [],
      }),
    /non-negative/,
  );
});

test("civil date helpers operate on calendar days across month and leap-day boundaries", () => {
  assert.equal(daysBetweenCivilDates("2026-02-27", "2026-03-01"), 2);
  assert.equal(addCivilDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addCivilDays("2024-02-29", 1), "2024-03-01");
});

test("account-local today uses the saved timezone across midnight and travel", () => {
  const beforeSaoPauloMidnight = new Date("2026-03-15T02:59:59.000Z");
  const afterSaoPauloMidnight = new Date("2026-03-15T03:00:00.000Z");

  assert.equal(civilDateAt(beforeSaoPauloMidnight, "America/Sao_Paulo"), "2026-03-14");
  assert.equal(civilDateAt(afterSaoPauloMidnight, "America/Sao_Paulo"), "2026-03-15");
  assert.equal(civilDateAt(beforeSaoPauloMidnight, "Asia/Tokyo"), "2026-03-15");
  assert.throws(() => civilDateAt(beforeSaoPauloMidnight, "Invalid/Zone"), RangeError);
  assert.throws(() => civilDateAt(new Date(Number.NaN), "UTC"), /valid date/);
});

test("currency formatting uses locale conventions and preserves safe-integer minor-unit precision", () => {
  assert.equal(formatCurrencyMinorUnits(123_456, "BRL", "pt-BR"), "R$\u00a01.234,56");
  assert.equal(formatCurrencyMinorUnits(123_456, "USD", "en-US"), "$1,234.56");
  assert.equal(formatCurrencyMinorUnits(123_456, "EUR", "en-US"), "€1,234.56");
  assert.equal(formatCurrencyMinorUnits(123_456, "GBP", "en-GB"), "£1,234.56");
  assert.equal(
    formatCurrencyMinorUnits(Number.MAX_SAFE_INTEGER, "USD", "en-US"),
    "$90,071,992,547,409.91",
  );
  assert.throws(() => assertCurrencyCode("JPY"), /Unsupported currency/);
});

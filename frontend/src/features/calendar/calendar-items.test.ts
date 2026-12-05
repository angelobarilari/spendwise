import {
  recurrenceSchema,
  transactionViewSchema,
  type Recurrence,
  type TransactionView,
} from "@spendwise/contracts";
import { recurrenceOccurrencesBetween } from "@spendwise/domain";
import { describe, expect, it } from "vitest";
import { createCalendarItems, summarizeCalendarDay } from "./calendar-items";

function makeRecurrence(overrides: Partial<Recurrence> = {}): Recurrence {
  return recurrenceSchema.parse({
    id: "series-1",
    type: "expense",
    description: "Rent",
    expectedAmountMinor: 120_000,
    currency: "USD",
    frequency: "WEEKLY",
    startDate: "2025-01-01",
    anchorDate: "2025-01-01",
    status: "ACTIVE",
    version: 1,
    ...overrides,
  });
}

function makeTransaction(overrides: Partial<TransactionView> = {}): TransactionView {
  return transactionViewSchema.parse({
    id: "transaction-1",
    type: "expense",
    description: "Utility bill",
    expectedAmountMinor: 5_000,
    currency: "USD",
    dueDate: "2025-01-04",
    status: "PENDING",
    version: 1,
    displayStatus: "PENDING",
    accountLocalToday: "2025-01-01",
    ...overrides,
  });
}

describe("createCalendarItems", () => {
  it("maps recorded transactions to their effective date and actual amount within the requested range", () => {
    const confirmed = makeTransaction({
      id: "confirmed",
      dueDate: "2025-01-02",
      effectiveDate: "2025-01-05",
      confirmedAmountMinor: 4_800,
      status: "CONFIRMED",
      displayStatus: "CONFIRMED",
    });
    const outsideRange = makeTransaction({ id: "outside", dueDate: "2025-01-11" });

    expect(createCalendarItems("2025-01-01", "2025-01-10", [confirmed, outsideRange], [])).toEqual([
      {
        id: "confirmed",
        date: "2025-01-05",
        description: "Utility bill",
        type: "expense",
        amountMinor: 4_800,
        status: "CONFIRMED",
        isForecast: false,
      },
    ]);
  });

  it("adds active recurrence forecasts but skips materialized and canceled occurrences", () => {
    const activeRecurrence = makeRecurrence();
    const canceledRecurrence = makeRecurrence({
      id: "series-canceled",
      description: "Canceled rent",
      status: "CANCELED",
    });
    const occurrences = recurrenceOccurrencesBetween({
      seriesId: activeRecurrence.id,
      frequency: activeRecurrence.frequency,
      anchorDate: activeRecurrence.anchorDate,
      fromDate: "2025-01-01",
      toDate: "2025-01-15",
    });
    const materializedOccurrence = occurrences[1];
    if (!materializedOccurrence) throw new Error("Expected a second weekly occurrence.");

    const transaction = makeTransaction({
      id: "materialized-transaction",
      dueDate: materializedOccurrence.date,
      recurrenceId: activeRecurrence.id,
      occurrenceId: materializedOccurrence.occurrenceId,
    });

    const items = createCalendarItems(
      "2025-01-01",
      "2025-01-15",
      [transaction],
      [activeRecurrence, canceledRecurrence],
    );

    expect(items.filter((item) => item.isForecast).map((item) => item.date)).toEqual(
      occurrences
        .filter((item) => item.occurrenceId !== materializedOccurrence.occurrenceId)
        .map((item) => item.date),
    );
    expect(items.filter((item) => !item.isForecast)).toHaveLength(1);
    expect(items.some((item) => item.description === "Canceled rent")).toBe(false);
  });
});

describe("summarizeCalendarDay", () => {
  it("totals incoming and outgoing amounts separately", () => {
    const items = [
      {
        id: "income-1",
        date: "2025-01-04",
        description: "Payday",
        type: "income" as const,
        amountMinor: 250_000,
        status: "PENDING" as const,
        isForecast: false,
      },
      {
        id: "income-2",
        date: "2025-01-04",
        description: "Side income",
        type: "income" as const,
        amountMinor: 15_000,
        status: "PENDING" as const,
        isForecast: true,
      },
      {
        id: "expense-1",
        date: "2025-01-04",
        description: "Rent",
        type: "expense" as const,
        amountMinor: 120_000,
        status: "PENDING" as const,
        isForecast: false,
      },
    ];

    expect(summarizeCalendarDay(items)).toEqual({
      incomeMinor: 265_000,
      expenseMinor: 120_000,
    });
  });
});

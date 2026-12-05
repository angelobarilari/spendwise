import { recurrenceOccurrencesBetween } from "@spendwise/domain";
import type { Recurrence, TransactionView } from "@spendwise/contracts";

export type CalendarItem = {
  id: string;
  date: string;
  description: string;
  type: TransactionView["type"];
  amountMinor: number;
  status: TransactionView["displayStatus"];
  isForecast: boolean;
};

export function summarizeCalendarDay(items: readonly CalendarItem[]) {
  return items.reduce(
    (totals, item) => {
      if (item.type === "income") {
        totals.incomeMinor += item.amountMinor;
      } else {
        totals.expenseMinor += item.amountMinor;
      }
      return totals;
    },
    { incomeMinor: 0, expenseMinor: 0 },
  );
}

export function createCalendarItems(
  fromDate: string,
  toDate: string,
  transactions: readonly TransactionView[],
  recurrences: readonly Recurrence[],
): CalendarItem[] {
  const items: CalendarItem[] = transactions.map((transaction) => ({
    id: transaction.id,
    date: transaction.effectiveDate ?? transaction.dueDate,
    description: transaction.description,
    type: transaction.type,
    amountMinor: transaction.confirmedAmountMinor ?? transaction.expectedAmountMinor,
    status: transaction.displayStatus,
    isForecast: false,
  }));
  const materializedOccurrences = new Set(
    transactions.flatMap((transaction) =>
      transaction.occurrenceId ? [transaction.occurrenceId] : [],
    ),
  );
  for (const recurrence of recurrences) {
    if (recurrence.status !== "ACTIVE") continue;
    const startDate = recurrence.startDate > fromDate ? recurrence.startDate : fromDate;
    if (
      startDate > toDate ||
      (recurrence.endDate !== undefined && recurrence.endDate < startDate)
    ) {
      continue;
    }
    const occurrences = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      ...(recurrence.twiceMonthlyDays === undefined
        ? {}
        : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
      fromDate: startDate,
      toDate,
      ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
    });
    for (const occurrence of occurrences) {
      if (materializedOccurrences.has(occurrence.occurrenceId)) continue;
      items.push({
        id: occurrence.occurrenceId,
        date: occurrence.date,
        description: recurrence.description,
        type: recurrence.type,
        amountMinor: recurrence.expectedAmountMinor,
        status: "PENDING",
        isForecast: true,
      });
    }
  }
  return items.filter((item) => item.date >= fromDate && item.date <= toDate);
}

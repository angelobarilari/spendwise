import {
  calendarMonthGrid,
  recurrenceOccurrencesBetween,
  shiftCalendarMonth,
} from "@spendwise/domain";
import {
  civilDateSchema,
  updateRecurrenceSchema,
  type Recurrence,
  type TransactionView,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "../../../components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../components/ui/dialog";
import { formatMoney } from "../../../lib/money";
import { useAuthSession } from "../../auth/auth-session";
import { useRecurrencesQuery, useUpdateRecurrenceMutation } from "../../recurrences/api";
import { RecurrenceForm } from "../../recurrences/components/recurrence-form/RecurrenceForm";
import { useTransactionsQuery } from "../../transactions/api";
import { TransactionForm } from "../../transactions/components/transaction-form/TransactionForm";
import { useWalletQuery } from "../../wallets/api";
import { calendarRoute } from "../../../routes/calendar-route";

type CalendarItem = {
  id: string;
  date: string;
  description: string;
  type: "income" | "expense";
  amountMinor: number;
  status: string;
  isForecast: boolean;
};

export function CalendarPage() {
  const { user } = useAuthSession();
  const search = calendarRoute.useSearch();
  const navigate = calendarRoute.useNavigate();
  const [transactionFormOpen, setTransactionFormOpen] = useState(false);
  const [recurrenceFormOpen, setRecurrenceFormOpen] = useState(false);
  const [editingRecurrence, setEditingRecurrence] = useState<Recurrence | undefined>();
  const [cancelRecurrence, setCancelRecurrence] = useState<Recurrence | undefined>();
  const [serverError, setServerError] = useState("");
  const uid = user?.uid ?? "";
  const wallet = useWalletQuery(uid);
  const transactions = useTransactionsQuery(uid);
  const recurrences = useRecurrencesQuery(uid);
  const cancelSeries = useUpdateRecurrenceMutation(uid);

  if (!user) return null;
  if (wallet.isPending || transactions.isPending || recurrences.isPending) {
    return (
      <p role="status" className="rounded-2xl bg-white p-6 text-slate-600">
        <Trans>Loading calendar…</Trans>
      </p>
    );
  }
  const error = wallet.error ?? transactions.error ?? recurrences.error;
  if (error || !wallet.data || !transactions.data || !recurrences.data) {
    return (
      <p role="alert" className="rounded-2xl bg-red-50 p-6 text-red-800">
        {error instanceof Error ? error.message : <Trans>Calendar could not be loaded.</Trans>}
      </p>
    );
  }

  const today = transactions.data.accountLocalToday;
  const month = search.month ?? today.slice(0, 7);
  const grid = calendarMonthGrid(month);
  const firstGridDate = grid[0];
  const lastGridDate = grid[grid.length - 1];
  if (!firstGridDate || !lastGridDate) {
    return (
      <p role="alert" className="rounded-2xl bg-red-50 p-6 text-red-800">
        <Trans>Calendar month could not be calculated.</Trans>
      </p>
    );
  }
  const selectedDate =
    search.date && civilDateSchema.safeParse(search.date).success ? search.date : today;
  const entries = createCalendarItems(
    firstGridDate,
    lastGridDate,
    transactions.data.transactions,
    recurrences.data,
  );
  const entriesByDate = new Map<string, CalendarItem[]>();
  for (const entry of entries) {
    const dateEntries = entriesByDate.get(entry.date) ?? [];
    dateEntries.push(entry);
    entriesByDate.set(entry.date, dateEntries);
  }
  const selectedItems = entriesByDate.get(selectedDate) ?? [];
  const weekdays = grid
    .slice(0, 7)
    .map((date) =>
      new Intl.DateTimeFormat(document.documentElement.lang, { weekday: "short" }).format(
        new Date(`${date}T12:00:00Z`),
      ),
    );
  const monthLabel = new Intl.DateTimeFormat(document.documentElement.lang, {
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T12:00:00Z`));

  function navigateToMonth(nextMonth: string) {
    void navigate({
      search: (previous) => ({
        ...previous,
        month: nextMonth,
        date: undefined,
      }),
    });
  }

  async function stopRecurrence() {
    if (!cancelRecurrence) return;
    setServerError("");
    try {
      await cancelSeries.mutateAsync({
        id: cancelRecurrence.id,
        input: updateRecurrenceSchema.parse({
          idempotencyKey: crypto.randomUUID(),
          expectedVersion: cancelRecurrence.version,
          status: "CANCELED",
        }),
      });
      setCancelRecurrence(undefined);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setServerError(error.message);
    }
  }

  return (
    <section>
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
            <Trans>Plan by date</Trans>
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-emerald-950">
            <Trans>Calendar</Trans>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            <Trans>
              Pending movements and recurring forecasts are not counted as current cash.
            </Trans>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setRecurrenceFormOpen(true)}>
            <Trans>Add recurrence</Trans>
          </Button>
          <Button type="button" onClick={() => setTransactionFormOpen(true)}>
            <Plus aria-hidden="true" className="size-4" />
            <Trans>Add movement</Trans>
          </Button>
        </div>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Previous month"
              onClick={() => navigateToMonth(shiftCalendarMonth(month, -1))}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <h2 className="text-lg font-bold capitalize text-emerald-950">{monthLabel}</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Next month"
              onClick={() => navigateToMonth(shiftCalendarMonth(month, 1))}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {weekdays.map((weekday) => (
              <p
                key={weekday}
                className="pb-2 text-center text-xs font-bold uppercase text-slate-500"
              >
                {weekday}
              </p>
            ))}
            {grid.map((date) => {
              const dateItems = entriesByDate.get(date) ?? [];
              const isCurrentMonth = date.startsWith(month);
              const isSelected = date === selectedDate;
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${date}${dateItems.length ? `, ${dateItems.length} movements` : ""}`}
                  onClick={() =>
                    void navigate({
                      search: (previous) => ({ ...previous, month, date }),
                    })
                  }
                  className={`min-h-16 rounded-xl border p-1 text-left text-xs transition sm:min-h-20 sm:p-2 ${
                    isSelected
                      ? "border-emerald-700 bg-emerald-50"
                      : "border-transparent hover:border-slate-200 hover:bg-slate-50"
                  } ${isCurrentMonth ? "text-slate-900" : "text-slate-400"}`}
                >
                  <span className="font-semibold">{Number(date.slice(-2))}</span>
                  {dateItems.length > 0 && (
                    <span className="mt-1 block truncate text-[10px] font-semibold text-emerald-800 sm:text-xs">
                      {dateItems.length}{" "}
                      <span className="hidden sm:inline">
                        <Trans>items</Trans>
                      </span>
                    </span>
                  )}
                  {dateItems.slice(0, 2).map((item) => (
                    <span
                      key={item.id}
                      className={`mt-1 hidden truncate rounded px-1 text-[10px] sm:block ${
                        item.type === "income"
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-amber-100 text-amber-950"
                      }`}
                    >
                      {item.description}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-emerald-950">
            <time dateTime={selectedDate}>
              {new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: "full" }).format(
                new Date(`${selectedDate}T12:00:00Z`),
              )}
            </time>
          </h2>
          {selectedItems.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              <Trans>No movements scheduled for this date.</Trans>
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {selectedItems.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{item.description}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {item.isForecast ? <Trans>Recurring forecast</Trans> : item.status}
                      </p>
                    </div>
                    <p
                      className={`text-sm font-bold ${item.type === "income" ? "text-emerald-800" : "text-slate-900"}`}
                    >
                      {item.type === "income" ? "+" : "−"}
                      {formatMoney(
                        item.amountMinor,
                        wallet.data.currency,
                        document.documentElement.lang,
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-emerald-950">
          <Trans>Recurring movements</Trans>
        </h2>
        {recurrences.data.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            <Trans>No recurring movements yet.</Trans>
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recurrences.data.map((recurrence) => (
              <RecurrenceRow
                key={recurrence.id}
                recurrence={recurrence}
                currency={wallet.data.currency}
                onEdit={() => {
                  setEditingRecurrence(recurrence);
                  setRecurrenceFormOpen(true);
                }}
                onCancel={() => setCancelRecurrence(recurrence)}
              />
            ))}
          </ul>
        )}
      </section>

      <TransactionForm
        open={transactionFormOpen}
        onOpenChange={setTransactionFormOpen}
        uid={uid}
        wallet={wallet.data}
      />
      <RecurrenceForm
        open={recurrenceFormOpen}
        onOpenChange={(open) => {
          setRecurrenceFormOpen(open);
          if (!open) setEditingRecurrence(undefined);
        }}
        uid={uid}
        wallet={wallet.data}
        {...(editingRecurrence ? { recurrence: editingRecurrence } : {})}
      />
      <DialogRoot
        open={Boolean(cancelRecurrence)}
        onOpenChange={(open) => {
          if (!open) setCancelRecurrence(undefined);
        }}
      >
        <DialogContent>
          <DialogTitle className="text-xl font-extrabold text-emerald-950">
            <Trans>Stop future occurrences?</Trans>
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
            <Trans>Existing due, overdue, and confirmed movements remain in your history.</Trans>
          </DialogDescription>
          {serverError && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {serverError}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setCancelRecurrence(undefined)}>
              <Trans>Keep series</Trans>
            </Button>
            <Button
              type="button"
              disabled={cancelSeries.isPending}
              onClick={() => void stopRecurrence()}
            >
              <Trans>Stop future</Trans>
            </Button>
          </div>
        </DialogContent>
      </DialogRoot>
    </section>
  );
}

function RecurrenceRow({
  recurrence,
  currency,
  onEdit,
  onCancel,
}: {
  recurrence: Recurrence;
  currency: "BRL" | "USD" | "EUR" | "GBP";
  onEdit: () => void;
  onCancel: () => void;
}) {
  return (
    <li className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
      <div>
        <p className="font-semibold text-slate-900">{recurrence.description}</p>
        <p className="mt-1 text-sm text-slate-600">
          {recurrence.type === "income" ? <Trans>Income</Trans> : <Trans>Expense</Trans>}
          {" · "}
          {frequencyLabel(recurrence.frequency)}
          {" · "}
          {formatMoney(recurrence.expectedAmountMinor, currency, document.documentElement.lang)}
          {recurrence.status === "CANCELED" && (
            <>
              {" "}
              · <Trans>Stopped</Trans>
            </>
          )}
        </p>
      </div>
      {recurrence.status === "ACTIVE" && (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onEdit}>
            <Trans>Edit</Trans>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            <Trans>Stop future</Trans>
          </Button>
        </div>
      )}
    </li>
  );
}

function frequencyLabel(frequency: Recurrence["frequency"]) {
  if (frequency === "WEEKLY") return <Trans>Weekly</Trans>;
  if (frequency === "BIWEEKLY") return <Trans>Every two weeks</Trans>;
  if (frequency === "TWICE_MONTHLY") return <Trans>Twice monthly</Trans>;
  return <Trans>Monthly</Trans>;
}

function createCalendarItems(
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

import { calendarMonthGrid, shiftCalendarMonth } from "@spendwise/domain";
import { civilDateSchema, updateRecurrenceSchema, type Recurrence } from "@spendwise/contracts";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../components/ui/dialog";
import { formatCivilDate } from "../../../lib/date";
import { formatMoney } from "../../../lib/money";
import { useAuthSession } from "../../auth/auth-session";
import { useRecurrencesQuery, useUpdateRecurrenceMutation } from "../../recurrences/api";
import { RecurrenceForm } from "../../recurrences/components/recurrence-form/RecurrenceForm";
import { useTransactionsQuery } from "../../transactions/api";
import { TransactionForm } from "../../transactions/components/transaction-form/TransactionForm";
import { MovementDescription } from "../../transactions/components/MovementDescription";
import { useWalletQuery } from "../../wallets/api";
import { calendarRoute } from "../../../routes/calendar-route";
import { createCalendarItems, summarizeCalendarDay, type CalendarItem } from "../calendar-items";
import { RecurrenceRow } from "../components/recurrence-row/RecurrenceRow";

function formatCompactAmount(amountMinor: number, locale: string) {
  const maximumFractionDigits = amountMinor < 100_000 ? 2 : 1;
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits,
  }).format(amountMinor / 100);
}

export function CalendarPage() {
  const { user } = useAuthSession();
  const search = calendarRoute.useSearch();
  const navigate = calendarRoute.useNavigate();
  const [transactionFormOpen, setTransactionFormOpen] = useState(false);
  const [recurrenceFormOpen, setRecurrenceFormOpen] = useState(false);
  const [editingRecurrence, setEditingRecurrence] = useState<Recurrence | undefined>();
  const [cancelRecurrence, setCancelRecurrence] = useState<Recurrence | undefined>();
  const [serverError, setServerError] = useState("");
  const uid = user?.id ?? "";
  const wallet = useWalletQuery(uid);
  const transactions = useTransactionsQuery(uid);
  const recurrences = useRecurrencesQuery(uid);
  const cancelSeries = useUpdateRecurrenceMutation(uid);

  if (!user) return null;
  if (wallet.isPending || transactions.isPending || recurrences.isPending) {
    return (
      <section aria-busy="true" className="space-y-6">
        <p role="status" className="sr-only">
          <Trans>Loading calendar…</Trans>
        </p>
        <div aria-hidden="true" className="flex items-end justify-between gap-4">
          <div className="w-full max-w-sm space-y-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-9 w-36" />
            <Skeleton className="h-4 w-full" />
          </div>
          <Skeleton className="h-10 w-40" />
        </div>
        <div aria-hidden="true" className="grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex justify-between">
              <Skeleton className="h-9 w-12" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-9 w-12" />
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 49 }, (_, index) => `calendar-cell-${index + 1}`).map((key) => (
                <Skeleton key={key} className="h-16 rounded-xl sm:h-20" />
              ))}
            </div>
          </div>
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <Skeleton className="h-6 w-40" />
            {Array.from({ length: 4 }, (_, index) => `event-${index + 1}`).map((key) => (
              <Skeleton key={key} className="h-14" />
            ))}
          </div>
        </div>
      </section>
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
  const locale = document.documentElement.lang;
  const weekdays = grid
    .slice(0, 7)
    .map((date) => formatCivilDate(date, locale, { weekday: "short" }));
  const monthLabel = formatCivilDate(`${month}-01`, locale, {
    month: "long",
    year: "numeric",
  });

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
              const totals = summarizeCalendarDay(dateItems);
              const isCurrentMonth = date.startsWith(month);
              const isSelected = date === selectedDate;
              const accessibilityLabel = [
                formatCivilDate(date, locale, { dateStyle: "full" }),
                dateItems.length ? t`${dateItems.length} movements` : "",
                totals.incomeMinor > 0
                  ? t`Income total ${formatMoney(totals.incomeMinor, wallet.data.currency, locale)}`
                  : "",
                totals.expenseMinor > 0
                  ? t`Expense total ${formatMoney(totals.expenseMinor, wallet.data.currency, locale)}`
                  : "",
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={accessibilityLabel}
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
                  {totals.incomeMinor > 0 && (
                    <span
                      title={formatMoney(totals.incomeMinor, wallet.data.currency, locale)}
                      className="mt-1 block truncate text-[10px] font-semibold text-emerald-800 sm:text-xs"
                    >
                      +{formatCompactAmount(totals.incomeMinor, locale)}
                    </span>
                  )}
                  {totals.expenseMinor > 0 && (
                    <span
                      title={formatMoney(totals.expenseMinor, wallet.data.currency, locale)}
                      className="mt-1 block truncate text-[10px] font-semibold text-amber-800 sm:text-xs"
                    >
                      −{formatCompactAmount(totals.expenseMinor, locale)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-emerald-950">
            <time dateTime={selectedDate}>
              {formatCivilDate(selectedDate, document.documentElement.lang, {
                dateStyle: "full",
              })}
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
                      <p className="font-semibold text-slate-900">
                        <MovementDescription type={item.type} description={item.description} />
                      </p>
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

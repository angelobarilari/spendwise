import { Trans } from "@lingui/react/macro";
import { calculateCashflowProjection, calculateFinancialRunway } from "@spendwise/domain";
import { useState, type FormEvent } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuthSession } from "../../auth/auth-session";
import { useTransactionsQuery } from "../../transactions/api";
import { TransactionActionDialog } from "../../transactions/components/transaction-action-dialog/TransactionActionDialog";
import { MovementDescription } from "../../transactions/components/MovementDescription";
import type { TransactionAction } from "../../transactions/schemas/transaction-action-form-schema";
import { TransactionForm } from "../../transactions/components/transaction-form/TransactionForm";
import { useRecurrencesQuery } from "../../recurrences/api";
import { useOverviewQuery, useWalletQuery } from "../../wallets/api";
import { formatMoney, parseAmountToMinorUnits } from "../../../lib/money";
import { DashboardStatusCards } from "../components/status-cards/DashboardStatusCards";
import { ProjectionChart } from "../components/projection-chart/ProjectionChart";
import { dashboardRoute } from "../../../routes/dashboard-route";

export function DashboardPage() {
  const { user } = useAuthSession();
  const targetDate = dashboardRoute.useSearch().targetDate;
  const navigate = dashboardRoute.useNavigate();
  const [formOpen, setFormOpen] = useState(false);
  const [monthlyCost, setMonthlyCost] = useState("");
  const [runwayDays, setRunwayDays] = useState<number | null>(null);
  const [runwayError, setRunwayError] = useState(false);
  const [action, setAction] = useState<TransactionAction | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const uid = user?.id ?? "";
  const wallet = useWalletQuery(uid);
  const overview = useOverviewQuery(uid, targetDate);
  const transactions = useTransactionsQuery(uid);
  const recurrences = useRecurrencesQuery(uid);

  if (!user) return null;
  if (wallet.isPending || overview.isPending || transactions.isPending || recurrences.isPending) {
    return (
      <section aria-busy="true" className="space-y-6">
        <p role="status" className="sr-only">
          <Trans>Loading your plan…</Trans>
        </p>
        <div
          aria-hidden="true"
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div className="w-full max-w-sm space-y-3">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-9 w-44" />
            <Skeleton className="h-4 w-full" />
          </div>
          <Skeleton className="h-11 w-36" />
        </div>
        <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => `metric-${index + 1}`).map((key) => (
            <Skeleton key={key} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div aria-hidden="true" className="space-y-5">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            {Array.from({ length: 3 }, (_, index) => `transaction-${index + 1}`).map((key) => (
              <Skeleton key={key} className="h-14" />
            ))}
          </div>
        </div>
      </section>
    );
  }
  const error = wallet.error ?? overview.error ?? transactions.error ?? recurrences.error;
  if (error || !wallet.data || !overview.data || !transactions.data || !recurrences.data) {
    return (
      <p role="alert" className="rounded-2xl bg-red-50 p-6 text-red-800">
        {error instanceof Error ? error.message : <Trans>Your plan could not be loaded.</Trans>}
      </p>
    );
  }

  const { data: walletData } = wallet;
  const { data: overviewData } = overview;
  const allTransactions = transactions.data.transactions;
  const dueItems = allTransactions.filter(
    (item) => item.status === "PENDING" && item.dueDate <= overviewData.accountLocalToday,
  );
  const projection = calculateCashflowProjection({
    currency: walletData.currency,
    currentBalanceMinor: overviewData.currentBalanceMinor,
    today: overviewData.accountLocalToday,
    horizonDays: 30,
    transactions: allTransactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      expectedAmountMinor: transaction.expectedAmountMinor,
      dueDate: transaction.dueDate,
      status: transaction.status,
      ...(transaction.occurrenceId ? { occurrenceId: transaction.occurrenceId } : {}),
    })),
    recurrences: recurrences.data.map((recurrence) => ({
      id: recurrence.id,
      type: recurrence.type,
      expectedAmountMinor: recurrence.expectedAmountMinor,
      frequency: recurrence.frequency,
      startDate: recurrence.startDate,
      anchorDate: recurrence.anchorDate,
      status: recurrence.status,
      ...(recurrence.twiceMonthlyDays ? { twiceMonthlyDays: recurrence.twiceMonthlyDays } : {}),
      ...(recurrence.endDate ? { endDate: recurrence.endDate } : {}),
    })),
  });
  const activeTransaction = allTransactions.find((item) => item.id === actionId);

  function calculateRunway(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunwayError(false);
    try {
      const result = calculateFinancialRunway({
        currency: walletData.currency,
        availableFundsMinor: Math.max(overviewData.freeBalanceMinor, 0),
        monthlyEssentialExpensesMinor: parseAmountToMinorUnits(monthlyCost),
      });
      setRunwayDays(result.estimatedDays);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      setRunwayDays(null);
      setRunwayError(true);
    }
  }

  return (
    <section>
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
            <Trans>Financial overview</Trans>
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-emerald-950">
            <Trans>Your plan</Trans>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            <Trans>Current balance and estimates are based on your saved movements.</Trans>
          </p>
        </div>
        <Button type="button" onClick={() => setFormOpen(true)}>
          <Plus aria-hidden="true" className="size-4" />
          <Trans>Add movement</Trans>
        </Button>
      </header>

      <DashboardStatusCards wallet={walletData} overview={overviewData} />

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-bold text-emerald-950">
              <Trans>Daily budget horizon</Trans>
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              <Trans>
                The next future income is selected automatically. You can choose another date.
              </Trans>
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="budget-target">
              <Trans>Reference date</Trans>
            </Label>
            <Input
              id="budget-target"
              type="date"
              min={overviewData.accountLocalToday}
              value={targetDate ?? overviewData.targetDate ?? ""}
              onChange={(event) =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    targetDate: event.currentTarget.value || undefined,
                  }),
                })
              }
            />
          </div>
        </div>
        {overviewData.status === "NEEDS_TARGET" && !targetDate ? (
          <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
            <Trans>
              No future income is scheduled. Choose a future date to calculate your estimate.
            </Trans>
          </p>
        ) : (
          <p className="mt-4 text-sm text-slate-700">
            <Trans>
              Estimated available per day:{" "}
              {overviewData.dailyBudgetMinor === null ? (
                <Trans>no eligible days</Trans>
              ) : (
                formatMoney(
                  overviewData.dailyBudgetMinor,
                  walletData.currency,
                  document.documentElement.lang,
                )
              )}
              {" · "}
              {overviewData.eligibleSpendingDays}{" "}
              {overviewData.eligibleSpendingDays === 1 ? (
                <Trans>eligible day</Trans>
              ) : (
                <Trans>eligible days</Trans>
              )}
            </Trans>
          </p>
        )}
        {overviewData.deficitMinor > 0 && (
          <p role="status" className="mt-3 rounded-xl bg-red-50 p-4 font-semibold text-red-800">
            <Trans>
              {formatMoney(
                overviewData.deficitMinor,
                walletData.currency,
                document.documentElement.lang,
              )}{" "}
              short to cover bills and reserve.
            </Trans>
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
        <ProjectionChart points={projection} currency={walletData.currency} />
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-emerald-950">
            <Trans>Financial runway</Trans>
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            <Trans>
              Estimate how long the available balance could last using your own monthly cost.
            </Trans>
          </p>
          <form onSubmit={calculateRunway} className="mt-4 space-y-3">
            <Label htmlFor="monthly-essential-cost">
              <Trans>Monthly essential expenses</Trans>
            </Label>
            <Input
              id="monthly-essential-cost"
              type="number"
              min="0"
              step="0.01"
              value={monthlyCost}
              onChange={(event) => setMonthlyCost(event.currentTarget.value)}
              required
            />
            {runwayError && (
              <p role="alert" className="text-sm text-red-700">
                <Trans>Enter a valid monthly amount.</Trans>
              </p>
            )}
            <Button type="submit" variant="outline">
              <Trans>Estimate runway</Trans>
            </Button>
          </form>
          {runwayDays !== null && (
            <p aria-live="polite" className="mt-4 text-2xl font-extrabold text-emerald-800">
              <Trans>{runwayDays} days</Trans>
            </p>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-emerald-950">
            <Trans>Needs confirmation</Trans>
          </h2>
          <Link
            to="/app/transactions"
            search={{ status: "OVERDUE" }}
            className="inline-flex items-center gap-1 text-sm font-bold text-emerald-800"
          >
            <Trans>View all</Trans>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        {dueItems.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            <Trans>No due movements need confirmation.</Trans>
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {dueItems.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    <MovementDescription type={item.type} description={item.description} />
                  </p>
                  <p className="text-sm text-slate-600">
                    {item.type === "income" ? <Trans>Income</Trans> : <Trans>Expense</Trans>}
                    {" · "}
                    {item.dueDate}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-slate-900">
                    {formatMoney(
                      item.expectedAmountMinor,
                      walletData.currency,
                      document.documentElement.lang,
                    )}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setActionId(item.id);
                      setAction("confirm");
                    }}
                  >
                    <Trans>Confirm</Trans>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 flex flex-col justify-between gap-3 rounded-2xl bg-emerald-950 p-5 text-white sm:flex-row sm:items-center">
        <p>
          <Trans>Need to plan a one-time purchase or delayed payment?</Trans>
        </p>
        <Link to="/tools" className="inline-flex items-center gap-2 font-bold text-white underline">
          <Trans>Open free calculators</Trans>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>

      <TransactionForm open={formOpen} onOpenChange={setFormOpen} uid={uid} wallet={walletData} />
      {action && activeTransaction && (
        <TransactionActionDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setAction(null);
              setActionId(null);
            }
          }}
          uid={uid}
          wallet={walletData}
          transaction={activeTransaction}
          action={action}
        />
      )}
    </section>
  );
}

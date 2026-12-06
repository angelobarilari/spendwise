import { Trans } from "@lingui/react/macro";
import { transactionStatusFilterSchema } from "@spendwise/contracts";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Skeleton } from "../../../components/ui/Skeleton";
import { Select } from "../../../components/ui/select";
import { useAuthSession } from "../../auth/auth-session";
import { useWalletQuery } from "../../wallets/api";
import { formatCivilDate } from "../../../lib/date";
import { formatMoney } from "../../../lib/money";
import { useTransactionsQuery } from "../api";
import { TransactionActionDialog } from "../components/transaction-action-dialog/TransactionActionDialog";
import { MovementDescription } from "../components/MovementDescription";
import { TransactionStatusBadge } from "../components/transaction-status-badge/TransactionStatusBadge";
import type { TransactionAction } from "../schemas/transaction-action-form-schema";
import { TransactionForm } from "../components/transaction-form/TransactionForm";
import { transactionsRoute } from "../../../routes/transactions-route";

export function TransactionsPage() {
  const { user } = useAuthSession();
  const status = transactionsRoute.useSearch().status;
  const navigate = transactionsRoute.useNavigate();
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [action, setAction] = useState<TransactionAction | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const uid = user?.id ?? "";
  const transactions = useTransactionsQuery(uid, status);
  const wallet = useWalletQuery(uid);

  if (!user) return null;
  const walletData = wallet.data;
  const transactionsData = transactions.data?.transactions ?? [];
  const editing = transactionsData.find((item) => item.id === editingId);
  const actionTransaction = transactionsData.find((item) => item.id === actionId);

  function showAction(id: string, selectedAction: TransactionAction) {
    setActionId(id);
    setAction(selectedAction);
  }

  function closeAction(open: boolean) {
    if (!open) {
      setAction(null);
      setActionId(null);
    }
  }

  return (
    <section>
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
            <Trans>Your account</Trans>
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-emerald-950">
            <Trans>Transactions</Trans>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            <Trans>Plan expected movements and record what actually happened.</Trans>
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditingId(null);
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <Trans>Add movement</Trans>
        </Button>
      </header>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {transactionsData.length} <Trans>movements</Trans>
        </p>
        <label
          htmlFor="transaction-status-filter"
          className="flex items-center gap-2 text-sm font-semibold text-slate-700"
        >
          <span>
            <Trans>Filter</Trans>
          </span>
          <Select
            id="transaction-status-filter"
            containerClassName="w-auto shrink-0"
            className="w-auto shrink-0"
            value={status ?? ""}
            onChange={(event) => {
              const parsedStatus = transactionStatusFilterSchema.safeParse(
                event.currentTarget.value,
              );
              const nextStatus = parsedStatus.success ? parsedStatus.data : undefined;
              void navigate({
                search: (previous) => ({
                  ...previous,
                  status: nextStatus,
                }),
              });
            }}
          >
            <option value="">
              <Trans>All statuses</Trans>
            </option>
            <option value="PENDING">
              <Trans>Pending</Trans>
            </option>
            <option value="OVERDUE">
              <Trans>Needs confirmation</Trans>
            </option>
            <option value="CONFIRMED">
              <Trans>Confirmed</Trans>
            </option>
            <option value="CANCELED">
              <Trans>Canceled</Trans>
            </option>
          </Select>
        </label>
      </div>

      {transactions.isPending ? (
        <div aria-busy="true" className="mt-6 space-y-3">
          <p role="status" className="sr-only">
            <Trans>Loading transactions…</Trans>
          </p>
          <div aria-hidden="true" className="space-y-3">
            {Array.from({ length: 4 }, (_, index) => `transaction-${index + 1}`).map((key) => (
              <div
                key={key}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="w-full max-w-sm space-y-3">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
                <Skeleton className="h-6 w-24" />
              </div>
            ))}
          </div>
        </div>
      ) : transactions.isError ? (
        <p role="alert" className="mt-6 rounded-2xl bg-red-50 p-6 text-red-800">
          {transactions.error.message}
        </p>
      ) : transactionsData.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="font-bold text-emerald-950">
            <Trans>No movements yet</Trans>
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            <Trans>Add an income or expense to start your plan.</Trans>
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {transactionsData.map((transaction) => {
            const amount = transaction.confirmedAmountMinor ?? transaction.expectedAmountMinor;
            const date = transaction.effectiveDate ?? transaction.dueDate;
            return (
              <li
                key={transaction.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-bold text-emerald-950">
                        <MovementDescription
                          type={transaction.type}
                          description={transaction.description}
                        />
                      </h2>
                      <TransactionStatusBadge status={transaction.displayStatus} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {transaction.type === "income" ? (
                        <Trans>Income</Trans>
                      ) : (
                        <Trans>Expense</Trans>
                      )}
                      {" · "}
                      <time dateTime={date}>
                        {formatCivilDate(date, document.documentElement.lang, {
                          dateStyle: "medium",
                        })}
                      </time>
                    </p>
                  </div>
                  <p
                    className={`text-lg font-extrabold ${transaction.type === "income" ? "text-emerald-800" : "text-slate-900"}`}
                  >
                    {transaction.type === "income" ? "+" : "−"}
                    {walletData
                      ? formatMoney(amount, walletData.currency, document.documentElement.lang)
                      : ""}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {transaction.status === "PENDING" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => showAction(transaction.id, "confirm")}
                      >
                        <Trans>Confirm</Trans>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingId(transaction.id);
                          setFormOpen(true);
                        }}
                      >
                        <Trans>Edit</Trans>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => showAction(transaction.id, "reschedule")}
                      >
                        <Trans>Reschedule</Trans>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => showAction(transaction.id, "cancel")}
                      >
                        <Trans>Cancel</Trans>
                      </Button>
                    </>
                  )}
                  {transaction.status === "CONFIRMED" && !transaction.reversedByAdjustmentId && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => showAction(transaction.id, "correct")}
                      >
                        <Trans>Correct</Trans>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => showAction(transaction.id, "reverse")}
                      >
                        <Trans>Void confirmation</Trans>
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {walletData && (
        <TransactionForm
          open={formOpen}
          onOpenChange={setFormOpen}
          uid={uid}
          wallet={walletData}
          {...(editing ? { transaction: editing } : {})}
        />
      )}
      {walletData && action && actionTransaction && (
        <TransactionActionDialog
          open={Boolean(action)}
          onOpenChange={closeAction}
          uid={uid}
          wallet={walletData}
          transaction={actionTransaction}
          action={action}
        />
      )}
    </section>
  );
}

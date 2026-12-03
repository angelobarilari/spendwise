import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import type { TransactionView, Wallet } from "@spendwise/contracts";
import { Button } from "../../../../components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { formatMoney } from "../../../../lib/money";
import { useTransactionsQuery } from "../../api";
import { TransactionActionDialog } from "../transaction-action-dialog/TransactionActionDialog";
import type { TransactionAction } from "../../schemas/transaction-action-form-schema";

export function DueReminderHost({ uid, wallet }: { uid: string; wallet: Wallet }) {
  const transactions = useTransactionsQuery(uid);
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed(uid));
  const [action, setAction] = useState<TransactionAction | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => setDismissed(readDismissed(uid)), [uid]);
  const today = transactions.data?.accountLocalToday;
  const dueItems =
    today === undefined
      ? []
      : (transactions.data?.transactions ?? []).filter(
          (item) => item.status === "PENDING" && item.dueDate <= today && !dismissed.has(item.id),
        );
  const active = dueItems[0];
  const selected = transactions.data?.transactions.find((item) => item.id === selectedId);

  function dismiss(item: TransactionView) {
    sessionStorage.setItem(`spendwise:dismissed-due:${uid}:${item.id}`, "true");
    setDismissed((previous) => new Set(previous).add(item.id));
  }

  function selectAction(item: TransactionView, selectedAction: TransactionAction) {
    setSelectedId(item.id);
    setAction(selectedAction);
  }

  function closeAction(open: boolean) {
    if (!open) {
      if (selected) dismiss(selected);
      setAction(null);
      setSelectedId(null);
    }
  }

  return (
    <>
      {active && !action && (
        <DialogRoot
          open
          onOpenChange={(open) => {
            if (!open) dismiss(active);
          }}
        >
          <DialogContent>
            <DialogTitle className="text-xl font-extrabold text-emerald-950">
              <Trans>Does this movement still need attention?</Trans>
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
              <Trans>
                Due today or overdue items stay pending until you confirm or reschedule them.
              </Trans>
            </DialogDescription>
            <div className="mt-4 rounded-2xl bg-amber-50 p-4">
              <p className="font-bold text-amber-950">{active.description}</p>
              <p className="mt-1 text-sm text-amber-900">
                {active.type === "income" ? (
                  <Trans>Expected income</Trans>
                ) : (
                  <Trans>Expected expense</Trans>
                )}
                {" · "}
                {formatMoney(
                  active.expectedAmountMinor,
                  wallet.currency,
                  document.documentElement.lang,
                )}
              </p>
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <Button type="button" onClick={() => selectAction(active, "confirm")}>
                {active.type === "income" ? (
                  <Trans>Confirm received</Trans>
                ) : (
                  <Trans>Confirm paid</Trans>
                )}
              </Button>
              <Button type="button" variant="outline" onClick={() => dismiss(active)}>
                <Trans>Not yet</Trans>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => selectAction(active, "reschedule")}
              >
                <Trans>Reschedule</Trans>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => selectAction(active, "cancel")}
              >
                <Trans>Cancel pending movement</Trans>
              </Button>
            </div>
          </DialogContent>
        </DialogRoot>
      )}
      {selected && action && (
        <TransactionActionDialog
          open
          onOpenChange={closeAction}
          uid={uid}
          wallet={wallet}
          transaction={selected}
          action={action}
          onComplete={() => dismiss(selected)}
        />
      )}
    </>
  );
}

function readDismissed(uid: string): Set<string> {
  const prefix = `spendwise:dismissed-due:${uid}:`;
  const dismissed = new Set<string>();
  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const key = window.sessionStorage.key(index);
    if (key?.startsWith(prefix)) dismissed.add(key.slice(prefix.length));
  }
  return dismissed;
}

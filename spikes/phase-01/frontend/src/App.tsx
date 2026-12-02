import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { DaysRemaining } from "./features/dashboard/DaysRemaining";
import { LocaleSwitcher } from "./features/localization/LocaleSwitcher";
import { ConfirmationForm } from "./features/transactions/confirmation-form/ConfirmationForm";
import {
  ReminderDialog,
  type ReminderAction,
} from "./features/transactions/reminder-dialog/ReminderDialog";
import { TransactionForm } from "./features/transactions/transaction-form/TransactionForm";

export function App() {
  const [reminderAction, setReminderAction] = useState<ReminderAction | null>(null);

  return (
    <main className="mx-auto grid w-full max-w-3xl gap-5 px-4 py-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-900/70">
            <Trans>Phase 1 compatibility prototype</Trans>
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
            <Trans>Spendwise</Trans>
          </h1>
        </div>
        <LocaleSwitcher />
      </header>
      <p className="max-w-2xl leading-relaxed text-slate-700">
        <Trans>
          Test transaction creation, editing, validation, accessible reminders, and English or
          Portuguese language switching.
        </Trans>
      </p>
      <DaysRemaining days={7} />
      <TransactionForm onSave={async () => ({ status: "saved" })} />
      <ConfirmationForm
        direction="INCOME"
        onConfirm={async () => ({
          status: "conflict",
          message: "The transaction changed. Your draft is still here.",
        })}
      />
      <ReminderDialog direction="INCOME" onAction={setReminderAction} />
      {reminderAction && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950"
        >
          <Trans>Selected reminder outcome:</Trans> {reminderAction.type}
        </p>
      )}
    </main>
  );
}

import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { ConfirmationForm } from "./components/ConfirmationForm";
import { DaysRemaining } from "./components/DaysRemaining";
import { LocaleSwitcher } from "./components/LocaleSwitcher";
import { ReminderDialog, type ReminderAction } from "./components/ReminderDialog";
import { TransactionForm } from "./components/TransactionForm";

export function App() {
  const [reminderAction, setReminderAction] = useState<ReminderAction | null>(null);

  return (
    <main className="page-shell">
      <header className="page-header">
        <div>
          <p className="eyebrow"><Trans>Phase 1 compatibility prototype</Trans></p>
          <h1><Trans>Spendwise</Trans></h1>
        </div>
        <LocaleSwitcher />
      </header>
      <p className="intro">
        <Trans>Test transaction creation, editing, validation, accessible reminders, and English or Portuguese language switching.</Trans>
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
        <p role="status">
          <Trans>Selected reminder outcome:</Trans> {reminderAction.type}
        </p>
      )}
    </main>
  );
}

import { Trans } from "@lingui/react/macro";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import type { FormEvent } from "react";
import { civilDate } from "../../../contracts/src/index.mjs";

export type ReminderAction =
  | { type: "confirm" }
  | { type: "not-yet" }
  | { type: "reschedule"; dueDate: string }
  | { type: "cancel" };

interface ReminderDialogProps {
  direction: "INCOME" | "EXPENSE";
  onAction: (action: ReminderAction) => void;
}

export function ReminderDialog({ direction, onAction }: ReminderDialogProps) {
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [dateError, setDateError] = useState(false);

  const selectAction = (action: ReminderAction) => {
    onAction(action);
    setOpen(false);
  };

  const submitReschedule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = civilDate.safeParse(dueDate);
    if (!result.success) {
      setDateError(true);
      return;
    }
    setDateError(false);
    selectAction({ type: "reschedule", dueDate: result.data });
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="secondary-button">
          <Trans>Review due transaction</Trans>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content" aria-describedby="reminder-description">
          <Dialog.Title>
            {direction === "INCOME"
              ? <Trans>Income needs confirmation</Trans>
              : <Trans>Expense needs confirmation</Trans>}
          </Dialog.Title>
          <Dialog.Description id="reminder-description">
            <Trans>A reminder never changes the balance. Confirm only the amount actually received or paid.</Trans>
          </Dialog.Description>
          <button type="button" onClick={() => selectAction({ type: "confirm" })}>
            {direction === "INCOME"
              ? <Trans>Continue to confirm income</Trans>
              : <Trans>Continue to confirm expense</Trans>}
          </button>
          <button type="button" className="secondary-button" onClick={() => selectAction({ type: "not-yet" })}>
            <Trans>Not yet</Trans>
          </button>
          <form onSubmit={submitReschedule}>
            <label htmlFor="reminder-due-date"><Trans>New due date</Trans></label>
            <input
              id="reminder-due-date"
              type="date"
              value={dueDate}
              aria-invalid={Boolean(dateError)}
              aria-describedby={dateError ? "reminder-date-error" : undefined}
              onChange={(event) => {
                setDueDate(event.currentTarget.value);
                setDateError(false);
              }}
            />
            {dateError && (
              <p id="reminder-date-error" role="alert"><Trans>Enter a valid date.</Trans></p>
            )}
            <button type="submit"><Trans>Reschedule</Trans></button>
          </form>
          <button type="button" className="secondary-button" onClick={() => selectAction({ type: "cancel" })}>
            <Trans>Cancel pending transaction</Trans>
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

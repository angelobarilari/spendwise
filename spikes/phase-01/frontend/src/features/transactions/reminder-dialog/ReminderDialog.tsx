import { Trans } from "@lingui/react/macro";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import type { FormEvent } from "react";
import { civilDate } from "../../../../../contracts/src/index.mjs";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";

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
        <Button type="button" variant="secondary">
          <Trans>Review due transaction</Trans>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/55" />
        <Dialog.Content
          className="fixed inset-x-4 top-1/2 z-50 mx-auto grid max-h-[90vh] max-w-lg -translate-y-1/2 gap-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl focus:outline-none"
          aria-describedby="reminder-description"
        >
          <Dialog.Title className="text-xl font-semibold text-slate-950">
            {direction === "INCOME" ? (
              <Trans>Income needs confirmation</Trans>
            ) : (
              <Trans>Expense needs confirmation</Trans>
            )}
          </Dialog.Title>
          <Dialog.Description
            id="reminder-description"
            className="text-sm leading-relaxed text-slate-700"
          >
            <Trans>
              A reminder never changes the balance. Confirm only the amount actually received or
              paid.
            </Trans>
          </Dialog.Description>
          <Button type="button" onClick={() => selectAction({ type: "confirm" })}>
            {direction === "INCOME" ? (
              <Trans>Continue to confirm income</Trans>
            ) : (
              <Trans>Continue to confirm expense</Trans>
            )}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => selectAction({ type: "not-yet" })}
          >
            <Trans>Not yet</Trans>
          </Button>
          <form className="grid gap-3 border-t border-slate-200 pt-4" onSubmit={submitReschedule}>
            <Label className="text-sm font-medium text-slate-800" htmlFor="reminder-due-date">
              <Trans>New due date</Trans>
            </Label>
            <Input
              id="reminder-due-date"
              type="date"
              className="w-full"
              value={dueDate}
              aria-invalid={Boolean(dateError)}
              aria-describedby={dateError ? "reminder-date-error" : undefined}
              onChange={(event) => {
                setDueDate(event.currentTarget.value);
                setDateError(false);
              }}
            />
            {dateError && (
              <p id="reminder-date-error" className="text-sm text-red-700" role="alert">
                <Trans>Enter a valid date.</Trans>
              </p>
            )}
            <Button className="w-full sm:w-fit" type="submit">
              <Trans>Reschedule</Trans>
            </Button>
          </form>
          <Button
            type="button"
            variant="secondary"
            onClick={() => selectAction({ type: "cancel" })}
          >
            <Trans>Cancel pending transaction</Trans>
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import { zodResolver } from "@hookform/resolvers/zod";
import {
  cancelTransactionSchema,
  confirmTransactionSchema,
  correctTransactionSchema,
  rescheduleTransactionSchema,
  reverseTransactionSchema,
  type TransactionView,
  type Wallet,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "../../../../components/ui/button";
import { FieldError } from "../../../../components/ui/field-error";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { Textarea } from "../../../../components/ui/textarea";
import { formatMinorUnitsInput, parseAmountToMinorUnits } from "../../../../lib/money";
import {
  useCancelTransactionMutation,
  useConfirmTransactionMutation,
  useCorrectTransactionMutation,
  useRescheduleTransactionMutation,
  useReverseTransactionMutation,
} from "../../api";
import { MovementDescription } from "../MovementDescription";
import {
  createTransactionActionFormSchema,
  type TransactionAction,
  type TransactionActionFormValues,
} from "../../schemas/transaction-action-form-schema";

type ActionPresentation = {
  title: ReactNode;
  description: (transaction: TransactionView) => ReactNode;
  submitLabel: ReactNode;
};

const actionPresentation: Record<TransactionAction, ActionPresentation> = {
  confirm: {
    title: <Trans>Confirm this movement?</Trans>,
    description: (transaction) =>
      transaction.type === "income" ? (
        <Trans>Enter the amount actually received. Expected and actual values stay separate.</Trans>
      ) : (
        <Trans>Enter the amount actually paid. Expected and actual values stay separate.</Trans>
      ),
    submitLabel: <Trans>Confirm movement</Trans>,
  },
  reschedule: {
    title: <Trans>Choose a new due date</Trans>,
    description: () => <Trans>The movement stays pending until you confirm it.</Trans>,
    submitLabel: <Trans>Reschedule</Trans>,
  },
  cancel: {
    title: <Trans>Cancel this pending movement?</Trans>,
    description: () => <Trans>Only pending movements can be canceled.</Trans>,
    submitLabel: <Trans>Cancel pending movement</Trans>,
  },
  correct: {
    title: <Trans>Correct confirmed details</Trans>,
    description: () => <Trans>The original value is preserved in the audit history.</Trans>,
    submitLabel: <Trans>Save correction</Trans>,
  },
  reverse: {
    title: <Trans>Void this confirmation?</Trans>,
    description: () => (
      <Trans>A linked reversal preserves the original movement and its audit history.</Trans>
    ),
    submitLabel: <Trans>Void confirmation</Trans>,
  },
};

export function TransactionActionDialog({
  open,
  onOpenChange,
  uid,
  wallet,
  transaction,
  action,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uid: string;
  wallet: Wallet;
  transaction: TransactionView;
  action: TransactionAction;
  onComplete?: () => void;
}) {
  const confirm = useConfirmTransactionMutation(uid);
  const reschedule = useRescheduleTransactionMutation(uid);
  const cancel = useCancelTransactionMutation(uid);
  const correct = useCorrectTransactionMutation(uid);
  const reverse = useReverseTransactionMutation(uid);
  const form = useForm<TransactionActionFormValues>({
    resolver: zodResolver(createTransactionActionFormSchema(action, wallet.snapshotLocalDate)),
    defaultValues: initialValues(transaction, action),
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset(initialValues(transaction, action));
  }, [reset, transaction, action, open]);

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root.server");
    const idempotencyKey = crypto.randomUUID();
    const expectedVersion = transaction.version;
    try {
      if (action === "confirm") {
        await confirm.mutateAsync({
          id: transaction.id,
          input: confirmTransactionSchema.parse({
            expectedVersion,
            actualAmountMinor: parseAmountToMinorUnits(values.amount),
            effectiveDate: values.date,
            sameDaySnapshotAcknowledged: values.sameDaySnapshotAcknowledged,
            idempotencyKey,
          }),
        });
      } else if (action === "reschedule") {
        await reschedule.mutateAsync({
          id: transaction.id,
          input: rescheduleTransactionSchema.parse({
            expectedVersion,
            dueDate: values.date,
            idempotencyKey,
          }),
        });
      } else if (action === "cancel") {
        await cancel.mutateAsync({
          id: transaction.id,
          input: cancelTransactionSchema.parse({
            expectedVersion,
            idempotencyKey,
            ...(values.reason.trim() ? { reason: values.reason.trim() } : {}),
          }),
        });
      } else if (action === "correct") {
        await correct.mutateAsync({
          id: transaction.id,
          input: correctTransactionSchema.parse({
            expectedVersion,
            actualAmountMinor: parseAmountToMinorUnits(values.amount),
            effectiveDate: values.date,
            sameDaySnapshotAcknowledged: values.sameDaySnapshotAcknowledged,
            idempotencyKey,
            ...(values.reason.trim() ? { reason: values.reason.trim() } : {}),
          }),
        });
      } else {
        await reverse.mutateAsync({
          id: transaction.id,
          input: reverseTransactionSchema.parse({
            expectedVersion,
            idempotencyKey,
            reason: values.reason.trim(),
          }),
        });
      }
      onComplete?.();
      onOpenChange(false);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      form.setError("root.server", { message: error.message });
    }
  });

  const presentation = actionPresentation[action];
  const description = presentation.description(transaction);
  const isPending =
    confirm.isPending ||
    reschedule.isPending ||
    cancel.isPending ||
    correct.isPending ||
    reverse.isPending;

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-extrabold text-emerald-950">
          {presentation.title}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
          {description}
        </DialogDescription>
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-800">
          <MovementDescription type={transaction.type} description={transaction.description} />
        </p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          {(action === "confirm" || action === "correct") && (
            <div className="space-y-2">
              <Label htmlFor="action-amount">
                {transaction.type === "income" ? (
                  <Trans>Amount received</Trans>
                ) : (
                  <Trans>Amount paid</Trans>
                )}{" "}
                ({wallet.currency})
              </Label>
              <Input
                id="action-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                {...form.register("amount")}
              />
              <FieldError message={form.formState.errors.amount?.message} />
            </div>
          )}
          {(action === "confirm" || action === "reschedule" || action === "correct") && (
            <div className="space-y-2">
              <Label htmlFor="action-date">
                {action === "reschedule" ? (
                  <Trans>New due date</Trans>
                ) : (
                  <Trans>Effective date</Trans>
                )}
              </Label>
              <Input id="action-date" type="date" {...form.register("date")} />
              <FieldError message={form.formState.errors.date?.message} />
            </div>
          )}
          {(action === "confirm" || action === "correct") &&
            form.watch("date") === wallet.snapshotLocalDate && (
              <label
                htmlFor="action-same-day-snapshot-acknowledgment"
                className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
              >
                <Checkbox
                  id="action-same-day-snapshot-acknowledgment"
                  className="mt-1"
                  {...form.register("sameDaySnapshotAcknowledged")}
                />
                <span>
                  <Trans>This happened after the opening balance was recorded.</Trans>
                </span>
              </label>
            )}
          <FieldError message={form.formState.errors.sameDaySnapshotAcknowledged?.message} />
          {(action === "cancel" || action === "correct" || action === "reverse") && (
            <div className="space-y-2">
              <Label htmlFor="action-reason">
                {action === "reverse" ? (
                  <Trans>Reason for voiding</Trans>
                ) : (
                  <Trans>Reason (optional)</Trans>
                )}
              </Label>
              <Textarea id="action-reason" rows={3} maxLength={500} {...form.register("reason")} />
              <FieldError message={form.formState.errors.reason?.message} />
            </div>
          )}
          {form.formState.errors.root?.server && (
            <div className="rounded-xl bg-red-50 p-3 text-red-800">
              <FieldError message={form.formState.errors.root.server.message} />
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              <Trans>Not now</Trans>
            </Button>
            <Button type="submit" disabled={isPending}>
              {presentation.submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

function initialValues(
  transaction: TransactionView,
  action: TransactionAction,
): TransactionActionFormValues {
  return {
    amount: formatMinorUnitsInput(
      transaction.confirmedAmountMinor ?? transaction.expectedAmountMinor,
    ),
    date:
      action === "reschedule"
        ? transaction.dueDate
        : (transaction.effectiveDate ?? transaction.accountLocalToday),
    sameDaySnapshotAcknowledged: false,
    reason: "",
  };
}

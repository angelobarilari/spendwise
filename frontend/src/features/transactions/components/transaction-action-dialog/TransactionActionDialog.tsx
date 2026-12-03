import { zodResolver } from "@hookform/resolvers/zod";
import {
  cancelTransactionSchema,
  civilDateSchema,
  confirmTransactionSchema,
  correctTransactionSchema,
  rescheduleTransactionSchema,
  reverseTransactionSchema,
  type TransactionView,
  type Wallet,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "../../../../components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { parseAmountToMinorUnits } from "../../../../lib/money";
import {
  useCancelTransactionMutation,
  useConfirmTransactionMutation,
  useCorrectTransactionMutation,
  useRescheduleTransactionMutation,
  useReverseTransactionMutation,
} from "../../api";

export type TransactionAction = "confirm" | "reschedule" | "cancel" | "correct" | "reverse";

const moneyInputPattern = /^\d+(?:\.\d{0,2})?$/;

function actionFormSchema(action: TransactionAction, snapshotDate: string) {
  return z
    .object({
      amount: z.string(),
      date: civilDateSchema,
      sameDaySnapshotAcknowledged: z.boolean(),
      reason: z.string().max(500),
    })
    .superRefine((values, context) => {
      if (action === "confirm" || action === "correct") {
        if (!moneyInputPattern.test(values.amount)) {
          context.addIssue({
            code: "custom",
            message: "Enter the actual amount.",
            path: ["amount"],
          });
        }
        if (values.date < snapshotDate) {
          context.addIssue({
            code: "custom",
            message: "A completed movement cannot be dated before the opening snapshot.",
            path: ["date"],
          });
        }
        if (values.date === snapshotDate && !values.sameDaySnapshotAcknowledged) {
          context.addIssue({
            code: "custom",
            message: "Confirm that this movement happened after the opening snapshot.",
            path: ["sameDaySnapshotAcknowledged"],
          });
        }
      }
      if (action === "reverse" && values.reason.trim().length === 0) {
        context.addIssue({
          code: "custom",
          message: "Explain why this confirmation is being voided.",
          path: ["reason"],
        });
      }
    });
}

type FormValues = z.infer<ReturnType<typeof actionFormSchema>>;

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
  const form = useForm<FormValues>({
    resolver: zodResolver(actionFormSchema(action, wallet.snapshotLocalDate)),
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

  const title = getActionTitle(action);
  const description = getActionDescription(action, transaction);
  const isPending =
    confirm.isPending ||
    reschedule.isPending ||
    cancel.isPending ||
    correct.isPending ||
    reverse.isPending;

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-extrabold text-emerald-950">{title}</DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
          {description}
        </DialogDescription>
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-800">
          {transaction.description}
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
              <label className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-emerald-800"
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
              <textarea
                id="action-reason"
                rows={3}
                maxLength={500}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/20"
                {...form.register("reason")}
              />
              <FieldError message={form.formState.errors.reason?.message} />
            </div>
          )}
          {form.formState.errors.root?.server && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
              {form.formState.errors.root.server.message}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              <Trans>Not now</Trans>
            </Button>
            <Button type="submit" disabled={isPending}>
              {action === "confirm" ? (
                <Trans>Confirm movement</Trans>
              ) : action === "reschedule" ? (
                <Trans>Reschedule</Trans>
              ) : action === "cancel" ? (
                <Trans>Cancel pending movement</Trans>
              ) : action === "correct" ? (
                <Trans>Save correction</Trans>
              ) : (
                <Trans>Void confirmation</Trans>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

function initialValues(transaction: TransactionView, action: TransactionAction): FormValues {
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

function formatMinorUnitsInput(amountMinor: number): string {
  const amount = BigInt(amountMinor);
  return `${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`;
}

function getActionTitle(action: TransactionAction) {
  if (action === "confirm") return <Trans>Confirm this movement?</Trans>;
  if (action === "reschedule") return <Trans>Choose a new due date</Trans>;
  if (action === "cancel") return <Trans>Cancel this pending movement?</Trans>;
  if (action === "correct") return <Trans>Correct confirmed details</Trans>;
  return <Trans>Void this confirmation?</Trans>;
}

function getActionDescription(action: TransactionAction, transaction: TransactionView) {
  if (action === "confirm") {
    return transaction.type === "income" ? (
      <Trans>Enter the amount actually received. Expected and actual values stay separate.</Trans>
    ) : (
      <Trans>Enter the amount actually paid. Expected and actual values stay separate.</Trans>
    );
  }
  if (action === "reschedule")
    return <Trans>The movement stays pending until you confirm it.</Trans>;
  if (action === "cancel") return <Trans>Only pending movements can be canceled.</Trans>;
  if (action === "correct")
    return <Trans>The original value is preserved in the audit history.</Trans>;
  return <Trans>A linked reversal preserves the original movement and its audit history.</Trans>;
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null;
}

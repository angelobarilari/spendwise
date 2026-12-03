import { zodResolver } from "@hookform/resolvers/zod";
import { civilDateSchema, type TransactionView, type Wallet } from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { civilDateAt } from "@spendwise/domain";
import { Button } from "../../../../components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { Select } from "../../../../components/ui/select";
import { parseAmountToMinorUnits } from "../../../../lib/money";
import { useCreateTransactionMutation, useUpdateTransactionMutation } from "../../api";

const moneyInputPattern = /^\d+(?:\.\d{0,2})?$/;

function createTransactionFormSchema(snapshotDate: string) {
  return z
    .object({
      type: z.enum(["income", "expense"]),
      description: z.string().trim().min(1).max(160),
      expectedAmount: z.string().regex(moneyInputPattern),
      dueDate: civilDateSchema,
      note: z.string().max(500),
      completed: z.boolean(),
      actualAmount: z.string(),
      effectiveDate: civilDateSchema,
      sameDaySnapshotAcknowledged: z.boolean(),
    })
    .superRefine((values, context) => {
      if (!values.completed) return;
      if (!moneyInputPattern.test(values.actualAmount)) {
        context.addIssue({
          code: "custom",
          message: "Enter the actual amount.",
          path: ["actualAmount"],
        });
      }
      if (values.effectiveDate < snapshotDate) {
        context.addIssue({
          code: "custom",
          message: "A completed movement cannot be dated before the opening snapshot.",
          path: ["effectiveDate"],
        });
      }
      if (values.effectiveDate === snapshotDate && !values.sameDaySnapshotAcknowledged) {
        context.addIssue({
          code: "custom",
          message: "Confirm that this movement happened after the opening snapshot.",
          path: ["sameDaySnapshotAcknowledged"],
        });
      }
    });
}

type FormValues = z.infer<ReturnType<typeof createTransactionFormSchema>>;

export function TransactionForm({
  open,
  onOpenChange,
  uid,
  wallet,
  transaction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uid: string;
  wallet: Wallet;
  transaction?: TransactionView;
}) {
  const createTransaction = useCreateTransactionMutation(uid);
  const updateTransaction = useUpdateTransactionMutation(uid);
  const form = useForm<FormValues>({
    resolver: zodResolver(createTransactionFormSchema(wallet.snapshotLocalDate)),
    defaultValues: initialValues(transaction, wallet.timeZone),
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset(initialValues(transaction, wallet.timeZone));
  }, [reset, transaction, open, wallet.timeZone]);

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root.server");
    try {
      const expectedAmountMinor = parseAmountToMinorUnits(values.expectedAmount);
      if (transaction) {
        await updateTransaction.mutateAsync({
          id: transaction.id,
          input: {
            idempotencyKey: crypto.randomUUID(),
            expectedVersion: transaction.version,
            type: values.type,
            description: values.description,
            expectedAmountMinor,
            dueDate: values.dueDate,
            note: values.note || null,
          },
        });
      } else {
        const status = values.completed ? "CONFIRMED" : "PENDING";
        await createTransaction.mutateAsync({
          id: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
          type: values.type,
          description: values.description,
          expectedAmountMinor,
          currency: wallet.currency,
          dueDate: values.dueDate,
          status,
          ...(values.completed
            ? {
                confirmedAmountMinor: parseAmountToMinorUnits(values.actualAmount),
                effectiveDate: values.effectiveDate,
                sameDaySnapshotAcknowledged: values.sameDaySnapshotAcknowledged,
              }
            : {}),
          ...(values.note ? { note: values.note } : {}),
        });
      }
      onOpenChange(false);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      form.setError("root.server", { message: error.message });
    }
  });

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-extrabold text-emerald-950">
          {transaction ? <Trans>Edit planned movement</Trans> : <Trans>Add a movement</Trans>}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
          <Trans>
            Planned amounts do not change your current balance. A completed movement records the
            actual amount and date.
          </Trans>
        </DialogDescription>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="transaction-type">
              <Trans>Movement type</Trans>
            </Label>
            <Select id="transaction-type" {...form.register("type")}>
              <option value="expense">
                <Trans>Expense</Trans>
              </option>
              <option value="income">
                <Trans>Income</Trans>
              </option>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transaction-description">
              <Trans>Description</Trans>
            </Label>
            <Input id="transaction-description" maxLength={160} {...form.register("description")} />
            <FieldError message={form.formState.errors.description?.message} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="expected-amount">
                <Trans>Expected amount</Trans> ({wallet.currency})
              </Label>
              <Input
                id="expected-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                {...form.register("expectedAmount")}
              />
              <FieldError message={form.formState.errors.expectedAmount?.message} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="due-date">
                <Trans>Due date</Trans>
              </Label>
              <Input id="due-date" type="date" {...form.register("dueDate")} />
              <FieldError message={form.formState.errors.dueDate?.message} />
            </div>
          </div>
          {!transaction && (
            <label className="flex items-start gap-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-emerald-800"
                {...form.register("completed")}
              />
              <span>
                <span className="block font-semibold">
                  <Trans>This movement already happened</Trans>
                </span>
                <span className="mt-1 block text-emerald-900">
                  <Trans>Record the amount received or paid and its effective date.</Trans>
                </span>
              </span>
            </label>
          )}
          {!transaction && form.watch("completed") && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="actual-amount">
                    {form.watch("type") === "income" ? (
                      <Trans>Amount received</Trans>
                    ) : (
                      <Trans>Amount paid</Trans>
                    )}
                  </Label>
                  <Input
                    id="actual-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    {...form.register("actualAmount")}
                  />
                  <FieldError message={form.formState.errors.actualAmount?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="effective-date">
                    <Trans>Effective date</Trans>
                  </Label>
                  <Input id="effective-date" type="date" {...form.register("effectiveDate")} />
                  <FieldError message={form.formState.errors.effectiveDate?.message} />
                </div>
              </div>
              {form.watch("effectiveDate") === wallet.snapshotLocalDate && (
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
            </>
          )}
          <div className="space-y-2">
            <Label htmlFor="transaction-note">
              <Trans>Note (optional)</Trans>
            </Label>
            <textarea
              id="transaction-note"
              maxLength={500}
              rows={2}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/20"
              {...form.register("note")}
            />
          </div>
          {form.formState.errors.root?.server && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
              {form.formState.errors.root.server.message}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              <Trans>Keep editing later</Trans>
            </Button>
            <Button
              type="submit"
              disabled={createTransaction.isPending || updateTransaction.isPending}
            >
              <Trans>Save movement</Trans>
            </Button>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

function initialValues(transaction: TransactionView | undefined, timeZone: string): FormValues {
  const today = civilDateAt(new Date(), timeZone);
  return {
    type: transaction?.type ?? "expense",
    description: transaction?.description ?? "",
    expectedAmount: transaction ? formatMinorUnitsInput(transaction.expectedAmountMinor) : "",
    dueDate: transaction?.dueDate ?? today,
    note: transaction?.note ?? "",
    completed: false,
    actualAmount: transaction?.confirmedAmountMinor
      ? formatMinorUnitsInput(transaction.confirmedAmountMinor)
      : "",
    effectiveDate: transaction?.effectiveDate ?? today,
    sameDaySnapshotAcknowledged: false,
  };
}

function formatMinorUnitsInput(amountMinor: number): string {
  const amount = BigInt(amountMinor);
  const absolute = amount < 0n ? -amount : amount;
  return `${amount < 0n ? "-" : ""}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null;
}

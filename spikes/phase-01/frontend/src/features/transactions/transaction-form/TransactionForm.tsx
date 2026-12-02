import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import {
  createTransactionSchema,
  transactionDetailsSchema,
  updatePendingTransactionSchema,
} from "../../../../../contracts/src/index.mjs";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Select } from "../../../components/ui/select";

type TransactionDetails = z.infer<typeof transactionDetailsSchema>;
type TransactionPayload =
  z.infer<typeof createTransactionSchema> | z.infer<typeof updatePendingTransactionSchema>;
type SaveResult = { status: "saved" } | { status: "conflict"; message: string };

interface ExistingTransaction extends TransactionDetails {
  id: string;
  version: number;
}

interface TransactionFormProps {
  transaction?: ExistingTransaction;
  onSave: (payload: TransactionPayload) => Promise<SaveResult>;
}

export function TransactionForm({ transaction, onSave }: TransactionFormProps) {
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    setError,
  } = useForm<TransactionDetails>({
    resolver: zodResolver(transactionDetailsSchema),
    defaultValues: transaction
      ? {
          direction: transaction.direction,
          expectedAmountMinor: transaction.expectedAmountMinor,
          dueDate: transaction.dueDate,
        }
      : {
          direction: "EXPENSE",
          expectedAmountMinor: 5000,
          dueDate: "2026-12-10",
        },
  });

  const submit = handleSubmit(async (values) => {
    const idempotencyKey = crypto.randomUUID();
    const payload = transaction
      ? updatePendingTransactionSchema.parse({
          ...values,
          idempotencyKey,
          expectedVersion: transaction.version,
        })
      : createTransactionSchema.parse({ ...values, idempotencyKey });
    const result = await onSave(payload);
    if (result.status === "conflict") {
      setError("root.server", { type: "server", message: result.message });
    }
  });

  return (
    <form
      className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      onSubmit={submit}
      noValidate
    >
      <h2 className="text-lg font-semibold text-slate-950">
        {transaction ? <Trans>Edit pending transaction</Trans> : <Trans>Add transaction</Trans>}
      </h2>
      <Label className="text-sm font-medium text-slate-800" htmlFor="direction">
        <Trans>Type</Trans>
      </Label>
      <Select id="direction" className="w-full" {...register("direction")}>
        <option value="INCOME">
          <Trans>Income</Trans>
        </option>
        <option value="EXPENSE">
          <Trans>Expense</Trans>
        </option>
      </Select>
      <Label className="text-sm font-medium text-slate-800" htmlFor="expectedAmountMinor">
        <Trans>Expected amount in minor units</Trans>
      </Label>
      <Input
        id="expectedAmountMinor"
        type="number"
        inputMode="numeric"
        className="w-full"
        aria-invalid={Boolean(errors.expectedAmountMinor)}
        aria-describedby={errors.expectedAmountMinor ? "expected-amount-error" : undefined}
        {...register("expectedAmountMinor", { valueAsNumber: true })}
      />
      {errors.expectedAmountMinor && (
        <p id="expected-amount-error" className="text-sm text-red-700" role="alert">
          {errors.expectedAmountMinor.message}
        </p>
      )}
      <Label className="text-sm font-medium text-slate-800" htmlFor="dueDate">
        <Trans>Due date</Trans>
      </Label>
      <Input
        id="dueDate"
        type="date"
        className="w-full"
        aria-invalid={Boolean(errors.dueDate)}
        aria-describedby={errors.dueDate ? "due-date-error" : undefined}
        {...register("dueDate")}
      />
      {errors.dueDate && (
        <p id="due-date-error" className="text-sm text-red-700" role="alert">
          {errors.dueDate.message}
        </p>
      )}
      {errors.root?.server && (
        <p className="text-sm text-red-700" role="alert">
          {errors.root.server.message}
        </p>
      )}
      <Button className="mt-1 w-full sm:w-fit" type="submit" disabled={isSubmitting}>
        {transaction ? <Trans>Save changes</Trans> : <Trans>Create transaction</Trans>}
      </Button>
    </form>
  );
}

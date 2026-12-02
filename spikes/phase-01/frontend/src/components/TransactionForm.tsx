import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { Label } from "@radix-ui/react-label";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import {
  createTransactionSchema,
  transactionDetailsSchema,
  updatePendingTransactionSchema,
} from "../../../contracts/src/index.mjs";

type TransactionDetails = z.infer<typeof transactionDetailsSchema>;
type TransactionPayload =
  | z.infer<typeof createTransactionSchema>
  | z.infer<typeof updatePendingTransactionSchema>;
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
    <form className="card form-stack" onSubmit={submit} noValidate>
      <h2>{transaction ? <Trans>Edit pending transaction</Trans> : <Trans>Add transaction</Trans>}</h2>
      <Label htmlFor="direction"><Trans>Type</Trans></Label>
      <select id="direction" {...register("direction")}>
        <option value="INCOME"><Trans>Income</Trans></option>
        <option value="EXPENSE"><Trans>Expense</Trans></option>
      </select>
      <Label htmlFor="expectedAmountMinor"><Trans>Expected amount in minor units</Trans></Label>
      <input
        id="expectedAmountMinor"
        type="number"
        inputMode="numeric"
        aria-invalid={Boolean(errors.expectedAmountMinor)}
        aria-describedby={errors.expectedAmountMinor ? "expected-amount-error" : undefined}
        {...register("expectedAmountMinor", { valueAsNumber: true })}
      />
      {errors.expectedAmountMinor && (
        <p id="expected-amount-error" role="alert">{errors.expectedAmountMinor.message}</p>
      )}
      <Label htmlFor="dueDate"><Trans>Due date</Trans></Label>
      <input
        id="dueDate"
        type="date"
        aria-invalid={Boolean(errors.dueDate)}
        aria-describedby={errors.dueDate ? "due-date-error" : undefined}
        {...register("dueDate")}
      />
      {errors.dueDate && <p id="due-date-error" role="alert">{errors.dueDate.message}</p>}
      {errors.root?.server && <p role="alert">{errors.root.server.message}</p>}
      <button type="submit" disabled={isSubmitting}>
        {transaction ? <Trans>Save changes</Trans> : <Trans>Create transaction</Trans>}
      </button>
    </form>
  );
}

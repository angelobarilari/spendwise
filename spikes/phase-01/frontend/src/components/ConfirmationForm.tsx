import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { Label } from "@radix-ui/react-label";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { confirmSchema } from "../../../contracts/src/index.mjs";

type ConfirmationInput = z.infer<typeof confirmSchema>;
type ConfirmationResult =
  | { status: "saved" }
  | { status: "conflict"; message: string };

interface ConfirmationFormProps {
  direction?: "INCOME" | "EXPENSE";
  onConfirm: (input: ConfirmationInput) => Promise<ConfirmationResult>;
}

export function ConfirmationForm({ direction = "EXPENSE", onConfirm }: ConfirmationFormProps) {
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    setError,
  } = useForm<ConfirmationInput>({
    resolver: zodResolver(confirmSchema),
    defaultValues: {
      idempotencyKey: "confirm-demo-01",
      expectedVersion: 1,
      actualAmountMinor: 5000,
      effectiveDate: "2026-12-01",
      sameDaySnapshotAcknowledged: false,
    },
  });

  const submit = handleSubmit(async (input) => {
    const result = await onConfirm(input);
    if (result.status === "conflict") {
      setError("root.server", { type: "server", message: result.message });
    }
  });

  return (
    <form className="card form-stack" onSubmit={submit} noValidate>
      <h2><Trans>Confirm a transaction</Trans></h2>
      <Label htmlFor="actualAmountMinor">
        {direction === "INCOME"
          ? <Trans>Amount received in minor units</Trans>
          : <Trans>Amount paid in minor units</Trans>}
      </Label>
      <input
        id="actualAmountMinor"
        type="number"
        inputMode="numeric"
        aria-invalid={Boolean(errors.actualAmountMinor)}
        aria-describedby={errors.actualAmountMinor ? "amount-error" : undefined}
        {...register("actualAmountMinor", { valueAsNumber: true })}
      />
      {errors.actualAmountMinor && (
        <p id="amount-error" role="alert">{errors.actualAmountMinor.message}</p>
      )}
      <Label htmlFor="effectiveDate"><Trans>Effective date</Trans></Label>
      <input
        id="effectiveDate"
        type="date"
        aria-invalid={Boolean(errors.effectiveDate)}
        {...register("effectiveDate")}
      />
      <label className="checkbox-row">
        <input type="checkbox" {...register("sameDaySnapshotAcknowledged")} />
        <span><Trans>This happened after the opening snapshot</Trans></span>
      </label>
      {errors.root?.server && <p role="alert">{errors.root.server.message}</p>}
      <button type="submit" disabled={isSubmitting}>
        <Trans>Confirm transaction</Trans>
      </button>
    </form>
  );
}

import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { confirmSchema } from "../../../../../contracts/src/index.mjs";
import { Button } from "../../../components/ui/button";
import { Checkbox } from "../../../components/ui/checkbox";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";

type ConfirmationInput = z.infer<typeof confirmSchema>;
type ConfirmationResult = { status: "saved" } | { status: "conflict"; message: string };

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
    <form
      className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      onSubmit={submit}
      noValidate
    >
      <h2 className="text-lg font-semibold text-slate-950">
        <Trans>Confirm a transaction</Trans>
      </h2>
      <Label className="text-sm font-medium text-slate-800" htmlFor="actualAmountMinor">
        {direction === "INCOME" ? (
          <Trans>Amount received in minor units</Trans>
        ) : (
          <Trans>Amount paid in minor units</Trans>
        )}
      </Label>
      <Input
        id="actualAmountMinor"
        type="number"
        inputMode="numeric"
        className="w-full"
        aria-invalid={Boolean(errors.actualAmountMinor)}
        aria-describedby={errors.actualAmountMinor ? "amount-error" : undefined}
        {...register("actualAmountMinor", { valueAsNumber: true })}
      />
      {errors.actualAmountMinor && (
        <p id="amount-error" className="text-sm text-red-700" role="alert">
          {errors.actualAmountMinor.message}
        </p>
      )}
      <Label className="text-sm font-medium text-slate-800" htmlFor="effectiveDate">
        <Trans>Effective date</Trans>
      </Label>
      <Input
        id="effectiveDate"
        type="date"
        className="w-full"
        aria-invalid={Boolean(errors.effectiveDate)}
        {...register("effectiveDate")}
      />
      <Label className="flex min-h-11 items-center gap-3" htmlFor="sameDaySnapshotAcknowledged">
        <Checkbox id="sameDaySnapshotAcknowledged" {...register("sameDaySnapshotAcknowledged")} />
        <span>
          <Trans>This happened after the opening snapshot</Trans>
        </span>
      </Label>
      {errors.root?.server && (
        <p className="text-sm text-red-700" role="alert">
          {errors.root.server.message}
        </p>
      )}
      <Button className="mt-1 w-full sm:w-fit" type="submit" disabled={isSubmitting}>
        <Trans>Confirm transaction</Trans>
      </Button>
    </form>
  );
}

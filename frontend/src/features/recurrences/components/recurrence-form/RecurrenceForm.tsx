import { zodResolver } from "@hookform/resolvers/zod";
import {
  civilDateSchema,
  createRecurrenceSchema,
  updateRecurrenceSchema,
  type Recurrence,
  type Wallet,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useEffect } from "react";
import { useForm, type UseFormRegister } from "react-hook-form";
import type { ReactNode } from "react";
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
import { useCreateRecurrenceMutation, useUpdateRecurrenceMutation } from "../../api";

const recurrenceFormSchema = z
  .object({
    type: z.enum(["income", "expense"]),
    description: z.string().trim().min(1).max(160),
    expectedAmount: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
    frequency: z.enum(["WEEKLY", "BIWEEKLY", "TWICE_MONTHLY", "MONTHLY"]),
    startDate: civilDateSchema,
    anchorDate: civilDateSchema,
    firstDay: z.string(),
    secondDay: z.string(),
    endDate: z.string(),
    note: z.string().max(500),
  })
  .superRefine((values, context) => {
    if (values.anchorDate < values.startDate) {
      context.addIssue({
        code: "custom",
        message: "The recurrence anchor cannot precede its start date.",
        path: ["anchorDate"],
      });
    }
    if (values.endDate) {
      const endDate = civilDateSchema.safeParse(values.endDate);
      if (!endDate.success || values.endDate < values.startDate) {
        context.addIssue({
          code: "custom",
          message: "Choose an end date on or after the start date.",
          path: ["endDate"],
        });
      }
    }
    if (values.frequency === "TWICE_MONTHLY") {
      const firstDay = Number(values.firstDay);
      const secondDay = Number(values.secondDay);
      if (
        !Number.isInteger(firstDay) ||
        !Number.isInteger(secondDay) ||
        firstDay < 1 ||
        firstDay > 28 ||
        secondDay < 1 ||
        secondDay > 28 ||
        firstDay >= secondDay
      ) {
        context.addIssue({
          code: "custom",
          message: "Choose two different days from 1 through 28, in ascending order.",
          path: ["secondDay"],
        });
      }
    }
  });

type FormValues = z.infer<typeof recurrenceFormSchema>;

export function RecurrenceForm({
  open,
  onOpenChange,
  uid,
  wallet,
  recurrence,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uid: string;
  wallet: Wallet;
  recurrence?: Recurrence;
}) {
  const createRecurrence = useCreateRecurrenceMutation(uid);
  const updateRecurrence = useUpdateRecurrenceMutation(uid);
  const form = useForm<FormValues>({
    resolver: zodResolver(recurrenceFormSchema),
    defaultValues: initialValues(recurrence, wallet.timeZone),
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset(initialValues(recurrence, wallet.timeZone));
  }, [reset, recurrence, open, wallet.timeZone]);

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root.server");
    try {
      const expectedAmountMinor = parseAmountToMinorUnits(values.expectedAmount);
      if (recurrence) {
        await updateRecurrence.mutateAsync({
          id: recurrence.id,
          input: updateRecurrenceSchema.parse({
            idempotencyKey: crypto.randomUUID(),
            expectedVersion: recurrence.version,
            expectedAmountMinor,
            description: values.description,
            endDate: values.endDate || null,
            note: values.note || null,
          }),
        });
      } else {
        const frequency = values.frequency;
        await createRecurrence.mutateAsync(
          createRecurrenceSchema.parse({
            id: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
            type: values.type,
            description: values.description,
            expectedAmountMinor,
            currency: wallet.currency,
            frequency,
            startDate: values.startDate,
            anchorDate: values.anchorDate,
            ...(frequency === "TWICE_MONTHLY"
              ? { twiceMonthlyDays: [Number(values.firstDay), Number(values.secondDay)] }
              : {}),
            ...(values.endDate ? { endDate: values.endDate } : {}),
            ...(values.note ? { note: values.note } : {}),
          }),
        );
      }
      onOpenChange(false);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      form.setError("root.server", { message: error.message });
    }
  });

  const isPending = createRecurrence.isPending || updateRecurrence.isPending;

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="text-xl font-extrabold text-emerald-950">
          {recurrence ? (
            <Trans>Edit recurring movement</Trans>
          ) : (
            <Trans>Add recurring movement</Trans>
          )}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-slate-600">
          <Trans>
            Series changes apply to future pending occurrences. Today and overdue items stay
            individually editable.
          </Trans>
        </DialogDescription>
        <form onSubmit={submit} className="mt-5 space-y-4">
          {!recurrence && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="recurrence-type">
                  <Trans>Movement type</Trans>
                </Label>
                <Select id="recurrence-type" {...form.register("type")}>
                  <option value="expense">
                    <Trans>Expense</Trans>
                  </option>
                  <option value="income">
                    <Trans>Income</Trans>
                  </option>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurrence-frequency">
                  <Trans>Frequency</Trans>
                </Label>
                <Select id="recurrence-frequency" {...form.register("frequency")}>
                  <option value="WEEKLY">
                    <Trans>Weekly</Trans>
                  </option>
                  <option value="BIWEEKLY">
                    <Trans>Every two weeks</Trans>
                  </option>
                  <option value="TWICE_MONTHLY">
                    <Trans>Twice monthly</Trans>
                  </option>
                  <option value="MONTHLY">
                    <Trans>Monthly</Trans>
                  </option>
                </Select>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="recurrence-description">
              <Trans>Description</Trans>
            </Label>
            <Input id="recurrence-description" maxLength={160} {...form.register("description")} />
            <FieldError message={form.formState.errors.description?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="recurrence-amount">
              <Trans>Expected amount</Trans> ({wallet.currency})
            </Label>
            <Input
              id="recurrence-amount"
              type="number"
              min="0.01"
              step="0.01"
              {...form.register("expectedAmount")}
            />
            <FieldError message={form.formState.errors.expectedAmount?.message} />
          </div>
          {!recurrence && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="recurrence-start">
                    <Trans>Start date</Trans>
                  </Label>
                  <Input id="recurrence-start" type="date" {...form.register("startDate")} />
                  <FieldError message={form.formState.errors.startDate?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="recurrence-anchor">
                    <Trans>Anchor date</Trans>
                  </Label>
                  <Input id="recurrence-anchor" type="date" {...form.register("anchorDate")} />
                  <FieldError message={form.formState.errors.anchorDate?.message} />
                </div>
              </div>
              {form.watch("frequency") === "TWICE_MONTHLY" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <DayInput
                    id="recurrence-first-day"
                    label={<Trans>First day of month</Trans>}
                    name="firstDay"
                    register={form.register}
                  />
                  <DayInput
                    id="recurrence-second-day"
                    label={<Trans>Second day of month</Trans>}
                    name="secondDay"
                    register={form.register}
                  />
                  <FieldError message={form.formState.errors.secondDay?.message} />
                </div>
              )}
            </>
          )}
          <div className="space-y-2">
            <Label htmlFor="recurrence-end">
              <Trans>End date (optional)</Trans>
            </Label>
            <Input id="recurrence-end" type="date" {...form.register("endDate")} />
            <FieldError message={form.formState.errors.endDate?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="recurrence-note">
              <Trans>Note (optional)</Trans>
            </Label>
            <textarea
              id="recurrence-note"
              rows={2}
              maxLength={500}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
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
              <Trans>Close</Trans>
            </Button>
            <Button type="submit" disabled={isPending}>
              <Trans>Save recurring movement</Trans>
            </Button>
          </div>
        </form>
      </DialogContent>
    </DialogRoot>
  );
}

function initialValues(recurrence: Recurrence | undefined, timeZone: string): FormValues {
  const today = civilDateAt(new Date(), timeZone);
  return {
    type: recurrence?.type ?? "expense",
    description: recurrence?.description ?? "",
    expectedAmount: recurrence ? minorUnitsInput(recurrence.expectedAmountMinor) : "",
    frequency: recurrence?.frequency ?? "MONTHLY",
    startDate: recurrence?.startDate ?? today,
    anchorDate: recurrence?.anchorDate ?? today,
    firstDay: String(recurrence?.twiceMonthlyDays?.[0] ?? 5),
    secondDay: String(recurrence?.twiceMonthlyDays?.[1] ?? 20),
    endDate: recurrence?.endDate ?? "",
    note: recurrence?.note ?? "",
  };
}

function minorUnitsInput(amount: number): string {
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, "0")}`;
}

function DayInput({
  id,
  label,
  name,
  register,
}: {
  id: string;
  label: ReactNode;
  name: "firstDay" | "secondDay";
  register: UseFormRegister<FormValues>;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min="1" max="28" step="1" {...register(name)} />
    </div>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null;
}

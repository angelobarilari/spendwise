import { zodResolver } from "@hookform/resolvers/zod";
import {
  createRecurrenceSchema,
  updateRecurrenceSchema,
  type Recurrence,
  type Wallet,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { addCivilDays, civilDateAt, recurrenceOccurrencesBetween } from "@spendwise/domain";
import { Button } from "../../../../components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { FieldError } from "../../../../components/ui/field-error";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { Select } from "../../../../components/ui/select";
import { Textarea } from "../../../../components/ui/textarea";
import { formatMinorUnitsInput, parseAmountToMinorUnits } from "../../../../lib/money";
import { useCreateRecurrenceMutation, useUpdateRecurrenceMutation } from "../../api";
import {
  createRecurrenceFormSchema,
  type RecurrenceFormValues,
} from "../../schemas/recurrence-form-schema";
import { RecurrenceDayInput } from "./RecurrenceDayInput";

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
  const today = civilDateAt(new Date(), wallet.timeZone);
  const tomorrow = addCivilDays(today, 1);
  const minimumEditableDate =
    recurrence && recurrence.startDate > tomorrow ? recurrence.startDate : tomorrow;
  const currentNextDate = recurrence ? nextOccurrenceDate(recurrence, today) : undefined;
  const createRecurrence = useCreateRecurrenceMutation(uid);
  const updateRecurrence = useUpdateRecurrenceMutation(uid);
  const form = useForm<RecurrenceFormValues>({
    resolver: zodResolver(
      createRecurrenceFormSchema({
        accountLocalToday: today,
        isEditing: recurrence !== undefined,
        currentNextDate,
      }),
    ),
    defaultValues: initialValues(recurrence, today, currentNextDate),
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset(initialValues(recurrence, today, currentNextDate));
  }, [reset, recurrence, open, today, currentNextDate]);

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root.server");
    try {
      const expectedAmountMinor = parseAmountToMinorUnits(values.expectedAmount);
      if (recurrence) {
        const twiceMonthlyDays = [Number(values.firstDay), Number(values.secondDay)] as const;
        await updateRecurrence.mutateAsync({
          id: recurrence.id,
          input: updateRecurrenceSchema.parse({
            idempotencyKey: crypto.randomUUID(),
            expectedVersion: recurrence.version,
            expectedAmountMinor,
            description: values.description,
            ...(recurrence.frequency !== "TWICE_MONTHLY" && values.anchorDate !== currentNextDate
              ? { anchorDate: values.anchorDate }
              : {}),
            ...(recurrence.frequency === "TWICE_MONTHLY" &&
            (twiceMonthlyDays[0] !== recurrence.twiceMonthlyDays?.[0] ||
              twiceMonthlyDays[1] !== recurrence.twiceMonthlyDays?.[1])
              ? { twiceMonthlyDays }
              : {}),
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
              <Trans>Description (optional)</Trans>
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
                  <Input
                    id="recurrence-anchor"
                    type="date"
                    min={form.watch("startDate")}
                    {...form.register("anchorDate")}
                  />
                  <FieldError message={form.formState.errors.anchorDate?.message} />
                </div>
              </div>
              {form.watch("frequency") === "TWICE_MONTHLY" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <RecurrenceDayInput
                    id="recurrence-first-day"
                    label={<Trans>First day of month</Trans>}
                    name="firstDay"
                    register={form.register}
                  />
                  <RecurrenceDayInput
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
          {recurrence && recurrence.frequency !== "TWICE_MONTHLY" && (
            <div className="space-y-2">
              <Label htmlFor="recurrence-anchor">
                <Trans>Next occurrence date</Trans>
              </Label>
              <Input
                id="recurrence-anchor"
                type="date"
                min={minimumEditableDate}
                {...form.register("anchorDate")}
              />
              <FieldError message={form.formState.errors.anchorDate?.message} />
            </div>
          )}
          {recurrence?.frequency === "TWICE_MONTHLY" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <RecurrenceDayInput
                id="recurrence-first-day"
                label={<Trans>First day of month</Trans>}
                name="firstDay"
                register={form.register}
              />
              <RecurrenceDayInput
                id="recurrence-second-day"
                label={<Trans>Second day of month</Trans>}
                name="secondDay"
                register={form.register}
              />
              <FieldError message={form.formState.errors.secondDay?.message} />
            </div>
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
            <Textarea id="recurrence-note" rows={2} maxLength={500} {...form.register("note")} />
          </div>
          {form.formState.errors.root?.server && (
            <div className="rounded-xl bg-red-50 p-3 text-red-800">
              <FieldError message={form.formState.errors.root.server.message} />
            </div>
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

function initialValues(
  recurrence: Recurrence | undefined,
  today: string,
  currentNextDate: string | undefined,
): RecurrenceFormValues {
  return {
    type: recurrence?.type ?? "expense",
    description: recurrence?.description ?? "",
    expectedAmount: recurrence ? formatMinorUnitsInput(recurrence.expectedAmountMinor) : "",
    frequency: recurrence?.frequency ?? "MONTHLY",
    startDate: recurrence?.startDate ?? today,
    anchorDate: currentNextDate ?? today,
    firstDay: String(recurrence?.twiceMonthlyDays?.[0] ?? 5),
    secondDay: String(recurrence?.twiceMonthlyDays?.[1] ?? 20),
    endDate: recurrence?.endDate ?? "",
    note: recurrence?.note ?? "",
  };
}

function nextOccurrenceDate(recurrence: Recurrence, today: string): string {
  const tomorrow = addCivilDays(today, 1);
  const fromDate = [recurrence.startDate, tomorrow].sort().pop() ?? tomorrow;
  const occurrences = recurrenceOccurrencesBetween({
    seriesId: recurrence.id,
    frequency: recurrence.frequency,
    anchorDate: recurrence.anchorDate,
    ...(recurrence.twiceMonthlyDays === undefined
      ? {}
      : { twiceMonthlyDays: recurrence.twiceMonthlyDays }),
    fromDate,
    toDate: addCivilDays(fromDate, 3660),
    ...(recurrence.endDate === undefined ? {} : { endDate: recurrence.endDate }),
  });
  return occurrences[0]?.date ?? fromDate;
}

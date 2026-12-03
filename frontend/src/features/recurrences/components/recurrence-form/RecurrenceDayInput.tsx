import type { ReactNode } from "react";
import type { UseFormRegister } from "react-hook-form";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import type { RecurrenceFormValues } from "../../schemas/recurrence-form-schema";

export function RecurrenceDayInput({
  id,
  label,
  name,
  register,
}: {
  id: string;
  label: ReactNode;
  name: "firstDay" | "secondDay";
  register: UseFormRegister<RecurrenceFormValues>;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min="1" max="28" step="1" {...register(name)} />
    </div>
  );
}

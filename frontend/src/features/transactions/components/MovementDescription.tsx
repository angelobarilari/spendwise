import { Trans } from "@lingui/react/macro";

export function MovementDescription({
  type,
  description,
}: {
  type: "income" | "expense";
  description: string;
}) {
  if (description.trim()) return description;
  return type === "income" ? <Trans>Income</Trans> : <Trans>Expense</Trans>;
}

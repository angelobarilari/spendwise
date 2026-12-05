import type { Recurrence } from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import { formatMoney } from "../../../../lib/money";
import { MovementDescription } from "../../../transactions/components/MovementDescription";

const frequencyLabels = {
  WEEKLY: <Trans>Weekly</Trans>,
  BIWEEKLY: <Trans>Every two weeks</Trans>,
  TWICE_MONTHLY: <Trans>Twice monthly</Trans>,
  MONTHLY: <Trans>Monthly</Trans>,
} satisfies Record<Recurrence["frequency"], ReactNode>;

export function RecurrenceRow({
  recurrence,
  currency,
  onEdit,
  onCancel,
}: {
  recurrence: Recurrence;
  currency: Recurrence["currency"];
  onEdit: () => void;
  onCancel: () => void;
}) {
  return (
    <li className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
      <div>
        <p className="font-semibold text-slate-900">
          <MovementDescription type={recurrence.type} description={recurrence.description} />
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {recurrence.type === "income" ? <Trans>Income</Trans> : <Trans>Expense</Trans>}
          {" · "}
          {frequencyLabels[recurrence.frequency]}
          {" · "}
          {formatMoney(recurrence.expectedAmountMinor, currency, document.documentElement.lang)}
          {recurrence.status === "CANCELED" && (
            <>
              {" "}
              · <Trans>Stopped</Trans>
            </>
          )}
        </p>
      </div>
      {recurrence.status === "ACTIVE" && (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onEdit}>
            <Trans>Edit</Trans>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            <Trans>Stop future</Trans>
          </Button>
        </div>
      )}
    </li>
  );
}

import type { TransactionView } from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";

const statusPresentation: Record<
  TransactionView["displayStatus"],
  { label: ReactNode; className: string }
> = {
  PENDING: {
    label: <Trans>Pending</Trans>,
    className: "bg-blue-50 text-blue-900",
  },
  CONFIRMED: {
    label: <Trans>Confirmed</Trans>,
    className: "bg-emerald-100 text-emerald-900",
  },
  CANCELED: {
    label: <Trans>Canceled</Trans>,
    className: "bg-slate-100 text-slate-600",
  },
  OVERDUE: {
    label: <Trans>Needs confirmation</Trans>,
    className: "bg-amber-100 text-amber-950",
  },
};

export function TransactionStatusBadge({ status }: { status: TransactionView["displayStatus"] }) {
  const presentation = statusPresentation[status];

  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${presentation.className}`}>
      {presentation.label}
    </span>
  );
}

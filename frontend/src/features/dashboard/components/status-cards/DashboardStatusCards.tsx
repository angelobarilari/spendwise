import type { FinancialOverview, Wallet } from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { formatMoney } from "../../../../lib/money";

export function DashboardStatusCards({
  wallet,
  overview,
}: {
  wallet: Wallet;
  overview: FinancialOverview;
}) {
  const locale = document.documentElement.lang;
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatusCard
        label={<Trans>Current balance</Trans>}
        value={formatMoney(overview.currentBalanceMinor, wallet.currency, locale)}
      />
      <StatusCard
        label={<Trans>Reserve</Trans>}
        value={formatMoney(overview.reserveMinor, wallet.currency, locale)}
      />
      <StatusCard
        label={<Trans>Upcoming commitments</Trans>}
        value={formatMoney(overview.commitmentsMinor, wallet.currency, locale)}
      />
      <StatusCard
        label={<Trans>Available after bills and reserve</Trans>}
        value={formatMoney(overview.freeBalanceMinor, wallet.currency, locale)}
        emphasis={overview.freeBalanceMinor < 0}
      />
    </div>
  );
}

function StatusCard({
  label,
  value,
  emphasis = false,
}: {
  label: ReactNode;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <article
      className={`rounded-2xl border p-4 ${emphasis ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}
    >
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</h2>
      <p
        className={`mt-2 text-xl font-extrabold ${emphasis ? "text-red-800" : "text-emerald-950"}`}
      >
        {value}
      </p>
    </article>
  );
}

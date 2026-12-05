import type { FinancialOverview, Wallet } from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { formatMoney } from "../../../../lib/money";
import { DashboardStatusCard } from "./DashboardStatusCard";

export function DashboardStatusCards({
  wallet,
  overview,
}: {
  wallet: Wallet;
  overview: FinancialOverview;
}) {
  const locale = document.documentElement.lang;
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <DashboardStatusCard
        label={<Trans>Current balance</Trans>}
        value={formatMoney(overview.currentBalanceMinor, wallet.currency, locale)}
      />
      <DashboardStatusCard
        label={<Trans>Reserve</Trans>}
        value={formatMoney(overview.reserveMinor, wallet.currency, locale)}
      />
      <DashboardStatusCard
        label={<Trans>Expected income</Trans>}
        value={formatMoney(overview.expectedIncomeMinor, wallet.currency, locale)}
      />
      <DashboardStatusCard
        label={<Trans>Upcoming commitments</Trans>}
        value={formatMoney(overview.commitmentsMinor, wallet.currency, locale)}
      />
      <DashboardStatusCard
        label={<Trans>Available after bills and reserve</Trans>}
        value={formatMoney(overview.freeBalanceMinor, wallet.currency, locale)}
        emphasis={overview.freeBalanceMinor < 0}
      />
    </div>
  );
}

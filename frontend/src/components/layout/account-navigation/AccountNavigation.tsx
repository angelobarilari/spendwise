import { Trans } from "@lingui/react/macro";
import { CalendarDays, ChartNoAxesCombined, Settings, WalletCards } from "lucide-react";
import { AccountNavLink, type AccountNavLinkProps } from "./AccountNavLink";

const navigationItems: readonly AccountNavLinkProps[] = [
  {
    to: "/app/dashboard",
    icon: <ChartNoAxesCombined aria-hidden="true" className="size-4" />,
    label: <Trans>Overview</Trans>,
  },
  {
    to: "/app/transactions",
    icon: <WalletCards aria-hidden="true" className="size-4" />,
    label: <Trans>Transactions</Trans>,
  },
  {
    to: "/app/calendar",
    icon: <CalendarDays aria-hidden="true" className="size-4" />,
    label: <Trans>Calendar</Trans>,
  },
  {
    to: "/app/settings",
    icon: <Settings aria-hidden="true" className="size-4" />,
    label: <Trans>Settings</Trans>,
  },
];

export function AccountNavigation() {
  return (
    <nav aria-label="Account navigation" className="flex items-center gap-1 sm:gap-3">
      {navigationItems.map((item) => (
        <AccountNavLink key={item.to} {...item} />
      ))}
    </nav>
  );
}

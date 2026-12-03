import { Trans } from "@lingui/react/macro";
import { CalendarDays, ChartNoAxesCombined, Settings, WalletCards } from "lucide-react";
import { AccountNavLink, type AccountNavLinkProps } from "./AccountNavLink";

const navigationItems = {
  overview: {
    to: "/app/dashboard",
    icon: <ChartNoAxesCombined aria-hidden="true" className="size-4" />,
    label: <Trans>Overview</Trans>,
  },
  transactions: {
    to: "/app/transactions",
    icon: <WalletCards aria-hidden="true" className="size-4" />,
    label: <Trans>Transactions</Trans>,
  },
  calendar: {
    to: "/app/calendar",
    icon: <CalendarDays aria-hidden="true" className="size-4" />,
    label: <Trans>Calendar</Trans>,
  },
  settings: {
    to: "/app/settings",
    icon: <Settings aria-hidden="true" className="size-4" />,
    label: <Trans>Settings</Trans>,
  },
} satisfies Record<"overview" | "transactions" | "calendar" | "settings", AccountNavLinkProps>;

export function AccountNavigation() {
  return (
    <nav aria-label="Account navigation" className="flex items-center gap-1 sm:gap-3">
      {Object.entries(navigationItems).map(([id, item]) => (
        <AccountNavLink key={id} {...item} />
      ))}
    </nav>
  );
}

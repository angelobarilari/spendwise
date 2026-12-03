import { Trans } from "@lingui/react/macro";
import { CalendarDays, Hourglass, ShoppingBag, Timer, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type CalculatorToolId = "daily-budget" | "affordability" | "runway" | "payment-delay";

type CalculatorTool = {
  icon: LucideIcon;
  title: ReactNode;
  landingDescription: ReactNode;
  description: ReactNode;
};

export const calculatorToolIds = [
  "daily-budget",
  "affordability",
  "runway",
  "payment-delay",
] as const satisfies readonly CalculatorToolId[];

export const calculatorTools: Record<CalculatorToolId, CalculatorTool> = {
  "daily-budget": {
    icon: CalendarDays,
    title: <Trans>Daily budget</Trans>,
    landingDescription: <Trans>How much can I spend until my next income?</Trans>,
    description: <Trans>Estimate a daily amount until your next income.</Trans>,
  },
  affordability: {
    icon: ShoppingBag,
    title: <Trans>Can I afford it?</Trans>,
    landingDescription: <Trans>See the impact of a purchase on your plan.</Trans>,
    description: <Trans>See how a planned purchase changes your budget.</Trans>,
  },
  runway: {
    icon: Hourglass,
    title: <Trans>Financial runway</Trans>,
    landingDescription: <Trans>How long can my money last?</Trans>,
    description: <Trans>Estimate how long your balance could last.</Trans>,
  },
  "payment-delay": {
    icon: Timer,
    title: <Trans>Payment delay</Trans>,
    landingDescription: <Trans>What happens if my income is late?</Trans>,
    description: <Trans>Explore the effect of a delayed payment.</Trans>,
  },
} satisfies Record<string, CalculatorTool>;

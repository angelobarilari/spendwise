import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, Hourglass, ShoppingBag, Timer } from "lucide-react";

const tools = [
  {
    id: "daily-budget",
    icon: CalendarDays,
    title: <Trans>Daily budget</Trans>,
    description: <Trans>Estimate a daily amount until your next income.</Trans>,
  },
  {
    id: "affordability",
    icon: ShoppingBag,
    title: <Trans>Can I afford it?</Trans>,
    description: <Trans>See how a planned purchase changes your budget.</Trans>,
  },
  {
    id: "runway",
    icon: Hourglass,
    title: <Trans>Financial runway</Trans>,
    description: <Trans>Estimate how long your balance could last.</Trans>,
  },
  {
    id: "payment-delay",
    icon: Timer,
    title: <Trans>Payment delay</Trans>,
    description: <Trans>Explore the effect of a delayed payment.</Trans>,
  },
];

export function ToolsPage() {
  return (
    <main className="min-h-screen bg-[#f7f8f5] px-5 py-10 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <Trans>Back to home</Trans>
        </Link>
        <h1 className="mt-8 text-4xl font-extrabold tracking-tight text-emerald-950">
          <Trans>Free financial tools</Trans>
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">
          <Trans>
            Choose a calculator to explore a financial decision using your own assumptions.
          </Trans>
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {tools.map(({ id, icon: Icon, title, description }) => (
            <article key={id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-emerald-950">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              <p className="mt-5 text-sm font-semibold text-emerald-800">
                <Trans>Calculator setup will be added in the next implementation phase.</Trans>
              </p>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}

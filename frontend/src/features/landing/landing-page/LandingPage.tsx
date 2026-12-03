import { Trans } from "@lingui/react/macro";
import { ArrowRight, CalendarCheck2, ChartNoAxesCombined, ShieldCheck, Wallet } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { buttonClassNames } from "../../../components/ui/button";
import { calculatorTools } from "../../calculators/data/calculator-tools";
import { LocaleSwitcher } from "../../localization/LocaleSwitcher";

const benefits = {
  plan: { icon: CalendarCheck2, label: <Trans>Plan ahead</Trans> },
  avoid: { icon: ShieldCheck, label: <Trans>Avoid surprises</Trans> },
  choices: { icon: ChartNoAxesCombined, label: <Trans>Make better choices</Trans> },
};

const budgetChartBars = {
  day1: 44,
  day2: 67,
  day3: 53,
  day4: 80,
  day5: 60,
  day6: 92,
  day7: 72,
};

export function LandingPage() {
  const [deletionNotice, setDeletionNotice] = useState(false);

  useEffect(() => {
    if (window.sessionStorage.getItem("spendwise.account-deletion-started") === "true") {
      window.sessionStorage.removeItem("spendwise.account-deletion-started");
      setDeletionNotice(true);
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f8f5]">
      {deletionNotice && (
        <p
          role="status"
          className="bg-emerald-900 px-5 py-3 text-center text-sm font-semibold text-white"
        >
          <Trans>
            Your account deletion request has started. Access to your account is blocked.
          </Trans>
        </p>
      )}
      <header className="border-b border-emerald-950/10 bg-white/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:flex-nowrap sm:px-8 sm:py-4">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-1.5 text-base font-extrabold tracking-tight text-emerald-950 sm:gap-2 sm:text-xl"
          >
            <Wallet aria-hidden="true" className="size-5 text-emerald-700 sm:size-6" />
            spendwise<span className="text-emerald-600">.</span>
          </Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <nav
              aria-label="Main navigation"
              className="hidden items-center gap-3 sm:flex sm:gap-4"
            >
              <a href="#tools" className="hidden text-sm font-semibold text-slate-700 lg:inline">
                <Trans>Free tools</Trans>
              </a>
              <Link to="/sign-in" className="text-sm font-semibold text-slate-700">
                <Trans>Sign in</Trans>
              </Link>
              <Link
                to="/sign-up"
                className={`${buttonClassNames("primary", "sm")} hidden md:inline-flex`}
              >
                <Trans>Create account</Trans>
              </Link>
            </nav>
            <LocaleSwitcher />
            <Link
              to="/sign-in"
              className={`${buttonClassNames("primary", "sm")} whitespace-nowrap sm:hidden`}
            >
              <Trans>Sign in</Trans>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="max-w-xl">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-emerald-900">
              <span className="size-2 rounded-full bg-emerald-600" />
              <Trans>Financial clarity, one day at a time</Trans>
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-emerald-950 sm:text-5xl lg:text-6xl">
              <Trans>Plan your money with confidence.</Trans>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-8 text-slate-600">
              <Trans>
                A simple way to know what you can spend, plan for your next income, and keep your
                finances in control.
              </Trans>
            </p>
            <div className="mt-8 flex flex-col gap-3 lg:flex-row">
              <Link
                to="/tools"
                className={`${buttonClassNames("primary", "lg")} w-full min-w-0 lg:flex-1`}
              >
                <span className="min-w-0 flex-1 text-center leading-snug">
                  <Trans>Try the free tools</Trans>
                </span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                to="/sign-up"
                className={`${buttonClassNames("outline", "lg")} w-full min-w-0 lg:flex-1`}
              >
                <span className="min-w-0 flex-1 text-center leading-snug">
                  <Trans>Create a free account</Trans>
                </span>
              </Link>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-7 gap-y-4">
              {Object.entries(benefits).map(([id, { icon: Icon, label }]) => (
                <li
                  key={id}
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-emerald-100 text-emerald-800">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div aria-hidden="true" className="absolute inset-8 rounded-[2.5rem] bg-emerald-100" />
            <div className="relative rounded-4xl border border-emerald-950/10 bg-white p-5 shadow-[0_24px_70px_-35px_rgba(6,78,59,0.5)] sm:p-8">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-700">
                  <Trans>Your daily budget</Trans>
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  <Trans>Preview</Trans>
                </span>
              </div>
              <p className="mt-3 text-5xl font-extrabold tracking-tight text-emerald-800">$50.00</p>
              <p className="mt-2 text-sm text-slate-500">
                <Trans>Available to spend each day</Trans>
              </p>
              <div className="mt-8 grid h-36 grid-cols-7 items-end gap-3 rounded-2xl bg-emerald-50 p-5">
                {Object.entries(budgetChartBars).map(([day, height]) => (
                  <div
                    key={day}
                    className="rounded-t-md bg-emerald-600/80"
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5 text-sm">
                <span className="text-slate-500">
                  <Trans>Next income</Trans>
                </span>
                <span className="font-bold text-emerald-950">
                  <Trans>In 14 days</Trans>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="tools" className="bg-white py-14 sm:py-18">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-extrabold tracking-tight text-emerald-950 sm:text-4xl">
                <Trans>Free financial tools</Trans>
              </h2>
              <p className="mt-3 text-slate-600">
                <Trans>Quick calculations to help you make smarter financial decisions.</Trans>
              </p>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(calculatorTools).map(([id, { title, landingDescription }]) => (
                <Link
                  key={id}
                  to="/tools"
                  className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg"
                >
                  <h3 className="font-bold text-emerald-950">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{landingDescription}</p>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-emerald-800">
                    <Trans>Explore tools</Trans>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 transition group-hover:translate-x-1"
                    />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="account" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-emerald-950 p-7 text-white sm:flex-row sm:items-center sm:p-10">
            <div>
              <h2 className="text-2xl font-bold">
                <Trans>Ready to feel more in control?</Trans>
              </h2>
              <p className="mt-2 max-w-xl text-emerald-100">
                <Trans>Start with the free tools or create an account to save your plan.</Trans>
              </p>
            </div>
            <Link to="/sign-up" className={buttonClassNames("light", "lg")}>
              <Trans>Get started</Trans>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      </main>
      <footer className="border-t border-emerald-950/10 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-6 text-sm text-slate-500 sm:px-8">
          <Trans>Spendwise helps you plan. It does not provide financial advice.</Trans>
        </div>
      </footer>
    </div>
  );
}

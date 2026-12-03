import { useState } from "react";
import { Trans } from "@lingui/react/macro";
import { Link, Navigate, Outlet } from "@tanstack/react-router";
import { signOut } from "firebase/auth";
import { CalendarDays, ChartNoAxesCombined, LogOut, Settings, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/button";
import { LocaleSwitcher } from "../../features/localization/LocaleSwitcher";
import { useAuthSession } from "../../features/auth/auth-session";
import { getFirebaseAuth } from "../../features/auth/firebase";
import { ApiRequestError } from "../../lib/api/client";
import { useWalletQuery } from "../../features/wallets/api";
import { WalletSetup } from "../../features/wallets/wallet-setup/WalletSetup";
import { DueReminderHost } from "../../features/transactions/components/due-reminder/DueReminderHost";

export function AppRouteGate() {
  const session = useAuthSession();
  if (session.status === "loading") return <LoadingPage />;
  if (session.status === "error") {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-bold text-emerald-950">
          <Trans>Sign-in is unavailable</Trans>
        </h1>
        <p role="alert" className="mt-3 text-slate-700">
          {session.error.message}
        </p>
        <p className="mt-3 text-sm text-slate-600">
          <Trans>Check the Firebase settings in your local environment and try again.</Trans>
        </p>
      </main>
    );
  }
  if (!session.user) return <Navigate to="/sign-in" />;

  return <AuthenticatedApp uid={session.user.uid} email={session.user.email ?? ""} />;
}

function AuthenticatedApp({ uid, email }: { uid: string; email: string }) {
  const wallet = useWalletQuery(uid);
  const [signOutError, setSignOutError] = useState(false);

  if (wallet.isPending) return <LoadingPage />;
  if (wallet.isError) {
    if (wallet.error instanceof ApiRequestError && wallet.error.code === "wallet_not_found") {
      return <WalletSetup uid={uid} />;
    }
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-bold text-emerald-950">
          <Trans>We could not load your wallet</Trans>
        </h1>
        <p role="alert" className="mt-3 text-slate-700">
          {wallet.error instanceof Error ? wallet.error.message : <Trans>Try again.</Trans>}
        </p>
        <Button className="mt-5" onClick={() => void wallet.refetch()}>
          <Trans>Retry</Trans>
        </Button>
      </main>
    );
  }

  async function handleSignOut() {
    setSignOutError(false);
    try {
      await signOut(getFirebaseAuth());
    } catch {
      setSignOutError(true);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8f5]">
      <header className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/app/dashboard"
            search={(previous) => ({ targetDate: previous.targetDate })}
            className="flex items-center gap-2 font-extrabold text-emerald-950"
          >
            <WalletCards aria-hidden="true" className="size-5 text-emerald-700" />
            spendwise
          </Link>
          <nav aria-label="Account navigation" className="flex items-center gap-1 sm:gap-3">
            <AppNavLink
              to="/app/dashboard"
              icon={<ChartNoAxesCombined aria-hidden="true" className="size-4" />}
            >
              <Trans>Overview</Trans>
            </AppNavLink>
            <AppNavLink
              to="/app/transactions"
              icon={<WalletCards aria-hidden="true" className="size-4" />}
            >
              <Trans>Transactions</Trans>
            </AppNavLink>
            <AppNavLink
              to="/app/calendar"
              icon={<CalendarDays aria-hidden="true" className="size-4" />}
            >
              <Trans>Calendar</Trans>
            </AppNavLink>
            <AppNavLink
              to="/app/settings"
              icon={<Settings aria-hidden="true" className="size-4" />}
            >
              <Trans>Settings</Trans>
            </AppNavLink>
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden max-w-40 truncate text-xs text-slate-500 sm:block">
              {email}
            </span>
            <LocaleSwitcher />
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label="Sign out"
              onClick={() => void handleSignOut()}
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">
                <Trans>Sign out</Trans>
              </span>
            </Button>
          </div>
        </div>
      </header>
      {signOutError && (
        <p role="alert" className="mx-auto max-w-7xl px-4 py-2 text-sm text-red-700">
          <Trans>Could not sign out. Please try again.</Trans>
        </p>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      {wallet.data && <DueReminderHost uid={uid} wallet={wallet.data} />}
    </div>
  );
}

function AppNavLink({
  to,
  icon,
  children,
}: {
  to: "/app/dashboard" | "/app/transactions" | "/app/calendar" | "/app/settings";
  icon: ReactNode;
  children: ReactNode;
}) {
  const className =
    "inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 sm:px-3 sm:text-sm";
  const childrenContent = (
    <>
      {icon}
      <span className="sr-only sm:not-sr-only">{children}</span>
    </>
  );
  if (to === "/app/dashboard") {
    return (
      <Link
        to={to}
        search={(previous) => ({ targetDate: previous.targetDate })}
        className={className}
        activeProps={{ className: "bg-emerald-50 text-emerald-900" }}
      >
        {childrenContent}
      </Link>
    );
  }
  return (
    <Link
      to={to}
      className={className}
      activeProps={{ className: "bg-emerald-50 text-emerald-900" }}
    >
      {childrenContent}
    </Link>
  );
}

function LoadingPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <p role="status" className="text-sm font-semibold text-emerald-900">
        <Trans>Loading your account…</Trans>
      </p>
    </main>
  );
}

import { useState } from "react";
import { Trans } from "@lingui/react/macro";
import { Link, Outlet } from "@tanstack/react-router";
import { LogOut, WalletCards } from "lucide-react";
import { Button } from "../../ui/button";
import { LocaleSwitcher } from "../../../features/localization/LocaleSwitcher";
import { getSupabaseClient } from "../../../features/auth/supabase";
import { ApiRequestError } from "../../../lib/api/client";
import { useWalletQuery } from "../../../features/wallets/api";
import { WalletSetup } from "../../../features/wallets/wallet-setup/WalletSetup";
import { DueReminderHost } from "../../../features/transactions/components/due-reminder/DueReminderHost";
import { AccountNavigation } from "../account-navigation/AccountNavigation";
import { LoadingPage } from "../loading-page/LoadingPage";

export function AuthenticatedApp({ uid, email }: { uid: string; email: string }) {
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
      const { error } = await getSupabaseClient().auth.signOut();
      if (error) throw error;
    } catch {
      setSignOutError(true);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8f5]">
      <header className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6">
          <Link
            to="/app/dashboard"
            search={(previous) => ({ targetDate: previous.targetDate })}
            className="flex shrink-0 items-center gap-2 font-extrabold text-emerald-950"
          >
            <WalletCards aria-hidden="true" className="size-5 text-emerald-700" />
            <span className="sr-only sm:hidden">
              <Trans>Overview</Trans>
            </span>
            <span className="hidden sm:inline">spendwise</span>
          </Link>
          <AccountNavigation />
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <span className="hidden max-w-40 truncate text-xs text-slate-500 sm:block">
              {email}
            </span>
            <LocaleSwitcher />
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Sign out"
              className="shrink-0 sm:size-auto sm:min-h-9 sm:px-4"
              onClick={() => void handleSignOut()}
            >
              <LogOut aria-hidden="true" className="size-5 shrink-0" />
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

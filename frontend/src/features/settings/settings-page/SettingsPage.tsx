import { Trans } from "@lingui/react/macro";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuthSession } from "../../auth/auth-session";
import { useReserveQuery, useWalletQuery } from "../../wallets/api";
import { WalletSetup } from "../../wallets/wallet-setup/WalletSetup";
import { AccountDataControls } from "../components/account-data-controls/AccountDataControls";
import { AccountDeletionDialog } from "../components/account-deletion-dialog/AccountDeletionDialog";
import { WalletPreferencesForm } from "../components/wallet-preferences/WalletPreferencesForm";

function SettingsLoadingSkeleton() {
  return (
    <main aria-busy="true" className="mx-auto max-w-6xl space-y-7 px-5 py-8 sm:px-8 sm:py-12">
      <p role="status" className="sr-only">
        <Trans>Loading settings…</Trans>
      </p>
      <div aria-hidden="true" className="flex items-end justify-between gap-5">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <div
        aria-hidden="true"
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <Skeleton className="h-6 w-44" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <div
        aria-hidden="true"
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-14" />
        <Skeleton className="h-10 w-32" />
      </div>
      <div
        aria-hidden="true"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-36" />
      </div>
    </main>
  );
}

export function SettingsPage() {
  const { user } = useAuthSession();
  const uid = user?.id ?? "";
  const wallet = useWalletQuery(uid);
  const reserve = useReserveQuery(uid);

  if (!user) {
    return (
      <p className="p-8 text-slate-700">
        <Trans>Your session is unavailable. Please sign in again.</Trans>
      </p>
    );
  }

  if (wallet.isPending) {
    return <SettingsLoadingSkeleton />;
  }

  if (wallet.isError) {
    return (
      <p className="m-5 rounded-xl bg-red-50 p-4 text-red-800" role="alert">
        {wallet.error.message}
      </p>
    );
  }

  if (!wallet.data) return <WalletSetup uid={uid} />;

  if (reserve.isPending) {
    return <SettingsLoadingSkeleton />;
  }

  if (reserve.isError) {
    return (
      <p className="m-5 rounded-xl bg-red-50 p-4 text-red-800" role="alert">
        {reserve.error.message}
      </p>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-7 px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
            <Trans>Account</Trans>
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-950">
            <Trans>Settings</Trans>
          </h1>
          <p className="mt-2 text-slate-600">{user.email}</p>
        </div>
        <AccountDeletionDialog user={user} />
      </header>
      <WalletPreferencesForm uid={uid} wallet={wallet.data} reserve={reserve.data} />
      <AccountDataControls />
    </main>
  );
}

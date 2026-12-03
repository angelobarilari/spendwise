import { Trans } from "@lingui/react/macro";
import { useAuthSession } from "../../auth/auth-session";
import { useReserveQuery, useWalletQuery } from "../../wallets/api";
import { WalletSetup } from "../../wallets/wallet-setup/WalletSetup";
import { AccountDataControls } from "../components/account-data-controls/AccountDataControls";
import { AccountDeletionDialog } from "../components/account-deletion-dialog/AccountDeletionDialog";
import { WalletPreferencesForm } from "../components/wallet-preferences/WalletPreferencesForm";

export function SettingsPage() {
  const { user } = useAuthSession();
  const uid = user?.uid ?? "";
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
    return (
      <p className="p-8 text-slate-700" role="status">
        <Trans>Loading settings…</Trans>
      </p>
    );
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
    return (
      <p className="p-8 text-slate-700" role="status">
        <Trans>Loading settings…</Trans>
      </p>
    );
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

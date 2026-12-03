import { Trans } from "@lingui/react/macro";

export function LoadingPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <p role="status" className="text-sm font-semibold text-emerald-900">
        <Trans>Loading your account…</Trans>
      </p>
    </main>
  );
}

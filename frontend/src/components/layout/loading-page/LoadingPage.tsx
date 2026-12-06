import { Trans } from "@lingui/react/macro";
import { Skeleton } from "../../ui/Skeleton";

export function LoadingPage() {
  return (
    <main aria-busy="true" className="min-h-screen bg-[#f7f8f5]">
      <p role="status" className="sr-only">
        <Trans>Loading your account…</Trans>
      </p>
      <div
        aria-hidden="true"
        className="flex items-center justify-between border-b border-emerald-950/10 bg-white px-4 py-4 sm:px-6"
      >
        <Skeleton className="h-6 w-28" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div aria-hidden="true" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex items-end justify-between gap-4">
          <div className="w-full max-w-sm space-y-3">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-4 w-full" />
          </div>
          <Skeleton className="hidden h-11 w-36 sm:block" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => `metric-${index + 1}`).map((key) => (
            <Skeleton key={key} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </main>
  );
}

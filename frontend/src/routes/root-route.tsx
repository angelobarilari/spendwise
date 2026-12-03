import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { Trans } from "@lingui/react/macro";

export const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl px-6 py-24 text-center">
      <h1 className="text-3xl font-bold text-emerald-950">
        <Trans>Page not found</Trans>
      </h1>
      <Link to="/" className="mt-4 inline-flex text-emerald-800 underline">
        <Trans>Return home</Trans>
      </Link>
    </main>
  ),
});

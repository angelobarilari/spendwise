import { Trans } from "@lingui/react/macro";
import { Navigate } from "@tanstack/react-router";
import { useAuthSession } from "../../features/auth/auth-session";
import { AuthenticatedApp } from "./authenticated-app/AuthenticatedApp";
import { LoadingPage } from "./loading-page/LoadingPage";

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

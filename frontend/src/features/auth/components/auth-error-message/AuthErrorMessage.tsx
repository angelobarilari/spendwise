import { Trans } from "@lingui/react/macro";

export function AuthErrorMessage({ code }: { code: string }) {
  const message =
    code === "email-not-verified" ? (
      <Trans>Verify your email before signing in.</Trans>
    ) : code === "password-mismatch" ? (
      <Trans>The passwords do not match.</Trans>
    ) : code === "auth/email-already-in-use" ? (
      <Trans>An account with this email already exists.</Trans>
    ) : code === "auth/weak-password" ? (
      <Trans>Choose a password with at least eight characters.</Trans>
    ) : code === "auth/invalid-credential" || code === "auth/wrong-password" ? (
      <Trans>The email or password is incorrect.</Trans>
    ) : code === "auth/too-many-requests" ? (
      <Trans>Too many attempts. Wait a little and try again.</Trans>
    ) : (
      <Trans>Authentication could not be completed. Check your connection and try again.</Trans>
    );

  return (
    <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
      {message}
    </p>
  );
}

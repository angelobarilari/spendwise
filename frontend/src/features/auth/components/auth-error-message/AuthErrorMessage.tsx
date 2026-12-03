import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

type AuthErrorCode =
  | "email-not-verified"
  | "password-mismatch"
  | "auth/email-already-in-use"
  | "auth/weak-password"
  | "auth/invalid-credential"
  | "auth/wrong-password"
  | "auth/too-many-requests";

const invalidCredentials = <Trans>The email or password is incorrect.</Trans>;

const authErrorMessages: Record<AuthErrorCode, ReactNode> = {
  "email-not-verified": <Trans>Verify your email before signing in.</Trans>,
  "password-mismatch": <Trans>The passwords do not match.</Trans>,
  "auth/email-already-in-use": <Trans>An account with this email already exists.</Trans>,
  "auth/weak-password": <Trans>Choose a password with at least eight characters.</Trans>,
  "auth/invalid-credential": invalidCredentials,
  "auth/wrong-password": invalidCredentials,
  "auth/too-many-requests": <Trans>Too many attempts. Wait a little and try again.</Trans>,
};

const fallbackMessage = (
  <Trans>Authentication could not be completed. Check your connection and try again.</Trans>
);

export function AuthErrorMessage({ code }: { code: string }) {
  const message = isAuthErrorCode(code) ? authErrorMessages[code] : fallbackMessage;

  return (
    <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">
      {message}
    </p>
  );
}

function isAuthErrorCode(code: string): code is AuthErrorCode {
  return Object.hasOwn(authErrorMessages, code);
}

import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

type AuthErrorCode =
  | "email-not-verified"
  | "password-mismatch"
  | "email_exists"
  | "user_already_exists"
  | "weak_password"
  | "invalid_credentials"
  | "email_not_confirmed"
  | "over_request_rate_limit"
  | "over_email_send_rate_limit";

const invalidCredentials = <Trans>The email or password is incorrect.</Trans>;

const authErrorMessages: Record<AuthErrorCode, ReactNode> = {
  "email-not-verified": <Trans>Verify your email before signing in.</Trans>,
  "password-mismatch": <Trans>The passwords do not match.</Trans>,
  email_exists: <Trans>An account with this email already exists.</Trans>,
  user_already_exists: <Trans>An account with this email already exists.</Trans>,
  weak_password: <Trans>Choose a password with at least eight characters.</Trans>,
  invalid_credentials: invalidCredentials,
  email_not_confirmed: <Trans>Verify your email before signing in.</Trans>,
  over_request_rate_limit: <Trans>Too many attempts. Wait a little and try again.</Trans>,
  over_email_send_rate_limit: <Trans>Too many attempts. Wait a little and try again.</Trans>,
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

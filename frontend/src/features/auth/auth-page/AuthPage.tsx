import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Wallet } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import {
  AuthFlowError,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordRecovery,
  signInWithEmail,
  signInWithGoogle,
} from "../auth-service";

type AuthMode = "sign-in" | "sign-up" | "recovery";

function getAuthFormSchema(mode: AuthMode) {
  return z
    .object({
      email: z.string().email(),
      password: z.string(),
      confirmPassword: z.string(),
    })
    .superRefine((values, context) => {
      if (mode === "sign-up" && values.password.length < 8) {
        context.addIssue({
          code: "custom",
          message: "Choose a password with at least eight characters.",
          path: ["password"],
        });
      }
      if (mode === "sign-up" && values.password !== values.confirmPassword) {
        context.addIssue({
          code: "custom",
          message: "The passwords do not match.",
          path: ["confirmPassword"],
        });
      }
    });
}

type AuthFormValues = z.infer<ReturnType<typeof getAuthFormSchema>>;

export function AuthPage({ mode }: { mode: AuthMode }) {
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useForm<AuthFormValues>({
    resolver: zodResolver(getAuthFormSchema(mode)),
    defaultValues: { email: "", password: "", confirmPassword: "" },
  });
  const navigate = useNavigate();
  const email = form.watch("email");
  const password = form.watch("password");
  const isRecovery = mode === "recovery";
  const isSignUp = mode === "sign-up";

  const submit = form.handleSubmit(async (values) => {
    setErrorCode(null);
    setNotice(false);
    setBusy(true);
    try {
      if (mode === "recovery") {
        await sendPasswordRecovery(values.email);
        setNotice(true);
      } else if (mode === "sign-up") {
        await registerWithEmail(values.email, values.password);
        setNotice(true);
      } else {
        await signInWithEmail(values.email, values.password);
        await navigate({
          to: "/app/dashboard",
          search: (previous) => ({ targetDate: previous.targetDate }),
        });
      }
    } catch (error) {
      setErrorCode(getAuthErrorCode(error));
    } finally {
      setBusy(false);
    }
  });

  async function googleSignIn() {
    setErrorCode(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      await navigate({
        to: "/app/dashboard",
        search: (previous) => ({ targetDate: previous.targetDate }),
      });
    } catch (error) {
      setErrorCode(getAuthErrorCode(error));
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setErrorCode(null);
    setNotice(false);
    setBusy(true);
    try {
      await resendVerificationEmail(email, password);
      setNotice(true);
    } catch (error) {
      setErrorCode(getAuthErrorCode(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f8f5] px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-emerald-950">
          <Wallet aria-hidden="true" className="size-5 text-emerald-700" />
          spendwise
        </Link>
        <h1 className="mt-8 text-3xl font-extrabold tracking-tight text-emerald-950">
          {isRecovery ? (
            <Trans>Reset your password</Trans>
          ) : isSignUp ? (
            <Trans>Create your account</Trans>
          ) : (
            <Trans>Welcome back</Trans>
          )}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {isRecovery ? (
            <Trans>We will email a password reset link if the account exists.</Trans>
          ) : isSignUp ? (
            <Trans>Save your plan and keep your financial data private.</Trans>
          ) : (
            <Trans>Sign in to see your plan and upcoming commitments.</Trans>
          )}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">
              <Trans>Email address</Trans>
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              {...form.register("email")}
              required
            />
            {form.formState.errors.email && (
              <p role="alert" className="text-sm text-red-700">
                <Trans>Enter a valid email address.</Trans>
              </p>
            )}
          </div>
          {!isRecovery && (
            <div className="space-y-2">
              <Label htmlFor="password">
                <Trans>Password</Trans>
              </Label>
              <Input
                id="password"
                type="password"
                autoComplete={isSignUp ? "new-password" : "current-password"}
                {...form.register("password")}
                required
              />
              {form.formState.errors.password && (
                <p role="alert" className="text-sm text-red-700">
                  <Trans>Choose a password with at least eight characters.</Trans>
                </p>
              )}
            </div>
          )}
          {isSignUp && (
            <div className="space-y-2">
              <Label htmlFor="confirm-password">
                <Trans>Confirm password</Trans>
              </Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                {...form.register("confirmPassword")}
                required
              />
              {form.formState.errors.confirmPassword && (
                <p role="alert" className="text-sm text-red-700">
                  <Trans>The passwords do not match.</Trans>
                </p>
              )}
            </div>
          )}
          {errorCode && <AuthErrorMessage code={errorCode} />}
          {notice && (
            <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
              {isRecovery ? (
                <Trans>If that account exists, a reset link is on its way.</Trans>
              ) : (
                <Trans>Check your inbox to verify your email before signing in.</Trans>
              )}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {isRecovery ? (
              <Trans>Send reset link</Trans>
            ) : isSignUp ? (
              <Trans>Create account</Trans>
            ) : (
              <Trans>Sign in</Trans>
            )}
          </Button>
        </form>

        {!isRecovery && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              <Trans>or</Trans>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={googleSignIn}
              disabled={busy}
            >
              <Trans>Continue with Google</Trans>
            </Button>
          </>
        )}

        <div className="mt-5 space-y-3 text-sm text-slate-600">
          {isRecovery ? (
            <Link to="/sign-in" className="font-semibold text-emerald-800 underline">
              <Trans>Back to sign in</Trans>
            </Link>
          ) : isSignUp ? (
            <p>
              <Trans>Already have an account?</Trans>{" "}
              <Link to="/sign-in" className="font-semibold text-emerald-800 underline">
                <Trans>Sign in</Trans>
              </Link>
            </p>
          ) : (
            <>
              <Link
                to="/forgot-password"
                className="block font-semibold text-emerald-800 underline"
              >
                <Trans>Forgot password?</Trans>
              </Link>
              <p>
                <Trans>New to Spendwise?</Trans>{" "}
                <Link to="/sign-up" className="font-semibold text-emerald-800 underline">
                  <Trans>Create an account</Trans>
                </Link>
              </p>
            </>
          )}
          {errorCode === "email-not-verified" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resendVerification}
              disabled={busy}
            >
              <Trans>Resend verification email</Trans>
            </Button>
          )}
        </div>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <Trans>Back to home</Trans>
        </Link>
      </section>
    </main>
  );
}

function getAuthErrorCode(error: unknown): string {
  if (error instanceof AuthFlowError) return error.code;
  if (typeof error === "object" && error !== null && "code" in error) {
    return typeof error.code === "string" ? error.code : "unknown";
  }
  return "unknown";
}

function AuthErrorMessage({ code }: { code: string }) {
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

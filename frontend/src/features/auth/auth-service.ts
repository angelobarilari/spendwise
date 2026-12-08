import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "./supabase";
import { AuthFlowError } from "./auth-errors";

export type RegistrationResult = "verification-required" | "signed-in";
export type ReauthenticationResult = "reauthenticated" | "redirecting";

export function usesEmailAuth(user: User): boolean {
  return (
    user.identities?.some(({ provider }) => provider === "email") === true ||
    user.app_metadata.provider === "email"
  );
}

function authRedirect(path: string): string {
  return new URL(path, window.location.origin).toString();
}

export async function registerWithEmail(
  email: string,
  password: string,
): Promise<RegistrationResult> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authRedirect("/sign-in") },
  });
  if (error) throw error;
  return data.session ? "signed-in" : "verification-required";
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.user.email_confirmed_at) {
    await getSupabaseClient().auth.signOut();
    throw new AuthFlowError("Verify your email before signing in.", "email-not-verified");
  }
}

export async function signInWithGoogle(): Promise<void> {
  const { data, error } = await getSupabaseClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authRedirect("/sign-in") },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Google sign-in did not return an authorization URL.");
}

export async function sendPasswordRecovery(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
    redirectTo: authRedirect("/forgot-password"),
  });
  if (error) throw error;
}

export async function resendVerificationEmail(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: authRedirect("/sign-in") },
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({ password });
  if (error) throw error;
}

export async function reauthenticateUser(
  user: User,
  password?: string,
): Promise<ReauthenticationResult> {
  const identities = user.identities ?? [];
  const usesEmail = usesEmailAuth(user);
  const usesGoogle =
    identities.some(({ provider }) => provider === "google") ||
    user.app_metadata.provider === "google";
  const client = getSupabaseClient();

  if (usesEmail) {
    if (!user.email || !password) {
      throw new AuthFlowError("Enter your current password to continue.", "password-required");
    }
    const { error } = await client.auth.signInWithPassword({ email: user.email, password });
    if (error) throw error;
    return "reauthenticated";
  }

  if (usesGoogle) {
    if (await hasRecentAuthentication(user)) return "reauthenticated";
    window.sessionStorage.setItem("spendwise.deletion-reauth-pending", "true");
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.href,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      window.sessionStorage.removeItem("spendwise.deletion-reauth-pending");
      throw error;
    }
    if (!data.url) {
      window.sessionStorage.removeItem("spendwise.deletion-reauth-pending");
      throw new Error("Google sign-in did not return an authorization URL.");
    }
    return "redirecting";
  }

  throw new AuthFlowError(
    "This sign-in method cannot be reauthenticated here.",
    "unsupported-provider",
  );
}

async function hasRecentAuthentication(user: User): Promise<boolean> {
  const client = getSupabaseClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  const session = sessionData.session;
  if (!session || session.user.id !== user.id) return false;

  const { data, error } = await client.auth.getClaims(session.access_token);
  if (error) throw error;
  const methods = data?.claims.amr;
  if (!Array.isArray(methods)) return false;

  const latestTimestamp = methods.reduce<number | undefined>((latest, method) => {
    if (
      typeof method !== "object" ||
      method === null ||
      !("timestamp" in method) ||
      typeof method.timestamp !== "number"
    ) {
      return latest;
    }
    return latest === undefined ? method.timestamp : Math.max(latest, method.timestamp);
  }, undefined);

  const nowSeconds = Math.floor(Date.now() / 1000);
  return (
    typeof latestTimestamp === "number" &&
    latestTimestamp <= nowSeconds + 60 &&
    nowSeconds - latestTimestamp <= 5 * 60
  );
}

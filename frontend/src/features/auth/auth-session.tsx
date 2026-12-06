import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { getSupabaseClient } from "./supabase";

type AuthSession =
  | { status: "loading"; user: null; error: null; passwordRecovery: false }
  | { status: "ready"; user: User | null; error: null; passwordRecovery: boolean }
  | { status: "error"; user: null; error: Error; passwordRecovery: false };

const AuthSessionContext = createContext<AuthSession | null>(null);

export function AuthSessionProvider({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  const [session, setSession] = useState<AuthSession>({
    status: "loading",
    user: null,
    error: null,
    passwordRecovery: false,
  });

  useEffect(() => {
    let client: ReturnType<typeof getSupabaseClient>;
    try {
      client = getSupabaseClient();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setSession({ status: "error", user: null, error, passwordRecovery: false });
      return;
    }

    let previousUserId: string | null = null;
    let passwordRecovery = false;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") passwordRecovery = true;
      if (event === "SIGNED_OUT" || event === "USER_UPDATED") passwordRecovery = false;
      const user = nextSession?.user ?? null;
      const userId = user?.id ?? null;
      if (userId !== previousUserId) {
        void queryClient.cancelQueries({ queryKey: ["private"] });
        queryClient.removeQueries({ queryKey: ["private"] });
        previousUserId = userId;
      }
      setSession({
        status: "ready",
        user,
        error: null,
        passwordRecovery,
      });
    });
    return () => subscription.unsubscribe();
  }, [queryClient]);

  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error("useAuthSession must be used within AuthSessionProvider.");
  return session;
}

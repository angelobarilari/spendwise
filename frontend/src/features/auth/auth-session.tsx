import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { getFirebaseAuth } from "./firebase";

type AuthSession =
  | { status: "loading"; user: null; error: null }
  | { status: "ready"; user: User | null; error: null }
  | { status: "error"; user: null; error: Error };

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
  });

  useEffect(() => {
    let auth: ReturnType<typeof getFirebaseAuth>;
    try {
      auth = getFirebaseAuth();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setSession({ status: "error", user: null, error });
      return;
    }

    let previousUid: string | null = null;
    return onAuthStateChanged(
      auth,
      (user) => {
        const uid = user?.uid ?? null;
        if (uid !== previousUid) {
          void queryClient.cancelQueries({ queryKey: ["private"] });
          queryClient.removeQueries({ queryKey: ["private"] });
          previousUid = uid;
        }
        setSession({ status: "ready", user, error: null });
      },
      (error) => setSession({ status: "error", user: null, error }),
    );
  }, [queryClient]);

  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error("useAuthSession must be used within AuthSessionProvider.");
  return session;
}

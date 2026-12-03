import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { initializeApp } from "firebase/app";
import { z } from "zod";

const firebaseConfigSchema = z.object({
  VITE_FIREBASE_API_KEY: z.string().min(1),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1),
  VITE_FIREBASE_APP_ID: z.string().min(1),
});

let authClient: Auth | undefined;

export function getFirebaseAuth(): Auth {
  if (authClient) return authClient;

  const config = firebaseConfigSchema.parse(import.meta.env);
  const app = initializeApp({
    apiKey: config.VITE_FIREBASE_API_KEY,
    authDomain: config.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: config.VITE_FIREBASE_PROJECT_ID,
    appId: config.VITE_FIREBASE_APP_ID,
  });
  authClient = getAuth(app);

  if (import.meta.env.VITE_FIREBASE_USE_EMULATORS === "true") {
    connectAuthEmulator(authClient, "http://127.0.0.1:9099", { disableWarnings: true });
  }

  return authClient;
}

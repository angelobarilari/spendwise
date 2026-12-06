import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { environment } from "../config/environment.js";

const serviceAccountSchema = z.object({
  project_id: z.string().min(1),
  client_email: z.email(),
  private_key: z.string().min(1),
});

function initializeFirebaseAdmin() {
  const existingApp = getApps().find(({ name }) => name === "[DEFAULT]");
  if (existingApp) return existingApp;

  if (environment.VERCEL !== "1") return initializeApp();

  if (!environment.FIREBASE_PROJECT_ID || !environment.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error(
      "Vercel requires FIREBASE_PROJECT_ID and FIREBASE_SERVICE_ACCOUNT_JSON to access Firebase.",
    );
  }

  const serviceAccount = serviceAccountSchema.parse(
    JSON.parse(environment.FIREBASE_SERVICE_ACCOUNT_JSON),
  );
  if (serviceAccount.project_id !== environment.FIREBASE_PROJECT_ID) {
    throw new Error("The Firebase service account does not match FIREBASE_PROJECT_ID.");
  }

  return initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key,
    }),
  });
}

const app = initializeFirebaseAdmin();

export const adminAuth = getAuth(app);
export const firestore = getFirestore(app);

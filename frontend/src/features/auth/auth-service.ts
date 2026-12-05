import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "./firebase";
import { AuthFlowError } from "./auth-errors";

export type RegistrationResult = "verification-required" | "signed-in";

export async function registerWithEmail(
  email: string,
  password: string,
): Promise<RegistrationResult> {
  const auth = getFirebaseAuth();
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  if (auth.emulatorConfig) return "signed-in";

  await sendEmailVerification(user);
  await signOut(auth);
  return "verification-required";
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const auth = getFirebaseAuth();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  if (
    !auth.emulatorConfig &&
    user.providerData.some(({ providerId }) => providerId === "password") &&
    !user.emailVerified
  ) {
    await signOut(auth);
    throw new AuthFlowError("Verify your email before signing in.", "email-not-verified");
  }
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
}

export async function sendPasswordRecovery(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email);
}

export async function resendVerificationEmail(email: string, password: string): Promise<void> {
  const auth = getFirebaseAuth();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  if (user.emailVerified) {
    await signOut(auth);
    throw new AuthFlowError("This email is already verified. Sign in instead.", "already-verified");
  }
  await sendEmailVerification(user);
  await signOut(auth);
}

export async function reauthenticateUser(user: User, password?: string): Promise<void> {
  const isPasswordAccount = user.providerData.some(({ providerId }) => providerId === "password");
  if (isPasswordAccount) {
    if (!user.email || !password) {
      throw new AuthFlowError("Enter your current password to continue.", "password-required");
    }
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    return;
  }

  if (user.providerData.some(({ providerId }) => providerId === "google.com")) {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
    return;
  }

  throw new AuthFlowError(
    "This sign-in method cannot be reauthenticated here.",
    "unsupported-provider",
  );
}

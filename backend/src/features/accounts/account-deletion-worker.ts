import { onSchedule } from "firebase-functions/v2/scheduler";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminAuth, firestore } from "../../lib/firebase-admin.js";

const pendingDeletionsPerRun = 1;

export async function runAccountDeletionBatch(): Promise<void> {
  const pending = await firestore
    .collection("accountDeletions")
    .where("status", "==", "pending")
    .where("nextAttemptAt", "<=", Timestamp.now())
    .orderBy("nextAttemptAt", "asc")
    .limit(pendingDeletionsPerRun)
    .get();

  for (const deletion of pending.docs) {
    const uid = deletion.id;
    let attempts = 1;
    try {
      attempts = readAttempts(deletion.get("attempts")) + 1;
      await firestore.recursiveDelete(firestore.collection("users").doc(uid));
      try {
        await adminAuth.deleteUser(uid);
      } catch (error) {
        if (!isMissingAuthUser(error)) throw error;
      }
      await deletion.ref.update({
        status: "completed",
        completedAt: new Date().toISOString(),
        attempts,
        lastError: FieldValue.delete(),
        nextAttemptAt: FieldValue.delete(),
      });
    } catch (error) {
      await deletion.ref.update({
        attempts,
        lastError: error instanceof Error ? error.name : "UnknownError",
        nextAttemptAt: Timestamp.fromDate(new Date(Date.now() + retryDelayMs(attempts))),
      });
      console.error("Account deletion worker failed; the pending job will be retried.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      throw error;
    }
  }
}

export const processAccountDeletions = onSchedule(
  {
    schedule: "every 5 minutes",
    region: "southamerica-east1",
    timeoutSeconds: 540,
    memory: "512MiB",
    maxInstances: 1,
  },
  runAccountDeletionBatch,
);

function readAttempts(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Account deletion job has an invalid attempt counter.");
  }
  return value;
}

function retryDelayMs(attempts: number): number {
  return Math.min(60_000 * 2 ** Math.min(attempts, 20), 24 * 60 * 60 * 1000);
}

function isMissingAuthUser(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "auth/user-not-found"
  );
}

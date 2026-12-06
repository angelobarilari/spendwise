import { onSchedule } from "firebase-functions/v2/scheduler";
import { runAccountDeletionBatch } from "./account-deletion-batch.js";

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

import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

if (
  !process.env.FIRESTORE_EMULATOR_HOST ||
  process.env.GCLOUD_PROJECT?.startsWith("demo-") !== true
) {
  throw new Error("Synthetic seed data may only be written to the Firebase Emulator Suite.");
}

const app = initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const firestore = getFirestore(app);
const now = Timestamp.now();
await firestore.doc("users/demo-user/wallets/primary").set({
  id: "primary",
  name: "Synthetic demo wallet",
  currency: "BRL",
  openingBalanceMinor: 125000,
  snapshotLocalDate: "2026-12-01",
  timeZone: "America/Sao_Paulo",
  version: 1,
  createdAt: now,
  updatedAt: now,
});
console.log("Wrote the synthetic demo wallet to the Firestore emulator.");

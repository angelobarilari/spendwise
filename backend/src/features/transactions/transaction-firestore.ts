import { transactionSchema, walletSchema, type Transaction } from "@spendwise/contracts";
import { firestore } from "../../lib/firebase-admin.js";
import { HttpError } from "../../lib/http-error.js";

export function getRefs(uid: string, id?: string) {
  const userRef = firestore.collection("users").doc(uid);
  const transactionCollection = userRef.collection("transactions");
  return {
    walletRef: userRef.collection("wallets").doc("current"),
    transactionCollection,
    transactionRef: id === undefined ? undefined : transactionCollection.doc(id),
    auditCollection: userRef.collection("auditLog"),
  };
}

export function requireWallet(
  snapshot: FirebaseFirestore.DocumentSnapshot,
): ReturnType<typeof walletSchema.parse> {
  if (!snapshot.exists) {
    throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
  }
  return walletSchema.parse(snapshot.data());
}

export function requireTransaction(snapshot: FirebaseFirestore.DocumentSnapshot): Transaction {
  if (!snapshot.exists) {
    throw new HttpError(404, "transaction_not_found", "The transaction was not found.");
  }
  return transactionSchema.parse(snapshot.data());
}

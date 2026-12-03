import { firestore } from "../../lib/firebase-admin.js";
import { HttpError } from "../../lib/http-error.js";

export const accountTransactionLimit = 400;

export function getRefs(uid: string) {
  const userRef = firestore.collection("users").doc(uid);
  return {
    walletRef: userRef.collection("wallets").doc("current"),
    reserveRef: userRef.collection("reserves").doc("current"),
    transactionsRef: userRef.collection("transactions"),
  };
}

export function missingWallet(): never {
  throw new HttpError(404, "wallet_not_found", "No wallet is available for this account.");
}

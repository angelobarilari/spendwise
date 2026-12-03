import { Router } from "express";
import {
  accountExportSchema,
  recurrenceSchema,
  transactionAdjustmentSchema,
  transactionSchema,
  walletSchema,
} from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { sendApiError } from "../../../lib/api-error.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { maxAccountTransactions } from "../../../config/limits.js";

const router = Router();

router.get("/account/export", authenticate, async (_request, response) => {
  const uid = response.locals.uid as string;
  const userRef = firestore.collection("users").doc(uid);
  const [walletSnapshot, transactionSnapshot, recurrenceSnapshot, adjustmentSnapshot] =
    await firestore.runTransaction(async (transaction) =>
      Promise.all([
        transaction.get(userRef.collection("wallets").doc("current")),
        transaction.get(userRef.collection("transactions").limit(maxAccountTransactions + 1)),
        transaction.get(userRef.collection("recurrences").limit(maxAccountTransactions + 1)),
        transaction.get(
          firestore
            .collectionGroup("adjustments")
            .where("ownerUid", "==", uid)
            .limit(maxAccountTransactions + 1),
        ),
      ]),
    );
  if (!walletSnapshot.exists) {
    sendApiError(response, 404, "account_not_found", "No account data is available to export.");
    return;
  }

  if (transactionSnapshot.size > maxAccountTransactions) {
    sendApiError(
      response,
      413,
      "export_limit_exceeded",
      "This account exceeds the current export size limit.",
    );
    return;
  }
  if (
    recurrenceSnapshot.size > maxAccountTransactions ||
    adjustmentSnapshot.size > maxAccountTransactions ||
    transactionSnapshot.size + recurrenceSnapshot.size + adjustmentSnapshot.size > 498
  ) {
    sendApiError(
      response,
      413,
      "export_limit_exceeded",
      "This account contains more history than the current atomic export format supports.",
    );
    return;
  }

  const exportData = accountExportSchema.parse({
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    wallet: walletSchema.parse(walletSnapshot.data()),
    transactions: transactionSnapshot.docs.map((document) =>
      transactionSchema.parse(document.data()),
    ),
    recurrences: recurrenceSnapshot.docs.map((document) => recurrenceSchema.parse(document.data())),
    adjustments: adjustmentSnapshot.docs.map((document) => {
      const data = document.data();
      return transactionAdjustmentSchema.parse({
        id: data.id,
        transactionId: data.transactionId,
        action: data.action,
        priorVersion: data.priorVersion,
        actorUid: data.actorUid,
        createdAt: data.createdAt,
        ...(data.reason === undefined ? {} : { reason: data.reason }),
        before: data.before,
        ...(data.after === undefined ? {} : { after: data.after }),
      });
    }),
  });
  response.status(200).json(exportData);
});

export { router as exportAccountRouter };

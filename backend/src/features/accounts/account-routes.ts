import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { Router } from "express";
import {
  accountExportSchema,
  accountImportResultSchema,
  accountImportSchema,
  recurrenceSchema,
  transactionAdjustmentSchema,
  transactionSchema,
  walletSchema,
} from "@spendwise/contracts";
import { authenticate } from "../../middleware/authenticate.js";
import { sendApiError } from "../../lib/api-error.js";
import { firestore } from "../../lib/firebase-admin.js";

class AccountAlreadyContainsDataError extends Error {}

const router = Router();
const maxTransactions = 400;

router.get("/account/export", authenticate, async (_request, response) => {
  const uid = response.locals.uid as string;
  const userRef = firestore.collection("users").doc(uid);
  const [walletSnapshot, transactionSnapshot, recurrenceSnapshot, adjustmentSnapshot] =
    await firestore.runTransaction(async (transaction) =>
      Promise.all([
        transaction.get(userRef.collection("wallets").doc("current")),
        transaction.get(userRef.collection("transactions").limit(maxTransactions + 1)),
        transaction.get(userRef.collection("recurrences").limit(maxTransactions + 1)),
        transaction.get(
          firestore
            .collectionGroup("adjustments")
            .where("ownerUid", "==", uid)
            .limit(maxTransactions + 1),
        ),
      ]),
    );
  if (!walletSnapshot.exists) {
    sendApiError(response, 404, "account_not_found", "No account data is available to export.");
    return;
  }

  if (transactionSnapshot.size > maxTransactions) {
    sendApiError(
      response,
      413,
      "export_limit_exceeded",
      "This account exceeds the current export size limit.",
    );
    return;
  }
  if (
    recurrenceSnapshot.size > maxTransactions ||
    adjustmentSnapshot.size > maxTransactions ||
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

router.post("/account/import", authenticate, async (request, response) => {
  const parsedImport = accountImportSchema.safeParse(request.body);
  if (!parsedImport.success) {
    const fieldErrors = parsedImport.error.issues.reduce<Record<string, string[]>>(
      (errors, issue) => {
        const field = issue.path.map(String).join(".") || "_root";
        errors[field] = [...(errors[field] ?? []), issue.message];
        return errors;
      },
      {},
    );
    sendApiError(
      response,
      400,
      "invalid_import",
      "The import file does not match the supported account format.",
      fieldErrors,
    );
    return;
  }

  const uid = response.locals.uid as string;
  const userRef = firestore.collection("users").doc(uid);
  const walletRef = userRef.collection("wallets").doc("current");
  const transactionsRef = userRef.collection("transactions");
  const recurrencesRef = userRef.collection("recurrences");
  const transactionRefs = parsedImport.data.transactions.map((transaction) =>
    transactionsRef.doc(transaction.id),
  );
  const recurrences = parsedImport.data.formatVersion === 2 ? parsedImport.data.recurrences : [];
  const adjustments = parsedImport.data.formatVersion === 2 ? parsedImport.data.adjustments : [];
  const recurrenceRefs = recurrences.map((recurrence) => recurrencesRef.doc(recurrence.id));
  const adjustmentRefs = adjustments.map((adjustment) =>
    transactionsRef.doc(adjustment.transactionId).collection("adjustments").doc(adjustment.id),
  );
  const auditRef = userRef.collection("auditLog").doc(randomUUID());

  try {
    await firestore.runTransaction(async (transaction) => {
      const [walletSnapshot, existingTransactions] = await Promise.all([
        transaction.get(walletRef),
        transaction.get(transactionsRef.limit(1)),
      ]);
      if (walletSnapshot.exists || !existingTransactions.empty) {
        throw new AccountAlreadyContainsDataError();
      }

      transaction.create(walletRef, parsedImport.data.wallet);
      for (const [index, documentRef] of transactionRefs.entries()) {
        transaction.create(documentRef, parsedImport.data.transactions[index]);
      }
      for (const [index, documentRef] of recurrenceRefs.entries()) {
        transaction.create(documentRef, recurrences[index]);
      }
      for (const [index, documentRef] of adjustmentRefs.entries()) {
        transaction.create(documentRef, {
          ...adjustments[index],
          ownerUid: uid,
        });
      }
      transaction.create(auditRef, {
        action: "ACCOUNT_IMPORT",
        formatVersion: parsedImport.data.formatVersion,
        transactionCount: parsedImport.data.transactions.length,
        requestId: response.locals.requestId,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof AccountAlreadyContainsDataError) {
      sendApiError(
        response,
        409,
        "account_not_empty",
        "Import is only available for an account with no saved data.",
      );
      return;
    }
    throw error;
  }

  const result = accountImportResultSchema.parse({
    status: "imported",
    importedTransactions: parsedImport.data.transactions.length,
    ...(parsedImport.data.formatVersion === 2
      ? {
          importedRecurrences: recurrences.length,
          importedAdjustments: adjustments.length,
        }
      : {}),
  });
  response.status(200).json(result);
});

export { router as accountRouter };

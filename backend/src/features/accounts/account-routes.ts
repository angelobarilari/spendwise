import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { Router } from "express";
import {
  accountExportSchema,
  accountImportResultSchema,
  accountImportSchema,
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
  const [walletSnapshot, transactionSnapshot] = await firestore.runTransaction(
    async (transaction) =>
      Promise.all([
        transaction.get(userRef.collection("wallets").doc("current")),
        transaction.get(userRef.collection("transactions").limit(maxTransactions + 1)),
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

  const exportData = accountExportSchema.parse({
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    wallet: walletSchema.parse(walletSnapshot.data()),
    transactions: transactionSnapshot.docs.map((document) =>
      transactionSchema.parse(document.data()),
    ),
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
  const transactionRefs = parsedImport.data.transactions.map((transaction) =>
    transactionsRef.doc(transaction.id),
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
  });
  response.status(200).json(result);
});

export { router as accountRouter };

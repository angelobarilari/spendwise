import { Router } from "express";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { accountImportResultSchema, accountImportSchema } from "@spendwise/contracts";
import { authenticate } from "../../../middleware/authenticate.js";
import { sendApiError } from "../../../lib/api-error.js";
import { firestore } from "../../../lib/firebase-admin.js";

class AccountAlreadyContainsDataError extends Error {}

const router = Router();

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

export { router as importAccountRouter };

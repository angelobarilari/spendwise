import { randomUUID } from "node:crypto";
import { Router } from "express";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { accountDeletionRequestSchema, accountDeletionResponseSchema } from "@spendwise/contracts";
import { sendApiError } from "../../../lib/api-error.js";
import { firestore } from "../../../lib/firebase-admin.js";
import { authenticateForAccountDeletion } from "../../../middleware/authenticate.js";

const router = Router();
const recentAuthenticationWindowSeconds = 5 * 60;

router.post("/account/deletion", authenticateForAccountDeletion, async (request, response) => {
  const parsedRequest = accountDeletionRequestSchema.safeParse(request.body);
  if (!parsedRequest.success) {
    sendApiError(
      response,
      400,
      "invalid_deletion_confirmation",
      "Confirm account deletion by sending the required confirmation.",
    );
    return;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const authTime = response.locals.authTime;
  if (
    typeof authTime !== "number" ||
    authTime > nowSeconds + 60 ||
    nowSeconds - authTime > recentAuthenticationWindowSeconds
  ) {
    sendApiError(
      response,
      403,
      "recent_authentication_required",
      "Reauthenticate within the last five minutes before deleting your account.",
    );
    return;
  }

  const uid = response.locals.uid as string;
  const deletionRef = firestore.collection("accountDeletions").doc(uid);
  const requestedAt = new Date().toISOString();
  const result = await firestore.runTransaction(async (transaction) => {
    const existing = await transaction.get(deletionRef);
    if (existing.exists) {
      const existingData = existing.data();
      return accountDeletionResponseSchema.parse({
        status: "scheduled",
        requestedAt: existingData?.requestedAt,
      });
    }

    transaction.create(deletionRef, {
      status: "pending",
      requestedAt,
      attempts: 0,
      nextAttemptAt: Timestamp.fromDate(new Date()),
      createdAt: FieldValue.serverTimestamp(),
    });
    transaction.create(
      firestore.collection("users").doc(uid).collection("auditLog").doc(randomUUID()),
      {
        action: "ACCOUNT_DELETION_REQUESTED",
        requestId: response.locals.requestId,
        createdAt: FieldValue.serverTimestamp(),
      },
    );

    return accountDeletionResponseSchema.parse({ status: "scheduled", requestedAt });
  });

  response.status(202).json(result);
});

export { router as deleteAccountRouter };

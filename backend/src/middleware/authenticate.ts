import type { RequestHandler } from "express";
import { adminAuth, firestore } from "../lib/firebase-admin.js";
import { sendApiError } from "../lib/api-error.js";

const invalidTokenCodes = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/user-disabled",
  "auth/user-not-found",
]);

function isInvalidTokenError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  return typeof error.code === "string" && invalidTokenCodes.has(error.code);
}

function createAuthenticateHandler(allowPendingDeletion: boolean): RequestHandler {
  return async (request, response, next) => {
    const authorization = request.get("authorization");
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);
    const token = match?.[1];
    if (!token) {
      sendApiError(response, 401, "unauthenticated", "Authentication is required.");
      return;
    }

    try {
      const decodedToken = await adminAuth.verifyIdToken(token, true);
      if (!allowPendingDeletion) {
        const deletion = await firestore.collection("accountDeletions").doc(decodedToken.uid).get();
        if (deletion.exists) {
          sendApiError(
            response,
            410,
            "account_deletion_pending",
            "Access to this account has been blocked because deletion was requested.",
          );
          return;
        }
      }
      response.locals.uid = decodedToken.uid;
      response.locals.authTime = decodedToken.auth_time;
      next();
    } catch (error) {
      if (isInvalidTokenError(error)) {
        sendApiError(response, 401, "unauthenticated", "The authentication token is invalid.");
        return;
      }
      next(error);
    }
  };
}

export const authenticate = createAuthenticateHandler(false);
export const authenticateForAccountDeletion = createAuthenticateHandler(true);

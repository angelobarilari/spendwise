import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { firestore } from "../firebase-admin.js";
import { HttpError } from "../http-error.js";
import { hashIdempotencyKey, hashIdempotencyRequest } from "./hash.js";

interface IdempotentResult<T> {
  readonly status: number;
  readonly body: T;
  readonly replayed: boolean;
}

interface OperationResult<T> {
  readonly status: number;
  readonly body: T;
}

export async function runIdempotent<T>(input: {
  uid: string;
  operation: string;
  key: string;
  payload: unknown;
  execute: (transaction: Transaction) => Promise<OperationResult<T>>;
}): Promise<IdempotentResult<T>> {
  const userRef = firestore.collection("users").doc(input.uid);
  const keyHash = hashIdempotencyKey(input.key);
  const requestHash = hashIdempotencyRequest(input.operation, input.payload);
  const idempotencyRef = userRef.collection("idempotency").doc(keyHash);

  return firestore.runTransaction(async (transaction) => {
    const existing = await transaction.get(idempotencyRef);
    if (existing.exists) {
      const saved = existing.data();
      if (saved?.requestHash !== requestHash) {
        throw new HttpError(
          409,
          "idempotency_conflict",
          "This idempotency key was already used with a different request.",
        );
      }
      return {
        status: saved.status as number,
        body: saved.response as T,
        replayed: true,
      };
    }

    const result = await input.execute(transaction);
    transaction.create(idempotencyRef, {
      requestHash,
      status: result.status,
      response: result.body,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { ...result, replayed: false };
  });
}

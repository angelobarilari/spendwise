import { createHash } from "node:crypto";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { firestore } from "./firebase-admin.js";
import { HttpError } from "./http-error.js";

interface IdempotentResult<T> {
  readonly status: number;
  readonly body: T;
  readonly replayed: boolean;
}

interface OperationResult<T> {
  readonly status: number;
  readonly body: T;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashIdempotencyKey(value: string): string {
  return sha256(value);
}

export async function runIdempotent<T>(input: {
  uid: string;
  operation: string;
  key: string;
  payload: unknown;
  execute: (transaction: Transaction) => Promise<OperationResult<T>>;
}): Promise<IdempotentResult<T>> {
  const userRef = firestore.collection("users").doc(input.uid);
  const keyHash = sha256(input.key);
  const requestHash = sha256(
    stableStringify({ operation: input.operation, payload: input.payload }),
  );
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

export function idempotentResult<T>(status: number, body: T): OperationResult<T> {
  return { status, body };
}

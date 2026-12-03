import assert from "node:assert/strict";
import test from "node:test";
import { hashIdempotencyRequest } from "../.build/lib/idempotency/hash.js";

test("idempotency hashes ignore object key order but include operation and array order", () => {
  const firstPayload = { amount: 10, metadata: { source: "manual", verified: true } };
  const reorderedPayload = { metadata: { verified: true, source: "manual" }, amount: 10 };

  assert.equal(
    hashIdempotencyRequest("transaction.create", firstPayload),
    hashIdempotencyRequest("transaction.create", reorderedPayload),
  );
  assert.notEqual(
    hashIdempotencyRequest("transaction.create", firstPayload),
    hashIdempotencyRequest("wallet.create", reorderedPayload),
  );
  assert.notEqual(
    hashIdempotencyRequest("transaction.create", { amounts: [10, 20] }),
    hashIdempotencyRequest("transaction.create", { amounts: [20, 10] }),
  );
});

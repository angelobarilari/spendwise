import assert from "node:assert/strict";
import test from "node:test";
import { confirmSchema, createTransactionSchema, walletSchema } from "../contracts/src/index.mjs";

test("contracts accept leap dates but reject impossible civil dates", () => {
  assert.equal(
    walletSchema.safeParse({
      openingBalanceMinor: 125_000,
      snapshotLocalDate: "2024-02-29",
      timeZone: "America/Sao_Paulo",
    }).success,
    true,
  );

  assert.equal(
    walletSchema.safeParse({
      openingBalanceMinor: 125_000,
      snapshotLocalDate: "2026-02-29",
      timeZone: "America/Sao_Paulo",
    }).success,
    false,
  );
});

test("transaction contracts reject invalid dates, unsafe amounts, and unrecognized fields", () => {
  const valid = {
    idempotencyKey: "create-income-001",
    direction: "INCOME",
    expectedAmountMinor: 50_000,
    dueDate: "2026-12-15",
  };
  assert.equal(createTransactionSchema.safeParse(valid).success, true);
  assert.equal(
    createTransactionSchema.safeParse({ ...valid, dueDate: "2026-02-30" }).success,
    false,
  );
  assert.equal(
    createTransactionSchema.safeParse({
      ...valid,
      expectedAmountMinor: Number.MAX_SAFE_INTEGER + 1,
    }).success,
    false,
  );
  assert.equal(
    createTransactionSchema.safeParse({ ...valid, ownerUid: "another-user" }).success,
    false,
  );
});

test("confirmation contracts require safe positive actual amounts and explicit snapshot acknowledgement", () => {
  const valid = {
    idempotencyKey: "confirm-income-001",
    expectedVersion: 1,
    actualAmountMinor: 48_000,
    effectiveDate: "2026-12-15",
    sameDaySnapshotAcknowledged: true,
  };
  assert.equal(confirmSchema.safeParse(valid).success, true);
  assert.equal(confirmSchema.safeParse({ ...valid, actualAmountMinor: 0 }).success, false);
  assert.equal(confirmSchema.safeParse({ ...valid, effectiveDate: "2026-02-30" }).success, false);
  assert.equal(
    confirmSchema.safeParse({ ...valid, sameDaySnapshotAcknowledged: "yes" }).success,
    false,
  );
});

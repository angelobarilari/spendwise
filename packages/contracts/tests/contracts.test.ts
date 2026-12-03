import assert from "node:assert/strict";
import test from "node:test";
import {
  accountExportSchema,
  accountImportSchema,
  apiHealthResponseSchema,
  civilDateSchema,
  createWalletResponseSchema,
  transactionSchema,
} from "../.build/index.js";

test("civil date contracts reject impossible dates", () => {
  assert.equal(civilDateSchema.safeParse("2024-02-29").success, true);
  assert.equal(civilDateSchema.safeParse("2025-02-29").success, false);
  assert.equal(civilDateSchema.safeParse("2025-13-01").success, false);
});

test("health response has one strict shared API shape", () => {
  assert.equal(
    apiHealthResponseSchema.safeParse({
      status: "ok",
      requestId: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
    }).success,
    true,
  );
  assert.equal(
    apiHealthResponseSchema.safeParse({
      status: "ok",
      requestId: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
      extra: true,
    }).success,
    false,
  );
});

test("wallet contracts reject invalid timezones", () => {
  const wallet = {
    id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
    name: "Primary",
    currency: "BRL",
    openingBalanceMinor: 0,
    snapshotLocalDate: "2026-12-01",
    timeZone: "America/Sao_Paulo",
    version: 1,
  };
  assert.equal(
    accountImportSchema.safeParse({
      formatVersion: 1,
      wallet,
      transactions: [],
      confirmImport: true,
    }).success,
    true,
  );
  assert.equal(
    accountImportSchema.safeParse({
      formatVersion: 1,
      wallet: { ...wallet, timeZone: "Mars/Olympus" },
      transactions: [],
      confirmImport: true,
    }).success,
    false,
  );
});

test("wallet creation responses validate their shared strict contract", () => {
  const wallet = {
    id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
    name: "Primary",
    currency: "BRL",
    openingBalanceMinor: 0,
    snapshotLocalDate: "2026-12-01",
    timeZone: "America/Sao_Paulo",
    version: 1,
  };
  assert.equal(createWalletResponseSchema.safeParse({ wallet }).success, true);
  assert.equal(createWalletResponseSchema.safeParse({ wallet, unexpected: true }).success, false);
});

test("confirmed transactions require actual amounts and effective dates", () => {
  const result = transactionSchema.safeParse({
    id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
    type: "expense",
    description: "Electricity",
    expectedAmountMinor: 12000,
    currency: "BRL",
    dueDate: "2026-12-20",
    status: "CONFIRMED",
    version: 1,
  });
  assert.equal(result.success, false);
});

test("imports require explicit confirmation and reject excess history", () => {
  const payload = {
    formatVersion: 1,
    wallet: {
      id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
      name: "Primary",
      currency: "BRL",
      openingBalanceMinor: 0,
      snapshotLocalDate: "2026-12-01",
      timeZone: "America/Sao_Paulo",
      version: 1,
    },
    transactions: [],
    confirmImport: true,
  };
  assert.equal(accountImportSchema.safeParse(payload).success, true);
  assert.equal(accountImportSchema.safeParse({ ...payload, confirmImport: false }).success, false);
  assert.equal(
    accountImportSchema.safeParse({
      ...payload,
      transactions: [
        {
          id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
          type: "expense",
          description: "Electricity",
          expectedAmountMinor: 12000,
          currency: "USD",
          dueDate: "2026-12-20",
          status: "PENDING",
          version: 1,
        },
      ],
    }).success,
    false,
  );
  const excessiveTransactions = Array.from({ length: 401 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`,
    type: "expense",
    description: "Expense",
    expectedAmountMinor: 100,
    currency: "BRL",
    dueDate: "2026-12-20",
    status: "PENDING",
    version: 1,
  }));
  assert.equal(
    accountImportSchema.safeParse({
      ...payload,
      transactions: excessiveTransactions,
    }).success,
    false,
  );
  assert.equal(
    accountImportSchema.safeParse({
      ...payload,
      transactions: [
        {
          id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
          type: "expense",
          description: "Electricity",
          expectedAmountMinor: 12000,
          currency: "BRL",
          dueDate: "2026-12-20",
          status: "PENDING",
          version: 1,
        },
        {
          id: "c2dba49d-4c44-4d58-ae7e-3c15840473b5",
          type: "expense",
          description: "Water",
          expectedAmountMinor: 3000,
          currency: "BRL",
          dueDate: "2026-12-20",
          status: "PENDING",
          version: 1,
        },
      ],
    }).success,
    false,
  );
  assert.equal(
    accountExportSchema.safeParse({ ...payload, exportedAt: "not-a-date" }).success,
    false,
  );
});

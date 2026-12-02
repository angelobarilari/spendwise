import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const baseUrl = "http://127.0.0.1:5001/demo-spendwise/southamerica-east1/api";
const authEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099";

async function createEmulatorUser() {
  const response = await fetch(
    `http://${authEmulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: `${randomUUID()}@spendwise.test`,
        password: "Spending-Test-Password-1!",
        returnSecureToken: true,
      }),
    },
  );
  assert.equal(response.status, 200);
  return response.json();
}

function createImportPayload() {
  return {
    formatVersion: 1,
    confirmImport: true,
    wallet: {
      id: randomUUID(),
      name: "Test wallet",
      currency: "BRL",
      openingBalanceMinor: 125000,
      snapshotLocalDate: "2025-01-01",
      timeZone: "America/Sao_Paulo",
      version: 1,
    },
    transactions: [
      {
        id: randomUUID(),
        type: "income",
        description: "Salary",
        expectedAmountMinor: 500000,
        confirmedAmountMinor: 500000,
        currency: "BRL",
        dueDate: "2025-01-05",
        effectiveDate: "2025-01-05",
        status: "CONFIRMED",
        version: 1,
      },
    ],
  };
}

test("Functions emulator serves health and generated API contract", async () => {
  const healthResponse = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(healthResponse.status, 200);
  assert.equal((await healthResponse.json()).status, "ok");

  const contractResponse = await fetch(`${baseUrl}/api/v1/openapi.json`);
  assert.equal(contractResponse.status, 200);
  const contract = await contractResponse.json();
  assert.equal(contract.info.title, "Spendwise API");
  assert.ok(contract.paths["/api/v1/health"]);
});

test("API returns an explicit JSON error for missing routes", async () => {
  const missingResponse = await fetch(`${baseUrl}/api/v1/not-found`);
  assert.equal(missingResponse.status, 404);
  assert.equal((await missingResponse.json()).code, "not_found");
});

test("account import and export are authenticated, isolated, and atomic on rejection", async () => {
  const firstUser = await createEmulatorUser();
  const secondUser = await createEmulatorUser();
  const payload = createImportPayload();
  const importedTransactionId = payload.transactions[0]?.id;
  assert.ok(importedTransactionId);

  const importResponse = await fetch(`${baseUrl}/api/v1/account/import`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  assert.equal(importResponse.status, 200);
  assert.deepEqual(await importResponse.json(), {
    status: "imported",
    importedTransactions: 1,
  });

  const exportResponse = await fetch(`${baseUrl}/api/v1/account/export`, {
    headers: { authorization: `Bearer ${firstUser.idToken}` },
  });
  assert.equal(exportResponse.status, 200);
  const exported = await exportResponse.json();
  assert.equal(exported.wallet.id, payload.wallet.id);
  assert.equal(exported.transactions[0].id, importedTransactionId);

  const repeatedImportResponse = await fetch(`${baseUrl}/api/v1/account/import`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  assert.equal(repeatedImportResponse.status, 409);
  assert.equal((await repeatedImportResponse.json()).code, "account_not_empty");

  const invalidImportResponse = await fetch(`${baseUrl}/api/v1/account/import`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secondUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ ...payload, confirmImport: false }),
  });
  assert.equal(invalidImportResponse.status, 400);
  assert.equal((await invalidImportResponse.json()).code, "invalid_import");

  const secondUserExport = await fetch(`${baseUrl}/api/v1/account/export`, {
    headers: { authorization: `Bearer ${secondUser.idToken}` },
  });
  assert.equal(secondUserExport.status, 404);
  assert.equal((await secondUserExport.json()).code, "account_not_found");

  const firstUserExportAfterRejections = await fetch(`${baseUrl}/api/v1/account/export`, {
    headers: { authorization: `Bearer ${firstUser.idToken}` },
  });
  assert.equal(firstUserExportAfterRejections.status, 200);
  const preservedExport = await firstUserExportAfterRejections.json();
  assert.equal(preservedExport.wallet.id, payload.wallet.id);
  assert.equal(preservedExport.transactions.length, 1);
});

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { addCivilDays, civilDateAt } from "@spendwise/domain";
import { runAccountDeletionBatch } from "../.build/features/accounts/account-deletion-batch.js";

const baseUrl = "http://127.0.0.1:5001/demo-spendwise/southamerica-east1/api";
const apiV1Url = `${baseUrl}/api/v1`;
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
  assert.ok(contract.paths["/api/v1/wallet"]);
  assert.ok(contract.paths["/api/v1/recurrences/{id}/occurrences"]);
  assert.ok(contract.paths["/api/v1/account/deletion"]);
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

test("account deletion is recent-authenticated and blocks private API access immediately", async () => {
  const user = await createEmulatorUser();
  const headers = {
    authorization: `Bearer ${user.idToken}`,
    "content-type": "application/json",
  };
  const deletionResponse = await fetch(`${apiV1Url}/account/deletion`, {
    method: "POST",
    headers,
    body: JSON.stringify({ confirmation: "DELETE" }),
  });
  assert.equal(deletionResponse.status, 202);
  const deletion = await deletionResponse.json();
  assert.equal(deletion.status, "scheduled");
  assert.equal(typeof deletion.requestedAt, "string");

  const repeatedDeletionResponse = await fetch(`${apiV1Url}/account/deletion`, {
    method: "POST",
    headers,
    body: JSON.stringify({ confirmation: "DELETE" }),
  });
  assert.equal(repeatedDeletionResponse.status, 202);
  assert.deepEqual(await repeatedDeletionResponse.json(), deletion);

  const blockedWalletResponse = await fetch(`${apiV1Url}/wallet`, {
    headers: { authorization: `Bearer ${user.idToken}` },
  });
  assert.equal(blockedWalletResponse.status, 410);
  assert.equal((await blockedWalletResponse.json()).code, "account_deletion_pending");

  const invalidConfirmationResponse = await fetch(`${apiV1Url}/account/deletion`, {
    method: "POST",
    headers,
    body: JSON.stringify({ confirmation: "delete" }),
  });
  assert.equal(invalidConfirmationResponse.status, 400);

  await runAccountDeletionBatch();
  const deletedUserResponse = await fetch(`${apiV1Url}/wallet`, {
    headers: { authorization: `Bearer ${user.idToken}` },
  });
  assert.equal(deletedUserResponse.status, 401);
});

test("wallet and transaction API enforces ownership, versions, idempotency, and ledger rules", async () => {
  const firstUser = await createEmulatorUser();
  const secondUser = await createEmulatorUser();
  const today = civilDateAt(new Date(), "America/Sao_Paulo");
  const walletPayload = {
    idempotencyKey: randomUUID(),
    name: "Primary",
    currency: "BRL",
    openingBalanceMinor: 125000,
    snapshotAtUtc: "2025-01-01T12:00:00.000Z",
    timeZone: "America/Sao_Paulo",
  };
  const walletResponse = await fetch(`${apiV1Url}/wallet`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(walletPayload),
  });
  assert.equal(walletResponse.status, 201);
  const walletResult = await walletResponse.json();
  assert.equal(walletResult.wallet.snapshotLocalDate, "2025-01-01");
  assert.equal(walletResult.wallet.snapshotLocalDateTime, "2025-01-01T09:00:00");

  const repeatedWalletResponse = await fetch(`${apiV1Url}/wallet`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(walletPayload),
  });
  assert.equal(repeatedWalletResponse.status, 201);
  assert.equal((await repeatedWalletResponse.json()).wallet.id, walletResult.wallet.id);

  const reserveResponse = await fetch(`${apiV1Url}/reserve`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      expectedVersion: 1,
      amountMinor: 5000,
      label: "Emergency",
    }),
  });
  assert.equal(reserveResponse.status, 200);
  assert.equal((await reserveResponse.json()).amountMinor, 5000);

  async function createTransaction(input: Record<string, unknown>) {
    return fetch(`${apiV1Url}/transactions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${firstUser.idToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    });
  }

  const incomeId = randomUUID();
  const salaryPayload = {
    id: incomeId,
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Salary",
    expectedAmountMinor: 500000,
    currency: "BRL",
    dueDate: addCivilDays(today, 7),
  };
  const salaryResponse = await createTransaction(salaryPayload);
  assert.equal(salaryResponse.status, 201);
  assert.equal((await salaryResponse.json()).status, "PENDING");

  const repeatedSalaryResponse = await createTransaction(salaryPayload);
  assert.equal(repeatedSalaryResponse.status, 201);
  assert.equal((await repeatedSalaryResponse.json()).id, incomeId);
  const conflictingKeyResponse = await createTransaction({
    ...salaryPayload,
    description: "Different salary",
  });
  assert.equal(conflictingKeyResponse.status, 409);

  const futureIncomeResponse = await createTransaction({
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Bonus",
    expectedAmountMinor: 100000,
    currency: "BRL",
    dueDate: addCivilDays(today, 10),
  });
  assert.equal(futureIncomeResponse.status, 201);

  const expenseResponse = await createTransaction({
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "expense",
    description: "Water",
    expectedAmountMinor: 8000,
    currency: "BRL",
    dueDate: addCivilDays(today, 2),
  });
  assert.equal(expenseResponse.status, 201);
  const expense = await expenseResponse.json();
  const rescheduleResponse = await fetch(`${apiV1Url}/transactions/${expense.id}/reschedule`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      expectedVersion: 1,
      dueDate: addCivilDays(today, 3),
      idempotencyKey: randomUUID(),
    }),
  });
  assert.equal(rescheduleResponse.status, 200);
  assert.equal((await rescheduleResponse.json()).version, 2);
  const wrongCurrencyResponse = await createTransaction({
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "expense",
    description: "Invalid currency",
    expectedAmountMinor: 100,
    currency: "USD",
    dueDate: addCivilDays(today, 2),
  });
  assert.equal(wrongCurrencyResponse.status, 422);

  const sameDayWithoutAcknowledgement = await createTransaction({
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "expense",
    description: "Snapshot day",
    expectedAmountMinor: 100,
    currency: "BRL",
    dueDate: "2025-01-01",
    status: "CONFIRMED",
    confirmedAmountMinor: 100,
    effectiveDate: "2025-01-01",
  });
  assert.equal(sameDayWithoutAcknowledgement.status, 422);

  const confirmPayload = {
    expectedVersion: 1,
    actualAmountMinor: 480000,
    effectiveDate: today,
    sameDaySnapshotAcknowledged: false,
    idempotencyKey: randomUUID(),
  };
  const confirmationResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/confirm`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(confirmPayload),
  });
  assert.equal(confirmationResponse.status, 200);
  assert.equal((await confirmationResponse.json()).version, 2);

  const repeatedConfirmationResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/confirm`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(confirmPayload),
  });
  assert.equal(repeatedConfirmationResponse.status, 200);
  assert.equal((await repeatedConfirmationResponse.json()).version, 2);

  const staleConfirmationResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/confirm`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      ...confirmPayload,
      idempotencyKey: randomUUID(),
    }),
  });
  assert.equal(staleConfirmationResponse.status, 409);

  const overviewResponse = await fetch(`${apiV1Url}/financial-overview`, {
    headers: { authorization: `Bearer ${firstUser.idToken}` },
  });
  assert.equal(overviewResponse.status, 200);
  const overview = await overviewResponse.json();
  assert.equal(overview.currentBalanceMinor, 605000);
  assert.equal(overview.reserveMinor, 5000);
  assert.equal(overview.commitmentsMinor, 8000);
  assert.equal(overview.freeBalanceMinor, 592000);
  assert.equal(overview.dailyBudgetMinor, 59200);

  const cancelResponse = await fetch(`${apiV1Url}/transactions/${expense.id}/cancel`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      expectedVersion: 2,
      idempotencyKey: randomUUID(),
    }),
  });
  assert.equal(cancelResponse.status, 200);
  assert.equal((await cancelResponse.json()).status, "CANCELED");

  const correctPayload = {
    expectedVersion: 2,
    actualAmountMinor: 490000,
    effectiveDate: today,
    sameDaySnapshotAcknowledged: false,
    idempotencyKey: randomUUID(),
    reason: "Corrected statement amount",
  };
  const correctionResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/corrections`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(correctPayload),
  });
  assert.equal(correctionResponse.status, 200);
  assert.equal((await correctionResponse.json()).version, 3);

  const reversalPayload = {
    expectedVersion: 3,
    idempotencyKey: randomUUID(),
    reason: "Duplicate confirmation",
  };
  const reversalResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/reversals`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(reversalPayload),
  });
  assert.equal(reversalResponse.status, 200);
  const reversed = await reversalResponse.json();
  assert.equal(reversed.status, "CONFIRMED");
  assert.ok(reversed.reversedByAdjustmentId);

  const secondReversalResponse = await fetch(`${apiV1Url}/transactions/${incomeId}/reversals`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${firstUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      expectedVersion: 4,
      idempotencyKey: randomUUID(),
      reason: "Attempt a second reversal",
    }),
  });
  assert.equal(secondReversalResponse.status, 409);

  const accountExportResponse = await fetch(`${apiV1Url}/account/export`, {
    headers: { authorization: `Bearer ${firstUser.idToken}` },
  });
  assert.equal(accountExportResponse.status, 200);
  const { exportedAt: _exportedAt, ...accountExport } = await accountExportResponse.json();
  assert.equal(accountExport.formatVersion, 2);
  assert.equal(accountExport.adjustments.length, 2);
  assert.equal(
    accountExport.transactions.find((item: { id: string }) => item.id === incomeId)
      .reversedByAdjustmentId,
    reversed.reversedByAdjustmentId,
  );

  const secondUserTransactionResponse = await fetch(`${apiV1Url}/transactions/${incomeId}`, {
    headers: { authorization: `Bearer ${secondUser.idToken}` },
  });
  assert.equal(secondUserTransactionResponse.status, 404);

  const roundTripImportResponse = await fetch(`${apiV1Url}/account/import`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secondUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ ...accountExport, confirmImport: true }),
  });
  assert.equal(roundTripImportResponse.status, 200);
  const roundTripImport = await roundTripImportResponse.json();
  assert.equal(roundTripImport.importedTransactions, 3);
  assert.equal(roundTripImport.importedAdjustments, 2);

  const roundTripExportResponse = await fetch(`${apiV1Url}/account/export`, {
    headers: { authorization: `Bearer ${secondUser.idToken}` },
  });
  assert.equal(roundTripExportResponse.status, 200);
  const roundTripExport = await roundTripExportResponse.json();
  assert.deepEqual(roundTripExport.adjustments, accountExport.adjustments);
});

test("recurrence API returns stable occurrences and links each materialized occurrence once", async () => {
  const user = await createEmulatorUser();
  const today = civilDateAt(new Date(), "America/Sao_Paulo");
  const walletResponse = await fetch(`${apiV1Url}/wallet`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      name: "Primary",
      currency: "BRL",
      openingBalanceMinor: 125000,
      snapshotAtUtc: "2025-01-01T12:00:00.000Z",
      timeZone: "America/Sao_Paulo",
    }),
  });
  assert.equal(walletResponse.status, 201);

  const recurrenceId = randomUUID();
  const anchorDate = addCivilDays(today, -7);
  const recurrenceResponse = await fetch(`${apiV1Url}/recurrences`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: recurrenceId,
      idempotencyKey: randomUUID(),
      type: "expense",
      description: "Rent",
      expectedAmountMinor: 30000,
      currency: "BRL",
      frequency: "WEEKLY",
      startDate: anchorDate,
      anchorDate,
    }),
  });
  assert.equal(recurrenceResponse.status, 201);
  const recurrence = await recurrenceResponse.json();
  assert.equal(recurrence.status, "ACTIVE");
  assert.equal(recurrence.version, 1);

  async function createOccurrence(date: string) {
    const occurrenceId = `${recurrenceId}:${date}`;
    const response = await fetch(`${apiV1Url}/transactions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${user.idToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        id: randomUUID(),
        idempotencyKey: randomUUID(),
        type: "expense",
        description: "Rent",
        expectedAmountMinor: 30000,
        currency: "BRL",
        dueDate: date,
        recurrenceId,
        occurrenceId,
      }),
    });
    assert.equal(response.status, 201);
    return occurrenceId;
  }

  const occurrenceId = await createOccurrence(anchorDate);
  await createOccurrence(today);
  const futureOccurrenceDate = addCivilDays(today, 7);
  await createOccurrence(futureOccurrenceDate);

  const duplicateOccurrenceResponse = await fetch(`${apiV1Url}/transactions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: randomUUID(),
      idempotencyKey: randomUUID(),
      type: "expense",
      description: "Rent",
      expectedAmountMinor: 30000,
      currency: "BRL",
      dueDate: anchorDate,
      recurrenceId,
      occurrenceId,
    }),
  });
  assert.equal(duplicateOccurrenceResponse.status, 409);

  const nextDate = addCivilDays(anchorDate, 21);
  const occurrencesResponse = await fetch(
    `${apiV1Url}/recurrences/${recurrenceId}/occurrences?from=${anchorDate}&to=${nextDate}`,
    { headers: { authorization: `Bearer ${user.idToken}` } },
  );
  assert.equal(occurrencesResponse.status, 200);
  const occurrences = await occurrencesResponse.json();
  assert.equal(occurrences.occurrences.length, 4);
  assert.equal(occurrences.occurrences[0].occurrenceId, occurrenceId);
  assert.equal(occurrences.occurrences[0].transaction.description, "Rent");
  assert.equal(occurrences.occurrences[1].date, today);
  assert.equal(occurrences.occurrences[2].date, futureOccurrenceDate);

  const updateResponse = await fetch(`${apiV1Url}/recurrences/${recurrenceId}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      expectedVersion: 1,
      description: "Adjusted rent",
      expectedAmountMinor: 35000,
    }),
  });
  assert.equal(updateResponse.status, 200);
  assert.equal((await updateResponse.json()).version, 2);

  const updatedOccurrencesResponse = await fetch(
    `${apiV1Url}/recurrences/${recurrenceId}/occurrences?from=${anchorDate}&to=${nextDate}`,
    { headers: { authorization: `Bearer ${user.idToken}` } },
  );
  const updatedOccurrences = await updatedOccurrencesResponse.json();
  assert.equal(updatedOccurrences.occurrences[0].transaction.expectedAmountMinor, 30000);
  assert.equal(updatedOccurrences.occurrences[0].transaction.description, "Rent");
  assert.equal(updatedOccurrences.occurrences[1].transaction.expectedAmountMinor, 30000);
  assert.equal(updatedOccurrences.occurrences[1].transaction.description, "Rent");
  assert.equal(updatedOccurrences.occurrences[2].transaction.expectedAmountMinor, 35000);
  assert.equal(updatedOccurrences.occurrences[2].transaction.description, "Adjusted rent");
  assert.equal(updatedOccurrences.occurrences[3].description, "Adjusted rent");
  assert.equal(updatedOccurrences.occurrences[3].expectedAmountMinor, 35000);

  const shiftedOccurrenceDate = addCivilDays(today, 2);
  const scheduleUpdateResponse = await fetch(`${apiV1Url}/recurrences/${recurrenceId}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      expectedVersion: 2,
      anchorDate: shiftedOccurrenceDate,
    }),
  });
  assert.equal(scheduleUpdateResponse.status, 200);
  assert.equal((await scheduleUpdateResponse.json()).version, 3);

  const shiftedOccurrencesResponse = await fetch(
    `${apiV1Url}/recurrences/${recurrenceId}/occurrences?from=${today}&to=${addCivilDays(today, 14)}`,
    { headers: { authorization: `Bearer ${user.idToken}` } },
  );
  const shiftedOccurrences = await shiftedOccurrencesResponse.json();
  const shiftedOccurrence = shiftedOccurrences.occurrences.find(
    (item: { date: string }) => item.date === shiftedOccurrenceDate,
  );
  const unchangedTodayOccurrence = shiftedOccurrences.occurrences.find(
    (item: { date: string }) => item.date === today,
  );
  assert.equal(shiftedOccurrence.transaction.dueDate, shiftedOccurrenceDate);
  assert.equal(
    shiftedOccurrence.transaction.occurrenceId,
    `${recurrenceId}:${shiftedOccurrenceDate}`,
  );
  assert.equal(unchangedTodayOccurrence.transaction.dueDate, today);
  assert.equal(
    shiftedOccurrences.occurrences.some(
      (item: { date: string }) => item.date === futureOccurrenceDate,
    ),
    false,
  );

  const incomeAnchorDate = addCivilDays(anchorDate, 14);
  const incomeRecurrenceId = randomUUID();
  const incomeRecurrenceResponse = await fetch(`${apiV1Url}/recurrences`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: incomeRecurrenceId,
      idempotencyKey: randomUUID(),
      type: "income",
      description: "Paycheck",
      expectedAmountMinor: 100000,
      currency: "BRL",
      frequency: "WEEKLY",
      startDate: incomeAnchorDate,
      anchorDate: incomeAnchorDate,
    }),
  });
  assert.equal(incomeRecurrenceResponse.status, 201);

  const materializedIncomeResponse = await fetch(`${apiV1Url}/transactions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: randomUUID(),
      idempotencyKey: randomUUID(),
      type: "income",
      description: "Paycheck",
      expectedAmountMinor: 100000,
      currency: "BRL",
      dueDate: incomeAnchorDate,
      recurrenceId: incomeRecurrenceId,
      occurrenceId: `${incomeRecurrenceId}:${incomeAnchorDate}`,
    }),
  });
  assert.equal(materializedIncomeResponse.status, 201);

  const plannedIncomeResponse = await fetch(`${apiV1Url}/transactions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: randomUUID(),
      idempotencyKey: randomUUID(),
      type: "income",
      description: "",
      expectedAmountMinor: 22000,
      currency: "BRL",
      dueDate: incomeAnchorDate,
    }),
  });
  assert.equal(plannedIncomeResponse.status, 201);

  const overviewResponse = await fetch(`${apiV1Url}/financial-overview`, {
    headers: { authorization: `Bearer ${user.idToken}` },
  });
  assert.equal(overviewResponse.status, 200);
  const overview = await overviewResponse.json();
  assert.equal(overview.targetDate, incomeAnchorDate);
  assert.equal(overview.expectedIncomeMinor, 122000);
  assert.equal(overview.commitmentsMinor, 95000);
  assert.equal(overview.freeBalanceMinor, 30000);
  assert.equal(overview.dailyBudgetMinor, Math.floor(30000 / 7));

  const confirmedOccurrenceDate = addCivilDays(today, 9);
  const confirmedOccurrenceResponse = await fetch(`${apiV1Url}/transactions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: randomUUID(),
      idempotencyKey: randomUUID(),
      type: "expense",
      description: "Adjusted rent",
      expectedAmountMinor: 35000,
      currency: "BRL",
      dueDate: confirmedOccurrenceDate,
      status: "CONFIRMED",
      confirmedAmountMinor: 35000,
      effectiveDate: confirmedOccurrenceDate,
      recurrenceId,
      occurrenceId: `${recurrenceId}:${confirmedOccurrenceDate}`,
    }),
  });
  assert.equal(confirmedOccurrenceResponse.status, 201);

  const secondScheduleDate = addCivilDays(today, 3);
  const secondScheduleUpdateResponse = await fetch(`${apiV1Url}/recurrences/${recurrenceId}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      expectedVersion: 3,
      anchorDate: secondScheduleDate,
    }),
  });
  assert.equal(secondScheduleUpdateResponse.status, 200);

  const immutableOccurrencesResponse = await fetch(
    `${apiV1Url}/recurrences/${recurrenceId}/occurrences?from=${today}&to=${addCivilDays(today, 20)}`,
    { headers: { authorization: `Bearer ${user.idToken}` } },
  );
  const immutableOccurrences = await immutableOccurrencesResponse.json();
  const confirmedOccurrence = immutableOccurrences.occurrences.find(
    (item: { date: string }) => item.date === confirmedOccurrenceDate,
  );
  assert.equal(confirmedOccurrence.transaction.dueDate, confirmedOccurrenceDate);
  assert.equal(confirmedOccurrence.transaction.status, "CONFIRMED");

  const invalidScheduleUpdateResponse = await fetch(`${apiV1Url}/recurrences/${recurrenceId}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${user.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      expectedVersion: 4,
      anchorDate: addCivilDays(today, 6),
      endDate: addCivilDays(today, 5),
    }),
  });
  assert.equal(invalidScheduleUpdateResponse.status, 400);
  assert.equal((await invalidScheduleUpdateResponse.json()).code, "invalid_recurrence_end_date");

  const accountExportResponse = await fetch(`${apiV1Url}/account/export`, {
    headers: { authorization: `Bearer ${user.idToken}` },
  });
  assert.equal(accountExportResponse.status, 200);
  const recurrenceExport = await accountExportResponse.json();
  assert.equal(recurrenceExport.formatVersion, 2);
  assert.equal(recurrenceExport.recurrences.length, 2);
  assert.ok(recurrenceExport.recurrences.some((item: { id: string }) => item.id === recurrenceId));

  const secondUser = await createEmulatorUser();
  const { exportedAt: _exportedAt, ...accountImport } = recurrenceExport;
  const importResponse = await fetch(`${apiV1Url}/account/import`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secondUser.idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ ...accountImport, confirmImport: true }),
  });
  assert.equal(importResponse.status, 200);
  assert.equal((await importResponse.json()).importedRecurrences, 2);
});

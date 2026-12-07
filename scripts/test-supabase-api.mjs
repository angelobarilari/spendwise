import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const platformSuffix = {
  win32: "windows-x64",
  linux: "linux-x64",
  darwin: "darwin-x64",
}[process.platform];
if (!platformSuffix) {
  throw new Error(`The Supabase CLI is not configured for ${process.platform}.`);
}

const supabaseBinary = resolve(
  `node_modules/@supabase/cli-${platformSuffix}/bin/supabase${process.platform === "win32" ? ".exe" : ""}`,
);
if (!existsSync(supabaseBinary)) {
  throw new Error("Install the project dependencies before running the Supabase API tests.");
}
const supabaseStatus = JSON.parse(
  execFileSync(supabaseBinary, ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const email = `supabase-api-${randomUUID()}@example.test`;
const password = `Test-${randomUUID()}!`;
const adminHeaders = {
  apikey: supabaseStatus.SERVICE_ROLE_KEY,
  Authorization: `Bearer ${supabaseStatus.SERVICE_ROLE_KEY}`,
};
let userId;
let importUserId;
let deletionJobCreated = false;
let primaryUserDeleted = false;

async function readJson(response) {
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

async function assertApiError(response, status, code) {
  assert.equal(response.status, status);
  const body = await readJson(response);
  assert.equal(body.code, code);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/i);
  return body;
}

try {
  const createUserResponse = await fetch(`${supabaseStatus.API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  assert.ok(createUserResponse.ok, "Local Supabase Auth should create a synthetic test user.");
  const createdUserBody = await readJson(createUserResponse);
  const createdUser = createdUserBody.user ?? createdUserBody;
  assert.equal(typeof createdUser.id, "string", "Auth should return the synthetic user ID.");
  userId = createdUser.id;

  const signInResponse = await fetch(
    `${supabaseStatus.API_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: supabaseStatus.ANON_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    },
  );
  assert.ok(signInResponse.ok, "The synthetic Supabase user should be able to sign in.");
  const session = await readJson(signInResponse);
  const clientHeaders = {
    apikey: supabaseStatus.ANON_KEY,
    Authorization: `Bearer ${session.access_token}`,
  };
  const functionUrl = `${supabaseStatus.FUNCTIONS_URL ?? `${supabaseStatus.API_URL}/functions/v1`}/api/api/v1`;
  const apiRequest = (path, method, body) =>
    fetch(`${functionUrl}${path}`, {
      method,
      headers: {
        ...clientHeaders,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const healthResponse = await fetch(`${functionUrl}/health`);
  assert.equal(healthResponse.status, 200);
  assert.equal((await readJson(healthResponse)).status, "ok");

  const unauthenticatedResponse = await fetch(`${functionUrl}/wallet`, {
    headers: { apikey: supabaseStatus.ANON_KEY },
  });
  await assertApiError(unauthenticatedResponse, 401, "unauthenticated");

  const malformedJsonResponse = await fetch(`${functionUrl}/wallet`, {
    method: "POST",
    headers: { ...clientHeaders, "content-type": "application/json" },
    body: "{",
  });
  await assertApiError(malformedJsonResponse, 400, "invalid_json");

  const oversizedJsonResponse = await fetch(`${functionUrl}/wallet`, {
    method: "POST",
    headers: { ...clientHeaders, "content-type": "application/json" },
    body: " ".repeat(512 * 1024 + 1),
  });
  await assertApiError(oversizedJsonResponse, 413, "request_too_large");

  const emptyWalletResponse = await fetch(`${functionUrl}/wallet`, {
    headers: clientHeaders,
  });
  await assertApiError(emptyWalletResponse, 404, "wallet_not_found");

  const invalidWalletResponse = await apiRequest("/wallet", "POST", {
    idempotencyKey: randomUUID(),
    name: "",
    currency: "USD",
    openingBalanceMinor: 1000,
    snapshotAtUtc: new Date().toISOString(),
    timeZone: "America/Sao_Paulo",
  });
  const invalidWallet = await assertApiError(invalidWalletResponse, 400, "invalid_request");
  assert.ok(invalidWallet.fieldErrors.name.length > 0);

  const walletRequest = {
    idempotencyKey: randomUUID(),
    name: "  Test wallet  ",
    currency: "USD",
    openingBalanceMinor: 1000,
    snapshotAtUtc: new Date().toISOString(),
    timeZone: "America/Sao_Paulo",
  };
  const [createWalletResponse, concurrentCreateResponse] = await Promise.all([
    apiRequest("/wallet", "POST", walletRequest),
    apiRequest("/wallet", "POST", walletRequest),
  ]);
  assert.equal(createWalletResponse.status, 201);
  assert.equal(concurrentCreateResponse.status, 201);
  const createdWallet = await readJson(createWalletResponse);
  const concurrentWallet = await readJson(concurrentCreateResponse);
  assert.deepEqual(concurrentWallet, createdWallet);
  assert.equal(createdWallet.wallet.name, "Test wallet");
  assert.equal(createdWallet.wallet.version, 1);
  assert.equal(createdWallet.wallet.snapshotTimeZone, "America/Sao_Paulo");

  const recurrenceListResponse = await apiRequest("/recurrences", "GET");
  assert.equal(recurrenceListResponse.status, 200);
  assert.deepEqual(await readJson(recurrenceListResponse), []);

  const missingRecurrenceResponse = await apiRequest(
    `/recurrences/${randomUUID()}/occurrences?from=2026-01-01&to=2026-01-31`,
    "GET",
  );
  await assertApiError(missingRecurrenceResponse, 404, "recurrence_not_found");

  const invalidOccurrenceRangeResponse = await apiRequest(
    `/recurrences/${randomUUID()}/occurrences?from=2026-02-01&to=2026-01-31`,
    "GET",
  );
  await assertApiError(invalidOccurrenceRangeResponse, 400, "invalid_date_range");

  const overviewResponse = await apiRequest("/financial-overview", "GET");
  assert.equal(overviewResponse.status, 200);
  const overview = await readJson(overviewResponse);
  assert.equal(overview.currency, "USD");
  assert.equal(overview.status, "NEEDS_TARGET");
  assert.equal(overview.targetDate, null);
  assert.equal(overview.dailyBudgetMinor, null);
  assert.equal(overview.currentBalanceMinor, 1000);
  assert.equal(overview.reserveMinor, 0);

  const recurrenceRequest = {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Synthetic weekly income",
    expectedAmountMinor: 2500,
    currency: createdWallet.wallet.currency,
    frequency: "WEEKLY",
    startDate: "2027-01-15",
    anchorDate: "2027-01-15",
  };
  const createRecurrenceResponse = await apiRequest("/recurrences", "POST", recurrenceRequest);
  assert.equal(createRecurrenceResponse.status, 201, await createRecurrenceResponse.clone().text());
  const createdRecurrence = await readJson(createRecurrenceResponse);
  assert.equal(createdRecurrence.id, recurrenceRequest.id);
  assert.equal(createdRecurrence.status, "ACTIVE");
  assert.equal(createdRecurrence.version, 1);
  assert.equal(createdRecurrence.note, undefined);

  const replayRecurrenceResponse = await apiRequest("/recurrences", "POST", recurrenceRequest);
  assert.equal(replayRecurrenceResponse.status, 201);
  assert.deepEqual(await readJson(replayRecurrenceResponse), createdRecurrence);

  const recurrenceListWithCreatedResponse = await apiRequest("/recurrences", "GET");
  assert.deepEqual(await readJson(recurrenceListWithCreatedResponse), [createdRecurrence]);

  const occurrencesResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}/occurrences?from=2027-01-01&to=2027-01-31`,
    "GET",
  );
  assert.equal(occurrencesResponse.status, 200);
  const recurrenceOccurrences = await readJson(occurrencesResponse);
  assert.deepEqual(
    recurrenceOccurrences.occurrences.map((occurrence) => occurrence.date),
    ["2027-01-15", "2027-01-22", "2027-01-29"],
  );
  assert.ok(
    recurrenceOccurrences.occurrences.every(
      (occurrence) => occurrence.recurrenceId === recurrenceRequest.id,
    ),
  );

  const recurringIncomeOverviewResponse = await apiRequest("/financial-overview", "GET");
  assert.equal(recurringIncomeOverviewResponse.status, 200);
  const recurringIncomeOverview = await readJson(recurringIncomeOverviewResponse);
  assert.equal(recurringIncomeOverview.status, "READY");
  assert.equal(recurringIncomeOverview.targetDate, "2027-01-15");
  assert.equal(recurringIncomeOverview.expectedIncomeMinor, 2500);

  const recurrenceUpdateRequest = {
    idempotencyKey: randomUUID(),
    expectedVersion: createdRecurrence.version,
    anchorDate: "2027-01-16",
  };
  const updateRecurrenceResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}`,
    "PATCH",
    recurrenceUpdateRequest,
  );
  assert.equal(updateRecurrenceResponse.status, 200, await updateRecurrenceResponse.clone().text());
  const updatedRecurrence = await readJson(updateRecurrenceResponse);
  assert.equal(updatedRecurrence.anchorDate, "2027-01-16");
  assert.equal(updatedRecurrence.version, 2);

  const replayRecurrenceUpdateResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}`,
    "PATCH",
    recurrenceUpdateRequest,
  );
  assert.equal(replayRecurrenceUpdateResponse.status, 200);
  assert.deepEqual(await readJson(replayRecurrenceUpdateResponse), updatedRecurrence);

  const occurrenceTransactionId = randomUUID();
  const occurrenceTransactionResponse = await apiRequest("/transactions", "POST", {
    id: occurrenceTransactionId,
    idempotencyKey: randomUUID(),
    type: "income",
    description: recurrenceRequest.description,
    expectedAmountMinor: recurrenceRequest.expectedAmountMinor,
    currency: recurrenceRequest.currency,
    dueDate: "2027-01-16",
    recurrenceId: recurrenceRequest.id,
    occurrenceId: `${recurrenceRequest.id}:2027-01-16`,
  });
  assert.equal(occurrenceTransactionResponse.status, 201);

  const remapRecurrenceResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}`,
    "PATCH",
    {
      idempotencyKey: randomUUID(),
      expectedVersion: updatedRecurrence.version,
      anchorDate: "2027-01-17",
    },
  );
  assert.equal(remapRecurrenceResponse.status, 200);
  const remappedRecurrence = await readJson(remapRecurrenceResponse);
  assert.equal(remappedRecurrence.version, 3);

  const remappedTransactionResponse = await apiRequest(
    `/transactions/${occurrenceTransactionId}`,
    "GET",
  );
  assert.equal(remappedTransactionResponse.status, 200);
  const remappedTransaction = await readJson(remappedTransactionResponse);
  assert.equal(remappedTransaction.dueDate, "2027-01-17");
  assert.equal(remappedTransaction.occurrenceId, `${recurrenceRequest.id}:2027-01-17`);

  const cancelRecurrenceResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}`,
    "PATCH",
    {
      idempotencyKey: randomUUID(),
      expectedVersion: remappedRecurrence.version,
      status: "CANCELED",
    },
  );
  assert.equal(cancelRecurrenceResponse.status, 200);

  const canceledOccurrenceTransactionResponse = await apiRequest(
    `/transactions/${occurrenceTransactionId}`,
    "GET",
  );
  assert.equal(canceledOccurrenceTransactionResponse.status, 200);
  assert.equal((await readJson(canceledOccurrenceTransactionResponse)).status, "CANCELED");

  const staleRecurrenceUpdateResponse = await apiRequest(
    `/recurrences/${recurrenceRequest.id}`,
    "PATCH",
    {
      idempotencyKey: randomUUID(),
      expectedVersion: createdRecurrence.version,
      description: "Stale recurrence update",
    },
  );
  await assertApiError(staleRecurrenceUpdateResponse, 409, "version_conflict");

  const recurrenceAuditResponse = await fetch(
    `${supabaseStatus.REST_URL}/audit_log?select=action,entity_type,entity_id,details&account_id=eq.${userId}&entity_id=eq.${recurrenceRequest.id}&action=eq.RECURRENCE_UPDATE`,
    { headers: adminHeaders },
  );
  assert.ok(recurrenceAuditResponse.ok, "The service role should inspect synthetic audit rows.");
  const recurrenceAuditRows = await readJson(recurrenceAuditResponse);
  assert.equal(recurrenceAuditRows.length, 3);
  assert.ok(
    recurrenceAuditRows.every(
      (row) => row.action === "RECURRENCE_UPDATE" && row.entity_type === "recurrence",
    ),
  );

  const transactionId = randomUUID();
  const transactionRequest = {
    id: transactionId,
    idempotencyKey: randomUUID(),
    type: "expense",
    description: "Synthetic overdue transaction",
    expectedAmountMinor: 500,
    currency: createdWallet.wallet.currency,
    dueDate: "2000-01-01",
    note: "Original note",
  };
  const createTransactionResponse = await apiRequest("/transactions", "POST", transactionRequest);
  assert.equal(createTransactionResponse.status, 201);
  const createdTransaction = await readJson(createTransactionResponse);
  assert.equal(createdTransaction.displayStatus, "OVERDUE");

  const replayTransactionResponse = await apiRequest("/transactions", "POST", transactionRequest);
  assert.equal(replayTransactionResponse.status, 201);
  assert.deepEqual(await readJson(replayTransactionResponse), createdTransaction);

  const conflictingTransactionResponse = await apiRequest("/transactions", "POST", {
    ...transactionRequest,
    description: "Different transaction",
  });
  await assertApiError(conflictingTransactionResponse, 409, "idempotency_conflict");

  const invalidEffectiveDateResponse = await apiRequest("/transactions", "POST", {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Invalid historical confirmation",
    expectedAmountMinor: 1000,
    currency: createdWallet.wallet.currency,
    dueDate: createdWallet.wallet.snapshotLocalDate,
    status: "CONFIRMED",
    confirmedAmountMinor: 1000,
    effectiveDate: "2000-01-01",
  });
  await assertApiError(invalidEffectiveDateResponse, 422, "invalid_effective_date");

  const sameDayConfirmedResponse = await apiRequest("/transactions", "POST", {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Same-day acknowledged income",
    expectedAmountMinor: 1000,
    currency: createdWallet.wallet.currency,
    dueDate: createdWallet.wallet.snapshotLocalDate,
    status: "CONFIRMED",
    confirmedAmountMinor: 1000,
    effectiveDate: createdWallet.wallet.snapshotLocalDate,
    sameDaySnapshotAcknowledged: true,
  });
  assert.equal(sameDayConfirmedResponse.status, 201);
  const sameDayConfirmed = await readJson(sameDayConfirmedResponse);
  assert.equal(sameDayConfirmed.status, "CONFIRMED");
  assert.equal(sameDayConfirmed.sameDaySnapshotAcknowledgedAt !== undefined, true);
  assert.equal(sameDayConfirmed.effectiveDate, createdWallet.wallet.snapshotLocalDate);

  const correctTransactionRequest = {
    expectedVersion: 1,
    actualAmountMinor: 1100,
    effectiveDate: createdWallet.wallet.snapshotLocalDate,
    sameDaySnapshotAcknowledged: true,
    idempotencyKey: randomUUID(),
    reason: "Synthetic correction",
  };
  const correctTransactionResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/corrections`,
    "POST",
    correctTransactionRequest,
  );
  assert.equal(correctTransactionResponse.status, 200);
  const correctedTransaction = await readJson(correctTransactionResponse);
  assert.equal(correctedTransaction.confirmedAmountMinor, 1100);
  assert.equal(correctedTransaction.version, 2);

  const replayCorrectionResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/corrections`,
    "POST",
    correctTransactionRequest,
  );
  assert.equal(replayCorrectionResponse.status, 200);
  assert.deepEqual(await readJson(replayCorrectionResponse), correctedTransaction);

  const staleCorrectionResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/corrections`,
    "POST",
    {
      ...correctTransactionRequest,
      expectedVersion: 1,
      idempotencyKey: randomUUID(),
    },
  );
  await assertApiError(staleCorrectionResponse, 409, "version_conflict");

  const reverseTransactionRequest = {
    expectedVersion: 2,
    idempotencyKey: randomUUID(),
    reason: "Synthetic reversal",
  };
  const reverseTransactionResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/reversals`,
    "POST",
    reverseTransactionRequest,
  );
  assert.equal(reverseTransactionResponse.status, 200);
  const reversedTransaction = await readJson(reverseTransactionResponse);
  assert.equal(reversedTransaction.version, 3);
  assert.equal(typeof reversedTransaction.reversedByAdjustmentId, "string");

  const replayReversalResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/reversals`,
    "POST",
    reverseTransactionRequest,
  );
  assert.equal(replayReversalResponse.status, 200);
  assert.deepEqual(await readJson(replayReversalResponse), reversedTransaction);

  const duplicateReversalResponse = await apiRequest(
    `/transactions/${sameDayConfirmed.id}/reversals`,
    "POST",
    {
      ...reverseTransactionRequest,
      expectedVersion: 3,
      idempotencyKey: randomUUID(),
    },
  );
  await assertApiError(duplicateReversalResponse, 409, "transaction_not_reversible");

  const adjustmentsResponse = await fetch(
    `${supabaseStatus.REST_URL}/transaction_adjustments?account_id=eq.${userId}&transaction_id=eq.${sameDayConfirmed.id}`,
    { headers: adminHeaders },
  );
  assert.ok(adjustmentsResponse.ok, "Service role should read synthetic transaction adjustments.");
  const adjustments = await readJson(adjustmentsResponse);
  assert.equal(adjustments.length, 2);
  assert.deepEqual(adjustments.map(({ action }) => action).sort(), ["CORRECT", "REVERSE"]);

  const transactionListResponse = await apiRequest("/transactions?status=OVERDUE", "GET");
  assert.equal(transactionListResponse.status, 200);
  const transactionList = await readJson(transactionListResponse);
  assert.equal(transactionList.transactions.length, 1);
  assert.equal(transactionList.transactions[0].id, transactionId);
  assert.equal(transactionList.transactions[0].displayStatus, "OVERDUE");

  const transactionDetailResponse = await apiRequest(`/transactions/${transactionId}`, "GET");
  assert.equal(transactionDetailResponse.status, 200);
  assert.deepEqual(await readJson(transactionDetailResponse), transactionList.transactions[0]);

  const updateTransactionRequest = {
    idempotencyKey: randomUUID(),
    expectedVersion: 1,
    description: "Updated overdue transaction",
    note: null,
  };
  const updateTransactionResponse = await apiRequest(
    `/transactions/${transactionId}`,
    "PATCH",
    updateTransactionRequest,
  );
  assert.equal(updateTransactionResponse.status, 200);
  const updatedTransaction = await readJson(updateTransactionResponse);
  assert.equal(updatedTransaction.description, "Updated overdue transaction");
  assert.equal(updatedTransaction.note, undefined);
  assert.equal(updatedTransaction.version, 2);

  const replayUpdateTransactionResponse = await apiRequest(
    `/transactions/${transactionId}`,
    "PATCH",
    updateTransactionRequest,
  );
  assert.equal(replayUpdateTransactionResponse.status, 200);
  assert.deepEqual(await readJson(replayUpdateTransactionResponse), updatedTransaction);

  const staleTransactionUpdateResponse = await apiRequest(
    `/transactions/${transactionId}`,
    "PATCH",
    {
      ...updateTransactionRequest,
      idempotencyKey: randomUUID(),
    },
  );
  await assertApiError(staleTransactionUpdateResponse, 409, "version_conflict");

  const rescheduleTransactionRequest = {
    expectedVersion: 2,
    dueDate: "2000-01-02",
    idempotencyKey: randomUUID(),
  };
  const rescheduleTransactionResponse = await apiRequest(
    `/transactions/${transactionId}/reschedule`,
    "POST",
    rescheduleTransactionRequest,
  );
  assert.equal(rescheduleTransactionResponse.status, 200);
  const rescheduledTransaction = await readJson(rescheduleTransactionResponse);
  assert.equal(rescheduledTransaction.dueDate, "2000-01-02");
  assert.equal(rescheduledTransaction.version, 3);

  const cancelTransactionRequest = {
    expectedVersion: 3,
    idempotencyKey: randomUUID(),
    reason: "Synthetic test cancellation",
  };
  const cancelTransactionResponse = await apiRequest(
    `/transactions/${transactionId}/cancel`,
    "POST",
    cancelTransactionRequest,
  );
  assert.equal(cancelTransactionResponse.status, 200);
  const canceledTransaction = await readJson(cancelTransactionResponse);
  assert.equal(canceledTransaction.status, "CANCELED");
  assert.equal(canceledTransaction.version, 4);

  const replayCancelTransactionResponse = await apiRequest(
    `/transactions/${transactionId}/cancel`,
    "POST",
    cancelTransactionRequest,
  );
  assert.equal(replayCancelTransactionResponse.status, 200);
  assert.deepEqual(await readJson(replayCancelTransactionResponse), canceledTransaction);

  const cancellationAuditResponse = await fetch(
    `${supabaseStatus.REST_URL}/audit_log?account_id=eq.${userId}&action=eq.TRANSACTION_CANCEL&entity_id=eq.${transactionId}`,
    { headers: adminHeaders },
  );
  assert.ok(cancellationAuditResponse.ok, "Service role should read the synthetic audit record.");
  const cancellationAudit = await readJson(cancellationAuditResponse);
  assert.equal(cancellationAudit.length, 1);
  assert.equal(cancellationAudit[0].details.reason, "Synthetic test cancellation");

  const pendingForConfirmationResponse = await apiRequest("/transactions", "POST", {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "income",
    description: "Income awaiting confirmation",
    expectedAmountMinor: 1200,
    currency: createdWallet.wallet.currency,
    dueDate: createdWallet.wallet.snapshotLocalDate,
  });
  assert.equal(pendingForConfirmationResponse.status, 201);
  const pendingForConfirmation = await readJson(pendingForConfirmationResponse);
  const confirmTransactionRequest = {
    expectedVersion: 1,
    actualAmountMinor: 1150,
    effectiveDate: createdWallet.wallet.snapshotLocalDate,
    sameDaySnapshotAcknowledged: true,
    idempotencyKey: randomUUID(),
  };
  const confirmTransactionResponse = await apiRequest(
    `/transactions/${pendingForConfirmation.id}/confirm`,
    "POST",
    confirmTransactionRequest,
  );
  assert.equal(confirmTransactionResponse.status, 200);
  const confirmedTransaction = await readJson(confirmTransactionResponse);
  assert.equal(confirmedTransaction.status, "CONFIRMED");
  assert.equal(confirmedTransaction.confirmedAmountMinor, 1150);
  assert.equal(confirmedTransaction.version, 2);

  const invalidTransactionStatusResponse = await apiRequest("/transactions?status=UNKNOWN", "GET");
  await assertApiError(invalidTransactionStatusResponse, 400, "invalid_status");
  const invalidTransactionRangeResponse = await apiRequest(
    "/transactions?from=2026-03-01&to=2025-03-01",
    "GET",
  );
  await assertApiError(invalidTransactionRangeResponse, 400, "invalid_date_range");
  const missingTransactionResponse = await apiRequest(`/transactions/${randomUUID()}`, "GET");
  await assertApiError(missingTransactionResponse, 404, "transaction_not_found");

  const recurrenceId = randomUUID();
  const recurrenceInsertResponse = await fetch(`${supabaseStatus.REST_URL}/recurrences`, {
    method: "POST",
    headers: {
      ...adminHeaders,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      account_id: userId,
      wallet_id: createdWallet.wallet.id,
      id: recurrenceId,
      type: "expense",
      description: "Monthly synthetic rent",
      expected_amount_minor: 50000,
      currency: createdWallet.wallet.currency,
      frequency: "MONTHLY",
      start_date: "2026-01-31",
      anchor_date: "2026-01-31",
      status: "ACTIVE",
    }),
  });
  assert.ok(recurrenceInsertResponse.ok, "Service role should create a synthetic recurrence.");

  const occurrenceRequest = {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    type: "expense",
    description: "Monthly synthetic rent",
    expectedAmountMinor: 50000,
    currency: createdWallet.wallet.currency,
    dueDate: "2026-02-28",
    recurrenceId,
    occurrenceId: `${recurrenceId}:2026-02-28`,
  };
  const occurrenceResponse = await apiRequest("/transactions", "POST", occurrenceRequest);
  assert.equal(occurrenceResponse.status, 201);
  const createdOccurrence = await readJson(occurrenceResponse);
  assert.equal(createdOccurrence.occurrenceId, occurrenceRequest.occurrenceId);

  const duplicateOccurrenceResponse = await apiRequest("/transactions", "POST", {
    ...occurrenceRequest,
    id: randomUUID(),
    idempotencyKey: randomUUID(),
  });
  await assertApiError(duplicateOccurrenceResponse, 409, "occurrence_already_exists");

  const invalidOccurrenceResponse = await apiRequest("/transactions", "POST", {
    ...occurrenceRequest,
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    dueDate: "2026-02-27",
    occurrenceId: `${recurrenceId}:2026-02-27`,
  });
  await assertApiError(invalidOccurrenceResponse, 422, "invalid_recurrence_occurrence");

  const replayWalletResponse = await apiRequest("/wallet", "POST", walletRequest);
  assert.equal(replayWalletResponse.status, 201);
  assert.deepEqual(await readJson(replayWalletResponse), createdWallet);

  const conflictingCreateResponse = await apiRequest("/wallet", "POST", {
    ...walletRequest,
    name: "Different request",
  });
  await assertApiError(conflictingCreateResponse, 409, "idempotency_conflict");

  const duplicateWalletResponse = await apiRequest("/wallet", "POST", {
    ...walletRequest,
    idempotencyKey: randomUUID(),
  });
  await assertApiError(duplicateWalletResponse, 409, "wallet_already_exists");

  const walletUpdateRequest = {
    idempotencyKey: randomUUID(),
    expectedVersion: 1,
    name: "Updated wallet",
    timeZone: "UTC",
  };
  const [updateWalletResponse, concurrentUpdateResponse] = await Promise.all([
    apiRequest("/wallet", "PATCH", walletUpdateRequest),
    apiRequest("/wallet", "PATCH", walletUpdateRequest),
  ]);
  assert.equal(updateWalletResponse.status, 200);
  assert.equal(concurrentUpdateResponse.status, 200);
  const updatedWalletV2 = await readJson(updateWalletResponse);
  assert.deepEqual(await readJson(concurrentUpdateResponse), updatedWalletV2);
  assert.equal(updatedWalletV2.name, "Updated wallet");
  assert.equal(updatedWalletV2.timeZone, "UTC");
  assert.equal(updatedWalletV2.version, 2);

  const nameOnlyUpdateResponse = await apiRequest("/wallet", "PATCH", {
    idempotencyKey: randomUUID(),
    expectedVersion: 2,
    name: "Name-only update",
  });
  assert.equal(nameOnlyUpdateResponse.status, 200);
  const updatedWallet = await readJson(nameOnlyUpdateResponse);
  assert.equal(updatedWallet.name, "Name-only update");
  assert.equal(updatedWallet.timeZone, "UTC");
  assert.equal(updatedWallet.version, 3);

  const staleWalletUpdateResponse = await apiRequest("/wallet", "PATCH", {
    ...walletUpdateRequest,
    idempotencyKey: randomUUID(),
  });
  await assertApiError(staleWalletUpdateResponse, 409, "version_conflict");

  const reserveUpdateRequest = {
    idempotencyKey: randomUUID(),
    expectedVersion: 1,
    amountMinor: 250,
    label: "Emergency fund",
  };
  const [updateReserveResponse, concurrentReserveResponse] = await Promise.all([
    apiRequest("/reserve", "PATCH", reserveUpdateRequest),
    apiRequest("/reserve", "PATCH", reserveUpdateRequest),
  ]);
  assert.equal(updateReserveResponse.status, 200);
  assert.equal(concurrentReserveResponse.status, 200);
  const updatedReserveV2 = await readJson(updateReserveResponse);
  assert.deepEqual(await readJson(concurrentReserveResponse), updatedReserveV2);
  assert.equal(updatedReserveV2.amountMinor, 250);
  assert.equal(updatedReserveV2.label, "Emergency fund");
  assert.equal(updatedReserveV2.version, 2);

  const emptyLabelUpdateResponse = await apiRequest("/reserve", "PATCH", {
    idempotencyKey: randomUUID(),
    expectedVersion: 2,
    amountMinor: 300,
    label: "",
  });
  assert.equal(emptyLabelUpdateResponse.status, 200);
  const updatedReserve = await readJson(emptyLabelUpdateResponse);
  assert.equal(updatedReserve.amountMinor, 300);
  assert.equal(updatedReserve.label, "");
  assert.equal(updatedReserve.version, 3);

  const staleReserveUpdateResponse = await apiRequest("/reserve", "PATCH", {
    ...reserveUpdateRequest,
    idempotencyKey: randomUUID(),
  });
  await assertApiError(staleReserveUpdateResponse, 409, "version_conflict");

  const walletReadResponse = await apiRequest("/wallet", "GET");
  assert.equal(walletReadResponse.status, 200);
  assert.deepEqual(await readJson(walletReadResponse), updatedWallet);
  const reserveReadResponse = await apiRequest("/reserve", "GET");
  assert.equal(reserveReadResponse.status, 200);
  const reserveRead = await readJson(reserveReadResponse);
  assert.equal(reserveRead.amountMinor, 300);
  assert.equal(reserveRead.label, "");

  const accountExportResponse = await apiRequest("/account/export", "GET");
  assert.equal(accountExportResponse.status, 200);
  const accountExport = await readJson(accountExportResponse);
  assert.equal(accountExport.formatVersion, 2);
  assert.ok(accountExport.transactions.length > 0);
  assert.ok(accountExport.recurrences.length > 0);
  assert.ok(accountExport.adjustments.length > 0);

  const importUserEmail = `supabase-import-${randomUUID()}@example.test`;
  const importUserPassword = `Test-${randomUUID()}!`;
  const createImportUserResponse = await fetch(`${supabaseStatus.API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({
      email: importUserEmail,
      password: importUserPassword,
      email_confirm: true,
    }),
  });
  assert.ok(createImportUserResponse.ok, "Auth should create a synthetic import account.");
  const createImportUserBody = await readJson(createImportUserResponse);
  importUserId = (createImportUserBody.user ?? createImportUserBody).id;
  assert.equal(typeof importUserId, "string");

  const importSignInResponse = await fetch(
    `${supabaseStatus.API_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: supabaseStatus.ANON_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email: importUserEmail, password: importUserPassword }),
    },
  );
  assert.ok(importSignInResponse.ok, "The synthetic import account should be able to sign in.");
  const importSession = await readJson(importSignInResponse);
  const importHeaders = {
    apikey: supabaseStatus.ANON_KEY,
    Authorization: `Bearer ${importSession.access_token}`,
  };
  const importApiRequest = (path, method, body) =>
    fetch(`${functionUrl}${path}`, {
      method,
      headers: {
        ...importHeaders,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const { exportedAt, ...exportForImport } = accountExport;
  const sourceTransaction = accountExport.transactions[0];
  const sourceRecurrence = accountExport.recurrences[0];
  const baseTransaction = {
    type: sourceTransaction.type,
    description: "T".repeat(160),
    expectedAmountMinor: sourceTransaction.expectedAmountMinor,
    currency: accountExport.wallet.currency,
    dueDate: sourceTransaction.dueDate,
    status: "PENDING",
    note: "N".repeat(500),
    version: 1,
  };
  const baseRecurrence = {
    type: sourceRecurrence.type,
    description: "R".repeat(160),
    expectedAmountMinor: sourceRecurrence.expectedAmountMinor,
    currency: accountExport.wallet.currency,
    frequency: "MONTHLY",
    startDate: sourceRecurrence.startDate,
    anchorDate: sourceRecurrence.anchorDate,
    status: "ACTIVE",
    note: "N".repeat(500),
    version: 1,
  };
  const maximumImport = {
    ...exportForImport,
    transactions: Array.from({ length: 400 }, () => ({
      ...baseTransaction,
      id: randomUUID(),
    })),
    recurrences: Array.from({ length: 98 }, () => ({
      ...baseRecurrence,
      id: randomUUID(),
    })),
    adjustments: [],
  };
  const maximumImportRequest = { ...maximumImport, confirmImport: true };
  const maximumImportPayload = JSON.stringify(maximumImportRequest);
  const maximumImportStartedAt = performance.now();
  const importResponse = await importApiRequest("/account/import", "POST", {
    ...maximumImportRequest,
  });
  const maximumImportLatencyMs = performance.now() - maximumImportStartedAt;
  assert.equal(importResponse.status, 200, await importResponse.clone().text());
  const importedResult = await readJson(importResponse);
  assert.equal(importedResult.status, "imported");
  assert.equal(importedResult.importedTransactions, 400);
  assert.equal(importedResult.importedRecurrences, 98);
  assert.equal(importedResult.importedAdjustments, 0);

  const importedAccountExportResponse = await importApiRequest("/account/export", "GET");
  assert.equal(importedAccountExportResponse.status, 200);
  const importedAccountExport = await readJson(importedAccountExportResponse);
  const { exportedAt: importedExportedAt, ...importedAccountData } = importedAccountExport;
  const sortById = (records) => [...records].sort((left, right) => left.id.localeCompare(right.id));
  const normalizeRows = (records) => records.map(({ createdAt, updatedAt, ...record }) => record);
  const comparableAccountData = ({ transactions, recurrences, adjustments, ...account }) => ({
    ...account,
    transactions: sortById(normalizeRows(transactions)),
    recurrences: sortById(normalizeRows(recurrences)),
    adjustments: sortById(normalizeRows(adjustments)),
  });
  assert.deepEqual(
    comparableAccountData(importedAccountData),
    comparableAccountData(maximumImport),
  );
  console.log(
    `Maximum account import: ${Buffer.byteLength(maximumImportPayload)} bytes for 498 records in ${maximumImportLatencyMs.toFixed(1)} ms.`,
  );

  const duplicateImportResponse = await importApiRequest("/account/import", "POST", {
    ...maximumImportRequest,
  });
  await assertApiError(duplicateImportResponse, 409, "account_not_empty");

  for (const table of [
    "wallets",
    "reserves",
    "recurrences",
    "transactions",
    "transaction_adjustments",
    "audit_log",
  ]) {
    const ownRowsResponse = await fetch(
      `${supabaseStatus.REST_URL}/${table}?account_id=eq.${importUserId}&select=account_id`,
      { headers: importHeaders },
    );
    assert.equal(ownRowsResponse.status, 200, `Authenticated REST should allow reading ${table}.`);
    const ownRows = await readJson(ownRowsResponse);
    assert.ok(ownRows.every((row) => row.account_id === importUserId));

    const otherAccountResponse = await fetch(
      `${supabaseStatus.REST_URL}/${table}?account_id=eq.${userId}&select=account_id`,
      { headers: importHeaders },
    );
    assert.equal(otherAccountResponse.status, 200);
    assert.deepEqual(
      await readJson(otherAccountResponse),
      [],
      `Authenticated REST must not expose another account's ${table}.`,
    );
  }

  for (const table of [
    "idempotency_records",
    "account_deletion_jobs",
    "deletion_tombstones",
    "api_rate_limit_buckets",
  ]) {
    const response = await fetch(`${supabaseStatus.REST_URL}/${table}?select=account_id`, {
      headers: importHeaders,
    });
    assert.ok(!response.ok, `Authenticated REST must not expose internal table ${table}.`);
  }

  const forbiddenReplay = await fetch(`${supabaseStatus.REST_URL}/rpc/replay_account_deletions`, {
    method: "POST",
    headers: { ...importHeaders, "content-type": "application/json" },
    body: JSON.stringify({ p_registry: [] }),
  });
  assert.equal(forbiddenReplay.status, 403, "Account clients cannot invoke deletion replay.");

  const deleteAccountResponse = await apiRequest("/account/deletion", "POST", {
    confirmation: "DELETE",
  });
  assert.equal(deleteAccountResponse.status, 202, await deleteAccountResponse.clone().text());
  const deletionResponse = await readJson(deleteAccountResponse);
  assert.equal(deletionResponse.status, "scheduled");
  deletionJobCreated = true;

  const repeatedDeleteAccountResponse = await apiRequest("/account/deletion", "POST", {
    confirmation: "DELETE",
  });
  assert.equal(repeatedDeleteAccountResponse.status, 202);
  assert.deepEqual(await readJson(repeatedDeleteAccountResponse), deletionResponse);
  deletionJobCreated = true;

  const blockedResponse = await fetch(`${functionUrl}/wallet`, {
    headers: clientHeaders,
  });
  await assertApiError(blockedResponse, 410, "account_deletion_pending");
  const blockedMutationResponse = await apiRequest("/reserve", "PATCH", {
    ...reserveUpdateRequest,
    idempotencyKey: randomUUID(),
    expectedVersion: 3,
  });
  await assertApiError(blockedMutationResponse, 410, "account_deletion_pending");

  const disallowedOriginResponse = await fetch(`${functionUrl}/health`, {
    headers: { origin: "https://untrusted.example" },
  });
  await assertApiError(disallowedOriginResponse, 403, "origin_not_allowed");

  for (const [bucket, limit, method, path, body] of [
    ["read", 120, "GET", "/wallet", undefined],
    ["write", 60, "POST", "/account/deletion", { confirmation: "DELETE" }],
  ]) {
    const seedRateLimitResponse = await fetch(
      `${supabaseStatus.REST_URL}/api_rate_limit_buckets?account_id=eq.${userId}&bucket=eq.${bucket}`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          window_started_at: new Date().toISOString(),
          request_count: limit,
        }),
      },
    );
    assert.ok(seedRateLimitResponse.ok, `Service role should seed the ${bucket} rate limit.`);
    assert.equal((await readJson(seedRateLimitResponse)).length, 1);

    const rateLimitedResponse = await apiRequest(path, method, body);
    const rateLimitedError = await assertApiError(rateLimitedResponse, 429, "rate_limited");
    const retryAfter = Number(rateLimitedResponse.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60);
    assert.equal(typeof rateLimitedError.message, "string");
  }

  const claimJobsResponse = await fetch(
    `${supabaseStatus.REST_URL}/rpc/claim_account_deletion_jobs`,
    {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({ p_batch_size: 5 }),
    },
  );
  assert.ok(claimJobsResponse.ok, "The service role should claim due synthetic deletion jobs.");
  const claimedJobs = await readJson(claimJobsResponse);
  assert.equal(claimedJobs.length, 1);
  assert.equal(claimedJobs[0].account_id, userId);

  const prepareDeletionResponse = await fetch(
    `${supabaseStatus.REST_URL}/rpc/prepare_account_deletion`,
    {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({ p_account_id: userId }),
    },
  );
  assert.ok(prepareDeletionResponse.ok);
  assert.equal(await readJson(prepareDeletionResponse), true);

  const deletePrimaryUserResponse = await fetch(
    `${supabaseStatus.API_URL}/auth/v1/admin/users/${userId}`,
    { method: "DELETE", headers: adminHeaders },
  );
  assert.ok(
    deletePrimaryUserResponse.ok,
    "The service role should delete the synthetic Auth user.",
  );
  primaryUserDeleted = true;

  const completeDeletionResponse = await fetch(
    `${supabaseStatus.REST_URL}/rpc/complete_account_deletion`,
    {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({ p_account_id: userId }),
    },
  );
  assert.ok(completeDeletionResponse.ok);
  assert.equal(await readJson(completeDeletionResponse), true);

  const tombstoneResponse = await fetch(
    `${supabaseStatus.REST_URL}/deletion_tombstones?account_id=eq.${userId}&select=deleted_at,retain_until`,
    { headers: adminHeaders },
  );
  assert.ok(tombstoneResponse.ok, "The service role should inspect the deletion tombstone.");
  const tombstones = await readJson(tombstoneResponse);
  assert.equal(tombstones.length, 1);
  assert.ok(
    Date.parse(tombstones[0].retain_until) >= Date.parse(tombstones[0].deleted_at) + 14 * 86400000,
  );

  console.log(
    "Supabase API auth, raw REST isolation, wallet/reserve operations, transaction lifecycle, recurrence workflows, overview forecasting, account export/import round-trip, deletion scheduling/tombstones, idempotency, version conflicts, audit history, and CORS checks passed.",
  );
} finally {
  if (deletionJobCreated && userId) {
    const cleanupJobResponse = await fetch(
      `${supabaseStatus.REST_URL}/account_deletion_jobs?account_id=eq.${userId}`,
      { method: "DELETE", headers: adminHeaders },
    );
    assert.ok(cleanupJobResponse.ok, "Synthetic deletion job cleanup must succeed.");
    const cleanupTombstoneResponse = await fetch(
      `${supabaseStatus.REST_URL}/deletion_tombstones?account_id=eq.${userId}`,
      { method: "DELETE", headers: adminHeaders },
    );
    assert.ok(cleanupTombstoneResponse.ok, "Synthetic deletion tombstone cleanup must succeed.");
  }

  if (importUserId) {
    const deleteImportUserResponse = await fetch(
      `${supabaseStatus.API_URL}/auth/v1/admin/users/${importUserId}`,
      { method: "DELETE", headers: adminHeaders },
    );
    assert.ok(deleteImportUserResponse.ok, "Synthetic import user cleanup must succeed.");
  }

  if (userId && !primaryUserDeleted) {
    const deleteUserResponse = await fetch(
      `${supabaseStatus.API_URL}/auth/v1/admin/users/${userId}`,
      { method: "DELETE", headers: adminHeaders },
    );
    assert.ok(deleteUserResponse.ok, "Synthetic Auth user cleanup must succeed.");
  }
}

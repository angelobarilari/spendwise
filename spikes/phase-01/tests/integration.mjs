import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";

const functionRequire = createRequire(new URL("../functions/index.mjs", import.meta.url));
const { initializeApp } = functionRequire("firebase-admin/app");
const { getAuth } = functionRequire("firebase-admin/auth");
const projectId = "demo-spendwise";
const functionBase = `http://127.0.0.1:5001/${projectId}/us-central1/api`;
const authBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const apiKey = "fake-api-key";

assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
initializeApp({ projectId });

async function postJson(url, body, token, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  return { response, body: await response.json() };
}

async function createUser(verified) {
  const suffix = randomUUID();
  const email = `phase1-${suffix}@example.test`;
  const password = `Secret-${suffix}-123`;
  const signupResponse = await fetch(`${authBase}/accounts:signUp?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: true,
    }),
  });
  assert.equal(signupResponse.status, 200);
  const signup = await signupResponse.json();
  if (!verified) return signup;

  await getAuth().updateUser(signup.localId, { emailVerified: true });
  const signinResponse = await fetch(`${authBase}/accounts:signInWithPassword?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(signinResponse.status, 200);
  const verifiedUser = await signinResponse.json();
  assert.equal(typeof verifiedUser.idToken, "string");
  assert.equal(verifiedUser.idToken.split(".").length, 3);
  const claims = JSON.parse(
    Buffer.from(verifiedUser.idToken.split(".")[1], "base64url").toString("utf8"),
  );
  assert.equal(claims.email_verified, true);
  return verifiedUser;
}

test("Auth, Functions, Firestore isolation, idempotency, lifecycle, and OpenAPI work in emulators", async () => {
  const openApiResponse = await fetch(`${functionBase}/openapi.json`);
  assert.equal(openApiResponse.status, 200);
  const openApi = await openApiResponse.json();
  assert.equal(openApi.openapi, "3.0.0");
  assert.ok(openApi.paths["/wallet/time-zone"]);
  assert.ok(openApi.paths["/transactions/{id}"].patch);
  assert.ok(openApi.paths["/transactions/{id}/confirm"]);
  assert.ok(openApi.paths["/transactions/{id}/reschedule"]);
  assert.ok(openApi.paths["/transactions/{id}/cancel"]);
  assert.ok(openApi.paths["/transactions/{id}/audit"]);
  assert.equal(openApi.components.securitySchemes.bearerAuth.scheme, "bearer");

  const missingToken = await fetch(`${functionBase}/balance`);
  assert.equal(missingToken.status, 401);
  const missingTokenBody = await missingToken.json();
  assert.deepEqual(Object.keys(missingTokenBody), ["error"]);
  assert.deepEqual(Object.keys(missingTokenBody.error).sort(), ["code", "message"]);
  assert.equal(missingTokenBody.error.code, "unauthenticated");

  const unverified = await createUser(false);
  const unverifiedBalance = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${unverified.idToken}` },
  });
  assert.equal(unverifiedBalance.status, 403);
  assert.equal((await unverifiedBalance.json()).error.code, "email_verification_required");

  const alice = await createUser(true);
  const bob = await createUser(true);
  const aliceToken = alice.idToken;
  const bobToken = bob.idToken;

  const rejectedOrigin = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${aliceToken}`, Origin: "https://attacker.example" },
  });
  assert.equal(rejectedOrigin.status, 403);

  const wallet = await fetch(`${functionBase}/wallet`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      openingBalanceMinor: 100000,
      snapshotLocalDate: "2026-01-01",
      timeZone: "America/Sao_Paulo",
    }),
  });
  assert.equal(wallet.status, 200);
  const invalidTimeZone = await fetch(`${functionBase}/wallet/time-zone`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ timeZone: "Mars/Olympus" }),
  });
  assert.equal(invalidTimeZone.status, 400);
  assert.equal((await invalidTimeZone.json()).error.code, "invalid_time_zone");
  const duplicateWallet = await fetch(`${functionBase}/wallet`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      openingBalanceMinor: 100000,
      snapshotLocalDate: "2026-01-01",
      timeZone: "America/Sao_Paulo",
    }),
  });
  assert.equal(duplicateWallet.status, 409);

  const invalidCreate = await postJson(
    `${functionBase}/transactions`,
    {
      idempotencyKey: "invalid-create-key",
      direction: "EXPENSE",
      expectedAmountMinor: 1200,
      dueDate: "2026-02-01",
      uid: bob.localId,
    },
    aliceToken,
  );
  assert.equal(invalidCreate.response.status, 400);
  assert.deepEqual(Object.keys(invalidCreate.body.error).sort(), ["code", "message"]);
  assert.equal(invalidCreate.body.error.code, "invalid_request");
  assert.equal(JSON.stringify(invalidCreate.body).includes("stack"), false);

  const createBody = {
    idempotencyKey: "create-expense-001",
    direction: "EXPENSE",
    expectedAmountMinor: 1200,
    dueDate: "2026-02-01",
  };
  const impossibleDate = await postJson(
    `${functionBase}/transactions`,
    {
      ...createBody,
      idempotencyKey: "invalid-date-create",
      dueDate: "2026-02-30",
    },
    aliceToken,
  );
  assert.equal(impossibleDate.response.status, 400);
  assert.equal(impossibleDate.body.error.code, "invalid_request");

  const created = await postJson(`${functionBase}/transactions`, createBody, aliceToken);
  assert.equal(created.response.status, 201);
  assert.equal(created.body.status, "PENDING");
  assert.equal(created.body.version, 1);
  const timezoneChange = await fetch(`${functionBase}/wallet/time-zone`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ timeZone: "Europe/London" }),
  });
  assert.equal(timezoneChange.status, 200);
  assert.deepEqual(await timezoneChange.json(), { timeZone: "Europe/London" });
  const unchangedCivilDate = await fetch(`${functionBase}/transactions/${created.body.id}`, {
    headers: { Authorization: `Bearer ${aliceToken}`, "X-Time-Zone": "Pacific/Auckland" },
  });
  assert.equal(unchangedCivilDate.status, 200);
  assert.equal((await unchangedCivilDate.json()).dueDate, createBody.dueDate);

  const replayedCreate = await postJson(`${functionBase}/transactions`, createBody, aliceToken);
  assert.equal(replayedCreate.response.status, 201);
  assert.equal(replayedCreate.body.id, created.body.id);
  const reusedCreateKey = await postJson(
    `${functionBase}/transactions`,
    {
      ...createBody,
      expectedAmountMinor: 1300,
    },
    aliceToken,
  );
  assert.equal(reusedCreateKey.response.status, 409);
  assert.equal(reusedCreateKey.body.error.code, "idempotency_key_reused");

  const pendingIncome = await postJson(
    `${functionBase}/transactions`,
    {
      idempotencyKey: "create-income-001",
      direction: "INCOME",
      expectedAmountMinor: 5000,
      dueDate: "2026-03-01",
    },
    aliceToken,
  );
  assert.equal(pendingIncome.response.status, 201);
  const editablePending = await postJson(
    `${functionBase}/transactions`,
    {
      idempotencyKey: "create-editable-income-001",
      direction: "INCOME",
      expectedAmountMinor: 5000,
      dueDate: "2026-03-01",
    },
    aliceToken,
  );
  assert.equal(editablePending.response.status, 201);
  const updateBody = {
    idempotencyKey: "edit-income-001",
    expectedVersion: 1,
    direction: "EXPENSE",
    expectedAmountMinor: 5200,
    dueDate: "2026-03-04",
  };
  const editedResponse = await fetch(`${functionBase}/transactions/${editablePending.body.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(updateBody),
  });
  const editedBody = await editedResponse.json();
  assert.equal(editedResponse.status, 200);
  assert.equal(editedBody.direction, "EXPENSE");
  assert.equal(editedBody.expectedAmountMinor, 5200);
  assert.equal(editedBody.dueDate, "2026-03-04");
  assert.equal(editedBody.version, 2);
  const updateReplay = await fetch(`${functionBase}/transactions/${editablePending.body.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(updateBody),
  });
  assert.deepEqual(await updateReplay.json(), editedBody);
  const staleUpdate = await fetch(`${functionBase}/transactions/${editablePending.body.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...updateBody,
      idempotencyKey: "edit-income-stale",
      expectedVersion: 1,
      expectedAmountMinor: 5300,
    }),
  });
  assert.equal(staleUpdate.status, 409);
  assert.equal((await staleUpdate.json()).error.code, "version_conflict");
  const crossAccountEdit = await fetch(`${functionBase}/transactions/${editablePending.body.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${bobToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      idempotencyKey: "bob-cross-account-edit",
      expectedVersion: 1,
      direction: "INCOME",
      expectedAmountMinor: 1,
      dueDate: "2026-03-05",
    }),
  });
  assert.equal(crossAccountEdit.status, 404);
  const rescheduleBody = {
    idempotencyKey: "reschedule-income-001",
    expectedVersion: 1,
    dueDate: "2026-03-02",
  };
  const rescheduled = await postJson(
    `${functionBase}/transactions/${pendingIncome.body.id}/reschedule`,
    rescheduleBody,
    aliceToken,
  );
  assert.equal(rescheduled.response.status, 200);
  assert.equal(rescheduled.body.dueDate, "2026-03-02");
  assert.equal(rescheduled.body.version, 2);
  const rescheduleReplay = await postJson(
    `${functionBase}/transactions/${pendingIncome.body.id}/reschedule`,
    rescheduleBody,
    aliceToken,
  );
  assert.equal(rescheduleReplay.body.version, 2);
  const changedRescheduleReplay = await postJson(
    `${functionBase}/transactions/${pendingIncome.body.id}/reschedule`,
    { ...rescheduleBody, dueDate: "2026-03-03" },
    aliceToken,
  );
  assert.equal(changedRescheduleReplay.response.status, 409);

  const cancelBody = { idempotencyKey: "cancel-income-001", expectedVersion: 2 };
  const canceled = await postJson(
    `${functionBase}/transactions/${pendingIncome.body.id}/cancel`,
    cancelBody,
    aliceToken,
  );
  assert.equal(canceled.response.status, 200);
  assert.equal(canceled.body.status, "CANCELED");
  assert.equal(canceled.body.version, 3);
  const cancelReplay = await postJson(
    `${functionBase}/transactions/${pendingIncome.body.id}/cancel`,
    cancelBody,
    aliceToken,
  );
  assert.equal(cancelReplay.body.version, 3);

  const aliceRead = await fetch(`${functionBase}/transactions/${created.body.id}`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.equal(aliceRead.status, 200);
  const aliceTransaction = await aliceRead.json();
  assert.equal(aliceTransaction.status, "PENDING");
  assert.equal(aliceTransaction.displayStatus, "OVERDUE");
  const bobRead = await fetch(`${functionBase}/transactions/${created.body.id}`, {
    headers: { Authorization: `Bearer ${bobToken}` },
  });
  assert.equal(bobRead.status, 404);
  const bobBalance = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${bobToken}` },
  });
  assert.equal(bobBalance.status, 404);

  const directFirestoreRead = await fetch(
    `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/users/${alice.localId}/transactions/${created.body.id}`,
    { headers: { Authorization: `Bearer ${aliceToken}` } },
  );
  assert.equal(directFirestoreRead.status, 403);
  const directFirestoreWrite = await fetch(
    `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/users/${alice.localId}/transactions/client-write`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${aliceToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { status: { stringValue: "CONFIRMED" } } }),
    },
  );
  assert.equal(directFirestoreWrite.status, 403);

  const confirmation = {
    idempotencyKey: "confirm-expense-001",
    expectedVersion: 1,
    actualAmountMinor: 1000,
    effectiveDate: "2026-01-01",
    sameDaySnapshotAcknowledged: false,
  };
  const missingSnapshotAcknowledgement = await postJson(
    `${functionBase}/transactions/${created.body.id}/confirm`,
    confirmation,
    aliceToken,
  );
  assert.equal(missingSnapshotAcknowledgement.response.status, 409);
  assert.equal(missingSnapshotAcknowledgement.body.error.code, "snapshot_confirmation_required");

  const beforeSnapshot = await postJson(
    `${functionBase}/transactions/${created.body.id}/confirm`,
    {
      ...confirmation,
      effectiveDate: "2025-12-31",
      sameDaySnapshotAcknowledged: true,
    },
    aliceToken,
  );
  assert.equal(beforeSnapshot.response.status, 409);
  assert.equal(beforeSnapshot.body.error.code, "before_opening_snapshot");

  const confirmedBody = { ...confirmation, sameDaySnapshotAcknowledged: true };
  const confirmed = await postJson(
    `${functionBase}/transactions/${created.body.id}/confirm`,
    confirmedBody,
    aliceToken,
  );
  assert.equal(confirmed.response.status, 200);
  assert.equal(confirmed.body.status, "CONFIRMED");
  assert.equal(confirmed.body.actualAmountMinor, 1000);
  assert.equal(confirmed.body.expectedAmountMinor, 1200);
  assert.equal(confirmed.body.version, 2);

  const confirmationReplay = await postJson(
    `${functionBase}/transactions/${created.body.id}/confirm`,
    confirmedBody,
    aliceToken,
  );
  assert.equal(confirmationReplay.response.status, 200);
  assert.equal(confirmationReplay.body.version, 2);
  const changedConfirmationReplay = await postJson(
    `${functionBase}/transactions/${created.body.id}/confirm`,
    {
      ...confirmedBody,
      actualAmountMinor: 1100,
    },
    aliceToken,
  );
  assert.equal(changedConfirmationReplay.response.status, 409);
  assert.equal(changedConfirmationReplay.body.error.code, "idempotency_key_reused");
  const cancelConfirmed = await postJson(
    `${functionBase}/transactions/${created.body.id}/cancel`,
    { idempotencyKey: "cancel-confirmed-001", expectedVersion: 2 },
    aliceToken,
  );
  assert.equal(cancelConfirmed.response.status, 409);
  assert.equal(cancelConfirmed.body.error.code, "not_pending");

  const balanceAfterConfirmation = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.deepEqual(await balanceAfterConfirmation.json(), { balanceMinor: 99000 });

  const correctionBody = {
    idempotencyKey: "correct-expense-001",
    expectedVersion: 2,
    actualAmountMinor: 1100,
    effectiveDate: "2026-01-02",
    sameDaySnapshotAcknowledged: true,
    reason: "Corrected the receipt total",
  };
  const corrected = await postJson(
    `${functionBase}/transactions/${created.body.id}/correct`,
    correctionBody,
    aliceToken,
  );
  assert.equal(corrected.response.status, 200);
  assert.equal(corrected.body.version, 3);
  assert.equal(corrected.body.expectedAmountMinor, 1200);
  const staleCorrection = await postJson(
    `${functionBase}/transactions/${created.body.id}/correct`,
    {
      ...correctionBody,
      idempotencyKey: "correct-expense-stale",
      actualAmountMinor: 1050,
    },
    aliceToken,
  );
  assert.equal(staleCorrection.response.status, 409);
  assert.equal(staleCorrection.body.error.code, "version_conflict");

  const balanceAfterCorrection = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.deepEqual(await balanceAfterCorrection.json(), { balanceMinor: 98900 });

  const voidBody = {
    idempotencyKey: "void-expense-001",
    expectedVersion: 3,
    reason: "Confirmed in error",
  };
  const voided = await postJson(
    `${functionBase}/transactions/${created.body.id}/void`,
    voidBody,
    aliceToken,
  );
  assert.equal(voided.response.status, 200);
  assert.equal(voided.body.status, "VOIDED");
  assert.equal(voided.body.version, 4);
  const voidReplay = await postJson(
    `${functionBase}/transactions/${created.body.id}/void`,
    voidBody,
    aliceToken,
  );
  assert.equal(voidReplay.response.status, 200);
  assert.equal(voidReplay.body.version, 4);

  const balanceAfterVoid = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.deepEqual(await balanceAfterVoid.json(), { balanceMinor: 100000 });

  const auditResponse = await fetch(`${functionBase}/transactions/${created.body.id}/audit`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.equal(auditResponse.status, 200);
  const audit = await auditResponse.json();
  assert.deepEqual(
    audit.entries.map((entry) => entry.type),
    ["CORRECTION", "REVERSAL"],
  );
  assert.equal(audit.entries[0].actorUid, alice.localId);
  assert.deepEqual(audit.entries[0].before, {
    actualAmountMinor: 1000,
    effectiveDate: "2026-01-01",
    version: 2,
  });
  assert.deepEqual(audit.entries[0].after, {
    actualAmountMinor: 1100,
    effectiveDate: "2026-01-02",
    version: 3,
  });
  assert.equal(audit.entries[0].reason, "Corrected the receipt total");
  assert.equal(typeof audit.entries[0].createdAt, "string");
  assert.equal(audit.entries[1].before.version, 3);
  assert.equal(audit.entries[1].after.status, "VOIDED");

  await new Promise((resolve) => setTimeout(resolve, 1100));
  await getAuth().revokeRefreshTokens(alice.localId);
  const revokedTokenResponse = await fetch(`${functionBase}/balance`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.equal(revokedTokenResponse.status, 401);
});

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const supabaseStatus = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const emailApiUrl = supabaseStatus.MAILPIT_URL;
if (!emailApiUrl) throw new Error("The local Supabase Mailpit URL is unavailable.");

const signupEmail = `supabase-signup-${randomUUID()}@example.test`;
const signupPassword = `Test-${randomUUID()}!`;
const recoveryEmail = `supabase-recovery-${randomUUID()}@example.test`;
const recoveryPassword = `Test-${randomUUID()}!`;
const updatedPassword = `Updated-${randomUUID()}!`;
const adminHeaders = {
  apikey: supabaseStatus.SERVICE_ROLE_KEY,
  Authorization: `Bearer ${supabaseStatus.SERVICE_ROLE_KEY}`,
};
const authHeaders = {
  apikey: supabaseStatus.ANON_KEY,
  "content-type": "application/json",
};
const emailIds = new Set();
let signupUserId;
let recoveryUserId;

async function responseJson(response) {
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

async function authRequest(path, method, body, accessToken) {
  return fetch(`${supabaseStatus.API_URL}/auth/v1${path}`, {
    method,
    headers: {
      ...authHeaders,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function createConfirmedUser(email, password) {
  const response = await fetch(`${supabaseStatus.API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  const body = await responseJson(response);
  assert.ok(response.ok, "Local Auth should create a synthetic recovery user.");
  const user = body.user ?? body;
  assert.equal(typeof user.id, "string", "Local Auth should return the synthetic user ID.");
  return user.id;
}

async function waitForMessage(email) {
  const normalizedEmail = email.toLowerCase();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await fetch(`${emailApiUrl}/api/v1/messages`);
    assert.ok(response.ok, "Local Mailpit should list captured messages.");
    const result = await responseJson(response);
    const message = result.messages.find((candidate) =>
      candidate.To.some((recipient) => recipient.Address.toLowerCase() === normalizedEmail),
    );
    if (message) {
      emailIds.add(message.ID);
      return message;
    }
    await delay(250);
  }
  throw new Error(`Local Auth did not send the expected email to ${email}.`);
}

async function verificationLink(message, expectedType) {
  const response = await fetch(`${emailApiUrl}/api/v1/message/${message.ID}`);
  assert.ok(response.ok, "Local Mailpit should return the captured message.");
  const detail = await responseJson(response);
  const content = `${detail.Text ?? ""}\n${detail.HTML ?? ""}`
    .replaceAll("&amp;", "&")
    .replaceAll("&#x3D;", "=");
  const links = content.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
  const link = links
    .map((candidate) => candidate.replace(/[),.]+$/, ""))
    .find((candidate) => {
      const url = new URL(candidate);
      return (
        url.origin === new URL(supabaseStatus.API_URL).origin &&
        url.pathname === "/auth/v1/verify" &&
        url.searchParams.get("type") === expectedType
      );
    });
  assert.ok(link, `The captured email should contain a ${expectedType} verification link.`);
  return link;
}

async function signIn(email, password) {
  return authRequest("/token?grant_type=password", "POST", { email, password });
}

try {
  const signupResponse = await authRequest(
    `/signup?redirect_to=${encodeURIComponent("http://127.0.0.1:5173/sign-in")}`,
    "POST",
    { email: signupEmail, password: signupPassword },
  );
  const signupBody = await responseJson(signupResponse);
  assert.ok(signupResponse.ok, "Local email signup should send a confirmation message.");
  const signupUser = signupBody.user ?? signupBody;
  signupUserId = signupUser.id;
  assert.equal(typeof signupUserId, "string");
  assert.ok(!signupBody.session, "Unverified signup must not create an authenticated session.");

  const unverifiedSignIn = await signIn(signupEmail, signupPassword);
  assert.equal(unverifiedSignIn.status, 400, "Unverified users must not sign in.");

  const signupMessage = await waitForMessage(signupEmail);
  const signupLink = await verificationLink(signupMessage, "signup");
  const signupVerification = await fetch(signupLink, { redirect: "manual" });
  assert.equal(signupVerification.status, 303, "Signup verification should confirm the email.");
  const verifiedSignIn = await signIn(signupEmail, signupPassword);
  assert.equal(verifiedSignIn.status, 200, "Verified users should sign in.");

  recoveryUserId = await createConfirmedUser(recoveryEmail, recoveryPassword);
  const recoveryResponse = await authRequest(
    `/recover?redirect_to=${encodeURIComponent("http://127.0.0.1:5173/forgot-password")}`,
    "POST",
    { email: recoveryEmail },
  );
  assert.ok(recoveryResponse.ok, "Local Auth should send a password-recovery message.");

  const recoveryMessage = await waitForMessage(recoveryEmail);
  const recoveryLink = await verificationLink(recoveryMessage, "recovery");
  const recoveryVerification = await fetch(recoveryLink, { redirect: "manual" });
  assert.equal(recoveryVerification.status, 303, "Recovery link should start a recovery session.");
  const recoveryLocation = recoveryVerification.headers.get("location");
  assert.ok(recoveryLocation, "Recovery verification should redirect to the configured app.");
  const redirectUrl = new URL(recoveryLocation);
  const recoveryParams = new URLSearchParams(redirectUrl.hash.slice(1));
  const recoveryAccessToken = recoveryParams.get("access_token");
  assert.ok(recoveryAccessToken, "Recovery redirect should contain an access token.");

  const passwordUpdate = await authRequest(
    "/user",
    "PUT",
    { password: updatedPassword },
    recoveryAccessToken,
  );
  assert.equal(passwordUpdate.status, 200, "The recovery session should update the password.");
  const oldPasswordSignIn = await signIn(recoveryEmail, recoveryPassword);
  assert.equal(oldPasswordSignIn.status, 400, "The previous password should stop working.");
  const updatedPasswordSignIn = await signIn(recoveryEmail, updatedPassword);
  assert.equal(updatedPasswordSignIn.status, 200, "The recovered password should sign in.");

  console.log("Local email confirmation and password-recovery round-trips passed.");
} finally {
  for (const userId of [signupUserId, recoveryUserId]) {
    if (!userId) continue;
    const response = await fetch(`${supabaseStatus.API_URL}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: adminHeaders,
    });
    assert.ok(response.ok, "Synthetic Auth users should be deleted after the test.");
  }
  const messageListResponse = await fetch(`${emailApiUrl}/api/v1/messages`);
  assert.ok(messageListResponse.ok, "Local Mailpit should list messages during cleanup.");
  const messageList = await responseJson(messageListResponse);
  for (const message of messageList.messages) {
    if (
      message.To.some((recipient) =>
        [signupEmail, recoveryEmail].includes(recipient.Address.toLowerCase()),
      )
    ) {
      emailIds.add(message.ID);
    }
  }
  if (emailIds.size > 0) {
    const response = await fetch(`${emailApiUrl}/api/v1/messages`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ IDs: [...emailIds] }),
    });
    assert.ok(response.ok, "Synthetic test emails should be removed from local Mailpit.");
  }
}

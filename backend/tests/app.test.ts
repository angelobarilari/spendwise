import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../.build/app.js";
import { environmentSchema } from "../.build/config/schemas/environment-schema.js";
import { isAuthorizedCronRequest } from "../.build/lib/cron-auth.js";

test("cron requests require a matching bearer secret", () => {
  assert.equal(isAuthorizedCronRequest(undefined, "a-secure-secret-that-is-long-enough"), false);
  assert.equal(
    isAuthorizedCronRequest("Bearer wrong", "a-secure-secret-that-is-long-enough"),
    false,
  );
  assert.equal(
    isAuthorizedCronRequest(
      "Bearer a-secure-secret-that-is-long-enough",
      "a-secure-secret-that-is-long-enough",
    ),
    true,
  );
});

test("CORS origins must be exact HTTPS origins outside local development", () => {
  assert.deepEqual(
    environmentSchema.parse({
      CORS_ALLOWED_ORIGINS: "https://app.example.com, https://admin.example.com",
    }).CORS_ALLOWED_ORIGINS,
    ["https://app.example.com", "https://admin.example.com"],
  );
  assert.equal(
    environmentSchema.safeParse({ CORS_ALLOWED_ORIGINS: "https://app.example.com/path" }).success,
    false,
  );
  assert.equal(
    environmentSchema.safeParse({ CORS_ALLOWED_ORIGINS: "http://app.example.com" }).success,
    false,
  );
});

test("API health and errors use explicit JSON responses", async (context) => {
  const server = app.listen(0);
  context.after(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected an ephemeral TCP server.");
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, "ok");

  const disallowedOrigin = await fetch(`${baseUrl}/health`, {
    headers: { origin: "https://untrusted.example" },
  });
  assert.equal(disallowedOrigin.status, 403);
  assert.equal((await disallowedOrigin.json()).code, "origin_not_allowed");
  assert.equal(disallowedOrigin.headers.get("access-control-allow-origin"), null);

  const missing = await fetch(`${baseUrl}/missing`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, "not_found");

  const unauthenticated = await fetch(`${baseUrl}/account/export`);
  assert.equal(unauthenticated.status, 401);
  assert.equal((await unauthenticated.json()).code, "unauthenticated");

  const malformed = await fetch(`${baseUrl}/echo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).code, "invalid_json");
});

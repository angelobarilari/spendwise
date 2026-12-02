import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../.build/app.js";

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

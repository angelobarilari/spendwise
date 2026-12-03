import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { getUid } from "../.build/lib/auth-context.js";
import { HttpError } from "../.build/lib/http-error.js";
import { parseBody } from "../.build/lib/request-validation.js";

test("getUid returns only a non-empty authenticated UID", () => {
  assert.equal(getUid({ uid: "user-123" }), "user-123");
  assert.throws(
    () => getUid({}),
    (error: unknown) =>
      error instanceof HttpError && error.status === 401 && error.code === "unauthenticated",
  );
  assert.throws(() => getUid({ uid: "" }), HttpError);
});

test("parseBody returns validated data and maps nested validation issues", () => {
  const schema = z.object({ profile: z.object({ email: z.string().email() }) });
  assert.deepEqual(parseBody(schema, { profile: { email: "person@example.com" } }), {
    profile: { email: "person@example.com" },
  });

  assert.throws(
    () => parseBody(schema, { profile: { email: "invalid" } }),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 400 &&
      error.code === "invalid_request" &&
      error.fieldErrors?.["profile.email"]?.length === 1,
  );
});

test("parseBody reports root-level validation issues", () => {
  assert.throws(
    () => parseBody(z.object({ name: z.string() }), "not-an-object"),
    (error: unknown) =>
      error instanceof HttpError &&
      error.code === "invalid_request" &&
      error.fieldErrors?._root?.length === 1,
  );
});

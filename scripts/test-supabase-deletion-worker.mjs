import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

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
const supabaseConfig = await readFile(resolve("supabase/config.toml"), "utf8");
const projectId = supabaseConfig.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
assert.ok(projectId, "The local Supabase config should define a project ID.");
const runtimeContainer = `supabase_edge_runtime_${projectId}`;
const runningRuntime = execFileSync(
  "docker",
  ["ps", "--filter", `name=^/${runtimeContainer}$`, "--format", "{{.Names}}"],
  { encoding: "utf8" },
).trim();
assert.equal(
  runningRuntime,
  "",
  "Stop the existing local Edge Runtime before running the deletion-worker test.",
);
const supabaseStatus = JSON.parse(
  execFileSync(supabaseBinary, ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const accountId = randomUUID();
const workerSecret = randomUUID();
const adminHeaders = {
  apikey: supabaseStatus.SERVICE_ROLE_KEY,
  Authorization: `Bearer ${supabaseStatus.SERVICE_ROLE_KEY}`,
};
const functionsUrl = supabaseStatus.FUNCTIONS_URL ?? `${supabaseStatus.API_URL}/functions/v1`;
const workerUrl = `${functionsUrl}/deletion-worker`;
const temporaryDirectory = await mkdtemp(join(tmpdir(), "spendwise-worker-test-"));
const envFile = join(temporaryDirectory, ".env");
let functionServer;

async function responseJson(response) {
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

async function rest(path, method, body) {
  return fetch(`${supabaseStatus.REST_URL}/${path}`, {
    method,
    headers: {
      ...adminHeaders,
      ...(body === undefined
        ? {}
        : { "content-type": "application/json", Prefer: "return=representation" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
}

async function getAccountRecords(table) {
  const response = await rest(`${table}?account_id=eq.${accountId}&select=*`, "GET");
  assert.ok(response.ok, `The service role should inspect ${table}.`);
  return responseJson(response);
}

try {
  await writeFile(envFile, `DELETION_WORKER_SECRET=${workerSecret}\n`, { mode: 0o600 });
  functionServer = spawn(
    supabaseBinary,
    ["functions", "serve", "--env-file", envFile, "deletion-worker"],
    { stdio: "ignore" },
  );

  const pendingAt = new Date().toISOString();
  const pendingResponse = await rest(
    `account_deletion_jobs?status=in.(pending,processing)&next_attempt_at=lte.${encodeURIComponent(pendingAt)}&select=account_id`,
    "GET",
  );
  assert.ok(pendingResponse.ok, "The service role should inspect due deletion jobs.");
  assert.deepEqual(
    await responseJson(pendingResponse),
    [],
    "The worker test must not process unrelated pending account deletions.",
  );

  let ready = false;
  let lastStatus;
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (functionServer.exitCode !== null) {
      throw new Error("The local deletion worker exited before becoming ready.");
    }
    try {
      const response = await fetch(workerUrl, {
        method: "POST",
        headers: {
          apikey: supabaseStatus.ANON_KEY,
          Authorization: "Bearer invalid-readiness-secret",
        },
        signal: AbortSignal.timeout(2_000),
      });
      lastStatus = response.status;
      if (response.status === 401) {
        ready = true;
        break;
      }
      await delay(500);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Unknown connection error";
      await delay(500);
    }
  }
  if (!ready) {
    throw new Error(
      `The local deletion worker did not become ready (HTTP ${lastStatus ?? "none"}; ${lastError ?? "no response"}).`,
    );
  }

  const now = new Date().toISOString();
  const insertResponse = await rest("account_deletion_jobs", "POST", {
    account_id: accountId,
    status: "pending",
    requested_at: now,
    attempts: 0,
    next_attempt_at: now,
    updated_at: now,
  });
  assert.ok(insertResponse.ok, "The service role should add the synthetic missing-user job.");

  const workerResponse = await fetch(workerUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${workerSecret}` },
    signal: AbortSignal.timeout(30_000),
  });
  assert.equal(workerResponse.status, 200, await workerResponse.clone().text());
  assert.deepEqual(await responseJson(workerResponse), { processed: 1, retried: 0 });

  const jobs = await getAccountRecords("account_deletion_jobs");
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].status, "completed");
  assert.equal(jobs[0].attempts, 1);
  const tombstones = await getAccountRecords("deletion_tombstones");
  assert.equal(tombstones.length, 1);
  assert.ok(
    Date.parse(tombstones[0].retain_until) >= Date.parse(tombstones[0].deleted_at) + 14 * 86400000,
  );

  console.log("The local deletion worker completed a job whose Auth user was already absent.");
} finally {
  try {
    for (const table of ["account_deletion_jobs", "deletion_tombstones"]) {
      const response = await rest(`${table}?account_id=eq.${accountId}`, "DELETE");
      assert.ok(response.ok, `Synthetic ${table} cleanup should succeed.`);
    }
  } finally {
    try {
      if (functionServer) {
        if (functionServer.exitCode === null) {
          functionServer.kill();
          await new Promise((resolveExit) => functionServer.once("exit", resolveExit));
        }
        const activeRuntime = execFileSync(
          "docker",
          ["ps", "--filter", `name=^/${runtimeContainer}$`, "--format", "{{.Names}}"],
          { encoding: "utf8" },
        ).trim();
        if (activeRuntime) {
          execFileSync("docker", ["stop", runtimeContainer], { stdio: "ignore" });
        }
      }
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }
}

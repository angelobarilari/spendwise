import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";

const container = "supabase_db_spendwise";
const suffix = randomBytes(6).toString("hex");
const source = `spendwise_recovery_source_${suffix}`;
const restored = `spendwise_recovery_restore_${suffix}`;
const created = [];
const deletedId = randomUUID();
const survivorId = randomUUID();
const key = randomBytes(32);
const artifactDirectory = resolve(".data/recovery", suffix);

function docker(args, input) {
  try {
    return execFileSync("docker", args, {
      input,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (error) {
    // SQL errors can include row contents; never print the input or raw subprocess buffers.
    const diagnostic = args.includes("pg_restore")
      ? error.stderr
          ?.toString()
          .split("\n")
          .find((line) => line.includes("ERROR:"))
          ?.replace(/"[^"]*"|'[^']*'/g, "[object]")
      : undefined;
    const missingSchema = error.stderr
      ?.toString()
      .match(/schema "([A-Za-z_]+)" does not exist/)?.[1];
    throw new Error(
      `The isolated recovery command failed (${args[0]}).${diagnostic ? ` ${diagnostic}` : ""}${missingSchema ? ` Missing schema: ${missingSchema}.` : ""}`,
    );
  }
}

function sql(database, statement) {
  assert.match(database, /^spendwise_recovery_(source|restore)_[0-9a-f]{12}$/);
  return docker(
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-U",
      "postgres",
      "-d",
      database,
      "-Atq",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    statement,
  )
    .toString()
    .trim();
}

function omitCronSetupForRecovery(statement) {
  const extensionPattern = /^[ \t]*create extension if not exists pg_cron;[ \t]*$/gim;
  const schedulePattern = /^[ \t]*select cron\.schedule\([\s\S]*?^[ \t]*\);[ \t]*$/gim;
  const extensions = statement.match(extensionPattern) ?? [];
  const schedules = statement.match(schedulePattern) ?? [];
  assert.equal(
    extensions.length,
    schedules.length,
    "Recovery migrations must install and schedule pg_cron together.",
  );
  assert.ok(
    extensions.length <= 1,
    "Recovery drill only supports one pg_cron setup per migration.",
  );
  if (extensions.length === 0) return statement;
  const withoutCron = statement.replace(extensionPattern, "").replace(schedulePattern, "");
  assert.doesNotMatch(
    withoutCron,
    /\bcron\./i,
    "Unexpected pg_cron dependency in recovery migration.",
  );
  return withoutCron;
}

function seal(bytes, kind) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`spendwise-recovery-v1:${kind}`));
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return {
    version: 1,
    kind,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

function unseal(envelope, kind, decryptionKey = key) {
  assert.equal(envelope.version, 1);
  assert.equal(envelope.kind, kind);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    decryptionKey,
    Buffer.from(envelope.iv, "base64"),
  );
  decipher.setAAD(Buffer.from(`spendwise-recovery-v1:${kind}`));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]);
}

function localEndpoint(value) {
  return /^(unix:|npipe:|tcp:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(value);
}

const endpoint = docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"])
  .toString()
  .trim();
assert.ok(localEndpoint(endpoint), "Recovery tests require a local Docker context.");
if (process.env.DOCKER_HOST)
  assert.ok(localEndpoint(process.env.DOCKER_HOST), "Remote Docker is forbidden.");
const labels = JSON.parse(
  docker(["inspect", "--format", "{{json .Config.Labels}}", container]).toString(),
);
assert.equal(
  labels["com.supabase.cli.project"],
  "spendwise",
  "Use only the local Spendwise test stack.",
);

try {
  for (const database of [source, restored]) {
    docker(["exec", container, "createdb", "-U", "postgres", "--template=template0", database]);
    created.push(database);
  }
  // Copy provider schema only; build the application schema from versioned migrations.
  // No accounts or financial records are copied from the developer's database.
  const schema = docker([
    "exec",
    container,
    "pg_dump",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "--schema-only",
    "--no-owner",
    "--schema=auth",
    "--schema=extensions",
  ]);
  // Managed roles' future-object defaults belong to the target Supabase installation.
  // Keep explicit object grants and RLS; this drill does not certify those platform defaults.
  const schemaSql = schema
    .toString()
    .split("\n")
    .filter((line) => {
      if (!line.startsWith("ALTER DEFAULT PRIVILEGES ")) return true;
      assert.ok(line.endsWith(";"), "Unsupported multiline managed-role default privileges.");
      return false;
    })
    .join("\n");
  sql(source, schemaSql);
  const migrations = (await readdir("supabase/migrations"))
    .filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name))
    .sort();
  assert.ok(migrations.length > 0, "Versioned application migrations must exist.");
  for (const migration of migrations) {
    const migrationSql = await readFile(resolve("supabase/migrations", migration), "utf8");
    // Isolated recovery databases cannot host the stack's pg_cron worker.
    sql(source, omitCronSetupForRecovery(migrationSql));
  }
  sql(
    source,
    `
    insert into auth.users (id, aud, role, email) values
      ('${deletedId}', 'authenticated', 'authenticated', 'restore-deleted@example.test'),
      ('${survivorId}', 'authenticated', 'authenticated', 'restore-survivor@example.test');
    insert into public.wallets (account_id, id, name, currency, opening_balance_minor, snapshot_local_date, time_zone) values
      ('${deletedId}', 'deleted-wallet', 'Synthetic', 'BRL', 12345, '2026-12-01', 'UTC'),
      ('${survivorId}', 'survivor-wallet', 'Synthetic', 'BRL', 54321, '2026-12-01', 'UTC');
    insert into public.transactions (account_id, wallet_id, id, type, description, expected_amount_minor, currency, due_date, status) values
      ('${deletedId}', 'deleted-wallet', 'deleted-item', 'expense', 'Synthetic', 500, 'BRL', '2026-12-10', 'PENDING'),
      ('${survivorId}', 'survivor-wallet', 'survivor-item', 'income', 'Synthetic', 1000, 'BRL', '2026-12-10', 'PENDING');
  `,
  );
  const snapshotAt = Date.now();
  const archive = docker([
    "exec",
    container,
    "pg_dump",
    "-U",
    "postgres",
    "-d",
    source,
    "--format=custom",
    "--no-owner",
  ]);
  const backup = seal(archive, "backup");
  assert.throws(() => unseal(backup, "backup", randomBytes(32)), "Wrong keys must fail closed.");
  const damaged = { ...backup, tag: Buffer.alloc(16).toString("base64") };
  assert.throws(() => unseal(damaged, "backup"), "Tampered archives must be rejected.");

  // Real deletion RPCs run after the backup. Their ledger is retained separately.
  sql(
    source,
    `
    set request.jwt.claim.sub = '${deletedId}';
    set request.jwt.claim.role = 'authenticated';
    select public.request_account_deletion('${randomUUID()}', 'recovery-deletion');
    set request.jwt.claim.role = 'service_role';
    select * from public.claim_account_deletion_jobs(5);
    select public.prepare_account_deletion('${deletedId}');
    delete from auth.users where id = '${deletedId}';
    select public.complete_account_deletion('${deletedId}');
  `,
  );
  const ledgerJson = sql(
    source,
    "select coalesce(jsonb_agg(jsonb_build_object('account_id', account_id, 'deleted_at', deleted_at, 'retain_until', retain_until)), '[]'::jsonb) from public.deletion_tombstones;",
  );
  const ledger = seal(Buffer.from(ledgerJson), "deletions");
  assert.throws(() => unseal(ledger, "backup"), "An archive cannot replace the deletion registry.");
  await mkdir(artifactDirectory, { recursive: true });
  await writeFile(resolve(artifactDirectory, "backup.enc.json"), JSON.stringify(backup));
  await writeFile(resolve(artifactDirectory, "deletions.enc.json"), JSON.stringify(ledger));

  const restoreStarted = performance.now();
  docker(
    [
      "exec",
      "-i",
      container,
      "pg_restore",
      "-U",
      "postgres",
      "-d",
      restored,
      "--no-owner",
      "--exit-on-error",
    ],
    unseal(backup, "backup"),
  );
  assert.equal(
    sql(restored, "select count(*) from auth.users;"),
    "2",
    "The old backup predates deletion.",
  );
  const registry = unseal(ledger, "deletions").toString().replaceAll("'", "''");
  const replay = `set request.jwt.claim.role = 'service_role'; select public.replay_account_deletions('${registry}'::jsonb);`;
  assert.equal(sql(restored, replay), "1", "Replay must remove the restored deleted account.");
  assert.equal(sql(restored, replay), "0", "Replay must be idempotent.");
  assert.equal(sql(restored, `select count(*) from auth.users where id = '${deletedId}';`), "0");
  assert.equal(
    sql(restored, `select count(*) from public.transactions where account_id = '${deletedId}';`),
    "0",
  );
  assert.equal(
    sql(
      restored,
      `select opening_balance_minor = 54321 from public.wallets where account_id = '${survivorId}';`,
    ),
    "t",
    "The surviving wallet is unchanged.",
  );
  assert.equal(
    sql(
      restored,
      `set role authenticated; set request.jwt.claim.sub = '${survivorId}'; select count(*) from public.wallets;`,
    ),
    "1",
    "Own-account RLS reads work after restore.",
  );
  assert.equal(
    sql(
      restored,
      `set role authenticated; set request.jwt.claim.sub = '${deletedId}'; select count(*) from public.wallets;`,
    ),
    "0",
    "The deleted identity cannot read another account.",
  );
  assert.equal(
    sql(
      restored,
      "select bool_and(retain_until >= deleted_at + interval '14 days') from public.deletion_tombstones;",
    ),
    "t",
  );
  const report = {
    checkedAt: new Date().toISOString(),
    syntheticOnly: true,
    cleanApplicationMigrationsApplied: migrations.length,
    applicationSchemaAndSyntheticAuthRowsRestored: true,
    managedRoleDefaultPrivilegesRestored: false,
    deletedAccountReplayed: true,
    replayIdempotent: true,
    ownerIsolationVerified: true,
    encryptedArchivesAuthenticated: true,
    restoreDurationMs: Math.round(performance.now() - restoreStarted),
    snapshotAgeSeconds: Math.ceil((Date.now() - snapshotAt) / 1000),
    scheduledRetentionVerified: false,
    externalRegistryDurabilityVerified: false,
    authLoginAfterRestoreVerified: false,
    productionGatePassed: false,
    keyManagement:
      "Ephemeral in-memory synthetic-test key; production key escrow is not implemented.",
  };
  await mkdir("reports", { recursive: true });
  await writeFile("reports/supabase-recovery.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report));
} finally {
  for (const database of created.reverse()) {
    assert.match(database, /^spendwise_recovery_(source|restore)_[0-9a-f]{12}$/);
    docker(["exec", container, "dropdb", "-U", "postgres", "--if-exists", "--force", database]);
  }
}

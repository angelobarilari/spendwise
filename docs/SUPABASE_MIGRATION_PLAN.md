# Supabase Migration Plan — Spendwise

## Status and scope

The owner authorized local implementation on 2026-12-06 and confirmed there are no Firebase users or production records. The local application uses Supabase Auth, PostgreSQL, RLS, and Deno Edge Functions; the owner also authorized removing the legacy Firebase/Express and provisional Vercel source/configuration from this repository. A hosted Supabase test project was provisioned and configured on 2026-12-07; no Firebase/Vercel project or production data was changed. On 2026-12-10, `npm run check:ci`, Deno checks/tests, public-schema lint, 29 pgTAP assertions, generated-type drift, local Mailpit email tests, synthetic API/RLS integration, deletion-worker completion/retry integration, and the isolated encrypted recovery/tombstone replay drill passed. Production dependency audit reported zero vulnerabilities. The latest local recovery drill applied all 12 application migrations and verified idempotent deletion replay and survivor isolation in 1.193 seconds; this synthetic drill does not establish operational RPO/RTO. On 2026-12-10, the owner reported that Google sign-in through the local frontend and hosted test project appeared successful and confirmed rotating the OAuth client secret; session persistence/logout and hosted browser journeys remain unverified. Arbitrary-user email delivery, unattended no-cost backup scheduling, durable external deletion registry and key custody, scheduled 14-day retention, managed-role default privileges, and Auth login after hosted restore also remain unverified. Production deployment and real financial data remain blocked.

The selected target is Cloudflare Pages Free for the static Vite SPA and Supabase Free for PostgreSQL, Auth, the generated Data REST API, and Deno Edge Functions. The Edge Functions are the application backend; no separate server or Cloudflare Pages Functions are needed. Cloudflare documents static-asset requests as free and unlimited on both free and paid Pages plans. The Free plan allows 500 builds/month with one concurrent build, up to 20,000 files per site, and a 25 MiB maximum per asset. Pages automatically falls back to the root `index.html` for SPA routes when there is no top-level `404.html`. Configure the project with repository root `.`, Node version `22`, install command `npm ci`, build command `npm run build`, and output directory `frontend/dist`. Set `VITE_SUPABASE_URL` and the public anon/publishable key as build variables; never expose the service-role key. Configure Supabase `CORS_ALLOWED_ORIGINS` and Auth redirects only for approved origins. The Self-Serve Subscription Agreement permits free services to be changed or terminated and prohibits collecting or processing payment-card information on free-served web properties; Spendwise must not collect card numbers or security codes. Hosted build, CORS, Auth redirects, and environment configuration still require staging validation. The Firebase Emulator API integration suite has been replaced by local Supabase API/RLS tests, and the obsolete Firebase and Vercel repository code/configuration has been removed. Provider selection does not authorize hosted provisioning, deployment, or data cutover.

The owner confirmed there are no Firebase users or production records to migrate. No Firebase or Vercel cloud project was inspected, changed, or deleted. If the data status changes, stop and write a separate user/account/data migration and consent plan.

## Target architecture

**Latest local update (2026-12-10):** `npm run check:ci`, native Deno typechecks and all 19 API/deletion-worker tests, the public-schema database lint, 29 pgTAP assertions, generated database type drift, local Mailpit confirmation/recovery, synthetic API/RLS integration, worker completion/retry integration, and the isolated recovery drill passed. Production dependencies have zero reported vulnerabilities. The encrypted drill applied all 12 application migrations to temporary databases, restored an older snapshot, replayed deletion tombstones idempotently, and verified survivor ownership isolation. It omits only `pg_cron` installation/scheduling in the temporary databases because the local worker is bound to the configured project database; it does not verify scheduled cleanup. Google sign-in has an owner-reported local smoke test against the hosted project; OAuth session persistence/logout and hosted browser journeys remain unverified. Arbitrary-user email delivery, unattended no-cost backup scheduling, durable external deletion registry and key custody, scheduled 14-day retention, managed-role default privileges, and Auth login after hosted restore also remain unverified. Local validation does not establish production RPO/RTO or authorize deployment or real financial data.

**Earlier validation baseline:** A fresh `npm ci`, root `npm run check:ci` (including 12 desktop/mobile Playwright tests), local schema reset/lint, the original 11 pgTAP assertions, generated-type drift check, Deno typechecks/tests, served deletion-worker retry tests, and synthetic Supabase API/RLS integration tests passed before the latest API hardening and provider cleanup.

```text
React/Vite static SPA on Cloudflare Pages Free
  -> typed HTTPS API and Supabase Auth session
  -> Supabase Edge Function API and deletion worker (Deno/TypeScript)
  -> PostgreSQL transactions, constraints, RPC where atomicity is required
  -> row-level security for every exposed account-owned table
```

Cloudflare Pages serves the built static files only. Do not add business API routes or account-deletion scheduling to Pages Functions; the API and deletion worker belong in Supabase. The Pages Free tier does not charge for static-asset requests, but its build/file limits still apply. Using a custom domain would require a separately purchased domain; no domain purchase is included in this decision.

Supabase also generates a PostgREST Data API from the database schema. Use it only where direct table access is deliberately safe under grants and RLS. Keep domain-sensitive workflows—confirmation, correction, reversal, import, deletion, and idempotent writes—behind the Edge Function API or narrowly scoped PostgreSQL functions. Do not expose service-role credentials to the browser.

The `api` Edge Function routes the existing `/api/v1` operations. Edge Functions run on a Deno-compatible runtime; the old Express/Firebase Admin API was not a drop-in deployment and has been removed. Keep `packages/contracts/` and `packages/domain/` runtime-neutral, and preserve the existing financial semantics and stable error behavior.

## Legacy provider cleanup

The authorized repository cleanup removed the old `backend/` Express/Firebase workspace, the standalone Firebase spike, Vercel API/cron files, Firebase project/rules/index configuration, their workspace dependencies, and the obsolete CI job. The frontend, shared financial domain/contracts, translations, and Supabase tests remain. This cleanup affects repository source only; it did not delete or alter any hosted Firebase or Vercel project.

## Data-model conversion

The local SQL migrations implement the relational mapping:

- `profiles` or account metadata keyed to `auth.users.id`;
- one wallet per account, including opening snapshot instant, civil date/time, timezone, currency, reserve, and optimistic version;
- transactions with expected and confirmed values, lifecycle status, due/effective civil dates, stable IDs, recurrence linkage, same-day snapshot acknowledgement, and timestamps;
- recurrence series with original anchors, twice-monthly day pairs, end date/status/version, and stable occurrence identity rules;
- append-only correction/reversal/audit records linked to their original transaction and actor;
- idempotency records keyed by account + operation/key, with canonical request hash and stored response/result;
- deletion requests/jobs with immediate access blocking, retry state, and tombstones that survive a restore.

Use foreign keys, `CHECK` constraints, appropriate composite uniqueness and indexes, and explicit `timestamptz` versus civil-date types. Preserve integer minor-unit money values and do not introduce floating-point currency. Decide whether category/user settings tables are required by the implemented product. Do not persist derived dashboard totals as a second authority.

The 498 combined-record import ceiling is retained as a conservative bound on atomic payload size and work, not as a PostgreSQL write limit; each record collection remains capped at 400. The local integration test exercises the 400-transaction/98-recurrence boundary using maximum-length descriptions and notes, and reports JSON body size and elapsed time; the latest local observation was 427,891 bytes and 134.1 ms. Treat that as a baseline, not a performance guarantee, and increase the ceiling only after reviewing representative payloads and latency.

## Authentication and authorization

- Keep the frontend on Supabase Auth and validate Google/email-password sign-in, verified-email behavior, password-recovery round-trip, persistent sessions, logout, and recent-auth checks for account deletion. The API client must attach the active Supabase access token and clear stale or deletion-blocked sessions.
- Treat the Supabase Auth user UUID as the canonical account owner ID. Define any mapping needed for existing Firebase UIDs only if accounts/data are discovered.
- Validate the current access token on every private API operation and derive owner identity from verified claims; never trust a request body UID.
- Enable RLS on every exposed account-owned table and explicitly review grants as well as policies. Policies must scope reads/writes by `auth.uid()`; tests must prove cross-account ID substitution is denied.
- Keep any Supabase `service_role` key and other server secrets only in Edge Function/project secret storage. It bypasses RLS; use it only in narrowly scoped server code, and do not use it as a shortcut around authorization.
- Clear TanStack Query/private client state on sign-out, account switch, and token invalidation; prevent stale in-flight responses from exposing a previous account's data.
- If real Firebase accounts appear before migration, do not assume password hashes can be ported. Decide between a verified supported import, forced password reset/re-registration, or a staged identity mapping before user cutover.

## API and transaction behavior

Keep the current API contract and OpenAPI/Zod schemas stable where practical. Migrate each route and prove parity for:

- wallet creation/update and reserve;
- bounded transaction history, overview/projections, and recurrence occurrences;
- create/edit/confirm/reschedule/cancel/correct/reverse, with optimistic versions and atomic idempotency;
- account export/import with complete validation and no partial writes;
- account deletion with immediate denial, resumable processing, retries, and tombstone replay;
- health/readiness and explicit error mapping without leaking SQL, Postgres, JWT, or private data.

Implement coupled writes inside a PostgreSQL transaction, an Edge Function invoking a transactional RPC, or another reviewed atomic mechanism. A retried idempotency key with the same payload must return the original result; a different payload must conflict. Stale versions must remain explicit conflicts. Test lost responses and concurrent requests; do not rely on client-side duplicate prevention.

Review pagination and index/query plans for account history and calendar/recurrence ranges. Keep all list queries bounded. Do not expose the generic Data API to broad CRUD for tables where it would bypass lifecycle rules; use restrictive grants/RLS and route sensitive mutations through the API.

## Account deletion, scheduling, backup, and recovery

Run `npm run supabase:test:recovery` against the local stack with Docker CLI available. It creates and drops only uniquely named synthetic databases, applies versioned application migrations, and records non-sensitive evidence in ignored `reports/supabase-recovery.json`. AES-256-GCM archives and a separately encrypted synthetic deletion registry use an ephemeral in-memory key; this is a test fixture, not an operational backup. The latest local restore/replay took 1.193 seconds; that measurement is not a hosted SLA. See the [runbook](./RELEASE_OPERATIONS_RUNBOOK.md) for remaining gates.

The approved product requirements remain: block access immediately, process deletion resumably and idempotently, remove active data within 7 days, retain deletion tombstones outside restorable backups for at least 14 days, and replay tombstones before restored data is reopened.

Supabase Free does not include the paid plan's daily managed backup feature. A no-cost recovery method is therefore a hard prerequisite, not an assumed benefit of migrating to PostgreSQL. Evaluate encrypted scheduled logical exports, where they can be stored within free limits, access controls, retention, integrity checks, and a tested restore process. Do not claim RPO ≤24 hours, RTO ≤1 business day, or 14-day recovery until evidence from an isolated restore drill supports each target.

Select and test a no-cost scheduler for deletion and backups. Verify that it works on the chosen Free plan, does not require enabling paid compute/add-ons, meets the seven-day deletion objective for the expected queue, retries safely, and does not rely on an unavailable always-on worker. Keep the deletion registry/tombstones outside any backup that could restore deleted user data, or prove an authoritative replay mechanism.

Until an approved zero-cost recovery path passes, keep real financial records blocked. User export is not a provider backup. A manual dump or developer's local copy does not satisfy unattended RPO/retention requirements.

## Free-plan and privacy constraints

The current Supabase pricing page lists the Free plan at $0, 500 MB database size, 5 GB egress, 50,000 monthly active users, a maximum of two active projects, and pausing after one week of inactivity. Recheck live limits before implementation/deployment; quotas and terms can change. Do not upgrade to Pro, enable paid add-ons, or add paid services. Document what happens at each quota and test that the app reports service suspension/errors explicitly.

Review Supabase region/data-processing terms, account deletion, Auth email delivery limits, secrets, logs, sub-processors, privacy obligations, and the selected frontend host's free-tier terms. Keep all test data synthetic. Do not send balances, transactions, descriptions, or credentials to analytics/logging.

## Local development and CI requirements

- Use the pinned Supabase CLI and local Supabase stack for schema, Auth, REST, and Edge Function development; local Supabase requires Docker Desktop, Podman, or another supported container runtime.
- Local database commands are `npm run supabase:start`, `npm run supabase:serve:api`, `npm run supabase:reset`, `npm run supabase:lint`, `npm run supabase:test`, `npm run supabase:types`, `npm run supabase:types:check`, and `npm run supabase:stop`. `npm run test:e2e` starts the local stack and API function for synthetic desktop/mobile browser tests. The Supabase CI job runs reset, migration lint, pgTAP, type drift, Deno typecheck/tests, and synthetic-user API/Auth integration tests. Wallet/reserve operations, transaction lifecycle routes, recurrence-series workflows, financial overview, export/import, deletion request/job RPC workflows, and the frontend Supabase Auth/API integration were implemented and exercised in the prior local validation run. Local Mailpit confirmation/recovery round-trips, separate-user raw REST isolation, the maximum-size import boundary, and served-worker completion/retry behavior are also tested. The expanded API rate-limit/body-size/dependency-outage checks passed on 2026-12-07. The owner-address email flow has manual hosted evidence and Google OAuth has an owner-reported local smoke test; non-owner email delivery, OAuth session persistence/logout, and a no-cost scheduler/backup path remain pending.
- Check in versioned SQL migrations and any reviewed seed fixtures; local reset must recreate the schema and deterministic synthetic data from a clean checkout.
- The legacy Firebase Emulator integration suite has been removed and replaced with local Supabase/Postgres/Auth/API and explicit RLS tests. Keep unit tests pure and independent of provider APIs.
- `npm run supabase:test:auth-email` verifies confirmation and password recovery with local Mailpit and cleans up its synthetic users and messages; the Supabase CI job runs it after reset.
- The deletion worker now has Deno fault-injection tests for retry scheduling and completion when the Auth user is missing; CI runs these tests.
- `npm run supabase:test:worker` serves the deletion worker locally and verifies completion for an already-missing synthetic Auth user plus retry scheduling after a transient Auth failure injected only in the local runtime.
- Test Edge Functions locally using the same Deno-compatible behavior as deployment; typecheck/lint server code with the supported runtime and dependency rules.
- Update CI to start/reset the local Supabase stack, apply migrations, run SQL/RLS/API/auth tests, build the SPA and Edge Functions, and run desktop/mobile E2E tests with synthetic accounts.
- Verify generated TypeScript database types and OpenAPI/DTO artifacts are reproducible and checked for drift; do not silently hand-edit generated files.
- Keep focused tests for all migrated behavior and run the complete local suite before the Phase 6 API gate is marked complete.

## Migration sequence and release gates

1. **Inventory and freeze:** completed. The owner confirmed there are no Firebase users or production records; the repository-only Firebase/Vercel code/configuration was removed. No Firebase/Vercel project or production data was changed. A separate hosted Supabase test project was provisioned and configured on 2026-12-07, as recorded in the runbook.
2. **Design:** approve relational schema, owner ID strategy, RLS/grants, API deployment shape, Auth flows, frontend host, quota behavior, deletion scheduler, and free backup/recovery approach.
3. **Local foundation:** add Supabase CLI/configuration, migrations, synthetic fixtures, local reset, and CI container strategy.
4. **Persistence/auth:** implement schema, Auth client/session migration, RLS policies, SQL constraints, and typed database types; prove account isolation.
5. **API/domain workflows:** port endpoints to Deno-compatible Edge Functions and transactional SQL/RPC where needed; preserve financial invariants and error/idempotency/version contracts.
6. **Data utilities and deletion:** port export/import, audit history, account deletion, retention, tombstone replay, and bounded scheduler behavior.
7. **Client and deployment:** configure the Cloudflare Pages static build and Supabase Auth/API settings, deploy a synthetic-data staging environment only after explicit approval, and verify CORS, Auth redirects, privacy, quotas, and rollback.
8. **Repository cleanup:** completed after replacement behavior was implemented and authorized. Run the expanded full suite and document final local setup. Hosted project deletion and data changes remain outside repository cleanup and require separate authorization.

### Exit criteria

- The owner approves the architecture and zero-spend boundaries; no paid project/add-on is enabled.
- Clean local setup and CI reproduce migrations, Auth, RLS, Edge Functions, tests, and builds.
- All API routes preserve required semantics or have explicit approved contract changes.
- RLS/grants and cross-account tests prove isolation; no service key is present in client bundles, logs, or repository.
- Atomicity/idempotency/version conflicts, import/export, account deletion, and session invalidation pass integration and E2E tests.
- Free quotas/pausing and operational errors are explicit and tested.
- A no-cost backup/restore and tombstone process passes an isolated drill against the approved RPO/RTO/retention requirements; otherwise real financial data remains blocked.
- Documentation and onboarding describe the actually deployed provider/runtime, and deployment is performed only after the owner separately orders it.

## Official references

- [Supabase pricing and plan limits](https://supabase.com/pricing)
- [Supabase Data REST API](https://supabase.com/docs/guides/api)
- [Supabase Edge Functions and Deno runtime](https://supabase.com/docs/guides/functions)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase local development CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
- [Supabase backups](https://supabase.com/docs/guides/platform/backups)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Pages static asset and Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)
- [Cloudflare Pages SPA routing behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/)
- [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/)
- [Cloudflare Self-Serve Subscription Agreement](https://www.cloudflare.com/terms/)

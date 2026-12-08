# Release and Operations Runbook

## Status and release gate

Spendwise is not approved for real financial data or production deployment. Cloudflare Pages Free is selected for the static frontend; Supabase Free is selected for PostgreSQL, Auth, and the Deno Edge Function backend. The owner created a hosted Supabase test project on 2026-12-07 and authorized connecting it and applying the existing migrations. No Cloudflare Pages site has been provisioned. The owner confirmed there are no Firebase users or production records; legacy provider source/configuration was removed from the repository, without changing any hosted resources. This runbook records future gates, not evidence that production operations are ready.

Remain on Cloudflare Pages Free for static assets and Supabase Free for backend/data; do not add Pages Functions, upgrade plans, add paid add-ons, or provide billing details as a shortcut. Cloudflare's current Pages documentation says static-asset requests are free and unlimited; the Free plan has 500 builds/month (one concurrent), a 20,000-file site limit, and 25 MiB maximum per asset. Cloudflare may change or terminate free services, provides no availability guarantee for them, and prohibits collecting/processing payment-card information on free-served properties. Supabase Free can pause projects after one week of inactivity and does not include managed daily backups. Verify the Supabase project region, quotas, inactivity pause behavior, Auth providers/email limits, privacy/data-processing obligations, access controls, support contact, and incident ownership.

Deletion tombstones are stored in the Supabase `deletion_tombstones` table. An isolated synthetic local drill now verifies privileged tombstone replay; external registry durability and operational recovery remain unverified. A restored database must not receive traffic until tombstones are authoritatively replayed or moved outside the restorable backup set and the behavior is verified.

## Release preparation

1. Review the phase pull request and require the repository CI checks, including contract drift, Supabase API/RLS integration tests, and desktop/mobile browser tests.
2. Verify the exact Supabase project, region, Cloudflare Pages project, account access, and free-plan state before configuring deployment. Never use production credentials for local or CI tests.
3. Configure Cloudflare Pages at repository root with Node 22, `npm ci`, `npm run build`, and output directory `frontend/dist`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build variables; the anon/publishable key is public, but the service-role key must never be exposed. Keep the API base path and Edge Function deployment URL consistent with the reviewed OpenAPI/client configuration.
4. Configure Supabase `CORS_ALLOWED_ORIGINS` and Auth redirect URLs for only the approved production/staging origins. Never allow arbitrary preview origins or use production secrets in untrusted builds.
5. Add only required server-side Supabase secrets to the project/function secret store. The service-role key bypasses RLS; never expose it in the frontend, logs, repository, chat, or untrusted preview builds.
6. Verify the no-cost account-deletion scheduler and throughput against the 7-day deletion requirement; confirm quota exhaustion/pause behavior and the no-cost backup path before any user data.
7. Confirm authenticated pages are not indexed and no private financial response is cached by a shared or service-worker cache.
8. Record the reviewed commit, build, deployment owner, rollback owner, and known free-tier limits before deploying.

If any prerequisite is unresolved, stop before provisioning or deployment. Do not create a production project or enable billing as a substitute for an approved cost and privacy review.

## Deployment and rollback

Deploy only from the reviewed commit using verified Supabase migrations/Edge Functions and the selected static-host configuration. Keep privileged keys in Supabase server-side secrets only.

Before rollout, verify the public frontend, API health endpoint, authentication, account isolation, and a synthetic end-to-end account flow. Do not use real financial data as a smoke test. Keep the prior frontend deployment and backend artifact identifiable until the release is accepted.

For a frontend/API defect, route users back to the last known-good static deployment and confirm API health and authorization behavior afterward. If rollback has not been rehearsed, stop writes and escalate to the release owner rather than improvising. A code rollback must not restore or overwrite PostgreSQL data or migration state.

For data corruption or suspected exposure, stop affected writes/access, preserve relevant request IDs and provider audit records, notify the incident owner, and follow the approved privacy/legal response process. Do not copy financial payloads, ID tokens, or credentials into tickets or logs.

## Hosted synthetic test setup - 2026-12-07

The owner-provided project `jxrxikwtzqelvfogdrxk` was reached through its Session pooler using TLS. A dry run identified 11 pending application migrations; all 11 were applied successfully and remote migration history matched the repository afterward. Anonymous REST reads of wallets, transactions, recurrences, adjustments, deletion jobs, tombstones, and rate-limit buckets returned 401/42501. These checks do not replace separate-user hosted RLS/session tests. The pooler endpoint reports `us-east-1`, rather than the previously discussed Sao Paulo region.

Credentials are held only in ignored `.env.supabase.local`; database URLs/passwords and the publishable key are not included here. No synthetic accounts or financial records were created during schema setup. API and deletion-worker functions were deployed to this test project using the scoped account token. Six hosted smoke checks passed: health 200, private wallet without login 401, allowed-origin preflight 204, unapproved origin 403, and worker calls without/with an invalid secret 401. Evidence is saved in ignored `reports/hosted-smoke.json`. The worker secret and local CORS origins were configured without uploading operator credentials.

The local frontend is configured in ignored `frontend/.env.local` with only the project URL, publishable key and API base URL; start it with `npm run dev`. Privileged credentials remain in root `.env.supabase.local`, outside the frontend environment file. No frontend was published. Hosted browser account journeys, Google OAuth, deletion scheduling, successful worker processing and operational recovery remain pending; hosted Auth/API isolation and manual owner-email confirmation/recovery passed as recorded below. This test setup does not approve production use or real financial data.

## Hosted authentication validation - 2026-12-07

Auth site URL was changed from the default localhost:3000 to http://127.0.0.1:5173, with local 5173/4173 redirect allowlists. Email confirmation remains enabled; no custom SMTP or Google credentials were configured.

Seventeen hosted synthetic checks passed: two admin-confirmed fixture accounts, password login, wallet creation/idempotent replay, own-account REST reads, cross-account wallet-ID denial, financial overview, invalid-token rejection, sign-out and cleanup. Both fixture accounts were deleted through Auth admin, cascading their test records. The administrative key was held in memory only. Evidence: ignored `reports/hosted-auth-isolation.json`. These fixtures do not prove signup email confirmation or password-recovery delivery.

For initial manual delivery tests, the Supabase default email service is limited to organization team addresses and currently two messages per hour across the project ([official SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp)). The owner supplied their Supabase account email for delivery testing. One hosted signup request was accepted (HTTP 200), with email confirmation required and no authenticated session issued. The owner confirmed receiving and opening the signup email; a subsequent Auth admin read verified email_confirmed_at. A single password-recovery request was then accepted (HTTP 200) for the same authorized address. The owner subsequently confirmed receiving the recovery email, changing the password, and successfully logging in with the new password. This verifies the manual hosted email flow for the owner address, within default SMTP restrictions. The recovery form now presents the session email as read-only; password updates submit only the password and target the authenticated session, never an email typed into the form. The temporary test password and account identifier are kept only in ignored `.data/hosted-email-test.env`; no address or credential is stored in this runbook. Evidence: ignored `reports/hosted-email-validation.json`. Google OAuth remains pending a Google Web OAuth client and its secret; use the project callback https://jxrxikwtzqelvfogdrxk.supabase.co/auth/v1/callback when configuring that client. Email confirmation and recovery succeeded for the owner team address; delivery to arbitrary users and Google login remain unverified.

## Backup and restore

`npm run supabase:test:recovery` requires the local Supabase stack and Docker CLI. It creates two temporary databases, copies only managed Auth/extensions schema, applies all application migrations, seeds synthetic accounts, encrypts snapshot and deletion registry separately, restores the older snapshot, and invokes service-role-only `replay_account_deletions`. It proves integrity/tamper rejection, cascade deletion, replay idempotency, and survivor RLS isolation. The developer database is not reset or copied. Only databases created by the drill are dropped.

Evidence: ignored `reports/supabase-recovery.json`; encrypted fixtures under ignored `.data/recovery/`. Keys are intentionally ephemeral and never persisted, so these files are not recoverable operational backups. Managed-role default privileges and Auth login after restore are not certified. External email/Google OAuth, unattended no-cost deletion and backup scheduling, durable external deletion registry and key custody, scheduled 14-day retention, managed-role default privileges, and Auth login after hosted restore remain unverified. The local drill does not establish production RPO/RTO or authorize deployment or real financial data.

For an approved operational restore, supply the authoritative registry entries (`account_id`, `deleted_at`, `retain_until`) through the privileged RPC before reopening traffic. Authenticated/anonymous callers cannot execute it; malformed batches fail atomically and retention is never shortened. No public API endpoint exposes this maintenance operation.

Supabase Free does not include managed daily backups. A synthetic local encrypted restore/replay drill passed on 2026-12-07; operational backup configuration and hosted restore validation are not complete. Under the current zero-spend constraint, do not store real financial data until an approved no-cost backup/recovery solution has been verified. Before any future real-data use:

1. Approve backup mechanism, region, schedule, retention, access controls, free-tier quota impact, and deletion interaction.
2. Meet the approved daily backup and 14-day retention target, or document and approve a change before launch.
3. Resolve the tombstone/restore gap described above.
4. Restore synthetic data into an isolated, access-restricted project. Measure and record recovery point (RPO ≤24 hours) and recovery time (RTO ≤1 business day).
5. Verify account deletion state, account ownership, API authorization, indexes, and application compatibility before any restored environment is opened to traffic.
6. Record the operator, timestamps, evidence, data set, measured RPO/RTO, issues, and remediation. Repeat after material changes to backup or deletion behavior.

Never use a production restore as an untested rollback procedure. Do not reopen restored traffic until deletion state has been reconciled and the restore owner has approved the result.

## Support and incident handling

No public support channel, SLA, or on-call rotation is established. Assign a support contact and incident owner before any controlled pilot. For each report, collect the affected feature, approximate time, app version, and request ID where available; do not request passwords, ID tokens, balances, transaction descriptions, or exported financial data.

Triage authentication failures, availability, suspected unauthorized access, incorrect financial calculations, and data-loss reports as separate incident types. Preserve non-sensitive diagnostics, restrict access to incident records, communicate through the approved contact, and document resolution and follow-up. Never promise recovery until a restore has been verified.

## Product and data boundaries

- The MVP is an online financial planning and tracking tool; forecasts are estimates based on user input, not professional advice or guaranteed balances.
- There is no bank integration. Do not collect bank credentials or imply automatic account aggregation.
- Use synthetic data for release verification, support training, and restore drills.
- Account export and deletion are application flows; they do not replace provider-level backups or the restore/deletion reconciliation gate.

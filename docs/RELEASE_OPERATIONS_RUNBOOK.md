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

The owner-provided project `jxrxikwtzqelvfogdrxk` was reached through its Session pooler using TLS. A dry run identified 11 pending application migrations; all 11 were applied successfully and remote migration history matched the repository afterward. Anonymous REST reads of wallets, transactions, recurrences, adjustments, deletion jobs, tombstones, and rate-limit buckets returned 401/42501. These checks do not replace separate-user hosted RLS/session tests. The pooler endpoint reports `us-east-1`, rather than the previously discussed Sao Paulo region. On 2026-12-10, the owner confirmed accepting this region after reviewing privacy/LGPD implications; this is an owner decision, not independent legal certification. A dashboard screenshot showed Integrations > Cron as “Cron is not installed”, but later read-only SQL confirmed `pg_cron` was already installed. The owner authorized configuring the branch labeled `main (PRODUCTION)` after the target and deletion behavior were reviewed; see the hosted deletion-worker schedule below.

Credentials are held only in ignored `.env.supabase.local`; database URLs/passwords and the publishable key are not included here. No synthetic accounts or financial records were created during schema setup. API and deletion-worker functions were deployed to this hosted project using the scoped account token. Six hosted smoke checks passed: health 200, private wallet without login 401, allowed-origin preflight 204, unapproved origin 403, and worker calls without/with an invalid secret 401. Evidence is saved in ignored `reports/hosted-smoke.json`. The worker secret and local CORS origins were configured without uploading operator credentials.

The local frontend is configured in ignored root `.env` with only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and optional `VITE_API_BASE_URL`; the Vite config loads this root file. For hosted testing, use the hosted project's URL and publishable/anon key; for local Supabase, use values from `npx supabase status -o json`. Never put Google OAuth credentials or privileged server keys in this file. Google OAuth credentials belong in Supabase Auth provider settings; server-side service/worker secrets belong in root `.env.supabase.local`. Start the frontend with `npm run dev`. No frontend was published. Hosted browser account journeys and operational recovery remain pending; successful processing of a synthetic deletion job is documented below. The scheduler is configured as recorded below. Google OAuth has only an owner-reported local smoke test against the hosted project; persistence/logout and hosted browser journeys are not verified. Hosted Auth/API isolation and manual owner-email confirmation/recovery passed as recorded below. This setup does not approve real financial data while the release gates below remain open.

## Hosted deletion-worker schedule - 2026-12-10

**Owner decision:** Backup/restore work is intentionally deferred and is not part of the current operational task. It remains a separate release gate before real financial data is used.

The owner authorized configuration on the `main (PRODUCTION)` branch. Before the worker smoke test, read-only checks found `pg_cron` installed, no existing Cron jobs, no Vault secrets, 2 Auth users, zero pending/processing deletion jobs, and zero unexpired tombstones. Only counts and extension/job metadata were queried; no user or financial records were read. The existing hosted `DELETION_WORKER_SECRET` was added to Supabase Vault as `deletion_worker_secret` without recording its value. `pg_net` 0.20.4 was enabled because it was not installed.

Active Cron job `deletion-worker-every-5-minutes` (job ID 1) invokes `https://jxrxikwtzqelvfogdrxk.supabase.co/functions/v1/deletion-worker` every five minutes. Its Authorization header is read from `vault.decrypted_secrets`; the secret is not embedded in the Cron command. The direct authenticated `pg_net` dispatch returned HTTP 200 with `{"processed":0,"retried":0}`. The first scheduled attempt at 06:55 UTC failed because of a SQL quoting error; the stored command was corrected and verified. Scheduled runs at 07:00 and 07:05 UTC then succeeded, and `net._http_response` recorded HTTP 200 with `{"processed":0,"retried":0}` for both. The dashboard timezone for these runs is UTC-3 (04:00 and 04:05). A controlled missing-user test inserted a due job for a random UUID absent from `auth.users`; the worker returned HTTP 200 with `{"processed":1,"retried":0}`, completed it after one attempt, and created a 14-day tombstone. Separately, the owner created a dedicated synthetic Auth user and submitted deletion through the app. The worker returned HTTP 200 with `{"processed":1,"retried":0}`, completed the job in one attempt, removed the synthetic Auth user, and created a 14-day tombstone. No pre-existing Auth user was deleted. Current counts are 2 Auth users remaining, zero due jobs, and 2 unexpired test tombstones. The test tombstones contain UUID/deletion metadata only; a daily cleanup job is now configured as detailed below. The approved “within 7 days” policy is a maximum completion deadline, not a waiting period; requests queue immediately. Check the [Cron dashboard](https://supabase.com/dashboard/project/jxrxikwtzqelvfogdrxk/integrations/cron/jobs), `cron.job_run_details`, and `net._http_response` for ongoing operation. Cron history alone only confirms that the HTTP request was queued; confirm `net._http_response.status_code` and response content to verify worker success. Throughput/quotas, backup/restore, durable external deletion registry/key custody, and the first scheduled cleanup run remain release gates.

**Tombstone cleanup automation (2026-12-10):** Production migration `20261210000500_deletion_tombstone_cleanup.sql` installed the restricted `public.cleanup_expired_deletion_tombstones()` function and active job `deletion-tombstone-cleanup-daily` (job ID 2) at 03:15 UTC (00:15 UTC-3). Each run deletes at most 500 tombstones whose `retain_until` has passed; `anon` and `authenticated` cannot execute the function. The migration was first recorded in Git at 07:57 UTC and applied to the hosted project before PR #23 merged at 08:19 UTC, both after the 03:15 UTC slot on Dec 10. Therefore, the absence of a run record at 09:33 UTC was expected; the first expected scheduled run is Dec 11 at 03:15 UTC. Read-only verification at 09:33 UTC confirmed the job is active (`cron.timezone = GMT`, active jobs enabled, database/user `postgres`), with zero expired tombstones and 2 still in retention. The five-minute worker job (ID 1) has successful recent run records. No manual cleanup was triggered. Recheck `cron.job_run_details` after the Dec 11 slot and verify the function's outcome before closing this gate. Local pgTAP and public-schema lint passed.

## Hosted authentication validation - 2026-12-07

Auth site URL was changed from the default localhost:3000 to http://127.0.0.1:5173, with local 5173/4173 redirect allowlists. Email confirmation remains enabled; no custom SMTP or Google credentials were configured.

Seventeen hosted synthetic checks passed: two admin-confirmed fixture accounts, password login, wallet creation/idempotent replay, own-account REST reads, cross-account wallet-ID denial, financial overview, invalid-token rejection, sign-out and cleanup. Both fixture accounts were deleted through Auth admin, cascading their test records. The administrative key was held in memory only. Evidence: ignored `reports/hosted-auth-isolation.json`. These fixtures do not prove signup email confirmation or password-recovery delivery.

For initial manual delivery tests, the Supabase default email service is limited to organization team addresses and currently two messages per hour across the project ([official SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp)). The owner supplied their Supabase account email for delivery testing. One hosted signup request was accepted (HTTP 200), with email confirmation required and no authenticated session issued. The owner confirmed receiving and opening the signup email; a subsequent Auth admin read verified email_confirmed_at. A single password-recovery request was then accepted (HTTP 200) for the same authorized address. The owner subsequently confirmed receiving the recovery email, changing the password, and successfully logging in with the new password. This verifies the manual hosted email flow for the owner address, within default SMTP restrictions. The recovery form now presents the session email as read-only; password updates submit only the password and target the authenticated session, never an email typed into the form. The temporary test password and account identifier are kept only in ignored `.data/hosted-email-test.env`; no address or credential is stored in this runbook. Evidence: ignored `reports/hosted-email-validation.json`. Email confirmation and recovery succeeded for the owner team address; delivery to arbitrary users remains unverified.

## Published Supabase Free limits reviewed - 2026-12-10

The official [Supabase pricing page](https://supabase.com/pricing), [compute and disk limits](https://supabase.com/docs/guides/platform/compute-and-disk), [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits), and [Edge Functions limits](https://supabase.com/docs/guides/functions/limits) were reviewed on 2026-12-10. Published limits relevant to this MVP:

- Free plan: 2 active projects; 50,000 monthly active users; 500 MB database per project; 5 GB egress and 5 GB cached egress; 1 GB file storage; unlimited API requests. Free projects may pause after 7 days of low activity. Managed daily backups are not included; database backups are not available for download on Free.
- Free database compute uses Nano/shared CPU with up to 0.5 GB RAM and a recommended maximum database size of 500 MB. These resources and plan quotas may change; verify the pricing/compute pages before any release decision.
- Built-in Auth email delivery allows 2 messages per hour per project. Auth signup/sign-in/recovery/resend endpoints default to 30 requests per 5 minutes per IP, and per-user resend/signup/recovery requests default to a 60-second interval. The project's owner-address confirmation and recovery flow passed manually; this does not establish non-owner delivery or validate the current hosted dashboard settings.
- Edge Functions: 256 MB memory per worker, 150-second Free wall-clock duration, 2 seconds CPU time, and 150-second request idle timeout. Free projects allow up to 100 functions; bundle-size limits depend on deployment method (20 MB through local CLI, 5 MB through server-side bundling).
- Hosted project `jxrxikwtzqelvfogdrxk` reports region `us-east-1`; the owner accepted that region after their privacy/LGPD review on 2026-12-10. This is not independent legal review.

A read-only query of `pg_database_size(current_database())` on 2026-12-10 at 09:33 UTC reported approximately 12 MB for the hosted test project's database. No financial rows were read. This is a point-in-time database-size measurement only; it does not report egress, storage, monthly active users, or remaining quota.

Published plan limits are not measurements of current project usage or proof that the app behaves safely when a limit is reached. The full project usage dashboard, exact Auth/OAuth settings, remaining quotas, inactivity-pause behavior, and quota-exhaustion responses have not been independently recorded or tested. Complete those checks with synthetic accounts; do not trigger quota exhaustion against production or enter billing details.

## Google OAuth manual smoke test - 2026-12-10

The owner reports completing Google sign-in, session persistence after reload, and logout manually through the local frontend with the configured Google test user and hosted Supabase project, and confirms rotating the Google OAuth client secret. The local browser currently shows the sign-in screen after logout. This is owner-reported smoke-test evidence, not an independently verified hosted browser journey. Arbitrary-user consent/onboarding and Auth login after restore remain unverified. The Google callback configured at the provider is `https://jxrxikwtzqelvfogdrxk.supabase.co/auth/v1/callback`. Do not put Google OAuth credentials in the frontend `.env`.

## Backup and restore

`npm run supabase:test:recovery` requires the local Supabase stack and Docker CLI. It creates two temporary databases, copies only managed Auth/extensions schema, applies application schema migrations, seeds synthetic accounts, encrypts snapshot and deletion registry separately, restores the older snapshot, and invokes service-role-only `replay_account_deletions`. Because the local `pg_cron` worker is bound to the configured project database, the drill omits only `pg_cron` installation and scheduling in its temporary databases; it does not certify scheduled cleanup. It proves integrity/tamper rejection, cascade deletion, replay idempotency, and survivor RLS isolation. On 2026-12-10, it passed after applying 12 migrations; local restore/replay took 1.193 seconds. The developer database is not reset or copied. Only databases created by the drill are dropped.

Evidence: ignored `reports/supabase-recovery.json`; encrypted fixtures under ignored `.data/recovery/`. Keys are intentionally ephemeral and never persisted, so these files are not recoverable operational backups. Managed-role default privileges and Auth login after restore are not certified. Non-owner email delivery, OAuth session persistence/logout, throughput/quotas, backup scheduling, durable external deletion registry and key custody, automated cleanup of expired 14-day tombstones, managed-role default privileges, and Auth login after hosted restore remain unverified. The local drill does not establish production RPO/RTO or authorize deployment or real financial data.

## Local release checks - 2026-12-10

The local application and integration gates passed: `npm run check:ci` (including 12 desktop/mobile browser tests), Deno typechecks and 19 unit tests, public-schema lint, 29 pgTAP assertions, generated database types, local email confirmation/password recovery, synthetic API/RLS integration, deletion-worker completion/retry integration, and the encrypted restore/tombstone replay drill. The production dependency audit reported zero vulnerabilities. Schema lint is intentionally scoped to the application-owned `public` schema; linting Supabase-managed extension objects also reports upstream extension-definition incompatibilities unrelated to Spendwise migrations. These checks use the local synthetic stack and do not certify hosted OAuth session lifecycle, production operations, or real financial data.

For an approved operational restore, supply the authoritative registry entries (`account_id`, `deleted_at`, `retain_until`) through the privileged RPC before reopening traffic. Authenticated/anonymous callers cannot execute it; malformed batches fail atomically and retention is never shortened. No public API endpoint exposes this maintenance operation.

Supabase Free does not include managed daily backups. Synthetic local encrypted restore/replay drills passed on 2026-12-07 and 2026-12-10; operational backup configuration and hosted restore validation are not complete. Under the current zero-spend constraint, do not store real financial data until an approved no-cost backup/recovery solution has been verified. Before any future real-data use:

1. Approve backup mechanism, region, schedule, retention, access controls, free-tier quota impact, and deletion interaction.
2. Meet the approved daily backup and 14-day retention target, or document and approve a change before launch.
3. Resolve the tombstone/restore gap described above.
4. Restore synthetic data into an isolated, access-restricted project. Measure and record recovery point (RPO ≤24 hours) and recovery time (RTO ≤1 business day).
5. Verify account deletion state, account ownership, API authorization, indexes, and application compatibility before any restored environment is opened to traffic.
6. Record the operator, timestamps, evidence, data set, measured RPO/RTO, issues, and remediation. Repeat after material changes to backup or deletion behavior.

Never use a production restore as an untested rollback procedure. Do not reopen restored traffic until deletion state has been reconciled and the restore owner has approved the result.

## Local Lighthouse baseline - 2026-12-10

After `npm run build --workspace=@spendwise/frontend`, serve the production build with `npm run preview --workspace=@spendwise/frontend -- --host 127.0.0.1 --port 4175 --strictPort`. Lighthouse CLI 13.8.0 on `/` and `/tools/daily-budget` scored 100 for performance, accessibility, best practices, and SEO on the local preview. Reproduce each route with:

`npx --yes lighthouse@13.8.0 http://127.0.0.1:4175/ --only-categories=performance,accessibility,best-practices,seo --chrome-flags="--headless --no-sandbox"`

The calculator route uses the same command with `/tools/daily-budget`. Lighthouse still reports missing source maps for the large first-party JavaScript bundle, even though the category score is 100; production source maps were not enabled. These local lab results do not replace a hosted audit. `frontend/public/robots.txt` disallows `/app`, and `frontend/public/_headers` configures Cloudflare Pages to send `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store` for `/app` and `/app/*`. Verify the deployed response headers and private-response cache behavior after an approved Pages deployment; local Vite preview does not apply Cloudflare Pages header rules.

## Support and incident handling

No public support channel, SLA, or on-call rotation is established. Assign a support contact and incident owner before any controlled pilot. For each report, collect the affected feature, approximate time, app version, and request ID where available; do not request passwords, ID tokens, balances, transaction descriptions, or exported financial data.

Triage authentication failures, availability, suspected unauthorized access, incorrect financial calculations, and data-loss reports as separate incident types. Preserve non-sensitive diagnostics, restrict access to incident records, communicate through the approved contact, and document resolution and follow-up. Never promise recovery until a restore has been verified.

## Product and data boundaries

- The MVP is an online financial planning and tracking tool; forecasts are estimates based on user input, not professional advice or guaranteed balances.
- There is no bank integration. Do not collect bank credentials or imply automatic account aggregation.
- Use synthetic data for release verification, support training, and restore drills.
- Account export and deletion are application flows; they do not replace provider-level backups or the restore/deletion reconciliation gate.

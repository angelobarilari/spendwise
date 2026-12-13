# Roadmap — Spendwise

## Status and execution rules

This is the implementation roadmap; estimates are not delivery promises. Phases 0–4 are complete, and Phase 5 was accepted by the owner after manual testing. On 2026-12-10, `npm run check:ci` passed, including lint, format, contracts, typecheck, unit tests, production build, and all 12 desktop/mobile browser tests. Native Deno 2.9.8 checks and all 19 API/deletion-worker unit tests passed; the Supabase public-schema lint, 29 pgTAP assertions, generated-type drift check, local Mailpit confirmation/recovery, synthetic API/RLS integration, deletion-worker completion/retry harness, and isolated recovery/tombstone replay drill also passed. Production dependency audit reported zero vulnerabilities, and local Markdown links validated. The latest recovery drill applied all 12 application migrations and replayed deletion tombstones idempotently in 1.193 seconds locally; this synthetic result does not establish operational RPO/RTO. The API uses database-backed per-account rate limits, a 512 KiB request-body cap, and explicit transient-dependency `503` handling. The owner initially reported no Firebase users or production financial records; a later read-only production check found 2 Supabase Auth users, and financial tables were not inspected, so their absence remains owner-reported. Legacy Firebase/Express and provisional Vercel source/configuration have been removed from the repository. The hosted Supabase project has been provisioned; owner-address email delivery has manual evidence, and Google OAuth sign-in, session persistence, and logout have owner-reported manual evidence. The owner accepts the current `us-east-1` region after reporting privacy/LGPD review; this is not independent legal certification. Read-only checks on 2026-12-13 confirmed 13,555,379 database bytes, 2 exact Auth users, 2 active Cron jobs, no pending or processing deletion jobs, 2 retained test tombstones, successful five-minute deletion-worker executions with HTTP 200, and successful daily tombstone-cleanup executions. Operational backups, key custody, provider-role defaults, arbitrary-user email delivery, hosted browser journeys, quota-exhaustion/inactivity behavior, and Cloudflare staging remain open. Production use with real financial data remains blocked by those release gates. Keep approved rules in [DECISIONS.md](./DECISIONS.md) and update this roadmap when product evidence changes scope.

Use the reviewed baseline in [TECH_STACK.md](./TECH_STACK.md): strict TypeScript/ESM, React/Vite, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared contracts, React Hook Form, selected shadcn/Radix primitives, native `fetch`, Temporal for date/calendar operations, native `Intl` for currency/date display, Biome linting, Prettier formatting, Vitest, Testing Library, MSW, and Playwright. Use feature-first frontend modules, thin routes, and shared UI/layout boundaries; keep backend layers server-specific. Place transport contracts in `packages/contracts/` and pure cross-runtime financial rules in `packages/domain/`. The active frontend/API uses Supabase Auth and Deno Edge Functions; historical Firebase compatibility code has been removed. P0 calculators run locally with no account/API. Phase 1 compatibility testing informed the stack; its obsolete standalone spike is removed. This product has its own Spendwise monorepo and must not be combined with the other products' repositories.

## Phase 0 — Define financial, account, and sync rules

This is the engineering roadmap's Phase 0; it is separate from the product brief's “P0” public-calculator release. The product owner approved the rules and worked examples in [DECISIONS.md](./DECISIONS.md) and [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) on 2026-12-02. Phase 0 decisions and documentation are merged into `develop`. Technical and operational verification is scheduled in Phase 1 before real data or production provisioning.

**Objective:** agree on transaction lifecycle, financial semantics, account access, and recovery before implementation.
**Dependencies:** none.

### Completed decisions and deliverables

- [x] Approve opening snapshot amount/time/timezone, pre-snapshot historical boundary, explicit same-day acknowledgement, and treatment of older unpaid bills.
- [x] Approve confirmation behavior for due-today/overdue income, future target selection, day counting, payday-due bills, reserve, deficit, and rounding.
- [x] Approve partial-payment deferral, explicit corrections, audited compensating reversals, and retry/version-conflict behavior.
- [x] Approve recurrence anchors, month-end/leap-year handling, occurrence identity, account timezone behavior, and future-only series edits.
- [x] Approve the online-only P1 boundary and distinguish financial `PENDING` from unsynchronized local writes.
- [x] Approve authentication/recovery, account deletion/export, active-data deletion target, backup retention, and recovery objectives; the original Firebase region/budget assumptions were superseded by the zero-spend provider decision.
- [x] Add hand-calculated examples and acceptance cases for same-day snapshots, target-date bills, lost-response retries, corrections, reversals, and restore tombstones.
- [x] Carry account isolation, stale browser data, contracts, safe errors, and raw-API tests into security docs and implementation phases.

### Phase 0 exit gate

Phase 0 product decisions and documentation are approved; Phase 0 exits. Phase 1's Firebase/Node 22 compatibility results are historical evidence for the original backend, not validation of Supabase. Its standalone spike source has been removed and the historical tests are no longer reproducible from this repository. Supabase Free limits/region, privacy and retention obligations, deletion workflows, and no-cost backup restoration remain gates. No real financial data or production services before the relevant validation gates pass.

## Phase 1 — Run focused technical spikes

**Objective:** validate the approved date and account rules, API/database security, privacy/operations constraints, and the localization path before building the full app.
**Dependencies:** Phase 0 examples.

### Deliverables

- [x] Implement and validate the four P0 calculators locally, with no account/API dependency.
- [x] Replace hand-written civil-date and month-length arithmetic with Temporal; validate recurrence anchors, leap/month-end behavior, and account-timezone date derivation.
- [x] Use native `Intl` for currency presentation with exact minor-unit input; assess and reject Dinero.js for the current four-currency/no-FX scope.
- [x] Prototype Functions v2 + Express, shared Zod contracts, Firebase Auth token verification, and Firestore with the Emulator Suite for P1.
- [x] Prototype Zod 4 shared schemas and `@asteasolutions/zod-to-openapi` against the Firebase-supported Node 22 runtime; verify frontend/backend package sharing and generated OpenAPI output.
- [x] Prototype TanStack Router search validation, TanStack Query UID-scoped cache cleanup, React Hook Form + Zod resolver, and selected shadcn/Radix primitives.
- [x] Verify Tailwind utility-first component styling with shared accessible Button, Checkbox, Input, Label, and Select primitives; keep authored CSS limited to the Tailwind entry/global foundations.
- [x] Evaluate public-only static prerender safety and benefit; defer custom prerendering because the current prototype has no public SEO content or measurable benefit, and keep private data runtime-only.
- [x] Test account sign-in, token revocation, CORS/origin handling, and owner isolation with synthetic identities.
- [x] Use two independent Firebase identities to test owner-only reads/writes for implemented wallet and transaction routes, including cross-account edits and guessed IDs; Firestore direct access is denied.
- [x] Add and test owner-only export/import routes before expanding cross-account coverage to those paths.
- [x] Test UID-scoped cache cleanup, late-response protection, revoked tokens, and emulator authorization behavior.
- [x] Test browser logout/account switching with two local synthetic users; each account's wallet remains isolated after switching (2026-12-11).
- [x] Verify stable safe error envelopes for invalid contracts, authentication, ownership, snapshot-boundary, and version/idempotency conflicts without exposing internal details.
- [x] Prototype pending transaction create/edit forms, income/expense-specific confirmation amounts, and confirm/not-yet/reschedule/cancel reminder outcomes; API create/edit operations are version-checked and idempotent.
- [x] Prototype atomic API transitions for confirm, reschedule, cancel, and correction; verify idempotency, version checks, and account ownership in the Emulator Suite.
- [x] Prove same-day opening-snapshot acknowledgement, rejection of pre-snapshot confirmed dates, correction history, and linked compensating reversal behavior.
- [x] Simulate a committed confirmation whose response is lost; retry with the same key/payload and verify the balance effect occurs once. Verify same-key/different-payload and stale-version conflicts preserve the user's draft.
- [x] Verify `OVERDUE` changes at the user's local date boundary on read, without a scheduled job or persisted overdue state.
- [x] Verify the saved account timezone is used regardless of request headers, and changing it preserves stored civil dates.
- [x] Test transaction boundaries, stable IDs, duplicate idempotency keys, stale-version conflicts, and recurrence identity.
- [x] Defer Dexie/outbox replay; the approved P1 remains online-only and no offline mutation queue is introduced.
- [x] Test projection behavior with explicit civil-date inputs and delayed expected payments.
- [x] Prototype Lingui extraction, English catalog, pt-BR switch, plural handling, and production Vite build.
- [x] Verify Firebase supports Node 22 and that Firestore Standard and Functions v2 list `southamerica-east1`; retain São Paulo as the candidate region.
- [x] Compare no-billing options and document the Firebase Spark + Vercel Hobby proposal, including its limitations; this proposal was later superseded by the documented Supabase Free migration and was never deployed.

### Verification and exit gate

Historical Phase 1 emulator results cover only the original Firebase/Node spike and are not evidence for Supabase; the spike source has been removed and cannot be rerun from this repository. Supabase authorization, error handling, deletion, retention, and recovery gates are defined in Phase 6. Keep deployment and real financial data blocked until those gates pass; no billing account or paid feature is permitted.

## Phase 2 — Establish the project foundation

**Objective:** create a clean, reproducible repository and local API/emulator environment for both frontend and backend.
**Dependencies:** Phases 0–1.

### Deliverables

- [x] Create an independent Spendwise monorepo containing `frontend/`, `backend/`, and `packages/contracts/`; keep other products in their own repositories.
- [x] Establish feature-oriented module boundaries from [MONOREPO_STRUCTURE.md](../MONOREPO_STRUCTURE.md): thin route composition, feature-owned screens/API/query hooks, generic UI/layout separation, backend middleware/use cases/persistence ownership, and no empty template layers.
- [x] Create `packages/domain/` for deterministic, side-effect-free money/date/projection/recurrence rules shared by local previews and the authoritative backend; prove both frontend and backend API can consume it without platform-specific imports.
- [x] Pin the newest Firebase-supported Node runtime, npm workspaces, strict TypeScript/ESM, and compatible dependencies in one root lockfile.
- [x] Configure React + Vite + Tailwind CSS 4, TanStack Router/Query, selected shadcn/Radix primitives, and a typed native `fetch` adapter; configure the frontend to call the local Functions Emulator.
- [x] Add shared Zod 4 request/response schemas and derived TypeScript DTOs in `packages/contracts/`; generate OpenAPI and enforce drift checks in CI.
- [x] Add owner-only account export and validated import flows; preserve existing data on rejected imports and audit sensitive operations.
- [x] Add React Hook Form + Zod resolver to the frontend foundation and validate the implemented account-import boundary with shared schemas; defer user-facing transaction/account forms to Phase 4.
- [x] Defer public-route prerendering because the current prototype has no SEO requirement or measurable benefit; keep all private routes and financial inputs/results runtime-only.
- [x] Add Firebase CLI configuration, Firestore rules/indexes, emulator configuration, environment validation, and synthetic seed data.
- [x] Add `.editorconfig`, `.prettierrc.json`, `.prettierignore`, `.gitattributes`, and `.gitignore`.
- [x] Configure Biome lint, separate Prettier checks, Lingui catalogs (`en`, `pt-BR`), and catalog scripts.
- [x] Add scripts for `dev`, `build`, `lint`, `format:check`, `typecheck`, `test`, `test:watch`, `test:integration`, and `test:db`.
- [x] Configure Playwright desktop/mobile projects; add visual baselines only for stable screens with deterministic fixtures.
- [x] Add reproducible `contracts:generate` and `contracts:check` scripts and make `npm run check` fail on generated OpenAPI drift.
- [x] Document clean-clone setup, emulator workflow, synthetic test data, and secret handling.
- [x] Use one branch for this phase and open a CI-checked PR into `develop` as documented in [DEVELOPMENT_WORKFLOW.md](./DEVELOPMENT_WORKFLOW.md).
- [ ] After the phase PR is merged, promote `develop` → `main` through a separate CI-checked PR; require PRs and CI on both protected branches.
- [x] Configure CI with required documentation/contract and application-check jobs; the app job explicitly reports “not bootstrapped” until its lockfile exists, then runs the full lockfile-based check suite.

### Tests and exit gate

The active root workspace is validated from `npm ci` with lint, formatting, types, unit tests, contract/catalog checks, builds, Supabase database/API/RLS tests, and desktop/mobile browser tests using synthetic accounts. The removed Phase 1 spike has no separate compatibility checks in CI.

## Phase 3 — Implement domain and authenticated API

**Objective:** prove safe-to-spend rules and account-scoped server persistence before dashboards.
**Dependencies:** Phase 0 examples and Phase 2 foundation.

### Deliverables

- [x] Implement runtime-validated transaction, recurrence, wallet, and reserve types; keep timezone on the wallet and locale as a local preference rather than introducing an unused settings entity.
- [x] Implement transaction lifecycle validation: pending, confirmed, canceled, with overdue derived from due date and account-local today.
- [x] Implement current balance from confirmed amounts/effective dates; keep expected income out of available cash while including pending movements and recurrence forecasts.
- [x] Implement atomic confirmation for income and expense, preserving expected amount and recording actual amount/effective date on the same record.
- [x] Implement pending-only reschedule/cancel transitions and explicit, version-checked corrections and compensating reversals for confirmed financial data; preserve original records and append audit entries.
- [x] Implement stable recurrence occurrence identities, idempotent series creation/updates, and future-only edits that preserve due-today, overdue, and confirmed transactions.
- [x] Store money as currency-specific integer minor units; apply deterministic rounding without exceeding available funds.
- [x] Add UID-scoped Firestore paths, reviewed indexes, and authenticated Functions API routes.
- [x] Enforce owner authorization before resource access, stable IDs, idempotency, and version checks for financial transitions; derive display status and overviews on reads.
- [x] Keep shared Zod request/response validation and generated OpenAPI synchronized; inaccessible IDs return a non-enumerating error.
- [x] Implement authenticated versioned export/import with complete validation and atomic writes; version 2 preserves recurrence and adjustment history while version 1 remains importable.

### Tests and exit gate

Domain and contract tests cover approved examples, zero eligible days, deficit, delayed income, expected-versus-confirmed amounts, same-day snapshot acknowledgements, pre-snapshot rejection, corrections/reversals, lifecycle, overdue boundaries, double-count prevention, currency precision, rounding, recurrence identity, timezone changes, and civil-date edge cases. Historical Firebase Emulator integration covered wallet/transaction/recurrence ownership, idempotency, rescheduling, stale versions, snapshot rules, recurrence projections and future-only edits, correction/reversal history, export/import round trips, and rejection without data loss. Active integration tests use local Supabase. Phase 4 adds recent-auth deletion, immediate access blocking, and a resumable worker. Deletion-tombstone isolation/replay and the production restore drill remain operational gates.

## Phase 4 — Deliver the online product vertical slice

**Objective:** complete calculator → authenticated transaction entry → forecast through the real local UI/API/database path.
**Dependencies:** Phase 3.

### Deliverables

- [x] Build public calculator and onboarding that explains inputs/assumptions.
- [x] Use TanStack Router for typed app routes and safe filter/search state; ensure financial values and private IDs never enter URLs.
- [x] Use TanStack Query for private API state with UID-scoped keys, cancellation and cache cleanup on auth changes, and explicit invalidation after financial mutations.
- [x] Use React Hook Form + Zod resolver on transaction/account forms; preserve draft input and map server errors to the correct fields.
- [x] Implement account/session flow and one server-backed wallet with transaction CRUD.
- [x] Partition private client state by verified UID; abort in-flight requests and clear private cache/listeners on logout, account switch, or expired/revoked session.
- [x] Build the Add Transaction modal (Income/Expense modes) and Edit Transaction modal; use a mobile sheet/full-screen dialog while preserving the same fields and validation.
- [x] Let users create a planned pending item or mark a movement already received/paid; connect both forms to the authenticated API.
- [x] On app entry, show one dismissible confirmation dialog per due transaction per session for income (“Did you receive it?”) and expense (“Did you pay it?”); keep all due items in a visible “Needs confirmation” list if the prompt is dismissed.
- [x] Implement “Not yet” (remain pending), confirm actual amount/date, reschedule, and cancel-pending actions in the frontend and API; show explicit errors/conflicts.
- [x] Refresh authoritative balance, daily budget, runway, calendar, and forecast after a transition; do not double-count the confirmed transaction.
- [x] Implement recurring bills/income, calendar, safe-to-spend dashboard, and projection chart.
- [x] Show the next-payment reference date and eligible day count beside the daily budget.
- [x] Use “Estimated available per day” / “Estimativa disponível por dia” and display the selected date/day count; explain negative free balance with the approved deficit copy.
- [x] Require and persist explicit same-day opening-snapshot acknowledgement on confirmed movements; reject confirmed effective dates before the opening date.
- [x] Show a deficit plainly; never display a negative amount as zero without explaining it.
- [x] Add authenticated export/import and account deletion flow with recent-auth verification, export offer, immediate access blocking, and resumable deletion; keep data out of URLs, logs, analytics, and service-worker caches.
- [x] Use accessible form labels/errors, loading/empty/API-error states, expired-session handling, and mobile layouts.

### Tests and exit gate

Testing Library covers auth validation, add/edit forms, same-day acknowledgement, every transaction action, and account-deletion prompts. Supabase local integration covers API state transitions, ownership/RLS, import/export, and deletion. Desktop and mobile Playwright runs exercise verified sign-in, wallet setup, due income confirmation with a changed actual amount, correction/reversal, not-yet dismissal, editing, rescheduling, cancellation, reload, and the resulting authoritative balance. Responsive calculator checks cover 305/390/768/1440 CSS-pixel widths without horizontal overflow; keyboard order is tested, and the locale switch is covered in both languages.

- [ ] Add visual screenshot baselines for stable landing, calculator, and dashboard states.
- [x] Add automated WCAG 2.1 A/AA checks for landing, calculator, sign-in, dashboard, transactions, calendar, and settings in desktop/mobile Playwright runs (2026-12-11); this does not replace manual zoom, assistive-technology, or physical-device checks.
- [ ] Verify 200% browser zoom and keyboard/focus behavior manually, and perform a check on a physical mobile browser.

Automated checks use assertions for financial behavior rather than screenshots. Passing local Supabase and browser tests do not satisfy the separate backup/tombstone restore gate.

## Phase 5 — Validate the online MVP with controlled users

**Objective:** verify users understand the estimate and can use the account-backed flow safely.
**Dependencies:** Phase 4 and privacy review.

### Current status — 2026-12-05

**Owner decision: Phase 5 is accepted as complete for project progression based on manual testing.** The product owner reports that the tested flows appear to work normally. Controlled-user tasks and comprehension checks were not reported, so this status records owner acceptance rather than claiming independent user-research evidence. The unchecked research deliverables remain optional follow-up; revisit them if usability concerns emerge or before making claims about validated user understanding.

### Deliverables

- [ ] Run consented tasks with synthetic or participant-controlled records.
- [ ] Ask users to explain safe-to-spend, reserve, commitments, and date horizon.
- [ ] Observe add/edit transaction flows, confirmation prompts for late/irregular income and bills, negative balances, account recovery, and export.
- [ ] Record task success and misunderstandings without collecting transaction amounts.
- [ ] Revisit scope and proposed metrics; do not equate return visits/likes with financial outcomes.

### Exit gate

The owner accepted this phase for progression to Phase 6 based on manual testing. Controlled-user comprehension remains unverified; do not treat this acceptance as evidence that users understand forecast vs actual or server-confirmed data. Resolve any observed confusion before public promotion.

## Phase 6 — Complete the local Supabase cutover and validation

**Objective:** replace the original Firebase/Vercel proposal with a documented, locally reproducible Supabase architecture without enabling paid services.
**Dependencies:** Phase 5.
**Status:** On 2026-12-10, the full CI application suite passed: 12 desktop/mobile browser tests, lint, formatting, contracts, typecheck, domain/contracts/frontend tests, and production build. Native Deno checks and all 19 API/deletion-worker unit tests passed. The local Supabase public-schema lint, 29 pgTAP assertions, generated-type drift, Mailpit confirmation/recovery, synthetic API/RLS integration, worker completion/retry harness, and encrypted recovery/tombstone replay drill also passed. The latest recovery drill applied 12 migrations and replayed deletions idempotently in 1.193 seconds locally; this is not operational RPO/RTO evidence. The owner reports completing Google sign-in, session persistence after reload, and logout manually through the local frontend with the hosted project, and confirms rotating the OAuth client secret; the current local browser is back at the sign-in screen after logout. Hosted browser journeys remain unverified. The owner authorized configuring the branch labeled `main (PRODUCTION)`. Although the Cron dashboard initially said it was not installed, read-only SQL confirmed `pg_cron` was already installed and had no jobs. Before the smoke test, the project had 2 Auth users, no pending/processing deletion jobs, and no unexpired tombstones (counts only). `pg_net` 0.20.4 was enabled, the existing worker secret was stored in Vault, and active job `deletion-worker-every-5-minutes` was created. The first scheduled attempt failed because of SQL quoting; after correcting the stored command, scheduled runs at 07:00 and 07:05 UTC succeeded, and both corresponding `pg_net` responses returned HTTP 200 with `processed: 0` and `retried: 0`. A subsequent isolated job for a random UUID absent from Auth completed on its first attempt with HTTP 200 (`processed: 1`, `retried: 0`) and a tombstone whose retention was 14 days; no Auth user was created or deleted. The approved seven-day deletion target is a maximum completion deadline, not a hold period; requests are queued immediately. Operational backup scheduling, durable external deletion registry and key custody, verification of the first scheduled tombstone cleanup, managed-role default privileges, and Auth login after hosted restore remain unverified.

**Hosted deletion-worker verification (2026-12-10):** The owner created a separate synthetic Auth user and requested its deletion through the app. The worker removed it on the first attempt with HTTP 200 (`processed: 1`, `retried: 0`) and created a tombstone with a 14-day retention window. Read-only post-checks found 2 Auth users remaining, zero due jobs, and 2 unexpired test tombstones. No pre-existing Auth user was deleted, and no financial tables were read.

**Expired tombstone cleanup automation (2026-12-10):** Migration `20261210000500_deletion_tombstone_cleanup.sql` added a restricted cleanup function and active daily Cron job (ID 2) at 03:15 UTC (00:15 UTC-3). Each run deletes at most 500 rows where `retain_until <= now()`; anonymous and authenticated users cannot invoke it. The migration was first recorded in Git at 07:57 UTC and applied to the hosted project before PR #23 merged at 08:19 UTC, after the 03:15 UTC slot on Dec 10; the first expected scheduled run is therefore Dec 11 at 03:15 UTC. Read-only production verification at 09:33 UTC found the job active with UTC timezone, zero expired tombstones, 2 still within retention, and no run record yet, as expected before its first scheduled slot. The five-minute worker job (ID 1) has successful recent run records. No cleanup was triggered manually; verify a scheduled execution and its result after the Dec 11 slot. Local database tests passed all 39 pgTAP assertions and public-schema lint.

**First scheduled tombstone-cleanup invocation verified (2026-12-11):** A read-only check at 07:55 UTC confirmed job ID 2 remained active (`15 3 * * *`) and its first invocation completed with status `succeeded` at 03:15:00 UTC. The run returned `1 row`; the Cron log does not expose the function's returned deletion count. No cleanup was run manually and no financial rows were queried. Continue routine monitoring.

**Routine hosted scheduler verification (2026-12-13):** Read-only database checks confirmed both Cron jobs remained active. The deletion worker had successful runs through 05:45 UTC, and `net._http_response` recorded HTTP 200 with `{"processed":0,"retried":0}` for the latest invocation. The daily cleanup job completed successfully at 03:15 UTC. The project remained at 13,555,379 database bytes with 2 exact Auth users, no pending or processing deletion jobs, and 2 retained test tombstones. No hosted data or configuration was changed.

Follow the complete inventory, proposed schema, security model, migration sequence, and exit criteria in [SUPABASE_MIGRATION_PLAN.md](./SUPABASE_MIGRATION_PLAN.md).

### Deliverables

- [x] Record the owner's report that there were no live Firebase users or production financial records. A later production check found 2 Supabase Auth users; financial tables were not inspected, so no-financial-data status remains owner-reported. No external Firebase project or data was changed.
- [x] Select Supabase Free for PostgreSQL, Auth, REST, and Edge Functions, plus Cloudflare Pages Free for the static SPA; verify the published static-host pricing and limits. Do not use Pages Functions, billing, paid add-ons, or plan upgrades.
- [x] Design versioned PostgreSQL migrations for wallets, transactions, recurrences, adjustments/audit, idempotency, account deletion, and rate limits; preserve civil-date, timezone, integer-money, and history semantics.
- [x] Re-run schema migrations, schema lint, the 29-assertion pgTAP suite, generated-type drift, and API integration after hardening.
- [x] Implement and locally test transactional wallet creation/update and reserve update RPCs with idempotency, concurrent replay, request validation, and optimistic version checks.
- [x] Implement and locally test transaction creation/list/detail, including idempotency, recurrence occurrence identity, snapshot-date rules, and bounded history reads.
- [x] Implement and locally test transaction editing, confirmation, rescheduling, and cancellation with optimistic versions, idempotency, and an atomic cancellation audit record.
- [x] Implement and locally test transaction corrections and reversals with optimistic versions, idempotency, and atomic adjustment history.
- [x] Implement and locally test recurrence creation, listing, occurrence projections, schedule edits, future pending occurrence remapping/cancellation, idempotency, optimistic conflicts, and audit records.
- [x] Port and locally test financial overview calculations against one consistent database snapshot, including recurring income forecasts, pending commitments, reserves, and target-date validation.
- [x] Replace the frontend Firebase Auth/session and API-token path with Supabase Auth and Edge Function requests; run the synthetic authenticated desktop/mobile browser journey against the local stack.
- [x] Validate email confirmation and password recovery end-to-end through local Supabase Auth/Mailpit with synthetic users; CI repeats both round-trips.
- [x] Validate owner-address email confirmation/password recovery; record owner-reported Google OAuth sign-in and logout with the hosted test project and local frontend (2026-12-10).
- [x] Record owner-reported Google OAuth sign-in, session persistence after reload, and logout with the hosted test project and local frontend (2026-12-10).
- [ ] Verify hosted browser journeys, non-owner email delivery, and Auth login after restore.
- [x] Re-run local CI app/browser, database/RLS, Deno, auth-email, API, worker, and recovery checks on 2026-12-10.
- [x] Prove own-account REST reads and cross-account denial for every exposed account-owned table; confirm operational tables are not exposed.
- [x] Verify the completed Deno API hardening: malformed JSON and oversized bodies, persistent rate limits with `Retry-After`, invalid credentials versus temporary Auth/Postgres/PostgREST outages, and safe `503` fault handling.
- [x] Implement and locally test account export/import round-trip, deletion requests/job RPCs, access blocking, idempotent scheduling, and tombstone retention.
- [x] Exercise the deletion worker locally: reject an invalid secret and process a synthetic deletion while retaining its tombstone.
- [x] Remove the frontend Firebase Auth files/dependency and change browser E2E account setup to local Supabase Auth.
- [x] Add fault-injection tests for worker retry scheduling and completion when the Auth user is already missing.
- [x] Exercise the served local worker with a synthetic deletion job whose Auth user is already absent.
- [x] Inject a transient worker failure through the served local Edge Function and verify its retry state; the injection is restricted to the local Supabase runtime.
- [x] Retain and contract-test the 498 combined-record limit as a conservative payload/work bound, independent of Firestore's transaction limit.
- [x] Measure and exercise the 498-record import boundary locally with maximum-length descriptions and notes: 428,087-byte JSON payload and 94.6 ms observed on 2026-12-07; retain the limit pending review before considering an increase.
- [x] Configure and verify the hosted deletion worker on the owner-authorized production branch: enable `pg_net`, store the worker credential in Vault, and activate a five-minute Cron job. Scheduled invocations at 07:00 and 07:05 UTC returned HTTP 200; an isolated missing-Auth-user job then completed and created a 14-day tombstone without creating or deleting an Auth user.
- [x] Verify an owner-requested synthetic Auth-user deletion in the hosted project: the job completed on its first attempt, removed only the test user, and created a tombstone with a 14-day retention window.
- [x] Add a restricted, bounded cleanup function for expired tombstones and schedule it daily in production.
- [x] Verify the first scheduled tombstone-cleanup invocation after its first expected slot on 2026-12-11 at 03:15 UTC; `cron.job_run_details` recorded `succeeded` (read-only verification, no manual execution).
- [ ] Validate the hosted deletion scheduler against the seven-day completion deadline and 14-day tombstone retention requirement. Backup/restore validation is explicitly deferred by the owner and remains a separate release gate before real financial data is used.
- [x] Move the frontend Playwright authentication journey to local Supabase with synthetic users; desktop and mobile runs pass.
- [x] Replace the backend Firebase emulator integration suite with Supabase/PostgreSQL/Auth/RLS integration coverage; CI now runs the Supabase API and RLS suites without Firebase emulators.
- [x] Remove Firebase-specific and provisional Vercel repository code/config after replacement behavior was implemented; preserve reusable domain rules, UI, translations, contracts, and Supabase tests. No hosted projects were deleted.
- [x] Run a clean `npm ci`, generated-artifact/type checks, unit/integration/RLS tests, build, and desktop/mobile E2E gates with synthetic accounts before the latest API hardening/provider cleanup; the expanded Supabase/API gates were rerun successfully on 2026-12-07.

### Exit gate

All required workflows pass locally and in CI on the documented Supabase architecture; RLS and session isolation are proven; free-tier quotas and failure states are tested; the owner explicitly approves any data cutover or deployment. A no-cost recovery drill must meet approved retention/RPO/RTO before real financial data is allowed. Documentation completion alone does not authorize implementation, provisioning, or deployment.

## Phase 7 — Prepare the Supabase online MVP release and operations

**Objective:** release a reproducible authenticated tool on the migrated free-tier architecture with explicit data, hosting, and forecast limits.
**Dependencies:** Phase 6 exit gate.

### Deliverables

- [ ] Deploy the SPA to Cloudflare Pages and API/database/auth to Supabase Free; verify the exact project, region, environment, secrets, access controls, and no paid-plan/add-on state.
- [x] Record owner acceptance of region `us-east-1` and owner-reported privacy/LGPD review (2026-12-10); this is not independent legal certification.
- [x] Record the published Supabase Free quotas and Auth/Edge Function limits with official sources in the [operations runbook](./RELEASE_OPERATIONS_RUNBOOK.md#published-supabase-free-limits-reviewed-2026-12-10).
- [x] Record a read-only hosted database-size and Auth-user-count snapshot (2026-12-11); the exact Auth count is 2, while a Metrics API user-count metric is explicitly estimated and differs. Quotas and project configuration remain unverified.
- [x] Record public hosted Auth configuration flags (2026-12-11); signup, email, and Google are enabled, while email auto-confirm is disabled. A read-only recheck on 2026-12-13 confirmed the same public flags. Credentials, redirect allowlists, delivery, and runtime limits remain unverified.
- [x] Record aggregate Management API request counters (2026-12-11); they are activity data only and do not establish egress/storage usage, monthly active users, or remaining quotas.
- [ ] Inspect the hosted project's current usage/configuration and test quota exhaustion, inactivity-pause, Auth/OAuth, and runtime failure behavior with synthetic accounts; published limits are not project-specific usage evidence. A 2026-12-13 smoke check confirmed hosted API health 200, unauthenticated wallet access 401, allowed local-origin CORS 204, and untrusted-origin CORS 403.
- [ ] Complete an isolated no-cost backup/restore drill and deletion-tombstone replay before any real financial data is considered.
- [x] Require CI for formatting, lint, types, unit/API/Supabase integration tests, Lingui catalogs, build, and desktop/mobile E2E with synthetic fixtures (verified by passing CI on 2026-12-11).
- [x] Add dependency/security checks and secret scanning appropriate to the repository; fail PR checks on contract drift, authorization regressions, or committed credentials.
- [ ] Review accessibility, privacy, account deletion/export, retention, session revocation, dependency licenses, secrets, and incidents.
- [x] Replace generic loading states on authenticated screens with accessible, content-matched skeletons that preserve layout and respect reduced-motion preferences.
- [x] Confirm PWA support is not retained in the current online-only MVP; reconsider only if a service worker or installable app is later introduced.
- [x] Run Lighthouse CLI 13.8.0 on the local production preview for `/` and `/tools/daily-budget`; both scored 100 for performance, accessibility, best practices, and SEO on 2026-12-10. Results and reproduction command are in [RELEASE_OPERATIONS_RUNBOOK.md](./RELEASE_OPERATIONS_RUNBOOK.md). Lighthouse still reports missing source maps for the large first-party bundle.
- [x] Add Cloudflare Pages `_headers` rules for `/app` and `/app/*` with `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`, alongside the `/app` robots exclusion.
- [ ] Verify those headers on the approved deployment and confirm user inputs/results are excluded from prerendering and shared caches.
- [ ] Update [RELEASE_OPERATIONS_RUNBOOK.md](./RELEASE_OPERATIONS_RUNBOOK.md) with the verified Supabase/static-host deployment and rollback evidence.

### Exit gate

Clean install/build, financial regression suite, transaction-lifecycle/confirmation tests, localization QA, RLS/API authorization tests, backup/restore drill, privacy, accessibility, and release procedure pass. No unresolved high-impact calculation or data-loss bug remains. Deployment and any use of real data still require explicit owner approval.

## Phase 8 — Evaluate offline support and expansion after the online MVP

Offline writes are not required for P1. Keep the API contracts ready for a future cache/outbox; add the feature only if user evidence justifies its complexity.

- [ ] If approved, add Dexie cache partitioned by account, sync cursor, and durable mutation outbox.
- [ ] Label queued edits as pending; replay with idempotency and base versions, and preserve conflicts for explicit resolution.
- [ ] Test restart with pending operations, duplicate replay, expired authentication, account switching, stale-version conflict, and erased browser storage.
- [ ] Reassess multiple wallets/currencies, advanced reports, notifications, and goals individually.
- [ ] Treat open banking as a separate regulated/security project; never add credentials or account aggregation implicitly.
- [ ] Re-evaluate monetization only with evidence of repeat use and willingness to pay.

## Cross-phase quality gates

- Financial rules have deterministic unit tests; standard tests use synthetic data and no public external network.
- Pending items never affect current balance; confirmation updates the same record once; overdue is derived and requires no scheduled status job.
- API/database integration is local and isolated; all account data access is tested for ownership.
- Test account isolation with at least two identities, including raw API ID substitution; logout/account switching must not render stale private responses.
- Shared Zod contracts, generated OpenAPI, API error mapping, and the typed frontend client evolve together; every private route authorizes server-side.
- Every error path is visible; no failed API/storage operation returns a success-shaped empty state.
- Never log tokens, financial payloads, or private record contents.
- Keep English source messages and reviewed pt-BR catalogs synchronized in each phase.
- Run lint, format check, typecheck, focused tests, and build for every delivery; add E2E/performance at release and offline gates only if that later phase is approved.
- Documentation lists pending criteria until evidence exists; proposed thresholds, hosts, and backups are not reported as passing.

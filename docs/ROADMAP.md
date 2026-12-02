# Roadmap — Spendwise

## Status and execution rules

This is a pre-project roadmap, not a delivery promise. The original 10–15-day estimate is no longer applicable after adding authenticated API, managed persistence, and an offline-sync path; re-estimate after the technical spikes. All implementation phases are pending. Keep unresolved rules in [DECISIONS.md](./DECISIONS.md) and update this roadmap when product evidence changes scope.

Reuse the Video Content Analyst baseline where compatible: strict TypeScript/ESM, React/Vite/Tailwind, TypeBox, native `fetch`, Vitest, Testing Library, MSW, Playwright later, ESLint, and Prettier. Use Firebase Authentication, Firebase Functions v2 + Express routing, Firebase Admin, Firestore Standard, and Firebase Emulator Suite for P1. P0 calculators run locally with no account/API. Firebase currently documents Node.js 22/20 runtimes; verify support and align local tooling at bootstrap. This product has its own Spendwise monorepo with `frontend/` and `backend/`; do not combine it with the other products' repositories.

## Phase 0 — Define financial, account, and sync rules

This is the engineering roadmap's Phase 0; it is separate from the product brief's “P0” public-calculator release. Phase 0 documentation and recommended defaults are drafted in [DECISIONS.md](./DECISIONS.md) and [FINANCIAL_RULES.md](./FINANCIAL_RULES.md). Owner approval is still pending, so the phase exit gate is not yet met.

**Objective:** agree on transaction lifecycle, financial semantics, account access, and recovery before implementation.
**Dependencies:** none.

### Draft deliverables

- [x] Record balance, confirmation lifecycle, overdue derivation, next-income horizon, payday/day-count, reserve, deficit, and rounding proposals in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).
- [x] Define proposed income/expense confirmation, “Not yet,” reschedule, cancel, correction, and partial-payment scope.
- [x] Document recurrence anchors, month-end/leap-year handling, per-occurrence identity, and future-only series edits.
- [x] Record the proposed online-only P1 boundary, account-owned data rules, version/idempotency behavior, and distinction between financial `PENDING` and queued offline writes.
- [x] Record proposed authentication, recovery, deletion/retention, region, backup, and billing decisions plus the unresolved owner approval items in [DECISIONS.md](./DECISIONS.md).
- [x] Add hand-calculated positive, deficit, zero-day, delayed-income, actual-amount, and month-end examples.
- [x] Carry security requirements for account isolation, stale browser data, contracts, safe errors, and raw-API tests into the project security docs and later roadmap gates.

### Remaining owner approval gates

- [ ] Approve the opening-balance snapshot and same-day/historical-entry boundary before locking the balance model.
- [ ] Approve horizon selection, day counting, reserve/deficit display, and the worked examples.
- [ ] Approve the partial-payment and confirmed-record correction/audit policies.
- [ ] Approve recurrence semantics.
- [ ] Approve authentication/recovery/deletion/retention policies.
- [ ] Approve the region candidate, billing guardrails, and backup/restore expectations before provisioning cloud resources.

### Verification and exit gate

Phase 0 documentation is complete, but the phase remains pending until the owner reviews the proposal checklist in [DECISIONS.md](./DECISIONS.md) and approves the examples and user-facing language. Unresolved balance-boundary, auth, recovery, deletion, or conflict decisions block application bootstrap and any exposure of personal financial records.

## Phase 1 — Run focused technical spikes

**Objective:** validate date rules, API/database security, and the offline extension before building the full app.
**Dependencies:** Phase 0 examples.

### Deliverables

- [ ] Implement and validate the four P0 calculators locally, with no account/API dependency.
- [ ] Prototype Functions v2 + Express, TypeBox, Firebase Auth token verification, and Firestore with the Emulator Suite for P1.
- [ ] Test account sign-in, token expiry/revocation, CORS/origin handling, and owner isolation.
- [ ] Use two independent Firebase identities to test every read/write/export/import path, including guessed or substituted IDs; inaccessible records reveal no other account's existence or content.
- [ ] Test logout, account switching, expired tokens, and late responses so no cached or in-flight Account A data appears in Account B's session.
- [ ] Validate stable error envelopes for malformed requests, authorization failures, conflicts, rate limits, and backend outages without leaking internals.
- [ ] Prototype transaction create/edit and due-date confirmation UI for income and expenses, including expected/actual amount differences and all reminder outcomes.
- [ ] Prototype atomic API transitions for confirm, reschedule, cancel, and correction; verify idempotency, version checks, and account ownership in the Emulator Suite.
- [ ] Verify `OVERDUE` changes at the user's local date boundary on read, without a scheduled job or persisted overdue state.
- [ ] Test transaction boundaries, stable IDs, duplicate idempotency keys, stale-version conflicts, and recurrence identity.
- [ ] Optionally prototype Dexie cache/outbox replay with duplicate delivery, API outage, expired auth, and conflict fixtures; this does not block the online MVP.
- [ ] Test projection behavior with a fixed/injected clock and delayed expected payments.
- [ ] Prototype Lingui extraction, English catalog, pt-BR switch, plural handling, and production Vite build.
- [ ] Verify Firebase-supported Node runtime, Functions/Firestore region compatibility, backup/restore options, pricing, and data terms; do not provision production.

### Verification and exit gate

Spikes are reproducible with synthetic data in Firebase Emulator Suite; errors and unsupported cases are documented. Record Firebase Auth provider choices, supported Node runtime, hosting/Firestore region, backup policy, and unresolved security risks.

## Phase 2 — Establish the project foundation

**Objective:** create a clean, reproducible repository and local API/emulator environment for both frontend and backend.
**Dependencies:** Phases 0–1.

### Deliverables

- [ ] Create an independent Spendwise monorepo containing both `frontend/` and `backend/`; keep other products in their own repositories.
- [ ] Pin the newest Firebase-supported Node runtime, npm workspaces, strict TypeScript/ESM, and compatible dependencies in one root lockfile.
- [ ] Reuse React + Vite + Tailwind; configure the frontend to call the local Functions Emulator.
- [ ] Add Firebase CLI configuration, Firestore rules/indexes, emulator configuration, environment validation, and synthetic seed data.
- [ ] Add `.editorconfig`, `.prettierrc.json`, `.prettierignore`, `.gitattributes`, and `.gitignore`.
- [ ] Configure ESLint + typescript-eslint, separate Prettier checks, Lingui catalogs (`en`, `pt-BR`), and catalog scripts.
- [ ] Add scripts for `dev`, `build`, `lint`, `format:check`, `typecheck`, `test`, `test:watch`, `test:integration`, and `test:db`.
- [ ] Document clean-clone setup, emulator workflow, synthetic test data, and secret handling.
- [ ] Follow [DEVELOPMENT_WORKFLOW.md](./DEVELOPMENT_WORKFLOW.md): one branch per roadmap phase, PR into `develop`, then a CI-checked `develop` → `main` promotion; require PRs and CI on both protected branches.
- [ ] Configure CI with required documentation/contract and application-check jobs; the app job explicitly reports “not bootstrapped” until its lockfile exists, then runs the full lockfile-based check suite.

### Tests and exit gate

Clean clone runs `npm ci`, lint, formatting, types, unit/API tests, catalog checks, emulator tests, and build. Tests use synthetic data and local emulators only.

## Phase 3 — Implement domain and authenticated API

**Objective:** prove safe-to-spend rules and account-scoped server persistence before dashboards.
**Dependencies:** Phase 0 examples and Phase 2 foundation.

### Deliverables

- [ ] Implement transaction, recurrence, wallet, reserve, and settings types with runtime validation.
- [ ] Implement transaction lifecycle validation: pending, confirmed, canceled, with overdue derived from due date and explicit local `asOfDate`.
- [ ] Implement current balance from confirmed amounts/effective dates; keep expected income out of available cash while including pending movements in date-based forecasts.
- [ ] Implement atomic confirmation for income and expense, preserving expected amount and recording actual amount/effective date on the same record.
- [ ] Implement pending-only reschedule/cancel transitions and explicit, version-checked corrections for confirmed financial data.
- [ ] Implement recurrence occurrence identity/idempotency; confirmation changes one occurrence and series edits preserve past records.
- [ ] Store money as ISO currency-specific integer minor units; apply deterministic rounding without exceeding available funds.
- [ ] Add UID-scoped Firestore paths, indexes, repository, and Functions API routes.
- [ ] Enforce owner authorization before resource access, stable IDs, idempotency, and version checks for every transaction transition; derive `displayStatus` and overviews on reads, not through a daily job.
- [ ] Keep TypeBox request/response validation and the published OpenAPI contract synchronized; inaccessible IDs return a non-enumerating error.
- [ ] Implement authenticated export/import with full validation and transactional writes.

### Tests and exit gate

Unit tests cover approved examples, zero eligible days, deficit, delayed income, expected-versus-confirmed amounts, status transitions, overdue date boundaries, double-count prevention, currency precision, rounding, recurrence uniqueness, and civil-date edge cases. Emulator integration covers account isolation, idempotent confirmation/rescheduling/cancellation, stale versions, Firestore transaction/index behavior, and import rejection without data loss.

## Phase 4 — Deliver the online product vertical slice

**Objective:** complete calculator → authenticated transaction entry → forecast through the real local UI/API/database path.
**Dependencies:** Phase 3.

### Deliverables

- [ ] Build public calculator and onboarding that explains inputs/assumptions.
- [ ] Implement account/session flow and one server-backed wallet with transaction CRUD.
- [ ] Partition private client state by verified UID; abort in-flight requests and clear private cache/listeners on logout, account switch, or expired/revoked session.
- [ ] Build the Add Transaction modal (Income/Expense modes) and Edit Transaction modal; use a mobile sheet/full-screen dialog while preserving the same fields and validation.
- [ ] Let users create a planned pending item or mark a movement already received/paid; connect both forms to the authenticated API.
- [ ] On app entry, show one dismissible confirmation dialog per due transaction per session for income (“Did you receive it?”) and expense (“Did you pay it?”); keep all due items in a visible “Needs confirmation” list if the prompt is dismissed.
- [ ] Implement “Not yet” (remain pending), confirm actual amount/date, reschedule, and cancel-pending actions in the frontend and API; show explicit errors/conflicts.
- [ ] Refresh authoritative balance, daily budget, runway, calendar, and forecast after a transition; do not double-count the confirmed transaction.
- [ ] Implement recurring bills/income, calendar, safe-to-spend dashboard, and projection chart.
- [ ] Show the next-payment reference date and eligible day count beside the daily budget.
- [ ] Show a deficit plainly; never display a negative amount as zero without explaining it.
- [ ] Add authenticated export/import and account deletion flow; keep data out of URLs, logs, analytics, and service-worker caches.
- [ ] Use accessible form labels/errors, loading/empty/API-error states, expired-session handling, and mobile layouts.

### Tests and exit gate

Testing Library covers add/edit dialogs, due reminders, all confirmation outcomes, projections, state transitions, and both locales. Playwright covers sign-in → create pending income/expense → due reminder → confirm/not-yet/reschedule/cancel → reload from API → updated dashboard/calendar. Verify actual-amount changes and a recurring occurrence independently. Test 390/768/1440 CSS-pixel checkpoints, keyboard/focus, zoom, and actual mobile browser.

## Phase 5 — Validate the online MVP with controlled users

**Objective:** verify users understand the estimate and can use the account-backed flow safely.
**Dependencies:** Phase 4 and privacy review.

### Deliverables

- [ ] Run consented tasks with synthetic or participant-controlled records.
- [ ] Ask users to explain safe-to-spend, reserve, commitments, and date horizon.
- [ ] Observe add/edit transaction flows, confirmation prompts for late/irregular income and bills, negative balances, account recovery, and export.
- [ ] Record task success and misunderstandings without collecting transaction amounts.
- [ ] Revisit scope and proposed metrics; do not equate return visits/likes with financial outcomes.

### Exit gate

Users can complete the main task and explain forecast vs actual and server-confirmed data. Unresolved confusion blocks public promotion until copy/rules are corrected.

## Phase 6 — Prepare the online MVP release and operations

**Objective:** release a reproducible authenticated tool with explicit data, hosting, and forecast limits.
**Dependencies:** Phase 5.

### Deliverables

- [ ] Deploy the frontend to Vercel and Functions/Firestore to the selected Firebase project only after verifying TLS, secret storage, region, access controls, and cost.
- [ ] Configure Firestore backup/restore and perform a documented restore drill before storing real user data.
- [ ] Add CI for formatting, lint, types, unit/API/emulator tests, Lingui catalogs, and build; add E2E with synthetic fixtures.
- [ ] Add dependency/security checks and secret scanning appropriate to the repository; fail PR checks on contract drift, authorization regressions, or committed credentials.
- [ ] Review accessibility, privacy, account deletion/export, retention, session revocation, dependency licenses, secrets, and incidents.
- [ ] Validate PWA installation/update/cache behavior if retained; never cache personal API responses in shared/service-worker caches.
- [ ] Audit public `/` and `/calculator` with reproducible Lighthouse runs; keep finance pages private/non-indexable.
- [ ] Document restore, support, rollback, and no-bank-integration scope.

### Exit gate

Clean install/build, financial regression suite, transaction-lifecycle/confirmation tests, localization QA, authorization tests, backup/restore drill, privacy, accessibility, and release procedure pass. No unresolved high-impact calculation or data-loss bug remains.

## Phase 7 — Evaluate offline support and expansion after the online MVP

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
- TypeBox, OpenAPI, API error mapping, and the typed frontend client evolve together; every private route authorizes server-side.
- Every error path is visible; no failed API/storage operation returns a success-shaped empty state.
- Never log tokens, financial payloads, or private record contents.
- Keep English source messages and reviewed pt-BR catalogs synchronized in each phase.
- Run lint, format check, typecheck, focused tests, and build for every delivery; add E2E/performance at release and offline gates only if that later phase is approved.
- Documentation lists pending criteria until evidence exists; proposed thresholds, hosts, and backups are not reported as passing.

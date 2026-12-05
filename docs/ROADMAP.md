# Roadmap — Spendwise

## Status and execution rules

This is the implementation roadmap; estimates are not delivery promises. Phase 0 decisions, Phase 1 technical compatibility spikes, and Phase 2 foundation are complete. Phase 3 domain/API work and Phase 4 product implementation are complete; the Phase 4 branch is awaiting review/merge. Production remains blocked by the operational checks below. Keep approved rules in [DECISIONS.md](./DECISIONS.md) and update this roadmap when product evidence changes scope.

Use the reviewed baseline in [TECH_STACK.md](./TECH_STACK.md): strict TypeScript/ESM, React/Vite, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared contracts, React Hook Form, selected shadcn/Radix primitives, native `fetch`, Temporal for date/calendar operations, native `Intl` for currency/date display, Biome linting, Prettier formatting, Vitest, Testing Library, MSW, and Playwright. Use feature-first frontend modules, thin routes, and shared UI/layout boundaries; keep backend layers server-specific. Place transport contracts in `packages/contracts/` and pure cross-runtime financial rules in `packages/domain/`. Use Firebase Authentication, Firebase Functions v2 + Express routing, Firebase Admin, Firestore Standard, and Firebase Emulator Suite for P1. P0 calculators run locally with no account/API. Phase 1 compatibility testing confirmed Node.js 22 and the selected stack; this product has its own Spendwise monorepo and must not be combined with the other products' repositories.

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
- [x] Approve authentication/recovery, account deletion/export, active-data deletion target, backup retention, pilot region, budget alerts, and recovery objectives.
- [x] Add hand-calculated examples and acceptance cases for same-day snapshots, target-date bills, lost-response retries, corrections, reversals, and restore tombstones.
- [x] Carry account isolation, stale browser data, contracts, safe errors, and raw-API tests into security docs and implementation phases.

### Phase 0 exit gate

Phase 0 product decisions and documentation are approved and merged into `develop`; Phase 0 exits. Phase 1 has verified the Firebase-supported Node 22 runtime and public Firestore/Functions compatibility for São Paulo. Pricing, privacy and retention obligations, billing alerts/load limits, deletion workflows, and backup restoration remain gates. No real financial data or production services before the relevant validation gates pass.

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
- [ ] Test the complete browser logout/account-switch flow after authenticated app screens exist.
- [x] Verify stable safe error envelopes for invalid contracts, authentication, ownership, snapshot-boundary, and version/idempotency conflicts without exposing internal details.
- [ ] Normalize malformed-JSON errors produced before the Express app by the Functions runtime, then implement rate-limit responses and test backend outage/fault-injection behavior before public deployment; emulator behavior does not represent distributed production throttling.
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
- [ ] Review São Paulo data-processing terms, estimate exact service pricing, and verify R$ 50/month budget alerts at 50/80/100% in an authorized Firebase project; test `minInstances: 0` and load-test the maximum instance limit.
- [ ] Prototype recent-auth account deletion, immediate access blocking, resumable deletion within 7 days, 14-day backup retention, and deletion-tombstone replay before restored data is accessible.
- [ ] Restore a synthetic daily backup into an isolated database and measure the approved RPO (≤24 hours) and RTO (≤1 business day); do not provision production.

### Verification and exit gate

Spikes are reproducible with synthetic data in Firebase Emulator Suite; errors and unsupported cases are documented. Confirm the selected Auth providers, privacy/retention review, budget controls, and successful restore drill. Node 22 and public São Paulo region compatibility are documented; keep production provisioning blocked until remaining checks pass.

## Phase 2 — Establish the project foundation

**Objective:** create a clean, reproducible repository and local API/emulator environment for both frontend and backend.
**Dependencies:** Phases 0–1.

### Deliverables

- [x] Create an independent Spendwise monorepo containing `frontend/`, `backend/`, and `packages/contracts/`; keep other products in their own repositories.
- [x] Establish feature-oriented module boundaries from [MONOREPO_STRUCTURE.md](../MONOREPO_STRUCTURE.md): thin route composition, feature-owned screens/API/query hooks, generic UI/layout separation, backend middleware/use cases/persistence ownership, and no empty template layers.
- [x] Create `packages/domain/` for deterministic, side-effect-free money/date/projection/recurrence rules shared by local previews and the authoritative backend; prove both frontend and Firebase Functions can consume it without platform-specific imports.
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

Clean clone runs `npm ci`, lint, formatting, types, unit/API tests, catalog checks, emulator tests, and build. Tests use synthetic data and local emulators only.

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

Domain and contract tests cover approved examples, zero eligible days, deficit, delayed income, expected-versus-confirmed amounts, same-day snapshot acknowledgements, pre-snapshot rejection, corrections/reversals, lifecycle, overdue boundaries, double-count prevention, currency precision, rounding, recurrence identity, timezone changes, and civil-date edge cases. Emulator integration covers wallet/transaction/recurrence ownership, idempotency, rescheduling, stale versions, snapshot rules, recurrence projections and future-only edits, correction/reversal history, export/import round trips, and rejection without data loss. Phase 4 adds recent-auth deletion, immediate access blocking, and a resumable worker. Deletion-tombstone isolation/replay and the production restore drill remain operational gates.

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

Testing Library covers auth validation, add/edit forms, same-day acknowledgement, every transaction action, and account-deletion prompts. Firebase Emulator integration covers the API state transitions, ownership, import/export, and deletion. Desktop and mobile Playwright runs exercise verified sign-in, wallet setup, due income confirmation with a changed actual amount, correction/reversal, not-yet dismissal, editing, rescheduling, cancellation, reload, and the resulting authoritative balance. Responsive calculator checks use 390/768/1440 CSS-pixel widths; keyboard order is tested, and the locale switch is covered in both languages.

- [ ] Add visual screenshot baselines for stable landing, calculator, and dashboard states.
- [ ] Verify 200% browser zoom and keyboard/focus behavior manually, and perform a check on a physical mobile browser.

Automated checks use assertions for financial behavior rather than screenshots. Passing emulator and browser tests do not satisfy the separate backup/tombstone restore gate.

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

## Phase 6 — Prepare the online MVP release and operations

**Objective:** release a reproducible authenticated tool with explicit data, hosting, and forecast limits.
**Dependencies:** Phase 5.

### Deliverables

- [ ] Deploy the frontend to Vercel and Functions/Firestore to the selected Firebase project only after verifying TLS, secret storage, region, access controls, and cost.
- [ ] Configure Firestore backup/restore and perform a documented restore drill before storing real user data.
- [ ] Add CI for formatting, lint, types, unit/API/emulator tests, Lingui catalogs, and build; add E2E with synthetic fixtures.
- [ ] Add dependency/security checks and secret scanning appropriate to the repository; fail PR checks on contract drift, authorization regressions, or committed credentials.
- [ ] Review accessibility, privacy, account deletion/export, retention, session revocation, dependency licenses, secrets, and incidents.
- [ ] Replace generic loading states on authenticated screens with accessible, content-matched skeletons that preserve layout and respect reduced-motion preferences.
- [ ] Validate PWA installation/update/cache behavior if retained; never cache personal API responses in shared/service-worker caches.
- [ ] Audit `/` and representative public `/tools/*` calculators with reproducible Lighthouse runs; keep authenticated finance pages private/non-indexable and exclude user inputs/results from prerender/cache.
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
- Shared Zod contracts, generated OpenAPI, API error mapping, and the typed frontend client evolve together; every private route authorizes server-side.
- Every error path is visible; no failed API/storage operation returns a success-shaped empty state.
- Never log tokens, financial payloads, or private record contents.
- Keep English source messages and reviewed pt-BR catalogs synchronized in each phase.
- Run lint, format check, typecheck, focused tests, and build for every delivery; add E2E/performance at release and offline gates only if that later phase is approved.
- Documentation lists pending criteria until evidence exists; proposed thresholds, hosts, and backups are not reported as passing.

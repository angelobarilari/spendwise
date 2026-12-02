# Implementation Guide — Spendwise

## Status and product boundary

Planning only. No application, dependency installation, test suite, API, Firebase project, account system, or deployment is implemented. P0 calculators run locally without accounts or API. P1 uses Firebase Authentication, a Firebase Functions v2 API, and Firestore as the source of truth. Dexie/IndexedDB is deferred; it is not the persistence layer. Projections are estimates from user input, not financial advice or a guarantee.

## Reading order

1. [Product brief](../PROJECT_BRIEF.md), [approved decisions](./DECISIONS.md), [financial rules](./FINANCIAL_RULES.md), and [technology decisions](./TECHNOLOGY_DECISIONS.md).
2. [Tech stack](./TECH_STACK.md), [architecture](./ARCHITECTURE.md), [data model](./DATA_MODEL.md), and [storage](./STORAGE.md).
3. [Localization](./LOCALIZATION.md), [security](./SECURITY.md), and [API/persistence contracts](./API_CONTRACTS.md).
4. [Test scenarios](./TEST_SCENARIOS.md), [quality](./QUALITY.md), and [roadmap](./ROADMAP.md).
5. [Research](./RESEARCH.md) and [project conventions](./PROJECT_CONVENTIONS.md).

The roadmap determines when a tool or gate becomes applicable. The API is part of the planned MVP; offline mutation queuing is a later phase and must not be presented as complete before implemented and tested.

## Shared engineering baseline

Reuse the Video Content Analyst baseline where compatible and the reviewed Jungle Gaming patterns that fit Spendwise: strict TypeScript/ESM, React/Vite, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared schemas, React Hook Form, selected shadcn/Radix primitives, native `fetch`, Lingui, Biome linting, Prettier formatting, Vitest, Testing Library, MSW, Playwright, and checked-in editor/Git configuration. Also adapt its feature-first organization, thin route composition, shared UI/layout boundaries, and decomposition of complex flows into focused typed components/controllers; do not copy its frontend tree into the backend or create empty abstractions. Use Firebase Functions v2 + Express routing, Firebase Authentication, Firebase Admin, Firestore, and the Emulator Suite for P1. Generate OpenAPI from shared schemas in `packages/contracts/`; place only pure shared financial rules in `packages/domain/`; validate package/runtime boundaries in Phase 1. Firebase currently documents Node.js 22/20 runtimes for Firebase Functions; verify and align the runtime before bootstrap. Keep UI data access behind one typed API client and TanStack Query.

## Phase 0 status and Phase 1 gate

- Phase 0 rules in [DECISIONS.md](./DECISIONS.md) and [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) were approved on 2026-12-02 and merged into `develop`; do not reopen or alter them without a documented product decision.
- Phase 1 validates same-day snapshot acknowledgement, idempotency after a lost response, correction/reversal, account deletion, budget alerts, and backup restoration with synthetic data/emulators.
- Verify privacy/legal obligations, Firebase runtime/region/pricing, and backup/restore objectives before production provisioning or real financial data.
- Confirm English source copy and the reviewed `pt-BR` Lingui catalog workflow during the technical spikes.

The product decisions are approved; Phase 1 technical spikes may begin on the appropriate phase branch. Phase 2 application bootstrap follows those spikes. Production services and real user records remain blocked until the relevant security, privacy, cost, and recovery checks pass.

## Implementation sequence

1. Phase 0 decisions are complete; treat the approved specification as the source of truth.
2. Run Phase 1 technical spikes for date rules, Functions/Auth/Firestore emulators, localization, security, cost, deletion, and restore; record evidence and any implementation risks.
3. Bootstrap the independent Spendwise monorepo with `frontend/`, `backend/`, `packages/contracts/`, `packages/domain/`, thin route modules, feature-oriented frontend/backend folders, one root npm workspace/lockfile, and the shared quality tooling (Phase 2). Create only the feature layers needed by the first vertical slice.
4. Implement and validate the four public P0 calculators locally, with no account/API dependency.
5. Implement pure projection, lifecycle, and recurrence functions with explicit account-local date policy and invariant tests.
6. Add UID-scoped Firestore access and API routes for transaction CRUD, confirmation, reschedule, cancellation, confirmed-record correction, and compensating reversal; verify atomicity, idempotency, authorization, indexes, and backup/restore.
7. Build one P1 vertical slice: sign in, add/edit income and expenses, confirm due movements, reload authoritative records, calculate a projection, and explain its assumptions.
8. Add calendar, daily budget, summaries, accessibility, and online MVP release checks in roadmap order.
9. Only after user evidence and separate approval, add Dexie cache/outbox and offline conflict handling.

Keep formulas independent of React, Dexie, and presentation formatting. Store expected and confirmed values as integer minor units; derive projections from a snapshot rather than persisting authoritative-looking totals. A pending movement is forecast-only; a confirmed movement contributes its actual amount/effective date to the actual balance. Resolve overdue state from status, due date, and the user's local `asOfDate`; do not add a daily update job. A recurrence creates dated occurrences with stable identities rather than rewriting history, and confirmation applies to one occurrence.

## Validation and release rules

Use synthetic accounts and records. Unit tests are deterministic and offline; API/Auth/Firestore integration tests use Firebase Emulator Suite and never call production. Validate API, Firestore, cache, outbox, and import failures explicitly. Do not log or send balances, amounts, categories, dates, notes, or transaction identifiers to analytics. Explain stale/pending data and that the projection is not a promise of future funds.

Do not expose a public API until authentication, ownership, conflicts, deletion, backup, and operational responsibilities are reviewed. Do not add a bank connection or payment flow. Update contracts and tests when assumptions change; never label a planned command or test as already executed.

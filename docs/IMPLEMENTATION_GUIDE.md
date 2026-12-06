# Implementation Guide — Spendwise

## Status and product boundary

The current online-first application is implemented with public calculators, Firebase Authentication, an Express API, Firestore-backed account workflows, transaction and recurrence management, and calendar projections; local integration uses Firebase emulators. Phase 6 has started the local Supabase schema/RLS foundation, but the application has not migrated. P0 calculators run locally without accounts or API. Dexie/IndexedDB is deferred; it is not the persistence layer. Projections are estimates from user input, not financial advice or a guarantee.

## Reading order

1. [Product brief](../PROJECT_BRIEF.md), [approved decisions](./DECISIONS.md), [financial rules](./FINANCIAL_RULES.md), and [technology decisions](./TECHNOLOGY_DECISIONS.md).
2. [Tech stack](./TECH_STACK.md), [architecture](./ARCHITECTURE.md), [data model](./DATA_MODEL.md), and [storage](./STORAGE.md).
3. [Localization](./LOCALIZATION.md), [security](./SECURITY.md), and [API/persistence contracts](./API_CONTRACTS.md).
4. [Test scenarios](./TEST_SCENARIOS.md), [quality](./QUALITY.md), and [roadmap](./ROADMAP.md).
5. [Research](./RESEARCH.md) and [project conventions](./PROJECT_CONVENTIONS.md).

The roadmap determines when a tool or gate becomes applicable. The authenticated API is implemented; offline mutation queuing is a later phase and must not be presented as complete before implemented and tested.

## Shared engineering baseline

Reuse the Video Content Analyst baseline where compatible and the reviewed Jungle Gaming patterns that fit Spendwise: strict TypeScript/ESM, React/Vite, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared schemas, React Hook Form, selected shadcn/Radix primitives, native `fetch`, Lingui, Biome linting, Prettier formatting, Vitest, Testing Library, MSW, Playwright, and checked-in editor/Git configuration. Also adapt its feature-first organization, thin route composition, shared UI/layout boundaries, and decomposition of complex flows into focused typed components/controllers; do not copy its frontend tree into the backend or create empty abstractions. Current backend code uses Express, Firebase Auth/Firestore, and local Firebase emulators. The planned Phase 6 target is Supabase Auth/PostgreSQL/Data REST plus Deno Edge Functions; the SPA host remains to be chosen. Generate OpenAPI from shared schemas in `packages/contracts/`; place only pure shared financial rules in `packages/domain/`; keep package/runtime boundaries covered by checks. See [SUPABASE_MIGRATION_PLAN.md](./SUPABASE_MIGRATION_PLAN.md) before implementation.

## Project status and release gates

- Phase 0 rules in [DECISIONS.md](./DECISIONS.md) and [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) were approved on 2026-12-02 and merged into `develop`; do not reopen or alter them without a documented product decision.
- Phase 1 compatibility spikes and Phase 2 foundation are complete; the selected stack and root workspace are implemented.
- Phase 3 domain/API work and Phase 4 product flows are implemented and covered by automated checks.
- English source messages and the reviewed `pt-BR` Lingui catalog workflow are implemented.
- Phase 6 must verify privacy/legal obligations, Supabase Free limits/region, static-host terms, account deletion, and a no-cost backup/restore solution before any real financial data.

Production services and real user records remain blocked until the relevant security, privacy, cost, and recovery checks pass.

## Delivery sequence

Phases 0–5 are complete/accepted as recorded in [ROADMAP.md](./ROADMAP.md). Phase 6 is the provider migration; Phase 7 is release operations after migration; Phase 8 is optional offline support. Do not treat the migration, deployment, or offline mutation queuing as implemented.

Keep formulas independent of React, Dexie, and presentation formatting. Store expected and confirmed values as integer minor units; derive projections from a snapshot rather than persisting authoritative-looking totals. A pending movement is forecast-only; a confirmed movement contributes its actual amount/effective date to the actual balance. Resolve overdue state from status, due date, and the user's local `asOfDate`; do not add a daily update job. A recurrence creates dated occurrences with stable identities rather than rewriting history, and confirmation applies to one occurrence.

## Validation and release rules

Use synthetic accounts and records. Current API/Auth/Firestore integration tests use Firebase Emulator Suite and never call production; Phase 6 must replace them with local Supabase/PostgreSQL/Auth/RLS/Edge Function tests before retiring Firebase. Validate API, database, cache, outbox, and import failures explicitly. Do not log or send balances, amounts, categories, dates, notes, or transaction identifiers to analytics. Explain stale/pending data and that the projection is not a promise of future funds.

Do not expose a public API until authentication, ownership, conflicts, deletion, backup, and operational responsibilities are reviewed. Do not add a bank connection or payment flow. Update contracts and tests when assumptions change; never label a planned command or test as already executed.

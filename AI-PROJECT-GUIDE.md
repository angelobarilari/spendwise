# Spendwise Project Guide

This is the Spendwise implementation entry point. Product scope, financial semantics, risks, and phase gates remain in the detailed documents. The current frontend/backend and Firebase emulator implementation is in place; Phase 6 documents, but does not yet implement, the planned migration to Supabase Free. Production deployment and real-user data remain blocked on the roadmap gates.

## Source documents

- [Product brief](./PROJECT_BRIEF.md)
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md) — mandatory phase branches, pull requests, and CI gates.
- [Monorepo structure](./MONOREPO_STRUCTURE.md) — package boundaries, feature organization, and testing placement.
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Stack](./docs/TECH_STACK.md), [architecture](./docs/ARCHITECTURE.md), and [decisions](./docs/DECISIONS.md)
- [Technology decisions](./docs/TECHNOLOGY_DECISIONS.md) — reviewed Jungle Gaming patterns, Spendwise adoption/exclusion rationale, and Phase 1 compatibility spikes.
- [Roadmap](./docs/ROADMAP.md), [security](./docs/SECURITY.md), and [data model](./docs/DATA_MODEL.md)
- [Supabase migration plan](./docs/SUPABASE_MIGRATION_PLAN.md) — mandatory Phase 6 scope before any provider change.
- [Phase 0 decisions](./docs/DECISIONS.md) and [financial rules/examples](./docs/FINANCIAL_RULES.md) — approved product rules and their implementation constraints.
- [Frontend](./docs/FRONTEND.md), [persistence/API contract](./docs/API_CONTRACTS.md), and [localization](./docs/LOCALIZATION.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) — retained visual assets and transaction-flow reference.
- [Quality](./docs/QUALITY.md), [mocking](./docs/MOCKING.md), [performance](./docs/PERFORMANCE.md), and [test scenarios](./docs/TEST_SCENARIOS.md)

## Stack and boundaries

- Monorepo layout: `frontend/`, `backend/`, and the genuinely shared `packages/contracts/` and `packages/domain/` at this product's repository root; the other products have separate repositories.
- React + Vite + strict TypeScript + Tailwind CSS 4; TanStack Router + TanStack Query. Current backend code is Express + Firebase Admin/Firestore; Phase 6 target is Supabase Postgres/Auth/REST + Deno Edge Functions.
- Zod 4 shared contracts with generated OpenAPI; React Hook Form + Zod resolver for complex forms; selected shadcn/Radix primitives and Lucide React icons.
- Current code uses Firebase Authentication; the planned Phase 6 target is Supabase Auth with PostgreSQL RLS and server-side authorization. Never trust a client-supplied owner ID.
- Use a typed native `fetch` adapter. Do not introduce Axios, Socket.IO, Zustand, TypeBox, or a duplicate schema library without a recorded product requirement and approved stack change.
- Dexie/IndexedDB is deferred for a possible cache/outbox; it is not authoritative.
- Supabase Free is the planned provider for PostgreSQL, Auth, REST, and Edge Functions; static frontend hosting remains undecided. Do not provision/deploy until the owner authorizes Phase 6. The Free tier lacks managed daily backups; no real financial data until a no-cost restore plan is proven.
- Lingui for English source messages and pt-BR; `Intl` formats localized currency/dates.
- Biome for linting, Prettier for formatting, EditorConfig, Vitest, and Testing Library; Playwright as the roadmap requires.
- MSW for client HTTP-boundary tests; Firebase emulators are the current backend test environment and are planned to be replaced by local Supabase/RLS/Edge Function tests in Phase 6; Lighthouse for measured public-route audits.
- Store financial amounts as ISO currency-specific integer minor units; distinguish forecast from confirmed actuals and use local civil dates.
- Organize UI code by feature: routes stay thin, domain-specific components/hooks/API calls remain inside their feature, and only generic accessible controls/layouts are shared. Do not create empty folder templates or extra controller/repository layers without a real responsibility.
- Keep `packages/contracts` limited to transport schemas/DTOs and `packages/domain` limited to pure deterministic financial rules. Neither package may import React, Firebase, Supabase, Express, or browser-only code; backend authorization and persistence remain server-owned.
- Use feature-owned tests for behavior, Firebase Emulator tests for backend ownership/persistence, and Playwright for end-to-end flows with synthetic data.

Manage dependencies through the root npm workspace and keep versions pinned in the lockfile. Apply the current Firebase implementation until Phase 6 is explicitly authorized; then follow the migration plan rather than mixing Firebase and Supabase paths. Add offline replay only after idempotency, conflict, and account-isolation behavior has been designed and tested. Do not treat user-entered projections as verified account balances.

## Required instructions for AI contributors

Follow [the development workflow](./docs/DEVELOPMENT_WORKFLOW.md) for every roadmap phase: branch from `develop`, isolate one phase per branch, keep frontend/backend/API contracts/docs/tests consistent, run and report the applicable checks, then open a PR to `develop`. Never work directly on `main` or `develop`, bypass CI, or claim unrun checks passed. For private-data changes, prove cross-account API authorization with separate Firebase identities; UI hiding is not authorization.

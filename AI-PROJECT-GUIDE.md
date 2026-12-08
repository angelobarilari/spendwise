# Spendwise Project Guide

This is the Spendwise implementation entry point. Product scope, financial semantics, risks, and phase gates remain in the detailed documents. The active local application uses Supabase Auth, PostgreSQL, and Deno Edge Functions. Cloudflare Pages Free is selected for static frontend hosting; hosted provisioning, deployment, and real financial data remain blocked on the release gates.

## Source documents

- [Product brief](./PROJECT_BRIEF.md)
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md)
- [Monorepo structure](./MONOREPO_STRUCTURE.md)
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Stack](./docs/TECH_STACK.md), [architecture](./docs/ARCHITECTURE.md), and [decisions](./docs/DECISIONS.md)
- [Technology decisions](./docs/TECHNOLOGY_DECISIONS.md)
- [Roadmap](./docs/ROADMAP.md), [security](./docs/SECURITY.md), and [data model](./docs/DATA_MODEL.md)
- [Supabase migration plan](./docs/SUPABASE_MIGRATION_PLAN.md)
- [Financial rules and examples](./docs/FINANCIAL_RULES.md)
- [Frontend](./docs/FRONTEND.md), [API contract](./docs/API_CONTRACTS.md), and [localization](./docs/LOCALIZATION.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md)
- [Quality](./docs/QUALITY.md), [mocking](./docs/MOCKING.md), [performance](./docs/PERFORMANCE.md), and [test scenarios](./docs/TEST_SCENARIOS.md)

## Stack and boundaries

- Monorepo layout: `frontend/`, `supabase/`, and genuinely shared `packages/contracts/` and `packages/domain/`; other products remain in separate repositories.
- React + Vite + strict TypeScript + Tailwind CSS 4; TanStack Router + TanStack Query.
- Supabase Auth provides identity; Deno Edge Functions implement the API/backend; PostgreSQL transactions, reviewed RPCs, and RLS enforce data integrity and ownership. Never trust a client-supplied owner ID.
- Zod 4 shared contracts with generated OpenAPI; React Hook Form + Zod resolver for complex forms; selected shadcn/Radix primitives and Lucide React icons.
- Use a typed native `fetch` adapter. Do not introduce Axios, Socket.IO, Zustand, TypeBox, or a duplicate schema library without a recorded product requirement and approved stack change.
- Dexie/IndexedDB is deferred for a possible cache/outbox; it is not authoritative.
- Cloudflare Pages Free serves static frontend assets only. Supabase Free provides PostgreSQL, Auth, REST, and Edge Functions. Do not use Pages Functions, provision hosted resources, or enable paid services without explicit approval.
- Supabase Free lacks managed daily backups and can pause inactive projects. No real financial data until a no-cost restore plan, scheduler, and tombstone replay are proven.
- Lingui for English source messages and pt-BR; `Intl` formats localized currency/dates.
- Biome for linting, Prettier for formatting, EditorConfig, Vitest, and Testing Library; Playwright for browser flows.
- MSW for client HTTP-boundary tests; local Supabase Auth/PostgreSQL/RLS/Edge Function tests for backend ownership and persistence; Lighthouse for measured public-route audits.
- Keep `packages/contracts` limited to transport schemas/DTOs and `packages/domain` limited to pure deterministic financial rules. Neither package may import React, Firebase, Supabase, or browser-only code.
- Use feature-owned tests for behavior, synthetic-user Supabase integration tests for backend isolation, and Playwright for end-to-end flows.

Manage dependencies through the root npm workspace and keep versions pinned in the lockfile. Store financial amounts as currency-specific integer minor units; distinguish forecasts from confirmed actuals and use local civil dates. Do not treat user-entered projections as verified account balances.

## Required instructions for AI contributors

Follow [the development workflow](./docs/DEVELOPMENT_WORKFLOW.md) for every roadmap phase: branch from `develop`, isolate one phase per branch, keep frontend/API contracts/docs/tests consistent, run and report the applicable checks, then open a PR to `develop`. Never work directly on `main` or `develop`, bypass CI, or claim unrun checks passed. Prove cross-account API authorization with separate synthetic Supabase identities; UI hiding is not authorization.

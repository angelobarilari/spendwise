# Spendwise Project Guide

This is the Spendwise implementation entry point. Product scope, financial semantics, risks, and phase gates remain in the detailed documents. The frontend, backend, shared packages, automated checks, and Firebase emulator setup are implemented; production services and real-user data remain blocked on the operational gates in the roadmap.

## Source documents

- [Product brief](./PROJECT_BRIEF.md)
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md) — mandatory phase branches, pull requests, and CI gates.
- [Monorepo structure](./MONOREPO_STRUCTURE.md) — package boundaries, feature organization, and testing placement.
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Stack](./docs/TECH_STACK.md), [architecture](./docs/ARCHITECTURE.md), and [decisions](./docs/DECISIONS.md)
- [Technology decisions](./docs/TECHNOLOGY_DECISIONS.md) — reviewed Jungle Gaming patterns, Spendwise adoption/exclusion rationale, and Phase 1 compatibility spikes.
- [Roadmap](./docs/ROADMAP.md), [security](./docs/SECURITY.md), and [data model](./docs/DATA_MODEL.md)
- [Phase 0 decisions](./docs/DECISIONS.md) and [financial rules/examples](./docs/FINANCIAL_RULES.md) — approved product rules and their implementation constraints.
- [Frontend](./docs/FRONTEND.md), [persistence/API contract](./docs/API_CONTRACTS.md), and [localization](./docs/LOCALIZATION.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) — retained visual assets and transaction-flow reference.
- [Quality](./docs/QUALITY.md), [mocking](./docs/MOCKING.md), [performance](./docs/PERFORMANCE.md), and [test scenarios](./docs/TEST_SCENARIOS.md)

## Stack and boundaries

- Monorepo layout: `frontend/`, `backend/`, and the genuinely shared `packages/contracts/` and `packages/domain/` at this product's repository root; the other products have separate repositories.
- React + Vite + strict TypeScript + Tailwind CSS 4; TanStack Router + TanStack Query; Firebase Functions v2 + Express routing + Firebase Admin + Firestore Standard.
- Zod 4 shared contracts with generated OpenAPI; React Hook Form + Zod resolver for complex forms; selected shadcn/Radix primitives and Lucide React icons.
- Firebase Authentication identifies account owners; the backend verifies ID tokens and enforces ownership. The browser does not access Firestore directly.
- Use a typed native `fetch` adapter. Do not introduce Axios, Socket.IO, Zustand, TypeBox, or a duplicate schema library without a recorded product requirement and approved stack change.
- Dexie/IndexedDB is deferred for a possible cache/outbox; it is not authoritative.
- Vercel hosts the frontend; Firebase hosts the API and Firestore. Use separate Firebase projects per product/environment and review billing, region, backups, and restore.
- Lingui for English source messages and pt-BR; `Intl` formats localized currency/dates.
- Biome for linting, Prettier for formatting, EditorConfig, Vitest, and Testing Library; Playwright as the roadmap requires.
- MSW for client HTTP-boundary tests; Firebase Emulator Suite for backend authorization; Lighthouse for measured public-route audits.
- Store financial amounts as ISO currency-specific integer minor units; distinguish forecast from confirmed actuals and use local civil dates.
- Organize UI code by feature: routes stay thin, domain-specific components/hooks/API calls remain inside their feature, and only generic accessible controls/layouts are shared. Do not create empty folder templates or extra controller/repository layers without a real responsibility.
- Keep `packages/contracts` limited to transport schemas/DTOs and `packages/domain` limited to pure deterministic financial rules. Neither package may import React, Firebase, Express, or browser-only code; backend authorization and persistence remain in `backend/`.
- Use feature-owned tests for behavior, Firebase Emulator tests for backend ownership/persistence, and Playwright for end-to-end flows with synthetic data.

Manage dependencies through the root npm workspace and keep versions pinned in the lockfile. Require Firebase account authentication for saved financial records. Add offline replay only after idempotency, conflict, and account-isolation behavior has been designed and tested. Do not treat user-entered projections as verified account balances.

## Required instructions for AI contributors

Follow [the development workflow](./docs/DEVELOPMENT_WORKFLOW.md) for every roadmap phase: branch from `develop`, isolate one phase per branch, keep frontend/backend/API contracts/docs/tests consistent, run and report the applicable checks, then open a PR to `develop`. Never work directly on `main` or `develop`, bypass CI, or claim unrun checks passed. For private-data changes, prove cross-account API authorization with separate Firebase identities; UI hiding is not authorization.

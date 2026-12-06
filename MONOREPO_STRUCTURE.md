# Spendwise Monorepo Structure

Spendwise has its own independent Git repository. Keep its frontend, backend, and only the genuinely shared packages together; do not combine it with SubTrack or SplitEasy.

This layout documents the current Firebase/Express implementation. The planned Phase 6 migration replaces its provider-specific backend with Supabase/PostgreSQL/RLS and Deno Edge Functions; see [SUPABASE_MIGRATION_PLAN.md](./docs/SUPABASE_MIGRATION_PLAN.md) before changing the layout.

## Repository layout

```text
spendwise/
  frontend/
    src/
      app/                    # Router, providers, session/locale startup
      routes/                 # Thin route modules that compose feature screens
        schemas/              # URL parameter and search validators
      features/               # Product capabilities, grouped by domain
        <feature>/
          schemas/            # Feature-local form/config validators, when needed
      components/
        ui/                   # Reusable accessible primitives
        layout/               # App shells and shared navigation
      hooks/                  # Generic React hooks shared across features
      lib/
        http/                 # Typed fetch adapter
        date.ts               # Shared civil-date presentation formatting
        money.ts              # Shared frontend money input/output adapters
        query/                # QueryClient and app-wide query defaults
      mocks/                  # Client HTTP fixtures/handlers
  backend/
    src/
      index.ts                # Firebase Functions exports
      app.ts                  # Cross-cutting middleware and router mounting
      middleware/             # Authentication, validation/error boundary
      config/
        limits.ts             # Shared server-side account limits
        schemas/              # Runtime environment validators
      features/
        system/
          routes/             # Health and OpenAPI endpoints
          system-routes.ts    # Compose system endpoints
        <feature>/
          routes/             # One module per HTTP method + path endpoint
          schemas/            # Private feature validators only, when needed
          <feature>-routes.ts # Compose and export that feature's routers
          *-<responsibility>.ts # Cohesive helpers shared by feature routes
        transactions/
          transaction-firestore.ts   # Transaction Firestore refs and parsing
          transaction-validation.ts   # Shared transaction validation
          transaction-mapping.ts      # Domain and API transaction mappings
      lib/
        idempotency/
          hash.ts             # Canonical request and key hashing
          run-idempotent.ts   # Idempotent Firestore operation
      infrastructure/         # Firebase Admin initialization and adapters
  packages/
    contracts/
      src/                    # Shared Zod request/response contracts
    domain/
      src/                    # Pure rules shared by preview and backend
  docs/
  scripts/
  package.json                # Root npm workspace
  package-lock.json           # One lockfile for this product
```

## Frontend feature organization

Group UI and client behavior by product capability, such as `auth`, `transactions`, `wallets`, `calendar`, `projections`, and `calculators`. A feature may contain only the folders it actually needs:

```text
features/transactions/
  api/                        # Calls through the shared HTTP adapter
  components/                 # Transaction-specific UI
    transaction-form/
      TransactionForm.tsx
      TransactionForm.test.tsx
  hooks/                      # Query/mutation hooks and feature query keys
  schemas/                    # Feature-only form schemas, when needed
  types/                      # Feature-only UI/view types, when needed
  utils/                      # Feature-only helpers, not cross-feature adapters
  query-keys.ts                # Feature query-key factory, when needed
```

Create only the feature folders a capability actually needs; this is a menu, not a required template. `api/` calls the shared HTTP adapter, `hooks/` owns feature queries/mutations, `schemas/` contains feature-only form/config validation, and `types/` contains feature-only view types. Keep schemas and inferred form values out of React component files. Put route parameter/search validators in `routes/schemas/`. Infer transport DTOs from `packages/contracts/` rather than duplicating them in feature types or local API modules. Put cross-feature frontend parsing/formatting adapters, such as money input conversion and civil-date presentation, in domain-named modules under `frontend/src/lib/` and reuse them instead of reimplementing the same behavior in features. Keep financial rules in `packages/domain/`; feature `utils/` is for behavior unique to that feature.

Routes own URL parsing and page composition; features own their screens, API calls, and interaction state. Feature modules must not import route modules. Put generic, domain-independent controls in `components/ui`; shared app shells belong in `components/layout`. Feature code must use shared UI wrappers consistently; implementations that directly wrap native controls or Radix primitives stay inside `components/ui`.

Keep each React component in its own implementation module; do not declare non-exported function components inside pages or other component files. Put feature-specific components under `features/<feature>/components/` and generic, domain-independent controls under `components/ui/`. Keep tightly related small components as separate files in the closest existing component folder instead of creating nested folders for trivial JSX fragments. Give behavior-bearing components their own kebab-case folder when they have meaningful logic or focused tests, and colocate their tests (for example, `components/transaction-form/TransactionForm.tsx` and `TransactionForm.test.tsx`). Route modules may contain one thin adapter component only when it binds validated route state to a feature screen. Inline trivial markup instead of creating a component for it; do not create test-only trees.

Generic React hooks shared by multiple features belong in `frontend/src/hooks/`, not inside an arbitrary feature. A `useMediaQuery` hook is a useful shared pattern only when JavaScript must make a responsive behavior decision (for example, choosing a dialog versus a mobile sheet). Prefer Tailwind/CSS responsive utilities for visual layout; do not mirror breakpoints in JavaScript without a behavioral need. If implemented, use `window.matchMedia` with `useSyncExternalStore` and clean up its change listener.

Keep non-trivial deterministic feature-data transformations out of page/component modules. Put them in responsibility-named feature modules, export result types when consumers need them, and colocate focused tests. Isolate feature-owned side-effect adapters, such as session-storage persistence, when that clarifies ownership or enables focused tests. Small one-use input normalization and local event handlers may remain beside their owning boundary when tightly coupled; avoid pass-through accessors around typed maps and do not promote feature-specific helpers to global `lib/` for hypothetical reuse. Do not wrap data preparation in a React component; components render UI.

Use a typed `Record<Union, Presentation>` for finite codes or actions that select static UI content, so each union member has a required mapping. Guard arbitrary external string codes with the canonical validator before lookup and provide an explicit fallback. Keep conditionals for simple binary choices and `switch` statements for distinct behavior or calculations, not static lookup tables. Use `satisfies Record<Union, Value>` when defining a typed object map.

Feature forms should use the shared controls in `components/ui/`, including `Checkbox` and `Textarea`; keep raw controls there. A file input may remain native when its browser file-picker behavior and visually hidden accessibility treatment make the generic input wrapper unsuitable.

## Backend feature organization

Keep each HTTP endpoint (one method + path) in its own `features/<feature>/routes/<action>-<resource>.ts` module, including system endpoints such as health and OpenAPI. That module registers exactly one endpoint and owns its HTTP-level parsing and response mapping. `app.ts` installs cross-cutting middleware and mounts routers; each feature's `<feature>-routes.ts` only composes and exports its route routers. Keep helpers shared by multiple routes in responsibility-named feature modules; use `*-common.ts` only when its helpers share one cohesive responsibility, not as a catch-all. Keep a private one-use helper beside its owning operation when extracting it would create an artificial layer. Backend request/response validation uses the canonical schemas from `packages/contracts/`; never copy a public transport schema into `backend/src/features/`. Put genuinely private feature validators in `features/<feature>/schemas/` and runtime environment validation in `config/schemas/`. Keep shared operational limits in `config/limits.ts`, request validation, authenticated request context, and idempotency in their cross-cutting helpers. A feature may add a `repository.ts` when it needs a clear Firestore boundary; do not introduce service/controller layers without a distinct responsibility. Shared authentication middleware and Firebase Admin initialization stay in cross-cutting backend folders. Authorization and persistence remain server-owned.

## Package boundaries

- `packages/contracts` owns all public request and response schemas/DTOs shared across the browser and API, organized by domain file in `src/`. Use Zod 4 and generate OpenAPI from those contracts.
- `packages/domain` owns only pure, deterministic money, date, projection, and recurrence rules needed by both browser previews and the authoritative backend. It must not import React, Firebase, Express, browser globals, or transport schemas.
- The current backend validates requests and responses using `contracts`, maps them to domain inputs, runs authoritative rules from `domain`, then persists through Firebase Admin. Phase 6 replaces that adapter with Supabase/PostgreSQL; do not duplicate schemas or provider-specific logic in shared packages.
- The frontend may use `domain` for immediate previews, but displayed persisted results must come from the API. UI form schemas may refine presentation requirements but must not duplicate transport contracts or financial rules.
- Do not add a package for a single-layer helper, framework wrapper, or speculative future feature. Keep offline/Dexie code out of the initial structure.

## Testing placement

Keep focused frontend component tests beside behavior-bearing components and shared-package unit tests in that package's `tests/` directory. Backend unit and endpoint-focused tests belong under `backend/tests/features/<feature>/`, separate from `backend/src/`. Current multi-route tests use Firebase Emulator Suite; Phase 6 replaces them with local Supabase/PostgreSQL/Auth/RLS/Edge Function tests. Keep end-to-end Playwright flows in the repository-level `tests/e2e/`. Use synthetic records; tests must not use production provider projects.

The `frontend/` and `backend/` directories are implemented. P0 calculators run locally in the frontend without an account or API. The frontend now uses Supabase Auth and its local Edge Function API; the legacy Express/Firebase backend and emulator integration suite remain during Phase 6. Do not remove the remaining Firebase implementation until server parity and replacement tests pass.

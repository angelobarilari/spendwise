# Spendwise Monorepo Structure

Spendwise has its own independent Git repository. Keep its frontend, backend, and only the genuinely shared packages together; do not combine it with SubTrack or SplitEasy.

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
        query/                # QueryClient and app-wide query defaults
      mocks/                  # Client HTTP fixtures/handlers
  backend/
    src/
      index.ts                # Firebase Functions exports
      app.ts                  # Express application and route mounting
      middleware/             # Authentication, validation/error boundary
      config/
        schemas/              # Runtime environment validators
      features/
        <feature>/
          routes/             # One module per HTTP method + path endpoint
          schemas/            # Private feature validators only, when needed
          <feature>-routes.ts # Compose and export that feature's routers
          *-common.ts         # Helpers shared by multiple route modules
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
  utils/                      # Presentation-only helpers, not financial rules
  query-keys.ts                # Feature query-key factory, when needed
```

Create only the feature folders a capability actually needs; this is a menu, not a required template. `api/` calls the shared HTTP adapter, `hooks/` owns feature queries/mutations, `schemas/` contains feature-only form/config validation, and `types/` contains feature-only view types. Keep schemas and inferred form values out of React component files. Put route parameter/search validators in `routes/schemas/`. Infer transport DTOs from `packages/contracts/` rather than duplicating them in feature types or local API modules. Keep financial rules in `packages/domain/`; feature `utils/` is for presentation-only helpers.

Routes own URL parsing and page composition; features own their screens, API calls, and interaction state. Feature modules must not import route modules. Put generic, domain-independent controls in `components/ui`; shared app shells belong in `components/layout`. Feature code must use shared UI wrappers consistently; implementations that directly wrap native controls or Radix primitives stay inside `components/ui`.

Give each behavior-bearing feature component its own kebab-case folder when it has meaningful logic or focused tests, with the component and test together (for example, `components/transaction-form/TransactionForm.tsx` and `TransactionForm.test.tsx`). Small, purely presentational pieces may stay with their parent component. Do not create a folder for every trivial JSX fragment or create a separate test-only tree.

Generic React hooks shared by multiple features belong in `frontend/src/hooks/`, not inside an arbitrary feature. A `useMediaQuery` hook is a useful shared pattern only when JavaScript must make a responsive behavior decision (for example, choosing a dialog versus a mobile sheet). Prefer Tailwind/CSS responsive utilities for visual layout; do not mirror breakpoints in JavaScript without a behavioral need. If implemented, use `window.matchMedia` with `useSyncExternalStore` and clean up its change listener.

## Backend feature organization

Keep each HTTP endpoint (one method + path) in its own `features/<feature>/routes/<action>-<resource>.ts` module. That module registers exactly one endpoint and owns its HTTP-level parsing and response mapping. The feature's `<feature>-routes.ts` only composes and exports those route routers; it must not contain endpoint handlers. Put helpers shared by multiple routes in a feature `*-common.ts` module rather than duplicating them. Backend request/response validation uses the canonical schemas from `packages/contracts/`; never copy a public transport schema into `backend/src/features/`. Put genuinely private feature validators in `features/<feature>/schemas/` and runtime environment validation in `config/schemas/`. Keep request validation, authenticated request context, and idempotency in their existing cross-cutting helpers. A feature may add a `repository.ts` when it needs a clear Firestore boundary; do not introduce service/controller layers without a distinct responsibility. Shared authentication middleware and Firebase Admin initialization stay in cross-cutting backend folders. Authorization and persistence remain server-owned.

## Package boundaries

- `packages/contracts` owns all public request and response schemas/DTOs shared across the browser and API, organized by domain file in `src/`. Use Zod 4 and generate OpenAPI from those contracts.
- `packages/domain` owns only pure, deterministic money, date, projection, and recurrence rules needed by both browser previews and the authoritative backend. It must not import React, Firebase, Express, browser globals, or transport schemas.
- The backend validates requests and responses using `contracts`, maps them to domain inputs, runs authoritative rules from `domain`, then persists through Firebase Admin. Do not duplicate these schemas in backend feature modules.
- The frontend may use `domain` for immediate previews, but displayed persisted results must come from the API. UI form schemas may refine presentation requirements but must not duplicate transport contracts or financial rules.
- Do not add a package for a single-layer helper, framework wrapper, or speculative future feature. Keep offline/Dexie code out of the initial structure.

## Testing placement

Keep focused frontend component tests beside behavior-bearing components and shared-package unit tests in that package's `tests/` directory. Backend unit and endpoint-focused tests belong under `backend/tests/features/<feature>/`, separate from `backend/src/` so test code is never compiled into Firebase Functions. Keep multi-route Firebase Emulator scenarios in the backend test boundary and end-to-end Playwright flows in the repository-level `tests/e2e/`. Use synthetic records; tests must not use production Firebase projects.

The `frontend/` and `backend/` directories are planning placeholders until Phase 2. P0 calculators run locally in the frontend without an account or API. P1 adds Firebase Authentication, the Functions API, and Firestore as the backend-owned source of truth. Keep development and production Firebase projects separate.

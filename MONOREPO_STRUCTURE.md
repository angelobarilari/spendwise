# Spendwise Monorepo Structure

Spendwise has its own independent Git repository. Keep its frontend, backend, and only the genuinely shared packages together; do not combine it with SubTrack or SplitEasy.

## Repository layout

```text
spendwise/
  frontend/
    src/
      app/                    # Router, providers, session/locale startup
      routes/                 # Thin route modules that compose feature screens
      features/               # Product capabilities, grouped by domain
      components/
        ui/                   # Reusable accessible primitives
        layout/               # App shells and shared navigation
      lib/
        http/                 # Typed fetch adapter
        query/                # QueryClient and app-wide query defaults
      mocks/                  # Client HTTP fixtures/handlers
  backend/
    src/
      index.ts                # Firebase Functions exports
      app.ts                  # Express application and route mounting
      middleware/             # Authentication, validation/error boundary
      features/               # API use cases organized by product domain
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
  hooks/                      # Query/mutation hooks and feature query keys
  utils/                      # Presentation-only helpers, not financial rules
```

Routes own URL parsing and page composition; features own their screens, API calls, and interaction state. Feature modules must not import route modules. Put generic, domain-independent controls in `components/ui`; shared app shells belong in `components/layout`. Keep finance-specific cards, dialogs, and forms inside their feature until real reuse justifies promotion.

## Backend feature organization

Keep HTTP handlers and use cases near the backend feature they serve. A feature may add a `repository.ts` when it needs a clear Firestore boundary; simple operations do not need a repository/service/controller layer just to satisfy a template. Shared authentication middleware and Firebase Admin initialization stay in cross-cutting backend folders. Authorization and persistence remain server-owned.

## Package boundaries

- `packages/contracts` owns transport schemas and DTOs shared across the browser and API. Use Zod 4 and generate OpenAPI from those contracts.
- `packages/domain` owns only pure, deterministic money, date, projection, and recurrence rules needed by both browser previews and the authoritative backend. It must not import React, Firebase, Express, browser globals, or transport schemas.
- The backend validates requests using `contracts`, maps them to domain inputs, runs authoritative rules from `domain`, then persists through Firebase Admin.
- The frontend may use `domain` for immediate previews, but displayed persisted results must come from the API. UI form schemas may refine presentation requirements but must not duplicate transport contracts or financial rules.
- Do not add a package for a single-layer helper, framework wrapper, or speculative future feature. Keep offline/Dexie code out of the initial structure.

## Testing placement

Co-locate focused unit/component tests with their feature or package. Keep Firebase Emulator integration tests in the backend test boundary and end-to-end Playwright flows in the repository-level `tests/e2e/`. Use synthetic records; tests must not use production Firebase projects.

The `frontend/` and `backend/` directories are planning placeholders until Phase 2. P0 calculators run locally in the frontend without an account or API. P1 adds Firebase Authentication, the Functions API, and Firestore as the backend-owned source of truth. Keep development and production Firebase projects separate.

# Quality and Automation — Spendwise

## Status and baseline

The root workspace and automated quality gates are in place. The product includes public calculators, authenticated wallet and transaction flows, recurrences, calendar projections, account import/export, and deletion workflows; production use remains subject to the operational gates in the roadmap. Use strict TypeScript/ESM, React/Vite, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared contracts, React Hook Form for complex forms, Lingui, Biome for linting, Prettier for formatting, Vitest, and Testing Library. Biome is used because its TypeScript parser supports the pinned TypeScript 7 release while the available typescript-eslint peer range does not; TypeScript typechecking remains a separate check. The frontend browser journey and Supabase API/RLS tests use local Supabase; legacy Express/Auth/Firestore integration tests still run against Firebase emulators until backend replacement coverage is complete. Any future Dexie/outbox tests are deferred until offline support is approved. MSW is for isolated HTTP-boundary tests, not authorization proof.

## Command contract

The root scripts include `dev`, `build`, `lint`, `format`, `format:check`, `typecheck`, `contracts:generate`, `contracts:check`, `test`, `test:watch`, `test:integration`, `test:db`, `test:e2e`, `check`, and `check:ci`. `check` is verification only and must not modify files; it must fail if generated OpenAPI differs from shared Zod schemas. Active project tests are TypeScript and are typechecked before Node's test runner executes them; frontend component tests use Vitest. `npm ci` must reproduce the lockfile installation. Node.js is pinned in `.nvmrc` and `engines`.

The foundation command set is `lint`, `format:check`, `typecheck`, `test`, and `build`; do not add placeholders that appear to pass while a command is unimplemented.

## Quality gates by phase

1. Phase 2 foundation: clean install, formatting check, Biome lint without warnings, strict typecheck, generated OpenAPI drift check from shared Zod contracts, Lingui extraction/compile/catalog checks, unit tests, and build.
2. Phase 3 domain/API: currency precision, date boundaries, recurrence identity, `PENDING`/`CONFIRMED`/`CANCELED` transitions, derived overdue state, expected/actual amount separation, safe-to-spend, daily-budget invariants, and API authorization.
3. Phase 4 product flows: calculator, add/edit transaction dialogs, due reminders, confirmation outcomes, and authenticated wallet/projection workflows in Testing Library and Playwright with synthetic data; add targeted visual regression for stable key screens at fixed desktop/mobile viewports.
4. Phase 5 controlled validation: use synthetic or participant-controlled data; document comprehension gaps without collecting transaction amounts or implying user research is complete.
5. Phase 6 provider migration: PostgreSQL migrations/constraints, RLS/grants on every exposed table, Supabase Auth/session lifecycle, Edge Function authorization, transaction atomicity, free-tier quota errors, no-cost deletion scheduler, and isolated recovery evidence.
6. Phase 7 release: keyboard/screen-reader review, mobile/desktop behavior, dependency/secrets review, privacy checks, backup/restore, and clear non-advice language.
7. Phase 8 optional post-MVP offline: Dexie cache/outbox, retry, duplicate replay, stale-cache, and conflict resolution.

Tests use deterministic synthetic data and do not call banks, payment providers, or production services. Frontend Auth/API browser flows and new database integration use local Supabase; the remaining legacy P1 API/Auth/Firestore integration uses Firebase Emulator Suite. In-memory repositories do not prove API authorization or database behavior.

## Test rules

- Test observable outputs, financial invariants, date boundaries, and failure behavior.
- Keep unit/domain, MSW HTTP, current Firebase Emulator, planned Supabase local-stack/RLS, and Playwright evidence distinguishable. Keep tests in TypeScript/TSX; use screenshots only for visual regressions, not as proof of business behavior; do not introduce a global coverage threshold without a stable, meaningful scope.
- Cover income dates, past/today/future commitments, expenses already reflected in balance, negative balances, recurrence edits, duplicate occurrences, and rounding.
- Cover due-today versus overdue at local-date boundaries, confirmation with equal/different actual amount, “not yet”, reschedule, cancellation, repeated confirm, stale-version conflicts, and income/expense parity.
- Keep actual transactions distinct from forecasts; never count expected income as available balance unless that rule is explicitly approved.
- Test import, database transaction/index/RLS, and free-quota/project-pause failures without silent empty-success fallbacks or partial data loss.
- Test TanStack Query cache keys and cleanup across logout/account switch, query cancellation, mutation non-retry, and preservation of unsaved form drafts after API failures.
- Every reproducible behavior fix includes a focused regression test.
- Use synthetic wallets, categories, and amounts; no real bank statements or personal transaction histories.

## Formatting and repository configuration

`.editorconfig`, `.gitattributes`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, and the root `biome.json` are checked in as project configuration. Use LF, UTF-8, two spaces, and the shared formatter settings. Biome lints; Prettier formats separately. CI checks formatting without changing files.

## Hooks and CI

Husky runs the root lint and format checks before each local commit. It uses repository-local tools, does not auto-fix files, and fails explicitly. CI runs documentation-link validation, the root `check:ci` suite (including Auth/Firestore/Functions emulators and desktop/mobile Playwright), and the archived Phase 1 compatibility checks. CI is authoritative if hooks are unavailable or bypassed. Do not add lint-staged or commitlint without a demonstrated need.

No coverage percentage, CI result, hook, deployment, or test run is claimed until it is implemented and executed.

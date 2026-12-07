# Development Workflow

## Branch model

- `main` contains reviewed, release-ready work.
- `develop` is the integration branch.
- Every implementation phase in [ROADMAP.md](./ROADMAP.md) gets its own branch, created from the latest `develop`: `phase/<two-digit-number>-<short-slug>` (for example, `phase/03-authenticated-api`).
- For work outside a roadmap phase, use `feature/<slug>` or `fix/<slug>`. Branch synchronization uses `sync/<slug>`; urgent production corrections use `hotfix/<slug>` from `main`.
- Do not combine unrelated phases in one branch or pull request.

## Required flow

1. Check the worktree and current branches; preserve any existing user changes.
2. Update the local `develop` branch, then create the phase branch from it.
3. Implement the phase with its frontend, backend, contracts, documentation, and tests kept consistent.
4. Run the checks available in the repository. Once the application is bootstrapped, `npm run check` is the required aggregate check. API/data changes require local Supabase/PostgreSQL/Auth/RLS/Edge Function tests; the legacy Firebase Emulator integration suite has been replaced.
5. Push the phase branch and open a pull request into `develop`. The project CI must pass before merge.
6. Promote completed, release-ready work by opening a separate `develop` → `main` pull request. CI must pass again; never promote an unverified feature branch directly to `main`.
7. For a hotfix, open a CI-checked pull request to `main`.
8. After a promotion or hotfix, if `main` is ahead of `develop`, create a `sync/main-to-develop` branch from `develop`, merge `main` into it, and open a CI-checked pull request into `develop`. This keeps strict branch-freshness checks satisfiable without pushing directly to a protected branch.

Never commit or push directly to `main` or `develop`, bypass required checks, force-push protected branches, or merge a phase that has not met its roadmap exit gate. Use the repository's configured merge strategy and keep pull requests focused on one phase.

## Pull request quality and security gate

- Summarize the roadmap phase, behavior changes, and any API/data-contract changes.
- Update shared Zod schemas in `packages/contracts/` and generated OpenAPI together; validate both request and response boundaries at runtime and include a focused contract test.
- Keep code in its owning feature/package: routes compose, features own UI/query/API behavior, shared UI remains domain-independent, and `packages/domain/` contains only pure rules. Explain any new shared abstraction or layer in the PR rather than adding it by convention.
- For account-owned data, test with at least two Supabase Auth users. Verify cross-account ID substitution is denied by the API, not merely hidden by the UI.
- Test expired/revoked sessions, logout/account switching, and stale asynchronous responses whenever authentication or private client state changes.
- Include focused unit, API/database integration, and UI tests appropriate to the change; use synthetic data.
- Confirm errors are explicit, logs contain no tokens or financial payloads, and new dependencies/secrets follow [SECURITY.md](./SECURITY.md).
- Record checks and known limitations in the pull request. A green documentation-only check is not evidence that application code is tested.

## CI status

CI currently runs the dependency-free Markdown link check plus the consolidated root-workspace gate when `package-lock.json` exists. The application job installs with Node 22, audits production dependencies for high-severity advisories, installs Playwright Chromium, then runs `npm run check:ci`: Biome lint, Prettier verification, generated OpenAPI drift, type checks, unit/component tests, builds, and desktop/mobile Playwright tests against local Supabase. A separate job starts the local Supabase stack, resets and lints migrations, runs pgTAP schema/RLS tests, checks generated database-type drift, type-checks the Deno Edge Functions, and runs synthetic Auth/API isolation checks. The Firebase Emulator API integration suite has been replaced by Supabase coverage in that job. Dependabot checks npm workspaces and GitHub Actions weekly; GitHub secret scanning and push protection are enabled for this repository. The Phase 1 spike source and its independent manifests/lockfile have been removed; only historical results remain in documentation. CI is authoritative if local Git hooks are unavailable or bypassed.

## Local foundation setup

Keep optional native packages for every supported platform in `package-lock.json`. A lockfile rebuilt from an existing Windows `node_modules` tree can omit Linux binaries even when their parent package lists them. On 2026-12-07 this broke both Supabase CLI startup and Biome in CI. Preserve platform entries when updating dependencies, and verify a clean Linux `npm ci` plus the affected CLI commands before submitting a lockfile repair. Do not work around missing binaries by skipping optional dependencies or CI checks.

`npm run supabase:start` first builds the shared domain and contracts packages through its npm lifecycle hook. The CLI resolves the Edge Function import map during startup, so those generated files must exist even before serving functions. On a fresh checkout, prefer the npm command; calling the Supabase binary directly requires building both shared packages first.

The application uses Node.js 22, `npm ci`, the Vite app, and a local Supabase stack for frontend Auth/API flows. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the ignored root `.env`; keep the service-role key server-only. Run `npm run supabase:start`, `npm run supabase:serve:api`, and `npm run dev` in separate terminals. `npm run test:e2e` starts the local Supabase stack and API function before desktop/mobile Playwright tests. The CI Supabase database job runs synthetic API/Auth/REST integration coverage and RLS checks. Supabase local commands require Docker Desktop or another supported container runtime. See [SUPABASE_MIGRATION_PLAN.md](./SUPABASE_MIGRATION_PLAN.md).

Supabase Auth email confirmation is enabled locally. The browser integration tests create already-confirmed synthetic users through the local Auth admin API; manual sign-up verification emails are available in the local Mailpit service. No real account or hosted Auth provider is used.

Integration tests create synthetic users and records through the local Supabase stack. Keep credentials in ignored `.env` files; `.env.example` contains placeholders only. Run `npm run check` for routine local verification and `npm run check:ci` for browser E2E gates. Generate shared API documentation with `npm run contracts:generate`; `npm run contracts:check` fails when the checked-in OpenAPI artifact drifts.

The frontend reads the Supabase URL and anon/publishable key from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; the API base defaults to the Supabase project URL plus `/functions/v1/api`, or can be set with `VITE_API_BASE_URL`. Never put the service-role key in a `VITE_` variable. Cloudflare Pages Free is selected for static frontend hosting; use repository root `.`, `npm ci`, `npm run build`, and `frontend/dist`, with `NODE_VERSION=22`. Configure production and preview build variables deliberately, and allow only the approved Pages origin through Supabase `CORS_ALLOWED_ORIGINS` and Auth redirect settings. Supabase Edge Functions are the backend; do not use Pages Functions. Hosted configuration and deployment remain gated on Phase 6 operations approval.

Supabase CLI local development requires a compatible container runtime. The schema/RLS CI job uses the GitHub-hosted Linux container runtime; local Windows development requires Docker Desktop or compatible Podman. Do not ask contributors to link production credentials for local tests.

## Instructions for AI contributors

AI implementation work must follow this workflow for every roadmap phase: branch from `develop`, keep the phase isolated, update related frontend/API contracts and docs, run and report the applicable checks, and submit a pull request to `develop`. AI must not work directly on protected branches, skip authorization tests for private-data changes, claim unrun checks passed, or silently bypass a failed check.

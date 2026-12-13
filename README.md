# Spendwise — Niche Finance Manager

Spendwise is an online-first niche finance manager. The React/Vite frontend uses Supabase Auth and a Deno Edge Function API backed by PostgreSQL. The local implementation includes authenticated wallet and transaction workflows, recurrences, account import/export, and deletion. The API also enforces persistent per-account rate limits and bounded JSON request bodies. Cloudflare Pages Free is selected for the static frontend; Supabase Free provides the database, Auth, REST API, and Edge Functions. No hosted resources have been provisioned and production use remains blocked on the release gates.

- [Project guide](./docs/AI-PROJECT-GUIDE.md) — stack, conventions, and implementation entry point.
- [Monorepo structure](./docs/MONOREPO_STRUCTURE.md) — frontend, Supabase functions, and shared packages.
- [Product brief](./docs/PROJECT_BRIEF.md)
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md)
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Tech stack](./docs/TECH_STACK.md) · [Architecture](./docs/ARCHITECTURE.md) · [Decisions](./docs/DECISIONS.md)
- [Roadmap](./docs/ROADMAP.md) · [Security](./docs/SECURITY.md) · [Research](./docs/RESEARCH.md)
- [Release operations runbook](./docs/RELEASE_OPERATIONS_RUNBOOK.md)
- [Supabase migration plan](./docs/SUPABASE_MIGRATION_PLAN.md) — local implementation, security model, free-tier constraints, and remaining gates.
- [Quality](./docs/QUALITY.md) · [Test scenarios](./docs/TEST_SCENARIOS.md) · [Conventions](./docs/PROJECT_CONVENTIONS.md)
- [Frontend](./docs/FRONTEND.md) · [Data model](./docs/DATA_MODEL.md) · [API/persistence contract](./docs/API_CONTRACTS.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) · [Localization](./docs/LOCALIZATION.md) · [Mocking](./docs/MOCKING.md) · [Performance](./docs/PERFORMANCE.md)
- [Documentation index](./docs/README.md)

Spendwise focuses on safe-to-spend money until the next payment without treating expected income as available cash. Store amounts as currency-specific integer minor units. SubTrack and SplitEasy remain separate repositories.

## Local development

Use Node.js 22 and Docker Desktop or another supported container runtime for the local Supabase stack. No hosted project is needed for local development.

```sh
npm ci
npm run supabase:start
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the ignored root `.env` using the local API URL and **anon** key from `npx supabase status -o json`. Keep the service-role key out of all `VITE_` variables. Start the API and frontend in separate terminals:

```sh
npm run supabase:serve:api
```

```sh
npm run dev
```

The frontend is served at `http://127.0.0.1:5173` and calls the local Supabase Edge Function. Run `npm run test:e2e` for desktop/mobile browser journeys; the script starts the local stack and API function automatically. Run `npm run supabase:test:api` for synthetic-user API/Auth/RLS integration checks, `npm run supabase:test` for database/RLS tests, and `npm run check:ci` for the full local project check.

Run `npm run supabase:test:recovery` for an isolated encrypted synthetic restore and deletion-replay drill. It requires Docker CLI on PATH and writes ignored `reports/supabase-recovery.json`; it does not configure operational backups or certify hosted recovery. Deno checks can run in the pinned Docker image used by CI without a global Deno installation.

## Hosting and release gates

Cloudflare Pages Free serves static frontend assets only. Supabase Free hosts PostgreSQL, Auth, the generated REST API, and Deno Edge Functions; no separate backend server or Pages Functions are needed. Free-tier quotas, inactivity pauses, external email/Google OAuth, a no-cost deletion scheduler, backup/restore and tombstone replay, region/privacy review, and a staging validation remain open. Do not enable billing, deploy, or store real financial data until the documented gates pass.

The owner confirmed there are no Firebase users or production records. Legacy Firebase/Express and provisional Vercel code/configuration have been removed from this repository; no external project or data was deleted.

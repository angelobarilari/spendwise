# Spendwise — Niche Finance Manager

Spendwise is an online-first niche finance manager. The frontend now uses Supabase Auth and its Edge Function API locally, including authenticated wallet and transaction workflows, recurrences, account import/export, and deletion. The legacy Express/Firebase backend and its emulator tests remain during the cutover. The local Supabase schema passes lint and all 11 pgTAP RLS assertions; generated database types are checked for drift. The SPA host is undecided, and no cloud provisioning, deployment, or real-user financial data is approved.

- [Project guide](./AI-PROJECT-GUIDE.md) — stack, conventions, and implementation entry point.
- [Monorepo structure](./MONOREPO_STRUCTURE.md) — this product's independent frontend/backend repository layout.
- [Product brief](./PROJECT_BRIEF.md) — proposal and candidate rules.
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md) — proposal and candidate rules.
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Tech stack](./docs/TECH_STACK.md) · [Architecture](./docs/ARCHITECTURE.md) · [Decisions](./docs/DECISIONS.md)
- [Roadmap](./docs/ROADMAP.md) · [Security](./docs/SECURITY.md) · [Research](./docs/RESEARCH.md)
- [Release operations runbook](./docs/RELEASE_OPERATIONS_RUNBOOK.md)
- [Supabase migration plan](./docs/SUPABASE_MIGRATION_PLAN.md) — implementation status, affected code, security/data design, free-tier constraints, and exit gates.
- [Quality](./docs/QUALITY.md) · [Test scenarios](./docs/TEST_SCENARIOS.md) · [Conventions](./docs/PROJECT_CONVENTIONS.md)
- [Frontend](./docs/FRONTEND.md) · [Data model](./docs/DATA_MODEL.md) · [API/persistence contract](./docs/API_CONTRACTS.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) · [Localization](./docs/LOCALIZATION.md) · [Mocking](./docs/MOCKING.md) · [Performance](./docs/PERFORMANCE.md)
- [Documentation index](./docs/README.md)

Proposed focus: safe-to-spend money until the next payment, without treating expected income as available cash. Store amounts as currency-specific integer minor units. Spendwise has its own monorepo; SubTrack and SplitEasy remain separate repositories.

## Local development

Use Node.js 22 and Docker Desktop or another supported container runtime for Supabase. No hosted Firebase or Supabase project is needed for local frontend work.

```sh
npm ci
npm run supabase:start
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the ignored root `.env` using the local API URL and **anon** key from `npx supabase status -o json`. Keep the service-role key out of all `VITE_` variables. Then start the API and frontend in separate terminals:

```sh
npm run supabase:serve:api
```

```sh
npm run dev
```

The frontend is served at `http://127.0.0.1:5173` and calls the local Supabase Edge Function. Run `npm run test:e2e` for the desktop/mobile browser journey; it starts the local stack and API function automatically. `npm run emulators` and `npm run test:api` still serve the legacy Express/Firebase integration tests only; they use the safe `demo-spendwise` emulator ID.

Legacy Firebase seed data is synthetic and may only be written while the Firestore emulator is running:

```sh
npm run seed --workspace=@spendwise/backend
```

Run `npm run check` for local static/type/test/build verification and `npm run check:ci` for the complete backend emulator and Supabase desktop/mobile browser checks. See the [development workflow](./docs/DEVELOPMENT_WORKFLOW.md) and [backend README](./backend/README.md).

## Planned Supabase migration

The target is Supabase Free for PostgreSQL, Supabase Auth, the generated REST API, and custom Edge Functions; the frontend will use a separately selected free static host. Supabase Free has quotas and can pause inactive projects. Its Free plan does not include managed daily backups, so a no-cost backup/restore drill remains a hard gate before any real financial data. See [the migration plan](./docs/SUPABASE_MIGRATION_PLAN.md). The legacy Firebase backend and provisional Vercel files remain until equivalent Supabase behavior and tests pass; do not deploy the provisional Vercel/Firebase setup.

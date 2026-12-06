# Spendwise Backend

The root `@spendwise/backend` workspace currently exports an Express 5 API backed by Firebase Auth/Firestore and local Firebase emulators. The Vercel/Firebase hosting attempt is superseded and must not be deployed. Phase 6 plans to replace the backend runtime/persistence with Supabase Auth, PostgreSQL, and Deno Edge Functions; see the [migration plan](../docs/SUPABASE_MIGRATION_PLAN.md). It currently exposes `/api/v1/health`, the generated `/api/v1/openapi.json`, and authenticated account export/import routes.

Current account routes verify Firebase ID tokens and derive the owner UID from the verified token. Export is bounded to 400 transactions. Import requires `confirmImport: true`, fully validates the payload before writing, and only accepts accounts with no existing wallet or transactions. Wallet, transactions, and a metadata-only audit entry are created in one Firestore transaction; a rejected import leaves existing data unchanged. Phase 6 must preserve these semantics with PostgreSQL transactions and RLS.

All current local backend work uses the Firebase Emulator Suite with project ID `demo-spendwise`. Firestore rules deny direct client access. Admin SDK seed data is synthetic and guarded so it cannot target a non-demo project. Phase 6 will replace this with the local Supabase stack and reviewed RLS policies; no production deployment has been run.

Build shared packages and backend code from the repository root with `npm run build`. Start emulators with `npm run emulators`; run the emulator integration checks with `npm run test:api`. See the [API contracts](../docs/API_CONTRACTS.md), [security rules](../docs/SECURITY.md), and [monorepo structure](../MONOREPO_STRUCTURE.md).

# Spendwise Backend

The root `@spendwise/backend` workspace exports a Firebase Functions v2 HTTP function backed by Express 5. It exposes `/api/v1/health`, the generated `/api/v1/openapi.json`, and authenticated account export/import routes.

Account routes verify Firebase ID tokens and derive the owner UID from the verified token. Export is bounded to 400 transactions. Import requires `confirmImport: true`, fully validates the payload before writing, and only accepts accounts with no existing wallet or transactions. Wallet, transactions, and a metadata-only audit entry are created in one Firestore transaction; a rejected import leaves existing data unchanged.

All local work uses the Firebase Emulator Suite with project ID `demo-spendwise`. Firestore rules deny direct client access. Admin SDK seed data is synthetic and guarded so it cannot target a non-demo project. No live Firebase project, credentials, or deployment targets are configured.

Build shared packages and backend code from the repository root with `npm run build`. Start emulators with `npm run emulators`; run the emulator integration checks with `npm run test:api`. See the [API contracts](../docs/API_CONTRACTS.md), [security rules](../docs/SECURITY.md), and [monorepo structure](../MONOREPO_STRUCTURE.md).

# Spendwise — Niche Finance Manager

Spendwise is an online-first niche finance manager. The current implementation includes public financial calculators, authenticated wallet and transaction workflows, recurrence and calendar views, account data import/export, and account deletion. Local development and automated checks use Firebase emulators; production deployment and real-user data remain blocked on the operational and recovery gates in the roadmap.

- [Project guide](./AI-PROJECT-GUIDE.md) — stack, conventions, and implementation entry point.
- [Monorepo structure](./MONOREPO_STRUCTURE.md) — this product's independent frontend/backend repository layout.
- [Product brief](./PROJECT_BRIEF.md) — proposal and candidate rules.
- [Development workflow](./docs/DEVELOPMENT_WORKFLOW.md) — proposal and candidate rules.
- [Implementation guide](./docs/IMPLEMENTATION_GUIDE.md)
- [Tech stack](./docs/TECH_STACK.md) · [Architecture](./docs/ARCHITECTURE.md) · [Decisions](./docs/DECISIONS.md)
- [Roadmap](./docs/ROADMAP.md) · [Security](./docs/SECURITY.md) · [Research](./docs/RESEARCH.md)
- [Quality](./docs/QUALITY.md) · [Test scenarios](./docs/TEST_SCENARIOS.md) · [Conventions](./docs/PROJECT_CONVENTIONS.md)
- [Frontend](./docs/FRONTEND.md) · [Data model](./docs/DATA_MODEL.md) · [API/persistence contract](./docs/API_CONTRACTS.md)
- [Screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) · [Localization](./docs/LOCALIZATION.md) · [Mocking](./docs/MOCKING.md) · [Performance](./docs/PERFORMANCE.md)
- [Documentation index](./docs/README.md)

Proposed focus: safe-to-spend money until the next payment, without treating expected income as available cash. Store amounts as currency-specific integer minor units. Spendwise has its own monorepo; SubTrack and SplitEasy remain separate repositories.

## Local development

Use Node.js 22 and Java 21 or later. No Firebase project is needed for local work.

```sh
npm ci
npm run build
npm run emulators
```

In another terminal:

```sh
npm run dev
```

The frontend is served at `http://127.0.0.1:5173` and proxies `/api` requests to the local Functions Emulator. The configured Firebase project ID is `demo-spendwise`; emulator traffic cannot reach production Firebase services. Seed data is synthetic and may only be written while the Firestore emulator is running:

```sh
npm run seed --workspace=@spendwise/backend
```

Run `npm run check` for local static/type/test/build verification and `npm run check:ci` for the full emulator and desktop/mobile browser checks. See the [development workflow](./docs/DEVELOPMENT_WORKFLOW.md) and [backend README](./backend/README.md).

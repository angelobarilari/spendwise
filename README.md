# Spendwise — Niche Finance Manager

Status: technical planning only; the application, remote services, and accounts have not been initialized.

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

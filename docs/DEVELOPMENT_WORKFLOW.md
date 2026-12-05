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
4. Run the checks available in the repository. Once the application is bootstrapped, `npm run check` is the required aggregate check; include Firebase Emulator Suite authorization tests for API/data changes.
5. Push the phase branch and open a pull request into `develop`. The project CI must pass before merge.
6. Promote completed, release-ready work by opening a separate `develop` → `main` pull request. CI must pass again; never promote an unverified feature branch directly to `main`.
7. For a hotfix, open a CI-checked pull request to `main`.
8. After a promotion or hotfix, if `main` is ahead of `develop`, create a `sync/main-to-develop` branch from `develop`, merge `main` into it, and open a CI-checked pull request into `develop`. This keeps strict branch-freshness checks satisfiable without pushing directly to a protected branch.

Never commit or push directly to `main` or `develop`, bypass required checks, force-push protected branches, or merge a phase that has not met its roadmap exit gate. Use the repository's configured merge strategy and keep pull requests focused on one phase.

## Pull request quality and security gate

- Summarize the roadmap phase, behavior changes, and any API/data-contract changes.
- Update shared Zod schemas in `packages/contracts/` and generated OpenAPI together; validate both request and response boundaries at runtime and include a focused contract test.
- Keep code in its owning feature/package: routes compose, features own UI/query/API behavior, shared UI remains domain-independent, and `packages/domain/` contains only pure rules. Explain any new shared abstraction or layer in the PR rather than adding it by convention.
- For account-owned data, test with at least two Firebase identities. Verify cross-account ID substitution is denied by the API, not merely hidden by the UI.
- Test expired/revoked sessions, logout/account switching, and stale asynchronous responses whenever authentication or private client state changes.
- Include focused unit, API, emulator, and UI tests appropriate to the change; use synthetic data.
- Confirm errors are explicit, logs contain no tokens or financial payloads, and new dependencies/secrets follow [SECURITY.md](./SECURITY.md).
- Record checks and known limitations in the pull request. A green documentation-only check is not evidence that application code is tested.

## CI status

CI runs the dependency-free Markdown link check plus the consolidated root-workspace gate when `package-lock.json` exists. The root job installs with Node 22, sets up Java 21 and Playwright Chromium, then runs `npm run check:ci`: Biome lint, Prettier verification, generated OpenAPI drift, type checks, unit/component tests, Firebase Emulator tests, builds, and desktop/mobile Playwright tests. The archived Phase 1 spike retains its independent manifests and lockfile as compatibility evidence. CI is authoritative if local Git hooks are unavailable or bypassed.

## Local foundation setup

From a clean clone, use Node.js 22 and Java 21 or later, then run `npm ci` at the repository root. Build shared workspaces with `npm run build`; start the Firebase Auth, Firestore, and Functions emulators with `npm run emulators` and the Vite app separately with `npm run dev`. `npm run test:e2e` builds the Functions bundle and starts its own Auth, Firestore, Functions, and Pub/Sub emulators before launching Playwright. The only configured Firebase project is the safe `demo-spendwise` emulator ID; never replace it with production credentials for local tests. The frontend Vite server proxies `/api` calls to the Functions emulator.

Email verification is skipped when the frontend is connected to the Auth Emulator, so local accounts can sign in immediately. Real Firebase accounts still require email verification.

Synthetic demo data can only be seeded when `FIRESTORE_EMULATOR_HOST` is set and `GCLOUD_PROJECT` starts with `demo-`. Keep credentials in ignored `.env` files; `.env.example` contains placeholders only. Run `npm run check` for routine local verification and `npm run check:ci` for the emulator and browser E2E gates. Generate shared API documentation with `npm run contracts:generate`; `npm run contracts:check` fails when the checked-in OpenAPI artifact drifts.

## Instructions for AI contributors

AI implementation work must follow this workflow for every roadmap phase: branch from `develop`, keep the phase isolated, update related frontend/backend contracts and docs, run and report the applicable checks, and submit a pull request to `develop`. AI must not work directly on protected branches, skip authorization tests for private-data changes, claim unrun checks passed, or silently bypass a failed check.

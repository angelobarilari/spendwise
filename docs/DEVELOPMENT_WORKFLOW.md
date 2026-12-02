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

CI runs the dependency-free Markdown link check and a Phase 1 job that uses Node 22 and Java 21, installs the separate `packages/domain/` and `spikes/phase-01/` lockfiles with `npm ci`, then runs the spike's full `npm run check`. The separate root application job remains explicitly gated on the root npm lockfile, which is not yet part of the repository. The Phase 1 check includes Biome lint, Prettier format verification, type checks, tests, emulator authorization tests, Lingui compilation, and build. Phase 2 must consolidate these checks into the bootstrapped root workspace; release phases add end-to-end and security checks.

## Instructions for AI contributors

AI implementation work must follow this workflow for every roadmap phase: branch from `develop`, keep the phase isolated, update related frontend/backend contracts and docs, run and report the applicable checks, and submit a pull request to `develop`. AI must not work directly on protected branches, skip authorization tests for private-data changes, claim unrun checks passed, or silently bypass a failed check.

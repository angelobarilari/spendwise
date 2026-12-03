# Technology Decisions — Spendwise

## Status and comparison basis

These choices come from comparing the actual dependency manifest, implementation patterns, architecture, and quality docs in Jungle Gaming with Spendwise's product and security needs. Jungle Gaming is a useful reference, not a requirement to copy every dependency. Phase 1 spikes informed the date, money, API, and UI decisions; the selected application dependencies are consolidated in the root workspace and lockfile.

Jungle Gaming demonstrates TanStack Router with URL search validation, TanStack Query for remote state, Zod schemas, React Hook Form, Axios, Socket.IO/MSW integration, shadcn/ui with Tailwind CSS 4, Vitest, Playwright, and Lighthouse. Spendwise uses Vitest, Testing Library, MSW, Playwright, Firebase Emulator Suite, Biome, Prettier, and Lighthouse. Biome is used for linting because the pinned TypeScript 7 release is outside the available typescript-eslint peer range; TypeScript typechecking remains a separate gate.

The inspected source also uses capability folders such as `features/auth/` with only the needed `api/`, `components/`, `hooks/`, `schemas/`, `types/`, and `utils/`; thin TanStack route modules compose those features; generic UI primitives and layout/media components are separated; and larger flows are split into typed subcomponents and focused controllers rather than one oversized page. Spendwise adopts the useful ownership patterns without requiring empty folders, while backend code receives its own server-side boundaries instead of copying the frontend tree.

## Adopt for Spendwise

| Technology/pattern | Decision and Spendwise use | Guardrails |
| --- | --- | --- |
| TanStack Router | Use for the SPA route tree, typed route parameters, validated search state, and lazy route loading where useful. | URL state may contain only non-sensitive filters, sorting, and page numbers. Never put balances, transaction amounts/dates, notes, category/merchant details, account/transaction IDs, or tokens in URLs. Route guards are UX, not authorization. |
| TanStack Query | Use for remote API state, caching, mutation lifecycle, cancellation, invalidation, and refetch after reconnect/foreground. | Firestore/API remains authoritative. Include verified UID and query inputs in private cache keys; clear/cancel private queries on logout/account switch. Do not retry mutations automatically; use server idempotency keys. |
| Zod 4 shared contracts | Use as the single runtime schema library for frontend/backend request and response contracts, form validation, and inferred TypeScript types. Put shared schemas in `packages/contracts/`. | Validate at both API boundaries; client validation never authorizes or replaces server validation. Do not keep duplicate TypeBox schemas. Firebase Functions/Node compatibility is covered by the implemented workspace and emulator checks. |
| `@js-temporal/polyfill` 0.5.1 | Use Temporal for civil-date validation/arithmetic, account-timezone date derivation, and calendar recurrence. | Use `PlainDate`/`PlainYearMonth` rather than hand-written Gregorian/month-length calculations or millisecond arithmetic. Temporal supplies calendar primitives, not Spendwise's recurrence policy; preserve acceptance tests for anchors, clamping, timezone boundaries, and future-only edits. |
| Native `Intl` for currency/date display | Use `Intl.NumberFormat` and `Intl.DateTimeFormat`; format integer minor units through an exact decimal string and derive currency fraction digits from `Intl` metadata. | Do not convert money to floating point for display or persist localized strings. The four approved currencies require no FX or complex money arithmetic, so Dinero.js is not justified yet. Reassess if currencies, conversion, allocation, or rounding requirements expand. |
| OpenAPI | Generate the REST contract from shared schemas with `@asteasolutions/zod-to-openapi`. | Keep the generated artifact checked in and enforce CI drift detection; document errors, auth, idempotency, and version requirements. |
| React Hook Form + Zod resolver | Use for substantial forms: onboarding/opening balance, Add/Edit transaction, recurrence, account settings, import preview, and deletion confirmation where form state is needed. | Keep calculations in pure domain modules. Use local component state for trivial controls; do not duplicate API/domain state in a form library. |
| shadcn/ui with Radix UI primitives | Use selected accessible primitives for dialogs, mobile sheets, popovers, selects, tabs, and tooltips, customized to Spendwise design tokens. | Treat shadcn as copied/adapted components, not a fixed visual system. Review focus management, keyboard support, labels, contrast, and mobile behavior. Avoid pulling components that the product does not use. |
| Tailwind CSS 4 + Vite plugin | Use Tailwind CSS 4 with its official Vite plugin. | Keep design tokens and global styles centralized. Avoid mixing a second styling framework. |
| Lucide React | Use one icon family for consistent, lightweight interface icons. | Provide accessible labels for icon-only controls; icons never carry status meaning by color alone. |
| Feature-oriented organization | Group frontend code by capability. A feature may own `api/`, `components/`, `hooks/`, `schemas/`, `types/`, `utils/`, and query-key definitions as needed; keep route modules thin and generic UI/layout primitives separate. | Create only folders with actual responsibilities. Feature schemas are local form validation; shared transport schemas/DTOs belong in `packages/contracts/`, financial rules in `packages/domain/`, and feature types must not duplicate either. Backend features use server-specific boundaries. |
| Component ownership and test placement | Give behavior-bearing feature components their own kebab-case folder with the implementation and focused test colocated. Put generic, domain-independent accessible controls/wrappers in `components/ui/` and use them consistently from features. | Small presentational fragments can stay with their parent. Keep native controls/direct Radix composition inside shared UI wrappers; do not create test-only trees or promote finance-specific UI to shared components without real reuse. |
| Generic responsive hooks | Put cross-feature React hooks in `frontend/src/hooks/`. Adopt a shared `useMediaQuery` only when JavaScript behavior must vary by viewport, such as choosing a dialog versus mobile sheet. | Prefer Tailwind/CSS for responsive presentation. If needed, use `window.matchMedia` with `useSyncExternalStore`, remove listeners on unsubscribe, and test change notifications. Do not maintain duplicate JS breakpoints without a behavioral need. |
| Explicit package/module ownership | Keep transport contracts and pure financial rules in separate shared packages; keep authentication, API, and persistence adapters on their owning side of the frontend/backend boundary. | `packages/contracts` has Zod DTOs/OpenAPI and no platform dependencies. `packages/domain` contains only pure deterministic rules and no React/Firebase/Express/browser dependencies. Backend remains authoritative for auth and stored data. |
| Test placement by boundary | Co-locate focused unit/component tests with a feature or shared package; keep emulator integration and browser E2E tests at their respective boundaries. | Use synthetic financial fixtures. MSW coverage does not replace Firebase Emulator authorization tests. |
| Lint and formatting | Use Biome for JavaScript/TypeScript linting and Prettier for formatting; run both locally and in CI. | Biome supports the pinned TypeScript 7 release while the available typescript-eslint peer range does not; type correctness remains enforced by TypeScript checks. |
| Existing quality stack | Retain Vitest, Testing Library, MSW, Firebase Emulator Suite, Playwright, Prettier, and Lighthouse. | MSW proves client HTTP behavior, not Firebase authorization. Use emulator tests for auth/ownership/Firestore; use Playwright for observable full flows. Lighthouse remains a measured audit, not a substitute for accessibility review. |
| Layered test evidence | Keep unit/domain, HTTP/MSW, Firebase Emulator, and Playwright browser evidence separate; add targeted visual regression for stable key screens. | Prioritize exact financial invariants and recovery behaviors. A combined coverage percentage or screenshot alone does not prove correctness; no arbitrary global coverage threshold is set by default. |

## Explicitly not adopting from Jungle Gaming

| Technology | Spendwise decision | Reason |
| --- | --- | --- |
| Axios | Keep the centralized native `fetch` adapter. | A small REST API needs bearer-token injection, `AbortSignal`, typed errors, and explicit status parsing; native `fetch` already supports these without another transport dependency. TanStack Query can consume the adapter directly. |
| Socket.IO | Do not add a persistent realtime connection to P1. | Spendwise has no agreed multi-user live feed or cross-user collaboration. Refetch/invalidate TanStack Query after writes, on reconnect, and when the app returns to the foreground. Revisit only if a concrete realtime product requirement justifies connection/auth/cost complexity. |
| Socket.IO/MSW binding | Do not add the Jungle Gaming event-mocking bridge. | There is no P1 socket transport to simulate. Model REST and failure scenarios with MSW and verify real authorization/data behavior with Firebase emulators. |
| Global client store such as Zustand | Do not add one by default. | TanStack Query owns remote state; React/component state is sufficient for local dialogs and drafts. Add another store only for demonstrated cross-route client state not already handled by Router or Query. |
| Sharp responsive-image pipeline | Defer. | P1 is a finance dashboard with no image-heavy catalog. Add image processing only if selected assets or user-uploaded media create a measured need. |
| Custom SSR/prerender system | Do not add it in Phase 1; keep the static Vite application shell and render product views at runtime. | The prototype has no public SEO content or measurable prerender benefit. Reassess only if public landing/help/calculator pages need SEO or a measured performance gain; authenticated routes and financial inputs/results must never enter static/shared HTML caches. |
| Dinero.js | Do not add to the current domain package. | Spendwise stores safe integer minor units, has four supported currencies, no FX, and simple deterministic arithmetic. `Intl` already supplies formatting and currency precision. Revisit only when richer currency operations justify a money abstraction. |

## Shared contracts and frontend conventions

- Keep the required monorepo areas `frontend/` and `backend/`, and add `packages/contracts/` for schemas/types shared by both. Keep `docs/` at the repository root.
- Add `packages/domain/` for the genuinely shared, pure financial calculations used for local previews and repeated authoritatively by the backend; do not put Firebase, React, HTTP, or UI concerns there.
- The contracts package owns Zod request/response schemas and shared domain-safe DTOs. Infer TypeScript types from schemas; do not hand-maintain parallel request interfaces.
- Generate OpenAPI from the shared schemas and verify the generated artifact in CI. Use runtime schemas to validate server inputs/outputs and parse API responses in the frontend.
- TanStack Router owns navigation and only URL-safe search parameters; TanStack Query owns asynchronous server state. Never serialize private financial filters/values into routes. Neither replaces server-side ownership checks or Firestore transactions.
- React Hook Form handles complex forms with Zod resolver. API/domain errors map to named fields or explicit form-level recovery without dropping the user's draft.
- Query keys for private data include the authenticated UID; authentication changes cancel in-flight work and clear the prior account's cached data before rendering the next account.
- Native `fetch` remains behind one typed adapter that adds the current Firebase ID token, supports cancellation, parses the stable error envelope, and never returns success-shaped fallbacks.

## Phase 1 compatibility spikes (historical record)

This checklist records the original compatibility-spike scope. Its unchecked items were not part of those spikes; current project status and remaining release work are tracked in [ROADMAP.md](./ROADMAP.md).

- [x] Compare Temporal, native `Intl`, and Dinero.js for civil dates, recurrence, currency precision, and exact display; use Temporal plus `Intl` without adding a money library.
- [x] Replace manual civil-date/month-length calculations in the domain spike with Temporal and verify recurrence anchors, leap years, saved-timezone boundaries, and exact minor-unit formatting.
- [x] Prove Zod 4 schemas can be shared by Vite and the Firebase Functions runtime without pulling browser-only code into the backend.
- [x] Generate OpenAPI from a representative Zod contract and verify its output in the Firebase integration spike.
- [x] Prototype TanStack Router search validation, UID-scoped query-cache cleanup, and protection from late responses; emulator tests also verify revoked tokens.
- [ ] Add browser-level login/logout and account-switch integration once the authenticated application flow exists.
- [x] Prototype React Hook Form + Zod resolver on transaction create/edit and confirmation validation; conflicts preserve field drafts.
- [x] Verify keyboard dismissal and focus return for the selected Radix dialog.
- [ ] Validate mobile-sheet behavior and design-token integration during Phase 2 UI implementation.
- [x] Verify Tailwind CSS 4, Vite, TypeScript, and the Firebase-supported Node 22 runtime work together in the Phase 1 spike.
- [x] Evaluate static prerender safety and benefit; reject custom prerendering for Phase 1 because no public SEO content or measurable benefit currently justifies it.

The original spikes used isolated manifests and lockfiles, including a temporary domain-package lockfile for Temporal. The application now uses the consolidated root workspace and lockfile. The following evidence describes those historical spike environments, not the current dependency graph.

## Phase 1 dependency evidence

- The reproducible local setup uses Node 22 and Java 21 for the Emulator Suite. Run `npm ci` from `packages/domain/`, then from `spikes/phase-01/`; run `npm run check` from the spike root.
- The complete Phase 1 check passes: 17 domain tests, 3 contract tests, 1 Firebase Emulator integration test, 11 frontend tests, TypeScript checks, Lingui compilation, and production build. Vite reports a 661.03 kB JavaScript chunk (204.08 kB gzip) and warns above 500 kB; split or reduce the bundle during Phase 2 if it remains.
- `npm audit --omit=dev` reports zero vulnerabilities. The complete isolated spike graph reports 14 moderate and 1 high advisory, all through emulator-only `firebase-tools@15.37.0` transitive dependencies, including `tar`. `npm audit fix` cannot resolve them without `--force`; the suggested fix downgrades the CLI to 13.11.2, so that downgrade was not applied. Keep the CLI development-only, rerun the audit after dependency updates, and resolve or explicitly accept the remaining advisories before release.
- Lingui's `pseudolocale@3.1.0` declares Node `>=24`, while the Functions spike uses Node 22. Lingui extraction/build and frontend tests passed on Node 22, but resolve this engine warning during Phase 2 dependency pinning.

# Technology Decisions — Spendwise

## Status and comparison basis

These choices come from comparing the actual dependency manifest, implementation patterns, architecture, and quality docs in Jungle Gaming with Spendwise's product and security needs. Jungle Gaming is a useful reference, not a requirement to copy every dependency. Adopted items below are planned for the Spendwise foundation; the Phase 1 spikes must prove compatibility before dependency versions are pinned at Phase 2 bootstrap.

Jungle Gaming demonstrates TanStack Router with URL search validation, TanStack Query for remote state, Zod schemas, React Hook Form, Axios, Socket.IO/MSW integration, shadcn/ui with Tailwind CSS 4, Vitest, Playwright, and Lighthouse. Spendwise already planned Vitest, Testing Library, MSW, Playwright, Firebase Emulator Suite, ESLint, Prettier, and Lighthouse; keep those tools and adapt their test boundaries to the authenticated API.

The inspected source also uses feature folders (`features/auth`, `catalog`, `cart`, and others) that own only the API/hooks/components/utils they need; thin TanStack route modules compose those features; generic UI primitives and layout/media components are separated; and larger flows are split into typed subcomponents and focused controllers rather than one oversized page. Those organization principles are adopted below, while backend code receives its own server-side boundaries instead of copying the frontend tree.

## Adopt for Spendwise

| Technology/pattern | Decision and Spendwise use | Guardrails |
| --- | --- | --- |
| TanStack Router | Use for the SPA route tree, typed route parameters, validated search state, and lazy route loading where useful. | URL state may contain only non-sensitive filters, sorting, and page numbers. Never put balances, transaction amounts/dates, notes, category/merchant details, account/transaction IDs, or tokens in URLs. Route guards are UX, not authorization. |
| TanStack Query | Use for remote API state, caching, mutation lifecycle, cancellation, invalidation, and refetch after reconnect/foreground. | Firestore/API remains authoritative. Include verified UID and query inputs in private cache keys; clear/cancel private queries on logout/account switch. Do not retry mutations automatically; use server idempotency keys. |
| Zod 4 shared contracts | Replace TypeBox as the single runtime schema library for frontend/backend request and response contracts, form validation, and inferred TypeScript types. Put shared schemas in `packages/contracts/`. | Validate at both API boundaries; client validation never authorizes or replaces server validation. Do not keep duplicate TypeBox schemas. Prove Firebase Functions/Node compatibility in Phase 1. |
| OpenAPI | Generate and check in the REST OpenAPI document from the shared schemas using a maintained Zod-compatible generator. | Select and verify the generator against the chosen Zod major version in Phase 1. CI must detect generated-contract drift; document errors, auth, idempotency, and version requirements. |
| React Hook Form + Zod resolver | Use for substantial forms: onboarding/opening balance, Add/Edit transaction, recurrence, account settings, import preview, and deletion confirmation where form state is needed. | Keep calculations in pure domain modules. Use local component state for trivial controls; do not duplicate API/domain state in a form library. |
| shadcn/ui with Radix UI primitives | Use selected accessible primitives for dialogs, mobile sheets, popovers, selects, tabs, and tooltips, customized to Spendwise design tokens. | Treat shadcn as copied/adapted components, not a fixed visual system. Review focus management, keyboard support, labels, contrast, and mobile behavior. Avoid pulling components that the product does not use. |
| Tailwind CSS 4 + Vite plugin | Standardize the UI on Tailwind CSS 4 with its official Vite plugin, subject to Node/Vite compatibility at bootstrap. | Keep design tokens and global styles centralized. Avoid mixing a second styling framework. |
| Lucide React | Use one icon family for consistent, lightweight interface icons. | Provide accessible labels for icon-only controls; icons never carry status meaning by color alone. |
| Feature-oriented organization | Group frontend code by capability, keep route modules thin, and separate generic UI/layout primitives from feature components. Split complex flows into cohesive typed components/controllers when that improves ownership and testability. | Each feature creates only the folders it needs. Do not move an entire page just to shorten a file, create empty layers, or add controller/repository abstractions without a real responsibility. Backend features use server-specific boundaries. |
| Explicit package/module ownership | Keep transport contracts and pure financial rules in separate shared packages; keep authentication, API, and persistence adapters on their owning side of the frontend/backend boundary. | `packages/contracts` has Zod DTOs/OpenAPI and no platform dependencies. `packages/domain` contains only pure deterministic rules and no React/Firebase/Express/browser dependencies. Backend remains authoritative for auth and stored data. |
| Test placement by boundary | Co-locate focused unit/component tests with a feature or shared package; keep emulator integration and browser E2E tests at their respective boundaries. | Use synthetic financial fixtures. MSW coverage does not replace Firebase Emulator authorization tests. |
| Existing quality stack | Retain Vitest, Testing Library, MSW, Firebase Emulator Suite, Playwright, ESLint, Prettier, and Lighthouse. | MSW proves client HTTP behavior, not Firebase authorization. Use emulator tests for auth/ownership/Firestore; use Playwright for observable full flows. Lighthouse remains a measured audit, not a substitute for accessibility review. |
| Layered test evidence | Keep unit/domain, HTTP/MSW, Firebase Emulator, and Playwright browser evidence separate; add targeted visual regression for stable key screens. | Prioritize exact financial invariants and recovery behaviors. A combined coverage percentage or screenshot alone does not prove correctness; no arbitrary global coverage threshold is set by default. |

## Explicitly not adopting from Jungle Gaming

| Technology | Spendwise decision | Reason |
| --- | --- | --- |
| Axios | Keep the centralized native `fetch` adapter. | A small REST API needs bearer-token injection, `AbortSignal`, typed errors, and explicit status parsing; native `fetch` already supports these without another transport dependency. TanStack Query can consume the adapter directly. |
| Socket.IO | Do not add a persistent realtime connection to P1. | Spendwise has no agreed multi-user live feed or cross-user collaboration. Refetch/invalidate TanStack Query after writes, on reconnect, and when the app returns to the foreground. Revisit only if a concrete realtime product requirement justifies connection/auth/cost complexity. |
| Socket.IO/MSW binding | Do not add the Jungle Gaming event-mocking bridge. | There is no P1 socket transport to simulate. Model REST and failure scenarios with MSW and verify real authorization/data behavior with Firebase emulators. |
| Global client store such as Zustand | Do not add one by default. | TanStack Query owns remote state; React/component state is sufficient for local dialogs and drafts. Add another store only for demonstrated cross-route client state not already handled by Router or Query. |
| Sharp responsive-image pipeline | Defer. | P1 is a finance dashboard with no image-heavy catalog. Add image processing only if selected assets or user-uploaded media create a measured need. |
| Custom SSR/prerender system | Run a Phase 1 feasibility spike for static public routes only; do not copy Jungle Gaming's custom pipeline by default. | Landing/help pages and public calculators may benefit from SEO, but authenticated routes and financial inputs/results must never be prerendered into public HTML or shared caches. Adopt only if the simpler Vite deployment cannot meet the public-page requirements safely. |

## Shared contracts and frontend conventions

- Keep the required monorepo areas `frontend/` and `backend/`, and add `packages/contracts/` for schemas/types shared by both. Keep `docs/` at the repository root.
- Add `packages/domain/` for the genuinely shared, pure financial calculations used for local previews and repeated authoritatively by the backend; do not put Firebase, React, HTTP, or UI concerns there.
- The contracts package owns Zod request/response schemas and shared domain-safe DTOs. Infer TypeScript types from schemas; do not hand-maintain parallel request interfaces.
- Generate OpenAPI from the shared schemas and verify the generated artifact in CI. Use runtime schemas to validate server inputs/outputs and parse API responses in the frontend.
- TanStack Router owns navigation and only URL-safe search parameters; TanStack Query owns asynchronous server state. Never serialize private financial filters/values into routes. Neither replaces server-side ownership checks or Firestore transactions.
- React Hook Form handles complex forms with Zod resolver. API/domain errors map to named fields or explicit form-level recovery without dropping the user's draft.
- Query keys for private data include the authenticated UID; authentication changes cancel in-flight work and clear the prior account's cached data before rendering the next account.
- Native `fetch` remains behind one typed adapter that adds the current Firebase ID token, supports cancellation, parses the stable error envelope, and never returns success-shaped fallbacks.

## Phase 1 compatibility spikes

- [ ] Prove Zod 4 schemas can be shared by Vite and the Firebase Functions runtime without pulling browser-only code into the backend.
- [ ] Generate OpenAPI from a representative Zod contract and validate request/response drift detection in CI.
- [ ] Prototype TanStack Router search validation and TanStack Query UID-scoped cache cleanup with account switching and expired sessions.
- [ ] Prototype React Hook Form + Zod resolver on transaction amount/date validation, preserving server errors and drafts.
- [ ] Verify selected shadcn/Radix components meet Spendwise keyboard, focus, mobile-sheet, and design-token requirements.
- [ ] Verify Tailwind CSS 4, Vite, TypeScript, and the Firebase-supported Node runtime work together at the pinned versions.
- [ ] Evaluate static prerender for public-only routes; prove no private financial data, authentication state, or user input enters generated HTML/cache. Skip if it adds complexity without measurable SEO/performance value.

Do not install packages during documentation or Phase 0 work. Pin actual versions and update the lockfile only during the approved Phase 2 bootstrap after these spikes.

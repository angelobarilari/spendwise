# Technical Stack — Spendwise

## Planned stack

This is the approved direction for the Spendwise foundation, informed by the Jungle Gaming implementation but adapted to a private financial application. Phase 1 uses isolated spike workspaces; the production application and its single root lockfile are not bootstrapped yet. Finalize and consolidate versions during Phase 2.

| Area | Planned technology | Spendwise-specific use |
| --- | --- | --- |
| Runtime and workspace | Firebase-supported Node.js LTS, npm workspaces | One repository with `frontend/`, `backend/`, `packages/contracts/`, `packages/domain/`, and root documentation |
| Language | Strict TypeScript, ESM | Frontend, Functions API, shared contracts, and pure domain rules |
| Calendar/date arithmetic | `@js-temporal/polyfill` 0.5.1 | `Temporal.PlainDate` for civil dates, `PlainYearMonth` for calendar recurrence, and `ZonedDateTime` for the saved account timezone |
| Currency presentation | Native `Intl.NumberFormat` / `Intl.DateTimeFormat` | Locale-aware display and ISO currency precision; domain values remain integer minor units with no FX conversion |
| Frontend/build | React, Vite | Responsive SPA; Phase 1 keeps public and private views in the runtime SPA because no measurable prerender/SEO benefit is established |
| Routing | TanStack Router | Typed route tree and validation of non-sensitive search state |
| Remote state | TanStack Query | API queries/mutations, caching, cancellation, invalidation, and refetch |
| Forms | React Hook Form + Zod resolver | Multi-field account and transaction forms; local state remains suitable for trivial controls |
| UI/style | Tailwind CSS 4 with official Vite plugin; selected shadcn/ui components backed by Radix UI; Lucide React icons | Accessible, customizable dialogs, sheets, fields, selectors, and consistent icons |
| Runtime contracts | Zod 4 in `packages/contracts/` | Shared request/response validation and inferred types for frontend and backend |
| API documentation | `@asteasolutions/zod-to-openapi` generated from shared Zod schemas | Generator works in the Firebase spike; add a committed artifact and CI drift check during Phase 2 |
| HTTP client | Firebase Authentication SDK + one typed native `fetch` adapter | Attach Firebase ID tokens, normalize safe errors, and support `AbortSignal`; Axios is not needed |
| Backend/API | Firebase Cloud Functions v2 HTTP function with Express routing | Authenticated REST API; API remains the only client data-access path |
| Database | Cloud Firestore Standard + Firebase Admin SDK | Authoritative server-side records; no SQL or relational joins |
| Authentication | Firebase Authentication | Account identity; the backend verifies ID tokens and derives the UID |
| Browser cache | TanStack Query in-memory cache; IndexedDB/Dexie only if separately approved later | Remote state is never a second authority; no offline write outbox in P1 |
| Localization | Lingui + ICU catalogs | English source (`en`) and Brazilian Portuguese (`pt-BR`) |
| Tests | Vitest, Testing Library, MSW, Firebase Emulator Suite, Playwright | Unit/domain, client HTTP, backend authorization/integration, and browser flows |
| Quality/audits | Biome lint, Prettier, EditorConfig, Lighthouse | Formatting/lint/type/test gates and measured public-page performance/accessibility audits |
| Hosting | Vercel for the SPA; Firebase Functions and Firestore on Google Cloud | Separate Firebase projects per product and environment; evaluate region, backups, privacy, and cost |

## API, authentication, and data ownership

Firebase Authentication provides account identity. The browser sends the Firebase ID token to the HTTPS API; the Functions backend verifies it with Firebase Admin and derives the owner UID from the verified token. Firestore is authoritative. Never accept an owner UID from the request body as proof of ownership.

Zod schemas in `packages/contracts/` define the shared runtime request/response boundary. The backend validates every request and its response DTOs; the frontend parses responses before using them. Generate the OpenAPI contract from the shared schemas and detect drift in CI. Firebase Admin bypasses Firestore Security Rules, so the API itself must enforce ownership. Deny direct client database access in Security Rules. Use Firestore transactions for related writes and configure required indexes as reviewed source files. Never trust a client-submitted balance or dashboard total.

## Routing, remote state, and forms

TanStack Router owns navigation and URL-safe search parameters; TanStack Query owns asynchronous server state. Use the saved account UID and all query inputs in private query keys. On logout, account switch, or token expiry, cancel in-flight queries, clear the former account's cache, then load the next account's data. Do not retry financial mutations automatically; idempotency keys and explicit user recovery govern retries.

Use React Hook Form with the Zod resolver for complex transaction, onboarding, recurrence, account, import, and deletion forms. Keep financial calculations in pure domain modules and server authorization on the backend. UI route guards do not authorize API operations.

## Feature and package boundaries

Keep route modules thin and organize frontend screens/interactions by feature. Feature-owned components, Query hooks/keys, and API operations stay together; only domain-independent primitives and app shells belong in shared UI/layout folders. Split complex interactions into focused typed components/controllers when that improves ownership and testability, but do not add empty folders or layers by convention alone.

`packages/contracts/` owns shared transport schemas/DTOs and generated OpenAPI. `packages/domain/` owns deterministic, side-effect-free financial rules shared by frontend previews and backend calculations. Neither package imports React, Firebase, Express, or browser-only APIs. The backend still verifies identity, enforces ownership, and decides what is persisted.

## HTTP and offline boundary

Use one typed native `fetch` adapter for REST. It adds the current Firebase ID token, supports cancellation, parses the stable error envelope, and surfaces failures explicitly. Do not add Axios unless an evidenced requirement appears that native `fetch` cannot meet.

The MVP is online-first and sends reads/writes through the API. TanStack Query may cache remote results in memory, but it does not persist them as an offline source of truth. Dexie/IndexedDB may later hold a local read cache and durable outbox; it is not part of P1. Do not enable Firebase client-side Firestore persistence because it would bypass the API boundary.

## UI component system

Use Tailwind utility classes in component markup and shared generic controls from `components/ui/`; feature code must not mix native labels/inputs with direct Radix imports. Keep authored CSS to framework imports, global tokens/base styles, and cases utilities cannot reasonably express. Do not style components through semantic CSS selectors such as `.card` or `.page-shell`. Use selected shadcn/ui patterns backed by Radix UI primitives, customized to Spendwise design tokens. Adopt accessible dialogs, mobile sheets, popovers, selects, and tooltips when needed; do not generate a broad component library speculatively. Use Tailwind CSS 4 with the official Vite plugin and Lucide React consistently. Validate keyboard/focus behavior, labels, contrast, reduced motion, and responsive layouts for each adopted primitive.

## Realtime and public prerender

Do not use Socket.IO in P1: there is no approved realtime collaboration or feed requirement. After successful mutations, invalidate or update relevant TanStack Query data; refetch on reconnect and foreground as appropriate. Revisit push/event transport only against a documented product need and cost/security review.

Phase 1 rejected custom static prerendering: the current prototype has no public SEO content, and no measurable benefit offsets the extra rendering/cache complexity. Vite serves a static application shell; authenticated data and user-entered values remain runtime-only. Reassess if public landing/help/calculator pages acquire a measurable SEO or performance requirement. Never prerender authenticated routes, financial records, session state, or user-entered calculator values into static/shared HTML caches.

## Hosting and cost controls

Deploy the SPA from its monorepo workspace to Vercel and the API to Firebase Cloud Functions v2. São Paulo (`southamerica-east1`) is the approved initial region for Firestore Standard and Functions v2, subject to compatibility and data-processing review before provisioning; Firestore's location cannot be changed after database creation. Firebase Functions requires the Blaze billing plan; free quotas do not cap spending. The initial pilot budget reference is R$ 50/month, with alerts at 50%, 80%, and 100%, `minInstances: 0`, and a load-tested maximum instance count. Alerts do not cap charges. Daily backups with 14-day retention and a tested restore procedure are required before storing real data; provider backups/PITR may cost extra. See [DECISIONS.md](./DECISIONS.md) for remaining verification gates.

Keep the frontend and backend in one repository but configure separate Vercel and Firebase deployment targets. No account, project, or cloud resource is provisioned by this plan.

## Deliberate exclusions

Do not add Axios, Socket.IO, Zustand, Mantine, Recharts, NestJS, Dinero.js, or a second schema-validation library by default. Keep bank connections, open banking, payment processing, and third-party financial-data imports out of the MVP. [TECHNOLOGY_DECISIONS.md](./TECHNOLOGY_DECISIONS.md) records the rationale and criteria for revisiting exclusions.

## Bootstrap gates

The Phase 1 spikes use isolated manifests and lockfiles, including a separate domain-package lockfile for Temporal because the final npm-workspace root is intentionally deferred. Phase 2 consolidates these into one root lockfile. Phase 1 verifies Firebase-supported Node, Functions v2 + Express routing, Auth token verification, Zod 4/OpenAPI compatibility, Temporal date/time behavior, exact Intl currency presentation, TanStack Router/Query cache isolation, React Hook Form/resolver, selected shadcn/Radix components, Firestore document/index design, Emulator Suite, Vercel-to-Functions CORS, Tailwind/Vite compatibility, Lingui extraction/build, and the decision to defer static prerender. Real backup/restore, exact pricing, and billing controls remain external operational gates.

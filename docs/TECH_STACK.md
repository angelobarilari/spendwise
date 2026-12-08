# Technical Stack — Spendwise

## Selected and implemented stack

The active frontend/Auth/API path uses local Supabase Auth, PostgreSQL, REST, and Deno Edge Functions. Cloudflare Pages Free is selected for the static SPA; Supabase Edge Functions remain the backend. The owner confirmed no Firebase users or production records exist, and legacy Firebase/Express and provisional Vercel code/configuration have been removed. No hosted Supabase project or data cutover has been provisioned. See [SUPABASE_MIGRATION_PLAN.md](./SUPABASE_MIGRATION_PLAN.md). Exact current dependency versions are pinned in the root workspace lockfile.

| Area                     | Selected technology                                                                                                  | Spendwise-specific use                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Runtime and workspace    | Node.js 22 for Vite/tooling; Deno for Supabase Edge Functions; npm workspaces                                        | One repository with `frontend/`, `supabase/`, `packages/contracts/`, `packages/domain/`, and root documentation                      |
| Language                 | Strict TypeScript, ESM                                                                                               | Frontend, API, shared contracts, and pure domain rules                                                                               |
| Calendar/date arithmetic | `@js-temporal/polyfill` 0.5.1                                                                                        | `Temporal.PlainDate` for civil dates, `PlainYearMonth` for calendar recurrence, and `ZonedDateTime` for the saved account timezone   |
| Currency presentation    | Native `Intl.NumberFormat` / `Intl.DateTimeFormat`                                                                   | Locale-aware display and ISO currency precision; domain values remain integer minor units with no FX conversion                      |
| Frontend/build           | React, Vite                                                                                                          | Responsive SPA; Phase 1 keeps public and private views in the runtime SPA because no measurable prerender/SEO benefit is established |
| Routing                  | TanStack Router                                                                                                      | Typed route tree and validation of non-sensitive search state                                                                        |
| Remote state             | TanStack Query                                                                                                       | API queries/mutations, caching, cancellation, invalidation, and refetch                                                              |
| Forms                    | React Hook Form + Zod resolver                                                                                       | Multi-field account and transaction forms; local state remains suitable for trivial controls                                         |
| UI/style                 | Tailwind CSS 4 with official Vite plugin; selected shadcn/ui components backed by Radix UI; Lucide React icons       | Accessible, customizable dialogs, sheets, fields, selectors, and consistent icons                                                    |
| Runtime contracts        | Zod 4 in `packages/contracts/`                                                                                       | Shared request/response validation and inferred types for frontend and Edge Functions                                                |
| API documentation        | `@asteasolutions/zod-to-openapi` generated from shared Zod schemas                                                   | Generated artifact is checked in and CI checks for schema drift                                                                      |
| HTTP client              | Supabase Auth client + one typed native `fetch` adapter                                                              | Attach provider access tokens, normalize safe errors, and support `AbortSignal`; Axios is not needed                                 |
| Backend/API              | Supabase generated Data REST API + Deno Edge Functions                                                               | Keep sensitive workflows behind reviewed API operations; no separate server is needed                                                 |
| Database                 | Local Supabase PostgreSQL; hosted Supabase Free remains unprovisioned                                                | Relational source of truth; constraints, transactions, indexes, and SQL migrations replace Firestore document operations             |
| Authentication           | Local Supabase Auth; external provider configuration remains pending                                                 | Account identity; derive owner identity from a verified Supabase session/JWT and enforce it in API and database policies             |
| Browser cache            | TanStack Query in-memory cache; IndexedDB/Dexie only if separately approved later                                    | Remote state is never a second authority; no offline write outbox in P1                                                              |
| Localization             | Lingui + ICU catalogs                                                                                                | English source (`en`) and Brazilian Portuguese (`pt-BR`)                                                                             |
| Tests                    | Vitest, Testing Library, MSW, Supabase CLI/local stack, Playwright                                                   | Unit/domain, client HTTP, API/Auth/RLS, deletion worker, and browser flows use synthetic local accounts                              |
| Quality/audits           | Biome lint, Prettier, EditorConfig, Lighthouse                                                                       | Formatting/lint/type/test gates and measured public-page performance/accessibility audits                                            |
| Hosting                  | Cloudflare Pages Free for the static SPA; Supabase Free for database, Auth, REST API, and Deno Edge Function backend | Pages serves static assets only; do not deploy Pages Functions                                                                        |

## API, authentication, and data ownership

Locally, Supabase Auth provides account identity and PostgreSQL is authoritative for the active frontend/API path. The browser sends the Supabase access token to the function API; the Edge Function validates the session and derives the owner UUID from verified claims. PostgreSQL RLS and explicit grants scope exposed data by `auth.uid()`, while sensitive state transitions remain server-controlled. The API uses database-backed account rate limits, rejects JSON bodies larger than 512 KiB, returns `Retry-After` for throttling, and maps transient Supabase/Auth/Postgres failures to safe `503` responses. Never accept an owner ID from request data as proof of ownership. Hosted deployment and data cutover remain blocked on external-provider and recovery gates.

Zod schemas in `packages/contracts/` define the shared runtime request/response boundary. The API validates every request and response DTO; the frontend parses responses before using them. Generate OpenAPI from shared schemas and detect drift in CI. Enable RLS and review grants on every exposed PostgreSQL table; service-role credentials bypass RLS and must remain server-only. Use PostgreSQL transactions or reviewed RPCs for related writes and version SQL migrations. Never trust a client-submitted balance or dashboard total.

## Routing, remote state, and forms

TanStack Router owns navigation and URL-safe search parameters; TanStack Query owns asynchronous server state. Use the saved account UID and all query inputs in private query keys. On logout, account switch, or token expiry, cancel in-flight queries, clear the former account's cache, then load the next account's data. Do not retry financial mutations automatically; idempotency keys and explicit user recovery govern retries.

Use React Hook Form with the Zod resolver for complex transaction, onboarding, recurrence, account, import, and deletion forms. Keep financial calculations in pure domain modules and server authorization on the backend. UI route guards do not authorize API operations.

## Feature and package boundaries

Keep route modules thin and organize frontend screens/interactions by feature. Feature-owned components, Query hooks/keys, and API operations stay together; only domain-independent primitives and app shells belong in shared UI/layout folders. Split complex interactions into focused typed components/controllers when that improves ownership and testability, but do not add empty folders or layers by convention alone.

`packages/contracts/` owns shared transport schemas/DTOs and generated OpenAPI. `packages/domain/` owns deterministic, side-effect-free financial rules shared by frontend previews and backend calculations. Neither package imports React, Firebase, Supabase, or browser-only APIs. The Edge Function API verifies identity, enforces ownership, and decides what is persisted.

## HTTP and offline boundary

Use one typed native `fetch` adapter for REST. It adds the current Supabase access token, supports cancellation, parses the stable error envelope, and surfaces failures explicitly. Do not add Axios unless an evidenced requirement appears that native `fetch` cannot meet.

The MVP is online-first and sends reads/writes through the API. TanStack Query may cache remote results in memory, but it does not persist them as an offline source of truth. Dexie/IndexedDB may later hold a local read cache and durable outbox; it is not part of P1. Do not add direct browser persistence that bypasses the API boundary.

## UI component system

Use Tailwind utility classes in component markup and shared generic controls from `components/ui/`; feature code must not mix native labels/inputs with direct Radix imports. Keep authored CSS to framework imports, global tokens/base styles, and cases utilities cannot reasonably express. Do not style components through semantic CSS selectors such as `.card` or `.page-shell`. Use selected shadcn/ui patterns backed by Radix UI primitives, customized to Spendwise design tokens. Adopt accessible dialogs, mobile sheets, popovers, selects, and tooltips when needed; do not generate a broad component library speculatively. Use Tailwind CSS 4 with the official Vite plugin and Lucide React consistently. Validate keyboard/focus behavior, labels, contrast, reduced motion, and responsive layouts for each adopted primitive.

## Realtime and public prerender

Do not use Socket.IO in P1: there is no approved realtime collaboration or feed requirement. After successful mutations, invalidate or update relevant TanStack Query data; refetch on reconnect and foreground as appropriate. Revisit push/event transport only against a documented product need and cost/security review.

Custom static prerendering was not adopted because it did not provide a measured benefit that justified the additional rendering/cache complexity. Vite serves the application shell; authenticated data and user-entered values remain runtime-only. Reassess if public landing/help/calculator pages acquire a measurable SEO or performance requirement. Never prerender authenticated routes, financial records, session state, or user-entered calculator values into static/shared HTML caches.

## Hosting and cost controls

Cloudflare Pages Free is selected for the static SPA. Its published limits include 500 builds/month (one concurrent build), 20,000 files per site, and 25 MiB per asset; requests to static assets are free and unlimited. Build from the repository root with `npm ci`, `npm run build`, and output directory `frontend/dist`. Pages provides SPA fallback when the build has no top-level `404.html`; do not add Pages Functions, whose requests use Workers quotas.

Supabase Free is the selected backend and data/Auth provider. Published limits include a 500 MB database, 5 GB egress, 50,000 monthly active users, up to two active projects, and pausing after one week of inactivity. Supabase Edge Functions host the API and deletion worker; no separate backend host is needed. Supabase Free does not include managed daily backups, so the approved 14-day recovery target remains unmet until a no-cost solution passes an isolated restore drill. Keep deployment and real-data use blocked. See [DECISIONS.md](./DECISIONS.md) and [RELEASE_OPERATIONS_RUNBOOK.md](./RELEASE_OPERATIONS_RUNBOOK.md) for gates.

The prior Vercel/Firebase hosting attempt and repository code/configuration are removed. Provider selection does not resolve the remaining scheduler, backup/restore, external email/OAuth, privacy, quota, or staging-validation gates.

## Deliberate exclusions

Do not add Axios, Socket.IO, Zustand, Mantine, Recharts, NestJS, Dinero.js, or a second schema-validation library by default. Keep bank connections, open banking, payment processing, and third-party financial-data imports out of the MVP. [TECHNOLOGY_DECISIONS.md](./TECHNOLOGY_DECISIONS.md) records the rationale and criteria for revisiting exclusions.

## Bootstrap verification and operational gates

The compatibility spikes informed the consolidated workspace and its pinned dependencies. Current automated checks cover TypeScript, shared contracts/OpenAPI drift, Lingui catalogs, unit/component tests, Supabase API/Auth/RLS integration, deletion-worker tests, production builds, and desktop/mobile browser flows. Real backup/restore and deployment remain gates; see [DECISIONS.md](./DECISIONS.md).

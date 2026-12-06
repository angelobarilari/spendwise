# Architecture — Spendwise

## Product and data boundary

The React/Vite frontend uses local Supabase Auth and its Deno Edge Function API, backed by PostgreSQL, RLS, and the generated REST API. Cloudflare Pages Free is selected for static frontend hosting; Supabase Free provides the database and backend services. The owner confirmed there are no Firebase users or production records, and legacy Firebase/Express and provisional Vercel code/configuration have been removed from the repository. No hosted Supabase project or Cloudflare Pages site has been provisioned; deployment and real-data use remain blocked on the release gates.

The MVP does not connect to banks, verify balances against institutions, or send financial data to third parties. Public calculator inputs can remain ephemeral; account-owned records require authentication. Projections are estimates from user input, not financial advice or a guarantee.

## Package and feature responsibilities

Use the feature-oriented organization documented in [MONOREPO_STRUCTURE.md](../MONOREPO_STRUCTURE.md). The pattern is informed by Jungle Gaming's `features/` slices, thin route modules, shared UI/layout boundaries, and focused controllers, but adapted to the separate frontend/backend and strict data-ownership requirements of Spendwise.

| Boundary                            | Responsibility                                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/app`                  | TanStack Router startup, global providers, locale selection, and session lifecycle                                                                                   |
| `frontend/src/routes`               | Parse URL-safe route state and compose feature screens; keep business rules and large interaction flows out of route files                                           |
| `frontend/src/features/*`           | Domain-specific screens, API methods, TanStack Query hooks/keys, local interaction state, and feature components                                                     |
| `frontend/src/components/ui`        | Reusable accessible primitives; no product/business logic                                                                                                            |
| `frontend/src/components/layout`    | Shared navigation and authenticated/public shells                                                                                                                    |
| `frontend/src/lib/http`             | One typed native `fetch` adapter for token injection, cancellation, and explicit error parsing                                                                       |
| `frontend/src/lib/query`            | Shared QueryClient defaults; account-specific keys and operations remain feature-owned                                                                               |
| `packages/contracts`                | Zod transport schemas, request/response DTOs, and generated OpenAPI source                                                                                           |
| `packages/domain`                   | Pure deterministic money, projection, recurrence, and date rules shared by previews and backend                                                                      |
| `supabase/functions/api`            | Authenticated API routing, request validation, account rate limits, and safe error translation                                                                       |
| `supabase/functions/deletion-worker`| Resumable account-deletion processing                                                                                                                                |
| `supabase/migrations`               | Versioned PostgreSQL schema, authorization policies, and transactional RPCs                                                                                           |
| `supabase/tests/database`           | pgTAP assertions for RLS, grants, and database behavior                                                                                                               |
| `offline`                           | Future Dexie cache, sync cursor, pending mutation outbox, and conflict states; not part of the online MVP                                                            |

Keep feature-specific components and query logic inside their feature. Promote code to shared UI or infrastructure only when there is actual reuse and the abstraction has a clear owner. Do not force every feature to have `api`, `hooks`, `components`, `service`, or `repository` folders; create only the boundaries it needs. Keep financial rules out of routes, React components, and persistence adapters.

The Edge Function API validates the transport contract, derives the verified UID, invokes pure domain rules, and persists the result. The frontend may call the same pure rules for responsive previews, but the API remains authoritative for persisted records and ownership. The offline sync module is a later phase, not a reason to bypass the authenticated API source of truth.

## Projection data flow

Active local flow: TanStack Router page/action → React Hook Form + shared Zod validation/preview → TanStack Query mutation → typed native `fetch` request + Supabase access token → Edge Function/API validation and identity verification → account ownership check + PostgreSQL RLS → domain validation/calculation → transactional PostgreSQL write/RPC → authoritative response/version parsed by shared contract → update/invalidate Query cache.

The projection service receives an explicit wallet snapshot, reference date, and day-inclusion policy. The client can calculate a preview, but the server repeats critical validation and owns persisted records. Dashboard totals are derived; do not persist a second authoritative-looking balance.

Approved formula: safe-to-spend = current balance − unpaid expenses due on or before the selected target − reserve. Include overdue expenses and target-date bills; never count pending income as current cash. The target defaults to the earliest pending income strictly after account-local today, including recurring occurrences; overdue income becomes eligible only after rescheduling to a future date. Count today and exclude the target date. With no eligible days, show no per-day amount; with negative free balance and eligible days, show zero per day plus the deficit. See [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) for the approved examples.

Transaction lifecycle is `PENDING` → `CONFIRMED` or `CANCELED`. `OVERDUE` is derived for a pending item whose due date is earlier than the current date in the saved account timezone; the API computes it while reading and no scheduled job updates every transaction. Due-today income remains pending until explicitly confirmed. Pending income participates only in dated forecasts, never in current balance; pending expenses remain commitments. Confirmation atomically stores actual amount/effective date on the same record. Rescheduling and cancellation are pending-only actions. A confirmed correction is version-checked and audited; voiding appends a linked compensating reversal while preserving the original.

The opening balance stores an exact UTC snapshot instant and local date/time/timezone. Confirmed movements before its local date are rejected; same-day movements require an explicit, audited acknowledgement that they occurred later and are not already included. The account's saved IANA timezone controls due dates and “today”; changing it does not rewrite civil dates.

## Offline and recovery flow

Offline cache/outbox is a later phase. If enabled, save proposed mutations with stable IDs in Dexie and label them **Pending sync**, not server-saved. Reconnection replays through the same authenticated API with idempotency keys and explicit conflict responses. Do not add direct browser database writes as a shortcut around business rules or account authorization. Use the generated Data API only for reads protected by reviewed grants and RLS; keep domain-sensitive operations behind Edge Functions and transactional RPCs.

The server rejects stale edits with a conflict response rather than silently applying last-write-wins. The UI retains the pending local version, shows the server version, and requires a deliberate resolution. Authentication expiry pauses replay until reauthentication; it must not clear the outbox. A pending action can still be lost if the browser profile is erased before acknowledgement.

## Recurrence and persistence

Each recurring occurrence needs a stable identity to prevent duplicates after refresh or edit. Recurrence creates dated instances rather than silently mutating history; each occurrence is confirmed independently. Store expected and confirmed amounts as integer minor units and due/effective dates as civil dates. Scope database rows to the verified Supabase Auth UUID and use foreign keys, indexes, constraints, and RLS. Use PostgreSQL transactions or reviewed RPCs for confirmation/reschedule/cancel/correction/reversal and derive projections rather than persisting a second authoritative balance. Query keys for private records include the authenticated UID, and auth changes cancel outstanding requests and clear the previous user's Query cache. Dexie, if later added, holds a cache, sync cursor, and pending outbox only.

## Privacy and future extension

Every query and sync cursor is scoped to the authenticated account. Do not put balances, amounts, dates, or notes in URLs, logs, telemetry, or service-worker HTTP caches. Authenticated export/import is separate from provider-level database backups. See [API contracts](./API_CONTRACTS.md), [storage](./STORAGE.md), and [security](./SECURITY.md).

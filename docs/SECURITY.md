# Security and Privacy — Spendwise

## Data and trust boundaries

Transactions, balances, dates, notes, and categories are personal financial information. The active local frontend/API path uses Supabase Auth, PostgreSQL/RLS, and Edge Functions; legacy Firebase code remains during Phase 6. Cloudflare Pages Free is selected to serve the static frontend only. A future local Dexie cache/outbox is sensitive and can be read by scripts running on the same origin or by someone with device access; do not claim client-side storage is encrypted.

Require verified authentication and per-account authorization before returning or mutating financial records. The API and database policies are the security boundary; hiding UI routes is not authorization. Never put Firebase Admin or Supabase service-role credentials in the browser bundle. Do not connect bank accounts or collect bank credentials in the MVP.

## API and session controls

- Require HTTPS and validate the current provider's access token; derive the owner ID only from verified claims and define revocation/recovery behavior.
- Configure restrictive CORS for the production Cloudflare Pages origin and local development; do not allow arbitrary preview origins. Use bearer tokens or a reviewed session-cookie design, protect against XSS, and never log tokens.
- Validate all request bodies, path IDs, pagination, dates, recurrences, amounts, and file imports with shared Zod schemas plus server-side domain validation.
- Scope every read, update, delete, export, and future sync cursor to the authenticated UID; test ID substitution across accounts.
- Phase 6 must enable RLS and review PostgreSQL grants for every exposed table; policies must scope rows to `auth.uid()`. Supabase `service_role` bypasses RLS, so keep it server-only and use least privilege, rate limits, and bounded request/import sizes.
- Idempotency keys prevent duplicate queued writes; entity versions prevent silent stale overwrites.
- Return generic inaccessible-resource errors; never leak provider/database internals, stack traces, access tokens, or another user's data.

## Account isolation, contracts, and session lifecycle

- Every saved transaction, wallet, export, import, and future sync cursor belongs to the owner ID derived from a verified access token. A client-supplied owner ID, record ID, or hidden UI route is never proof of ownership.
- Authorize every handler before returning a record. Inaccessible IDs must not reveal whether another account owns the resource. Do not add a public profile-discovery endpoint.
- Keep shared Zod request/response schemas, generated OpenAPI documentation, and the typed frontend adapter aligned. Parse server responses before using them. Use the documented error envelope/status mapping; reject invalid responses and never turn failures into success-shaped empty data.
- Make create/confirm/reschedule/cancel/import operations idempotent where retryable. Reusing an idempotency key with a different payload must conflict; stale entity versions must return a visible conflict rather than silently overwriting.
- Require the same idempotency/version guarantees for confirmed-record corrections and compensating reversals. Preserve the original transaction and append auditable correction/reversal records.
- Confirmed effective dates before the opening snapshot's local date are invalid; same-day confirmations require explicit acknowledgement that the movement occurred after, and is not included in, the snapshot. Record that acknowledgement.
- Use the saved account IANA timezone for due/overdue evaluation. Travel does not change it; changing it must not rewrite persisted civil dates.
- For deletion, require recent authentication and offer export before final confirmation. Immediately revoke/block access, then run a resumable server-side deletion; never rely on client-side sign-out or a UI-only state change.
- Partition any client cache by verified UID. On sign-out, account switch, or token expiry/revocation, abort outstanding requests, clear private cached state and subscriptions, and prevent late responses from the previous identity from updating the active view.
- Preserve only non-sensitive form context when authentication expires; do not make stale private records visible again until the session is re-established and data is fetched under that identity.
- Test RLS, grants, and API authorization with at least two independent Supabase Auth identities through raw API/Data REST calls and the local Supabase stack, including ID substitution, exports/imports, and session/cache transitions. Current synthetic integration tests cover own-account access, cross-account denial, and internal-table inaccessibility. UI tests alone do not prove isolation.

## Browser cache and financial privacy

- If offline cache is later approved, store only required account-scoped data and pending operations in IndexedDB; clear or isolate it on logout/account switch.
- Do not put balances, amounts, categories, dates, notes, ID tokens, or sync payloads in URLs, analytics, console output, or request logs.
- Do not cache authenticated financial API responses in service-worker or shared HTTP caches.
- Export/import requires authentication, a versioned schema, strict size limits, full validation, preview, and explicit confirmation. Downloaded exports are sensitive files and are not automatically encrypted.
- Explain the difference between server-saved data, cached data, and pending offline changes.
- Keep logs and error telemetry free of payloads and personal identifiers; do not send financial values to analytics.

## Hosting, backup, and incidents

The current codebase is not deployed. Cloudflare Pages Free is selected to serve static assets; Supabase Free hosts the database, Auth, API, and deletion worker through Edge Functions. Do not deploy the provisional Vercel configuration or add Pages Functions. Cloudflare's Free Services agreement prohibits processing or collecting payment-card information on a free-served web property; Spendwise must not collect card numbers or security codes. Keep personal financial records in Supabase, not in static files, build output, or Cloudflare Functions. Keep Supabase service-role and other privileged credentials in Edge Function/project secrets only. Do not upgrade or enable paid features under the zero-spend requirement.

The approved recovery targets remain active account-data deletion within 7 days and daily backup retention for 14 days. Supabase Free does not include managed daily backups; a no-cost backup/restore procedure, scheduler, and tombstone replay must be designed and tested. Keep deletion tombstones outside restorable backups and apply them before a restored database is reopened. Production gates include privacy/legal review, verified free-plan quotas, an isolated restore drill, and evidence for RPO (≤24 hours) / RTO (≤1 business day). Free-plan quotas and inactivity pausing can stop service; there is no SLA or guaranteed availability. Do not store real financial data until these gates pass. Projections are estimates based on user input, not professional advice or a guarantee of future balances.

**Deletion recovery limitation:** the legacy Phase 4 worker writes tombstones to the `accountDeletions` collection in the same Firestore instance as account data. The local Supabase worker stores tombstones in `deletion_tombstones`, but no backup/restore drill has verified tombstone replay. A restore that does not reapply deletions could restore deleted account data. Keep real data blocked until a no-cost recovery process proves that tombstones are authoritative and reapplied before restored traffic is enabled.

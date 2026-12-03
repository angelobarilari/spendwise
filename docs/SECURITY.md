# Security and Privacy — Spendwise

## Data and trust boundaries

Transactions, balances, dates, notes, and categories are personal financial information. Account-owned data is served only by the authenticated API and stored in Firestore. A future local Dexie cache/outbox is sensitive and can be read by scripts running on the same origin or by someone with device access; do not claim client-side storage is encrypted.

Require Firebase Authentication and per-account authorization before returning or mutating financial records. The API is the security boundary; hiding UI routes is not authorization. Never put Firebase Admin credentials or service-account keys in the browser bundle. Do not connect bank accounts or collect bank credentials in the MVP.

## API and session controls

- Require HTTPS and verify Firebase ID tokens with the Admin SDK; derive UID only from verified claims and define revocation/recovery behavior.
- Configure restrictive CORS for approved Vercel and local development origins. Use bearer tokens rather than cross-site session cookies; protect against XSS and never log tokens.
- Validate all request bodies, path IDs, pagination, dates, recurrences, amounts, and file imports with shared Zod schemas plus server-side domain validation.
- Scope every read, update, delete, export, and future sync cursor to the authenticated UID; test ID substitution across accounts.
- Firebase Admin bypasses Firestore Security Rules: perform authorization in every handler, deny direct client Firestore reads/writes in rules, and use least-privilege service identities, rate limits, and bounded request/import sizes.
- Idempotency keys prevent duplicate queued writes; entity versions prevent silent stale overwrites.
- Return generic inaccessible-resource errors; never leak Firestore internals, stack traces, ID tokens, or another user's data.

## Account isolation, contracts, and session lifecycle

- Every saved transaction, wallet, export, import, and future sync cursor belongs to the UID from the verified Firebase ID token. A client-supplied UID, record ID, or hidden UI route is never proof of ownership.
- Authorize every handler before returning a record. Inaccessible IDs must not reveal whether another account owns the resource. Do not add a public profile-discovery endpoint.
- Keep shared Zod request/response schemas, generated OpenAPI documentation, and the typed frontend adapter aligned. Parse server responses before using them. Use the documented error envelope/status mapping; reject invalid responses and never turn failures into success-shaped empty data.
- Make create/confirm/reschedule/cancel/import operations idempotent where retryable. Reusing an idempotency key with a different payload must conflict; stale entity versions must return a visible conflict rather than silently overwriting.
- Require the same idempotency/version guarantees for confirmed-record corrections and compensating reversals. Preserve the original transaction and append auditable correction/reversal records.
- Confirmed effective dates before the opening snapshot's local date are invalid; same-day confirmations require explicit acknowledgement that the movement occurred after, and is not included in, the snapshot. Record that acknowledgement.
- Use the saved account IANA timezone for due/overdue evaluation. Travel does not change it; changing it must not rewrite persisted civil dates.
- For deletion, require recent authentication and offer export before final confirmation. Immediately revoke/block access, then run a resumable server-side deletion; never rely on client-side sign-out or a UI-only state change.
- Partition any client cache by verified UID. On sign-out, account switch, or token expiry/revocation, abort outstanding requests, clear private cached state and subscriptions, and prevent late responses from the previous identity from updating the active view.
- Preserve only non-sensitive form context when authentication expires; do not make stale private records visible again until the session is re-established and data is fetched under that identity.
- Test authorization with at least two independent Firebase identities through raw API calls and the Emulator Suite, including ID substitution, exports/imports, and session/cache transitions. UI tests alone do not prove isolation.

## Browser cache and financial privacy

- If offline cache is later approved, store only required account-scoped data and pending operations in IndexedDB; clear or isolate it on logout/account switch.
- Do not put balances, amounts, categories, dates, notes, ID tokens, or sync payloads in URLs, analytics, console output, or request logs.
- Do not cache authenticated financial API responses in service-worker or shared HTTP caches.
- Export/import requires authentication, a versioned schema, strict size limits, full validation, preview, and explicit confirmation. Downloaded exports are sensitive files and are not automatically encrypted.
- Explain the difference between server-saved data, cached data, and pending offline changes.
- Keep logs and error telemetry free of payloads and personal identifiers; do not send financial values to analytics.

## Hosting, backup, and incidents

Vercel + Firebase is the planned hosting direction, not an approved deployment. Verify TLS, secrets handling, region/data-transfer obligations, Firestore access, backup retention, restore procedures, service availability, and total cost before launch. Firestore backups/PITR may cost extra; run and document restore drills before using real financial data.

Approved pilot targets are active account-data deletion within 7 days and daily backup retention for 14 days. Keep deletion tombstones outside restorable backups and apply them before a restored database is reopened; the current tombstone storage does not yet satisfy this requirement. Remaining production gates include privacy/legal review, backup pricing, an isolated restore drill, and verification of the proposed RPO (≤24 hours) / RTO (≤1 business day). The initial Firebase region is `southamerica-east1`; the pilot budget reference is R$ 50/month with 50/80/100% alerts, `minInstances: 0`, and a load-tested maximum instance count. Budget alerts are not hard spending caps. Do not store real financial data or provision production until those checks pass. Projections are estimates based on user input, not professional advice or a guarantee of future balances.

**Current deletion limitation:** the Phase 4 worker writes tombstones to the `accountDeletions` collection in the same Firestore instance as account data. A backup may therefore predate a deletion request and restore deleted account data without its tombstone. This does not satisfy the approved restore rule. Before real user data, move tombstones to storage outside the restorable backup set or implement and test an authoritative tombstone replay before restored traffic is enabled.

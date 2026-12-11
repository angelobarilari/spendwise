# Server Storage and Offline Cache — Spendwise

## Source of truth

The active local application stores wallets, transactions, recurrence series, and account data in Supabase PostgreSQL behind Supabase Auth and Deno Edge Functions. The browser must not bypass RLS or business rules. Relational foreign keys, owner-scoped indexes, constraints, and transactional writes are defined in versioned migrations.

## Why IndexedDB and Dexie remain

The online MVP does not require IndexedDB. If later user research justifies offline support, IndexedDB is a native browser database and Dexie makes structured storage/schema upgrades easier to express. Dexie would be a local cache and durable sync outbox—not the primary database, account system, synchronization service, or backup. Do not add a direct browser database write path around the API.

Cache only the signed-in user's records needed by the app. Partition records by account, clear sensitive cache on logout/account switch according to the reviewed policy, and keep the sync cursor and mutation outbox explicit. Avoid caching financial API responses through generic service-worker or HTTP caches. Preserve this cleanup behavior in future auth changes.

## Offline mutation lifecycle

1. Validate the user action locally and assign a stable client mutation ID.
2. Persist the action in the Dexie outbox and show a clear pending-sync state.
3. When authenticated connectivity is available, submit the mutation with its idempotency key and expected entity version.
4. On acknowledgement, apply the server record/version to cache and mark the outbox entry complete.
5. On a conflict or domain rejection, retain the user draft, explain the reason, and require resolution; do not silently drop it.
6. On expired authentication, pause replay until the account is reauthenticated. Network status alone is not proof the API is reachable.

Use bounded retries with backoff for transient failures. Do not retry validation/authorization errors as though they were connectivity failures. Pending local actions can be lost if the browser profile is erased before they reach the server.

## Export, import, and backups

Authenticated format-version-2 export includes the wallet, bounded transactions, recurrence series, and correction/reversal audit records. Import remains backward-compatible with version 1 and validates cross-record references before writes. The Supabase implementation retains a 498 combined-record ceiling as a conservative bound on atomic payload size and work, not as a PostgreSQL write limit; each record collection remains capped at 400. Increase it only after measuring maximum-size payload and import latency. Import is permitted only for an empty account and rejected imports leave existing data untouched. Offer export before a user confirms account deletion. Never accept arbitrary objects or silently replace the account's data.

The approved recovery target is a daily backup with 14-day retention. Supabase Free does not include managed daily backups; an unattended, no-cost logical export/storage/restore design and its quotas remain unverified. Before real data, restore synthetic data in an isolated database and verify opening snapshots, confirmed movements, corrections/reversals, recurrence, account isolation, and deletion. The approved initial recovery objectives are RPO ≤24 hours and RTO ≤1 business day, subject to the restore drill. Keep account-deletion tombstones in a separate durable registry outside restorable backups for at least 14 days; replay all tombstones before restored data is accessible. A downloadable user export is not an automatic backup.

## Reliability and tests

- Surface API outages, cache failures, free-tier quota/paused-project errors, PostgreSQL constraint/transaction errors, and conflicts explicitly.
- Never return an empty successful list when the API/storage failed.
- Test online CRUD, API outage, stale cache, duplicate replay, restart with pending outbox, expired Supabase session, version conflict, import validation, and account switching. Active Auth/API and database integration tests use local Supabase; offline outbox scenarios remain deferred until offline support is approved.
- Verify offline queue behavior in real browser tests once the offline phase is implemented.

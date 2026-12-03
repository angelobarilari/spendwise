# Server Storage and Offline Cache — Spendwise

## Source of truth

Cloud Firestore Standard behind the authenticated Firebase Functions API is authoritative for wallets, transactions, recurrence series, and account data. The browser reads and writes through the API; it never connects to Firestore. Use UID-scoped paths, server-side ownership checks, reviewed indexes, and transactions for related changes. Adjustment records are stored beneath their original transaction and include an owner UID for the bounded collection-group export query.

## Why IndexedDB and Dexie remain

The online MVP does not require IndexedDB. If later user research justifies offline support, IndexedDB is a native browser database and Dexie makes structured storage/schema upgrades easier to express. Dexie would be a local cache and durable sync outbox—not the primary database, account system, synchronization service, or backup. Do not use the Firebase client Firestore SDK as a parallel write path.

Cache only the signed-in user's records needed by the app. Partition records by account, clear sensitive cache on logout/account switch according to the reviewed policy, and keep the sync cursor and mutation outbox explicit. Avoid caching financial API responses through generic service-worker or HTTP caches.

## Offline mutation lifecycle

1. Validate the user action locally and assign a stable client mutation ID.
2. Persist the action in the Dexie outbox and show a clear pending-sync state.
3. When authenticated connectivity is available, submit the mutation with its idempotency key and expected entity version.
4. On acknowledgement, apply the server record/version to cache and mark the outbox entry complete.
5. On a conflict or domain rejection, retain the user draft, explain the reason, and require resolution; do not silently drop it.
6. On expired authentication, pause replay until the account is reauthenticated. Network status alone is not proof the API is reachable.

Use bounded retries with backoff for transient failures. Do not retry validation/authorization errors as though they were connectivity failures. Pending local actions can be lost if the browser profile is erased before they reach the server.

## Export, import, and backups

Authenticated format-version-2 export includes the wallet, up to 400 transactions, recurrence series, and correction/reversal audit records. Import remains backward-compatible with version 1 and validates cross-record references before writes. The combined transaction, recurrence, and adjustment count is capped at 498 to fit the wallet, data, and audit metadata into one Firestore transaction (500 writes); over-limit export/import fails explicitly rather than silently dropping financial history. Import is permitted only for an empty account and rejected imports leave existing data untouched. Offer export before a user confirms account deletion. Never accept arbitrary objects or silently replace the account's data.

The approved pilot target is a daily backup with 14-day retention. Before real data, restore a synthetic backup in an isolated database and verify opening snapshots, confirmed movements, corrections/reversals, recurrence, account isolation, and deletion. The approved initial recovery objectives are RPO ≤24 hours and RTO ≤1 business day, subject to the restore drill. Keep account-deletion tombstones in a separate durable registry outside restorable backups for at least 14 days; replay all tombstones before restored data is accessible. Firestore backups/PITR and restore operations may incur extra charges. A downloadable user export is not an automatic backup.

## Reliability and tests

- Surface API outages, cache failures, quota errors, Firestore transaction/index errors, and conflicts explicitly.
- Never return an empty successful list when the API/storage failed.
- Test online CRUD, API outage, stale cache, duplicate replay, restart with pending outbox, expired Firebase token, version conflict, import validation, and account switching.
- Verify offline queue behavior in real browser tests once the offline phase is implemented.

# Server Storage and Offline Cache — Spendwise

## Source of truth

Cloud Firestore Standard behind the authenticated Firebase Functions API is authoritative for wallets, transactions, recurrences, and account data. The browser reads and writes through the API; it never connects to Firestore. Use UID-scoped paths, server-side ownership checks, reviewed indexes, and transactions for related changes.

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

Authenticated export downloads a versioned file generated from server-authoritative data. Import validates size, schema, fields, and ownership before preview and explicit confirmation; application writes use one transaction and return partial/rejected records explicitly if partial import is ever allowed. Never accept arbitrary objects or silently replace the account's data.

Google Cloud Firestore backups/PITR and a tested restore procedure are separate from user export and may incur extra charges. Verify retention, recovery point objectives, restore process, region, and cost before storing real financial data. A downloadable export is not an automatic backup.

## Reliability and tests

- Surface API outages, cache failures, quota errors, Firestore transaction/index errors, and conflicts explicitly.
- Never return an empty successful list when the API/storage failed.
- Test online CRUD, API outage, stale cache, duplicate replay, restart with pending outbox, expired Firebase token, version conflict, import validation, and account switching.
- Verify offline queue behavior in real browser tests once the offline phase is implemented.

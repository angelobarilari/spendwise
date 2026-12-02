# Data Model — Spendwise

## Server entities

- `Wallet`: id (stable UUID), ownerUid, name, openingBalanceMinor (integer minor units), snapshotAtUtc, snapshotLocalDateTime, timezoneAtSnapshot, currency (BRL, USD, EUR, or GBP in MVP), current IANA timezone, version, createdAt, updatedAt.
- `Category`: id, ownerUid, label/message identifier or user-authored label, type, sortOrder, version.
- `Transaction`: id (stable UUID), ownerUid, walletId, type (`income`/`expense`), expectedAmountMinor, confirmedAmountMinor? (required when `CONFIRMED`), dueDate (civil date), effectiveDate? (actual receipt/payment date), status (`PENDING`/`CONFIRMED`/`CANCELED`), confirmedAt?, sameDaySnapshotAcknowledgedAt? (required for a confirmed effective date equal to the snapshot's local date), categoryId?, recurrenceId?, occurrenceId?, note?, version, createdAt, updatedAt.
- `TransactionAdjustment`: id, ownerUid, walletId, transactionId, action (`CORRECT`/`REVERSE`), priorVersion, before/after financial values, actorUid, createdAt (server timestamp), idempotency key, optional reason. Append-only; a reversal links to and offsets the original confirmed movement.
- `Recurrence`: id, ownerUid, walletId, type, frequency, startDate, anchorDay/anchorDate, optional twice-monthly day pair, nextOccurrenceDate, endDate?, status, version.
- `Reserve`: id, ownerUid, walletId, amountMinor, label?, version, updatedAt.
- `Settings`: account-owned product preferences where cross-device behavior is needed; locale may remain a local UI preference.
- `AccountDeletion`: ownerUid, requestAt, lifecycle state, retry metadata, and completion time. Keep deletion tombstones outside restorable backups for at least the backup-retention period.

Store account documents under `/users/{uid}/...`; the API derives `uid` from a verified Firebase ID token. Never trust a request-supplied owner UID. Entity `version` supports optimistic concurrency. Stable IDs and client mutation IDs support safe future offline retries without creating duplicates.

## Approved domain invariants

Amounts use finite integer minor units with currency-specific precision; one wallet per user in P1, initially supporting BRL, USD, EUR, and GBP. No FX conversion is performed. For a confirmed transaction, `confirmedAmountMinor` is the authoritative amount and `effectiveDate` is the date used for actual cash flow; keep `expectedAmountMinor` to retain the original plan. A newly entered already-completed transaction is created as `CONFIRMED` with matching expected/confirmed amounts unless the user enters a different actual amount. The approved opening-snapshot and historical-entry boundary are specified in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).

Persist only transaction lifecycle states `PENDING`, `CONFIRMED`, and `CANCELED`. `OVERDUE` is a derived display state when status is `PENDING` and `dueDate` is earlier than the user's saved-timezone current date. Resolve it at read time using a server-derived local date; no scheduled daily job is required. A due-today item remains pending until explicitly confirmed. `CONFIRMED` requires a confirmed amount, effective date, and server-generated `confirmedAt`; only pending items can be rescheduled or canceled. A confirmed effective date before the snapshot's local date is invalid. If it equals that date, require and record explicit acknowledgement that the movement happened after the snapshot and is not included in its amount.

Use the IANA timezone saved on the account for “today,” due/overdue evaluation, and recurrence even while the user travels. A timezone change does not rewrite existing civil dates. Expected income never increases current balance before confirmation. Pending income and expenses may appear in dated forecasts at their due dates; use only the confirmed amount/effective date in actual balance history. Confirmation transitions the same transaction, replacing its forecast contribution rather than adding a duplicate. Pending expenses remain commitments; canceled records do not contribute to balance or forecast. Each recurring occurrence has a stable ID, and confirmation applies to one occurrence only.

The approved safe-to-spend projection uses current balance minus unpaid pending expenses due on or before the selected target date minus reserve. Include overdue unpaid expenses and bills due on the target date; do not count expected income as available cash. The default target is the earliest pending income strictly after account-local today, including a scheduled recurring occurrence. An overdue income is eligible again only after it is rescheduled to a future date. Daily budget counts today, excludes the target date, and rounds down in minor units. With zero eligible days, display no per-day amount; keep balance/deficit visible and ask for a future horizon.

The approved recurrence policy uses 7-day and 14-day civil intervals, two fixed day numbers (1–28) for twice-monthly, and an original monthly anchor clamped to each month's last day. Editing a series affects pending occurrences strictly after today; today's and overdue occurrences are edited individually. The current balance is derived from the opening snapshot, confirmed movements, append-only corrections, and linked compensating reversals; never erase the original confirmed record to void it.

## Server, cache, and storage

Cloud Firestore behind the authenticated Firebase Functions API is authoritative. Model document paths and indexes for bounded history/calendar queries; there are no SQL joins or migrations. Dexie/IndexedDB is not part of the online MVP; if added later, it stores a cache, sync cursor, and pending outbox mutations only, never the source of truth or a backup. Each offline mutation has a stable `clientMutationId` and `baseVersion`; the API rejects stale updates for explicit resolution.

Use bounded Firestore transactions for related writes and surface transaction failures explicitly. Authenticated export/import uses a versioned schema and complete validation before bounded server writes; restore must preserve the wallet snapshot and transaction history without applying cash movements twice. See [Storage](./STORAGE.md).

# Data Model — Spendwise

## Server entities

- `Wallet`: id (stable UUID), ownerUid, name, startingBalanceMinor (integer minor units), balanceAsOf (timestamped opening snapshot), currency (BRL, USD, EUR, or GBP in MVP), timezone, version, createdAt, updatedAt.
- `Category`: id, ownerUid, label/message identifier or user-authored label, type, sortOrder, version.
- `Transaction`: id (stable UUID), ownerUid, walletId, type (`income`/`expense`), expectedAmountMinor, confirmedAmountMinor? (required when `CONFIRMED`), dueDate (civil date), effectiveDate? (actual receipt/payment date), status (`PENDING`/`CONFIRMED`/`CANCELED`), confirmedAt?, categoryId?, recurrenceId?, occurrenceId?, note?, version, createdAt, updatedAt.
- `Recurrence`: id, ownerUid, walletId, type, frequency, startDate, anchorDay/anchorDate, optional twice-monthly day pair, nextOccurrenceDate, endDate?, status, version.
- `Reserve`: id, ownerUid, walletId, amountMinor, label?, version, updatedAt.
- `Settings`: account-owned product preferences where cross-device behavior is needed; locale may remain a local UI preference.

Store account documents under `/users/{uid}/...`; the API derives `uid` from a verified Firebase ID token. Never trust a request-supplied owner UID. Entity `version` supports optimistic concurrency. Stable IDs and client mutation IDs support safe future offline retries without creating duplicates.

## Invariants to finalize

Amounts use finite integer minor units with currency-specific precision; one wallet per user in P1, initially supporting BRL, USD, EUR, and GBP. No FX conversion is performed. For a confirmed transaction, `confirmedAmountMinor` is the authoritative amount and `effectiveDate` is the date used for actual cash flow; keep `expectedAmountMinor` to retain the original plan. A newly entered already-completed transaction is created as `CONFIRMED` with matching expected/confirmed amounts unless the user enters a different actual amount. The proposed opening-balance snapshot and historical-entry boundary are specified in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md) and still require approval.

Persist only `PENDING`, `CONFIRMED`, and `CANCELED`. `OVERDUE` is a derived display state when status is `PENDING` and `dueDate` is earlier than the user's local current date. Resolve it at read time using an explicit `asOfDate`; no scheduled daily job is required. A due-today item remains pending. `CONFIRMED` requires a confirmed amount, effective date, and server-generated `confirmedAt`; only pending items can be rescheduled or canceled. Correcting a confirmed financial value must be an explicit, version-checked correction, not a silent edit or cancellation.

Expected income never increases current balance before confirmation. Pending income and expenses may appear in dated forecasts at their due dates; use only the confirmed amount/effective date in actual balance history. Confirmation transitions the same transaction, replacing its forecast contribution rather than adding a duplicate. Pending expenses remain commitments; canceled records do not contribute to balance or forecast. Each recurring occurrence has a stable ID, and confirmation applies to one occurrence only.

The proposed safe-to-spend projection uses current balance minus unpaid pending expenses due on or before the selected target date minus reserve. Include overdue unpaid expenses; do not count expected income as available cash. The default target is the earliest future pending income, and a user-selected future horizon is required when none exists. Daily budget uses account-local civil dates, counts today, excludes the target date, and rounds down in minor units. With zero eligible days, display no per-day amount; show a deficit separately.

The proposed recurrence policy uses 7-day and 14-day civil intervals, two fixed day numbers (1–28) for twice-monthly, and an original monthly anchor clamped to each month's last day. Editing a recurrence affects future pending occurrences only. Do not finalize physical schema fields until the Phase 0 proposals have owner sign-off.

## Server, cache, and storage

Cloud Firestore behind the authenticated Firebase Functions API is authoritative. Model document paths and indexes for bounded history/calendar queries; there are no SQL joins or migrations. Dexie/IndexedDB is not part of the online MVP; if added later, it stores a cache, sync cursor, and pending outbox mutations only, never the source of truth or a backup. Each offline mutation has a stable `clientMutationId` and `baseVersion`; the API rejects stale updates for explicit resolution.

Use bounded Firestore transactions for related writes and surface transaction failures explicitly. Authenticated export/import uses a versioned schema and complete validation before bounded server writes; restore must preserve the wallet snapshot and transaction history without applying cash movements twice. See [Storage](./STORAGE.md).

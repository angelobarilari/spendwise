# API and Persistence Contracts — Spendwise

## Transport and authority

The planned MVP uses an authenticated HTTPS REST API at `/api/v1`, hosted by Firebase Cloud Functions v2 with Express routing. Shared Zod schemas and inferred DTO types live in `packages/contracts/`; the OpenAPI contract is generated from them. The frontend obtains a Firebase ID token and sends it as `Authorization: Bearer <token>` through one typed native `fetch` adapter, with TanStack Query managing remote state. The backend verifies the token with Firebase Admin, validates payloads with the shared Zod schemas, and accesses Firestore. The browser never accesses Firestore directly.

All wallet and transaction routes require a verified Firebase account; the public calculator must not read or write saved records. Derive the owner UID from the verified token, never from request data. API errors use `{ requestId, code, message, fieldErrors? }`; do not expose Firestore internals, stack traces, or another account's record existence.

## Core routes

- `GET /api/v1/wallet` — return the authenticated account's single MVP wallet.
- `PATCH /api/v1/wallet` — update allowed settings, including the saved IANA timezone, using an expected version; timezone changes never rewrite existing civil dates.
- `GET /api/v1/transactions?from=&to=&status=&cursor=` — bounded, account-scoped history. Persisted status filters are `PENDING`, `CONFIRMED`, and `CANCELED`; `OVERDUE` is a read-time filter derived from pending status, due date, and the server-derived account-local current date. Responses include persisted `status`, derived `displayStatus`, and the evaluated local date; callers cannot spoof the date used for overdue state.
- `POST /api/v1/transactions` — create with `Idempotency-Key`; supports a pending plan or an already completed transaction. Stable client IDs may support safe online retries; P1 does not accept offline writes.
- `PATCH /api/v1/transactions/:id` — edit pending details or permitted non-financial confirmed details using the expected version; stale updates return 409 with conflict metadata.
- `POST /api/v1/transactions/:id/confirm` — transition a pending item to confirmed with actual amount and effective date; require `Idempotency-Key` and expected version.
- `POST /api/v1/transactions/:id/reschedule` — change a pending item's due date with expected version and `Idempotency-Key`.
- `POST /api/v1/transactions/:id/cancel` — cancel a pending item with expected version and `Idempotency-Key`; confirmed items require an explicit correction, never silent cancellation.
- `POST /api/v1/transactions/:id/corrections` — explicitly correct or void a confirmed financial movement with expected version and `Idempotency-Key`. Corrections append before/after audit values; voiding appends a linked compensating reversal and preserves the original transaction.
- No general hard-delete route for financial transactions. Cancel pending items, correct confirmed items, or append a reversal for an erroneous confirmation.
- `POST /api/v1/recurrences` and `PATCH /api/v1/recurrences/:id` — preserve past occurrences when editing a series.
- `GET /api/v1/financial-overview?targetDate=YYYY-MM-DD` — derive commitments, safe-to-spend, and projection from authorized inputs. The server independently derives account-local today; callers can select a target but cannot spoof today.
- `GET /api/v1/calendar?from=&to=` — return bounded actual and forecast events.
- `GET /api/v1/account/export` — authenticated, versioned export. The current implementation returns the wallet and up to 400 transactions; larger accounts receive `413` until a paginated export format is implemented.
- `POST /api/v1/account/import` — authenticated version-1 import. Require `confirmImport: true`, validate the complete payload (including unique transaction IDs and wallet-currency consistency) before writes, and create the wallet, transactions, and metadata-only audit record atomically. The current implementation only imports into an account with no wallet or transactions; an occupied account receives `409` and is not changed. The 400-transaction limit keeps the operation within Firestore transaction write limits.
- `POST /api/v1/account/deletion` — require recent authentication, offer export before confirmation, then immediately block access and start a resumable, idempotent deletion job.

Never accept a client-computed balance as authoritative.

The Phase 2 export/import endpoints are owner-scoped by the verified Firebase ID token. Import does not accept a UID from the request and does not merge or replace existing records. Rejected imports do not modify Firestore. The audit entry records the action, format version, transaction count, request ID, and server timestamp, not the exported financial payload.

The overview uses the selected target income/date and saved account timezone. It includes overdue unpaid expenses and expenses due on the target date in commitments, excludes expected income from current cash, and labels expected forecast events separately. The automatic income target is the earliest pending income strictly after account-local today; an overdue income becomes eligible again only after rescheduling to a future date. If the selected target leaves zero eligible days, return an explicit no-eligible-days state, keep balance/deficit visible, and do not divide by zero. Phase 1 must freeze and test the response schema.

## Offline synchronization contract

The offline phase uses the same API and data validation, not a separate database protocol.

- `GET /api/v1/sync/changes?cursor=` — return account-scoped changes and deletion tombstones after an opaque cursor, plus the next cursor.
- `POST /api/v1/sync/operations` — submit a bounded batch of queued mutations. Each operation carries a stable `clientMutationId`, entity ID, action, payload, and `baseVersion`.
- The server records mutation IDs for idempotency, validates account ownership and domain rules, and applies bounded Firestore transactions where atomicity is required.
- The response separates accepted operations from conflicts and validation failures. The client removes an outbox item only after a definitive acknowledgement.
- A stale `baseVersion` returns a conflict; do not silently use last-write-wins. The UI must preserve both versions until the user resolves the conflict.
- Cursors and mutation IDs are account-scoped; reset or rotate local sync state on account changes.

## Example request

```http
POST /api/v1/transactions
Content-Type: application/json
Idempotency-Key: 6c2d...
```

```json
{
  "id": "5168e843-4304-49d5-920d-65568a1ac183",
  "type": "expense",
  "description": "Electricity",
  "expectedAmountMinor": 8450,
  "currency": "BRL",
  "dueDate": "2027-01-20",
  "status": "PENDING"
}
```

For a transaction already received/paid after the wallet's tracking baseline, create it as `CONFIRMED` and include `confirmedAmountMinor` and `effectiveDate`; the server sets `confirmedAt`. Reject effective dates before the opening snapshot's local date. On the same local date, require an explicit acknowledgement that the movement occurred after the snapshot and is not included in its amount, and record the acknowledgement. Pre-snapshot cash movements are represented by the opening balance and must not be counted again. An older unpaid bill may be created as pending and confirmed when paid after the snapshot. A confirmation request may prefill the actual amount from `expectedAmountMinor`, but the client must submit the user's explicit confirmation. The response includes persisted `status`, derived `displayStatus` (`OVERDUE` where applicable), authoritative amounts, `version`, and server timestamps. Expected and confirmed amounts remain distinct when they differ.

Confirmation is a single atomic transition of the existing transaction. A repeated idempotency key with the same canonical payload returns the original result even if the first response was lost; a different payload under the same key conflicts. Stale versions conflict. Canceled items cannot be confirmed, and confirmed items cannot be canceled. `PATCH` cannot bypass confirm/reschedule/cancel/correction commands by directly changing lifecycle state. Reschedule/cancel only apply to pending records. Due and overdue are evaluated using the server's current date in the user's saved account timezone. Partial settlements are excluded from P1. Corrections are explicit, version-checked, idempotent, and append-only; the corrected effective date must still satisfy the opening-snapshot boundary, including same-day acknowledgement. Voiding a mistaken confirmation appends a linked compensating reversal without deleting or rewriting the original.

Account deletion requires recent authentication. Before confirmation, offer an export. On confirmation, block account access immediately and begin an idempotent, resumable server-side deletion; delete active records within 7 days and retain backups for 14 days. Deletion tombstones must be kept outside restorable backups and applied before restored data is made accessible.

## Validation and tests

Zod validates external values at runtime; TypeScript types alone are insufficient. Validate both requests and response DTOs against schemas in `packages/contracts/`. Firestore Security Rules deny direct client access, but Firebase Admin bypasses those rules; authorization must be enforced in every API handler. Test owner isolation, invalid expected/confirmed amounts and dates, same-day opening-snapshot acknowledgement, duplicate confirmation/reschedule/cancel/correction/reversal keys including lost-response retries, stale versions, overdue date derivation, timezone changes without rewriting civil dates, cursor isolation, partial batch failures, expired/revoked Firebase tokens, deletion job retries/tombstone replay, Firestore transaction behavior, and error mapping with the Firebase Emulator Suite.

## Contract and error guarantees

Validate both requests and responses at runtime. Keep shared Zod schemas, generated OpenAPI, and the typed frontend adapter synchronized; a contract change updates all three and adds a focused test. The server is authoritative for ownership, derived balances, and lifecycle transitions.

Use the stable error envelope `{ requestId, code, message, fieldErrors? }` with this status mapping: `400` malformed request, `401` missing/invalid/expired token, `403` authenticated but disallowed action, `404` missing or inaccessible resource without account enumeration, `409` stale version or idempotency conflict, `422` invalid domain input, `429` rate limit, and generic `500`/`503` server or temporary-service failure. Never include Firestore details, stack traces, token values, or private record contents in a response.

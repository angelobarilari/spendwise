# API and Persistence Contracts — Spendwise

## Transport and authority

The planned MVP uses an authenticated HTTPS REST API at `/api/v1`, hosted by Firebase Cloud Functions v2 with Express routing. The frontend obtains a Firebase ID token and sends it as `Authorization: Bearer <token>` through one typed native `fetch` adapter. The backend verifies the token with Firebase Admin, validates payloads with TypeBox, and accesses Firestore. The browser never accesses Firestore directly.

All wallet and transaction routes require a verified Firebase account; the public calculator must not read or write saved records. Derive the owner UID from the verified token, never from request data. API errors use `{ requestId, code, message, fieldErrors? }`; do not expose Firestore internals, stack traces, or another account's record existence.

## Core routes

- `GET /api/v1/wallet` — return the authenticated account's single MVP wallet.
- `PATCH /api/v1/wallet` — update allowed settings using an expected version.
- `GET /api/v1/transactions?from=&to=&status=&cursor=` — bounded, account-scoped history. Persisted status filters are `PENDING`, `CONFIRMED`, and `CANCELED`; `OVERDUE` is a read-time filter derived from pending status, due date, and the server-derived account-local current date. Responses include persisted `status`, derived `displayStatus`, and the evaluated local date; callers cannot spoof the date used for overdue state.
- `POST /api/v1/transactions` — create with `Idempotency-Key`; supports a pending plan or an already completed transaction. The client may submit a stable UUID for offline creation.
- `PATCH /api/v1/transactions/:id` — edit pending details or permitted non-financial confirmed details using the expected version; stale updates return 409 with conflict metadata.
- `POST /api/v1/transactions/:id/confirm` — transition a pending item to confirmed with actual amount and effective date; require `Idempotency-Key` and expected version.
- `POST /api/v1/transactions/:id/reschedule` — change a pending item's due date with expected version and `Idempotency-Key`.
- `POST /api/v1/transactions/:id/cancel` — cancel a pending item with expected version and `Idempotency-Key`; confirmed items require an explicit correction, never silent cancellation.
- `POST /api/v1/transactions/:id/corrections` — explicitly correct a confirmed financial value/date with expected version and idempotency key.
- `DELETE /api/v1/transactions/:id` — delete/archive only according to the retention decision; idempotent and owner-scoped. Do not use deletion as the confirmation/cancellation mechanism.
- `POST /api/v1/recurrences` and `PATCH /api/v1/recurrences/:id` — preserve past occurrences when editing a series.
- `GET /api/v1/financial-overview?asOf=YYYY-MM-DD` — derive commitments, safe-to-spend, and projection from authorized inputs.
- `GET /api/v1/calendar?from=&to=` — return bounded actual and forecast events.
- `GET /api/v1/account/export` — authenticated, versioned export.
- `POST /api/v1/account/import` — validate and preview; commit only after explicit confirmation and server-side validation.

Never accept a client-computed balance as authoritative.

The overview uses the selected target income/date and account timezone. It includes overdue unpaid expenses in commitments, excludes expected income from current cash, and labels expected forecast events separately. If the target date leaves zero eligible days, return an explicit no-eligible-days state rather than dividing by zero. Exact response fields are finalized after Phase 0 sign-off.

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

For a transaction already received/paid after the wallet's tracking baseline, create it as `CONFIRMED` and include `confirmedAmountMinor` and `effectiveDate`; the server sets `confirmedAt`. Pre-baseline cash movements are represented by the opening balance and must not be counted again. A confirmation request defaults the actual amount to `expectedAmountMinor` in the UI but sends the explicitly confirmed value. The response includes persisted `status`, derived `displayStatus` (`OVERDUE` where applicable), authoritative amounts, `version`, and server timestamps. Expected and confirmed amounts remain distinct when they differ.

Confirmation is a single atomic transition of the existing transaction. A repeated idempotency key returns the original result; stale versions conflict; canceled items cannot be confirmed and confirmed items cannot be canceled. `PATCH` cannot bypass the confirm/reschedule/cancel/correction commands by directly changing lifecycle state. Reschedule/cancel only apply to pending records. Due and overdue are evaluated using the server's current date in the user's account timezone. The Phase 0 recommendation excludes partial settlements and requires an append-only audit record for confirmed-record corrections; both need owner approval before implementation.

## Validation and tests

TypeBox validates external values at runtime; TypeScript types alone are insufficient. Firestore Security Rules deny direct client access, but Firebase Admin bypasses those rules; authorization must be enforced in every API handler. Test owner isolation, invalid expected/confirmed amounts and dates, duplicate confirmation/reschedule/cancel keys, stale versions, overdue date derivation, cursor isolation, partial batch failures, expired/revoked Firebase tokens, Firestore transaction behavior, and error mapping with the Firebase Emulator Suite.

## Contract and error guarantees

Validate both requests and responses at runtime. Keep TypeBox schemas, the OpenAPI contract, and the typed frontend adapter synchronized; a contract change updates all three and adds a focused test. The server is authoritative for ownership, derived balances, and lifecycle transitions.

Use the stable error envelope `{ requestId, code, message, fieldErrors? }` with this status mapping: `400` malformed request, `401` missing/invalid/expired token, `403` authenticated but disallowed action, `404` missing or inaccessible resource without account enumeration, `409` stale version or idempotency conflict, `422` invalid domain input, `429` rate limit, and generic `500`/`503` server or temporary-service failure. Never include Firestore details, stack traces, token values, or private record contents in a response.

# API and Persistence Contracts — Spendwise

## Transport and authority

The frontend authenticates with Supabase Auth and sends authenticated requests to the Deno Edge Function API, preserving the shared Zod/OpenAPI contract. PostgreSQL backs server-side operations; Supabase also generates a Data REST API, and direct table access is allowed only where grants, RLS, and domain rules make it safe. The browser must not bypass business workflows. See [SUPABASE_MIGRATION_PLAN.md](./SUPABASE_MIGRATION_PLAN.md).

Every public request, path/query parameter, and success-response shape—including wrapper objects such as wallet creation responses—must have one schema in the domain module under `packages/contracts/src/`. Frontend API adapters parse responses with those contracts; Edge Functions validate requests and construct/parse responses with the same contracts. Keep form-only schemas in `frontend/src/features/<feature>/schemas/`, route URL validators in `frontend/src/routes/schemas/`, and private Edge Function validators beside their operation. Do not duplicate public contracts in frontend API modules or Edge Function code.

All wallet and transaction routes require a verified authenticated account; the public calculator must not read or write saved records. Derive the owner ID from verified claims, never from request data. In the target, enforce account isolation in both the Edge Function and PostgreSQL RLS/grants. API errors use `{ requestId, code, message, fieldErrors? }`; do not expose provider/database internals, stack traces, or another account's record existence.

## Core routes

- `GET /api/v1/wallet`, `POST /api/v1/wallet`, and `PATCH /api/v1/wallet` — retrieve, create, or update the authenticated account's single MVP wallet. Create/update requests use an `idempotencyKey` in the validated JSON body; updates also use an expected version. Timezone changes never rewrite existing civil dates.
- `GET /api/v1/reserve` and `PATCH /api/v1/reserve` — retrieve or version-update the account's reserved amount.
- `GET /api/v1/financial-overview?targetDate=YYYY-MM-DD` — derive the authoritative balance, commitments, reserve, target, and daily budget.
- `GET /api/v1/transactions?from=&to=&status=` — bounded, account-scoped history. Persisted status filters are `PENDING`, `CONFIRMED`, and `CANCELED`; `OVERDUE` is a read-time filter derived from pending status, due date, and the server-derived account-local current date. Responses include persisted `status`, derived `displayStatus`, and the evaluated local date; callers cannot spoof the date used for overdue state. The API currently returns up to 400 records and responds `413` above that limit; cursor pagination is not implemented.
- `POST /api/v1/transactions` — create with a body `idempotencyKey`; supports a pending plan or an already completed transaction. Stable client IDs may support safe online retries; P1 does not accept offline writes.
- `GET /api/v1/transactions/:id` — return one owner-scoped transaction.
- `PATCH /api/v1/transactions/:id` — edit pending details using the expected version; stale updates return 409 with conflict metadata.
- `POST /api/v1/transactions/:id/confirm` — transition a pending item to confirmed with actual amount and effective date; require a body `idempotencyKey` and expected version.
- `POST /api/v1/transactions/:id/reschedule` — change a pending item's due date with expected version and a body `idempotencyKey`.
- `POST /api/v1/transactions/:id/cancel` — cancel a pending item with expected version and a body `idempotencyKey`; confirmed items require an explicit correction, never silent cancellation.
- `POST /api/v1/transactions/:id/corrections` — explicitly correct a confirmed financial movement with expected version and a body `idempotencyKey`. Corrections append before/after audit values.
- `POST /api/v1/transactions/:id/reversals` — append a linked compensating reversal for a confirmed movement; preserve the original transaction and permit only one reversal.
- No general hard-delete route for financial transactions. Cancel pending items, correct confirmed items, or append a reversal for an erroneous confirmation.
- `GET /api/v1/recurrences`, `POST /api/v1/recurrences`, and `PATCH /api/v1/recurrences/:id` — manage account-scoped series with optimistic versions and idempotent writes.
- `GET /api/v1/recurrences/:id/occurrences?from=&to=` — expand stable civil-date occurrence IDs over a maximum 3,660-day range and attach any existing transaction. Series updates affect pending occurrences strictly after account-local today; confirmed, overdue, and due-today records are not rewritten.
- The calendar view is composed by the frontend from the transaction and recurrence APIs; there is no dedicated `/api/v1/calendar` endpoint.
- `GET /api/v1/account/export` — authenticated version-2 export containing the wallet, bounded transactions, recurrence series, and correction/reversal audit records. The Supabase API retains a 498 combined-record ceiling as a conservative bound on atomic import/export payloads, not as a PostgreSQL transaction limit. Each record collection remains capped at 400; reconsider a higher aggregate bound only after measuring maximum-size payload and import latency.
- `POST /api/v1/account/import` — authenticated version-1 and version-2 import. Require `confirmImport: true`, validate the complete payload (including unique IDs, wallet-currency consistency, and adjustment links) before writes, and atomically create the wallet, records, and metadata-only audit entry. Version 1 remains accepted for backward compatibility. Import only works for an account with no wallet or transactions; an occupied account receives `409` and is not changed.
- `POST /api/v1/account/deletion` — requires recent authentication and schedules an idempotent deletion job. The worker blocks access and deletes account data; tombstone isolation/replay from backups remains an operational release gate documented in [SECURITY.md](./SECURITY.md).

Never accept a client-computed balance as authoritative.

The export/import endpoints are owner-scoped by the verified identity token. Import does not accept an owner ID from the request and does not merge or replace existing records. Rejected imports do not modify persisted state. The audit entry records the action, format version, transaction count, request ID, and server timestamp, not the exported financial payload. Version-2 exports preserve recurrence series and append-only correction/reversal history; version-1 imports remain supported.

The overview uses the selected target income/date and saved account timezone. It includes overdue unpaid expenses and expenses due on the target date in commitments, excludes expected income from current cash, and labels expected forecast events separately. The automatic income target is the earliest pending income strictly after account-local today; an overdue income becomes eligible again only after rescheduling to a future date. If the selected target leaves zero eligible days, return an explicit no-eligible-days state, keep balance/deficit visible, and do not divide by zero.

## Offline synchronization contract

The offline phase uses the same API and data validation, not a separate database protocol.

- `GET /api/v1/sync/changes?cursor=` — return account-scoped changes and deletion tombstones after an opaque cursor, plus the next cursor.
- `POST /api/v1/sync/operations` — submit a bounded batch of queued mutations. Each operation carries a stable `clientMutationId`, entity ID, action, payload, and `baseVersion`.
- The server records mutation IDs for idempotency, validates account ownership and domain rules, and applies bounded PostgreSQL transactions/RPC where atomicity is required.
- The response separates accepted operations from conflicts and validation failures. The client removes an outbox item only after a definitive acknowledgement.
- A stale `baseVersion` returns a conflict; do not silently use last-write-wins. The UI must preserve both versions until the user resolves the conflict.
- Cursors and mutation IDs are account-scoped; reset or rotate local sync state on account changes.

## Example request

```http
POST /api/v1/transactions
Content-Type: application/json
```

```json
{
  "id": "5168e843-4304-49d5-920d-65568a1ac183",
  "idempotencyKey": "6c2d...",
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

Zod validates external values at runtime; TypeScript types alone are insufficient. Validate both requests and response DTOs against schemas in `packages/contracts/`. Enable RLS and review grants on every exposed table; test that service-role credentials never reach the browser. Test owner isolation, invalid expected/confirmed amounts and dates, same-day opening-snapshot acknowledgement, duplicate confirmation/reschedule/cancel/correction/reversal keys including lost-response retries, stale versions, overdue date derivation, timezone changes without rewriting civil dates, cursor isolation, partial batch failures, expired/revoked Supabase sessions, deletion job retries/tombstone replay, PostgreSQL transaction behavior, and error mapping with the local Supabase stack. Core API/Auth/RLS paths have synthetic local coverage; OAuth, external email delivery, scheduler, and restore replay remain release gates.

## Contract and error guarantees

Validate both requests and responses at runtime. Keep shared Zod schemas, generated OpenAPI, and the typed frontend adapter synchronized; a contract change updates all three and adds a focused test. The server is authoritative for ownership, derived balances, and lifecycle transitions.

Use the stable error envelope `{ requestId, code, message, fieldErrors? }` with this status mapping: `400` malformed request, `401` missing/invalid/expired token, `403` authenticated but disallowed action, `404` missing or inaccessible resource without account enumeration, `409` stale version or idempotency conflict, `413` request/history limit exceeded, `422` invalid domain input, `429` authenticated account rate limit, and `500` unexpected server failure or `503` temporary dependency failure. Rate-limited responses include `Retry-After`; browser clients can read it on allowed origins. Authenticated requests are limited to 120 reads and 60 writes per account per fixed one-minute window. The health endpoint and unauthenticated Auth traffic are outside this API limit. JSON request bodies are capped at 512 KiB, which exceeds the measured 427,891-byte maximum import fixture. Never include Firebase/Supabase/PostgreSQL details, stack traces, token values, or private record contents in a response.

# Decisions and Open Questions — Spendwise

## Status

Phase 0 is being documented as a set of implementation-ready proposals. Product and platform direction already agreed in prior planning is separated below from financial, privacy, and operations details that still need the owner's sign-off. A proposal is not an approved product rule.

## Previously agreed product and platform direction

- Spendwise is a separate monorepo with `frontend/`, `backend/`, and documentation.
- Use an authenticated API backed by Firebase Functions v2 and Firestore; Firestore is authoritative, and the browser does not access it directly.
- Firebase Authentication identifies account owners. The backend derives the UID from a verified Firebase ID token and authorizes every operation.
- The online MVP is the priority. Dexie/IndexedDB and offline write replay are deferred and must not become a second source of truth.
- Use the Video Content Analyst baseline where compatible: React, Vite, strict TypeScript, Tailwind, TypeBox, native `fetch`, Lingui, Vitest, Testing Library, ESLint, and Prettier.
- English is the source locale and Brazilian Portuguese is the initial translation through Lingui. Locale, currency, and timezone are independent settings.
- Expected and confirmed financial movements must remain distinct. Income and expense confirmations, due reminders, rescheduling, cancellation of pending items, and actual-amount capture are in the planned MVP.
- Cross-account data isolation is mandatory. A UI route, client UID, or record ID is never authorization.
- Vercel for the frontend and Firebase for the API, authentication, and database are the planned hosting direction, not a deployment approval.

## Phase 0 proposals — owner sign-off pending

The detailed rules and worked examples are in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).

| Area | Recommended P1 default | Approval status |
| --- | --- | --- |
| Starting/current balance | Treat the onboarding amount as a timestamped opening snapshot; only movements after tracking begins change it. Do not backfill historical cash movements in the first release. | Pending |
| Planning horizon | Default to the earliest future pending income; let the user choose another future target date. Overdue expected income is not treated as received or as a future payday. | Pending |
| Day counting | Count today, exclude the target payday, and conservatively include unpaid bills due on the target date. If no eligible days remain, show no daily budget and ask for a future horizon. | Pending |
| Reserve and deficit | One earmarked reserve per wallet; subtract it once. Show a negative free balance as a separate deficit and never hide it behind a zero daily budget. | Pending |
| Partial receipt/payment | No partial-settlement workflow in P1. Confirm the amount actually received/paid; if the remainder is still expected, the user creates a separate pending transaction. | Pending |
| Corrections | Correct confirmed movements through an explicit, version-checked action with an append-only before/after audit record. Never silently edit or cancel confirmed history. | Pending |
| Recurrence | Weekly = every 7 civil days; biweekly = every 14; twice-monthly = two selected dates from 1–28; monthly = the original anchor day clamped to the month's last day. Series edits affect future pending occurrences only. | Pending |
| Authentication | Google and email/password for P1; require email verification for password accounts, support password recovery, revoke refresh tokens on account deletion/compromise, and never permit anonymous access to saved financial records. | Pending |
| Deletion/retention | Offer account deletion and delete the user's account-owned records server-side. Set the deletion deadline and backup-retention period only after privacy/legal and backup review. | Pending |
| Conflict handling | Use idempotency keys and entity versions. A repeated key with the same payload returns the original result; a different payload or stale version is an explicit conflict, never last-write-wins. | Pending |
| Offline state | P1 writes require API connectivity. `PENDING` is a planned financial movement, not an unsynchronized local write. Queue/cache states belong only to a separately approved offline phase. | Pending |
| Region and cost | Use `southamerica-east1` (São Paulo) as the initial candidate. Confirm Firestore location, Functions compatibility, transfer obligations, backups, and a spending limit before provisioning; budget alerts are not hard caps. | Pending |

## Owner approval checklist to close Phase 0

- [ ] Approve the opening-balance snapshot and historical-entry boundary, including the treatment of same-day movements already reflected in the snapshot.
- [ ] Approve target-income selection, day counting, payday-due bills, no-eligible-day display, reserve, and deficit behavior.
- [ ] Approve partial-payment scope and the audit behavior for corrections to confirmed transactions.
- [ ] Approve recurrence anchors, month-end clamping, twice-monthly dates, and series-edit rules.
- [ ] Approve authentication providers, recovery, token revocation, account deletion, and data-retention policy.
- [ ] Approve the Firebase region candidate, budget controls, and backup/restore expectations before creating cloud resources.
- [ ] Review the worked examples and user-facing language in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).

These are recommended defaults so technical spikes can be scoped; do not treat them as accepted until approved. Unresolved account lifecycle, data-boundary, or calculation choices block exposing real personal financial data.

## Deferred or excluded from P1

Offline mutation queues, open banking, automatic bank imports, multiple wallets, multiple currencies per account, credit/loans, payment processing, personalized recommendations, and push/email notifications are out of scope. Basic authenticated account export/import and in-app due confirmations remain planned. Each deferred feature needs a separate product, security, and cost review.

## Localization

Author product UI and source messages in English (`en`) and ship Brazilian Portuguese (`pt-BR`) as a selectable translation. Use Lingui for extraction/catalogs/React/Vite integration; use `Intl` for currency, number, and date formatting. Detect `pt-BR` from browser preferences when no choice is saved, fall back to English, and persist the locale preference locally only. Pin compatible Lingui versions at bootstrap. Details and QA are in [LOCALIZATION.md](./LOCALIZATION.md).

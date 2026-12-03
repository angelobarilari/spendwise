# Decisions and Operational Validation — Spendwise

## Status

The product owner approved the Phase 0 product and operating defaults below on 2026-12-02. The decisions and documentation are merged into `develop`; Phases 1–4 have implemented the approved local product flows. These rules are the source of truth for technical spikes and later implementation; do not silently change them. Remaining legal, pricing, and restore validation is required before using real financial data or provisioning production services.

## Approved product and platform direction

- Spendwise is a separate monorepo with `frontend/`, `backend/`, and documentation.
- Use an authenticated API backed by Firebase Functions v2 and Firestore; Firestore is authoritative, and the browser does not access it directly.
- Firebase Authentication identifies account owners. The backend derives the UID from a verified Firebase ID token and authorizes every operation.
- The online MVP is the priority. Dexie/IndexedDB and offline write replay are deferred and must not become a second source of truth.
- Use the Video Content Analyst baseline where compatible, enriched by the reviewed Jungle Gaming patterns: React, Vite, strict TypeScript, Tailwind CSS 4, TanStack Router/Query, Zod 4 shared contracts, React Hook Form, selected shadcn/Radix primitives, native `fetch`, Lingui, Biome for linting, Prettier for formatting, and Vitest/Testing Library.
- English is the source locale and Brazilian Portuguese is the initial translation through Lingui. Locale, currency, and timezone are independent settings.
- Expected and confirmed financial movements remain distinct. Income and expense confirmations, due reminders, rescheduling, pending cancellation, actual-amount capture, corrections, and voiding erroneous confirmations are implemented in the online product.
- Cross-account data isolation is mandatory. A UI route, client UID, or record ID is never authorization.
- Vercel for the frontend and Firebase for the API, authentication, and database are the planned hosting direction, not a production deployment approval.
- The technology adoption/exclusion rationale is in [TECHNOLOGY_DECISIONS.md](./TECHNOLOGY_DECISIONS.md). Axios and Socket.IO are intentionally excluded from P1; Phase 1 compatibility spikes are complete and the selected dependencies are consolidated in the root workspace.

## Approved financial and account rules

Detailed calculations and acceptance examples are in [FINANCIAL_RULES.md](./FINANCIAL_RULES.md).

| Area | Approved P1 rule |
| --- | --- |
| Opening balance | Save the amount, exact UTC snapshot instant, local date/time, and IANA timezone. Block confirmed cash movements with an effective date before the snapshot's local date. A confirmed movement on that same date requires explicit acknowledgement that it happened after the snapshot and is not already reflected in the opening amount. |
| Historical bills | Do not backfill completed pre-snapshot cash movements. An older unpaid bill may be entered as pending and confirmed when it is actually paid after the snapshot. |
| Planning horizon | Use the earliest pending income with a date strictly after account-local today, including a scheduled recurring occurrence. Allow another future target date. If none exists, ask for a date. Overdue income stays pending/“Needs confirmation”; it can be a target again only after rescheduling to a future date. |
| Day counting | Count today and exclude the target date. Include overdue unpaid bills and bills due on the target date. If the selected target is today and there are zero eligible days, hide the daily amount, retain balance/deficit, and ask for a future date. |
| Reserve and deficit | One earmarked reserve per wallet, subtracted once. With eligible days and negative free balance, show R$ 0.00/day and “R$ X short to cover bills and reserve.” Round down in minor units and leave the remainder in free balance. |
| Partial receipt/payment | Defer partial-settlement workflow. Confirm the actual amount received/paid and retain the expected amount. If a remainder is still expected, create a separate pending transaction. Label the input “Amount received” or “Amount paid.” |
| Corrections and voids | Correct a confirmed movement through an explicit, version-checked action and append-only before/after audit (actor UID, server time, optional reason). Void a mistaken/duplicate confirmation through a separate action that adds a linked compensating reversal; preserve the original confirmed record and audit history. A normal cancellation applies only to pending items. |
| Recurrence | Weekly every 7 account-local civil days; biweekly every 14; twice-monthly on two distinct selected days 1–28; monthly from the original anchor, clamped to month-end and restored in following months. Series edits affect pending occurrences strictly after today. Today's and overdue occurrences must be edited individually. |
| Timezone | Use the IANA timezone saved on the account for “today,” due/overdue evaluation, and recurrence dates, even while traveling. Changing the account timezone does not rewrite any stored civil dates. |
| Authentication | Google and email/password for P1. Require verified email for password accounts; provide email password recovery; require recent authentication to delete an account. Revoke sessions and make the backend deny access on compromise or deletion. Public calculators remain usable without an account. |
| Deletion/retention | Offer export before deletion confirmation. Once confirmed, block account access immediately and start a resumable, idempotent server-side deletion. Remove active account data within 7 days; retain backups for 14 days. Keep deletion tombstones outside restorable backups and apply them before any restored database is reopened. |
| Conflicts/idempotency | Use idempotency keys and entity versions. Retrying the same key and payload returns the original result, including after a lost response. Reusing the key with a different payload or submitting a stale version returns an explicit conflict. Preserve the user's draft and let them compare with the current version before retrying. |
| Offline state | P1 writes require API connectivity. On outage, retain the form and show “Change not saved yet.” `PENDING` means a planned financial movement, not an unsynchronized write. Dexie and an outbox are deferred. |
| Region | Use `southamerica-east1` (São Paulo) for the initial Firestore Standard and Functions v2 deployment. Current public documentation lists the region for both products; verify exact regional cost and data-processing obligations before provisioning. |
| Pilot cost controls | Use emulators in early phases. Use R$ 50/month as the initial pilot budget reference; configure alerts at 50%, 80%, and 100%, `minInstances: 0`, and set the initial maximum instance count after load testing. Review spend at 80% before expanding the pilot. Alerts are not a hard spending cap. |
| Backup/recovery | Daily backups with 14-day retention. Before real data, restore a synthetic backup in an isolated database and verify balances, transactions, recurrence, account isolation, and deletion tombstones. Initial pilot objectives: no more than 24 hours of data loss (RPO) and recovery within one business day (RTO), subject to a successful restore drill. |

## Phase 0 completion and remaining validation

The product rules and worked examples are approved; no owner product-decision gate remains open. Phase 1 technical spikes have confirmed Node.js 22 support and public regional compatibility for São Paulo. Firebase's current documentation lists `southamerica-east1` for both Cloud Firestore and 2nd-generation Cloud Functions. Scheduled Firestore backups support daily recurrence and retention periods up to 14 weeks, so the approved 14-day retention is technically available. See [Cloud Functions regions](https://firebase.google.com/docs/functions/locations), [Firestore locations](https://firebase.google.com/docs/firestore/locations), [Firestore backups](https://firebase.google.com/docs/firestore/backups), and [Firebase pricing](https://firebase.google.com/pricing). The following operational checks remain:

- [x] Verify Firebase Functions supports Node.js 22 and that Firestore Standard and Functions v2 both list `southamerica-east1`.
- [ ] Estimate actual regional service costs with representative workload assumptions; Firebase pricing and free quotas vary by service/region, and Blaze usage is not capped by budget alerts.
- [ ] Review privacy/legal obligations for data residency, account deletion, and the proposed retention periods.
- [ ] Load-test the pilot instance limit and verify billing alerts in an authorized Firebase project; do not treat alerts as spending caps.
- [ ] Complete an isolated restore drill, including replaying deletion tombstones before restored data is accessible.
- [x] Prove the same-day snapshot acknowledgement, idempotent retry, correction, and compensating-reversal rules with synthetic Emulator Suite tests.

These are implementation/operations checks, not unresolved product choices. Production provisioning and real-user data remain blocked until the relevant checks pass.

Phase 4 implements account deletion, but the current `accountDeletions` tombstones are stored in the same Firestore instance as the backed-up account data. This does not meet the approved requirement to keep tombstones outside restorable backups; externalize tombstones or prove authoritative replay before reopening restored data.

## Deferred or excluded from P1

Offline mutation queues, open banking, automatic bank imports, multiple wallets, multiple currencies per account, credit/loans, payment processing, personalized recommendations, and push/email notifications are out of scope. Basic authenticated account export/import, in-app due confirmations, and account deletion are implemented locally in Phase 4; release and restore gates still apply. Each deferred feature needs a separate product, security, and cost review.

## Localization

Author product UI and source messages in English (`en`) and ship Brazilian Portuguese (`pt-BR`) as a selectable translation. Use Lingui for extraction/catalogs/React/Vite integration; use `Intl` for currency, number, and date formatting. Detect `pt-BR` from browser preferences when no choice is saved, fall back to English, and persist the locale preference locally only. Lingui dependencies and catalog workflow are implemented; details and QA are in [LOCALIZATION.md](./LOCALIZATION.md).

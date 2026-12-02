# Decisions and Open Questions — Spendwise

## Recommended baseline

- One wallet and an authenticated API-backed MVP; Firebase Functions v2 + Firestore is the source of truth for saved financial records.
- Firebase Authentication supplies identity; the backend derives ownership from verified ID tokens and direct browser Firestore access is denied.
- Dexie/IndexedDB is deferred; if added, it is a synchronized cache/outbox, not the authoritative store.
- Currency is selectable in P1: initially BRL, USD, EUR, and GBP with currency-specific minor-unit precision; no currency conversion. English source messages and pt-BR translation.
- Persist transaction states as `PENDING`, `CONFIRMED`, and `CANCELED`. Derive the display state `OVERDUE` at read time when a pending due date is before the user's local date; do not run a daily update job.
- Both income and expense confirmations use the same lifecycle. `Not yet` leaves a transaction pending; reschedule changes its due date; cancel applies only to pending items. Confirmation captures the actual amount/date and recalculates the plan.
- Expected income may appear in a date-based forecast but never increases current balance or available cash until confirmed. Confirmation updates the original record, not a second transaction.
- On app entry, surface due items through a dismissible in-app confirmation dialog (at most once per transaction per session) and a persistent “Needs confirmation” area. Push/email reminders are not part of P1.
- No bank aggregation or analytics of amounts in the first cut.
- Safe-to-spend rules are proposals; confirm semantics before implementation.
- Stack details are in [TECH_STACK.md](./TECH_STACK.md); exact versions await bootstrap.
- Vercel frontend + Firebase Functions/Firestore is the selected hosting direction, subject to security, privacy, backup, region, billing, and cost review.

## Decisions required before finalizing calculations and API

1. Select Firebase Authentication providers, account recovery, token revocation, and account deletion behavior.
2. How is the target payment selected when several expected or irregular incomes exist?
3. Does today count as a spending day? Is payday excluded?
4. Is the reserve fixed or goal-based; how should the daily budget appear when commitments make the balance negative?
5. What audit information is required when correcting a previously confirmed movement?
6. How should partial payments be represented? They are out of scope until this decision is made.
7. Does biweekly recurrence mean fixed days, a 14-day interval, or two dates per month?
8. How can a series be edited/canceled without rewriting past occurrences?
9. Decide whether offline mutation support is justified after the online MVP; if so, define order, conflict resolution, and pending-write labels.
10. Select the Firebase region and verify privacy obligations, backups, restore, billing, and per-product cost controls.

## Excluded from MVP

Offline mutation queue, open banking, automatic bank imports, multiple wallets, credit/loans, personalized recommendations, and push/email notifications. P0 calculators need no account/API; Firebase-backed persistent records arrive in P1. In-app due confirmations are part of P1; offline sync is a later gated phase. Each excluded feature requires separate security research, authorization, legal requirements, and budget; never assume an integration is available.

## Localization decision

Author product UI and source messages in English (`en`) and ship Brazilian Portuguese (`pt-BR`) as a selectable translation. Use Lingui for extraction/catalogs/React/Vite integration; use `Intl` for currency, number, and date formatting. Detect `pt-BR` from browser preferences when no choice is saved, fall back to English, and persist the locale preference locally only. Pin compatible Lingui versions at bootstrap. Details and QA are in [LOCALIZATION.md](./LOCALIZATION.md).

# Frontend — Spendwise

## Routes

- `/`: indexable landing page.
- `/tools/:tool?`: public calculator hub with dedicated daily-budget, purchase-impact, financial-runway, and payment-delay routes. Keep `/calculator` only as a legacy redirect if required.
- `/dashboard`: safe-to-spend, daily budget, next payment, and projection.
- `/transactions`: filter movements by type and state; provide Add transaction and Edit transaction dialogs.
- `/calendar`: forecast income and bills.
- `/reports`: category summary.
- `/account`: sign-in/session state, export/import, and account deletion.

Use TanStack Router for the SPA, including typed route params and validated, non-sensitive search state. Wallet and transaction routes require an authenticated account. Keep the public calculator independent where possible; never treat route guards as API authorization. Keep balances, transaction amounts/dates, notes, category/merchant details, and private IDs out of URLs.

## Module organization

Follow [MONOREPO_STRUCTURE.md](../MONOREPO_STRUCTURE.md): `app/` owns router/providers/session startup, `routes/` stays thin and composes screens, and `features/` owns domain-specific components, client API operations, and Query hooks. Keep generic accessible primitives in `components/ui/`, shared shells in `components/layout/`, and transport/query infrastructure in `lib/`. Feature components receive typed data/actions and render presentation; use focused controllers to coordinate genuinely complex flows, not as a mandatory layer for every page. Co-locate focused component tests with their feature and avoid empty or speculative folders.

## State and UI behavior

Use TanStack Query for remote API state and one typed native `fetch` adapter for transport. Use React Hook Form with the Zod resolver for substantial transaction/account forms; keep calculations in pure modules and local dialog state local. Derive dashboard/chart data from server records; distinguish forecast and actual in every total. For the online MVP, represent loading, empty, API error, saving/saved, conflict, invalid input, negative safe-to-spend, and success states explicitly. Private query keys include the authenticated UID and query inputs; clear and cancel private cache on logout/account switch. Stale-cache and pending-sync states are deferred unless offline support is separately approved; `PENDING` means a planned financial movement, not an unsynchronized write.

### Add and edit transaction

The central add action opens an **Add transaction** modal with Income/Expense selection, amount, category, date, optional description, and recurrence controls. Let the user choose whether it is planned (`PENDING`) or already received/paid (`CONFIRMED`); confirmed creation records an effective date and actual amount. Do not backfill pre-baseline cash movements into the opening balance. Use a modal on desktop and a mobile sheet/full-screen dialog on narrow screens. The Edit transaction dialog is prefilled and adapts fields/actions to the persisted state. Editing a pending item changes its expected plan; changing confirmed financial data uses an explicit correction confirmation.

### Opening balance and same-day movements

On onboarding, capture the opening amount, exact snapshot time, local date/time, and saved IANA timezone. Do not let users add a confirmed cash movement with an effective date before the snapshot's local date. For a confirmed movement on that same date, require an explicit acknowledgement that it happened after the snapshot and is not included in the opening amount; send and audit this acknowledgement with the write. Older unpaid bills may be entered as pending and confirmed when paid after the snapshot. A travel-related timezone change does not rewrite saved civil dates.

### Due-date confirmation

On or after the due date, pending items appear in a visible Dashboard/Transactions “Needs confirmation” / “Precisa de confirmação” area. A due-today income remains pending and is not included in current balance until the user confirms receipt. An overdue expected income is not the planning target; it may become the target again only after rescheduling to a future date. On app entry, show a dismissible dialog for each due item at most once per transaction per session; keep navigation available and retain dismissed items in the list. Opening an item presents the confirmation prompt: “Did you receive this income?” or “Did you pay this expense?” Confirm with the actual amount (prefilled from the expected amount) and effective date. “Not yet” closes the prompt and leaves the item pending; “Reschedule” changes its due date; “Cancel” cancels only a pending item. A changed actual amount is retained alongside the expected amount. Confirmation updates the same transaction and refreshes current balance, daily budget, runway, calendar, and forecast from the API response.

### Correct and void confirmed movements

Keep the original confirmed transaction visible in history. “Correct transaction” opens an explicit review of the before/after amount or effective date and requires confirmation; “Void incorrect transaction” requires a separate confirmation and records a linked compensating reversal. Both actions preserve the user's reason if supplied, use the expected version and idempotency key, and show a conflict rather than silently overwriting a newer change. Never present voiding as ordinary pending cancellation or delete the original record.

### Dashboard wording, locale, and connectivity

Use the English source label “Estimated available per day” with the selected horizon and day count below it (for example, “Until Dec 22 · 7 days”); provide the reviewed pt-BR translation “Estimativa disponível por dia” and “Até 22 de dezembro · 7 dias.” When free balance is negative and eligible days remain, show zero per day with the localized equivalent of “{amount} short to cover bills and reserve” / “Faltam {amount} para cobrir as contas e a reserva.” Store locale and saved account timezone as independent settings. If the API is unavailable during a write, retain the form and explicitly show “Change not saved yet” / “Alteração ainda não salva”; do not imply that the change was saved or queued offline.

For account deletion, require recent authentication, offer an export before final confirmation, and explain that access is blocked immediately while server-side deletion proceeds. The product-level target is active data deletion within 7 days; do not imply backup copies disappear immediately.

`OVERDUE` is a derived display state, not a persisted status. Render pending items due today as due today; render pending items with an earlier due date as overdue, using the server-derived local civil date in the saved account timezone, not the device's travel timezone. This is evaluated when data is read/refreshed, without a daily backend job. In-app reminders are in P1; push/email notifications are not required.

The locale selector changes messages and formatting, not stored values. Show assumptions for the target date and day count next to the daily budget. When no eligible days remain, explain that a future horizon is needed instead of showing a misleading per-day amount. Avoid charts that obscure uncertainty or suggest that forecasts are guaranteed.

## Accessibility and responsive layout

Mobile navigation uses a clear new-transaction action; desktop may use a side menu. Support keyboard, visible focus, labels/errors, contrast, zoom, screen readers, and reduced motion. Check 390/768/1440 CSS-pixel widths and a real mobile browser before release. No Figma file is a prerequisite.

See the [screen reference guide](./SCREEN_REFERENCE_GUIDE.md) for asset roles, overlap, and the planned interaction sequence.

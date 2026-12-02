# Frontend — Spendwise

## Routes

- `/`: indexable landing page.
- `/tools/:tool?`: public calculator hub with dedicated daily-budget, purchase-impact, financial-runway, and payment-delay routes. Keep `/calculator` only as a legacy redirect if required.
- `/dashboard`: safe-to-spend, daily budget, next payment, and projection.
- `/transactions`: filter movements by type and state; provide Add transaction and Edit transaction dialogs.
- `/calendar`: forecast income and bills.
- `/reports`: category summary.
- `/account`: sign-in/session state, export/import, and account deletion.

Use React Router for the planned SPA. Wallet and transaction routes require an authenticated account. Keep the public calculator independent where possible; never treat route guards as API authorization.

## State and UI behavior

Keep forms/dialogs in component state, domain calculations in pure modules, and saved records behind one typed `fetch` API adapter. Derive dashboard/chart data from server records; distinguish forecast and actual in every total. For the online MVP, represent loading, empty, API error, saving/saved, conflict, invalid input, negative safe-to-spend, and success states explicitly. Stale-cache and pending-sync states are deferred unless offline support is separately approved; `PENDING` means a planned financial movement, not an unsynchronized write.

### Add and edit transaction

The central add action opens an **Add transaction** modal with Income/Expense selection, amount, category, date, optional description, and recurrence controls. Let the user choose whether it is planned (`PENDING`) or already received/paid (`CONFIRMED`); confirmed creation records an effective date and actual amount. Do not backfill pre-baseline cash movements into the opening balance. Use a modal on desktop and a mobile sheet/full-screen dialog on narrow screens. The Edit transaction dialog is prefilled and adapts fields/actions to the persisted state. Editing a pending item changes its expected plan; changing confirmed financial data uses an explicit correction confirmation.

### Due-date confirmation

On or after the due date, pending items appear in a visible Dashboard/Transactions “Needs confirmation” area. On app entry, show a dismissible dialog for each due item at most once per transaction per session; keep navigation available and retain dismissed items in the list. Opening an item presents the confirmation prompt: “Did you receive this income?” or “Did you pay this expense?” Confirm with the actual amount (prefilled from the expected amount) and effective date. “Not yet” closes the prompt and leaves the item pending; “Reschedule” changes its due date; “Cancel” cancels only a pending item. A changed actual amount is retained alongside the expected amount. Confirmation updates the same transaction and refreshes current balance, daily budget, runway, calendar, and forecast from the API response.

`OVERDUE` is a derived display state, not a persisted status. Render pending items due today as due today; render pending items with an earlier due date as overdue, using the user's local civil date. This is evaluated when data is read/refreshed, without a daily backend job. In-app reminders are in P1; push/email notifications are not required.

The locale selector changes messages and formatting, not stored values. Show assumptions for the target date and day count next to the daily budget. When no eligible days remain, explain that a future horizon is needed instead of showing a misleading per-day amount. Avoid charts that obscure uncertainty or suggest that forecasts are guaranteed.

## Accessibility and responsive layout

Mobile navigation uses a clear new-transaction action; desktop may use a side menu. Support keyboard, visible focus, labels/errors, contrast, zoom, screen readers, and reduced motion. Check 390/768/1440 CSS-pixel widths and a real mobile browser before release. No Figma file is a prerequisite.

See the [screen reference guide](./SCREEN_REFERENCE_GUIDE.md) for asset roles, overlap, and the planned interaction sequence.

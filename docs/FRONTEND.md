# Frontend — Spendwise

## Routes

- `/`: public landing page.
- `/tools`: public calculator hub.
- `/tools/:toolId`: dedicated daily-budget, purchase-impact, financial-runway, and payment-delay calculators.
- `/sign-in`, `/sign-up`, and `/forgot-password`: public authentication flows.
- `/app/dashboard`: safe-to-spend, daily budget, next payment, and projection.
- `/app/transactions`: filter movements by type and state; provide Add transaction and Edit transaction dialogs.
- `/app/calendar`: forecast income and bills from transaction and recurrence data.
- `/app/settings`: account settings, data export/import, and account deletion.

These paths are registered in `frontend/src/router.tsx`; the `/app` parent applies the authenticated route gate to its child screens. There are no `/reports`, `/account`, or `/calculator` routes in the current route tree.

Use TanStack Router for the SPA, including typed route params and validated, non-sensitive search state. Wallet and transaction routes require an authenticated account. Keep the public calculator independent where possible; never treat route guards as API authorization. Keep balances, transaction amounts/dates, notes, category/merchant details, and private IDs out of URLs.

## Module organization

For static UI content selected by a finite code or action union, use a typed `Record` (`satisfies Record<Union, Value>` for object maps) rather than a chain of conditional expressions; validate external strings with the canonical schema before lookup and provide a fallback. Keep simple binary choices conditional and reserve `switch` statements for distinct behavior or calculations.

Follow [MONOREPO_STRUCTURE.md](../MONOREPO_STRUCTURE.md): `app/` owns router/providers/session startup, `routes/` stays thin and composes screens, and `features/` owns domain-specific components, client API operations, and Query hooks. Put feature-local form/config schemas and inferred form values in `features/<feature>/schemas/`, never inline in React components; put URL parameter/search validators in `routes/schemas/`. Shared request/response and API parameter contracts and inferred DTOs belong in `packages/contracts/` and are consumed by both client and API. Do not duplicate transport schemas in frontend API modules. A feature may add `api/`, `components/`, `hooks/`, `schemas/`, `types/`, `utils/`, and a query-key factory as its needs arise; do not create unused template folders. Feature types describe feature-only UI/view models and must not duplicate transport or domain types. Financial calculations belong in `packages/domain/`, not feature utilities.

Keep generic accessible primitives in `components/ui/`, shared shells in `components/layout/`, cross-feature hooks in `hooks/`, and transport/query infrastructure plus cross-feature value adapters in `lib/`. Group shared adapters by domain (for example, money input parsing/formatting in `lib/money.ts` and civil-date display in `lib/date.ts`) and reuse them across features instead of duplicating conversion logic. Keep UI-specific adapters in the frontend; pure rules shared with the backend belong in `packages/domain/`. Feature `utils/` are for behavior unique to that feature. Feature code uses shared wrappers such as `Button`, `Label`, `Input`, `Select`, `Checkbox`, and `Textarea`; form selects fill their field and use the same fixed height as other controls, while compact navigation/filter selects explicitly opt out. The shared `Select` owns its chevron and right-side text spacing; feature call sites should not add duplicate icons. On mobile, keep the brand, locale control, and primary sign-in action within the viewport; stack landing-page calls to action until there is enough horizontal space. Native controls and direct Radix composition are centralized in `components/ui/`. A specialized native file input may remain in feature markup when a generic wrapper is unsuitable for its visually hidden browser file-picker behavior. Keep shared primitives domain-independent and style them consistently with Tailwind utilities. Feature components receive typed data/actions and render presentation; use focused controllers to coordinate genuinely complex flows, not as a mandatory layer for every page.

Keep each React component in its own implementation module; do not declare non-exported function components inside pages or other component files. Put feature-specific components under `features/<feature>/components/` and generic, domain-independent controls under `components/ui/`. Keep tightly related small components as separate files in the closest existing component folder rather than creating nested folders for trivial JSX fragments. Give behavior-bearing components their own kebab-case folder when they have meaningful logic or focused tests, and colocate their tests there (for example, `confirmation-form/ConfirmationForm.tsx` and `ConfirmationForm.test.tsx`). Route modules may contain one thin adapter component only when it binds validated route state to a feature screen. Inline trivial markup instead of making it a component; keep tests beside code, never in a test-only tree.

Prefer Tailwind/CSS media utilities for responsive presentation. A generic `hooks/use-media-query.ts` hook is appropriate only when JavaScript behavior itself must vary by viewport, such as selecting a desktop dialog or mobile sheet. If needed, implement it with `window.matchMedia` and `useSyncExternalStore`, clean up listeners, and test subscription changes; do not mirror CSS breakpoints in JavaScript without a behavioral reason. Avoid empty or speculative folders.

Keep non-trivial deterministic feature-data transformations out of page/component modules. Put feature-specific transformations in responsibility-named feature modules and colocate their unit tests; components should render UI, not serve as containers for non-visual data preparation. Small form initial-value construction and local event handlers may remain beside their owning component when tightly coupled.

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

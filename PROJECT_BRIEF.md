# Spendwise — Financial Planning for Unpredictable Income

Status: product brief and original scope proposal. Consult the current [frontend routes](./docs/FRONTEND.md) and [roadmap](./docs/ROADMAP.md) for implemented behavior and delivery status. Spendwise is a working brand, not a cleared trademark or verified domain.

## Vision and positioning

Spendwise helps freelancers, contractors, self-employed workers, and others with irregular or uncertain income make informed spending decisions before committing money.

**Core question:** How much can I spend before my next payment?

Supporting questions:

- Can I afford a purchase without compromising upcoming bills?
- How long could my available money last without additional income?
- What happens if an expected payment is late?
- On which future date might my cash flow become negative?

The product combines forward-looking spending decisions, irregular-income scenarios, low-friction public tools, and an optional saved financial plan. These are hypotheses, not validated differentiation or financial advice.

## Scope and release sequence

### P0 — Public validation release

- Landing page with product explanation, illustrative dashboard, and calls to action.
- A Free Tools page with four independently linkable calculators: daily budget, purchase impact, financial runway, and payment delay.
- English and Brazilian Portuguese, responsive accessible design, and public SEO metadata.
- Privacy-preserving first-party metrics and feedback; no signup prompt that implies saving is available before P1.
- Calculations run locally; financial inputs are not sent to analytics. No account or API is required for P0 tools.

### P1 — Authenticated MVP

- Supabase Auth is the planned provider for Google and email/password sign-in, verification, recovery, persistent sign-in, logout, and account deletion; current code still uses Firebase Auth until Phase 6.
- Onboarding for currency, starting balance, next expected income or horizon, future commitments, and reserve.
- One wallet; income, expenses, custom categories, dates, filters, and recurring transactions.
- Weekly, biweekly, monthly, and one-off income; future and recurring bills; distinguish `PENDING`, `CONFIRMED`, and `CANCELED` records. Show `OVERDUE` as a derived state for pending items whose due date has passed.
- Dashboard with daily budget, free/current balance, reserve, upcoming bills, runway, forecast, and quick actions.
- Financial Planner with predictive calendar and isolated scenarios.
- Settings for profile, locale, currency, export/deletion, and feedback. Keep basic category summaries in Transactions; no separate reports screen is required.
- Preserve a public calculator draft through signup only when the user explicitly chooses to save it; avoid asking for the same information twice.
- Persistent account writes require the authenticated API and an internet connection. Offline writes are not in P1.

### P2 — Only after validation

Savings goals, multiple wallets, multiple currencies per account, CSV import, advanced reports, push/email notifications, richer forecasting/recurrence, offline synchronization, and additional sign-in methods. Basic account export remains in P1. Bank integration, investment tracking, and AI are outside the initial MVP.

## Primary screens and routes

1. Landing — `/`
2. Free Tools — `/tools` and `/tools/:toolId` (daily budget, affordability, runway, and payment delay)
3. Authentication — `/sign-in`, `/sign-up`, and `/forgot-password`
4. Dashboard — `/app/dashboard`
5. Transactions — `/app/transactions`
6. Calendar — `/app/calendar`
7. Settings — `/app/settings`

This list reflects the current route tree; it does not imply a separate onboarding, reports, or planner route.

The Transactions screen provides an **Add transaction** modal with Income/Expense modes and an **Edit transaction** modal. On narrow screens these may become full-screen dialogs/sheets. Planned movements stay pending until confirmed; due and overdue items surface an in-app reminder asking whether income arrived or an expense was paid. Public calculator results remain usable without registration. Offer “Create account & save my budget” only when saving is implemented. Authenticated screens are private and non-indexable. Mobile uses bottom navigation with a central add-transaction action; desktop uses a sidebar. Loading, error, empty, confirmation, and responsive states are additional design work. See the [screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) for the PNG flow and overlap between the overview images.

## Financial calculation rules

Approved rules and worked examples are in [FINANCIAL_RULES.md](./docs/FINANCIAL_RULES.md). Phase 0 is closed; technical and operational validation remains in the roadmap before real financial data or production services are used.

### Shared conventions

- Store money as integer minor units with precision determined by ISO currency rules; do not assume every currency has two decimal places. Use exact arithmetic and explicit rounding.
- Initial supported currencies are BRL, USD, EUR, and GBP; no foreign-exchange conversion in the MVP. Confirm currency explicitly during onboarding.
- Use date-only values for due/effective dates and the IANA timezone saved on the account for “today,” due/overdue evaluation, and recurrence. Traveling does not change it; changing the account timezone does not rewrite stored civil dates.
- Save the opening amount, exact UTC snapshot instant, local date/time, and timezone. Reject confirmed cash movements dated before the snapshot's local date. On the same local date, require explicit confirmation that the movement happened after the snapshot and is not included in the opening amount.
- The approved spending horizon includes today and excludes the selected target date: `[today, targetDate)`. Show dates and day count; if there are no eligible days, show no daily amount, retain balance/deficit, and ask for a future horizon. Conservatively include unpaid bills due on the target date.
- Current balance = opening snapshot + confirmed income after tracking begins − confirmed expenses after tracking begins, with explicit corrections and linked reversals applied. Prior activity is represented by the snapshot; do not count it a second time. Expected income is not available cash.
- Persist only `PENDING`, `CONFIRMED`, or `CANCELED`. Derive `OVERDUE` at read time when a pending movement's due date is before the user's local current date; do not run a daily status-update job. A due-today movement remains pending until the user responds.
- Pending income appears in date-based forecasts but never in current balance or available cash. Pending expenses remain commitments in forecasts. Confirmation replaces the forecast amount with the actual amount; it must not create a second transaction.
- Confirmation applies to both income and expenses. Let the user confirm the amount actually received/paid (defaulting to the expected amount), keep the expected amount for comparison, and record the effective date. “Not yet” leaves the item pending; reschedule changes its due date; cancel removes a pending item from projections. Confirmed records require an explicit correction flow rather than silent cancellation.
- Reserves are earmarked cash, not expenses; subtract once. With eligible days and negative free balance, show R$ 0.00/day and “R$ X short to cover bills and reserve.” Do not silently interpret missing financial inputs as zero.
- A confirmed transaction correction is version-checked and audited. Voiding a mistaken confirmation appends a linked compensating reversal and preserves the original record; it is not a pending cancellation.
- A due-today income remains pending until explicitly confirmed. Overdue expected income is “Needs confirmation,” not a future target unless rescheduled to a future date.

### Daily budget

`freeBalance = currentBalance - unpaidCommitmentsWithinHorizon - reserve`

`dailyBudget = floor(max(0, freeBalance) / eligibleSpendingDays)` in minor units when there is at least one eligible day. With zero eligible days, do not calculate or display a per-day amount.

`deficit = max(0, -freeBalance)`.

Example: BRL 2,150 balance, BRL 800 commitments, no reserve, and seven days produces BRL 1,350 free balance and BRL 192.85/day. Show a deficit separately from a zero daily budget. The daily amount is a dynamic remaining-period average, not a guarantee or a separate daily envelope.

### Tools and planner

- **Purchase impact:** subtract a hypothetical purchase, recalculate free balance/daily budget/deficit, and show before/after assumptions. A positive result is not a guarantee of affordability.
- **Financial runway:** public estimate is `floor(availableFunds / averageDailyEssentialCost)` using monthly cost / 30 only when clearly labeled approximate. Missing/zero cost requires clarification, not an infinite estimate. Saved-plan runway uses dated commitments and excludes unreceived income in the no-income scenario.
- **Payment delay:** shift expected income, extend the horizon, include commitments due during the delay, and recalculate budget and shortage date. Scenarios do not mutate saved transactions.
- **Predictive calendar:** start from actual balance, add expected inflows and subtract unpaid scheduled outflows by date. Distinguish forecast from actual, flag the first negative closing-balance date, and do not imply intraday solvency.
- Handle overdue unpaid bills explicitly. Avoid double-counting discretionary/essential spending assumptions.

The [Phase 0 financial rules](./docs/FINANCIAL_RULES.md) define approved date rollover, biweekly/twice-monthly recurrence, month-end, leap-year, future-only series edits, correction, and reversal behavior. These rules are covered by deterministic domain and emulator tests; production restore and operational gates remain tracked in the roadmap.

## Product data

- `User/Preferences`: identity, locale, timezone, account lifecycle.
- `Wallet`: owner, currency, opening amount and exact UTC/local snapshot date-time, timezone-at-capture, current IANA timezone; one wallet per user in P1.
- `Category`: owner, name, transaction type, optional icon.
- `Transaction`: wallet, category, direction, expected amount, optional confirmed amount, due date, optional effective date, `PENDING`/`CONFIRMED`/`CANCELED` status, confirmation timestamp, same-day opening-snapshot acknowledgement when applicable, and optional recurrence occurrence reference. `OVERDUE` is derived, not stored.
- `TransactionAdjustment`: append-only correction or linked compensating reversal for a confirmed transaction, with before/after values, actor, server timestamp, idempotency identity, and optional reason.
- `Recurrence`: frequency, interval, anchor/next date, optional end date, and stable occurrence identity.
- `Reserve`: wallet, `amountMinor`, optional label.
- `FinancialPlan`: wallet, horizon or next expected income reference, optional essential-spending assumptions.
- `Scenario`: ephemeral derived inputs/results by default.

Enforce ownership in the backend. Use idempotency for retried writes and recurrence generation. Derive balances from source records or a carefully verified transactional aggregate; do not trust conflicting client totals. Public calculator drafts are not account records until the user explicitly imports them.

## Technical direction

- One independent Spendwise monorepo containing `frontend/`, `backend/`, `packages/contracts/`, and `docs/`; do not split the UI and API into separate repositories.
- React + Vite + strict TypeScript/ESM + Tailwind CSS 4; TanStack Router for typed routes/search state and TanStack Query for remote API state.
- Selected shadcn/ui components backed by Radix UI, Lucide React icons, and React Hook Form + Zod resolver for complex forms.
- Current implementation: Firebase Authentication + Express/Firestore behind Firebase emulators. Planned Phase 6 target: Supabase Auth + PostgreSQL + Data REST API and Deno Edge Functions; the browser must not bypass RLS or business rules.
- Zod 4 schemas in `packages/contracts/` for shared runtime request/response validation and inferred types; generate OpenAPI from those contracts.
- Native `fetch` behind one typed API client; Axios and Socket.IO are not part of P1 because the API does not need another transport or persistent realtime connection.
- Dexie/IndexedDB may be added after the online MVP as a local cache/outbox; it is not the source of truth and does not enable offline writes in P1.
- Lingui for English source (`en`) and Brazilian Portuguese (`pt-BR`); `Intl` formats currency, numbers, and dates. Locale, currency, and timezone are independent.
- Biome for linting, Prettier for formatting, Vitest, Testing Library, MSW, Playwright, and currently Firebase Emulator Suite; Phase 6 replaces backend integration tests with the local Supabase stack.
- Lighthouse for measured public-page performance/accessibility audits. The application currently uses the Vite SPA shell without custom static prerendering; revisit only if public pages show a measurable SEO/performance need.
- Planned no-billing direction: Supabase Free for Auth, PostgreSQL, REST, and Edge Functions; choose a separate free static SPA host after validating its terms and limits. Phase 6 now has a local frontend Auth/API cutover and Supabase browser journey, while the legacy Express/Firebase backend remains for its integration tests. Hosted provisioning/deployment remain unauthorized.
- Phase 1 verified Node.js 22 for the original Firebase Functions spike; the planned Supabase Edge Function runtime is Deno-compatible and must be validated independently.
- Supabase Free has quotas, may pause inactive projects, and does not include managed daily backups. Do not enable a paid plan/add-on or store real financial data until quotas, privacy, deletion, and a no-cost backup/restore process are validated.

The technology comparison and adoption rationale are recorded in [TECHNOLOGY_DECISIONS.md](./docs/TECHNOLOGY_DECISIONS.md); the selected versions are pinned in the root workspace lockfile.

## Visual identity and localization

Working wordmark: `spendwise.`. Proposed direction: calm, approachable fintech rather than a bank or spreadsheet. Proposed tokens: forest `#123C32`, emerald `#16805A`, mint `#DDF5E9`, off-white `#F7F8F4`, white surface `#FFFFFF`, charcoal `#17231F`, muted `#74817B`, border `#E4EAE5`, negative `#DC5050`, and warning `#D99B29`. Use Plus Jakarta Sans for headings, Inter for interface/tabular figures, and Lucide icons. These are design proposals, not an accessibility audit. Verify WCAG AA contrast, keyboard focus, touch targets, and non-color status cues. See the [screen reference guide](./docs/SCREEN_REFERENCE_GUIDE.md) for which visual assets remain in use.

English is the source and initial international marketing language; Brazilian Portuguese is available at launch. Use Lingui; keep locale, currency, and timezone independent. Default currency suggestions may follow locale, but confirm with the user. No currency conversion in MVP. Consider Spanish and localized branding only after evidence of demand.

## Validation and metrics

P0 tests four public tools as separate acquisition experiments. Use first-party privacy-preserving events such as tool start/completion, share action, signup intent, and locale; never include balances, amounts, descriptions, or raw inputs. Avoid session replay on financial screens.

P0 measures unique visitors, starts/completions per tool, completion rate, repeat use, shares, save intent, and qualitative feedback. P1 measures activation, repeat use across days/payment cycles, retention cohorts, and manual-entry friction. Define denominators and windows before comparing; likes alone are not validation.

Use synthetic or explicitly consented participant-controlled data. Do not invent reviews, user counts, security claims, or financial outcomes. Validate user understanding of estimates, reserves, forecast-vs-actual, and the limits of the daily budget.

## Delivery sequence

1. Confirm financial semantics, currency precision, privacy, and public calculator scope.
2. Validate four local calculators and P0 accessibility, localization, SEO, metrics, and feedback.
3. Bootstrap the independent Spendwise monorepo; validate local emulators and the selected no-billing platform constraints.
4. Implement the account lifecycle and onboarding with the selected authenticated API/database; the original Firebase implementation is now historical and Phase 6 plans its replacement.
5. Implement frontend add/edit transaction modals and due-date confirmation reminders, backed by API create, edit, confirm, reschedule, cancel, and correction operations.
6. Implement recurrence, projections, Dashboard, Planner, export/deletion, and settings.
7. Test with synthetic/consented data; decide whether P2 offline synchronization or monetization is justified.

The earlier 10–15-day estimate is not a delivery commitment and must be re-estimated after technical spikes and scope acceptance.

## Security, quality, and open decisions

- Unit-test currency precision, rounding, negative balances, zero-day horizons, payday boundaries, pending/confirmed/canceled transitions, derived overdue state, confirmation amount differences, recurrence duplication, month-end/leap dates, timezone rollover, delays with new commitments, and scenario isolation.
- Current implementation tests Firebase Auth and Firestore through emulators. Phase 6 must replace them with local Supabase Auth/PostgreSQL/RLS/Edge Function tests for identity, ownership, idempotent transitions, import/export, deletion, and failures.
- Supabase RLS and grants must be enabled and verified for every exposed user-data table; service-role credentials bypass RLS and must remain server-only.
- Minimize collection; use TLS, secret management, least privilege, redacted logs, backups, restore drills, and defined retention/deletion. Review applicable LGPD/GDPR obligations.
- Remaining product work includes trademark/domain, verified competitor audit, and visual assets/accessibility audit. Phase 6 must migrate providers and prove the free-tier limits, privacy/legal obligations, function limits, deletion throughput, and no-cost backup/restore path. Do not use real financial data unless the restore and deletion-tombstone checks pass. Currency precision and core financial rules have been validated.
- Offline synchronization is deferred; any future Dexie outbox needs idempotency and explicit conflict resolution. Bank access and AI remain out of scope.

Spendwise is a feasible experiment, not a validated business. Start with the smallest public release, learn from usage, then decide whether to build the full authenticated product.

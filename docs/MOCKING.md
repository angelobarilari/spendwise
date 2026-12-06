# Mocking and Reproducible Environments — Spendwise

P0 calculators run locally without an API. The frontend Auth/API browser journey and Supabase API/RLS integration tests now use the local Supabase stack with synthetic accounts. Legacy Express/Firebase integration tests remain until backend parity and replacement coverage are complete. Keep evidence for each boundary separate. Shared Zod contracts are the source for response/request types and can be reused by deterministic MSW handlers. Component tests may use MSW at the HTTP boundary to model loading, API errors, and conflicts; mocks do not prove database authorization or RLS behavior.

Fixtures cover the documented BRL 2,150/800/seven-day example, deficit, pending and confirmed income/expenses, expected-versus-actual amounts, opening snapshot with included/excluded same-day movements, older unpaid bills, target-date commitments, due-today/overdue income, rescheduling, cancellation, correction/reversal, lost-response idempotent retry, recurrence/timezone changes, zero eligible days, account deletion/tombstones, storage failure, and both locales. Reset the database and fixed account-local clock between tests.

Do not use bank credentials or real transaction histories. Playwright exercises public tools and the authenticated UI → Supabase Edge Function → PostgreSQL path with isolated accounts and deterministic fixtures. Legacy Express/Firebase tests remain confined to the Firebase emulators. Future offline tests seed Dexie and verify replay through the actual API, not only MSW.

Standard tests never call production Firebase projects, banks, or payment providers. Block unexpected external network requests. Integration and E2E tests use only local emulators; mocks never stand in for the account-authorization suite.

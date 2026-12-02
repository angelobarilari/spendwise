# Mocking and Reproducible Environments — Spendwise

P0 calculators run locally without an API. P1 includes a Firebase Functions API. Shared Zod contracts are the source for response/request types and can be reused by deterministic MSW handlers. Unit tests use pure domain fixtures; API/Auth/Firestore integration tests use Firebase Emulator Suite with synthetic accounts. Component tests may use MSW at the HTTP boundary to model loading, API errors, and conflicts; mocks do not prove authorization or Firestore behavior.

Fixtures cover the documented BRL 2,150/800/seven-day example, deficit, pending and confirmed income/expenses, expected-versus-actual amounts, opening snapshot with included/excluded same-day movements, older unpaid bills, target-date commitments, due-today/overdue income, rescheduling, cancellation, correction/reversal, lost-response idempotent retry, recurrence/timezone changes, zero eligible days, account deletion/tombstones, storage failure, and both locales. Reset the database and fixed account-local clock between tests.

Do not use bank credentials or real transaction histories. Playwright should exercise public tools and, for P1, the real UI → Functions Emulator → Firestore Emulator path with isolated accounts and deterministic fixtures. Future offline tests seed Dexie and verify replay through the actual API, not only MSW.

Standard tests never call production Firebase projects, banks, or payment providers. Block unexpected external network requests. Integration and E2E tests use only local emulators; mocks never stand in for the account-authorization suite.

# Mocking and Reproducible Environments — Spendwise

P0 calculators run locally without an API. P1 includes a Firebase Functions API. Unit tests use pure domain fixtures; API/Auth/Firestore integration tests use Firebase Emulator Suite with synthetic accounts. Component tests may use MSW at the HTTP boundary to model loading, API errors, stale data, and pending-sync states; mocks do not prove authorization or Firestore behavior.

Fixtures cover the documented BRL 2,150/800/seven-day example, negative safe-to-spend, pending and confirmed income/expenses, expected-versus-actual amounts, same-day events, rescheduling, cancellation, overdue derivation, irregular income, recurrence, zero eligible days, storage failure, and both locales. Reset the database and fixed account-local clock between tests.

Do not use bank credentials or real transaction histories. Playwright should exercise public tools and, for P1, the real UI → Functions Emulator → Firestore Emulator path with isolated accounts and deterministic fixtures. Future offline tests seed Dexie and verify replay through the actual API, not only MSW.

Standard tests never call production Firebase projects, banks, or payment providers. Block unexpected external network requests. Integration and E2E tests use only local emulators; mocks never stand in for the account-authorization suite.

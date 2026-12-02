# Localization and i18n — Spendwise

## Decision

Author UI/source messages in English (`en`) and ship English plus Brazilian Portuguese (`pt-BR`). Use Lingui (`@lingui/core`, `@lingui/react`, `@lingui/cli`, `@lingui/vite-plugin`) with ICU messages and PO catalogs. Official references: [Lingui introduction](https://lingui.dev/introduction) and [Vite plugin](https://lingui.dev/ref/vite-plugin).

This plan is selected but not installed or validated. Pin compatible versions during bootstrap and prove extraction, development loading, production build, and catalog checks before localizing the full UI.

## Locale behavior

- English (`en`) is the source/fallback locale; `pt-BR` is the translated locale.
- If no preference is saved, prefer `pt-BR` when it appears in `navigator.languages`; otherwise use English.
- Provide a visible language selector. Persist only the locale preference locally; API records and any Dexie cache/outbox are locale-independent.
- Missing translations fall back to the English source message, never a blank string or message ID.
- Update the document `lang` attribute and accessible language-switch label when the active locale changes.

## Catalogs and formatting

Use `src/locales/en.po` as the source catalog and `src/locales/pt-BR.po` for reviewed translations. Use Lingui `Trans`/`t` macros and translator context. Avoid sentence-fragment concatenation; use ICU plural/select messages for grammatical variants.

Format currency, amounts, and dates with `Intl.NumberFormat`/`Intl.DateTimeFormat` using the active locale and wallet currency. Initial currencies are BRL, USD, EUR, and GBP; use each currency's ISO minor-unit precision and do not implement FX conversion in the MVP. Calendar/business calculations use local civil dates and integer minor units; never use localized display strings as stored values. Transaction descriptions and category names entered by users are data, not translation messages.

## Bootstrap and QA

Add scripts for extraction, catalog compilation, and catalog consistency checks; pin exact CLI flags after selecting a compatible Lingui version. CI fails on stale extraction, invalid catalogs, or missing required translations. Do not ship machine-translated text without review.

Test both locales for amounts/dates, plural counts, forecasts, negative balances, validation/error copy, accessible announcements, and mobile layouts. Locale switching changes presentation only, never persisted financial state. Project documentation remains English.

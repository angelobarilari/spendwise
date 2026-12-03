# Localization and i18n — Spendwise

## Decision

Author UI/source messages in English (`en`) and ship English plus Brazilian Portuguese (`pt-BR`). Use Lingui (`@lingui/core`, `@lingui/react`, `@lingui/cli`, `@lingui/vite-plugin`) with ICU messages and PO catalogs. Official references: [Lingui introduction](https://lingui.dev/introduction) and [Vite plugin](https://lingui.dev/ref/vite-plugin).

Lingui is integrated in the frontend with pinned dependencies, English and pt-BR catalogs, a locale switcher, extraction/compile scripts, and production-build integration. UI messages use English as the source and Brazilian Portuguese as the translated locale.

## Locale behavior

- English (`en`) is the source/fallback locale; `pt-BR` is the translated locale.
- If no preference is saved, prefer `pt-BR` when it appears in `navigator.languages`; otherwise use English.
- Provide a visible language selector. Persist only the locale preference locally; API records and any Dexie cache/outbox are locale-independent.
- Keep the language control easy to find at the right side of the public header; test switching in both directions repeatedly and verify translated content, the selected option, and the document `lang` stay synchronized.
- Missing translations fall back to the English source message, never a blank string or message ID.
- Update the document `lang` attribute and accessible language-switch label when the active locale changes.

## Catalogs and formatting

Use `src/locales/en.po` as the source catalog and `src/locales/pt-BR.po` for reviewed translations. Use Lingui `Trans`/`t` macros and translator context. Avoid sentence-fragment concatenation; use ICU plural/select messages for grammatical variants.

Format currency, amounts, and dates with `Intl.NumberFormat`/`Intl.DateTimeFormat` using the active locale and wallet currency. The shared currency formatter accepts integer minor units, derives fraction digits from `Intl` currency metadata, and formats an exact decimal string rather than a floating-point amount. Initial currencies are BRL, USD, EUR, and GBP; do not implement FX conversion in the MVP. Use Temporal for calendar/business calculations, account-local civil dates, and recurrence date arithmetic; never use localized display strings as stored values. Transaction descriptions and category names entered by users are data, not translation messages.

## Catalog workflow and QA

Run `npm run lingui:extract --workspace=@spendwise/frontend` after changing translatable UI copy, then update and review both catalogs. Frontend tests, typecheck, and build compile Lingui catalogs. Do not ship machine-translated text without review.

Test both locales for amounts/dates, plural counts, forecasts, negative balances, validation/error copy, accessible announcements, and mobile layouts. Locale switching changes presentation only, never persisted financial state. Project documentation remains English.

# Project Conventions — Spendwise

- Documentation, code, identifiers, and commit messages in English.
- User-facing strings use English source messages and reviewed pt-BR translations through Lingui; do not hard-code translated copy in components.
- Strict TypeScript and ESM; files/directories in `kebab-case`, React components in `PascalCase`.
- Pure cash-flow and recurrence rules; ISO currency-specific integer minor units, never floating-point currency.
- Explicit forecast/actual types; no silent fallbacks in calculations or persistence.
- Keep `frontend/` and `backend/` in this product's single monorepo; other products have their own repositories.
- Group code and tests by implemented module; do not create unused infrastructure.
- Prefer native APIs when sufficient; new dependencies need demonstrated need.
- ESLint checks; Prettier formats separately; lockfile is required.
- Check in `.editorconfig`, `.gitattributes`, and Prettier settings for consistent UTF-8/LF.
- Use Conventional Commits; fixtures are synthetic and contain no secrets.
- Distinguish estimates from facts in UI, documents, and metrics.

# Project Conventions — Spendwise

- Documentation, code, identifiers, and commit messages in English.
- User-facing strings use English source messages and reviewed pt-BR translations through Lingui; do not hard-code translated copy in components.
- Strict TypeScript and ESM; files/directories in `kebab-case`, React components in `PascalCase`.
- Use TanStack Router for route/search state and TanStack Query for remote API state; keep sensitive financial values out of URLs and include verified UID in private query keys.
- Shared request/response schemas live in `packages/contracts/` and use Zod 4; derive TypeScript types from schemas and generate OpenAPI rather than maintaining duplicate contracts.
- Use React Hook Form + Zod resolver for complex forms, selected accessible shadcn/Radix primitives, Tailwind CSS 4, and Lucide React consistently; avoid installing unused components.
- Use one typed native `fetch` adapter. Do not add Axios, Socket.IO, Zustand, or a second validation library without a recorded requirement and decision.
- Pure cash-flow and recurrence rules; ISO currency-specific integer minor units, never floating-point currency.
- Explicit forecast/actual types; no silent fallbacks in calculations or persistence.
- Keep `frontend/` and `backend/` in this product's single monorepo; other products have their own repositories.
- Group code and tests by implemented module; do not create unused infrastructure.
- Prefer native APIs when sufficient; new dependencies need demonstrated need.
- ESLint checks; Prettier formats separately; lockfile is required.
- Check in `.editorconfig`, `.gitattributes`, and Prettier settings for consistent UTF-8/LF.
- Use Conventional Commits; fixtures are synthetic and contain no secrets.
- Distinguish estimates from facts in UI, documents, and metrics.

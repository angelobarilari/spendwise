# Technical Stack — Spendwise

## Shared engineering baseline

Reuse the Video Content Analyst stack wherever it fits. This is a planned stack, not installed software. Pin compatible versions in the lockfile during bootstrap.

| Area | Shared baseline | Spendwise-specific use |
| --- | --- | --- |
| Runtime/packages | Node.js 22 LTS + npm workspaces | Shared toolchain and Firebase Functions runtime; confirm supported runtimes at bootstrap |
| Language | TypeScript strict, ESM | Frontend, Functions API, and domain rules |
| Frontend | React + Vite | Responsive SPA |
| Styling | Tailwind CSS via official Vite plugin | Shared styling approach |
| API | Firebase Cloud Functions v2 HTTP function with Express routing | Authenticated REST API; API remains the only client data-access path |
| Contracts | TypeBox + explicit runtime validation | Validate untrusted request bodies and share types without tying validation to a server framework |
| API documentation | OpenAPI contract | Keep the API contract documented; select a TypeBox-compatible generator during bootstrap |
| HTTP client | Firebase Authentication SDK + native `fetch` adapter | Obtain an ID token, send it as a bearer token, and centralize API errors |
| Database | Cloud Firestore Standard + Firebase Admin SDK | Authoritative server-side records; no SQL or relational joins |
| Browser cache | IndexedDB through Dexie, only if later justified | Local cache and future outbox; not authoritative and not a substitute for Firebase Auth |
| Authentication | Firebase Authentication | Account identity; the backend verifies ID tokens and derives the UID |
| Localization | Lingui + ICU catalogs | English source (`en`) and Brazilian Portuguese (`pt-BR`) |
| Tests | Vitest, Testing Library, MSW, Firebase Emulator Suite; Playwright after the main flow | Domain, Functions/Auth/Firestore integration, then E2E |
| Quality | ESLint + typescript-eslint; Prettier separately | EditorConfig and Git line-ending settings checked in |
| Hosting | Vercel for the SPA; Firebase Functions and Firestore on Google Cloud | Separate Firebase projects per product and environment; evaluate region, backups, privacy, and cost |

## API, authentication, and data ownership

Firebase Authentication provides account identity. The browser sends the Firebase ID token to the HTTPS API; the Functions backend verifies it with Firebase Admin and derives the owner UID from the verified token. Firestore is authoritative. Never accept an owner UID from the request body as proof of ownership.

Use Firestore document paths scoped by UID, explicit runtime validation, and server-side authorization on every operation. Firebase Admin bypasses Firestore Security Rules, so the API itself must enforce ownership. Deny direct client database access in Security Rules. Use transactions for related writes and configure required indexes as reviewed source files. Never trust a client-submitted balance or dashboard total.

## Offline boundary

The MVP is online-first and sends reads/writes through the API. Dexie/IndexedDB may later hold a local read cache and durable outbox; it is not a second authoritative database. The UI distinguishes server-confirmed data from pending, stale, rejected, or conflicted changes. Replayed writes use stable mutation IDs for idempotency and entity versions for conflict detection. Firebase client-side Firestore persistence is not enabled because it would bypass the API boundary.

## Hosting recommendation

Deploy the SPA from its monorepo workspace to Vercel and the API to Firebase Cloud Functions v2. São Paulo (`southamerica-east1`) is the approved initial region for Firestore Standard and Functions v2, subject to compatibility and data-processing review before provisioning; Firestore's location cannot be changed after database creation. Firebase Functions requires the Blaze billing plan; free quotas do not cap spending. The initial pilot budget reference is R$ 50/month, with alerts at 50%, 80%, and 100%, `minInstances: 0`, and a load-tested maximum instance count. Alerts do not cap charges. Daily backups with 14-day retention and a tested restore procedure are required before storing real data; provider backups/PITR may cost extra. See [DECISIONS.md](./DECISIONS.md) for approved pilot controls and remaining verification gates.

Keep the frontend and backend in one repository but configure separate Vercel and Firebase deployment targets. No account, project, or cloud resource is provisioned by this plan.

## Deliberate exclusions

Do not add Mantine, Zustand, React Hook Form, Zod, Recharts, NestJS, Axios, TanStack Query, or shadcn/ui without a demonstrated need and a recorded decision. Keep bank connections, open banking, payment processing, and third-party financial-data imports out of the MVP.

## Bootstrap gates

No package manifest or dependency is present yet. Verify the Firebase-supported Node runtime, Functions v2 + Express routing, Auth token verification, Firestore document/index design, Emulator Suite, Vercel-to-Functions CORS, Firestore backup/restore, Lingui extraction/build, and reproducible monorepo commands before feature implementation. Confirm current Firebase pricing and budget controls before enabling Blaze.

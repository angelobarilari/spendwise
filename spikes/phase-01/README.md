# Phase 1 emulator spike

This isolated spike checks the proposed Firebase Auth, Functions v2, Firestore, Zod 4, and OpenAPI compatibility before the application foundation is selected. It uses only Firebase emulators and synthetic data; do not point it at a live Firebase project.

From this directory, using Node.js 22 and Java 21 or later:

1. Run `npm ci`.
2. Run `npm run check`.

The isolated workspace shares the Zod contracts between the frontend and backend. The emulator project ID is intentionally a `demo-` ID. Firestore client access is denied by rules; authenticated access is exercised through the Admin SDK in the Functions emulator.

The frontend prototype uses Tailwind utility classes in component markup and shared Button, Checkbox, Input, Label, and Select primitives in `frontend/src/components/ui/`. Feature code must use these shared controls rather than native controls or Radix primitives directly. Keep authored CSS limited to framework imports and genuinely global styles; do not use semantic CSS selectors such as `.card` or `.page-shell` for component styling.

The page served by this spike is a technical compatibility harness for forms, validation, reminders, and localization; it is not the product UI or a visual implementation of the screen references. The approved visual references are in [`../../spendwise-references/`](../../spendwise-references/), with their roles and flows documented in [`../../docs/SCREEN_REFERENCE_GUIDE.md`](../../docs/SCREEN_REFERENCE_GUIDE.md).

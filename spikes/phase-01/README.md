# Phase 1 emulator spike

This isolated spike checks the proposed Firebase Auth, Functions v2, Firestore, Zod 4, and OpenAPI compatibility before the application foundation is selected. It uses only Firebase emulators and synthetic data; do not point it at a live Firebase project.

From this directory, using Node.js 22 and Java 21 or later:

1. Run `npm ci`.
2. Run `npm run check`.

The isolated workspace shares the Zod contracts between the frontend and backend. The emulator project ID is intentionally a `demo-` ID. Firestore client access is denied by rules; authenticated access is exercised through the Admin SDK in the Functions emulator.

# Spendwise Monorepo Structure

Spendwise has its own independent Git repository. Keep its frontend and backend together; do not create separate repositories for them or combine Spendwise with SubTrack/SplitEasy.

```text
spendwise/
  frontend/                 # React + Vite SPA and public calculators
  backend/                  # Firebase Functions v2 API for P1
  docs/
  PROJECT_BRIEF.md
  AI-PROJECT-GUIDE.md
  README.md
  .editorconfig
  .gitattributes
  .gitignore
  .prettierignore
  .prettierrc.json
  package.json              # Root npm workspace; add at implementation bootstrap
  package-lock.json         # One lockfile for this product
```

The `frontend/` and `backend/` directories are placeholders; application packages are not initialized. P0 calculators run locally in the frontend without an account or API. P1 adds Firebase Authentication, the Functions API, and Firestore. The backend owns Firebase CLI configuration, Firestore rules/indexes, and emulator setup. The frontend can deploy to its own Vercel project; Functions and Firestore deploy to Spendwise's Firebase project. Keep development and production Firebase projects separate. Do not add a shared package until real reuse is demonstrated.

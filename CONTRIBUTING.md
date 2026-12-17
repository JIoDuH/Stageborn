# Contributing to Stageborn

Use `develop` for integration, `feature/*` for features, `fix/*` for fixes and `release/*` for release preparation. Reserve `main` for validated releases. Use pull requests and document testing limitations.

Use Node.js 22 and npm. Run `npm install`, `npm run build:renderers`, and `npm test`. Edit source sections under `src/`, regenerate and commit renderer bundles. Consult `ARCHITECTURE.md` and `docs/REGRESSION-CHECKLIST.md`.

Preserve Windows and Linux compatibility, storage keys and network contracts unless migration is planned. Do not commit secrets, personal media, dependencies or build output. Contributions must be compatible with AGPL-3.0-only and retain applicable third-party notices.

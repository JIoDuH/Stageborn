# Validation — public 1.1.0

Windows and Debian 12/13 CI passed. Native packages run 50314832781 succeeded; maintainer reported final smoke 4/4 (Linux launch, Windows launch, version in Classic and Relic). All four binary SHA-256 checks passed; production npm audit reported zero findings. Tag workflow 50334250093 passed five jobs. Media Recovery QA was reported 15/15 on Debian 13 before release. Not all package formats, OS versions or GUI scenarios were manually tested. See COMPATIBILITY.md at repository root and the regression checklist.

## Historical validation

# Validation — 1.1.13

Passed: Node syntax checks for runtime JS/CJS, Bash launcher syntax, HTTP integration test (local and LAN assets, token creation, byte range, source preservation, restricted source routes). Browser smoke test attempted with system Chromium and Playwright but navigation blocked by environment policy (ERR_BLOCKED_BY_ADMINISTRATOR). Electron runtime, QR generation, full SSE reconnect, audio hardware, Windows and all manual regression checklist items remain unverified. No claim of full regression pass.

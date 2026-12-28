# Validation — 1.2.0

Accepted feature commit `d2ebf3e` was integrated through PR #28 and #32 into main as `5d1cb80` with no file differences. [Main CI](https://github.com/JIoDuH/Stageborn/actions/runs/52315105671) passed 541/541 tests on each Windows, Debian 12 and Debian 13, with zero failures or skips (1623 total). The maintainer reported the accepted build worked on their equipment and explicitly authorized the merge and stable release on 28 December 2026.

The test suite includes map handling, scene and group persistence, exclusive membership, synchronized launch, drift adjustment, late-join and reconnect behavior, cancellation, partial reassignment, and independent audio/visual failure handling. The manual report is observational and does not establish full coverage of every hardware, browser, installer or upgrade path. The tag-triggered packaging workflow must verify all four binaries, checksums and the production dependency audit before creating the release draft.

# Validation — public 1.1.0

Windows and Debian 12/13 CI passed. Native packages run 50314832781 succeeded; maintainer reported final smoke 4/4 (Linux launch, Windows launch, version in Classic and Relic). All four binary SHA-256 checks passed; production npm audit reported zero findings. Tag workflow 50334250093 passed five jobs. Media Recovery QA was reported 15/15 on Debian 13 before release. Not all package formats, OS versions or GUI scenarios were manually tested. See COMPATIBILITY.md at repository root and the regression checklist.

## Historical validation

# Validation — 1.1.13

Passed: Node syntax checks for runtime JS/CJS, Bash launcher syntax, HTTP integration test (local and LAN assets, token creation, byte range, source preservation, restricted source routes). Browser smoke test attempted with system Chromium and Playwright but navigation blocked by environment policy (ERR_BLOCKED_BY_ADMINISTRATOR). Electron runtime, QR generation, full SSE reconnect, audio hardware, Windows and all manual regression checklist items remain unverified. No claim of full regression pass.

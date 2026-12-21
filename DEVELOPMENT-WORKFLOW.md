# Development workflow

Use feature branches and protected pull requests. Fast CI retains Windows and Debian 12/13 checks; no native packaging on PR updates after this workflow is merged. Existing automatic tests remain. Manual QA should cover the changed behavior and relevant regressions in a few practical scenarios; expand for data integrity, security or release risks.

Request checkpoint packages only after a coherent set of changes. In Actions > Native packages > Run workflow, select the branch and mode:

| Mode | Packages |
| --- | --- |
| linux-quick (default) | AppImage |
| windows-quick | Portable EXE |
| cross-platform-quick | AppImage and Portable EXE |
| linux-full | AppImage and DEB |
| windows-full | Portable EXE and Setup |
| all | All four |

Download the relevant platform artifact and checksums using the existing download workflow. Verify SHA256 before running. Portable packages do not isolate user data; use a separate OS user or VM for risky tests. Manual runs never publish releases. Approved version tags build all four packages and retain the existing draft-release checks. Do not tag or merge without owner approval.

Local source execution remains optional: npm ci, then npm start. Reuse installed dependencies when unchanged. Do not run stable and development instances against the same profile.

This workflow is integrated into main. Older branches may need to incorporate the current workflow. Manual QA guidelines: documentation 0, cosmetic changes 1–2, fixes 1–3, features 3–5, architecture 5–10 scenarios; expand for data loss, security and releases. These are guidelines, not limits.

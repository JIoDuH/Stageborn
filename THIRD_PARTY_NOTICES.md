# Component and asset notices

Stageborn desktop distributions bundle Electron (including Chromium and Node.js) and application dependencies. Their respective licenses and notices apply. Python and a separately installed browser are not required for the desktop distribution.

The project owner has confirmed permission to distribute the existing bundled branding, Stageborn.ico, Relic UI textures (assets/ui), sample frames (assets/frames), and sample audio (assets/audio) with Stageborn 1.0.0. Individual resource provenance and license terms have not been independently verified. This confirmation does not assign a new license to third-party material.

Branding and Relic UI textures are integral application resources. Sample frames and audio are intended to become optional user-imported content in a future version. No bundled resources are removed for 1.0.0.

Dependency audit: Electron 45.8.1 and electron-builder 26.18.0 were selected following the audit. The production npm audit reported zero findings; the full audit reported 12 moderate and one high finding in build tooling, including tar. These findings remain open; build inputs must be trusted. Declared dependency license metadata is inventoried in DEPENDENCY-LICENSES.md; verification of license texts and distribution obligations remains pending. Retain upstream notices in distributions.

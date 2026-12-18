# Package configuration review

Electron is pinned to 45.8.1 in package.json and package-lock.json. The allowScripts entry still names 39.8.10. CI uses Node 22; the packaging workflow explicitly installs Electron after npm ci --ignore-scripts. Do not rely on the stale allowlist for installation. Align the entry with the pinned version; validate npm policy behavior separately on supported npm versions.

# Internationalization & Reliability Update

## Verified baseline

CI #198 (commit 4a0f00f428ab0b467b164c448c3f9bee69d96da8):
212 tests passed on each of Debian 12, Debian 13 and Windows.
No failures, skipped tests or TODOs.
https://github.com/JIoDuH/Stageborn/actions/runs/51067696746

## Implementation

- Shared RU/EN translation service, theme and language preferences, display language synchronization.
- Directory-scoped original-file observation, debouncing, reconnect retries and stale-result rejection.
- Availability notices, preservation of material identity and recoverable playlist/session references.
- Automatic skipping of unavailable tracks and safe handling of resume and empty playlists.

## Remaining verification

- Electron startup and live language switching, including remote screens and custom names.
- Actual file removal, replacement and external-drive disconnect/reconnect.
- Playlist and session restoration with missing originals.
- Full translation coverage and notification handling for unavailable watchers and mass changes remain open.

No new runtime dependencies were introduced. Keep version 1.1.0 for this integration.
Package builds and merge require owner approval. Battlemap Engine is the next numbered release (1.2.0).

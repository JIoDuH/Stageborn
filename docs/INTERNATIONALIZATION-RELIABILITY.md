# Internationalization & Reliability Update

## Verified baseline

CI #222 (commit bff167f8bfb7dc8a3817f9a9632b1ceb5bba1145):
224 tests passed on each of Debian 12, Debian 13 and Windows.
No failures, skipped tests or TODOs.
https://github.com/JIoDuH/Stageborn/actions/runs/51081301065

## Implementation

- Shared RU/EN translation service, theme and language preferences, display language synchronization.
- Directory-scoped original-file observation, debouncing, reconnect retries and stale-result rejection.
- Availability notices, preservation of material identity and recoverable playlist/session references.
- Automatic skipping of unavailable tracks and safe handling of resume and empty playlists.

## Acceptance

Owner tested the latest Linux package and accepted the RU/EN interface, including notifications, on 2026-12-22. This is observational acceptance, not exhaustive hardware coverage. External-drive reconnection and other platform-specific behavior remain subject to ordinary regression testing.

## Permanent localization requirements

- English is the default and fallback language; preserve explicit user preferences.
- New UI features must use the shared translation service for all system text, including accessibility labels, dialogs, notifications and errors.
- Use stable message keys and parameterized whole-message templates for new features; avoid concatenating translated fragments. Introduce these capabilities incrementally in the existing service rather than adding a parallel translator.
- Separate user-supplied names and technical data from translatable messages. Never translate arbitrary user content.
- Design flexible layouts for longer translations: wrapping, flexible sizing, no fixed text widths or clipping. Test expanded text and both supported languages.
- Use locale-aware number, date, unit and plural formatting when applicable.
- Keep locale selection and synchronization extensible beyond RU/EN. Future languages should primarily require a catalog and registration, not changes throughout feature code.
- Verify translation coverage and language switching in automated tests, including dynamic notifications. Do not claim support for a new locale until tested.

No new runtime dependencies were introduced. Keep version 1.1.0 for this integration.
Package builds and merge require owner approval. Battlemap Engine is the next numbered release (1.2.0).

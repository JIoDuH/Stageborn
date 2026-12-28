# Stageborn — Modular Architecture

## Runtime

The Electron entry point is `src/main/main.cjs`; the sandboxed preload is `src/preload/preload.cjs`. The loopback server serves the controller and local screens on port 8765. The LAN server on port 8766 serves remote screens, SSE events and token-scoped media. Public URL paths are unchanged. Only explicitly allowed browser resources are served; main/preload source is not exposed by the HTTP allowlists.

`src/network` contains HTTP routing, JSON commands, SSE, interface discovery and the browser client. `src/media` contains file import and HTTP range streaming. `src/audio`, `src/screens`, `src/atmosphere`, `src/storage`, `src/core`, and `src/ui` contain ordered renderer source sections.

## Renderer build

The renderer manifest defines concatenation order. Source sections retain the original lexical scope and initialization order; they are not independent ES modules yet. Edit source sections, not generated root JS/CSS. Run `npm run build:renderers` to regenerate; prestart and predist also regenerate. CSS is served at the root to preserve asset URL resolution.

## Performance and resource lifecycle

- The media catalog builds sorted audio, image and video indexes once per library/metadata revision. Unrelated renders reuse the index; catalog writes and in-place file recovery invalidate it.
- Library restoration uses bounded concurrency. Image thumbnails are loaded through an intersection observer and a single queue; detached thumbnail targets are skipped, and generated thumbnails use Cache Storage.
- Collection lookup and drag selection use indexed/set-based paths to avoid repeatedly scanning the full library.
- Fog rendering uses a worker where supported, with a main-thread fallback. Transition cloud particles are allocated only for mist transitions; an unavailable 2D context commits the media change without leaving a broken overlay.
- Temporary network media cleanup is isolated behind a small injected lifecycle helper. Failed deletion attempts remain tracked, are retried during later peer cleanup and application shutdown, and incomplete uploads use the same retry path.
- Remote-screen heartbeat requests are single-flight. Per-screen media upload caches are invalidated when a peer is closed or recreated, so reused session tokens cannot point at media IDs from an earlier peer. Closing a remote screen also marks its command queue closed: queued work is dropped before encoding, and an in-flight upload is not delivered after the screen closes. Session replacement and rollback use the same lifecycle cleanup path. SSE writes check stream state, cap buffered writes, and bound each offline event queue by both message count (128) and serialized payload size (1 MiB), retaining the newest events under pressure.
- Audio output changes are serialized and guarded by a request epoch. If a selected output disappears or cannot be selected, playback falls back to the system output while retaining the preferred device for a later retry. Audio-device enumeration uses a latest-request epoch so delayed results cannot overwrite a newer device list; permission prompts are ignored if their target screen has already closed.
- Closing a screen releases its playlist-selection state, soundboard Blob references, active-effect state and render cache through module-owned cleanup hooks. Audio output preferences remain persisted by screen slot for restoration; asynchronous network-close failures are handled without retaining stale controller state.
- Electron performance diagnostics are opt-in through environment flags; normal startup does not enable verbose diagnostics.

## Compatibility and verification

Storage keys, IndexedDB schema, Electron application ID, IPC channels, screen tokens and media references are retained. This branch adds no runtime dependencies or storage migration.

Scene launch uses the existing group synchronization protocol as a batch: every screen prepares its visual cue and every configured playlist prepares its first track; the controller waits for all readiness replies, probes each peer clock, and distributes one shared deadline. Before the start is armed, a failed or disconnected peer cancels the entire batch. After arming, audio runs remain independent. Scene cue timers use the calibrated device clock; audio sources use Web Audio scheduling. Video/visual presentation and atmosphere use browser scheduling, and no continuous drift correction is performed. Live groups and scenes have independent identities and types, including when their member lists are empty. Creation only captures selected ungrouped devices; explicit member moves and display closure never delete a container. Empty containers survive session/template storage, and loading a saved template reuses only its unique empty container of the same type. Scene templates contain ordered logical slots, not persistent network credentials. A scene can bind each slot to a unique existing physical screen of the same type or create a new one. Validate the assignment, open any additional windows first, and only then replace the selected displays’ scene state; the device routing ID, window, network token, audio gate and physical output remain intact. Restored scenes leave the preceding presentation (or ordinary placeholder) visible until explicit launch: visual and map assets are staged off-screen, and each configured transition starts at the calibrated deadline. Visual settings and frames are applied only at the scene swap. A temporary SSE interruption retains the current presentation and the browser's successful audio gesture, announces NETWORK_RESUMED rather than READY, and republishes the gate state without replaying the assignment. Only a definitive disconnect clears the display; a new document must unlock audio again. Ordinary group templates are not staged. Sound pads are not launched automatically.

Run `npm test` for the automated regression suite. CI verifies renderer generation, checks that generated bundles are synchronized, and runs the suite on Windows, Debian 12 and Debian 13. Coverage includes network races and cleanup retries, bounded event queues, media recovery and indexing, bounded restoration, thumbnail cancellation, audio routing, soundboard rendering, atmosphere workers, collision-grid behavior and transition fallbacks.

Future architectural work should introduce explicit renderer state interfaces, isolated modules and documented event/command contracts without changing established public paths or storage formats.

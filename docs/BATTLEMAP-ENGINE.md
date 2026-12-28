# Battlemap Engine — Stageborn 1.2.0

**Status:** implementation stabilized in CI; manual acceptance pending  
**Branch:** `feature/battlemap-engine`  
**Base:** `develop` at `040659478d597ca0310235cfdc9190d11bc08efc`

## Product boundary

Battlemap Engine is an optional visual workspace for physical tabletop displays. It presents static and animated maps and supplies visual aids for the game master. Stageborn remains a Tabletop Atmosphere Studio, not a virtual tabletop.

In scope: map composition, physical-scale calibration, square and hex grids, non-destructive fog of war, layers, pan/zoom/rotation, distance measurement, pointer and freeze controls.

Out of scope: rules, initiative, character sheets, combat automation, authoritative game state and replacement of Foundry VTT.

## Existing architecture constraints

- Electron main: `src/main/main.cjs`; sandboxed preload: `src/preload/preload.cjs`.
- Controller and screen renderers communicate through the existing local BroadcastChannel or token-scoped network client. Screen commands are handled in `src/core/renderer-messages.js`; controller messages in `src/core/controller-messages.js`.
- Screen renderer source is concatenated in manifest order by `scripts/renderer-manifest.json`. New renderer sections must be registered there; generated root bundles must not be edited directly.
- Existing media presentation, transitions, frames, atmosphere canvas, media URL lifecycle, screen readiness and language synchronization should be reused.
- Existing project uses Node's built-in test runner. No additional runtime dependency is justified at the design stage.
- Existing persistence includes user libraries and sessions. Map documents must not silently change existing library records, media references, IndexedDB schema or session formats.

## Proposed component boundaries

Keep the first implementation inside the current application architecture; do not introduce a general plugin framework or refactor unrelated renderer code.

1. **Map document model** — validation, defaults, version, map asset references, grid, view, layers and fog metadata. Pure functions, no DOM or Electron dependencies.
2. **Map renderer** — one rendering surface with ordered map, grid, fog and annotation passes. Reuse the existing screen stage and lifecycle. Canvas is the initial rendering backend; keep rendering functions separable so a future backend can be evaluated without changing the document model.
3. **Map interaction** — pointer-to-map coordinate conversion, pan, zoom, rotation, grid calibration, measurement, pointer and freeze state. Keep input handling separate from drawing.
4. **Controller tools** — map selection/import, grid settings, layer visibility, fog editing and screen assignment. All labels and accessible names use the existing RU/EN localization boundary.
5. **Persistence adapter** — versioned map documents stored separately from media library metadata. Asset references point to managed or registered media; do not duplicate large image/video bytes inside JSON documents.
6. **Screen command contract** — explicit, validated commands for loading a map and changing presentation state. Reuse existing screen identity/readiness paths; reject malformed or stale commands.

## Map coordinate model

- Store geometry in map-space units independent of window pixels and device-pixel ratio.
- Keep a single transform between map coordinates and screen coordinates. Pan, zoom and rotation must use the same transform for drawing, hit testing, pointer placement and measurements.
- Persist the map's physical calibration separately from display resolution: a known map distance maps to a user-defined real-world distance and unit. Never infer physical size from monitor pixels.
- Grid geometry is defined in map-space: square grid uses cell size and origin; hex grid additionally defines orientation (pointy-top or flat-top) and cell size. Grid rendering and cell-coordinate conversion must share the same geometry functions.
- Clamp invalid dimensions, reject non-finite coordinates and keep zoom bounds explicit.

## Layers and fog of war

- Layers have stable IDs, explicit order, visibility and lock state. The base map is not destructively modified by grid or fog edits.
- Fog is an editable mask/region model associated with a map, not destructive erasure of source media. Revisions must be undoable or recoverable through saved map state.
- The rendering order is deterministic: base map, ordinary layers, grid, fog mask, then transient aids such as measurement and pointer. The exact ordering of user-created overlay layers is represented explicitly in the document.
- Fog is a security boundary, not merely a visual effect. The current network screen path sends presentation commands and media to token-scoped clients; hiding a region with a client-side overlay does not protect the underlying map. Until a server-side redaction/authorization design is implemented and tested, maps containing hidden information must be restricted to trusted local screens. Do not send raw hidden layers, masks or unrevealed source data to LAN clients.

## First implementation sequence

### Phase 0 — baseline and contract
- Confirm branch base and current CI state.
- Add this design record and map-model test strategy.
- Identify existing media import, screen routing, persistence and localization helpers to reuse.

### Phase 1 — map document and geometry foundation
- Add a pure, versioned map document model and validation.
- Add deterministic square/hex grid geometry and coordinate conversion.
- Add tests for malformed documents, boundaries, rotation, pan/zoom transforms and grid geometry.
- No controller UI or network exposure in this phase.

### Phase 2 — local map presentation
- Add map renderer and lifecycle integration to local screens.
- Support static map assets first; animated maps reuse existing media decoding only where browser support is confirmed.
- Add grid overlay and physical calibration.
- Verify map rendering at different aspect ratios and device-pixel ratios without changing the map coordinate model.

### Phase 3 — editing tools
- Add layers, non-destructive fog editing, measurement, pointer and freeze controls.
- Keep transient pointer/measurement state separate from persisted map content where appropriate.
- Add undo/recovery coverage for edits that could hide or reveal map areas.

### Phase 4 — persistence and integration
- Add a separate map collection and versioned migration path.
- Connect maps to existing screen assignment and session restoration without changing legacy media records.
- Add localization keys in both supported languages and test long translated labels/responsive layouts.

### Phase 5 — validation and release preparation
- Expand automated tests around geometry, persistence, renderer lifecycle, screen routing and fog isolation.
- Run existing `npm run build:renderers` and `npm test` plus focused tests.
- CI must pass on Windows and Debian 12/13.
- Perform a small practical manual QA pass on a physical display for scale calibration, grid alignment, visibility and interaction.
- Request checkpoint packages only after a coherent implementation. No release build, tag, publication or merge to `main` without owner approval.

## Automated test strategy

Use pure-function tests wherever possible. Cover:
- document validation, defaults and forward/backward version handling;
- finite coordinate handling and stable world/screen transforms;
- square and both hex grid orientations, including origin and negative coordinates;
- pan/zoom/rotation round trips and measurement units;
- fog mask serialization, edit/recovery and proof that hidden source data is not included in remote payloads;
- layer ordering, visibility, locking and stable identity;
- renderer cleanup on clear, screen close and map replacement;
- screen readiness, stale command rejection and session restore compatibility.

Tests should be deterministic, fast and independent of a live Electron window unless an integration boundary specifically requires it.

## Decisions intentionally deferred

- Whether the map editor opens as a dedicated workspace or as an inspector mode in the existing controller.
- Exact fog editing gestures and whether polygon, brush or both are needed in the first usable version.
- Whether animated maps are limited to existing browser-supported video formats or include animated image formats.
- Whether and how LAN clients can receive maps with unrevealed regions. This requires a threat model and server-side enforcement, not a client-only visibility toggle.

## Phase 2 implementation checkpoint

Static local maps use a canvas backed by the existing image decode and media lifecycle. The painter shares map geometry with hit testing, clips to map bounds, and skips dense grids (under four CSS pixels per cell size or over 20,000 candidate cells). Canvas backing storage is capped near 16 million pixels and DPR 2. Map updates retain asset identity and dimensions. Ordinary media replacement, clearing and closing release the map resize observer. Decorative frames and atmosphere are disabled on the canvas for this initial calibration-oriented mode. Unsupported layers, fog and remote map commands are rejected before decoding. Controller UI, animated maps, physical calibration controls and persistence remain pending. This checkpoint is not a release.

## Controller checkpoint

The first local static map controller uses a responsive dialog and existing library selection. It addresses one ready local display, supports map-space center, zoom, rotation, grid origin, size, color and opacity, and computes physical zoom from a measured CSS-pixels-per-mm value. Hex physical size is across flats. Map assignments are transient, restored on display readiness during the current controller session, cleared on ordinary media replacement or session restore; map persistence is deferred. Explicit apply currently reloads the map image to avoid relying on an unacknowledged update. Labels use the existing RU/EN dictionary. No new runtime dependencies.

## Navigation and physical reference checkpoint

The controller preview shares the map painter with the local output; its fit multiplier is relative to map dimensions, not a pixel-perfect simulation of the target display. Drag pans; wheel zooms around the cursor; Shift+wheel rotates around the cursor. Numeric controls remain keyboard-accessible. A local-only 400 CSS-pixel reference permits physical measurement and derives pixels/mm. The reference is dismissed on apply, close, normal media replacement or clear; very narrow displays cannot show it. Actual display calibration must be measured at the intended display scaling/fullscreen configuration. Settings still require explicit apply and reload the image; acknowledged incremental updates remain pending.

## Fog checkpoint

Fog regions are ordered map-space reveal/hide operations. Missing operation in early version-1 documents means reveal. The mask starts opaque and is composited on an independent canvas; a failure obscures the output. The GM preview shows the mask at 35% opacity. The local controller supports rectangular reveal/hide by drag, undo last region, hide all and toggle. A rotated view selects a map-axis-aligned rectangle. Changes require explicit apply; no source pixels are modified. LAN commands remain blocked. Layer assets and layer editing are not yet implemented.

## Layers checkpoint

Local image layers have stable IDs, map-space rectangular bounds, visibility, opacity, lock and explicit order. The controller loads PNG/JPEG/WebP layers separately from the base image; asset blobs remain outside the map JSON and are retained only for the current assignment. The screen validates the complete asset list before decoding, commits only after all images decode, and releases bitmaps on replacement/clear/close or failed decode. Layers are composed before grid and fog. Locked layers cannot be altered or crossed by reordering until unlocked. LAN delivery, persistent asset storage and animated layers remain deferred. UI uses numeric position/size controls and up/down ordering; no drag-to-reorder yet.

## GM tools checkpoint

Pointer and Euclidean measurement use transient map coordinates and are drawn after fog. Measurement uses the document's configurable game distance calibration, independent of physical display calibration. Tools are local-only, validated against map bounds and reset on replacement. Freeze copies the current rendered canvas into a separate covering frame; subsequent explicit applies update the underlying display until thaw. Ordinary media/clear, disconnect and editor close release freeze. Audio is independent. Freeze and calibration reference are mutually excluded in the controller. Commands are currently unacknowledged; actual display readiness and visual behavior require further verification. Animated maps and persistence remain pending.

## Animated map checkpoint

Base maps can use static images or browser-decodable videos. Videos loop muted, use the existing screen media preparation path, and feed the shared painter. Native video frame callbacks are preferred, with a timestamp-filtered animation-frame fallback. Canvas backing allocation changes only with size. Preview and output release callback and media resources independently. Image overlays remain static. Decoder support depends on the installed Chromium build; no extra codecs or dependencies are introduced. Freeze retains a composed frame while the underlying video continues. Actual video playback and performance on physical displays require visual acceptance.

## Persistence and reliability checkpoint

Local media references and legacy blobs use a shared asset adapter. Base and layer originals are stored in the existing media library; session assignments serialize their stable keys and a versioned map document. Missing assets prevent partial restoration. OPEN_BATTLEMAP and UPDATE_BATTLEMAP carry request IDs; only the matching acknowledgement commits the controller assignment. Metadata-only updates reuse the decoded source and layers. Timeout or replacement invalidates outstanding requests. Temporary ruler, pointer and freeze state are not persisted; their commands are not yet acknowledged.

## Prepared map catalog checkpoint

The independent catalog uses stageborn.battlemaps.v1, retaining named versioned assignments by library key. It allows draft editing without a player display, saving, copying, reopening and removing records without deleting media. Corrupt catalog data is not overwritten automatically, and quota failures preserve previous in-memory data. Catalog records and session assignments are independent snapshots. Acknowledgements must not replace a newer editor draft. Actual Electron UI, multi-window behavior, memory and physical display calibration still need acceptance; LAN battlemap delivery remains out of scope for this checkpoint.

## Resource reliability audit

Layer decoding is limited to 64 Mi pixels per assignment (approximately 256 MiB of RGBA pixels, excluding base media, temporary decoding, GPU copies and canvases). This is a post-decode guard, not a total process memory limit. Superseded screen loads abort local layer fetches and close late bitmaps. Invalid fog drag coordinates are rejected before clipping. Repeated frame errors are reported once until successful rendering resumes. Physical performance and Electron integration remain unverified.

## Command state audit

Freeze now uses a separate short acknowledgement tracker, reusing map-command. Applying a map is blocked while freeze is pending. Closing the editor sends an unconditional thaw and invalidates pending freeze requests. Freeze failures trigger a best-effort thaw; no claim is made that a disconnected screen received it. Pointer and ruler remain transient unacknowledged commands.

## Persistence integrity audit

Catalog records and session assignments share the same version-1 map/reference validation. Invalid stored catalogs and structurally malformed sessions are not silently overwritten. Stale localStorage snapshots reject writes when a change is detected; this is optimistic conflict detection, not an atomic cross-window transaction. Reopen the controller after a conflict. Failed map restoration never falls back to a bare visual or web source in the local window configuration. Missing tracks are excluded. Original file keys and schema versions remain unchanged.

Regression correction: valid sessions in a partially malformed collection remain readable, while writes are blocked to preserve the original data. Recoverable missing media references in playlists remain intact so relinking continues to work.

## UI and localization audit

The prepared-map catalog belongs to the media library, not the top-level application layout. Dynamic editor target/status labels are refreshed when the language changes. Display-only buttons are disabled for offline drafts. Layer numeric inputs have visible translated labels and can wrap within narrow layouts. Preview accessibility links its navigation instructions. Static and dynamic English label coverage is checked automatically; actual narrow-window rendering and keyboard-only interaction still need acceptance.

## Performance audit: fog mask reuse

The shared painter caches successfully composed fog masks per canvas using a WeakMap. The key includes viewport, backing dimensions, map dimensions, camera and fog contents, so in-place edits invalidate the mask. Failed composition is never cached and still blacks out the output. The optimization avoids repeated mask rasterization, not per-frame compositing or key serialization. No FPS improvement is claimed without measurements.

Grid geometry is cached per drawing context, retaining only the most recent bounded vertex set. Mutable camera/grid edits and viewport changes invalidate it. Drawing and compositing still occur per frame. No measured FPS claim is made.

## Acceptance checkpoint — 2026-12-23

Automated baseline: commit 2bb6029c5644c453b2f36af68e91f8cf0a3cc3ae, workflow https://github.com/JIoDuH/Stageborn/actions/runs/51320466416. Windows, Debian 12 and Debian 13 each passed 296/296 tests (888/888 total, zero failures or skips). This is not Electron or physical-display acceptance.

Minimal manual acceptance (use a disposable session and local screen):

1. Open a static map with a layer, reveal and hide fog, pan/zoom/rotate, switch square and hex grids. Check that the player view never exposes hidden areas. Verify a pointer and measured distance.
2. Measure the 400 CSS pixel reference on the actual display, apply calibration and measure one known grid cell physically.
3. Open a looping video map, freeze, edit the map, thaw, then replace it with ordinary media. Check continuity of independent audio and absence of stale overlays.
4. Save a prepared map and session, restart the application, restore both, and confirm camera, layers and fog. In a disposable copy, make an original unavailable and confirm no unmasked fallback.
5. Switch RU/EN in the editor and narrow the window; check visible labels, keyboard access and layout. Verify local map commands do not affect a network screen.

Record OS, display scaling, media type and any reproducible failure. Do not repeat unit-level scenarios manually. Actual FPS and GPU memory are not measured by the CI. Release, merge and packaging require owner approval.

## Acceptance rejection and approved workspace redesign — 2026-12-23

Owner rejected the current editor: full-map preview does not match the player viewport and the scrolling settings form is unsuitable during play. Release 1.2.0 is blocked. The owner-approved workspace mockup is the layout reference: dark brown/gold theme, top title and screen/action toolbar, narrow left icon toolbar, dominant central player-view canvas, bottom zoom controls, bottom-right overview minimap, right layers/grid/calibration/settings sidebar, bottom connection status. Preserve this layout rather than substituting another design. Responsive layout and RU/EN localization remain required.

Use one camera and actual target viewport dimensions, with proportional preview scaling and letterboxing. Distinguish pending edits and acknowledged player state; GM fog visibility is an intentional exception. Fit-to-screen is explicit and must not silently override physical calibration. Keep existing independent engine modules.

Interaction baseline: selected tool + primary mouse button; Ctrl+drag temporarily pans; wheel zooms; Shift+wheel rotates; Alt+primary temporarily points; Ctrl+Z undoes fog edit; Escape cancels gesture. Capture the gesture mode at pointer-down, handle pointer cancellation, and avoid intercepting shortcuts in text inputs. Provide accessible named toolbar controls and translated hints. These shortcut assignments are implementation defaults, subject to real-world acceptance and OS modifier conflicts.

Implement viewport synchronization and workspace redesign before repeating acceptance. No release, merge or packaging without owner approval.

## Owner feedback — 2026-12-24

The local editor can be minimized independently of the player scene. Minimize retains draft fields, layers, fog, tools and freeze; explicit World/Battle switching restores ordinary media using configured transitions. Local map and Web Source are alternative battle sources; select the source in World mode. Only one retained editor is supported for now. A session saved in World mode retains ordinary media, not the inactive transient map; save the map to the prepared catalog for reuse. Active battle sessions must not fall back to an unmasked source. Manual acceptance remains required on physical displays.

## Second owner acceptance — 2026-12-24

Opening the local editor in World prepares privately; only explicit World/Battle enters battle. Minimize preserves scene and editor, Close returns to World and discards the editor. New maps start fitted with no grid; saved maps and resumed editors retain settings. Further UI and thaw refinement required before acceptance.

## Workspace stabilization and acceptance gate — 2026-12-25

Latest tested code baseline: `069af12cc92f83da81bba53faec37f41c70e7322`, [CI](https://github.com/JIoDuH/Stageborn/actions/runs/51723059598), successful renderer build, generated-file consistency and npm test on Windows, Debian 12 and Debian 13. PR #28 targets develop and is not merged. Manual artifact acceptance remains pending; exact latest test count and measured FPS/memory are not established.

- GM navigation is independent of the player viewport; verify wheel zoom, middle-button pan, right-button cancellation, primary-button tool use, live ruler/grid snapping and minimap. This supersedes earlier single-camera/gesture defaults where inconsistent.
- Battlemap drawer reveals leftward from the right control column; playlist reveals upward from player controls. Closing reverses the animation; the main desktop layout must stay stationary. Local and Web Source workspaces expand and restore by resizing their bounds. Check both directions with native web content and reduced motion.
- The player occupies the bottom of the right column with a matching-width playlist. Drag several tracks onto an inactive tab, check the target and original queues, then test Ctrl/Shift selection, trash (selected rows) and broom (confirmed clear).
- World selection never creates a battlemap. Use Make battlemap on images or videos, then select a prepared map. With no selection or assignment, the editor offers catalog choices.
- Library audio drops into playlist and soundboard reference originals; screen drops and soundboard ordering are supported. Verify compatible targets, playlist reveal, cancellation and no unintended playback. Full global drag-and-drop coverage is not claimed.
- Web Source native dock geometry, overlay routing and control zoom were corrected; verify Foundry without fullscreen toggling, including narrow layouts and restoration of zoom. Prepared map selection uses shared library styling in both themes.
- Verify static/video maps, layers, fog isolation, physical calibration, Freeze, World/Battle, session recovery, RU/EN, layout and audio continuity on the actual artifact. Record reproducible failures and environment. CI does not replace runtime acceptance.

Relevant commits: 42e2e35, 248c90c, f296517, 1ffd68e, c818689, 069af12. Owner is preparing a test artifact. No functional changes, merge, release or new stage branch until feedback and approval. Next stage: [External Feedback & Reliability](EXTERNAL-FEEDBACK-RELIABILITY.md).

### Controller acceptance follow-up (2026-12-25)

- Open the prepared map picker with no selected map. Check image and video thumbnails, keyboard activation and unavailable originals.
- Test minimize, expand, restore and close at the edges of the title buttons in both workspaces. Include a docked Web Source and an exit dialog above its native view.
- Named sessions now include optional per-screen sound pads with library keys. Choosing a new sound file registers it in the library. Existing sessions without pads still load.
- Change the mixer or a pad, then test both the title close button and Alt+F4. Cancel, save as new, confirm overwrite and discard separately. A failed save must keep the controller open.
- A single separate recovery slot is updated every 15 minutes for changed sessions. It does not overwrite named saves. Restart and verify that restoration is optional, a recovered draft still needs a manual save, and the map editor retains its separate unsaved-map prompt.


## Final integration and release authorization — 2026-12-28

The earlier workspace rejection and manual-acceptance gate are historical. The redesigned editor and subsequent scene/group, audio and controller stabilization were accepted by the owner after testing the latest test build; the owner authorized integration and the 1.2.0 stable release. PR #28 and #32 merged the accepted `d2ebf3e` into main as `5d1cb80` with no file differences. [Main CI](https://github.com/JIoDuH/Stageborn/actions/runs/52315105671) passed 541 tests on each Windows, Debian 12 and Debian 13, without failures or skips. Feature freeze remains in force. See [1.2.0 release notes](releases/1.2.0.md) for the changes since Preview and remaining limitations; no exhaustive runtime or performance claims are made.

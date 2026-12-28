# Stageborn roadmap

Updated 2026-12-28. Ordered priorities, not release or delivery commitments.

## Current foundation

Stageborn 1.2.0 — Battlemap Engine & Synchronized Scenes is the accepted source baseline on main. The release uses Windows x64 (NSIS/Portable) and Debian amd64 (DEB/AppImage) packages. See Releases for the current published stable version. Debian 13 is the primary manual test environment; Debian 12 compatibility is covered by CI. Ubuntu and Linux Mint remain secondary targets requiring runtime validation.

Media Recovery, independent local and network displays, multi-screen visual selection, media profiles, sessions, playlists, mixer, soundboard, frames and transitions are implemented. Web Source supports local displays with isolated web content and manual World/Battle switching; Foundry remains responsible for game rules and permissions. A full application restart may require signing in again. Network Web Source and native Chromecast are not implemented.

Development Workflow 2.0 separates fast CI from on-demand packages and focused manual QA. See DEVELOPMENT-WORKFLOW.md. Preserve user data, required main checks and existing functionality. Internationalization & Reliability Update is complete and integrated into main: Russian and English UI, unified settings, event-driven media tracking, localized notifications and session/playlist recovery are covered by the accepted implementation and CI.

## Ordered development priorities

1. **Battlemap Engine (integrated for 1.2.0)** — optional static and animated maps for physical tabletop displays, physical grid calibration, square/hex grids, fog of war, navigation, rotation, layers, measurement, pointer and freeze tools. Hidden map data must not be exposed to network clients; client-side masking is insufficient. No digital rules engine required.
2. **External Feedback & Reliability (partially implemented in 1.2.0)** — accepted controller, screen, scene, synchronization and recovery refinements are integrated. Remaining feedback and reliability tasks stay tracked for prioritization after the release; no new functionality during the 1.2.0 freeze. See [stage plan](docs/EXTERNAL-FEEDBACK-RELIABILITY.md).
3. **Stageborn Distribution** — AppImage Catalog and AppImageHub; investigate other Linux distribution channels. Submission requirements and acceptance remain to be verified.
4. **Scene Director (basic scenes shipped in 1.2.0)** — future expansion of coordinated scene authoring beyond the implemented reusable scene/group templates and synchronized launches.
5. **Modular Architecture** — versioned Module API, explicit dependencies, lifecycle, settings, error isolation and safe installation/removal. Consider future module boundaries during earlier stages without advancing this stage.
6. **Atmosphere Engine** — independent Adaptive Soundscape and Visual Atmosphere modules: layered audio, presets, random sound events, weather, smoke, sparks and time-of-day effects.
7. **Cinematic Engine** — extend Decorative Frames with Parallax Scenes, Living Illustrations (animated introductions settling into still illustrations), JRPG-inspired Battle Transitions and Cinematic Timeline for synchronized media and events.
8. **Chromecast Engine** — device discovery and independent media casting with frames and effects, without requiring an installed Chromium browser. Practical development depends on hardware access.
9. **Player Companion** — separate development branch, personalized media and native interactive Foundry character sheets through a first-party integration, World/Character modes and per-player data isolation. No replacement game mechanics or mandatory third-party module. Prototype and validate permissions, mobile behavior and reconnects before integration.
10. **Stageborn Workshop** — community and premium content packs, local installation, safe extension handling and optional license verification with a humorous Pirate Edition concept. Preserve free core functionality and user data; no hidden telemetry or punitive behavior. Commercial licensing and compatibility with AGPL-3.0-only require separate review. Do not equate lawful source modifications with piracy.

## Conceptual architecture

Stageborn Core and Module API provide shared foundations. Scene Director coordinates Media Engine, Sound Engine, Atmosphere Engine, Cinematic Engine, Battlemap Engine and Web Source. Local/network displays, Chromecast and Player Companion are output channels. Workshop extends available content and modules.

These are proposed boundaries, not a description of verified source architecture. Combining roadmap stages does not imply merging their implementations.

## Continuing maintenance

Maintain library collections, tags, thumbnails, profiles, recovery, performance and backups; improve audio fades and crossfades where appropriate. Preserve built-in branding, Relic textures and bundled samples. Manual video transport controls and system icon experiments remain deferred.

Stageborn is a Tabletop Atmosphere Studio (TAS), not a virtual tabletop. Release numbers, dates and implementation details remain subject to review. Roadmap approval is not authorization to change code, merge, build or publish.

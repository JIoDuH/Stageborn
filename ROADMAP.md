# Stageborn roadmap

Updated 2026-12-18. Priorities, not release commitments.

## Current foundation

- Repository foundation: implemented; ongoing CI, dependency maintenance and documentation.
- Native distribution: 1.0.0 published for Windows x64 (NSIS/Portable) and Debian amd64 (DEB/AppImage). Debian 13 is the primary Linux target, with Debian 12 compatibility; Ubuntu and Linux Mint are secondary targets. Clean-machine and package-specific runtime validation remain open.
- Media Recovery: single-file relinking is implemented in PR #9; automated CI and package builds passed. Owner-reported Debian 13 manual QA passed 15/15; other platform runtime coverage remains limited. Windows MR-10 was waived. Follow-ups: error notification visibility, session playlist autoplay investigation and event-driven live file monitoring. Preserve existing library keys and user data.

## Next user-facing feature: Web Source / Foundry

- Configure two sources per selected local screen: World (a library image) and Battle (the URL of a shared Foundry VTT player client).
- Switch manually using existing transition effects, without changing other screens. Video as a World source is a possible extension.
- Prefer a reusable Web Source rather than a Foundry-specific integration; explore configurable mode names, persistent authenticated sessions and preloading.
- Foundry remains responsible for player permissions and fog of war. No Foundry module, automated combat or Event Engine is required for the first iteration.
- Validate untrusted web-content isolation from Electron privileges and IPC, session isolation, network failure recovery, transitions and screen independence. Never store plaintext passwords.
- First iteration targets local displays only; network Web Source and native Chromecast are deferred.
- Implementation has not started; no release number is assigned. Media Recovery integration remains subject to owner approval.

## Parallel priority: developer experience

Development Workflow 2.0 is integrated: fast CI, on-demand Quick and Full checkpoint packages, focused manual QA and tag-triggered release builds. Quick package runtime validation remains open. Preserve required main checks, security and data integrity. See DEVELOPMENT-WORKFLOW.md.

## Subsequent priorities

- Media Engine: extend persistent library, collections, tags, thumbnails and profiles; batch recovery, performance and backup.
- Soundscape: extend mixer, playlists and soundboard with fades, crossfade and adaptive/random ambience.
- Director: scene orchestration, groups, sequences, Preview/Live and control improvements.
- Living Worlds: expand atmospheric effects, parallax, lighting and frame tools.
- Cast Engine: discovery, independent casting and diagnostics; native Chromecast pending hardware validation.
- Ecosystem: optional user-imported frame/audio packs and individual local files, future extension APIs and integrations. Preserve built-in branding, Relic UI textures and bundled samples.

Stageborn is a Tabletop Atmosphere Studio, not a virtual tabletop. Manual video transport controls and system icon experiments are deferred.

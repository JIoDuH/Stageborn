# External Feedback & Reliability

Approved 2026-12-25. Status updated 2026-12-28: Battlemap Engine, prepared scenes and the implemented controller, screen and audio reliability refinements were accepted and merged into main for 1.2.0. Remaining workstreams below are backlog, not a claim that all external feedback has been resolved. No additional features during the 1.2.0 release freeze; Distribution follows release. The originally planned separate branch `feature/external-feedback-reliability` was not used for these integrated changes.

## Goal

Castoria's simplicity with Stageborn's capabilities. Preserve visual identity, existing features, RU/EN, user data and project compatibility. Prioritize quality over feature expansion. Apply Unix principles: simplicity, modularity, clarity, reuse, reliability and minimal dependencies.

## Workstreams

- External Feedback: collect feedback from independent GMs; reproduce and prioritize issues. Investigate phone network-screen ERR_EMPTY_RESPONSE, reported one-off crash when starting music over video, and Foundry load; reports are not confirmed reproducible defects.
- UI/UX: audit actual Castoria and Stageborn workflows; reduce visual clutter, improve hierarchy and consistency, separate persistent controls from on-demand panels and rare settings. Keep the established visual identity. Agree on prototypes before substantial redesign. Audio UI/UX and library drag-and-drop already partly implemented in Battlemap; accept those changes before extending them.
- Reliability: screen configuration lifecycle, reopen/delete and numbering; unsaved-change exit prompt (save/discard/cancel); media/frame aspect ratios; session recovery and data integrity; update notifications (RU/EN, offline nonblocking) and upgrade preservation for NSIS/DEB/Portable/AppImage.
- Performance: measure responsiveness, FPS, CPU/GPU and memory where practical; address demonstrated bottlenecks, including Foundry integration. Do not claim improvements without measurements.
- Quality of Life: consistent interactions, shortcuts, context menus, fewer steps, responsive layouts and audio fades; design exact fade parameters separately.

## Acceptance

Test realistic GM workflows, both languages, themes, window sizes, local/network display boundaries, recovery and upgrade paths. Preserve automated CI across Windows and Debian 12/13. Work in coherent blocks, not scattered patches. No release or merge without owner approval. No new features merely to fill the stage.

The project tracker records E01–E16; existing specific tasks remain in scope. The Battlemap acceptance gate is documented in [BATTLEMAP-ENGINE.md](BATTLEMAP-ENGINE.md).

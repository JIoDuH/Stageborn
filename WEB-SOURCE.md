# Web Source — initial core

Local Electron screens only. A separate sandboxed WebContentsView overlays the existing media renderer; World hides and mutes it without destroying the page. Same-origin persistent browser storage is shared by screens configured for that origin; live page instances are separate. HTTP(S) and same-origin WebSocket requests only. External assets and cross-origin login are not supported by this initial policy. Stageborn port 8765 is blocked. No preload or privileged IPC in the external view.

Initial switching is immediate. Existing visual transition integration, saved-session URL restoration, failure recovery, and real Foundry WebGL/runtime validation remain outstanding. Not release-ready. Never enter GM credentials on a player display.

Saved sessions restore the configured URL in World mode. Reconnect explicitly recreates the view using its persistent origin partition. Main-frame load failures hide the external view; renderer crashes dispose it. Controller status synchronization and animated transitions still require validation and further work.

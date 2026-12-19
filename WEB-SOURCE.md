# Web Source — initial core

Local Electron screens only. A separate sandboxed WebContentsView overlays the existing media renderer; World hides and mutes it without destroying the page. Same-origin persistent browser storage is shared by screens configured for that origin; live page instances are separate. HTTP(S) and same-origin WebSocket requests only. External assets and cross-origin login are not supported by this initial policy. Stageborn port 8765 is blocked. No preload or privileged IPC in the external view.

Released in 1.1.0. Native transitions support fade, shadow, radiance, sunblind, mist/fog and none. Saved-session URL restoration and explicit reconnect are implemented. The maintainer reported successful Foundry use on Debian 13; broader runtime and security validation remain open. Never enter GM credentials on a player display.

Saved sessions restore the configured URL in World mode. Reconnect explicitly recreates the view using its persistent origin partition. Main-frame load failures hide the external view; renderer crashes dispose it. Matching live views are reused during session restoration where possible. A full application restart may require signing in again. Controller status synchronization and failure cases still require broader validation.

Security review: the curtain uses a separate in-memory partition and generated static markup, not external page content. Origin filtering is not a complete network isolation boundary (for example DNS changes and browser networking outside request interception require further assessment). Test against a trusted Foundry server only. URLs are stored in saved sessions; do not include secret tokens or passwords in them. Persistent browser storage is shared per origin. No runtime security verification has been performed.

## Cinematic transitions and Control

The native overlay now renders the existing shadow, radiance, sunblind and fog algorithms; fade uses an outgoing still image (shadow fallback). None switches immediately. Control temporarily reparents the same live view into a modal child window centered on the controller. Battle retains an in-memory still when capture succeeds; World retains media. Closing or Escape restores the previous mode. Foundry audio is muted while controlling. No credentials are read. Native composition, capture, WebGL retention and timing require real Electron validation; mocked tests do not prove them.

## Performance experiment

World detaches the hidden external view without closing its page; Battle and Control reattach it. Chromium background throttling is enabled for the external view only. The media renderer and audio policy are unchanged. Actual timer throttling, GPU use and session retention require native validation. With STAGEBORN_WEB_DIAGNOSTICS=1, lifecycle events log Electron process CPU/memory snapshots and GPU feature status to stdout; no URLs or credentials are logged. These are point-in-time process metrics, not per-view GPU utilization or a benchmark. Compare sustained OS metrics in World, Battle and Control after warm-up.

## Release validation

The maintainer reported all six transitions working in both directions before the additional anti-flicker fix, and accepted re-login after a full restart. Final multi-screen testing was reported successful. No comprehensive security or GPU benchmark is claimed.

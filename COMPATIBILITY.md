# Compatibility matrix — 1.0.0

| Target | Automated evidence | Manual runtime evidence |
| --- | --- | --- |
| Windows x64 NSIS / portable | Windows CI and package builds passed | Windows installation and launch reported; individual formats not separately confirmed |
| Debian 13 amd64 | Debian 13 Node CI; Linux packages built | Linux installation and launch reported; exact OS/package combination not recorded |
| Debian 12 amd64 | Debian 12 Node CI | Clean-machine runtime pending |
| Ubuntu / Linux Mint | Not separately tested | Pending |
| Native Chromecast | Not implemented | Hardware validation pending |

Node container checks are not desktop runtime tests. For each package validate installation, launch, local and network screens, audio, media persistence, uninstall and upgrade with existing data. Packages are unsigned.

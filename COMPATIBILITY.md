# Compatibility matrix — 1.2.0

| Target | Automated evidence | Manual runtime evidence |
| --- | --- | --- |
| Windows x64 NSIS / portable | 541/541 tests on Windows CI for accepted source | Format-specific 1.2.0 package smoke test not recorded |
| Debian 13 amd64 | 541/541 tests on Debian 13 CI | Maintainer confirmed accepted test build worked on their equipment; exact OS/package matrix not recorded |
| Debian 12 amd64 | 541/541 tests on Debian 12 CI | Clean-machine runtime not established |
| Ubuntu / Linux Mint | Not separately tested | Pending |
| Native Chromecast | Not implemented | Hardware validation pending |

Accepted source: `d2ebf3e`, integrated without file differences as `5d1cb80`. [Main CI](https://github.com/JIoDuH/Stageborn/actions/runs/52315105671): no failures or skipped tests on any of the three targets. Node container checks are not desktop runtime tests. Release packages are unsigned; check SHA256SUMS.txt and verify installation, upgrade, launch, local/network screens, audio and user data on the intended OS. Interactive battlemaps and Web Source are local-only; network screens are intended for trusted LANs.

## Historical matrix

# Compatibility matrix — 1.1.0

| Target | Automated evidence | Manual runtime evidence |
| --- | --- | --- |
| Windows x64 NSIS / portable | Windows CI and package builds passed | Maintainer reported Windows launch in final 1.1.0 smoke test; individual formats not separately confirmed |
| Debian 13 amd64 | Debian 13 Node CI; Linux packages built | Maintainer reported Debian 13 Media Recovery QA 15/15 before release and Linux launch in final smoke test; exact final package format not recorded |
| Debian 12 amd64 | Debian 12 Node CI | Clean-machine runtime pending |
| Ubuntu / Linux Mint | Not separately tested | Pending |
| Native Chromecast | Not implemented | Hardware validation pending |

Node container checks are not desktop runtime tests. For each package validate installation, launch, local and network screens, audio, media persistence, uninstall and upgrade with existing data. Packages are unsigned.

Release evidence: CI 50314546670, native packages 50314832781, final smoke 4/4 (Linux and Windows launch, version in both themes), verified binary checksums and tag workflow 50334250093. Not a complete runtime matrix.

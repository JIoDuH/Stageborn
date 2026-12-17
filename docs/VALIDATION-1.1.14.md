# 1.1.14 — Video Control & Reliability

Source test build for Linux and Windows. Video controls are per selected screen; browser Picture-in-Picture is disabled where supported. Preview controls remain unchanged. Video position is not yet restored on reconnect. Electron repair removes stale path markers and explicitly runs the Electron installer; launchers skip dependency lifecycle scripts and run the existing prestart verification. Windows repair has not been tested on Windows.

Dependency audit and lockfile generation remain pending: npm registry metadata was not available in the offline cache. Existing dependency versions retained. No claim of vulnerability remediation. Run npm audit on a connected machine. Native packaging remains a separate milestone.

Manual GUI, clean install and regression tests pending on both platforms.

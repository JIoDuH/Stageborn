#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
fail() { echo "$*" >&2; if [[ -t 0 ]]; then read -r -p 'Press Enter to close...' || true; fi; exit 1; }
[[ -f package.json ]] || fail 'Put this launcher next to package.json in the Stageborn folder.'
command -v node >/dev/null && command -v npm >/dev/null || fail 'Install Node.js 22 LTS and npm: https://nodejs.org/'
if ! node -e "for(const n of Object.keys({...require('./package.json').dependencies,...require('./package.json').devDependencies}))require.resolve(n)" >/dev/null 2>&1; then
  echo 'Installing Stageborn dependencies...'
  npm install --include=dev --ignore-scripts || fail 'Dependency installation failed. Send the console output to the developer.'
fi
npm start || fail 'Stageborn could not start. Send the console output to the developer.'

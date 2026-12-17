#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
version=$(node -p "require('./node_modules/electron/package.json').version")
[[ $(uname -m) == x86_64 ]] || { echo 'Этот скрипт предназначен для Linux x64'; exit 1; }
zip=$(find "$HOME/.cache/electron" -name "electron-v${version}-linux-x64.zip" -print -quit)
[[ -n "$zip" ]] || { echo 'Архив не найден. Сначала запусти node node_modules/electron/install.js'; exit 1; }
unzip -tq "$zip"
tmp=$(mktemp -d node_modules/electron/.repair.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
unzip -oq "$zip" -d "$tmp"
test -f "$tmp/electron"
chmod +x "$tmp/electron" "$tmp/chrome-sandbox" "$tmp/chrome_crashpad_handler"
rm -rf node_modules/electron/dist
mv "$tmp" node_modules/electron/dist
printf electron > node_modules/electron/path.txt
node_modules/electron/dist/electron --version

#!/usr/bin/env bash
# Builds the end-to-end test copy of the extension in .output-e2e/chrome-mv3:
# the packaged zip, unpacked, with a manifest that adds the `tabs` permission
# (so popup.html?tabId=N can run in a tab) and a fixed key (so the extension
# id is known before the browser starts). Never shipped.
set -euo pipefail

cd "$(dirname "$0")/.."

zip=$(bash tools/package.sh)
out=.output-e2e/chrome-mv3
rm -rf "$out"
mkdir -p "$out"
unzip -q "$zip" -d "$out"

node - "$out/manifest.json" "$(cat tests/e2e/extension-key.txt)" <<'JS'
const fs = require('node:fs');
const [file, key] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
manifest.permissions = [...manifest.permissions, 'tabs'];
manifest.key = key.trim();
fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
JS
echo "$out"

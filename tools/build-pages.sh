#!/usr/bin/env bash
# Builds the GitHub Pages site in .output/demo: the demo (demo/), a root
# page that forwards to it, and PRIVACY.md as privacy.html. Renders the
# Markdown with GitHub's API, so `gh` must be signed in (in CI, GH_TOKEN).
set -euo pipefail

cd "$(dirname "$0")/.."
out=.output/demo

pnpm build:demo

cat > "$out/index.html" <<'HTML'
<!doctype html>
<meta charset="utf-8">
<title>Scalpel</title>
<meta http-equiv="refresh" content="0; url=demo/">
<link rel="canonical" href="demo/">
<a href="demo/">Open the Scalpel demo</a>
HTML

body=$(gh api markdown -f mode=markdown -f text="$(cat PRIVACY.md)")
cat > "$out/privacy.html" <<HTML
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scalpel privacy policy</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.6; }
  body { max-width: 720px; margin: 0 auto; padding: 24px 16px 64px; }
  code { font-size: 0.9em; }
</style>
</head>
<body>
$body
<p><a href="demo/">Try Scalpel in your browser</a></p>
</body>
</html>
HTML

echo "$out"

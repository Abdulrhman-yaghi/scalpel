#!/usr/bin/env bash
# Builds dist/snatch-url-<version>.zip for the Chrome Web Store and Firefox AMO.
# Only the files listed in FILES are packed. A new runtime file must be added
# here, or the check below fails the build.
set -euo pipefail

cd "$(dirname "$0")/.."

FILES=(
  manifest.json
  popup.html popup.js
  options.html options.js
  styles.css
  date-detect.js edit-flow.js icons.js settings.js themes.js
  url-model.js url-tokens.js value-inspect.js
  vendor/cally.js
  icon16.png icon48.png icon128.png
  LICENSE THIRD_PARTY_NOTICES.md
)

json_version() {
  node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).version)' "$1"
}

manifest_version=$(json_version manifest.json)
package_version=$(json_version package.json)
if [[ "$manifest_version" != "$package_version" ]]; then
  echo "error: manifest.json version ($manifest_version) differs from package.json version ($package_version)" >&2
  exit 1
fi

for f in "${FILES[@]}"; do
  [[ -f "$f" ]] || { echo "error: $f is in the allowlist but does not exist" >&2; exit 1; }
done

# Every relative import, script and stylesheet referenced by a packed file
# must itself be packed.
missing=0
for f in "${FILES[@]}"; do
  case "$f" in
    *.js) refs=$(grep -oE "(from|import) +['\"]\./[^'\"]+['\"]" "$f" | grep -oE "\./[^'\"]+" || true) ;;
    *.html) refs=$(grep -oE "(src|href)=\"[^\":#]+\"" "$f" | sed -E 's/^[a-z]+="(\.\/)?//; s/"$//' || true) ;;
    *) refs="" ;;
  esac
  for r in $refs; do
    r=${r#./}
    if ! printf '%s\n' "${FILES[@]}" | grep -qxF "$r"; then
      echo "error: $f references $r, which is not in the allowlist" >&2
      missing=1
    fi
  done
done
[[ $missing -eq 0 ]] || exit 1

out="dist/snatch-url-${manifest_version}.zip"
mkdir -p dist
rm -f "$out"
zip -q -X "$out" "${FILES[@]}"
echo "$out"

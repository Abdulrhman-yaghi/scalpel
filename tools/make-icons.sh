#!/usr/bin/env sh
# Regenerates the extension icons. Self-made glyph, no external artwork.
# The icon is a pair of cherries: the mnemonic is "cherry picking" the parts
# of a URL you want. Requires ImageMagick 7 (`magick`). Run from the repo
# root: sh tools/make-icons.sh. Writes public/icon/{16,32,48,128}.png.
set -eu

out=public/icon
tmp=$(mktemp -d)
art=$tmp/art.png
trap 'rm -rf "$tmp"' EXIT

BG='#cba6f7'      # mauve, matches the popup accent
STEM='#1e1e2e'    # popup background, used as the stem / leaf colour
CHERRY='#c0392b'  # deep cherry red

magick -size 128x128 xc:none \
  -fill "$BG" -draw 'roundrectangle 4,4 123,123 28,28' \
  -fill none -stroke "$STEM" -strokewidth 7 \
    -draw "stroke-linecap round path 'M 40,72 Q 44,40 64,26'" \
    -draw "stroke-linecap round path 'M 88,72 Q 84,40 64,26'" \
  -fill "$STEM" -stroke none \
    -draw "path 'M 64,26 Q 92,16 102,32 Q 90,34 64,30 Z'" \
  -fill "$CHERRY" -stroke none \
    -draw 'circle 40,92 40,114' \
    -draw 'circle 88,92 88,114' \
  "$art"

# Store listings expect 96x96 of artwork inside 16 px of transparent padding.
magick "$art" -filter Lanczos -resize 96x96 -background none -gravity center -extent 128x128 "$out/128.png"
# The toolbar sizes use the whole square.
magick "$art" -filter Lanczos -resize 48x48 "$out/48.png"
magick "$art" -filter Lanczos -resize 32x32 "$out/32.png"

# A 16-pixel icon is too small for the stem detail of the 128 version to
# survive downscaling - the two cherries blur into one blob. Draw it fresh
# with just a stem V and two tiny cherries that stay distinct.
magick -size 16x16 xc:none \
  -fill "$BG" -draw 'roundrectangle 0,0 15,15 3,3' \
  -fill none -stroke "$STEM" -strokewidth 1 \
    -draw "stroke-linecap round path 'M 5,8 L 8,4 L 11,8'" \
  -fill "$CHERRY" -stroke none \
    -draw 'circle 5,11 5,14' \
    -draw 'circle 11,11 11,14' \
  "$out/16.png"

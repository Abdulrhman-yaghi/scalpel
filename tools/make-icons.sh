#!/usr/bin/env sh
# Regenerates the extension icons. Self-made glyph, no external artwork.
# The icon is a pair of cherries: the mnemonic is "cherry picking" the parts
# of a URL you want. Requires ImageMagick 7 (`magick`). Run from the repo
# root: sh tools/make-icons.sh
set -eu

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
  icon128.png

magick icon128.png -filter Lanczos -resize 48x48 icon48.png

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
  icon16.png

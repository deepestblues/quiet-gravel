#!/bin/sh
# The Mode Builder's page: the game as build.sh makes it, plus src/gl_modes.js (the builder) in a script after it.
# Writes quiet-gravel-modes.html (gitignored), published as its own artifact (never the live page's URL).
cd "$(dirname "$0")/.."
sh build.sh >/dev/null
{ cat quiet-gravel.html; echo '<script>'; cat src/gl_modes.js; echo '</script>'; } > quiet-gravel-modes.html
wc -c quiet-gravel-modes.html

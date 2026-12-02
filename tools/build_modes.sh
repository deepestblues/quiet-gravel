#!/bin/sh
# The Mode Builder's page: the game as build.sh makes it, plus src/gl_modes.js (the builder) in a script after it.
# Writes quiet-gravel-modes.html (gitignored), published as its own artifact (never the live page's URL).
cd "$(dirname "$0")/.."
sh build.sh >/dev/null
# modes/*.js: modes that come with the builder, built in as window.MB_SEEDS (id from the file name, name from LAB.add)
seeds=$(node -e '
const fs = require("fs"), out = [];
for (const f of fs.readdirSync("modes").filter(f => f.endsWith(".js")).sort()) {
  const code = fs.readFileSync("modes/" + f, "utf8"), id = f.slice(0, -3), m = /name\s*:\s*.([^"\x27]+)/.exec(code);
  out.push({ id, name: m ? m[1] : id, code });
}
process.stdout.write(JSON.stringify(out).replace(/</g, "\\u003c"));
')
{ cat quiet-gravel.html; echo '<script>'; printf 'window.MB_SEEDS = %s;\n' "$seeds"; cat src/gl_modes.js; echo '</script>'; } > quiet-gravel-modes.html
wc -c quiet-gravel-modes.html

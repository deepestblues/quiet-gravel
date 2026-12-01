#!/usr/bin/env node
/* A mode submitted from the Mode Builder (src/gl_modes.js) into the repo: src/x_<id>.js and its line in build.sh.
   Input: the db document of `modes/<id>` as JSON ({ id, name, code, ... }), from a file or stdin:
     node tools/mode_add.js mode.json        (or: ... | node tools/mode_add.js -)
   It checks the id's form and that the code calls LAB.add with that id, writes the file as submitted (the builder already
   made it a whole experiment file) and lists it in build.sh after the other experiments (before g_game.js).
   Run again for a resubmission: the file is replaced, build.sh is left as it is. Then: sh build.sh, node tools/lab_guard.js. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = process.argv[2] && process.argv[2] !== '-' ? fs.readFileSync(process.argv[2], 'utf8') : fs.readFileSync(0, 'utf8');
const m = JSON.parse(src);
const fail = (s) => { console.error('mode_add: ' + s); process.exit(1); };
if (!/^[a-z][a-z0-9_]{1,23}$/.test(m.id || '')) fail(`bad id "${m.id}"`);
if (typeof m.code !== 'string' || !/LAB\.add\s*\(/.test(m.code)) fail('the code never calls LAB.add');
if (!new RegExp(`id\\s*:\\s*['"\`]${m.id}['"\`]`).test(m.code)) fail(`LAB.add's id is not '${m.id}'`);
try { new Function(m.code); } catch (e) { fail('syntax: ' + e.message); }
const rel = `src/x_${m.id}.js`, file = path.join(root, rel);
fs.writeFileSync(file, m.code.replace(/\r\n/g, '\n').replace(/\s*$/, '\n'));
const bp = path.join(root, 'build.sh'); let b = fs.readFileSync(bp, 'utf8');
if (!b.includes(rel + ' ')) {
  if (!b.includes(' src/g_game.js')) fail('build.sh has no src/g_game.js to put it before');
  b = b.replace(' src/g_game.js', ` ${rel} src/g_game.js`); fs.writeFileSync(bp, b);
  console.log(`wrote ${rel}, listed in build.sh`);
} else console.log(`wrote ${rel} (already in build.sh)`);

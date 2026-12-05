// node tools/check_scripts.js [quiet-gravel.html]: every inline <script> of the built page must parse (`node --check`),
// wherever it sits on its line (CI's "Script parses" step). External scripts (src=) are left out, and so are scripts
// whose type isn't JavaScript; a module is checked as one. A script ends at the first </script, as in a browser.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const file = process.argv[2] || path.join(__dirname, '../quiet-gravel.html');
const html = fs.readFileSync(file, 'utf8');
const lineAt = (i) => html.slice(0, i).split('\n').length;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-scripts-'));
const OPEN = /<!--|<script\b([^>]*)>/gi;
let checked = 0, skipped = 0, failed = 0, m;
try {
  while ((m = OPEN.exec(html))) {
    if (m[0] === '<!--') { const e = html.indexOf('-->', m.index + 4); if (e < 0) break; OPEN.lastIndex = e + 3; continue; }
    const attrs = m[1], start = m.index + m[0].length;
    const close = html.slice(start).search(/<\/script/i);
    if (close < 0) { console.error(`line ${lineAt(m.index)}: <script> never closed`); failed++; break; }
    OPEN.lastIndex = start + close;
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1];
    const js = !type || /^(text|application)\/(javascript|ecmascript)$/i.test(type) || /^module$/i.test(type);
    if (/\bsrc\s*=/i.test(attrs) || !js) { skipped++; continue; }
    const f = path.join(dir, `script${checked}.${/^module$/i.test(type || '') ? 'mjs' : 'js'}`);
    fs.writeFileSync(f, html.slice(start, start + close));
    checked++;
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
    catch (e) { failed++; console.error(`line ${lineAt(m.index)}: inline script does not parse\n${String(e.stderr).split('\n').slice(0, 6).join('\n')}`); }
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`${checked} inline scripts checked, ${skipped} external or not JavaScript left out, ${failed} failed`);
if (failed || !checked) process.exit(1);

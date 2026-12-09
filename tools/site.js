#!/usr/bin/env node
/* Puts the website together in server/public (`npm run site`, after build.sh has written quiet-gravel.html):
   - index.html: server/head.html, then the game with its own <title> taken out (head.html has the site's), its code
     moved into /game.js (a link with its hash in its place), and its
     Google Fonts link replaced by our own copy (/fonts/fonts.css), so no visitor's address goes to Google;
   - the recordings (sfx/*.mp3 at /sfx/, linked from the game's window.SFX), the fonts (server/fonts), the legal pages and their stylesheet (server/legal: /privacy, /datenschutz, /imprint,
     /impressum; the Worker fills in the operator from its OPERATOR secret and marks them noindex), _headers, the
     banner and the screenshots, and the pages tools/seo_pages.js writes (/about, /llms.txt, /sitemap.xml).
   Each change to the game's page must happen exactly once, or this stops: a promise in the privacy policy (no Google
   Fonts) is never broken quietly by a change to src/shell.html.
   The deploy runs this with the Cloudflare key in its environment: it only copies files and replaces text. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'server/public');
const at = (...p) => path.join(ROOT, ...p);
const fail = (m) => { console.error('site: ' + m); process.exit(1); };
const copyDir = (from, to, keep = () => true) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) if (keep(f)) fs.copyFileSync(path.join(from, f), path.join(to, f)); };

fs.mkdirSync(PUB, { recursive: true });
fs.copyFileSync(at('server/_headers'), path.join(PUB, '_headers'));
fs.copyFileSync(at('docs/banner.jpg'), path.join(PUB, 'banner.jpg'));
copyDir(at('docs/screens'), path.join(PUB, 'screens'), f => f.endsWith('.jpg'));
copyDir(at('server/fonts'), path.join(PUB, 'fonts'));
copyDir(at('server/legal'), PUB);
copyDir(at('sfx'), path.join(PUB, 'sfx'), f => f.endsWith('.mp3')); // the recordings the game links to (window.SFX in build.sh)
execFileSync(process.execPath, [at('tools/seo_pages.js'), PUB], { stdio: 'inherit' });

// the game's page
let game = fs.readFileSync(at('quiet-gravel.html'), 'utf8');
const once = (re, to, what) => { const n = (game.match(new RegExp(re.source, re.flags + 'g')) || []).length; if (n !== 1) fail(`${what}: found ${n} times in quiet-gravel.html, expected once (src/shell.html changed?)`); game = game.replace(re, to); };
once(/^<title>Quiet Gravel<\/title>\n/m, '', 'the shell\'s <title>');
once(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\n<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*">/, '<link rel="stylesheet" href="/fonts/fonts.css">', 'the Google Fonts link');
if (/fonts\.(googleapis|gstatic)\.com/.test(game)) fail('the game still loads something from Google Fonts');
// the game's code (the inline script after three.js, ~2.2 MB) is a file of its own, /game.js?v=<its hash>: the page stays
// small (Bing wants under 1 MB; crawlers read it whole) and browsers keep the code between visits (server/_headers)
{
  const three = game.indexOf('three.min.js'), a = game.indexOf('<script>', three), b = game.lastIndexOf('</script>');
  if (three < 0 || a < 0 || b < a || game.slice(b + 9).trim()) fail('the game\'s script: not found after three.js at the end of quiet-gravel.html (build.sh changed?)');
  const code = game.slice(a + 8, b), v = require('crypto').createHash('sha256').update(code).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(PUB, 'game.js'), code);
  game = game.slice(0, a) + `<script src="/game.js?v=${v}"></script>` + game.slice(b + 9);
}
fs.writeFileSync(path.join(PUB, 'index.html'), fs.readFileSync(at('server/head.html'), 'utf8') + game + '</body></html>');
console.log('site: server/public/index.html ' + Math.round(fs.statSync(path.join(PUB, 'index.html')).size / 1024) + ' KB');

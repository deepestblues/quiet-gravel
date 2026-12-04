#!/usr/bin/env node
/* ============================================================
   The Zürich map's test site: https://zurich.quiet-gravel.workers.dev
   A Cloudflare Worker `zurich` on its own account (workers.dev subdomain `quiet-gravel`), not the game's website.
   Nothing deploys it by itself: after a change on amin/zurich-map, run

     node tools/zurich_site.js            build, wrap, upload, check
     node tools/zurich_site.js --dry      build and wrap only: zurich-site.html, to open on the local preview server

   The page is quiet-gravel.html wrapped so it opens on the map: a head that skips the tutorial and the name prompt
   (qg:tut done, qg:nick Tester, qg:acctHint), the game, then a script that unlocks the Lab and picks zurich2 on the title.
   Left out of it: the two piano recordings (about 2 MB compressed; a free Worker may be 3 MB compressed at most), so the
   Piano music style is silent there. Everything else is the game as built.
   The Worker answers /api/... and /ws/... with a 404, so the game knows it is not on the website (no leaderboards,
   accounts or online races there), and every other path with the page.

   Credentials: CLOUDFLARE_API_TOKEN (a token with Workers Scripts: Edit on that account). In a Claude Code cloud session
   whose proxy is connected to that account, none is needed. The account is the one whose workers.dev subdomain is
   `quiet-gravel` (or ZURICH_CF_ACCOUNT). No dependencies; Node 18 or later.
   ============================================================ */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync, spawnSync } = require('child_process');

// Node's own fetch ignores HTTPS_PROXY unless asked (Node 22.21+): run again with it on
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status == null ? 1 : r.status);
}

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = 'zurich', SUBDOMAIN = 'quiet-gravel', SITE = `https://${SCRIPT}.${SUBDOMAIN}.workers.dev`;
const STAGE = 'zurich2', COMPAT = '2026-11-01', LIMIT = 3 * 1024 * 1024; // the free plan's limit, compressed
const API = 'https://api.cloudflare.com/client/v4';
const dry = process.argv.includes('--dry'), noBuild = process.argv.includes('--no-build');

const HEAD = `<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><script>try{const s=(k,v)=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(v));};s('qg:tut','done');s('qg:nick','Tester');s('qg:acctHint',1);}catch(e){}</script>`;
const TAIL = `<script>(function(){let step=0;const t=setInterval(()=>{try{
if(typeof G==='undefined'||G.state!=='title'||document.documentElement.classList.contains('intro')||(typeof WIPE!=='undefined'&&WIPE.busy))return;
if(step===0){LAB.unlock();step=1;return;}
if(step===1){pickStage('${STAGE}');step=2;clearInterval(t);}
}catch(e){}},400);})();</script>`;
const WORKER = `import page from "./page.html";
export default {
  fetch(req) {
    const p = new URL(req.url).pathname;
    if (p.startsWith("/api/") || p.startsWith("/ws/")) return new Response("Not found", { status: 404, headers: { "x-robots-tag": "noindex" } });
    return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex" } });
  }
};
`;

function wrap() {
  if (!noBuild) execFileSync('sh', ['build.sh'], { cwd: ROOT, stdio: 'inherit' });
  let game = fs.readFileSync(path.join(ROOT, 'quiet-gravel.html'), 'utf8');
  const n = game.length;
  game = game.replace(/piano: \["data:audio[^\]]*\]/, 'piano: []'); // the piano recordings: too big for the Worker
  if (game.length === n) console.warn('note: no piano recordings found to leave out');
  if (!game.includes(`id: '${STAGE}'`)) throw new Error(`the build has no stage ${STAGE}: is this the amin/zurich-map branch?`);
  game = game.replace(/^<!DOCTYPE html>\s*/i, '');
  const page = HEAD + '\n' + game + '\n' + TAIL + '\n';
  const gz = require('zlib').gzipSync(page, { level: 9 }).length;
  console.log(`page: ${(page.length / 1e6).toFixed(2)} MB, ${(gz / 1e6).toFixed(2)} MB compressed (limit ${(LIMIT / 1e6).toFixed(2)})`);
  if (gz > LIMIT) throw new Error('the page is over the Worker size limit: leave out more (big data URLs) before uploading');
  fs.writeFileSync(path.join(ROOT, 'zurich-site.html'), page);
  return page;
}

const token = process.env.CLOUDFLARE_API_TOKEN || ((process.env.HTTPS_PROXY || process.env.https_proxy) ? 'proxy-injected' : null);
async function cf(method, url, body, raw) {
  const r = await fetch(API + url, { method, body, headers: { Authorization: 'Bearer ' + token, ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) } });
  if (raw) { if (!r.ok) throw new Error(`${method} ${url}: HTTP ${r.status}`); return r; }
  const j = await r.json().catch(() => null);
  if (!j || !j.success) throw new Error(`${method} ${url}: ${j ? JSON.stringify(j.errors) : 'HTTP ' + r.status}`);
  return j.result;
}
async function account() {
  if (process.env.ZURICH_CF_ACCOUNT) return process.env.ZURICH_CF_ACCOUNT;
  for (const a of await cf('GET', '/accounts')) {
    const s = await cf('GET', `/accounts/${a.id}/workers/subdomain`).catch(() => null);
    if (s && s.subdomain === SUBDOMAIN) return a.id;
  }
  throw new Error(`no account with the workers.dev subdomain ${SUBDOMAIN} for this token`);
}

(async () => {
  const page = wrap();
  if (dry) { console.log('wrote zurich-site.html (--dry: not uploaded)'); return; }
  if (!token) throw new Error('set CLOUDFLARE_API_TOKEN (Workers Scripts: Edit on the account with the quiet-gravel subdomain)');
  const acc = await account();
  const fd = new FormData();
  fd.append('metadata', new Blob([JSON.stringify({ main_module: 'index.js', compatibility_date: COMPAT })], { type: 'application/json' }));
  fd.append('index.js', new Blob([WORKER], { type: 'application/javascript+module' }), 'index.js');
  fd.append('page.html', new Blob([page], { type: 'text/plain' }), 'page.html'); // a text module: imported as a string
  await cf('PUT', `/accounts/${acc}/workers/scripts/${SCRIPT}`, fd);
  await cf('POST', `/accounts/${acc}/workers/scripts/${SCRIPT}/subdomain`, JSON.stringify({ enabled: true, previews_enabled: false })).catch(e => console.warn('note: workers.dev route:', e.message));
  // check: read the script back and compare the page
  const back = Buffer.from(await (await cf('GET', `/accounts/${acc}/workers/scripts/${SCRIPT}`, null, true)).arrayBuffer());
  const want = crypto.createHash('sha256').update(page).digest('hex');
  if (!back.includes(Buffer.from(TAIL.slice(0, 60))) || !back.includes(Buffer.from(page.slice(-200)))) throw new Error('uploaded, but reading it back does not show the new page');
  console.log(`uploaded ${SCRIPT} (page sha256 ${want.slice(0, 12)}), read back and matched`);
  const live = await fetch(SITE, { cache: 'no-store' }).then(r => r.text()).catch(e => null);
  if (live == null) console.log(`could not open ${SITE} from here (network); check it in a browser`);
  else console.log(live.includes(TAIL.slice(0, 60)) && live.length === page.length ? `live: ${SITE}` : `${SITE} answered, but not with this page yet (give it a minute)`);
})().catch(e => { console.error('zurich_site: ' + e.message); process.exit(1); });

/* The game's address is quietgravel.com (env.SITE, wrangler.jsonc); it used to be rally.fstudents.workers.dev (env.OLD,
   any number of hosts, comma separated). Both reach this one Worker, with the same database and rooms.
   - www.quietgravel.com -> quietgravel.com, same path (301).
   - The old address's page: a player's progress is in their browser's local storage, which belongs to the address (an
     origin), so a plain redirect would open the new one with nothing saved: no medals, times, ghosts, username or device
     id. So on the old address the page's first script (server/head.html, the website's own; the page stays a free static
     asset) stops the page loading, reads its `qg:*` keys and posts them, with the account's session (the cookie is
     HttpOnly: GET /api/move hands it to the old address's own page), to quietgravel.com/move: a top-level form post,
     which the browser lets carry megabytes. Nothing is kept on the server: /move answers with a page that writes
     the keys into the new address's storage, hands the session to /move/session (same origin, which sets it as this
     address's cookie) and goes on to the same path, query and hash (?room= invite links keep working). Nothing saved and
     not signed in: straight on, no post.
   - The old address's other pages (the manifest, the icon, /about, /robots.txt...): 301 to the new one. Its /api/* and /ws/* keep working, so a
     tab still open on it isn't thrown out of a race.
   /move takes posts only from the old address's page itself (the browser's Origin header, which a page can't fake), so
   another site can't write into a player's storage, and it writes once: a storage that has taken a move before
   (`qg:moved`) takes none again, nor the session, so an old bookmark can't bring back a campaign that was reset since or
   sign a player into another account than the one they use here.
   Not on the test site (no SITE there) or a local server. */
import { ipOf, over, json, body } from './guard.js';
import { sessionToken, takeSession, accountOf } from './accounts.js';

const MOVE_MAX = 16e6; // a full local storage is ~5 M characters, posted as multipart (no escaping)

export async function move(req, url, env) {
  if (!env.SITE) return null;
  const site = new URL(env.SITE), path = url.pathname, get = req.method === 'GET' || req.method === 'HEAD';
  if (url.host === 'www.' + site.host) return Response.redirect(site.origin + path + url.search, 301);
  if (olds(env).includes(url.host)) {
    if (path === '/api/move' && req.method === 'GET') return json({ s: await accountOf(req, env) ? sessionToken(req) || '' : '' }); // (same origin only: no CORS). Only a session that signs in here: not one a sibling site under workers.dev planted for the whole domain
    if (path.startsWith('/api/') || path.startsWith('/ws/')) return null; // open tabs keep working
    if (get && (path === '/' || path === '/index.html')) return null; // the page itself: its first script moves the player's progress (head.html)
    return get ? Response.redirect(site.origin + path + url.search, 301) : null;
  }
  if (url.host === site.host && path === '/move/session' && req.method === 'POST') {
    if (await over(env.RL_POST, ipOf(req))) return json({ error: 'slow down' }, 429, { 'retry-after': '60' });
    if (req.headers.get('Origin') !== site.origin) return json({ error: 'forbidden' }, 403);
    const b = await body(req, 1000), res = json({ ok: true });
    if (b) await takeSession(req, env, String(b.s || ''), res);
    return res;
  }
  if (url.host === site.host && path === '/move') {
    if (req.method !== 'POST') return Response.redirect(site.origin + '/', 303);
    if (await over(env.RL_POST, ipOf(req))) return json({ error: 'slow down' }, 429, { 'retry-after': '60' });
    return inPage(req, env, site);
  }
  return null;
}
const olds = (env) => String(env.OLD || '').split(',').map(s => s.trim()).filter(Boolean);

const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
// JSON that can sit inside a <script> element: no "<" (so no "</script>")
const inScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
function page(body, n) {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Quiet Gravel</title><style>html,body{margin:0;height:100%;background:#000;color:#9a9a9a;font:15px system-ui,sans-serif}' +
    'body{display:flex;align-items:center;justify-content:center}a{color:#e8742c}</style></head><body>' + body + '</body></html>', {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${n}'; connect-src 'self'; style-src 'unsafe-inline'; img-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

// the new address: what the old one sent goes into this browser's storage, then on to where the player was going
async function inPage(req, env, site) {
  const from = req.headers.get('Origin'), fromOld = !!from && olds(env).some(h => from === 'https://' + h);
  let data = {}, to = '/', token = '';
  if (fromOld && Number(req.headers.get('content-length') || Infinity) <= MOVE_MAX) {
    try {
      const f = await req.formData(), s = (k) => { const v = f.get(k); return typeof v === 'string' ? v : ''; };
      const t = s('to');
      if (t.startsWith('/') && !t.startsWith('//') && !t.includes('\\') && new URL(t, site.origin).origin === site.origin) to = t;
      const d = JSON.parse(s('d') || '{}');
      if (d && typeof d === 'object' && !Array.isArray(d)) for (const [k, v] of Object.entries(d)) if (/^qg:[^\s]{1,200}$/.test(k) && k !== 'qg:moved' && typeof v === 'string') data[k] = v;
      token = s('s');
    } catch (e) { data = {}; }
  }
  const n = nonce();
  return page(`<p>Loading Quiet Gravel\u2026</p><script type="application/json" id="d">${inScript({ d: data, s: fromOld && /^[0-9a-f]{64}$/.test(token) ? token : '' })}</script>` +
    `<script nonce="${n}">(function () {
  var to = ${inScript(to)}, m = { d: {}, s: '' }, go = function () { location.replace(to); };
  try { m = JSON.parse(document.getElementById('d').textContent); } catch (e) { }
  var keys = Object.keys(m.d || {}), fresh = false;
  try {
    if ((keys.length || m.s) && !localStorage.getItem('qg:moved')) {
      for (var i = 0; i < keys.length; i++) { try { localStorage.setItem(keys[i], m.d[keys[i]]); } catch (e) { } }
      localStorage.setItem('qg:moved', String(Date.now())); fresh = true;
    }
  } catch (e) { }
  if (!fresh || !m.s || !window.fetch) return go();
  setTimeout(go, 5000);
  fetch('/move/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ s: m.s }), credentials: 'same-origin' }).then(go, go);
})();</script>`, n);
}

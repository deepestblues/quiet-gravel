/* Accounts: an optional username and password, so one player's progress and times are shared by their devices.
   GET  /api/account/me                    -> { name, id, devp, uni } of the cookie's account, or { none: true } (devp: may wear the developers' paints, devs.js; uni: its university, index.js /api/uni)
   GET  /api/account/free?name= (x-qg-dev) -> { free, why }: may a player without an account use this name / may this device claim it
   GET  /api/account/salt?name=            -> { salt } to stretch the password with (for a name with no account a made-up one, keyed by a server secret)
   POST /api/account/create { name, salt, key, dev }, /login { name, key, dev } -> { name, id, epoch } and the cookie
   POST /api/account/logout, /rename { name }, /password { salt, key }
   POST /api/account/sync  { epoch, reset, camp, paints, best, traffic, ghosts } -> the merged save and which ghosts to send
   GET/POST /api/account/ghost             one of your own ghosts
   The session is an HttpOnly cookie for a year (__Host-qg_session on https, below). The browser sends a PBKDF2 key, never the password (src/g8a_account.js). */
import NAMES from '../../src/a3_names.js';
import { ipOf, wideOf, json, body, banned, full, keyed } from './guard.js';
import { stageOk } from './stages.js';
import { isDev } from './devs.js';
const HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/, YEAR = 365 * 86400;
const ID = /^[a-z0-9-]{1,40}$/, KEY = /^[a-z0-9-]{1,40}@\d{1,4}$/, CAMPK = /^[a-z0-9-]{1,40}(@\d{1,4})?$/; // campaign times: a stage, or a stage@layout (CAMP.key)
const COOKIE = 'qg_session';
const isHex = (re, v) => typeof v === 'string' && re.test(v); // a string, never an array or object that String() would turn into one
const hex = (buf) => Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
// a name as it is compared: as SQLite's lower(trim(name)) does (ASCII only)
export const nkOf = (n) => NAMES.tidy(n).replace(/[A-Z]/g, c => c.toLowerCase());
const okName = (n) => n.length >= 2 && !NAMES.bad(n);
// an account's university (table unis, /api/uni in index.js): an id, '-' (not a student) or null (none chosen)
const uniOf = async (env, acc) => { const r = await env.DB.prepare('SELECT uni FROM unis WHERE who = ?').bind('a:' + acc).first(); return r ? r.uni : null; };
/* The session cookie. On https it is __Host-qg_session: Secure, Path=/ and no Domain, so no other site can set it (the test
   site, a sibling under workers.dev, could plant a qg_session for the whole domain). On plain http (a local server)
   browsers refuse that prefix, so it stays qg_session there. The old name is still read on https, but only for a session
   made before the new one (sessions.host IS NULL, migrations/0013), so nobody is signed out and no session made since can
   be planted under it; /me moves such a session to the new name. Both sent: the new one wins. */
const HOST = '__Host-qg_session', https = (req) => new URL(req.url).protocol === 'https:';
const cookie = (req, token, age) => https(req) ? `${HOST}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}` : `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const crumb = (req, n) => { const m = new RegExp('(?:^|;\\s*)' + n + '=([0-9a-f]{64})(?:;|$)').exec(req.headers.get('cookie') || ''); return m && m[1]; };
// the request's session token, and whether it came under the old name on https
const sessionOf = (req) => { const h = https(req) && crumb(req, HOST); if (h) return { t: h, old: false }; const o = crumb(req, COOKIE); return o ? { t: o, old: https(req) } : null; };
const tokenOf = (req) => { const s = sessionOf(req); return s && s.t; };
// a response that sets the session cookie, and on https takes away a cookie under the old name
function withCookie(req, res, token, age) {
  res.headers.append('set-cookie', cookie(req, token, age));
  if (https(req) && /(?:^|;\s*)qg_session=/.test(req.headers.get('cookie') || '')) res.headers.append('set-cookie', `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}

// the move to another address (move.js): the session this request's cookie holds, and taking one over as this address's
// cookie (a session that is valid at all; it then counts from now, under the new name, as /me does)
export const sessionToken = (req) => tokenOf(req);
export async function takeSession(req, env, token, res) {
  if (!HEX64.test(token)) return false;
  const h = await sha(token), r = await env.DB.prepare('UPDATE sessions SET created = ?1, host = COALESCE(?2, host) WHERE token = ?3 AND created > ?4').bind(Date.now(), https(req) ? 1 : null, h, Date.now() - 400 * 86400e3).run();
  if (!(r.meta && r.meta.changes)) return false;
  withCookie(req, res, token, YEAR); return true;
}
// the account the request's cookie is logged in to, or null
export async function accountOf(req, env) {
  const s = sessionOf(req); if (!s) return null;
  return await env.DB.prepare('SELECT a.id, a.name, a.nk, a.epoch FROM sessions s JOIN accounts a ON a.id = s.acc WHERE s.token = ?1 AND s.created > ?2 AND (?3 = 0 OR s.host IS NULL)').bind(await sha(s.t), Date.now() - 400 * 86400e3, s.old ? 1 : 0).first();
}
// the account that has this name, or null
export const accountNamed = (env, name) => env.DB.prepare('SELECT id, name FROM accounts WHERE nk = ?').bind(nkOf(name)).first();

// why a name can't be claimed by this device (and account), or ''. A name on the board belongs to the devices that drove under it
export async function claimWhy(env, name, dev, acc) {
  const nk = nkOf(name), a = await accountNamed(env, name);
  if (a && a.id !== acc) return 'account';
  const r = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN dev = ?1 OR acc = ?2 THEN 1 ELSE 0 END) AS own FROM times WHERE lower(trim(name)) = ?3 AND dev IS NOT NULL').bind(dev || '', acc || -1, nk).first();
  return r && r.n && !r.own ? 'board' : '';
}
// the leader's ghosts of a player's rows (w: which, e.g. 't.dev = ?2') take their name
export const ghostNames = (env, name, w, id) => env.DB.prepare(`UPDATE ghosts SET name = ?1 WHERE name <> ?1 AND EXISTS (SELECT 1 FROM times t WHERE ${w} AND t.stage = ghosts.stage AND t.car = ghosts.car AND t.time = ghosts.time)`).bind(name, id);
// times from before devices under name key nk become this player's (set: 'dev = ?1' or 'acc = ?1'), if nobody else drove
// under that name: after a rename the name no longer ties them together
const adopt = (env, set, id, dev, acc, nk) => env.DB.prepare(`UPDATE times SET ${set} WHERE dev IS NULL AND acc IS NULL AND lower(trim(name)) = ?2 AND NOT EXISTS (SELECT 1 FROM times u WHERE lower(trim(u.name)) = ?2 AND (u.dev IS NOT NULL OR u.acc IS NOT NULL) AND NOT (COALESCE(u.dev = ?3, 0) OR COALESCE(u.acc = ?4, 0)))`).bind(id, nk, dev, acc);
// a device without an account is called name now: its rows and the ghosts it left
export async function rename(env, name, dev) {
  const { results } = await env.DB.prepare('SELECT DISTINCT lower(trim(name)) AS nk FROM times WHERE dev = ? AND acc IS NULL AND name <> ?').bind(dev, name).all();
  if (!results.length) return false;
  await env.DB.batch([
    ...results.filter(r => r.nk !== nkOf(name)).map(r => adopt(env, 'dev = ?1', dev, dev, null, r.nk)),
    env.DB.prepare('UPDATE times SET name = ?1 WHERE dev = ?2 AND acc IS NULL AND name <> ?1').bind(name, dev),
    ghostNames(env, name, 't.dev = ?2 AND t.acc IS NULL', dev),
  ]);
  return true; // its rows on the boards have a new name (index.js then forgets the boards it keeps)
}
// at most max tries in min minutes under each key; counts this one
async function limited(env, keys) {
  const now = Date.now();
  await env.DB.prepare('DELETE FROM attempts WHERE created < ?').bind(now - 3600e3).run();
  let over = false;
  for (const [k, max, min] of keys) { if (max === Infinity) continue; const r =await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE k = ? AND created > ?').bind(k, now - min * 60e3).first(); if (r.n >= max) over = true; }
  if (!over) await env.DB.batch(keys.map(([k]) => env.DB.prepare('INSERT INTO attempts (k, created) VALUES (?, ?)').bind(k, now)));
  return over;
}
// a sign-in to the name nk from ip: 10 tries a quarter of an hour per name and address, 600 per address (for IPv6 a /48,
// so renting many /64s doesn't multiply them). Once the name has
// had 300 tries in the hour from anywhere, each address gets only 3 an hour at it: the name's own count only tightens the
// limit per address and never refuses by itself, so strangers can't lock its owner out
async function loginLimited(env, nk, ip) {
  const hot = (await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE k = ? AND created > ?').bind('n:' + nk, Date.now() - 3600e3).first()).n >= 300;
  const w = wideOf(ip);
  return limited(env, [['l:' + nk + ':' + w, hot ? 3 : 10, hot ? 60 : 15], ['n:' + nk, Infinity, 60], ['i:' + w, 600, 15]]);
}
async function enter(req, env, a, dev) {
  const token = rnd(32), old = tokenOf(req);
  const st = [env.DB.prepare('INSERT INTO sessions (token, acc, created, host) VALUES (?, ?, ?, ?)').bind(await sha(token), a.id, Date.now(), https(req) ? 1 : null)];
  if (old) st.push(env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(old)));
  if (dev) st.push(env.DB.prepare('UPDATE times SET acc = ? WHERE dev = ? AND acc IS NULL').bind(a.id, dev), ghostNames(env, a.name, 't.acc = ?2', a.id), // what this device drove before counts for the account
    env.DB.prepare('INSERT OR IGNORE INTO unis (who, uni, at) SELECT ?1, uni, at FROM unis WHERE who = ?2').bind('a:' + a.id, 'd:' + dev), // and its university, if the account has none
    env.DB.prepare('DELETE FROM unis WHERE who = ?').bind('d:' + dev)); // then the account's is the one: a player is counted once (GET /api/uni)
  await env.DB.batch(st);
  return withCookie(req, json({ name: a.name, id: a.id, epoch: a.epoch, devp: isDev(env, a) || undefined, uni: await uniOf(env, a.id) }), token, YEAR); // the epoch: a device whose first sync fails still knows which campaign it has
}

/* POST /api/account/forget { dev, key }: Settings → Account → Delete my data (the privacy policy's right to erasure).
   Everything the server holds on this device and, signed in, on its account: leaderboard rows and the leader's ghosts
   that are theirs (held ones too), the runs they shared as links, visit counts, a rename, notices and fixes, the university, and the account itself with its saves, ghosts and every
   session. An account needs its password again (key, as at sign-in), so a borrowed device or a stolen cookie can't
   delete it. A device's rows that belong to an account are left alone unless signed in to it. Times from before devices
   (no device, no account) can't be told apart: the policy says to write in for those. */
async function forget(req, env, b, dev, ip) {
  const a = await accountOf(req, env);
  if (!a && !dev) return json({ error: 'bad' }, 400);
  if (a) {
    if (!isHex(HEX64, b.key)) return json({ error: 'wrong' }, 403);
    if (await loginLimited(env, a.nk, ip)) return json({ error: 'slow down' }, 429);
    const r = await env.DB.prepare('SELECT salt, hash FROM accounts WHERE id = ?').bind(a.id).first();
    if (!r || await sha(r.salt + b.key) !== r.hash) return json({ error: 'wrong' }, 403);
  }
  const acc = a ? a.id : -1, d = dev || '-', mine = '(acc = ?1 OR (dev = ?2 AND acc IS NULL))';
  const st = [
    env.DB.prepare(`DELETE FROM ghosts WHERE EXISTS (SELECT 1 FROM times t WHERE ${mine.replace(/acc|dev/g, 't.$&')} AND t.stage = ghosts.stage AND t.car = ghosts.car AND t.time = ghosts.time AND t.name = ghosts.name)`).bind(acc, d),
    env.DB.prepare(`DELETE FROM held_ghosts WHERE id IN (SELECT id FROM times WHERE ${mine})`).bind(acc, d), // a held time's ghost (held.js)
    env.DB.prepare(`DELETE FROM times WHERE ${mine}`).bind(acc, d),
    env.DB.prepare(`DELETE FROM shared_ghosts WHERE ${mine}`).bind(acc, d), // its "Beat my ghost" links stop working
    env.DB.prepare('DELETE FROM notices WHERE acc = ?1 OR dev = ?2').bind(acc, d),
    env.DB.prepare('DELETE FROM fixes WHERE acc = ?1 OR dev = ?2').bind(acc, d),
    env.DB.prepare('DELETE FROM unis WHERE who = ?1 OR who = ?2').bind('a:' + acc, 'd:' + d), // the university pill (index.js, /api/uni)
  ];
  if (dev) st.push(...['renames', 'seen', 'devices'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE dev = ?`).bind(dev)));
  if (a) st.push(...['save_ghosts', 'saves', 'sessions'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE acc = ?`).bind(a.id)), env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(a.id));
  await env.DB.batch(st);
  return a ? withCookie(req, json({ ok: true }), '', 0) : json({ ok: true });
}

export async function account(req, url, env) {
  const op = url.pathname.slice('/api/account/'.length), ip = ipOf(req);
  if (req.method === 'GET') {
    if (op === 'me') {
      const a = await accountOf(req, env); if (!a) return json({ none: true });
      const t = tokenOf(req); await env.DB.prepare('UPDATE sessions SET created = ?, host = COALESCE(?, host) WHERE token = ?').bind(Date.now(), https(req) ? 1 : null, await sha(t)).run();
      return withCookie(req, json({ name: a.name, id: a.id, devp: isDev(env, a) || undefined, uni: await uniOf(env, a.id) }), t, YEAR); // a year from the last visit, under the new name on https
    }
    if (op === 'free') {
      const name = NAMES.tidy(url.searchParams.get('name')); if (!okName(name)) return json({ free: false, why: 'bad' });
      const a = await accountOf(req, env), why = await claimWhy(env, name, req.headers.get('x-qg-dev'), a && a.id);
      return json({ free: !why, why });
    }
    if (op === 'salt') {
      const nk = nkOf(url.searchParams.get('name') || ''), a = await env.DB.prepare('SELECT salt FROM accounts WHERE nk = ?').bind(nk).first();
      return json({ salt: a ? a.salt : (await keyed(env, 'salt', 'none ' + nk)).slice(0, 32) }); // made up, the same each time; without the server's secret nobody can tell it from a real one
    }
    if (op === 'ghost') {
      const a = await accountOf(req, env); if (!a) return json({ error: 'logged out' }, 401);
      const g = await env.DB.prepare('SELECT data FROM save_ghosts WHERE acc = ? AND k = ?').bind(a.id, url.searchParams.get('key') || '').first();
      return g ? new Response(g.data, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : json({ none: true });
    }
    return json({ error: 'not found' }, 404);
  }
  const b = await body(req, 500000); if (!b) return json({ error: 'bad json' }, 400);
  const dev = HEX32.test(String(b.dev || '')) ? String(b.dev) : null;

  if (op === 'create') {
    const name = NAMES.tidy(b.name);
    if (!okName(name) || !isHex(HEX32, b.salt) || !isHex(HEX64, b.key)) return json({ error: 'bad' }, 400);
    if (await banned(env, ip, dev)) return json({ error: 'forbidden' }, 403);
    const why = await claimWhy(env, name, dev, null); if (why) return json({ error: why }, 409);
    if (await full(env)) return json({ error: 'full' }, 507);
    if (await limited(env, [['c:' + wideOf(ip), 1000, 60]])) return json({ error: 'slow down' }, 429); // most players sign up behind ETH's few addresses: only a flood stops
    const r = await env.DB.prepare('INSERT INTO accounts (name, nk, salt, hash, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT(nk) DO NOTHING RETURNING id, name, epoch').bind(name, nkOf(name), b.salt, await sha(b.salt + b.key), Date.now()).first();
    return r ? enter(req, env, r, dev) : json({ error: 'account' }, 409);
  }
  if (op === 'login') {
    const nk = nkOf(b.name); if (!isHex(HEX64, b.key)) return json({ error: 'wrong' }, 403);
    if (await loginLimited(env, nk, ip)) return json({ error: 'slow down' }, 429);
    const a = await env.DB.prepare('SELECT id, name, salt, hash, epoch FROM accounts WHERE nk = ?').bind(nk).first();
    const h = await sha((a ? a.salt : '') + String(b.key));
    if (!a || h !== a.hash) return json({ error: 'wrong' }, 403);
    if (await banned(env, ip, dev, a.id)) return json({ error: 'forbidden' }, 403);
    return enter(req, env, a, dev);
  }
  if (op === 'logout') {
    const t = tokenOf(req); if (t) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(t)).run();
    return withCookie(req, json({ ok: true }), '', 0);
  }
  if (op === 'forget') return forget(req, env, b, dev, ip);
  const a = await accountOf(req, env); if (!a) return json({ error: 'logged out' }, 401);
  if (op === 'rename') {
    const name = NAMES.tidy(b.name); if (!okName(name)) return json({ error: 'bad' }, 400);
    if (await banned(env, ip, dev, a.id)) return json({ error: 'forbidden' }, 403);
    if (await limited(env, [['r:' + a.id, 20, 60]])) return json({ error: 'slow down' }, 429);
    const why = await claimWhy(env, name, dev, a.id); if (why) return json({ error: why }, 409);
    try { await env.DB.prepare('UPDATE accounts SET name = ?, nk = ? WHERE id = ?').bind(name, nkOf(name), a.id).run(); } catch (e) { return json({ error: 'account' }, 409); }
    await env.DB.batch([...(nkOf(name) === a.nk ? [] : [adopt(env, 'acc = ?1', a.id, null, a.id, a.nk)]), ghostNames(env, name, 't.acc = ?2', a.id)]);
    return json({ name, id: a.id });
  }
  if (op === 'password') { // a new one, signed in (Hanno: no current password asked); the other devices sign in again
    if (!isHex(HEX32, b.salt) || !isHex(HEX64, b.key)) return json({ error: 'bad' }, 400);
    await env.DB.batch([env.DB.prepare('UPDATE accounts SET salt = ?, hash = ? WHERE id = ?').bind(b.salt, await sha(b.salt + b.key), a.id), env.DB.prepare('DELETE FROM sessions WHERE acc = ? AND token <> ?').bind(a.id, await sha(tokenOf(req)))]);
    return json({ ok: true });
  }
  if (op === 'sync') return sync(env, a, b);
  if (op === 'ghost') {
    const key = String(b.key || ''), time = Number(b.time), g = b.g;
    if (!KEY.test(key) || !stageOk(key, env) || !(time > 0 && time < 3600) || !g || typeof g !== 'object' || typeof g.d !== 'string' || (b.splits != null && !Array.isArray(b.splits))) return json({ error: 'rejected' }, 400);
    if (b.camp && Number(b.epoch) !== a.epoch) return json({ ok: false }); // from before a campaign reset
    if ((await fixesOf(env, a.id)).some(f => f.stage === key && Math.abs(time - f.from_t) < FIXED)) return json({ ok: false }); // a run given a penalty (table fixes)
    // only a ghost of a time the account has: never faster than its best on the stage (the game syncs that first), and not
    // far slower than its best, its medal best or its campaign time (a ghost since a campaign reset can be slower than the
    // plain best), so the size allowed below follows a real run, not a made-up time
    const sv = await env.DB.prepare('SELECT data FROM saves WHERE acc = ?').bind(a.id).first(), sd = sv ? JSON.parse(sv.data) : {}, ob = (sd.best || {})[key] || {};
    const refs = [ob.t, ob.m, (sd.camp || {})[campOf(key)]].filter(v => typeof v === 'number' && v > 0);
    if (!refs.length || time < Math.min(...refs) - 0.01 || time > Math.max(...refs) * 1.5 + 10) return json({ error: 'rejected' }, 400);
    const data = JSON.stringify({ time, g, splits: b.splits || null }); if (data.length > Math.min(200000, time * 400 + 8000)) return json({ error: 'too big' }, 413); // 320 characters a second (12 bytes a pose at 20 Hz)
    if (await full(env)) return json({ error: 'full' }, 507);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM save_ghosts WHERE acc = ? AND k <> ?').bind(a.id, key).first();
    if (n.n >= 60) return json({ error: 'full' }, 400);
    // the epoch is checked again with the write, and only a faster ghost replaces one
    await env.DB.prepare('INSERT INTO save_ghosts (acc, k, camp, time, data) SELECT ?1, ?2, ?3, ?4, ?5 FROM accounts WHERE id = ?1 AND (?3 = 0 OR epoch = ?6) ON CONFLICT(acc, k) DO UPDATE SET camp = excluded.camp, time = excluded.time, data = excluded.data WHERE excluded.time < save_ghosts.time')
      .bind(a.id, key, b.camp ? 1 : 0, time, data, a.epoch).run();
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

/* ---------- the save ---------- */
const num = (v, max) => typeof v === 'number' && isFinite(v) && v > 0 && v < max ? v : null;
const least = (x, y) => x == null ? y : y == null ? x : Math.min(x, y);
const entries = (o, re, n) => o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([k]) => re.test(k)).slice(0, n) : [];
function merge(d, b, camp) {
  if (camp) for (const [k, v] of entries(b.camp, CAMPK, 100)) { const t = least(num(d.camp[k], 3600), num(v, 3600)); if (t != null) d.camp[k] = t; }
  for (const [k, v] of entries(b.best, KEY, 100)) { // t: the best time, m: the best that counts for medals
    const o = d.best[k] || {}, t = least(num(o.t, 3600), num(v && v.t, 3600)), m = least(num(o.m, 3600), num(v && v.m, 3600));
    if (t != null) d.best[k] = { t, m: m ?? null };
  }
  for (const [k, v] of entries(b.traffic, /^(one|two):\d{1,4}(:[1-5])?@\d{1,4}$/, 24)) { const t = Math.max(num(d.traffic[k], 1e6) || 0, num(v, 1e6) || 0); if (t) d.traffic[k] = t; }
  if (Array.isArray(b.paints)) d.paints = [...new Set([...d.paints, ...b.paints.filter(p => typeof p === 'string' && /^[a-z0-9_-]{1,24}$/i.test(p))])].slice(0, 60);
  // the daily stages of days gone by
  const day = new Date(Date.now() - 3 * 86400e3).toISOString().slice(0, 10).replace(/-/g, '');
  for (const k of Object.keys(d.best)) { const m = /^daily-(\d{8})@/.exec(k); if (m && m[1] < day) delete d.best[k]; }
}
// a run given a penalty by hand (table fixes): its time, wherever the save holds it, is the new one
const FIXED = 0.006, fixedTo = (v, fx) => { for (const f of fx) if (typeof v === 'number' && Math.abs(v - f.from_t) < FIXED) return f.to_t; return v; };
const campOf = (key) => { const [id, v] = key.split('@'); return v === '1' ? id : key; };
function fix(d, fixes) {
  for (const f of fixes) {
    const c = campOf(f.stage), o = d.best[f.stage];
    if (c in d.camp) d.camp[c] = fixedTo(d.camp[c], [f]);
    if (o) d.best[f.stage] = { t: fixedTo(o.t, [f]), m: o.m == null ? o.m : fixedTo(o.m, [f]) };
  }
}
export const fixesOf = async (env, acc) => (await env.DB.prepare('SELECT stage, from_t, to_t FROM fixes WHERE acc = ?').bind(acc).all()).results;
async function sync(env, a, b) {
  const fixes = await fixesOf(env, a.id);
  let epoch = a.epoch, stale = b.epoch != null && Number(b.epoch) < epoch; // stale: the campaign was reset on another device since
  for (let i = 0; i < 4; i++) {
    const row = await env.DB.prepare('SELECT data, rev FROM saves WHERE acc = ?').bind(a.id).first();
    const d = Object.assign({ camp: {}, best: {}, traffic: {}, paints: [], epoch: 0 }, row ? JSON.parse(row.data) : {});
    // the epoch lives in the save too, so a reset and its data are one write
    if (d.epoch > epoch) { epoch = d.epoch; stale = b.epoch != null && Number(b.epoch) < epoch; }
    const reset = !!b.reset && !stale; if (reset) d.camp = {};
    d.epoch = reset ? epoch + 1 : epoch;
    merge(d, b, !stale); fix(d, fixes);
    const s = JSON.stringify(d); if (s.length > 60000) return json({ error: 'too big' }, 413);
    if ((!row || s !== row.data) && await full(env)) return json({ error: 'full' }, 507); // a nearly full database: nothing new is saved
    const w = row && s === row.data ? { meta: { changes: 1 } } : row ? await env.DB.prepare('UPDATE saves SET data = ?, rev = rev + 1 WHERE acc = ? AND rev = ?').bind(s, a.id, row.rev).run()
      : await env.DB.prepare('INSERT INTO saves (acc, data, rev) VALUES (?, ?, 1) ON CONFLICT(acc) DO NOTHING').bind(a.id, s).run();
    if (!w.meta.changes) continue; // another device wrote in between: again on its save
    if (d.epoch > a.epoch) await env.DB.batch([env.DB.prepare('UPDATE accounts SET epoch = ?1 WHERE id = ?2 AND epoch < ?1').bind(d.epoch, a.id)].concat(reset ? [env.DB.prepare('DELETE FROM save_ghosts WHERE acc = ? AND camp = 1').bind(a.id)] : []));
    const today = new Date(Date.now() - 3 * 86400e3).toISOString().slice(0, 10).replace(/-/g, '');
    await env.DB.prepare("DELETE FROM save_ghosts WHERE acc = ? AND k LIKE 'daily-%' AND k < ?").bind(a.id, 'daily-' + today).run();
    for (const f of fixes) await env.DB.prepare('DELETE FROM save_ghosts WHERE acc = ? AND k = ? AND abs(time - ?) < ?').bind(a.id, f.stage, f.from_t, FIXED).run(); // the run's ghost goes with it
    const { results } = await env.DB.prepare('SELECT k, time FROM save_ghosts WHERE acc = ?').bind(a.id).all();
    const ghosts = Object.fromEntries(results.map(g => [g.k, g.time]));
    const want = stale ? [] : entries(b.ghosts, KEY, 100).filter(([k, t]) => num(t, 3600) != null && stageOk(k, env) && !(ghosts[k] <= t) && !fixes.some(f => f.stage === k && Math.abs(t - f.from_t) < FIXED)).map(([k]) => k);
    return json({ name: a.name, epoch: d.epoch, stale, camp: d.camp, best: d.best, traffic: d.traffic, paints: d.paints, ghosts, want });
  }
  return json({ error: 'busy' }, 503);
}

/* Quiet Gravel server (Cloudflare Worker).
   /ws/<room>        WebSocket into a race room (Durable Object `Room`)
   /api/health       { ok: true }: the game uses it to know it's hosted
   /api/lb           GET ?stage=<id@ver>[&car=<key>] (header x-qg-dev) -> best time per device;  POST { stage, car, name, time, dev } -> keeps it if it is the player's best with that car
   /api/lb/name      POST { name, dev } -> a player without an account has a new name: their rows and ghosts take it
   /api/ghost        GET ?stage=<id@ver> -> the fastest run's ghost; POST { stage, car, name, time, dev, ox, oz, sc, d } -> keeps it if fastest
   /api/account/  accounts and saves across devices (accounts.js)
   /manifest.webmanifest, /icon.svg   the web app's manifest and icon
   everything else   the game itself (static assets) */
import { DurableObject } from 'cloudflare:workers';
import { account, accountOf, accountNamed, claimWhy, rename } from './accounts.js';
import NAMES from '../../src/a3_names.js'; // the names that aren't allowed, shared with the game
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const STAGE_RE = /^[a-z0-9-]{1,40}@\d{1,4}$/;
const CAR_RE = /^[a-z0-9]{1,20}$/;
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// the web app (added to a phone's home screen): full screen, landscape; its icon is the tab's (src/shell.html), square so the phone rounds it
const MANIFEST = { id: '/', name: 'Quiet Gravel', short_name: 'Quiet Gravel', description: 'A low-poly, top-down rally game.', start_url: '/', scope: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#000000', theme_color: '#000000',
  icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }] };
const ICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' width='512' height='512'><rect width='64' height='64' fill='#2f4a36'/><path d='M14 62 C14 44 50 46 50 30 S20 16 24 2' fill='none' stroke='#e8742c' stroke-width='11' stroke-linecap='round'/><rect x='42' y='26' width='13' height='8' rx='2.5' transform='rotate(-70 48 30)' fill='#f6f2ea'/></svg>";

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (path.startsWith('/ws/')) {
      const name = decodeURIComponent(path.slice(4));
      if (!ROOM_RE.test(name)) return json({ error: 'bad room name' }, 400);
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected a WebSocket' }, 426);
      return env.ROOMS.getByName(name).fetch(req); // one object per room name
    }
    if (path === '/api/health') return json({ ok: true });
    if (path === '/api/lb') return req.method === 'POST' ? submit(req, env) : board(req, url, env);
    if (path === '/api/lb/name' && req.method === 'POST') return renamed(req, env);
    if (path === '/api/ghost') return req.method === 'POST' ? ghostPut(req, env) : ghostGet(url, env);
    if (path.startsWith('/api/account/')) return account(req, url, env);
    if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);
    if (path === '/manifest.webmanifest') return new Response(JSON.stringify(MANIFEST), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'max-age=3600' } });
    if (path === '/icon.svg') return new Response(ICON, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' } });
    return env.ASSETS.fetch(req);
  },
};

// a device: a random id the game makes once (32 hex digits). Missing (a game from before devices) is null; malformed is
// undefined, which the caller rejects
const DEV_RE = /^[0-9a-f]{32}$/;
const devOf = (v) => v == null || v === '' ? null : DEV_RE.test(String(v)) ? String(v) : undefined;

// a name as it is kept: tidied, and one that isn't allowed (an old copy of the game still sends it) becomes the name this
// device was given (table renames), else 'Driver NN', the same for one device
async function nameOf(v, dev, req, env, acc) {
  if (acc) return acc.name; // logged in: the account's name
  const name = String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);
  if (!NAMES.bad(name)) return name && await accountNamed(env, name) ? name.slice(0, 14) + ' (2)' : name; // an account's name is that account's only
  const r = dev ? await env.DB.prepare('SELECT name FROM renames WHERE dev = ?').bind(dev).first() : null;
  return r ? r.name : NAMES.clean(name, dev || req.headers.get('CF-Connecting-IP'));
}

// the board: one row per player: an account (with the account's name, whatever its devices) or else a device, its best time on the stage (with the name and car of that run), fastest first.
// Times from before devices (dev NULL) are grouped by their name, ignoring case and spaces, and join the device that
// used that name on this stage, if exactly one did. ?car= limits it to one car. The x-qg-dev header says who is asking:
// that device's row comes back with me: true. Device ids themselves never leave the server
async function board(req, url, env) {
  const stage = url.searchParams.get('stage') || '', car = url.searchParams.get('car');
  if (!STAGE_RE.test(stage) || (car && !CAR_RE.test(car))) return json({ error: 'bad query' }, 400);
  const me = devOf(req.headers.get('x-qg-dev')) || null, acc = await accountOf(req, env);
  // each device's best per name and car, and each name's best per car among the runs without a device (a handful of
  // rows per player); which device used which name counts over every car
  const { results } = await env.DB.prepare('SELECT t.dev, t.acc, a.name AS an, lower(trim(t.name)) AS nk, t.name, t.car, MIN(t.time) AS time FROM times t LEFT JOIN accounts a ON a.id = t.acc WHERE t.stage = ? GROUP BY t.dev, t.acc, 4, t.car').bind(stage).all();
  const groups = new Map(), owners = new Map(); // group key -> best row; name key -> players that used it
  const who = (r) => r.acc ? 'a:' + r.acc : r.dev ? 'd:' + r.dev : null;
  for (const r of results) if (who(r)) (owners.get(r.nk) || owners.set(r.nk, new Set()).get(r.nk)).add(who(r));
  const anames = new Map(results.filter(r => r.acc && r.an).map(r => ['a:' + r.acc, r.an]));
  for (const r of results) {
    if (car && r.car !== car) continue;
    const o = !who(r) && owners.get(r.nk), p = who(r) || (o && o.size === 1 ? [...o][0] : null), k = p || 'n:' + r.nk, g = groups.get(k);
    if (!g || r.time < g.time) groups.set(k, { p, name: anames.get(p) || r.name, car: r.car, time: r.time });
  }
  const mine = acc ? 'a:' + acc.id : me ? 'd:' + me : null;
  const all = [...groups.values()].sort((a, b) => a.time - b.time), at = mine ? all.findIndex(g => g.p === mine) : -1;
  const rows = all.slice(0, 20).map(g => ({ name: g.name, car: g.car, time: g.time, me: !!mine && g.p === mine, old: !g.p }));
  const out = { stage, rows, total: all.length };
  if (at >= 0) out.you = { rank: at + 1, name: all[at].name, car: all[at].car, time: all[at].time }; // wherever on the board
  // a device that was given another name: the game takes it over once (g8_board)
  const rn = me && !acc ? await env.DB.prepare('SELECT name FROM renames WHERE dev = ?').bind(me).first() : null;
  if (rn) out.rename = rn.name;
  return json(out);
}

async function submit(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Number(b.time), dev = devOf(b.dev);
  const acc = await accountOf(req, env), name = await nameOf(b.name, dev, req, env, acc);
  // the game is client-side, so this can't prove a time is real; it only keeps out nonsense and floods
  if (!STAGE_RE.test(stage) || !CAR_RE.test(car) || !name || !(time > 10 && time < 3600) || dev === undefined) return json({ error: 'rejected' }, 400);
  if (await flooded(req, env)) return json({ error: 'slow down' }, 429);
  const ip = req.headers.get('CF-Connecting-IP') || 'local', now = Date.now(), t = Math.round(time * 100) / 100;
  if (dev && !acc) await rename(env, name, dev); // a name changed since (an old copy of the game doesn't say so)
  // the player's best row with this car: a faster run takes its place, a slower one isn't kept
  const [who, id] = acc ? ['acc = ?3', acc.id] : dev ? ['dev = ?3 AND acc IS NULL', dev] : ['dev IS NULL AND acc IS NULL AND lower(trim(name)) = lower(trim(?3))', name];
  const top = await env.DB.prepare('SELECT MIN(time) AS t FROM times WHERE stage = ?').bind(stage).first();
  const best = await env.DB.prepare('SELECT id, time FROM times WHERE stage = ?1 AND car = ?2 AND ' + who + ' ORDER BY time LIMIT 1').bind(stage, car, id).first();
  if (best && best.time <= t) return json({ ok: true, kept: false, lead: false });
  if (best) await env.DB.prepare('UPDATE times SET name = ?, time = ?, created = ?, ip = ?, dev = ? WHERE id = ? AND time > ?').bind(name, t, now, ip, dev, best.id, t).run();
  else await env.DB.prepare('INSERT INTO times (stage, car, name, time, created, ip, dev, acc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(stage, car, name, t, now, ip, dev, acc && acc.id).run();
  return json({ ok: true, kept: true, lead: top.t == null || t < top.t }); // lead: the fastest on the stage, the game sends its ghost
}
// more than 12 a minute from one address
async function flooded(req, env) {
  const now = Date.now(), old = now - 60000;
  const r = await env.DB.prepare('INSERT INTO hits (ip, t, n) VALUES (?1, ?2, 1) ON CONFLICT(ip) DO UPDATE SET n = CASE WHEN t > ?3 THEN n + 1 ELSE 1 END, t = CASE WHEN t > ?3 THEN t ELSE ?2 END RETURNING n')
    .bind(req.headers.get('CF-Connecting-IP') || 'local', now, old).first();
  if (Math.random() < 0.002) await env.DB.prepare('DELETE FROM hits WHERE t < ?').bind(old).run(); // now and then, the addresses that are done
  return r.n > 12;
}
// a player without an account took another name (one with an account: /api/account/rename)
async function renamed(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const dev = devOf(b && b.dev), raw = NAMES.tidy(b && b.name); if (!dev || raw.length < 2 || NAMES.bad(raw)) return json({ error: 'rejected' }, 400);
  if (await accountOf(req, env)) return json({ error: 'account' }, 409);
  if (await flooded(req, env)) return json({ error: 'slow down' }, 429);
  const why = await claimWhy(env, raw, dev, null); if (why) return json({ error: why }, 409);
  await rename(env, raw, dev);
  return json({ ok: true, name: raw });
}

// the leader's ghost on a stage
async function ghostGet(url, env) {
  const stage = url.searchParams.get('stage') || '';
  if (!STAGE_RE.test(stage)) return json({ error: 'bad query' }, 400);
  const g = await env.DB.prepare('SELECT car, name, time, ox, oz, sc, data FROM ghosts WHERE stage = ?').bind(stage).first();
  return json(g ? { stage, car: g.car, name: g.name, time: g.time, ox: g.ox, oz: g.oz, sc: g.sc, d: g.data } : { stage, none: true });
}
// a run's ghost: kept only if it is the fastest on that stage, and only for a time already on the board (so a ghost
// can't arrive without its time). Like the times, it keeps out nonsense, not a determined cheat
const GHOST_MAX = 400000, B64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
async function ghostPut(req, env) {
  const len = Number(req.headers.get('content-length') || 0); if (len > GHOST_MAX + 2000) return json({ error: 'too big' }, 413);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Math.round(Number(b.time) * 100) / 100, ox = Number(b.ox), oz = Number(b.oz), sc = Number(b.sc || 20), d = String(b.d || '');
  const dev = devOf(b.dev), name = await nameOf(b.name, dev, req, env, await accountOf(req, env));
  if (!STAGE_RE.test(stage) || !CAR_RE.test(car) || !name || dev === undefined || !(time > 10 && time < 3600) || !isFinite(ox) || !isFinite(oz) || !(sc >= 1 && sc <= 20) || d.length < 64 || d.length > GHOST_MAX || !B64_RE.test(d)) return json({ error: 'rejected' }, 400);
  // 12 bytes a pose at 20 Hz: the ghost can't run much longer than the time it claims
  if (d.length * 3 / 4 / 12 / 20 > time + 5) return json({ error: 'rejected' }, 400);
  const run = await env.DB.prepare('SELECT 1 AS ok FROM times WHERE stage = ? AND car = ? AND name = ? AND time = ? AND dev IS ?').bind(stage, car, name, time, dev).first();
  if (!run) return json({ error: 'no such time' }, 400);
  const ip = req.headers.get('CF-Connecting-IP') || 'local', now = Date.now();
  const r = await env.DB.prepare('INSERT INTO ghosts (stage, car, name, time, ox, oz, sc, data, created, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(stage) DO UPDATE SET car = excluded.car, name = excluded.name, time = excluded.time, ox = excluded.ox, oz = excluded.oz, sc = excluded.sc, data = excluded.data, created = excluded.created, ip = excluded.ip WHERE excluded.time < ghosts.time')
    .bind(stage, car, name, time, ox, oz, sc, d, now, ip).run();
  return json({ ok: true, kept: !!(r.meta && r.meta.changes) });
}

/* A race room: every connected player has a small presence object (nickname, car, race, pose...). The room relays
   each change to everyone else, introduces newcomers to everyone present, and announces who left. It uses the
   hibernation API, so an idle room costs nothing. */
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.rate = new Map(); this.nicks = new Map(); } // nothing durable: presence lives on the sockets
  async fetch(req) {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= 12) return json({ error: 'room full' }, 429);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    const peer = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ peer, presence: {} });
    const peers = sockets.map(ws => ws.deserializeAttachment()).filter(Boolean);
    server.send(JSON.stringify({ t: 'hello', you: peer, peers }));
    this.broadcast({ t: 'p', peer, presence: {} }, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 2000) return;
    const att = ws.deserializeAttachment(); if (!att) return;
    // at most ~75 updates a second per player; the game sends about 50
    const now = Date.now(), r = this.rate.get(att.peer) || { t: now, n: 0 };
    if (now - r.t > 1000) { r.t = now; r.n = 0; } if (++r.n > 75) return; this.rate.set(att.peer, r);
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t !== 'p' || !m.p || typeof m.p !== 'object' || Array.isArray(m.p)) return;
    if (m.p.nick != null) m.p.nick = this.nickOf(String(m.p.nick).slice(0, 18), att.peer);
    att.presence = m.p; ws.serializeAttachment(att);
    this.broadcast({ t: 'p', peer: att.peer, presence: m.p }, ws);
  }
  // a player's name, checked once per name (presence comes ~50 times a second)
  nickOf(n, peer) {
    const k = peer + ' ' + n; let v = this.nicks.get(k);
    if (v == null) { if (this.nicks.size > 200) this.nicks.clear(); this.nicks.set(k, v = NAMES.clean(n, peer)); }
    return v;
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const att = ws.deserializeAttachment(); if (!att) return;
    this.rate.delete(att.peer);
    this.broadcast({ t: 'left', peer: att.peer }, ws);
    try { ws.close(1000, 'bye'); } catch (e) { }
  }
  broadcast(msg, except) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) { try { ws.send(s); } catch (e) { } }
  }
}

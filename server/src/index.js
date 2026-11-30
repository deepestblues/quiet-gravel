/* Quiet Gravel server (Cloudflare Worker).
   /ws/<room>        WebSocket into a race room (Durable Object `Room`)
   /api/health       { ok: true }: the game uses it to know it's hosted
   /api/lb           GET ?stage=<id@ver>[&car=<key>] -> best times;  POST { stage, car, name, time } -> saves one
   /api/ghost        GET ?stage=<id@ver> -> the fastest run's ghost; POST { stage, car, name, time, ox, oz, sc, d } -> keeps it if fastest
   everything else   the game itself (static assets) */
import { DurableObject } from 'cloudflare:workers';
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const STAGE_RE = /^[a-z0-9-]{1,40}@\d{1,4}$/;
const CAR_RE = /^[a-z0-9]{1,20}$/;
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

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
    if (path === '/api/lb') return req.method === 'POST' ? submit(req, env) : board(url, env);
    if (path === '/api/ghost') return req.method === 'POST' ? ghostPut(req, env) : ghostGet(url, env);
    if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },
};

// best time per driver and car on a stage, fastest first
async function board(url, env) {
  const stage = url.searchParams.get('stage') || '', car = url.searchParams.get('car');
  if (!STAGE_RE.test(stage) || (car && !CAR_RE.test(car))) return json({ error: 'bad query' }, 400);
  const q = car
    ? env.DB.prepare('SELECT name, car, MIN(time) AS time FROM times WHERE stage = ? AND car = ? GROUP BY name, car ORDER BY time LIMIT 20').bind(stage, car)
    : env.DB.prepare('SELECT name, car, MIN(time) AS time FROM times WHERE stage = ? GROUP BY name, car ORDER BY time LIMIT 20').bind(stage);
  const { results } = await q.all();
  return json({ stage, rows: results });
}

async function submit(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Number(b.time);
  const name = String(b.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);
  // the game is client-side, so this can't prove a time is real; it only keeps out nonsense and floods
  if (!STAGE_RE.test(stage) || !CAR_RE.test(car) || !name || !(time > 10 && time < 3600)) return json({ error: 'rejected' }, 400);
  const ip = req.headers.get('CF-Connecting-IP') || 'local', now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM times WHERE ip = ? AND created > ?').bind(ip, now - 60000).first();
  if (recent && recent.n >= 12) return json({ error: 'slow down' }, 429);
  await env.DB.prepare('INSERT INTO times (stage, car, name, time, created, ip) VALUES (?, ?, ?, ?, ?, ?)').bind(stage, car, name, Math.round(time * 100) / 100, now, ip).run();
  return json({ ok: true });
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
  const name = String(b.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);
  if (!STAGE_RE.test(stage) || !CAR_RE.test(car) || !name || !(time > 10 && time < 3600) || !isFinite(ox) || !isFinite(oz) || !(sc >= 1 && sc <= 20) || d.length < 64 || d.length > GHOST_MAX || !B64_RE.test(d)) return json({ error: 'rejected' }, 400);
  // 12 bytes a pose at 20 Hz: the ghost can't run much longer than the time it claims
  if (d.length * 3 / 4 / 12 / 20 > time + 5) return json({ error: 'rejected' }, 400);
  const run = await env.DB.prepare('SELECT 1 AS ok FROM times WHERE stage = ? AND car = ? AND name = ? AND time = ?').bind(stage, car, name, time).first();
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
  constructor(ctx, env) { super(ctx, env); this.rate = new Map(); } // nothing durable: presence lives on the sockets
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
    att.presence = m.p; ws.serializeAttachment(att);
    this.broadcast({ t: 'p', peer: att.peer, presence: m.p }, ws);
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

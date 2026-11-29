/* Quiet Gravel server (Cloudflare Worker).
   /ws/<room>        WebSocket into a race room (Durable Object `Room`)
   /api/health       { ok: true }: the game uses it to know it's hosted
   /api/lb           GET ?stage=<id@ver>[&car=<key>] -> best times;  POST { stage, car, name, time } -> saves one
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

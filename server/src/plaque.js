/* GET /api/plaque -> { names: [...] }: the players who have the Solid Gold paint, for the gold plaque on the campaign map
   (src/g9w_worldmap.js, WMAP.plaque). Nothing new is kept: it is read from what is there.
   - an account whose save holds the paint 'gold' (it keeps it for good, whatever layouts changed since: accounts.js);
   - any player, account or device, whose time on the board of every campaign stage (its current layout) is gold, as
     the game's own Solid Gold asks (CAMP.record in g9_campaign). Players without an account keep their paints only on
     their device, so the board is what the server knows of them. Held times (held.js) and banned players don't count.
   Names as the boards show them: an account's name, else the name of the device's latest time. In the order they were
   won, so the plaque fills up a plate at a time: when the last of a player's gold times was set (for an account with the
   paint but not gold everywhere now, its latest gold time on a campaign board; none at all: last). Cached at
   the edge for 10 minutes (the boards' query reads every gold time), so a new name shows within that. */
import { GOLD, CARS } from './stages.gen.js';

const TTL = 600;
export async function plaque(req, env, ctx) {
  const key = new Request(new URL('/api/plaque', req.url).toString()), hit = await caches.default.match(key); if (hit) return hit;
  const names = new Map(), at = new Map(); // who -> name, when it was won
  // accounts that hold the paint
  for (const r of (await env.DB.prepare(`SELECT a.id, a.name, s.data FROM saves s JOIN accounts a ON a.id = s.acc WHERE s.data LIKE '%"gold"%'`).all()).results) {
    try { const d = JSON.parse(r.data); if (Array.isArray(d.paints) && d.paints.includes('gold')) names.set('a:' + r.id, r.name); } catch (e) { }
  }
  // gold on every campaign stage's board
  const stages = Object.keys(GOLD), gq = `WITH g(stage, t) AS (VALUES ${stages.map(() => '(?, ?)').join(', ')})`, gb = stages.flatMap(s => [s, GOLD[s]]);
  const q = `${gq}
    SELECT CASE WHEN x.acc IS NOT NULL THEN 'a:' || x.acc ELSE 'd:' || x.dev END AS who, COUNT(DISTINCT x.stage) AS n, MAX(x.created) AS at
    FROM times x JOIN g ON g.stage = x.stage
    WHERE x.time <= g.t AND x.held IS NULL AND (x.acc IS NOT NULL OR x.dev IS NOT NULL) AND x.car IN (${CARS.map(() => '?').join(', ')})
    GROUP BY who HAVING n = ?`;
  const full = (await env.DB.prepare(q).bind(...gb, ...CARS, stages.length).all()).results;
  for (const r of full) {
    at.set(r.who, r.at); if (names.has(r.who)) continue;
    const [k, id] = [r.who.slice(0, 1), r.who.slice(2)];
    const n = k === 'a' ? await env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(+id).first()
      : await env.DB.prepare('SELECT name FROM times WHERE dev = ? AND acc IS NULL ORDER BY created DESC LIMIT 1').bind(id).first();
    if (n && n.name) names.set(r.who, n.name);
  }
  // banned players are left off
  const ws = [...names.keys()];
  for (let i = 0; i < ws.length; i += 90) { // D1 binds at most 100 values a statement
    const ks = ws.slice(i, i + 90).map(w => (w[0] === 'a' ? 'acc:' : 'dev:') + w.slice(2));
    for (const r of (await env.DB.prepare(`SELECT k FROM bans WHERE k IN (${ks.map(() => '?').join(',')})`).bind(...ks).all()).results) names.delete((r.k.startsWith('acc:') ? 'a:' : 'd:') + r.k.slice(4));
  }
  // when the accounts with the paint won it, as near as the boards tell
  const acc = [...names.keys()].filter(w => w[0] === 'a' && !at.has(w)).map(w => +w.slice(2));
  for (let i = 0; i < acc.length; i += 40) {
    const ids = acc.slice(i, i + 40);
    for (const r of (await env.DB.prepare(`${gq} SELECT x.acc, MAX(x.created) AS at FROM times x JOIN g ON g.stage = x.stage WHERE x.time <= g.t AND x.held IS NULL AND x.acc IN (${ids.map(() => '?').join(',')}) GROUP BY x.acc`).bind(...gb, ...ids).all()).results) at.set('a:' + r.acc, r.at);
  }
  const order = [...names.keys()].sort((a, b) => (at.get(a) || Infinity) - (at.get(b) || Infinity) || names.get(a).localeCompare(names.get(b), 'en', { sensitivity: 'base' }));
  const out = [...new Set(order.map(w => names.get(w)))].slice(0, 200);
  const res = new Response(JSON.stringify({ names: out }), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${TTL}` } });
  ctx.waitUntil(caches.default.put(key, res.clone())); return res;
}

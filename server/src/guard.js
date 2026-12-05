/* Keeping the server up: limits per address, bounded request bodies, what may be posted from where, bans.
   The rate limiters are Cloudflare's own (wrangler.jsonc "ratelimits": counted per data centre, no database writes).
   An address is an IPv4 address or an IPv6 /64, which is what one household gets. */
export const json = (v, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
export function ipOf(req) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (!ip.includes(':')) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4) return v4[1];
  const [a, b] = ip.toLowerCase().split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : [];
  const all = b === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  return all.slice(0, 4).map(h => h.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
// true: over the limit. A limiter that is missing or fails lets everyone through
export async function over(limiter, key) { try { return !!limiter && !(await limiter.limit({ key })).success; } catch (e) { return false; } }
// a page of another site can't use a visitor's browser to post here (or to open rooms). No Origin: not a browser
export function foreign(req, url) { const o = req.headers.get('Origin'); if (!o) return false; try { return new URL(o).host !== url.host; } catch (e) { return true; } }
// a JSON object from the body, read only up to max bytes whatever its content-length says; null if it is anything else
export async function body(req, max) {
  if (!/^application\/json/i.test(req.headers.get('content-type') || '') || !req.body || Number(req.headers.get('content-length') || 0) > max) return null;
  const parts = [], rd = req.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { await rd.cancel().catch(() => { }); return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  try { const v = JSON.parse(new TextDecoder().decode(all)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; }
}
// banned addresses and devices (table bans, filled by hand: tools/moderate.js)
export async function banned(env, ip, dev) { return !!(await env.DB.prepare('SELECT 1 AS y FROM bans WHERE k = ?1 OR k = ?2').bind('ip:' + ip, 'dev:' + (dev || '-')).first()); }
// the database is nearly full (500 MB on the free plan): no more ghosts, so times and accounts still fit
export async function full(env) { const r = await env.DB.prepare('SELECT 1').run(); return ((r.meta && r.meta.size_after) || 0) > 350e6; }

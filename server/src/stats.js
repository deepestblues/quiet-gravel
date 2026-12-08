/* Players a day. The game calls /api/health once per page load with its device id (header x-qg-dev); seen() keeps the
   device once per day (Zürich time) in `seen`, and the day it was first seen in `devices` (migrations/0008_seen.sql).
   /api/stats?key=<STATS_KEY> shows the numbers as a page (&days=N for the range, &json=1 for the data). STATS_KEY is a
   Worker secret (`npx wrangler secret put STATS_KEY`, and with --env staging for the test site); without it, or with
   the wrong key, the page is a plain 404. Where new players came from: devices.src (migrations/0014), the code of the
   short link they opened (quietgravel.com/w, src/index.js) or the site that linked to the game. */
import { json, keyed, body } from './guard.js';
import { heldList, heldGhost, review } from './held.js';
import { NAMES, CAR_NAMES } from './stages.gen.js';
import { usage, FREE, WARN } from './usage.js';

const TZ = 'Europe/Zurich';
const SOURCES = '2026-12-06'; // devices.src went live: new players before it have none
const COUNTED = '2026-12-04'; // the counter went live (16:50); the days before it come from the leaderboard (migrations/0009)
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayOf = (t = new Date()) => DAY_FMT.format(t); // YYYY-MM-DD in Zürich
const shift = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); // n days on (noon: no DST edge)

// a device seen today: one row a day, written once (this isolate remembers whom it already wrote, so reloads cost nothing).
// A device seen before always counts. One never seen before also counts against its address's NEW_MAX a day (table newdevs,
// migrations/0012): far more than ETH's wifi brings in a day, but a script making up device ids can't use up the database's
// daily writes with it. Past it, this isolate remembers the address and asks nothing more about new devices from it that day
const NEW_MAX = 5000, done = new Set(), over = new Set(); let swept = '';
export async function seen(env, dev, ip, src = null) {
  const day = dayOf(), k = day + dev;
  if (done.has(k)) return;
  if (done.size > 20000) done.clear();
  if (await env.DB.prepare('SELECT 1 AS y FROM devices WHERE dev = ?').bind(dev).first()) await env.DB.prepare('INSERT OR IGNORE INTO seen (day, dev) VALUES (?, ?)').bind(day, dev).run();
  else {
    const a = day + ' ' + (await keyed(env, 'addr', ip)).slice(0, 32);
    if (over.has(a)) return;
    if (swept !== day) { swept = day; await env.DB.prepare('DELETE FROM newdevs WHERE k < ?').bind(day).run(); }
    const r = await env.DB.prepare('INSERT INTO newdevs (k, n) VALUES (?, 1) ON CONFLICT (k) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n').bind(a, NEW_MAX).first();
    if (!r) { if (over.size > 5000) over.clear(); over.add(a); return; }
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO seen (day, dev) VALUES (?, ?)').bind(day, dev),
      env.DB.prepare('INSERT OR IGNORE INTO devices (dev, first, src) VALUES (?, ?, ?)').bind(dev, day, src),
    ]);
  }
  done.add(k);
}

// how far new players get (migrations/0016): a step a device reports once, counted for the day, nothing else kept.
// The game sends them only for devices new since STEPS_FROM and in the player count (g8_board, LB.step)
export const STEPS = [['tut0', 'Tutorial started'], ['tut', 'Tutorial finished'], ['skip', 'Tutorial skipped'], ['name', 'Username chosen'], ['start1', 'Stage 1 started'], ['fin1', 'Stage 1 finished'], ['solo', 'Another run finished'], ['room', 'Joined an online room'], ['mpfin', 'Online race finished']];
const STEPS_FROM = '2026-12-07';
export async function step(req, env) {
  let s = ''; try { const t = await req.text(); if (t.length < 100) s = JSON.parse(t).s; } catch (e) { }
  if (!STEPS.some(([k]) => k === s)) return json({ error: 'bad step' }, 400);
  await env.DB.prepare('INSERT INTO steps (day, step, n) VALUES (?, ?, 1) ON CONFLICT (day, step) DO UPDATE SET n = n + 1').bind(dayOf(), s).run();
  return json({ ok: true });
}

async function keyOk(given, key) {
  if (!key || !given) return false;
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(key);
  return a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
}

export async function stats(url, env) {
  if (!(await keyOk(url.searchParams.get('key'), env.STATS_KEY))) return json({ error: 'not found' }, 404);
  const days = Math.min(366, Math.max(7, Math.round(+url.searchParams.get('days') || 60)));
  const today = dayOf(), from = shift(today, -(days - 1));
  const [rows, all, w7, w30, first, srcs, stp] = await env.DB.batch([
    env.DB.prepare('SELECT s.day, COUNT(*) AS players, SUM(d.first = s.day) AS fresh FROM seen s JOIN devices d ON d.dev = s.dev WHERE s.day >= ? GROUP BY s.day').bind(from),
    env.DB.prepare('SELECT COUNT(*) AS n FROM devices'),
    env.DB.prepare('SELECT COUNT(DISTINCT dev) AS n FROM seen WHERE day >= ?').bind(shift(today, -6)),
    env.DB.prepare('SELECT COUNT(DISTINCT dev) AS n FROM seen WHERE day >= ?').bind(shift(today, -29)),
    env.DB.prepare('SELECT MIN(day) AS d FROM seen'),
    env.DB.prepare('SELECT src, COUNT(*) AS n, SUM(first = ?2) AS today, SUM(first >= ?3) AS w7, SUM(first >= ?4) AS w30 FROM devices WHERE first >= ?1 GROUP BY src ORDER BY n DESC').bind(from, today, shift(today, -6), shift(today, -29)),
    env.DB.prepare('SELECT day, step, n FROM steps WHERE day >= ?').bind(from),
  ]);
  const [held, use] = await Promise.all([heldList(env), usage(env)]);
  const by = new Map(rows.results.map(r => [r.day, r])), series = [];
  for (let i = days - 1; i >= 0; i--) { const d = shift(today, -i), r = by.get(d); series.push({ day: d, players: r ? r.players : 0, fresh: r ? r.fresh : 0 }); }
  const data = { today, since: first.results[0].d, days: series, last7: w7.results[0].n, last30: w30.results[0].n, allTime: all.results[0].n,
    sources: srcs.results.map(r => ({ src: r.src, n: r.n, today: r.today, last7: r.w7, last30: r.w30 })), // new players by where they came from, in the range
    steps: stp.results, // how far new players got: { day, step, n }
    held, // suspicious leads waiting for a check (held.js)
    usage: use }; // today's use against the free plan's daily limits (usage.js)
  if (url.searchParams.get('json')) return json(data);
  return new Response(page(data, url.searchParams.get('key'), days), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}

// new players by where they came from: a short link's code (/w), a site that linked to the game (@reddit.com), or neither
function sources(d, days) {
  if (!d.sources.length) return '';
  const esc = (v) => String(v).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const name = (s) => s == null ? '<i>no link, or an app that doesn\'t say</i>' : s[0] === '@' ? esc(s.slice(1)) : '<b>/' + esc(s) + '</b>';
  const rows = d.sources.map(r => `<tr><td>${name(r.src)}</td><td>${r.today}</td><td>${r.last7}</td><td>${r.last30}</td><td>${r.n}</td></tr>`).join('');
  return `<div class="card src"><h2>Where new players came from</h2><table><tr><th>From</th><th>Today</th><th>7 days</th><th>30 days</th><th>${days} days</th></tr>${rows}</table>
<p class="note">A short link is quietgravel.com/ and any code (/w, /hg, /amiv): make one up per channel, nothing needs adding. A site is the page that linked to the game (Reddit, Instagram, Google); WhatsApp and most apps send none. Counted from ${SOURCES}.</p></div>`;
}

// suspicious leads (held.js): a GET with the key gives one's ghost; a POST { key, id, ok } approves or rejects it
export async function heldApi(req, url, env) {
  if (req.method === 'GET') {
    if (!(await keyOk(url.searchParams.get('key'), env.STATS_KEY))) return json({ error: 'not found' }, 404);
    return heldGhost(env, Math.floor(+url.searchParams.get('ghost')));
  }
  const b = await body(req, 1000);
  if (!b || !(await keyOk(String(b.key || ''), env.STATS_KEY))) return json({ error: 'not found' }, 404);
  return await review(env, Math.floor(+b.id), !!b.ok) ? json({ ok: true }) : json({ error: 'not held' }, 404);
}
// today's use of the free plan's daily limits (usage.js), a bar each, red from WARN on, and yesterday beside it
function limitsCard(d) {
  const u = d.usage || {}, n = (v) => Number(v).toLocaleString('en-US'), esc = (v) => String(v).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const left = 24 - new Date().getUTCHours() - new Date().getUTCMinutes() / 60, resets = `resets at 00:00 UTC, in ${Math.floor(left)} h ${Math.round(left % 1 * 60)} min`;
  const size = u.size ? `<p class="note">Database size ${(u.size / 1e6).toFixed(1)} MB of 500 MB (new times and ghosts stop at 350 MB).</p>` : '';
  if (u.error === 'setup') return `<div class="card src lim"><h2>Free plan</h2><p class="note">Add the Worker secrets <code>CF_ACCOUNT_ID</code> and <code>CF_API_TOKEN</code> (a token with only Account Analytics: Read) to see today's use against the free plan's limits here.</p>${size}</div>`;
  if (!u.today) return `<div class="card src lim"><h2>Free plan</h2><p class="note">Cloudflare's analytics didn't answer: ${esc(u.error || 'no data')}</p>${size}</div>`;
  const rows = FREE.map(([k, label, max, about]) => {
    const t = u.today[k], y = u.yesterday[k], p = t / max, cls = p >= WARN ? 'hot' : p >= 0.5 ? 'warm' : '';
    return `<div class="lrow ${cls}"><div class="lhead"><span>${label}</span><b>${about ? '~' : ''}${n(t)} <small>of ${n(max)} · ${(100 * p).toFixed(1)}%</small></b></div><div class="lbar"><i style="width:${Math.min(100, 100 * p).toFixed(1)}%"></i><u style="left:${100 * WARN}%"></u></div><div class="lyes">yesterday ${about ? '~' : ''}${n(y)} (${(100 * y / max).toFixed(1)}%)</div></div>`;
  }).join('');
  const hot = FREE.some(([k, , max]) => u.today[k] / max >= WARN || u.yesterday[k] / max >= WARN);
  return `<div class="card src lim${hot ? ' alarm' : ''}"><h2>Free plan · today (UTC)</h2>${hot ? '<p class="warn">Within 20% of a free limit: time for the $5 Workers Paid plan (server/LIMITS.md).</p>' : ''}${rows}<p class="note">The line on each bar is 80%. Every limit ${resets}; past one, that part stops until then (online racing first). Online racing: the rooms' messages divided by 20, as Cloudflare bills them. The whole account counts, the test site too.</p>${size}</div>`;
}

// the held times, newest first: stage, name, car, time, how far ahead of the fastest and under gold, Approve over Reject
const stageName = (k) => { const id = String(k).split('@')[0], d = /^daily-(\d{4})(\d\d)(\d\d)$/.exec(id); return d ? 'Daily ' + +d[3] + '.' + +d[2] + '.' : NAMES[id] || id; };
function heldCard(d) {
  if (!d.held.length) return '';
  const esc = (v) => String(v).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'), pct = (a, b) => b ? (100 * (b - a) / b).toFixed(1) + '%' : '–';
  const rows = d.held.map(r => `<tr data-id="${r.id}"><td>${esc(stageName(r.stage))}</td><td>${esc(r.name)}</td><td>${esc(CAR_NAMES[r.car] || r.car)}</td><td>${(+r.time).toFixed(2)}${r.ghost ? ` <a href="/#held=${r.id}.KEY" target="_blank" rel="noopener">watch</a>` : ''}</td><td>${pct(r.time, r.top)}</td><td>${pct(r.time, r.gold)}</td>
<td class="act"><button class="ok" data-ok="1">Approve</button><button class="no" data-ok="">Reject</button></td></tr>`).join('');
  return `<div class="card src held" id="held"><h2>Held times</h2><table><tr><th>Stage</th><th>Name</th><th>Car</th><th>Time</th><th>Ahead of #1</th><th>Under gold</th><th></th></tr>${rows}</table></div>
<script>{const k=new URLSearchParams(location.search).get('key');for(const a of document.querySelectorAll('#held a'))a.href=a.href.replace('KEY',encodeURIComponent(k));
for(const b of document.querySelectorAll('#held button'))b.onclick=async()=>{const tr=b.closest('tr'),ok=!!b.dataset.ok;if(!confirm((ok?'Approve':'Reject')+' this time?'))return;
const r=await fetch('/api/stats/held',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:k,id:+tr.dataset.id,ok})});if(r.ok)tr.remove();else alert('Failed: '+r.status)}}</script>`;
}

// how far new players got, a row a day (from STEPS_FROM), the range's total on top
function funnel(d) {
  const days = d.days.filter(x => x.day >= STEPS_FROM).reverse(); if (!days.length) return '';
  const at = new Map(d.steps.map(r => [r.day + '|' + r.step, r.n])), sum = (k) => days.reduce((a, x) => a + (at.get(x.day + '|' + k) || 0), 0);
  const pct = (v, of) => of ? ' <small>' + Math.round(100 * v / of) + '%</small>' : '';
  const head = '<tr><th>Day</th><th>New players</th>' + STEPS.map(([, l]) => '<th>' + l + '</th>').join('') + '</tr>';
  const tot = sum('tut0'), total = '<tr class="tot"><td>All these days</td><td>' + days.reduce((a, x) => a + x.fresh, 0) + '</td>' + STEPS.map(([k]) => '<td>' + sum(k) + (k === 'tut0' ? '' : pct(sum(k), tot)) + '</td>').join('') + '</tr>';
  const rows = days.map(x => '<tr><td>' + x.day + '</td><td>' + x.fresh + '</td>' + STEPS.map(([k]) => '<td>' + (at.get(x.day + '|' + k) || 0) + '</td>').join('') + '</tr>').join('');
  return `<div class="card src"><h2>How far new players get</h2><table>${head}${total}${rows}</table>
<p class="note">Each device reports each step once, on the day it happens; only plain tallies are kept, no device or name. A new player starts in the tutorial, unless an invite or "Beat my ghost" link brought them (those skip it, and their steps still count). Another run: another stage, the daily or Traffic, driven alone. The percentages are of Tutorial started. Counted from ${STEPS_FROM}, for devices new since then and in the player count.</p></div>`;
}

function page(d, key, days) {
  const k = encodeURIComponent(key), n = (v) => Number(v).toLocaleString('en-US');
  const at = (day) => (d.days.find(x => x.day === day) || { players: 0 }).players;
  const tiles = [['Today', at(d.today), 'so far'], ['Yesterday', at(shift(d.today, -1)), ''], ['Last 7 days', d.last7, 'different players'], ['Last 30 days', d.last30, 'different players'], ['All time', d.allTime, d.since ? 'since ' + d.since : '']];
  const ranges = [7, 30, 60, 180, 365].map(r => `<a href="?key=${k}&days=${r}"${r === days ? ' aria-current="page"' : ''}>${r} days</a>`).join('');
  const rowsHtml = d.days.slice().reverse().map(r => `<tr><td>${r.day}</td><td>${r.players}</td><td>${r.fresh}</td><td>${r.players - r.fresh}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Players · Quiet Gravel</title>
<style>
:root{--bg:#f6f2ea;--card:#fff;--ink:#1d1d1b;--mute:#6f6a62;--line:#e6e0d6;--ret:#257de0;--new:#e8742c;font:15px/1.45 system-ui,-apple-system,sans-serif;color:var(--ink);background:var(--bg)}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--card:#191919;--ink:#ecebe8;--mute:#9b978f;--line:#2c2c2a;--ret:#338ced;--new:#e76624}}
body{margin:0;padding:28px 20px 60px;max-width:1440px;margin:auto}
h1{font-weight:500;font-size:26px;margin:0 0 4px}.sub{color:var(--mute);margin:0 0 22px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:18px}
.tile{background:var(--card);border-radius:10px;padding:14px 16px}.tile b{display:block;font-size:30px;font-weight:600;font-variant-numeric:tabular-nums}
.tile span{color:var(--mute);font-size:13px}.tile i{font-style:normal;color:var(--mute);font-size:12px;display:block}
.card{background:var(--card);border-radius:10px;padding:16px 16px 10px;position:relative}
.head{display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center;justify-content:space-between;margin-bottom:6px}
.legend{display:flex;gap:16px;color:var(--mute);font-size:13px}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.ranges a{color:var(--mute);text-decoration:none;font-size:13px;margin-left:12px}.ranges a[aria-current]{color:var(--ink);font-weight:600}
svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--mute);font-size:11px}
.tip{position:absolute;pointer-events:none;background:var(--ink);color:var(--bg);border-radius:6px;padding:6px 9px;font-size:12px;line-height:1.4;white-space:nowrap;opacity:0;transition:opacity .1s}
details{margin-top:16px}summary{cursor:pointer;color:var(--mute)}table{border-collapse:collapse;margin-top:8px;font-variant-numeric:tabular-nums}
td,th{padding:3px 14px 3px 0;text-align:right}th{color:var(--mute);font-weight:500}td:first-child,th:first-child{text-align:left}
.note{color:var(--mute);font-size:13px;margin-top:18px;max-width:70ch}
.src{margin-top:16px;padding-bottom:4px;overflow-x:auto}
/* two cards side by side: the chart and the free plan, then held times and where players came from; one under the other on a narrow screen */
.duo{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}.duo>*{margin:0!important;min-width:0}.duo>:only-child{grid-column:1/-1}.duo:empty{display:none}@media(max-width:900px){.duo{grid-template-columns:1fr}}
.lim{margin:0 0 16px}.lim h2{margin-bottom:10px}.lrow{margin:12px 0}.lhead{display:flex;justify-content:space-between;gap:12px;font-size:14px}.lhead b{font-weight:600;font-variant-numeric:tabular-nums}.lhead small{font-weight:400;color:var(--mute)}
.lbar{position:relative;height:8px;border-radius:4px;background:var(--line);margin-top:6px;overflow:hidden}.lbar i{position:absolute;inset:0 auto 0 0;background:var(--ret);border-radius:4px}.lbar u{position:absolute;top:0;bottom:0;width:2px;background:var(--mute);opacity:.6}
.lrow.warm .lbar i{background:#e0a52c}.lrow.hot .lbar i{background:#d8423a}.lrow.hot .lhead b{color:#d8423a}.lyes{font-size:12px;color:var(--mute);margin-top:4px}.lim .warn{background:#d8423a;color:#fff;border-radius:6px;padding:8px 12px;font-weight:600;margin:0 0 6px}.lim .note{margin-top:10px}
.held td{vertical-align:middle;padding-top:8px;padding-bottom:8px;white-space:nowrap}.held td:nth-child(2),.held td:nth-child(3){text-align:left}.held th:nth-child(2),.held th:nth-child(3){text-align:left}.held a{color:var(--mute);font-size:12px;margin-left:4px}
.held td.act{display:flex;flex-direction:column;gap:6px;padding-left:10px}.held button{border:0;border-radius:6px;padding:6px 16px;font:inherit;font-size:13px;font-weight:600;color:#fff;cursor:pointer}.held button.ok{background:var(--ret)}.held button.no{background:var(--new)}.src small{color:var(--mute);font-size:11px}.src tr.tot td{font-weight:600;border-bottom:1px solid var(--line)}.src td:first-child{white-space:nowrap}.src h2{font-size:16px;font-weight:500;margin:0}.src .note{margin-top:8px}
</style></head><body>
<h1>Players</h1><p class="sub">Quiet Gravel · different players a day (Zürich time)</p>
<div class="tiles">${tiles.map(([a, b, c]) => `<div class="tile"><span>${a}</span><b>${n(b)}</b><i>${c || '&nbsp;'}</i></div>`).join('')}</div>
<div class="duo">
<div class="card"><div class="head"><div class="legend"><span><i style="background:var(--ret)"></i>Returning</span><span><i style="background:var(--new)"></i>New</span></div><div class="ranges">${ranges}</div></div>
<svg id="c" role="img" aria-label="Players a day, last ${days} days"></svg><div class="tip" id="tip"></div></div>
${limitsCard(d)}
</div>
<div class="duo">${heldCard(d)}${sources(d, days)}</div>
${funnel(d)}
<details><summary>Table</summary><table><tr><th>Day</th><th>Players</th><th>New</th><th>Returning</th></tr>${rowsHtml}</table></details>
<p class="note">A player is a browser that opened the game that day: the same person on a phone and a laptop counts twice, a private window counts each time. Before ${COUNTED} the days come from the leaderboard: everyone who set a time that day, new on the day of their first. That is fewer than really played (only each player's best time per stage and car is kept, and a player who never finished a stage isn't there).</p>
<script>{
const D=${JSON.stringify(d.days)},svg=document.getElementById('c'),tip=document.getElementById('tip'),NS='http://www.w3.org/2000/svg';
const W=1000,H=460,L=34,B=22,T=8,max=Math.max(4,...D.map(x=>x.players)),step=Math.pow(10,Math.floor(Math.log10(max/4))),tick=[1,2,5,10].map(m=>m*step).find(s=>max/s<=5),ymax=Math.ceil(max/tick)*tick;
svg.setAttribute('viewBox','0 0 '+W+' '+H);const y=v=>T+(H-T-B)*(1-v/ymax),bw=(W-L)/D.length,el=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);svg.appendChild(e);return e};
for(let v=0;v<=ymax;v+=tick){el('line',{x1:L,x2:W,y1:y(v),y2:y(v),stroke:'var(--line)','stroke-width':1});el('text',{x:L-8,y:y(v)+4,'text-anchor':'end'}).textContent=v}
const every=Math.ceil(D.length/10),gap=Math.min(2,bw*.2),w=Math.max(1,Math.min(28,bw-gap*2));
const bar=(x,y0,y1,r,c)=>{const h=y0-y1;if(h<=0)return;const rr=Math.min(r,h,w/2);el('path',{d:'M'+x+','+y0+'V'+(y1+rr)+'Q'+x+','+y1+' '+(x+rr)+','+y1+'H'+(x+w-rr)+'Q'+(x+w)+','+y1+' '+(x+w)+','+(y1+rr)+'V'+y0+'Z',fill:c})};
D.forEach((d,i)=>{const x=L+i*bw+(bw-w)/2,ret=d.players-d.fresh,yr=y(ret),yt=y(d.players);
 if(ret>0)bar(x,y(0),yr,d.fresh>0?0:4,'var(--ret)');if(d.fresh>0)bar(x,ret>0?yr-2:y(0),yt,4,'var(--new)');
 if(i%every===0||i===D.length-1)el('text',{x:x+w/2,y:H-6,'text-anchor':'middle'}).textContent=d.day.slice(5).replace('-','.');
 const hit=el('rect',{x:L+i*bw,y:T,width:bw,height:H-T-B,fill:'transparent'});
 hit.addEventListener('pointerenter',()=>{const r=svg.getBoundingClientRect(),s=r.width/W;tip.innerHTML='<b>'+d.day+'</b><br>'+d.players+' players<br>'+d.fresh+' new · '+ret+' returning'+(d.day<'${COUNTED}'?'<br><i>from the leaderboard</i>':'');tip.style.opacity=1;
  const tx=(x+w/2)*s+16,ty=yt*s;tip.style.left=Math.min(tx-tip.offsetWidth/2,r.width-tip.offsetWidth+16)+'px';tip.style.top=Math.max(0,ty-tip.offsetHeight-4)+'px'});
 hit.addEventListener('pointerleave',()=>tip.style.opacity=0)});
}</script></body></html>`;
}

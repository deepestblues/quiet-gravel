// node tools/held_test.js [url]: suspicious leads (server/src/held.js) on a local server (cd server && npm run dev);
// never the live one. Reads STATS_KEY from server/.dev.vars. Uses the default thresholds (no HOLD secret locally)
const BASE = process.argv[2] || 'http://127.0.0.1:8787', rnd = (n) => require('crypto').randomBytes(n).toString('hex');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local servers only');
const KEY = (/^STATS_KEY\s*=\s*"?([^"\n]+)"?/m.exec(require('fs').readFileSync(require('path').join(__dirname, '../server/.dev.vars'), 'utf8')) || [])[1];
if (!KEY) throw new Error('STATS_KEY missing in server/.dev.vars');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const hit = async (path, { body, dev } = {}) => {
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'cf-connecting-ip': '10.9.' + (Math.random() * 255 | 0) + '.' + (Math.random() * 255 | 0), ...(body ? { 'content-type': 'application/json' } : {}), ...(dev ? { 'x-qg-dev': dev } : {}) } });
  let j = null; try { j = await r.json(); } catch (e) { } return { s: r.status, j };
};
const player = () => ({ dev: rnd(16), name: 'H' + rnd(3) });
const send = (p, stage, time, car = 'cuneo') => hit('/api/lb', { body: { stage, car, name: p.name, time, dev: p.dev } });
const ghost = (p, stage, time, car = 'cuneo') => hit('/api/ghost', { body: { stage, car, name: p.name, time, dev: p.dev, ox: 0, oz: 0, sc: 20, d: 'A'.repeat(Math.floor(time * 20 * 16)) } });
const board = async (stage, p) => (await hit('/api/lb?stage=' + stage, { dev: p && p.dev })).j;
const held = async () => (await hit('/api/stats?json=1&key=' + encodeURIComponent(KEY))).j.held;
const idOf = async (p, stage) => ((await held()).find(r => r.stage === stage && r.name === p.name) || {}).id;
const review = (id, yes, key = KEY) => hit('/api/stats/held', { body: { key, id, ok: yes } });
(async () => {
  const st = 'test-' + rnd(4) + '@1', A = player(), B = player(), C = player(), D = player(), E = player(), X = player();
  ok((await send(A, st, 100)).j.lead, 'the first time on a board is its lead');
  ok((await board(st, X)).rows[0].time === 100, 'and goes on the board');
  await send(B, st, 98); ok((await board(st, X)).rows[0].time === 98, 'a lead 2% ahead goes on the board');
  const c = await send(C, st, 90); ok(c.s === 200 && c.j.kept && c.j.lead, 'a lead 8% ahead is taken, and its ghost asked for, as any lead');
  ok((await board(st, X)).rows[0].time === 98 && (await board(st, X)).total === 2, 'but others don’t see it');
  const mine = await board(st, C); ok(mine.rows[0].time === 90 && mine.rows[0].me && mine.you.rank === 1, 'its player sees it, first');
  ok((await ghost(C, st, 90)).j.kept, 'its ghost is taken');
  ok((await hit('/api/ghost?stage=' + st)).j.none, 'but isn’t the leader’s ghost');
  const id = await idOf(C, st), h = (await held()).find(r => r.id === id); ok(id && h.held === 'gap' && h.ghost && h.top === 98, 'it is listed on the stats page: ' + JSON.stringify(h && { held: h.held, top: h.top, ghost: h.ghost }));
  ok((await hit('/api/stats/held?key=' + encodeURIComponent(KEY) + '&ghost=' + id)).j.d.length > 64, 'its ghost can be fetched with the key');
  ok((await hit('/api/stats/held?key=wrong&ghost=' + id)).s === 404 && (await review(id, true, 'wrong')).s === 404, 'not without it');
  await send(C, st, 89); ok((await board(st, X)).total === 2 && (await board(st, C)).rows[0].time === 89, 'a held player’s next best stays held');
  await ghost(C, st, 89);
  ok((await review(id, true)).j.ok, 'Approve');
  ok((await board(st, X)).rows[0].time === 89 && (await hit('/api/ghost?stage=' + st)).j.time === 89, 'puts it and its ghost on the board');
  ok((await review(id, true)).s === 404, 'once');
  await send(D, st, 80); const did = await idOf(D, st); ok(did && (await board(st, X)).rows[0].time === 89, 'another lead far ahead is held');
  ok((await review(did, false)).j.ok && !(await board(st, D)).you && (await board(st, X)).total === 3, 'Reject deletes it');
  // the rules themselves (held.js), with the default thresholds: 3% ahead of the fastest, 0.86 of gold
  const { holdWhy } = await import('../server/src/held.js'), env = {}, ol = 'olive-terraces@1'; // gold 90
  ok(holdWhy(env, ol, 'cuneo', 77, 78) === 'gold' && holdWhy(env, ol, 'cuneo', 78, 79) === '', 'under 0.86 of gold is held');
  ok(holdWhy(env, ol, 'cuneo', 90, 93) === 'gap' && holdWhy(env, ol, 'cuneo', 91, 93) === '' && holdWhy(env, st, 'cuneo', 20, null) === '', 'more than 3% ahead is held; a first time with no gold isn’t');
  ok(holdWhy({ HOLD: '{"gap":0.01,"gold":0.9}' }, ol, 'cuneo', 92, 93) === 'gap' && holdWhy({ HOLD: '{"gap":0.01,"gold":0.9}' }, ol, 'cuneo', 80, 80.5) === 'gold', 'the HOLD secret sets them');
  // the daily stage is never held: a lead far ahead goes straight on the board, its ghost is the leader's
  { const dy = 'daily-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '@1', F = player(), Gp = player();
    ok(holdWhy(env, dy, 'cuneo', 40, 100) === '', 'the daily stage: no time is held');
    await send(F, dy, 100); const g = await send(Gp, dy, 70); await ghost(Gp, dy, 70); const b = await board(dy, X);
    ok(g.j.lead && b.rows[0].time === 70 && b.rows[0].name === Gp.name && !(await held()).some(r => r.stage === dy), 'a daily lead 30% ahead goes on the board for everyone');
    ok((await hit('/api/ghost?stage=' + dy)).j.time === 70, 'and its ghost is the leader’s'); }
  // Delete my data takes a held time and its ghost
  await send(E, st, 60); await ghost(E, st, 60); const eid = await idOf(E, st);
  ok((await hit('/api/account/forget', { body: { dev: E.dev } })).j.ok, 'Delete my data');
  ok(!(await held()).some(r => r.id === eid) && (await hit('/api/stats/held?key=' + encodeURIComponent(KEY) + '&ghost=' + eid)).s === 404, 'takes the held time and its ghost');
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();

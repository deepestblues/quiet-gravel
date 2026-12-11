// node tools/devpaint_test.js [url]: the developers' paints (server/src/devs.js) on a local server, never on the live one.
// Needs DEVS in server/.dev.vars to name the next account the server will make (one more than the highest id in the local
// accounts table): the first account made here is a developer, the second isn't. Checks /api/account/me, that a race room
// passes a developer's dev paint and drops anyone else's, and that a leader's ghost keeps it only from a developer.
const BASE = process.argv[2] || 'http://127.0.0.1:8787', rnd = (n) => require('crypto').randomBytes(n).toString('hex');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local servers only');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), addr = () => '10.' + [0, 0, 0].map(() => Math.random() * 255 | 0).join('.');
const device = () => ({ dev: rnd(16), jar: '', ip: addr(),
  async req(path, body) {
    const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'x-qg-dev': this.dev, 'cf-connecting-ip': this.ip, cookie: this.jar, ...(body ? { 'content-type': 'application/json' } : {}) } });
    const sc = r.headers.get('set-cookie'); if (sc) this.jar = sc.split(';')[0];
    return { s: r.status, j: await r.json() };
  },
  room(name, extra = {}) { return new Promise((res) => { const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws/' + name, { headers: { 'cf-connecting-ip': this.ip, cookie: this.jar, ...extra } }), got = []; ws.onmessage = e => got.push(JSON.parse(e.data)); ws.onopen = () => res({ ws, got, send: (p) => ws.send(JSON.stringify({ t: 'p', p })) }); ws.onerror = () => res(null); }); },
});
(async () => {
  const D = device(), N = device(), G = device(), key = rnd(32);
  const d = await D.req('/api/account/create', { name: 'Dv' + rnd(4), salt: rnd(16), key, dev: D.dev }), n = await N.req('/api/account/create', { name: 'Nd' + rnd(4), salt: rnd(16), key, dev: N.dev });
  ok(d.s === 200 && n.s === 200, `two accounts (ids ${d.j.id}, ${n.j.id})`);
  if (!d.j.devp) { console.log(`DEVS in server/.dev.vars must name account ${d.j.id} (the next one this server makes): set it, restart the server and run again`); process.exit(1); }
  ok(d.j.devp === true, 'the developer is told so when the account is made');
  ok((await D.req('/api/account/me')).j.devp === true, 'and by /me');
  ok(!(await N.req('/api/account/me')).j.devp && !n.j.devp, 'anyone else is not');
  // a race room: what the others see of each one's paint
  const room = 'devp-' + rnd(4), rd = await D.room(room), rn = await N.room(room), rg = await G.room(room), w = await G.room(room);
  const forged = await N.room(room, { 'x-qg-devp': '1' }); // a header a player sends himself counts for nothing
  await sleep(300);
  rd.send({ car: 'cuneo', skin: 'dev-rain' }); rn.send({ car: 'cuneo', skin: 'dev-debug' }); rg.send({ car: 'cuneo', skin: 'dev-rain' }); forged.send({ car: 'cuneo', skin: 'dev-rain' }); rn.send({ car: 'seiza', skin: 'police' });
  await sleep(600);
  const seen = w.got.filter(m => m.t === 'p'), peerOf = (r) => { const h = r.got.find(m => m.peer && m.t === 'hello' || m.you); return h && (h.you || h.peer); };
  const skins = seen.map(m => m.presence.skin);
  ok(skins.filter(s => s === 'dev-rain').length === 1, 'the developer\'s dev paint reaches the room, once: ' + JSON.stringify(skins));
  ok(!skins.includes('dev-debug'), 'another account\'s dev paint does not');
  ok(skins.includes('police'), 'an ordinary paint still does');
  ok(seen.filter(m => m.presence.car === 'cuneo' && m.presence.skin === undefined).length === 3, 'the three others arrive without a paint (a guest, an account, a forged header)');
  for (const r of [rd, rn, rg, w, forged]) r.ws.close();
  // a leader's ghost: the paint is kept only from a developer
  const ghost = async (X, name, skin) => { const st = 'test-' + rnd(4) + '@1'; await X.req('/api/lb', { stage: st, car: 'cuneo', name, time: 60, dev: X.dev }); await X.req('/api/ghost', { stage: st, car: 'cuneo', name, time: 60, dev: X.dev, skin, ox: 0, oz: 0, sc: 20, d: 'A'.repeat(64) }); return (await X.req('/api/ghost?stage=' + st)).j; };
  ok((await ghost(D, d.j.name, 'dev-rain')).skin === 'dev-rain', 'a developer\'s ghost keeps its dev paint');
  const ng = await ghost(N, n.j.name, 'dev-rain'); ok(ng.car === 'cuneo' && ng.skin === undefined, 'anyone else\'s ghost is kept, without it');
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();

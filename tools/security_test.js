// node tools/security_test.js [url]: attacks a local server (cd server && npm run dev) the way trolls would; never the live one
const BASE = process.argv[2] || 'http://127.0.0.1:8787', rnd = (n) => require('crypto').randomBytes(n).toString('hex');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local servers only');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = (ms) => new Promise(r => setTimeout(r, ms)), addr = () => '10.' + [0, 0, 0].map(() => Math.random() * 255 | 0).join('.');
const hit = async (path, { body, ip = addr(), headers = {}, method, raw } = {}) => {
  const r = await fetch(BASE + path, { method: method || (body !== undefined ? 'POST' : 'GET'), body: raw ? body : body && JSON.stringify(body), headers: { 'cf-connecting-ip': ip, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, ...(raw ? { duplex: 'half' } : {}) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { } return { s: r.status, j };
};
const time = (o = {}) => ({ stage: 'olive-terraces@1', car: 'cuneo', name: 'Pl' + rnd(3), time: 95 + Math.random(), dev: rnd(16), ...o });
const room = (name, ip = addr()) => new Promise((res) => { const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws/' + name, { headers: { 'cf-connecting-ip': ip } }), got = []; ws.onmessage = e => got.push(JSON.parse(e.data)); ws.onopen = () => res({ ws, got, send: (p) => ws.send(JSON.stringify({ t: 'p', p })) }); ws.onclose = (e) => { got.closed = e.code; }; ws.onerror = () => res(null); });
(async () => {
  // times and ghosts
  ok((await hit('/api/lb', { body: time() })).s === 200, 'a normal time is taken');
  for (const [w, o] of [['an impossible time', { time: 12 }], ['a car that doesn’t exist', { car: 'constructor' }], ['a daily stage years ahead', { stage: 'daily-20991231@1' }], ['a date that isn’t one', { stage: 'daily-20261399@1' }], ['no name', { name: '​ㅤ' }], ['a name that is an object', { name: {} }], ['a wrong device', { dev: 'x' }], ['NaN', { time: 'abc' }]]) ok((await hit('/api/lb', { body: time(o) })).s === 400, 'refused: ' + w);
  for (const b of ['null', '[]', '"x"', '{', '']) ok((await hit('/api/lb', { body: b, raw: true })).s === 400, 'nonsense body ' + JSON.stringify(b));
  ok((await hit('/api/lb', { body: new Blob(['{"name":"' + 'a'.repeat(3e6) + '"}']).stream(), raw: true })).s >= 400 && (await hit('/api/health')).s === 200, 'a huge body without a length'); // (wrangler dev’s own proxy answers 500 when the Worker stops reading)
  ok((await hit('/ws/%E0%A4%A', {})).s === 400 && (await hit('/ws/a%20b', {})).s === 400, 'broken room names');
  ok((await hit('/api/lb', { method: 'DELETE' })).s === 405, 'other methods');
  ok((await hit('/api/lb', { body: time(), headers: { origin: 'https://evil.example' } })).s === 403, 'posts from another site');
  ok((await hit('/api/lb', { body: time(), headers: { origin: BASE } })).s === 200, 'posts from the game’s own page');
  ok((await hit("/api/lb?stage=x'%20OR%201=1--@1")).s === 400, 'SQL in the query');
  ok((await hit('/api/ghost', { body: { ...time(), ox: 0, oz: 0, sc: 20, d: 'A'.repeat(64) } })).s === 400, 'a ghost without a time');
  // names
  { const st = 'olive-terraces@1', n = 'Vic' + rnd(3), a = time({ name: n }), b = time({ name: n.toUpperCase(), time: 94 }), ip = addr();
    await hit('/api/lb', { body: a }); await hit('/api/lb', { body: b });
    const you = (await hit('/api/lb?stage=' + st, { headers: { 'x-qg-dev': b.dev } })).j.you; ok(you.name === n.toUpperCase() + ' (2)', 'another guest’s name shows as (2): ' + you.name);
    ok((await hit('/api/account/create', { ip, body: { name: n, salt: rnd(16), key: rnd(32), dev: b.dev } })).j.error === 'board', 'and can’t be claimed for an account');
    const z = time({ name: '‮Z͑͒a<b>😀\u0000', time: 93.5 }); await hit('/api/lb', { body: z }); const zy = (await hit('/api/lb?stage=' + st + '&fresh=1', { headers: { 'x-qg-dev': z.dev } })).j.you; ok(/^Zab( \(2\))?$/.test(zy.name), 'a crazy name is made plain: ' + zy.name); }
  // floods (more than two of the limiter's minutes let through, whenever they start)
  { const ip = addr(), dev = rnd(16), c = {}; for (let i = 0; i < 360; i++) { const r = await hit('/api/lb?stage=olive-terraces@1', { ip, headers: { 'x-qg-dev': dev } }); c[r.s] = (c[r.s] || 0) + 1; } ok(c[429] >= 50, 'one device flooding is stopped: ' + JSON.stringify(c));
    ok((await hit('/api/lb?stage=olive-terraces@1', { ip, headers: { 'x-qg-dev': rnd(16) } })).s === 200, 'the others on its network aren’t'); }
  { const ip = addr(); let n = 0; for (let i = 0; i < 360; i++) if ((await hit('/api/lb?stage=olive-terraces@1', { ip })).s === 429) n++; ok(n >= 50, 'a bot without a device is stopped (' + n + ' of 360)'); }
  { const pre = '2001:db8:' + rnd(2) + ':1:'; let n = 0; for (let i = 0; i < 360; i++) if ((await hit('/api/lb?stage=olive-terraces@1', { ip: pre + rnd(2) + '::' + (i + 1) })).s === 429) n++; ok(n >= 50, 'changing addresses inside an IPv6 /64 doesn’t help'); }
  { const ip = addr(); let c = {}; for (let i = 0; i < 100; i++) for (const r of await Promise.all(Array.from({ length: 130 }, () => hit('/api/health', { ip })))) c[r.s] = (c[r.s] || 0) + 1; ok(c[429] > 0, 'the ceiling per address: ' + JSON.stringify(c)); }
  // a university on one address: 200 players, each looking at boards and a ghost and sending a time, within a minute
  { const ip = addr(), bad = {}; await Promise.all(Array.from({ length: 200 }, async () => { const dev = rnd(16), h = { 'x-qg-dev': dev };
      for (const [p, o] of [['/api/health', {}], ['/api/account/me', { headers: h }], ['/api/lb?stage=olive-terraces@1', { headers: h }], ['/api/lb?stage=snowbound@2', { headers: h }], ['/api/ghost?stage=snowbound@2', { headers: h }], ['/api/lb', { headers: h, body: time({ dev }) }]]) { const r = await hit(p, { ip, ...o }); if (r.s !== 200) bad[p + ' ' + r.s] = (bad[p + ' ' + r.s] || 0) + 1; } }));
    ok(!Object.keys(bad).length, '200 players on one network all get through ' + JSON.stringify(bad)); }
  // rooms
  { const nm = 'sec-' + rnd(3), A = await room(nm), B = await room(nm); await wait(150);
    const last = () => B.got.filter(m => m.t === 'p').at(-1).presence;
    A.send({ nick: '‮fuck', car: '__proto__', skin: { a: 1 }, pose: [1e300, 0, 0, 0, 0, 0], vel: ['x', 0, 0], race: { id: 1e308, stage: 'constructor' }, fl: Array(20).fill({ t: 1, s: 1, lat: 1, x: 'y' }), junk: 'x'.repeat(500), ip: 1 }); await wait(150);
    ok(/^Driver \d\d$/.test(last().nick) && !('pose' in last()) && !('race' in last()) && !('vel' in last()) && !('skin' in last()) && !('junk' in last()) && last().fl.length === 4 && !last().fl[0].x, 'hostile presence is cleaned: ' + JSON.stringify(last()).slice(0, 90));
    const good = { nick: 'Max', car: 'cuneo', skin: 'police', s: 'run', race: { id: Date.now(), stage: 'highway', col: true, phys: { wallMu: 0.5 }, set: { tod: 'sig', weather: 'wet' }, tr: { dens: 0.5, two: true, time: 120, seed: 123456789 } }, prog: 0.1234, lap: 0, crashed: false, pose: [1, 2, 3, 4, 5, 6], v: 30, vel: [1, 2, 0.1], t: Date.now(), go: Date.now(), hst: 5, rdy: 5, ck: { abcdefabcdef: [1, 2] }, crash: { n: 1, dx: 0, dz: 1, sev: 0.5, roll: 1, seed: 99, vx: 1, vz: 2, imp: 20, mat: 'stone' }, lift: [1, 2, 3, 4, 5, 6], pv: { r: 5, o: ['sakura-pass', 'random'], left: 9000 }, vt: { r: 5, s: 'sakura-pass', w: 'wet', h: 2 }, jd: 180.5, fin: 99.5, fl: [{ t: 1, s: 2, lat: 3, v: 4 }] };
    A.send({ ...good, j: 1 }); await wait(150); const sort = (o) => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); const got = { ...last() }; ok(got.j > 1e12, 'when they joined is the room’s to say, not theirs: ' + got.j); delete got.j; ok(sort(got) === sort(good), 'an honest one comes through whole');
    for (const raw of ['null', '[]', '{"t":"p","p":[]}', '{', 'x'.repeat(5000)]) A.ws.send(raw); await wait(100); A.send({ nick: 'Still' }); await wait(100); ok(last().nick === 'Still', 'nonsense messages don’t break the room');
    const keys = JSON.stringify(B.got); ok(!/10\.\d+\.\d+\.\d+/.test(keys), 'no addresses go out');
    for (let i = 0; i < 500; i++) A.send({ nick: 'Still', prog: i / 1000 }); await wait(300); ok(!A.got.closed, 'a burst after a stall isn’t punished');
    for (let i = 0; i < 4000; i++) A.send({ prog: 1 }); for (let i = 0; i < 40 && !A.got.closed; i++) await wait(100); ok(A.got.closed === 1008, 'a flood is put out'); B.ws.close(); } // (a local server takes ~2 s to read 4000)
  { const nm = 'sec-' + rnd(3), ip = addr(), all = []; for (let i = 0; i < 13; i++) all.push(await room(nm, ip)); ok(all.filter(Boolean).length === 12, 'twelve friends on one network share a room, a thirteenth doesn’t fit'); all.forEach(r => r && r.ws.close()); }
  { const ip = addr(), mine = []; for (let i = 0; i < 6; i++) mine.push(await room('public', ip)); const other = await room('public');
    ok(mine.filter(Boolean).length === 6 && !!other, 'the public room takes six friends on one network, and others still get in'); [...mine, other].forEach(r => r && r.ws.close()); }
  // a full public room isn't a locked door: the next one is listed under it (its own card in the game), and takes the thirteenth player
  { const card = async () => (await (await fetch(BASE + '/api/room')).json());
    const fill = []; for (let i = 0; i < 12; i++) { const r = await room('public'); if (r) { r.send({ nick: 'Fill' + i }); fill.push(r); } }
    await wait(2300); const c = await card();
    ok(c.i === 1 && !c.full && typeof c.today === 'number' && c.rooms.length === 2 && c.rooms[0].n === 12 && c.rooms[1].i === 1, 'a full public room: the next one is listed below it: ' + JSON.stringify(c.rooms.map(r => [r.i, r.n])));
    const next = await room('public-2'); ok(!!next, 'and it takes the thirteenth player');
    [...fill, next].forEach(r => r && r.ws.close()); await wait(500); }
  // connections that never say anything are closed (Room.alarm), so idle sockets can't hold a room full; a heartbeat keeps a quiet player in
  { const nm = 'idle-' + rnd(3), mute = await room(nm), calm = await room(nm); calm.send({ nick: 'Calm' });
    let closed = false; mute.ws.onclose = () => { closed = true; }; let kept = true; calm.ws.onclose = () => { kept = false; };
    for (let t = 0; t < 45 && !closed; t++) { await wait(1000); if (t % 15 === 0) calm.ws.send('{"t":"k"}'); }
    ok(closed && kept, 'a connection that never says anything is closed after about 20 s; one that keeps in touch stays');
    calm.ws.close(); }
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();

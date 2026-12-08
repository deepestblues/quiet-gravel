// node tools/accounts_test.js [url]: the accounts API (server/src/accounts.js) on a local server (cd server && npm run dev), never on the live one
const BASE = process.argv[2] || 'http://127.0.0.1:8787', rnd = (n) => require('crypto').randomBytes(n).toString('hex');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local servers only');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const device = () => ({ dev: rnd(16), jar: '', ip: '10.' + [0, 0, 0].map(() => Math.random() * 255 | 0).join('.'), // an address each: floods are counted by it
  async req(path, body) {
    const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'x-qg-dev': this.dev, 'cf-connecting-ip': this.ip, cookie: this.jar, ...(body ? { 'content-type': 'application/json' } : {}) } });
    const sc = r.headers.get('set-cookie'); if (sc) { this.jar = sc.split(';')[0]; this.set = sc; }
    return { s: r.status, j: await r.json() };
  },
  a(p, b) { return this.req('/api/account/' + p, b); },
  drive(name, time, stage) { return this.req('/api/lb', { stage, car: 'cuneo', name, time, dev: this.dev }); },
});
(async () => {
  const st = 'test-' + rnd(4) + '@1', n = 'Pl' + rnd(4), key = rnd(32), salt = rnd(16), A = device(), B = device(), C = device();
  const board = async (d) => (await d.req('/api/lb?stage=' + st)).j.rows;
  await A.drive(n, 60, st); await B.drive(n, 59, st); await B.drive(n, 80, st); // (leads within 3%: further ahead is held, held.js)
  ok((await board(A)).length === 2, 'two devices without an account: two rows');
  ok((await C.a('create', { name: n, salt, key, dev: C.dev })).j.error === 'board', 'a third device can’t claim the name');
  let r = await A.a('create', { name: n, salt, key, dev: A.dev }); ok(r.s === 200 && /HttpOnly/.test(A.set) && /SameSite=Lax/.test(A.set) && /^qg_session=/.test(A.set), 'a device that drove under it can; HttpOnly cookie (qg_session on plain http)');
  ok((await B.a('create', { name: n.toUpperCase(), salt, key, dev: B.dev })).j.error === 'account', 'once only, whatever its case');
  ok((await B.a('free?name=' + n)).j.why === 'account', 'the name is taken');
  { const X = device(), xs = [await X.a('create', { name: 'Ty' + rnd(4), salt: [rnd(16)], key: rnd(32) }), await X.a('create', { name: 'Ty' + rnd(4), salt: rnd(16), key: [rnd(32)] }), await X.a('login', { name: n, key: [key] })];
    ok(xs[0].s === 400 && xs[1].s === 400 && xs[2].s === 403, 'a salt or key that isn’t a string is refused, not a server error: ' + xs.map(x => x.s)); }
  ok((await C.a('salt?name=' + n)).j.salt === salt && /^[0-9a-f]{32}$/.test((await C.a('salt?name=nobody')).j.salt), 'salt, also for nobody');
  { const nb = 'nb' + rnd(5), s1 = (await C.a('salt?name=' + nb)).j.salt, s2 = (await B.a('salt?name=' + nb.toUpperCase())).j.salt, sha = (x) => require('crypto').createHash('sha256').update(x).digest('hex');
    ok(s1 === s2 && s1 !== sha('none ' + nb).slice(0, 32), 'nobody’s salt is the same each time, and not one anyone can work out'); }
  ok((await B.a('login', { name: n, key: rnd(32), dev: B.dev })).j.error === 'wrong', 'wrong password');
  ok((await B.a('sync', {})).s === 401, 'no sync without a login');
  ok((await B.a('login', { name: n.toLowerCase(), key, dev: B.dev })).j.name === n, 'login');
  let rows = await board(A); ok(rows.length === 1 && rows[0].time === 59 && rows[0].me && rows[0].name === n, 'one row now, the better time, mine on both');
  rows = await board(B); ok(rows.length === 1 && rows[0].me, 'and on the other');
  await C.drive(n, 70, st); rows = await board(C); ok(rows.some(x => x.me && x.name === n + ' (2)'), 'a guest under that name shows as (2)');
  r = await A.a('rename', { name: n + 'x', dev: A.dev }); rows = await board(B); ok(r.j.name === n + 'x' && rows[0].name === n + 'x', 'rename shows on the board');
  ok((await A.a('rename', { name: 'hitler', dev: A.dev })).j.error === 'bad', 'a bad name is refused');
  // one best per player, stage and car; names; places
  { const st = 'best-' + rnd(4) + '@1', D = device(), E = device(), dn = 'De' + rnd(4), en = 'En' + rnd(4);
    let r = (await D.drive(dn, 60, st)).j; ok(r.kept && r.lead, 'a first time is kept and leads');
    r = (await D.drive(dn, 70, st)).j; ok(r.ok && !r.kept, 'a slower one isn’t kept');
    r = (await D.drive(dn, 59, st)).j; ok(r.kept && r.lead, 'a faster one is');
    const b = async (d) => (await d.req('/api/lb?stage=' + st)).j;
    ok((await D.req('/api/ghost', { stage: st, car: 'cuneo', name: dn, time: 59, dev: D.dev, ox: 0, oz: 0, sc: 20, d: 'A'.repeat(64) })).j.kept, 'the leader’s ghost');
    let x = await b(D); ok(x.total === 1 && x.rows[0].time === 59 && x.you.rank === 1, 'one row, the best');
    r = await D.req('/api/lb/name', { name: dn + 'x', dev: D.dev }); x = await b(D); ok(r.s === 200 && x.rows[0].name === dn + 'x', 'a guest’s new name shows on the board');
    ok((await D.req('/api/ghost?stage=' + st)).j.name === dn + 'x', 'and on the ghost');
    await E.drive(en, 80, st); x = await b(E); ok(x.you.rank === 2 && x.you.name === en && x.total === 2, 'your place');
    ok((await E.req('/api/lb/name', { name: dn + 'x', dev: E.dev })).j.error === 'board', 'not a name that is someone else’s');
    ok((await E.req('/api/lb/name', { name: 'hitler', dev: E.dev })).s === 400, 'nor a bad one');
    await E.drive(en + 'y', 90, st); x = await b(E); ok(x.rows[1].name === en + 'y' && x.rows[1].time === 80, 'a run under a new name renames too');
    // a time without a device is refused: it would join another player's row by its name (times from before devices,
    // already on the boards, still follow their only driver: server/src/index.js, board)
    const L = device(), M = device(), ln = 'Le' + rnd(4), s3 = 'old-' + rnd(4) + '@1', bd = async (s) => (await L.req('/api/lb?stage=' + s)).j.rows;
    ok((await L.req('/api/lb', { stage: s3, car: 'cuneo', name: ln, time: 50 })).s === 400, 'a time without a device is refused');
    const mn = 'Mn' + rnd(4); await M.drive(mn, 60, s3); await L.drive(mn, 59, s3); ok((await bd(s3)).some(x => x.name === mn + ' (2)'), 'a second guest under a name shows as (2)');
    let last; for (let i = 0; i < 13; i++) last = await E.drive(en, 95, st); ok(last.s === 429, 'floods are stopped'); }
  // saves
  r = await A.a('sync', { camp: { s1: 50, s2: 70 }, best: { 'test-s1@1': { t: 49, m: 50 } }, traffic: { 'one:120@2': 900, 'two:300:5@3': 12000 }, paints: ['p1'], ghosts: { 'test-s1@1': 50, 'test-s9@1': 9 } });
  ok(r.j.epoch === 0 && r.j.want.length === 2, 'first sync, ghosts wanted');
  const gh = (t) => ({ key: 'test-s1@1', camp: true, epoch: 0, time: t, g: { car: 'cuneo', ox: 0, oz: 0, sc: 20, d: 'AA' + t }, splits: [1, 2] });
  await A.a('ghost', gh(50)); await B.a('ghost', gh(60)); ok((await B.a('ghost?key=test-s1@1')).j.time === 50, 'the faster ghost stays');
  ok((await C.a('ghost?key=test-s1@1')).s === 401, 'ghosts are private');
  ok((await A.a('ghost', gh(3000))).s === 400 && (await A.a('ghost', { ...gh(50), key: 'test-s8@1' })).s === 400, 'no ghost of a time the account doesn’t have');
  { const ip = '10.9.' + (Math.random() * 255 | 0) + '.' + (Math.random() * 255 | 0), cs = [];
    for (let i = 0; i < 40; i++) { const X = device(); X.ip = ip; cs.push((await X.a('create', { name: 'Ma' + rnd(4), salt: rnd(16), key: rnd(32), dev: X.dev })).s); }
    ok(cs.every(s => s === 200), '40 new accounts from one address in an hour (a lecture hall on ETH wifi; the cap is 1000): ' + cs.filter(s => s !== 200)); }
  r = await B.a('sync', { camp: { s1: 45, s2: 90, s3: 30 }, best: { 'test-s1@1': { t: 52, m: null } }, traffic: { 'one:120@2': 500, 'two:300:5@3': 12500 }, paints: ['p2'], ghosts: {} });
  ok(JSON.stringify(r.j.camp) === '{"s1":45,"s2":70,"s3":30}' && r.j.best['test-s1@1'].t === 49 && r.j.best['test-s1@1'].m === 50 && r.j.traffic['one:120@2'] === 900 && r.j.traffic['two:300:5@3'] === 12500 && r.j.paints.join() === 'p1,p2', 'merged by the better');
  const rs = await Promise.all([1, 2, 3, 4].map(i => (i % 2 ? A : B).a('sync', { epoch: 0, camp: { ['c' + i]: 10 + i } })));
  r = await A.a('sync', { epoch: 0 }); ok(rs.every(x => x.s === 200) && [1, 2, 3, 4].every(i => r.j.camp['c' + i] === 10 + i), 'four at once: nothing lost');
  r = await A.a('sync', { epoch: 0, reset: true, camp: { s1: 99 } }); ok(r.j.epoch === 1 && JSON.stringify(r.j.camp) === '{"s1":99}' && !r.j.ghosts['test-s1@1'] && r.j.paints.length === 2, 'reset: campaign and its ghosts go, paints stay');
  r = await B.a('sync', { epoch: 0, camp: { s1: 45, s2: 1 } }); ok(r.j.stale && JSON.stringify(r.j.camp) === '{"s1":99}', 'a device from before the reset brings nothing back');
  ok((await B.a('ghost', gh(40))).j.ok === false, 'nor its ghosts');
  { const D = device(), cr = device(); ok((await D.a('login', { name: n + 'x', key, dev: D.dev })).j.epoch === 1 && (await cr.a('create', { name: 'Ep' + rnd(4), salt: rnd(16), key: rnd(32), dev: cr.dev })).j.epoch === 0, 'sign-in and create say the account’s epoch'); }
  r = await B.a('sync', { epoch: 1, camp: { s1: 'x', '<b>': 3, s4: -1 }, best: { bad: { t: 1 } }, paints: [{}] }); ok(r.s === 200 && JSON.stringify(r.j.camp) === '{"s1":99}', 'nonsense is ignored');
  const salt2 = rnd(16), key2 = rnd(32);
  ok((await A.a('password', { salt: salt2, key: key2 })).s === 200, 'signed in, the password changes');
  ok((await B.a('me')).j.none && (await A.a('me')).j.name === n + 'x' && (await B.a('login', { name: n + 'x', key })).j.error === 'wrong' && (await B.a('login', { name: n + 'x', key: key2 })).s === 200, 'a changed password signs the others out');
  await B.a('logout', {}); ok((await B.a('me')).j.none && (await A.a('me')).j.name === n + 'x', 'logout is per device');
  let last; for (let i = 0; i < 11; i++) last = await C.a('login', { name: n + 'x', key: rnd(32) }); ok(last.s === 429, 'guessing is stopped');
  // strangers guessing from many addresses can't lock the owner out; each address then gets fewer tries at that name
  { const ln = 'Lk' + rnd(4), lk = rnd(32), V = device(); await V.a('create', { name: ln, salt: rnd(16), key: lk, dev: V.dev }); const c = {};
    for (let i = 0; i < 31; i++) { const X = device(); X.ip = '2001:db8:' + rnd(2) + ':' + i.toString(16) + '::1'; for (const r of await Promise.all(Array.from({ length: 10 }, () => X.a('login', { name: ln, key: rnd(32) })))) c[r.s] = (c[r.s] || 0) + 1; }
    const W = device(), Y = device(); let y; for (let i = 0; i < 4; i++) y = await Y.a('login', { name: ln, key: rnd(32) });
    ok((await W.a('login', { name: ln, key: lk, dev: W.dev })).s === 200 && y.s === 429, 'after 310 wrong tries from 31 addresses the owner still signs in, a new address gets 3 tries: ' + JSON.stringify(c)); }
  // Delete my data: an account needs its password again; afterwards the account, its sessions and its times are gone
  { const fn = 'Fg' + rnd(4), fk = rnd(32), F = device(), G2 = device(), st = 'old-' + rnd(4) + '@1';
    await F.a('create', { name: fn, salt: rnd(16), key: fk, dev: F.dev }); await F.drive(fn, 70, st);
    ok((await F.a('forget', { dev: F.dev })).j.error === 'wrong' && (await F.a('forget', { dev: F.dev, key: rnd(32) })).j.error === 'wrong', 'deleting an account asks for its password');
    ok((await F.a('forget', { dev: F.dev, key: fk })).s === 200 && (await F.a('me')).j.none && (await G2.a('login', { name: fn, key: fk })).j.error === 'wrong', 'then the account is gone');
    ok(!(await F.req('/api/lb?stage=' + st)).j.rows.some(x => x.name === fn), 'and its times');
    const H = device(), hn = 'Gu' + rnd(4); await H.drive(hn, 71, st);
    ok((await H.a('forget', { dev: H.dev })).s === 200 && !(await H.req('/api/lb?stage=' + st)).j.rows.some(x => x.name === hn), 'a guest’s device forgets its times'); }
  // online rooms: a signed-in player is shown as their username whatever the game sends; a guest can't borrow an account's name
  { const an = 'Rm' + rnd(3), R = device(), room = 'names-' + rnd(3), W = BASE.replace(/^http/, 'ws') + '/ws/' + room;
    await R.a('create', { name: an, salt: rnd(16), key: rnd(32), dev: R.dev });
    const open = (headers) => new Promise((res, rej) => { const ws = new WebSocket(W, { headers }); ws.seen = []; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'p' && m.presence.nick) ws.seen.push(m.presence.nick); }; ws.onopen = () => res(ws); ws.onerror = rej; });
    const watch = await open({}), A = await open({ cookie: R.jar }), C = await open({}), E2 = await open({});
    const send = (ws, nick) => ws.send(JSON.stringify({ t: 'p', p: { nick } }));
    for (let i = 0; i < 4; i++) { send(A, 'Hanno'); send(C, an); send(E2, 'Fr' + an); await new Promise(r => setTimeout(r, 150)); }
    await new Promise(r => setTimeout(r, 400)); const seen = new Set(watch.seen);
    ok(seen.has(an) && !seen.has('Hanno'), 'in a room, a signed-in player is their username');
    ok(seen.has(an + ' (2)') && seen.has('Fr' + an), 'a guest using an account’s name shows as (2); a free name stays');
    for (const ws of [watch, A, C, E2]) ws.close(); }
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();

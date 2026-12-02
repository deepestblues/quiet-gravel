// node tools/accounts_test.js [url]: the accounts API (server/src/accounts.js) on a local server (cd server && npm run dev), never on the live one
const BASE = process.argv[2] || 'http://127.0.0.1:8787', rnd = (n) => require('crypto').randomBytes(n).toString('hex');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local servers only');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const device = () => ({ dev: rnd(16), jar: '',
  async req(path, body) {
    const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'x-qg-dev': this.dev, cookie: this.jar, ...(body ? { 'content-type': 'application/json' } : {}) } });
    const sc = r.headers.get('set-cookie'); if (sc) { this.jar = sc.split(';')[0]; this.set = sc; }
    return { s: r.status, j: await r.json() };
  },
  a(p, b) { return this.req('/api/account/' + p, b); },
  drive(name, time, stage) { return this.req('/api/lb', { stage, car: 'cuneo', name, time, dev: this.dev }); },
});
(async () => {
  const st = 'test-' + rnd(4) + '@1', n = 'Pl' + rnd(4), key = rnd(32), salt = rnd(16), A = device(), B = device(), C = device();
  const board = async (d) => (await d.req('/api/lb?stage=' + st)).j.rows;
  await A.drive(n, 60, st); await B.drive(n, 55, st); await B.drive(n, 80, st);
  ok((await board(A)).length === 2, 'two devices without an account: two rows');
  ok((await C.a('create', { name: n, salt, key, dev: C.dev })).j.error === 'board', 'a third device can’t claim the name');
  let r = await A.a('create', { name: n, salt, key, dev: A.dev }); ok(r.s === 200 && /HttpOnly/.test(A.set) && /SameSite=Lax/.test(A.set), 'a device that drove under it can; HttpOnly cookie');
  ok((await B.a('create', { name: n.toUpperCase(), salt, key, dev: B.dev })).j.error === 'account', 'once only, whatever its case');
  ok((await B.a('free?name=' + n)).j.why === 'account', 'the name is taken');
  ok((await C.a('salt?name=' + n)).j.salt === salt && /^[0-9a-f]{32}$/.test((await C.a('salt?name=nobody')).j.salt), 'salt, also for nobody');
  ok((await B.a('login', { name: n, key: rnd(32), dev: B.dev })).j.error === 'wrong', 'wrong password');
  ok((await B.a('sync', {})).s === 401, 'no sync without a login');
  ok((await B.a('login', { name: n.toLowerCase(), key, dev: B.dev })).j.name === n, 'login');
  let rows = await board(A); ok(rows.length === 1 && rows[0].time === 55 && rows[0].me && rows[0].name === n, 'one row now, the better time, mine on both');
  rows = await board(B); ok(rows.length === 1 && rows[0].me, 'and on the other');
  await C.drive(n, 70, st); rows = await board(C); ok(rows.some(x => x.me && x.name === n + ' (2)'), 'a guest under that name shows as (2)');
  r = await A.a('rename', { name: n + 'x', dev: A.dev }); rows = await board(B); ok(r.j.name === n + 'x' && rows[0].name === n + 'x', 'rename shows on the board');
  ok((await A.a('rename', { name: 'hitler', dev: A.dev })).j.error === 'bad', 'a bad name is refused');
  // saves
  r = await A.a('sync', { camp: { s1: 50, s2: 70 }, best: { 's1@1': { t: 49, m: 50 } }, traffic: { 'one:120@2': 900 }, paints: ['p1'], ghosts: { 's1@1': 50, 's9@1': 9 } });
  ok(r.j.epoch === 0 && r.j.want.length === 2, 'first sync, ghosts wanted');
  const gh = (t) => ({ key: 's1@1', camp: true, epoch: 0, time: t, g: { car: 'cuneo', ox: 0, oz: 0, sc: 20, d: 'AA' + t }, splits: [1, 2] });
  await A.a('ghost', gh(50)); await B.a('ghost', gh(60)); ok((await B.a('ghost?key=s1@1')).j.time === 50, 'the faster ghost stays');
  ok((await C.a('ghost?key=s1@1')).s === 401, 'ghosts are private');
  r = await B.a('sync', { camp: { s1: 45, s2: 90, s3: 30 }, best: { 's1@1': { t: 52, m: null } }, traffic: { 'one:120@2': 500 }, paints: ['p2'], ghosts: {} });
  ok(JSON.stringify(r.j.camp) === '{"s1":45,"s2":70,"s3":30}' && r.j.best['s1@1'].t === 49 && r.j.best['s1@1'].m === 50 && r.j.traffic['one:120@2'] === 900 && r.j.paints.join() === 'p1,p2', 'merged by the better');
  const rs = await Promise.all([1, 2, 3, 4].map(i => (i % 2 ? A : B).a('sync', { epoch: 0, camp: { ['c' + i]: 10 + i } })));
  r = await A.a('sync', { epoch: 0 }); ok(rs.every(x => x.s === 200) && [1, 2, 3, 4].every(i => r.j.camp['c' + i] === 10 + i), 'four at once: nothing lost');
  r = await A.a('sync', { epoch: 0, reset: true, camp: { s1: 99 } }); ok(r.j.epoch === 1 && JSON.stringify(r.j.camp) === '{"s1":99}' && !r.j.ghosts['s1@1'] && r.j.paints.length === 2, 'reset: campaign and its ghosts go, paints stay');
  r = await B.a('sync', { epoch: 0, camp: { s1: 45, s2: 1 } }); ok(r.j.stale && JSON.stringify(r.j.camp) === '{"s1":99}', 'a device from before the reset brings nothing back');
  ok((await B.a('ghost', gh(40))).j.ok === false, 'nor its ghosts');
  r = await B.a('sync', { epoch: 1, camp: { s1: 'x', '<b>': 3, s4: -1 }, best: { bad: { t: 1 } }, paints: [{}] }); ok(r.s === 200 && JSON.stringify(r.j.camp) === '{"s1":99}', 'nonsense is ignored');
  const salt2 = rnd(16), key2 = rnd(32); await A.a('password', { salt: salt2, key: key2 });
  ok((await B.a('me')).j.none && (await A.a('me')).j.name === n + 'x' && (await B.a('login', { name: n + 'x', key })).j.error === 'wrong' && (await B.a('login', { name: n + 'x', key: key2 })).s === 200, 'a changed password signs the others out');
  await B.a('logout', {}); ok((await B.a('me')).j.none && (await A.a('me')).j.name === n + 'x', 'logout is per device');
  let last; for (let i = 0; i < 11; i++) last = await C.a('login', { name: n + 'x', key: rnd(32) }); ok(last.s === 429, 'guessing is stopped');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();

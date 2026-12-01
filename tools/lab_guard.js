// The lab guard: proves the lab (src/gl_lab.js and every experiment, src/x_*.js) can't change the normal game.
//   node tools/lab_guard.js            -> checks; exits 1 on any difference (CI runs it on every pull request)
//   node tools/lab_guard.js --update   -> rewrites tools/lab_guard.json from the current code (Hanno's call only)
//
// It builds the game's physics twice: plain (a_core, a2_tune, d_car, d3_cars), and with the lab and every experiment
// loaded, each one switched on in its saved state, while the lab is locked (as for every player who hasn't pressed
// Ctrl+L). Then:
//   1. every game car (not the lab's own) drives the same scripted 14 s (throttle, a handbrake flick into a drift,
//      countersteer, braking, gear changes) on gravel, tarmac, snow and mud, stepped as the game loop steps it
//      (physicsStep: the lab's step hook, then Car.step with its env). Both builds must match to 9 decimals.
//   2. Both must match the fingerprint of main (tools/lab_guard.json), so a change to shared code that alters how
//      any car drives fails here, lab or not. If such a change is meant (Hanno's call), --update and commit the file:
//      the diff shows exactly which cars changed.
//   3. The game's car list, rivals, handling presets and Physics/Car settings defaults are the same in both builds and
//      match the fingerprint.
//   4. While the lab is locked, no experiment hook runs, whatever the tab says and whatever is switched on.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = path.join(__dirname, '..', 'src'), GOLD = path.join(__dirname, 'lab_guard.json');
const stub = () => new Proxy(function () { }, { get: (t, k) => k === 'prototype' ? {} : k === Symbol.toPrimitive ? () => 0 : stub(), construct: () => stub(), apply: () => stub() });
const CORE = ['a_core.js', 'a2_tune.js', 'd_car.js', 'd3_cars.js'];
const EXPS = fs.readdirSync(SRC).filter(f => /^x_.*\.js$/.test(f)).sort();

// one build in its own scope. The lab's files expect the page around them: a stand-in for what they touch
function build(withLab) {
  const files = CORE.concat(withLab ? ['gl_lab.js', ...EXPS] : []);
  const src = files.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const env = {
    THREE: stub(), AU: stub(), GFX: stub(), document: stub(), window: { addEventListener() { }, SFX: {} },
    $: () => null, showMsg() { }, setCar() { }, newStage() { }, renderTitle() { }, saveSel() { },
    G: { sel: { tab: 'campaign', cars: { rally: 'cuneo' }, stageId: 'x' }, state: 'run', carKey: 'cuneo', opts: {} },
    store: { get: (k, d) => d, set() { } },
  };
  const names = Object.keys(env);
  const tail = `TUNE.load({});
    return { Car, applyCarPhysics, SURF_IDX, CARS, CARS_BY_MODE, RIVAL_MODELS, HANDLING, TUNE_DEFS, TUNE,
      LAB: typeof LAB !== 'undefined' ? LAB : null };`;
  const api = new Function(...names, src + '\n' + tail)(...names.map(n => env[n]));
  api.env = env;
  if (api.LAB) env.store.get = (k, d) => k === 'qg:lab:on' ? Object.fromEntries(api.LAB.list.map(x => [x.id, true])) : d; // every experiment switched on
  return api;
}

// the scripted drive, stepped as physicsStep steps it
function trace(api, car, surface) {
  api.applyCarPhysics(car); const si = api.SURF_IDX.indexOf(surface), G = api.env.G; G.carKey = car;
  const st = { half: 1e6, surf: new Proxy({}, { get: () => si }), project: (x, z) => ({ i: 0, lat: 0, s: z }), heightAt: () => 0, terrainAt: () => 0, biome: { off: { name: 'off', mu: 0.78, B: 6.2, C: 1.35, roll: 150, loose: 1 } } };
  const W = { colliders: { query: () => [] }, knHash: { query: () => [] } }, EV = { shift() { }, land() { }, impact() { }, knock() { } };
  const c = new api.Car(); c.reset(0, 0, 0, 0); G.car = c; const out = [];
  for (let k = 0; k < 120 * 14; k++) {
    const t = k / 120, inp = { up: t < 6 || t > 7.5, down: t >= 6 && t <= 7.5, left: t > 2 && t < 3.2, right: t > 4 && t < 4.6, hb: t > 2.3 && t < 2.6 };
    G.labBoost = 0; G.labSurf = null; G.labLean = 0; if (api.LAB) api.LAB.run('step');
    c.step(1 / 120, inp, st, W, { weather: 'clear', frozen: false, autoBrake: false, vmax: 0, boost: G.labBoost, surf: G.labSurf, lean: G.labLean }, EV);
    if (k % 60 === 0) out.push([c.x, c.z, c.yaw, c.vx, c.vz, c.w, c.rpm, c.gear].map(v => (+v).toFixed(9)).join(','));
  }
  return out;
}
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const SURFS = ['gravel', 'tarmac', 'snow', 'mud'];

const plain = build(false), lab = build(true), fails = [];
const fail = (m) => fails.push(m);
const gameCars = plain.CARS_BY_MODE.rally.slice();

// 3. what the game is made of: the same in both builds
const roster = (api) => ({
  cars: api.CARS_BY_MODE.rally.filter(k => !api.CARS[k].lab),
  rivals: api.RIVAL_MODELS.slice(),
  stats: Object.fromEntries(gameCars.map(k => [k, hash([api.CARS[k].stats, api.CARS[k].phys, api.CARS[k].handling])])),
  handling: Object.fromEntries(Object.keys(plain.HANDLING).map(k => [k, hash(api.HANDLING[k])])),
  defaults: hash(api.TUNE_DEFS.filter(d => d.tab === 'physics' || d.tab === 'car').map(d => [d.id, d.def])),
});
const rp = roster(plain), rl = roster(lab);
for (const k of Object.keys(rp)) {
  const a = rp[k], b = rl[k]; if (JSON.stringify(a) === JSON.stringify(b)) continue;
  if (a && typeof a === 'object' && !Array.isArray(a)) fail(`with the lab loaded, the game's ${k} differ: ${Object.keys(a).filter(kk => a[kk] !== b[kk]).join(', ')}`);
  else fail(`with the lab loaded, the game's ${k} differ:\n    game ${JSON.stringify(a)}\n    lab  ${JSON.stringify(b)}`);
}

// 4. locked: no hook runs, even on the Lab tab and with everything switched on
let calls = 0;
if (lab.LAB) {
  for (const x of lab.LAB.list) for (const h of Object.keys(x.hooks || {})) { const f = x.hooks[h]; x.hooks[h] = (...a) => { calls++; return f(...a); }; }
  for (const tab of ['campaign', 'multi', 'daily', 'lab']) { lab.env.G.sel.tab = tab; for (const h of ['stage', 'step', 'frame', 'results', 'camera']) lab.LAB.run(h, 1 / 60); }
  lab.env.G.sel.tab = 'campaign';
  if (lab.LAB.url) fail('the lab starts unlocked (LAB.url): it must stay locked until Ctrl+L');
  if (calls) fail(`while the lab is locked, experiment hooks ran ${calls} times`);
  for (const x of lab.LAB.list) if (lab.LAB.on(x.id)) fail(`experiment ${x.id} reports on while the lab is locked`);
}

// 1. every game car drives the same with the lab loaded
const drives = {};
for (const car of gameCars) {
  const per = [];
  for (const s of SURFS) {
    const a = trace(plain, car, s), b = trace(lab, car, s);
    const i = a.findIndex((r, j) => r !== b[j]);
    if (i >= 0) fail(`${car} on ${s} drives differently with the lab loaded, from ${(i * 0.5).toFixed(1)} s:\n    game ${a[i]}\n    lab  ${b[i]}`);
    per.push(hash(a));
  }
  drives[car] = per.join(' ');
}

// 2. against main's fingerprint
const now = { cars: rp.cars, rivals: rp.rivals, stats: rp.stats, handling: rp.handling, defaults: rp.defaults, drives };
if (process.argv.includes('--update')) {
  fs.writeFileSync(GOLD, JSON.stringify(now, null, 2) + '\n');
  console.log('lab_guard: fingerprint written to tools/lab_guard.json (' + gameCars.length + ' cars). Commit it.');
} else {
  const gold = fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, 'utf8')) : null;
  if (!gold) fail('no tools/lab_guard.json: run node tools/lab_guard.js --update once');
  else for (const k of Object.keys(now)) {
    const a = gold[k], b = now[k];
    if (a && typeof a === 'object' && !Array.isArray(a)) { for (const kk of new Set([...Object.keys(a), ...Object.keys(b || {})])) if (JSON.stringify(a[kk]) !== JSON.stringify((b || {})[kk])) fail(`${k}.${kk} differs from main's fingerprint${k === 'drives' ? ' (this car drives differently)' : ''}`); }
    else if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${k} differs from main's fingerprint:\n    main ${JSON.stringify(a)}\n    now  ${JSON.stringify(b)}`);
  }
  if (fails.length && gold && fails.every(m => / main's fingerprint/.test(m))) fails.push('If that change to the game is meant (Hanno\'s call), run node tools/lab_guard.js --update and commit tools/lab_guard.json.');
}

console.log(`lab_guard: ${gameCars.length} game cars x ${SURFS.length} surfaces, lab with ${lab.LAB ? lab.LAB.list.length : 0} experiment(s) (${EXPS.join(', ') || 'none'}) loaded and switched on, locked`);
if (fails.length) { console.log('LAB GUARD FAILED\n  - ' + fails.join('\n  - ')); process.exitCode = 1; }
else console.log('LAB GUARD PASSED: the lab leaves the game exactly as it is');

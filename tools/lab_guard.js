// The lab guard: proves the lab (src/gl_lab.js and every experiment, src/x_*.js) can't change the normal game.
//   node tools/lab_guard.js            -> checks; exits 1 on any difference (CI runs it on every pull request)
//   node tools/lab_guard.js --update   -> approves the current physics source as a meant change (Hanno's call only)
//
// Three builds of the game's physics (a_core, a2_tune, d_car, d3_cars), all in this one process, so floating point is
// the same for all of them (a stored trace would differ between machines and Node versions):
//   main  main's own files, from git (the merge base with origin/main)
//   game  this branch's files
//   lab   this branch's files plus the lab and every experiment, each one switched on in its saved state, the lab
//         locked (as for every player who hasn't pressed Ctrl+L)
// Then:
//   1. every game car (not the lab's own) drives a scripted 14 s (throttle, a handbrake flick into a drift,
//      countersteer, braking, gear changes) on every surface (gravel, tarmac, snow, mud, ice, sand) in clear weather,
//      and on every one of them again in the rain (WET_MUL), stepped as the game loop steps it (physicsStep: the lab's
//      step hook, then Car.step with its env). lab must match game to 9 decimals: loading the lab changes nothing.
//   2. game must match main the same way, and the game's car list, rivals, handling presets and Physics/Car defaults
//      must too: a hook added to shared code that isn't inert when off fails here. A change to how the game drives
//      that is meant (Hanno's call) is approved with --update: tools/lab_guard.json keeps a hash of the physics
//      source it approves, so the approval covers exactly that code and nothing edited after it.
//   3. lab's car list, rivals, handling presets and defaults match game's.
//   4. While the lab is locked, no experiment hook runs, whatever the tab says and whatever is switched on.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), GOLD = path.join(__dirname, 'lab_guard.json');
const stub = () => new Proxy(function () { }, { get: (t, k) => k === 'prototype' ? {} : k === Symbol.toPrimitive ? () => 0 : stub(), construct: () => stub(), apply: () => stub() });
const CORE = ['a_core.js', 'a2_tune.js', 'd_car.js', 'd3_cars.js'];
const EXPS = fs.readdirSync(SRC).filter(f => /^x_.*\.js$/.test(f)).sort();
const hash = (x) => crypto.createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 16);
const git = (args) => cp.execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// main's files: the merge base with origin/main (on main itself, main's previous state is itself)
let base = null;
for (const ref of ['origin/main', 'main']) { try { base = git(['merge-base', 'HEAD', ref]); break; } catch (e) { } }
if (!base) { console.log('LAB GUARD FAILED\n  - no main to compare with (git merge-base HEAD origin/main failed; CI needs fetch-depth: 0)'); process.exit(1); }
const read = { main: (f) => git(['show', `${base}:src/${f}`]), here: (f) => fs.readFileSync(path.join(SRC, f), 'utf8') };
const sourceHash = hash(CORE.map(read.here).join('\n'));

// one build in its own scope. The lab's files expect the page around them: a stand-in for what they touch
function build(from, withLab) {
  const files = CORE.concat(withLab ? ['gl_lab.js', ...EXPS] : []);
  const src = files.map(f => `/* ${f} */\n` + from(f)).join('\n');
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
function trace(api, car, surface, weather) {
  api.applyCarPhysics(car); const si = api.SURF_IDX.indexOf(surface), G = api.env.G; G.carKey = car;
  if (si < 0) throw new Error(`lab_guard: no surface ${surface} in SURF_IDX`);
  const st = { half: 1e6, surf: new Proxy({}, { get: () => si }), project: (x, z) => ({ i: 0, lat: 0, s: z }), heightAt: () => 0, terrainAt: () => 0, biome: { off: { name: 'off', mu: 0.78, B: 6.2, C: 1.35, roll: 150, loose: 1 } } };
  const W = { colliders: { query: () => [] }, knHash: { query: () => [] } }, EV = { shift() { }, land() { }, impact() { }, knock() { } };
  const c = new api.Car(); c.reset(0, 0, 0, 0); G.car = c; const out = [];
  for (let k = 0; k < 120 * 14; k++) {
    const t = k / 120, inp = { up: t < 6 || t > 7.5, down: t >= 6 && t <= 7.5, left: t > 2 && t < 3.2, right: t > 4 && t < 4.6, hb: t > 2.3 && t < 2.6 };
    G.labBoost = 0; G.labSurf = null; G.labLean = 0; if (api.LAB) api.LAB.run('step');
    c.step(1 / 120, inp, st, W, { weather, frozen: false, autoBrake: false, vmax: 0, boost: G.labBoost, surf: G.labSurf, lean: G.labLean }, EV);
    if (k % 60 === 0) out.push([c.x, c.z, c.yaw, c.vx, c.vz, c.w, c.rpm, c.gear].map(v => (+v).toFixed(9)).join(','));
  }
  return out;
}
const SURFS = ['gravel', 'tarmac', 'snow', 'mud', 'ice', 'sand'];
const CASES = ['clear', 'rain'].flatMap(w => SURFS.map(s => [s, w])); // [surface, weather]
const caseName = (s, w) => w === 'clear' ? s : `${s} in the ${w}`;

const main = build(read.main, false), game = build(read.here, false), lab = build(read.here, true);
const fails = [], changed = []; // changed: game vs main (allowed only with an approval)
const gameCars = main.CARS_BY_MODE.rally.filter(k => game.CARS[k]); // main's cars that still exist (a new car is a change to the game)

// what the game is made of
const roster = (api) => ({
  cars: api.CARS_BY_MODE.rally.filter(k => !api.CARS[k].lab),
  rivals: api.RIVAL_MODELS.slice(),
  stats: Object.fromEntries(api.CARS_BY_MODE.rally.filter(k => !api.CARS[k].lab).map(k => [k, hash([api.CARS[k].stats, api.CARS[k].phys, api.CARS[k].handling])])),
  handling: Object.fromEntries(Object.keys(api.HANDLING).filter(k => k in game.HANDLING).map(k => [k, hash(api.HANDLING[k])])),
  defaults: hash(api.TUNE_DEFS.filter(d => d.tab === 'physics' || d.tab === 'car').map(d => [d.id, d.def])),
});
const diffRoster = (a, b, who, out) => {
  for (const k of Object.keys(a)) {
    const x = a[k], y = b[k]; if (JSON.stringify(x) === JSON.stringify(y)) continue;
    if (x && typeof x === 'object' && !Array.isArray(x)) out.push(`${who}: the game's ${k} differ: ${[...new Set([...Object.keys(x), ...Object.keys(y)])].filter(kk => x[kk] !== y[kk]).join(', ')}`);
    else out.push(`${who}: the game's ${k} differ:\n    ${JSON.stringify(x)}\n    ${JSON.stringify(y)}`);
  }
};
const rm = roster(main), rg = roster(game), rl = roster(lab);
diffRoster(rg, rl, 'with the lab loaded', fails);
diffRoster(rm, rg, 'against main', changed);

// locked: no hook runs, even on the Lab tab and with everything switched on
if (lab.LAB) {
  let calls = 0;
  for (const x of lab.LAB.list) for (const h of Object.keys(x.hooks || {})) { const f = x.hooks[h]; x.hooks[h] = (...a) => { calls++; return f(...a); }; }
  for (const tab of ['campaign', 'multi', 'daily', 'lab']) { lab.env.G.sel.tab = tab; for (const h of ['stage', 'step', 'frame', 'results', 'camera']) lab.LAB.run(h, 1 / 60); }
  lab.env.G.sel.tab = 'campaign';
  if (lab.LAB.url) fails.push('the lab starts unlocked (LAB.url): it must stay locked until Ctrl+L');
  if (calls) fails.push(`while the lab is locked, experiment hooks ran ${calls} times`);
  for (const x of lab.LAB.list) if (lab.LAB.on(x.id)) fails.push(`experiment ${x.id} reports on while the lab is locked`);
}

// every game car drives the same: with the lab loaded as without, and as on main
for (const car of gameCars) for (const [s, w] of CASES) {
  const m = trace(main, car, s, w), g = trace(game, car, s, w), l = trace(lab, car, s, w);
  const i = g.findIndex((r, j) => r !== l[j]);
  if (i >= 0) fails.push(`${car} on ${caseName(s, w)} drives differently with the lab loaded, from ${(i * 0.5).toFixed(1)} s:\n    game ${g[i]}\n    lab  ${l[i]}`);
  const k = m.findIndex((r, j) => r !== g[j]);
  if (k >= 0) changed.push(`${car} on ${caseName(s, w)} drives differently from main, from ${(k * 0.5).toFixed(1)} s`);
}

const gold = fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, 'utf8')) : {};
if (process.argv.includes('--update')) {
  fs.writeFileSync(GOLD, JSON.stringify({ approved: sourceHash, note: 'hash of src/' + CORE.join(', src/') + ' as approved by Hanno: a change to how the game drives (lab_guard --update)' }, null, 2) + '\n');
  console.log(`lab_guard: approved the current physics source (${sourceHash})${changed.length ? ', which changes the game:\n  - ' + changed.join('\n  - ') : ' (it drives as main does)'}\nCommit tools/lab_guard.json.`);
  process.exit(fails.length ? 1 : 0);
}
const approved = gold.approved === sourceHash;
if (changed.length && !approved) fails.push(...changed, 'If that change to the game is meant (Hanno\'s call), run node tools/lab_guard.js --update and commit tools/lab_guard.json.');

console.log(`lab_guard: against main at ${base.slice(0, 7)}; ${gameCars.length} game cars x ${SURFS.length} surfaces x clear and rain; lab with ${lab.LAB ? lab.LAB.list.length : 0} experiment(s) (${EXPS.join(', ') || 'none'}) loaded, switched on, locked`);
if (fails.length) { console.log('LAB GUARD FAILED\n  - ' + fails.join('\n  - ')); process.exitCode = 1; }
else console.log(changed.length ? `LAB GUARD PASSED: the lab leaves the game as it is; the game's own change from main is approved:\n  - ${changed.join('\n  - ')}` : 'LAB GUARD PASSED: the lab leaves the game exactly as it is, and it drives as main does');

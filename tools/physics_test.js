// Headless handling test: runs the real Car.step on a flat, endless, wide road.
// node tools/physics_test.js  -> turn-in / drift / straight-line numbers per surface
const fs = require('fs'), path = require('path');
const stub = () => new Proxy(function () { }, { get: (t, k) => k === 'prototype' ? {} : stub(), construct: () => stub(), apply: () => stub() });
global.THREE = stub();
const src = ['a_core.js', 'a2_tune.js', 'd_car.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
// tuning starts at its defaults (the shipped values); no browser storage here
const api = new Function(src + '\nTUNE.load({});\nreturn { Car, SURF, SURF_IDX, clamp, setHandling, HANDLING, TUNE };')();
const { Car, SURF_IDX, setHandling } = api;
setHandling(process.env.HANDLING || 'drift');

function fakeStage(surface) {
  const si = SURF_IDX.indexOf(surface);
  return {
    half: 1e6, surf: new Proxy([], { get: (t, k) => k === 'length' ? 1e9 : si }),
    project: (x, z) => ({ i: Math.max(0, Math.floor(z / 2)), lat: x, s: z }),
    heightAt: () => 0, terrainAt: () => 0, biome: { off: { name: 'off', mu: 0.7, B: 6, C: 1.4, roll: 300 } },
  };
}
const Q = { query: () => [] }, W = new Proxy({}, { get: (t, k) => k === 'knocks' || k === 'spect' ? [] : Q });
const EV = { shift() { }, land() { }, hit() { }, knock() { } };

// script(t, car) -> input
function run(surface, v0, T, script) {
  const st = fakeStage(surface), c = new Car(); c.reset(0, 0, 0, 0); c.vz = v0; c.gear = 4;
  const dt = 1 / 120, log = [];
  for (let k = 0; k * dt < T; k++) {
    const t = k * dt; c.step(dt, script(t, c), st, W, { weather: 'clear' }, EV);
    if (k % 12 === 0) log.push({ t, c });
    log.last = { t, x: c.x, z: c.z, yaw: c.yaw, vdir: Math.atan2(c.vx, c.vz), v: c.speed(), beta: c.beta };
    log.maxBeta = Math.max(log.maxBeta || 0, Math.abs(c.beta));
    log.minV = Math.min(log.minV || 1e9, c.speed());
  }
  return log;
}
const deg = (r) => (r * 180 / Math.PI).toFixed(0).padStart(4);
const mode = process.argv[2] || 'all';
console.log('surface  test                       vel turned  nose turned  max slip  speed kmh  lateral m');
for (const s of ['tarmac', 'gravel', 'snow', 'mud']) {
  // 1) fast turn-in: 100 km/h, full keyboard steer for 1.5 s, throttle held
  for (const [name, sc] of [
    ['turn-in, throttle', (t) => ({ up: true, left: t > 0.3 && t < 1.8 })],
    ['turn-in, lift', (t) => ({ up: t < 0.3, left: t > 0.3 && t < 1.8 })],
    ['turn-in, brake+steer', (t) => ({ down: t > 0.3 && t < 0.8, up: t > 0.8, left: t > 0.3 && t < 1.8 })],
    ['flick + handbrake', (t) => ({ up: t > 0.9, left: t > 0.3 && t < 1.8, hb: t > 0.45 && t < 0.8 })],
  ]) {
    const L = run(s, 27.8, 1.8, sc), e = L.last;
    console.log(`${s.padEnd(8)} ${name.padEnd(26)} ${deg(e.vdir)}°      ${deg(e.yaw)}°      ${deg(L.maxBeta)}°    ${(e.v * 3.6).toFixed(0).padStart(4)}       ${e.x.toFixed(1)}`);
  }
  // straight line, no input, 7 s
  const L = run(s, 27.8, 7, (t) => ({ up: true }));
  console.log(`${s.padEnd(8)} ${'straight 7 s'.padEnd(26)} ${deg(L.last.vdir)}°      ${deg(L.last.yaw)}°      ${deg(L.maxBeta)}°    ${(L.last.v * 3.6).toFixed(0).padStart(4)}       ${L.last.x.toFixed(1)}`);
}

// sustained drift: steer and throttle held for 5 s from 80 km/h, then let go and check it straightens
console.log('\nsurface  sustained drift 5 s: max slip, slip at 5 s, speed | 2 s after release: slip, yaw rate');
for (const s of ['tarmac', 'gravel', 'snow', 'mud']) {
  let at5 = null;
  const L = run(s, 22, 7, (t, c) => { if (t >= 5 && !at5) at5 = { b: c.beta, v: c.speed() }; return { up: true, left: t < 5, hb: t > 0.2 && t < 0.45 }; });
  const st = L[L.length - 1].c;
  console.log(`${s.padEnd(8)} ${deg(L.maxBeta)}°  ${deg(at5.b)}°  ${(at5.v * 3.6).toFixed(0)} km/h  |  ${deg(L.last.beta)}°  ${(st.w * 180 / Math.PI).toFixed(1)}°/s`);
}

// handbrake-entry drift: 75 km/h, steer left, tap handbrake 0.25 s, then hold steer + throttle for 2.5 s, then straighten
console.log('\nsurface  hb-tap drift: slip at 0.6s / 1.5s / 2.5s, path turned, speed at 2.5s | after straightening: slip, yaw rate, in drift?');
for (const s of ['tarmac', 'gravel', 'snow', 'mud']) {
  const snap = {};
  const L = run(s, 21, 4.2, (t, c) => { for (const k of [0.6, 1.5, 2.5]) if (t >= k && !snap[k]) snap[k] = { b: c.beta, vd: Math.atan2(c.vx, c.vz), v: c.speed() }; return { up: t > 0.35, left: t < 2.6, hb: t > 0.1 && t < 0.35 }; });
  const c = L[L.length - 1].c;
  console.log(`${s.padEnd(8)} ${deg(snap[0.6].b)}° ${deg(snap[1.5].b)}° ${deg(snap[2.5].b)}°   ${deg(snap[2.5].vd)}°   ${(snap[2.5].v * 3.6).toFixed(0)} km/h  |  ${deg(L.last.beta)}°  ${(c.w * 57.3).toFixed(1)}°/s  ${c.drift ? 'yes' : 'no'}`);
}
// steering into vs out of the drift changes the line
console.log('\ngravel drift line, 2 s after a hb tap: steer amount -> path turned, slip');
for (const sa of [1, 0.5, 0.15, -0.5]) {
  const L = run('gravel', 21, 2.3, (t) => ({ up: t > 0.35, steerAbs: t < 0.35 ? 1 : sa, hb: t > 0.1 && t < 0.35 }));
  console.log(`  steer ${String(sa).padStart(5)}  ->  ${deg(L.last.vdir)}°  slip ${deg(L.last.beta)}°  ${(L.last.v * 3.6).toFixed(0)} km/h`);
}

// breaking out: drift established (hb tap, full steer for 1.2 s), then the driver tries to straighten
console.log('\nbreaking out of a gravel drift: time until slip < 5 deg (and whether it re-entered)');
for (const [name, after] of [['centre the wheel, throttle on', () => ({ up: true })], ['centre the wheel, lift', () => ({})],
  ['light countersteer (0.25)', () => ({ up: true, steerAbs: -0.25 })], ['countersteer (0.5)', () => ({ up: true, steerAbs: -0.5 })],
  ['ease off to 0.3, same side', () => ({ up: true, steerAbs: 0.3 })]]) {
  let tStraight = null, reentered = false, wasOut = false, over = 0;
  run('gravel', 21, 4.5, (t, c) => {
    if (t < 1.3) return { up: t > 0.35, steerAbs: 1, hb: t > 0.1 && t < 0.35 };
    if (!c.drift) wasOut = true; else if (wasOut) reentered = true;
    over = Math.min(over, c.beta);
    if (tStraight == null && Math.abs(c.beta) < 0.087) tStraight = t - 1.3;
    return after();
  });
  console.log(`  ${name.padEnd(32)} ${tStraight == null ? 'never' : tStraight.toFixed(2) + ' s'}   overshoot ${deg(-over)}°${reentered ? '  (re-entered drift)' : ''}`);
}

// held angle versus speed: hb-tap drift with half steering, angle sampled once settled
console.log('\nheld gravel drift angle vs speed (half steering, throttle on)');
for (const kmh of [45, 70, 95, 120]) {
  let snap = null;
  run('gravel', kmh / 3.6, 1.5, (t, c) => { if (t > 1.0 && !snap) snap = { b: c.beta, v: c.speed() }; return { up: t > 0.35, steerAbs: t < 0.35 ? 1 : 0.5, hb: t > 0.1 && t < 0.35 }; });
  console.log(`  entry ${String(kmh).padStart(3)} km/h -> at ${(snap.v * 3.6).toFixed(0).padStart(3)} km/h holding ${deg(snap.b)}°`);
}

// free-angle drift: the angle should follow the steering linearly and stay put when the wheel is let go
console.log('\nfree-angle drift on gravel (hb tap at 75 km/h), slip angle over time');
for (const [name, sc] of [
  ['tap, then hands off', (t) => ({})],
  ['tap, steer in 0.6 s, let go', (t) => ({ steerAbs: t < 1.0 ? 1 : 0 })],
  ['tap, steer in 1.2 s, let go', (t) => ({ steerAbs: t < 1.6 ? 1 : 0 })],
  ['tap, half steer in 1.2 s, let go', (t) => ({ steerAbs: t < 1.6 ? 0.5 : 0 })],
  ['tap, steer in 1 s, countersteer', (t) => ({ steerAbs: t < 1.4 ? 1 : -1 })],
]) {
  const row = []; let exitT = null;
  run('gravel', 21, 3.4, (t, c) => {
    for (const k of [0.4, 0.8, 1.2, 1.6, 2.2, 3.0]) if (Math.abs(t - k) < 0.004) row.push(deg(c.beta) + '°' + (k === 3.0 ? ` (${(c.speed() * 3.6).toFixed(0)} km/h)` : ''));
    if (exitT == null && t > 0.5 && !c.drift) exitT = t;
    if (t < 0.4) return { up: t > 0.35, steerAbs: 1, hb: t > 0.1 && t < 0.35 };
    return Object.assign({ up: true }, sc(t));
  });
  console.log(`  ${name.padEnd(34)} t=0.4..3.0s: ${row.join(' ')}${exitT ? '   drift ends ' + exitT.toFixed(2) + ' s' : ''}`);
}

// powering out: drift set up with full steer for 0.6 s, then wheel released and throttle held
console.log('\npowering out of a gravel drift (wheel let go, throttle held): slip at +0.25/+0.5/+1.0 s, time to < 5 deg, metres off the line');
for (const thrOn of [true, false]) {
  let tStr = null, snaps = [], x0 = null;
  run('gravel', 21, 3.5, (t, c) => {
    if (t < 1.0) return { up: t > 0.35, steerAbs: 1, hb: t > 0.1 && t < 0.35 };
    for (const k of [1.25, 1.5, 2.0]) if (Math.abs(t - k) < 0.004) snaps.push(deg(c.beta) + '°');
    if (tStr == null && Math.abs(c.beta) < 0.087) tStr = t - 1.0;
    return { up: thrOn };
  });
  console.log(`  ${thrOn ? 'throttle held ' : 'coasting      '} ${snaps.join(' ')}   ${tStr == null ? 'holds the angle' : tStr.toFixed(2) + ' s'}`);
}

// countersteering out of a gravel drift: build ~35 deg or ~50 deg, then full countersteer on the throttle
console.log('\ncountersteer out of a gravel drift (keyboard, throttle on): time to < 5 deg, overshoot, speed');
for (const [label, buildT] of [['from ~35 deg', 0.75], ['from ~50 deg', 1.3]]) {
  let t0 = null, tStr = null, over = 0, v = 0;
  run('gravel', 21, buildT + 2.5, (t, c) => {
    if (t < buildT) return { up: t > 0.35, left: true, hb: t > 0.1 && t < 0.35 };
    if (t0 == null) t0 = t;
    if (tStr == null && Math.abs(c.beta) < 0.087) { tStr = t - t0; v = c.speed(); }
    if (tStr != null) over = Math.min(over, c.beta);
    return { up: true, right: tStr == null };
  });
  console.log(`  ${label}: ${tStr == null ? 'never' : tStr.toFixed(2) + ' s'}   overshoot ${deg(-over)}°   ${(v * 3.6).toFixed(0)} km/h`);
}

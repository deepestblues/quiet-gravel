// Headless tests for the trail-mode truck: node tools/truck_test.js
const fs = require('fs'), path = require('path');
const src = ['a_core.js', 't_truck.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
const stub = () => new Proxy(function () { }, { get: (t, k) => k === 'prototype' ? {} : stub(), construct: () => stub(), apply: () => stub() });
global.THREE = stub();
const { Truck, clamp } = new Function(src + "\nreturn { Truck, clamp };")();
const GROUND = { mu: 0.95, rr: 0.02, sink: 0 }, MUD = { mu: 0.5, rr: 0.1, sink: 0.2 }, DEEP = { mu: 0.36, rr: 0.18, sink: 0.5 };
// world from a height function
function world(hf, opts = {}) {
  const e = 0.25;
  return {
    h: hf, n: (x, z) => { const gx = (hf(x + e, z) - hf(x - e, z)) / (2 * e), gz = (hf(x, z + e) - hf(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; },
    surf: opts.surf || (() => GROUND), water: opts.water || (() => null), trees: () => [],
  };
}
function run(W, T, inp, setup) {
  const t = new Truck(); t.reset([0, W.h(0, 0) + 1.3, 0], 0); if (setup) setup(t);
  const dt = 1 / 120, log = { maxRoll: 0, maxPitch: 0 };
  for (let k = 0; k * dt < T; k++) { t.step(dt, typeof inp === 'function' ? inp(k * dt, t) : inp, W); const tl = t.tilt(); log.maxRoll = Math.max(log.maxRoll, Math.abs(tl.roll)); log.maxPitch = Math.max(log.maxPitch, Math.abs(tl.pitch)); if (!isFinite(t.pos[1])) { log.blewUp = true; break; } }
  log.t = t; return log;
}
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
const flat = world(() => 0);
// 1 settle
{ const L = run(flat, 3, {}); const t = L.t; console.log(`settle: height ${f2(t.pos[1])} m, drift ${f2(Math.hypot(t.pos[0], t.pos[2]))} m, compression ${t.wheels.map(w => f2(w.c)).join('/')}`); }
// 2 top speed
{ const L = run(flat, 8, { up: true }); console.log(`top speed: ${f1(L.t.speed() * 3.6)} km/h after 8 s, went ${f1(L.t.pos[2])} m`); }
// 3 slopes: how steep a hill can it climb from a standstill
for (const deg of [20, 30, 38, 45]) {
  const g = Math.tan(deg / 57.3), W = world((x, z) => Math.max(0, z - 6) * g);
  const L = run(W, 10, { up: true }); console.log(`climb ${deg} deg: reached z ${f1(L.t.pos[2])} m (slope starts at 6 m), speed ${f1(L.t.speed() * 3.6)} km/h, wheelspin ${f2(L.t.slipAvg)} m/s`);
}
// 4 ledges: a step across the path
for (const hgt of [0.3, 0.5, 0.75]) {
  const W = world((x, z) => z > 8 ? hgt : 0);
  const L = run(W, 8, { up: true }); console.log(`ledge ${hgt} m: reached z ${f1(L.t.pos[2])} m (ledge at 8 m), on top: ${L.t.pos[2] > 10 ? 'yes' : 'no'}`);
}
// 5 side slopes: driving across a slope (left side downhill)
for (const deg of [25, 33, 38, 42, 48]) {
  // the side slope builds up over 25 m, so the truck drives onto it the way it would in the game
  const g = Math.tan(deg / 57.3), W = world((x, z) => x * g * clamp(z / 25, 0, 1));
  const L = run(W, 9, (tt) => ({ up: true, thrAbs: 0.5 })); const tl = L.t.tilt(); console.log(`side slope ${deg} deg: roll now ${f1(tl.roll)} deg, max ${f1(L.maxRoll)}, ${L.t.up()[1] < 0.3 ? 'ROLLED OVER' : 'upright'}`);
}
// 6 hill hold
{ const g = Math.tan(25 / 57.3), W = world((x, z) => z * g); const L = run(W, 4, {}); console.log(`hill hold 25 deg, no input: slid ${f2(Math.abs(L.t.pos[2]))} m in 4 s`); }
// 7 mud: a mud patch from 6 m to 40 m, then the same in deep mud
for (const [name, S] of [['mud', MUD], ['deep mud', DEEP]]) { const W = world(() => 0, { surf: (x, z) => z > 6 && z < 40 ? S : GROUND });
  let inMud = null; const L = run(W, 12, (tt, t) => { if (t.pos[2] > 20 && t.pos[2] < 22 && !inMud) inMud = { v: t.speed(), slip: t.slipAvg, sink: t.wheels[0].sink }; return { up: true }; }); const t = L.t;
  console.log(`${name}: after 12 s at z ${f1(t.pos[2])} m; in the mud ${inMud ? f1(inMud.v * 3.6) + ' km/h, wheelspin ' + f2(inMud.slip) + ' m/s, sunk ' + f2(inMud.sink) + ' m' : 'never got to 20 m'}; now wheelspin ${f2(t.slipAvg)} m/s, sunk ${f2(t.wheels[0].sink)} m`); }
// 8 winch: stuck nose-against a 1 m ledge, winch to an anchor on top
{ const W = world((x, z) => z > 6 ? 1.0 : 0); const L = run(W, 8, (tt, t) => { if (tt > 1 && !t.winch) t.winch = { at: [0, 1.5, 22], F: 18000 }; return { up: true }; });
  console.log(`winch over a 1 m ledge: reached z ${f1(L.t.pos[2])} m, on top: ${L.t.pos[1] > 1.6 ? 'yes' : 'no'}`); }

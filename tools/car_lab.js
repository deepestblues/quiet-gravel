// Headless car bench: the real Car.step on an endless flat surface, once per car.
// node tools/car_lab.js            -> table of 0-100, top speed, 100-0 braking and cornering grip per car
// node tools/car_lab.js --json     -> the same as JSON (the car-select screen measures the same way in the page)
// node tools/car_lab.js cuneo      -> only the cars named (CI measures only the Cuneo)
const fs = require('fs'), path = require('path');
const stub = () => new Proxy(function () { }, { get: (t, k) => k === 'prototype' ? {} : stub(), construct: () => stub(), apply: () => stub() });
global.THREE = stub();
const src = ['a_core.js', 'a2_tune.js', 'd_car.js', 'd3_cars.js', 'g3_carlab.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
const api = new Function(src + '\nTUNE.load({});\nreturn { CARS, CARS_BY_MODE, measureCar };')();
const out = {};
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
for (const k of only.length ? only : api.CARS_BY_MODE.rally) { if (!api.CARS[k]) { console.error('no car ' + k); process.exit(1); } out[k] = api.measureCar(k); }
if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log('car        hp    kg   0-100 s  top km/h  100-0 m gravel  100-0 m tarmac  grip g gravel  grip g tarmac  turn-in deg');
for (const k in out) {
  const m = out[k], S = api.CARS[k].stats;
  console.log(`${k.padEnd(9)} ${String(Math.round(S.hp)).padStart(4)} ${String(S.mass).padStart(5)}   ${m.acc.toFixed(2).padStart(5)}    ${m.top.toFixed(0).padStart(5)}      ${m.brakeG.toFixed(1).padStart(5)}          ${m.brakeT.toFixed(1).padStart(5)}          ${m.latG.toFixed(2).padStart(5)}         ${m.latT.toFixed(2).padStart(5)}        ${m.turnIn.toFixed(1).padStart(5)}`);
}

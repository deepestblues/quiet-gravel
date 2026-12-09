/* ============================================================
   Car bench: measures a car with the real physics on an endless flat surface (no world needed).
   Used by the car-select screen (stat bars from measured numbers) and by tools/car_lab.js.
   Measures with the current Physics / Car settings, so the bars follow the sliders.
   ============================================================ */
function labStage(surface) {
  const si = SURF_IDX.indexOf(surface);
  return {
    half: 1e6, surf: { length: 1e9, [Symbol.iterator]: null }, gaps: [],
    project: (x, z) => ({ i: 0, lat: 0, s: z, dist: 0, y: 0, t: 0, heading: 0 }),
    heightAt: () => 0, terrainAt: () => 0, biome: { off: { name: 'off', mu: 0.78, B: 6.2, C: 1.35, roll: 150, loose: 1 } },
    _si: si,
  };
}
const LAB_W = { colliders: { query: () => [] }, knHash: { query: () => [] } };
const LAB_EV = { shift() { }, land() { }, impact() { }, knock() { } };
function measureCar(key) {
  const keep = Object.assign({}, CARP), keepH = HCFG;
  applyCarPhysics(key);
  const dt = DT, car = new Car();
  const stage = (surface) => { const st = labStage(surface); st.surf = new Proxy({}, { get: () => st._si }); return st; };
  const env = { weather: 'clear' };
  const fresh = (v0) => { car.reset(0, 0, 0, 0); car.vz = v0; car.gear = v0 > 20 ? 4 : 1; return car; };
  // 0-100 km/h and top speed, tarmac
  let st = stage('tarmac'); fresh(0);
  let acc = null, top = 0;
  for (let t = 0; t < 70; t += dt) { car.step(dt, { up: true }, st, LAB_W, env, LAB_EV); const v = car.speed(); if (acc == null && v >= 100 / 3.6) acc = t; top = Math.max(top, v); }
  // 100-0 braking distance on gravel and on tarmac
  const brake = (surface) => { const s = stage(surface); fresh(100 / 3.6); let z0 = car.z; for (let t = 0; t < 12 && car.speed() > 0.3; t += dt) car.step(dt, { down: true, brkAbs: 1 }, s, LAB_W, env, LAB_EV); return car.z - z0; };
  const brakeG = brake('gravel'), brakeT = brake('tarmac');
  // cornering grip: hold a 45 m circle while the speed creeps up; the grip is v^2/R where it can no longer hold the line
  const skid = (surface) => {
    const s = stage(surface), R = 45; fresh(8); car.gear = 2; car.z = 0; car.x = 0;
    let vT = 8, best = 0, lost = 0;
    for (let t = 0; t < 140; t += dt) {
      const dx = car.x - R, dz = car.z, err = Math.hypot(dx, dz) - R, v = car.speed();
      // pure pursuit: aim at a point on the circle a little ahead, steer toward it from the direction of travel
      const th = Math.atan2(dz, dx) + (6 + v * 0.45) / R, tx = R + Math.cos(th) * R, tz = Math.sin(th) * R;
      const hd = v > 1 ? Math.atan2(car.vx, car.vz) : car.yaw, al = wrapA(Math.atan2(tx - car.x, tz - car.z) - hd);
      vT += dt * 0.2;
      car.step(dt, { steerAbs: clamp(al * 2.2, -1, 1), up: v < vT, thrAbs: clamp((vT - v) * 0.6, 0, 1), down: v > vT + 1.5, brkAbs: 0.3 }, s, LAB_W, env, LAB_EV);
      if (t > 5) { if (Math.abs(err) < 3) { best = Math.max(best, v); lost = Math.max(0, lost - dt * 0.5); } else lost += dt; }
      if (lost > 1.5 || car.tumble) break;
    }
    return best * best / R / GRAV;
  };
  // without a handling preset's slide assist (the Mesa's soft: it starts a drift at 0.14 rad of slip with the wheel
  // turned, so on gravel the circle became a drift long before the tyres' limit and read 1.1 g, a third under its grip)
  const keepA = HCFG; if (HCFG.assist) HCFG = Object.assign({}, HCFG, { assist: null });
  const latG = skid('gravel'), latT = skid('tarmac');
  HCFG = keepA;
  // turn-in: from 80 km/h on gravel, full keyboard steer for 0.6 s; how far the car has turned (deg) says how agile it is
  const turn = () => { const s = stage('gravel'); fresh(80 / 3.6); car.gear = 3; for (let t = 0; t < 0.6; t += dt) car.step(dt, { up: true, left: true }, s, LAB_W, env, LAB_EV); return Math.atan2(car.vx, car.vz) * 180 / Math.PI; };
  const turnIn = turn();
  for (const k in CARP) if (!(k in keep)) delete CARP[k]; // what only another car has (a car's own traction control)
  Object.assign(CARP, keep); HCFG = keepH;
  return { acc: acc == null ? 99 : acc, top: top * 3.6, brakeG, brakeT, latG, latT, turnIn };
}

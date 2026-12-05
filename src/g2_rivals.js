/* ============================================================
   Rivals: five computer-driven cars on a 2-wide grid, you at the back.
   Same physics as you, full contact with you, each other and the scenery.
   They hold their grid lane off the line, steer round a car close ahead,
   pause during your crash replay, and are ranked by progress and finishing time.
   ============================================================ */
const RIVAL_LOOKS = [
  { name: 'Ochre', body: '#c08a3e', stripe: '#efe6d2', skill: 1.04 },
  { name: 'Slate', body: '#5d6670', stripe: '#e8c25a', skill: 1.0 },
  { name: 'Plum', body: '#7c4a6e', stripe: '#efe6d2', skill: 0.98 },
  { name: 'Moss', body: '#4e6a45', stripe: '#ece2c9', skill: 0.96 },
  { name: 'Navy', body: '#2f4a5c', stripe: '#d9c9a8', skill: 0.95 },
  { name: 'Rust', body: '#a8493c', stripe: '#efe6d2', skill: 0.97 },
  { name: 'Sand', body: '#d8cdb4', stripe: '#3d4b3b', skill: 0.93 },
];
const RIVAL_EV = { shift() { }, land() { }, impact() { }, knock() { } };
const RIV = { list: [] };
const RIVAL_TUNE = { top: 28, bend: 32, off: 16, straight: 0.008, loop: 6 /* sideways m/s² they take a looping corner at */ }; // off = metres past the road edge before a marshal puts them back // straight-line target speed (m/s) and how much a bend ahead slows them
// the first sample of a gap's straight run-up: past the last bend sharper than RIVAL_TUNE.straight (1/m) in the 140 m before the lip
function lipRun(st, g) { if (g.rivalRun == null) { g.rivalRun = Math.max(0, g.a - 70); for (let q = g.a - 1; q >= g.rivalRun; q--) if (Math.abs(st.K[q]) > RIVAL_TUNE.straight) { g.rivalRun = q + 1; break; } } return g.rivalRun; }
const GRID_GAP = 3, GRID_LAT = 1.35; // rows 6 m apart (in 2 m samples), cars 2.7 m apart side by side

function rivalsClear() {
  for (const r of RIV.list) {
    GFX.scene.remove(r.cm.root);
    r.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
  }
  RIV.list = [];
}
function rivalsBuild() {
  rivalsClear();
  if (G.opts.race !== 'rivals' || !G.st || G.st.loop) return; // rivals race point to point only
  const mine = CARS[G.carKey].colors.body.toLowerCase(), models = RIVAL_MODELS;
  const looks = RIVAL_LOOKS.filter(l => l.body.toLowerCase() !== mine).slice(0, heliStartOf(G.st) ? 4 : 5); // a helicopter start has five places
  looks.forEach((L, k) => {
    const cm = buildCarFor(models[k % models.length], { body: L.body, stripe: L.stripe });
    GFX.scene.add(cm.root);
    RIV.list.push({ look: L, cm, car: new Car(), k, ph: Math.random() * 10, avoid: 0 });
  });
  rivalsReset();
}
// grid: rows of two, you on the left of the back row. Slot 0 is front-left.
const GRID_SLOTS = [[2, 1], [2, -1], [1, 1], [1, -1], [0, -1]]; // [row from the back, side (+1 left)]; you take [0, +1]
function gridSlot(n) { const [row, side] = GRID_SLOTS[n % GRID_SLOTS.length]; return { idx: gridBackIdx() + row * GRID_GAP, side }; }
function gridBackIdx() { return clamp(G.st.startIdx - 2 * GRID_GAP, 2, G.st.N - 3); } // front row sits on the start line
function placePlayerOnGrid() {
  const st = G.st, c = G.car, idx = gridBackIdx(), [x, z] = st.posAt(idx, 1, GRID_LAT);
  c.x = x; c.z = z; c.y = st.heightAt(x, z, idx); c.lastGy = c.y; G.prev = { x: c.x, y: c.y, z: c.z, yaw: c.yaw };
  G.camT.set(c.x, c.y, c.z);
}
function rivalsReset() {
  const st = G.st;
  RIV.list.forEach((r, k) => {
    const s = gridSlot(k), idx = clamp(s.idx, 2, st.N - 3), [x, z] = st.posAt(idx, s.side, GRID_LAT), c = r.car;
    c.reset(x, st.heightAt(x, z, idx), z, st.H[idx]); c.hint = idx; c.lastGy = c.y;
    if (heliStartOf(st)) heliHang(c, st, HELI_ORDER[k + 1]);
    Object.assign(r, { fly: null, flown: false, side: s.side, prog: heliStartOf(st) ? c.hint : idx, finished: false, time: null, stuck: 0, avoid: 0, prev: { x: c.x, y: c.y, z: c.z, yaw: c.yaw } });
    r.cm.root.visible = true;
  });
}
function rivalPlace(r, idx) {
  const st = G.st, c = r.car; idx = clamp(gapSafeIdx(st, Math.round(idx)), 2, st.N - 3);
  // put it back on the road, beside anyone already there
  let side = 0; for (const o of allCars()) if (o !== c && Math.hypot(o.x - st.X[idx], o.z - st.Z[idx]) < 4) side = side ? -side : 1;
  const [x, z] = st.posAt(idx, side || 1, side ? GRID_LAT : 0);
  c.reset(x, st.heightAt(x, z, idx), z, st.H[idx]); c.hint = idx; c.lastGy = c.y;
  r.prev = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; r.stuck = 0;
}
function allCars() { return [G.car].concat(RIV.list.map(r => r.car)); }

// one fixed physics step for every rival: pure pursuit on a lane, speed from the bend ahead and the car in front
function rivalsStep() {
  if (!RIV.list.length) return;
  const st = G.st, cars = allCars();
  for (const r of RIV.list) {
    const c = r.car; r.prev.x = c.x; r.prev.y = c.y; r.prev.z = c.z; r.prev.yaw = c.yaw;
    if (r.fly) { if (!flightCarry(c, r.fly)) { r.prog = c.hint; r.fly = null; } continue; } // carried by helicopter (c4_alpine)
    if (st.flyIdx >= 0 && !r.flown && (r.fly = flightCheck(c))) { r.flown = true; continue; }
    const i = c.prog ? c.prog.i : r.prog, sp = c.speed();
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx;
    // traffic: the nearest car ahead in my path
    let block = null, bAlong = 99, bRight = 0;
    for (const o of cars) {
      if (o === c || o.tumble) continue;
      const dx = o.x - c.x, dz = o.z - c.z, along = dx * fx + dz * fz, right = dx * rx + dz * rz;
      if (along > 0.5 && along < 14 && Math.abs(right) < 2.4 && along < bAlong) { block = o; bAlong = along; bRight = right; }
    }
    // lane: hold the grid side for the first stretch, then use the road; move over to pass a car ahead
    const fromStart = (r.prog - st.startIdx) * DS, gridLane = r.side * GRID_LAT * clamp(1 - fromStart / 70, 0, 1);
    const wantAvoid = block ? (bRight > 0 ? 1 : -1) * 2.0 * clamp(1.4 - bAlong / 14, 0, 1) : 0; // posAt lateral is to the left
    r.avoid = damp(r.avoid, wantAvoid, 3, DT);
    const lane = clamp(gridLane + r.avoid, -(st.half - 1.1), st.half - 1.1);
    const [tx, tz] = st.posAt(i + (5 + sp * 0.45) / DS, lane >= 0 ? 1 : -1, Math.abs(lane));
    const dx = tx - c.x, dz = tz - c.z, fw = dx * fx + dz * fz, rt = dx * rx + dz * rz;
    const a = st.posAt(i, 0, 0), b = st.posAt(i + 20 / DS, 0, 0), e = st.posAt(i + 45 / DS, 0, 0);
    const dh = Math.abs(wrapA(Math.atan2(e[0] - b[0], e[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1])));
    let vmax = Math.max(9, (st.P.rivalTop || RIVAL_TUNE.top) - dh * RIVAL_TUNE.bend) * r.look.skill * (1 + 0.05 * Math.sin(i * 0.071 + r.ph)) * (c.surface === 'snow' ? 0.92 : 1);
    // round a loop the bend ahead says nothing (it looks past the end of it): hold what its radius takes until the exit
    for (const lp of st.loops) if (i >= lp.t0 - 4 && i < lp.t1 - 1) vmax = Math.min(vmax, Math.sqrt(RIVAL_TUNE.loop * lp.r) * r.look.skill);
    // flat out at a canyon; a stage with bends in its run-ups (P.rivalLipStraight) waits until no bend is left before the lip
    if (st.gaps.some(g => !g.fly && i > g.a - 70 && i <= g.a && (!st.P.rivalLipStraight || i >= lipRun(st, g)))) vmax = Math.max(vmax, 36);
    if (block && bAlong < 7 && Math.abs(bRight) < 1.8) vmax = Math.min(vmax, block.speed() + (bAlong - 3) * 0.8); // don't drive into the car in front
    const inp = r.finished ? {} : { steerAbs: clamp(Math.atan2(-rt, fw) * 2.2, -1, 1), up: sp < vmax, thrAbs: 1, down: sp > vmax + 1.5, brkAbs: 1 };
    if (st.thinIce) st.thinIce.solid = true; // the thin ice breaks behind your own car only: rivals ride it whole (c1_ice)
    c.step(DT, inp, st, G.W, { weather: G.opts.weather, autoBrake: r.finished, vmax: skiGate(c, st) }, RIVAL_EV);
    if (st.thinIce) st.thinIce.solid = false;
    skiTilt(c, st); // a ski jump's flight: nose down to the landing (c4_alpine)
    if (c.prog) r.prog = Math.max(r.prog, c.prog.i);
    if (!r.finished && r.prog >= st.finishIdx) { r.finished = true; r.time = G.runTime; }
    // recover like a marshal would: back to the road where it left it
    r.stuck = !r.finished && sp < 1 ? r.stuck + DT : 0;
    if (!r.finished && c.prog && inGap(st, c.prog.i) && c.y < c.prog.y - 3.5) { rivalPlace(r, c.prog.i); continue; }
    if (!r.finished && ((c.prog && Math.abs(c.prog.lat) > Math.max(st.half, st.edge ? st.edge(c.prog.i) : 0) + RIVAL_TUNE.off) || r.stuck > 2.5)) { r.why = (r.why || '') + (r.stuck > 2.5 ? 's' : 'o'); rivalPlace(r, r.prog); r.resets = (r.resets || 0) + 1; }
  }
}

/* ---------- car-to-car contact: three circles per car, impulses with spin ---------- */
const CC_OFF = [1.35, 0, -1.35], CC_R = 0.95, CC_E = 0.2;
function carsCollide() {
  const cars = allCars();
  let worst = 0;
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    const A = cars[a], B = cars[b];
    if (A.tumble || B.tumble) continue;
    if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 25 || Math.abs(A.y - B.y) > 1.3) continue;
    const sa = Math.sin(A.yaw), ca = Math.cos(A.yaw), sb = Math.sin(B.yaw), cb = Math.cos(B.yaw);
    for (const oa of CC_OFF) for (const ob of CC_OFF) {
      const ax = A.x + sa * oa, az = A.z + ca * oa, bx = B.x + sb * ob, bz = B.z + cb * ob;
      let dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz); const pen = 2 * CC_R - d; if (pen <= 0) continue;
      if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
      const nx = dx / d, nz = dz / d; // from B towards A
      A.x += nx * pen * 0.5; A.z += nz * pen * 0.5; B.x -= nx * pen * 0.5; B.z -= nz * pen * 0.5;
      const px = (ax + bx) / 2, pz = (az + bz) / 2, rxa = px - A.x, rza = pz - A.z, rxb = px - B.x, rzb = pz - B.z;
      const vax = A.vx + A.w * rza, vaz = A.vz - A.w * rxa, vbx = B.vx + B.w * rzb, vbz = B.vz - B.w * rxb;
      const vn = (vax - vbx) * nx + (vaz - vbz) * nz;
      if (vn >= 0) continue;
      const ka = rza * nx - rxa * nz, kb = rzb * nx - rxb * nz;
      const j = -(1 + CC_E) * vn / (2 / CARP.m + ka * ka / CARP.I + kb * kb / CARP.I);
      A.vx += j * nx / CARP.m; A.vz += j * nz / CARP.m; A.w += j * ka / CARP.I;
      B.vx -= j * nx / CARP.m; B.vz -= j * nz / CARP.m; B.w -= j * kb / CARP.I;
      // a little scrub along the contact
      const tx = -nz, tz = nx, vt = (vax - vbx) * tx + (vaz - vbz) * tz, f = vt * 0.08;
      A.vx -= tx * f; A.vz -= tz * f; B.vx += tx * f; B.vz += tz * f;
      if (A === G.car || B === G.car) worst = Math.max(worst, -vn);
    }
  }
  if (worst > 0.8) EV.impact(worst, 'car');
}

function rivalsPose(alpha) {
  const hide = G.state === 'replay';
  for (const r of RIV.list) {
    r.cm.root.visible = !hide; if (hide) continue;
    const c = r.car, p = r.prev, cm = r.cm;
    cm.root.position.set(lerp(p.x, c.x, alpha), lerp(p.y, c.y, alpha), lerp(p.z, c.z, alpha));
    _e.set(c.gPitch + c.visPitch, p.yaw + wrapA(c.yaw - p.yaw) * alpha, c.gRoll + c.visRoll, 'YXZ'); cm.root.rotation.copy(_e);
    cm.body.position.y = c.susp * 0.6;
    cm.pivots.forEach(pv => { pv.rotation.y = c.delta || 0; });
    cm.wheels.forEach(w => { w.rotation.x = c.wheelAng; });
    cm.mHead.emissiveIntensity = GFX.nightF * 1.4; cm.mTail.emissiveIntensity = GFX.nightF * 0.9 + c.brake * 1.2;
    // a little dust on loose ground
    if (c.surface !== 'tarmac' && c.grounded && c.speed() > 5 && G.state === 'run' && Math.random() < c.speed() * 0.012) {
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); _dc.copy(col(c.surface === 'snow' ? '#f3f6f7' : G.st.biome.dust)).multiplyScalar(lerp(1, 0.25, GFX.nightF));
      emitDust(c.x - sn * 1.6, c.y + 0.3, c.z - cs * 1.6, -c.vx * 0.1, 0.7, -c.vz * 0.1, 0.9, 4, 1.6, 0.25, _dc, 0);
    }
  }
}
// standings: finished cars by time, the rest by how far up the road they are
function rivalsStandings() {
  const st = G.st, done = G.state === 'finish' || G.state === 'results';
  const me = { name: 'You', me: true, finished: done, time: done ? G.runTime + penTotal() : null, prog: G.progIdx };
  const all = [me].concat(RIV.list.map(r => ({ name: r.look.name, finished: r.finished, time: r.time, prog: r.prog, r })));
  all.sort((a, b) => (a.finished && b.finished) ? a.time - b.time : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog);
  return all;
}
// when you finish, cars still running get a time projected from their average pace so far
function rivalsProjectTimes() {
  const st = G.st;
  for (const r of RIV.list) {
    if (r.finished) continue;
    const covered = Math.max(1, (r.prog - st.startIdx) * DS), pace = covered / Math.max(1, G.runTime);
    r.time = G.runTime + Math.max(0, (st.finishIdx - r.prog) * DS) / Math.max(6, pace); r.finished = true; r.projected = true;
  }
}

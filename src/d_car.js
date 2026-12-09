/* ============================================================
   Car: low-poly model + arcade rally physics (fixed step)
   ============================================================ */
const CARP = {
  m: 1250, I: 1750, a: 1.18, b: 1.32, hcg: 0.52, rw: 0.33,
  gears: [3.3, 2.25, 1.68, 1.32, 1.07, 0.88], final: 5.6, rev: 3.1,
  idle: 950, red: 7800, up: 7250, down: 3500,
};
/* ---------- handling presets ----------
   Every published handling version is kept here so any of them can be brought back (pause menu, or set HCFG).
   carry: momentum follows the nose while sliding. k = rate (1/s), base = share without throttle, hb = share while the
          handbrake is held, aMax = cap on the extra sideways pull in g (times surface grip), scrub = speed lost per radian.
   drift: drift mode. A handbrake tap (or a big lift-off slide) at speed starts it; the car then holds a slide angle
          while the line through the corner follows the steering. angle = held slip (rad), angleIn = extra when steering
          into the corner, angleHb = extra while the handbrake is held, lat* = cornering pull in g (times grip),
          yawK / yawResp / alphaMax = how firmly the angle is held, exit* = how a drift ends. */
const DRIFT_V9 = { entrySpeed: 9, entrySlip: 0.32, angle: 0.36, angleIn: 0.2, angleHb: 0.3, minAngle: 0.12, maxAngle: 0.8,
  latBase: 0.8, latIn: 0.45, latMin: 0.35, latMax: 1.25, scrub: 0.1, drag: 0.14,
  yawK: 4.5, yawResp: 9, alphaMax: 7, exitSpeed: 6, exitCounter: 0.1, exitCounterT: 0.06, idleSteer: 0.15, exitIdle: 0.1,
  blendIn: 0.1, blendOut: 0.16, straighten: 6, exitAlpha: 12, reentryCool: 0.8 };
const DRIFT_V11 = Object.assign({}, DRIFT_V9, { free: true, freeUp: 0.6, freeDown: 1.7, freeHb: 0.95, freeExit: 0.09, maxAngle: 0.95, latA0: 0.4, latAK: 1.5 });
const HANDLING = {
  // circuit car: no drift mode, and the momentum barely follows the nose; a slide just scrubs speed or spins
  grip: { name: 'Grip', note: 'no drift assist: slides scrub speed', carry: { k: 0.5, base: 0.5, hb: 0.3, aMax: 0.2, scrub: 0.35 }, drift: null },
  carry: { name: 'Carry', note: 'version 7: momentum follows the nose', carry: { k: 3.2, base: 0.65, hb: 0.35, aMax: 0.95, scrub: 0.2 }, drift: null },
  // free: the handbrake breaks the rear loose and the angle never settles by itself. Steering into the slide grows the
  // angle at freeUp rad/s (times how far you steer), countersteer shrinks it at freeDown, the handbrake adds freeHb.
  // Let go and the angle stays. Below freeExit the drift is over. A bigger angle pulls a tighter line: latA0 + latAK * angle g.
  drift: {
    name: 'Drift', note: 'version 11: handbrake breaks the rear loose, steering sets the angle',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    // counterRate: how fast the keyboard wheel swings to a countersteer (1/s); counterAlpha: how hard the nose may swing back (rad/s^2)
    drift: Object.assign({}, DRIFT_V11, { freeDown: 2.8, counterRate: 16, counterAlpha: 14, blendOut: 0.3 }),
  },
  // tried in version 15 and reverted: with the wheel let go and the throttle down, the angle closes at freePower rad/s
  drift_v15: {
    name: 'Drift v15', hidden: true, note: 'version 15: letting go on the throttle powers out of the slide',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    drift: Object.assign({}, DRIFT_V11, { freePower: 1.6 }),
  },
  drift_v11: {
    name: 'Drift v11', hidden: true, note: 'version 11: steering sets the angle; letting go holds it, even on the throttle',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    drift: DRIFT_V11,
  },
  // the key stays 'drift_v9' because cars point at it; it now uses the current Drift handling without the faster
  // countersteer from version 17 (i.e. exactly version 11's free-angle drift)
  drift_v9: {
    name: 'Drift, original countersteer', note: 'free-angle drift as in version 11: handbrake breaks the rear loose, steering sets the angle',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    drift: DRIFT_V11,
  },
  // the original version 9 drift (settles at a set angle), kept for reverting
  drift_v9_orig: {
    name: 'Drift v9 (settling)', hidden: true, note: 'version 9: drift settles at a set angle, quick break-out',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    drift: DRIFT_V9,
  },
  drift_v10: {
    name: 'Drift v10', hidden: true, note: 'version 10: as version 9, with a shallower drift angle at speed',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    // angleSpeed: held angle shrinks by this much (rad) between angleV0 and angleV1 (m/s)
    drift: Object.assign({}, DRIFT_V9, { angleSpeed: 0.14, angleV0: 11, angleV1: 33 }),
  },
  // the Mesa's until 2026-12-09, when it took the Fjord's (the lab's Kaze GT before its retuning, without the nitro); kept for reverting. assist (Car.assistStep): a slide starts without
  // the handbrake once the car slips entrySlip rad and steers into it past entrySteer; on the throttle a slide drives on
  // (push m/s² times sin(slip)); and for catchT s after a drift, once the slip is under catchB rad, the nose's swing is
  // pulled to the path's at catch 1/s, so it doesn't snap over the other way
  soft: {
    name: 'Soft', note: 'slides without the handbrake, quick to catch, drives on in a slide',
    carry: { k: 2.2, base: 0.75, hb: 0.4, aMax: 0.6, scrub: 0.12 },
    drift: Object.assign({}, DRIFT_V11, { freeUp: 0.95, freeDown: 8, freeHb: 1.1, counterRate: 26, counterAlpha: 26 * 0.92, blendIn: 0.08, blendOut: 0.24, exitAlpha: 8, scrub: 0.06, drag: 0.07, latA0: 0.5, yawK: 7, yawResp: 13 }),
    assist: { entrySlip: 0.14, entrySteer: 0.55, push: 3, pushMax: 0.9, catchT: 0.8, catchB: 0.15, catch: 12 },
  },
  // kept for reverting; not in the menu cycle
  drift_v8: {
    name: 'Drift v8', hidden: true, note: 'version 8: handbrake-entry drifts that hold an angle (slow to break out)',
    carry: { k: 1.5, base: 0.65, hb: 0.35, aMax: 0.45, scrub: 0.2 },
    drift: { entrySpeed: 9, entrySlip: 0.32, angle: 0.36, angleIn: 0.2, angleHb: 0.3, minAngle: 0.12, maxAngle: 0.8,
      latBase: 0.8, latIn: 0.45, latMin: 0.35, latMax: 1.25, scrub: 0.1, drag: 0.14,
      yawK: 4.5, yawResp: 9, alphaMax: 7, exitSpeed: 6, exitCounter: 0.35, exitCounterT: 0.22, idleSteer: 0.1, exitIdle: 0.4,
      blendIn: 0.1, blendOut: 0.35, straighten: 0, reentryCool: 0 },
  },
};
let HCFG = HANDLING.drift;
function setHandling(key) { if (HANDLING[key]) HCFG = HANDLING[key]; return HCFG; }
function torqueAt(rpm) { const x = rpm / 1000; return 210 + 140 * Math.exp(-(((x - 4.6) / 2.6) ** 2)) - (x > 7.4 ? (x - 7.4) * 300 : 0); }

function buildCarMesh(colors) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const mBody = std(colors.body, { roughness: 0.45 }), mStripe = std(colors.stripe, { roughness: 0.5 });
  const mDark = std('#2b2c2d', { roughness: 0.8 }), mGlass = std('#36424b', { roughness: 0.25, metalness: 0.2 });
  const mHead = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0.0, roughness: 0.3 });
  const mTail = new THREE.MeshStandardMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0.0, roughness: 0.4 });
  const mWheel = std('#2a2928', { roughness: 0.9 }), mHub = std('#bdb7aa', { roughness: 0.5 });
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  // lower body with tapered nose
  const lower = new THREE.BoxGeometry(1.84, 0.52, 4.1, 4, 2, 8); // subdivided so crash dents have facets to fold
  { const p = lower.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getZ(i) > 1.9 && p.getY(i) > 0) p.setY(i, p.getY(i) - 0.16); if (p.getZ(i) < -1.9 && p.getY(i) > 0) p.setY(i, p.getY(i) - 0.05); } lower.computeVertexNormals(); }
  add(lower, mBody, 0, 0.62, 0).userData.deform = true;
  // cabin (tapered)
  const cab = new THREE.BoxGeometry(1.62, 0.58, 2.1, 3, 2, 4);
  { const p = cab.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.8); p.setZ(i, p.getZ(i) * 0.72 - 0.12); } cab.computeVertexNormals(); }
  add(cab, mGlass, 0, 1.16, -0.2).userData.deform = true;
  add(new THREE.BoxGeometry(1.26, 0.07, 1.42, 3, 1, 3), mBody, 0, 1.47, -0.32).userData.deform = true;
  // stripes
  add(new THREE.BoxGeometry(0.42, 0.02, 1.15), mStripe, 0, 0.8, 1.42);
  add(new THREE.BoxGeometry(0.42, 0.02, 1.36), mStripe, 0, 1.515, -0.32);
  add(new THREE.BoxGeometry(0.42, 0.02, 0.75), mStripe, 0, 0.89, -1.66);
  add(new THREE.BoxGeometry(1.86, 0.16, 2.2), mStripe, 0, 0.66, -0.1).scale.set(1.0, 1, 1);
  // spoiler
  add(new THREE.BoxGeometry(1.74, 0.07, 0.46), mBody, 0, 1.38, -1.86);
  add(new THREE.BoxGeometry(0.08, 0.42, 0.2), mDark, 0.6, 1.14, -1.86);
  add(new THREE.BoxGeometry(0.08, 0.42, 0.2), mDark, -0.6, 1.14, -1.86);
  // light pod on bonnet + headlights
  add(new THREE.BoxGeometry(1.3, 0.2, 0.18), mDark, 0, 0.84, 1.86);
  for (const x of [-0.48, -0.16, 0.16, 0.48]) add(new THREE.BoxGeometry(0.22, 0.14, 0.04), mHead, x, 0.84, 1.96);
  for (const x of [-0.62, 0.62]) add(new THREE.BoxGeometry(0.34, 0.13, 0.05), mHead, x, 0.62, 2.06);
  for (const x of [-0.66, 0.66]) add(new THREE.BoxGeometry(0.32, 0.13, 0.05), mTail, x, 0.78, -2.06);
  // mud flaps & bumpers
  add(new THREE.BoxGeometry(1.9, 0.18, 0.2), mDark, 0, 0.42, 2.02);
  add(new THREE.BoxGeometry(1.9, 0.18, 0.2), mDark, 0, 0.42, -2.02);
  for (const x of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.34, 0.3, 0.04), mDark, x, 0.3, -1.68);
  // wheels
  const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.27, 10); wg.rotateZ(Math.PI / 2);
  const hg = new THREE.CylinderGeometry(0.17, 0.17, 0.28, 6); hg.rotateZ(Math.PI / 2);
  const wheels = [], pivots = [];
  for (const [x, z, front] of [[0.86, 1.3, 1], [-0.86, 1.3, 1], [0.86, -1.3, 0], [-0.86, -1.3, 0]]) {
    const pv = new THREE.Group(); pv.position.set(x, 0.34, z); body.add(pv);
    const spin = new THREE.Group(); pv.add(spin);
    add(wg, mWheel, 0, 0, 0, spin); add(hg, mHub, 0, 0, 0, spin);
    wheels.push(spin); if (front) pivots.push(pv);
  }
  const cm = { root, body, wheels, pivots, mHead, mTail, mGlass };
  DAMAGE.prepare(cm);
  return cm;
}

class Car {
  constructor() { this.reset(0, 0, 0, 0); }
  reset(x, y, z, yaw) {
    Object.assign(this, {
      x, y, z, yaw, vx: 0, vy: 0, vz: 0, w: 0, steer: 0, rpm: CARP.idle, gear: 1, reverse: false, shiftT: 0,
      aLong: 0, aLat: 0, grounded: true, airT: 0, lastGy: y, hint: -1, surface: 'gravel', onRoad: true, lat: 0,
      slipF: 0, slipR: 0, spin: false, throttle: 0, brake: 0, hb: false, wheelAng: 0, susp: 0, suspV: 0,
      prog: null, delta: 0, beta: 0, drift: null, driftM: 0, driftDir: 0, vdirRate: 0, mu: 1, visRoll: 0, visPitch: 0, gPitch: 0, gRoll: 0, tumble: null, roll: 0, pitch: 0, lastImpact: 0, landed: 0,
      hbT: 0, brkRamp: 0, driftCool: 0, driftTarget: 0, catchT: 0, loadF: 1, landG: 0, gradX: 0, gradZ: 0, lastHit: null, // nothing of the last drive (a handbrake pull just before a crash or the crane)
    });
  }
  speed() { return Math.hypot(this.vx, this.vz); }

  // a handling preset's drift assists (HANDLING.*.assist), before the car moves; returns the push straight ahead (N)
  assistStep(A, dt) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), vf = this.vx * sn + this.vz * cs, b = Math.abs(this.beta);
    if (!this.drift && this.grounded && this.speed() > TUNE.v.driftEntry && vf > 0 && !(this.driftCool > 0) && Math.abs(this.steer) > A.entrySteer && b > A.entrySlip && Math.sign(this.steer) === Math.sign(this.beta))
      this.drift = { dir: Math.sign(this.steer), t: 0, idle: 0, cnt: 0, ang: b };
    if (this.drift) this.catchT = A.catchT;
    else if (this.catchT > 0) { this.catchT -= dt; if (b < A.catchB) this.w += (this.vdirRate - this.w) * Math.min(1, A.catch * dt); }
    return this.drift && this.grounded ? A.push * CARP.m * TUNE.v.massMul * this.throttle * Math.sin(Math.min(b, A.pushMax)) : 0;
  }
  step(dt, inp, st, W, env, ev) {
    if (this.tumble) return this.stepTumble(dt, st, ev);
    const push = HCFG.assist && !env.frozen && !env.autoBrake ? this.assistStep(HCFG.assist, dt) : 0;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const fx = sn, fz = cs, rx = -cs, rz = sn;
    const vf = this.vx * fx + this.vz * fz, vr = this.vx * rx + this.vz * rz;
    const speed = Math.hypot(this.vx, this.vz);
    // steering (smoothed, faster when reversing direction)
    const TV = TUNE.v, GR = TV.gravity;
    const target = ((inp.left ? 1 : 0) - (inp.right ? 1 : 0)) * lerp(1, TV.steerHiLock, clamp((speed - 10) / 25, 0, 1));
    const DD = HCFG.drift, counterDrift = this.drift && DD && DD.counterRate && target * this.drift.dir < 0;
    const rate = target === 0 ? TV.steerReturn : (Math.sign(target) !== Math.sign(this.steer) && Math.abs(this.steer) > 0.05 ? (counterDrift ? DD.counterRate : TV.steerFlip) : lerp(TV.steerRate, TV.steerRateHi, clamp(speed / 30, 0, 1)));
    if (inp.steerAbs != null) this.steer = damp(this.steer, clamp(inp.steerAbs, -1, 1), TV.padSmooth, dt);
    else this.steer += clamp(target - this.steer, -rate * dt, rate * dt);

    const p = st.project(this.x, this.z, this.hint, this._pj || (this._pj = {}));
    if (p) { this.hint = p.i; this.lat = p.lat; this.prog = p; }
    let onRoad = !!p && Math.abs(p.lat) <= (st.edge ? st.edge(p.i) : st.half) + 0.25, si = onRoad ? st.surf[p.i] : 0;
    if (!onRoad && st.sideRoadAt) { const q = st.sideRoadAt(this.x, this.z); if (q && !q.gap) { onRoad = true; si = q.surf; } } // a drawn map's shortcut is road too
    if (env.surf != null) { onRoad = true; si = env.surf; } // the lab's test track: this surface under the car, wherever it is
    this.onRoad = onRoad;
    let sf = onRoad ? SURF[SURF_IDX[si]] : st.biome.off;
    this.surface = onRoad ? sf.name : 'off';
    let mu = sf.mu * (CARP.grip || 1) * TV.gripMul * (sf.loose || !onRoad ? (CARP.looseGrip || 1) * TV.looseMul : 1) * (onRoad ? 1 : TV.offMul);
    if (env.weather !== 'clear') mu *= 1 - (1 - (WET_MUL[env.weather][sf.name] || 1)) * TV.wetMul;
    this.mu = mu;

    const Fm = CARP.m * TV.massMul, Iz = CARP.I * TV.massMul, Lwb = CARP.a + CARP.b, Wt = Fm * GR;
    let Fwd = 0, Rgt = 0, tau = 0;
    this.throttle = 0; this.brake = 0; this.hb = !!inp.hb; this.spin = false;
    this.hbT = this.hb ? 0.45 : Math.max(0, (this.hbT || 0) - dt); // after a handbrake pull, let the rotation carry

    this.loadF = 1;
    if (this.grounded && speed > 6) {
      const hx = this.vx / speed, hz = this.vz / speed, e = 2.0;
      const h0 = st.heightAt(this.x, this.z, this.hint), h1 = st.heightAt(this.x + hx * e, this.z + hz * e, this.hint), hm = st.heightAt(this.x - hx * e, this.z - hz * e, this.hint);
      const kap = (h1 - 2 * h0 + hm) / (e * e);
      this.loadF = clamp(1 + speed * speed * kap / GR, -1, 1.6);
    }
    if (this.grounded) {
      // long travel (CARP.soak): over a crest the springs stretch and keep the tyres loaded, so the load falls off 1 + soak
      // times slower; for landT s after a landing (CARP.landGrip) the compressed springs press the tyres down harder
      let lf = clamp(CARP.soak && this.loadF < 1 ? 1 - (1 - this.loadF) / (1 + CARP.soak) : this.loadF, 0.05, 1.6);
      if (this.landG > 0) { lf *= 1 + this.landG; this.landG = Math.max(0, this.landG - dt * CARP.landGrip / (CARP.landT || 0.6)); }
      const dN = Fm * this.aLong * CARP.hcg / Lwb * 0.8;
      // aero downforce adds tyre load with speed squared, split like the static weight
      const DF = ((CARP.aero || 0) + TV.downforce) * speed * speed;
      const Nf = Math.max(Wt * CARP.b / Lwb - dN, Wt * 0.12) * lf + DF * CARP.b / Lwb, Nr = Math.max(Wt * CARP.a / Lwb + dN, Wt * 0.12) * lf + DF * CARP.a / Lwb;
      const capF = mu * Nf * (CARP.gripF || 1), capR = mu * Nr * (CARP.gripR || 1);
      // pedals
      let thr = 0, brk = 0;
      if (env.autoBrake) { brk = 0.6; }
      else if (inp.up) { if (vf < -0.6) brk = 1; else { thr = inp.thrAbs != null ? inp.thrAbs : 1; this.reverse = false; } }
      else if (inp.down) { if (vf > 0.8 && !this.reverse) { this.brkRamp = Math.min(1, (this.brkRamp || 0) + dt * TV.brakeRamp); brk = inp.brkAbs != null ? inp.brkAbs : this.brkRamp; } else { this.reverse = true; thr = 1; } }
      if (!inp.down) this.brkRamp = 0;
      if (env.frozen) { thr = 0; brk = 1; }
      if (env.vmax && vf > env.vmax) { thr = 0; brk = Math.max(brk, clamp((vf - env.vmax) * 0.5, 0, 1)); } // a ski jump's start gate (c4_alpine)
      this.throttle = thr; this.brake = brk;
      // engine + gearbox
      const wheelRad = Math.abs(vf) / CARP.rw;
      let ratio;
      if (this.reverse) { ratio = CARP.rev * CARP.final; this.gear = -1; }
      else { if (this.gear < 1) this.gear = 1; ratio = CARP.gears[this.gear - 1] * CARP.final * TV.finalMul; }
      let rpm = Math.max(CARP.idle, wheelRad * ratio * 60 / TAU);
      if (this.shiftT > 0) this.shiftT -= dt;
      if (!this.reverse && this.shiftT <= 0) {
        if (rpm > TV.upRpm && this.gear < 6) { this.gear++; this.shiftT = TV.shiftT; ev.shift(1); }
        else if (rpm < TV.downRpm && this.gear > 1) {
          const lower = Math.abs(vf) / CARP.rw * CARP.gears[this.gear - 2] * CARP.final * TV.finalMul * 60 / TAU;
          if (lower < TV.upRpm - 600) { this.gear--; this.shiftT = TV.shiftT * 0.75; ev.shift(-1); }
        }
      }
      let drive = 0;
      if (thr > 0 && this.shiftT <= 0) {
        drive = torqueAt(Math.min(rpm, TV.redline)) * (CARP.tq || 1) * TV.engineMul * ratio * 0.88 / CARP.rw * thr;
        if (rpm >= TV.redline) drive *= 0.15;
        if (this.reverse) { drive = -drive * 0.55; if (vf < -9) drive = 0; }
      }
      const fs = clamp((CARP.fd != null ? CARP.fd : 0.42) * TV.frontDrive, 0, 1);
      let FdF = drive * fs, FdR = drive * (1 - fs);
      // centre diff: when the rear is already sliding, send torque forward instead of spinning the rear further
      const rearSlip = Math.abs(this.slipR || 0);
      if (rearSlip > 0.15 && !this.reverse && fs > 0.05) { const cut = clamp((rearSlip - 0.15) * 4, 0, TV.centreDiff); FdF += FdR * cut * 0.7; FdR *= 1 - cut; }
      const bk = clamp(vf / 0.6, -1, 1);
      const Fb = (CARP.brakeF || 15500) * TV.brakeMul * brk;
      let FbF = Math.min(Fb * TV.brakeBias, capF * 0.85) * bk, FbR = Math.min(Fb * (1 - TV.brakeBias), capR * 0.35) * bk;
      if (CARP.tc) FdR = Math.min(FdR, capR * CARP.tc); // traction control (only cars that have it)
      if (this.hb) { FdR = 0; FbR = capR * 0.98 * bk; }
      let FxF = clamp(FdF - FbF, -capF, capF), FxR = clamp(FdR - FbR, -capR, capR);
      if (Math.abs(FdR) > capR * 0.96 || Math.abs(FdF) > capF * 0.96) this.spin = true;
      if (this.spin) rpm = Math.min(TV.redline, lerp(rpm, 6800, 0.5));
      this.rpm = damp(this.rpm, thr > 0 ? rpm : Math.max(CARP.idle, rpm * 0.97), 18, dt);
      const latF = Math.sqrt(Math.max(capF * capF - FxF * FxF, (0.22 * capF) ** 2));
      const latR = Math.sqrt(Math.max(capR * capR - FxR * FxR, (0.14 * capR) ** 2)) * (this.hb ? TV.hbGrip : 1);
      // steering geometry
      const vAbs = Math.abs(vf);
      const beta = Math.atan2(vr, Math.max(vAbs, 1));
      let maxSteer = lerp(TV.steerMax, TV.steerMaxHi, Math.pow(clamp((vAbs - 3) / TV.steerFadeV, 0, 1), 0.7)) + TV.steerSlide * clamp(Math.abs(beta) * 1.6, 0, 1);
      // countersteer assist: the front wheels drift toward the direction of travel, so slides stay catchable
      const slideB = Math.sign(beta) * Math.max(0, Math.min(1, Math.abs(beta)) - (Math.abs(this.steer) < 0.05 ? 0.0 : 0.1));
      const sliding = clamp((Math.abs(beta) - 0.08) * 6, 0, 1);
      const assist = (-slideB * TV.assist - this.w * 0.07 * sliding) * clamp((speed - 3) / 8, 0, 1) * (1 - 0.4 * Math.abs(this.steer))
        - this.w * TV.stability * Math.pow(1.05 / Math.max(0.6, mu), 3) * clamp((speed - 12) / 15, 0, 1) * (1 - Math.min(1, Math.abs(this.steer) * 3)); // straight-line stability when the driver isn't steering
      const assistK = (1 - clamp(this.hbT / 0.45, 0, 1) * 0.8) * (1 - (this.driftM || 0));
      const delta = clamp(this.steer * maxSteer + assist * assistK, -0.8, 0.8);
      this.delta = delta;
      const vrF = vr - this.w * CARP.a, vrR = vr + this.w * CARP.b;
      const cd = Math.cos(delta), sdl = Math.sin(delta);
      const latW = vrF * cd + vf * sdl, fwdW = vf * cd - vrF * sdl;
      const aF = Math.atan2(latW, Math.abs(fwdW) + 2.2), aR = Math.atan2(vrR, vAbs + 2.2);
      this.slipF = aF; this.slipR = aR; this.beta = beta;
      const tB = sf.B * TV.tyreB;
      const tireF = (a) => Math.sin(sf.C * Math.atan(tB * a));
      const tireR = (a) => Math.sin((sf.C - 0.2) * Math.atan(tB * 0.9 * a)) * 1.04;
      const FyF = -latF * tireF(aF), FyR = -latR * tireR(aR);
      const rightF = -FxF * sdl + FyF * cd;
      Fwd = FxF * cd + FyF * sdl + FxR;
      Rgt = rightF + FyR;
      tau = -CARP.a * rightF + CARP.b * FyR;
      // resistances
      const cdA = TV.drag * (CARP.cd || 1), rr = sf.roll * TV.rollMul;
      Fwd -= cdA * vf * speed + rr * vf;
      if (push) Fwd += push;
      if (env.boost) Fwd += env.boost; // nitro (the lab), a push straight ahead
      Rgt -= cdA * vr * speed + rr * 0.4 * vr;
      tau -= TV.yawDamp * this.w;
      // spin-out guard: past ~50 deg of body slip, nudge the nose back toward the direction of travel
      if (Math.abs(beta) > 0.85 && speed > 5 && !this.drift) tau -= Math.sign(beta) * TV.spinGuard * (Math.abs(beta) - 0.85) * (this.hbT > 0 ? 0.5 : 1);
      // drift mode: hold a slide angle with a yaw controller (the tyre model alone either spins or snaps straight)
      const D = HCFG.drift;
      if (D) {
        if (!this.drift && speed > TV.driftEntry && vf > 0) {
          if (this.hb && Math.abs(this.steer) > 0.15) this.drift = { dir: Math.sign(this.steer), t: 0, idle: 0, cnt: 0, ang: Math.max(0.05, Math.abs(beta)) };
          else if (!D.free && !(this.driftCool > 0) && Math.abs(beta) > D.entrySlip && Math.sign(this.steer) === Math.sign(beta) && Math.abs(this.steer) > 0.25) this.drift = { dir: Math.sign(beta), t: 0, idle: 0, cnt: 0, ang: Math.abs(beta) };
        }
        const Dr = this.drift;
        if (Dr) {
          Dr.t += dt; const sIn = this.steer * Dr.dir;
          if (D.free) {
            // the driver sets the angle: steer into the slide to open it, countersteer to close it, let go to keep it
            Dr.ang = clamp(Dr.ang + (sIn > 0 ? D.freeUp * TV.driftUp : D.freeDown * TV.driftDown) * sIn * dt + (this.hb ? D.freeHb * TV.driftHb * dt : 0), 0, D.maxAngle * TV.driftMax);
            // let go of the wheel and stay on the throttle: the car powers out of the slide
            if (D.freePower && Math.abs(this.steer) < 0.12 && thr > 0.3 && !this.hb) Dr.ang = Math.max(0, Dr.ang - D.freePower * thr * dt);
            if (speed < D.exitSpeed || vf < 0 || (Dr.ang < D.freeExit && Dr.t > 0.2)) { this.drift = null; this.driftCool = D.reentryCool; }
            else { this.driftDir = Dr.dir; this.driftTarget = Dr.dir * Dr.ang; }
          } else {
          Dr.cnt = sIn < -D.exitCounter ? Dr.cnt + dt : Math.max(0, Dr.cnt - dt * 2);
          Dr.idle = Math.abs(this.steer) < D.idleSteer && !this.hb ? Dr.idle + dt : 0; // let go of the wheel and the drift ends
          if (speed < D.exitSpeed || vf < 0 || Dr.cnt > D.exitCounterT || Dr.idle > D.exitIdle || (Dr.t > 0.5 && beta * Dr.dir < -0.04)) { this.drift = null; this.driftCool = D.reentryCool; }
          else {
            this.driftDir = Dr.dir;
            const fast = D.angleSpeed ? D.angleSpeed * clamp((speed - D.angleV0) / (D.angleV1 - D.angleV0), 0, 1) : 0; // shallower at speed
            const target = Dr.dir * clamp(D.angle + D.angleIn * sIn + (this.hb ? D.angleHb : 0) - fast, D.minAngle, D.maxAngle * TV.driftMax);
            this.driftTarget = target;
          }
          }
        }
        this.driftCool = Math.max(0, (this.driftCool || 0) - dt);
        this.driftM = damp(this.driftM, this.drift ? 1 : 0, this.drift ? 1 / D.blendIn : 1 / D.blendOut, dt);
        if (this.driftM > 0.01) {
          // while drifting hold the target angle; while breaking out, swing the nose back in line with the travel
          const tgt = this.drift ? this.driftTarget : (D.straighten ? 0 : beta);
          const wT = this.vdirRate + (this.drift ? D.yawK : (D.straighten || D.yawK)) * (tgt - beta);
          const counter = this.drift && D.counterAlpha && this.steer * this.drift.dir < -0.1;
          const aM = this.drift ? (counter ? D.counterAlpha : D.alphaMax) : (D.exitAlpha || D.alphaMax);
          const tauD = Iz * clamp((wT - this.w) * D.yawResp, -aM, aM);
          tau = lerp(tau, tauD, this.driftM);
        }
      } else { this.drift = null; this.driftM = 0; }
    } else {
      this.rpm = damp(this.rpm, (inp.up ? 6800 : 2500), 4, dt);
      Fwd -= TV.drag * (CARP.cd || 1) * vf * speed; Rgt -= TV.drag * (CARP.cd || 1) * vr * speed;
    }

    let ax = (Fwd * fx + Rgt * rx) / Fm, az = (Fwd * fz + Rgt * rz) / Fm;
    this.gradX = 0; this.gradZ = 0;
    if (this.grounded) {
      // a sample across a drop (a canyon lip, a cliff edge) is no slope: use the ground under the car instead
      // (one-sided difference from the good side), so a kicker launches with its full lip angle
      const e = 0.6, hc = st.heightAt(this.x, this.z, this.hint), ok = (h) => Math.abs(h - hc) <= 0.8;
      const grad = (hp, hm) => ok(hp) && ok(hm) ? (hp - hm) / (2 * e) : ok(hp) ? (hp - hc) / e : ok(hm) ? (hc - hm) / e : 0;
      const gx = grad(st.heightAt(this.x + e, this.z, this.hint), st.heightAt(this.x - e, this.z, this.hint));
      const gz = grad(st.heightAt(this.x, this.z + e, this.hint), st.heightAt(this.x, this.z - e, this.hint));
      this.gradX = gx; this.gradZ = gz;
      ax -= GR * gx * 0.9; az -= GR * gz * 0.9;
      this.gPitch = damp(this.gPitch, -Math.atan(gx * fx + gz * fz), 14, dt);
      this.gRoll = damp(this.gRoll, -Math.atan(gx * rx + gz * rz), 14, dt);
    }
    this.aLong = damp(this.aLong, (ax * fx + az * fz), 10, dt);
    this.aLat = damp(this.aLat, (ax * rx + az * rz), 10, dt);
    const vdir0 = Math.atan2(this.vx, this.vz);
    this.vx += ax * dt; this.vz += az * dt;
    this.w += (tau / Iz) * dt;
    const CA = HCFG.carry, D = HCFG.drift;
    // drift carry (arcade): while the body is sliding, swing the momentum toward where the nose points,
    // paying for it with a little speed. Real tyres cap this at ~1 g, which makes fast turn-ins plough straight on.
    if (CA && this.grounded && speed > 5 && vf > 0 && !(this.driftM > 0.5)) {
      const vdir = Math.atan2(this.vx, this.vz), off = wrapA(this.yaw - vdir);
      if (Math.abs(off) < 1.75) {
        const k = CA.k * TV.carryMul * (CA.base + (1 - CA.base) * this.throttle) * (this.hb ? CA.hb : 1) * clamp((speed - 5) / 6, 0, 1);
        const cap = CA.aMax * mu * GR / speed * dt; // the extra sideways pull never exceeds aMax g
        const d = clamp(off * k * dt, -cap, cap);
        const sp = Math.hypot(this.vx, this.vz) * (1 - Math.abs(d) * CA.scrub), nd = vdir + d;
        this.vx = Math.sin(nd) * sp; this.vz = Math.cos(nd) * sp;
      }
    }
    // drift mode: the line through the corner follows the steering (into the turn tightens it, countersteer runs wide)
    if (D && this.grounded && this.driftM > 0.01 && speed > 3) {
      const dir = this.driftDir, sIn = this.steer * dir;
      const vdir = Math.atan2(this.vx, this.vz), actual = wrapA(vdir - vdir0) / dt;
      const g = (D.free ? clamp(D.latA0 + D.latAK * Math.abs(this.driftTarget || 0), D.latMin, D.latMax) : clamp(D.latBase + D.latIn * sIn, D.latMin, D.latMax)) * (this.drift ? 1 : 0.6) * TV.driftPull;
      const want = dir * g * mu * GR / speed; // +yaw and +vdir both turn left
      const d = (want - actual) * dt * this.driftM;
      const sp = Math.hypot(this.vx, this.vz) * (1 - Math.abs(d) * D.scrub * TV.driftScrub - D.drag * TV.driftScrub * Math.abs(Math.sin(this.beta)) * dt * (1 - this.throttle * 0.6)), nd = vdir + d;
      this.vx = Math.sin(nd) * sp; this.vz = Math.cos(nd) * sp;
    }
    { const vd = Math.atan2(this.vx, this.vz); this.vdirRate = damp(this.vdirRate, speed > 2 ? wrapA(vd - vdir0) / dt : 0, 20, dt); }
    if (speed < 0.35 && !inp.up && !inp.down) { this.vx *= 0.85; this.vz *= 0.85; this.w *= 0.85; }
    this.yaw += this.w * dt;
    this.x += this.vx * dt; this.z += this.vz * dt;

    // vertical
    const gy = st.heightAt(this.x, this.z, this.hint);
    this.vy -= GR * dt; this.y += this.vy * dt;
    // ground vertical speed from the local slope (a finite difference across a kerb would launch the car)
    let gvy = this.grounded ? this.gradX * this.vx + this.gradZ * this.vz : Math.abs(gy - this.lastGy) > 0.8 ? 0 : (gy - this.lastGy) / dt; // flying over an edge: the ground's jump is no ground speed
    gvy = clamp(gvy, (st.P && st.P.gvyMin) || -14, 10); // a stage with ski-steep slopes lets the ground carry a car down faster (gen.gvyMin)
    if (this.y <= gy) {
      if (!this.grounded) {
        const impact = gvy - this.vy; this.landed = impact;
        this.suspV -= impact * 0.9;
        if (CARP.landGrip && impact > 1) this.landG = CARP.landGrip;
        ev.land(impact, this.airT);
      }
      this.y = gy; this.vy = gvy; this.grounded = true; this.airT = 0;
    } else if (this.grounded && this.loadF <= -(CARP.soak || 0)) { this.grounded = false; this.airT = 0; } // long travel (soak): off a crest only once that many g past weightless
    else if (this.grounded && this.y - gy < 0.03) { this.y = gy; this.vy = gvy; }
    else if (this.grounded && this.y - gy < (CARP.travel || 0.32)) { this.vy -= GR * TV.droop * dt; /* suspension droop keeps the tyres planted over small ridges */ }
    else { this.grounded = false; this.airT += dt; }
    this.lastGy = gy;
    // suspension spring for visuals
    this.suspV += (-this.susp * TV.suspK - this.suspV * TV.suspC) * dt; this.susp += this.suspV * dt; this.susp = clamp(this.susp, -0.22 * (CARP.travel || 0.32) / 0.32, 0.12 * (CARP.travel || 0.32) / 0.32);
    if (!onRoad && this.grounded && speed > 3) this.suspV += (Math.random() - 0.5) * speed * 0.05;
    // visual body roll / pitch from weight transfer
    const ln = env.lean || CARP.lean || 1, rv = TV.rollVis * ln, pv = TV.pitchVis * (env.lean || CARP.leanP || ln); // a car that leans further (the car's own lean; env.lean: the lab's)
    this.visRoll = damp(this.visRoll, clamp(-this.aLat * 0.011 * rv, -0.09 * rv, 0.09 * rv), CARP.leanRate || 9, dt);
    this.visPitch = damp(this.visPitch, clamp(-this.aLong * 0.009 * pv, -0.06 * pv, 0.06 * pv), 9, dt);
    this.wheelAng += vf / CARP.rw * dt * (this.hb ? 0.2 : 1);

    this.collide(st, W, ev);
  }

  collide(st, W, ev) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const near = W.colliders.query(this.x, this.z, 5, Car._q);
    let maxImp = 0, hitKind = null; const vx0 = this.vx, vz0 = this.vz;
    for (const off of [1.35, 0, -1.35]) {
      const cx = this.x + sn * off, cz = this.z + cs * off, rc = 0.95;
      for (const c of near) {
        if (c.y0 !== undefined && (this.y + 1.2 < c.y0 || this.y > c.y1)) continue; // a collider for another level only
        let nx, nz, pen;
        if (c.t === 'c') {
          const dx = cx - c.x, dz = cz - c.z, d = Math.hypot(dx, dz);
          pen = rc + c.r - d; if (pen <= 0) continue;
          nx = d > 1e-4 ? dx / d : 1; nz = d > 1e-4 ? dz / d : 0;
        } else {
          const dx = cx - c.x, dz = cz - c.z;
          const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
          const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
          let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), lnx, lnz;
          if (d > 1e-5) { pen = rc - d; if (pen <= 0) continue; lnx = ex / d; lnz = ez / d; }
          else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { lnx = Math.sign(lx) || 1; lnz = 0; pen = px + rc; } else { lnx = 0; lnz = Math.sign(lz) || 1; pen = pz + rc; } }
          nx = lnx * c.c + lnz * c.s; nz = -lnx * c.s + lnz * c.c;
        }
        // position correction
        this.x += nx * pen; this.z += nz * pen;
        // impulse at contact point
        const rxp = cx - this.x, rzp = cz - this.z;
        const vpx = this.vx + this.w * rzp, vpz = this.vz - this.w * rxp;
        const vn = vpx * nx + vpz * nz;
        if (vn < 0) {
          const k = rzp * nx - rxp * nz;
          const e = TUNE.v.bounce, m = CARP.m * TUNE.v.massMul, I = CARP.I * TUNE.v.massMul;
          const j = -(1 + e) * vn / (1 / m + k * k / I);
          this.vx += j * nx / m; this.vz += j * nz / m; this.w += j * k / I;
          // friction along the surface, as hard as the hit (Coulomb: at most wallMu times the impulse into it), so a car
          // slides along a wall or barrier and loses a little; it used to lose 18% of that speed per contact per step
          // however light the touch, and a long barrier stopped it dead
          const tx = -nz, tz = nx, vt = this.vx * tx + this.vz * tz, df = Math.min(Math.abs(vt), TUNE.v.wallMu * j / m) * Math.sign(vt);
          this.vx -= tx * df; this.vz -= tz * df;
          if (-vn > maxImp) { maxImp = -vn; hitKind = c.kind; this.lastHit = { nx, nz, vx: vx0, vz: vz0, yaw: this.yaw, t: performance.now() }; }
        }
      }
    }
    if (maxImp > 0.8) ev.impact(maxImp, hitKind);
    // knock-over items
    const kn = W.knHash.query(this.x, this.z, 4, Car._q2);
    for (const k of kn) {
      if (k.state !== 0) continue;
      let hit = false;
      for (const off of [1.35, 0, -1.35]) {
        const cx = this.x + sn * off, cz = this.z + cs * off;
        const dx = k.bx - k.ax, dz = k.bz - k.az, L2 = dx * dx + dz * dz;
        let t = L2 > 0 ? ((cx - k.ax) * dx + (cz - k.az) * dz) / L2 : 0; t = clamp(t, 0, 1);
        const ex = cx - (k.ax + dx * t), ez = cz - (k.az + dz * t);
        if (ex * ex + ez * ez < (0.95 + k.rad) ** 2) { hit = true; break; }
      }
      if (!hit) continue;
      const sp = this.speed();
      k.state = 1; k.t = 0;
      const mass = k.kind === 'hay' ? 0.1 : k.kind === 'fence' ? 0.05 : 0.015;
      k.vx = this.vx * 1.05 + (Math.random() - 0.5) * 2; k.vz = this.vz * 1.05 + (Math.random() - 0.5) * 2;
      k.vy = 2 + sp * 0.12 + Math.random() * 2;
      k.w.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10);
      this.vx *= 1 - mass; this.vz *= 1 - mass;
      ev.knock(k);
    }
  }

  startTumble(impact, dirSign) {
    const lat = this.vx * -Math.cos(this.yaw) + this.vz * Math.sin(this.yaw);
    const sg = dirSign || (Math.sign(lat) || (Math.random() < 0.5 ? 1 : -1));
    this.tumble = { t: 0, rollV: sg * (4.5 + Math.min(impact, 25) * 0.25), pitchV: (Math.random() - 0.5) * 3 };
    this.vy = 2.4 + Math.min(impact, 25) * 0.16;
    this.w += (Math.random() - 0.5) * 3;
    this.grounded = false;
    this.roll = this.visRoll; this.pitch = this.visPitch;
  }
  // into water (waterY, its surface): no bounce; the car ploughs in, noses down and sinks, slowed hard by the water
  startSink(waterY, impact) {
    const lat = this.vx * -Math.cos(this.yaw) + this.vz * Math.sin(this.yaw);
    this.tumble = { t: 0, sink: waterY, rollV: (Math.sign(lat) || 1) * (0.6 + Math.min(impact || 0, 25) * 0.03), pitchV: 0.9 };
    this.vy = Math.min(this.vy, -1); this.grounded = false;
    this.roll = this.visRoll; this.pitch = this.visPitch;
  }
  stepTumble(dt, st, ev) {
    const T = this.tumble; T.t += dt;
    if (T.sink != null) return this.stepSink(dt, st);
    this.vy -= TUNE.v.gravity * dt;
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    this.roll += T.rollV * dt; this.pitch += T.pitchV * dt; this.yaw += this.w * dt;
    const g = st.heightAt(this.x, this.z, this.hint);
    const ext = 0.7 * Math.abs(Math.cos(this.roll) * Math.cos(this.pitch)) + 0.92 * Math.abs(Math.sin(this.roll)) + 1.9 * Math.abs(Math.sin(this.pitch));
    const yc = this.y + 0.7;
    if (yc - ext < g) {
      this.y = g + ext - 0.7;
      if (this.vy < -1) { ev.land(-this.vy, 0.5); this.vy = -this.vy * 0.32; } else this.vy = 0;
      T.rollV *= 0.72; T.pitchV *= 0.6; this.vx *= 0.8; this.vz *= 0.8; this.w *= 0.7;
    }
    this.wheelAng += 0.5;
    this.rpm = damp(this.rpm, 1800, 3, dt);
    const settled = T.t > 1.2 && Math.abs(T.rollV) < 1.2 && Math.hypot(this.vx, this.vz) < 2;
    return T.t > 2.4 || settled;
  }
  stepSink(dt, st) {
    const T = this.tumble, under = clamp((T.sink - (this.y + 0.4)) / 0.8, 0, 1); // how far the body is in
    this.vy -= TUNE.v.gravity * (1 - 0.86 * under) * dt; if (under > 0.5) this.vy = Math.max(this.vy, -1.6);
    const k = 1.5 + 2.5 * under; this.vx *= Math.exp(-k * dt); this.vz *= Math.exp(-k * dt); this.w *= Math.exp(-2 * dt);
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    T.rollV *= Math.exp(-1.2 * dt); this.roll += T.rollV * dt; this.pitch += (0.55 - this.pitch) * Math.min(1, dt * T.pitchV); this.yaw += this.w * dt;
    const g = st.heightAt(this.x, this.z, this.hint); if (g < T.sink - 0.5 && this.y < g + 0.2 && this.y > g - 0.6) { this.y = g + 0.2; this.vy = 0; } // the bed (ice or a floe above it never pulls it back up)
    this.wheelAng += 0.2; this.rpm = damp(this.rpm, 900, 2, dt);
    return T.t > 3.2;
  }
}
Car._q = []; Car._q2 = [];

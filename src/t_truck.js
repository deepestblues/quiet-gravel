/* ============================================================
   Trail mode truck: a 3D rigid body on four independent long-travel suspensions.
   Body axes: +z forward, +y up, +x left (same as the car meshes).
   Each wheel probes the ground with a circular profile (so it rolls up a step instead of popping onto it),
   carries its own spring/damper and its own spin, so wheelspin, articulation, belly-outs and rollovers
   all come out of the physics. The world provides: h(x,z) ground height incl. obstacles, n(x,z) normal,
   surf(x,z) -> { mu, rr, sink }, water(x,z) -> surface y or null, trees(x,z,r) -> [{x,z,r}].
   ============================================================ */
const TRUCK_BASE = {
  m: 2100, L: 4.4, W: 1.9, H: 1.45, hcg: 1.02,         // mass, body box for inertia/contacts, centre of gravity height at rest
  R: 0.6, track: 1.72, wbF: 1.42, wbR: -1.38,           // wheel radius, track width, axle positions from the CoG
  travel: 0.46, k: 46000, c: 3600, bump: 320000,        // suspension travel, spring rate, damping, bump stop (per wheel)
  Tmax: 9200, vmax: 7.5, Iw: 3.2, steerMax: 0.62,        // total drive torque (N m), top speed (m/s), wheel inertia, steering lock
};
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vsc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const vnorm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// quaternion [w,x,y,z]
const qrot = (q, v) => { const [w, x, y, z] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
const qconj = (q) => [q[0], -q[1], -q[2], -q[3]];
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qyaw = (yaw) => [Math.cos(yaw / 2), 0, Math.sin(yaw / 2), 0];

class Truck {
  constructor(spec) { this.P = Object.assign({}, TRUCK_BASE, spec || {}); this.reset([0, 5, 0], 0); }
  reset(pos, yaw) {
    const P = this.P;
    this.pos = pos.slice(); this.q = qyaw(yaw); this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.steer = 0; this.winch = null; this.thr = 0; this.brk = 0; this.omAvg = 0; this.slipAvg = 0; this.inWater = 0; this.bodyHit = 0; this.treeHit = 0;
    const c0 = P.m * GRAV / (4 * P.k), mountY = -P.hcg + P.R + (P.travel - c0);
    this.restLen = P.travel;
    this.wheels = [[P.track / 2, P.wbF, 1], [-P.track / 2, P.wbF, 1], [P.track / 2, P.wbR, 0], [-P.track / 2, P.wbR, 0]].map(([x, z, front]) => ({
      mount: [x, mountY, z], front, c: 0, cPrev: 0, om: 0, ang: 0, sink: 0, contact: false, slip: 0, Fz: 0, surf: null, cp: null, local: [x, mountY - P.travel, z],
    }));
    const I = (a, b) => P.m / 12 * (a * a + b * b);
    this.Iinv = [1 / I(P.H, P.L), 1 / I(P.W, P.L), 1 / I(P.W, P.H)];   // about body x (pitch), y (yaw), z (roll)
    // body contact points: the box corners plus the middle of the underside
    const hx = P.W / 2, hz = P.L / 2, yb = -P.hcg + P.R * 0.85, yt = yb + P.H;
    this.pts = [];
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [yb, yt]) this.pts.push([x, y, z]);
    this.pts.push([0, yb - 0.05, 0], [0, yb, hz * 0.5], [0, yb, -hz * 0.5], [0, yt, 0], [hx, (yb + yt) / 2, 0], [-hx, (yb + yt) / 2, 0]);
  }
  // effective mass of the body at offset r in direction d (lower than m when the push also spins the body)
  mEff(r, d) { return 1 / (1 / this.P.m + vdot(d, vcross(this.invI(vcross(r, d)), r))); }
  up() { return qrot(this.q, [0, 1, 0]); }
  fwd() { return qrot(this.q, [0, 0, 1]); }
  speed() { return Math.hypot(this.v[0], this.v[2]); }
  // world inverse inertia applied to a world vector
  invI(t) { const lt = qrot(qconj(this.q), t); return qrot(this.q, [lt[0] * this.Iinv[0], lt[1] * this.Iinv[1], lt[2] * this.Iinv[2]]); }
  step(dt, inp, world) {
    const P = this.P, m = P.m;
    let F = [0, -m * GRAV, 0], T = [0, 0, 0];
    const addF = (f, at) => { F = vadd(F, f); T = vadd(T, vcross(vsub(at, this.pos), f)); };
    const up = this.up(), fw = this.fwd();
    // controls
    const steerT = ((inp.left ? 1 : 0) - (inp.right ? 1 : 0)) * P.steerMax;
    if (inp.steerAbs != null) this.steer = damp(this.steer, clamp(inp.steerAbs, -1, 1) * P.steerMax, 10, dt);
    else this.steer += clamp(steerT - this.steer, -1.6 * dt, 1.6 * dt);
    const vLongBody = vdot(this.v, fw);
    let thr = 0, brake = 0, rev = false;
    if (inp.up) { if (vLongBody < -0.4) brake = 1; else thr = inp.thrAbs != null ? inp.thrAbs : 1; }
    else if (inp.down) { if (vLongBody > 0.4) brake = inp.brkAbs != null ? inp.brkAbs : 1; else { rev = true; thr = 0.7; } }
    if (inp.hb) brake = 1;
    this.thr = thr; this.brk = brake;
    let wheelOm = 0, slipSum = 0;
    for (const wh of this.wheels) {
      const mountW = vadd(this.pos, qrot(this.q, wh.mount));
      const droopC = vsub(mountW, vsc(up, this.restLen));
      // wheel heading, steered about the body's up axis
      const st = wh.front ? this.steer : 0, cs = Math.cos(st), sn = Math.sin(st);
      const hdgB = [sn, 0, cs], hdg = qrot(this.q, hdgB);
      let hx = hdg[0], hz = hdg[2]; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
      // circular ground probe along the wheel's heading: the highest requirement binds
      // ground above the axle is a wall, not something to roll onto: the wheel has to be pushed or winched up a face that tall
      const axleY = droopC[1] + up[1] * wh.c;
      let need = -1e9, bindK = 0, bindH = 0, surf = null, wallPen = 0, wallDir = 0;
      for (const kf of [-0.98, -0.7, -0.4, 0, 0.4, 0.7, 0.98]) {
        const k = kf * P.R, sx = droopC[0] + hx * k, sz = droopC[2] + hz * k;
        const s = world.surf(sx, sz); const h = world.h(sx, sz) - wh.sink;
        if (h > axleY + 0.02 && k !== 0) { const pen = P.R - Math.abs(k); if (pen > wallPen) { wallPen = pen; wallDir = Math.sign(k); } continue; }
        const req = h + Math.sqrt(P.R * P.R - k * k);
        if (req > need) { need = req; bindK = k; bindH = h; surf = s; }
      }
      if (!surf) { surf = world.surf(droopC[0], droopC[2]); need = world.h(droopC[0], droopC[2]) - wh.sink + P.R; }
      if (wallPen > 0) {
        // push the axle back off the face, and soak up the speed into it
        const d = [hx * wallDir, 0, hz * wallDir], at = vadd(droopC, vsc(up, wh.c)), r = vsub(at, this.pos);
        const vIn = vdot(vadd(this.v, vcross(this.w, r)), d);
        addF(vsc(d, -(140000 * wallPen + Math.max(0, vIn) * this.mEff(r, d) / dt * 0.5)), at);
      }
      wh.surf = surf;
      const upY = Math.max(0.25, up[1]);
      let c = (need - droopC[1]) / upY;
      wh.contact = c > 0;
      if (!wh.contact) c = 0;
      const cRate = (c - wh.c) / dt; wh.cPrev = wh.c; wh.c = c;
      const wc = vadd(droopC, vsc(up, Math.min(c, P.travel + 0.15)));
      wh.local = vadd(wh.mount, [0, -this.restLen + Math.min(c, P.travel + 0.15), 0]);
      wh.Fz = 0; wh.slip = 0; wh.cp = null;
      if (wh.contact) {
        // contact normal: a step bends it backwards (circle normal), open ground uses the terrain normal
        const gN = world.n(wc[0], wc[2]);
        let n = gN;
        if (Math.abs(bindK) > 0.08 * P.R) n = vnorm([wc[0] - (droopC[0] + hx * bindK), wc[1] - bindH, wc[2] - (droopC[2] + hz * bindK)]);
        let Fs = P.k * Math.min(c, P.travel) + P.c * clamp(cRate, -3, 3);
        if (c > P.travel) Fs += P.bump * (c - P.travel);
        Fs = Math.max(0, Fs);
        const cp = vsub(wc, vsc(n, P.R)); wh.cp = cp;
        // the spring carries the vertical part of the contact force; a steep edge (normal leaning back) adds a big backward shove
        const N = Fs / Math.max(0.3, n[1]);
        addF(vsc(n, N), cp);
        wh.Fz = N;
        // tyre frame in the contact plane
        let f = vsub(hdg, vsc(n, vdot(hdg, n))); f = vnorm(f); const s = vcross(n, f);
        const vcp = vadd(this.v, vcross(this.w, vsub(cp, this.pos)));
        const vL = vdot(vcp, f), vS = vdot(vcp, s);
        const mu = surf.mu, cap = mu * N;
        // drive: torque falls away towards top speed; locked diffs share it evenly
        let Td = 0;
        if (thr > 0) { const omMax = P.vmax / P.R * (rev ? 0.5 : 1); Td = (rev ? -1 : 1) * thr * P.Tmax / 4 * clamp((omMax - Math.abs(wh.om)) / (0.2 * omMax), 0, 1); }
        // wheel spin, solved implicitly: Fx = Kx (om R - vL) until it saturates at the grip limit
        const Kx = Math.max(400, cap / 0.5), Iw = P.Iw;
        let om = (Iw * wh.om + dt * (Td + P.R * Kx * vL)) / (Iw + dt * P.R * P.R * Kx);
        let Fx = Kx * (om * P.R - vL);
        if (Math.abs(Fx) > cap) { Fx = Math.sign(Fx) * cap; om = wh.om + dt * (Td - Fx * P.R) / Iw; }
        // brakes and engine braking pull the wheel towards stopped; standing still, the wheel holds (hill hold)
        const rcp = vsub(cp, this.pos);
        // brakes, or no throttle at crawling speed: the wheel holds (hill hold); off the throttle the low gearing engine-brakes hard
        const hold = brake > 0 || (thr === 0 && Math.abs(vL) < 1.2);
        if (hold) { om = 0; Fx = clamp(-vL * this.mEff(rcp, f) / 4 / dt * 0.6, -cap, cap); }
        else if (thr === 0) { const eb = 1400 * dt / Iw; om = Math.abs(om) <= eb ? 0 : om - Math.sign(om) * eb; Fx = clamp(Kx * (om * P.R - vL), -cap, cap); }
        // rolling resistance (mud and sand drag hard)
        // soft ground: drag grows with how deep the tyres sit and with speed (ploughing)
        Fx -= clamp(vL * 4000, -1, 1) * (surf.rr + wh.sink * 1.1) * Fs + vL * wh.sink * 2600;
        wh.om = om; wh.ang += om * dt;
        // side grip: cancel the sideways slide each step, up to what is left of the friction circle
        const capS = Math.sqrt(Math.max(0, cap * cap - Fx * Fx));
        const Fy = clamp(-vS * this.mEff(rcp, s) / 4 / dt * 0.5, -capS, capS);
        addF(vadd(vsc(f, Fx), vsc(s, Fy)), cp);
        wh.slip = om * P.R - vL;
        // tyres dig into soft ground, deeper while they spin
        const want = surf.sink * (0.45 + 0.55 * clamp(Math.abs(wh.slip) / 2.5, 0, 1));
        wh.sink = damp(wh.sink, want, want > wh.sink ? 1.6 : 0.9, dt);
      } else {
        // in the air the wheel spins up or coasts
        const Td = thr > 0 ? (rev ? -1 : 1) * thr * P.Tmax / 4 * 0.5 : 0;
        wh.om = brake > 0 ? 0 : wh.om + dt * Td / P.Iw; wh.om *= 0.995; wh.ang += wh.om * dt;
        wh.sink = damp(wh.sink, 0, 0.5, dt);
      }
      wheelOm += Math.abs(wh.om); slipSum += Math.abs(wh.slip);
    }
    this.omAvg = wheelOm / 4; this.slipAvg = slipSum / 4;
    // water: drag and a little buoyancy
    const wy = world.water(this.pos[0], this.pos[2]);
    this.inWater = 0;
    if (wy != null) {
      const depth = clamp(wy - (this.pos[1] - P.hcg), 0, 2); this.inWater = depth;
      if (depth > 0) { F = vadd(F, vsc(this.v, -900 * depth * (1 + vlen(this.v) * 0.3))); F[1] += m * GRAV * 0.18 * clamp(depth / 1.6, 0, 1); }
    }
    // winch: pull the front bumper towards the anchor
    if (this.winch) {
      const hook = vadd(this.pos, qrot(this.q, [0, -P.hcg + 0.9, P.L / 2])), d = vsub(this.winch.at, hook), L = vlen(d);
      if (L > 2.5) { const pull = Math.min(this.winch.F, 18000); addF(vsc(vnorm(d), pull), hook); this.winch.len = L; } else this.winch.done = true;
    }
    F = vadd(F, vsc(this.v, -0.6 * vlen(this.v)));
    T = vadd(T, vsc(this.w, -900));
    // integrate
    this.v = vadd(this.v, vsc(F, dt / m));
    this.w = vadd(this.w, vsc(this.invI(T), dt));
    this.pos = vadd(this.pos, vsc(this.v, dt));
    const wq = [0, this.w[0], this.w[1], this.w[2]], dq = qmul(wq, this.q);
    this.q = [this.q[0] + 0.5 * dt * dq[0], this.q[1] + 0.5 * dt * dq[1], this.q[2] + 0.5 * dt * dq[2], this.q[3] + 0.5 * dt * dq[3]];
    const ql = Math.hypot(...this.q); this.q = this.q.map(x => x / ql);
    this.bodyContacts(world, dt);
    this.treeContacts(world);
  }
  // the body itself against the ground: bellying out on a rock, lying on its side or roof
  bodyContacts(world, dt) {
    const P = this.P;
    this.bodyHit = 0;
    for (const lp of this.pts) {
      const r = qrot(this.q, lp), p = vadd(this.pos, r), h = world.h(p[0], p[2]);
      if (p[1] >= h) continue;
      const n = world.n(p[0], p[2]), pen = h - p[1];
      this.pos = vadd(this.pos, vsc(n, pen * 0.4));
      const vp = vadd(this.v, vcross(this.w, r)), vn = vdot(vp, n);
      if (vn >= 0) continue;
      const rn = vcross(r, n), k = 1 / P.m + vdot(n, vcross(this.invI(rn), r));
      const j = -(1.15) * vn / k;
      let imp = vsc(n, j);
      // scraping friction
      const vt = vsub(vp, vsc(n, vn)), vtl = vlen(vt);
      if (vtl > 1e-3) imp = vadd(imp, vsc(vt, -Math.min(0.6 * j, vtl / k) / vtl));
      this.v = vadd(this.v, vsc(imp, 1 / P.m)); this.w = vadd(this.w, this.invI(vcross(r, imp)));
      this.bodyHit = Math.max(this.bodyHit, -vn);
    }
  }
  treeContacts(world) {
    const P = this.P, near = world.trees(this.pos[0], this.pos[2], P.L);
    if (!near.length) return;
    for (const lp of [[P.W / 2, 0, P.L / 2], [-P.W / 2, 0, P.L / 2], [P.W / 2, 0, -P.L / 2], [-P.W / 2, 0, -P.L / 2], [0, 0, P.L / 2], [0, 0, -P.L / 2], [P.W / 2, 0, 0], [-P.W / 2, 0, 0]]) {
      const r = qrot(this.q, lp), p = vadd(this.pos, r);
      for (const t of near) {
        const dx = p[0] - t.x, dz = p[2] - t.z, d = Math.hypot(dx, dz); if (d >= t.r + 0.15) continue;
        const n = [dx / (d || 1), 0, dz / (d || 1)], pen = t.r + 0.15 - d;
        this.pos = vadd(this.pos, vsc(n, pen));
        const vp = vadd(this.v, vcross(this.w, r)), vn = vdot(vp, n); if (vn >= 0) continue;
        const k = 1 / P.m + vdot(n, vcross(this.invI(vcross(r, n)), r)), imp = vsc(n, -1.2 * vn / k);
        this.v = vadd(this.v, vsc(imp, 1 / P.m)); this.w = vadd(this.w, this.invI(vcross(r, imp)));
        this.treeHit = Math.max(this.treeHit || 0, -vn);
      }
    }
  }
  // tilt for the gauge: pitch (nose up positive) and roll (left side up positive), degrees
  tilt() { const fw = this.fwd(), up = this.up(); const left = qrot(this.q, [1, 0, 0]); return { pitch: Math.asin(clamp(fw[1], -1, 1)) * 57.3, roll: Math.asin(clamp(left[1], -1, 1)) * 57.3, upY: up[1] }; }
  // put it back on its wheels where it is
  recover(world) {
    const f = this.fwd(), yaw = Math.atan2(f[0], f[2]);
    const h = world.h(this.pos[0], this.pos[2]);
    this.reset([this.pos[0], h + this.P.hcg + 0.6, this.pos[2]], yaw);
  }
}

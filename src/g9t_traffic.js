/* ============================================================
   Traffic (the Traffic tab, beside Daily): a time trial on a straight four-lane highway full of traffic. You have
   TRAFFIC.cfg().time seconds (2 min unless you set it) and the score is how far you get. Concrete barriers line
   both sides; the traffic is the game's own cars in road paint (the F1 too, no lab cars), each at a speed of its own
   whatever its lane, changing it now and then, overtaking and moving back to the right. One way: all four lanes go
   your way. Both ways: the two left lanes come towards you. At night (Settings, Time of day) the light is the cars'
   own: headlights with a pool of light on the road ahead, tail lights (`glow`); the masts are few and dark.

   The traffic is not simulated live: TRAFFIC.prepare(seed) runs the whole run in advance (car following after the
   Intelligent Driver Model, lane changes when the lane beside is clearly better and safe), keeping each car's
   distance along the road every TR.SAMPLE s and its lane changes. A car's pose at any time is read from that, so
   the same seed and settings give the same traffic on every screen: an online race carries them (race.tr in
   g7_multi) and runs its traffic off the shared GO time. The traffic never reacts to you.

   Touching a car bumps you; hitting one at more than TR.CRASH m/s closing speed is a crash (the usual replay, then
   back on the road TR.BACK m further back, in a clear lane, rolling; no time off, so everyone online keeps the
   same clock). The clock is the traffic's: alone it stops in replays, online it runs from the shared GO. Nothing here counts for the campaign or the
   leaderboards; your best distance per setting is kept in qg:traffic:best:<way>:<time>.
   Hooks: renderTitle (the tab's card), newStage (sync: the road's length follows the time), startCountdown
   (prepare), physicsStep (step), the frame loop (frame), endReplay and the crane (respawn), showResults (results),
   updateHud (hud), updateTitleBest (renderBest), and g7_multi for rooms.
   ============================================================ */
const TR = {
  LANES: 6, LANE: 3.6, HALF: 12.2, // six lanes of 3.6 m; the road's half-width (three lanes and a shoulder each side)
  V: [60, 165], // km/h: each car wants a speed of its own in this range, whatever its lane
  SLOW: 0.08, VS: [45, 75], // this share of the cars are slow ones (km/h), which hold a lane up
  VCHG: [3, 9], // s between a car's changes of mind about its speed
  VJUMP: 0.45, // the share of those changes that pick a new speed outright (the rest drift by up to ±25%)
  TAP: [12, 35], TAPLEN: [0.8, 2.2], TAPB: 2.5, // now and then (s apart) a driver brakes for a moment (s) at this many m/s²: a wave runs back down that lane only, so lanes move at different speeds and gaps open
  RHO: 50, // cars per km per lane at full density (six lanes: 300 a km): you squeeze through
  GAP0: 9, // the least gap between cars placed at the start (m, front to front)
  V0: [10, 30], // km/h: the traffic's speed at the start, building up from there
  LEN: 4.6, S0: 1.9, TH: 0.6, A: 1.5, B: 2.6, // IDM: car length, standstill gap, time headway (tight, as in dense traffic: at full density it still moves, ~40 km/h, lanes ~30 km/h apart), acceleration, comfortable braking
  LC: 2.6, // a lane change takes this many seconds
  DT: 0.25, SAMPLE: 0.5, // simulation step and the step kept for playback (s)
  T0: 0, TAIL: 40, // the simulation runs from T0 (the start) to the time limit plus TAIL
  VIEW: [-90, 130], // drawn from this far behind to this far ahead of the camera (m along the road)
  CAP: 48, // at most this many of one model drawn at once
  CRASH: 11, SIDE: 1.6, // closing speed (m/s) above which hitting a car is a crash; times SIDE on its side
  SPAWN: 80 / 3.6, // after a crash, back on the road at this speed (m/s)
  BACK: 120, // ... this far back along the road from the crash (m)
  GLOW: 160, // the most cars whose lights glow at once
  RATE: 65, // the road's length: the time limit times this (m/s), plus RUNOUT
  RUNOUT: 400,
  CLEAR: 45, // the traffic starts this far ahead of the start line, so you are on it in seconds
  PAINTS: ['#e63946', '#ff7b2e', '#ffbe0b', '#f2e14c', '#8ac926', '#2bc48a', '#1fb5c9', '#3a86ff', '#4361ee', '#8338ec', '#c03fd1', '#ff4d9d', '#f4f1ea', '#ff5d5d'], // bright
};
const TRAFFIC = {
  TIMES: [60, 90, 120, 150, 180, 240, 300],
  own: null, sim: null, t: 0, demoT: 0, fin: null,
  // my own settings (saved); in an online race the race's (race.tr)
  ownCfg() { if (!this.own) { const o = store.get('qg:traffic', {}) || {}; this.own = { dens: clamp(+o.dens >= 0 ? +o.dens : 0.5, 0, 1), two: !!o.two, time: this.TIMES.includes(+o.time) ? +o.time : 120 }; } return this.own; },
  cfg() { const r = typeof MP !== 'undefined' && MP.race && MP.race.tr; return r ? { dens: clamp(+r.dens || 0, 0, 1), two: !!r.two, time: this.TIMES.includes(+r.time) ? +r.time : 120, seed: r.seed | 0 } : this.ownCfg(); },
  setOwn(k, v) { const o = this.ownCfg(); o[k] = v; store.set('qg:traffic', { dens: o.dens, two: o.two, time: o.time }); },
  active() { return !!(G.st && G.st.def && G.st.def.traffic); },
  tab() { return G.sel && G.sel.tab === 'traffic'; },
  len(time) { return time * TR.RATE + TR.RUNOUT; },
  // the highway: one stage, its length set by the time limit (sync, before newStage builds it)
  def() {
    if (STAGE_BY_ID.highway) return STAGE_BY_ID.highway;
    const def = { id: 'highway', name: 'Highway', mode: 'rally', biome: 'vale', seed: 8080, tod: 0, weather: 'clear', traffic: true, noBoard: true,
      blurb: 'Four lanes, concrete barriers, and traffic to weave through. You have the clock; the score is how far you get.',
      gen: { half: TR.HALF, clearRoad: true, surfaces: [['tarmac', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, rivers: 0, logs: 0, relief: 1, runout: 90, setpieces: ['highway'], path: [] } };
    STAGE_BY_ID.highway = def; this.sync(def); return def;
  },
  sync(def) { const L = this.len(this.cfg().time); def.gen.path = [[0, 0, 0], [0, -L / 2, 0], [0, -L, 0]]; def.len = L; },
  // lanes right to left; both ways, the left half comes towards you
  lanes(two) { const n = TR.LANES; return Array.from({ length: n }, (_, k) => ({ k, lat: (k - (n - 1) / 2) * TR.LANE, dir: two && k >= n / 2 ? -1 : 1 })); },
  wish(R, slow) { const r = slow ? TR.VS : TR.V; return R.range(r[0], r[1]) / 3.6; },
  // a lane's neighbour on the overtaking side (+1) or the side cars keep to (-1), if it runs the same way
  side(L, k, toFast) { const d = L[k].dir, n = k + (toFast ? d : -d); return n >= 0 && n < L.length && L[n].dir === d ? n : -1; },

  /* ---------- the simulation ---------- */
  prepare(seed) {
    const c = this.cfg(), st = G.st; if (!st) return;
    const t0 = performance.now(); this.build();
    const R = rngTools(mulberry32((seed >>> 0) || 1)), L = this.lanes(c.two), len = (st.N - 1) * DS, sStart = st.startIdx * DS;
    const Tend = c.time + TR.TAIL, steps = Math.ceil((Tend - TR.T0) / TR.DT), every = Math.round(TR.SAMPLE / TR.DT);
    const models = this.models();
    const cars = [];
    if (c.dens > 0) for (const ln of L) {
      // every lane starts just out of sight ahead of the start, slow (so you catch the first cars soon); the far end:
      // your way the end of the road, towards you far enough out that a fast driver still meets them at the end
      const a = sStart + TR.CLEAR, b = ln.dir > 0 ? len + 600 : len + 600 + TR.V[1] / 3.6 * Tend;
      const mean = 1000 / (TR.RHO * c.dens);
      for (let s = a + R.range(0, mean); s < b; s += TR.GAP0 - Math.log(1 - R.f() * 0.999) * Math.max(2, mean - TR.GAP0)) {
        const slow = R.chance(TR.SLOW), v0 = this.wish(R, slow);
        cars.push({ slow, tap: R.range(0, TR.TAP[1]), tapEnd: -1, nv: R.range(TR.VCHG[0], TR.VCHG[1]) + TR.T0, id: cars.length, dir: ln.dir, lane: ln.k, from: ln.k, lc: -99, s, v: R.range(TR.V0[0], TR.V0[1]) / 3.6, v0, S: new Float32Array(Math.ceil(steps / every) + 2), ev: [], lane0: ln.k, next: R.range(0, 1), model: R.pick(models), paint: Math.floor(R.f() * TR.PAINTS.length), dead: 1e9, last: 0, died: false, n: 1, vEnd: 0 });
      }
      // (nothing your way starts behind you: no car comes past while you stand at the start)
    }
    for (const car of cars) { car.S[0] = car.s; car.vEnd = car.v * car.dir; }
    this.sim = { cars, L, R, seed, every, steps, len, n: 0, t: TR.T0, lists: L.map(() => []), two: c.two, ms: 0 };
    this.fin = null; this.hitT = -9; this.t = 0; this.rpFor = null;
    this.advance(TR.T0 + 4);
    this.sim.ms = performance.now() - t0;
    if (G.W && G.W.hw) this.marks(c.two);
  },
  /* The simulation runs ahead of the clock, a step at a time as it is needed (advance), so a dense run costs nothing up
     front; the steps are always the same ones in the same order, so it is the same traffic everywhere. */
  advance(tTo) {
    const S = this.sim; if (!S || S.n > S.steps || S.t > tTo) return;
    const { cars, L, R, every, len, lists } = S, NL = L.length;
    let t = S.t;
    const occ = (car, k) => car.lane === k || (car.from === k && t - car.lc < TR.LC);
    const find = (arr, s) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].s < s) lo = m + 1; else hi = m; } return lo; };
    // the car ahead of position s in lane k for a car going dir (and the one behind), skipping `me`
    const ahead = (k, s, dir, me) => { const a = lists[k]; let i = find(a, s); if (dir > 0) { while (i < a.length && (a[i] === me || a[i].s <= s)) i++; return a[i] || null; } i--; while (i >= 0 && (a[i] === me || a[i].s >= s)) i--; return i >= 0 ? a[i] : null; };
    const behind = (k, s, dir, me) => ahead(k, s, -dir, me);
    const gapTo = (car, o, s = car.s) => o ? (o.s - s) * car.dir - TR.LEN : 1e9;
    const idm = (v, v0, g, dv) => { const ss = TR.S0 + Math.max(0, v * TR.TH + v * dv / (2 * Math.sqrt(TR.A * TR.B))); return TR.A * (1 - Math.pow(v / v0, 4) - (ss / Math.max(g, 0.2)) ** 2); };
    while (S.n <= S.steps && t <= tTo) {
      const n = S.n;
      for (const a of lists) a.length = 0;
      for (const car of cars) if (n < car.dead) for (let k = 0; k < NL; k++) if (occ(car, k)) lists[k].push(car);
      for (const a of lists) a.sort((p, q) => p.s - q.s);
      for (const car of cars) {
        if (n >= car.dead) continue;
        // now and then a car changes its mind about how fast it wants to go
        if (t >= car.nv) { const r = car.slow ? TR.VS : TR.V; car.nv = t + R.range(TR.VCHG[0], TR.VCHG[1]); car.v0 = R.chance(TR.VJUMP) ? this.wish(R, car.slow) : clamp(car.v0 * R.range(0.75, 1.25), r[0] / 3.6, r[1] / 3.6); }
        // and now and then one taps the brakes
        if (t >= car.tap) { car.tapEnd = t + R.range(TR.TAPLEN[0], TR.TAPLEN[1]); car.tap = t + R.range(TR.TAP[0], TR.TAP[1]); }
        let acc = 1e9;
        for (let k = 0; k < NL; k++) if (occ(car, k)) { const o = ahead(k, car.s, car.dir, car); acc = Math.min(acc, idm(car.v, car.v0, gapTo(car, o), o ? car.v - o.v : 0)); }
        car.acc = Math.max(-9, acc === 1e9 ? idm(car.v, car.v0, 1e9, 0) : acc);
        if (t < car.tapEnd) car.acc = Math.min(car.acc, -TR.TAPB);
        // lane changes, once a second each (staggered), never during one or just after
        if (t >= car.next && t - car.lc > TR.LC + 2) {
          car.next = t + 1;
          const lead = ahead(car.lane, car.s, car.dir, car), g = gapTo(car, lead);
          const tryLane = (k, need) => {
            if (k < 0) return false;
            const la = ahead(k, car.s, car.dir, car), fo = behind(k, car.s, car.dir, car), gl = gapTo(car, la), gf = fo ? (car.s - fo.s) * car.dir - TR.LEN : 1e9;
            if (gl < need || gf < 10 + Math.max(0, (fo ? fo.v : 0) - car.v) * 2.6) return false;
            car.ev.push([t, car.lane, k]); car.from = car.lane; car.lane = k; car.lc = t; return true;
          };
          if (lead && g < 70 && lead.v < car.v0 - 1.5) { if (!tryLane(this.side(L, car.lane, true), Math.max(g + 8, 18))) tryLane(this.side(L, car.lane, false), Math.max(g + 12, 24)); } // overtake, on the inside if need be
          else if (g > 45 && R.chance(0.3)) tryLane(this.side(L, car.lane, false), 85);
        }
      }
      for (const car of cars) {
        if (n >= car.dead) continue;
        const v1 = Math.max(0, car.v + car.acc * TR.DT); car.s += car.dir * (car.v + v1) / 2 * TR.DT; car.v = v1;
        if (car.dir > 0 ? car.s > len + 800 : car.s < -400) { car.dead = n + 1; car.died = true; } // off the end of the road: gone
      }
      // never into the car ahead: a car that would close in further than a car length (a hard brake ahead in tight traffic) stops short of it
      for (const arr of lists) for (let j = 1; j < arr.length; j++) { // front to back (each lane runs one way)
        const d = arr[0].dir, i = d > 0 ? arr.length - 1 - j : j, c0 = arr[i];
        const o = arr[i + d]; if (o.dead <= n) continue;
        const lim = o.s - d * (TR.LEN + 0.4); if ((c0.s - lim) * d > 0) { c0.s = lim; c0.v = Math.min(c0.v, o.v); }
      }
      S.n++; t += TR.DT; S.t = t;
      if (S.n % every === 0) for (const car of cars) if (S.n < car.dead) { car.last = S.n / every; car.S[car.last] = car.s; car.n = car.last + 1; car.vEnd = car.v * car.dir; }
    }
  },
  models() { return Object.keys(CARS).filter(k => !CARS[k].lab); }, // every game car, the F1 too; no lab cars
  // roughly where a car is (its last sample before t): enough to skip the ones far away before working out a pose
  near(car, t) { const u = (t - TR.T0) / TR.SAMPLE, i = Math.max(0, Math.min(Math.floor(u), car.n - 1)); return car.S[i] + (u > car.n - 1 ? car.vEnd * (u - car.n + 1) * TR.SAMPLE : 0); },
  // where car k is at time t: its distance along the road, lateral offset, heading change and speed
  at(car, t, o) {
    const u = (t - TR.T0) / TR.SAMPLE; let s, v;
    if (u >= car.n - 1) { s = car.S[car.n - 1] + car.vEnd * (u - car.n + 1) * TR.SAMPLE; v = car.vEnd; }
    else { const i = Math.max(0, Math.floor(u)), f = Math.max(0, u - i); s = car.S[i] + (car.S[i + 1] - car.S[i]) * f; v = (car.S[i + 1] - car.S[i]) / TR.SAMPLE; }
    const L = this.sim.L; let lat = L[car.lane0].lat, dl = 0;
    for (const [t0, a, b] of car.ev) { if (t0 > t) break; const w = (t - t0) / TR.LC; if (w >= 1) lat = L[b].lat; else { lat = lerp(L[a].lat, L[b].lat, smoothstep(0, 1, w)); dl = (L[b].lat - L[a].lat) * 6 * w * (1 - w) / TR.LC; } }
    o.s = s; o.lat = lat; o.v = v; o.dl = dl; o.dead = car.died && u > car.last; return o;
  },
  // a car's heading: along its velocity (a lane change turns it a little), or the road's way when it stands
  yaw(car, h, vx, vz) { return vx * vx + vz * vz > 0.25 ? Math.atan2(vx, vz) : h + (car.dir < 0 ? Math.PI : 0); },
  // world pose from road distance and lateral offset
  pose(s, lat, o) {
    const st = G.st, i = clamp(s / DS, 0, st.N - 1.001), [x, z] = st.posAt(i, 1, lat), i0 = Math.floor(i);
    o.x = x; o.z = z; o.y = lerp(st.Y[i0], st.Y[i0 + 1], i - i0); o.h = st.H[i0]; return o;
  },
  // the start: in a lane of your own way (on the middle line, traffic coming the other way would touch you); online, two
  // abreast in your two right-hand lanes
  gridLat(slot) { return slot % 2 ? -TR.LANE * 1.5 : -TR.LANE * 0.5; },
  place() { if (!(typeof MP !== 'undefined' && MP.race && MP.race.tr)) placeCarAt(G.st.startIdx - 3, this.gridLat(0)); G.camT.set(G.car.x, G.car.y, G.car.z); },
  // the traffic's clock: online, from the shared GO; alone, it runs with the game (stopped in replays and the pause)
  clock() { return typeof MP !== 'undefined' && MP.race && MP.race.tr && MP.goLocal ? (MP.clk() - MP.goLocal) / 1000 : this.t; },

  /* ---------- the game's hooks ---------- */
  // each physics step: the clock, contact with the traffic, the time limit
  step() {
    if (!this.active() || !this.sim) return;
    if (G.state === 'countdown') this.t = -Math.max(0, G.cd); else if (['run', 'crash', 'finish'].includes(G.state)) this.t += DT;
    this.advance(this.clock() + 1);
  },
  // each live physics step, after the car has moved
  live() {
    if (!this.active() || !this.sim) return;
    this.collide();
    if (G.state === 'run' && this.left() <= 0) { this.fin = this.dist(); finish(); showMsg('Time', 1.6); }
  },
  left() { return this.cfg().time - Math.max(0, this.clock()); }, // the traffic's clock: online the same for everyone
  dist() { const st = G.st; return Math.max(0, Math.min(G.progIdx, st.finishIdx) - st.startIdx) * DS; },
  finalDist() { return this.fin != null ? this.fin : this.dist(); },
  collide() {
    if (G.safeT > 0) return; // just back on the road: the traffic can't touch you yet
    const A = G.car, t = this.clock(), p = A.prog; if (!p) return;
    const sP = p.s, M = CARP.m * TUNE.v.massMul, I = CARP.I * TUNE.v.massMul, sn = Math.sin(A.yaw), cs = Math.cos(A.yaw);
    let worst = 0, worstR = 0, hit = null;
    for (const car of this.sim.cars) {
      if (Math.abs(this.near(car, t) - sP) > 20) continue;
      const q = this.at(car, t, _trA); if (q.dead || Math.abs(q.s - sP) > 9 || Math.abs(q.lat - p.lat) > 4) continue;
      const w = this.pose(q.s, q.lat, _trB), bvx = Math.sin(w.h) * q.v + Math.cos(w.h) * q.dl, bvz = Math.cos(w.h) * q.v - Math.sin(w.h) * q.dl, yaw = this.yaw(car, w.h, bvx, bvz);
      const hz = CARS[car.model].shape.L / 2, hx = CARS[car.model].shape.W / 2, bc = Math.cos(yaw), bs = Math.sin(yaw);
      for (const off of [1.35, 0, -1.35]) {
        const cx = A.x + sn * off, cz = A.z + cs * off, dx = cx - w.x, dz = cz - w.z;
        const lx = dx * bc - dz * bs, lz = dx * bs + dz * bc, qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz);
        let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), lnx, lnz, pen;
        if (d > 1e-5) { pen = 0.95 - d; if (pen <= 0) continue; lnx = ex / d; lnz = ez / d; }
        else { const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); if (px < pz) { lnx = Math.sign(lx) || 1; lnz = 0; pen = px + 0.95; } else { lnx = 0; lnz = Math.sign(lz) || 1; pen = pz + 0.95; } }
        const nx = lnx * bc + lnz * bs, nz = -lnx * bs + lnz * bc;
        A.x += nx * pen; A.z += nz * pen;
        const rx = cx - A.x, rz = cz - A.z, vx = A.vx + A.w * rz, vz = A.vz - A.w * rx, vn = (vx - bvx) * nx + (vz - bvz) * nz;
        if (vn >= 0) continue;
        const k = rz * nx - rx * nz, j = -(1 + TUNE.v.bounce) * vn / (1 / M + k * k / I);
        A.vx += j * nx / M; A.vz += j * nz / M; A.w += j * k / I;
        const r = -vn / (TR.CRASH * (Math.abs(lnx) > 0.7 ? TR.SIDE : 1)); // a hit on its side counts for less
        if (r > worstR) { worstR = r; worst = -vn; hit = { nx, nz, vx: A.vx, vz: A.vz, yaw: A.yaw, t: performance.now() }; }
      }
    }
    if (!hit) return;
    if (worstR > 1) { A.lastHit = hit; crash(worst + 6, { kind: 'metal' }); return; }
    if (worst > 0.8 && G.time - this.hitT > 0.25) { this.hitT = G.time; AU.carHit(worst); G.shake = Math.max(G.shake, Math.min(worst, 14) * 0.04); }
  },
  // back on the road after a crash (`back` m further back: the cost of a crash) or the crane (where you are): the
  // clearest lane your way there, rolling at TR.SPAWN
  respawn(back = 0) {
    if (!this.active() || !this.sim) return;
    const st = G.st, t = this.clock(); this.advance(t + 4);
    const i0 = G.car.hint - back / DS, mine = this.sim.L.filter(l => l.dir > 0), v = TR.SPAWN;
    let best = null, bestScore = -1e9;
    for (const ln of mine) for (const more of [0, 8, 16, 24]) {
      const i = clamp(i0 - more / DS, st.startIdx, st.N - 5), s0 = i * DS; let score = -more * 0.2;
      for (const car of this.sim.cars) {
        if (car.dir < 0 || Math.abs(this.near(car, t) - s0) > 160) continue;
        for (const dt of [0, 1, 2, 3]) { const q = this.at(car, t + dt, _trA); if (q.dead || Math.abs(q.lat - ln.lat) > 2.6) continue; const d = q.s - (s0 + v * dt); if (d > -30 && d < 40) score -= 40 - Math.abs(d) * 0.6; }
      }
      if (score > bestScore) { bestScore = score; best = { i, ln, v }; }
    }
    if (!best) return;
    placeCarAt(best.i, best.ln.lat);
    if (back) G.progIdx = Math.round(best.i); // the distance counts from here again
    const c = G.car; c.vx = Math.sin(c.yaw) * best.v; c.vz = Math.cos(c.yaw) * best.v;
    G.safeT = Math.max(G.safeT, 2);
  },
  // each frame: the title's demo clock, the instanced traffic
  frame(dt) {
    const on = this.active() && !!this.sim && !!this.R;
    if (this.R) for (const m of this.R.list) if (!on) m.visible = false;
    if (!on) return;
    let t = this.clock();
    if (G.state === 'title') { this.demoT = (this.demoT + dt) % 80; t = this.demoT; }
    else if (G.state === 'replay' && G.rp) { if (this.rpFor !== G.rp) { this.rpFor = G.rp; this.rpT = t; } t = this.rpT - (G.rp.n - 1 - G.rp.f) / 60; } // the replay shows the traffic as it was
    this.advance(t + 1);
    const sC = this.camS();
    const R = this.R, cnt = R.cnt; cnt.fill(0);
    const nf = GFX.nightF || 0, lit = nf > 0.02; let nl = 0; for (const m of R.head) m.emissiveIntensity = nf * 1.4; for (const m of R.tail) m.emissiveIntensity = nf * 0.9;
    for (const car of this.sim.cars) {
      const ns = this.near(car, t); if (ns < sC + TR.VIEW[0] - 40 || ns > sC + TR.VIEW[1] + 40) continue;
      const q = this.at(car, t, _trA); if (q.dead || q.s < sC + TR.VIEW[0] || q.s > sC + TR.VIEW[1] || q.s < 0 || q.s > (G.st.N - 1) * DS) continue;
      const mi = R.idx[car.model]; if (mi == null || cnt[mi] >= TR.CAP) continue;
      const w = this.pose(q.s, q.lat, _trB), yaw = this.yaw(car, w.h, Math.sin(w.h) * q.v + Math.cos(w.h) * q.dl, Math.cos(w.h) * q.v - Math.sin(w.h) * q.dl);
      _trM.makeRotationY(yaw); _trM.setPosition(w.x, w.y, w.z);
      const n = cnt[mi]++;
      for (const part of R.models[mi]) { part.setMatrixAt(n, _trM); if (part.userData.paint) part.setColorAt(n, R.paints[car.paint]); }
      if (lit && nl < TR.GLOW) this.lights(_trM, CARS[car.model].shape, nl++);
    }
    for (const [im, k, a] of [[R.gHead, 2, 0.95], [R.gTail, 2, 0.9], [R.gPool, 1, 0.6]]) { im.count = nl * k; im.visible = nl > 0; im.material.opacity = a * nf; im.instanceMatrix.needsUpdate = true; }
    R.models.forEach((parts, mi) => { for (const p of parts) { p.count = cnt[mi]; p.visible = cnt[mi] > 0; p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; } });
  },
  camS() { const p = G.st.project(G.camT.x, G.camT.z, G.car.hint); return p ? p.s : G.car.hint * DS; },
  // the cars to draw: each model merged into one geometry per material, instanced (a car is ~32 meshes otherwise)
  build() {
    if (this.R) return;
    const R = this.R = { models: [], idx: {}, list: [], head: [], tail: [], paints: TR.PAINTS.map(c => new THREE.Color(c)) };
    const keys = this.models();
    R.cnt = new Int32Array(keys.length);
    for (const key of keys) {
      const cm = buildCarFor(key, { body: '#ff00ff', stripe: '#ff00ff' }); cm.root.updateMatrixWorld(true);
      const byMat = new Map();
      cm.root.traverse(o => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); let a = byMat.get(o.material); if (!a) byMat.set(o.material, a = []); a.push(g); });
      const parts = [];
      for (const [mat, gs] of byMat) {
        const pos = [], nor = []; for (const g of gs) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose(); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        const m = mat.clone(), paint = m.color && m.color.getHexString() === 'ff00ff'; if (paint) m.color.set('#ffffff');
        if (mat.emissive && mat.emissive.getHexString() === 'fff1d0') R.head.push(m); if (mat.emissive && mat.emissive.getHexString() === 'ff3a24') R.tail.push(m);
        const im = new THREE.InstancedMesh(geo, m, TR.CAP); im.userData.paint = paint; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.count = 0; im.visible = false;
        if (paint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TR.CAP * 3).fill(1), 3); // made at full size here: setColorAt would make it for count (0) instances, and the paint never showed
        GFX.scene.add(im); parts.push(im); R.list.push(im);
      }
      cm.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => x.dispose()); } });
      R.idx[key] = R.models.length; R.models.push(parts);
    }
    // the lights after dark: a glow at each head and tail light, and a pool of light on the road ahead
    const glow = (c, n) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: GFX.glowTex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), n); im.frustumCulled = false; im.count = 0; im.visible = false; im.renderOrder = 2; GFX.scene.add(im); R.list.push(im); return im; };
    R.gHead = glow('#ffe7bf', TR.GLOW * 2); R.gTail = glow('#ff3a22', TR.GLOW * 2); R.gPool = glow('#ffdcaa', TR.GLOW);
  },
  // a car's lights, at night: added on top of its matrix M (shape S)
  lights(M, S, k) {
    const R = this.R, hz = S.L / 2, hy = S.bodyY + S.bodyH * 0.18, ty = S.bodyY + S.bodyH * 0.25;
    const put = (im, n, x, y, z, sx, sz) => { _trL.makeScale(sx, 1, sz); _trL.setPosition(x, y, z); _trN.multiplyMatrices(M, _trL); im.setMatrixAt(n, _trN); };
    for (const sd of [-1, 1]) { put(R.gHead, k * 2 + (sd > 0 ? 1 : 0), sd * 0.62, hy + 0.05, hz + 0.15, 1.3, 1.3); put(R.gTail, k * 2 + (sd > 0 ? 1 : 0), sd * 0.66, ty + 0.05, -hz - 0.15, 1.1, 1.1); }
    put(R.gPool, k, 0, 0.08, hz + 8.5, 5.5, 16);
  },
  // the lane markings: the middle line is dashed one way, a double line both ways
  marks(two) { const h = G.W && G.W.hw; if (!h) return; h.mid.visible = !two; h.dbl.visible = two; },

  /* ---------- the title ---------- */
  renderList(box) {
    const c = this.ownCfg(), card = el('div', 'trCard');
    card.innerHTML = `<div class="kicker">Highway</div><h3>How far in <span id="trT"></span>?</h3>
<label class="trRow"><span class="hint">Traffic</span><input type="range" id="trDens" min="0" max="1" step="0.05" aria-label="Traffic density"><span class="mono" id="trDensV"></span></label>
<div class="trRow choices" role="group" aria-label="Traffic direction"><span class="hint">Lanes</span><button class="choice" id="trOne">One way</button><button class="choice" id="trTwo">Both ways</button></div>
<label class="trRow"><span class="hint">Time</span><input type="range" id="trTime" min="0" max="${this.TIMES.length - 1}" step="1" aria-label="Time limit"><span class="mono" id="trTimeV"></span></label>
<p class="trBests" id="trBests"></p>`;
    box.appendChild(card);
    const show = () => {
      const o = this.ownCfg(), ft = (s) => s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`;
      $('trT').textContent = ft(o.time).replace(/^(\d+):(\d+)$/, '$1:$2 min'); $('trDens').value = o.dens; $('trDensV').textContent = o.dens ? Math.round(o.dens * 100) + '%' : 'none';
      $('trTime').value = this.TIMES.indexOf(o.time); $('trTimeV').textContent = ft(o.time);
      $('trOne').setAttribute('aria-pressed', String(!o.two)); $('trTwo').setAttribute('aria-pressed', String(o.two));
      const b = [false, true].map(two => { const d = store.get(this.bestKey(two, o.time), null); return d ? `${two ? 'Both ways' : 'One way'} ${this.fmtKm(d)}` : null; }).filter(Boolean);
      $('trBests').textContent = b.length ? `Your best in ${ft(o.time)}: ${b.join(' · ')}` : 'No distance set in this time yet.';
    };
    const demo = () => { if (G.state === 'title' && this.active()) this.prepare((Math.random() * 1e9) >>> 0); };
    $('trDens').oninput = () => { this.setOwn('dens', +$('trDens').value); show(); };
    $('trDens').onchange = demo;
    $('trOne').onclick = () => { this.setOwn('two', false); show(); demo(); updateTitleBest(); };
    $('trTwo').onclick = () => { this.setOwn('two', true); show(); demo(); updateTitleBest(); };
    $('trTime').oninput = () => { this.setOwn('time', this.TIMES[+$('trTime').value]); show(); };
    $('trTime').onchange = () => { newStage(); renderTitle(); }; // a longer road for a longer run
    show();
  },
  bestKey(two, time) { return `qg:traffic:best:${two ? 'two' : 'one'}:${time}`; },
  fmtKm(m) { return (m / 1000).toFixed(2) + ' km'; },
  renderBest() {
    const c = this.ownCfg(), el2 = $('titleBest'), b = store.get(this.bestKey(c.two, c.time), null), l = store.get('qg:traffic:last', null);
    el2.className = 'best' + (b == null ? ' none' : '');
    el2.innerHTML = b == null ? `<span class="kicker">Your best</span><span class="bt">No distance yet</span>` : `<span class="kicker">Your best · ${c.two ? 'both ways' : 'one way'}</span><span class="bt mono">${this.fmtKm(b)}</span><span class="bl">${l != null ? 'last ' + this.fmtKm(l) : ''}</span>`;
  },
  hud() {
    const left = Math.max(0, this.left()), n = G.pen.rec;
    setText('hudTime', fmtTime(left)); setText('hudPen', n ? `${n} crash${n > 1 ? 'es' : ''}` : '');
    setText('hudDist', this.fmtKm(this.dist()));
    $('hudTime').classList.toggle('trLow', left < 10 && G.state === 'run');
  },
  // the results card: the distance is the score
  results() {
    const c = this.cfg(), d = this.finalDist(), key = this.bestKey(c.two, c.time), prev = store.get(key, null), isBest = prev == null || d > prev, last = store.get('qg:traffic:last', null);
    if (isBest) store.set(key, d); store.set('qg:traffic:last', d);
    // cars overtaken: your way, ahead of you at GO, behind you now
    const t = this.clock(), s1 = G.st.startIdx * DS + d; let passed = 0;
    for (const car of this.sim ? this.sim.cars : []) { if (car.dir < 0) continue; const a = this.at(car, 0, _trA).s, b = this.at(car, t, _trA).s; if (a > G.st.startIdx * DS && b < s1) passed++; }
    const dBox = $('resDelta'); dBox.innerHTML = '';
    for (const [label, ref] of [['vs best', prev], ['vs last', last]]) {
      const tl = el('div', 'tile'), v = el('span', 'mono', ref == null ? '—' : `${d >= ref ? '+' : '−'}${(Math.abs(d - ref) / 1000).toFixed(2)} km`); tl.append(el('span', 'kicker', label), v); if (ref != null) tl.classList.add(d >= ref ? 'good' : 'bad'); dBox.append(tl);
    }
    $('resMedals').innerHTML = ''; $('resMedals').hidden = true; $('resRace').hidden = true;
    const drove = Math.max(1, c.time);
    $('resTitle').textContent = d >= (G.st.finishIdx - G.st.startIdx) * DS - 1 ? 'End of the road' : G.pen.rec ? 'Time’s up' : 'Clean run';
    $('resKicker').textContent = `Highway · ${c.two ? 'both ways' : 'one way'} · ${Math.round(c.dens * 100)}% traffic · ${CARS[G.carKey].name}`;
    $('resRows').innerHTML = `<span>Time</span><span class="mono">${fmtTime(c.time)}</span><span>Average speed</span><span class="mono">${Math.round(d / drove * 3.6)} km/h</span>`
      + `<span>Cars passed</span><span class="mono">${passed}</span><span>Crashes</span><span class="mono">${G.pen.rec}${G.pen.rec ? ` · ${TR.BACK} m back each` : ''}</span>`;
    $('resTotal').textContent = this.fmtKm(d);
    $('resBest').innerHTML = isBest ? `Best: ${this.fmtKm(d)}<span class="nb">new best</span>` : `Best: ${this.fmtKm(prev)}`;
    $('resNext').hidden = true;
    setState('results'); RES.play([]);
    setTimeout(() => { $('resRetry').focus({ preventScroll: true }); const cd = $('results').querySelector('.card'); if (cd) cd.scrollTop = 0; }, 50);
  },
};
const _trA = {}, _trB = {}, _trM = new THREE.Matrix4(), _trL = new THREE.Matrix4(), _trN = new THREE.Matrix4();

/* The highway's furniture (a set piece, so it is built with the world): concrete barriers both sides (colliders), lane
   markings (the middle line in two versions, shown by TRAFFIC.marks), the distance painted on the road every
   kilometre and a gantry over it, and lighting masts on the barriers. */
SETPIECES.highway = (c) => {
  const { W, st, R, N, H, half, getB, addBox, occAdd } = c, conc = '#b7b2a8', conc2 = '#a39e94';
  const L = (st.N - 1) * DS, at = (s, lat) => st.posAt(clamp(s / DS, 0, N - 1.001), 1, lat), yAt = (s) => { const i = clamp(s / DS, 0, N - 1.001), i0 = Math.floor(i); return lerp(st.Y[i0], st.Y[i0 + 1], i - i0); };
  // barriers: blocks of 6 m, a wide foot and a narrow top; one collider per 24 m
  for (const side of [1, -1]) {
    const lat = side * (half + 0.42);
    for (let s = 0; s < L; s += 6) {
      const [x, z] = at(s + 3, lat), h = H[Math.min(N - 1, Math.round((s + 3) / DS))], y = yAt(s + 3) - 0.05, yaw = h - Math.PI / 2;
      getB(x, z).add(P.box, mkMat(x, y, z, yaw, 5.96, 0.36, 0.66), col(conc), 0.04, R.f);
      getB(x, z).add(P.box, mkMat(x, y + 0.36, z, yaw, 5.96, 0.5, 0.3), col(conc2), 0.04, R.f);
    }
    for (let s = 0; s < L; s += 24) { const [x, z] = at(s + 12, lat), h = H[Math.min(N - 1, Math.round((s + 12) / DS))]; addBox(x, z, 12.2, 0.33, h - Math.PI / 2, 'wall'); occAdd(x, z, 12.5); }
    // a lighting mast now and then (every 500 m, the sides taking turns): at night the light is the cars' own
    for (let s = side > 0 ? 250 : 500; s < L; s += 500) {
      const [x, z] = at(s, side * (half + 0.42)), y = yAt(s) + 0.85, h = H[Math.min(N - 1, Math.round(s / DS))];
      getB(x, z).add(P.box, mkMat(x, y, z, 0, 0.16, 9, 0.16), col('#7d8186'));
      const [ax, az] = at(s, side * (half - 1.1)); getB(ax, az).add(P.box, mkMat((x + ax) / 2, y + 8.9, (z + az) / 2, h, 1.6, 0.1, 0.12), col('#7d8186'));
      getB(ax, az).add(P.box, mkMat(ax, y + 8.78, az, h, 0.5, 0.12, 0.26), col('#efe9d8'));
    }
  }
  // markings: one mesh for each kind of line
  const q = (arr, s0, s1, lat, w) => { const [ax, az] = at(s0, lat - w / 2), [bx, bz] = at(s0, lat + w / 2), [cx, cz] = at(s1, lat + w / 2), [dx, dz] = at(s1, lat - w / 2), y0 = yAt(s0) + 0.05, y1 = yAt(s1) + 0.05; arr.push(ax, y0, az, cx, y1, cz, bx, y0, bz, ax, y0, az, dx, y1, dz, cx, y1, cz); };
  const lines = { dash: [], mid: [], dbl: [] };
  for (let s = 0; s < L - 2; s += 12) for (let k = 1; k < TR.LANES / 2; k++) for (const sd of [-1, 1]) q(lines.dash, s, s + 4.5, sd * k * TR.LANE, 0.15);
  for (let s = 0; s < L - 2; s += 12) q(lines.mid, s, s + 4.5, 0, 0.15);
  for (let s = 0; s < L - 2; s += 20) for (const lat of [-0.17, 0.17]) q(lines.dbl, s, Math.min(L, s + 20), lat, 0.13);
  for (let s = 0; s < L - 2; s += 20) for (const lat of [-(TR.LANE * TR.LANES / 2 + 0.5), TR.LANE * TR.LANES / 2 + 0.5]) q(lines.dash, s, Math.min(L, s + 20), lat, 0.2); // edge lines
  const mat = new THREE.MeshLambertMaterial({ color: '#ece8dc', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; W.group.add(m); return m; };
  mk(lines.dash); W.hw = { mid: mk(lines.mid), dbl: mk(lines.dbl) }; TRAFFIC.marks(TRAFFIC.cfg().two);
  // every kilometre: the distance on the road, and a gantry with a blank sign over it
  for (let km = 1; km * 1000 < L - 60; km++) {
    const s = st.startIdx * DS + km * 1000, cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d'); g.fillStyle = '#ece8dc'; g.font = '700 92px Jost, Futura, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(km + ' km', 128, 68);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const [x, z] = at(s, -TR.LANE * 0.5 - 1.8), h = H[Math.min(N - 1, Math.round(s / DS))];
    m.rotation.set(-Math.PI / 2, h + Math.PI, 0, 'YXZ'); // flat on the road, reading the way you drive
    m.position.set(x, yAt(s) + 0.06, z); W.group.add(m);
    for (const side of [1, -1]) { const [px, pz] = at(s + 30, side * (half + 1.3)); getB(px, pz).add(P.box, mkMat(px, yAt(s + 30), pz, 0, 0.4, 7.2, 0.4), col('#8b8f93')); }
    const [gx, gz] = at(s + 30, 0); getB(gx, gz).add(P.box, mkMat(gx, yAt(s + 30) + 6.6, gz, h - Math.PI / 2, 0.5, 0.6, (half + 1.3) * 2), col('#8b8f93'));
    const [sx, sz] = at(s + 29.6, -TR.LANE); getB(sx, sz).add(P.box, mkMat(sx, yAt(s + 30) + 5.4, sz, h - Math.PI / 2, 0.12, 2.2, 6.4), col('#2f6a48'));
  }
};
{ const css = document.createElement('style'); css.textContent = `.trCard{display:flex;flex-direction:column;gap:12px;padding:14px 2px}.trCard h3{font-weight:200;font-size:30px;margin:0;line-height:1.1}
.trRow{display:flex;align-items:center;gap:12px}.trRow .hint{width:4.6em;flex:none}.trRow input[type=range]{flex:1;min-width:0;accent-color:var(--accent)}.trRow .mono{width:3.6em;text-align:right;font-size:13px}
.trCard .choices{gap:4px 14px}.trBests{margin:0;font-size:13px;color:var(--ink-2)}#hudTime.trLow{color:var(--accent)}`; document.head.appendChild(css); }

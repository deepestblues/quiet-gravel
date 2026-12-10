/* ============================================================
   The full replay (RV): the run just finished, watched again from the results screen (its Replay button; never by
   itself). A bar at the bottom: start/stop, a slider, the speed, the camera and, with several cars, whose car to follow.
   Alone it is there once the run is finished (on a circuit, from the pause card after a lap); in an online race once
   everyone in it has finished or left. Nothing is saved or sent: the recording lives in memory until the next run.

   Recording: RV.HZ samples a second of every car (you, the AI rivals, the other players as this screen drew them).
   Alone the timeline is the driving itself (a pause or the crash's own replay takes no time on it); online it is wall
   time, since the others drive on. Beside the cars it keeps the clock the set pieces run on, crashes, crane lifts,
   knocked cones and knocked people.

   Sound: the car being watched is heard as it was recorded (its revs, gas, speed, slip and surface, RV.heard), and my
   car's own one-shots are kept on the timeline (R.snd: each misfire as it was played, its flame, gear shifts, landings,
   bumps, knocks; RV.sound) and played again as the replay passes them, while my car is the one watched. The crowd is
   heard round the car being watched (crowdMood in g_game, RV.crowdCar).

   Playing: the state is 'replay' with G.rp.full set, and G.rpEndTime and G.rpOwnEnd are kept so that worksTime() and
   ownTime() give the recorded clocks (online the set pieces' is the race's, which ran on through anyone's crash; your
   own stands still in yours): trains, trams, jets, ice and traffic pose themselves as in the crash replay. The physics never runs and
   G.car is never touched, so leaving it changes nothing about the run.
   ============================================================ */
const RV_F = 19, RV_S = 5; // a car's sample: x y z yaw roll pitch steer wheel susp speed brake rpm slip surf hint, and for its sound the gas heard, the tyres' surface (RV_SURF) and on the ground (1/0), then laying skid marks (1/0, RV.skids); shared: t, the set pieces' clock, the traffic's, the run's time, your own clock (the flight, the ice: ownTime)
const RV_SURF = SURF_IDX.concat('off'); // what the tyres sound on (f_audio's surfaces)
const RV_SPEEDS = [1, 2, 4, 0.25, 0.5];
const RV_CAMS = [['drive', 'Driving'], ['cine', 'Cinematic'], ['track', 'Trackside'], ['chase', 'Low chase'], ['bonnet', 'Bonnet'], ['orbit', 'Orbit']];
const RV = {
  LEAD: { brake: -3, coast: -1.2, air: 0.25 }, // the leader's gas from their ghost (watch): off when slowing harder than brake m/s², or than coast outside a slide; in the air above air m. Set against the real physics (tools: a scripted driver's runs on Harbour, Kuusi and Vineyard as ghosts): 78 misfires to the run's own 89 (before: a third of the limiter time, gas from the acceleration alone)
  HZ: 30, MAX: 30 * 60 * 20, SKIP: 5, SHOT: 6, TV: 70, // MAX: samples kept (20 min; the oldest go first); SKIP: an arrow key's seconds; SHOT: a cinematic shot's; TV: metres of road per trackside camera
  on: false, rec: null, playing: false, speed: 0, camK: 0, focus: 0, t: 0, rate: 0, trk: 0, fpos: new THREE.Vector3(), fvel: new THREE.Vector3(), fhint: -1, fpose: null,

  /* ---------- recording ---------- */
  reset() { if (this.on) this.close(); this.rec = null; },
  online() { return typeof MP !== 'undefined' && !!MP.race && !!MP.r; },
  start() {
    this.rec = { n: 0, cap: 2048, S: new Float32Array(2048 * RV_S), cars: new Map(), ev: [], snd: [], lifts: [], knocks: [], logN: 0, wall: this.online() ? MP.race : null, t: 0, w0: performance.now(), k: 0, done: false, stage: G.st };
  },
  // the timeline now
  now() { const R = this.rec; return R.wall ? (performance.now() - R.w0) / 1000 : R.t; },
  // every second physics step (record() in g_game): alone, the driving is the timeline
  step() {
    if (this.on) return;
    if (!this.rec) { if (G.state !== 'run') return; this.start(); }
    const R = this.rec; if (R.wall || R.done) return;
    R.t += DT * 2; if (R.k++ % 2 === 0) this.sample();
  },
  // every frame: online, wall time until everyone is done; and the buttons
  frame() {
    const R = this.rec;
    if (!this.on && R && R.wall && !R.done && G.state !== 'title') {
      if (MP.race !== R.wall) R.done = true;
      else if (this.now() >= R.k / this.HZ) { R.k = Math.floor(this.now() * this.HZ + 1e-6) + 1; this.sample(); if (this.allDone()) { if (R.tail == null) R.tail = this.now() + 1.5; if (this.now() > R.tail) R.done = true; } }
    }
    this.buttons();
  },
  // online: everyone in the race has finished or left it
  allDone() { return this.online() && MP.standings(MP.r.peers()).every(r => r.fin != null || r.left); },
  sample() {
    const R = this.rec, live = ['run', 'finish', 'crash'].includes(G.state), c = G.car;
    if (R.n >= this.MAX) { const d = this.MAX / 6 | 0, t0 = R.S[d * RV_S]; R.snd = R.snd.filter(e => e.t >= t0); R.S.copyWithin(0, d * RV_S, R.n * RV_S); for (const T of R.cars.values()) T.b.copyWithin(0, d * RV_F, R.n * RV_F); R.n -= d; }
    if (R.n >= R.cap) { R.cap *= 2; const g = (a, f) => { const b = new Float32Array(R.cap * f); b.set(a); return b; }; R.S = g(R.S, RV_S); for (const T of R.cars.values()) { const n0 = T.b.length; T.b = g(T.b, RV_F); T.b.fill(NaN, n0); } }
    const n = R.n++, o = n * RV_S, t = this.now(), after = R.wall && MP.myFin != null && !live;
    R.S[o] = t;
    const own = G.runTime + (G.state === 'crash' && c.tumble ? c.tumble.t : 0), rt = R.wall ? raceTime() : null;
    R.S[o + 1] = rt != null ? rt : after && n ? R.S[o - RV_S + 1] + (t - R.S[o - RV_S]) : own; // online the race's clock (g4_extras): the trams run on for those still driving
    R.S[o + 2] = TRAFFIC.active() && TRAFFIC.sim ? TRAFFIC.clock() : 0; R.S[o + 3] = G.runTime; R.S[o + 4] = own;
    const put = (id, meta, f) => { let T = R.cars.get(id); if (!T) { if (R.cars.size > 30) return; // (someone joining over and over)
      T = Object.assign({ id, b: new Float32Array(R.cap * RV_F).fill(NaN) }, meta()); R.cars.set(id, T); } f(T.b, n * RV_F, T); };
    const car = (q) => (b, p) => {
      b[p] = q.x; b[p + 1] = q.y; b[p + 2] = q.z; b[p + 3] = q.yaw; b[p + 4] = q.tumble ? q.roll : q.gRoll + q.visRoll; b[p + 5] = q.tumble ? q.pitch : q.gPitch + q.visPitch;
      b[p + 6] = q.delta || 0; b[p + 7] = q.wheelAng; b[p + 8] = q.susp; b[p + 9] = q.speed(); b[p + 10] = q.brake; b[p + 11] = q === G.car ? G.revs || q.rpm : q.rpm; b[p + 12] = q.tumble ? 0 : Math.abs(q.slipR || 0) + (q.spin ? 0.35 : 0); b[p + 13] = q.surface === 'tarmac' ? 0 : q.surface === 'snow' || q.surface === 'ice' ? 2 : 1; b[p + 14] = q.hint;
      b[p + 15] = q === G.car ? G.thrHeard || 0 : q.throttle || 0; b[p + 16] = Math.max(0, RV_SURF.indexOf(q === G.car ? tyreSurface(q) : q.surface)); b[p + 17] = q.grounded ? 1 : 0; // what was heard
      b[p + 18] = q === G.car && q.grounded && !q.tumble && skidding(q, q.speed()) ? 1 : 0; // as emitCarFx lays them (only my car leaves marks)
    };
    put('me', () => ({ name: R.wall ? MP.nick : 'You', key: G.carKey }), (b, p) => { if (G.state === 'replay' && n && b[p - RV_F] === b[p - RV_F]) b.copyWithin(p, p - RV_F, p); else car(c)(b, p); }); // (my crash's own replay: the car stays where it stopped)
    RIV.list.forEach((r, i) => put('r' + i, () => ({ name: r.look.name, cm: r.cm }), car(r.car)));
    if (R.wall) for (const [peer, Q] of MP.remote) {
      const g = Q.cm.root; if (!g.visible) continue; // gone from the race: absent
      const pr = MP.r.peers().find(q => q.peer === peer), ps = (pr && pr.presence) || {};
      put('p:' + peer, () => ({ name: String(ps.nick || 'Driver').slice(0, 18), key: Q.car, skin: Q.skin }), (b, p, T) => {
        const q = G.st.project(g.position.x, g.position.z, T.hint == null ? -1 : T.hint); if (q) T.hint = q.i;
        const on = q && Math.abs(q.lat) < G.st.half + 1.5, sf = on ? SURF_IDX[G.st.surf[q.i]] : 'off';
        b[p] = g.position.x; b[p + 1] = g.position.y; b[p + 2] = g.position.z; b[p + 3] = g.rotation.y; b[p + 4] = g.rotation.z; b[p + 5] = g.rotation.x;
        b[p + 6] = 0; b[p + 7] = Q.cm.wheels.length ? Q.cm.wheels[0].rotation.x : 0; b[p + 8] = 0; b[p + 9] = +ps.v || 0; b[p + 10] = 0; b[p + 11] = 2400; b[p + 12] = 0; b[p + 13] = sf === 'tarmac' ? 0 : sf === 'snow' || sf === 'ice' ? 2 : 1; b[p + 14] = q ? q.i : -1;
        b[p + 15] = 0.6; b[p + 16] = RV_SURF.indexOf(sf); b[p + 17] = 1; b[p + 18] = 0; // (their gas and air aren't sent: a steady engine on the ground)
      });
    }
    // what else happened: people knocked down since the last sample, my crane
    const log = (G.W && G.W.knockLog) || [];
    for (; R.logN < log.length; R.logN++) R.ev.push({ kind: 'person', t, k: log[R.logN] });
    if (G.lift) this.lift('me', G.lift.base, G.lift.top, G.lift.t);
  },
  // a crash (its damage info) and the repair after it; id 'me' or 'p:<peer>'
  // one of my car's sounds now (g_game: a misfire as played, its flame, a gear shift, a landing, a bump, a knock), played again in the replay
  sound(a, v) { const R = this.rec; if (R && !R.done && !this.on && (R.wall || G.state !== 'replay')) R.snd.push({ t: this.now(), a, v }); },
  crash(id, info, imp, mat) { if (this.rec && !this.rec.done && !this.on) this.rec.ev.push({ kind: 'crash', id, t: this.now(), info, imp, mat }); },
  repair(id) { if (this.rec && !this.rec.done && !this.on) this.rec.ev.push({ kind: 'repair', id, t: this.now() }); },
  knock(k) { const R = this.rec; if (R && !R.done && !this.on) R.ev.push({ kind: 'knock', t: this.now(), k, v: [k.vx, k.vy, k.vz, k.w.x, k.w.y, k.w.z] }); },
  lift(id, base, top, tl) {
    const R = this.rec; if (!R || R.done || this.on) return; const t = this.now(); let L = null;
    for (const q of R.lifts) if (q.id === id) L = q;
    if (!L || Math.abs(t - tl - L.t) > 1.5) R.lifts.push({ id, base: Object.assign({}, base), top, t: t - tl });
  },

  /* ---------- the buttons ---------- */
  // 'go', 'wait' (others still driving) or null (nothing to show)
  can() {
    const R = this.rec; if (!R || R.n < 30 || R.stage !== G.st) return null;
    if (R.wall) return MP.race && MP.race === R.wall ? (MP.myFin == null ? null : R.done || this.allDone() ? 'go' : 'wait') : R.done ? 'go' : null;
    return G.st.loop ? (G.lap >= 1 ? 'go' : null) : G.state === 'results' ? 'go' : null;
  },
  buttons() {
    if (G.state !== 'results' && G.state !== 'paused') return;
    const c = this.can();
    for (const [id, show] of [['resReplay', G.state === 'results'], ['pReplay', G.state === 'paused' && G.st && G.st.loop]]) {
      const b = $(id), h = !(show && c); if (b.hidden !== h) b.hidden = h;
      if (!h) { b.disabled = c !== 'go'; const s = c === 'go' ? 'Replay' : 'Replay once everyone has finished'; if (b.textContent !== s) b.lastChild.textContent = s; } // after its film camera
    }
  },

  /* ---------- opening and closing ---------- */
  open() {
    if (this.on || this.can() !== 'go') return;
    const R = this.rec; R.done = !G.st.loop || !!R.wall || R.done; // a circuit's recording goes on if you drive on
    for (const e of $('results').querySelectorAll('.pre')) { e.classList.remove('pre'); e.classList.add('rise'); } // the results' show, if it was still going
    if (!$('resUnl').hidden) $('resUnl').classList.add('show');
    this.lead = null; this.begin();
  },
  /* the leaderboard's leader, watched from the title (LB.watch in g8_board): their ghost (g4_extras: a pose at GHOST_HZ,
     on their run's own clock) made into a recording of one car. What a ghost doesn't keep is worked out from it: the
     speed, the wheels' turn, the steering from the turn rate, the brake from slowing, the revs from the car's gearbox and
     limiter, the hay and cones its line knocks over, and the misfires from those revs as it plays. The set
     pieces run on that clock as in your own replay; what was timed to the leader's own run (a train, a landing jet)
     runs as it does when nobody comes for it. Back goes to the title */
  watch(j, name) {
    if (this.on || !G.st) return false;
    const d = ghostDecode(j); if (d.n < 10) return false;
    const { f, n } = this.smooth(d.f, d.n), st = G.st;
    resetRun();
    const R = this.rec = { n, cap: n, hz: GHOST_HZ * this.UP, S: new Float32Array(n * RV_S), cars: new Map(), ev: [], snd: [], lifts: [], knocks: [], logN: 0, wall: null, t: 0, k: 0, done: true, stage: st };
    const T = { id: 'lead', name: name + ' · ' + fmtTime(+j.time), key: j.car, skin: typeof j.skin === 'string' && Object.prototype.hasOwnProperty.call(SKINS, j.skin) ? j.skin : 'factory', b: new Float32Array(n * RV_F) }; R.cars.set('lead', T); // their paint as they drove (the server keeps it with the ghost; none before 2026-12-09: the factory's)
    const dt = 1 / R.hz, v = new Float32Array(n), b = T.b; let hint = -1, wheel = 0;
    for (let i = 0; i < n; i++) { const a = i * GH_F, k = Math.min(n - 1, i + 1) * GH_F, h = Math.max(0, i - 1) * GH_F; v[i] = Math.hypot(f[k] - f[h], f[k + 2] - f[h + 2]) / ((Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * dt); }
    // what a ghost doesn't keep of the sound, worked out as the car would have made it: its gearbox (d_car: the gear from the
    // speed, a shift heard at each change), its limiter in a slide or a jump on the gas (AU.revs), landings, and the hay,
    // cones and fences its line goes through (d_car's knock test), knocked over and heard as in your own replay. The
    // misfires come from those revs and that gas as the replay plays (sounds())
    const ph = Object.assign({}, CARP_BASE, carPhysFromStats(CARS[j.car])), fin = ph.final * (TUNE.v.finalMul || 1), U = TUNE.v, kq = [], knocked = new Set();
    let gear = 1, shT = 0, rev = 0, air = 0, vy = 0, hold = 0;
    // the speed's change over about a quarter of a second either side (one sample's is all rounding), for the gas:
    // on or off as a keyboard gives it, off only when slowing harder than a slide scrubs speed off
    const W = Math.max(1, Math.round(R.hz * 0.12)), accS = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - W), z = Math.min(n - 1, i + W); accS[i] = z > a ? (v[z] - v[a]) / ((z - a) * dt) : 0; }
    for (let i = 0; i < n; i++) {
      const a = i * GH_F, p = i * RV_F, t = (i + 1) * dt, o = i * RV_S, k = Math.min(n - 1, i + 1) * GH_F, h = Math.max(0, i - 1) * GH_F, span = (Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * dt;
      R.S[o] = R.S[o + 1] = R.S[o + 3] = R.S[o + 4] = t;
      const q = st.project(f[a], f[a + 2], hint); if (q) hint = q.i;
      const on = q && Math.abs(q.lat) < (st.edge ? st.edge(q.i) : st.half) + 1.5, sf = on ? SURF_IDX[st.surf[q.i]] : 'off';
      const yr = wrapA(f[k + 3] - f[h + 3]) / span, sp = v[i], acc = i ? (v[i] - v[i - 1]) / dt : 0;
      const vx = (f[k] - f[h]) / span, vz = (f[k + 2] - f[h + 2]) / span, bs = sp > 4 ? wrapA(Math.atan2(vx, vz) - f[a + 3]) : 0, beta = Math.abs(bs);
      const slipR = sp > 4 ? Math.abs(Math.atan2(sp * Math.sin(bs) - (ph.b || 1.32) * yr, sp * Math.cos(bs))) : 0; // the rear axle's slip angle, as d_car's slipR (checked against it: 0.02 rad off on average)
      const grounded = f[a + 1] - st.heightAt(f[a], f[a + 2], hint) < this.LEAD.air, thr = accS[i] < this.LEAD.brake || (accS[i] < this.LEAD.coast && beta < REV.beta && slipR < REV.slip) ? 0 : 1;
      if (i) wheel += sp * dt / 0.33;
      const wr = sp / ph.rw * fin * 60 / TAU; shT -= dt;
      if (shT <= 0 && wr * ph.gears[gear - 1] > U.upRpm && gear < 6) { gear++; shT = U.shiftT; R.snd.push({ t, a: 'shift', v: 1 }); }
      else if (shT <= 0 && wr * ph.gears[gear - 1] < U.downRpm && gear > 1 && wr * ph.gears[gear - 2] < U.upRpm - 600) { gear--; shT = U.shiftT * 0.75; R.snd.push({ t, a: 'shift', v: -1 }); }
      const slide = thr > REV.gas && sp > REV.v && (beta > REV.beta || slipR > REV.slip || (!grounded && air > POP.air)); hold = slide ? REV.hold : Math.max(0, hold - dt);
      const lim = slide || (hold > 0 && thr > REV.gas); rev = damp(rev, lim ? 1 : 0, lim ? REV.up : REV.down, dt); // as AU.revs
      if (!grounded) { air += dt; vy = (f[a + 1] - f[h + 1]) / ((i - Math.max(0, i - 1)) * dt || dt); } else { if (air > 0.25 && -vy > 2.2) R.snd.push({ t, a: 'thump', v: Math.min(-vy, 12) }); air = 0; }
      if (G.W && G.W.knHash) {
        const sn = Math.sin(f[a + 3]), cs = Math.cos(f[a + 3]);
        for (const kk of G.W.knHash.query(f[a], f[a + 2], 4, kq)) {
          if (knocked.has(kk) || kk.state !== 0) continue;
          const dx = kk.bx - kk.ax, dz = kk.bz - kk.az, L2 = dx * dx + dz * dz;
          const hit = [1.35, 0, -1.35].some(off => { const cx = f[a] + sn * off, cz = f[a + 2] + cs * off, u = L2 > 0 ? clamp(((cx - kk.ax) * dx + (cz - kk.az) * dz) / L2, 0, 1) : 0, ex = cx - (kk.ax + dx * u), ez = cz - (kk.az + dz * u); return ex * ex + ez * ez < (0.95 + kk.rad) ** 2; });
          if (!hit) continue;
          knocked.add(kk); const r = () => Math.random() - 0.5;
          R.ev.push({ kind: 'knock', t, k: kk, v: [vx * 1.05 + r() * 2, 2 + sp * 0.12 + Math.random() * 2, vz * 1.05 + r() * 2, r() * 10, r() * 6, r() * 10] }); R.snd.push({ t, a: 'knock', v: kk.kind });
        }
      }
      b[p] = f[a]; b[p + 1] = f[a + 1]; b[p + 2] = f[a + 2]; b[p + 3] = f[a + 3]; b[p + 4] = f[a + 4]; b[p + 5] = f[a + 5];
      b[p + 6] = sp > 2 ? clamp(Math.atan(2.5 * yr / sp), -0.5, 0.5) : 0; b[p + 7] = wheel; b[p + 8] = 0; b[p + 9] = sp; b[p + 10] = acc < -5 ? 1 : 0;
      b[p + 11] = lerp(Math.max(ph.idle || 950, Math.min(U.redline, wr * ph.gears[gear - 1])), U.redline, rev); b[p + 12] = slipR; b[p + 13] = sf === 'tarmac' ? 0 : sf === 'snow' || sf === 'ice' ? 2 : 1; b[p + 14] = q ? q.i : -1;
      b[p + 15] = thr; b[p + 16] = RV_SURF.indexOf(sf); b[p + 17] = grounded ? 1 : 0; // the gas from speeding up (full in a slide), in the air from the height
      b[p + 18] = grounded && sp > 2 && slipR > 0.15 ? 1 : 0; // skid marks from the slide, as emitCarFx's test (no handbrake in a ghost)
    }
    this.lead = T; this.begin(); return true;
  },
  /* A ghost's poses (GH_F floats each, GHOST_HZ a second) made smooth for watching: they are whole centimetres (5 cm steps
     at the usual scale) and joined by straight lines 20 times a second, so the car's speed and heading, which the cameras
     follow, jumped at every sample and shook with the rounding (the car's sideways acceleration from frame to frame 40
     m/s² on average, its vertical 23). Each stretch between jumps (a respawn: the same test as pose()'s cut) and kinks (KINK m/s gained or lost in
     a sample: a crash, the helicopter's cage) is smoothed by a binomial kernel (SMOOTH: weights, a spread of about one sample) and filled in UP times as finely by a
     Catmull-Rom spline through the smoothed poses, so speed and heading change smoothly; the angles are unwrapped first.
     Returns { f, n } in the same layout, at GHOST_HZ * UP */
  UP: 3, SMOOTH: [1, 4, 6, 4, 1], KINK: 20,
  smooth(f0, n0) {
    const F = GH_F, U = this.UP, W = this.SMOOTH, hw = W.length >> 1, dt = 1 / GHOST_HZ, src = Float64Array.from(f0);
    for (const k of [3, 4, 5]) for (let i = 1; i < n0; i++) src[i * F + k] = src[(i - 1) * F + k] + wrapA(src[i * F + k] - src[(i - 1) * F + k]);
    const brk = (i) => Math.hypot(src[i * F] - src[(i - 1) * F], src[i * F + 2] - src[(i - 1) * F + 2]) > 6 + 110 * dt; // a jump between i - 1 and i
    // a kink at i: the speed changes by more than KINK m/s in a sample (a crash, the helicopter's cage), kept sharp
    const kink = (i) => Math.hypot(...[0, 1, 2].map(k => src[(i + 1) * F + k] - 2 * src[i * F + k] + src[(i - 1) * F + k])) > this.KINK * dt;
    const out = new Float32Array(((n0 - 1) * U + 1) * F); let m = 0, shared = false;
    for (let a = 0; a < n0;) {
      let b = a + 1, k2 = false; while (b < n0 && !brk(b)) { if (b + 1 < n0 && kink(b)) { k2 = true; b++; break; } b++; } // this stretch: a .. b - 1 (a kink ends it and starts the next)
      const L = b - a, sm = new Float64Array(L * F);
      for (let i = 0; i < L; i++) for (let k = 0; k < F; k++) {
        const h = Math.min(hw, i, L - 1 - i); let sum = 0, ws = 0; // a window as wide either side, so a stretch's ends stay where they were
        for (let q = -h; q <= h; q++) { sum += W[q + hw] * src[(a + i + q) * F + k]; ws += W[q + hw]; }
        sm[i * F + k] = sum / ws;
      }
      const P = (i, k) => sm[clamp(i, 0, L - 1) * F + k];
      for (let i = 0; i < L; i++) for (let u = 0; u < (i < L - 1 ? U : 1); u++) {
        if (shared && !i && !u) continue; // a kink's own pose: the last stretch's
        const t = u / U, t2 = t * t, t3 = t2 * t;
        for (let k = 0; k < F; k++) { const p0 = P(i - 1, k), p1 = P(i, k), p2 = P(i + 1, k), p3 = P(i + 2, k); out[m * F + k] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3); }
        m++;
      }
      // a jump keeps its gap: the next stretch starts a whole sample later, as in the ghost (pose() cuts there)
      if (b < n0 && !k2) { for (let r = 1; r < U; r++) { out.copyWithin(m * F, (m - 1) * F, m * F); m++; } }
      shared = k2; a = k2 ? b - 1 : b;
    }
    for (let i = 0; i < m; i++) for (const k of [3, 4, 5]) out[i * F + k] = wrapA(out[i * F + k]);
    return { f: out.subarray(0, m * F), n: m };
  },
  begin() {
    const R = this.rec;
    this.from = G.state; this.on = true; this.playing = true; this.speed = 0; this.focus = 0; this.snap = true; this.tv = new Map(); this.under = null; this.log = G.W.knockLog; this.ends = new Map();
    for (const k of G.W.knock) if (k.state) this.ends.set(k, { x: k.x, y: k.y, z: k.z, q: k.q.clone() });
    this.list = [...R.cars.values()];
    for (const T of this.list) {
      if (T.id === 'me') T.mesh = G.carMesh;
      else if (T.cm) T.mesh = T.cm; // a rival's own car
      else { T.mesh = buildCarFor(T.key, CAMP.colorsOf(T.key, T.skin)); T.own = true; T.mesh.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); GFX.scene.add(T.mesh.root); }
      T.cr = null; T.s = {}; T.vx = T.vz = 0; T.dust = 0;
    }
    this.flame = 0; this.shiftT = 0; this.airT = 0;
    DAMAGE.restore(G.carMesh);
    if (typeof MP !== 'undefined') for (const o of MP.wrecks) o.visible = false;
    G.rp = { full: true, f: 0, n: 1, t: 9, rate: 1 };
    RVL.on(); // its own light (g9r_light)
    AU.musicLevel(this.MUSIC); // the music under the run's own sound
    const any = document.activeElement; if (any && any.blur) any.blur();
    breakSkid(); setState('replay');
    $('rvCar').hidden = this.list.length < 2 && !this.lead; $('rvSlide').max = String(this.t1() - this.t0()); // (rvCar: the leader's name, watching them)
    this.seek(this.t0()); this.ui();
  },
  // back: to the results (or the pause card), unless something else is taking over (a new run, the menu)
  close(back) {
    if (!this.on) return;
    RVL.off(); AU.musicLevel(1); this.on = false; document.body.classList.remove('rv'); GFX.cam.near = 1; GFX.cam.updateProjectionMatrix(); // the bonnet camera's near plane
    for (const T of this.list) {
      if (T.id === 'me' || T.own) DAMAGE.restore(T.mesh);
      if (T.crane) { CRANE.drop(T.crane); T.crane = null; }
      if (T.own) { GFX.scene.remove(T.mesh.root); T.mesh.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); T.own = false; }
      T.mesh = null;
    }
    this.list = [];
    if (G.W) { G.W.resetDynamic(); G.W.knockLog = this.log; if (this.rec) this.rec.logN = this.log.length; }
    if (typeof MP !== 'undefined') for (const o of MP.wrecks) o.visible = true;
    G.rp = null; GFX.bars = 0; G.camDist = null; G.camT.set(G.car.x, G.car.y, G.car.z); G.camYaw = G.car.yaw; resetFx();
    if (this.lead) { this.lead = null; this.rec = null; G.carMesh.root.visible = true; if (back) { toTitle(); renderTitle(); } return; } // back to the title it came from
    if (back) { setState(this.from); setTimeout(() => { const b = $(this.from === 'results' ? 'resReplay' : 'pReplay'); if (b && !b.hidden) b.focus({ preventScroll: true }); }, 50); }
  },

  /* ---------- playing ---------- */
  t0() { return this.rec.S[0]; }, t1() { return this.rec.S[(this.rec.n - 1) * RV_S]; },
  // the sample before t, and how far to the next one
  at(t) {
    const R = this.rec, S = R.S; let a = 0, b = R.n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (S[m * RV_S] <= t) a = m; else b = m; }
    if (R.n < 2) return [0, 0]; const ta = S[a * RV_S], tb = S[b * RV_S]; return [a, clamp((t - ta) / Math.max(1e-4, tb - ta), 0, 1)];
  },
  // car T's pose at t into o; false when it wasn't there. A jump (a respawn) or a gap in the recording isn't smoothed over
  pose(T, t, o) {
    const [i, u0] = this.at(t), S = this.rec.S, b = T.b, p = i * RV_F, q = Math.min(i + 1, this.rec.n - 1) * RV_F; let u = u0;
    if (b[p] !== b[p]) return false;
    const dtS = S[q / RV_F * RV_S] - S[i * RV_S]; let cut = b[q] !== b[q] || dtS > 0.5 || Math.hypot(b[q] - b[p], b[q + 2] - b[p + 2]) > 6 + 110 * dtS;
    if (cut) u = 0;
    const L = (k) => u ? lerp(b[p + k], b[q + k], u) : b[p + k], A = (k) => u ? b[p + k] + wrapA(b[q + k] - b[p + k]) * u : b[p + k];
    o.x = L(0); o.y = L(1); o.z = L(2); o.yaw = A(3); o.roll = A(4); o.pitch = A(5); o.steer = L(6); o.wheel = L(7); o.susp = L(8); o.speed = L(9); o.brake = L(10); o.rpm = L(11); o.slip = b[p + 12]; o.surf = b[p + 13]; o.hint = b[p + 14]; o.thr = L(15); o.snd = b[p + 16]; o.gr = b[p + 17];
    const h = cut || !dtS ? 0 : 1 / dtS; o.vx = h ? (b[q] - b[p]) * h : 0; o.vy = h ? (b[q + 1] - b[p + 1]) * h : 0; o.vz = h ? (b[q + 2] - b[p + 2]) * h : 0; o.cut = cut;
    return true;
  },
  // one frame: move the timeline, take what happened since, pose everything; returns my own car's pose
  play(dt) {
    const R = this.rec, t1 = this.t1(), held = !this.playing || this.drag;
    this.rate = held ? 0 : RV_SPEEDS[this.speed];
    const was = this.t; let t = this.want != null ? this.want : was + dt * this.rate;
    const jump = this.want != null; this.want = null;
    if (t >= t1) { t = t1; this.playing = false; }
    this.t = t = Math.max(this.t0(), t);
    const [i, u] = this.at(t), S = R.S, o = i * RV_S, e = Math.min(i + 1, R.n - 1) * RV_S, cv = (k) => { const a = S[o + k], b = S[e + k]; return Math.abs(b - a) > 0.5 || b < a ? a : lerp(a, b, u); };
    const clk = cv(4); G.rpEndTime = cv(1); G.rpOwnEnd = clk; G.rp.rate = this.rate; this.trk = cv(2); this.runT = cv(3); // clk: my own clock, which the ice runs on
    const seek = jump || Math.abs(clk - (this.clk == null ? clk : this.clk)) > 1.2 || clk < (this.clk || 0) - 0.02; this.clk = clk;
    for (const T of this.list) { const had = T.here; T.here = this.pose(T, t, T.s); if (T.here && (!had || jump)) T.fresh = true; }
    const F = this.list[this.focus]; if (F && !F.here) { const k = this.list.findIndex(T => T.here); if (k >= 0) { this.focus = k; this.snap = true; } }
    if (jump) this.snap = true;
    this.damage(was, jump); this.world(was, jump); this.skids(was, jump); if (seek) this.ice(clk);
    const f = this.list[this.focus].s; this.fpose = f; this.fpos.set(f.x, f.y, f.z); this.fvel.set(f.vx, f.vy, f.vz); this.fhint = f.hint;
    this.sounds(was, t, jump, dt); this.airT = f.gr > 0.5 ? 0 : this.airT + dt * this.rate;
    if (f.cut && this.rate) this.snap = this.snap || Math.hypot(f.x - this.lastX, f.z - this.lastZ) > 8;
    if (Math.hypot(f.x - this.lastX, f.z - this.lastZ) > 25) this.snap = true;
    this.lastX = f.x; this.lastZ = f.z;
    this.ui();
    return (this.list.find(T => T.id === 'me') || this.list[this.focus]).s; // (watching the leader: theirs, and G.carMesh is hidden in others)
  },
  // my car's one-shots between was and t (R.snd, in time order), as the replay passes them; not across a jump. The flames
  // always show on my car; the sounds play while it is the car watched
  sounds(was, t, jump, dt) {
    const E = this.rec.snd, mine = this.list[this.focus].id === 'me' || !!this.lead; this.flame = 0; this.shiftT = Math.max(0, this.shiftT - dt * this.rate);
    // the leader's misfires: from the revs and gas worked out of their ghost (watch), as the game's own run makes them
    // (AU.popStep; g_game leaves it alone in the replay); their flames on the leader's car (popStep in g4_extras)
    if (this.lead && !jump && this.rate && this.fpose) {
      const p = this.fpose, d = dt * this.rate, pp = AU.popStep(d, p.rpm, p.thr || 0, !!this.lead.here, Math.max(roadTight(G.st, p.hint), AU.jumpQ(this.crowdCar(), d, true)), this.lead.key);
      AU.pops.length = 0; if (pp > 0) this.flame = pp;
    }
    if (jump || !(t > was) || !E.length) return;
    let a = 0, b = E.length; while (a < b) { const m = (a + b) >> 1; if (E[m].t <= was) a = m + 1; else b = m; }
    for (let i = a; i < E.length && E[i].t <= t; i++) {
      const e = E[i], v = e.v;
      if (e.a === 'flame') { this.flame = Math.max(this.flame, v); continue; }
      if (!mine) continue;
      if (e.a === 'pop') AU.pop(v[0], v[1]); else if (e.a === 'shift') { AU.shift(v > 0); this.shiftT = TUNE.v.shiftT; }
      else if (e.a === 'thump') AU.thump(v); else if (e.a === 'bump') AU.bump(v[0], v[1]); else if (e.a === 'knock') AU.knock(v);
    }
  },
  // what the engine and tyres sound like now (AU.update): the car being watched, as recorded
  heard() {
    const T = this.list[this.focus], p = this.fpose; if (!T || !p) return null;
    return { car: T.key || (T.mesh && T.mesh.key) || G.carKey, rpm: p.rpm, throttle: p.thr || 0, speed: p.speed, surface: RV_SURF[p.snd] || 'gravel', grounded: p.gr !== 0, slip: p.slip || 0, active: !!this.rate && !!T.here && !flightCarried(), shift: this.shiftT > 0, stage: true };
  },
  // the car being watched, for the crowd (crowdMood in g_game: where it is, how fast, in the air)
  crowdCar() {
    const p = this.fpose, C = this.cc || (this.cc = { tumble: null, beta: 0, speed() { return this.v; } });
    C.x = p.x; C.z = p.z; C.yaw = p.yaw; C.v = p.speed; C.hint = Math.max(0, p.hint); C.grounded = p.gr !== 0; C.airT = this.airT; return C;
  },
  put(T, p) {
    const cm = T.mesh; cm.root.position.set(p.x, p.y, p.z); _e.set(p.pitch, p.yaw, p.roll, 'YXZ'); cm.root.rotation.copy(_e);
    cm.body.position.y = p.susp * 0.6; cm.pivots.forEach(v => { v.rotation.y = p.steer; }); cm.wheels.forEach(w => { w.rotation.x = p.wheel; });
    if (T.id !== 'me') { if (cm.mHead) cm.mHead.emissiveIntensity = GFX.nightF * 1.4; if (cm.mTail) cm.mTail.emissiveIntensity = GFX.nightF * 0.9 + p.brake * 1.2; }
  },
  // everyone but me (poseCar draws mine), and the cranes; after the game has posed its own
  others(dt) {
    if (this.lead) G.carMesh.root.visible = false; // poseCar put your car on the leader's line
    for (const T of this.list) {
      if (T.id !== 'me') { T.mesh.root.visible = !!T.here; if (T.here) this.put(T, T.s); }
      let L = null; for (const q of this.rec.lifts) if (q.id === T.id && this.t >= q.t && this.t < q.t + CRANE_T) L = q;
      if (L && T.here) { if (!T.crane) T.crane = CRANE.build(); CRANE.place(T.crane, L.base); CRANE.draw(T.crane, this.t - L.t, L.top, T.mesh.root); } else if (T.crane) T.crane.g.visible = false;
      if (T.here && this.rate) this.dust(T, dt * this.rate);
    }
  },
  quiet(fn) { const c = AU.clatter, p = AU.personHit; AU.clatter = AU.personHit = () => { }; try { fn(); } finally { AU.clatter = c; AU.personHit = p; } },
  // dents and flying parts: each car as its last crash before now left it, or whole
  damage(was, jump) {
    for (const T of this.list) {
      if (T.id !== 'me' && !T.own) continue;
      let c = null; for (const e of this.rec.ev) if (e.id === T.id && e.t <= this.t) c = e.kind === 'crash' ? e : e.kind === 'repair' ? null : c;
      if (c === T.cr && !(c && jump)) { if (c) { DAMAGE.update(T.mesh, this.dtR || 0, G.st); } continue; }
      DAMAGE.restore(T.mesh); T.cr = c; if (!c) continue;
      // at the crash's own spot, then on to now: the parts fly the same way every time (the crash's seed)
      const age = this.t - c.t, live = !jump && age < 0.5, o = {};
      if (this.pose(T, c.t, o)) this.put(T, o);
      const wet = c.mat === 'water'; // a car that went into the water sank whole (crash in g_game)
      const go = () => { if (wet) return; DAMAGE.apply(T.mesh, c.info, 1); DAMAGE.shatter(T.mesh, c.info, { x: c.info.vx, z: c.info.vz }, GFX.scene); const sm = T.mesh.dmg.smoke; T.mesh.dmg.smoke = 0; for (let s = Math.min(age, 6); s > 0; s -= 1 / 30) DAMAGE.update(T.mesh, Math.min(s, 1 / 30), G.st); T.mesh.dmg.smoke = Math.max(0, sm - age); };
      if (live) { go(); if (wet) splash(o.x, o.y, o.z, 0, 0, 30, 1.6); if (this.playing && Math.hypot(o.x - this.fpos.x, o.z - this.fpos.z) < 120) { if (wet) AU.splash && AU.splash(1); else AU.crash(c.imp || 15, c.info.sev, c.mat || null); } } else this.quiet(go);
    }
  },
  // cones, hay and people: on cue, or after a jump as they were by then
  world(was, jump) {
    const W = G.W;
    const knock = (e) => { const k = e.k, h = k.home; k.x = h.x; k.y = h.y; k.z = h.z; k.q.copy(h.q); k.state = 1; k.t = 0; k.vx = e.v[0]; k.vy = e.v[1]; k.vz = e.v[2]; k.w.set(e.v[3], e.v[4], e.v[5]); };
    const person = (e) => { const s = W.spect[e.k.i]; if (!s) return; knockPose(s, e.k, !!e.k.again); knockStart(W, s, e.k.m, e.k.i); if (!W.downIdx.includes(e.k.i)) W.downIdx.push(e.k.i); };
    if (!jump) { for (const e of this.rec.ev) if (e.t > was && e.t <= this.t) { if (e.kind === 'knock') knock(e); else if (e.kind === 'person') person(e); } return; }
    W.resetDynamic(); // everything standing again
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    this.quiet(() => {
      for (const e of this.rec.ev) {
        if (e.t > this.t) continue; const age = this.t - e.t;
        if (e.kind === 'knock') { const end = this.ends.get(e.k); if (age < 4 || !end) knock(e); else { const k = e.k; k.x = end.x; k.y = end.y; k.z = end.z; k.q.copy(end.q); k.state = 2; p.set(k.x, k.y, k.z); m.compose(p, k.q, one); k.mesh.setMatrixAt(k.idx, m); k.mesh.instanceMatrix.needsUpdate = true; } }
        else if (e.kind === 'person') { person(e); const s = W.spect[e.k.i]; if (s) for (let q = Math.min(age, 5); q > 0 && s.down; q -= 1 / 30) knockStep(W, s, [], 1 / 30, e.k.i, true); }
      }
    });
    W.updateSpectMatrices();
  },
  // thin ice and cracks after a jump in the clock: whole, then broken as it was by now (the live run's entry is found
  // again from my car's way onto it)
  ice(clk) {
    const ti = G.st.thinIce; iceStep.lastT = clk; if (!(ti && ti.S) && !G.W.iceCracks) return;
    iceReplayStart(ti); if (!ti || !ti.S) return;
    ti.tEnter = null; ti.tCaught = null;
    const R = this.rec, T = this.list.find(q => q.id === 'me') || this.list[this.focus], [i0] = this.at(this.t), sAt = (i) => T.b[i * RV_F + 14] * DS;
    if (!(sAt(i0) > ti.s0 + 1) || sAt(i0) > ti.s1 + 60) return;
    let i = i0; while (i > 0 && sAt(i - 1) > ti.s0 + 1 && sAt(i - 1) < sAt(i) + 6 && R.S[(i - 1) * RV_S + 4] <= R.S[i * RV_S + 4] + 0.02) i--;
    const back = sAt(i) > ti.s0 + 12; // put back on the ice, not driven onto it
    ti.tEnter = R.S[i * RV_S + 4] + (back ? ICE.grace : 0); ti.floor0 = back ? sAt(i) - ICE.relag : ti.s0 - ICE.lag; ti.front = ti.floor0; ti.hist = [];
    for (let k = Math.max(i, i0 - Math.ceil(ICE.tau * (R.hz || this.HZ))); k <= i0; k += 2) ti.hist.push(R.S[k * RV_S + 4], sAt(k));
    ti.lastS = sAt(i0);
  },
  /* Skid marks, as the run laid them: my car's (or the leader's) wherever its samples say it was sliding (RV_F's last
     field), laid sample by sample as the replay passes them, so they don't depend on the frame rate or the speed it
     plays at. After a jump in the timeline they are laid again from the start up to now (the oldest go first, as live:
     GFX.skidP's ring) */
  skids(was, jump) {
    const R = this.rec, S = R.S;
    let i0 = jump ? -1 : this.at(was)[0], i1 = this.at(this.t)[0]; if (S[i1 * RV_S] > this.t) i1--;
    if (jump) { clearSkid(); for (const T of this.list) T.sk = [null, null]; }
    if (i1 <= i0) return;
    for (const T of this.list) {
      if (T.id !== 'me' && T !== this.lead) continue; const b = T.b, L = T.sk || (T.sk = [null, null]);
      for (let i = i0 + 1; i <= i1; i++) { const p = i * RV_F; if (b[p + 18] === 1) skidPair(b[p], b[p + 2], b[p + 3], b[p + 14], L); else L[0] = L[1] = null; }
    }
  },
  dust(T, dt) {
    const p = T.s; if (p.speed < 4 || p.cut) return; const gy = G.st.heightAt(p.x, p.z, p.hint); if (p.y - gy > 0.5) return;
    const snow = p.surf === 2 || G.st.biome.key === 'taiga', slip = p.slip;
    T.dust += (p.surf ? p.speed + slip * 55 : slip > 0.28 ? slip * 40 : 0) * TUNE.v.dustMul * dt; let n = 0;
    _dc.copy(col(p.surf ? (snow ? '#f3f6f7' : G.st.biome.dust) : '#d9d6d0')).multiplyScalar(lerp(1, 0.25, GFX.nightF));
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
    while (T.dust >= 1) { T.dust -= 1; if (n++ > 5) { T.dust = 0; break; } const d = Math.random() < 0.5 ? 1 : -1; emitDust(p.x - sn * 1.5 - cs * 0.85 * d, p.y + 0.3, p.z - cs * 1.5 + sn * 0.85 * d, -p.vx * 0.12 + (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.9, -p.vz * 0.12 + (Math.random() - 0.5) * 1.4, 0.9, 3.6, 1.6 + Math.random(), 0.25, _dc, 0); }
  },

  /* ---------- the cameras ---------- */
  // where a trackside camera stands for a stretch of road: the clearest of a few spots either side of its middle
  tvSpot(seg) {
    const c = this.tv.get(seg); if (c) return c;
    const st = G.st, i0 = clamp(Math.round((seg + 0.55) * this.TV / DS), 2, st.N - 3), hw = st.edge ? st.edge(i0) : st.half; let best = null, bs = -1e9;
    for (const side of [1, -1]) for (const al of [-8, 0, 8]) for (const off of [5, 9, 14]) for (const up of [2, 5]) {
      const i = clamp(i0 + al, 2, st.N - 3), [x, z] = st.posAt(i, side, hw + off), y = Math.max(st.terrainAt(x, z), st.Y[i] - 2) + up; let s = -Math.abs(off - 9) * 0.25 - (up > 2 ? 1 : 0);
      for (const q of G.W.colliders.query(x, z, 2, [])) s -= q.t === 'c' ? (Math.hypot(q.x - x, q.z - z) < q.r + 1.5 ? 8 : 0) : 8;
      for (const d of [-16, -8, 0, 8, 16]) { const j = clamp(i0 + d, 2, st.N - 3); s -= losBlocked(x, y, z, st.X[j], st.Y[j] + 0.9, st.Z[j]) * 2; }
      if (st.roadDist(x, z) < hw + 2) s -= 12; // on another stretch of the road
      if (s > bs) { bs = s; best = [x, y, z]; }
    }
    const out = { p: best, s: bs }; this.tv.set(seg, out); return out;
  },
  /* A stage's own trackside spot for a stretch of road (W.tvSpots: { a, b, p, solid }, road samples a..b, p the camera's
     [x, y, z]; the Zürich map's inside the ETH Link's hall): used for that stretch in place of tvSpot, never lifted off the
     ground, and with solid a hall's roof (a W.decks entry with hall) stays solid over it while it films (layersStep), and its
     gloom follows the camera in (setpieceStep) */
  tvFixed(h) { const L = G.W && G.W.tvSpots; if (!L || !(h >= 0)) return null; for (const q of L) if (h >= q.a && h <= q.b) return q; return null; },
  /* The bonnet camera (car coordinates: y up from the ground, z forward): on the bonnet just ahead of the windscreen's
     foot, looking down the road over the nose. shape.deck gives the bonnet's height and middle and its slope (the nose
     lower): the camera sits 0.45 m behind that middle, `up` above the bonnet there, and looks `dip` below its own
     height 14 m ahead. Cars with a lamp pod on the nose sit higher, so the pod stays low in the picture (BONNET);
     A car can be given its spot outright (z, y):
     the Meridian's lamp pod stands up off its short bonnet, and from just behind it the pod was a box filling the view,
     so its camera sits at the foot of the windscreen, over the whole bonnet with the pod at its end. NEAR is the camera's near plane
     meanwhile: the game's 1 m cut the bonnet away, and the old spot (the same for every car) was inside the cabin. */
  NEAR: 0.05,
  MUSIC: 0.35, // the music's share while a replay plays (Hanno, 2026-12-08: at full level it drowned the run)
  BONNET: { seiza: { up: 0.36, dip: 0 }, piuma: { up: 0.3, dip: 0 }, fjord: { up: 0.34, dip: 0 }, meridian: { z: 0.55, y: 1.36, dip: 0.45 } },
  bonnetSpot(mesh) {
    const S = mesh.shape || {}, o = Object.assign({ up: 0.2, dip: 0.15 }, this.BONNET[mesh.key]);
    if (!S.deck) return { z: -0.3, y: (S.bodyY || 0.42) + 0.62, dip: 0.5 };
    if (o.z != null) return { z: o.z, y: o.y, dip: o.dip };
    const [h, m, sl] = S.deck, z = m - 0.45;
    return { z, y: h + (m - z) * Math.tan(sl) + o.up, dip: o.dip };
  },
  cam(dt) {
    const p = this.fpose, cam = GFX.cam, st = G.st, TV = TUNE.v, snap = this.snap; this.snap = false;
    let kind = RV_CAMS[this.camK][0];
    const cine = kind === 'cine', shot = Math.floor(this.t / this.SHOT);
    if (snap || (cine && shot !== this.shot)) RVL.cut(); this.shot = shot; // a cut: the exposure finds the new shot quickly (g9r_light)
    if (cine) kind = ['track', 'lead', 'orbit', 'chase', 'track', 'heli'][shot % 6];
    let fixed = null;
    if (kind === 'track') { const h = p.hint, seg = h >= 0 ? Math.floor(h * DS / this.TV) : -1; fixed = this.tvFixed(h); const T = fixed || (seg >= 0 ? this.tvSpot(seg) : null); if (!T || Math.hypot(T.p[0] - p.x, T.p[2] - p.z) > 90) { kind = 'heli'; fixed = null; } }
    const was = this.under; this.under = fixed && fixed.solid ? fixed : null; if (!was !== !this.under) G.tunK = this.under ? 1 : 0; // a cut into or out of the hall: its gloom with it, not faded in
    const sp = p.speed, vl = Math.hypot(p.vx, p.vz), k = (r) => snap ? 1 : 1 - Math.exp(-dt * Math.max(0.25, this.rate) * r);
    const vf = p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw), dir = vl > 3 && vf > -1 ? Math.atan2(p.vx, p.vz) : p.yaw;
    this.yaw = snap ? dir : this.yaw + wrapA(dir - this.yaw) * k(kind === 'drive' ? TV.camYawSmooth : 5);
    let fov = TV.fov, blur = 0.35, near = 1; const look = _v;
    if (kind === 'drive') { // the driving camera's own numbers
      const lead = clamp(sp * TV.camLead, 0, TV.camLeadMax), hx = vl > 1 ? p.vx / vl : Math.sin(p.yaw), hz = vl > 1 ? p.vz / vl : Math.cos(p.yaw), T = this.ct || (this.ct = new THREE.Vector3());
      const tx = p.x + hx * lead, ty = p.y + TV.camLift, tz = p.z + hz * lead, kk = k(TV.camSmooth); T.x += (tx - T.x) * kk; T.z += (tz - T.z) * kk; T.y += (ty - T.y) * k(TV.camSmoothY);
      const D = TV.camDist + clamp(sp, 0, 45) * TV.camZoom; this.cd = snap || !this.cd ? D : this.cd + (D - this.cd) * k(TV.camDistSmooth);
      const cp = Math.cos(TV.camPitch) * this.cd; cam.position.set(T.x - Math.sin(this.yaw) * cp, T.y + Math.sin(TV.camPitch) * this.cd, T.z - Math.cos(this.yaw) * cp); look.copy(T); blur = 1;
    } else if (kind === 'track') { const q = (fixed || this.tvSpot(Math.floor(p.hint * DS / this.TV))).p, d = Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); cam.position.set(q[0], q[1], q[2]); fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(5.5 / d)), 12, 55); look.set(p.x, p.y + 0.8, p.z); }
    else if (kind === 'lead') { const a = this.yaw + 0.35; cam.position.set(p.x + Math.sin(a) * 9, p.y + 1.8, p.z + Math.cos(a) * 9); fov = 42; look.set(p.x, p.y + 0.7, p.z); }
    else if (kind === 'orbit') { const a = this.t * 0.35; cam.position.set(p.x + Math.sin(a) * 10, p.y + 3.4, p.z + Math.cos(a) * 10); fov = 40; look.set(p.x, p.y + 0.6, p.z); }
    else if (kind === 'heli') { const a = this.yaw + 2.6 + Math.sin(this.t * 0.2) * 0.4; cam.position.set(p.x + Math.sin(a) * 26, p.y + 20, p.z + Math.cos(a) * 26); fov = 32; look.set(p.x, p.y + 0.6, p.z); }
    else if (kind === 'bonnet') { // fixed to the car
      const B = this.bonnetSpot(this.list[this.focus].mesh); _e.set(p.pitch, p.yaw, p.roll, 'YXZ'); const q = this.q || (this.q = new THREE.Quaternion()); q.setFromEuler(_e);
      cam.position.set(0, B.y, B.z).applyQuaternion(q); cam.position.x += p.x; cam.position.y += p.y; cam.position.z += p.z; look.set(0, B.y - B.dip, B.z + 14).applyQuaternion(q); look.x += p.x; look.y += p.y; look.z += p.z; fov = 62; blur = 0.15; near = this.NEAR;
    } else { cam.position.set(p.x - Math.sin(this.yaw) * 7.2, p.y + 2.5, p.z - Math.cos(this.yaw) * 7.2); fov = 52; look.set(p.x + Math.sin(this.yaw) * 4, p.y + 1, p.z + Math.cos(this.yaw) * 4); }
    if (kind !== 'drive' && kind !== 'bonnet' && !fixed) { const g = st.terrainAt(cam.position.x, cam.position.z) + 0.6; if (cam.position.y < g) cam.position.y = g; }
    if (cam.fov !== fov && GFX.dust) GFX.dust.material.uniforms.uScale.value = (GFX.H || 600) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); cam.lookAt(look);
    RVL.k = RVL.K[kind] != null ? RVL.K[kind] : 1;
    G.camT.copy(this.fpos); G.camLook = 0;
    GFX.post.strength = damp(GFX.post.strength, blur * TV.tiltShift, 4, dt); GFX.post.width = damp(GFX.post.width, 0.17, 2, dt);
  },

  /* ---------- the bar ---------- */
  seek(t) { this.want = clamp(t, this.t0(), this.t1()); },
  toggle() { if (!this.playing && this.t >= this.t1() - 0.02) this.seek(this.t0()); this.playing = !this.playing; },
  nextSpeed() { this.speed = (this.speed + 1) % RV_SPEEDS.length; },
  nextCam() { this.camK = (this.camK + 1) % RV_CAMS.length; this.snap = true; },
  nextCar() { const n = this.list.length; for (let k = 1; k <= n; k++) { const j = (this.focus + k) % n; if (this.list[j].here) { this.focus = j; break; } } this.snap = true; },
  ui() {
    if (!this.on) return; document.body.classList.add('rv');
    const f = (s) => { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }, t = this.t - this.t0(), T = this.t1() - this.t0(), set = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
    const b = $('rvPlay'), pl = this.playing ? 'Stop' : 'Play'; if (b.dataset.s !== pl) { b.dataset.s = pl; b.setAttribute('aria-label', pl); }
    if (!this.drag) $('rvSlide').value = String(t); $('rvSlide').style.setProperty('--p', (T > 0 ? t / T * 100 : 0).toFixed(2) + '%'); $('rvSlide').setAttribute('aria-valuetext', f(t));
    set('rvTime', f(t) + ' / ' + f(T)); set('rvSpeed', RV_SPEEDS[this.speed] + '×'); set('rvCam', RV_CAMS[this.camK][1]); set('rvCar', this.list[this.focus] ? this.list[this.focus].name : '');
  },
  key(e) {
    const c = e.code, hit = { Space: () => { if (!e.repeat) this.toggle(); }, Escape: () => this.close(true), ArrowLeft: () => this.seek((this.want != null ? this.want : this.t) - this.SKIP), ArrowRight: () => this.seek((this.want != null ? this.want : this.t) + this.SKIP), KeyC: () => { if (!e.repeat) this.nextCam(); }, KeyV: () => { if (!e.repeat) this.nextCar(); }, KeyX: () => { if (!e.repeat) this.nextSpeed(); }, KeyM: () => { if (!e.repeat) toggleMute(); } }[c];
    if (c === 'Tab' || c === 'Enter') return; // the buttons, by keyboard
    if (hit) { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); hit(); } }
  },
  wire() {
    const on = (id, fn) => { $(id).onclick = (e) => { fn(); if (e.detail) $(id).blur(); }; };
    const open = () => withLoader(() => this.open(), 'Replay'); /* its light takes a moment to build */ on('resReplay', open); on('pReplay', open);
    on('rvPlay', () => this.toggle()); on('rvSpeed', () => this.nextSpeed()); on('rvCam', () => this.nextCam()); on('rvCar', () => this.nextCar()); on('rvExit', () => this.close(true));
    const s = $('rvSlide'); s.onpointerdown = () => { this.drag = true; }; s.oninput = () => { if (this.on) this.seek(this.t0() + +s.value); };
    const up = () => { if (this.drag) { this.drag = false; s.blur(); } }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },
};

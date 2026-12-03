/* ============================================================
   Lab experiment "nitro": the Kaze GT, a light-blue 70s Japanese street racer (an homage, no badges) that is more fun
   than real. Only in the Lab tab, only while this experiment is on (CARS.kaze.lab); never a rival (RIVAL_MODELS is
   fixed before this file loads). The Cuneo and every other car are untouched: everything here acts only while the
   Kaze is the car.
   - Its own drift (NX.d), not the game's: once a slide starts the tyres stop deciding, so it neither spins nor
     straightens by itself and needs no correcting. The steering sets two things, both read from where the wheel is
     (not added up over time): the angle of the slide (kzAngle with the wheel straight, kzAngleIn held into the turn,
     kzAngleOut countersteered; the body swings to it on a critically damped spring of kzAngleT s, so it never
     overshoots) and the line, how hard the slide turns (kzPull g, kzPullIn, kzPullOut; less on slippery ground).
     Let go of the wheel and the car holds its angle and its arc. The throttle keeps the speed up (kzDriftAcc), off it
     the slide scrubs speed (kzDriftDrag), the brakes and handbrake slow it. Countersteer held kzExitT s straightens
     it and hands the car back to its tyres; so do a contact, a jump longer than NX.AIR s and speeds under kzExitV.
     A slide starts with the handbrake and a steer, a flick (steering hard off the throttle or on the brakes above
     kzFlickV, or just after) or steering hard into a slip of kzEntrySlip on the throttle. Out of a slide the tyres
     drive it (HANDLING.arcade: no drift controller of the game's own, the carry swings the momentum after the nose).
   - Nitro: three tanks that fill while sliding, in proportion to how hard it slides (the sideways speed, speed times
     sin(slip): kzCharge tanks/s at 20° of slip at 80 km/h, twice that with twice the angle or speed, at most 3 times;
     about one tank for 5 s of a steady slide at 90 km/h). Shift (or the Nitro button on touch screens) burns what is in the next tank, full or not (at most one tank, at least
     NX.MIN of one): kzPush m/s² for kzDur s times that share,
     never above kzCap km/h; a press while a burst runs does nothing. Pushed through the car's step as env.boost, and
     along the slide while drifting.
   - Looks: the body leans kzLean times as far (env.lean), its spring kzSusp times as stiff, exhaust flames and a kzFov° wider view while it burns,
     a charge sound while drifting, a chime for a full tank, a whoosh and a roar for the burst.
   Every number is a slider in Settings → Lab, and J (in the Lab tab) docks them on the left while driving.
   ============================================================ */
HANDLING.arcade = {
  name: 'Arcade', hidden: true, note: 'the lab: its own steady drift (x_nitro), the tyres only outside a slide',
  carry: { k: 2.2, base: 0.75, hb: 0.4, aMax: 0.6, scrub: 0.12 },
  drift: null, // the Kaze's drift is NX.d (after each step), the game's drift controller stays out of it
};
CARS.kaze = {
  mode: 'rally', lab: 'nitro', noRival: true, name: 'Kaze GT', homage: '70s Japanese street racer', handling: 'arcade', role: 'Lab',
  feel: 'Light, eager and forgiving: it slides on a flick, catches itself, and every slide fills the nitro.',
  colors: { body: '#9cc9dc', stripe: '#2b4a63', hub: '#cfd3d6' },
  shape: { build: 'kaido', L: 4.4, W: 1.9, bodyH: 0.6, bodyY: 0.56, deck: [0.86, 1.35, 0.09], door: 0.875, roof: [1.34, -0.42], wheel: { r: 0.31, w: 0.34, x: 0.84, zf: 1.38, zr: -1.28 } },
  stats: { hp: Math.round(HP_PEAK * 0.92), mass: 1060, grip: 1.0, brake: 15, top: gearTop(5.9) },
  phys: { I: 1480, final: 5.9 },
};
CARS_BY_MODE.rally.push('kaze');

const NX = {
  pipes: [0.3, -0.3], pipeY: 1.32, pipeZ: -3.07, pipeUp: 0.55, // the mouths of the pipes (BODIES.kaido)
  MIN: 0.05, // the least of a tank a press burns
  LAT0: 22.22 * Math.sin(0.35), // the sideways speed kzCharge is given for (20° at 80 km/h)
  FLICK_T: 0.12, LIFT_T: 0.35, flickT: 0, liftT: 0, // a flick: steering hard this long, off the throttle or braking or just after
  SWING: 0.5, // the angle's two stages (the target eased, then the spring) each take this share of kzAngleT
  TOP: 45, // the throttle drives a slide on up to about this (m/s)
  AIR: 0.35, // longer in the air than this ends a slide (a hop keeps it)
  COOL: 0.35, // after a slide, this long before the next can start
  CATCH: 6, CATCH_T: 0.5, // out of a slide: the nose's swing is pulled to the path's while the slip is small, this long
  GRIP_MU: SURF.gravel.mu, // the ground the pull is given for (gravel); slippier pulls less, grippier a little more
  charge: 0, burst: 0, req: false, fullN: 0, fov: 0, chg: 0, flashT: [0, 0, 0], catchT: 0, cool: 0, d: null, hit: null,
  on() { return G.carKey === 'kaze' && LAB.on('nitro'); },
  reset() { this.charge = 0; this.burst = 0; this.req = false; this.fullN = 0; this.catchT = 0; this.flickT = 0; this.liftT = 0; this.d = null; this.cool = 0; this.endDrift(); },
  step() {
    const c = G.car, s = G.state;
    if (!this.on()) { this.burst = 0; return; }
    const V = TUNE.v, m = CARP.m * V.massMul;
    G.labLean = V.kzLean;
    // a harder suspension: the body's spring (visual, d_car) is kzSusp times as stiff, damped to match
    if (V.kzSusp !== 1) { const k = V.kzSusp - 1, d = Math.sqrt(V.kzSusp) - 1; c.suspV += (-c.susp * V.suspK * k - c.suspV * V.suspC * d) * DT; }
    if (s === 'countdown') { this.reset(); return; }
    if (s !== 'run') { this.burst = 0; this.req = false; return; }
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), vf = c.vx * sn + c.vz * cs, sp = c.speed(), b = Math.abs(c.beta);
    // out of a slide: for a moment the nose stops swinging once the slip is nearly gone (no snap the other way)
    if (this.catchT > 0 && !this.d) { this.catchT -= DT; if (b < 0.15) c.w += (c.vdirRate - c.w) * Math.min(1, NX.CATCH * DT); }
    this.hit = c.lastHit;
    let push = 0;
    // charging: sliding at speed fills the tanks one after another
    this.chg = 0;
    if (c.grounded && vf > 0 && sp > 8 && b > 0.08 && this.burst <= 0) {
      this.chg = V.kzCharge * Math.min(3, sp * Math.sin(Math.min(b, 1.2)) / NX.LAT0); // in proportion to the drift: the sideways speed
      const before = Math.floor(this.charge + 1e-9);
      this.charge = Math.min(3, this.charge + this.chg * DT);
      if (Math.floor(this.charge + 1e-9) > before) { this.fullN++; this.flashT[before] = 0.7; AU.ready && this.sndFull(before); }
    }
    // one press, one tank, full or not (a part burns for its part of kzDur); nothing while a burst runs
    if (this.req) { this.req = false; if (this.burst <= 0 && this.charge >= NX.MIN) { const f = Math.min(1, this.charge); this.charge -= f; this.burst = this.b0 = V.kzDur * f; AU.ready && this.sndFire(); } }
    if (this.burst > 0) {
      this.burst = Math.max(0, this.burst - DT);
      const cap = V.kzCap / 3.6; // the push fades out over the last 3 m/s below the cap, and stops at it
      if (c.grounded) push += V.kzPush * m * clamp((cap - sp) / 3, 0, 1);
    }
    G.labBoost = push;
  },

  /* ---------- the drift: after the car's own step, the slide takes over its motion on the ground ---------- */
  // where the wheel is, -1 (full countersteer) to 1 (full into the slide), whatever the lock at this speed
  steerIn(c, dir, sp) { return clamp(c.steer * dir / lerp(1, TUNE.v.steerHiLock, clamp((sp - 10) / 25, 0, 1)), -1, 1); },
  angleFor(s, hb) { const V = TUNE.v; return (s >= 0 ? lerp(V.kzAngle, V.kzAngleIn, s) : lerp(V.kzAngle, V.kzAngleOut, -s)) + (hb ? 0.1 : 0); },
  pullFor(s) { const V = TUNE.v; return s >= 0 ? lerp(V.kzPull, V.kzPullIn, s) : lerp(V.kzPull, V.kzPullOut, -s); },
  startDrift(c, dir) {
    const vd = Math.atan2(c.vx, c.vz), off = wrapA(c.yaw - vd), sp = c.speed();
    // carried on from the motion it has: its slip, the nose's swing and the path's turn, so it starts without a jolt
    const beta = Math.max(0, off * dir);
    this.d = { dir, beta, tg: beta, bv: clamp((c.w - c.vdirRate) * dir, -1, 3), vdir: c.yaw - off, v: sp, g: Math.abs(c.vdirRate) * sp / TUNE.v.gravity, cnt: 0, air: 0, t: 0, exit: false };
    this.flickT = 0;
  },
  // back to the tyres, turning as the slide turned (no jolt), the nose caught for a moment
  endDrift(c) {
    if (c && this.d) { c.w = this.d.dir * (this.d.g * TUNE.v.gravity / Math.max(this.d.v, 6) + this.d.bv); this.catchT = NX.CATCH_T; this.cool = NX.COOL; }
    this.d = null; if (c) c.drift = null;
  },
  after() {
    const c = G.car, V = TUNE.v, GR = V.gravity;
    if (!this.on()) return;
    if (G.state !== 'run' || c.tumble) { if (this.d) this.endDrift(c); return; }
    this.cool = Math.max(0, this.cool - DT);
    const sp = c.speed(), sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), vf = c.vx * sn + c.vz * cs, b = Math.abs(c.beta);
    // a slide starts three ways (rolling forward on the ground, above the Physics tab's drift speed):
    //   the handbrake with a steer; a flick: steering hard while off the throttle or braking, or within LIFT_T s of it
    //   (lift, turn in, back on the gas), held FLICK_T s; steering hard into a slip of kzEntrySlip that is there already
    if (!this.d) {
      const hard = Math.abs(c.steer) > 0.55, free = c.grounded && vf > 0 && !(this.cool > 0) && sp > V.driftEntry;
      this.liftT = c.brake > 0.1 || c.throttle < 0.2 ? NX.LIFT_T : Math.max(0, this.liftT - DT);
      this.flickT = free && hard && sp > V.kzFlickV && this.liftT > 0 ? this.flickT + DT : 0;
      if (free && ((c.hb && Math.abs(c.steer) > 0.25) || (hard && b > V.kzEntrySlip && Math.sign(c.steer) === Math.sign(c.beta)) || this.flickT >= NX.FLICK_T)) this.startDrift(c, Math.sign(c.steer));
      if (!this.d) return;
    }
    const d = this.d;
    // put somewhere else (the crane, back on the road after a crash) or hit by anything (a wall, a barrier): the
    // physics has it as it is
    if (G.lift || G.fly || (d.px != null && Math.hypot(c.x - d.px, c.z - d.pz) > 4)) { this.endDrift(c); return; }
    // anything that hit the car (a wall, a barrier, another car's contact) hands it back to the physics as it was hit
    if (c.lastHit !== this.hit) { this.endDrift(c); return; }
    // in the air the car flies as it flies; a hop keeps the slide, landed it picks up from where the car is
    if (!c.grounded) { d.air += DT; d.px = c.x + c.vx * DT; d.pz = c.z + c.vz * DT; if (d.air > NX.AIR) this.endDrift(c); return; }
    if (d.air > 0) { const vd = Math.atan2(c.vx, c.vz), off = wrapA(c.yaw - vd); d.vdir = c.yaw - off; d.v = sp; d.beta = Math.max(0, off * d.dir); d.air = 0; }
    d.t += DT;
    const dir = d.dir, s = this.steerIn(c, dir, d.v);
    // countersteer held kzExitT s straightens it; steering back in before it is straight picks the slide up again
    d.cnt = s < -0.6 ? d.cnt + DT : 0;
    if (d.cnt >= V.kzExitT || d.v < V.kzExitV) d.exit = true; else if (d.exit && s > 0.3) d.exit = false;
    // the angle: a spring, critically damped, to where the wheel says (no overshoot, held while the wheel is held)
    // (the target itself eased first, so the swing starts and ends softly: no kick in the yaw)
    const tgt = d.exit ? 0 : this.angleFor(s, c.hb), T = V.kzAngleT * NX.SWING, k = 1 / T;
    d.tg += (tgt - d.tg) * Math.min(1, DT / T);
    d.bv += (k * k * (d.tg - d.beta) - 2 * k * d.bv) * DT; d.beta = Math.max(0, d.beta + d.bv * DT);
    // the line: the wheel sets how hard the slide turns (in g, eased); slippy ground turns it less. Straightening, the
    // pull goes as the angle does, so the tyres take over a car that is barely turning
    const muK = clamp(Math.sqrt(c.mu / NX.GRIP_MU), 0.7, 1.15);
    const gT = this.pullFor(s) * muK * (d.exit ? clamp(d.beta / Math.max(V.kzAngle, 0.1), 0, 1) : 1);
    d.g += (gT - d.g) * Math.min(1, DT / 0.12);
    const om = dir * d.g * GR / Math.max(d.v, 6);
    d.vdir += om * DT;
    // speed: the throttle drives the slide on, off it the slide scrubs, the brakes and handbrake slow it, slopes and air
    // drag act as ever, and a nitro burst pushes along it
    const m = CARP.m * V.massMul, top = NX.TOP;
    let a = c.throttle * V.kzDriftAcc * clamp((top - d.v) / 8, 0, 1) - (1 - c.throttle) * V.kzDriftDrag - c.brake * 8 - (c.hb ? 3 : 0)
      - V.drag * (CARP.cd || 1) * d.v * d.v / m - GR * 0.9 * (c.gradX * Math.sin(d.vdir) + c.gradZ * Math.cos(d.vdir)) + G.labBoost / m;
    d.v = Math.max(0, d.v + a * DT);
    if (d.exit && d.beta < 0.02) { c.vx = Math.sin(d.vdir) * d.v; c.vz = Math.cos(d.vdir) * d.v; c.yaw = d.vdir + dir * d.beta; this.endDrift(c); return; }
    // the car takes the slide's motion: its velocity, its heading, its rotation, the wheels countersteered for the look
    const yaw = d.vdir + dir * d.beta;
    c.vx = Math.sin(d.vdir) * d.v; c.vz = Math.cos(d.vdir) * d.v;
    c.yaw = yaw; c.w = om + dir * d.bv;
    c.vdirRate = om; c.beta = dir * d.beta;
    c.delta = clamp(-dir * d.beta * 0.85 + c.steer * 0.2, -0.8, 0.8);
    c.aLat = damp(c.aLat, -dir * d.g * GR, 10, DT); c.aLong = damp(c.aLong, a, 10, DT);
    c.drift = { dir, t: d.t, idle: 0, cnt: d.cnt, ang: d.beta };
    d.px = c.x + c.vx * DT; d.pz = c.z + c.vz * DT; // where the next step will have it
  },
  key(e) {
    // J (in the Lab tab): the Kaze's sliders docked on the left, to tune it while driving (g5_settings togglePanel)
    if (e.code === 'KeyJ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && LAB.active() && !(e.target && (e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && e.target.type !== 'range')))) {
      togglePanel({ title: 'Kaze GT', key: 'J', filter: (d) => /^Kaze GT/.test(d.group || '') }); e.preventDefault(); return;
    }
    // (not while a slider has the keys: Shift is for its big steps there)
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && G.state === 'run' && NX.on() && !(e.target && e.target.type === 'range')) { NX.req = true; e.preventDefault(); }
  },

  /* ---------- the gauge: three tanks at the top in the middle (the pace notes move down under it), a Nitro button on touch screens ---------- */
  ui() {
    if (this.el) return;
    const css = document.createElement('style');
    css.textContent = `#nitroHud{display:none;position:absolute;left:50%;top:calc(max(8px,env(safe-area-inset-top,0px)) + 30px);transform:translateX(-50%);gap:7px;align-items:center;flex-wrap:wrap;width:276px;padding:8px 14px 6px;box-sizing:border-box;background:var(--paper);border:1px solid var(--hair)}
body.lab #nitroHud.on{display:flex}
body.lab.kzn #notes{top:calc(max(8px,env(safe-area-inset-top,0px)) + 92px)}body.lab.kzn #split{top:calc(max(8px,env(safe-area-inset-top,0px)) + 160px)}
#nitroHud small{font-size:10px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--ink-2);margin-right:2px}
#nitroHud .nt{position:relative;width:58px;height:14px;border:1px solid var(--ink-2);border-radius:2px;overflow:hidden;background:var(--paper)}
#nitroHud .nt i{position:absolute;left:0;top:0;bottom:0;width:0;background:#3a8fd9}
#nitroHud .nt.full i{background:#1f6fe0;box-shadow:0 0 6px #6fb6ff}
#nitroHud .nt.flash{animation:ntFlash .7s ease-out}
#nitroHud .nb{height:3px;flex:1 0 100%;background:transparent;border-radius:2px;overflow:hidden}
#nitroHud .nb i{display:block;height:100%;width:0;background:#ff8a2a;box-shadow:0 0 6px #ffb070}
#nitroHud.burn small{color:#ff8a2a}
@keyframes ntFlash{0%{transform:scale(1.35);box-shadow:0 0 14px #9fd4ff}100%{transform:scale(1);box-shadow:none}}
#tNitro{display:none;width:62px;height:62px;right:calc(max(22px,env(safe-area-inset-right,0px)) + 9px);bottom:calc(max(22px,env(safe-area-inset-bottom,0px)) + 92px)}
body.lab #tNitro.on{display:flex}
#tNitro.ready{border-color:#1f6fe0;color:#1f6fe0}`;
    document.head.appendChild(css);
    const el = document.createElement('div'); el.id = 'nitroHud'; el.innerHTML = '<small>Nitro</small>' + '<span class="nt"><i></i></span>'.repeat(3) + '<span class="nb"><i></i></span>';
    const hud = $('hud'); if (hud) hud.appendChild(el);
    this.el = el; this.segs = [...el.querySelectorAll('.nt')]; this.bar = el.querySelector('.nb i');
    const tb = document.createElement('div'); tb.className = 'tpad'; tb.id = 'tNitro'; tb.innerHTML = 'Nitro';
    tb.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.state === 'run' && NX.on()) NX.req = true; tb.classList.add('on'); });
    tb.addEventListener('pointerup', () => tb.classList.remove('on'));
    const tc = $('touch'); if (tc) tc.appendChild(tb); this.tb = tb;
  },
  hud(dt) {
    this.ui(); const on = this.on();
    this.el.classList.toggle('on', on); this.tb.classList.toggle('on', on); document.body.classList.toggle('kzn', on); if (!on) return;
    for (let k = 0; k < 3; k++) {
      const f = clamp(this.charge - k, 0, 1), sg = this.segs[k]; sg.firstChild.style.width = (f * 100).toFixed(1) + '%';
      sg.classList.toggle('full', f >= 1 - 1e-6);
      if (this.flashT[k] > 0) { if (this.flashT[k] === 0.7) { sg.classList.remove('flash'); void sg.offsetWidth; sg.classList.add('flash'); } this.flashT[k] = Math.max(0, this.flashT[k] - dt); if (!this.flashT[k]) sg.classList.remove('flash'); }
    }
    // the burst burning down: an orange bar under the tanks
    this.bar.style.width = (this.burst > 0 ? 100 * this.burst / TUNE.v.kzDur : 0).toFixed(1) + '%'; this.el.classList.toggle('burn', this.burst > 0);
    this.tb.classList.toggle('ready', this.charge >= NX.MIN && this.burst <= 0);
  },

  /* ---------- flames out of the twin exhausts ---------- */
  flames() {
    const cm = G.carMesh; if (!cm || cm.key !== 'kaze') return null;
    if (cm.kzFl) return cm.kzFl;
    const fl = [];
    const mk = (r, h, col, op) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, h / 2, 0); g.rotateX(-Math.PI / 2); return [g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })]; };
    // a wide soft glow, the orange flame, a white-hot core (big enough to read from the follow camera's height)
    const parts = [mk(0.5, 2.0, '#ff5a10', 0.35), mk(0.26, 3.2, '#ff7a1c', 0.9), mk(0.13, 1.8, '#fff0b0', 0.95)];
    for (const x of this.pipes) for (const [g, mt] of parts) {
      const f = new THREE.Mesh(g, mt); f.position.set(x, this.pipeY, this.pipeZ); f.rotation.x = this.pipeUp; f.scale.setScalar(0.001); f.renderOrder = 2; f.frustumCulled = false;
      cm.body.add(f); fl.push(f);
    }
    return (cm.kzFl = fl); // always in the scene (scaled to nothing when off), so the first burst compiles no shader
  },
  flameStep() {
    const fl = this.flames(); if (!fl) return;
    const k = this.on() && this.burst > 0 ? Math.min(1, this.burst / 0.15, ((this.b0 || TUNE.v.kzDur) - this.burst) / 0.06 + 0.3) : 0;
    fl.forEach((f) => { const fk = k * (0.7 + Math.random() * 0.6); f.scale.set(Math.max(0.001, k), Math.max(0.001, k), Math.max(0.001, fk)); });
  },

  /* ---------- sound (synthesised) ---------- */
  sndInit() {
    if (this.snd || !AU.ready) return this.snd;
    const c = AU.ctx;
    // charge: a soft rising whine, pitched by how full the current tank is
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 300;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 600;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3;
    const g = c.createGain(); g.gain.value = 0; o.connect(bp); o2.connect(bp); bp.connect(g); g.connect(AU.sfx); o.start(); o2.start();
    // burst: a low roar of filtered noise
    const n = AU.noise(true), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 1.5;
    const rg = c.createGain(); rg.gain.value = 0; n.connect(lp); lp.connect(rg); rg.connect(AU.sfx); n.start();
    return (this.snd = { o, o2, g, lp, rg });
  },
  sound() {
    const S = this.sndInit(); if (!S) return;
    const t = AU.ctx.currentTime, run = this.on() && G.state === 'run';
    const frac = this.charge >= 3 ? 1 : this.charge - Math.floor(this.charge);
    S.o.frequency.setTargetAtTime(260 + 520 * frac, t, 0.05); S.o2.frequency.setTargetAtTime(520 + 1040 * frac, t, 0.05);
    S.g.gain.setTargetAtTime(run && this.chg > 0 && this.charge < 3 ? 0.035 * TUNE.v.kzVol * clamp(this.chg / TUNE.v.kzCharge, 0.3, 1) : 0, t, 0.06);
    const k = run && this.burst > 0 ? 1 : 0;
    S.rg.gain.setTargetAtTime(0.5 * TUNE.v.kzVol * k, t, k ? 0.03 : 0.12); S.lp.frequency.setTargetAtTime(k ? 380 + 700 * Math.random() : 300, t, 0.05);
  },
  sndFire() {
    const c = AU.ctx, t = c.currentTime, v = TUNE.v.kzVol;
    AU.thump(4 * v);
    const n = AU.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.35);
    const g = c.createGain(); AU.env1(g, t, 0.02, 0.6 * v, 0.45); n.connect(bp); bp.connect(g); g.connect(AU.sfx); n.start(t); n.stop(t + 0.6);
  },
  sndFull(k) {
    const c = AU.ctx, t = c.currentTime, v = TUNE.v.kzVol;
    [880, 1320].forEach((f, i) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * (1 + k * 0.122); const g = c.createGain(); AU.env1(g, t + i * 0.07, 0.004, 0.12 * v, 0.25); o.connect(g); g.connect(AU.sfx); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.35); });
  },
};
window.addEventListener('keydown', NX.key, true);


LAB.add({
  id: 'nitro', name: 'Kaze GT: nitro', desc: 'A light-blue 70s coupé with easy arcade drifts and three nitro tanks that fill as you slide. Shift burns one, full or not.',
  tune: [
    { id: 'kzAngle', group: 'Kaze GT: drift', label: 'Slide angle, wheel straight', unit: '°', min: 0.1, max: 1.1, step: 0.01, def: 0.5, disp: 180 / Math.PI, dp: 0 },
    { id: 'kzAngleIn', group: 'Kaze GT: drift', label: 'Slide angle, steering in', unit: '°', min: 0.1, max: 1.2, step: 0.01, def: 0.7, disp: 180 / Math.PI, dp: 0 },
    { id: 'kzAngleOut', group: 'Kaze GT: drift', label: 'Slide angle, countersteering', unit: '°', min: 0, max: 1, step: 0.01, def: 0.22, disp: 180 / Math.PI, dp: 0 },
    { id: 'kzAngleT', group: 'Kaze GT: drift', label: 'Body swings to the angle in', unit: 's', min: 0.06, max: 0.8, step: 0.01, def: 0.26, dp: 2 },
    { id: 'kzPull', group: 'Kaze GT: drift', label: 'Line turns, wheel straight', unit: 'g', min: 0, max: 1.5, step: 0.01, def: 0.62, dp: 2 },
    { id: 'kzPullIn', group: 'Kaze GT: drift', label: 'Line turns, steering in', unit: 'g', min: 0.2, max: 2, step: 0.01, def: 1.05, dp: 2 },
    { id: 'kzPullOut', group: 'Kaze GT: drift', label: 'Line turns, countersteering', unit: 'g', min: 0, max: 1, step: 0.01, def: 0.25, dp: 2 },
    { id: 'kzDriftAcc', group: 'Kaze GT: drift', label: 'Throttle drives the slide', unit: 'm/s²', min: 0, max: 8, step: 0.1, def: 0.8, dp: 1 },
    { id: 'kzDriftDrag', group: 'Kaze GT: drift', label: 'Off the throttle the slide slows', unit: 'm/s²', min: 0, max: 8, step: 0.1, def: 1.8, dp: 1 },
    { id: 'kzExitT', group: 'Kaze GT: drift', label: 'Countersteer held to straighten', unit: 's', min: 0.05, max: 1, step: 0.01, def: 0.2, dp: 2 },
    { id: 'kzExitV', group: 'Kaze GT: drift', label: 'A slide ends under', unit: 'km/h', min: 2, max: 15, step: 0.25, def: 5.5, disp: 3.6, dp: 0 },
    { id: 'kzEntrySlip', group: 'Kaze GT: drift', label: 'Slide starts without handbrake at', unit: '°', min: 0.05, max: 0.6, step: 0.01, def: 0.1, disp: 180 / Math.PI, dp: 0 },
    { id: 'kzFlickV', group: 'Kaze GT: drift', label: 'Flick (hard steer off the throttle) slides above', unit: 'km/h', min: 4, max: 33, step: 0.25, def: 12.5, disp: 3.6, dp: 0 },
    { id: 'kzCharge', group: 'Kaze GT: nitro', label: 'Charge rate (20° slip at 80 km/h)', unit: 'tanks/s', min: 0.05, max: 2, step: 0.01, def: 0.13, dp: 2 },
    { id: 'kzPush', group: 'Kaze GT: nitro', label: 'Push', unit: 'm/s²', min: 1, max: 20, step: 0.1, def: 7, dp: 1 },
    { id: 'kzDur', group: 'Kaze GT: nitro', label: 'Burst per tank', unit: 's', min: 0.3, max: 4, step: 0.05, def: 1.2, dp: 2 },
    { id: 'kzCap', group: 'Kaze GT: nitro', label: 'Top speed under nitro', unit: 'km/h', min: 80, max: 320, step: 1, def: 150, dp: 0 },
    { id: 'kzLean', group: 'Kaze GT: look', label: 'Body lean (roll and pitch)', unit: '×', min: 1, max: 5, step: 0.05, def: 1.8, dp: 2 },
    { id: 'kzSusp', group: 'Kaze GT: look', label: 'Suspension stiffness', unit: '×', min: 0.5, max: 3, step: 0.05, def: 1.8, dp: 2 },
    { id: 'kzFov', group: 'Kaze GT: look', label: 'Wider view during a burst', unit: '°', min: 0, max: 30, step: 0.5, def: 5, dp: 1 },
    { id: 'kzVol', group: 'Kaze GT: look', label: 'Nitro sound', unit: '×', min: 0, max: 2, step: 0.05, def: 1, dp: 2 },
  ],
  hooks: {
    stage() { NX.reset(); },
    step() { NX.step(); },
    after() { NX.after(); },
    frame(dt) { NX.hud(dt); NX.flameStep(); NX.sound(); },
    camera(dt) {
      const want = NX.on() && NX.burst > 0 && G.state === 'run' ? 1 : 0;
      NX.fov = damp(NX.fov, want, want ? 6 : 2.5, dt);
      if (NX.fov > 0.002) { GFX.cam.fov += TUNE.v.kzFov * NX.fov; GFX.cam.updateProjectionMatrix(); }
    },
  },
  toggle(on) { if (!on) { NX.reset(); if (NX.snd) { const t = AU.ctx.currentTime; NX.snd.g.gain.setTargetAtTime(0, t, 0.05); NX.snd.rg.gain.setTargetAtTime(0, t, 0.05); } } },
});

// Every save writes out all settings (TUNE.save), so a device that opened the lab keeps the Kaze's numbers over new
// defaults. When the defaults change, bump KZ_DEFS_V: once per device every Kaze slider then goes back to its default,
// hand-set ones too (the player's call). The rest of the physics changed in the lab is never kept (LAB.sync)
const KZ_DEFS_V = 5;
try {
  if (+(localStorage.getItem('qg:lab:kzDefs') || 0) < KZ_DEFS_V) {
    const t = JSON.parse(localStorage.getItem('qg:tune') || 'null');
    if (t && t.values) { for (const d of TUNE_DEFS) if (/^kz/.test(d.id)) t.values[d.id] = d.def; localStorage.setItem('qg:tune', JSON.stringify(t)); }
    localStorage.setItem('qg:lab:kzDefs', String(KZ_DEFS_V));
  }
} catch (e) { } // no storage (headless tests)

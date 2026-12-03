/* ============================================================
   Lab experiment "nitro": the Kaze GT, a light-blue early-70s Japanese coupé (an homage, no badges) that is more fun
   than real. Only in the Lab tab, only while this experiment is on (CARS.kaze.lab); never a rival (RIVAL_MODELS is
   fixed before this file loads). The Cuneo and every other car are untouched: everything here acts only while the
   Kaze is the car.
   - Arcade drift (HANDLING.arcade): a slide starts without the handbrake too (steer hard into a slip of kzEntrySlip, or
     flick: steer hard off the throttle or on the brakes above kzFlickV), breaking loose at kzKick at least,
     countersteer closes the angle fast (kzCounter rad/s, the wheel swings over at kzCounterRate, the nose follows
     harder: yawK, yawResp) and, once caught, the nose stops swinging for kzCatchT s after the drift (kzCatch: its
     yaw rate is pulled to the path's while the slip is under 0.15 rad), so it doesn't snap over the other way; on the throttle a slide drives forward (kzSlide m/s² times sin(slip)).
   - Nitro: three tanks that fill while sliding, in proportion to how hard it slides (the sideways speed, speed times
     sin(slip): kzCharge tanks/s at 20° of slip at 80 km/h, twice that with twice the angle or speed, at most 3 times;
     about one tank for a good 8 s slide). Shift (or the Nitro button on touch screens) burns what is in the next tank, full or not (at most one tank, at least
     NX.MIN of one): kzPush m/s² for kzDur s times that share,
     never above kzCap km/h; a press while a burst runs does nothing. Pushed through the car's step as env.boost.
   - Looks: the body leans kzLean times as far (env.lean), its spring kzSusp times as stiff, exhaust flames and a kzFov° wider view while it burns,
     a charge sound while drifting, a chime for a full tank, a whoosh and a roar for the burst.
   Every number is a slider in Settings → Lab, and J (in the Lab tab) docks them on the left while driving.
   ============================================================ */
HANDLING.arcade = {
  name: 'Arcade', hidden: true, note: 'the lab: slides without the handbrake, quick to catch, drive on in a slide',
  carry: { k: 2.2, base: 0.75, hb: 0.4, aMax: 0.6, scrub: 0.12 },
  // smooth in and out: the nose swings into a slide and back out of it gently (alphaMax, yawResp, exitAlpha cap how hard
  // it is turned; blendIn/blendOut ease the drift's hold in and out). From 80 km/h on gravel: 30° of slip 0.77 s after
  // a handbrake flick, and countersteer straightens a 55° drift in 0.8 s, the yaw acceleration peaking near 4 and 10
  // rad/s² (it was 0.6 s and 0.54 s, peaking near 7 and 18)
  // maxAngle: held into the slide the angle opens to 46° at most (DRIFT_V11's 54° felt like a spin)
  drift: Object.assign({}, DRIFT_V11, { maxAngle: 0.8, freeUp: 0.75, freeDown: 2.5, freeHb: 0.8, counterRate: 12, counterAlpha: 11, alphaMax: 4.5, blendIn: 0.22, blendOut: 0.45, exitAlpha: 5, scrub: 0.06, drag: 0.07, latA0: 0.5, yawK: 7, yawResp: 8 }),
};
CARS.kaze = {
  mode: 'rally', lab: 'nitro', noRival: true, name: 'Kaze GT', homage: 'early-70s Japanese coupé', handling: 'arcade', role: 'Lab',
  feel: 'Light, eager and forgiving: it slides on a flick, catches itself, and every slide fills the nitro.',
  colors: { body: '#9cc9dc', stripe: '#8dbdd2', hub: '#cfd3d6' },
  shape: {
    L: 4.3, W: 1.72, bodyH: 0.5, bodyY: 0.58, noseLen: 1.5, noseDrop: 0.08, round: true, flares: true, spoiler: 'lip',
    cab: { w: 1.52, h: 0.56, l: 1.95, z: -0.5, tx: 0.84, tz: 0.68, shift: -0.12 }, wheel: { r: 0.32, w: 0.25, x: 0.82, zf: 1.36, zr: -1.3 },
    // the details that make it the coupé: a dark grille with doubled round headlights, chrome bumper bars, black window
    // frames, door mirrors and twin exhausts (the flames come out of these)
    extra({ add, mBody, mDark, mHead, std, S, W, hz, top, cabY, cb, ly, fz }) {
      const chrome = std('#d6dadd', { roughness: 0.28, metalness: 0.55 });
      add(new THREE.BoxGeometry(W * 0.86, 0.2, 0.05), mDark, 0, ly + 0.05, fz - 0.015);
      for (const x of [-0.31, 0.31]) { const g = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8); g.rotateX(Math.PI / 2); add(g, mHead, x, ly + 0.05, fz + 0.005); }
      const by = S.bodyY - S.bodyH / 2 + 0.1;
      add(new THREE.BoxGeometry(W + 0.12, 0.11, 0.06), chrome, 0, by, hz + 0.15);
      add(new THREE.BoxGeometry(W + 0.12, 0.11, 0.06), chrome, 0, by, -hz - 0.15);
      add(new THREE.BoxGeometry(cb.w * cb.tx * 1.03, 0.05, cb.l * cb.tz * 1.02), mDark, 0, cabY + cb.h / 2 - 0.005, cb.z + cb.shift);
      for (const sv of [1, -1]) {
        add(new THREE.BoxGeometry(0.1, 0.03, 0.03), mDark, sv * (W / 2 + 0.03), top + 0.1, cb.z + cb.l / 2 - 0.12);
        add(new THREE.BoxGeometry(0.15, 0.1, 0.08), mBody, sv * (W / 2 + 0.1), top + 0.14, cb.z + cb.l / 2 - 0.12);
      }
      for (const x of NX.pipes) { const g = new THREE.CylinderGeometry(0.045, 0.045, 0.2, 6); g.rotateX(Math.PI / 2); add(g, mDark, x, NX.pipeY, -hz - 0.06); }
    },
  },
  stats: { hp: Math.round(HP_PEAK * 0.92), mass: 1060, grip: 1.0, brake: 15, top: gearTop(5.9) },
  phys: { I: 1480, final: 5.9 },
};
CARS_BY_MODE.rally.push('kaze');

const NX = {
  pipes: [0.5, 0.62], pipeY: 0.37,
  MIN: 0.05, // the least of a tank a press burns
  LAT0: 22.22 * Math.sin(0.35), // the sideways speed kzCharge is given for (20° at 80 km/h)
  FLICK_T: 0.12, LIFT_T: 0.35, flickT: 0, liftT: 0, // a flick: steering hard this long, off the throttle or braking or just after
  charge: 0, burst: 0, req: false, fullN: 0, fov: 0, chg: 0, flashT: [0, 0, 0], catchT: 0,
  on() { return G.carKey === 'kaze' && LAB.on('nitro'); },
  reset() { this.charge = 0; this.burst = 0; this.req = false; this.fullN = 0; this.catchT = 0; this.flickT = 0; this.liftT = 0; },
  // the arcade handling reads the sliders (applied each step, so a slider acts at once)
  apply() {
    const V = TUNE.v, D = HANDLING.arcade.drift;
    D.freeDown = V.kzCounter; D.counterRate = V.kzCounterRate; D.counterAlpha = V.kzCounterRate * 0.92; D.freeUp = V.kzAngleUp;
  },
  step() {
    const c = G.car, s = G.state;
    if (!this.on()) { this.burst = 0; return; }
    this.apply();
    const V = TUNE.v, m = CARP.m * V.massMul;
    G.labLean = V.kzLean;
    // a harder suspension: the body's spring (visual, d_car) is kzSusp times as stiff, damped to match
    if (V.kzSusp !== 1) { const k = V.kzSusp - 1, d = Math.sqrt(V.kzSusp) - 1; c.suspV += (-c.susp * V.suspK * k - c.suspV * V.suspC * d) * DT; }
    if (s === 'countdown') { this.reset(); return; }
    if (s !== 'run') { this.burst = 0; this.req = false; return; }
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), vf = c.vx * sn + c.vz * cs, sp = c.speed(), b = Math.abs(c.beta);
    // a slide starts without the handbrake, two ways: steering hard into a slip that is already there (on the throttle),
    // or a flick: steering hard above kzFlickV while off the throttle or braking, or within LIFT_T s of it (lift, turn
    // in, back on the gas: the weight comes off the rear), held FLICK_T s. Either way it breaks loose at kzKick rad at
    // least, so it is a slide at once rather than a creep into one
    const hard = Math.abs(c.steer) > 0.55, free = !c.drift && c.grounded && vf > 0 && !(c.driftCool > 0);
    this.liftT = c.brake > 0.1 || c.throttle < 0.2 ? NX.LIFT_T : Math.max(0, this.liftT - DT);
    this.flickT = free && hard && sp > V.kzFlickV && this.liftT > 0 ? this.flickT + DT : 0;
    if (free && sp > V.driftEntry && hard && ((b > V.kzEntrySlip && Math.sign(c.steer) === Math.sign(c.beta)) || this.flickT >= NX.FLICK_T)) {
      c.drift = { dir: Math.sign(c.steer), t: 0, idle: 0, cnt: 0, ang: Math.max(b, V.kzKick) }; this.flickT = 0;
    }
    // caught: for a moment after a drift the nose stops swinging once the slip is nearly gone (no snap the other way)
    if (c.drift) this.catchT = V.kzCatchT; else if (this.catchT > 0) { this.catchT -= DT; if (b < 0.15) c.w += (c.vdirRate - c.w) * Math.min(1, V.kzCatch * DT); }
    let push = 0;
    // on the throttle, a slide drives on
    if (c.drift && c.grounded) push += V.kzSlide * m * c.throttle * Math.sin(Math.min(b, 0.9));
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
      if (c.grounded) push += V.kzPush * m * clamp((cap - vf) / 3, 0, 1);
    }
    G.labBoost = push;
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
    const hz = CARS.kaze.shape.L / 2, fl = [];
    const mk = (r, h, col, op) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, h / 2, 0); g.rotateX(-Math.PI / 2); return [g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })]; };
    // a wide soft glow, the orange flame, a white-hot core (big enough to read from the follow camera's height)
    const parts = [mk(0.5, 2.0, '#ff5a10', 0.35), mk(0.26, 3.2, '#ff7a1c', 0.9), mk(0.13, 1.8, '#fff0b0', 0.95)];
    for (const x of this.pipes) for (const [g, mt] of parts) {
      const f = new THREE.Mesh(g, mt); f.position.set(x, this.pipeY, -hz - 0.16); f.scale.setScalar(0.001); f.renderOrder = 2; f.frustumCulled = false;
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

// Every save writes out all settings (TUNE.save), so a device that opened the lab keeps the Kaze's old defaults over new
// ones. Once per change of them, a saved value still at an old default takes the new one; one set by hand stays.
// [id, the old defaults, the new one]; bump KZ_DEFS_V when adding to it
const KZ_DEFS_V = 3, KZ_MOVED = [
  ['kzCharge', [0.42], 0.13], ['kzDur', [1.5], 1.2], ['kzCap', [215], 150], ['kzLean', [2.4, 2.1], 1.8], ['kzSusp', [1.3, 1.5], 1.8], ['kzFov', [10], 5],
  ['kzCounter', [8], 2.5], ['kzCounterRate', [26], 12], ['kzAngleUp', [0.95], 0.75], ['kzCatch', [12], 6], ['kzEntrySlip', [0.14], 0.1],
];
try {
  if (+(localStorage.getItem('qg:lab:kzDefs') || 0) < KZ_DEFS_V) {
    const t = JSON.parse(localStorage.getItem('qg:tune') || 'null');
    if (t && t.values) { for (const [id, old, now] of KZ_MOVED) if (old.includes(t.values[id])) t.values[id] = now; localStorage.setItem('qg:tune', JSON.stringify(t)); }
    localStorage.setItem('qg:lab:kzDefs', String(KZ_DEFS_V));
  }
} catch (e) { } // no storage (headless tests)

LAB.add({
  id: 'nitro', name: 'Kaze GT: nitro', desc: 'A light-blue 70s coupé with easy arcade drifts and three nitro tanks that fill as you slide. Shift burns one, full or not.',
  tune: [
    { id: 'kzCounter', group: 'Kaze GT: drift', label: 'Countersteer closes the angle', unit: 'rad/s', min: 1, max: 10, step: 0.1, def: 2.5, dp: 1 },
    { id: 'kzCounterRate', group: 'Kaze GT: drift', label: 'Wheel swings to countersteer', unit: '1/s', min: 8, max: 40, step: 1, def: 12, dp: 0 },
    { id: 'kzAngleUp', group: 'Kaze GT: drift', label: 'Steering opens the angle', unit: 'rad/s', min: 0.3, max: 2.5, step: 0.05, def: 0.75, dp: 2 },
    { id: 'kzCatch', group: 'Kaze GT: drift', label: 'Catch after a drift (no snap back)', unit: '1/s', min: 0, max: 30, step: 0.5, def: 6, dp: 1 },
    { id: 'kzCatchT', group: 'Kaze GT: drift', label: 'Catch lasts', unit: 's', min: 0, max: 2, step: 0.05, def: 0.8, dp: 2 },
    { id: 'kzEntrySlip', group: 'Kaze GT: drift', label: 'Slide starts without handbrake at', unit: 'rad', min: 0.05, max: 0.6, step: 0.01, def: 0.1, dp: 2 },
    { id: 'kzFlickV', group: 'Kaze GT: drift', label: 'Flick (hard steer off the throttle) slides above', unit: 'km/h', min: 4, max: 33, step: 0.25, def: 12.5, disp: 3.6, dp: 0 },
    { id: 'kzKick', group: 'Kaze GT: drift', label: 'A slide breaks loose at', unit: 'rad', min: 0.05, max: 0.6, step: 0.01, def: 0.3, dp: 2 },
    { id: 'kzSlide', group: 'Kaze GT: drift', label: 'Throttle drive in a slide', unit: 'm/s²', min: 0, max: 8, step: 0.1, def: 3, dp: 1 },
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
    frame(dt) { NX.hud(dt); NX.flameStep(); NX.sound(); },
    camera(dt) {
      const want = NX.on() && NX.burst > 0 && G.state === 'run' ? 1 : 0;
      NX.fov = damp(NX.fov, want, want ? 6 : 2.5, dt);
      if (NX.fov > 0.002) { GFX.cam.fov += TUNE.v.kzFov * NX.fov; GFX.cam.updateProjectionMatrix(); }
    },
  },
  toggle(on) { if (!on) { NX.reset(); if (NX.snd) { const t = AU.ctx.currentTime; NX.snd.g.gain.setTargetAtTime(0, t, 0.05); NX.snd.rg.gain.setTargetAtTime(0, t, 0.05); } } },
});

// Meltdown's test drivers. Paste into the page (or load it with a <script>), on a local copy, then:
//   MT.go()                      Meltdown, built and in the state 'run' (it is online only from the menu)
//   MT.live({ s, v })            a bot drives it in the real game loop from s metres on, to be watched
//   MT.sec('press', { v, n })    one obstacle driven n times from different moments of the clock, without rendering:
//                                how often it gets through, what stopped it, the time it took and the speeds
//   MT.all({ v })                every obstacle; MT.full() the whole course, crashes and respawns included
// The bot steers like autodrive (pure pursuit); o.see: it looks ahead at the obstacles as a player does (MT.brain).
window.MT = {
  log: [],
  go(s = 0) { G.sel.tab = 'mp'; if (!G.st || !G.st.def || G.st.def.id !== 'meltdown') { G.sel.stageId = 'meltdown'; newStage(); } resetRun(); setState('run'); if (s) this.put(s, 0, 15); },
  put(s, lat = 0, v = 15) { const c = G.car, i = Math.round(s / DS); placeCarAt(i, lat); c.vx = Math.sin(c.yaw) * v; c.vz = Math.cos(c.yaw) * v; G.safeT = 0; G.progIdx = i; G.camYaw = c.yaw; G.camT.set(c.x, c.y, c.z); },
  // the speed the road's bends allow at sample i, looking ahead
  plan(i, vmax, lat = 0.62) { let p = vmax; const st = G.st, m = MT.m || (MT.m = measureCar(G.carKey)); for (let k = 1; k < 90; k++) { const j = Math.min(st.N - 1, i + k), kap = Math.abs(st.K[j]) || 1e-5, vc = Math.min(vmax, Math.sqrt(m.latT * lat * GRAV / kap)); p = Math.min(p, Math.sqrt(vc * vc + 2 * 7 * k * DS)); } return p; },
  steer(o) {
    const st = G.st, c = G.car, i = c.hint >= 0 ? c.hint : G.progIdx, v = c.speed(); let vmax = o.vmax || 32, lat = 0;
    if (o.brain) { const b = o.brain(c, i * DS, v); if (b) { if (b.v != null) vmax = Math.min(vmax, b.v); if (b.lat != null) lat = b.lat; } }
    const plan = this.plan(i, vmax), ld = 7 + v * 0.45, [tx, tz] = st.posAt(Math.min(st.N - 2, i + ld / DS), 1, lat);
    const al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.yaw), ex = plan - v;
    // stopped against something: back off for a second, wheels straight, then go on (as anyone would)
    const now = G.runTime; if (this.revT > now + 3) this.revT = 0; if (now < (this.revT || 0)) { G.input = { steerAbs: 0, up: false, down: true, brkAbs: 1 }; return; }
    if (this.revI == null || Math.abs(i - this.revI) > 2 || now < this.slowT - 9) { this.revI = i; this.slowT = now; } else if (now - this.slowT > 2.5 && plan > 0) { this.revT = now + 2; this.slowT = now + 2; }
    G.input = { steerAbs: clamp(al * 1.4 - c.w * 0.1, -1, 1), up: ex > 0.4, thrAbs: clamp(ex * 0.5, 0.1, 1), down: ex < -1.2, brkAbs: clamp(-ex * 0.35, 0, 1) };
  },
  live(o = {}) { this.go(o.s || 0); this.bot = Object.assign({ vmax: 28 }, o); if (!this.hooked) { this.hooked = true; const ps = physicsStep; physicsStep = function () { if (MT.bot && G.state === 'run' && G.st.def.id === 'meltdown') MT.steer(MT.bot); return ps.apply(this, arguments); }; } },
  msg() { const m = document.getElementById('msg'); return m ? m.textContent : ''; },
};
// a film strip: the real game loop stepped by hand (o.fps), a frame kept every o.every s, cols x rows on one sheet over the page
MT.film = function (o = {}) {
  o = Object.assign({ s: 40, v: 15, vmax: 26, t0: 0, every: 0.5, cols: 4, rows: 3, fps: 60, W: 1280, H: 800 }, o);
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; const log = [];
  try {
    this.go(); G.runTime = o.t0; if (o.s) this.put(o.s, o.lat || 0, o.v); this.bot = o.bot === false ? null : o; this.live0();
    const cv = this.cv || (this.cv = document.createElement('canvas')); cv.width = o.W; cv.height = o.H; const g = cv.getContext('2d'), w = o.W / o.cols, h = o.H / o.rows;
    let now = G.last, n = 0, f = 0; const step = Math.max(1, Math.round(o.every * o.fps));
    for (let k = 0; k < 30; k++) { G.camDist = 0; } // (the camera starts at its distance)
    while (n < o.cols * o.rows && f < 60 * 120) {
      now += 1000 / o.fps; loop(now);
      if (o.noReplay !== false && G.state === 'replay') endReplay();
      if (f >= (o.skip || 0) * o.fps && (f % step) === 0) {
        const src = GFX.r.domElement, x = (n % o.cols) * w, y = Math.floor(n / o.cols) * h, c = G.car, i = c.hint;
        g.drawImage(src, x, y, w, h); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, w, 15); g.fillStyle = '#fff'; g.font = '11px monospace';
        g.fillText(`${(G.runTime).toFixed(1)}s ${Math.round(i * DS)}m ${Math.round(c.speed() * 3.6)}km/h ${G.state} ${this.msg()}`, x + 4, y + 11); n++;
        log.push([+G.runTime.toFixed(1), Math.round(i * DS), Math.round(c.speed() * 3.6), G.state, this.msg()].join(' '));
      }
      f++;
    }
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99999'; document.body.appendChild(cv);
  } finally { this.bot = null; G.input = {}; setState('paused'); G.pausedFrom = 'run'; window.requestAnimationFrame = raf; G.last = performance.now(); raf(loop); }
  return log;
};
MT.live0 = function () { if (!this.hooked) { this.hooked = true; const ps = physicsStep; physicsStep = function () { if (MT.bot && G.state === 'run' && G.st.def.id === 'meltdown') MT.steer(MT.bot); return ps.apply(this, arguments); }; } };
MT.hide = function () { if (this.cv) this.cv.remove(); };
// the wall-clock seconds a crash costs, from the hit to driving again (the real loop, frame by frame), and where the car comes back
MT.crashCost = function (s = 1300, vmax = 30) {
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; this.live0();
  try {
    this.go(); this.put(s, 0, 18); this.bot = { vmax }; let now = G.last, hit = -1, at = 0, f = 0;
    while (f++ < 60 * 60) { now += 1000 / 60; loop(now); if (hit < 0 && G.state !== 'run') { hit = f; at = G.car.hint * DS; } if (hit >= 0 && G.state === 'run') break; }
    return { hitAt: Math.round(at), backAt: G.car.hint * DS, kmh: Math.round(G.car.speed() * 3.6), seconds: +((f - hit) / 60).toFixed(1) };
  } finally { this.bot = null; G.input = {}; G.pausedFrom = 'run'; setState('paused'); window.requestAnimationFrame = raf; G.last = performance.now(); raf(loop); }
};
// each obstacle n times from different moments of the clock: passes without a crash, what stopped the others, the mean time
MT.SEC = { balls: [0, 330], sweep: [-20, 85], hammer: [0, 145], flames: [-20, 235], doors: [-10, 150], press: [-10, 215], bumpers: [-10, 172], plates: [-25, 155], discs: [-20, 125], fan: [-20, 125] };
MT.sec = function (name, o = {}) {
  o = Object.assign({ n: 24, vmax: 24, step: 0.77 }, o); const [a, b] = this.SEC[name], s0 = MD.at[name] + a, s1 = MD.at[name] + b, why = {}; let ok = 0, sum = 0;
  this.live0(); const brain = o.see && this.brain[name];
  for (let k = 0; k < o.n; k++) {
    this.go(); G.runTime = 20 + k * o.step; this.put(s0, 0, Math.min(o.vmax, 18)); this.bot = { vmax: o.vmax, brain }; const t0 = G.runTime;
    while (G.state === 'run' && G.car.hint * DS < s1 && G.runTime - t0 < 60) physicsStep();
    if (G.state === 'run' && G.car.hint * DS >= s1) { ok++; sum += G.runTime - t0; } else { const m = G.state === 'run' ? 'stuck' : (this.msg() || G.state); why[m] = (why[m] || 0) + 1; }
  }
  this.bot = null; G.input = {}; setState('paused'); G.pausedFrom = 'run';
  return { name, pass: Math.round(100 * ok / o.n) + '%', t: ok ? +(sum / ok).toFixed(1) : null, why };
};
MT.brain = {};
MT.all = function (o) { return Object.keys(this.SEC).map(k => { const r = this.sec(k, o); return `${r.name} ${r.pass} ${r.t}s ${JSON.stringify(r.why)}`; }); };
// a bot that looks: every 0.1 s it tries speeds and places across the road, runs each 2.2 s ahead (mdTouch and the movers at the
// time it would be there) and takes the fastest that stays clear, reacting 0.2 s late like a person
MT.see = function (o = {}) {
  o = Object.assign({ v: 24, late: 0.2 }, o); let pick = null, at = -9; const st = G.st, inGap = (k) => st.gaps.some(g => k >= g.a - 1 && k <= g.b + 1);
  // a door it has learnt is steel, or a post
  const door = (M, x, z) => M.doors.some(d => { if (!d.known) return false; const [u, v] = d.f.loc(x, z); return Math.abs(u - d.u) < 2.2 && Math.abs(v - d.v) < MD.doors.w / 2 + 0.6; }) || M.posts.some(q => { const [u, v] = q.f.loc(x, z); return Math.abs(u - q.u) < 2 && Math.abs(v - q.v) < 1.7; });
  const clear = (i, lat0, lat, v0, v) => { const M = G.W.md, t = worksTime(); let s = i * DS, vv = v0, best = 0; for (let u = 0; u < 2.2; u += 0.07) { vv += clamp(v - vv, -9 * 0.07, 5 * 0.07); s += vv * 0.07; const la = lerp(lat0, lat, Math.min(1, u / 0.8)), q = s / DS, [x, z] = st.posAt(Math.min(st.N - 2, q), 1, la), k = Math.min(st.N - 1, Math.round(q)), y = st.Y[k] + 0.05, c = { x, y, z, yaw: st.H[k] }; if (mdTouch(M, c, t + u) || moverAt(x, y, z, c.yaw, t + u)) return u; if (!inGap(k) && Math.abs(la) > 3 && st.heightAt(x, z, k) < st.Y[k] - 1) return u; if (door(M, x, z)) return u;
    { const pu = s - MD.at.plates; if (pu > MD.plates.u0 && pu < MD.plates.u1) { const kk = Math.min(7, Math.floor((pu - MD.plates.u0) / 16.25)); if (mdPlateOpen(kk, t + u) > 0.1) return u; } } } return 9; };
  return (c, s, v) => { if (G.runTime - at < 0.1) return pick; at = G.runTime; const i = c.hint, p = c.prog, lat0 = p ? p.lat : 0; { // the doors: the nearest door of the next wall not known to be steel, straight on
      const u = s - MD.at.doors, wl = MD.doors.walls.findIndex(q => q > u - 1); if (u > 8 && wl >= 0) { let bd = 1e9, d0 = null; for (const d of G.W.md.doors) if (d.w === wl && !d.known) { const q = Math.abs(d.v - lat0); if (q < bd) { bd = q; d0 = d; } } if (d0) return pick = { lat: d0.v, v: bd > 1.2 ? Math.min(o.v, 6 + Math.max(0, d0.u - u) * 0.5) : o.v }; } }
    let best = -1e9, out = { v: o.v, lat: 0 };
    const wide = (nm, a, b) => s > MD.at[nm] + a && s < MD.at[nm] + b, W = wide('sweep', 8, 64) ? 12 : wide('doors', 12, 135) ? 13 : wide('bumpers', 8, 160) ? 12 : 3.4, st = W > 6 ? 2.5 : 1.7;
    for (let la = -W; la <= W + 0.1; la += st) for (const vv of [o.v, o.v * 0.75, o.v * 0.5, o.v * 0.25, 2]) { const u = clear(i, lat0, la, v, vv), q = Math.min(u, 2.2) * 40 + (u > 2.2 ? 60 : 0) + vv * 1.5 - Math.abs(la) * 0.4 - Math.abs(la - lat0) * 0.8; if (q > best) { best = q; out = { v: vv, lat: la }; } }
    if (wide('hammer', -15, 82) || wide('fan', -25, 76) || wide('discs', 40, 62)) out.v = Math.max(out.v, 26); return pick = out; };
};
MT.sees = function (o = {}) { return Object.keys(this.SEC).map(k => { this.brain[k] = this.see({ v: o.v || 24 }); const r = this.sec(k, Object.assign({ vmax: o.v || 24, n: 12, see: true }, o)); return `${r.name} ${r.pass} ${r.t}s ${JSON.stringify(r.why)}`; }); };
// the whole course as a race has it, crashes and respawns included: the time, and where the crashes were
MT.full = function (o = {}) {
  o = Object.assign({ v: 25, t0: 3 }, o); this.live0(); this.go(); mdDoorsReset(G.W.md); this.revI = null; this.revT = 0; G.runTime = o.t0; const brain = this.see({ v: o.v }), log = []; this.bot = { vmax: o.v, brain }; let ps = G.state, n = 0, stuck = 0, wall = 0;
  while (G.state !== 'finish' && G.state !== 'results' && wall < 600) { physicsStep(); wall += DT; if (G.state === 'replay') endReplay(); if (G.state === 'crash' && ps === 'run') { n++; const s = G.car.hint * DS, nm = Object.keys(MD.at).filter(k => MD.at[k] <= s + 5).pop(); log.push(`${nm}+${Math.round(s - MD.at[nm])} ${this.msg()}`); } ps = G.state; }
  this.bot = null; G.input = {}; const r = { state: G.state, at: Object.keys(MD.at).filter(k => MD.at[k] <= G.car.hint * DS).pop() + '+' + Math.round(G.car.hint * DS - MD.at[Object.keys(MD.at).filter(k => MD.at[k] <= G.car.hint * DS).pop()]), wall: +wall.toFixed(1), run: +G.runTime.toFixed(1), crashes: n, log }; setState('paused'); G.pausedFrom = 'run'; return r;
};

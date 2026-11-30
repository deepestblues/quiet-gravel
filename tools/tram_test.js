// Rämistrasse's trams, tested with the real physics. Paste into the page (or eval it), then tramTest().
// Helpers on window.TT: put the car anywhere on the clock, drive a lane at a speed, run a crash to its respawn.
window.TT = {
  load() {
    const intro = document.getElementById('intro'); if (intro) intro.remove();
    if (!G.st || !G.st.def || G.st.def.id !== 'raemistrasse') { G.sel.stageId = 'raemistrasse'; newStage(); }
    resetRun(); setState('run');
  },
  // the car at s metres along the road, lat metres off the centre line, v m/s along it, the clock at t
  put(s, lat, v, t) {
    const st = G.st, i = s / DS, ii = Math.round(i); placeCarAt(ii);
    const [x, z] = st.posAt(i, 1, lat), c = G.car;
    c.x = x; c.z = z; c.y = st.heightAt(x, z, ii); c.lastGy = c.y; c.yaw = st.H[ii]; c.vx = Math.sin(c.yaw) * v; c.vz = Math.cos(c.yaw) * v; c.hint = ii;
    G.prev = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; G.progIdx = ii; G.runTime = t; G.safeT = 0;
    G.noteIdx = 0; while (G.noteIdx < st.notes.length && st.notes[G.noteIdx].s < s) G.noteIdx++;
  },
  // drive dur seconds holding lat (metres, or a function of s and the clock) at v m/s; a log every half second
  drive(lat, v, dur, o = {}) {
    const st = G.st, c = G.car, log = []; let n = 0;
    while (n * DT < dur) {
      if (G.state !== 'run') { log.push({ end: G.state, t: +G.runTime.toFixed(2), msg: $('msg').textContent, s: c.prog ? +c.prog.s.toFixed(1) : null }); break; }
      const p = st.project(c.x, c.z, c.hint), s = p ? p.s : 0, L = typeof lat === 'function' ? lat(s, G.runTime) : lat;
      const ld = 6 + c.speed() * 0.45, [tx, tz] = st.posAt((s + ld) / DS, 1, L), al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.yaw), ex = v - c.speed();
      G.input = o.idle ? {} : { steerAbs: clamp(al * 1.4 - c.w * 0.12, -1, 1), up: ex > 0.3, thrAbs: clamp(ex * 0.5, 0.1, 1), down: ex < -1, brkAbs: clamp(-ex * 0.4, 0, 1) };
      physicsStep(); n++;
      if (n % 60 === 0) log.push({ t: +G.runTime.toFixed(2), s: +s.toFixed(1), lat: p ? +p.lat.toFixed(2) : null, kmh: +(c.speed() * 3.6).toFixed(0) });
    }
    G.input = {}; return log;
  },
  // a crash runs its tumble, the replay ends: back on the road
  finishCrash() {
    let k = 0; while (G.state === 'crash' && k++ < 4000) physicsStep();
    if (G.state === 'replay') endReplay();
    return { state: G.state, t: +G.runTime.toFixed(2), s: G.car.prog ? +G.car.prog.s.toFixed(1) : null, lat: G.car.prog ? +G.car.prog.lat.toFixed(2) : null };
  },
  // the trams' fronts at clock t within r metres of s
  near(s, t, r = 60) { return G.W.zhTrams.map((tr, k) => ({ k, dir: tr.dir, s: +tr.sAt(t).toFixed(1) })).filter(q => Math.abs(q.s - s) < r); },
  /* The whole stage with a driver who dodges trams: autodrive's speed plan (times f) and a lane picked every 0.1 s, the
     nearest of the centre, either tram lane or either strip outside them that no tram will touch over the next 2.5 s
     (looked ahead at the car's speed). t0 seconds on the clock at the start stand in for a slower first part.
     Returns the time, the crashes and where, the moments no lane was clear (two trams side by side), the co-driver's tram
     calls (where the car was, where it said the tram would be met, which side) and where each tram was really met. */
  run(o = {}) {
    o = Object.assign({ f: 1, t0: 0, look: 2.5, maxT: 200 }, o);
    TT.load(); if (typeof measureCar !== 'function') return 'needs the game';
    const m = measureCar(G.carKey), st = G.st, c = G.car, K = st.K, N = st.N;
    const latOf = (j) => { const sf = SURF[SURF_IDX[st.surf[j]]]; const g = sf.name === 'tarmac' ? m.latT : Math.max(0.3, m.latG) * sf.mu / SURF.gravel.mu; return Math.max(0.3, g) * 0.5 * GRAV; };
    const brkOf = (j) => { const sf = SURF[SURF_IDX[st.surf[j]]]; const d = sf.name === 'tarmac' ? m.brakeT : m.brakeG * SURF.gravel.mu / sf.mu; return (100 / 3.6) ** 2 / (2 * d) * 0.65; };
    G.runTime = o.t0;
    const crashes = [], blocked = [], calls = [], met = {}; let steps = 0, plan = 99, lat = 0;
    const cn = window.callNote; window.callNote = (n) => { if (n.kind === 'tram') { const p = st.project(c.x, c.z, c.hint); calls.push({ t: +G.runTime.toFixed(1), at: Math.round(p.s), meet: Math.round(n.s), side: n.dir, what: n.mods[0] }); } return cn(n); };
    const lanes = [0, -3, 3, -4.4, 4.4]; // the centre, well clear of either tram lane, or outside them both
    // the first moment a tram touches the car moving over to lane L (in about a second) at speed v, or 99
    const hit1 = (s, L, v, from) => { for (let u = 0; u <= o.look; u += 0.1) { const ss = s + v * u, i = ss / DS, ii = clamp(Math.round(i), 0, N - 1), [x, z] = st.posAt(i, 1, from + (L - from) * Math.min(1, u / 1.0)); if (moverAt(x, st.Y[ii], z, st.H[ii], G.runTime + u)) return u; } return 99; };
    // ... allowing for a car that speeds up or slows down, and wanders 0.4 m off its line
    const hitIn = (s, L, v, from) => { let m = 99; for (const vv of [v * 0.85, v, v * 1.2 + 3]) for (const w of [0, 0.4, -0.4]) m = Math.min(m, hit1(s, L + w, vv, from)); return m; };
    while (G.runTime < o.maxT && G.state !== 'finish') {
      if (G.state === 'crash') { const p = st.project(c.x, c.z, c.hint); crashes.push({ t: +G.runTime.toFixed(1), s: p ? Math.round(p.s) : null, msg: $('msg').textContent }); TT.finishCrash(); continue; }
      if (G.state !== 'run') break;
      const i = c.hint >= 0 ? c.hint : G.progIdx, v = c.speed(), p = st.project(c.x, c.z, c.hint), s = p ? p.s : i * DS;
      if (steps % 4 === 0) {
        plan = 99;
        for (let k = 1; k < 160; k++) { const j = Math.min(N - 1, i + k), kap = Math.abs(K[j]) || 1e-5, vC = Math.min(90, Math.sqrt(latOf(j) / kap)); plan = Math.min(plan, Math.sqrt(vC * vC + 2 * brkOf(j) * k * DS)); }
        for (const g of st.gaps || []) if (g.a - i > 0 && g.a - i < 90) { let straight = true; for (let q = i; q < g.a; q++) if (Math.abs(K[q]) > 0.008) { straight = false; break; } if (straight) plan = Math.max(plan, 36); }
        plan *= o.f;
      }
      if (steps % 12 === 0 && s > ZH.tram[0] - 150 && s < ZH.tram[1] + 20) {
        const now = p ? p.lat : 0, ok = lanes.filter(L => hitIn(s, L, Math.max(v, 5), now) > o.look);
        if (ok.length) lat = ok.sort((a, b) => Math.abs(a - lat) - Math.abs(b - lat) || Math.abs(a) - Math.abs(b))[0];
        else { // nothing clear moving on: is any lane clear at all (the car already there)? If not, two trams fill the road
          if (!lanes.some(L => hitIn(s, L, Math.max(v, 5), L) > o.look)) blocked.push({ t: +G.runTime.toFixed(1), s: Math.round(s) });
          lat = lanes.slice().sort((a, b) => hitIn(s, b, v, now) - hitIn(s, a, v, now))[0];
        }
      } else if (s >= ZH.tram[1] + 20) lat = 0;
      const ld = 5 + v * 0.3, [tx, tz] = st.posAt(Math.min(N - 2, s / DS + ld / DS), 1, lat);
      const al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.yaw), ex = plan - v;
      G.input = { steerAbs: clamp(al * 1.2 - c.w * 0.1, -1, 1), up: ex > 0.4, thrAbs: clamp(ex * 0.5, 0.15, 1), down: ex < -1.2, brkAbs: clamp(-ex * 0.35, 0, 1) };
      physicsStep(); steps++;
      if (steps % 2 === 0 && G.state === 'run') { zhStep(); G.W.zhTrams.forEach((tr, k) => { const e = tr.dir < 0 ? tr.sAt(G.runTime) : tr.sAt(G.runTime) - (ZH_TRAM.L * ZH_TRAM.n - 0.4); if (met[k] == null && p && Math.abs(e - p.s) < 1.5 && p.s > ZH.tram[0] && p.s < ZH.tram[1]) met[k] = { t: +G.runTime.toFixed(1), s: Math.round(p.s), side: tr.lane > 0 ? 'L' : 'R' }; }); } // the frame's set pieces: tram calls
    }
    G.input = {}; window.callNote = cn;
    const res = { f: o.f, t0: o.t0, time: +(G.runTime + penTotal()).toFixed(2), state: G.state, crashes, blocked: blocked.length ? blocked.filter((b, k) => k === 0 || b.t - blocked[k - 1].t > 0.3) : [], calls, met: Object.values(met) };
    setState('title'); return res;
  },
};
// drive into an oncoming tram (twice) and into the back of one going our way (twice), then stand still where the car
// comes back: it must not be hit again. Each case with the respawn protection and without it (the spot alone)
window.tramTest = function () {
  const out = [], keep = TUNE.v.respawnSafe;
  for (const safe of [keep, 0]) for (const [t0, dirSel] of [[22, -1], [30, -1], [40, 1], [45, 1]]) {
    TUNE.v.respawnSafe = safe;
    TT.load(); const tr = TT.near(1000, t0, 700).filter(q => q.dir === dirSel && q.s > 700 && q.s < 1500)[0]; if (!tr) continue;
    const lane = dirSel < 0 ? ZH_TRAM.lane : -ZH_TRAM.lane, v = dirSel < 0 ? 15 : 25;
    TT.put(dirSel < 0 ? tr.s - 60 : tr.s - 29.6 - 40, lane, v, t0); const a = TT.drive(lane, v, 8); TT.finishCrash();
    const pr = G.st.project(G.car.x, G.car.z, G.car.hint), prot = +G.safeT.toFixed(1), b = TT.drive(pr.lat, 0, 5, { idle: true }), e = b.find(q => q.end);
    out.push({ tram: tr, crash: (a.find(q => q.end) || {}).msg, respawn: { s: +pr.s.toFixed(1), lat: +pr.lat.toFixed(2), protection: prot }, standing5s: e ? e.msg : 'not hit' });
  }
  TUNE.v.respawnSafe = keep; setState('title'); return out;
};

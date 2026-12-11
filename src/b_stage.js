/* ============================================================
   Stage generation: centerline, elevation, surfaces, notes, zones
   ============================================================ */
/* Stage parameters (all optional; defaults are the original random-stage generator):
   len [min,max] m · w corner mix {hp,tight,med,fast} · hpR [min,max] hairpin radius · straightP / straight [min,max]
   jumps / jumpP / crests / crestP / crestAmp · surfaces [[name,w]] · villages n · relief × · half road half-width
   loops [{ at, r }] (a corner that turns 270 degrees and crosses its own road on the level, at that share of the length) ·
   city (90-degree street grid) · cliff (big drops beside the road) · rivers n · logs n · crowd × */
const TUNNEL_PAVE = 5; // a rock gallery (P.tunnel) is tarmac from this many samples before its entry to as many past its exit
function generateStage(seed, biomeKey, P = {}, depth = 0) {
  if (P.path) return tryStage(seed, biomeKey, 0, P); // a drawn stage is the same every time
  let fallback = null;
  const minLen = Math.min(1500, ((P.len && P.len[0]) || 2100) * 0.7);
  for (let attempt = 0; attempt < 40; attempt++) {
    const st = tryStage(seed, biomeKey, attempt, P);
    if (st && st.N * DS > minLen) return st;
    if (st && (!fallback || st.N > fallback.N)) fallback = st;
  }
  return fallback || (depth < 6 ? generateStage((seed * 31 + 7) % 99999 + 1, biomeKey, P, depth + 1) : null);
}

function tryStage(seed, biomeKey, attempt, P = {}) {
  const B = BIOMES[biomeKey];
  const R = rngTools(mulberry32((Math.imul(seed | 0, 2654435761) ^ Math.imul(attempt + 1, 0x9E3779B1)) >>> 0));
  const X = [], Z = [], H = [], K = [];
  const CELL = 20, grid = new Map();
  const gk = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
  let x = 0, z = 0, h = R.range(0, TAU);
  const goal = h;
  const push = (px, pz, ph, pk) => {
    X.push(px); Z.push(pz); H.push(ph); K.push(pk);
    const k = gk(Math.floor(px / CELL), Math.floor(pz / CELL));
    let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(X.length - 1);
  };
  push(x, z, h, 0);
  const sim = (parts) => {
    const out = []; let sx = x, sz = z, sh = h;
    for (const [len, k0, k1] of parts) {
      const n = Math.max(1, Math.round(len / DS));
      for (let i = 0; i < n; i++) {
        const kk = lerp(k0, k1, (i + 0.5) / n);
        sh += kk * DS; sx += Math.sin(sh) * DS; sz += Math.cos(sh) * DS;
        out.push([sx, sz, sh, kk]);
      }
    }
    return out;
  };
  const MIN = P.minSep || 38; // closest two separate sections may run (switchbacks need less)
  const clearOf = (pts) => {
    const lim = X.length - 30;
    for (const p of pts) {
      const cx = Math.floor(p[0] / CELL), cz = Math.floor(p[1] / CELL);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        const a = grid.get(gk(cx + dx, cz + dz)); if (!a) continue;
        for (let q = 0; q < a.length; q++) {
          const i = a[q]; if (i >= lim) continue;
          const ex = X[i] - p[0], ez = Z[i] - p[1];
          if (ex * ex + ez * ez < MIN * MIN) return false;
        }
      }
    }
    return true;
  };
  const commit = (pts) => { for (const p of pts) push(p[0], p[1], p[2], p[3]); const l = pts[pts.length - 1]; x = l[0]; z = l[1]; h = l[2]; };

  const loops = []; // P.loops: { i0, i1 } the whole piece, { t0, t1 } its bend, { a, b } where its road crosses itself (first and second pass), { cx, cz, r, dir }
  if (P.path && P.path2) {
    // a drawn map in two pieces joined by a helicopter flight (P.at.flight): the second piece's samples follow straight on
    // from the first's last one, so the one step between them (flyIdx) spans the whole flight and has no road
    const ro = P.runout; P.runout = DS; pathCenterline(P, X, Z, H, K); P.runout = ro;
    const y1 = P.pathY, P2 = { path: P.path2, runout: P.runout }, X2 = [], Z2 = [], H2 = [], K2 = [];
    pathCenterline(P2, X2, Z2, H2, K2);
    P.flyIdx = X.length - 1; X.push(...X2); Z.push(...Z2); H.push(...H2); K.push(...K2); P.pathY = y1.concat(P2.pathY);
  } else if (P.path) { pathCenterline(P, X, Z, H, K); } else {
  commit(sim([[84, 0, 0]]));
  const TARGET = R.range((P.len || [2100])[0], (P.len || [0, 2600])[1]);
  let len = 84, lastCorner = true, guard = 0, didLong = !P.longStraight;
  while (len < TARGET && guard++ < 600) {
    // a looping corner: straight on past the crossing, three quarters of a circle the long way round, and straight across
    // the road you came in on. It leaves at a right angle to the way it came, like any street corner here
    const lo = P.loops && loops.length < P.loops.length && !lastCorner && len > TARGET * P.loops[loops.length].at ? P.loops[loops.length] : null;
    if (lo) {
      const dev = wrapA(h - goal), lead = lo.r + 24, lt = 6, arc = lo.r * Math.PI * 1.5 - lt;
      for (const dir of [1, -1]) { // a left one if the road may then go on that way
        if (Math.abs(wrapA(dev - dir * Math.PI / 2)) > 1.7) continue;
        const kk = dir / lo.r, pts = sim([[lead, 0, 0], [lt, 0, kk], [arc, kk, kk], [lt, kk, 0], [lo.r + 38, 0, 0]]);
        if (!clearOf(pts)) continue;
        const i0 = X.length; commit(pts); len += pts.length * DS; lastCorner = true;
        // where it crosses itself: the closest pair of samples far apart along it
        let best = 1e9, a = 0, b = 0;
        for (let p = i0; p < i0 + lead / DS; p++) for (let q = p + 20; q < X.length; q++) { const d = Math.hypot(X[p] - X[q], Z[p] - Z[q]); if (d < best) { best = d; a = p; b = q; } }
        const m = i0 + Math.round((lead + lt) / DS) + 2;
        loops.push({ i0, i1: X.length - 1, a, b, t0: i0 + (lead >> 1), t1: X.length - 1 - ((lo.r + 38) >> 1), r: lo.r, dir, cx: X[m] + Math.cos(H[m]) * dir * lo.r, cz: Z[m] - Math.sin(H[m]) * dir * lo.r });
        break;
      }
      if (lastCorner) continue;
    }
    if (lastCorner && R.chance(P.city ? 1 : (P.straightP != null ? P.straightP : 0.7))) {
      let L = P.city ? R.range(26, 62) : R.range((P.straight || [24])[0], (P.straight || [0, 120])[1]);
      // one long straight once the stage is under way (the harbour's container jump needs the run-up and landing)
      const tryLong = !didLong && len > TARGET * 0.3; if (tryLong) L = P.longStraight;
      const pts = sim([[L, 0, 0]]); lastCorner = false;
      if (clearOf(pts)) { commit(pts); len += L; if (tryLong) didLong = true; }
      continue;
    }
    let ok = false;
    for (let a = 0; a < 14 && !ok; a++) {
      const Wc = P.w || { hp: 0.14, tight: 0.2, med: 0.36, fast: 0.35 };
      const cls = P.city ? 'city' : R.weighted([['hp', Wc.hp], ['tight', Wc.tight], ['med', Wc.med], ['fast', Wc.fast]]);
      let Rr, ang;
      if (cls === 'city') { Rr = R.range(7, 9.5); ang = Math.PI / 2; }
      else if (cls === 'hp') { Rr = R.range((P.hpR || [8.5])[0], (P.hpR || [0, 13])[1]); ang = R.range(2.55, 3.1); }
      else if (cls === 'tight') { Rr = R.range(16, 27); ang = R.range(0.95, 2.0); }
      else if (cls === 'med') { Rr = R.range(28, 58); ang = R.range(0.55, 1.7); }
      else { Rr = R.range(62, 140); ang = R.range(0.3, 1.0); }
      if (a > 7 && !P.city) ang *= 0.55;
      const dev = wrapA(h - goal), toward = dev > 0 ? -1 : 1;
      let dir = Math.abs(dev) > 1.25 ? toward : (R.chance(0.5 + Math.abs(dev) * 0.3) ? toward : -toward);
      if (a % 2 === 1) dir = -dir;
      const kk = dir / Rr;
      let Lt = P.city ? 2.5 : clamp(ang * Rr * 0.28, 6, 24), arc = ang * Rr - Lt;
      if (arc < 0) { Lt = ang * Rr; arc = 0; }
      const parts = [[Lt, 0, kk]]; if (arc > 0.5) parts.push([arc, kk, kk]); parts.push([Lt, kk, 0]);
      const pts = sim(parts);
      if (clearOf(pts)) { commit(pts); len += pts.length * DS; ok = true; lastCorner = true; }
    }
    if (!ok) {
      const pts = sim([[30, 0, 0]]);
      if (clearOf(pts)) { commit(pts); len += 30; lastCorner = false; }
      else if (len > 1400) break; else return null;
    }
  }
  }
  if (P.loops && !P.path && loops.length < P.loops.length) return null; // every loop or another try
  const runStart = P.path ? X.length - (P.loop ? 0 : Math.round((P.runout || 90) / DS)) : X.length;
  if (!P.path) {
    const pts = sim([[120, 0, 0]]);
    if (!clearOf(pts)) { /* shorten the run-out if it would touch an earlier section */
      const p2 = sim([[70, 0, 0]]); commit(p2);
    } else commit(pts);
  }
  const N = X.length;

  /* ---- elevation ---- */
  const sd = (seed * 13 + 7) | 0, relief = B.relief * (P.relief || 1);
  const base = (px, pz) => relief * fbm(px / 320, pz / 320, sd, 3) + relief * 0.3 * fbm(px / 110, pz / 110, sd + 50, 2);
  let yb = new Float32Array(N);
  for (let i = 0; i < N; i++) yb[i] = base(X[i], Z[i]);
  if (P.path) for (let i = 0; i < N; i++) yb[i] = P.pathY[i]; // a drawn stage brings its own heights
  const smoothArr = (a, w) => {
    const o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      let s = 0, c = 0;
      for (let k = Math.max(0, i - w); k <= Math.min(a.length - 1, i + w); k++) { s += a[k]; c++; }
      o[i] = s / c;
    }
    return o;
  };
  const fly = P.path && P.path2 ? P.flyIdx : -1;
  if (fly >= 0) { const a = smoothArr(yb.slice(0, fly + 1), 5), b = smoothArr(yb.slice(fly + 1), 5); yb = new Float32Array(N); yb.set(a); yb.set(b, fly + 1); } // each piece on its own
  else yb = P.path ? smoothArr(yb, 5) : smoothArr(smoothArr(yb, 22), 22);
  // mountain stages climb steadily along the road
  if (P.cliff) { const climb = P.climb != null ? P.climb : 0.05; for (let i = 0; i < N; i++) yb[i] += climb * i * DS; }
  const Y = new Float32Array(yb);
  const feats = [];
  {
    // straight runs, longest first for the canyon
    const runs = [];
    for (let i = 70; i < N - 70;) {
      if (Math.abs(K[i]) < 0.002) { let j = i; while (j < N - 45 && Math.abs(K[j]) < 0.002) j++; runs.push([i, j]); i = j + 10; } else i++;
    }
    const used = new Set();
    // a canyon jump needs a long straight: 36 m of kicker, a 28 m gap, then a long landing; the lip goes late in the straight
    for (let c = 0; c < (P.canyons || 0); c++) {
      const r = runs.filter(([a, b]) => !used.has(a) && (b - a) * DS >= 150 && a > N * 0.25).sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0];
      if (!r) break; used.add(r[0]); feats.push({ type: 'canyon', i0: r[0] + Math.max(18, r[1] - r[0] - 55), gap: P.canyonGap || 14 });
    }
    const js = P.jumpScale || 1;
    let jumps = 0, crests = 0;
    for (const [i, j] of runs) {
      if (used.has(i)) continue;
      const run = (j - i) * DS;
      if (run >= (js > 1 ? 120 : 86) && jumps < (P.jumps != null ? P.jumps : 3) && R.chance(P.jumpP || 0.65)) { feats.push({ type: 'jump', i0: i + (js > 1 ? 18 : 13), js }); jumps++; }
      else if (run >= 46 && crests < (P.crests != null ? P.crests : 5) && R.chance(P.crestP || 0.5)) { feats.push({ type: 'crest', i0: Math.floor((i + j) / 2) }); crests++; }
    }
    // crests into corners (P.cornerCrests: how many): a sharper brow on the straight just before a medium corner, so the
    // car goes light and flies straight, lands in line on the last of the straight and only then turns in. Called
    // "Crest into 4 right". The brow takes the place of a plain crest on that straight
    if (P.cornerCrests) {
      const CC_LEAD = 28, CC_RUN = 12; // samples: the brow's top this far before the turn-in, and this much straight before the brow
      // the first P.cornerCrestsLate of them sit closer to the corner (CC_LATE): the car still lands before the turn-in, but
      // only just, so it has to come down already turning in, sideways, or it slides off on the outside
      const CC_LATE = 23;
      const cc = [];
      for (let i = 80; i < N - 80;) {
        if (Math.abs(K[i]) < 0.009) { i++; continue; }
        let j = i, kmax = 0; while (j < N - 80 && Math.abs(K[j]) >= 0.006 && Math.sign(K[j]) === Math.sign(K[i])) { kmax = Math.max(kmax, Math.abs(K[j])); j++; }
        if ((j - i) * DS >= 24 && kmax < 0.045) { // not the hairpins: too slow to go light
          let a = i; while (a > 0 && K[a - 1] !== 0) a--; // the turn-in: where the road starts to bend
          let b = a; while (b > 0 && K[b - 1] === 0) b--; // the straight before it starts here
          if (a - b >= CC_LEAD + CC_RUN) cc.push({ i0: a - CC_LEAD, b, a });
        }
        i = j + 10;
      }
      let n = 0, taken = 0;
      for (const c of cc.sort(() => R.f() - 0.5)) {
        if (n >= P.cornerCrests) break;
        const plain = f => f.type === 'crest' && !f.corner && f.i0 > c.b - 10 && f.i0 < c.a; // the plain crest on this straight
        if (feats.some(f => !plain(f) && Math.abs(f.i0 - c.i0) < 45)) continue;
        for (let q = feats.length - 1; q >= 0; q--) if (plain(feats[q])) { feats.splice(q, 1); taken++; }
        const late = n < (P.cornerCrestsLate || 0);
        feats.push({ type: 'crest', i0: late ? c.a - CC_LATE : c.i0, amp: 1.4, w: 10, corner: true, late }); n++;
      }
      // the plain crests they took go on the next free straights, so the count of plain crests stays as asked
      for (const [i, j] of runs) {
        if (taken <= 0) break;
        const i0 = Math.floor((i + j) / 2);
        if ((j - i) * DS >= 46 && !feats.some(f => Math.abs(f.i0 - i0) < 45)) { feats.push({ type: 'crest', i0 }); taken--; }
      }
    }
    feats.sort((a, b) => a.i0 - b.i0);
  }
  // launch profile, u metres from the lip: kicker up to hK, a gap the road doesn't cover, a deck that runs down from hD,
  // and a dip of D metres under the landing (road and ground together) so a long flight comes down onto a downslope
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const launch = (f, L) => {
    const qa = -Math.ceil(L.LK / DS), qb = Math.ceil((L.G + L.LD2 + L.LR) / DS);
    for (let q = qa; q <= qb; q++) {
      const k = f.i0 + q; if (k < 0 || k >= N) continue;
      const u = q * DS;
      let add = 0, dip = 0;
      if (u <= 0) add = L.hK * Math.pow(Math.max(0, (u + L.LK) / L.LK), 1.5);
      else if (u >= L.G) add = L.hD * (1 - smooth(L.G, L.G + L.LD, u));
      if (u >= L.G) dip = u < L.G + L.LD2 ? -L.D * smooth(L.G, L.G + L.LD2, u) : -L.D * (1 - smooth(L.G + L.LD2, L.G + L.LD2 + L.LR, u));
      Y[k] += add + dip; yb[k] += dip;
    }
  };
  for (const f of feats) {
    // shapes found by searching for soft landings (impact under 8) from 90 to 160 km/h; the canyon needs about 95 km/h to clear
    if (f.type === 'canyon') { launch(f, { hK: 3, LK: 36, G: f.gap * DS, hD: 0.6, LD: 20, D: 10, LD2: 130, LR: 220 }); continue; }
    if (f.type === 'jump' && f.js > 1) { launch(f, { hK: 1.6, LK: 36, G: 0, hD: 1.6, LD: 20, D: 6, LD2: 130, LR: 220 }); continue; }
    for (let q = -14; q <= 14; q++) {
      const k = f.i0 + q; if (k < 0 || k >= N) continue;
      const u = q * DS; let add = 0;
      if (f.type === 'jump') {
        if (u <= 0 && u >= -18) add = 1.6 * Math.pow((u + 18) / 18, 1.7);
        else if (u > 0 && u <= 6) add = 1.6 * Math.pow(1 - u / 6, 2);
      } else { const w = f.w || 13; add = (f.amp || P.crestAmp || 1.0) * Math.exp(-(u / w) * (u / w)); }
      Y[k] += add;
    }
  }
  // a loop lies level from one crossing to the other (both passes meet at one height), easing back to the road's own after
  for (const lp of loops) {
    const a = lp.a - 8, b = lp.b + 8, E = 24; let m = 0; for (let k = a; k <= b; k++) m += yb[k]; m /= b - a + 1;
    for (let k = Math.max(0, a - E); k <= Math.min(N - 1, b + E); k++) { const w = 1 - smooth(0, E, Math.max(a - k, k - b, 0)); yb[k] = lerp(yb[k], m, w); Y[k] = lerp(Y[k], m, w); }
  }
  // a drawn map can shape its own road by distance along the path (P.at): decks, kickers and gaps
  const atGaps = P.path && P.at ? pathShapes(P.at, Y, N) : [];
  // over a canyon the road line runs straight from lip to deck (the camera and progress use it; there is no road there)
  const gaps = feats.filter(f => f.type === 'canyon').map(f => ({ a: f.i0, b: f.i0 + f.gap })).concat(atGaps);
  if (fly >= 0) gaps.push({ a: fly, b: fly + 1, fly: true }); // the flight: no road, and project never lands on it
  for (const g of gaps) for (let k = g.a + 1; k < g.b; k++) Y[k] = lerp(Y[g.a], Y[g.b], (k - g.a) / (g.b - g.a));
  // a drawn map whose road passes over and under itself (P.at.layers): which samples are decks over another stretch
  const over = P.path && P.at && P.at.layers ? pathLayers(P, X, Z, Y, yb, N) : null;

  /* ---- surfaces ---- */
  const surf = new Uint8Array(N);
  {
    let s = 0, prev = null;
    while (s < N) {
      const L = R.int(80, 200);
      const SL = P.surfaces || B.surfaces; let t = R.weighted(SL); if (t === prev) t = R.weighted(SL);
      for (let k = s; k < Math.min(N, s + L); k++) surf[k] = SURF_IDX.indexOf(t);
      prev = t; s += L;
    }
    for (let k = 0; k < 40; k++) surf[k] = surf[40];
    // a drawn map can name its surfaces by distance: [[metres, 'gravel'], ...], each until the next
    if (P.at && P.at.surf) for (const [s0, name] of P.at.surf) for (let k = Math.max(0, Math.round(s0 / DS)); k < N; k++) surf[k] = SURF_IDX.indexOf(name);
  }
  /* ---- villages ---- */
  const villages = [];
  {
    const n = P.villages != null ? P.villages : (R.chance(B.village) ? 1 : 0) + (R.chance(B.village * 0.35) ? 1 : 0);
    if (P.city) villages.push({ a: 16, b: N - 30 });
    else for (let v = 0; v < n * 3 && villages.length < n; v++) {
      const L = R.int(60, 95), a = R.int(110, Math.max(120, N - 160));
      if (villages.some(o => Math.abs(o.a - a) < 200)) continue;
      villages.push({ a, b: Math.min(N - 60, a + L) });
    }
    const hasTar = (P.surfaces || B.surfaces).some(s => s[0] === 'tarmac');
    if (hasTar) for (const v of villages) for (let k = v.a - 10; k < v.b + 10; k++) if (k >= 0 && k < N) surf[k] = 0;
  }

  /* ---- stage features: river fords, logs ---- */
  const rivers = [], logs = [];
  {
    const busy = (i, r) => feats.some(f => Math.abs(f.i0 - i) < r) || rivers.some(o => Math.abs(o.i - i) < r) || logs.some(o => Math.abs(o.i - i) < r);
    const pick = (n, gap, out, make) => {
      for (let t = 0; t < n * 40 && out.length < n; t++) {
        const i = R.int(70, N - 90);
        if (Math.abs(K[i]) > 0.02 || busy(i, gap)) continue;
        out.push(make(i));
      }
      out.sort((a, b) => a.i - b.i);
    };
    // each river meanders across the valley; amp/freq/ph shape the bends, and it meets the road square-on
    pick(P.rivers || 0, 40, rivers, (i) => ({ i, w: R.range(7, 11), amp: R.range(7, 16), freq: R.range(0.025, 0.05), ph: R.range(0, TAU) }));
    // the road (and the ground model it sits on) dips into each ford
    // a canyon under each gap; a drawn map's open gaps (between buildings) keep their ground, its trenches run straight
    for (const g of gaps) {
      if (g.open) continue;
      const rv = { i: (g.a + g.b) >> 1, w: (g.b - g.a) * DS - 2, amp: R.range(10, 20), freq: R.range(0.02, 0.035), ph: R.range(0, TAU), canyon: true, depth: P.canyonDepth || 17 };
      if (g.trench) Object.assign(rv, { amp: 0, depth: g.trench, dry: true });
      rivers.push(rv);
    }
    for (const rv of rivers) if (!rv.canyon) for (let q = -16; q <= 16; q++) { const k = rv.i + q; if (k >= 0 && k < N) { const dd = 0.85 * (0.5 + 0.5 * Math.cos(Math.PI * q / 16)); Y[k] -= dd; yb[k] -= dd; } }
    for (const rv of rivers) rv.y = rv.canyon ? Y[rv.i] - rv.depth : Y[rv.i] + 0.34; // water surface: about a wheel's depth over the road
    pick(P.logs || 0, 18, logs, (i) => ({ i, r: R.range(0.22, 0.32), skew: R.range(-0.25, 0.25) }));
  }
  /* ---- pace notes from geometry ---- */
  const kc = new Float32Array(N);
  for (let i = 1; i < N - 1; i++) kc[i] = wrapA(H[i + 1] - H[i - 1]) / (2 * DS);
  const ks = new Float32Array(N);
  for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 3); k <= Math.min(N - 1, i + 3); k++) { s += kc[k]; c++; } ks[i] = s / c; }
  const thr = 1 / 150;
  const mark = new Int8Array(N);
  for (let i = 0; i < N; i++) mark[i] = Math.abs(ks[i]) > thr ? Math.sign(ks[i]) : 0;
  for (let i = 1; i < N - 1; i++) if (!mark[i]) {
    let a = 0, b = 0;
    for (let k = 1; k <= 3; k++) { if (!a && i - k >= 0 && mark[i - k]) a = mark[i - k]; if (!b && i + k < N && mark[i + k]) b = mark[i + k]; }
    if (a && a === b) mark[i] = a;
  }
  const notes = [];
  for (let i = 0; i < N;) {
    if (!mark[i]) { i++; continue; }
    const sg = mark[i]; let j = i; while (j < N && mark[j] === sg) j++;
    let ang = 0, kmax = 0, apex = i;
    for (let k = i; k < j; k++) { ang += ks[k] * DS; if (Math.abs(ks[k]) > kmax) { kmax = Math.abs(ks[k]); apex = k; } }
    if (Math.abs(ang) >= 0.2 && !(fly >= 0 && i <= fly + 6 && j >= fly - 6)) { // the turn between a flight's two pieces is no corner
      const Rm = 1 / kmax, arc = (j - i) * DS;
      let sev = Rm >= 110 ? 6 : Rm >= 70 ? 5 : Rm >= 45 ? 4 : Rm >= 30 ? 3 : Rm >= 19 ? 2 : 1;
      // callFloor (a stage's choice): a bend that turns little is never called tight, however tight its radius, since the
      // line through it straightens it (below 25° at most a 6, below 45° a 5, below 70° a 4). Dakar's S-bends on open sand
      if (P.callFloor) { const deg = Math.abs(ang) * 180 / Math.PI; sev = Math.max(sev, deg < 25 ? 6 : deg < 45 ? 5 : deg < 70 ? 4 : 1); }
      const hairpin = Math.abs(ang) > 2.3 && Rm < 18;
      const mods = [];
      if (arc > 60 && !hairpin) mods.push('long');
      const third = Math.max(1, Math.floor((j - i) / 3));
      let k1 = 0, k3 = 0;
      for (let k = i; k < i + third; k++) k1 += Math.abs(ks[k]);
      for (let k = j - third; k < j; k++) k3 += Math.abs(ks[k]);
      if (!hairpin && arc > 30) { if (k3 > k1 * 1.35) mods.push('tightens'); else if (k1 > k3 * 1.35) mods.push('opens'); }
      const loop = loops.some(lp => i > lp.a && j < lp.b + 4 && Math.abs(ang) > 4);
      if (loop) mods.length = 0; // "Loop left" says it all
      notes.push({ kind: 'corner', s: i * DS, len: arc, i0: i, i1: j, apex, dir: ang > 0 ? 'L' : 'R', sev, hairpin: hairpin && !loop, loop, ang, R: Rm, mods });
    }
    i = j;
  }
  for (const f of feats) {
    if (f.type === 'canyon') { notes.push({ kind: 'jump', canyon: true, s: (f.i0 - 18) * DS, len: 14, i0: f.i0, mods: [] }); continue; }
    const n = { kind: f.type, s: (f.i0 - (f.type === 'jump' ? (f.js > 1 ? 18 : 9) : 6)) * DS, len: 14, i0: f.i0, mods: [] };
    if (f.corner) n.into = true; // a crest into a corner is always called "Crest into ..."
    notes.push(n);
  }
  for (const g of atGaps) notes.push({ kind: 'jump', s: (g.a - 14) * DS, len: 14, i0: g.a, mods: [] });
  // a drawn map's kickers (a dune crest, a ramp) are jumps too, unless a gap's own call already covers them
  // a drawn map's brows (gen.at.crests: metres along the road) that are no kicker: called "crest" (drawn: no crowd
  // drawn for them, so the scenery's random numbers stay as they were)
  if (P.path && P.at) for (const s of P.at.crests || []) { const i0 = Math.round(s / DS); if (i0 > 0 && i0 < N) notes.push({ kind: 'crest', s: (i0 - 6) * DS, len: 14, i0, mods: [], drawn: true }); }
  if (P.path && P.at) for (const q of P.at.kick || []) { const i0 = Math.round(q.s / DS); if (i0 > 0 && i0 < N && !atGaps.some(g => Math.abs(g.a - i0) < 15)) notes.push({ kind: 'jump', s: (i0 - 9) * DS, len: 14, i0, mods: [] }); }
  // a drawn map's bends too gentle for the geometry to call (gen.at.calls: [[s0, s1], ...], metres along the road):
  // called all the same, graded by their tightest radius as any corner (Carrier Run's last bend before the finish)
  if (P.path && P.at) for (const [s0, s1] of P.at.calls || []) {
    const i = Math.round(s0 / DS), j = Math.round(s1 / DS); if (i < 1 || j >= N || notes.some(n => n.kind === 'corner' && n.i0 < j && n.i1 > i)) continue;
    let ang = 0, kmax = 1e-6, apex = i; for (let k = i; k < j; k++) { ang += ks[k] * DS; if (Math.abs(ks[k]) > kmax) { kmax = Math.abs(ks[k]); apex = k; } }
    const Rm = 1 / kmax, sev = Rm >= 110 ? 6 : Rm >= 70 ? 5 : Rm >= 45 ? 4 : Rm >= 30 ? 3 : Rm >= 19 ? 2 : 1;
    notes.push({ kind: 'corner', s: i * DS, len: (j - i) * DS, i0: i, i1: j, apex, dir: ang > 0 ? 'L' : 'R', sev, hairpin: false, loop: false, ang, R: Rm, mods: [] });
  }
  const startIdx = P.loop ? (P.startIdx || 8) : 8, finishIdx = P.loop ? startIdx : Math.min(N - 28, runStart + 6); // finish line sits on the straight run-out, never in the last corner
  if (!P.loop) notes.push({ kind: 'finish', s: finishIdx * DS, len: 8, i0: finishIdx, mods: [] });
  notes.sort((a, b) => a.s - b.s);
  const DIST = [30, 40, 50, 60, 70, 80, 100, 120, 150, 200];
  for (let n = 0; n < notes.length - 1; n++) {
    const a = notes[n], b = notes[n + 1];
    const gap = b.s - (a.s + a.len);
    if (gap < 22 || (a.into && b.kind === 'corner')) a.link = 'into';
    else if (gap >= 30) { let best = DIST[0]; for (const d of DIST) if (Math.abs(d - gap) < Math.abs(best - gap)) best = d; a.link = String(best); }
  }

  /* ---- set pieces placed on the finished road (they never move it) ---- */
  // a rock gallery over a gentle stretch in the middle of the stage: the window with the least curvature
  let tunnel = null;
  if (P.tunnel) {
    let best = 1e9;
    for (let a = Math.floor(N * 0.3); a < Math.floor(N * 0.75) - P.tunnel; a += 2) {
      let m = 0; for (let k = a - 6; k < a + P.tunnel + 6; k++) m = Math.max(m, Math.abs(ks[k]));
      if (m < best && !feats.some(f => f.i0 > a - 20 && f.i0 < a + P.tunnel + 20)) { best = m; tunnel = { a, b: a + P.tunnel, kmax: m }; }
    }
    // the gallery is paved: tarmac from just before its entry to just past its exit, so a change of surface never
    // falls inside it (Col du Ciel's turned to gravel halfway through, right before the bend in it). TUNNEL_PAVE
    // samples either side: the road's colour blends over ±4, so the mouths stay tarmac-coloured too
    if (tunnel) for (let k = Math.max(0, tunnel.a - TUNNEL_PAVE); k <= Math.min(N - 1, tunnel.b + TUNNEL_PAVE); k++) surf[k] = SURF_IDX.indexOf('tarmac');
  }
  // a level crossing on a straight stretch, nearest to 42% of the way
  let crossing = null;
  if (P.crossing) {
    let best = 1e9;
    for (let i = Math.floor(N * 0.25); i < Math.floor(N * 0.65); i++) {
      let m = 0; for (let k = i - 18; k <= i + 18; k++) m = Math.max(m, Math.abs(ks[k]));
      if (m > 1 / 220 || feats.some(f => Math.abs(f.i0 - i) < 40) || villages.some(v => i > v.a - 20 && i < v.b + 20)) continue;
      const d = Math.abs(i - N * 0.42); if (d < best) { best = d; crossing = { i, skew: 0.22 }; }
    }
  }
  /* ---- scenery zones per side ---- */
  const zones = { 1: [], '-1': [] };
  for (const side of [1, -1]) {
    let s = 0, prev = '';
    while (s < N) {
      const L = R.int(55, 160);
      let t = R.weighted(B.zones); if (t === prev) t = R.weighted(B.zones);
      zones[side].push({ a: s, b: Math.min(N, s + L), type: t, fence: R.chance(0.55), poles: R.chance(0.35), wall: R.chance(0.5) });
      prev = t; s += L;
    }
  }

  /* ---- road spatial hash and queries ---- */
  const rh = new Map(), RC = 16;
  const rk = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
  for (let i = 0; i < N; i++) { const k = rk(Math.floor(X[i] / RC), Math.floor(Z[i] / RC)); let a = rh.get(k); if (!a) { a = []; rh.set(k, a); } a.push(i); }
  const st = {
    seed, key: biomeKey, biome: B, N, X, Z, H, K: ks, Y, YB: yb, surf, notes, feats, zones, villages,
    half: P.half || 3.6, startIdx, finishIdx, base, len: N * DS, P, rivers, logs, gaps, loops, loop: !!P.loop, tunnel, crossing, flyIdx: fly,
    downX: -Math.sin(goal), downZ: -Math.cos(goal), // the mountain falls away against the direction of travel
    sea: null,
  };
  // a drawn map's road can widen (gen.at.wide: [{ s0, s1, half }]: that half-width at s0, easing to the normal one by
  // s1, either way along the road; or with rin / rout, that half-width all the way from s0 to s1, easing in over rin
  // metres before and out over rout after: a ski run)
  if (P.at && P.at.wide) {
    const hw = new Float32Array(N).fill(st.half);
    for (const w of P.at.wide) {
      const run = w.rin != null || w.rout != null, a = run ? w.s0 - (w.rin || 0) : Math.min(w.s0, w.s1), b = run ? w.s1 + (w.rout || 0) : Math.max(w.s0, w.s1);
      for (let k = 0; k < N; k++) {
        const s = k * DS; if (s < a || s > b) continue;
        const f = run ? Math.min(w.s0 > a ? smoothstep(a, w.s0, s) : 1, b > w.s1 ? smoothstep(b, w.s1, s) : 1) : 1 - smoothstep(w.s0, w.s1, s);
        hw[k] = Math.max(hw[k], lerp(st.half, w.half, f));
      }
    }
    st.halfW = hw;
    st.edge = (i) => hw[i]; // the drivable half-width
  }
  st.nearestIdx = (px, pz, rings = 2) => {
    const cx = Math.floor(px / RC), cz = Math.floor(pz / RC);
    let best = 1e18, bi = -1;
    for (let r = 1; r <= rings; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (r > 1 && Math.abs(dx) < r && Math.abs(dz) < r) continue;
        const a = rh.get(rk(cx + dx, cz + dz)); if (!a) continue;
        for (let q = 0; q < a.length; q++) { const i = a[q], ex = X[i] - px, ez = Z[i] - pz, d = ex * ex + ez * ez; if (d < best) { best = d; bi = i; } }
      }
      if (bi >= 0 && r >= 1 && Math.sqrt(best) < r * RC) break;
    }
    return bi;
  };
  st.roadDist = (px, pz) => {
    const i = st.nearestIdx(px, pz, 2);
    if (i < 0) return 99;
    return Math.hypot(X[i] - px, Z[i] - pz);
  };
  if (st.edge) st.roadDist = (px, pz) => { const i = st.nearestIdx(px, pz, 2); return i < 0 ? 99 : Math.hypot(X[i] - px, Z[i] - pz) - (st.edge(i) - st.half); }; // scenery keeps off a wide road
  st.project = (px, pz, hint, out) => {
    let best = 1e18, bi = -1, bt = 0;
    const scan = (a, b) => {
      a = Math.max(0, a); b = Math.min(N - 2, b);
      for (let i = a; i <= b; i++) {
        if (i === fly) continue; // the flight's step is no road
        const ax = X[i], az = Z[i], dx = X[i + 1] - ax, dz = Z[i + 1] - az;
        let t = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - px, ez = az + dz * t - pz, d = ex * ex + ez * ez;
        if (d < best) { best = d; bi = i; bt = t; }
      }
    };
    if (hint != null && hint >= 0) scan(hint - 12, hint + 12);
    // on a road that crosses itself, stay on your own stretch: look further along it before taking the nearest road
    let stay = false;
    if (over && hint != null && hint >= 0 && (bi < 0 || best > 100)) { const pb = best, pi = bi, pt = bt; scan(hint - 60, hint + 60); if (best <= 900) stay = true; else { best = pb; bi = pi; bt = pt; } }
    // the same round a loop's crossing: running wide there must not put a car on the other pass (within 20 m it keeps its own)
    if (!stay && bi >= 0 && best <= 400 && loops.length && loops.some(lp => hint >= lp.a - 24 && hint <= lp.b + 24)) stay = true;
    if (!stay && (bi < 0 || best > 100)) {
      const q = st.nearestIdx(px, pz, 4);
      if (q >= 0) { const pb = best; scan(q - 4, q + 4); if (best > pb && bi >= 0) { /* keep */ } }
    }
    if (bi < 0) return null;
    const i = bi, t = bt;
    const hh = H[i] + wrapA(H[i + 1] - H[i]) * t;
    const cx = lerp(X[i], X[i + 1], t), cz = lerp(Z[i], Z[i + 1], t);
    const Lx = Math.cos(hh), Lz = -Math.sin(hh);
    const o = out || {}; // a caller that keeps its own object (each car) gets it refilled instead of a new one per step
    o.i = i; o.t = t; o.lat = (px - cx) * Lx + (pz - cz) * Lz; o.dist = Math.sqrt(best); o.y = lerp(Y[i], Y[i + 1], t); o.s = (i + t) * DS; o.heading = hh;
    return o;
  };
  st.posAt = (i, side, d) => {
    i = clamp(i, 0, N - 1.001);
    if (fly >= 0 && Math.floor(i) === fly) i = i - fly < 0.5 ? fly : fly + 1; // never part way along the flight's step
    const i0 = Math.floor(i), t = i - i0, i1 = Math.min(N - 1, i0 + 1);
    const hh = H[i0] + wrapA(H[i1] - H[i0]) * t;
    const Lx = Math.cos(hh), Lz = -Math.sin(hh);
    return [lerp(X[i0], X[i1], t) + Lx * side * d, lerp(Z[i0], Z[i1], t) + Lz * side * d];
  };
  // the gate at the far side of a loop, from inside its bend to well outside the road: nobody who drives the loop can miss it
  for (const lp of loops) { const m = (lp.t0 + lp.t1) >> 1; lp.gate = [...st.posAt(m, lp.dir, st.half + 1.2), ...st.posAt(m, -lp.dir, st.half + 5)]; }
  if (over) { st.over = over; st.decks = pathDecks(over, N, gaps); } // (before the pads: a deck's shoulders are pads)
  st.pads = P.path && P.at ? pathPads(P.at, st) : [];
  st.shortcuts = P.path && P.at && P.at.shortcuts ? P.at.shortcuts.map(sc => pathShortcut(sc, st)) : [];
  st.floor = P.path && P.at && P.at.hall && P.at.hall.a ? hallFloor(P.at.hall, st) : null;
  if (st.shortcuts.length || st.floor) st.sideRoadAt = (x, z, margin = 0.25) => (st.shortcuts.length ? sideRoadAt(st, x, z, margin) : null) || (st.floor ? floorAt(st.floor, x, z) : null);
  if (P.path && P.at && P.at.water) st.water = P.at.water;
  // thin ice (Frozen Lake): a stretch whose road is a field of shards that can break (SETPIECES.thinIce in c1_ice)
  if (P.path && P.at && P.at.thinIce) { const t = P.at.thinIce; st.thinIce = Object.assign({}, t, { a: Math.floor(t.s0 / DS), b: Math.ceil(t.s1 / DS) }); }
  return st;
}
// is ground at height g at (x, z) under water Wt (st.water or st.sea) by more than m metres? Under a sheet (or far
// water) any ground below the surface is; water only in polygons (a lake on a hilly map) is only inside them, so a
// valley lower down stays dry land
function underWater(Wt, g, m, x, z) {
  if (!Wt || g >= Wt.y - (m || 0)) return false;
  if (Wt.sheet || Wt.far || !Wt.polys || Wt.bands) return true;
  return Wt.polys.some(pl => inPoly(x, z, pl));
}
function inPoly(x, z, pl) {
  let c = false; for (let k = 0, m = pl.length - 1; k < pl.length; m = k++) { const [xa, za] = pl[k], [xb, zb] = pl[m]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c;
}

/* A drawn stage: P.path is a list of [x, z, y] control points in metres (x east, z north, y height).
   A centripetal Catmull-Rom spline through them is resampled every DS metres; P.loop closes it into a circuit
   (the last sample repeats the first so the road ribbon closes). Without loop, a straight run-out of P.runout metres
   follows the last point. Heights go to P.pathY for the elevation pass. */
function pathCenterline(P, X, Z, H, K) {
  X.length = Z.length = H.length = K.length = 0; // drop the random walk's starting point
  const pts = P.path, n = pts.length, loop = !!P.loop, S = P.pathScale || 1;
  const pt = (i) => { const q = loop ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]; return [q[0] * S, q[1] * S, q[2] || 0]; };
  const dense = [];
  const segs = loop ? n : n - 1;
  for (let s = 0; s < segs; s++) {
    const p0 = pt(s - 1), p1 = pt(s), p2 = pt(s + 1), p3 = pt(s + 2);
    const tj = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-3;
    const t0 = 0, t1 = t0 + tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3);
    const steps = 40;
    for (let k = 0; k < steps; k++) {
      const t = t1 + (t2 - t1) * k / steps, out = [];
      for (let c = 0; c < 3; c++) {
        const A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c];
        const A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c];
        const A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
        const B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2;
        const B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
        out.push((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2);
      }
      dense.push(out);
    }
  }
  dense.push(loop ? dense[0].slice() : pt(n - 1));
  // resample by arc length
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = cum[cum.length - 1], ns = Math.max(2, Math.round(L / DS)), ys = [];
  let j = 0;
  for (let s = 0; s <= ns; s++) {
    const d = L * s / ns; while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const u = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), a = dense[j], b = dense[j + 1];
    X.push(lerp(a[0], b[0], u)); Z.push(lerp(a[1], b[1], u)); ys.push(lerp(a[2], b[2], u));
  }
  if (!loop) { // run-out: carry on straight
    const hx = X[X.length - 1] - X[X.length - 2], hz = Z[Z.length - 1] - Z[Z.length - 2], hl = Math.hypot(hx, hz) || 1, yl = ys[ys.length - 1];
    for (let k = 1; k <= Math.round((P.runout || 90) / DS); k++) { X.push(X[X.length - 1] + hx / hl * DS); Z.push(Z[Z.length - 1] + hz / hl * DS); ys.push(yl); }
  }
  const N = X.length;
  for (let i = 0; i < N; i++) {
    const a = loop && i === N - 1 ? 1 : Math.min(N - 1, i + 1), b = loop && i === N - 1 ? N - 2 : Math.max(0, i - 1);
    const i1 = loop && i === N - 1 ? 1 : a, i0 = b;
    H.push(Math.atan2(X[i1] - X[i0], Z[i1] - Z[i0]));
  }
  for (let i = 0; i < N; i++) { const a = Math.min(N - 1, i + 1), b = Math.max(0, i - 1); K.push(wrapA(H[a] - H[b]) / ((a - b) * DS || DS)); }
  P.pathY = ys;
}

/* A drawn map's own road shapes, by distance along the path in metres (P.at):
   lift [{ s0, s1, h, rin, rout }]  the road raised h metres on a deck (a roof, a bridge) while the ground stays where
                                    it is; it rises over rin metres and comes down over rout (cosine ramps; 0 = a sheer edge).
                                    With curve, each ramp is a vertical curve as on a real road: a parabola up out of the
                                    dip and one over the top, meeting halfway, so its bend is a quarter of a cosine ramp's
                                    at the ends and a fifth less in the middle, and never steps from flat to its sharpest
                                    (Iron Works' flyover: rin + rout across the whole bridge, no flat top, so the top is
                                    one long arch; a cosine ramp's crest threw a car off from about 113 km/h)
   level [{ s0, s1, y, rin, rout }] the road at height y (a ship's deck, a jetty), blending in over rin and out over rout
   kick [{ s, h, L, back }]         a kicker whose lip is at s: h metres high, built up over its last L metres. With
                                    back (a kicker with no gap after it, on a dune crest), the road past the lip falls
                                    back over `back` metres on a curve that leaves it at the lip's slope, instead of a
                                    step down of h: heightAt draws a step as a slope from one 2 m sample to the next, and
                                    the car's last moments on the lip took that slope for its own (its vertical speed set
                                    by the ground's slope under it), so it left the lip going down: pulled down after
                                    take-off. With back 6 m (L 18) the first 2 m past the lip run level with the kicker's
                                    base slope and the curve falls away from there, so the car takes off at the lip
   gap  [{ s, len, trench }]        no road from s for len metres. With trench, a dry cut that deep runs under it (falling
                                    in is a crash); without, the ground below stays where it is (the alley between two roofs)
   Returns the gaps as index ranges for st.gaps. */
function pathShapes(at, Y, N) {
  const ramp = (u, L) => L > 0 ? 0.5 - 0.5 * Math.cos(Math.PI * clamp(u / L, 0, 1)) : (u >= 0 ? 1 : 0);
  const vc = (u, L) => { if (!(L > 0)) return u >= 0 ? 1 : 0; const t = clamp(u / L, 0, 1); return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); };
  for (const l of at.level || []) for (let k = 0; k < N; k++) {
    const s = k * DS; if (s < l.s0 || s > l.s1) continue;
    Y[k] = lerp(Y[k], l.y, Math.min(ramp(s - l.s0, l.rin || 0), ramp(l.s1 - s, l.rout || 0)));
  }
  for (const l of at.lift || []) for (let k = 0; k < N; k++) {
    const s = k * DS; if (s < l.s0 || s > l.s1) continue;
    const f = l.curve ? vc : ramp; Y[k] += l.h * Math.min(f(s - l.s0, l.rin || 0), f(l.s1 - s, l.rout || 0));
  }
  for (const q of at.kick || []) for (let k = 0; k < N; k++) {
    const u = k * DS - q.s; if (u > -q.L && u <= 0) Y[k] += q.h * Math.pow((u + q.L) / q.L, 1.5);
    else if (q.back && u > 0 && u < q.back) { const a = 1.5 * q.h / q.L, c = (q.h + a * q.back) / (q.back * q.back); Y[k] += q.h + a * u - c * u * u; }
  }
  return (at.gap || []).map(g => ({ a: Math.round(g.s / DS), b: Math.round((g.s + g.len) / DS), open: !g.trench, trench: g.trench || 0 }));
}
/* Flat tops you can drive on beside the road (the stage's heightAt takes the highest of the road and any top under you):
   pads [{ s0, s1, w }]            a roof: w metres either side of the road from s0 to s1, level with the road's middle
                                   or a deck placed by itself: { x, z, yaw, w, len, y } (w is its half-width)
   walks [{ s0, s1, w }]           pavements on a bridge: w metres either side of the road from s0 to s1, level with it,
                                   never over a gap (st.gaps), so a car beside the road stays on the deck; also the
                                   concrete tops beside a raised road, so what looks solid is
   deckWalk w                      a shoulder w metres wide either side of every deck (a road over another stretch of
                                   itself, st.decks), out to its railings (SETPIECES.bridges)
   A walk over another stretch of the road (st.over) is `lay`: heightAt counts it only for a car on that stretch (its
   hint near the walk's sample), so the road below runs on under it
   quay { s0, s1, side, apron, y } a harbour edge on one side of the road (side 1 left, -1 right): an apron apron metres
                                   wide beside the road, then the quay wall and the water at height y (c_world cuts the basin) */
// half the length of the quay apron's piece at sample k: a piece per sample (DS apart at the road's centre line) has to
// reach further on a bend, where the apron's outer edge runs (1 + curvature × distance) times as far. The drawn slab
// (SETPIECES.harbour) and the pad you drive on use the same length, so there is no concrete without a floor under it.
function quayHalfLen(st, k, apron) {
  const H = st.H, a = Math.max(0, k - 1), b = Math.min(st.N - 1, k + 1), kap = b > a ? Math.abs(wrapA(H[b] - H[a])) / ((b - a) * DS) : 0;
  return DS * 0.75 * (1 + kap * (st.half + apron));
}
function pathPads(at, st) {
  const pads = [], { X, Z, H, Y, N, half } = st;
  const pad = (i, lat, hx, hz, y, kind) => { const [x, z] = st.posAt(i, 1, lat), h = H[Math.round(clamp(i, 0, N - 1))]; pads.push({ x, z, h, c: Math.cos(h), s: Math.sin(h), hx, hz, y, kind, i }); };
  for (const r of at.pads || []) {
    // a deck placed by itself (a ship's flight deck: { x, z, yaw, w, len, y }), or a roof along the road
    if (r.x != null) { pads.push({ x: r.x, z: r.z, h: r.yaw, c: Math.cos(r.yaw), s: Math.sin(r.yaw), hx: r.w, hz: r.len / 2, y: r.y, kind: r.kind || 'deck', i: -1 }); continue; }
    const m = (r.s0 + r.s1) / 2 / DS; pad(m, 0, r.w, (r.s1 - r.s0) / 2, Y[Math.round(m)], 'roof');
  }
  const walks = (at.walks || []).slice();
  if (at.deckWalk && st.decks) for (const d of st.decks) walks.push({ s0: d.a * DS, s1: d.b * DS, w: at.deckWalk });
  for (const r of walks) {
    const a = Math.round(r.s0 / DS), b = Math.min(N - 1, Math.round(r.s1 / DS)), gaps = st.gaps || [];
    for (let k = a; k <= b; k++) {
      if (gaps.some(g => k >= g.a - 1 && k <= g.b + 1)) continue; // the missing span stays missing
      for (const side of [1, -1]) { pad(k, side * (half + r.w / 2 - 0.1), r.w / 2 + 0.1, quayHalfLen(st, k, r.w), Y[k] - 0.05, 'walk'); if (st.over && st.over[k] >= 0) pads[pads.length - 1].lay = true; }
    }
  }
  if (at.quay) {
    const q = at.quay, a = Math.round(q.s0 / DS), b = Math.min(N - 1, Math.round(q.s1 / DS));
    for (let k = a; k <= b; k++) pad(k, q.side * (half + q.apron / 2), q.apron / 2, quayHalfLen(st, k, q.apron), Y[k] - 0.02, 'quay');
    st.sea = { a, b, side: q.side, apron: q.apron, y: q.y };
  }
  st.padHash = new Hash2(8);
  for (const p of pads) st.padHash.insert(p.x, p.z, Math.hypot(p.hx, p.hz), p);
  return pads;
}

/* A drawn map that passes over and under itself (P.at.layers). A sample 6 m or more above another stretch of the road,
   close enough that the two roads overlap, is a deck: over[i] is the stretch below it (or -1). The ground under a deck
   stays at the lower road's level and eases back up to the deck's own over 20 m at each end, so a bridge stands on an
   embankment and the road below runs through at its own height. Returns over (also used by st.project). */
function pathLayers(P, X, Z, Y, yb, N) {
  const half = P.half || 3.6, reach = 2 * half + 6, CELL = 16, grid = new Map(), key = (a, b) => (a + 4096) * 8192 + (b + 4096);
  for (let i = 0; i < N; i++) { const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL)); let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(i); }
  const over = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const cx = Math.floor(X[i] / CELL), cz = Math.floor(Z[i] / CELL); let best = reach;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get(key(cx + dx, cz + dz)) || []) {
      if (Math.abs(i - j) < 30 || Y[i] - Y[j] < 6) continue;
      const d = Math.hypot(X[i] - X[j], Z[i] - Z[j]); if (d < best) { best = d; over[i] = j; }
    }
  }
  // the ground under each deck: the lower road's own ground, blending back over EASE samples beyond each end
  const EASE = 10, low = new Float32Array(N).fill(NaN);
  for (let i = 0; i < N; i++) if (over[i] >= 0) low[i] = Math.min(yb[i], yb[over[i]]);
  const out = Float32Array.from(yb);
  for (let i = 0; i < N; i++) {
    if (low[i] === low[i]) { out[i] = low[i]; continue; }
    let w = 0, v = 0;
    for (let k = 1; k <= EASE; k++) { for (const j of [i - k, i + k]) if (j >= 0 && j < N && low[j] === low[j]) { const ww = 1 - k / (EASE + 1); if (ww > w) { w = ww; v = low[j]; } } if (w) break; }
    if (w) out[i] = lerp(yb[i], Math.min(yb[i], v), w * w * (3 - 2 * w));
  }
  yb.set(out);
  return over;
}
// the decks as spans of consecutive samples, each with the range of the road it passes over (gaps are not decks:
// nothing is built over a jump)
function pathDecks(over, N, gaps) {
  const decks = [], inGap = (i) => gaps.some(g => i >= g.a && i < g.b);
  for (let i = 0; i < N;) {
    if (over[i] < 0 || inGap(i)) { i++; continue; }
    let j = i, u0 = 1e9, u1 = -1; while (j < N && over[j] >= 0 && !inGap(j)) { u0 = Math.min(u0, over[j]); u1 = Math.max(u1, over[j]); j++; }
    decks.push({ a: i, b: j - 1, u0, u1 }); i = j;
  }
  return decks;
}
/* A shortcut (P.at.shortcuts): a short road of its own between two points of the main line.
   { from, to: metres on the main line, via: [[x, z, y], ...] control points between, half: half-width (default 3),
     surf: surface name (default the main line's at from), kick / gap / lift: shapes in metres along the shortcut }
   Driving it counts as progress along the main line between from and to (sideRoadAt), with no corner-cut penalty. */
function pathShortcut(sc, st) {
  const i0 = Math.round(sc.from / DS), i1 = Math.round(sc.to / DS), [ax, az] = st.posAt(i0, 1, 0), [bx, bz] = st.posAt(i1, 1, 0);
  const [px, pz] = st.posAt(i0 - 4, 1, 0), [qx, qz] = st.posAt(i1 + 4, 1, 0);
  const P = { path: [[px, pz, st.Y[i0 - 4]], [ax, az, st.Y[i0]], ...(sc.via || []), [bx, bz, st.Y[i1]], [qx, qz, st.Y[i1 + 4]]], runout: 1e-9 };
  const X = [], Z = [], H = [], K = [];
  pathCenterline(P, X, Z, H, K);
  // keep only the part between the two junctions
  const near = (x, z) => { let b = 1e18, bi = 0; for (let k = 0; k < X.length; k++) { const d = (X[k] - x) ** 2 + (Z[k] - z) ** 2; if (d < b) { b = d; bi = k; } } return bi; };
  const k0 = near(ax, az), k1 = near(bx, bz), sl = (a) => a.slice(k0, k1 + 1);
  const o = { X: sl(X), Z: sl(Z), H: sl(H), Y: Float32Array.from(sl(P.pathY)), i0, i1, half: sc.half || 3, surf: SURF_IDX.indexOf(sc.surf || SURF_IDX[st.surf[i0]]) };
  o.N = o.X.length; o.gaps = pathShapes(sc, o.Y, o.N);
  o.x0 = Math.min(...o.X) - 12; o.x1 = Math.max(...o.X) + 12; o.z0 = Math.min(...o.Z) - 12; o.z1 = Math.max(...o.Z) + 12;
  o.posAt = (i, side, d) => { i = clamp(i, 0, o.N - 1.001); const a = Math.floor(i), t = i - a, b = Math.min(o.N - 1, a + 1), h = o.H[a] + wrapA(o.H[b] - o.H[a]) * t; return [lerp(o.X[a], o.X[b], t) + Math.cos(h) * side * d, lerp(o.Z[a], o.Z[b], t) - Math.sin(h) * side * d]; };
  return o;
}
/* A floor you can drive anywhere on (gen.at.hall: the drive-through hangar, door a to door b, w wide, and its apron, apron m
   out in front of door a, the door's width and 2 m more each side): it counts as road (tarmac grip, no corner-cut
   penalty, progress by how far through it you are, as on a shortcut) and its height is its own plane, the floor's
   top (SETPIECES.hangarHall draws it from door a's road height to door b's), not the road model. Before, only a 7 m
   road down its middle was road: beside it the tyres had off-road grip and the height switched between the road (and
   in the switchback, the other leg's road) and the ground under the slab, so the car hopped and wouldn't turn */
function hallFloor(HL, st) {
  const [ax, az] = HL.a, [bx, bz] = HL.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const pa = st.project(ax, az), pb = st.project(bx, bz); if (!pa || !pb) return null;
  return { ax, az, ux, uz, nx: uz, nz: -ux, L, ia: pa.i, ib: pb.i, ya: st.Y[pa.i], yb: st.Y[pb.i], hw: HL.w / 2, u0: -(HL.apron || 0), aw: HL.door[0] + 2, surf: SURF_IDX.indexOf('tarmac') };
}
function floorAt(F, x, z) {
  const dx = x - F.ax, dz = z - F.az, u = dx * F.ux + dz * F.uz, v = Math.abs(dx * F.nx + dz * F.nz);
  if (u > F.L || u < F.u0 || v > (u < 0 ? F.aw : F.hw)) return null;
  const main = Math.round(u < 0 ? F.ia + u / DS : lerp(F.ia, F.ib, u / F.L));
  return { floor: true, lat: 0, y: F.ya + (F.yb - F.ya) * u / F.L + 0.02, main, surf: F.surf, gap: false, o: { half: 1e9 } };
}
// the shortcut under (x, z), if any: which one, where along it, how far off its middle, its height there, the main-line
// sample it stands for, and whether that spot is in one of its gaps. margin: how far beyond its edge still counts
function sideRoadAt(st, x, z, margin) {
  for (let n = 0; n < st.shortcuts.length; n++) {
    const o = st.shortcuts[n]; if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
    let best = 1e18, bi = -1, bt = 0;
    for (let i = 0; i < o.N - 1; i++) {
      const dx = o.X[i + 1] - o.X[i], dz = o.Z[i + 1] - o.Z[i]; let t = ((x - o.X[i]) * dx + (z - o.Z[i]) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = o.X[i] + dx * t - x, ez = o.Z[i] + dz * t - z, d = ex * ex + ez * ez; if (d < best) { best = d; bi = i; bt = t; }
    }
    if (bi < 0) continue;
    const h = o.H[bi] + wrapA(o.H[bi + 1] - o.H[bi]) * bt, lat = (x - lerp(o.X[bi], o.X[bi + 1], bt)) * Math.cos(h) - (z - lerp(o.Z[bi], o.Z[bi + 1], bt)) * Math.sin(h);
    if (Math.abs(lat) > o.half + margin) continue;
    const f = (bi + bt) / (o.N - 1);
    return { n, i: bi, t: bt, lat, y: lerp(o.Y[bi], o.Y[bi + 1], bt), main: Math.round(lerp(o.i0, o.i1, f)), surf: o.surf, gap: o.gaps.some(g => bi >= g.a && bi < g.b), o };
  }
  return null;
}

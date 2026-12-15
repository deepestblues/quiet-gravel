/* ============================================================
   Dakar Dunes: a drawn map in the desert (LANDMARKS.dakar), 2.5 km. Out of the rally bivouac past a ruined fort on a
   short stretch of gravel, into the dunes (gen.at.dunes in c_world raises the sand into ridges away from the road) with jumps off
   their crests, through a sandstorm that closes in round the car (duneStep: fog, colour, blowing sand, the wind's
   howl), past the oasis and the Bedouin camp, then a jump over an airliner half buried in a hollow in the sand
   (SETPIECES.wreckJump), and through the last dunes to the finish arch.
   ============================================================ */
// where things are, in metres along the stage
// (version 3: the long gravel plain went; everything after it is 432 m nearer the start)
const DK = { bivouac: [0, 332], plain: [332, 470], dunes: [470, 1397], storm: [671, 1525], oasis: [1482, 1729], camp: [1729, 1969], lip: 2040, gap: 26, final: [2105, 2520],
  crests: [[572, 1.3], [800, 0.9], [1052, 0.7], [1266, 0.7], [2320, 1.0]], fort: 400, fortSign: 372, caravan: 352 }; // crests 1052 and 1266: past the lefts they sat in (1014 and 1232 until 2026-12-09, Hanno: you took off turning and landed wide)
// a ring of points round (x, z): a water polygon for the oasis
function dkRing(x, z, r, n = 12) { const p = []; for (let k = 0; k < n; k++) { const a = k / n * TAU, rr = r * (0.85 + 0.2 * Math.sin(k * 2.3)); p.push([x + Math.sin(a) * rr, z + Math.cos(a) * rr]); } return p; }
const DKP = { at: [20, -1159] }; DKP.pond = dkRing(DKP.at[0], DKP.at[1], 17); // the oasis' pond
const DKC = { sand: '#e2b77a', sand2: '#d4a364', mud: '#c9a06a', mud2: '#b8905c', cloth: '#3a2e26', cloth2: '#4a3a2e', rug: ['#a8322c', '#c8642c', '#2f4a6f', '#e3b23c'], camel: '#c09060', white: '#f1ede4', rust: '#8a4a2a' };

/* ---------- the Blender models (tools/dakar_models.py writes them to c7_desert_models.js) ---------- */
// Every prop below was refined in Blender. The old builders still run, muted (dkMute): they draw the stage's random
// numbers, place their colliders and claim their ground exactly as before, so nothing on the map moves; only what
// they would have drawn is caught, and a model goes in its place (dkPut), in the colours they chose.
const DKAO = { lo: 0.58 }; // how dark a fully occluded corner is (the bake's ambient occlusion)
// a library of models: raw, what a script wrote (tools/blender_kit.py), got, those decoded so far. Rämistrasse's is ZHML (c8_zurich)
const DKL = { raw: DKM_RAW, got: {} }, _dkGrey = new THREE.Color('#888888');
// Car bodies keep Blender's vertex sharing and sharp edges for smooth normals. Scenery stays triangle soup.
function dkModel(name, lib = DKL) {
  if (lib.got[name]) return lib.got[name];
  const r = lib.raw[name]; if (!r) return null;
  const [cx, cy, cz, ex, ey, ez] = r.b, dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const parts = r.p.map(([spec, ps, as, is]) => {
    const q = new Int16Array(dec(ps)), a = new Uint8Array(dec(as)), ix = new Uint16Array(dec(is)), n = lib.indexed ? a.length : ix.length, p = new Float32Array(n * 3), o = new Float32Array(n);
    for (let k = 0; k < n; k++) { const v = lib.indexed ? k : ix[k]; p[k * 3] = cx + q[v * 3] / 32767 * ex; p[k * 3 + 1] = cy + q[v * 3 + 1] / 32767 * ey; p[k * 3 + 2] = cz + q[v * 3 + 2] / 32767 * ez; o[k] = DKAO.lo + (1 - DKAO.lo) * a[v] / 255; }
    const [h, k] = spec.split('*'); return { slot: h[0] === '@' ? h.slice(1) : null, col: h[0] === '@' ? null : col(h), k: k ? +k : 1, p, o, index: lib.indexed ? ix : null };
  });
  return (lib.got[name] = { parts });
}
// a model into a batch through matrix m (sizes in m are the old primitive's: the model was made to them), its '@' colours
// from slots, all of it a shade lighter or darker by tint; lib: whose models (Dakar's by default)
function dkPut(b, name, m, slots, tint = 1, lib = DKL) {
  const md = dkModel(name, lib); if (!md) return; const e = m.elements, P_ = b.p, C_ = b.c;
  for (const pt of md.parts) {
    const c = pt.slot ? (slots && slots[pt.slot]) || _dkGrey : pt.col, f = pt.k * tint, r = c.r * f, g = c.g * f, bl = c.b * f, p = pt.p, o = pt.o;
    for (let i = 0, n = o.length; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = o[i];
      P_.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); C_.push(r * a, g * a, bl * a);
    }
  }
}
// run fn with every batch muted: what it would have drawn comes back as [{ proto, m, c }], each random number it would
// have drawn for a colour's jitter is still drawn (Batch.add's own), so the stage's numbers run on as before
function dkMute(fn) {
  const caps = [], A = Batch.prototype.add;
  Batch.prototype.add = function (proto, m, c, vary = 0, rf = null) { if (vary && rf) rf(); caps.push({ proto, m: m.clone(), c }); };
  try { fn(); } finally { Batch.prototype.add = A; }
  return caps;
}
// a steady shade per place (no random numbers drawn): 1 +- v
function dkShade(x, z, v) { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return 1 + ((h - Math.floor(h)) * 2 - 1) * v; }
const dkVar = (x, z, n) => { const h = Math.sin(x * 7.731 + z * 31.17) * 9137.31; return Math.floor((h - Math.floor(h)) * n); };
const dkPick = (x, z, p) => { const h = Math.sin(x * 39.3468 + z * 11.135) * 24634.6345; return h - Math.floor(h) < p; };

// the props a desert map is made of; T is flTools(c)
function dkTools(c, T) {
  const { st, R, gy, getB } = c, add = T.add, at = T.at, D = {};
  // a Bedouin tent: a long low roof of dark woven cloth on poles, open at the front, rugs and cushions before it
  D.tent = (x, z, yaw, w = 9, d = 5) => {
    const y = T.ground(x, z, yaw, w, d) - 0.1, P2 = (u, v) => at(x, z, yaw, u, v);
    getB(x, z).add(P.roof, mkMat(x, y + 1.6, z, yaw, w, 1.0, d), col(R.pick([DKC.cloth, DKC.cloth2])), 0.04, R.f);
    { const [bx, bz] = P2(-d / 2 + 0.1, 0); add(P.box, bx, y, bz, yaw, w, 1.7, 0.08, DKC.cloth2); }
    for (const v of [-w / 2, -w / 6, w / 6, w / 2]) for (const u of [-d / 2, d / 2]) { const [px, pz] = P2(u, v); add(P.cyl5, px, y, pz, 0, 0.06, 1.7, 0.06, '#6a5040'); }
    for (const v of [-w / 2 + 0.2, w / 2 - 0.2]) { const [px, pz] = P2(0, v); add(P.box, px, y, pz, yaw, 0.08, 1.5, d, '#8a3a2a'); }
    { const [rx, rz] = P2(d / 2 + 1.4, 0); add(P.box, rx, y + 0.02, rz, yaw, w * 0.7, 0.04, 2.4, R.pick(DKC.rug)); for (const v of [-2, 0, 2]) { const [cx, cz] = P2(d / 2 + 0.6, v); add(P.box, cx, y + 0.05, cz, yaw, 0.9, 0.35, 0.6, R.pick(DKC.rug)); } }
    c.addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, yaw, 'house'); c.occAdd(x, z, Math.max(w, d) / 2 + 1.5);
  };
  // a camel, standing or couched
  D.camel = (x, z, yaw, sit) => {
    const y = gy(x, z) + (sit ? -0.9 : 0), P2 = (u, v) => at(x, z, yaw, u, v);
    if (!sit) for (const u of [-0.7, 0.7]) for (const v of [-0.3, 0.3]) { const [lx, lz] = P2(u, v); add(P.cyl5, lx, y, lz, 0, 0.09, 1.3, 0.09, DKC.camel); }
    add(P.ico, x, y + 1.55, z, yaw, 0.55, 0.45, 1.05, DKC.camel); { const [hx, hz] = P2(-0.1, 0); add(P.ico, hx, y + 1.95, hz, yaw, 0.35, 0.35, 0.4, '#b08050'); }
    { const [nx, nz] = P2(1.0, 0); add(P.cyl5, nx, y + 1.5, nz, yaw, 0.12, 0.9, 0.12, DKC.camel, 0, 0.6); const [hx, hz] = P2(1.45, 0); add(P.box, hx, y + 2.25, hz, yaw, 0.22, 0.22, 0.45, DKC.camel); }
    c.addCircle(x, z, 0.8, 'tree'); c.occAdd(x, z, 1.6);
  };
  // a rally service tent: a canopy in team colours on four legs, a bench and tyres under it
  D.gazebo = (x, z, yaw, cl) => {
    const y = gy(x, z) - 0.05, P2 = (u, v) => at(x, z, yaw, u, v); cl = cl || R.pick(['#c8382c', '#2f6fb0', '#e3b23c', '#1f1f1f', '#f1ede4', '#3a8a5a']);
    for (const u of [-2.4, 2.4]) for (const v of [-2.4, 2.4]) { const [px, pz] = P2(u, v); add(P.cyl5, px, y, pz, 0, 0.05, 2.6, 0.05, '#cfcfcf'); }
    add(P.box, x, y + 2.6, z, yaw, 5.0, 0.3, 5.0, cl); add(P.cone7c, x, y + 2.9, z, yaw + 0.45, 3.6, 0.8, 3.6, cl);
    { const [bx, bz] = P2(-1.6, 0); add(P.box, bx, y, bz, yaw, 3, 0.9, 0.8, '#8a8d8f'); }
    for (let k = 0; k < 3; k++) { const [tx, tz] = P2(1, -1.4 + k * 0.8); add(P.cyl8, tx, y, tz, 0, 0.36, 0.5 + k % 2 * 0.25, 0.36, '#222'); }
    c.addBox(x, z, 2.6, 2.6, yaw, 'pole'); c.occAdd(x, z, 3.6);
  };
  // a rally truck: a big cab-over, a box body, six big wheels
  D.truck = (x, z, yaw, cl) => {
    const y = gy(x, z) - 0.05, P2 = (u, v) => at(x, z, yaw, u, v); cl = cl || R.pick(['#c8382c', '#2f6fb0', '#e3b23c', '#f1ede4', '#3a8a5a']);
    { const [cx, cz] = P2(3.2, 0); add(P.box, cx, y + 1.3, cz, yaw, 2.5, 2.1, 2.0, cl); add(P.box, cx, y + 2.3, cz, yaw, 2.52, 0.7, 1.7, '#2c3a44'); }
    { const [bx, bz] = P2(-1.0, 0); add(P.box, bx, y + 1.3, bz, yaw, 2.5, 2.4, 5.6, R.pick(['#e8e2d6', '#3a3836', cl])); }
    for (const u of [3.0, -0.6, -2.4]) for (const v of [-1.15, 1.15]) { const [wx, wz] = P2(u, v); add(P.cyl8, wx, y + 0.6, wz, yaw + Math.PI / 2, 0.62, 0.5, 0.62, '#222', 0, 0, Math.PI / 2); }
    T.solid(x, z, yaw, 2.6, 8.6); c.occAdd(x, z, 4.6);
  };
  // a mud-brick wall from (x0, z0) to (x1, z1), with gaps where it has crumbled; towers on request
  D.wall = (x0, z0, x1, z1, h = 4) => {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let s = 0; s < L; s += 2.5) {
      if (R.chance(0.12)) continue; const f = (s + 1.25) / L, x = lerp(x0, x1, f), z = lerp(z0, z1, f), hh = h * R.range(0.55, 1);
      add(P.box, x, gy(x, z) - 0.3, z, yaw, 1.0, hh + 0.3, 2.55, R.pick([DKC.mud, DKC.mud2]), 0.04); c.addBox(x, z, 0.5, 1.3, yaw, 'wall'); c.occAdd(x, z, 1.6);
    }
  };
  D.tower = (x, z, h = 7) => { const y = gy(x, z) - 0.3; add(P.box, x, y, z, 0.1, 4, h, 4, DKC.mud, 0.04); for (const [u, v] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) add(P.box, x + u, y + h, z + v, 0.1, 0.7, 0.8, 0.7, DKC.mud2); c.addBox(x, z, 2.1, 2.1, 0.1, 'wall'); c.occAdd(x, z, 3.4); };
  // a dune lump, a rock, a dry shrub, a telegraph pole, an old car hulk sinking in the sand, a waypoint flag
  D.lump = (x, z, s = 1) => { add(P.ico, x, gy(x, z) - 0.45 * s, z, R.f() * 3, R.range(3, 5) * s, R.range(0.5, 0.8) * s, R.range(4, 7) * s, R.pick([DKC.sand, DKC.sand2, '#e8c38a']), 0.03); c.occAdd(x, z, 2.5 * s); };
  D.rock = (x, z, s = 1, solid = true) => { add(P.dodec, x, gy(x, z) - 0.3 * s, z, R.f() * 3, R.range(0.8, 1.8) * s, R.range(0.5, 1.2) * s, R.range(0.8, 1.6) * s, R.pick(c.B.rock), 0.06); if (solid) c.addCircle(x, z, 0.8 * s, 'rock'); c.occAdd(x, z, 1.5 * s); }; // a small rock near the verge (solid false) doesn't stop a car that runs wide
  D.shrub = (x, z) => { add(P.ico, x, gy(x, z), z, R.f() * 3, R.range(0.5, 0.9), R.range(0.35, 0.6), R.range(0.5, 0.9), R.pick(c.B.bush), 0.1); c.occAdd(x, z, 1); };
  D.tpole = (x, z) => { const y = gy(x, z); add(P.cyl5, x, y - 0.3, z, 0, 0.14, 8, 0.14, '#7a5a3e'); add(P.box, x, y + 7.2, z, 0.5, 1.8, 0.12, 0.12, '#6a4a30'); c.addCircle(x, z, 0.2, 'pole'); c.occAdd(x, z, 0.8); };
  D.hulk = (x, z, yaw) => { const y = gy(x, z) - 0.45; add(P.box, x, y, z, yaw, 1.8, 0.9, 4.2, DKC.rust, 0.08, 0.12, 0.08); const [cx, cz] = at(x, z, yaw, -0.3, 0); add(P.box, cx, y + 0.85, cz, yaw, 1.6, 0.55, 2.0, '#6a3a22', 0, 0.12, 0.08); T.solid(x, z, yaw, 1.9, 4.3); c.occAdd(x, z, 2.5); };
  D.waypoint = (x, z, cl) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.06, 3.6, 0.06, '#2a2a2a'); add(P.box, x + 0.45, y + 2.7, z, 0, 0.9, 0.7, 0.04, cl || '#e8742c'); c.addCircle(x, z, 0.12, 'pole'); c.occAdd(x, z, 0.8); };
  D.well = (x, z) => { const y = gy(x, z); add(P.cyl8, x, y - 0.2, z, 0, 1.2, 1.1, 1.2, DKC.mud); add(P.cyl8, x, y + 0.85, z, 0, 0.9, 0.08, 0.9, '#3a4a50'); for (const v of [-1, 1]) add(P.cyl5, x + v, y + 0.8, z, 0, 0.08, 1.8, 0.08, '#6a4a30'); add(P.box, x, y + 2.6, z, 0, 2.2, 0.12, 0.12, '#6a4a30'); c.addCircle(x, z, 1.2, 'wall'); c.occAdd(x, z, 2); };
  D.fire = (x, z) => { const y = gy(x, z); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; add(P.dodec, x + Math.sin(a) * 0.7, y - 0.1, z + Math.cos(a) * 0.7, a, 0.25, 0.2, 0.25, '#6a5a4a'); } add(P.cone5, x, y, z, 0, 0.35, 0.6, 0.35, '#e8742c'); c.occAdd(x, z, 1.2); };
  // the Blender models in the old builders' places (dkMute): same numbers drawn, same colliders, same ground claimed
  const old = Object.assign({}, D);
  D.tent = (x, z, yaw, w = 9, d = 5) => { const k = dkMute(() => old.tent(x, z, yaw, w, d)), y = T.ground(x, z, yaw, w, d) - 0.1;
    dkPut(getB(x, z), 'tent', mkMat(x, y, z, yaw, w, 1, d), { cloth: k[0].c, rug: k[12].c, c0: k[13].c, c1: k[14].c, c2: k[15].c }); };
  D.camel = (x, z, yaw, sit) => { dkMute(() => old.camel(x, z, yaw, sit)); const s = dkPick(x, z, 0.35) ? 'S' : '';
    dkPut(getB(x, z), (sit ? 'camelSit' : 'camel') + s, mkMat(x, gy(x, z), z, yaw), null, dkShade(x, z, 0.06)); };
  D.gazebo = (x, z, yaw, cl) => { const k = dkMute(() => old.gazebo(x, z, yaw, cl)); dkPut(getB(x, z), 'gazebo', mkMat(x, gy(x, z) - 0.05, z, yaw), { team: k[4].c }); };
  D.truck = (x, z, yaw, cl) => { const k = dkMute(() => old.truck(x, z, yaw, cl)); dkPut(getB(x, z), 'truck', mkMat(x, gy(x, z) - 0.05, z, yaw), { cab: k[0].c, body: k[2].c }); };
  const swap = (name, caps, slots) => { for (const q of caps) { const e = q.m.elements; dkPut(getB(e[12], e[14]), typeof name === 'function' ? name(e[12], e[14]) : name, q.m, slots || { c: q.c }, dkShade(e[12], e[14], 0.04)); } };
  const rockV = (x, z) => 'rock' + dkVar(x, z, 3), wallV = (x, z) => 'wall' + dkVar(x, z, 3);
  D.wall = (x0, z0, x1, z1, h = 4) => swap(wallV, dkMute(() => old.wall(x0, z0, x1, z1, h)));
  D.tower = (x, z, h = 7) => swap('tower', dkMute(() => old.tower(x, z, h)).slice(0, 1), {});
  D.lump = (x, z, s = 1) => swap('mound', dkMute(() => old.lump(x, z, s)));
  D.rock = (x, z, s = 1, solid = true) => swap(rockV, dkMute(() => old.rock(x, z, s, solid)));
  D.shrub = (x, z) => swap('shrub', dkMute(() => old.shrub(x, z)));
  D.tpole = (x, z) => { dkMute(() => old.tpole(x, z)); dkPut(getB(x, z), 'tpole', mkMat(x, gy(x, z) - 0.3, z, 0.5)); };
  D.hulk = (x, z, yaw) => swap('hulk', dkMute(() => old.hulk(x, z, yaw)).slice(0, 1), {});
  D.waypoint = (x, z, cl) => { const k = dkMute(() => old.waypoint(x, z, cl)); dkPut(getB(x, z), 'waypoint', mkMat(x, gy(x, z) - 0.2, z, 0), { flag: k[1].c }); };
  D.well = (x, z) => { dkMute(() => old.well(x, z)); dkPut(getB(x, z), 'well', mkMat(x, gy(x, z), z, 0)); };
  D.fire = (x, z) => { dkMute(() => old.fire(x, z)); dkPut(getB(x, z), 'fire', mkMat(x, gy(x, z), z, 0)); };
  // a date palm: the old one's trunk segments (their lean kept) in ringed bark, a crown of arching fronds at its top
  D.palm = (x, z, s) => { const k = dkMute(() => c.addTree(x, z, s, 'palm'));
    for (const q of k.slice(0, 4)) dkPut(getB(x, z), 'palmseg', q.m, { c: q.c });
    const e = k[11].m.elements, sc = Math.hypot(e[0], e[1], e[2]) / 0.42; dkPut(getB(x, z), 'palmcrown', mkMat(e[12], e[13] + 0.2 * sc, e[14], dkShade(x, z, 1) * 3, sc, sc, sc), { c: k[4].c }); };
  D.reeds = (x, z, s) => swap('reed', dkMute(() => T.sawgrass(x, z, s)));
  D.swap = swap;
  D.car = (x, z, yaw, cl) => { const k = dkMute(() => T.car(x, z, yaw, cl)); dkPut(getB(x, z), 'car4x4', mkMat(x, gy(x, z) - 0.05, z, yaw), { body: k[0].c }); };
  return D;
}

LANDMARKS.dakar = (c) => {
  const { st, R, N, H, half, gy } = c, T = flTools(c), D = dkTools(c, T), Y = st.Y;
  const sI = (s) => clamp(Math.round(s / DS), 0, N - 1), inR = (s, r) => s >= r[0] && s < r[1];
  const sign = (s, side, text, o = {}) => { const k = sI(s), [x, z] = st.posAt(k, side, half + (o.d || 3.5)); T.sign(x, z, H[k], o.w || 2.6, o.h || 1.0, text, Object.assign({ bg: '#f1ede4', fg: '#1f1f1f', lift: 1.2 }, o)); };

  /* ---- the bivouac: service tents and trucks for each team either side, flags, the start arch ---- */
  for (const side of [1, -1]) for (let i = st.startIdx - 6; i < sI(DK.bivouac[1]); i += 4) {
    const r = R.f(), d = half + R.range(5, 9), [x, z] = st.posAt(i + R.range(-1, 1), side, d), yaw = T.face(i, side) + R.range(-0.1, 0.1);
    if (!c.occFree(x, z, 4)) continue;
    if (r < 0.45) D.gazebo(x, z, yaw); else if (r < 0.75) D.truck(x, z, T.face(i, side) + Math.PI / 2 + R.range(-0.1, 0.1)); else D.car(x, z, T.face(i, side) + Math.PI / 2, R.pick(['#f1ede4', '#2f6fb0', '#c8382c']));
    const [bx, bz] = st.posAt(i + 2, side, d + R.range(10, 16)); if (c.occFree(bx, bz, 4.5)) R.chance(0.5) ? D.truck(bx, bz, yaw + R.range(-0.4, 0.4)) : D.gazebo(bx, bz, yaw);
  }
  for (let i = st.startIdx; i < sI(DK.bivouac[1]); i += 5) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 2.2); if (c.occFree(x, z, 0.6)) D.waypoint(x, z, R.pick(['#e8742c', '#2f6fb0', '#f1ede4', '#c8382c'])); }
  { const k = st.startIdx + 6, a = dkMute(() => { for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 1.4); T.add(P.box, x, gy(x, z) - 0.2, z, H[k], 1.2, 6.4, 1.2, '#1f2a33'); c.addBox(x, z, 0.6, 0.6, H[k], 'wall'); } const [x, z] = st.posAt(k, 1, 0); T.add(P.box, x, Y[k] + 5.0, z, H[k], 2 * half + 4, 1.2, 0.5, '#e8742c'); });
    D.swap('pillar', a.slice(0, 2)); D.swap('banner', a.slice(2)); }
  sign(120, 1, 'BIVOUAC', { bg: '#e8742c', fg: '#1f2a33' });

  /* ---- the gravel plain: telegraph poles, old car hulks, rocks, a ruined fort ---- */
  for (let i = sI(DK.plain[0]); i < sI(DK.plain[1]); i += 25) { const [x, z] = st.posAt(i, -1, half + 9); if (c.occFree(x, z, 1)) D.tpole(x, z); }
  for (let q = 0; DK.plain[0] + 40 + q * 60 < DK.plain[1]; q++) { const k = sI(DK.plain[0] + 40 + q * 60), side = q % 2 ? 1 : -1, [x, z] = st.posAt(k, side, half + R.range(8, 22)); if (c.occFree(x, z, 2.6)) D.hulk(x, z, R.f() * TAU); }
  { const k = sI(DK.fort), side = 1, [x, z] = st.posAt(k, side, half + 26), yaw = H[k];
    const corner = (u, v) => T.at(x, z, yaw, u, v), S = 15, cs = [corner(-S, -S), corner(-S, S), corner(S, S), corner(S, -S)];
    for (let e = 0; e < 4; e++) { const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % 4]; if (e === 3) { D.wall(ax, az, lerp(ax, bx, 0.38), lerp(az, bz, 0.38)); D.wall(lerp(ax, bx, 0.62), lerp(az, bz, 0.62), bx, bz); } else D.wall(ax, az, bx, bz); }
    for (const [tx, tz] of cs) D.tower(tx, tz, R.range(6, 8));
    c.crowd(k, side, half + 3, half + 8, 10, 14); }
  sign(DK.fortSign, -1, 'FORT', { d: 4 });

  /* ---- the dunes: spectators on the crests with their 4x4s, waypoint flags down the piste ---- */
  for (const [s] of DK.crests) { const k = sI(s); for (const side of [1, -1]) { c.crowd(k + 4, side, half + 4, half + 10, R.int(5, 9), 8); const [vx, vz] = st.posAt(k + 10, side, half + 14); if (c.occFree(vx, vz, 2.5)) D.car(vx, vz, H[k] + R.range(-0.5, 0.5), R.pick(['#f1ede4', '#3a3836', '#c8382c', '#6b7c4a'])); } }
  for (let i = sI(DK.dunes[0]); i < sI(DK.final[1]); i += 30) { const side = (i / 30) % 2 ? 1 : -1, [x, z] = st.posAt(i, side, half + 2.6); if (c.occFree(x, z, 0.6)) D.waypoint(x, z); }

  /* ---- the oasis: palms round a pond, a well, a few mud houses; the Bedouin camp with its tents and camels ---- */
  { const [px, pz] = DKP.at;
    for (let q = 0; q < 26; q++) { const a = q / 26 * TAU + R.f() * 0.2, r = R.range(19, 30), x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r; if (c.roadOK(x, z, 3) && c.occFree(x, z, 1.4)) D.palm(x, z, R.range(0.9, 1.4)); }
    for (let q = 0; q < 10; q++) { const a = R.f() * TAU, r = R.range(17, 20), x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r; if (c.occFree(x, z, 0.8)) D.reeds(x, z, 0.8); }
    const k = sI(DK.oasis[0] + 120); D.well(...st.posAt(k, 1, half + 6)); }
  for (let q = 0; q < 6; q++) { const k = sI(DK.oasis[0] + 30 + q * 35), side = -1, [x, z] = st.posAt(k, side, half + R.range(8, 16)); if (c.occFree(x, z, 4)) { D.swap('adobe', dkMute(() => T.add(P.box, x, gy(x, z) - 0.2, z, T.face(k, side), R.range(5, 7), R.range(2.8, 3.6), R.range(4.5, 6), R.pick([DKC.mud, DKC.mud2, '#d8b484']), 0.04))); T.solid(x, z, T.face(k, side), 6.5, 6); } }
  // camels couched by the piste, the herd's string of hobbled ones, rugs drying on a line
  for (let i = sI(DK.camp[0]); i < sI(DK.camp[1]); i += 4) for (const side of [1, -1]) { if (!R.chance(0.45)) continue; const [x, z] = st.posAt(i + R.range(-1, 1), side, half + R.range(4, 8)); if (c.occFree(x, z, 1.5)) D.camel(x, z, R.f() * TAU, R.chance(0.6)); }
  for (let i = sI(DK.camp[0]) + 10; i < sI(DK.camp[1]); i += 24) { const side = R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + 6), yaw = H[i];
    if (!c.occFree(x, z, 3)) continue; const a = dkMute(() => { for (const v of [-3, 3]) { const [px, pz] = T.at(x, z, yaw, v, 0); T.add(P.cyl5, px, gy(px, pz), pz, 0, 0.06, 2.2, 0.06, '#6a4a30'); }
    for (let q = 0; q < 4; q++) { const [rx, rz] = T.at(x, z, yaw, -2.2 + q * 1.5, 0); T.add(P.box, rx, gy(rx, rz) + 0.9, rz, yaw, 0.05, 1.2, 1.3, R.pick(DKC.rug)); } });
    dkPut(c.getB(x, z), 'rugline', mkMat(x, gy(x, z), z, yaw), { r0: a[2].c, r1: a[3].c, r2: a[4].c, r3: a[5].c }); c.occAdd(x, z, 3.5); }
  for (let i = sI(DK.camp[0]); i < sI(DK.camp[1]); i += 6) for (const side of [1, -1]) for (const band of [[9, 17], [20, 34]]) {
    const [x, z] = st.posAt(i + R.range(-2, 2), side, half + R.range(band[0], band[1])); if (!c.occFree(x, z, 4.5)) continue;
    const yaw = T.face(i, side) + R.range(-0.3, 0.3); D.tent(x, z, yaw, R.range(7, 11), R.range(4.5, 6));
    const [fx, fz] = T.at(x, z, yaw, 5.5, R.range(-2, 2)); if (c.occFree(fx, fz, 1.2)) D.fire(fx, fz);
    for (let q = 0; q < R.int(1, 4); q++) { const [cx, cz] = T.at(x, z, yaw, R.range(-6, 9), R.range(-9, 9)); if (c.occFree(cx, cz, 1.4) && c.roadOK(cx, cz, 2)) D.camel(cx, cz, R.f() * TAU, R.chance(0.4)); }
  }
  for (let i = sI(DK.camp[0]) + 6; i < sI(DK.camp[1]); i += 30) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 3, half + 7, R.int(4, 8), 10);
  // a camel caravan walking along a dune in the distance of the plain
  for (let q = 0; q < 7; q++) { const k = sI(DK.caravan + q * 4.5), [x, z] = st.posAt(k, -1, half + 30); if (c.occFree(x, z, 1.5)) D.camel(x, z, H[k]); }

  /* ---- the finish: the arch, trucks, a crowd ---- */
  { const k = st.finishIdx, a = dkMute(() => { for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 1.4); T.add(P.box, x, gy(x, z) - 0.2, z, H[k], 1.3, 7, 1.3, '#1f2a33'); c.addBox(x, z, 0.65, 0.65, H[k], 'wall'); }
    const [x, z] = st.posAt(k, 1, 0); T.add(P.box, x, Y[k] + 5.6, z, H[k], 2 * half + 4.4, 1.3, 0.5, '#e8742c'); }); D.swap('pillar', a.slice(0, 2)); D.swap('banner', a.slice(2));
    const [x, z] = st.posAt(k, 1, 0);
    T.sign(...st.posAt(k + 0.4, 1, 0), H[k], 7, 1.1, 'ARRIVÉE · FINISH', { bg: '#e8742c', fg: '#1f2a33', lift: Y[k] + 5.7 - gy(x, z), posts: false });
    for (let q = 0; q < 6; q++) { const [tx, tz] = st.posAt(k + 8 + q * 5, q % 2 ? 1 : -1, half + 10); if (c.occFree(tx, tz, 4.5)) D.truck(tx, tz, H[k] + Math.PI / 2 + R.range(-0.2, 0.2)); } }

  /* ---- and every gap: dune lumps, rocks and shrubs on the sand; rocks and posts on the plain; palms by the oasis ---- */
  jpFill(c, T, 44, 3.6, (x, z, w, d, i) => {
    if (w) return;
    const s = i * DS, r = R.f();
    if (inR(s, DK.oasis)) { if (r < 0.25) D.palm(x, z, R.range(0.8, 1.3)); else if (r < 0.45) D.shrub(x, z); else if (r < 0.55) D.rock(x, z, 0.7, d > half + 8); return; }
    if (inR(s, DK.plain) || inR(s, DK.bivouac)) {
      if (r < 0.24) D.rock(x, z, R.range(0.5, 1), d > half + 8); else if (r < 0.58) D.shrub(x, z);
      else if (r < 0.66) { D.swap('rut', dkMute(() => T.add(P.box, x, gy(x, z) - 0.05, z, R.f() * 3, R.range(0.3, 0.6), 0.12, R.range(2, 5), '#b89a70', 0.05))); c.occAdd(x, z, 1.4); } // wheel ruts
      else if (r < 0.86) { D.swap('pebble', dkMute(() => { for (let q = 0; q < 4; q++) T.add(P.dodec, x + R.range(-1, 1), gy(x, z) - 0.05, z + R.range(-1, 1), R.f() * 3, R.range(0.15, 0.35), R.range(0.1, 0.2), R.range(0.15, 0.35), R.pick(c.B.rock), 0.08); })); c.occAdd(x, z, 1.3); } // stones
      else c.occAdd(x, z, 1.2); return; }
    // the dunes: wind ripples across the sand, dry shrubs, the odd dead tree and rock
    if (r < 0.42) { const L = R.range(3, 7); D.swap('ripple', dkMute(() => T.add(P.box, x, gy(x, z) - 0.04, z, 0.98 + R.range(-0.15, 0.15), L, 0.1, R.range(0.25, 0.45), R.pick(['#ecc995', '#f0d2a2', '#d9a868']), 0.03))); c.occAdd(x, z, 1.4); }
    else if (r < 0.52) D.shrub(x, z); else if (r < 0.56) D.rock(x, z, R.range(0.6, 1.1), d > half + 8); else if (r < 0.6) D.lump(x, z, R.range(0.5, 0.8));
    else if (r < 0.62) { const y = gy(x, z), a = dkMute(() => { T.add(P.cyl5, x, y - 0.2, z, R.f() * 3, 0.14, 2.6, 0.14, '#6a5444', 0, 0.25); for (let q = 0; q < 3; q++) T.add(P.cyl5, x + R.range(-0.4, 0.4), y + 1.6 + q * 0.3, z + R.range(-0.4, 0.4), R.f() * 6, 0.06, 1.3, 0.06, '#6a5444', 0, R.range(0.6, 1.1)); }), e = a[0].m.elements;
      dkPut(c.getB(x, z), 'acacia', mkMat(x, y - 0.2, z, Math.atan2(e[8], e[10]))); c.addCircle(x, z, 0.3, 'tree'); c.occAdd(x, z, 1.6); } // a dead acacia
    else c.occAdd(x, z, 1.2);
  });
};

/* ---------- the airliner half buried in the hollow under the jump ---------- */
// A twin-engined airliner (about 37 m long) that came down in the hollow and broke in two behind its wings: the front
// lies across the line of flight, rolled a little, its nose in the sand beyond the road's edge; the tail section has
// rolled onto its side, the fin sticking out low over the sand; one wing is planted in the trench wall, the other broke
// off and lies on the floor with its engine. Built from lofted pieces (dkTube, dkSlab) in the plane's own frame
// (z: nose, x: starboard wing, y: up) and merged into the scenery batches like everything else. Nothing of it rises
// higher than 3.5 m over the trench floor, 3.5 m under the road: a car that clears the gap flies over all of it.
function dkGeo(t) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); return g; }
// a tube through rings [z, r, y, x, sx] (centre at x, y; sx widens it), over the angles a0..a1 (0: top, PI/2: +x)
function dkTube(rings, a0, a1, n) {
  const t = [], pt = (g, a) => [(g[3] || 0) + Math.sin(a) * g[1] * (g[4] || 1), (g[2] || 0) + Math.cos(a) * g[1], g[0]];
  for (let i = 0; i < rings.length - 1; i++) {
    const back = rings[i + 1][0] > rings[i][0]; // rings may run nose to tail or tail to nose: keep the faces outward
    for (let k = 0; k < n; k++) {
      const aa = a0 + (a1 - a0) * k / n, ab = a0 + (a1 - a0) * (k + 1) / n, p00 = pt(rings[i], aa), p01 = pt(rings[i], ab), p10 = pt(rings[i + 1], aa), p11 = pt(rings[i + 1], ab);
      if (back) t.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01); else t.push(...p00, ...p11, ...p10, ...p00, ...p01, ...p11);
    }
  }
  return dkGeo(t);
}
// a closed slab from 8 corners (four round the bottom, the same four on top), its faces turned outward
function dkSlab(c) {
  const t = [], m = [0, 1, 2].map(k => c.reduce((s, p) => s + p[k], 0) / 8);
  const tri = (a, b, d) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const o = (a[0] + b[0] + d[0]) / 3 - m[0], q = (a[1] + b[1] + d[1]) / 3 - m[1], r = (a[2] + b[2] + d[2]) / 3 - m[2]; if (n[0] * o + n[1] * q + n[2] * r < 0) t.push(...a, ...d, ...b); else t.push(...a, ...b, ...d); };
  const quad = (a, b, d, e) => { tri(c[a], c[b], c[d]); tri(c[a], c[d], c[e]); };
  quad(0, 1, 2, 3); quad(4, 5, 6, 7); quad(0, 1, 5, 4); quad(1, 2, 6, 5); quad(2, 3, 7, 6); quad(3, 0, 4, 7);
  return dkGeo(t);
}
// a wing, a stabiliser or the fin: root and tip chords [lead, trail] at their spans, thickness at each
function dkWing(root, tip, x0, x1, y0, y1, th0, th1, axis = 'x') {
  const P_ = (x, y, z) => axis === 'x' ? [x, y, z] : [y, x, z]; // 'y': the fin, its span going up
  return dkSlab([P_(x0, y0 - th0 / 2, root[0]), P_(x0, y0 - th0 / 2, root[1]), P_(x1, y1 - th1 / 2, tip[1]), P_(x1, y1 - th1 / 2, tip[0]),
    P_(x0, y0 + th0 / 2, root[0]), P_(x0, y0 + th0 / 2, root[1]), P_(x1, y1 + th1 / 2, tip[1]), P_(x1, y1 + th1 / 2, tip[0])]);
}
const DKA = { // the airliner's look
  white: '#eeebe4', belly: '#b9b6ae', stripe: '#e8742c', navy: '#1f2a33', glass: '#26313a', metal: '#c3c6c4', dark: '#2a2b2c', soot: '#4a4440', inside: '#3a3630',
  R: 2.0, // the fuselage's radius
};
SETPIECES.wreckJump = (c) => {
  const { st, R, half, gy, getB } = c, T = flTools(c), g = st.gaps[0]; if (!g) return;
  const m = (g.a + g.b) / 2, mi = Math.round(m), h = st.H[mi], [cx, cz] = st.posAt(m, 1, 0), yb = Math.min(gy(cx, cz), st.Y[mi] - (g.trench || 6) - 1), /* the trench floor (it is cut after the set pieces are built) */ along = h + Math.PI / 2, P2 = (u, v) => T.at(cx, cz, along, u, v);
  const B = getB(cx, cz), M = new THREE.Matrix4(), L = new THREE.Matrix4();
  // a section of the plane: its origin at (u, v) from the hollow's middle (u across the road), its own yaw, pitch and roll
  const sec = (u, v, y, yaw, pitch, roll) => { const [x, z] = P2(u, v); return mkMat(x, yb + y, z, along + yaw, 1, 1, 1, pitch, roll).clone(); };
  const piece = (S, geo, cl) => B.add(geo, S, col(cl));
  const put = (S, proto, x, y, z, sx, sy, sz, cl, ry = 0, rx = 0, rz = 0) => { L.copy(mkMat(x, y, z, ry, sx, sy, sz, rx, rz)); M.multiplyMatrices(S, L); B.add(proto, M, col(cl), 0.03, R.f); };
  const { R: r } = DKA, PI = Math.PI;
  // the fuselage's skin in bands: white over the windows, the orange cheatline with a navy pinstripe, grey belly
  const skin = (S, rings, n = 14) => {
    for (const [a0, a1, cl] of [[-0.56, 0.56, DKA.white], [0.56, 0.62, DKA.stripe], [-0.62, -0.56, DKA.stripe], [0.62, 0.65, DKA.navy], [-0.65, -0.62, DKA.navy], [0.65, 1.35, DKA.belly]])
      piece(S, dkTube(rings, a0 * PI, a1 * PI, Math.max(2, Math.round(n * (a1 - a0)))), cl);
  };
  // the open end where it broke: a dark disc a little inside, a jagged lip of torn skin round it
  const torn = (S, z, dir) => {
    const zz = z - dir * 0.4, big = [zz, r * 0.96], small = [zz, 0.01]; piece(S, dkTube(dir < 0 ? [big, small] : [small, big], 0, 2 * PI, 12), DKA.inside); // facing the open end
    for (let k = 0; k < 11; k++) { const a = k / 11 * 2 * PI + R.range(-0.1, 0.1); put(S, P.boxC, Math.sin(a) * r * 0.99, Math.cos(a) * r * 0.99, z + dir * R.range(0.1, 0.7), R.range(0.5, 1.0), 0.08, R.range(0.4, 1.4), R.chance(0.3) ? DKA.soot : DKA.metal, 0, 0, -a); }
  };
  // window rows, doors, the windscreen
  const windows = (S, z0, z1) => { for (let z = z0; z < z1; z += 0.95) for (const sd of [-1, 1]) { const a = sd * 0.44 * PI; put(S, P.boxC, Math.sin(a) * r, Math.cos(a) * r, z, 0.08, 0.42, 0.3, DKA.glass, 0, 0, -a + sd * PI / 2); } };
  const door = (S, z, sd) => { const a = sd * 0.47 * PI; put(S, P.boxC, Math.sin(a) * r * 1.005, Math.cos(a) * r * 0.98 - 0.1, z, 0.05, 1.9, 0.95, '#d9d5cc', 0, 0, -a + sd * PI / 2); put(S, P.boxC, Math.sin(a) * r * 1.01, Math.cos(a) * r * 0.98 + 0.75, z, 0.05, 0.12, 0.75, DKA.glass, 0, 0, -a + sd * PI / 2); };

  // the Blender models (tools/dakar_models.py) in the old pieces' places: the old ones run muted, so the stage's numbers
  // run on as before (dkMute); each section is the same frame as before
  const caps = dkMute(() => {
  /* the front section: nose to just behind the wings, its nose dug in beyond the road's edge */
  const F = sec(3.5, -0.5, 0.75, 0.04, -0.045, -0.14); // rolled onto its starboard wing
  const fr = [[18.4, 0.05, -0.15], [18.0, 0.7, -0.08], [17.3, 1.25, -0.03], [16.3, 1.68], [15.0, 1.92], [13.4, r], [-3.2, r]];
  skin(F, fr); piece(F, dkTube([[17.25, 1.3, 0.06], [16.25, 1.72, 0.04]], -0.24 * PI, 0.24 * PI, 6), DKA.glass); // the windscreen
  piece(F, dkTube([[17.0, 1.38, 0.05], [16.9, 1.43, 0.05]], -0.24 * PI, 0.24 * PI, 6), DKA.navy); // its frame
  windows(F, -2.2, 12.6); door(F, 14.2, -1); door(F, 14.2, 1); door(F, -1.6, 1);
  torn(F, -3.2, -1);
  // the wings: low on the fuselage, swept, a little dihedral. The starboard one is planted in the trench wall, the port one broke off halfway
  piece(F, dkWing([3.2, -3.6], [-3.4, -5.3], 1.6, 15.5, -1.15, 0.3, 0.55, 0.16), DKA.metal);
  piece(F, dkWing([3.2, -3.6], [-0.4, -4.6], -1.6, -8.2, -1.15, -0.45, 0.55, 0.34), DKA.metal);
  // an engine under the port stump, half in the sand (the starboard one was torn off: it lies further on)
  const eng = (S, x, y, z) => {
    piece(S, dkTube([[z + 1.9, 0.86, y, x], [z + 2.0, 0.95, y, x], [z + 0.6, 1.0, y, x], [z - 1.2, 0.82, y, x], [z - 1.9, 0.5, y, x]], 0, 2 * PI, 12), DKA.metal);
    piece(S, dkTube([[z + 1.85, 0.84, y, x], [z + 1.7, 0.01, y, x]], 0, 2 * PI, 12), DKA.dark); // the intake, the fan behind it
    put(S, P.box, x, y + 0.55, z - 0.4, 0.28, 0.9, 2.6, DKA.belly);
  };
  eng(F, -5.6, -2.3, 1.6);
  // sand drifted against it where it lies, and into the open end
  for (let k = 0; k < 14; k++) { const u = R.range(-1, 17), sd = R.chance(0.5) ? 1 : -1, [x, z] = P2(u + 3.5, sd * R.range(2.2, 3.6)); T.add(P.ico, x, yb - 0.4, z, R.f() * 3, R.range(1.6, 3.2), R.range(0.7, 1.4), R.range(1.6, 3), R.pick(['#e2b77a', '#d9ab6c', '#e8c38a']), 0.03); }

  /* the tail section: rolled over onto its side, a little apart, the fin lying out over the sand */
  const Tl = sec(-1.6, 0.8, 0.95, -0.22, 0.03, 1.25);
  const tr = [[-3.4, r], [-9.2, r], [-12.0, 1.78, 0.22], [-14.6, 1.32, 0.62], [-16.9, 0.78, 1.02], [-18.4, 0.3, 1.28]];
  skin(Tl, tr); windows(Tl, -8.6, -3.6); door(Tl, -10.6, -1); torn(Tl, -3.4, 1);
  piece(Tl, dkWing([-11.6, -16.4], [-15.9, -18.2], 1.6, 6.0, 0, 0, 0.5, 0.18, 'y'), DKA.stripe); // the fin
  for (const sd of [-1, 1]) put(Tl, P.cyl8, sd * 0.19, 4.0, -15.6, 0.75, 0.02, 0.75, DKA.white, 0, 0, sd * PI / 2); // its sun, both sides
  piece(Tl, dkWing([-14.6, -17.2], [-16.8, -18.0], -0.9, -5.6, 0.75, 1.15, 0.3, 0.1), DKA.white); // the tailplanes: the one in the sand whole,
  piece(Tl, dkWing([-14.6, -17.2], [-15.6, -17.6], 0.9, 2.6, 0.75, 0.87, 0.3, 0.22), DKA.white); // the one in the air snapped short
  put(Tl, P.cyl8, 0, 1.28, -18.3, 0.22, 0.6, 0.22, DKA.dark, 0, -PI / 2); // the APU's exhaust

  /* the port wing's outer half and its engine, thrown onto the floor beside the break */
  const W2 = sec(-9.5, 7.2, 0.25, 2.5, 0.02, 0.06);
  piece(W2, dkWing([0, -3.4], [-2.6, -4.5], 0, 7.4, 0, 0.4, 0.34, 0.16), DKA.metal); put(W2, P.boxC, 0, 0, -1.7, 0.4, 0.45, 3.6, DKA.soot);
  const E2 = sec(9.5, -7.5, 0.15, 0.9, 0.08, 0.35); eng(E2, 0, 0, 0); // the starboard engine, half sunk

  // the rest of the debris: panels, a wheel off its gear, cases burst open
  for (let k = 0; k < 16; k++) { const [x, z] = P2(R.range(-16, 16), R.range(-9, 9)); T.add(R.chance(0.6) ? P.box : P.dodec, x, yb - 0.05, z, R.f() * TAU, R.range(0.4, 1.6), R.range(0.06, 0.25), R.range(0.4, 1.3), R.pick([DKA.metal, DKA.white, DKA.belly, DKA.soot, '#2f6fb0', '#a8322c', '#e3b23c']), 0.08); }
  { const [x, z] = P2(1.5, -6.5); T.add(P.cyl8, x, yb + 0.2, z, 0.4, 0.62, 0.45, 0.62, DKA.dark, 0, PI / 2); }
  });
  dkPut(B, 'wkFront', sec(3.5, -0.5, 0.75, 0.04, -0.045, -0.14)); dkPut(B, 'wkTail', sec(-1.6, 0.8, 0.95, -0.22, 0.03, 1.25));
  dkPut(B, 'wkWing', sec(-9.5, 7.2, 0.25, 2.5, 0.02, 0.06)); dkPut(B, 'wkEngine', sec(9.5, -7.5, 0.15, 0.9, 0.08, 0.35));
  const at = (q) => getB(q.m.elements[12], q.m.elements[14]);
  for (const q of caps) if (q.proto === P.ico) dkPut(at(q), 'mound', q.m, { c: q.c });   // sand drifted against it
  for (const q of caps.slice(-17, -1)) dkPut(at(q), q.proto === P.box ? 'wkPanel' : 'wkChunk', q.m, { c: q.c });   // debris
  dkPut(at(caps[caps.length - 1]), 'wkWheel', caps[caps.length - 1].m);
  // its colliders sit low in the hollow, so a car that clears the gap flies over them
  c.addBox(cx, cz, 2.6, 21, along + Math.PI / 2, 'wall', [yb - 3, yb + 3.2]);
  // warning boards on the run-up, the crowd on the far side
  for (const d of [90, 45]) for (const sv of [1, -1]) { const k = Math.round(g.a - d / DS), [x, z] = st.posAt(k, sv, half + 2.4); T.sign(x, z, st.H[k], 2.2, 1.0, d === 45 ? 'JUMP' : '! DANGER !', { bg: '#e3b23c', lift: 1.0 }); }
  c.crowd(g.b + 10, 1, half + 3, half + 8, 12, 14); c.crowd(g.b + 10, -1, half + 3, half + 8, 10, 14);
};
SETPIECES.wreckJump.reserve = (c) => { const g = c.st.gaps[0]; if (!g) return; const m = (g.a + g.b) / 2; for (let v = -28; v <= 28; v += 4) { const [x, z] = c.st.posAt(m, 1, v); c.occAdd(x, z, 4.5); } };

/* ---------- runtime: the sandstorm closes in over the middle of the stage ---------- */
const _dkStorm = new THREE.Color('#c8955a'), _dkSand = new THREE.Color('#dcae74'), _dkSky = new THREE.Color();
function duneStep(dt) {
  const st = G.st, on = st && st.def && st.def.id === 'dakar-dunes';
  if (!on) { if (GFX.storm) GFX.storm = 0; return; }
  if (G.state === 'title' || G.state === 'paused') return;
  // the sky's own colour, taken while the air is still clear
  if (GFX.skyFor !== G.W) { GFX.skyBase = (GFX.skyBase || new THREE.Color()).copy(GFX.scene.fog.color); GFX.skyFor = G.W; }
  const car = flCarPos(), p = st.project(car.x, car.z, G.state === 'replay' ? -1 : G.car.hint), s = p ? p.s : 0, t = G.time || 0;
  const want = smoothstep(DK.storm[0], DK.storm[0] + 220, s) * (1 - smoothstep(DK.storm[1] - 160, DK.storm[1], s)) * (0.82 + 0.18 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 2));
  GFX.storm = lerp(GFX.storm || 0, want, Math.min(1, dt * 1.5)); const k = GFX.storm;
  _dkSky.copy(GFX.skyBase).lerp(_dkStorm, k * 0.85); GFX.scene.background.copy(_dkSky); GFX.scene.fog.color.copy(_dkSky); GFX.r.setClearColor(_dkSky, 1);
  // blowing sand: streaks downwind round the car
  const n = dt * 160 * k, wx = 0.83, wz = 0.56;
  for (let q = 0; q < n || Math.random() < n - q; q++) {
    const x = car.x + (Math.random() - 0.5) * 80, z = car.z + (Math.random() - 0.5) * 80, y = st.heightAt(x, z) + 0.3 + Math.random() * 5, v = 14 + Math.random() * 10;
    emitDust(x, y, z, wx * v, Math.random() * 0.6, wz * v, 0.7, 1.5, 1.1, 0.5, _dkSand);
  }
}

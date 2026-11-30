/* ============================================================
   Dakar Dunes: a drawn map in the desert (LANDMARKS.dakar). Out of the rally bivouac and across a gravel plain past a
   ruined fort, into the dunes (gen.at.dunes in c_world raises the sand into ridges away from the road) with jumps off
   their crests, through a sandstorm that closes in round the car (duneStep: fog, colour, blowing sand, the wind's
   howl), past the oasis and the Bedouin camp, then a jump over an airliner half buried in a hollow in the sand
   (SETPIECES.wreckJump), and through the last dunes to the finish arch.
   ============================================================ */
// where things are, in metres along the stage
const DK = { bivouac: [0, 332], plain: [332, 902], dunes: [902, 1829], storm: [1103, 1957], oasis: [1914, 2161], camp: [2161, 2401], lip: 2472, gap: 26, final: [2537, 3254],
  crests: [[1004, 1.3], [1232, 0.9], [1446, 1.0], [1664, 0.9], [2752, 1.0]], fort: 770, fortSign: 737, caravan: 567 };
// a ring of points round (x, z): a water polygon for the oasis
function dkRing(x, z, r, n = 12) { const p = []; for (let k = 0; k < n; k++) { const a = k / n * TAU, rr = r * (0.85 + 0.2 * Math.sin(k * 2.3)); p.push([x + Math.sin(a) * rr, z + Math.cos(a) * rr]); } return p; }
const DKP = { pond: dkRing(392, -1342, 17) };
const DKC = { sand: '#e2b77a', sand2: '#d4a364', mud: '#c9a06a', mud2: '#b8905c', cloth: '#3a2e26', cloth2: '#4a3a2e', rug: ['#a8322c', '#c8642c', '#2f4a6f', '#e3b23c'], camel: '#c09060', white: '#f1ede4', rust: '#8a4a2a' };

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
    if (r < 0.45) D.gazebo(x, z, yaw); else if (r < 0.75) D.truck(x, z, T.face(i, side) + Math.PI / 2 + R.range(-0.1, 0.1)); else T.car(x, z, T.face(i, side) + Math.PI / 2, R.pick(['#f1ede4', '#2f6fb0', '#c8382c']));
    const [bx, bz] = st.posAt(i + 2, side, d + R.range(10, 16)); if (c.occFree(bx, bz, 4.5)) R.chance(0.5) ? D.truck(bx, bz, yaw + R.range(-0.4, 0.4)) : D.gazebo(bx, bz, yaw);
  }
  for (let i = st.startIdx; i < sI(DK.bivouac[1]); i += 5) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 2.2); if (c.occFree(x, z, 0.6)) D.waypoint(x, z, R.pick(['#e8742c', '#2f6fb0', '#f1ede4', '#c8382c'])); }
  { const k = st.startIdx + 6; for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 1.4); T.add(P.box, x, gy(x, z) - 0.2, z, H[k], 1.2, 6.4, 1.2, '#1f2a33'); c.addBox(x, z, 0.6, 0.6, H[k], 'wall'); } const [x, z] = st.posAt(k, 1, 0); T.add(P.box, x, Y[k] + 5.0, z, H[k], 2 * half + 4, 1.2, 0.5, '#e8742c'); }
  sign(120, 1, 'BIVOUAC', { bg: '#e8742c', fg: '#1f2a33' });

  /* ---- the gravel plain: telegraph poles, old car hulks, rocks, a ruined fort ---- */
  for (let i = sI(DK.plain[0]); i < sI(DK.plain[1]); i += 25) { const [x, z] = st.posAt(i, -1, half + 9); if (c.occFree(x, z, 1)) D.tpole(x, z); }
  for (let q = 0; q < 5; q++) { const k = sI(DK.plain[0] + 40 + q * 100), side = q % 2 ? 1 : -1, [x, z] = st.posAt(k, side, half + R.range(8, 22)); if (c.occFree(x, z, 2.6)) D.hulk(x, z, R.f() * TAU); }
  { const k = sI(DK.fort), side = 1, [x, z] = st.posAt(k, side, half + 26), yaw = H[k];
    const corner = (u, v) => T.at(x, z, yaw, u, v), S = 15, cs = [corner(-S, -S), corner(-S, S), corner(S, S), corner(S, -S)];
    for (let e = 0; e < 4; e++) { const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % 4]; if (e === 3) { D.wall(ax, az, lerp(ax, bx, 0.38), lerp(az, bz, 0.38)); D.wall(lerp(ax, bx, 0.62), lerp(az, bz, 0.62), bx, bz); } else D.wall(ax, az, bx, bz); }
    for (const [tx, tz] of cs) D.tower(tx, tz, R.range(6, 8));
    c.crowd(k, side, half + 3, half + 8, 10, 14); }
  sign(DK.fortSign, -1, 'FORT', { d: 4 });

  /* ---- the dunes: spectators on the crests with their 4x4s, waypoint flags down the piste ---- */
  for (const [s] of DK.crests) { const k = sI(s); for (const side of [1, -1]) { c.crowd(k + 4, side, half + 4, half + 10, R.int(5, 9), 8); const [vx, vz] = st.posAt(k + 10, side, half + 14); if (c.occFree(vx, vz, 2.5)) T.car(vx, vz, H[k] + R.range(-0.5, 0.5), R.pick(['#f1ede4', '#3a3836', '#c8382c', '#6b7c4a'])); } }
  for (let i = sI(DK.dunes[0]); i < sI(DK.final[1]); i += 30) { const side = (i / 30) % 2 ? 1 : -1, [x, z] = st.posAt(i, side, half + 2.6); if (c.occFree(x, z, 0.6)) D.waypoint(x, z); }

  /* ---- the oasis: palms round a pond, a well, a few mud houses; the Bedouin camp with its tents and camels ---- */
  { const [px, pz] = [392, -1342];
    for (let q = 0; q < 26; q++) { const a = q / 26 * TAU + R.f() * 0.2, r = R.range(19, 30), x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r; if (c.roadOK(x, z, 3) && c.occFree(x, z, 1.4)) c.addTree(x, z, R.range(0.9, 1.4), 'palm'); }
    for (let q = 0; q < 10; q++) { const a = R.f() * TAU, r = R.range(17, 20), x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r; if (c.occFree(x, z, 0.8)) T.sawgrass(x, z, 0.8); }
    const k = sI(DK.oasis[0] + 120); D.well(...st.posAt(k, 1, half + 6)); }
  for (let q = 0; q < 6; q++) { const k = sI(DK.oasis[0] + 30 + q * 35), side = -1, [x, z] = st.posAt(k, side, half + R.range(8, 16)); if (c.occFree(x, z, 4)) { T.add(P.box, x, gy(x, z) - 0.2, z, T.face(k, side), R.range(5, 7), R.range(2.8, 3.6), R.range(4.5, 6), R.pick([DKC.mud, DKC.mud2, '#d8b484']), 0.04); T.solid(x, z, T.face(k, side), 6.5, 6); } }
  // camels couched by the piste, the herd's string of hobbled ones, rugs drying on a line
  for (let i = sI(DK.camp[0]); i < sI(DK.camp[1]); i += 4) for (const side of [1, -1]) { if (!R.chance(0.45)) continue; const [x, z] = st.posAt(i + R.range(-1, 1), side, half + R.range(4, 8)); if (c.occFree(x, z, 1.5)) D.camel(x, z, R.f() * TAU, R.chance(0.6)); }
  for (let i = sI(DK.camp[0]) + 10; i < sI(DK.camp[1]); i += 24) { const side = R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + 6), yaw = H[i];
    if (!c.occFree(x, z, 3)) continue; for (const v of [-3, 3]) { const [px, pz] = T.at(x, z, yaw, v, 0); T.add(P.cyl5, px, gy(px, pz), pz, 0, 0.06, 2.2, 0.06, '#6a4a30'); }
    for (let q = 0; q < 4; q++) { const [rx, rz] = T.at(x, z, yaw, -2.2 + q * 1.5, 0); T.add(P.box, rx, gy(rx, rz) + 0.9, rz, yaw, 0.05, 1.2, 1.3, R.pick(DKC.rug)); } c.occAdd(x, z, 3.5); }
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
  { const k = st.finishIdx; for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 1.4); T.add(P.box, x, gy(x, z) - 0.2, z, H[k], 1.3, 7, 1.3, '#1f2a33'); c.addBox(x, z, 0.65, 0.65, H[k], 'wall'); }
    const [x, z] = st.posAt(k, 1, 0); T.add(P.box, x, Y[k] + 5.6, z, H[k], 2 * half + 4.4, 1.3, 0.5, '#e8742c');
    T.sign(...st.posAt(k + 0.4, 1, 0), H[k], 7, 1.1, 'ARRIVÉE · FINISH', { bg: '#e8742c', fg: '#1f2a33', lift: Y[k] + 5.7 - gy(x, z), posts: false });
    for (let q = 0; q < 6; q++) { const [tx, tz] = st.posAt(k + 8 + q * 5, q % 2 ? 1 : -1, half + 10); if (c.occFree(tx, tz, 4.5)) D.truck(tx, tz, H[k] + Math.PI / 2 + R.range(-0.2, 0.2)); } }

  /* ---- and every gap: dune lumps, rocks and shrubs on the sand; rocks and posts on the plain; palms by the oasis ---- */
  jpFill(c, T, 44, 3.6, (x, z, w, d, i) => {
    if (w) return;
    const s = i * DS, r = R.f();
    if (inR(s, DK.oasis)) { if (r < 0.25) c.addTree(x, z, R.range(0.8, 1.3), 'palm'); else if (r < 0.45) D.shrub(x, z); else if (r < 0.55) D.rock(x, z, 0.7, d > half + 8); return; }
    if (inR(s, DK.plain) || inR(s, DK.bivouac)) {
      if (r < 0.24) D.rock(x, z, R.range(0.5, 1), d > half + 8); else if (r < 0.58) D.shrub(x, z);
      else if (r < 0.66) { T.add(P.box, x, gy(x, z) - 0.05, z, R.f() * 3, R.range(0.3, 0.6), 0.12, R.range(2, 5), '#b89a70', 0.05); c.occAdd(x, z, 1.4); } // wheel ruts
      else if (r < 0.86) { for (let q = 0; q < 4; q++) T.add(P.dodec, x + R.range(-1, 1), gy(x, z) - 0.05, z + R.range(-1, 1), R.f() * 3, R.range(0.15, 0.35), R.range(0.1, 0.2), R.range(0.15, 0.35), R.pick(c.B.rock), 0.08); c.occAdd(x, z, 1.3); } // stones
      else c.occAdd(x, z, 1.2); return; }
    // the dunes: wind ripples across the sand, dry shrubs, the odd dead tree and rock
    if (r < 0.42) { const L = R.range(3, 7); T.add(P.box, x, gy(x, z) - 0.04, z, 0.98 + R.range(-0.15, 0.15), L, 0.1, R.range(0.25, 0.45), R.pick(['#ecc995', '#f0d2a2', '#d9a868']), 0.03); c.occAdd(x, z, 1.4); }
    else if (r < 0.52) D.shrub(x, z); else if (r < 0.56) D.rock(x, z, R.range(0.6, 1.1), d > half + 8); else if (r < 0.6) D.lump(x, z, R.range(0.5, 0.8));
    else if (r < 0.62) { const y = gy(x, z); T.add(P.cyl5, x, y - 0.2, z, R.f() * 3, 0.14, 2.6, 0.14, '#6a5444', 0, 0.25); for (let q = 0; q < 3; q++) T.add(P.cyl5, x + R.range(-0.4, 0.4), y + 1.6 + q * 0.3, z + R.range(-0.4, 0.4), R.f() * 6, 0.06, 1.3, 0.06, '#6a5444', 0, R.range(0.6, 1.1)); c.addCircle(x, z, 0.3, 'tree'); c.occAdd(x, z, 1.6); } // a dead acacia
    else c.occAdd(x, z, 1.2);
  });
};

/* ---------- the airliner half buried in the hollow under the jump ---------- */
SETPIECES.wreckJump = (c) => {
  const { st, R, half, gy } = c, T = flTools(c), g = st.gaps[0]; if (!g) return;
  const m = (g.a + g.b) / 2, mi = Math.round(m), h = st.H[mi], [cx, cz] = st.posAt(m, 1, 0), yb = Math.min(gy(cx, cz), st.Y[mi] - (g.trench || 6) - 1), /* the trench floor (it is cut after the set pieces are built) */ along = h + Math.PI / 2, P2 = (u, v) => T.at(cx, cz, along, u, v);
  const add = T.add, hull = '#d9d4c8', stripe = '#2f6fb0';
  // the fuselage lies across the line of flight, nose to one side, buried to its middle
  for (let u = -16; u <= 16; u += 4) { const [x, z] = P2(u, 0), r = u > 12 ? 2.4 - (u - 12) * 0.35 : 2.6; add(P.cyl8, x, yb - 0.6, z, along, r, 4.05, r, hull, 0.02, Math.PI / 2); add(P.cyl8, x, yb + r * 0.55 - 0.6, z, along, r * 1.003, 4.06, r * 0.18, stripe, 0, Math.PI / 2); }
  for (let u = -15; u < 12; u += 1.2) { const [x, z] = P2(u, 2.45); add(P.box, x, yb + 1.0, z, along, 0.35, 0.45, 0.06, '#2c3a44'); const [x2, z2] = P2(u, -2.45); add(P.box, x2, yb + 1.0, z2, along, 0.35, 0.45, 0.06, '#2c3a44'); }
  { const [x, z] = P2(18.4, 0); add(P.cone7c, x, yb - 0.3, z, along, 1.6, 3.2, 1.6, hull, 0, -Math.PI / 2); }
  { const [x, z] = P2(-19, 0); add(P.box, x, yb - 0.4, z, along, 1.2, 1.6, 6, hull, 0.02, 0, 0.5); add(P.box, x, yb + 1.6, z, along, 0.35, 6.5, 4.2, hull, 0, 0.35); add(P.box, x, yb + 5.4, z, along, 0.36, 1.2, 2.6, stripe, 0, 0.35); }
  // a wing stuck up out of the sand on the near side, an engine pod half sunk on the far side
  { const [x, z] = P2(-2, 6); add(P.box, x, yb - 1.2, z, along, 9, 0.5, 4, hull, 0.02, 0.1, -0.5); const [ex, ez] = P2(3, -6.5); add(P.cyl8, ex, yb - 0.6, ez, along, 1.1, 3.2, 1.1, '#8a8d8f', 0, Math.PI / 2); }
  // its colliders sit low in the hollow, so a car that clears the gap flies over them
  c.addBox(cx, cz, 2.8, 20, along + Math.PI / 2, 'wall', [yb - 3, yb + 2.4]);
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

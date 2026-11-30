/* ============================================================
   Frozen Lake: a drawn map across a frozen lake in winter (LANDMARKS.frozen). From a lakeside village down the boat
   ramp onto a ploughed ice road (SURF.ice): fishing camps with huts, trucks and snowmobiles, a weave between islands,
   a pressure ridge, a hockey rink, then the thin ice. The ice itself (the thin ice that breaks up behind you and can
   take you through, the cracks that spread as you come near) is the shared ice module, c1_ice.js.
   ============================================================ */
// where things are, in metres along the stage
const FZ = { village: [0, 200], ramp: [200, 280], camp1: [330, 760], islands: [960, 1330], ridge: 1554, camp2: [1650, 2160], thin: [2330, 2770], shore: [2790, 3010] };
const FZC = { red: '#a6574a', ochre: '#c98f3c', blue: '#3f6f9e', green: '#4c675d', wood: '#7a5a42', wood2: '#5a4434', snow: '#f1f4f5', snow2: '#e4ebee', ice: '#a6c3cf', ice2: '#98b8c6', road: '#86a8b8', dark: '#24414f', steel: '#5a6268' };

// the props a frozen lake is made of; T is flTools(c)
function fzTools(c, T) {
  const { st, R, gy, getB } = c, add = T.add, at = T.at, K = {};
  // a log cabin: coloured walls with white corners, a snowy roof with deep eaves, a chimney, warm windows, a door
  K.cabin = (x, z, yaw, w, d, h, o = {}) => {
    const g0 = (o.base != null ? o.base : T.ground(x, z, yaw, w + 1, d + 1)) - 0.2, P2 = (u, v) => at(x, z, yaw, u, v), wall = o.wall || R.pick(c.B.house);
    add(P.box, x, g0, z, yaw, w, h + 0.2, d, wall, 0.04);
    for (const u of [-d / 2, d / 2]) for (const v of [-w / 2, w / 2]) { const [px, pz] = P2(u, v); add(P.box, px, g0, pz, yaw, 0.25, h + 0.2, 0.25, '#f1ede4'); }
    const pitch = o.pitch || h * 0.55; getB(x, z).add(P.roof, mkMat(x, g0 + h + 0.2, z, yaw, w * 1.2, pitch, d * 1.18), col(FZC.snow), 0.02, R.f);
    { const [cx, cz] = P2(-d * 0.2, w * 0.25); add(P.box, cx, g0 + h, cz, yaw, 0.6, pitch + 1.1, 0.6, '#6a5e56'); }
    for (const v of [-w / 4, w / 4]) { const [px, pz] = P2(d / 2 + 0.03, v); add(P.box, px, g0 + h * 0.45, pz, yaw, 0.9, 0.8, 0.06, '#f6d88a'); }
    if (o.door !== false) { const [px, pz] = P2(d / 2 + 0.04, w > 5 ? 0 : -w / 4 + 0.2); add(P.box, px, g0, pz, yaw, 0.9, 1.9, 0.06, '#efe9dd'); }
    c.addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, yaw, 'house'); for (const u of [-d / 4, d / 4]) for (const v of [-w / 4, w / 4]) c.occAdd(...P2(u, v), Math.max(w, d) / 4 + 0.6);
  };
  // a fishing hut on the ice: a small coloured box with a snowy roof and a stovepipe, a hole beside it
  K.hut = (x, z, yaw, cl) => {
    const y = ICE.y - 0.05, P2 = (u, v) => at(x, z, yaw, u, v); cl = cl || R.pick([FZC.red, FZC.ochre, FZC.blue, FZC.green, '#d8d2c2', '#8a3b3b']);
    add(P.box, x, y, z, yaw, 2.2, 2.1, 2.6, cl, 0.05); getB(x, z).add(P.roof, mkMat(x, y + 2.1, z, yaw, 2.6, 0.8, 3.0), col(FZC.snow), 0.02, R.f);
    { const [px, pz] = P2(-0.6, 0.6); add(P.cyl5, px, y + 2.1, pz, 0, 0.1, 1.2, 0.1, '#3a3836'); }
    { const [px, pz] = P2(1.32, 0.3); add(P.box, px, y, pz, yaw, 0.7, 1.7, 0.05, '#3a3836'); }
    { const [hx, hz] = P2(2.4, -0.6); K.hole(hx, hz); }
    c.addBox(x, z, 1.2, 1.4, yaw, 'house'); c.occAdd(x, z, 2.4);
  };
  K.hole = (x, z) => { add(P.cyl8, x, ICE.y - 0.04, z, 0, 0.55, 0.06, 0.55, FZC.snow2); add(P.cyl8, x, ICE.y - 0.02, z, 0, 0.32, 0.06, 0.32, FZC.dark); };
  // a pickup truck: cab, open bed, wheels
  K.pickup = (x, z, yaw, cl, y) => {
    y = y != null ? y : gy(x, z) - 0.05; cl = cl || R.pick(['#a8493c', '#2f4a52', '#e8e2d6', '#3a3836', '#6b7c4a', '#c98f3c']); const P2 = (u, v) => at(x, z, yaw, u, v);
    add(P.box, x, y + 0.45, z, yaw, 1.9, 0.6, 5.2, cl, 0.03);
    { const [px, pz] = P2(0.6, 0); add(P.box, px, y + 1.05, pz, yaw, 1.85, 0.8, 1.9, cl); add(P.box, px, y + 1.15, pz, yaw, 1.88, 0.5, 1.6, '#2c3a44'); }
    { const [px, pz] = P2(-1.4, 0); add(P.box, px, y + 1.02, pz, yaw, 1.7, 0.08, 2.2, FZC.snow); }
    for (const u of [-1.65, 1.65]) for (const v of [-0.88, 0.88]) { const [wx, wz] = P2(u, v); add(P.cyl8, wx, y + 0.4, wz, yaw + Math.PI / 2, 0.4, 0.28, 0.4, '#222', 0, 0, Math.PI / 2); }
    T.solid(x, z, yaw, 2, 5.3); c.occAdd(x, z, 2.8);
  };
  K.sled = (x, z, yaw, cl) => {
    const y = gy(x, z), P2 = (u, v) => at(x, z, yaw, u, v); cl = cl || R.pick(['#c8382c', '#e3b23c', '#2f6fb0', '#1f1f1f']);
    add(P.box, x, y + 0.35, z, yaw, 0.9, 0.45, 2.3, cl); { const [px, pz] = P2(0.6, 0); add(P.box, px, y + 0.8, pz, yaw, 0.7, 0.35, 0.2, '#9fb6c2'); }
    for (const v of [-0.4, 0.4]) { const [px, pz] = P2(0.3, v); add(P.box, px, y + 0.05, pz, yaw, 0.1, 0.08, 2.6, '#2a2a2a'); }
    c.occAdd(x, z, 1.6);
  };
  // a snowbank lump, an ice block, a marker pole with a reflector
  K.drift = (x, z, s = 1) => { add(P.ico, x, gy(x, z) - 0.1, z, R.f() * 3, R.range(1.0, 2.0) * s, R.range(0.25, 0.55) * s, R.range(0.8, 1.6) * s, R.pick([FZC.snow, FZC.snow2, '#f6f8f8']), 0.03); c.occAdd(x, z, 1.4 * s); };
  K.block = (x, z, s = 1, y) => { add(P.box, x, (y != null ? y : gy(x, z)) - 0.3, z, R.f() * 3, R.range(0.7, 1.6) * s, R.range(0.5, 1.2) * s, R.range(0.6, 1.4) * s, R.pick(['#cfe6f0', '#b8d6e4', '#e3f0f5', '#a9cddc']), 0.05, R.range(-0.5, 0.5), R.range(-0.5, 0.5)); c.occAdd(x, z, 1.0 * s); };
  K.pole = (x, z) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.05, 1.8, 0.05, '#2a2a2a'); add(P.box, x, y + 1.2, z, 0, 0.12, 0.35, 0.12, '#e8402c'); c.addCircle(x, z, 0.12, 'pole'); c.occAdd(x, z, 0.6); };
  K.flag = (x, z, cl) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.05, 2.4, 0.05, '#3a3836'); add(P.box, x + 0.3, y + 1.8, z, 0, 0.6, 0.4, 0.03, cl || '#d8382c'); c.occAdd(x, z, 0.7); };
  K.snowman = (x, z) => { const y = gy(x, z); add(P.ico, x, y + 0.45, z, 0, 0.55, 0.5, 0.55, FZC.snow); add(P.ico, x, y + 1.15, z, 0, 0.4, 0.36, 0.4, FZC.snow); add(P.ico, x, y + 1.65, z, 0, 0.28, 0.26, 0.28, FZC.snow); add(P.cone7c, x, y + 1.62, z + 0.25, 0, 0.05, 0.25, 0.05, '#e07a3c', 0, Math.PI / 2); c.occAdd(x, z, 0.9); };
  K.woodpile = (x, z, yaw) => { const y = gy(x, z); for (let r = 0; r < 3; r++) for (let k = 0; k < 6 - r; k++) { const [px, pz] = at(x, z, yaw, 0, (k - (5 - r) / 2) * 0.32); add(P.cyl5, px, y + 0.16 + r * 0.28, pz, yaw, 0.15, 1.3, 0.15, R.pick(['#8a6a4e', '#7a5a42', '#9a7a5a']), 0, Math.PI / 2); } add(P.box, x, y + 0.98, z, yaw, 2.1, 0.12, 1.4, FZC.snow); c.occAdd(x, z, 1.3); };
  // an island: a ring of rocks, a snow dome, pines on top
  K.island = (x, z, r) => {
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + R.f() * 0.4, d = r * R.range(0.75, 0.95); add(P.dodec, x + Math.sin(a) * d, ICE.y - 0.6, z + Math.cos(a) * d, R.f() * 3, R.range(1.6, 3.0), R.range(1.0, 2.0), R.range(1.6, 3.0), R.pick(['#8d999f', '#a2acb1', '#7d898f']), 0.05); }
    add(P.ico, x, ICE.y - 0.4, z, R.f(), r * 0.95, 2.2, r * 0.95, FZC.snow, 0.02);
    for (let k = 0; k < Math.round(r * 0.7); k++) { const a = R.f() * TAU, d = R.range(0, r * 0.65); c.addTree(x + Math.sin(a) * d, z + Math.cos(a) * d, R.range(0.9, 1.35), 'pine'); }
    c.addCircle(x, z, r * 0.85, 'rock'); c.occAdd(x, z, r + 1.5);
  };
  // a pressure ridge: a jagged line of ice blocks from (x0, z0) to (x1, z1)
  K.ridge = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s < L; s += 1.3) { const f = s / L, x = lerp(x0, x1, f) + R.range(-0.6, 0.6), z = lerp(z0, z1, f) + R.range(-0.6, 0.6); if (!c.roadOK(x, z, 2.5)) continue; K.block(x, z, R.range(0.9, 1.5), ICE.y); } };
  // a hockey rink: boards, the red and blue lines, two goals
  K.rink = (x, z, yaw) => {
    const L = 26, Wd = 13, P2 = (u, v) => at(x, z, yaw, u, v), y = ICE.y;
    add(P.box, x, y - 0.02, z, yaw, Wd, 0.04, L, '#e6f1f6');
    for (const u of [-L / 2, L / 2]) { const [px, pz] = P2(u, 0); add(P.box, px, y, pz, yaw, Wd, 0.9, 0.15, '#f6f6f2'); }
    for (const v of [-Wd / 2, Wd / 2]) { const [px, pz] = P2(0, v); add(P.box, px, y, pz, yaw, 0.15, 0.9, L, '#f6f6f2'); }
    for (const [u, cl] of [[0, '#c8382c'], [-L / 6, '#2f6fb0'], [L / 6, '#2f6fb0']]) { const [px, pz] = P2(u, 0); add(P.box, px, y + 0.01, pz, yaw, Wd - 0.4, 0.03, 0.3, cl); }
    for (const u of [-L / 2 + 2.2, L / 2 - 2.2]) { const [px, pz] = P2(u, 0); add(P.box, px, y, pz, yaw, 1.8, 1.2, 0.9, '#c8382c'); add(P.box, px, y + 0.05, pz, yaw, 1.6, 1.0, 0.8, '#f1ede4'); }
    c.addBox(x, z, Wd / 2 + 0.3, L / 2 + 0.3, yaw, 'wall'); c.occAdd(x, z, L / 2 + 1);
  };
  return K;
}

LANDMARKS.frozen = (c) => {
  const { st, R, N, H, half, gy } = c, T = flTools(c), K = fzTools(c, T), Y = st.Y;
  const sI = (s) => clamp(Math.round(s / DS), 0, N - 1), inR = (s, r) => s >= r[0] && s < r[1];
  const thinLat = ICE.w + 2.5, inThin = (i, d) => inR(i * DS, [FZ.thin[0] - 6, FZ.thin[1] + 6]) && d < thinLat; // the breaking field

  /* ---- the village: cabins along the street, the church, the shop, lamps, woodpiles, snowmen ---- */
  for (const side of [1, -1]) for (let m = FZ.village[0] - 20; m < FZ.village[1] - 10;) {
    const w = R.range(6.5, 9), d = R.range(6.5, 8), i = (m + w / 2) / DS, [x, z] = st.posAt(i, side, half + 4 + d / 2), yaw = T.face(i, side);
    m += w + R.range(3, 7);
    if (!c.occFree(x, z, 3.5) || !c.roadOK(x, z, d / 2 + 2)) continue;
    K.cabin(x, z, yaw, w, d, R.range(3, 3.8));
    const [wx, wz] = st.posAt(i + 2.5, side, half + 2.2); if (c.occFree(wx, wz, 1.2)) R.chance(0.5) ? K.woodpile(wx, wz, yaw) : K.snowman(wx, wz);
    const [bx, bz] = st.posAt(i + 1, side, half + 17 + R.range(0, 4)); if (c.occFree(bx, bz, 4)) K.cabin(bx, bz, yaw + R.range(-0.1, 0.1), R.range(6, 9), R.range(6, 8), R.range(3, 4));
  }
  { const k = sI(110), [x, z] = st.posAt(k, -1, half + 22), yaw = T.face(k, -1); if (c.occFree(x, z, 6)) {
    K.cabin(x, z, yaw, 9, 15, 6, { wall: '#f1ede4', pitch: 4 }); const [tx, tz] = T.at(x, z, yaw, -7, 0); T.add(P.box, tx, gy(tx, tz), tz, yaw, 3.2, 10, 3.2, '#f1ede4'); T.add(P.cone7c, tx, gy(tx, tz) + 10, tz, 0.4, 2.6, 7, 2.6, '#4a4e54'); c.occAdd(tx, tz, 3); } }
  { const k = sI(70), [sx, sz] = st.posAt(k, 1, half + 2.6); T.sign(sx, sz, T.face(k, 1), 2.4, 0.8, 'KAUPPA · SHOP', { bg: '#2f4a52', fg: '#f6f2e8', lift: 2.6 }); }
  for (let i = st.startIdx; i < sI(FZ.ramp[1]); i += 12) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 1.6); if (c.occFree(x, z, 0.8)) T.lamp(x, z, 6); }
  for (let i = st.startIdx + 6; i < sI(FZ.ramp[0]); i += 9) { const side = R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + 2.6); if (c.occFree(x, z, 2.5)) T.car(x, z, st.H[i] + R.range(-0.05, 0.05)); }
  // the shore by the boat ramp: a sauna with its jetty out to a hole in the ice, boats pulled up under snow
  { const k = sI(240), side = -1, [x, z] = st.posAt(k, side, half + 14), yaw = T.face(k, side);
    K.cabin(x, z, yaw, 5, 4.5, 2.6, { wall: '#5a4434' }); const [jx, jz] = st.posAt(k + 6, side, half + 12); T.dock(jx, jz, T.face(k + 6, side) + Math.PI / 2, 12, 1.6, ICE.y + 0.5);
    const [hx, hz] = st.posAt(k + 6, side, half + 20); T.add(P.cyl8, hx, ICE.y - 0.03, hz, 0, 1.6, 0.06, 1.6, FZC.dark); }
  for (let q = 0; q < 5; q++) { const k = sI(215 + q * 12), [bx, bz] = st.posAt(k, 1, half + R.range(8, 16)); if (!c.occFree(bx, bz, 2.5)) continue; T.add(P.box, bx, gy(bx, bz) + 0.1, bz, R.f() * 3, 1.6, 0.6, 4.4, R.pick(['#e8e2d4', '#3f6f9e', '#a8493c']), 0.04); T.add(P.box, bx, gy(bx, bz) + 0.68, bz, 0, 1.4, 0.12, 4, FZC.snow); c.occAdd(bx, bz, 2.4); }

  /* ---- the ice road: ploughed snowbanks either side, marker poles, signs ---- */
  const lake0 = sI(FZ.ramp[1] - 10), lake1 = sI(FZ.shore[0] + 20);
  for (let i = lake0; i < lake1; i++) for (const side of [1, -1]) {
    if (inThin(i, 0)) continue;
    const [x, z] = st.posAt(i + R.range(0.2, 0.8), side, half + R.range(1.2, 1.7)); T.add(P.ico, x, ICE.y - 0.12, z, H[i] + R.range(-0.3, 0.3), R.range(0.9, 1.3), R.range(0.35, 0.6), DS * R.range(0.75, 1.0), R.pick([FZC.snow, FZC.snow2]), 0.02);
    if (i % 3 === 0) { const [lx, lz] = st.posAt(i + R.f(), side, half + R.range(2.2, 3.2)); T.add(P.ico, lx, ICE.y - 0.1, lz, R.f() * 3, R.range(0.6, 1.1), R.range(0.25, 0.45), R.range(0.6, 1.1), FZC.snow, 0.02); }
    c.occAdd(x, z, 1.4);
  }
  for (let i = lake0; i < lake1; i += 20) for (const side of [1, -1]) { if (inThin(i, 0)) continue; const [x, z] = st.posAt(i + (side > 0 ? 0 : 10), side, half + 3.4); if (c.occFree(x, z, 0.5)) K.pole(x, z); }
  const sign = (s, side, text, o = {}) => { const k = sI(s), [x, z] = st.posAt(k, side, half + 4.2); T.sign(x, z, H[k], o.w || 2.6, o.h || 1.0, text, Object.assign({ bg: '#f1ede4', fg: '#1f1f1f', lift: 1.2 }, o)); };
  sign(FZ.ramp[1] + 20, 1, 'JÄÄTIE · ICE ROAD', { bg: '#2f6fb0', fg: '#f6f2e8' }); sign(FZ.ramp[1] + 20, -1, 'MAX 3.5 t');
  sign(FZ.ridge - 70, 1, 'AHTOJÄÄ · PRESSURE RIDGE', { bg: '#e3b23c', w: 3.2 }); sign(FZ.ridge - 70, -1, 'AHTOJÄÄ · PRESSURE RIDGE', { bg: '#e3b23c', w: 3.2 });
  for (const d of [90, 45]) for (const sv of [1, -1]) sign(FZ.thin[0] - d, sv, d === 45 ? 'OHUT JÄÄ · THIN ICE\nDON’T STOP' : 'OHUT JÄÄ · THIN ICE', { bg: '#c8382c', fg: '#f6f2e8', h: d === 45 ? 1.4 : 1.0, w: 3 });

  /* ---- the islands: the road weaves between them ---- */
  for (let q = 0; q < 7; q++) {
    const s = FZ.islands[0] + 20 + q * 52, k = sI(s), side = q % 2 ? 1 : -1, r = R.range(8, 13), [x, z] = st.posAt(k, side, half + 3.5 + r + R.range(0, 3));
    if (c.roadOK(x, z, r + 3) && c.occFree(x, z, r * 0.5)) K.island(x, z, r);
    if (q === 3) { const [cx, cz] = st.posAt(k + 4, side, half + r * 2 + 12); if (c.roadOK(cx, cz, 10)) K.cabin(cx, cz, T.face(k, side), 6, 5, 2.8, { base: ICE.y + 1.2, wall: FZC.red }); }
  }

  /* ---- the hockey rink by camp 2, floodlit, with a crowd ---- */
  { const k = sI(FZ.camp2[0] + 220), side = 1, [x, z] = st.posAt(k, side, half + 20); if (c.occFree(x, z, 10)) { K.rink(x, z, H[k]); for (const u of [-14, 14]) { const [lx, lz] = T.at(x, z, H[k], u, -8); T.lamp(lx, lz, 8, ICE.y); } c.crowd(k, side, half + 3, half + 8, 12, 14); } }

  /* ---- the fishing camps: huts, trucks and snowmobiles parked beside them, holes, people ---- */
  for (const [r, p] of [[FZ.camp1, 0.4], [FZ.camp2, 0.32], [[FZ.ramp[1] + 30, FZ.thin[0] - 100], 0.07]]) for (let i = sI(r[0]); i < sI(r[1]); i += 3) for (const side of [1, -1]) {
    if (!R.chance(p)) continue;
    const d = half + R.range(9, 42), [x, z] = st.posAt(i + R.range(-1, 1), side, d); if (!c.occFree(x, z, 3.2) || !c.roadOK(x, z, 6) || gy(x, z) > 1) continue;
    const yaw = T.face(i, side) + R.range(-0.6, 0.6); K.hut(x, z, yaw);
    const [vx, vz] = T.at(x, z, yaw, -0.5, R.chance(0.5) ? 3.8 : -3.8); if (c.occFree(vx, vz, 2.6)) R.chance(0.6) ? K.pickup(vx, vz, yaw + R.range(-0.3, 0.3), null, ICE.y - 0.05) : K.sled(vx, vz, yaw + R.range(-0.5, 0.5));
    if (R.chance(0.4)) for (let q = 0; q < R.int(1, 3); q++) { const [hx, hz] = T.at(x, z, yaw, R.range(3, 7), R.range(-4, 4)); if (c.occFree(hx, hz, 0.8)) { K.hole(hx, hz); c.occAdd(hx, hz, 0.9); } }
  }
  for (const r of [FZ.camp1, FZ.camp2]) for (let i = sI(r[0]) + 10; i < sI(r[1]); i += 28) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 3, half + 7, R.int(4, 8), 10);
  // a pickup on the road's edge in camp 1, a cluster of snowmobiles in camp 2
  for (let q = 0; q < 6; q++) { const k = sI(FZ.camp2[0] + 40 + q * 4), [x, z] = st.posAt(k, -1, half + 5 + (q % 2) * 2.2); if (c.occFree(x, z, 1.5)) K.sled(x, z, T.face(k, -1) + 0.3); }

  /* ---- the pressure ridge: jagged lines of ice out from the road either side (the road hops it) ---- */
  { const k = sI(FZ.ridge); for (const side of [1, -1]) for (const ang of [-0.25, 0.2]) { const [x0, z0] = st.posAt(k, side, half + 3), [x1, z1] = st.posAt(k + Math.tan(ang) * 50 / DS, side, half + 55); K.ridge(x0, z0, x1, z1); } }

  /* ---- the thin ice: red flags along the edge of the bad ice, abandoned huts, a truck that went through ---- */
  for (let i = sI(FZ.thin[0] - 20); i < sI(FZ.thin[1]); i += 6) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, thinLat + 1.5); if (c.occFree(x, z, 0.6)) K.flag(x, z); }
  { const k = sI(FZ.thin[0] + 160), side = -1, [x, z] = st.posAt(k, side, thinLat + 12), yaw = T.face(k, side) + 0.7;
    T.add(P.cyl8, x, ICE.y - 0.02, z, 0, 4.2, 0.05, 4.2, FZC.dark); for (let q = 0; q < 8; q++) { const a = q / 8 * TAU; K.block(x + Math.sin(a) * 4.4, z + Math.cos(a) * 4.4, 0.8, ICE.y); }
    const cl = '#a8493c', P2 = (u, v) => T.at(x, z, yaw, u, v); T.add(P.box, x, -0.9, z, yaw, 1.9, 0.7, 5.2, cl, 0, 0.35); { const [px, pz] = P2(-1.3, 0); T.add(P.box, px, -0.2, pz, yaw, 1.85, 0.8, 1.9, cl, 0, 0.35); }
    c.addCircle(x, z, 4.5, 'rock'); c.occAdd(x, z, 6); }
  for (let q = 0; q < 6; q++) { const k = sI(FZ.thin[0] + 30 + q * 70), side = q % 2 ? 1 : -1, [x, z] = st.posAt(k, side, thinLat + R.range(6, 20)); if (c.occFree(x, z, 3.5) && gy(x, z) < 1) K.hut(x, z, R.f() * TAU, '#8a8d8f'); }

  /* ---- the far shore: the lodge at the finish, cars, flags, a rescue hovercraft and an ambulance ---- */
  { const k = st.finishIdx, [x, z] = st.posAt(k + 14, 1, half + 16); K.cabin(x, z, T.face(k, 1), 18, 10, 4.5, { wall: FZC.wood });
    for (let q = -6; q < 8; q++) { const [fx, fz] = st.posAt(k + q * 3, q % 2 ? 1 : -1, half + 2.5); if (c.occFree(fx, fz, 0.6)) K.flag(fx, fz, q % 3 ? '#2f6fb0' : '#f1ede4'); }
    for (let q = 0; q < 8; q++) { const [cx, cz] = st.posAt(k - 20 + q * 4, -1, half + 9); if (c.occFree(cx, cz, 2.4)) T.car(cx, cz, st.H[k] + Math.PI / 2); }
    const [hx, hz] = st.posAt(sI(FZ.shore[0] - 10), 1, half + 12), hy = T.face(sI(FZ.shore[0] - 10), 1); T.add(P.box, hx, ICE.y, hz, hy, 3.4, 1.0, 6.5, '#e8742c'); T.add(P.box, hx, ICE.y + 1.0, hz, hy, 2.6, 1.0, 2.6, '#f1ede4'); { const [fx, fz] = T.at(hx, hz, hy, -2.8, 0); T.add(P.cyl8, fx, ICE.y + 1.0, fz, hy, 1.2, 0.4, 1.2, '#3a3836', 0, Math.PI / 2); } c.addBox(hx, hz, 1.8, 3.4, hy, 'house'); c.occAdd(hx, hz, 4);
    const [ax, az] = st.posAt(k - 8, 1, half + 4); K.pickup(ax, az, st.H[k], '#f1ede4'); }

  /* ---- and every other gap: pines and rocks on land; drifts, ice blocks and sastrugi on the lake ---- */
  jpFill(c, T, 44, 3.2, (x, z, w, d, i) => {
    if (w || inThin(i, d)) return;
    const r = R.f(), land = gy(x, z) > 1.1;
    if (land) { if (r < 0.55) c.addTree(x, z, R.range(0.85, 1.35), 'pine'); else if (r < 0.7) T.add(P.dodec, x, gy(x, z) - 0.2, z, R.f() * 3, R.range(0.7, 1.4), R.range(0.5, 0.9), R.range(0.7, 1.4), R.pick(['#8d999f', '#a2acb1']), 0.05), c.occAdd(x, z, 1.3); else if (r < 0.9) K.drift(x, z, 0.8); return; }
    if (r < 0.34) K.drift(x, z, R.range(0.7, 1.2));
    else if (r < 0.44) K.block(x, z, R.range(0.5, 0.9), ICE.y);
    else if (r < 0.62) { T.add(P.box, x, ICE.y - 0.08, z, R.range(-0.4, 0.4) + st.H[i], R.range(0.25, 0.5), 0.14, R.range(3, 7), FZC.snow, 0.02); c.occAdd(x, z, 1.5); } // sastrugi: wind-cut snow ridges
    else if (r < 0.645) { K.hole(x, z); c.occAdd(x, z, 1); }
    else if (r < 0.66) K.flag(x, z, R.pick(['#e3b23c', '#2f6fb0', '#d8382c']));
    else c.occAdd(x, z, 1.4);
  });
};

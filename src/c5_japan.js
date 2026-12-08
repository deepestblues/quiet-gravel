/* ============================================================
   Sakura Pass: a drawn map up a Japanese mountain in spring (LANDMARKS.sakura). From a hot-spring town, past rice
   terraces, up a ladder of hairpins through bamboo, cedar and cherry blossom, over the ridge and down to a mountain
   lake, where the road jumps the water over a vermilion torii standing in it (SETPIECES.toriiJump); then along the
   shore and through a tunnel of torii gates to the shrine at the finish (SETPIECES.toriiTunnel). Built with the
   Florida props (flTools, flFill in c3_florida); petals drift round the car (sakuraStep, from setpieceStep).
   ============================================================ */
// where things are, in metres along the stage
const SK = { town: [0, 330], terraces: [330, 640], hairpins: [640, 1500], ridge: [1500, 1700], lake: [1700, 2016], shore: [2016, 2166], tunnel: [2166, 2336], toriiStep: 5, jump: 1774, jumpLen: 24,
  runoff: [1800, 2040, 16] }; // toriiStep: metres between the tunnel's gates. runoff: [s0, s1, d], open ground (no trees, lanterns or walls) out to d m from the middle on the right, the outside of the double left after the jump, from the landing to its exit
const JP = { red: '#c8382c', vermilion: '#d4462a', black: '#2a2624', plaster: '#efe9dc', wood: '#6a4a36', wood2: '#4e3628', tile: '#5f6773', stone: '#a9a79e', stone2: '#8f8d85', paddy: '#9cc4c8', moss: '#6f8a4c', lantern: '#f4d27a', ridge: '#3e434a' };
// the props a Japanese map is made of; T is flTools(c)
function jpTools(c, T) {
  const { st, R, gy, getB } = c, add = T.add, at = T.at;
  const J = {};
  // a torii you pass through heading `yaw`: two round pillars, the tie beam (nuki) and the top beam (kasagi, black-capped,
  // its ends swept up), a plaque between them. Its pillars collide only between their foot and their top
  J.torii = (x, z, yaw, w, h, o = {}) => {
    const y = o.y != null ? o.y : gy(x, z) - 0.3, cl = o.color || JP.vermilion, P2 = (u, v) => at(x, z, yaw, u, v), r = Math.max(0.2, w * 0.05);
    // the beams can go into a batch of their own (o.beams), so a tunnel of gates can fade them over the car
    const ab = o.beams ? (proto, bx, by, bz, ry, sx, sy, sz, cl2, vary, rx, rz) => o.beams.add(proto, mkMat(bx, by, bz, ry, sx, sy, sz, rx || 0, rz || 0), col(cl2), vary || 0, R.f) : add;
    for (const v of [-w / 2, w / 2]) { const [px, pz] = P2(0, v); add(P.cyl8, px, y, pz, 0, r, h * 0.95, r, cl, 0.02); add(P.cyl8, px, y, pz, 0, r * 1.35, 0.5, r * 1.35, JP.black); c.addBox(px, pz, r, r, yaw, 'pole', [y - 1, y + h]); }
    ab(P.box, x, y + h * 0.74, z, yaw, w * 1.12, h * 0.07, r * 1.3, cl);
    for (const s of [-1, 1]) { const [bx, bz] = P2(0, s * w * 0.33); ab(P.box, bx, y + h * 0.9, bz, yaw, w * 0.72, h * 0.08, r * 1.8, cl, 0, 0, s * 0.06); ab(P.box, bx, y + h * 0.97, bz, yaw, w * 0.76, h * 0.05, r * 2.1, JP.black, 0, 0, s * 0.08); }
    ab(P.box, x, y + h * 0.77, z, yaw, w * 0.14, h * 0.13, r, JP.black);
  };
  // a house: white plaster between dark posts, a low grey tiled roof with deep eaves; shops get a noren and lanterns
  J.house = (x, z, yaw, w, d, h, o = {}) => {
    const g0 = o.base != null ? o.base : T.ground(x, z, yaw, w + 2, d + 2) - 0.25, P2 = (u, v) => at(x, z, yaw, u, v), wall = o.wall || R.pick([JP.plaster, '#e6dfcf', '#8a6a4e']);
    add(P.box, x, g0, z, yaw, w, h + 0.25, d, wall, 0.03);
    for (const v of [-w / 2, -w / 6, w / 6, w / 2]) for (const u of [-d / 2, d / 2]) { const [px, pz] = P2(u, v); add(P.box, px, g0, pz, yaw, 0.22, h + 0.25, 0.22, JP.wood2); }
    { const [bx, bz] = P2(d / 2 + 0.02, 0); add(P.box, bx, g0 + h * 0.55, bz, yaw, w, 0.16, 0.06, JP.wood2); }
    const pitch = o.pitch || 1.9, roof = o.roof || R.pick(c.B.roof);
    getB(x, z).add(P.roof, mkMat(x, g0 + h + 0.2, z, yaw, w * 1.28, pitch, d * 1.3), col(roof), 0.03, R.f);
    add(P.box, x, g0 + h + 0.1 + pitch, z, yaw, 0.45, 0.3, d * 1.34, JP.ridge); // the ridge tiles
    // a sliding front: dark lattice panels
    for (const v of [-w / 4, w / 4]) { const [px, pz] = P2(d / 2 + 0.04, v); add(P.box, px, g0 + 0.25, pz, yaw, w * 0.4, h * 0.5, 0.05, '#3e3a36'); }
    if (o.shop) {
      const [nx, nz] = P2(d / 2 + 0.6, 0); add(P.box, nx, g0 + h * 0.62, nz, yaw, w * 0.7, 0.9, 0.04, o.noren || R.pick(['#2f4a6f', '#6a2a2a', '#3a3a3a']));
      for (const v of [-w / 2 + 0.6, w / 2 - 0.6]) { const [lx, lz] = P2(d / 2 + 0.7, v); add(P.cyl8, lx, g0 + h * 0.62, lz, 0, 0.28, 0.6, 0.28, JP.red); }
    }
    c.addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, yaw, 'house'); for (const u of [-d / 4, d / 4]) for (const v of [-w / 4, w / 4]) c.occAdd(...P2(u, v), Math.max(w, d) / 4 + 0.6); // tight, so a street can run wall to wall
  };
  // a stone lantern (toro): base, post, the light box and a cap
  J.toro = (x, z, s = 1) => { const y = gy(x, z) - 0.1; add(P.box, x, y, z, 0.3, 0.9 * s, 0.3 * s, 0.9 * s, JP.stone2); add(P.cyl8, x, y + 0.3 * s, z, 0, 0.18 * s, 1.1 * s, 0.18 * s, JP.stone); add(P.box, x, y + 1.4 * s, z, 0.3, 0.6 * s, 0.55 * s, 0.6 * s, JP.stone); add(P.cone7c, x, y + 1.95 * s, z, 0.3, 0.75 * s, 0.4 * s, 0.75 * s, JP.stone2); add(P.box, x, y + 1.55 * s, z, 0.3, 0.3 * s, 0.25 * s, 0.62 * s, JP.lantern); c.addCircle(x, z, 0.4 * s, 'rock'); c.occAdd(x, z, 1 * s); };
  // a clump of bamboo: tall pale stalks leaning a little, a fringe of leaves near the top
  J.bamboo = (x, z, n = 9) => { for (let k = 0; k < n; k++) { const bx = x + R.range(-1.6, 1.6), bz = z + R.range(-1.6, 1.6), y = gy(bx, bz) - 0.2, h = R.range(7, 11), lean = R.range(-0.12, 0.12), dir = R.f() * TAU; add(P.cyl5, bx, y, bz, dir, 0.09, h, 0.09, R.pick(['#9ab35a', '#a8bf66', '#8aa64e']), 0.05, lean); add(P.ico, bx + Math.sin(dir) * Math.sin(lean) * h, y + h, bz + Math.cos(dir) * Math.sin(lean) * h, R.f() * 3, 0.9, 1.4, 0.9, R.pick(['#6f9450', '#7fa45a']), 0.08); } c.addCircle(x, z, 1.2, 'tree'); c.occAdd(x, z, 2.4); };
  // a vending machine, lit up, and a phone pole
  J.vending = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y, z, yaw, 1.0, 1.8, 0.75, R.pick(['#c8382c', '#2f6fb0', '#f1ede4'])); const [fx, fz] = at(x, z, yaw, 0.39, 0); add(P.box, fx, y + 0.7, fz, yaw, 0.8, 0.9, 0.04, '#f6f2d8'); T.solid(x, z, yaw, 1, 0.8); c.occAdd(x, z, 1.1); };
  J.pole = (x, z) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.13, 8.5, 0.13, '#8a857c'); add(P.box, x, y + 7.6, z, 0, 1.6, 0.12, 0.12, '#5a5650'); c.addCircle(x, z, 0.2, 'pole'); c.occAdd(x, z, 0.7); };
  // the orange convex mirror on a post at a blind corner, and a chevron board
  J.mirror = (x, z, yaw) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.07, 2.9, 0.07, '#e06a2a'); add(P.cyl8, x, y + 2.9, z, yaw, 0.48, 0.1, 0.48, '#e06a2a', 0, Math.PI / 2); const [mx, mz] = at(x, z, yaw, 0.06, 0); add(P.cyl8, mx, y + 2.9, mz, yaw, 0.4, 0.04, 0.4, '#d8e4ea', 0, Math.PI / 2); c.addCircle(x, z, 0.15, 'pole'); c.occAdd(x, z, 0.7); };
  J.chevron = (x, z, yaw, dir) => { const y = gy(x, z); for (const v of [-0.4, 0.4]) { const [px, pz] = at(x, z, yaw, 0, v); add(P.box, px, y - 0.2, pz, yaw, 0.06, 1.2, 0.06, '#5a5650'); } add(P.box, x, y + 0.9, z, yaw, 1.0, 0.5, 0.05, '#e3b23c'); for (const k of [-0.25, 0.05]) { const [cx2, cz2] = at(x, z, yaw, 0.03, k * dir); add(P.box, cx2, y + 0.95, cz2, yaw + dir * 0.6, 0.08, 0.38, 0.05, '#1f1f1f'); } c.occAdd(x, z, 0.8); };
  // a stepped rice paddy: a flat sheet of water in a grass bund, rows of seedlings
  // a rice paddy: an earth terrace up to level y, a flat sheet of water on it, rows of seedlings across it
  J.paddy = (x, z, yaw, w, d, y) => {
    const g = T.ground(x, z, yaw, w + 1, d + 1) - 0.4;
    add(P.box, x, g, z, yaw, w + 0.9, y - g, d + 0.9, R.pick(['#8a7d56', '#7f8f52']), 0.03); add(P.box, x, y, z, yaw, w, 0.06, d, JP.paddy, 0.02);
    for (let u = -d / 2 + 0.7; u < d / 2; u += 1.2) { const [rx, rz] = at(x, z, yaw, u, 0); add(P.box, rx, y + 0.04, rz, yaw, w * 0.94, 0.14, 0.18, '#8fbf5a', 0.05); }
    c.occAdd(x, z, Math.min(w, d) / 2);
  };
  // a five-storey pagoda: stacked storeys, each under a wide dark roof, a spire on top
  J.pagoda = (x, z, s = 1) => {
    let y = gy(x, z) - 0.2; add(P.box, x, y, z, 0.2, 7 * s, 1.0, 7 * s, JP.stone);
    y += 1;
    for (let k = 0; k < 5; k++) { const w = (5.4 - k * 0.6) * s; add(P.box, x, y, z, 0.2, w * 0.72, 2.6 * s, w * 0.72, JP.vermilion); getB(x, z).add(P.roof, mkMat(x, y + 2.6 * s, z, 0.2, w * 1.35, 0.9 * s, w * 1.35), col(JP.tile)); y += 3.3 * s; }
    add(P.cyl5, x, y, z, 0, 0.12 * s, 5 * s, 0.12 * s, '#b89a5a'); for (let k = 0; k < 6; k++) add(P.cyl8, x, y + 1 + k * 0.55 * s, z, 0, 0.35 * s, 0.12, 0.35 * s, '#b89a5a');
    c.addCircle(x, z, 3.5 * s, 'house'); c.occAdd(x, z, 6 * s);
  };
  // a shrine hall: raised on a stone plinth, vermilion posts, an enormous roof
  J.hall = (x, z, yaw, w, d) => {
    const g0 = T.ground(x, z, yaw, w + 4, d + 4) - 0.2, P2 = (u, v) => at(x, z, yaw, u, v);
    add(P.box, x, g0, z, yaw, w + 3, 1.2, d + 3, JP.stone); add(P.box, x, g0 + 1.2, z, yaw, w, 4.2, d, '#efe3cf', 0.02);
    for (const v of [-w / 2, -w / 4, 0, w / 4, w / 2]) for (const u of [-d / 2, d / 2]) { const [px, pz] = P2(u, v); add(P.cyl8, px, g0 + 1.2, pz, 0, 0.32, 4.4, 0.32, JP.vermilion); }
    getB(x, z).add(P.roof, mkMat(x, g0 + 5.5, z, yaw, w * 1.5, 4.2, d * 1.6), col(JP.tile), 0.02, R.f);
    T.solid(x, z, yaw, w + 3, d + 3); c.occAdd(x, z, Math.hypot(w, d) / 2 + 4);
  };
  // a swan pedal boat
  J.swan = (x, z, yaw) => { const y = c.st.water.y; add(P.box, x, y - 0.3, z, yaw, 1.6, 0.8, 2.4, '#f6f4ee'); const [nx, nz] = at(x, z, yaw, 1.0, 0); add(P.cyl5, nx, y + 0.2, nz, yaw, 0.18, 1.4, 0.18, '#f6f4ee', 0, 0.3); add(P.box, nx + Math.sin(yaw) * 0.45, y + 1.5, nz + Math.cos(yaw) * 0.45, yaw, 0.3, 0.3, 0.5, '#f6f4ee'); add(P.box, nx + Math.sin(yaw) * 0.75, y + 1.5, nz + Math.cos(yaw) * 0.75, yaw, 0.12, 0.12, 0.2, '#e3a23c'); c.occAdd(x, z, 2); };
  return J;
}

// fill whatever is still empty within `reach` metres of the road, on an even grid: unlike flFill (steps along the road)
// it doesn't thin out on the outside of a hairpin. pick(x, z, wet, d, i) does the placing
function jpFill(c, T, reach, step, pick) {
  const { st, R, half } = c, X = st.X, Z = st.Z; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < st.N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const C = 24, far = (cx, cz) => { const i = st.nearestIdx(cx, cz, 2); return i < 0 || Math.hypot(X[i] - cx, Z[i] - cz) > reach + C * 0.75; };
  for (let cx = x0 - reach; cx < x1 + reach; cx += C) for (let cz = z0 - reach; cz < z1 + reach; cz += C) {
    if (far(cx + C / 2, cz + C / 2)) continue; // a whole cell far from the road
    for (let gx = cx; gx < cx + C; gx += step) for (let gz = cz; gz < cz + C; gz += step) {
    const x = gx + R.range(-0.45, 0.45) * step, z = gz + R.range(-0.45, 0.45) * step, i = st.nearestIdx(x, z, 2); if (i < 0) continue;
    const d = Math.hypot(X[i] - x, Z[i] - z); if (d > reach || !c.roadOK(x, z, 2.4) || !c.occFree(x, z, 0.9)) continue;
    pick(x, z, T.wet(x, z), d, i);
    }
  }
}
LANDMARKS.sakura = (c) => {
  const { st, R, N, H, half, gy } = c, T = flTools(c), J = jpTools(c, T), Y = st.Y, W = c.W;
  const sI = (s) => clamp(Math.round(s / DS), 0, N - 1), sec = (s) => s < SK.town[1] ? 'town' : s < SK.terraces[1] ? 'terraces' : s < SK.hairpins[1] ? 'hairpins' : s < SK.ridge[1] ? 'ridge' : s < SK.lake[1] ? 'lake' : s < SK.shore[1] ? 'shore' : 'tunnel';
  const up = (i) => { const [ax, az] = st.posAt(i, 1, half + 14), [bx, bz] = st.posAt(i, -1, half + 14); return gy(ax, az) >= gy(bx, bz) ? 1 : -1; }; // which side the hill rises

  /* ---- the hot-spring town: a gate, then a street of shops and inns wall to wall on both sides, a second row behind,
     paper lanterns strung across on wires, vending machines and phone poles at the kerb, people outside ---- */
  { const k = st.startIdx + 18; J.torii(...st.posAt(k, 1, 0), H[k], 2 * half + 3.4, 6.2, { y: Y[k] - 0.2 }); }
  const fits = (x, z, yaw, w, d) => [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]].every(([u, v]) => { const [px, pz] = T.at(x, z, yaw, u * d / 2, v * w / 2); return c.roadOK(px, pz, 1.8) && c.occFree(px, pz, 0.6); });
  const shopTxt = ['温泉', '旅館', '茶屋', 'SAKURA', '酒', '土産', 'ONSEN', '蕎麦', '宿', '湯'];
  let sn = 0;
  for (const side of [1, -1]) for (const row of [0, 1]) for (let m = SK.town[0] - 10; m < SK.town[1];) {
    const w = R.range(6.5, 9), d = R.range(6.5, 8), i = (m + w / 2) / DS, lat = row ? half + 13 + d / 2 : half + 3.4 + d / 2;
    const [x, z] = st.posAt(i, side, lat), yaw = T.face(i, side) + (row ? R.range(-0.06, 0.06) : 0);
    m += w + (row ? R.range(0.8, 3) : R.range(0.3, 0.9));
    if (R.chance(row ? 0.15 : 0.06) || !fits(x, z, yaw, w, d)) { m += row ? 0 : 2; continue; }
    const shop = !row && R.chance(0.65); J.house(x, z, yaw, w, d, R.range(3.2, 4.4) + row * 0.6, { shop });
    if (shop && R.chance(0.45)) { const [sx, sz] = st.posAt(i, side, half + 2.7); T.sign(sx, sz, yaw, 0.9, 2.2, shopTxt[sn++ % shopTxt.length], { bg: R.pick(['#2f4a6f', '#6a2a2a', '#f1ede4', '#2a2624']), fg: R.pick(['#f6f2e8', '#e3b23c']), lift: 0.3, weight: 600, post: JP.wood2 }); }
  }
  for (let i = st.startIdx - 4; i < sI(SK.town[1]); i += 6) for (const side of [1, -1]) { const [x, z] = st.posAt(i + R.range(-1, 1), side, half + 1.9); if (!c.occFree(x, z, 0.5)) continue; R.chance(0.3) ? J.vending(x, z, T.face(i, side)) : R.chance(0.5) ? J.pole(x, z) : J.toro(x, z, 0.7); }
  // paper lanterns strung across the street on a wire between two posts
  for (let i = st.startIdx + 8; i < sI(SK.town[1]) - 6; i += 8) {
    const y0 = Y[i] + 5.1; for (const sv of [1, -1]) { const [x, z] = st.posAt(i, sv, half + 1.3); T.add(P.cyl5, x, gy(x, z) - 0.2, z, 0, 0.1, y0 - gy(x, z) + 0.5, 0.1, JP.wood2); c.addCircle(x, z, 0.15, 'pole'); }
    { const [x, z] = st.posAt(i, 1, 0); T.add(P.box, x, y0 + 0.2, z, H[i], 2 * half + 2.6, 0.04, 0.04, '#2a2624'); }
    for (let v = -half; v <= half + 0.01; v += 1.3) { const [x, z] = st.posAt(i, 1, v); T.add(P.cyl8, x, y0 - 0.45 - Math.cos(v / half * 1.3) * 0.25, z, 0, 0.24, 0.5, 0.24, Math.round(v / 1.3) % 2 ? JP.red : JP.lantern); }
  }
  for (let i = st.startIdx + 10; i < sI(SK.town[1]); i += 14) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 1.8, half + 3, R.int(3, 6), 6);

  /* ---- the rice terraces: paddies on both sides, each row a step higher than the one nearer the road; farmhouses ---- */
  for (let i = sI(SK.terraces[0]) + 6; i < sI(SK.terraces[1]); i += 30) { const u = up(i), [x, z] = st.posAt(i, u, half + 17); if (c.occFree(x, z, 5)) J.house(x, z, T.face(i, u), 10, 8, 3.2, { wall: '#8a6a4e', roof: '#6b5644', pitch: 3.2 }); }
  for (let i = sI(SK.terraces[0]); i < sI(SK.terraces[1]); i += 5) for (const side of [1, -1]) for (let k = 0; k < 4; k++) {
    const [x, z] = st.posAt(i, side, half + 7 + k * 9.6), yaw = H[i];
    if (!c.occFree(x, z, 3.5) || !c.roadOK(x, z, 5)) continue;
    J.paddy(x, z, yaw, 8.7, 9.2, Math.max(gy(x, z), Y[i]) + 0.2 + k * 0.5);
    if (k === 0 && R.chance(0.15)) { const [bx, bz] = st.posAt(i, side, half + 7); T.bird(bx, Math.max(gy(bx, bz), Y[i]) + 0.25, bz, R.f() * TAU, '#f6f4ee', 1.2); }
  }
  for (let i = sI(SK.terraces[0]) + 6; i < sI(SK.terraces[1]); i += 24) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 1.8, half + 2.6, R.int(3, 6), 8);

  /* ---- the hairpins: stone retaining walls on the hill side, curve mirrors and chevrons on every hairpin ---- */
  for (let i = sI(SK.hairpins[0]); i < sI(SK.hairpins[1]); i++) {
    const u = up(i), [x, z] = st.posAt(i + 0.5, u, half + 1.6), g = gy(x, z);
    if (g - Y[i] > 0.6) { T.add(P.box, x, Y[i] - 0.3, z, H[i], 1.2, g - Y[i] + 0.4, DS * 1.05, i % 2 ? JP.stone : JP.stone2, 0.04); T.solid(x, z, H[i], 1.2, DS * 1.05, 'wall'); }
  }
  for (const n of st.notes) {
    if (n.kind !== 'corner' || n.apex * DS < SK.town[0] || n.apex * DS > SK.lake[0]) continue;
    if (n.sev > 3 && !n.hairpin) continue;
    const out = n.dir === 'L' ? -1 : 1, [mx, mz] = st.posAt(n.apex, out, half + 2.2); if (c.occFree(mx, mz, 0.6)) J.mirror(mx, mz, T.face(n.apex, out));
    for (let k = -3; k <= 3; k += 2) { const [cx, cz] = st.posAt(n.apex + k * 2, out, half + 1.6); if (c.occFree(cx, cz, 0.6)) J.chevron(cx, cz, T.face(n.apex + k * 2, out), n.dir === 'L' ? 1 : -1); }
    if (n.sev <= 2) c.crowd(n.apex, -out, half + 3, half + 8, R.int(6, 11), 10);
  }
  for (let i = sI(SK.hairpins[0]); i < sI(SK.hairpins[1]); i += 7) for (const side of [1, -1]) { const [x, z] = st.posAt(i + R.range(-2, 2), side, half + R.range(4, 9)); if (c.occFree(x, z, 2.4) && c.roadOK(x, z, 2)) J.bamboo(x, z, R.int(6, 11)); }

  /* ---- the ridge: a viewpoint car park, a tour bus, vending machines and a crowd ---- */
  { const k = sI(SK.ridge[0] + 70), side = -up(k);
    for (let q = 0; q < 6; q++) { const [x, z] = st.posAt(k + q * 3, side, half + 7); T.add(P.box, x, gy(x, z) + 0.02, z, H[k], 9, 0.06, DS * 3.1, '#5f5f60', 0.02); if (q % 2 === 0) T.car(...st.posAt(k + q * 3, side, half + 6), H[k] + Math.PI / 2); }
    const [bx, bz] = st.posAt(k + 22, side, half + 8); T.add(P.box, bx, gy(bx, bz) + 0.3, bz, H[k], 2.5, 3, 11, '#e8e2d4'); T.add(P.box, bx, gy(bx, bz) + 1.6, bz, H[k], 2.55, 1.0, 10.6, '#4a7fae'); T.solid(bx, bz, H[k], 2.6, 11);
    for (const q of [0, 1, 2]) J.vending(...st.posAt(k + 8 + q * 0.6, side, half + 13), T.face(k, side));
    c.crowd(k + 10, side, half + 3, half + 6, 10, 18); }

  /* ---- the causeway: dressed stone walls from the lake bed up to the road wherever water touches it ---- */
  for (let i = sI(SK.ridge[1]) - 20; i < sI(SK.shore[1]); i++) {
    if (st.gaps.some(g => i >= g.a - 1 && i < g.b)) continue;
    for (const side of [1, -1]) { const [wx, wz] = st.posAt(i, side, half + 4); if (!T.wet(wx, wz)) continue; const [x, z] = st.posAt(i + 0.5, side, half + 0.7), y0 = T.wy - 3.6; T.add(P.box, x, y0, z, H[i], 1.5, Y[i] - 0.08 - y0, DS * 1.08, i % 3 ? JP.stone : JP.stone2, 0.04); }
  }
  /* ---- the lake shore: a teahouse on stilts, a jetty, swan boats, stone lanterns along the water ---- */
  for (let i = sI(SK.lake[0]); i < sI(SK.shore[1]); i += 4) for (const side of [1, -1]) {
    const [x, z] = st.posAt(i, side, half + R.range(3, 5)); if (T.dry(x, z, 0.3) && c.occFree(x, z, 1.2) && i % 8 === 0) J.toro(x, z, 0.9);
  }
  // out on the water (the lake lies on the left after the jump): a teahouse on stilts, jetties off the causeway with
  // rowboats tied up, swan pedal boats, rocks, and an island with a pine and a little red shrine
  { const wy = T.wy, L = 1;
    const k = sI(SK.jump + 150), yaw = T.face(k, L), [x, z] = st.posAt(k, L, half + 15);
    if (T.wet(x, z)) {
      J.house(x, z, yaw, 10, 8, 3, { wall: '#8a6a4e', roof: JP.tile, base: wy + 1.3, shop: true, noren: '#6a2a2a' });
      for (const u of [-4, 0, 4]) for (const v of [-4.5, 4.5]) { const [px, pz] = T.at(x, z, yaw, u, v); T.add(P.cyl5, px, wy - 3, pz, 0, 0.2, 4.4, 0.2, JP.wood2); }
      const [bx, bz] = st.posAt(k, L, half + 6.8); T.dock(bx, bz, yaw, 8.4, 2.2, wy + 1.3); // its walkway from the causeway
    }
    for (const q of [-40, 52]) {
      const kk = sI(SK.jump + 150 + q), yw = T.face(kk, L), [jx, jz] = st.posAt(kk, L, half + 1.6 + 7); if (!T.wet(jx, jz)) continue;
      T.dock(jx, jz, yw, 14, 2, wy + 0.6);
      for (const sv of [-1, 1]) { const [bx, bz] = T.at(jx, jz, yw, R.range(-4, 3), sv * 2.4); T.boat(bx, wy, bz, yw + R.range(-0.15, 0.15), 4.2, R.pick(['#e8e2d4', '#2f6fb0', '#c8382c'])); }
    }
    for (let q = 0; q < 7; q++) { const kk = sI(SK.jump + 60 + q * 30), [sx, sz] = st.posAt(kk, L, half + R.range(18, 36)); if (T.wet(sx, sz) && c.occFree(sx, sz, 2)) J.swan(sx, sz, R.f() * TAU); }
    for (let q = 0; q < 14; q++) { const kk = sI(SK.jump + 40 + q * 14), [rx, rz] = st.posAt(kk, L, half + R.range(8, 40)); if (!T.wet(rx, rz) || !c.occFree(rx, rz, 2)) continue; T.add(P.dodec, rx, wy - 1.2, rz, R.f() * 3, R.range(1, 2.2), R.range(1.4, 2.2), R.range(1, 2.2), R.pick([JP.stone, JP.stone2, '#7f8a6a']), 0.06); c.occAdd(rx, rz, 2.2); }
    // the island
    const ki = sI(SK.jump + 95), [ix, iz] = st.posAt(ki, L, half + 30);
    if (T.wet(ix, iz)) {
      T.add(P.dodec, ix, wy - 2.6, iz, 0.4, 7, 3.2, 6, '#7f8a6a', 0.04); T.add(P.dodec, ix + 1, wy - 2, iz - 1, 1.1, 5, 3.3, 5.5, '#93ad62', 0.04);
      c.addTree(ix - 1.5, iz + 1.2, 1.1, 'cedar'); c.addTree(ix + 2.2, iz - 1, 1.0, 'sakura');
      const [hx, hz] = [ix + 1.5, iz + 2.2]; T.add(P.box, hx, wy + 1.1, hz, 0.4, 1.6, 1.4, 1.6, JP.vermilion); T.add(P.cone7c, hx, wy + 2.5, hz, 0.4, 1.5, 0.9, 1.5, JP.tile);
      J.torii(ix - 4.5, iz + 4, 0.4 + Math.PI / 4, 2.4, 2.6, { y: wy - 0.2 });
      c.occAdd(ix, iz, 7);
    }
  }
  for (let i = sI(SK.lake[0]); i < sI(SK.shore[1]); i += 25) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 3, half + 7, R.int(4, 8), 10);

  /* ---- the shrine at the finish: the hall, a five-storey pagoda, lanterns, the crowd ---- */
  { const k = st.finishIdx; J.hall(...st.posAt(k + 18, 1, half + 18), T.face(k, 1), 18, 12); J.pagoda(...st.posAt(k - 10, -1, half + 16), 1.1);
    for (let q = -24; q < 30; q += 3) for (const sv of [1, -1]) { const [x, z] = st.posAt(k + q, sv, half + 3); if (c.occFree(x, z, 0.7)) J.toro(x, z, 0.8); }
    c.crowd(k + 4, 1, half + 4, half + 10, 14, 16); c.crowd(k + 4, -1, half + 4, half + 10, 12, 16); }

  /* ---- the run-off outside the double left after the jump (SK.runoff, kept clear by toriiJump.reserve): a meadow of
     tufts and low azaleas, nothing a car can hit ---- */
  { const [s0, s1, d] = SK.runoff; for (let s = s0; s < s1; s += 3) for (let k = 0; k < 3; k++) {
    const [x, z] = st.posAt(s / DS + R.range(-1, 1), -1, R.range(half + 2.5, d)); if (T.wet(x, z)) continue;
    if (R.chance(0.75)) T.sawgrass(x, z, R.range(0.8, 1.1)); else T.add(P.ico, x, gy(x, z) + 0.2, z, R.f() * 3, R.range(0.7, 1.1), R.range(0.3, 0.5), R.range(0.7, 1.1), R.pick(['#e88aa8', '#f2a6be', '#7fa45a']), 0.08);
  } }

  /* ---- and then every gap: cherry trees, cedars, bamboo, azaleas, moss and stones ---- */
  jpFill(c, T, 46, 3.0, (x, z, w, d, i) => {
    const s = i * DS, th = sec(s), r = R.f();
    if (w) { if (r < 0.2) T.lily(x, z); else c.occAdd(x, z, 1.2); return; }
    if (th === 'terraces') { if (r < 0.4) T.sawgrass(x, z, 0.9); else if (r < 0.55) c.addTree(x, z, R.range(0.8, 1.1), 'sakura'); return; } // trees only where a paddy left room
    if (r < 0.32) c.addTree(x, z, R.range(0.9, 1.3), 'sakura');
    else if (r < 0.5) c.addTree(x, z, R.range(0.9, 1.4), th === 'town' ? 'sakura' : 'cedar');
    else if (r < 0.58 && th !== 'town') J.bamboo(x, z, R.int(5, 9));
    else if (r < 0.74) { T.add(P.ico, x, gy(x, z) + 0.4, z, R.f() * 3, R.range(0.8, 1.3), R.range(0.6, 0.9), R.range(0.8, 1.3), R.pick(['#e88aa8', '#f2a6be', '#6f9450', '#7fa45a']), 0.08); c.occAdd(x, z, 1.3); }
    else if (r < 0.82) { T.add(P.dodec, x, gy(x, z), z, R.f() * 3, R.range(0.6, 1.2), R.range(0.4, 0.8), R.range(0.6, 1.2), R.pick([JP.stone, JP.stone2, '#7f8a6a']), 0.06); c.occAdd(x, z, 1.2); }
    else T.sawgrass(x, z, R.range(0.7, 1));
  });
};

/* ---------- the jump over the lake: a floating torii in the water between the lip and the far shore ---------- */
SETPIECES.toriiJump = (c) => {
  const { st, half } = c, T = flTools(c), J = jpTools(c, T), g = st.gaps[0]; if (!g) return;
  const m = (g.a + g.b) / 2, mi = Math.round(m), h = st.H[mi], [x, z] = st.posAt(m, 1, 0), wy = st.water.y;
  // the torii stands across the line of flight, its pillars in the water just outside the road's width
  // its top stays a metre or two under the flight of a car that clears the gap
  J.torii(x, z, h, 2 * half + 5, 6.4, { y: wy - 1.2 });
  for (const s of [-1, 1]) { const [px, pz] = T.at(x, z, h, 0, s * (half + 2.5)); T.add(P.box, px, wy - 1.4, pz, h, 1.8, 1.0, 1.8, JP.stone2); }
  // the two ends of the causeway, finished in stone, with warning boards on the run-up
  for (const k of [g.a, g.b]) for (const sv of [1, -1]) { const [bx, bz] = st.posAt(k, sv, half + 1.3); T.add(P.box, bx, wy - 3, bz, h, 1.2, st.Y[k] + 0.6 - (wy - 3), 1.2, JP.stone2); c.addCircle(bx, bz, 0.6, 'wall'); }
  for (const d of [80, 45]) for (const sv of [1, -1]) { const [x2, z2] = st.posAt(g.a - d / DS, sv, half + 2.2); T.sign(x2, z2, st.H[Math.round(g.a - d / DS)], 2.2, 1.0, d === 45 ? 'JUMP' : '橋なし · NO BRIDGE', { bg: '#e3b23c', lift: 1.0 }); }
  c.crowd(g.b + 8, 1, half + 3, half + 7, 9, 12); c.crowd(g.b + 8, -1, half + 3, half + 7, 9, 12);
};
SETPIECES.toriiJump.reserve = (c) => {
  const g = c.st.gaps[0]; if (!g) return; for (let k = g.a - 6; k <= g.b + 6; k += 2) for (const s of [1, -1]) { const [x, z] = c.st.posAt(k, s, c.half + 3); c.occAdd(x, z, 3.4); }
  // the run-off: a car that lands fast and slightly askew, or runs wide in the double left, slides onto open ground
  // instead of into the trees that stood 3 m off the edge
  const [s0, s1, d] = SK.runoff; for (let s = s0; s <= s1; s += 3) for (let l = c.half + 2; l <= d; l += 3) { const [x, z] = c.st.posAt(s / DS, -1, l); c.occAdd(x, z, 2.2); }
};

/* ---------- the torii tunnel: gates every few metres over the last stretch to the shrine ---------- */
SETPIECES.toriiTunnel = (c) => {
  const { st, half, W } = c, T = flTools(c), J = jpTools(c, T), Y = st.Y, beams = new Batch(), s1 = Math.min(SK.tunnel[1], st.finishIdx * DS - 6);
  for (let s = SK.tunnel[0]; s < s1; s += SK.toriiStep) {
    const i = s / DS, k = Math.round(i), [x, z] = st.posAt(i, 1, 0); J.torii(x, z, st.H[k], 2 * half + 1.6, 4.6, { y: Y[k] - 0.15, beams });
  }
  // the beams fade while the car is under them (sakuraStep), like the rock gallery's roof
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }), m = new THREE.Mesh(beams.geometry(), mat);
  m.castShadow = true; m.receiveShadow = true; W.group.add(m); W.skTunnel = { mat, s0: SK.tunnel[0], s1 };
};
SETPIECES.toriiTunnel.reserve = (c) => { for (let s = SK.tunnel[0] - 4; s < SK.tunnel[1] + 4; s += 4) for (const sd of [1, -1]) { const [x, z] = c.st.posAt(s / DS, sd, c.half + 1.6); c.occAdd(x, z, 1.4); } };

/* ---------- runtime: cherry petals drifting down round the car ---------- */
const _skPink = new THREE.Color('#f6c2d2'), _skPink2 = new THREE.Color('#fbe0e8');
function sakuraStep(dt) {
  const st = G.st; if (!st || st.def == null || st.def.id !== 'sakura-pass' || G.state === 'title' || G.state === 'paused') return;
  const tn = G.W && G.W.skTunnel, p = G.car && G.car.prog;
  if (tn) { const inside = p && p.s > tn.s0 - 10 && p.s < tn.s1 + 3, o = tn.mat.opacity + ((inside ? 0.35 : 1) - tn.mat.opacity) * Math.min(1, dt * 5); tn.mat.opacity = o; tn.mat.depthWrite = o > 0.98; }
  const c = G.camT, n = dt * 22; if (!c) return;
  for (let k = 0; k < n || Math.random() < n - k; k++) {
    const x = c.x + (Math.random() - 0.5) * 70, z = c.z + (Math.random() - 0.5) * 70, y = st.heightAt(x, z) + 6 + Math.random() * 6;
    emitDust(x, y, z, 0.8 + Math.random() * 1.2, -0.7 - Math.random() * 0.5, 0.4 + Math.random(), 0.22, 0.26, 6, 0.9, Math.random() < 0.5 ? _skPink : _skPink2);
  }
}

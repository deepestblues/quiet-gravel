/* ============================================================
   Landmarks for the drawn maps: the race circuit's furniture.
   Called from buildWorld with its placement helpers. Everything is merged into the chunk batches
   (one draw call per 72 m chunk), so a building is only a handful of boxes.
   ============================================================ */
const LANDMARKS = {};
function lmTools(c) {
  const box = (x, y, z, ry, sx, sy, sz, color, vary) => c.getB(x, z).add(P.box, mkMat(x, y, z, ry, sx, sy, sz), col(color), vary || 0, c.R.f);
  const solid = (x, z, ry, sx, sz, kind) => { c.addBox(x, z, sx / 2, sz / 2, ry, kind || 'house'); c.occAdd(x, z, Math.hypot(sx, sz) / 2); };
  // a building: body, a slightly inset roof slab or a pitched roof, window bands; collider and scenery exclusion
  const building = (x, z, ry, w, d, h, wall, roof, o = {}) => {
    const y = Math.min(c.gy(x, z), c.gy(x + w / 2, z), c.gy(x - w / 2, z)) - 0.4;
    box(x, y, z, ry, w, h + 0.4, d, wall, 0.03);
    const cs = Math.cos(ry), sn = Math.sin(ry);
    if (o.pitched) c.getB(x, z).add(P.roof, mkMat(x, y + h + 0.4, z, ry, w * 1.02, o.pitch || h * 0.35, d * 1.04), col(roof));
    else box(x, y + h + 0.4, z, ry, w * 0.96, 1.2, d * 0.96, roof);
    if (o.windows !== false) for (let f = 1; f * 3.4 < h - 1; f++) { // window bands: dark strips just proud of each long face
      for (const s of [1, -1]) {
        const ox = -sn * s * (d / 2 + 0.05), oz = -cs * s * (d / 2 + 0.05);
        box(x + ox, y + f * 3.4 + 0.4, z + oz, ry, w * 0.9, 1.15, 0.1, o.win || '#4a5560');
      }
    }
    solid(x, z, ry, w, d);
  };
  return { box, solid, building };
}

/* ---------- the race circuit ---------- */
LANDMARKS.circuit = (c) => {
  const { st, R, N, H, half, gy, crowd } = c, { box, solid, building } = lmTools(c);
  const Y = st.Y, wrap = (i) => ((i % (N - 1)) + (N - 1)) % (N - 1);
  // The paint on the tarmac (edge lines, grid boxes) is flat quads that lie on the road ribbon itself: each corner at
  // the ribbon's own height there (c_world: Y + 0.03, crowned 2 cm to the middle) plus a few millimetres, in one mesh
  // whose polygon offset beats the road's (MAT.road pulls itself 1/2 towards the camera). They used to be level boxes
  // per 2 m sample at the sample's start height: on the climb (up to 3 %) the far half of every box sank under the
  // road, so the lines read as dashes, and the tilt-shift blur ahead of the car wiped short dashes out altogether.
  const paint = [], PAINT_UP = 0.012;
  const roadTop = (i, lat) => { const i0 = Math.floor(i), t = i - i0; return lerp(Y[i0], Y[Math.min(N - 1, i0 + 1)], t) + 0.03 + 0.02 * (1 - Math.min(1, Math.abs(lat) / half)) + PAINT_UP; };
  const quad = (i0, i1, l0, l1) => { // from sample i0 to i1 along the road (i0 < i1), between l0 and l1 across it (posAt's side 1)
    if (l0 > l1) [l0, l1] = [l1, l0];
    const v = [[i0, l0], [i1, l0], [i1, l1], [i0, l1]].map(([i, l]) => { const [x, z] = st.posAt(i, 1, l); return [x, roadTop(i, l), z]; });
    for (const k of [0, 1, 2, 0, 2, 3]) paint.push(...v[k]); // wound to face up
  };
  // white edge lines along the whole lap, unbroken
  for (let i = 0; i < N - 1; i++) for (const side of [1, -1]) quad(i, i + 1, side * (half - 0.41), side * (half - 0.19));
  // the grid: a box for each place of an online race's start (g7_multi gridPlace: two abreast 8 m apart, slot 0 on side
  // +1, the car's middle on startIdx - 3 - row * 4), as many as a room holds (MP_ROOM_MAX). A bar across in front of the nose and
  // a short leg back from each end
  { const lat = Math.min(half * 0.5, 2.3), w = 1.35, bar = 0.3 / DS, leg = 1.8 / DS, nose = 3.3 / DS; // the bar clear of the longest nose
    for (let slot = 0; slot < (typeof MP_ROOM_MAX === 'number' ? MP_ROOM_MAX : 12); slot++) {
      const row = slot >> 1, c0 = (slot % 2 ? -1 : 1) * lat, f = st.startIdx - 3 - row * 4 + nose;
      quad(f - bar, f, c0 - w, c0 + w);
      for (const e of [-1, 1]) quad(f - leg, f - bar, c0 + e * w - 0.075, c0 + e * w + 0.075);
    }
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(paint, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#efebe2', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    m.receiveShadow = true; c.W.group.add(m); }
  // kerbs: red and white blocks on both edges of every real corner, a little past entry and exit; each block pitched
  // along the road and set at its middle's height, so on a slope neither end sinks into the ribbon
  for (const n of st.notes) {
    if (n.kind !== 'corner' || n.sev > 5) continue;
    for (let i = n.i0 - 3; i <= n.i1 + 3; i++) {
      const k = wrap(i), ym = (Y[k] + Y[k + 1]) / 2, rx = -Math.atan2(Y[k + 1] - Y[k], DS);
      for (const side of [1, -1]) { const [x, z] = st.posAt(k + 0.5, side, half + 0.55); c.getB(x, z).add(P.box, mkMat(x, ym + 0.01 + (i & 1) * 0.002, z, H[k], 1.15, 0.08, DS * 1.02, rx), col((i & 1) ? '#c8382c' : '#f1ece2')); } // every other block 2 mm up: neighbours overlap by 2 % and red and white no longer share a plane at the joint
    }
    // gravel trap on the outside of the slower corners
    if (n.sev <= 3) {
      const out = n.dir === 'L' ? -1 : 1;
      for (let i = n.apex - 6; i <= n.i1 + 14; i += 2) {
        const k = wrap(i), [x, z] = st.posAt(k, out, half + 10), j = st.nearestIdx(x, z, 3);
        if (j >= 0 && Math.min(Math.abs(j - k), N - 1 - Math.abs(j - k)) > 30) continue; // another stretch of track is nearer
        box(x, gy(x, z) - 0.02, z, H[k], 14, 0.08, DS * 2.1, '#d3c39d', 0.02);
      }
    }
  }
  // barriers: a low wall at the edge of the run-off, never where another part of the track runs close by
  for (let i = 0; i < N - 1; i += 3) {
    for (const side of [1, -1]) {
      const [x, z] = st.posAt(i, side, half + 22);
      const j = st.nearestIdx(x, z, 3), far = j < 0 || Math.min(Math.abs(j - i), N - 1 - Math.abs(j - i)) < 25;
      if (!far || st.roadDist(x, z) < half + 18) continue;
      const y = gy(x, z) - 0.1;
      box(x, y, z, H[i], 0.4, 0.95, DS * 3.05, (i / 3) % 2 ? '#e9e6dd' : '#c8382c');
      solid(x, z, H[i], 0.4, DS * 3);
    }
  }
  // main straight: grandstand on the left, pit building and pit wall on the right (the grid boxes are painted above)
  const s0 = st.startIdx;
  for (let i = s0 - 70; i <= s0 + 60; i += 10) {
    const k = wrap(i), [x, z] = st.posAt(k, 1, half + 17), y = gy(x, z) - 0.2, h = H[k];
    for (let t = 0; t < 6; t++) {
      const [sx, sz] = st.posAt(k, 1, half + 13 + t * 1.6);
      box(sx, y, sz, h, 1.6, 0.8 + t * 0.8, DS * 10.2, '#cfcabd');
      // a painted crowd on the steps: a row of bright heads
      for (let q = -4; q < 5; q++) if (c.R.chance(0.85)) { const [hx, hz] = st.posAt(k + q, 1, half + 13 + t * 1.6); box(hx, y + 0.8 + t * 0.8, hz, h, 0.5, 0.55, 0.5, c.R.pick(c.B.spect)); }
    }
    const [rx, rz] = st.posAt(k, 1, half + 17.5); box(rx, y + 7.8, rz, h, 11, 0.25, DS * 10.4, '#5d6266');
    for (const d of [half + 12.5, half + 22.5]) { const [px, pz] = st.posAt(k, 1, d); box(px, y, pz, h, 0.25, 7.8, 0.25, '#5d6266'); }
    solid(x, z, h, 12, DS * 10);
    crowd(k, 1, half + 8.5, half + 11.5, 6, 10);
  }
  for (let i = s0 - 60; i <= s0 + 50; i += 14) {
    const k = wrap(i), [x, z] = st.posAt(k, -1, half + 24), h = H[k];
    building(x, z, h, DS * 13.5, 14, 6.5, '#efede6', '#5d6266', { win: '#3f5a6b' });
  }
  for (let i = s0 - 66; i <= s0 + 56; i += 2) { const k = wrap(i), [x, z] = st.posAt(k, -1, half + 7); box(x, gy(x, z) - 0.1, z, H[k], 0.5, 1.2, DS * 2.06, '#d9d4c8'); if (i % 6 === 0) solid(x, z, H[k], 0.5, DS * 3); }
  // trees well outside the run-off
  for (let n = 0; n < N * 0.5; n++) {
    const i = c.R.range(0, N - 1), side = c.R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + c.R.range(36, 90));
    if (st.roadDist(x, z) > half + 32 && c.occFree(x, z, 2)) c.addTree(x, z, c.R.range(0.9, 1.4), 'decid');
  }
  // spectators at the hairpin and the chicane
  for (const n of st.notes) if (n.kind === 'corner' && n.sev <= 2) crowd(n.apex, n.dir === 'L' ? -1 : 1, half + 26, half + 30, 12, 24);
};

/* ============================================================
   Set pieces: one signature moment per stage, built on the finished road (they never move it).
   SETPIECES[name](ctx) builds; SETPIECES[name].reserve(ctx), if present, runs before the scenery so no tree or
   house grows where the set piece goes. Runtime behaviour lives in g4_extras (setpieceStep).
   ============================================================ */
const SETPIECES = {};

/* ---------- Col du Ciel: a rock gallery with window arches onto the valley ---------- */
const tunnelSide = (st, i) => { const h = st.H[i], v = Math.cos(h) * st.downX - Math.sin(h) * st.downZ; return v >= 0 ? 1 : -1; }; // +1: the valley is on the left
SETPIECES.tunnel = (c) => {
  const { st, half, gy } = c, T = st.tunnel; if (!T) return;
  const { box, solid } = lmTools(c), Y = st.Y, H = st.H;
  const ROCK = '#8e8f8a', ROCK2 = '#7c7e7a', STONE = '#b3aa98', ARCH = '#c2b8a4', HIN = 6.4;
  const roof = new Batch();
  const rb = (x, y, z, ry, sx, sy, sz, color, vary) => roof.add(P.box, mkMat(x, y, z, ry, sx, sy, sz), col(color), vary || 0, c.R.f);
  for (let i = T.a; i < T.b; i += 2) {
    const sv = tunnelSide(st, i), h = H[i], y = Y[i];
    // mountain side: a rough rock wall, taller than the roof so the hill seems to swallow the road
    const [mx, mz] = st.posAt(i + 1, -sv, half + 1.4);
    box(mx, Math.min(y, gy(mx, mz)) - 0.5, mz, h, 2.2, HIN + 3.5 + (i % 6 === 0 ? 1.2 : 0), DS * 2.15, i % 4 ? ROCK : ROCK2, 0.04); solid(mx, mz, h, 2.2, DS * 2.1, 'rock');
    // valley side: a pillar every 8 m, a low parapet between, and a lintel with chamfered corners making each window an arch
    const [vx, vz] = st.posAt(i + 1, sv, half + 1.1);
    if (i % 4 === 0) { box(vx, y - 1.5, vz, h, 1.5, HIN + 1.5, 1.7, STONE); solid(vx, vz, h, 1.5, 1.7, 'wall'); }
    else {
      box(vx, y - 1.5, vz, h, 0.9, 2.5, DS * 2.1, STONE); solid(vx, vz, h, 0.9, DS * 2.1, 'wall');
      box(vx, y + 4.6, vz, h, 1.1, HIN - 4.6, DS * 2.1, ARCH);
      for (const s of [-1, 1]) { const [cx, cz] = st.posAt(i + 1 + s * 0.75, sv, half + 1.1); c.getB(cx, cz).add(P.box, mkMat(cx, y + 3.9, cz, h, 1.05, 0.9, 0.9, s * 0.7), col(ARCH)); }
    }
    // the roof slab and the rock heaped on it (its own mesh, so it can fade when the car is underneath)
    const [rx, rz] = st.posAt(i + 1, 0, 0);
    rb(rx, y + HIN, rz, h, 2 * half + 4.6, 1.1, DS * 2.12, STONE);
    const [ox, oz] = st.posAt(i + 1, -sv, half * 0.6); rb(ox, y + HIN + 1.0, oz, h + (i % 3) * 0.2, half * 1.6 + 2, 1.6 + (i % 5) * 0.35, DS * 2.3, ROCK, 0.05);
    // a warm lamp on the rock wall every 12 m
    if (i % 6 === 0) { const [lx, lz] = st.posAt(i, -sv, half + 0.25); box(lx, y + 4.3, lz, h, 0.35, 0.3, 0.6, '#f2d79a'); }
  }
  // portals: a stone arch frame and a lump of mountain over each mouth
  for (const i of [T.a, T.b]) {
    const sv = tunnelSide(st, i), h = H[i], y = Y[i], [px, pz] = st.posAt(i, 0, 0);
    box(px, y + HIN - 0.2, pz, h, 2 * half + 5.4, 1.6, 1.4, ARCH);
    for (const s of [-1, 1]) { const [qx, qz] = st.posAt(i, s, half + 1.6); box(qx, Math.min(y, gy(qx, qz)) - 0.5, qz, h, 1.8, HIN + 1.6, 1.6, ARCH); }
    const [kx, kz] = st.posAt(i, -sv, half + 4); c.getB(kx, kz).add(P.dodec, mkMat(kx, y + HIN + 1.5, kz, i * 0.37, 8, 5.5, 6), col(ROCK2), 0.05, c.R.f);
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 1 });
  const m = new THREE.Mesh(roof.geometry(), mat); m.castShadow = true; m.receiveShadow = true; c.W.group.add(m);
  c.W.tunnelRoof = m; c.W.tunnel = T;
};
SETPIECES.tunnel.reserve = (c) => { const T = c.st.tunnel; if (!T) return; for (let i = T.a - 4; i <= T.b + 4; i += 2) for (const s of [1, -1]) { const [x, z] = c.st.posAt(i, s, c.half + 2.5); c.occAdd(x, z, 3.2); } };

/* ---------- Harbour Gymkhana: a container ramp over the harbour basin ---------- */
const CONTAINER_COLS = ['#b8432f', '#2f5f8a', '#c9a24f', '#3d6b52', '#8a8d8f', '#d06a2c', '#6b4f7a'];
SETPIECES.containerJump = (c) => {
  const { st, half, gy, R } = c, g = st.gaps && st.gaps[0]; if (!g) return;
  const { box, solid } = lmTools(c), Y = st.Y, H = st.H;
  const cont = (i, side, d, level, len) => {
    const [x, z] = st.posAt(i, side, d), y = Math.min(Y[Math.max(0, Math.min(st.N - 1, i))], gy(x, z)) + level * 2.6 - 0.05, h = H[Math.max(0, Math.min(st.N - 1, i))], cc = R.pick(CONTAINER_COLS);
    box(x, y, z, h, 2.45, 2.6, len, cc, 0.03);
    for (let k = -2; k <= 2; k++) { const [rx, rz] = st.posAt(i + k * len / 10, side, d - side * 1.24); box(rx, y + 0.25, rz, h, 0.06, 2.1, 0.12, '#2b2c2d'); } // ribs facing the road
    if (level === 0) solid(x, z, h, 2.45, len);
  };
  // the ramp: containers lining both sides of the kicker, stepping up toward the lip, and a tall stack at the lip
  for (let k = 0; k < 4; k++) for (const s of [1, -1]) { const i = g.a - 15 + k * 4; for (let lv = 0; lv <= (k >> 1); lv++) cont(i, s, half + 2.0, lv, 6); }
  for (const s of [1, -1]) for (let lv = 0; lv < 3; lv++) cont(g.a - 1, s, half + 2.0 + (lv === 2 ? 0.3 : 0), lv, 6);
  // the landing quay: a row on each side, and a stack to aim between
  for (const s of [1, -1]) { cont(g.b + 4, s, half + 2.4, 0, 12); cont(g.b + 4, s, half + 2.4, 1, 12); cont(g.b + 12, s, half + 2.6, 0, 12); }
  // a ship-to-shore crane straddling the basin beside the road
  const mid = (g.a + g.b) >> 1, h = H[mid], sv = 1, [cx, cz] = st.posAt(mid, sv, half + 16), yb = gy(cx, cz) - 1;
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const [lx, lz] = st.posAt(mid + a * 5, sv, half + 16 + b * 7); box(lx, yb, lz, h, 1.0, 26, 1.0, '#c9a24f'); solid(lx, lz, h, 1.0, 1.0, 'pole'); }
  box(cx, yb + 26, cz, h + Math.PI / 2, 46, 2.2, 3.2, '#c9a24f');
  const [tx, tz] = st.posAt(mid, sv, half + 2); box(tx, yb + 23, tz, h, 3.6, 2.4, 4, '#3a3a38');
  for (let k = 0; k < 3; k++) { const [wx, wz] = st.posAt(mid, sv, half + 2 + k * 0.01); box(wx, yb + 10 + k * 0.01, wz, h, 0.08, 13, 0.08, '#2a2928'); }
  // bollards along the basin edges
  for (const e of [g.a + 0.5, g.b - 0.5]) for (const s of [1, -1]) for (let d = half + 4; d < half + 30; d += 5) { const [bx, bz] = st.posAt(e, s, d); box(bx, gy(bx, bz) - 0.2, bz, 0, 0.5, 0.9, 0.5, '#2f3033'); }
};
SETPIECES.containerJump.reserve = (c) => { const g = c.st.gaps && c.st.gaps[0]; if (!g) return; for (let i = g.a - 20; i <= g.b + 18; i += 2) for (const s of [1, -1]) { const [x, z] = c.st.posAt(i, s, c.half + 4); c.occAdd(x, z, 5); } };

// in the middle of each loop: a stack of containers to drive round, kept low enough that it never hides the car on the
// far side, with tyre walls round its foot
SETPIECES.loopIslands = (c) => {
  const { st, half, gy, R } = c;
  for (const lp of st.loops) {
    const { box, solid } = lmTools(c), free = lp.r - half - 2, big = free > 12, rows = big ? 4 : 2, h0 = st.H[lp.i0];
    const Fx = Math.sin(h0), Fz = Math.cos(h0), Lx = Math.cos(h0), Lz = -Math.sin(h0), at = (u, v) => [lp.cx + Fx * u + Lx * v, lp.cz + Fz * u + Lz * v];
    const len = big ? 12 : 6;
    for (let k = 0; k < rows; k++) {
      const v = (k - (rows - 1) / 2) * 2.7, [x, z] = at(big ? R.range(-0.8, 0.8) : 0, v), y = gy(x, z) - 0.05;
      const lv = big ? (k === 1 || k === 2 ? 2 : 1) : 1 + k;
      for (let l = 0; l < lv; l++) { box(x, y + l * 2.6, z, h0, 2.45, 2.6, len, R.pick(CONTAINER_COLS), 0.03); for (const s of [1, -1]) for (let q = -2; q <= 2; q++) box(x + Lx * s * 1.24 + Fx * q * len / 5.2, y + l * 2.6 + 0.25, z + Lz * s * 1.24 + Fz * q * len / 5.2, h0, 0.06, 2.1, 0.12, '#2b2c2d'); }
      solid(x, z, h0, 2.45, len);
    }
    const rt = big ? free - 1.2 : free - 0.4, n = Math.round(rt * 2 * Math.PI / 1.15); // tyres in a ring, red and white in turn
    for (let k = 0; k < n; k++) {
      if (big && k % 12 > 7) continue;
      const a = k / n * TAU, x = lp.cx + Math.sin(a) * rt, z = lp.cz + Math.cos(a) * rt; if (!c.roadOK(x, z, 1)) continue;
      box(x, gy(x, z) - 0.1, z, a, 1.1, 0.8, 0.7, k % 4 < 2 ? '#b8382c' : '#e9e5da'); c.addBox(x, z, 0.55, 0.35, a, 'tyres');
    }
  }
};
SETPIECES.loopIslands.reserve = (c) => { for (const lp of c.st.loops) c.occAdd(lp.cx, lp.cz, lp.r - c.half - 1); };

/* ---------- Coastal Tarmac: a level crossing, and a train that keeps its timetable ---------- */
SETPIECES.crossing = (c) => {
  const { st, half, gy, W } = c, X0 = st.crossing; if (!X0) return;
  const { box } = lmTools(c), i = X0.i, h = st.H[i], ang = h + Math.PI / 2 + X0.skew;
  const Dx = Math.sin(ang), Dz = Math.cos(ang), Px = Math.cos(ang), Pz = -Math.sin(ang), ox = st.X[i], oz = st.Z[i], yRoad = st.Y[i];
  // rail height along the line: where it crosses a road, that road's own height there (the road can cross the line
  // twice; pinning every crossing to the first one's height sank the track 6 m into the ground at the second), the
  // ground elsewhere, smoothed between them
  const RL = 260, ys = [], pin = [];
  for (let s = -RL; s <= RL; s += 2) {
    const x = ox + Dx * s, z = oz + Dz * s, p = st.roadDist(x, z) < half + 2 ? st.project(x, z) : null;
    pin.push(p ? p.y : null); ys.push(p ? p.y : Math.max(gy(x, z), yRoad - 6));
  }
  for (let q = 0; q < 6; q++) { for (let k = 1; k < ys.length - 1; k++) ys[k] = (ys[k - 1] + ys[k] * 2 + ys[k + 1]) / 4; for (let k = 0; k < ys.length; k++) if (pin[k] != null) ys[k] = pin[k]; }
  const railY = (s) => { const f = clamp((s + RL) / 2, 0, ys.length - 1.001), k = Math.floor(f); return lerp(ys[k], ys[k + 1], f - k); };
  for (let s = -RL; s <= RL; s += 1.25) {
    const x = ox + Dx * s, z = oz + Dz * s, y = railY(s), road = st.roadDist(x, z) < half + 0.6;
    if (!road) box(x, y - 0.08, z, ang, 3.4, 0.16, 1.3, '#9b958a'); // ballast
    box(x, y + (road ? 0.02 : 0.04), z, ang + Math.PI / 2, 2.5, 0.12, 0.26, road ? '#4a4846' : '#6b5a48');
  }
  for (const r of [-0.72, 0.72]) for (let s = -RL; s < RL; s += 6) { const x = ox + Dx * (s + 3) + Px * r, z = oz + Dz * (s + 3) + Pz * r; box(x, railY(s + 3) + 0.12, z, ang, 0.1, 0.14, 6.05, '#3c3b39'); }
  // every place the road crosses the line: the level crossing itself, and any later stretch of road that crosses it again
  const xings = [{ i, at: 0 }];
  { let prev = null; for (let j = 0; j < st.N; j++) { const dx = st.X[j] - ox, dz = st.Z[j] - oz, along = dx * Dx + dz * Dz, sg = Math.sign(dx * Px + dz * Pz) || 1;
    if (prev != null && sg !== prev && Math.abs(along) < RL - 40 && Math.abs(j - i) > 30) xings.push({ i: j, at: along }); prev = sg; } }
  // barriers at each: a post and a striped boom on each side of the road, on both approaches; crossbuck signs and lamps
  const lampMat = new THREE.MeshBasicMaterial({ color: '#3a1410' });
  for (const X of xings) {
    X.booms = []; X.lamps = [];
    for (const side of [1, -1]) {
      const k = X.i + side * 4, [bx, bz] = st.posAt(k, side, half + 1.3), y = st.Y[k];
      box(bx, y - 0.2, bz, 0, 0.3, 1.6, 0.3, '#e9e6dd');
      const piv = new THREE.Group(); piv.position.set(bx, y + 1.2, bz); piv.rotation.y = st.H[k] + (side > 0 ? 0 : Math.PI);
      const arm = new THREE.Group(); piv.add(arm);
      for (let q = 0; q < 6; q++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(half * 0.34, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: q % 2 ? '#e9e6dd' : '#c8382c' })); seg.position.set(-(q + 0.5) * half * 0.34, 0, 0); seg.castShadow = true; arm.add(seg); }
      arm.rotation.z = -1.35; W.group.add(piv); X.booms.push(arm);
      const [sx, sz] = st.posAt(k, side, half + 2.4); box(sx, y - 0.2, sz, 0, 0.16, 3.2, 0.16, '#3b3a37');
      for (const r of [0.7, -0.7]) c.getB(sx, sz).add(P.box, mkMat(sx, y + 2.6, sz, st.H[k], 1.6, 0.2, 0.05, 0, r), col('#efe9dc'));
      for (const o of [-0.35, 0.35]) { const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), lampMat.clone()); lm.rotation.x = Math.PI / 2; lm.rotation.z = st.H[k]; const [lx, lz] = st.posAt(k + o * 0.5, side, half + 2.4); lm.position.set(lx, y + 2.05, lz); W.group.add(lm); X.lamps.push(lm.material); }
    }
  }
  // a train for each crossing (a locomotive and four coaches), moved along the line by setpieceStep, each due at its
  // own crossing just as a gold-pace driver gets there; all run the same way, the second well behind the first
  const CL = 18;
  const mkCar = (loco) => {
    const g2 = new THREE.Group(), body = loco ? '#c8382c' : '#2f5f8a', stripe = '#efe9dc';
    const m = (gw, gh, gl, colr, y, z = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gl), new THREE.MeshLambertMaterial({ color: colr })); me.position.set(0, y, z); me.castShadow = true; g2.add(me); return me; };
    m(2.9, 2.9, CL - 0.6, body, 2.0); m(2.95, 0.55, CL - 0.5, stripe, 2.4); m(2.75, 0.35, CL - 1.2, '#5d6266', 3.6);
    m(2.96, 0.7, CL - 2.6, '#2a3440', 2.9);
    if (loco) { m(2.6, 0.9, 2.4, '#2a3440', 2.9, CL / 2 - 1.6); m(0.6, 0.5, 1.2, '#5d6266', 3.95, 2); }
    for (const z of [-CL / 2 + 2.5, CL / 2 - 2.5]) m(2.4, 0.6, 2.6, '#2a2928', 0.5, z);
    return g2;
  };
  const trains = xings.map(X => { const group = new THREE.Group(), cars = []; for (let k = 0; k < 5; k++) { const cg = mkCar(k === 0); cg.rotation.order = 'YXZ'; group.add(cg); cars.push(cg); } W.group.add(group); return Object.assign(X, { group, cars }); });
  W.train = { trains, CL, ox, oz, Dx, Dz, ang, railY, RL, i, n: 5 };
};
SETPIECES.crossing.reserve = (c) => { const X0 = c.st.crossing; if (!X0) return; const ang = c.st.H[X0.i] + Math.PI / 2 + X0.skew; for (let s = -260; s <= 260; s += 4) c.occAdd(c.st.X[X0.i] + Math.sin(ang) * s, c.st.Z[X0.i] + Math.cos(ang) * s, 4.5); };

/* ============================================================
   Iron Works: an industrial drawn map. Its road shapes come from the stage's P.at (b_stage: pathShapes, pathPads):
   decks over the ground (two factory roofs, the flyover), gaps (the alley between the halls, the drop off the far
   roof, the pipeline trench) and a quay. These builders dress them; g4_extras runs the trains and the hazards.
   ============================================================ */
const IW = {
  wall: ['#c9c0ac', '#b9ae98', '#9aa3a6', '#d3cbb9', '#a99c86'], roof: '#7a7c7c', rib: '#8f897a', rust: '#8c5a44', steel: '#6e7275',
  dark: '#3a3b3c', concrete: '#bdb7a8', concrete2: '#aaa496', yellow: '#e3b23c', red: '#c8382c', white: '#ece8de', glass: '#a9bcc4',
  pipe: '#a7b4bc', win: '#3f4a52',
};
const sIdx = (st, s) => clamp(Math.round(s / DS), 0, st.N - 1);
// a steel railing (Carrier Run's decks and walls, in place of the striped concrete parapets): posts every other sample,
// a top rail and a knee rail, `w` metres of shoulder between the road's edge and the rail (a walk you can drive on:
// gen.at.walks / deckWalk). add(x, y, z, yaw, sx, sy, sz, colour) puts a box with its foot at y
const PIER = { rise: 3, every: 5 };
const BRIDGE_PIER = { gap: 2.2 }; // a fading deck's piers: this far outside the edge of the road it crosses (their inner face 1.6 m out) // raised road (not a deck) gets piers where it is rise m or more over the ground, every `every` samples
const IW_RAIL = { w: 1.2, h: 1.05, post: 0.14, rail: 0.12, knee: 0.55, col: '#7d8589', dark: '#596064', shoulder: '#7c7a74' };
function iwRailing(add, x0, z0, x1, z1, y0, y1, k, foot) {
  const R = IW_RAIL, x = (x0 + x1) / 2, z = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), y = (y0 + y1) / 2;
  if (k % 2 === 0) add(x0, foot == null ? y0 : foot, z0, yaw, R.post, (foot == null ? 0 : y0 - foot) + R.h, R.post, R.dark);
  const rx = -Math.atan2(y1 - y0, L), len = Math.hypot(L, y1 - y0) * 1.02; // (the rails follow the road's slope)
  add(x, y + R.h - R.rail, z, yaw, R.rail, R.rail, len, R.col, rx);
  add(x, y + R.knee, z, yaw, R.rail * 0.7, R.rail * 0.7, len, R.col, rx);
}
// a strip along one edge of the road (side, lat0..lat1 m out), samples i0..i1, as one continuous mesh into batch b: its
// top at top(k), its outer face down to bot(k, x, z), end caps. Boxes per sample made a saw-tooth edge on every bend
function iwStrip(b, st, i0, i1, side, lat0, lat1, top, bot, color) {
  if (i1 <= i0) return; const P_ = b.p, C_ = b.c, cl = col(color);
  const tri = (A, B, C, ux, uy, uz) => { // wound so it faces (ux, uy, uz)
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const [p0, p1, p2] = n[0] * ux + n[1] * uy + n[2] * uz >= 0 ? [A, B, C] : [A, C, B];
    P_.push(...p0, ...p1, ...p2); for (let q = 0; q < 3; q++) C_.push(cl.r, cl.g, cl.b);
  };
  const quad = (A, B, C, D, u) => { tri(A, B, C, ...u); tri(A, C, D, ...u); };
  const at = (k) => { const [ix, iz] = st.posAt(k, side, lat0), [ox, oz] = st.posAt(k, side, lat1), y = top(k); return { I: [ix, y, iz], O: [ox, y, oz], Ob: [ox, bot(k, ox, oz), oz], Ib: [ix, bot(k, ix, iz), iz] }; };
  let a = at(i0);
  const cap = (q, s) => { const h = st.H[Math.min(Math.max(q === a ? i0 : i1, 0), st.N - 1)]; quad(q.I, q.O, q.Ob, q.Ib, [Math.sin(h) * s, 0, Math.cos(h) * s]); };
  cap(a, -1);
  for (let k = i0; k < i1; k++) {
    const n = at(k + 1), ox = (a.O[0] + n.O[0]) / 2 - (a.I[0] + n.I[0]) / 2, oz = (a.O[2] + n.O[2]) / 2 - (a.I[2] + n.I[2]) / 2;
    quad(a.I, a.O, n.O, n.I, [0, 1, 0]); quad(a.O, n.O, n.Ob, a.Ob, [ox, 0, oz]); a = n;
  }
  cap(a, 1);
}
// flush concrete beside both edges of samples i0..i1, lat0..lat1 m out, down to the ground: continuous strips (iwStrip),
// one per run of samples where it stands 0.15 m or more over the ground (and isn't skipped). Draws c.R.f() once per
// sample and side where the old box per sample did (vary), so the scenery after it stays where it was
function iwEdges(c, i0, i1, lat0, lat1, color, skip) {
  const { st, gy } = c, Y = st.Y, mid = (lat0 + lat1) / 2, top = (k) => Y[k] - 0.02;
  for (const side of [1, -1]) {
    let r0 = -1;
    const flush = (k1) => { if (r0 < 0) return; const [mx, mz] = st.posAt((r0 + k1) >> 1, side, mid); iwStrip(c.getB(mx, mz), st, r0, k1, side, lat0, lat1, top, (k, x, z) => Math.min(gy(x, z) - 0.3, top(k) - 0.15), color); r0 = -1; };
    for (let k = i0; k <= i1; k++) {
      const [x, z] = st.posAt(k, side, mid), on = !(skip && skip(x, z)) && top(k) - (gy(x, z) - 0.3) >= 0.15;
      if (on) { c.R.f(); if (r0 < 0) r0 = k; } else flush(k - 1);
    }
    flush(i1);
  }
}
// concrete walls under both edges of a raised stretch of road (samples i0..i1): flush with the road, or a parapet above it,
// or (o.rail) flush and o.rail metres wide with a railing on its outer edge
function iwSideWalls(c, i0, i1, o = {}) {
  const { st, half, gy } = c, { box, solid } = lmTools(c), Y = st.Y, H = st.H;
  // o.flare [len, out]: before i0 the wall runs in from `out` metres outside its line to it over `len` metres, like a
  // crash barrier's flared end, so a car that runs wide meets its face and is steered back in instead of slipping
  // behind it (a wall that begins in a bend)
  const railAdd = (x, y, z, yaw, sx, sy, sz, cl, rx = 0) => c.getB(x, z).add(P.box, mkMat(x, y, z, yaw, sx, sy, sz, rx), col(cl));
  if (o.flare && o.rail) { // the flare as a railing on posts from the ground, its collider just outside it
    const n = Math.max(2, Math.round(o.flare[0] / DS)), a = Math.max(1, i0 - n), off = (k) => half + o.rail + 0.05 + o.flare[1] * Math.pow(1 - (k - a) / (i0 - a), 1.6);
    for (let k = a; k < i0; k++) for (const side of [1, -1]) {
      const [x0, z0] = st.posAt(k, side, off(k)), [x1, z1] = st.posAt(k + 1, side, off(k + 1)), g0 = gy(x0, z0), g1 = gy(x1, z1);
      const t0 = Math.max(Y[k], g0 + 0.2), t1 = Math.max(Y[k + 1], g1 + 0.2);
      iwRailing(railAdd, x0, z0, x1, z1, t0, t1, k, g0 - 0.2);
      const [cx, cz] = st.posAt(k + 0.5, side, (off(k) + off(k + 1)) / 2 + 0.3), L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
      if (st.over) { c.addBox(cx, cz, 0.35, L * 0.53, yaw, 'wall', [Math.min(g0, g1) - 0.3, Math.max(t0, t1) + 1.6]); c.occAdd(cx, cz, L * 0.53); } else solid(cx, cz, yaw, 0.7, L * 1.06, 'wall');
    }
  }
  if (o.rail) { // flush concrete out to the railing, the railing on its edge, its collider just outside it
    iwEdges(c, i0, i1, half, half + o.rail + 0.05, o.color || IW.concrete, o.skip);
    for (let k = i0; k <= i1; k++) for (const side of [1, -1]) {
      if (o.skip && o.skip(...st.posAt(k, side, half + o.rail))) continue;
      const [x, z] = st.posAt(k, side, half + o.rail / 2), g = gy(x, z) - 0.3;
      if (k < i1) { const [x0, z0] = st.posAt(k, side, half + o.rail + 0.05), [x1, z1] = st.posAt(k + 1, side, half + o.rail + 0.05); iwRailing(railAdd, x0, z0, x1, z1, Y[k], Y[k + 1], k); }
      const [cx, cz] = st.posAt(k, side, half + o.rail + 0.4);
      if (st.over) { c.addBox(cx, cz, 0.35, DS * 0.53, H[k], 'wall', [g, Y[k] + 1.6]); c.occAdd(cx, cz, DS * 0.53); } else solid(cx, cz, H[k], 0.7, DS * 1.06, 'wall');
    }
    return;
  }
  if (o.flare) {
    const n = Math.max(2, Math.round(o.flare[0] / DS)), a = Math.max(1, i0 - n), off = (k) => half + 0.9 + o.flare[1] * Math.pow(1 - (k - a) / (i0 - a), 1.6);
    for (let k = a; k < i0; k++) for (const side of [1, -1]) {
      const [x0, z0] = st.posAt(k, side, off(k)), [x1, z1] = st.posAt(k + 1, side, off(k + 1)), x = (x0 + x1) / 2, z = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
      const g = gy(x, z) - 0.3, top = Math.max(Y[k] + (o.parapet || 0.9), g + 0.9);
      box(x, g, z, yaw, 1.8, top - g, L * 1.06, o.color || IW.concrete, 0.02);
      if (st.over) { c.addBox(x, z, 0.9, L * 0.53, yaw, 'wall', [g, top + 0.4]); c.occAdd(x, z, Math.hypot(1.8, L * 1.06) / 2); } else solid(x, z, yaw, 1.8, L * 1.06, 'wall');
      if (k % 2 === 0) box(x, top, z, yaw, 1.84, 0.07, L, (k >> 1) % 2 ? IW.yellow : IW.dark);
    }
  }
  if (!o.parapet) { iwEdges(c, i0, i1, half, half + 1.8, o.color || IW.concrete, o.skip); return; }
  for (let k = i0; k <= i1; k++) for (const side of [1, -1]) {
    const [x, z] = st.posAt(k, side, half + 0.9), g = gy(x, z) - 0.3, top = Y[k] + (o.parapet || -0.02);
    if (o.skip && o.skip(x, z)) continue;
    if (top - g < 0.15) continue;
    box(x, g, z, st.H[k], 1.8, top - g, DS * 1.06, o.color || IW.concrete, 0.02);
    if (o.parapet) {
      // on a road that passes over itself the wall only stands at its own height, so a jump over it clears it
      if (st.over) { c.addBox(x, z, 0.9, DS * 0.53, H[k], 'wall', [g, top + 0.4]); c.occAdd(x, z, Math.hypot(1.8, DS * 1.06) / 2); } else solid(x, z, H[k], 1.8, DS * 1.06, 'wall');
      if (k % 2 === 0) box(x, top, z, H[k], 1.84, 0.07, DS, (k >> 1) % 2 ? IW.yellow : IW.dark);
    }
  }
}
// a brick chimney with white bands and a lazy plume of smoke
function iwChimney(c, x, z, h) {
  const g = c.gy(x, z) - 0.5, b = c.getB(x, z), brick = col('#8c5a44');
  b.add(P.box, mkMat(x, g, z, 0.3, 4.4, 3, 4.4), col('#7a4e3c'));
  b.add(P.cyl8, mkMat(x, g, z, 0, 1.8, h, 1.8), brick, 0.03, c.R.f);
  for (const t of [0.78, 0.9]) b.add(P.cyl8, mkMat(x, g + h * t, z, 0, 1.86, 1.4, 1.86), col(IW.white));
  b.add(P.cyl8, mkMat(x, g + h, z, 0, 1.95, 0.6, 1.95), col('#3a3332'));
  for (let k = 0; k < 6; k++) { const s = 1.6 + k * 0.7; b.add(P.dodec, mkMat(x + k * 2.1, g + h + 1.5 + k * 1.3, z - k * 1.2, k, s, s * 0.8, s), col(k < 2 ? '#d9d5cc' : '#e6e3dc'), 0.03, c.R.f); }
  c.addCircle(x, z, 2.2, 'house'); c.occAdd(x, z, 3.5);
}

/* ---------- the halls: a loading ramp up onto one roof, a jump over the alley to the next, a drop onto steel plates ---------- */
SETPIECES.roofJump = (c) => {
  const { st, half, gy, R, crowd } = c, { box, solid } = lmTools(c), Y = st.Y, H = st.H, at = st.P.at;
  const roofs = st.pads.filter(p => p.kind === 'roof'), open = st.gaps.filter(g => g.open); if (!roofs.length) return;
  // each roof is a pad (b_stage pathPads), so the roof you see is exactly the roof you drive on
  roofs.forEach((pd, n) => {
    const h = pd.h, fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
    const P2 = (u, v) => [pd.x + fx * u + lx * v, pd.z + fz * u + lz * v];
    let g0 = 1e9; for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]]) { const [x, z] = P2(u * pd.hz, v * pd.hx); g0 = Math.min(g0, gy(x, z)); }
    g0 -= 0.4;
    const top = pd.y, hgt = top - 0.6 - g0;
    box(pd.x, g0, pd.z, h, 2 * pd.hx, hgt, 2 * pd.hz, IW.wall[n % IW.wall.length], 0.02);
    box(pd.x, top - 0.6, pd.z, h, 2 * pd.hx + 0.3, 0.6, 2 * pd.hz + 0.3, IW.roof);
    // corrugated walls: ribs down every face, a dark window band under the eaves, big doors on the long sides
    for (const sv of [1, -1]) {
      for (let u = -pd.hz + 1.5; u < pd.hz - 1; u += 3) { const [x, z] = P2(u, sv * (pd.hx + 0.06)); box(x, g0, z, h, 0.12, hgt, 0.35, IW.rib); }
      const [wx, wz] = P2(0, sv * (pd.hx + 0.1)); box(wx, top - 3.0, wz, h, 0.1, 1.5, 2 * pd.hz * 0.94, IW.win);
      for (let u = -pd.hz + 14; u < pd.hz - 10; u += 26) { const [dx, dz] = P2(u, sv * (pd.hx + 0.14)); box(dx, g0, dz, h, 0.12, Math.min(6, hgt - 1), 7, '#6f6a60'); }
      for (let v = -pd.hx + 1.5; v < pd.hx - 1; v += 3) { const [x, z] = P2(sv * (pd.hz + 0.06), v); box(x, g0, z, h, 0.35, hgt, 0.12, IW.rib); }
    }
    // on the roof: rows of skylights beside the lane, yellow lane edges, hazard stripes at both ends, vents near the edges
    for (let v = half + 4; v < pd.hx - 3; v += 4.5) for (const sv of [1, -1]) { const [x, z] = P2(0, sv * v); box(x, top, z, h, 1.7, 0.05, 2 * pd.hz - 8, IW.glass); }
    for (const sv of [1, -1]) { const [x, z] = P2(0, sv * (half + 0.25)); box(x, top, z, h, 0.3, 0.04, 2 * pd.hz, IW.yellow); }
    for (const su of [1, -1]) for (let v = -pd.hx + 0.6, q = 0; v < pd.hx; v += 1.2, q++) { const [x, z] = P2(su * (pd.hz - 0.5), v); box(x, top, z, h, 1.2, 0.045, 0.9, q % 2 ? IW.yellow : IW.dark); }
    for (let k = 0; k < 7; k++) {
      const u = R.range(-pd.hz + 8, pd.hz - 8), sv = R.chance(0.5) ? 1 : -1, [x, z] = P2(u, sv * (pd.hx - R.range(2, 3.2)));
      box(x, top, z, h, 2.2, 1.2, 2.2, '#9a9d9e', 0.04); c.getB(x, z).add(P.cyl8, mkMat(x, top + 1.2, z, 0, 0.8, 0.14, 0.8), col('#4a4c4f')); solid(x, z, h, 2.2, 2.2, 'house');
    }
    // a chimney beside each hall
    const [cx, cz] = P2(R.range(-pd.hz * 0.4, pd.hz * 0.4), (n % 2 ? 1 : -1) * (pd.hx + 9)); iwChimney(c, cx, cz, 26 + n * 7);
  });
  // the loading ramp up to the first roof: concrete walls with a striped parapet
  const r0 = roofs[0], rampEnd = Math.round(r0.i - r0.hz / DS), lift0 = (at.lift || []).find(l => Math.abs(l.s0 + (l.rin || 0) - (rampEnd * DS)) < 6);
  if (lift0) iwSideWalls(c, sIdx(st, lift0.s0), rampEnd, { parapet: 0.9 });
  // the alley between the halls: pallets, drums and a forklift below, and people looking up
  const ga = open[0];
  if (ga) {
    const m = (ga.a + ga.b) / 2, hh = H[ga.a];
    for (let k = 0; k < 16; k++) {
      const [x, z] = st.posAt(m + R.range(-0.3, 0.3) * (ga.b - ga.a), 1, R.range(-15, 15)), y = gy(x, z);
      const pj = st.project(x, z); if (pj && Math.abs(pj.lat) < half + 2) continue;
      if (R.chance(0.55)) { const nn = R.int(1, 4); for (let q = 0; q < nn; q++) box(x, y + q * 0.16, z, hh + R.range(-.15, .15), 1.2, 0.14, 1.0, '#b08a5a', 0.06); }
      else c.getB(x, z).add(P.cyl8, mkMat(x, y, z, 0, 0.32, 0.9, 0.32), col(R.pick([IW.red, '#2f5f8a', IW.yellow, '#3d6b52'])), 0.05, R.f);
    }
    const [fx, fz] = st.posAt(m, -1, half + 6), fy = gy(fx, fz);
    box(fx, fy + 0.3, fz, hh + 0.4, 1.3, 1.1, 2.4, IW.yellow); box(fx, fy + 1.4, fz, hh + 0.4, 1.2, 1.1, 1.0, '#2a2928');
    for (const sv of [1, -1]) crowd(m, sv, half + 3, half + 11, 5, 4);
  }
  // the drop: the far roof ends in a sheer edge over a ramp of steel sheets, then a yard paved with plates
  const gd = open[1];
  if (gd) {
    const l = (at.lift || []).find(q => Math.abs(q.s0 - gd.b * DS) < 4), kEnd = l ? sIdx(st, l.s1) : gd.b + 40;
    for (let k = gd.b; k <= kEnd + 40 && k < st.N - 1; k++) {
      const [x, z] = st.posAt(k + 0.5, 1, 0), g = gy(x, z) - 0.2, y = (Y[k] + Y[k + 1]) / 2;
      if (k <= kEnd && y - g > 0.3) box(x, g, z, H[k], 2 * (half + 1.8), y - 0.05 - g, DS * 1.04, '#55595c', 0.03);
      box(x, y + 0.08, z, H[k], 2 * half + (k <= kEnd ? 3.4 : 7), 0.06, DS * 1.04, k % 2 ? '#7d8285' : '#71767a', 0.03);
      if (k % 3 === 0) for (const sv of [1, -1]) { const [rx, rz] = st.posAt(k + 0.5, sv, half - 0.6); box(rx, y + 0.14, rz, H[k], 0.12, 0.02, 0.12, '#4a4d50'); }
    }
    for (const sv of [1, -1]) crowd(gd.b + 14, sv, half + 6, half + 14, 6, 10);
  }
};
SETPIECES.roofJump.reserve = (c) => {
  const { st, half, occAdd } = c, roofs = st.pads.filter(p => p.kind === 'roof'); if (!roofs.length) return;
  for (const pd of roofs) for (let u = -pd.hz - 4; u <= pd.hz + 4; u += 5) for (let v = -pd.hx - 4; v <= pd.hx + 4; v += 5)
    occAdd(pd.x + Math.sin(pd.h) * u + Math.cos(pd.h) * v, pd.z + Math.cos(pd.h) * u - Math.sin(pd.h) * v, 3.6);
  const open = st.gaps.filter(g => g.open), i0 = Math.round(roofs[0].i - roofs[0].hz / DS) - 40, i1 = (open.length ? open[open.length - 1].b : i0) + 90;
  for (let k = Math.max(0, i0); k <= Math.min(st.N - 1, i1); k += 2) for (const sd of [1, -1]) { const [x, z] = st.posAt(k, sd, half + 3.5); occAdd(x, z, 3.6); }
};

/* ---------- the pipeline: a big pipe in a trench across the road, and a kicker to clear it ---------- */
SETPIECES.pipeline = (c) => {
  const { st, half, gy, R, W } = c, { box } = lmTools(c), H = st.H, g = st.gaps.find(q => q.trench); if (!g) return;
  const m = (g.a + g.b) / 2, mi = Math.round(m), h = H[mi], [cx, cz] = st.posAt(m, 1, 0), dx = Math.cos(h), dz = -Math.sin(h), base = st.YB[mi], L = 160;
  W.pipes = [];
  // a straight run across the road, off metres along the road from the trench's middle; saddles carry it from the ground
  const run = (off, r, y, colr) => {
    const ox = cx + Math.sin(h) * off, oz = cz + Math.cos(h) * off;
    for (let s = -L; s < L; s += 12) {
      const x = ox + dx * s, z = oz + dz * s;
      c.getB(x, z).add(P.cyl8, mkMat(x, y, z, h + Math.PI / 2, r, 12.02, r, Math.PI / 2), col(colr), 0.015, R.f);
      c.getB(x, z).add(P.cyl8, mkMat(x - dx * 0.2, y, z - dz * 0.2, h + Math.PI / 2, r * 1.16, 0.4, r * 1.16, Math.PI / 2), col(IW.rust));
      for (const q of [3, 9]) { const sx = x + dx * q, sz = z + dz * q, gg = gy(sx, sz); if (y - r - gg > 0.1) box(sx, gg - 0.2, sz, h, 2.6 * r, y - r * 0.5 - gg + 0.2, 0.7, IW.concrete2); }
    }
    for (const s of [-L * 0.7, -L * 0.35, L * 0.4, L * 0.75]) { const x = ox + dx * s, z = oz + dz * s; c.getB(x, z).add(P.cyl8, mkMat(x, y + r, z, 0, 0.2, 0.7, 0.2), col(IW.dark)); c.getB(x, z).add(P.cyl8, mkMat(x, y + r + 0.7, z, h, 0.55, 0.12, 0.55, Math.PI / 2), col(IW.red)); }
    W.pipes.push({ x: ox, z: oz, dx, dz, y, r, L });
  };
  run(0, 1.1, base + 0.45, IW.pipe);
  run(-3.4, 0.5, base + 0.05, '#b9a48a');
  // the kicker and the landing ramp: concrete walls flush with the road
  const kick = (st.P.at.kick || []).find(q => Math.abs(q.s - g.a * DS) < 3), land = (st.P.at.lift || []).find(q => Math.abs(q.s0 - g.b * DS) < 3);
  if (kick) iwSideWalls(c, sIdx(st, kick.s - kick.L), g.a, {});
  if (land) iwSideWalls(c, g.b, sIdx(st, land.s1), {});
  // warning boards before the kicker
  for (const sv of [1, -1]) for (const d of [60, 38]) {
    const [x, z] = st.posAt(g.a - d / DS, sv, half + 2.2), y = gy(x, z);
    box(x, y - 0.2, z, 0, 0.12, 1.6, 0.12, IW.dark); for (let q = 0; q < 3; q++) box(x, y + 1.4 + q * 0.0, z, H[g.a], 1.3, 0.5, 0.06, q % 2 ? IW.dark : IW.yellow);
  }
};
SETPIECES.pipeline.reserve = (c) => {
  const { st, half, occAdd } = c, g = st.gaps.find(q => q.trench); if (!g) return;
  const m = (g.a + g.b) / 2, h = st.H[Math.round(m)], [cx, cz] = st.posAt(m, 1, 0);
  for (let s = -165; s <= 165; s += 5) occAdd(cx + Math.cos(h) * s, cz - Math.sin(h) * s, 6);
  for (let k = g.a - 24; k <= g.b + 44; k += 2) for (const sd of [1, -1]) { const [x, z] = st.posAt(k, sd, half + 2.5); occAdd(x, z, 2.6); }
};

/* ---------- the rail yard: four through tracks with freight trains on a timetable, and a flyover across them ---------- */
const IW_WAGON = {
  loco(b, z0) { const L = 17, a = (x, y, z, sx, sy, sz, cl) => b.add(P.box, mkMat(x, y, z0 - z, 0, sx, sy, sz), col(cl));
    a(0, 0.75, L / 2, 2.9, 0.45, L, '#2a2928'); a(0, 1.2, L / 2 + 0.6, 2.75, 2.3, L - 3.4, IW.yellow); a(0, 1.2, 1.6, 2.9, 2.9, 3.0, IW.yellow);
    a(0, 3.1, 1.6, 2.95, 0.9, 2.6, IW.win); a(0, 4.0, 1.6, 2.9, 0.3, 3.1, '#5d6266'); a(0, 3.5, L / 2 + 1, 2.4, 0.3, L - 6, '#5d6266');
    a(0, 1.25, 0.12, 2.92, 0.5, 0.2, IW.red); a(0, 0.15, 3.2, 2.4, 0.7, 3.2, '#2a2928'); a(0, 0.15, L - 3.2, 2.4, 0.7, 3.2, '#2a2928'); return L; },
  box(b, z0, cl) { const L = 14, a = (x, y, z, sx, sy, sz, c2) => b.add(P.box, mkMat(x, y, z0 - z, 0, sx, sy, sz), col(c2));
    a(0, 0.75, L / 2, 2.8, 0.4, L, '#2a2928'); a(0, 1.1, L / 2, 2.95, 3.0, L - 0.4, cl); a(0, 4.1, L / 2, 2.6, 0.25, L - 0.6, '#7a7068');
    for (let q = 1; q < 7; q++) a(0, 1.1, q * 2, 3.02, 3.0, 0.14, '#5a4436'); a(0, 0.15, 2.4, 2.3, 0.7, 2.6, '#2a2928'); a(0, 0.15, L - 2.4, 2.3, 0.7, 2.6, '#2a2928'); return L; },
  tank(b, z0, cl) { const L = 13; b.add(P.box, mkMat(0, 0.75, z0 - L / 2, 0, 2.6, 0.4, L), col('#2a2928'));
    b.add(P.cyl8, mkMat(0, 2.45, z0 - L + 0.6, 0, 1.35, L - 1.2, 1.35, Math.PI / 2), col(cl)); b.add(P.cyl8, mkMat(0, 3.6, z0 - L / 2, 0, 0.5, 0.5, 0.5), col(cl));
    b.add(P.box, mkMat(0, 0.15, z0 - 2.2, 0, 2.3, 0.7, 2.6), col('#2a2928')); b.add(P.box, mkMat(0, 0.15, z0 - L + 2.2, 0, 2.3, 0.7, 2.6), col('#2a2928')); return L; },
  flat(b, z0, cl) { const L = 14; b.add(P.box, mkMat(0, 0.75, z0 - L / 2, 0, 2.7, 0.45, L), col('#4a3f38'));
    b.add(P.box, mkMat(0, 1.2, z0 - L / 2, 0, 2.45, 2.6, 12.1), col(cl)); for (let q = 1; q < 6; q++) b.add(P.box, mkMat(0, 1.2, z0 - 1 - q * 2, 0, 2.5, 2.6, 0.12), col('#2b2c2d'));
    b.add(P.box, mkMat(0, 0.15, z0 - 2.4, 0, 2.3, 0.7, 2.6), col('#2a2928')); b.add(P.box, mkMat(0, 0.15, z0 - L + 2.4, 0, 2.3, 0.7, 2.6), col('#2a2928')); return L; },
  hopper(b, z0, cl) { const L = 12; b.add(P.box, mkMat(0, 0.75, z0 - L / 2, 0, 2.6, 0.4, L), col('#2a2928'));
    b.add(P.box, mkMat(0, 1.6, z0 - L / 2, 0, 2.9, 2.4, L - 0.6), col(cl)); b.add(P.box, mkMat(0, 1.0, z0 - L / 2, 0, 1.6, 0.8, L - 3), col(cl));
    b.add(P.box, mkMat(0, 4.0, z0 - L / 2, 0, 2.95, 0.15, L - 0.4), col('#4a4846')); b.add(P.box, mkMat(0, 0.15, z0 - 2, 0, 2.3, 0.7, 2.4), col('#2a2928')); b.add(P.box, mkMat(0, 0.15, z0 - L + 2, 0, 2.3, 0.7, 2.4), col('#2a2928')); return L; },
};
SETPIECES.railYard = (c) => {
  const { st, half, gy, R, W } = c, { box, solid } = lmTools(c), Y = st.Y, H = st.H, yd = st.P.at.yard; if (!yd) return;
  const zs = yd.tracks, zLo = Math.min(...zs), zHi = Math.max(...zs), zm = (zLo + zHi) / 2, zh = (zHi - zLo) / 2;
  // tracks: ballast, sleepers and rails along straight east-west lines
  let ySum = 0, yN = 0;
  for (const tz of zs) {
    for (let x = yd.x0; x < yd.x1; x += 6) { const y = gy(x + 3, tz); ySum += y; yN++; box(x + 3, y - 0.14, tz, Math.PI / 2, 3.4, 0.24, 6.05, '#9b958a', 0.03); for (const r of [-0.72, 0.72]) box(x + 3, y + 0.16, tz + r, Math.PI / 2, 0.1, 0.14, 6.05, '#3c3b39'); }
    for (let x = yd.x0; x < yd.x1; x += 2.2) box(x, gy(x, tz) + 0.06, tz, 0, 0.28, 0.1, 2.5, '#6b5a48');
  }
  const railY = ySum / yN + 0.3;
  // signals between the tracks
  for (let x = yd.x0 + 90; x < yd.x1; x += 160) for (let q = 0; q < zs.length - 1; q++) {
    const z = (zs[q] + zs[q + 1]) / 2, y = gy(x, z); box(x, y - 0.2, z, 0, 0.2, 5.4, 0.2, IW.dark); box(x, y + 4.4, z, 0, 0.6, 1.2, 0.5, '#2a2928');
    c.getB(x, z, true).add(P.box, mkMat(x + (q % 2 ? 0.31 : -0.31), y + 4.9, z, 0, 0.05, 0.22, 0.22), col(q % 2 ? '#7cff9a' : '#ff5a40'));
  }
  // a fence between the road and the yard wherever they run side by side
  for (let k = 0; k < st.N; k += 2) {
    const [x, z] = st.posAt(k, 1, 0); if (Math.abs(Y[k] - st.YB[k]) > 0.5) continue;
    for (const sv of [1, -1]) {
      const [fx, fz] = st.posAt(k, sv, half + 5); if (fz < zLo - 14 || fz > zLo - 5 || fx < yd.x0 || fx > yd.x1) continue;
      const y = gy(fx, fz); box(fx, y - 0.2, fz, H[k], 0.1, 2.2, 0.1, '#5d6266'); box(fx, y + 0.2, fz, H[k], 0.04, 1.8, DS * 1.02, '#8e9294');
    }
  }
  // the flyover: a deck wider than the road elsewhere (gen.at.wide), edged by thin steel rails (posts and two rails, a
  // collider only as thick as them) so the bend over the tracks has room; over the tracks a deck slab on steel girders.
  // The rails follow the road's edge: keep the stage's wide stretch at full width over the whole of yard.bridge (its
  // easing outside it), or they funnel in where the road narrows
  if (yd.bridge) {
    const i0 = sIdx(st, yd.bridge[0]), i1 = sIdx(st, yd.bridge[1]), span = (x, z, e) => Math.abs(z - zm) < zh + 1.8 + e;
    const hw = (k) => (st.edge ? st.edge(k) : half);
    for (let k = i0; k <= i1; k++) {
      const [x, z] = st.posAt(k + 0.5, 1, 0), y = (Y[k] + Y[Math.min(st.N - 1, k + 1)]) / 2, g = gy(x, z) - 0.3, w = 2 * hw(k) + 0.8;
      if (span(x, z, 5.5)) box(x, y - 1.4, z, H[k], w, 0.8, DS * 1.05, IW.concrete2);
      else if (y - 0.6 - g > 0.2) box(x, g, z, H[k], w, y - 0.6 - g, DS * 1.05, IW.concrete2, 0.02);
    }
    for (let k = i0; k <= i1; k++) for (const sv of [1, -1]) {
      const [x, z] = st.posAt(k, sv, hw(k) + 0.3), y = Y[k];
      if (span(x, z, 1.2)) { const [gx, gz] = st.posAt(k, sv, hw(k) - 0.1); box(gx, y - 2.4, gz, H[k], 0.8, 2.3, DS * 1.06, IW.rust, 0.03); } // girders under the slab's edges
      if (k % 2 === 0) box(x, y - 0.1, z, H[k], 0.14, 1.05, 0.14, IW.dark); // a post every 4 m
      box(x, y + 0.55, z, H[k], 0.1, 0.32, DS * 1.04, '#a9aeb1'); box(x, y + 0.88, z, H[k], 0.12, 0.08, DS * 1.04, (k >> 1) % 2 ? IW.yellow : IW.dark);
      solid(x, z, H[k], 0.3, DS * 1.06, 'wall');
    }
  }
  // the trains: each one mesh, slid along its line by g4_extras
  W.yard = { trains: [], x0: yd.x0, x1: yd.x1, y: railY };
  const pal = ['#8c5a44', '#6b3f32', '#3d6b52', '#2f5f8a', '#a8493c', '#c9a24f', '#5d6670'];
  for (const spec of yd.trains) {
    const b = new Batch(), rnd = rngTools(mulberry32(spec.seed || 7)); let z = 0;
    const kinds = spec.cars || [];
    z -= IW_WAGON.loco(b, z) + 0.8;
    for (const kd of kinds) z -= IW_WAGON[kd](b, z, kd === 'tank' ? rnd.pick(['#d9d6cf', '#2a2928', '#9aa3a6']) : rnd.pick(pal)) + 0.8;
    const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.visible = false; W.group.add(m);
    W.yard.trains.push(Object.assign({ mesh: m, len: -z, tz: zs[spec.track] }, spec));
  }
};
SETPIECES.railYard.reserve = (c) => {
  const { st, half, occAdd } = c, yd = st.P.at.yard; if (!yd) return;
  for (const tz of yd.tracks) for (let x = yd.x0 - 10; x <= yd.x1 + 10; x += 5) occAdd(x, tz, 4.5);
  if (yd.bridge) for (let k = sIdx(st, yd.bridge[0]) - 4; k <= sIdx(st, yd.bridge[1]) + 4; k += 2) for (const sd of [1, -1]) { const [x, z] = st.posAt(k, sd, (st.edge ? st.edge(Math.max(0, Math.min(st.N - 1, k))) : half) + 3); occAdd(x, z, 3.5); }
};

/* ---------- the harbour: a quay with no barrier, a pier with a hairpin round a crane's foot, a ship alongside ---------- */
SETPIECES.harbour = (c) => {
  const { st, half, gy, R, W } = c, { box, solid } = lmTools(c), Y = st.Y, H = st.H, S = st.sea; if (!S) return;
  const sv = S.side, A = S.apron;
  // the water: one flat sheet at sea level over the basin's side of the map; the land stands above it everywhere else
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let k = S.a; k <= S.b; k += 3) for (const d of [half + A, 60, 140]) { const [x, z] = st.posAt(k, sv, d); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 400; x1 += 400; z1 += 500; z0 -= 4;
  const wg = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); wg.rotateX(-Math.PI / 2);
  const wm = new THREE.MeshPhongMaterial({ color: '#3d6c7d', specular: '#d8ecf2', shininess: 45, flatShading: true });
  const water = new THREE.Mesh(wg, wm); water.position.set((x0 + x1) / 2, S.y, (z0 + z1) / 2); water.receiveShadow = true; W.group.add(water); W.seaMat = wm;
  // the quay: a concrete apron level with the road (the pads you drive on), the wall's kerb, bollards and fenders
  for (let k = S.a; k <= S.b; k++) {
    const [x, z] = st.posAt(k, sv, half + A / 2 - 0.1), y = Y[k];
    const L = 2 * quayHalfLen(st, k, A); // as long as the pad under it (b_stage), longer on a bend's outside
    box(x, y - 0.7, z, H[k], A + 0.2, 0.68, L, k % 2 ? IW.concrete : '#b5af9f', 0.02);
    const [wx, wz] = st.posAt(k, sv, half + A + 0.3); box(wx, S.y - 3, wz, H[k], 0.6, y + 0.1 - (S.y - 3), L, '#8f8a7e', 0.03);
    if (k % 9 === 0) { const [bx, bz] = st.posAt(k, sv, half + A - 0.45); c.getB(bx, bz).add(P.cyl8, mkMat(bx, y - 0.1, bz, 0, 0.28, 0.75, 0.28), col('#2f3033')); c.addCircle(bx, bz, 0.32, 'pole'); }
    if (k % 6 === 3) { const [fx, fz] = st.posAt(k, sv, half + A + 0.75); box(fx, S.y + 0.2, fz, H[k], 0.4, 1.4, 1.1, '#2a2928'); }
  }
  // where the basin begins, the ground grid would leave a stepped shore: a broad quay slab runs out along that edge
  for (let d = half + A, ha = H[S.a]; d < 330; d += 6) {
    const [x, z] = st.posAt(S.a, sv, d), [lx, lz] = st.posAt(S.a - 4, sv, d), top = Math.max(gy(lx, lz), Y[S.a] - 0.2) + 0.05;
    box(x, S.y - 3, z, ha, 6.2, top - (S.y - 3), 16, k2col(d), 0.02);
  }
  function k2col(d) { return Math.round(d / 6) % 2 ? IW.concrete : '#b5af9f'; }
  // the hairpin at the pier head turns round the foot of a portal crane
  const kAt = (s) => sIdx(st, s), hp = (() => { let best = 0, bi = -1; for (let k = S.a; k <= S.b; k++) if (Math.abs(st.K[k]) > best && Math.abs(st.K[k]) > 1 / 16) { best = Math.abs(st.K[k]); bi = k; } return bi; })();
  if (hp >= 0) {
    const inside = st.K[hp] > 0 ? 1 : -1, Rr = 1 / Math.abs(st.K[hp]), [fx, fz] = st.posAt(hp, inside, Rr * 0.98), fy = gy(fx, fz) - 0.2, fs = Math.min(6, 2 * (Rr - half - 1.6));
    box(fx, fy, fz, H[hp], fs, 1.3, fs, IW.concrete2); solid(fx, fz, H[hp], fs, fs, 'house');
    box(fx, fy + 1.3, fz, H[hp], 2.2, 30, 2.2, IW.yellow);
    const [gx, gz] = st.posAt(hp, inside, Rr + 28), gyy = gy(gx, gz) - 0.2; box(gx, gyy, gz, H[hp], 2.2, 31.3, 2.2, IW.yellow); solid(gx, gz, H[hp], 2.2, 2.2, 'house');
    const [mx, mz] = st.posAt(hp, inside, Rr + 14); box(mx, fy + 30, mz, H[hp] + Math.PI / 2, 33, 2.4, 3, IW.yellow); box(mx, fy + 32.4, mz, H[hp], 4, 3, 5, '#5d6266');
    for (let q = 0; q < 8; q++) { const [hx, hz] = st.posAt(hp, inside, Rr + 1 + q * 0.01); box(hx, fy + 1.3 + q * 3.6, hz, H[hp] + Math.PI / 4, 2.6, 0.2, 0.2, '#b98f2c'); }
  }
  // ship-to-shore cranes on the pier, their booms reaching over the road to a ship alongside
  const crane = (k) => {
    const h = H[k], base = gy(...st.posAt(k, -sv, half + 10)) - 0.2;
    for (const du of [-8, 8]) for (const dv of [half + 4.5, half + 17]) { const [x, z] = st.posAt(k + du / DS, -sv, dv); box(x, base, z, h, 1.4, 22, 1.4, IW.red); solid(x, z, h, 1.4, 1.4, 'pole'); }
    for (const du of [-8, 8]) { const [x, z] = st.posAt(k + du / DS, -sv, half + 10.75); box(x, base + 22, z, h + Math.PI / 2, 14, 1.6, 1.6, IW.red); }
    const [ax, az] = st.posAt(k, -sv, half + 10.75); box(ax, base + 23.6, az, h, 3, 14, 3, IW.red);
    const [bx, bz] = st.posAt(k, sv, 12); box(bx, base + 34, bz, h + Math.PI / 2, 2 * half + 70, 1.8, 2.2, IW.red);
    const [mx, mz] = st.posAt(k, -sv, half + 13); box(mx, base + 35.8, mz, h, 6, 3.6, 7, IW.white);
    const [tx, tz] = st.posAt(k, sv, half + A + 14), ty = base + 22; box(tx, ty, tz, h, 2.6, 2, 3, '#3a3a38'); for (const o of [-0.6, 0.6]) { const [wx, wz] = st.posAt(k + o / DS, sv, half + A + 14); box(wx, ty + 2, wz, 0, 0.06, 10, 0.06, '#2a2928'); }
  };
  // a ship alongside the pier: hull, a red waterline, containers on deck, the bridge house aft
  const shipK = st.P.at.ship ? kAt(st.P.at.ship) : -1;
  if (shipK > 0) {
    const h = H[shipK], [sx, sz] = st.posAt(shipK, sv, half + A + 13), y0 = S.y, Ls = 104, Bs = 17;
    const sb = (u, v, y, w, hh, l, cl) => { const x = sx + Math.sin(h) * u + Math.cos(h) * v, z = sz + Math.cos(h) * u - Math.sin(h) * v; c.getB(x, z).add(P.box, mkMat(x, y, z, h, w, hh, l), col(cl), 0.02, R.f); };
    sb(0, 0, y0 - 3, Bs, 9, Ls - 16, '#2f4a5f'); sb(Ls / 2 - 11, 0, y0 - 3, Bs * 0.7, 9, 8, '#2f4a5f'); sb(Ls / 2 - 4.5, 0, y0 - 3, Bs * 0.38, 9, 5, '#2f4a5f'); sb(-Ls / 2 + 6, 0, y0 - 3, Bs * 0.85, 9, 4, '#2f4a5f');
    sb(0, 0, y0 - 0.3, Bs + 0.06, 0.9, Ls - 16.05, '#8c3b2f');
    for (let u = -Ls / 2 + 22; u < Ls / 2 - 18; u += 6.4) for (let v = -6; v <= 6; v += 2.6) { const n = 1 + Math.floor(R.f() * 3); for (let q = 0; q < n; q++) sb(u, v, y0 + 6 + q * 2.6, 2.45, 2.6, 6, R.pick(CONTAINER_COLS)); }
    sb(-Ls / 2 + 12, 0, y0 + 6, Bs - 2, 10, 9, IW.white); sb(-Ls / 2 + 12, 0, y0 + 13, Bs - 1.6, 1.1, 9.1, IW.win); sb(-Ls / 2 + 9, 0, y0 + 16, 2.4, 5, 2.4, IW.red);
    crane(shipK - 12); crane(shipK + 12);
  }
  // the finish: a container gantry straddling the road, one pair of legs on the land side and one on a pile in the water
  const fk = st.finishIdx;
  for (const du of [-5, 5]) {
    const [lx, lz] = st.posAt(fk + du / DS, -sv, half + 6), ly = gy(lx, lz) - 0.2; box(lx, ly, lz, H[fk], 1.2, 16, 1.2, IW.yellow); solid(lx, lz, H[fk], 1.2, 1.2, 'pole');
    const [rx, rz] = st.posAt(fk + du / DS, sv, half + A + 3.5); box(rx, S.y - 2, rz, H[fk], 1.2, 16 + 2 - S.y + ly, 1.2, IW.yellow); box(rx, S.y - 2, rz, H[fk], 2.6, 2.4, 2.6, IW.concrete2);
  }
  const gTop = gy(...st.posAt(fk, -sv, half + 6)) + 15.8;
  for (const du of [-5, 5]) { const [bx, bz] = st.posAt(fk + du / DS, sv, (A + 3.5 - 6) / 2); box(bx, gTop, bz, H[fk] + Math.PI / 2, 2 * half + A + 12, 1.4, 1.4, IW.yellow); }
  const [hx, hz] = st.posAt(fk, -sv, half + 4); box(hx, gTop - 0.4, hz, H[fk], 5, 3, 11, '#5d6266');
  // a few stacks of containers on the pier and along the quay's land side
  for (let k = S.a + 8; k < S.b - 20; k += 7) {
    const [x, z] = st.posAt(k, -sv, half + R.range(9, 22)); if (!c.occFree(x, z, 4) || !c.roadOK(x, z, 6)) continue;
    const yy = gy(x, z) - 0.05, n = R.int(1, 4), yaw = H[k] + (R.chance(0.3) ? Math.PI / 2 : 0);
    for (let q = 0; q < n; q++) box(x, yy + q * 2.6, z, yaw, 2.45, 2.6, 12, R.pick(CONTAINER_COLS), 0.03);
    solid(x, z, yaw, 2.45, 12, 'container'); c.occAdd(x, z, 6.5);
  }
};
SETPIECES.harbour.reserve = (c) => {
  const { st, half, occAdd } = c, S = st.sea; if (!S) return;
  for (let k = S.a; k <= S.b; k += 2) for (const d of [half + 3, half + 12, half + 28, half + 50, half + 80, half + 120]) { const [x, z] = st.posAt(k, S.side, d); occAdd(x, z, d < half + 8 ? 3.2 : d < half + 20 ? 8 : 18); }
};

/* ---------- the works around it all: sheds, tanks, silos, stacks of containers, lamps, scrap and a few wild birches ---------- */
LANDMARKS.industrial = (c) => {
  const { st, R, N, H, half, gy, crowd } = c, { box, solid, building } = lmTools(c), S = st.sea, at = st.P.at;
  const SW = S || st.water, dry = (x, z) => !SW || gy(x, z) > SW.y + 1.2;
  const free = (x, z, r) => dry(x, z) && c.occFree(x, z, r) && c.roadOK(x, z, r + 2.5);
  const tank = (x, z, r, hh) => {
    const y = gy(x, z) - 0.3, b = c.getB(x, z), cl = col(R.pick(['#e2ded5', '#d4d0c6', '#c9cdd0']));
    b.add(P.cyl8, mkMat(x, y, z, 0, r, hh, r), cl, 0.02, R.f); b.add(P.cone7c, mkMat(x, y + hh, z, 0, r * 1.02, r * 0.25, r * 1.02), col('#9aa0a3'));
    b.add(P.cyl8, mkMat(x, y + hh * 0.35, z, 0, r * 1.01, 0.6, r * 1.01), col(R.pick([IW.red, '#2f5f8a', IW.yellow])));
    for (let q = 0; q < 10; q++) { const a = q * 0.18; b.add(P.box, mkMat(x + Math.cos(a) * (r + 0.3), y + q * hh / 10, z + Math.sin(a) * (r + 0.3), -a, 0.9, 0.12, 0.25), col(IW.dark)); }
    c.addCircle(x, z, r, 'house'); c.occAdd(x, z, r + 3);
  };
  const silo = (x, z) => { const y = gy(x, z) - 0.2, b = c.getB(x, z); for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) b.add(P.box, mkMat(x + ox, y, z + oz, 0, 0.3, 6, 0.3), col(IW.dark));
    b.add(P.cone7c, mkMat(x, y + 3, z, Math.PI, 2.6, 3, 2.6, Math.PI), col('#b8bcbe')); b.add(P.cyl8, mkMat(x, y + 6, z, 0, 2.6, 12, 2.6), col('#c9cdd0'), 0.02, R.f); b.add(P.cone7c, mkMat(x, y + 18, z, 0, 2.7, 1.4, 2.7), col('#9aa0a3'));
    c.addCircle(x, z, 2.6, 'house'); c.occAdd(x, z, 5); };
  const shed = (x, z, yaw, w, d, hh) => { box(x, gy(x, z) - 0.3, z, yaw, w + 8, 0.36, d + 8, R.pick(['#a9a597', '#9f9b8f', '#b3ad9e']), 0.02); building(x, z, yaw, w, d, hh, R.pick(IW.wall), R.pick([IW.roof, '#8c5a44', '#6e7275']), { pitched: R.chance(0.35), pitch: 2.2, win: IW.win }); c.occAdd(x, z, Math.hypot(w, d) / 2 + 2); };
  const stack = (x, z, yaw) => { const y = gy(x, z) - 0.05, n = R.int(1, 4); for (let q = 0; q < n; q++) box(x, y + q * 2.6, z, yaw, 2.45, 2.6, 12, R.pick(CONTAINER_COLS), 0.03); solid(x, z, yaw, 2.45, 12, 'container'); c.occAdd(x, z, 6.5); };
  const lamp = (x, z) => { const y = gy(x, z); c.getB(x, z).add(P.cyl5, mkMat(x, y - 0.2, z, 0, 0.1, 8, 0.1), col('#4a4c4f')); c.getB(x, z, true).add(P.box, mkMat(x, y + 7.7, z, 0, 0.7, 0.2, 0.45), col('#fff1cf')); c.addCircle(x, z, 0.2, 'pole'); c.occAdd(x, z, 0.8); };
  const scrap = (x, z) => { const y = gy(x, z); for (let q = 0; q < 7; q++) c.getB(x, z).add(P.dodec, mkMat(x + R.range(-3, 3), y + R.range(0, 1.6), z + R.range(-3, 3), R.f() * 6, R.range(0.8, 1.8), R.range(0.5, 1.2), R.range(0.8, 1.8), R.f(), R.f()), col(R.pick([IW.rust, '#6b4a3a', '#7d8285', '#5a4a40'])), 0.06, R.f); c.addCircle(x, z, 3.2, 'rock'); c.occAdd(x, z, 4.5); };
  // themes along the road: a stage's own list ([[metres, name], ...]) or Iron Works' order
  const TH = at.themes, theme = TH ? (s) => { let t = TH[0][1]; for (const [s0, n] of TH) if (s >= s0) t = n; return t; } : (s) => s < 700 ? 'works' : s < 1010 ? 'tanks' : s < 1260 ? 'yard' : s < 1460 ? 'scrap' : 'docks';
  // first the big things, set back from the road; then lamps along it; then small things and birches in what is left
  for (let i = 4; i < N - 4; i += 5) for (const side of [1, -1]) {
    const s = i * DS, th = theme(s);
    if (R.chance(0.55)) continue;
    const d = half + R.range(14, 46), [x, z] = st.posAt(i, side, d);
    if (th === 'tanks') { const r = R.range(5, 8.5); if (free(x, z, r + 2)) tank(x, z, r, R.range(7, 12)); }
    else if (th === 'docks') { if (free(x, z, 7)) stack(x, z, H[i] + (R.chance(0.25) ? Math.PI / 2 : 0)); }
    else if (th === 'scrap' && R.chance(0.5)) { if (free(x, z, 5)) scrap(x, z); }
    else if (th === 'hill') { if (R.chance(0.55)) { if (free(x, z, 3)) c.addTree(x, z, R.range(0.9, 1.5), 'decid'); } else if (free(x, z, 4)) { const y = gy(x, z); for (let q = 0; q < 4; q++) c.getB(x, z).add(P.dodec, mkMat(x + R.range(-2, 2), y + R.range(0, 0.8), z + R.range(-2, 2), R.f() * 6, R.range(1, 2.2), R.range(0.7, 1.5), R.range(1, 2.2)), col(R.pick(['#a49f94', '#96918a', '#b3ad9e'])), 0.05, R.f); c.addCircle(x, z, 2.6, 'rock'); c.occAdd(x, z, 4); } }
    else if (R.chance(0.2)) { if (free(x, z, 6)) silo(x, z); }
    else { const w = R.range(14, 26), dd = R.range(12, 22), [bx, bz] = st.posAt(i, side, half + 8 + dd / 2 + R.range(4, 26)); if (free(bx, bz, Math.hypot(w, dd) / 2 + 1)) shed(bx, bz, H[i], w, dd, R.range(6, 11)); }
  }
  for (let i = 6, sd = 1; i < N - 4; i += 16, sd = -sd) { const [x, z] = st.posAt(i, sd, half + 3); if (Math.abs(st.Y[i] - st.YB[i]) < 0.5 && free(x, z, 0.5)) lamp(x, z); }
  // pipe racks along the tank farm: a bent every 4 samples, and the pipes run straight from bent to bent (along the
  // road's curve and slope, each joint meeting the next), half a bay past the last bent of a run. Before, each bent
  // carried its own straight piece at its own height and heading, and they stepped at every bent on a bend or a slope
  const RK = at.racks || [720, 1000], pipe = (a, b, o) => { // from bent a to bent b ({ i, side, y }), o m out from the rack's middle
    const [ax, az] = st.posAt(a.i, a.side, half + 9 + o), [bx, bz] = st.posAt(b.i, b.side, half + 9 + o), ay = a.y + 4.75, by = b.y + 4.75;
    const dx = bx - ax, dy = by - ay, dz = bz - az, h = Math.hypot(dx, dz), L = Math.hypot(h, dy), ux = dx / L, uy = dy / L, uz = dz / L;
    c.getB(ax, az).add(P.cyl8, mkMat(ax - ux * 0.15, ay - uy * 0.15, az - uz * 0.15, Math.atan2(dx, dz), 0.28, L + 0.3, 0.28, Math.atan2(h, dy)), col(o ? IW.pipe : '#b9a48a'));
  };
  for (const side of [1, -1]) {
    let prev = null; const end = (q, dir) => { const e = { i: q.i + dir * 2, side, y: q.y }; for (const o of [-1.1, 0, 1.1]) dir > 0 ? pipe(q, e, o) : pipe(e, q, o); };
    for (let i = sIdx(st, RK[0]); i < sIdx(st, RK[1]); i += 4) {
      const [x, z] = st.posAt(i, side, half + 9); if (!free(x, z, 1.2)) { if (prev) end(prev, 1); prev = null; continue; }
      const y = gy(x, z), q = { i, side, y }; box(x, y - 0.2, z, H[i], 0.3, 4.6, 0.3, IW.dark); box(x, y + 4.2, z, H[i], 3.4, 0.3, 0.3, IW.dark);
      if (prev) for (const o of [-1.1, 0, 1.1]) pipe(prev, q, o); else end(q, -1);
      prev = q;
    }
    if (prev) end(prev, 1);
  }
  for (let n = 0; n < N * 0.9; n++) {
    const i = R.range(4, N - 4), side = R.chance(0.5) ? 1 : -1, d = half + R.range(5, 40), [x, z] = st.posAt(i, side, d);
    if (!free(x, z, 1.2)) continue;
    const r = R.f();
    if (r < 0.22) c.addTree(x, z, R.range(0.7, 1.1), 'decid');
    else if (r < 0.5) { const yy = gy(x, z), nn = R.int(1, 5); for (let q = 0; q < nn; q++) box(x, yy + q * 0.16, z, H[i | 0] + R.range(-.3, .3), 1.2, 0.14, 1.0, '#b08a5a', 0.06); c.occAdd(x, z, 1.2); }
    else if (r < 0.72) { c.getB(x, z).add(P.cyl8, mkMat(x, gy(x, z), z, 0, 0.32, 0.9, 0.32), col(R.pick([IW.red, '#2f5f8a', IW.yellow, '#3d6b52', IW.rust])), 0.05, R.f); c.occAdd(x, z, 0.8); }
    else if (r < 0.85) { const yy = gy(x, z); box(x, yy - 0.1, z, R.f() * 3, R.range(1.5, 3), R.range(0.4, 1), R.range(1.5, 3), R.pick(['#8f8a7e', '#a49f94']), 0.05); c.occAdd(x, z, 2); }
  }
  // the works gate at the start: brick posts and a raised barrier
  { const k = st.startIdx + 14, [ax, az] = st.posAt(k, 1, half + 1.6), [bx, bz] = st.posAt(k, -1, half + 1.6);
    for (const [x, z] of [[ax, az], [bx, bz]]) { box(x, gy(x, z) - 0.3, z, H[k], 1.2, 4.2, 1.2, '#8c5a44'); solid(x, z, H[k], 1.2, 1.2, 'wall'); }
    const [hx, hz] = st.posAt(k + 4, -1, half + 6), hy = gy(hx, hz) - 0.2; box(hx, hy, hz, H[k], 3.2, 2.8, 4, IW.white); box(hx, hy + 1.3, hz, H[k], 3.3, 0.9, 4.1, IW.win); box(hx, hy + 2.8, hz, H[k], 3.8, 0.3, 4.6, '#5d6266'); solid(hx, hz, H[k], 3.2, 4, 'house');
    const [px, pz] = st.posAt(k, -1, half + 1.6); c.getB(px, pz).add(P.box, mkMat(px, gy(px, pz) + 1.2, pz, H[k], 0.18, 6.5, 0.18, 0, 0.15), col(IW.red)); }
  /* the opening used to be bare ground: a loading yard on both sides of the works road up to the ramp, then yard
     clutter in every free spot the camera sees along the whole stage (flTools/flFill in c3_florida) */
  const T = flTools(c);
  const lorry = (x, z, yaw) => {
    const y = gy(x, z) - 0.05, cab = R.pick([IW.red, '#2f5f8a', IW.yellow, IW.white, '#3d6b52']), P2 = (u, v) => [x + Math.sin(yaw) * u + Math.cos(yaw) * v, z + Math.cos(yaw) * u - Math.sin(yaw) * v];
    const [cx, cz] = P2(5.6, 0); box(cx, y + 0.9, cz, yaw, 2.4, 2.4, 2.2, cab); box(cx, y + 2.2, cz, yaw, 2.42, 0.8, 1.2, IW.win);
    box(x, y + 1.1, z, yaw, 2.5, 3.0, 10.5, R.pick([IW.white, '#d4d0c6', '#2f5f8a', IW.rust]), 0.03); box(x, y + 0.6, z, yaw, 2.2, 0.5, 12.5, IW.dark);
    for (const u of [-4, -2.8, 5.4]) for (const v of [-1.1, 1.1]) { const [wx, wz] = P2(u, v); c.getB(wx, wz).add(P.cyl8, mkMat(wx, y + 0.5, wz, yaw + Math.PI / 2, 0.5, 0.36, 0.5, 0, Math.PI / 2), col('#222')); }
    solid(x, z, yaw, 2.6, 13); c.occAdd(x, z, 7);
  };
  const forklift = (x, z, yaw) => { const y = gy(x, z); box(x, y + 0.3, z, yaw, 1.3, 1.1, 2.2, IW.yellow); box(x, y + 1.4, z, yaw, 1.2, 1.0, 1.0, '#2a2928'); const [fx, fz] = [x + Math.sin(yaw) * 1.4, z + Math.cos(yaw) * 1.4]; box(fx, y, fz, yaw, 1.0, 2.6, 0.12, IW.dark); for (let q = 0; q < 3; q++) box(fx + Math.sin(yaw) * 0.8, y + 0.15 + q * 0.16, fz + Math.cos(yaw) * 0.8, yaw, 1.2, 0.14, 1.0, '#b08a5a'); c.occAdd(x, z, 2.2); };
  const yardEnd = sIdx(st, 262);
  for (let i = st.startIdx - 8; i < yardEnd; i += 5) for (const side of [1, -1]) {
    // asphalt aprons right up to the kerb, loading bays facing the road behind them
    const [ax, az] = st.posAt(i, side, half + 9); if (dry(ax, az)) box(ax, gy(ax, az) - 0.25, az, H[i], 14, 0.3, DS * 5.1, i % 2 ? '#8f8b80' : '#96928a', 0.02);
    const r = R.f(), d = half + R.range(6.5, 10), [x, z] = st.posAt(i, side, d); if (!free(x, z, 3)) continue;
    if (r < 0.32) lorry(x, z, H[i] + side * Math.PI / 2 + R.range(-.1, .1));
    else if (r < 0.55) stack(x, z, H[i] + (R.chance(0.5) ? Math.PI / 2 : 0));
    else if (r < 0.72) forklift(x, z, R.f() * TAU);
    else if (r < 0.86) { const nn = R.int(2, 6); for (let q = 0; q < nn; q++) box(x + R.range(-1.5, 1.5), gy(x, z) + R.int(0, 2) * 0.16, z + R.range(-1.5, 1.5), H[i] + R.range(-.2, .2), 1.2, 0.14, 1.0, '#b08a5a', 0.06); c.occAdd(x, z, 2.4); }
    else { for (let q = 0; q < 6; q++) c.getB(x, z).add(P.cyl8, mkMat(x + (q % 3) * 0.7 - 0.7, gy(x, z), z + (q > 2 ? 0.7 : 0), 0, 0.32, 0.9, 0.32), col(R.pick([IW.red, '#2f5f8a', IW.yellow, '#3d6b52'])), 0.05, R.f); c.occAdd(x, z, 2); }
  }
  for (let i = st.startIdx - 8; i < yardEnd; i += 6) for (const side of [1, -1]) { const w = R.range(18, 30), dd = R.range(12, 18), [bx, bz] = st.posAt(i, side, half + 16 + dd / 2 + R.range(0, 6)); if (free(bx, bz, Math.hypot(w, dd) / 2 + 1)) shed(bx, bz, H[i], w, dd, R.range(7, 12)); }
  for (const k of [st.startIdx + 30, st.startIdx + 70, yardEnd - 20]) for (const sv of [1, -1]) crowd(k, sv, half + 3, half + 6, 4, 8);
  flFill(c, T, 2, N - 2, 42, 3.2, (x, z, w, d, i) => {
    if (!dry(x, z)) { c.occAdd(x, z, 1); return; }
    const r = R.f(), y = gy(x, z);
    if (r < 0.3) { const nn = R.int(1, 4); for (let q = 0; q < nn; q++) box(x, y + q * 0.16, z, H[i | 0] + R.range(-.3, .3), 1.2, 0.14, 1.0, '#b08a5a', 0.06); c.occAdd(x, z, 1.2); }
    else if (r < 0.48) { c.getB(x, z).add(P.cyl8, mkMat(x, y, z, 0, 0.32, 0.9, 0.32), col(R.pick([IW.red, '#2f5f8a', IW.yellow, '#3d6b52', IW.rust])), 0.05, R.f); c.occAdd(x, z, 0.8); }
    else if (r < 0.6) { box(x, y - 0.1, z, R.f() * 3, R.range(1, 2.2), R.range(0.6, 1.2), R.range(1, 2.2), R.pick(['#8f8a7e', '#a49f94', '#9a8a6a']), 0.05); c.occAdd(x, z, 1.6); }
    else if (r < 0.75) { T.sawgrass(x, z, R.range(0.6, 0.9)); c.occAdd(x, z, 1); }
    else if (r < 0.85) { box(x, y - 0.27, z, R.f() * 3, R.range(1.5, 3.5), 0.3, R.range(1.5, 3.5), '#6f6d68', 0.03); c.occAdd(x, z, 1.5); }
    else if (r < 0.9) c.addTree(x, z, R.range(0.6, 0.95), 'decid'); else c.occAdd(x, z, 1.2);
  });
};

/* ============================================================
   Carrier Run: the second industrial drawn map. It passes over and under itself (gen.at.layers: decks from b_stage),
   has shortcuts, a harbour of water areas, and two kinds of mover (the crane's containers, the carrier's jets).
   Where things go comes from the stage's gen.at (canyon, crane, carrier, carpark, hall, drop).
   ============================================================ */
// a shortcut's raised stretches (where it runs above the ground): fn(i, x, z, ground, top) every `step` samples
// every deck: a striped parapet each side, its colliders only at the deck's own height (the road below runs on under
// it), in the deck's group so it fades with the deck
SETPIECES.bridges = (c) => {
  const { st, half, W } = c, Y = st.Y, H = st.H, dw = st.P.at.deckWalk;
  for (const d of W.decks || []) {
    if (d.hall) continue;
    const b = new Batch(), conc = col(IW.concrete), yel = col(IW.yellow), drk = col(IW.dark);
    if (dw) { // a shoulder dw wide each side (a walk: gen.at.deckWalk), a steel railing on its edge, the collider just outside
      const add = (x, y, z, yaw, sx, sy, sz, cl, rx = 0) => b.add(P.box, mkMat(x, y, z, yaw, sx, sy, sz, rx), col(cl));
      for (const sv of [1, -1]) iwStrip(b, st, d.a, d.b, sv, half - 0.1, half + dw + 0.1, (k) => Y[k] - 0.03, (k) => Y[k] - 1.3, IW_RAIL.shoulder);
      for (let k = d.a; k <= d.b; k++) for (const sv of [1, -1]) {
        if (k < d.b) { const [x0, z0] = st.posAt(k, sv, half + dw + 0.05), [x1, z1] = st.posAt(k + 1, sv, half + dw + 0.05); iwRailing(add, x0, z0, x1, z1, Y[k], Y[k + 1], k); }
        const [cx, cz] = st.posAt(k, sv, half + dw + 0.4); c.addBox(cx, cz, 0.35, DS * 0.55, H[k], 'wall', [Y[k] - 0.6, Y[k] + 1.6]);
      }
    } else for (let k = d.a; k < d.b; k++) for (const sv of [1, -1]) {
      const [x, z] = st.posAt(k + 0.5, sv, half + 0.45), y = (Y[k] + Y[k + 1]) / 2;
      b.add(P.box, mkMat(x, y - 1.3, z, H[k], 0.5, 2.2, DS * 1.08), conc);
      b.add(P.box, mkMat(x, y + 0.9, z, H[k], 0.54, 0.08, DS), (k >> 1) % 2 ? yel : drk);
      c.addBox(x, z, 0.25, DS * 0.55, H[k], 'wall', [y - 0.6, y + 1.6]);
    }
    const mat = MAT.vc.clone(); mat.transparent = true;
    const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = true; d.group.add(m); d.mats.push(mat);
  }
  // raised road that isn't a deck (a ramp up to a jump over the road): a pair of piers with a cap beam every
  // PIER.every samples down to the ground, none on another stretch of the road; before, it
  // floated over the yard on its two thin side strips
  if (dw) {
    const { box } = lmTools(c), conc = IW.concrete2, isDeck = (k) => st.over && st.over[k] >= 0;
    const clear = (x, z, k) => { for (let j = 0; j < st.N; j += 2) if (Math.abs(j - k) > 30 && Math.hypot(st.X[j] - x, st.Z[j] - z) < half + 1.6 && Y[j] < Y[k] - 2) return false; return true; };
    const inGap = (k) => st.gaps.some(g => k >= g.a - 1 && k <= g.b), raised = (k) => !inGap(k) && !isDeck(k) && Y[k] - c.gy(...st.posAt(k, 1, 0)) > PIER.rise;
    // a short deck (a jump's lip or landing over the road, which never fades) gets piers under both edges at each sample
    for (const d of W.decks || []) if (!d.hall && d.b - d.a < DECK_FADE_MIN) for (let k = d.a; k <= d.b; k++) for (const sv of [1, -1]) {
      const [px, pz] = st.posAt(k, sv, half - 0.2); if (!clear(px, pz, k)) continue;
      const g = c.gy(px, pz) - 0.3; if (Y[k] - 1.3 - g < 1) continue;
      box(px, g, pz, H[k], 1.1, Y[k] - 1.3 - g, 1.1, conc); c.addBox(px, pz, 0.55, 0.55, H[k], 'pole', [g, Y[k] - 1.3]);
    }
    // a longer deck (it fades as you pass under it) stands on piers right beside the road it crosses: one under each
    // of its edges either side of that road, BRIDGE_PIER.gap m from its centre, a cap beam along the road between each
    // pair. Before, it spanned 28 m from the piers of its raised approach, nothing beside the road under it
    const CP = st.P.at.carpark, nearCarPark = (d) => CP && Math.hypot(st.X[d.a] - CP.x, st.Z[d.a] - CP.z) < CP.r + 15; // (its spiral has columns of its own)
    for (const d of W.decks || []) if (!d.hall && d.b - d.a >= DECK_FADE_MIN && !nearCarPark(d)) {
      const lo = Math.max(0, d.u0 - 15), hi = Math.min(st.N - 1, d.u1 + 15), lat = (x, z) => { // across the road below, at its nearest sample
        let j = lo, bd = 1e9; for (let q = lo; q <= hi; q++) { const e = (st.X[q] - x) ** 2 + (st.Z[q] - z) ** 2; if (e < bd) { bd = e; j = q; } }
        const [ax, az] = st.posAt(j, 1, 0), [bx, bz] = st.posAt(j, 1, 1); return (x - ax) * (bx - ax) + (z - az) * (bz - az);
      };
      const gap = half + BRIDGE_PIER.gap;
      for (const sl of [1, -1]) {
        const ps = [];
        for (const sv of [1, -1]) {
          let prev = null;
          for (let k = d.a - 3; k <= d.b + 3; k += 0.1) {
            const [x, z] = st.posAt(k, sv, half - 0.6), l = lat(x, z) - sl * gap;
            if (prev && Math.sign(l) !== Math.sign(prev.l)) { const f = prev.l / (prev.l - l), kk = prev.k + 0.1 * f, i = Math.floor(kk), yy = Y[i] + (Y[Math.min(i + 1, st.N - 1)] - Y[i]) * (kk - i); ps.push({ x: prev.x + (x - prev.x) * f, z: prev.z + (z - prev.z) * f, top: yy - 1.3, h: H[i] }); break; }
            prev = { k, l, x, z };
          }
        }
        for (const p of ps) { const g = c.gy(p.x, p.z) - 0.3; if (p.top - g < 1) continue; box(p.x, g, p.z, p.h, 1.2, p.top - g, 1.2, conc); c.addBox(p.x, p.z, 0.6, 0.6, p.h, 'pole', [g, p.top]); }
        if (ps.length === 2) { const [p, q] = ps, L = Math.hypot(q.x - p.x, q.z - p.z), top = Math.min(p.top, q.top); box((p.x + q.x) / 2, top - 1, (p.z + q.z) / 2, Math.atan2(q.x - p.x, q.z - p.z), 1.3, 1, L + 1.2, conc); }
      }
    }
    for (let k = 0; k < st.N - 1; k++) if (raised(k)) {
      const [x, z] = st.posAt(k, 1, 0);
      if (k % PIER.every) continue;
      const ps = [-1, 1].map(sv => st.posAt(k, sv, half - 1)); if (!ps.every(([px, pz]) => clear(px, pz, k))) continue;
      for (const [px, pz] of ps) { const g = c.gy(px, pz) - 0.3; box(px, g, pz, H[k], 1.3, Y[k] - 1.3 - g, 1.3, conc); c.addBox(px, pz, 0.65, 0.65, H[k], 'pole', [g, Y[k] - 1.3]); }
      box(x, Y[k] - 2.2, z, H[k], 2 * half + 1, 0.9, 1.6, conc); // the cap beam
    }
  }
  // stretches the stage asks to wall in (gen.at.walls: [[s0, s1], ...]): concrete with a striped parapet
  for (const [s0, s1, flare] of st.P.at.walls || []) iwSideWalls(c, sIdx(st, s0), sIdx(st, s1), dw ? { rail: dw, flare } : { parapet: 0.9, flare });
  // a jump over another stretch of the road: concrete abutments under its take-off and landing edges
  const { box } = lmTools(c);
  for (const g of st.gaps) {
    if (!g.open) continue;
    const m = (g.a + g.b) >> 1; if (Y[m] - st.YB[m] < 5) continue;
    for (const [k, dir] of [[g.a, 1], [g.b, -1]]) { const [x, z] = st.posAt(k + dir * 0.3, 1, 0), y0 = st.YB[m] - 1; box(x, y0, z, H[k], 2 * half + 3.4, Y[k] - 0.05 - y0, 1.0, IW.concrete2, 0.02); }
  }
};

// the container canyon: stacks two to four high along both sides
SETPIECES.containerYard = (c) => {
  const { st, half, gy, R } = c, { box, solid } = lmTools(c), at = st.P.at, H = st.H;
  if (at.canyon) {
    const [a, b] = at.canyon.map(s => sIdx(st, s));
    for (let k = a; k < b; k += 6) for (const sv of [1, -1]) for (const d of [half + 3.3, half + 6.2]) {
      const [x, z] = st.posAt(k, sv, d);
      if (!c.roadOK(x, z, d - half - 1.5) || !c.occFree(x, z, 1)) continue;
      const n = d < half + 4 ? R.int(2, 4) : R.int(3, 5), yy = gy(x, z) - 0.05;
      for (let q = 0; q < n; q++) box(x, yy + q * 2.6, z, H[k] + R.range(-0.03, 0.03), 2.45, 2.6, 12, R.pick(CONTAINER_COLS), 0.03);
      solid(x, z, H[k], 2.45, 12, 'container'); c.occAdd(x, z, 6);
    }
  }
};
SETPIECES.containerYard.reserve = (c) => {
  const { st, half, occAdd } = c, at = st.P.at; if (!at.canyon) return;
  const [a, b] = at.canyon.map(s => sIdx(st, s));
  for (let k = a; k < b; k += 2) for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 8); occAdd(x, z, 5); }
};

// the crane over the pit: a gantry straddling the road, three containers hanging still on its cables high above the
// flight path (scenery only: nothing moves into the road)
SETPIECES.craneLift = (c) => {
  const { st, half, gy } = c, { box, solid } = lmTools(c), at = st.P.at, H = st.H, Y = st.Y;
  const g = st.gaps.find(q => q.trench && Math.abs(q.a * DS - at.crane) < 4); if (!g) return;
  const m = (g.a + g.b) / 2, h = H[Math.round(m)], [cx, cz] = st.posAt(m, 1, 0), base = Y[g.a], beamY = base + 18;
  for (const du of [-10, 10]) for (const sv of [1, -1]) { const [x, z] = st.posAt(m + du / DS, sv, half + 5), yy = gy(x, z) - 0.3; box(x, yy, z, h, 1.4, beamY - yy, 1.4, IW.yellow); solid(x, z, h, 1.4, 1.4, 'pole'); }
  for (const sv of [1, -1]) { const [x, z] = st.posAt(m, sv, half + 5); box(x, beamY, z, h, 1.5, 1.8, 21.4, IW.yellow); }
  for (const du of [-10, 0, 10]) { const [x, z] = st.posAt(m + du / DS, 1, 0); box(x, beamY + (du ? 0 : 1.8), z, h + Math.PI / 2, 2 * half + 11.4, du ? 1.8 : 0.9, du ? 1.5 : 3, du ? IW.yellow : '#5d6266'); }
  for (const sv of [1, -1]) for (let k = 0; k < 4; k++) { const [x, z] = st.posAt(g.a - 6 - k * 6, sv, half + 1.6); box(x, gy(x, z) - 0.2, z, 0, 0.12, 1.6, 0.12, IW.dark); box(x, gy(x, z) + 1.3, z, H[g.a], 1.2, 0.45, 0.06, k % 2 ? IW.dark : IW.yellow); }
  iwSideWalls(c, g.a - 11, g.a, {}); iwSideWalls(c, g.b, g.b + 33, {});
  const hang = base + 7.5;
  [-3.3, 0, 3.3].forEach((lat, n) => {
    const [px, pz] = st.posAt(m, 1, lat), cs = Math.cos(h), sn = Math.sin(h), loc = (lx, lz) => [px + lx * cs + lz * sn, pz - lx * sn + lz * cs];
    box(px, hang, pz, h, 2.45, 2.6, 6.1, CONTAINER_COLS[(n * 2) % CONTAINER_COLS.length], 0.03);
    for (let q = -2; q <= 2; q++) for (const sx of [-1.24, 1.24]) { const [x, z] = loc(sx, q * 1.2); box(x, hang + 0.25, z, h, 0.06, 2.1, 0.12, '#2b2c2d'); }
    box(px, hang + 2.6, pz, h, 2.2, 0.3, 5.6, IW.dark);
    for (const sz of [-2, 2]) { const [x, z] = loc(0, sz); box(x, hang + 2.9, z, h, 0.09, beamY - hang - 2.9, 0.09, '#2a2928'); }
  });
};
SETPIECES.craneLift.reserve = (c) => {
  const { st, half, occAdd } = c, g = st.gaps.find(q => q.trench); if (!g) return;
  for (let k = g.a - 14; k <= g.b + 14; k += 2) for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 5); occAdd(x, z, 4.5); }
};

// the aircraft carrier: a grey hull in the basin, its flight deck (a placed pad) with markings, the island, deck tractors
// beside the road's S, a landing ramp at the stern and a ski-jump at the bow; two jets launch from catapults beside the
// road on a timetable (movers), the jetty ramp leads up to it and a ramp on the quay takes the landing from its bow
SETPIECES.carrier = (c) => {
  const { st, half, gy, R, W } = c, { box } = lmTools(c), at = st.P.at, CR = at.carrier; if (!CR) return;
  const pd = st.pads.find(p => p.kind === 'deck'), dY = pd.y, zc = CR.z, wd = pd.hx, wy = st.water.y, Y = st.Y, H = st.H, PI2 = Math.PI / 2;
  const hull = '#6e767c', deck = '#4a4e52';
  // the hull, its waterline and the bow's taper
  box((CR.x0 + 14 + CR.x1) / 2, wy - 6, zc, PI2, 2 * wd - 2, dY - 0.06 - (wy - 6), CR.x1 - CR.x0 - 14, hull, 0.02);
  box((CR.x0 + 14 + CR.x1) / 2, wy - 0.3, zc, PI2, 2 * wd - 1.9, 0.9, CR.x1 - CR.x0 - 14.1, '#8c3b2f');
  for (const [dx, w] of [[3, 0.75], [8, 0.5], [12, 0.3]]) box(CR.x0 + 14 - dx, wy - 6, zc, PI2, (2 * wd - 2) * w, dY - 0.06 - (wy - 6), 5.2, hull, 0.02);
  // the flight deck: dark, with a white centre line, yellow catapult tracks and landing markings
  box((CR.x0 + CR.x1) / 2, dY - 0.3, zc, PI2, 2 * wd, 0.28, CR.x1 - CR.x0, deck);
  for (const jz of CR.jets) for (let x = CR.x0 + 6; x < CR.x1 - 40; x += 8) box(x, dY - 0.03, jz, PI2, 0.35, 0.04, 5, IW.yellow);
  for (let x = CR.x0 + 4; x < CR.x1; x += 10) box(x, dY - 0.03, zc - wd + 1.2, PI2, 0.3, 0.04, 6, IW.white), box(x, dY - 0.03, zc + wd - 1.2, PI2, 0.3, 0.04, 6, IW.white);
  // the island on the port side, aft: a tower with a bridge band, a mast and a radar
  const ix = CR.x1 - 30, iz = zc - wd + 5;
  box(ix, dY - 0.05, iz, PI2, 8, 15, 24, '#7d868c', 0.02); box(ix, dY + 11, iz, PI2, 8.3, 1.6, 24.3, IW.win); box(ix + 4, dY + 15, iz, 0, 0.8, 9, 0.8, '#5d6266'); box(ix + 4, dY + 22, iz, 0.4, 4, 0.5, 1.2, '#9aa0a3');
  c.addBox(ix, iz, 4.2, 12.2, PI2, 'house', [dY - 1, dY + 16]);
  // deck tractors on the inside of the road's S (they are why it swerves), at deck height only
  for (let k = sIdx(st, CR.s0) + 20; k < sIdx(st, CR.s1) - 20; k += 2) {
    if (Math.abs(st.K[k]) < 1 / 120 || k % 8) continue;
    const sv = st.K[k] > 0 ? 1 : -1, [x, z] = st.posAt(k, sv, half + 4); box(x, dY, z, H[k], 1.8, 1.2, 3, IW.yellow); box(x, dY + 1.2, z, H[k], 1.4, 0.8, 1.2, '#2a2928');
    c.addBox(x, z, 1, 1.6, H[k], 'house', [dY - 1, dY + 2.5]);
  }
  // the ramps: the jetty climbs on piers to the lip, the stern's landing ramp and the bow's ski-jump stand on the deck
  const lip = sIdx(st, CR.s0), bow = sIdx(st, CR.s1);
  iwSideWalls(c, sIdx(st, at.level[0].s0), lip, {});
  for (let k = sIdx(st, at.level[0].s0); k <= lip; k += 8) for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 2.6); box(x, wy - 4, z, 0, 1.2, st.Y[k] - (wy - 4), 1.2, IW.concrete2); }
  for (const [k0, k1] of [[lip + 10, lip + 40], [bow - 16, bow]]) for (const sv of [1, -1]) { // its sides, one strip each (as iwEdges)
    let r0 = -1; const run = (k) => { if (r0 >= 0 && k > r0) iwStrip(c.getB(...st.posAt((r0 + k) >> 1, sv, half + 0.9)), st, r0, k, sv, half, half + 1.8, (q) => Y[q] - 0.02, () => dY - 0.05, '#5d6266'); r0 = -1; };
    for (let k = k0; k <= k1; k++) { if (Y[k] - dY < 0.15) { run(k - 1); continue; } R.f(); if (r0 < 0) r0 = k; }
    run(k1);
  }
  const land = st.gaps.find(g => g.a === bow); if (land) iwSideWalls(c, land.b, land.b + 60, {});
  // flight ops: the starboard catapult line launches a jet every CR_AIR.per seconds and its next jet lands on the
  // arrestor wires at the stern and rolls to a stop at the catapult (a silver-pace driver sees a landing beside the
  // jetty and a launch on the deck); the port line launches with you (below), its next jet up from the hangar on a
  // deck-edge lift (movers: touching one is a crash)
  W.movers = W.movers || [];
  const A = CR_AIR, xs = CR.x1 - A.stop, xt = CR.x1 - 2, dec = A.vLand * A.vLand / (2 * (xt - xs)), tStop = A.tDown + A.vLand / dec;
  const lift = new Batch(); lift.add(P.box, mkMat(0, -0.25, 0, 0, 12, 0.26, 15.8), col(deck)); // the deck-edge lift, outboard on the port side
  for (const sz of [-7.7, 7.7]) lift.add(P.box, mkMat(0, 0.02, sz, 0, 12, 0.02, 0.4), col(IW.yellow));
  const LX = CR.x1 - A.own.lift, LZ = zc - wd - 5.9; // (a little proud of the hull, aft of the island)
  const liftMesh = new THREE.Mesh(lift.geometry(), MAT.vc); W.group.add(liftMesh);
  for (const dx of [6, 12, 18]) box(xt - dx, dY - 0.03, CR.jets[1], PI2, 12, 0.05, 0.12, '#2a2928'); // the arrestor wires
  // the port line (on your right as you come aboard) is yours: its jet stands parked on the catapult as you land and
  // runs down the deck so that it lifts off past the bow just after you jump off it (ownJetStep in g4_extras steers its
  // run by your speed and keeps where it was, frame by frame, in line.own.runs, so a replay sees the same); the lift
  // then brings the next one up
  const run = (ph, jz) => { // the catapult run: off the bow, then a climb
    const x = xs - 0.5 * A.acc * ph * ph, over = Math.max(0, CR.x0 - x);
    if (over > 600) return null;
    return { x, y: dY + over * 0.22, z: jz, ry: -PI2, rx: -0.22 * Math.min(1, over / 25) };
  };
  CR.jets.forEach((jz, n) => {
    const lands = n === 1, base = paceTime(CR.s0 + 25) + (lands ? A.landOff : 0);
    // the starboard line's timetable starts at base (a silver-pace driver sees a landing as they leave the jetty) until
    // landStep (g4_extras) times it to your own run: line.sync [{ at, t0 }], each from clock `at` on (a replay reads it)
    const line = { z: jz, lands, sync: [], t0: (t) => { let v = base; for (const q of line.sync) if (q.at <= t) v = q.t0; return v; } };
    const xo = CR.x1 - A.own.back; // (clear of the island, which hid it from the camera behind you)
    if (!lands) line.own = { runs: [], xs: xo, x0: CR.x0, at: (t) => ownRun(line.own, t) };
    // seconds into the port line's launch at t, or -1 while its jet stands parked
    const ownPh = (t) => { const r = line.own.at(t); return !r || t - r.t0 >= ownReady() ? -1 : t - r.t0; };
    // the next jet: up on the deck-edge lift, then it taxis to the catapult along a smooth S (heading along it), facing
    // the bow again as it gets there
    const taxi = (u) => {
      const e = smoothstep(0, 1, u), q = 1 - e, P0 = [LX, LZ], C1 = [LX - 6, LZ], C2 = [xo + 24, jz], P1 = [xo, jz];
      const at = (i) => q * q * q * P0[i] + 3 * q * q * e * C1[i] + 3 * q * e * e * C2[i] + e * e * e * P1[i];
      const d = (i) => 3 * q * q * (C1[i] - P0[i]) + 6 * q * e * (C2[i] - C1[i]) + 3 * e * e * (P1[i] - C2[i]);
      return { x: at(0), y: dY, z: at(1), ry: Math.atan2(d(0), d(1)) };
    };
    const pose = (t) => {
      if (!lands) {
        const ph = ownPh(t);
        if (ph < 0) return { x: xo, y: dY, z: jz, ry: -PI2 }; // parked, ready on the catapult
        if (ph < A.tGone) { const x = ownX(line.own, t), over = Math.max(0, CR.x0 - x); return over > 600 ? null : { x, y: dY + over * 0.22, z: jz, ry: -PI2, rx: -0.22 * Math.min(1, over / 25) }; }
        if (ph < A.tLift) return null;
        if (ph < A.tLift + 3) return { x: LX, y: dY - 6 * (1 - smoothstep(A.tLift, A.tLift + 3, ph)), z: LZ, ry: -PI2 }; // the next one up on the lift
        return taxi((ph - A.tLift - 3) / A.own.taxi);
      }
      const ph = (((t - line.t0(t)) % A.per) + A.per) % A.per;
      if (ph < A.tGone) return run(ph, jz);
      if (ph < A.tDown - A.tApp) return null;
      if (ph < A.tDown) { const d = A.vLand * (A.tDown - ph); return { x: xt + d, y: dY + d * A.glide, z: jz, ry: -PI2, rx: -0.1 }; } // on the glide path
      if (ph < tStop) { const u = ph - A.tDown; return { x: xt - A.vLand * u + 0.5 * dec * u * u, y: dY, z: jz, ry: -PI2, rx: 0 }; } // trapped by the wires (level again after the glide path's pitch)
      return { x: xs, y: dY, z: jz, ry: -PI2, rx: 0 };
    };
    W.movers.push({ mesh: airJet(c, 'hornet'), box: { hx: 5.1, hy: 1.6, hz: 7.7 }, boxes: JET_BOX.hornet, msg: 'Hit by a jet', pose, line, jet: true }); // (box: its span and length; boxes: its shape, what a car touches, moverAt)
    if (!lands) W.movers.push({ mesh: liftMesh, pose: (t) => { // the lift: down empty after a launch, up again with the next jet
      const ph = ownPh(t), down = ph < 0 ? 0 : ph < A.tGone ? smoothstep(1, 4, ph) : ph < A.tLift ? 1 : 1 - smoothstep(A.tLift, A.tLift + 3, ph);
      return { x: LX, y: dY - 6 * down, z: LZ, ry: -PI2 };
    } });
  });
  // two more jets parked on the starboard side, nose in at an angle as on every carrier, on a sponson (the deck carried
  // out beyond the starboard catapult line, so the jets landing and launching on it pass clear of them); scenery with
  // a collider at deck height
  const SP = A.parked, sz0 = zc + wd, spx = (SP.x[0] + SP.x[1]) / 2;
  box(CR.x1 - spx, dY - 0.3, sz0 + SP.w / 2 - 0.5, PI2, SP.w + 1, 0.28, SP.x[1] - SP.x[0] + 24, deck);
  box(CR.x1 - spx, dY - 3.2, sz0 + SP.w / 2 - 1.5, PI2, SP.w - 1, 2.9, SP.x[1] - SP.x[0] + 22, hull, 0.02);
  for (let x = SP.x[0] - 10; x <= SP.x[1] + 10; x += 10) box(CR.x1 - x, dY - 0.03, sz0 + SP.w - 1.2, PI2, 0.3, 0.04, 6, IW.white); // its edge line
  for (const dx of SP.x) {
    const m = airJet(c, 'delta'), x = CR.x1 - dx, z = sz0 + SP.z, ry = -PI2 - SP.yaw; m.position.set(x, dY, z); m.rotation.set(0, ry, 0);
    m.matrixAutoUpdate = false; m.updateMatrix(); jetBoxes(c, 'delta', x, z, ry, dY); // (its shape: off the starboard line)
  }
  // more jets that the runtime flies (airStep in g4_extras), gear up: two raptors over the grid at the start, two deltas over the
  // car near the carrier, and two more for the banked turn over the bend before the jetty (its own, so it never takes a pass's)
  { // the afterburner's two materials, drawn once (tiny, never culled) so they compile under the loading sheet, not at the first launch
    const F = jetFlame(), pw = new THREE.Group(); for (const m of [new THREE.Mesh(F.outer, F.mo), new THREE.Mesh(F.core, F.mc)]) { m.frustumCulled = false; pw.add(m); }
    pw.position.set(CR.x1 - 30, dY - 2, zc); pw.scale.setScalar(1e-3); W.group.add(pw);
  }
  W.air = { CR, dY, island: { x: ix, z: iz, hx: 18, hz: 10, top: dY + 26 }, jets: ['raptor', 'raptor', 'delta', 'delta', 'delta', 'delta'].map((ty) => { const m = airJet(c, ty, { gear: false }); m.visible = false; return m; }), ev: null, heard: new Set(), lastT: -1e9 };
};
// the carrier's fighters (Hanno picked three of the mockups, 2026-12-05): lofted like the hangar's transport (dkTube,
// dkWing, dkSlab in c7_desert), each built into a Batch in its own frame (x across, y up from the deck, its wheels at 0,
// z forward: the nose at about +7.7, the nozzles at about -7.4). Each returns where its afterburners sit (flames
// [[x, y, z], ...]) and their radius (r). o.gear false: no landing gear (a jet in the air)
//   hornet  twin engines, twin fins canted out, LEX strakes, a trapezoid wing, wingtip missiles (a Hornet type): the
//           carrier's own, on the catapults and landing
//   raptor  a slim chined nose, a broad flat body with two engine humps, a diamond wing, big canted fins, flat nozzles
//           (an F-22 type): the passes over you and the hangar
//   delta   a slim body, canards, a big delta, one tall fin (a Rafale type): parked on the sponson and in the hangar
const JET_TYPES = (() => {
  const PI = Math.PI, I = new THREE.Matrix4();
  const kit = (b) => {
    const L = new THREE.Matrix4();
    return {
      tube: (rings, cl, a0 = 0, a1 = 2 * PI, n = 12) => b.add(dkTube(rings, a0, a1, n), I, col(cl)),
      slab: (c, cl) => b.add(dkSlab(c), I, col(cl)),
      wing: (root, tip, x0, x1, y0, y1, th0, th1, cl, axis) => b.add(dkWing(root, tip, x0, x1, y0, y1, th0, th1, axis), I, col(cl)),
      put: (proto, x, y, z, sx, sy, sz, cl, ry = 0, rx = 0, rz = 0) => { L.copy(mkMat(x, y, z, ry, sx, sy, sz, rx, rz)); b.add(proto, L, col(cl)); },
    };
  };
  // a fin canted out by its tip's lateral offset: root chord at height h0 on x0, tip chord at h1 on x1 (both sides)
  const fins = (K, root, tip, h0, h1, x0, x1, th, cl) => { for (const sd of [-1, 1]) K.wing(root, tip, h0, h1, sd * x0, sd * x1, th, th * 0.45, cl, 'y'); };
  const wings = (K, root, tip, x0, x1, y0, y1, th0, th1, cl) => { for (const sd of [-1, 1]) K.wing(root, tip, sd * x0, sd * x1, y0, y1, th0, th1, cl); };
  // gear: a nose leg with two wheels, two main legs with a wheel each
  const gear = (K, zn, xm, zm, yb, cl, tyre) => {
    K.put(P.boxC, 0, yb / 2 + 0.2, zn, 0.14, yb - 0.2, 0.14, cl); for (const x of [0.2, -0.32]) K.put(P.cyl8, x, 0.28, zn, 0.28, 0.12, 0.28, tyre, 0, 0, PI / 2);
    for (const sd of [-1, 1]) { K.put(P.boxC, sd * xm, yb / 2 + 0.25, zm, 0.16, yb - 0.3, 0.16, cl); K.put(P.cyl8, sd * xm + (sd > 0 ? 0.11 : -0.11) + 0.12 * sd, 0.4, zm, 0.4, 0.24, 0.4, tyre, 0, 0, PI / 2); }
  };
  // a missile on a wingtip rail (white, a dark nose), along z from z0
  const missile = (K, x, y, z0, cl) => { K.put(P.cyl8, x, y, z0, 0.09, 2.6, 0.09, cl, 0, PI / 2); K.put(P.cone7c, x, y, z0 + 2.6, 0.09, 0.3, 0.09, '#2a2b2c', 0, PI / 2); };
  const nozzle = (K, x, y, z, r, len, cl) => { K.tube([[z, r, y, x], [z - len * 0.4, r * 1.04, y, x], [z - len, r * 0.92, y, x]], cl, 0, 2 * PI, 12); K.tube([[z - len + 0.02, r * 0.88, y, x], [z - len + 0.15, 0.02, y, x]], '#1a1b1c', 0, 2 * PI, 12); };

  /* A: twin-engine, twin canted fins, LEX strakes, trapezoid wing (a Hornet type). Two-tone grey, black fin tips with
     a pale band (no orange: it read as a glowing nozzle on a parked jet) */
  function hornet(b, o = {}) {
    const K = kit(b), y = 1.55, top = '#7d868c', bel = '#a3abb0', dk = '#3a3f44', gl = '#2f3a44';
    K.tube([[7.6, 0.04, y - 0.05], [7.0, 0.3, y - 0.02], [6.0, 0.52, y], [4.8, 0.66, y + 0.02], [3.0, 0.74, y, 0, 1.25], [1.0, 0.8, y, 0, 1.65]], top, -0.5 * PI, 0.5 * PI, 10); // the forebody, top
    K.tube([[7.6, 0.04, y - 0.05], [7.0, 0.3, y - 0.02], [6.0, 0.52, y], [4.8, 0.66, y + 0.02], [3.0, 0.74, y, 0, 1.25], [1.0, 0.8, y, 0, 1.65]], bel, 0.5 * PI, 1.5 * PI, 10);
    // the centre body and the two engines behind it
    K.tube([[1.0, 0.8, y, 0, 1.65], [-2.0, 0.78, y, 0, 1.75], [-5.0, 0.62, y + 0.05, 0, 1.6], [-6.6, 0.3, y + 0.15, 0, 1.4]], top, -0.5 * PI, 0.5 * PI, 10);
    K.tube([[1.0, 0.8, y, 0, 1.65], [-2.0, 0.78, y, 0, 1.75], [-5.0, 0.62, y + 0.05, 0, 1.6], [-6.6, 0.3, y + 0.15, 0, 1.4]], bel, 0.5 * PI, 1.5 * PI, 10);
    for (const sd of [-1, 1]) { K.tube([[-1.0, 0.56, y - 0.1, sd * 0.62], [-6.9, 0.48, y - 0.02, sd * 0.6]], top, 0, 2 * PI, 10); nozzle(K, sd * 0.6, y - 0.02, -6.9, 0.46, 0.55, dk); }
    // intakes under the LEX
    for (const sd of [-1, 1]) {
      K.slab([[sd * 0.75, y - 0.85, 1.6], [sd * 1.35, y - 0.85, 1.6], [sd * 1.25, y - 0.8, -1.4], [sd * 0.75, y - 0.8, -1.4], [sd * 0.75, y - 0.2, 1.6], [sd * 1.35, y - 0.2, 1.6], [sd * 1.25, y - 0.15, -1.4], [sd * 0.75, y - 0.15, -1.4]], bel);
      K.put(P.boxC, sd * 1.05, y - 0.52, 1.62, 0.5, 0.5, 0.04, '#1a1b1c');
    }
    // LEX strakes and the wing
    for (const sd of [-1, 1]) K.wing([4.4, -0.8], [0.6, -0.9], sd * 0.6, sd * 1.75, y + 0.05, y + 0.05, 0.12, 0.08, top);
    wings(K, [0.7, -3.5], [-2.15, -3.3], 1.4, 5.0, y + 0.05, y - 0.08, 0.3, 0.09, top);
    for (const sd of [-1, 1]) { K.put(P.boxC, sd * 5.02, y - 0.08, -2.6, 0.08, 0.1, 1.6, dk); if (o.stores !== false) missile(K, sd * 5.02, y - 0.2, -3.8, '#e8e6df'); }
    // the stabs, the twin fins canted out with black tips and an orange flash
    wings(K, [-4.9, -7.2], [-6.5, -7.5], 0.9, 3.25, y - 0.05, y - 0.18, 0.2, 0.06, top);
    fins(K, [-2.9, -5.9], [-4.9, -6.5], y + 0.55, y + 2.6, 0.85, 1.55, 0.16, top);
    fins(K, [-4.9, -6.5], [-5.15, -6.6], y + 2.6, y + 3.0, 1.55, 1.68, 0.08, '#2a2b2c');
    fins(K, [-4.0, -5.0], [-4.35, -5.3], y + 1.9, y + 2.3, 1.4, 1.5, 0.17, '#c9ced1');
    // canopy bubble, its frame, the spine behind it
    K.tube([[5.2, 0.05, y + 0.45], [4.6, 0.4, y + 0.5], [3.2, 0.5, y + 0.52], [2.0, 0.44, y + 0.48], [1.4, 0.2, y + 0.45]], gl, -0.55 * PI, 0.55 * PI, 10);
    K.tube([[4.25, 0.47, y + 0.5], [4.15, 0.47, y + 0.5]], dk, -0.56 * PI, 0.56 * PI, 10); // the canopy's bow
    K.tube([[2.0, 0.36, y + 0.42], [0, 0.42, y + 0.38], [-3.5, 0.34, y + 0.3], [-6.0, 0.12, y + 0.25]], top, -0.55 * PI, 0.55 * PI, 8);
    K.tube([[6.3, 0.462, y - 0.006], [6.0, 0.53, y], [5.2, 0.624, y + 0.013]], '#3a3f44', -0.22 * PI, 0.22 * PI, 4); // the anti-glare panel
    if (o.gear !== false) gear(K, 5.4, 1.5, -1.8, y - 0.6, dk, '#1f2124');
    K.put(P.boxC, 0, y - 0.62, -6.6, 0.08, 0.08, 1.6, dk, 0, 0.25); // the tailhook
    return { flames: [[-0.6, y - 0.02, -7.5], [0.6, y - 0.02, -7.5]], r: 0.42 };
  }

  /* B: stealth (an F-22 type): a slim chined nose with the canopy far forward, then a broad, flat body (two engine humps
     on top, trapezoid intakes on its sides), a diamond wing (leading edge 42°, trailing edge swept forward, clipped tip),
     diamond tailplanes right behind it, two big fins canted out 28°, flat nozzles; light grey, a gold-tinted canopy */
  function raptor(b, o = {}) {
    const K = kit(b), y = 1.5, gr = '#686f75', bel = '#5b6267', dk = '#3a3f44', gl = '#5c4e33';
    const body = (rings, n = 14) => { K.tube(rings, gr, -PI / 2, PI / 2, n); K.tube(rings, bel, PI / 2, 3 * PI / 2, 3); }; // round top to the chines, faceted belly
    body([[7.6, 0.03, y - 0.05, 0, 1.3], [6.8, 0.22, y - 0.03, 0, 1.4], [5.8, 0.34, y, 0, 1.4], [4.6, 0.42, y, 0, 1.45], [3.4, 0.44, y, 0, 1.75], [2.6, 0.42, y, 0, 3.0],
      [2.0, 0.37, y, 0, 4.4], [-1.0, 0.33, y, 0, 5.1], [-4.0, 0.32, y, 0, 4.7], [-6.0, 0.28, y, 0, 3.6], [-6.7, 0.24, y, 0, 3.1]]);
    for (const sd of [-1, 1]) {
      K.tube([[1.8, 0.04, y + 0.2, sd * 0.8, 4], [0.4, 0.15, y + 0.2, sd * 0.8, 4.2], [-4.5, 0.15, y + 0.18, sd * 0.72, 4.2], [-6.5, 0.08, y + 0.12, sd * 0.6, 4]], gr, -PI / 2, PI / 2, 10); // the engine humps
      // the intake: a trapezoid duct on the body's side, its mouth raked back at the outside (a caret), a dark face
      K.slab([[sd * 0.62, y - 0.5, 3.3], [sd * 1.58, y - 0.4, 2.5], [sd * 1.62, y - 0.3, -1.0], [sd * 0.62, y - 0.42, -1.0],
        [sd * 0.62, y + 0.3, 3.3], [sd * 1.55, y + 0.2, 2.5], [sd * 1.6, y + 0.18, -1.0], [sd * 0.62, y + 0.3, -1.0]], gr);
      K.slab([[sd * 0.66, y - 0.46, 3.32], [sd * 1.53, y - 0.36, 2.54], [sd * 1.53, y - 0.36, 2.5], [sd * 0.66, y - 0.46, 3.28],
        [sd * 0.66, y + 0.25, 3.32], [sd * 1.5, y + 0.15, 2.54], [sd * 1.5, y + 0.15, 2.5], [sd * 0.66, y + 0.25, 3.28]], '#1a1b1c');
      K.put(P.boxC, sd * 0.55, y, -7.0, 0.82, 0.42, 0.7, dk); K.put(P.boxC, sd * 0.55, y, -7.36, 0.66, 0.28, 0.04, '#1a1b1c'); // the flat nozzle
    }
    wings(K, [1.9, -4.5], [-2.45, -3.25], 1.5, 5.8, y + 0.02, y - 0.05, 0.22, 0.06, gr);
    wings(K, [-4.6, -7.3], [-6.5, -7.0], 1.3, 3.9, y, y - 0.04, 0.14, 0.05, gr);
    fins(K, [-2.3, -5.5], [-4.4, -5.35], y + 0.25, y + 2.85, 1.45, 2.83, 0.14, gr);
    // the canopy: one piece, no bow, far forward on the slim nose; the spine between the humps behind it
    K.tube([[5.6, 0.05, y + 0.32, 0, 1.0], [4.9, 0.33, y + 0.36, 0, 1.05], [3.8, 0.38, y + 0.4, 0, 1.05], [2.6, 0.3, y + 0.38, 0, 1.0], [2.0, 0.08, y + 0.36]], gl, -0.55 * PI, 0.55 * PI, 10);
    if (o.gear !== false) gear(K, 5.2, 1.8, -2.0, y - 0.55, dk, '#1f2124');
    K.put(P.boxC, 0, y - 0.6, -6.2, 0.08, 0.08, 1.4, dk, 0, 0.25);
    return { flames: [[-0.55, y, -7.4], [0.55, y, -7.4]], r: 0.3 };
  }

  /* C: delta-canard (a Rafale type): slim twin-engine body, canards, a big delta, one tall fin; light grey, a dark
     radome and anti-glare, navy markings */
  function delta(b, o = {}) {
    const K = kit(b), y = 1.6, gr = '#8d969b', bel = '#a8b0b4', dk = '#3a3f44', gl = '#2f3a44', navy = '#2a3a55';
    const fwd = [[7.7, 0.04, y - 0.04], [6.6, 0.38, y], [5.2, 0.56, y + 0.02], [3.6, 0.66, y, 0, 1.15], [1.6, 0.7, y, 0, 1.4]];
    K.tube(fwd, gr, -0.5 * PI, 0.5 * PI, 10); K.tube(fwd, bel, 0.5 * PI, 1.5 * PI, 10);
    K.tube([[7.76, 0.045, y - 0.04], [7.0, 0.292, y - 0.02], [6.6, 0.392, y]], '#4b5257'); // the radome
    const aft = [[1.6, 0.7, y, 0, 1.4], [-2.0, 0.7, y, 0, 1.55], [-5.5, 0.58, y + 0.04, 0, 1.45], [-6.6, 0.42, y + 0.06, 0, 1.3]];
    K.tube(aft, gr, -0.5 * PI, 0.5 * PI, 10); K.tube(aft, bel, 0.5 * PI, 1.5 * PI, 10);
    for (const sd of [-1, 1]) nozzle(K, sd * 0.42, y - 0.05, -6.55, 0.4, 0.55, dk);
    // the kidney intakes low on the sides under the canards
    for (const sd of [-1, 1]) {
      K.tube([[2.6, 0.38, y - 0.55, sd * 0.78, 0.8], [0.6, 0.42, y - 0.5, sd * 0.72, 0.8], [-1.6, 0.3, y - 0.4, sd * 0.6, 0.8]], bel, 0, 2 * PI, 8);
      K.tube([[2.62, 0.34, y - 0.55, sd * 0.78, 0.78], [2.5, 0.02, y - 0.55, sd * 0.78]], '#1a1b1c', 0, 2 * PI, 8);
    }
    // canards, the delta, the fin
    wings(K, [3.0, 1.9], [2.25, 1.85], 0.72, 1.95, y + 0.28, y + 0.36, 0.1, 0.04, gr);
    wings(K, [1.8, -6.6], [-3.6, -5.9], 0.9, 4.85, y - 0.1, y - 0.2, 0.34, 0.08, gr);
    for (const sd of [-1, 1]) { K.put(P.boxC, sd * 4.88, y - 0.22, -4.7, 0.08, 0.1, 1.6, dk); if (o.stores !== false) missile(K, sd * 4.88, y - 0.34, -5.9, '#e8e6df'); }
    K.wing([-2.4, -6.9], [-5.6, -6.75], y + 0.5, y + 3.5, 0, 0, 0.18, 0.08, gr, 'y');
    K.wing([-5.6, -6.75], [-5.85, -6.75], y + 3.5, y + 3.7, 0, 0, 0.08, 0.05, navy, 'y');
    K.wing([-3.6, -4.5], [-4.25, -5.05], y + 1.7, y + 2.3, 0, 0, 0.19, 0.17, navy, 'y'); // a navy anchor-ish flash
    // the canopy, far forward with a long bubble; the anti-glare panel
    K.tube([[5.6, 0.05, y + 0.46], [5.0, 0.38, y + 0.5], [3.6, 0.46, y + 0.54], [2.4, 0.36, y + 0.5], [1.9, 0.1, y + 0.47]], gl, -0.55 * PI, 0.55 * PI, 10);
    K.tube([[4.65, 0.43, y + 0.52], [4.55, 0.43, y + 0.52]], dk, -0.56 * PI, 0.56 * PI, 10); // the canopy's bow
    K.tube([[2.4, 0.32, y + 0.45], [0, 0.4, y + 0.4], [-3.0, 0.32, y + 0.35], [-5.5, 0.08, y + 0.3]], gr, -0.55 * PI, 0.55 * PI, 8);
    K.tube([[6.4, 0.416, y + 0.003], [6.1, 0.455, y + 0.007], [5.4, 0.545, y + 0.017]], dk, -0.22 * PI, 0.22 * PI, 4); // the anti-glare panel
    for (const sd of [-1, 1]) K.put(P.boxC, sd * 0.64, y + 0.25, 0.4, 0.03, 0.18, 0.9, navy, 0, 0, -sd * 0.6); // roundel-ish bars on the sides
    if (o.gear !== false) gear(K, 5.4, 1.35, -2.4, y - 0.6, dk, '#1f2124');
    K.put(P.boxC, 0, y - 0.66, -6.2, 0.08, 0.08, 1.4, dk, 0, 0.25);
    return { flames: [[-0.42, y - 0.05, -7.15], [0.42, y - 0.05, -7.15]], r: 0.38 };
  }
  return { hornet, raptor, delta };
})();
// a jet of that type (JET_TYPES; its nose along +z) with its own mesh so it can move, and its afterburners: a flame out
// of each nozzle, two additive cones each (lit by jetFlames in g4_extras from the jet's acceleration or speed; off until
// then; userData.flames)
function airJet(c, type = 'hornet', o = {}) {
  const b = new Batch(), info = JET_TYPES[type](b, o);
  const mesh = new THREE.Mesh(b.geometry(), MAT.vc); mesh.castShadow = true; mesh.rotation.order = 'YXZ'; c.W.group.add(mesh);
  const F = jetFlame(), k = info.r / JET_FLAME.r; mesh.userData.flames = [];
  for (const [x, y, z] of info.flames) {
    const fl = new THREE.Group(); fl.position.set(x, y, z); fl.visible = false; fl.userData.k = k;
    fl.add(new THREE.Mesh(F.outer, F.mo), new THREE.Mesh(F.core, F.mc)); mesh.add(fl); mesh.userData.flames.push(fl);
  }
  return mesh;
}
// the afterburner's shared pieces: cones along -z from the nozzle (length 1 m, scaled by JET_FLAME.len)
const JET_FLAME = { len: 4.2, core: 0.55, r: 0.55, rc: 0.3 };
let _jetFlame = null;
function jetFlame() {
  if (_jetFlame) return _jetFlame;
  const cone = (r) => { const g = new THREE.ConeGeometry(r, 1, 10, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); return g; };
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  return (_jetFlame = { outer: cone(JET_FLAME.r), core: cone(JET_FLAME.rc), mo: mat('#ff7a2a', 0.75), mc: mat('#ffe2a0', 0.95) });
}
// carrier flight ops timing (seconds; speeds m/s). land: the landing is timed to you (landStep in g4_extras): while you
// come up the jetty, from `from` to `to` m short of its lip, its touchdown is set `after` s after you leave the lip (on
// the left as you land on the deck), until the jet would show; before, it kept to a silver-pace driver and anyone
// faster missed it. per: a launch per line every per s; the catapult's acceleration, gone tGone
// s into a launch, the port lift brings the next jet up from tLift; the starboard jet is on the glide path (slope glide)
// for tApp s before it touches down at tDown (landOff s after the silver-pace driver's launch time; the same moment as
// before tDown came a second earlier for the longer roll-out) and rolls stop m up the deck from the stern (it was 48 m:
// it stopped too hard), where it stands until it launches; sndLaunch: s into a launch its sound is loudest (near the
// bow, jetSounds in g4_extras). own: your jet on
// the port line, parked back m from the stern, passes the bow lag s after you, steered from once you are `on` m past
// the stern lip, its acceleration kept between lo and hi times the catapult's
// lift (m from the stern) is the port side's deck-edge lift, outboard beside the deck; the next jet comes up on it and
// taxis taxi s to the catapult (ownReady: parked again). parked: the two jets on the starboard sponson, x m from the
// stern (where the road's S swings nearest that side, so they are in view), z m out from the deck's edge (turned yaw
// nose in, a parked delta's nose reaches about 3.5 m inboard: 0.8 m clear of the starboard line's hornets' wingtips), the sponson w m wide
const CR_AIR = { land: { from: 300, to: 60, after: 0.3 }, per: 20, acc: 24, tGone: 8.3, tLift: 14, vLand: 60, glide: 0.07, tApp: 5, tDown: 15, landOff: 4, stop: 122, sndLaunch: 3.8,
  own: { lag: 0.35, on: 8, lo: 0.45, hi: 1.7, back: 85, lift: 62, taxi: 6 }, parked: { x: [146, 168], z: 4.4, yaw: 0.61, w: 10.6 } };
const ownReady = () => CR_AIR.tLift + 3 + CR_AIR.own.taxi;
// your jet's runs (line.own.runs: { t0, s: [[t, x, v], ...] }, one a launch, ownJetStep): the one under way at t, and
// where its jet is then: from the last sample at or before t on at the catapult's own acceleration
function ownRun(L, t) { let r = null; for (const q of L.runs) if (q.t0 <= t) r = q; return r; }
function ownX(L, t) {
  const r = ownRun(L, t); if (!r) return L.xs; const S = r.s; let lo = 0, hi = S.length - 1;
  if (t >= S[hi][0]) lo = hi; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m][0] <= t) lo = m; else hi = m; }
  const [t1, x, v] = S[lo], u = Math.max(0, t - t1); return x - v * u - 0.5 * CR_AIR.acc * u * u;
}
SETPIECES.carrier.reserve = (c) => {
  const { st, half, occAdd } = c, CR = st.P.at.carrier; if (!CR) return;
  for (let x = CR.x0 - 30; x <= CR.x1 + 30; x += 8) for (let z = CR.z - 30; z <= CR.z + 30; z += 8) occAdd(x, z, 6);
};

// the multi-storey car park: the spiral ramp's columns (the decks between the levels come from the road itself), and a
// lift tower. A column stands only beside a deck (the ramp in the air over the road below, st.over) CP_COL.rise m or
// more over the ground there, up to the highest such deck, with a crossbeam in under its edge: before, all 16 rose to
// the top level, also beside the ramp where it still runs on the ground, holding nothing up
const CP_COL = { rise: 2.5, near: 3 }, CP_RAIL = { lift: 0.5, from: {} };
SETPIECES.carPark = (c) => {
  const { st, half, gy } = c, { box, solid } = lmTools(c), CP = st.P.at.carpark; if (!CP) return;
  let ymax = 0; for (let i = 0; i < st.N; i++) if (Math.hypot(st.X[i] - CP.x, st.Z[i] - CP.z) < CP.r + 2) ymax = Math.max(ymax, st.Y[i]);
  for (let a = 0; a < 8; a++) {
    const ang = a * Math.PI / 4 + Math.PI / 8;
    for (const rr of [CP.r - half - 2.4, CP.r + half + 2.4]) {
      const x = CP.x + Math.sin(ang) * rr, z = CP.z + Math.cos(ang) * rr; if (st.roadDist(x, z) < half + 1.6) continue;
      const g = gy(x, z) - 0.3; let j = -1;
      for (let i = 0; i < st.N; i++) if (st.over && st.over[i] >= 0 && Math.hypot(st.X[i] - x, st.Z[i] - z) < half + CP_COL.near + 2.4 && st.Y[i] - g > CP_COL.rise && (j < 0 || st.Y[i] > st.Y[j])) j = i;
      if (j < 0) continue; // no bridge beside it (the ramp up to one stands on its own embankment)
      const top = st.Y[j] - 0.5, dx = st.X[j] - x, dz = st.Z[j] - z, d = Math.hypot(dx, dz), reach = d - half + 1.2;
      box(x, g, z, 0, 1.2, top - g, 1.2, IW.concrete2); solid(x, z, 0, 1.2, 1.2, 'pole');
      box(x + dx / d * reach / 2, top - 0.8, z + dz / d * reach / 2, Math.atan2(dx, dz), 0.9, 0.8, reach, IW.concrete2); // the crossbeam
    }
  }
  // the ramp's railings from where it leaves the ground (CP_RAIL.lift m over it beside the road) up to the deck, whose
  // own railing (SETPIECES.bridges) carries on from there: before, the ramp climbed bare and the railing began at the deck
  const dw = st.P.at.deckWalk, d = (c.W.decks || []).find(q => !q.hall && Math.hypot(st.X[q.a] - CP.x, st.Z[q.a] - CP.z) < CP.r + 15);
  if (dw && d) for (const sv of [1, -1]) {
    let i0 = d.a; while (i0 > 1 && st.Y[i0 - 1] - gy(...st.posAt(i0 - 1, sv, half + dw + 0.6)) > CP_RAIL.lift) i0--;
    if (i0 >= d.a) continue;
    const add = (x, y, z, yaw, sx, sy, sz, cl, rx = 0) => c.getB(x, z).add(P.box, mkMat(x, y, z, yaw, sx, sy, sz, rx), col(cl));
    iwStrip(c.getB(...st.posAt((i0 + d.a) >> 1, sv, half)), st, i0, d.a, sv, half - 0.1, half + dw + 0.1, (k) => st.Y[k] - 0.03, (k, x, z) => Math.min(gy(x, z) - 0.3, st.Y[k] - 1.3), IW_RAIL.shoulder);
    for (let k = i0; k <= d.a; k++) {
      if (k < d.a) { const [x0, z0] = st.posAt(k, sv, half + dw + 0.05), [x1, z1] = st.posAt(k + 1, sv, half + dw + 0.05); iwRailing(add, x0, z0, x1, z1, st.Y[k], st.Y[k + 1], k, gy(x0, z0) - 0.2); }
      const [cx, cz] = st.posAt(k, sv, half + dw + 0.4); c.addBox(cx, cz, 0.35, DS * 0.55, st.H[k], 'wall', [gy(cx, cz) - 0.6, st.Y[k] + 1.6]);
    }
    CP_RAIL.from[sv] = i0; // (for the record: where each side's railing starts)
  }
  const g = gy(CP.x, CP.z) - 0.3; box(CP.x, g, CP.z, 0.4, 6, ymax + 5 - g, 6, IW.wall[2], 0.02); box(CP.x, ymax + 5, CP.z, 0.4, 6.4, 0.6, 6.4, IW.roof); solid(CP.x, CP.z, 0.4, 6, 6, 'house');
  box(CP.x, ymax + 1, CP.z, 0.4, 6.1, 1.4, 6.1, IW.win);
};

SETPIECES.carPark.reserve = (c) => { const CP = c.st.P.at.carpark; if (CP) c.occAdd(CP.x, CP.z, CP.r + c.half + 5); };
// the hangar on the run home (gen.at.hangar: { s, side, gap }): an arched hangar beside the road, its doors open
// towards it, gap m from the road's edge, and a big four-engined jet transport inside (a C-17 type, hcLifter) with its
// nose out of the doors. Its floor is level ground (gen.at.flats); walls, roof and the plane are scenery with colliders.
// HG: the hangar's size, how far the nose reaches out of the doors (the nose, the wings' inner halves and all four
// engines show), and the plane's scale (drawn at a C-17's size, 52 m span, its front fuselage `short` m shorter; s keeps
// its wings under the door header)
const HG = { w: 64, d: 52, h: 20, wall: 9, arc: 10, nose: 21, lifter: { s: 0.82, short: 4, col: '#69727a', under: '#5d656c', dark: '#353b40', glass: '#9fcbe4', metal: '#9aa1a6', tyre: '#1f2124', light: '#9fae74' } };
/* the transport (HG.lifter): built in its own frame (metres, x across, y up from the hangar floor, z forward, the nose's
   tip at z 0) into batch B through matrix S. The nose section (to z -8.5) is drawn through S; everything behind it
   (from the barrel on, numbered at a C-17's own size) through S moved forward by `short` m, so the front fuselage is
   that much shorter than the real one's. A fuselage lofted from rings (dkTube in c7_desert: [z, r, y, x, x-scale]): a
   rounded nose whose cockpit windows are panels of the skin itself (flush, light blue), a straight barrel and the
   tail swept up to the ramp; a high wing (swept 27°, drooping 3°, a fairing over the fuselage, winglets), four engines
   on pylons ahead of and below it, the main gear's long fairings on the lower sides, the nose and main gear, a T-tail */
function hcLifter(B, S) {
  const C = HG.lifter, PI = Math.PI, L = new THREE.Matrix4(), M = new THREE.Matrix4();
  const S2 = S.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, C.short));
  const tools = (SS) => ({ piece: (geo, cl) => B.add(geo, SS, col(cl)), put: (proto, x, y, z, sx, sy, sz, cl, ry = 0, rx = 0, rz = 0) => { L.copy(mkMat(x, y, z, ry, sx, sy, sz, rx, rz)); M.multiplyMatrices(SS, L); B.add(proto, M, col(cl)); } });
  const yc = 4.5, R = 3.4, XS = 0.97; // the fuselage's middle over the floor, its radius, its width to its height
  const tube = (T, rings, a0, a1, cl) => T.piece(dkTube(rings, a0 * PI, a1 * PI, Math.max(1, Math.round((a1 - a0) * 14))), cl); // (angles in turns of PI)
  // the nose: its profile [z, r, y], sampled where the windows begin and end so they are cut out of the skin exactly
  const N = tools(S), prof = [[0, 0.06, -0.62], [-0.5, 1.05, -0.55], [-1.4, 1.85, -0.4], [-2.7, 2.5, -0.24], [-4.3, 2.95, -0.1], [-6.2, 3.25, -0.02], [-8.5, R, 0]];
  const at = (z) => { let k = 0; while (k < prof.length - 2 && prof[k + 1][0] > z) k++; const [z0, r0, y0] = prof[k], [z1, r1, y1] = prof[k + 1], f = (z - z0) / (z1 - z0); return [z, r0 + (r1 - r0) * f, yc + y0 + (y1 - y0) * f, 0, XS]; };
  const zs = [0, -0.5, -1.4, -2.1, -2.7, -3.35, -3.6, -4.3, -4.9, -6.2, -8.5];
  // bands of the upper skin [z0, z1, glass panes [a0, a1] (turns of PI from the top)]: the windscreen's four panes, the
  // side windows behind them; skin everywhere else, between the panes too
  const bands = [[-2.1, -3.35, [[-0.38, -0.2], [-0.18, -0.01], [0.01, 0.18], [0.2, 0.38]]], [-3.6, -4.9, [[-0.52, -0.42], [-0.4, -0.3], [0.3, 0.4], [0.42, 0.52]]]];
  for (let q = 0; q < zs.length - 1; q++) {
    const rings = [at(zs[q]), at(zs[q + 1])], bd = bands.find(b => zs[q] <= b[0] + 1e-6 && zs[q + 1] >= b[1] - 1e-6);
    let a = -0.62;
    for (const [g0, g1] of bd ? bd[2] : []) { tube(N, rings, a, g0, C.col); tube(N, rings, g0, g1, C.glass); a = g1; }
    tube(N, rings, a, 0.62, C.col);
  }
  tube(N, zs.map(at), 0.62, 1.38, C.under); // its belly
  const onSide = (T, sd, z, h, w, len, cl) => T.put(P.boxC, sd * (Math.sqrt(R * R - h * h) * XS + 0.02), yc + h, z, 0.06, w, len, cl);
  onSide(N, -1, -7.4, -1.0, 2.0, 0.95, C.dark); // the crew door
  N.put(P.boxC, 0, 1.2, -5.6, 0.3, 1.6, 0.3, C.dark); // the nose gear: its leg, two wheels
  for (const x of [0.58, -0.26]) N.put(P.cyl8, x, 0.55, -5.6, 0.55, 0.32, 0.55, C.tyre, 0, 0, PI / 2); // (a wheel runs from x to x - 0.32)
  // behind the nose, through S2: the barrel and the tail swept up (the top runs straight on, the belly rises to the ramp)
  const A = tools(S2), body = [[-8.5 - C.short, R, 0], [-37, R, 0], [-40.5, 3.15, 0.3], [-44, 2.6, 0.95], [-47.5, 1.85, 1.7], [-50.5, 1.05, 2.3], [-52.6, 0.35, 2.75]].map(([z, r, y]) => [z, r, yc + y, 0, XS]);
  tube(A, body, -0.62, 0.62, C.col); tube(A, body, 0.62, 1.38, C.under);
  A.piece(dkTube([[-52.6, 0.35, yc + 2.75, 0, XS], [-52.75, 0.02, yc + 2.75, 0, XS]], 0, 2 * PI, 10), C.dark); // the tail cone's tip
  onSide(A, 1, -36.5, -1.0, 2.0, 0.95, C.dark); onSide(A, -1, -36.5, -1.0, 2.0, 0.95, C.dark); // the troop doors
  for (const sd of [-1, 1]) for (const z of [-15, -27, -41]) onSide(A, sd, z, 0.9, 0.16, 2.4, C.light); // formation lights
  // the main gear's fairings: long pods low on both sides
  for (const sd of [-1, 1]) A.piece(dkTube([[-18.5, 0.2], [-20.2, 1.15], [-22, 1.45], [-31, 1.45], [-33, 1.1], [-34.6, 0.25]].map(([z, r]) => [z, r, yc - 1.75, sd * (R - 0.55), 0.85]), 0, 2 * PI, 12), C.under);
  // the wing: high on the fuselage, under a fairing; LE swept 27°, drooping 3°, tapering to the tips; winglets
  const wy = yc + R - 0.05, tipX = 24.2, droop = -1.3, le = (x) => -19.5 - 0.51 * x, wY = (x) => wy + droop * x / tipX;
  A.piece(dkTube([[-16, 0.05, wy - 0.25], [-18, 1.6, wy - 1.0], [-21, 2.1, wy - 1.35], [-30, 2.1, wy - 1.35], [-33.5, 1.4, wy - 0.9], [-36, 0.05, wy - 0.25]].map(q => [q[0], q[1], q[2], 0, 1.45]), -0.5 * PI, 0.5 * PI, 10), C.col);
  for (const sd of [-1, 1]) {
    A.piece(dkWing([le(0), -30.6], [le(tipX), le(tipX) - 3.0], 0, sd * tipX, wy, wY(tipX), 1.25, 0.32), C.col);
    A.piece(dkWing([le(tipX) + 0.1, le(tipX) - 2.9], [le(tipX) - 2.2, le(tipX) - 3.4], wY(tipX) - 0.1, wY(tipX) + 2.6, sd * tipX, sd * (tipX + 0.55), 0.25, 0.12, 'y'), C.col); // the winglet
    // the engines: on pylons ahead of and below the wing, an intake lip, the fan, a long cowling, the nozzle and its cone
    for (const ex of [8.4, 15.4]) {
      const x = sd * ex, y = wY(ex) - 2.05, zf = le(ex) + 3.6, ring = (z, r) => [z, r, y, x];
      A.piece(dkTube([ring(zf, 0.98), ring(zf - 0.3, 1.16), ring(zf - 1.6, 1.22), ring(zf - 3.9, 1.1), ring(zf - 5.3, 0.82)], 0, 2 * PI, 14), C.col);
      A.piece(dkTube([ring(zf + 0.02, 0.98), ring(zf + 0.08, 1.02), ring(zf - 0.12, 0.88)], 0, 2 * PI, 14), C.metal); // the lip
      A.piece(dkTube([ring(zf - 0.3, 0.92), ring(zf - 0.05, 0.2), ring(zf + 0.02, 0.02)], 0, 2 * PI, 14), C.dark); // the fan and its spinner, filling the intake (a cone pointing forward: one pointing in faced away and showed the sky through it)
      A.piece(dkTube([ring(zf - 5.3, 0.82), ring(zf - 5.6, 0.7), ring(zf - 6.6, 0.05)], 0, 2 * PI, 12), C.dark); // the nozzle and its cone
      A.piece(dkSlab([[x - 0.22, y + 0.7, zf - 1.0], [x + 0.22, y + 0.7, zf - 1.0], [x + 0.22, y + 0.7, zf - 5.6], [x - 0.22, y + 0.7, zf - 5.6],
        [x - 0.25, wY(ex) - 0.3, le(ex) + 0.4], [x + 0.25, wY(ex) - 0.3, le(ex) + 0.4], [x + 0.25, wY(ex) - 0.3, le(ex) - 6], [x - 0.25, wY(ex) - 0.3, le(ex) - 6]]), C.col); // the pylon
    }
  }
  // the T-tail: a swept fin on the upswept tail, the tailplane across its top with a fairing where they meet
  const ft = yc + R + 0.25, fh = 16.2;
  A.piece(dkWing([-40.2, -50.6], [-45.8, -51.6], ft - 0.4, fh, 0, 0, 1.0, 0.5, 'y'), C.col);
  A.piece(dkTube([[-45.2, 0.05, fh], [-46.2, 0.55, fh], [-51.2, 0.55, fh], [-52.6, 0.08, fh]].map(q => [q[0], q[1], q[2], 0, 1]), 0, 2 * PI, 10), C.col);
  for (const sd of [-1, 1]) A.piece(dkWing([-45.6, -51.4], [-50.4, -53.2], 0, sd * 9.9, fh, fh + 0.25, 0.5, 0.18), C.col);
  // the main gear: three pairs of wheels under each fairing
  for (const sd of [-1, 1]) for (const z of [-23, -26.5, -30]) {
    A.put(P.boxC, sd * (R - 0.4), 1.5, z, 0.3, 1.6, 0.3, C.dark);
    for (const w of [0.4, -0.05]) A.put(P.cyl8, sd * (R - 0.4) + w, 0.62, z, 0.62, 0.35, 0.62, C.tyre, 0, 0, PI / 2);
  }
}
SETPIECES.hangar = (c) => {
  const { st, half, R } = c, { box } = lmTools(c), HA = st.P.at.hangar; if (!HA) return;
  const i = sIdx(st, HA.s), side = HA.side || 1, hy = st.H[i] + side * Math.PI / 2; // local +z: from the doors in, away from the road
  const f0 = half + HA.gap, [fx, fz] = st.posAt(i, side, f0), cs = Math.cos(hy), sn = Math.sin(hy), y0 = st.Y[i];
  const loc = (lx, lz) => [fx + lx * cs + lz * sn, fz - lx * sn + lz * cs]; // lx across the doors, lz into the hangar
  const B = c.getB(...loc(0, HG.d / 2)), add = (proto, lx, y, lz, ry, sx, sy, sz, cl, rx = 0, rz = 0) => { const [x, z] = loc(lx, lz); B.add(proto, mkMat(x, y, z, hy + ry, sx, sy, sz, rx, rz), col(cl)); };
  const W = HG.w, D = HG.d, wall = '#8e959a', roof = '#7b8287', dark = '#3a3f44';
  add(P.box, 0, y0 - 0.3, (D - HG.nose) / 2, 0, W + 2, 0.32, D + HG.nose, '#9a978f'); // the floor and its apron, out under the nose
  for (const sx of [-1, 1]) { add(P.box, sx * W / 2, y0, D / 2, 0, 0.8, HG.wall, D, wall); const [x, z] = loc(sx * W / 2, D / 2); c.addBox(x, z, 0.5, D / 2, hy, 'house'); }
  add(P.box, 0, y0, D, 0, W, HG.wall, 0.8, wall); { const [x, z] = loc(0, D); c.addBox(x, z, W / 2, 0.5, hy, 'house'); }
  // the arched roof, panel by panel across, and the arch's face over the doors and at the back
  const N = 10, pt = (k) => { const a = Math.PI * k / N; return [-W / 2 * Math.cos(a), y0 + HG.wall + HG.arc * Math.sin(a)]; };
  for (let k = 0; k < N; k++) {
    const [u0, v0] = pt(k), [u1, v1] = pt(k + 1), L = Math.hypot(u1 - u0, v1 - v0), rz = Math.atan2(v1 - v0, u1 - u0);
    add(P.box, (u0 + u1) / 2, (v0 + v1) / 2 - 0.25, D / 2, 0, L + 0.3, 0.5, D + 1, k % 2 ? roof : '#757c81', 0, rz);
  }
  for (let v = 0; v < HG.arc; v += 1) { const wv = W * Math.cos(Math.asin(Math.min(1, (v + 0.5) / HG.arc))); for (const lz of [0, D]) add(P.box, 0, y0 + HG.wall + v, lz, 0, wv, 1.02, 0.6, wall); }
  add(P.box, 0, y0 + HG.wall - 1.2, -0.2, 0, W + 1, 1.2, 1, dark); // the door header
  for (const sx of [-1, 1]) add(P.box, sx * (W / 2 + 3), y0, -0.5, 0, 6, HG.wall + 0.5, 1, '#6d7479'); // the doors, slid aside
  // the transport, its nose out of the doors towards the road (its frame's +z is the hangar's -lz)
  { const sc = HG.lifter.s, [x, z] = loc(0, -HG.nose); hcLifter(B, mkMat(x, y0, z, hy + Math.PI, sc, sc, sc).clone()); }
  { const sc = HG.lifter.s, [x, z] = loc(0, -HG.nose + 24.4 * sc); c.addBox(x, z, 3.4 * sc, 24.4 * sc, hy, 'house'); } // the fuselage
  for (const sx of [-1, 1]) { const sc = HG.lifter.s, [x, z] = loc(sx * 13 * sc, -HG.nose + 25 * sc); c.addBox(x, z, 11 * sc, 4 * sc, hy - sx * 0.47, 'house', [y0 + 3.5 * sc, y0 + 9 * sc]); } // the wings, at their height
};
SETPIECES.hangar.reserve = (c) => {
  const { st, half, occAdd } = c, HA = st.P.at.hangar; if (!HA) return;
  const i = sIdx(st, HA.s), side = HA.side || 1;
  for (let a = -HG.w / 2 - 6; a <= HG.w / 2 + 6; a += 6) for (let l = half + HA.gap - HG.nose - 2; l <= half + HA.gap + HG.d + 4; l += 6) { const [x, z] = st.posAt(i + a / DS, side, l); occAdd(x, z, 5); }
};
// the hangar the road runs through on the run home (gen.at.hall: { a, b, w, h, door, jets }): a big arched hangar from
// door a [x, z] to door b, w m wide, its walls h m to the arch, doors door [half-width, height] at both ends where the road
// goes in and out. Inside, the road is a wide taxiway (gen.at.wide) between jets parked at an angle along the walls
// (props [[x, z, heading, type]]); jets [[z, tip, dir], ...] would park one across it (the jet's nose tip at x = tip,
// pointing dir: -1 west, the car's left; 1 east). Carrier Run had two, a switchback, until version 8. The floor slopes with the road (it rose 5 % to the north before the hangar was built and
// still does); the roof and the headers over the doors fade as you drive under them (W.decks, a hall), and inside the
// engine echoes and the light dims as in Col du Ciel's gallery (W.hall, setpieceStep). Walls, jets and props have colliders
// the hall's fighters by type (JET_TYPES), for where they stand and their colliders: the nose tip nose m ahead of the jet's
// origin, the fuselage len m long round mid m behind it, body m its half-width; the wings' box wing [m behind, half-span,
// half-chord]
const HALL_JET = { raptor: { nose: 7.6 }, delta: { nose: 7.75 }, hornet: { nose: 7.6 } };
// a jet's colliders, close to what you see (Hanno: the one box round each was bigger than the jet): boxes in its own
// frame [x, z, half-width, half-length] (x across, z forward, mirrored for the other side when x > 0): its slim nose, its
// body, the inner and outer wing (a swept wing is narrower towards its tip) and the tailplanes. The car's own radius is
// added by the physics, so a box at the skin is contact at the skin
const JET_BOX = {
  raptor: [[0, 5.3, 0.5, 2.3], [0, -2.2, 1.6, 5.2], [2.55, -1.7, 1.05, 2.5], [4.7, -2.45, 1.1, 1.1], [2.75, -6, 1.15, 1]],
  delta: [[0, 5, 0.55, 2.75], [0, -2.4, 1.1, 4.8], [2.05, -3.1, 0.95, 3.3], [3.9, -4.2, 0.95, 1.9]],
  hornet: [[0, 5.2, 0.6, 2.4], [0, -2.2, 1.3, 5.2], [2.6, -1.3, 1.2, 1.6], [4.3, -2.4, 0.7, 1.1], [2.1, -6.1, 1.2, 1]],
};
function jetBoxes(c, type, x, z, ry, y) {
  const cs = Math.cos(ry), sn = Math.sin(ry);
  for (const [bx, bz, hx, hz] of JET_BOX[type]) for (const sx of bx ? [-bx, bx] : [0]) c.addBox(x + sx * cs + bz * sn, z - sx * sn + bz * cs, hx, hz, ry, 'jet', [y - 1, y + 3]);
}
const HALL = { arch: 7, panels: 10, wall: '#8a9196', roof: '#757c81', floor: '#8c8d8b', line: '#e3b23c', dark: '#3a3f44' };
SETPIECES.hangarHall = (c) => {
  const { st, half, W } = c, HL = st.P.at.hall; if (!HL || !HL.a) return;
  const [ax, az] = HL.a, [bx, bz] = HL.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux; // u: through the hangar, n: across it
  const pa = st.project(ax, az), pb = st.project(bx, bz), ia = pa ? pa.i : 0, ib = pb ? pb.i : st.N - 1, ya = st.Y[ia], yb = st.Y[ib];
  const P3 = (u, v, h = 0) => [ax + ux * u + nx * v, ya + (yb - ya) * (u / L) + h, az + uz * u + nz * v]; // u along, v across, h over the floor
  const hw = HL.w / 2, H0 = HL.h, [dw, dh] = HL.door, yaw = Math.atan2(ux, uz), B = c.getB(...P3(L / 2, 0).filter((_, k) => k !== 1));
  const slab = (b, u0, u1, v0, v1, h0, h1, cl, h0b = h0, h1b = h1) => b.add(dkSlab([P3(u0, v0, h0), P3(u0, v1, h0b), P3(u1, v1, h0b), P3(u1, v0, h0), P3(u0, v0, h1), P3(u0, v1, h1b), P3(u1, v1, h1b), P3(u1, v0, h1)]), new THREE.Matrix4(), col(cl));
  const solid = (u, v, hu, hv, kind = 'house') => { const [x, , z] = P3(u, v); c.addBox(x, z, hv, hu, yaw, kind); };
  // the floor: plain grey concrete, door to door
  slab(B, 0, L, -hw, hw, -0.4, 0.02, HALL.floor); // (no road is drawn in here, gen.at.bare: the floor is the road you see)
  // the side walls, the end walls either side of the doors and the arch's faces over them (in the fading group: they hang over the road)
  for (const sv of [-1, 1]) { slab(B, 0, L, sv * hw, sv * (hw + 0.8), -0.4, H0, HALL.wall); solid(L / 2, sv * (hw + 0.4), L / 2, 0.5); }
  for (const [u, du] of [[0, -0.8], [L, 0.8]]) for (const sv of [-1, 1]) { slab(B, u, u + du, sv * dw, sv * hw, -0.4, H0, HALL.wall); solid(u + du / 2, sv * (dw + hw) / 2, 0.5, (hw - dw) / 2); }
  // the doors, folded back inside against each end wall (outside, slid aside, they ran into the buildings beside the hangar)
  for (const u of [0.6, L - 0.6]) for (const sv of [-1, 1]) { slab(B, u - 0.4, u + 0.4, sv * (dw + 0.3), sv * (hw - 0.3), -0.3, H0 - 0.2, '#6d7479'); solid(u, sv * (dw + hw) / 2, 0.5, (hw - dw) / 2); }
  // an apron in front of the way in (HL.apron m out, the door's width and 2 m more each side), the hangar's own concrete,
  // sloping on with the floor: the road came in between a bank and a dip. Drivable (gen.at.walks), level ground under it (gen.at.flats)
  if (HL.apron) { slab(B, -HL.apron, -0.8, -(dw + 2), dw + 2, -0.4, 0.02, HALL.floor); for (const sv of [-1, 1]) slab(B, -HL.apron, -0.8, sv * (dw + 1.7), sv * (dw + 1.9), 0.02, 0.03, HALL.line); }
  const rb = new Batch(), arc = (k) => { const a = Math.PI * k / HALL.panels; return [-hw * Math.cos(a), H0 + HALL.arch * Math.sin(a)]; };
  for (let k = 0; k < HALL.panels; k++) { const [v0, h0] = arc(k), [v1, h1] = arc(k + 1); rb.add(dkSlab([P3(0, v0, h0), P3(0, v1, h1), P3(L, v1, h1), P3(L, v0, h0), P3(0, v0, h0 + 0.5), P3(0, v1, h1 + 0.5), P3(L, v1, h1 + 0.5), P3(L, v0, h0 + 0.5)]), new THREE.Matrix4(), col(k % 2 ? HALL.roof : '#6f767b')); }
  for (let k = 1; k < HALL.panels; k += 3) { const [v, h] = arc(k + 0.5); rb.add(dkSlab([P3(4, v - 0.8, h + 0.5), P3(4, v + 0.8, h + 0.5), P3(L - 4, v + 0.8, h + 0.5), P3(L - 4, v - 0.8, h + 0.5), P3(4, v - 0.8, h + 0.58), P3(4, v + 0.8, h + 0.58), P3(L - 4, v + 0.8, h + 0.58), P3(L - 4, v - 0.8, h + 0.58)]), new THREE.Matrix4(), col(IW.glass)); } // skylights
  for (const [u, du] of [[0, -0.8], [L, 0.8]]) {
    slab(rb, u, u + du, -dw, dw, dh, H0, HALL.dark); // the header over the door
    for (let k = 0; k < HALL.panels / 2; k++) { const [v0, h0] = arc(k), [v1, h1] = arc(k + 1), w0 = Math.abs(v0), w1 = Math.abs(v1); rb.add(dkSlab([P3(u, -w0, h0), P3(u, w0, h0), P3(u + du, w0, h0), P3(u + du, -w0, h0), P3(u, -w1, h1), P3(u, w1, h1), P3(u + du, w1, h1), P3(u + du, -w1, h1)]), new THREE.Matrix4(), col(HALL.wall)); } // the arch's face, band by band
  }
  const mat = MAT.vc.clone(); mat.transparent = true;
  const group = new THREE.Group(), m = new THREE.Mesh(rb.geometry(), mat); group.add(m); W.group.add(group); // (no shadow: its gloom is the gallery's dimming, W.hall; the roof's shadow on top of it left the jets in the dark)
  W.decks.push({ hall: true, group, mats: [mat], a: ia, b: ib, u0: ia, u1: ib, ymin: Math.min(ya, yb) + dh, k: 1 });
  W.hall = { a: ia, b: ib }; // the engine echoes and the light dims inside, as in Col du Ciel's gallery (setpieceStep)
  // the fighters, parked across the taxiway (airJet: its nose along its +z), level across, rolled with the floor's slope
  const at = (x, z) => { const u = (x - ax) * ux + (z - az) * uz; return ya + (yb - ya) * (u / L); }, slope = (ya - yb) / L; // (rise per metre towards door a)
  // a jet parked along the wall by the way in, out of the way (HL.props [[x, z, ry, type]]), and its collider
  for (const [x, z, ry, type] of HL.props || []) {
    const j = airJet(c, type), y = at(x, z); j.position.set(x, y, z); j.rotation.set(Math.atan(slope * (Math.sin(ry) * ux + Math.cos(ry) * uz)), ry, 0); j.matrixAutoUpdate = false; j.updateMatrix(); // (pitched with the floor: nose down where it points towards door b)
    jetBoxes(c, type, x, z, ry, y);
  }
  for (const [z, tip, dir, type] of HL.jets) {
    const J = HALL_JET[type], x = tip - dir * J.nose, ry = dir > 0 ? Math.PI / 2 : -Math.PI / 2, lx = Math.cos(ry), lz = -Math.sin(ry), roll = Math.atan(slope * -(lx * ux + lz * uz));
    const j = airJet(c, type); j.position.set(x, at(x, z), z); j.rotation.set(0, ry, roll); j.matrixAutoUpdate = false; j.updateMatrix();
    const y = at(x, z); jetBoxes(c, type, x, z, ry, y);
    // a ladder at its cockpit, chocks, a tool cart and a drum by its tail
    const bx_ = (px, pz, sx, sy, sz, cl, ry_ = 0) => B.add(P.box, mkMat(px, at(px, pz), pz, ry_, sx, sy, sz), col(cl));
    bx_(x + dir * 4, z - 1.6, 0.6, 2.4, 1.2, IW.yellow, ry); c.addBox(x + dir * 4, z - 1.6, 0.6, 0.4, ry, 'pole', [y - 1, y + 2.5]); bx_(x - dir * 5.5, z + 3, 1.2, 0.9, 0.8, '#b33a2c'); bx_(x - dir * 6.8, z - 2.6, 0.7, 1, 0.7, '#2f5f8a');
    c.addBox(x - dir * 5.5, z + 3, 0.6, 0.5, 0, 'house', [y - 1, y + 2]);
  }
  // along the walls, clear of the taxiway: tool chests, a tug, drums, a fire cart, stacked crates
  for (let u = 8; u < L - 8; u += 13) for (const sv of [-1, 1]) {
    const [x, , z] = P3(u, sv * (hw - 2.2)); if (st.roadDist(x, z) < half + 4 || (HL.props || []).some(q => Math.hypot(q[0] - x, q[1] - z) < 11) || HL.jets.some(([jz, tip, dir]) => Math.hypot(tip - dir * 7.6 - x, jz - z) < 11)) continue; // (clear of the jets)
    const kind = Math.floor(u / 13 + (sv > 0 ? 1 : 0)) % 3, y = at(x, z);
    if (kind === 0) { B.add(P.box, mkMat(x, y, z, yaw, 1.6, 1.1, 2.6), col(IW.yellow)); B.add(P.box, mkMat(x, y + 1.1, z, yaw, 1.4, 0.8, 1.2), col(HALL.dark)); } // a tug
    else if (kind === 1) for (let q = 0; q < 3; q++) B.add(P.box, mkMat(x, y + q * 1.1, z + q * 0.1, yaw + q * 0.1, 2.2, 1.1, 1.6), col('#b08a5a')); // crates
    else for (const d of [-0.7, 0, 0.7]) B.add(P.cyl8, mkMat(x + d * nx, y, z + d * nz, 0, 0.35, 1, 0.35), col(d ? IW.red : '#2f5f8a')); // drums
    c.addBox(x, z, 1.4, 1.6, yaw, 'house', [y - 1, y + 3]);
  }
};
SETPIECES.hangarHall.reserve = (c) => {
  const { st, occAdd } = c, HL = st.P.at.hall; if (!HL || !HL.a) return;
  const [ax, az] = HL.a, [bx, bz] = HL.b, L = Math.hypot(bx - ax, bz - az);
  for (let u = -8 - (HL.apron || 0); u <= L + 8; u += 6) for (let v = -HL.w / 2 - 4; v <= HL.w / 2 + 4; v += 6) { // (from the apron's far end)
    const f = u / L; occAdd(ax + (bx - ax) * f + (bz - az) / L * v, az + (bz - az) * f - (bx - ax) / L * v, 4.5); }
};

// the harbour's edges: a quay wall wherever the road runs along the water (no barrier: the wall is below the road),
// bollards and fenders; and a broad quay slab along the basin's other edges, hiding the ground grid's steps
SETPIECES.harbourEdge = (c) => {
  const { st, half, gy, R } = c, { box } = lmTools(c), Wt = st.water; if (!Wt) return;
  const at = st.P.at, CR = at.carrier, bed = Wt.y - (Wt.bed || 5), H = st.H, Y = st.Y;
  const skip = (k) => (CR && k >= sIdx(st, CR.s0) - 1 && k <= sIdx(st, CR.s1) + 1) || st.gaps.some(g => k >= g.a - 1 && k <= g.b + 1);
  // the wall: one continuous strip per run of samples along the water (a box per sample made a saw-tooth face round
  // the bend by the jetty); a random number per sample and side as the boxes drew, so the scenery after stays put
  const run0 = { 1: -1, '-1': -1 }, wallRun = (sv, k1) => { const k0 = run0[sv]; if (k0 >= 0 && k1 > k0) iwStrip(c.getB(...st.posAt((k0 + k1) >> 1, sv, half + 1.65)), st, k0, k1, sv, half + 1.3, half + 2.0, (q) => Y[q] + 0.1, () => bed, '#8f8a7e'); run0[sv] = -1; };
  for (let k = 0; k < st.N; k++) {
    if (skip(k)) { wallRun(1, k - 1); wallRun(-1, k - 1); continue; }
    for (const sv of [1, -1]) {
      const [tx, tz] = st.posAt(k, sv, half + 7); if (gy(tx, tz) > Wt.y - 0.5) { wallRun(sv, k - 1); continue; }
      R.f(); if (run0[sv] < 0) run0[sv] = k;
      // bollards on the wall's top where the quay is at road level (not on the raised jetty), clear of the road's edge
      if (k % 9 === 0 && Y[k] - st.YB[k] < 0.5) { const [bx, bz] = st.posAt(k, sv, half + 1.65); c.getB(bx, bz).add(P.cyl8, mkMat(bx, Y[k] + 0.05, bz, 0, 0.24, 0.6, 0.24), col('#2f3033')); }
      if (k % 6 === 3) { const [fx, fz] = st.posAt(k, sv, half + 2.1); box(fx, Wt.y + 0.2, fz, H[k], 0.4, 1.4, 1.1, '#2a2928'); }
    }
  }
  wallRun(1, st.N - 1); wallRun(-1, st.N - 1);
  for (const pl of Wt.polys) for (let e = 0; e < pl.length; e++) {
    const [ax, az] = pl[e], [bx, bz] = pl[(e + 1) % pl.length], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    const yaw = Math.atan2(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L;
    for (let d = 3; d < L; d += 6) {
      const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L, rd = st.roadDist(x, z);
      if (rd < half + 9 || rd > 95) continue;
      const top = Math.max(gy(x + nx * 7, z + nz * 7), gy(x - nx * 7, z - nz * 7)); if (top < Wt.y + 0.3) continue;
      box(x, bed, z, yaw, 9, top + 0.05 - bed, 6.3, Math.round(d / 6) % 2 ? IW.concrete : '#b5af9f', 0.02);
    }
  }
};

// the drop's lip: low walls on its run-up, and the boulders under its edge that you jump over. Every rock stays under
// the flight of the slowest car that clears the gap (DROP.v m/s off the lip, on the lip's own slope), DROP.clear m
// below it, so no car flies through one. Before, 14 rocks were scattered on and beside the line at any height up to
// a metre over the lip, and cars passed through them
const DROP = { v: 15, clear: 0.9 };
SETPIECES.sideDress = (c) => {
  const { st, half, R, gy } = c, at = st.P.at, Y = st.Y;
  if (at.drop) {
    const k = sIdx(st, at.drop), g = st.gaps.find(q => Math.abs(q.a - k) <= 1) || { a: k, b: k + 5 };
    iwSideWalls(c, k - 20, k, { color: '#a49f94' });
    const sl = (Y[g.a] - Y[g.a - 2]) / (2 * DS), L = (g.b - g.a) * DS, cols = ['#a49f94', '#96918a', '#8c877c', '#b3ad9e'];
    const fly = (d) => Y[g.a] + sl * d - GRAV * d * d / (2 * DROP.v * DROP.v) - DROP.clear; // falls all the way: its lowest over a rock is at the rock's far end
    for (let d = 1.2; d < L - 0.6; d += 1.7) for (let lat = -(half + 5); lat <= half + 5; lat += 2.1) {
      const r = R.range(1.1, 1.7), dd = Math.min(L - 0.4 - r, d + R.range(-0.3, 0.3)), [x, z] = st.posAt(g.a + dd / DS, 1, lat + R.range(-0.4, 0.4));
      const top = fly(dd + r * 1.1) - R.range(0, 0.5), gr = gy(x, z); if (top - gr < 0.3) continue;
      const sy = (top - gr) / 2 + 0.6; // the rock's foot sinks into the slope
      c.getB(x, z).add(P.dodec, mkMat(x, top - sy, z, R.f() * 6, r, sy, r * R.range(0.8, 1.1)), col(R.pick(cols)), 0.05, R.f);
    }
  }
};
// run-off the stage keeps clear of trees and props on the outside of a fast exit (gen.at.runoff: [[s0, s1, side, d]],
// side as posAt's, d metres past the road edge)
SETPIECES.sideDress.reserve = (c) => {
  const { st, half, occAdd } = c;
  for (const [s0, s1, sv, d] of st.P.at.runoff || []) for (let k = sIdx(st, s0); k <= sIdx(st, s1); k += 2) for (let e = 1.5; e <= d; e += 2) { const [x, z] = st.posAt(k, sv, half + e); occAdd(x, z, 1.5); }
};

/* ============================================================
   Landmarks for the drawn maps: the race circuit's furniture and a stylised ETH Zentrum.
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
  // white edge lines along the whole lap
  for (let i = 0; i < N - 1; i++) for (const side of [1, -1]) { const [x, z] = st.posAt(i + 0.5, side, half - 0.3); box(x, Y[i] + 0.04, z, H[i], 0.22, 0.02, DS * 1.04, '#efebe2'); }
  // kerbs: red and white blocks on both edges of every real corner, a little past entry and exit
  for (const n of st.notes) {
    if (n.kind !== 'corner' || n.sev > 5) continue;
    for (let i = n.i0 - 3; i <= n.i1 + 3; i++) {
      const k = wrap(i);
      for (const side of [1, -1]) { const [x, z] = st.posAt(k + 0.5, side, half + 0.55); box(x, Y[k] + 0.01, z, H[k], 1.15, 0.08, DS * 1.02, (i & 1) ? '#c8382c' : '#f1ece2'); }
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
  // main straight: grandstand on the left, pit building and pit wall on the right, grid boxes on the road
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
  for (let g = 0; g < 10; g++) { const k = wrap(s0 - 4 - g * 4), side = g % 2 ? 1 : -1, [x, z] = st.posAt(k, side, half * 0.45); box(x, Y[k] + 0.04, z, H[k], 2.6, 0.02, 0.3, '#efebe2'); }
  // trees well outside the run-off
  for (let n = 0; n < N * 0.5; n++) {
    const i = c.R.range(0, N - 1), side = c.R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + c.R.range(36, 90));
    if (st.roadDist(x, z) > half + 32 && c.occFree(x, z, 2)) c.addTree(x, z, c.R.range(0.9, 1.4), 'decid');
  }
  // spectators at the hairpin and the chicane
  for (const n of st.notes) if (n.kind === 'corner' && n.sev <= 2) crowd(n.apex, n.dir === 'L' ? -1 : 1, half + 26, half + 30, 12, 24);
};

/* ---------- ETH Zentrum ---------- */
// map pixels (OpenStreetMap, zoom 18 around the Hauptgebäude) -> world metres, same scale and orientation as the route
const ETH_S = 0.85 * 1.5, ethXZ = (px, py) => [(px - 400) * ETH_S, (py - 250) * ETH_S];
LANDMARKS.eth = (c) => {
  const { st, R, N, H, half, gy, crowd } = c, { box, solid, building } = lmTools(c);
  const ROOF = '#6f7378', COPPER = '#7f9c8c';
  // --- the Hauptgebäude: Semper's sandstone block round two courtyards with a cross wing, grey mansard roofs,
  // punched windows, and the dome over the west front facing the Polyterrasse
  {
    const [cx, cz] = ethXZ(512, 265), W = 127 * ETH_S, D = 170 * ETH_S, wing = 20, h = 22;
    const SAND = '#e6dcc5', BASE = '#cdbfa3', CORN = '#efe7d6', ROOF = '#6c7176', WIN = '#56606a', COPPER = '#6f8f80';
    const g0 = gy(cx, cz) - 0.6;
    box(cx, g0 - 0.5, cz, 0, W + 8, 0.9, D + 8, '#d8d0bf'); // plinth / courtyard paving, so nothing shows through
    // one wing: long in x when ew, else long in z; outward faces get windows (out = which sides face outward)
    const wingAt = (x, z, len, ew, hh, out) => {
      const sx = ew ? len : wing, sz = ew ? wing : len;
      box(x, g0, z, 0, sx, 5, sz, BASE); box(x, g0 + 5, z, 0, sx, hh - 5, sz, SAND, 0.015);
      box(x, g0 + hh - 0.2, z, 0, sx + 0.8, 1.0, sz + 0.8, CORN);
      c.getB(x, z).add(P.roof, mkMat(x, g0 + hh + 0.8, z, ew ? Math.PI / 2 : 0, ew ? sz : sx, 6, ew ? sx : sz), col(ROOF));
      for (const s of out) for (let f = 0; f < 5; f++) {
        const y = g0 + 1.6 + f * 4, wy = f === 0 ? 2.2 : 2.6;
        for (let t = -len / 2 + 3; t < len / 2 - 2; t += 3.4) {
          const wx = ew ? x + t : x + s * (wing / 2 + 0.06), wz = ew ? z + s * (wing / 2 + 0.06) : z + t;
          box(wx, y, wz, 0, ew ? 1.4 : 0.14, wy, ew ? 0.14 : 1.4, WIN);
        }
      }
      solid(x, z, 0, sx, sz);
    };
    wingAt(cx - W / 2 + wing / 2, cz, D, false, h + 2, [-1]);        // west wing, the front to the terrace
    wingAt(cx + W / 2 - wing / 2, cz, D, false, h, [1]);             // east wing on Rämistrasse
    wingAt(cx, cz - D / 2 + wing / 2, W - 2 * wing, true, h, [-1]);  // north
    wingAt(cx, cz + D / 2 - wing / 2, W - 2 * wing, true, h, [1]);   // south, on Karl-Schmid-Strasse
    wingAt(cx, cz, W - 2 * wing, true, h - 2, []);                   // the cross wing between the courtyards
    // the dome on the west front: square base, drum with pilasters, a copper cupola and a lantern
    const dx = cx - W / 2 + wing / 2 + 4, dz = cz, y0 = g0 + h + 2;
    box(dx, y0 - 2, dz, 0, 32, 5, 32, SAND);
    c.getB(dx, dz).add(P.cyl8, mkMat(dx, y0 + 3, dz, Math.PI / 8, 14, 9, 14), col(SAND));
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; c.getB(dx, dz).add(P.box, mkMat(dx + Math.cos(a) * 14.2, y0 + 3, dz + Math.sin(a) * 14.2, -a, 0.9, 9, 1.4), col(CORN)); }
    box(dx, y0 + 11.8, dz, 0, 30, 0.8, 30, CORN);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: COPPER, roughness: 0.55, metalness: 0.15, flatShading: true }));
    cup.position.set(dx, y0 + 12.4, dz); cup.scale.y = 1.15; cup.castShadow = true; cup.receiveShadow = true; c.W.group.add(cup);
    c.getB(dx, dz).add(P.cyl8, mkMat(dx, y0 + 27.8, dz, 0, 2.6, 4.2, 2.6), col(CORN));
    c.getB(dx, dz).add(P.cone7c, mkMat(dx, y0 + 32, dz, 0, 3, 3.6, 3), col(COPPER));
    // the west portico facing the terrace: a raised plinth, columns, an entablature and the name
    const fx = cx - W / 2 - 3, py = gy(fx, dz);
    box(fx - 1, py - 0.5, dz, 0, 7, 2.2, 52, BASE);
    for (let k = -6; k <= 6; k++) c.getB(fx, dz + k * 4).add(P.cyl8, mkMat(fx - 2.5, py + 1.7, dz + k * 4, 0, 0.85, 13, 0.85), col(CORN));
    box(fx - 2.5, py + 14.7, dz, 0, 3.2, 2.6, 54, SAND);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const g2 = cv.getContext('2d');
    g2.fillStyle = SAND; g2.fillRect(0, 0, 1024, 128); g2.fillStyle = '#3a3630'; g2.font = '400 80px Jost, Futura, "Helvetica Neue", sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('E T H   Z Ü R I C H', 512, 68);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(44, 5.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    sign.position.set(fx - 4.15, py + 16, dz); sign.rotation.y = -Math.PI / 2; c.W.group.add(sign);
    c.occAdd(cx, cz, Math.hypot(W, D) / 2 + 4);
  }
  // --- the Polyterrasse: a stone-paved plaza in front of the dome, with a balustrade where the hill drops to the city
  {
    for (let px = 322; px < 440; px += 8) for (let py = 198; py < 344; py += 8) {
      const [x, z] = ethXZ(px, py); if (st.roadDist(x, z) < half + 0.6) continue;
      box(x, gy(x, z) - 0.04, z, 0, 10.4, 0.08, 10.4, ((px + py) / 8) % 2 ? '#ddd7c9' : '#d7d0c1');
      c.occAdd(x, z, 6); // the terrace stays open: no city blocks on it
    }
    for (let py = 236; py < 346; py += 4) {
      const [x, z] = ethXZ(318, py); if (st.roadDist(x, z) < half + 2) continue;
      box(x, gy(x, z) - 0.2, z, 0, 0.6, 1.3, 5.2, '#cfc6b3'); solid(x, z, 0, 0.6, 5.2, 'wall');
    }
    for (const [px, py] of [[340, 300], [360, 320], [420, 205], [430, 335], [335, 335], [380, 340]]) { const [x, z] = ethXZ(px, py); if (st.roadDist(x, z) > half + 3) c.addTree(x, z, 1.2, 'decid'); }
  }
  // --- the Polybahn: top station, rails down the hill to Central, and the little red car halfway down
  {
    const [tx, tz] = ethXZ(300, 196); building(tx, tz, 0.1, 14, 10, 6, '#e6ddca', ROOF, { win: '#3f5a6b' });
    const a = ethXZ(296, 208), b = ethXZ(104, 224), steps = 46;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
      if (st.roadDist(x, z) < half + 1.2) continue;
      box(x, gy(x, z) - 0.1, z, ang, 2.6, 0.5, (Math.hypot(b[0] - a[0], b[1] - a[1]) / steps) * 1.04, '#8f897d');
      for (const s of [-0.6, 0.6]) box(x + Math.cos(ang) * s, gy(x, z) + 0.4, z - Math.sin(ang) * s, ang, 0.1, 0.12, (Math.hypot(b[0] - a[0], b[1] - a[1]) / steps) * 1.04, '#3c3b39');
      if (k === Math.round(steps * 0.45)) { const y = gy(x, z) + 0.5, pitch = Math.atan2(gy(a[0], a[1]) - gy(b[0], b[1]), Math.hypot(b[0] - a[0], b[1] - a[1])); c.getB(x, z).add(P.box, mkMat(x, y, z, ang, 2.4, 3.0, 8, pitch), col('#b8322a')); c.getB(x, z).add(P.box, mkMat(x, y + 1.6, z, ang, 2.5, 0.9, 7.4, pitch), col('#2f3a44')); solid(x, z, ang, 2.4, 8); }
    }
    c.occAdd((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 6);
  }
  // --- the Universität Zürich main building and its tower, across Karl-Schmid-Strasse
  {
    const [x, z] = ethXZ(540, 470);
    building(x, z, 0.12, 70, 46, 20, '#d8ccb2', ROOF, { win: '#525a5e' });
    const [tx, tz] = ethXZ(505, 452), y = gy(tx, tz) - 0.5;
    box(tx, y, tz, 0.12, 15, 52, 15, '#d2c5a9', 0.02);
    for (let f = 1; f < 13; f++) box(tx, y + f * 4, tz, 0.12, 15.3, 1.3, 15.3, f % 3 ? '#cbbea2' : '#5b5d5a');
    c.getB(tx, tz).add(P.cone5, mkMat(tx, y + 52, tz, 0.12 + 0.6, 11.5, 9, 11.5), col(COPPER));
    solid(tx, tz, 0.12, 15, 15);
  }
  // --- Central at the bottom: a tram island, two blue-and-white trams, and the Limmat beyond the quay
  {
    const end = N - 1, [ex, ez] = st.posAt(end, 0, 0), yE = st.Y[end], h = H[end];
    for (const s of [1, -1]) {
      const [x, z] = st.posAt(end - 30, s, half + 9);
      box(x, gy(x, z) - 0.2, z, h, 3.2, 0.5, 34, '#cfc8b8');
      c.getB(x, z).add(P.box, mkMat(x, gy(x, z) + 0.25, z, h, 2.5, 3.1, 28), col('#2a5fa4'));
      c.getB(x, z).add(P.box, mkMat(x, gy(x, z) + 1.7, z, h, 2.56, 1.0, 27.4), col('#e9ecee'));
      solid(x, z, h, 2.6, 28);
    }
    const [rx, rz] = st.posAt(end, 0, 0);
    const fx = rx + Math.sin(h) * 46, fz = rz + Math.cos(h) * 46;
    // rotation.y = h turns local x onto the road's sideways direction, so the river's long side (x) runs across the road
    const water = new THREE.Mesh(new THREE.BoxGeometry(300, 0.3, 70), new THREE.MeshStandardMaterial({ color: '#5f8a94', roughness: 0.25, metalness: 0.1 }));
    water.position.set(fx + Math.sin(h) * 35, yE - 1.2, fz + Math.cos(h) * 35); water.rotation.y = h; c.W.group.add(water);
    box(fx, yE - 2, fz, h, 300, 2.3, 1.2, '#b9b0a0');
    const Lx = Math.cos(h), Lz = -Math.sin(h);
    for (let t = -150; t <= 150; t += 2.5) c.addCircle(fx + Lx * t, fz + Lz * t, 1.3, 'wall'); // the quay wall stops a car short of the water
  }
  // --- the city: blocks along both sides of the route wherever there is room, avenue trees on Rämistrasse
  for (let i = 6; i < N - 6; i += 7) {
    for (const side of [1, -1]) {
      const w = R.range(18, 32), dd = R.range(14, 22), hh = R.range(11, 21), rad = Math.hypot(w, dd) / 2;
      const [x, z] = st.posAt(i, side, half + rad + R.range(3, 7));
      if (!c.roadOK(x, z, rad + 2.5) || !c.occFree(x, z, rad * 0.8)) continue; // the whole block, corners included, clears every road
      building(x, z, H[i], dd, w, hh, R.pick(c.B.house), R.pick(c.B.roof), { pitched: R.chance(0.45), pitch: R.range(4, 7) });
      c.occAdd(x, z, Math.max(w, dd) / 2 + 2);
    }
    if (i < N * 0.42 && i % 14 === 6) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 3.2); if (c.roadOK(x, z, 2.6) && c.occFree(x, z, 1.5)) c.addTree(x, z, 1.0, 'decid'); }
  }
  // students on the terrace and along Leonhardstrasse, a crowd at the bottom of the hill
  const near = (px, py) => { const [x, z] = ethXZ(px, py); return st.nearestIdx(x, z, 4); };
  for (const [px, py, side, n] of [[400, 300, 1, 14], [360, 262, -1, 12], [430, 360, 1, 8], [200, 232, 1, 10], [150, 238, -1, 10], [600, 120, -1, 8]]) { const i = near(px, py); if (i >= 0) crowd(i, side, half + 2.5, half + 6, n, 12); }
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

/* ---------- Coastal Tarmac: a level crossing, and a train that keeps its timetable ---------- */
SETPIECES.crossing = (c) => {
  const { st, half, gy, W } = c, X0 = st.crossing; if (!X0) return;
  const { box } = lmTools(c), i = X0.i, h = st.H[i], ang = h + Math.PI / 2 + X0.skew;
  const Dx = Math.sin(ang), Dz = Math.cos(ang), Px = Math.cos(ang), Pz = -Math.sin(ang), ox = st.X[i], oz = st.Z[i], yRoad = st.Y[i];
  // rail height along the line: the road's height at the crossing, the ground elsewhere, smoothed
  const RL = 260, ys = [];
  for (let s = -RL; s <= RL; s += 2) { const x = ox + Dx * s, z = oz + Dz * s, onRoad = st.roadDist(x, z) < half + 2; ys.push(onRoad ? yRoad : Math.max(gy(x, z), yRoad - 6)); }
  for (let p = 0; p < 6; p++) for (let k = 1; k < ys.length - 1; k++) ys[k] = (ys[k - 1] + ys[k] * 2 + ys[k + 1]) / 4;
  const railY = (s) => { const f = clamp((s + RL) / 2, 0, ys.length - 1.001), k = Math.floor(f); return lerp(ys[k], ys[k + 1], f - k); };
  for (let s = -RL; s <= RL; s += 1.25) {
    const x = ox + Dx * s, z = oz + Dz * s, y = railY(s), road = st.roadDist(x, z) < half + 0.6;
    if (!road) box(x, y - 0.08, z, ang, 3.4, 0.16, 1.3, '#9b958a'); // ballast
    box(x, y + (road ? 0.02 : 0.04), z, ang + Math.PI / 2, 2.5, 0.12, 0.26, road ? '#4a4846' : '#6b5a48');
  }
  for (const r of [-0.72, 0.72]) for (let s = -RL; s < RL; s += 6) { const x = ox + Dx * (s + 3) + Px * r, z = oz + Dz * (s + 3) + Pz * r; box(x, railY(s + 3) + 0.12, z, ang, 0.1, 0.14, 6.05, '#3c3b39'); }
  // barriers: a post and a striped boom on each side of the road, on both approaches; crossbuck signs and lamps
  W.booms = []; W.xLamps = [];
  const lampMat = new THREE.MeshBasicMaterial({ color: '#3a1410' });
  for (const side of [1, -1]) {
    const k = i + side * 4, [bx, bz] = st.posAt(k, side, half + 1.3), y = st.Y[k];
    box(bx, y - 0.2, bz, 0, 0.3, 1.6, 0.3, '#e9e6dd');
    const piv = new THREE.Group(); piv.position.set(bx, y + 1.2, bz); piv.rotation.y = st.H[k] + (side > 0 ? 0 : Math.PI);
    const arm = new THREE.Group(); piv.add(arm);
    for (let q = 0; q < 6; q++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(half * 0.34, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: q % 2 ? '#e9e6dd' : '#c8382c' })); seg.position.set(-(q + 0.5) * half * 0.34, 0, 0); seg.castShadow = true; arm.add(seg); }
    arm.rotation.z = -1.35; W.group.add(piv); W.booms.push(arm);
    const [sx, sz] = st.posAt(k, side, half + 2.4); box(sx, y - 0.2, sz, 0, 0.16, 3.2, 0.16, '#3b3a37');
    for (const r of [0.7, -0.7]) c.getB(sx, sz).add(P.box, mkMat(sx, y + 2.6, sz, st.H[k], 1.6, 0.2, 0.05, 0, r), col('#efe9dc'));
    for (const o of [-0.35, 0.35]) { const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), lampMat.clone()); lm.rotation.x = Math.PI / 2; lm.rotation.z = st.H[k]; const [lx, lz] = st.posAt(k + o * 0.5, side, half + 2.4); lm.position.set(lx, y + 2.05, lz); W.group.add(lm); W.xLamps.push(lm.material); }
  }
  // the train: a locomotive and four coaches, moved along the line by setpieceStep
  const train = new THREE.Group(), cars = [], CL = 18;
  const mkCar = (loco) => {
    const g2 = new THREE.Group(), body = loco ? '#c8382c' : '#2f5f8a', stripe = '#efe9dc';
    const m = (gw, gh, gl, colr, y, z = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gl), new THREE.MeshLambertMaterial({ color: colr })); me.position.set(0, y, z); me.castShadow = true; g2.add(me); return me; };
    m(2.9, 2.9, CL - 0.6, body, 2.0); m(2.95, 0.55, CL - 0.5, stripe, 2.4); m(2.75, 0.35, CL - 1.2, '#5d6266', 3.6);
    m(2.96, 0.7, CL - 2.6, '#2a3440', 2.9);
    if (loco) { m(2.6, 0.9, 2.4, '#2a3440', 2.9, CL / 2 - 1.6); m(0.6, 0.5, 1.2, '#5d6266', 3.95, 2); }
    for (const z of [-CL / 2 + 2.5, CL / 2 - 2.5]) m(2.4, 0.6, 2.6, '#2a2928', 0.5, z);
    return g2;
  };
  for (let k = 0; k < 5; k++) { const cg = mkCar(k === 0); train.add(cg); cars.push(cg); }
  W.group.add(train);
  W.train = { group: train, cars, CL, ox, oz, Dx, Dz, ang, railY, RL, i, n: 5 };
};
SETPIECES.crossing.reserve = (c) => { const X0 = c.st.crossing; if (!X0) return; const ang = c.st.H[X0.i] + Math.PI / 2 + X0.skew; for (let s = -260; s <= 260; s += 4) c.occAdd(c.st.X[X0.i] + Math.sin(ang) * s, c.st.Z[X0.i] + Math.cos(ang) * s, 4.5); };

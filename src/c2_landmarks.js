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

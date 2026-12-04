/* ============================================================
   The Zürich city map, phase 1: the layout (docs/zurich-city-map.md). Only in the Lab tab (LAB_STAGES, gl_lab), never
   in the campaign, online races or the leaderboards, while it is being built.
   Step 1, the terrain: the ground is swisstopo's terrain model (ZH2_DEM in c9_zurich2_dem.js, made by
   tools/zh2_terrain.js), a 2 m grid within 150 m of the route; buildWorld (c_world) takes it for the ground everywhere
   (gen.dem) instead of shaping land round a road, and draws no road ribbon. The route (Google Earth's "Main 2",
   tools/zurich2/main2.kml) is an orange line on the ground. Section 1: the GLC to the ETH main building.
   Streets, buildings and street furniture: OpenStreetMap (ZH2_OSM in c9_zurich2_osm.js, made by tools/zh2_osm.js),
   laid on the terrain by zh2City below; its paved ground drives as tarmac (st.sideRoadAt).
   Frame: x = E - ZH2_DEM.E0 (east), z = ZH2_DEM.N0 - N (south), y = H - ZH2_DEM.Y0 (metres above the lake).
   ============================================================ */
const ZH2 = (() => {
  const D = ZH2_DEM, cs = D.cs, nx = D.nx, nz = D.nz, grid = new Float32Array(nx * nz).fill(NaN);
  // decode: rows of [row, first column, count], each run a 16-bit first value then byte deltas (128: a 16-bit one), in cm
  const bin = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const rows = bin(D.rows), data = bin(D.data), r16 = (u, o) => { const v = u[o] | (u[o + 1] << 8); return v > 32767 ? v - 65536 : v; };
  let p = 0;
  for (let q = 0; q < rows.length; q += 6) {
    const j = rows[q] | (rows[q + 1] << 8), i0 = rows[q + 2] | (rows[q + 3] << 8), n = rows[q + 4] | (rows[q + 5] << 8);
    let v = r16(data, p); p += 2; grid[j * nx + i0] = v / 100;
    for (let k = 1; k < n; k++) { const b = data[p++]; if (b === 128) { v += r16(data, p); p += 2; } else v += b > 127 ? b - 256 : b; grid[j * nx + i0 + k] = v / 100; }
  }
  // the height at a point: the grid's own value at its points, bilinear between them (NaN off the model)
  const at = (x, z) => {
    const fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return NaN;
    const u = fx - i, v = fz - j, i1 = Math.min(nx - 1, i + 1), j1 = Math.min(nz - 1, j + 1);
    const a = grid[j * nx + i], b = grid[j * nx + i1], c = grid[j1 * nx + i], d = grid[j1 * nx + i1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  return {
    at, grid,
    LINE: { w: 0.35, lift: 0.2, col: '#f08a1c', run: '#9a9a96' }, // the route's line: half-width, height over the ground, colour (the run-out grey)
    def: {
      id: 'zurich2', name: 'Zürich · Layout', mode: 'rally', biome: 'zurich', seed: 4114, tod: 0, weather: 'clear', lab: true, noBoard: true,
      blurb: 'Work in progress (Lab only): section 1, from the GLC down the Gloriarank to the ETH main building, on swisstopo’s terrain with OpenStreetMap’s streets and buildings. The orange line is the route.',
      gen: { dem: { cs, reach: 150, at }, path: D.route, landmarks: 'zurich2', half: 5, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 0, runout: 70, groupB: false,
        at: { surf: [[0, 'tarmac']] } } },
  };
})();
const LAB_STAGES = [ZH2.def]; // maps that show only in the Lab tab (gl_lab)

// the map: the city from OpenStreetMap (zh2City), then the route as a line on the ground over it
LANDMARKS.zurich2 = (c) => { zh2City(c); zh2Line(c); };
// the route as a line on the ground: orange from start to finish, grey on the run-out
function zh2Line(c) {
  const { W, st, N } = c, L = ZH2.LINE, pos = [], cols = [], oc = col(L.col), rc = col(L.run);
  const edge = (i, side) => { const [x, z] = st.posAt(i, side, L.w); return [x, st.heightAt(x, z) + L.lift, z]; };
  for (let i = 0; i + 1 < N; i++) {
    const a0 = edge(i, -1), a1 = edge(i, 1), b0 = edge(i + 1, -1), b1 = edge(i + 1, 1), k = i >= st.finishIdx ? rc : oc;
    pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    for (let q = 0; q < 6; q++) cols.push(k.r, k.g, k.b);
  }
  // face up: if the first triangle's normal points down, turn every triangle round
  const ux = pos[3] - pos[0], uz = pos[5] - pos[2], vx = pos[6] - pos[0], vz = pos[8] - pos[2];
  if (uz * vx - ux * vz < 0) for (let k = 0; k < pos.length; k += 9) for (let q = 0; q < 3; q++) { const t = pos[k + 3 + q]; pos[k + 3 + q] = pos[k + 6 + q]; pos[k + 6 + q] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 })); m.receiveShadow = true; W.group.add(m); // over the streets (c9 zh2City's layers)
}

/* ---- Steps 3 and 4 from OpenStreetMap (ZH2_OSM in c9_zurich2_osm.js, made by tools/zh2_osm.js): the real streets at their
   real widths, pavements, paths and steps, squares, car parks and their bays, lawns, parks and flower beds, building sites,
   tram platforms and shelters, tram tracks, marked (yellow) crossings, kerbs where a street meets its pavement, walls,
   hedges and fences, every building on its own footprint at its own height (dressed with c8_city's facades), the trees
   OSM knows one by one, and the street furniture (lamps, benches, bins, bicycle stands, bollards, drinking fountains,
   post boxes, ticket machines). Everything is laid on the terrain model; the paved ground drives as tarmac
   (st.sideRoadAt), and buildings, walls, hedges, fences, trees and poles are walls for the car. Nothing stands on the
   route's own road (the tool leaves it out). ---- */
const ZH2C = {
  lift: { grass: 0.04, dirt: 0.05, gravel: 0.06, paving: 0.06, asphalt: 0.09, plat: 0.24, mark: 0.12 }, // height over the ground per layer (higher wins where they overlap)
  offset: { grass: 1, dirt: 1, gravel: 2, paving: 2, plat: 2, asphalt: 3, mark: 4 }, // and its polygon offset (the depth buffer can't tell a few cm apart from the camera's height)
  coarse: 4, // lawns and building sites: their triangles' longest side (m)
  chunk: 160, // the layers' meshes are cut into squares this size, so the ones off screen aren't drawn
  asph: '#6e6f72', dirt: '#a08a6c', kerb: '#bdb8ac', rail: '#8e9194', zebra: '#f0c43a', bay: '#ecebe4', railGauge: 1.0, railW: 0.11,
  wall: '#b9b2a4', retain: '#a8a49a', hedge: '#4f6b3c', fence: '#5f6366', hoard: '#e9e7e0', post: '#f2c400', ticket: '#2b5d9c',
  apron: 4.5, // the route's own road, paved where OSM has nothing (half-width, m)
  tree: { h: 9, k: 7, min: 1.1, max: 2.0 }, // a tree's scale from its height in OSM (h when not given): h / k, clamped
};
function zh2AsphaltMat() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(2026);
  x.fillStyle = '#c4c5c7'; x.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.012 + R() * 0.02})`; const r0 = 20 + R() * 60, px = R() * 256, py = R() * 256; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.arc(px + ox, py + oy, r0, 0, TAU); x.fill(); } } // soft patches
  for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + R() * 0.12})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R() * 1.6); } // grain
  x.strokeStyle = 'rgba(30,30,30,0.18)'; x.lineWidth = 1; for (let k = 0; k < 5; k++) { x.beginPath(); let px = R() * 256, py = R() * 256; x.moveTo(px, py); for (let q = 0; q < 6; q++) { px += (R() - 0.5) * 40; py += (R() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } // cracks
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t, color: ZH2C.asph, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
}
function zh2City(c) {
  const { W, st, R, gy, half } = c, O = ZH2_OSM, T = flTools(c), Z = zhTools(c, T), L = ZH2C.lift;
  const pl = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 10, a[k + 1] / 10]); return p; };
  const ok = (x, z) => Number.isFinite(ZH2.at(x, z)), rd = (x, z) => st.roadDist(x, z); // ok: on the terrain model (gy has a fallback off it)
  /* ---- the paved ground under the car: a 1 m raster over the terrain model (1 asphalt, 2 paving, 3 gravel) ---- */
  const D = ZH2_DEM, gx0 = D.x0, gz0 = D.z0, GW = Math.ceil(D.nx * D.cs), GH = Math.ceil(D.nz * D.cs), surf = new Uint8Array(GW * GH);
  const stamp = (x, z, code) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); if (i >= 0 && j >= 0 && i < GW && j < GH && (surf[j * GW + i] === 0 || code < surf[j * GW + i])) surf[j * GW + i] = code; };
  const surfAt = (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); return i >= 0 && j >= 0 && i < GW && j < GH ? surf[j * GW + i] : 0; };
  const stampSeg = (a, b, w, code) => { const r = w / 2, x0 = Math.floor(Math.min(a[0], b[0]) - r), x1 = Math.ceil(Math.max(a[0], b[0]) + r), z0 = Math.floor(Math.min(a[1], b[1]) - r), z1 = Math.ceil(Math.max(a[1], b[1]) + r);
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) { const px = x + 0.5, pz = z + 0.5; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz) <= r) stamp(px, pz, code); } };
  /* ---- draped layers: triangles on the terrain, one mesh per material ---- */
  const lay = {}, layer = (k, x, z) => { const key = k + ':' + Math.floor(x / ZH2C.chunk) + ':' + Math.floor(z / ZH2C.chunk); return lay[key] || (lay[key] = { k, pos: [], uv: [], col: [] }); };
  const tri = (k, a, b, d, cl) => {
    const A = layer(k, a[0], a[1]), lf = L[k] != null ? L[k] : L.mark, P3 = [a, b, d].map(q => [q[0], gy(q[0], q[1]) + lf, q[1]]);
    if (!ok(a[0], a[1]) || !ok(b[0], b[1]) || !ok(d[0], d[1])) return;
    if ((P3[1][2] - P3[0][2]) * (P3[2][0] - P3[0][0]) - (P3[1][0] - P3[0][0]) * (P3[2][2] - P3[0][2]) < 0) { const t = P3[1]; P3[1] = P3[2]; P3[2] = t; } // facing up
    for (const q of P3) { A.pos.push(q[0], q[1], q[2]); A.uv.push(q[0] / (k === 'asphalt' ? 6 : 7), q[2] / (k === 'asphalt' ? 6 : 7)); if (cl) A.col.push(cl.r, cl.g, cl.b); }
  };
  /* a convex polygon in plan laid on the ground, flush with it and its edges exact: split in halves along the terrain
     model's 2 m grid until the ground under each piece is one plane (down to one cell, cut along its diagonal as
     terrainAt splits it); city streets mostly lie on even slopes, so most of it goes down in a few large pieces */
  const CSG = D.cs, clipH = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  // is the ground over this stretch of the grid (cell corners X0..X1, Z0..Z1) one plane, to within tol?
  const flatOver = (X0, Z0, X1, Z1, tol) => {
    const h00 = gy(X0, Z0), hx = (gy(X1, Z0) - h00) / (X1 - X0), hz = (gy(X0, Z1) - h00) / (Z1 - Z0);
    for (let x = X0; x <= X1; x += CSG) for (let z = Z0; z <= Z1; z += CSG) { const h = gy(x, z); if (!ok(x, z) || !(Math.abs(h - h00 - (x - X0) * hx - (z - Z0) * hz) <= tol)) return false; }
    return true;
  };
  const drape = (k, poly, cl) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of poly) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
    const X0 = Math.floor(x0 / CSG) * CSG, Z0 = Math.floor(z0 / CSG) * CSG, X1 = Math.max(X0 + CSG, Math.ceil(x1 / CSG) * CSG), Z1 = Math.max(Z0 + CSG, Math.ceil(z1 / CSG) * CSG);
    const fan = (h) => { for (let n = 1; n + 1 < h.length; n++) tri(k, h[0], h[n], h[n + 1], cl); }, tol = (L[k] != null ? L[k] : L.mark) * 0.45; // below its height over the ground: the ground never shows through
    if (X1 - X0 <= CSG && Z1 - Z0 <= CSG) { // one cell: whole if it is flat, else cut along its diagonal
      if (flatOver(X0, Z0, X1, Z1, tol)) return fan(poly);
      for (const sg of [1, -1]) fan(clipH(poly, p => sg * ((p[1] - Z0) - (p[0] - X0)))); return;
    }
    if (flatOver(X0, Z0, X1, Z1, tol)) return fan(poly); // the ground under it is one plane: laid whole
    if (X1 - X0 >= Z1 - Z0) { const xm = X0 + Math.floor((X1 - X0) / CSG / 2) * CSG; const a = clipH(poly, p => xm - p[0]), b = clipH(poly, p => p[0] - xm); if (a.length > 2) drape(k, a, cl); if (b.length > 2) drape(k, b, cl); }
    else { const zm = Z0 + Math.floor((Z1 - Z0) / CSG / 2) * CSG; const a = clipH(poly, p => zm - p[1]), b = clipH(poly, p => p[1] - zm); if (a.length > 2) drape(k, a, cl); if (b.length > 2) drape(k, b, cl); }
  };
  // a quad laid on the ground: exact (drape) or, for thin things, cut every 2 m along it (a few cm off the ground's folds at most)
  const quad = (k, q, cl, exact) => {
    if (exact) return drape(k, q, cl);
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2)), L2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < n; i++) { const a = L2(q[0], q[1], i / n), b = L2(q[0], q[1], (i + 1) / n), c2 = L2(q[3], q[2], (i + 1) / n), d2 = L2(q[3], q[2], i / n); tri(k, a, b, c2, cl); tri(k, a, c2, d2, cl); }
  };
  // a strip w wide along a -> b (o: its offset to the side)
  const strip = (k, a, b, w, cl, o = 0, exact = false) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], Ls = Math.hypot(dx, dz); if (Ls < 0.01) return;
    const nx = -dz / Ls, nz = dx / Ls, v0 = o - w / 2, v1 = o + w / 2;
    quad(k, [[a[0] + nx * v0, a[1] + nz * v0], [b[0] + nx * v0, b[1] + nz * v0], [b[0] + nx * v1, b[1] + nz * v1], [a[0] + nx * v1, a[1] + nz * v1]], cl, exact);
  };
  const disc = (k, x, z, r, cl) => { const n = r > 3 ? 16 : r > 1.2 ? 10 : 6, p = []; for (let q = 0; q < n; q++) p.push([x + Math.cos(q / n * TAU) * r, z + Math.sin(q / n * TAU) * r]); drape(k, p, cl); };
  // a street or path: mitred quads along it (they share their edges), round ends (they fill the junctions) and a round
  // join where it bends too sharply to mitre; wide ones laid exactly, narrow ones cut along only
  const ribbon = (k, p, w, code) => {
    const n = p.length, exact = w > 3.5, off = [];
    for (let i = 0; i < n; i++) { // the offset at each point: the mitre of its two pieces, clamped
      const a = p[Math.max(0, i - 1)], b = p[i], c2 = p[Math.min(n - 1, i + 1)], h0 = Math.atan2(b[0] - a[0], b[1] - a[1]), h1 = Math.atan2(c2[0] - b[0], c2[1] - b[1]);
      const ha = i === 0 ? h1 : i === n - 1 ? h0 : h0 + wrapA(h1 - h0) / 2, t = i === 0 || i === n - 1 ? 0 : Math.abs(wrapA(h1 - h0)) / 2, m = Math.min(1 / Math.cos(Math.min(t, 1.0)), 1.8);
      off.push([Math.cos(ha) * m * w / 2, -Math.sin(ha) * m * w / 2, t > 0.5]); }
    for (let i = 0; i + 1 < n; i++) { const a = p[i], b = p[i + 1], oa = off[i], ob = off[i + 1]; quad(k, [[a[0] - oa[0], a[1] - oa[1]], [b[0] - ob[0], b[1] - ob[1]], [b[0] + ob[0], b[1] + ob[1]], [a[0] + oa[0], a[1] + oa[1]]], null, exact); if (code) stampSeg(a, b, w, code); }
    for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || off[i][2]) disc(k, p[i][0], p[i][1], w / 2);
  };
  // a triangle split until no side is longer than m metres, each piece's corners on the ground (lawns, building sites:
  // the ground under them is green too, so a fold showing through doesn't matter)
  const coarse = (k, a, b, d, m) => { const l0 = Math.hypot(b[0] - a[0], b[1] - a[1]), l1 = Math.hypot(d[0] - b[0], d[1] - b[1]), l2 = Math.hypot(a[0] - d[0], a[1] - d[1]), lm = Math.max(l0, l1, l2);
    if (lm <= m) return tri(k, a, b, d); const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (lm === l0) { const e = mid(a, b); coarse(k, a, e, d, m); coarse(k, e, b, d, m); } else if (lm === l1) { const e = mid(b, d); coarse(k, a, b, e, m); coarse(k, a, e, d, m); } else { const e = mid(d, a); coarse(k, a, b, e, m); coarse(k, e, b, d, m); } };
  // an area (outer ring and holes): triangulated, then laid on the ground (exact, or coarse for lawns and sites); its cells marked in the raster
  const area = (k, outer, holes, code, cl) => {
    let tris = []; try { tris = THREE.ShapeUtils.triangulateShape(outer.map(q => new THREE.Vector2(q[0], q[1])), holes.map(h => h.map(q => new THREE.Vector2(q[0], q[1])))); } catch (e) { tris = []; }
    const all = outer.concat(...holes), rough = k === 'grass' || k === 'dirt'; for (const [a, b, d] of tris) if (all[a] && all[b] && all[d]) { if (rough) coarse(k, all[a], all[b], all[d], ZH2C.coarse); else drape(k, [all[a], all[b], all[d]], cl); }
    if (!code) return; const xs = outer.map(q => q[0]), zs = outer.map(q => q[1]);
    for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) if (zhIn(x + 0.5, z + 0.5, outer) && !holes.some(h => zhIn(x + 0.5, z + 0.5, h))) stamp(x + 0.5, z + 0.5, code);
  };
  const corridor = (x, z, m = 0.6) => rd(x, z) < half + m; // on the route's own road
  // a line of pieces (walls, hedges, fences, kerbs of a platform): each piece at most step m long; skips the route's road
  const pieces = (p, step, fn) => { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(Ls / step));
    for (let q = 0; q < n; q++) { const x0 = a[0] + (b[0] - a[0]) * q / n, z0 = a[1] + (b[1] - a[1]) * q / n, x1 = a[0] + (b[0] - a[0]) * (q + 1) / n, z1 = a[1] + (b[1] - a[1]) * (q + 1) / n, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!ok(x0, z0) || !ok(x1, z1) || corridor(mx, mz, 0.8)) continue; fn(mx, mz, Math.atan2(x1 - x0, z1 - z0), Ls / n, Math.min(gy(x0, z0), gy(x1, z1)), Math.max(gy(x0, z0), gy(x1, z1))); } } };

  /* ---- areas first (streets are drawn over them) ---- */
  const AREA = { parking: ['asphalt', 1], plaza: ['paving', 2], platform: ['plat', 0], park: ['grass', 0], grass: ['grass', 0], flowers: ['grass', 0], pitch: ['grass', 0], site: ['dirt', 3] };
  for (const [kind, o, ...h] of O.areas) {
    const outer = pl(o), holes = h.map(pl);
    if (kind === 'bay') { for (let i = 0; i < outer.length; i++) strip('mark', outer[i], outer[(i + 1) % outer.length], 0.12, col(ZH2C.bay)); continue; }
    const [k, code] = AREA[kind]; area(k, outer, holes, code);
    if (kind === 'platform') pieces(outer.concat([outer[0]]), 3, (x, z, yaw, len, g0, g1) => T.add(P.box, x, g0 - 0.2, z, yaw, 0.22, g1 - g0 + 0.2 + L.plat, len, ZH2C.kerb));
    if (kind === 'flowers') for (let n = 0; n < 40; n++) { const xs = outer.map(q => q[0]), zs = outer.map(q => q[1]), x = R.range(Math.min(...xs), Math.max(...xs)), z = R.range(Math.min(...zs), Math.max(...zs)); if (zhIn(x, z, outer) && ok(x, z) && !corridor(x, z, 1.5) && c.occFree(x, z, 0.9)) { (n % 3 ? Z.shrub : Z.flowers)(x, z); c.occAdd(x, z, 1.1); } }
    if (kind === 'site') pieces(outer.concat([outer[0]]), 2.5, (x, z, yaw, len, g0) => { T.add(P.box, x, g0 - 0.3, z, yaw, 0.08, 2.5, len * 1.01, ZH2C.hoard, 0.04); if (rd(x, z) < 60) c.addBox(x, z, 0.1, len / 2, yaw, 'wall'); });
  }
  /* ---- streets, paths, steps, platforms mapped as lines ---- */
  const KIND = { r: ['asphalt', 1], s: ['asphalt', 1], a: ['asphalt', 1], c: ['asphalt', 1], p: ['paving', 2], f: ['paving', 2], t: ['paving', 2], g: ['gravel', 3], P: ['plat', 0] };
  const order = ['g', 'f', 't', 'p', 'P', 'c', 'a', 's', 'r'], cars = [];
  for (const kd of order) for (const [kind, w10, a] of O.roads) {
    if (kind !== kd) continue; const p = pl(a), w = w10 / 10, [k, code] = KIND[kind]; ribbon(k, p, w, code);
    if (kind === 'r' || kind === 's') cars.push([p, w]);
    if (kind === 't') for (let i = 0; i + 1 < p.length; i++) { const Ls = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let s = 0.35; s < Ls; s += 0.7) { const u = s / Ls, x = p[i][0] + (p[i + 1][0] - p[i][0]) * u, z = p[i][1] + (p[i + 1][1] - p[i][1]) * u; strip('mark', [x, z], [x + (p[i + 1][0] - p[i][0]) / Ls * 0.06, z + (p[i + 1][1] - p[i][1]) / Ls * 0.06], w * 0.95, col('#a39d90')); } } // the steps' nosings
    if (kind === 'P') for (const s of [-1, 1]) pieces(p, 3, (x, z, yaw, len, g0, g1) => { const ox = Math.cos(yaw) * s * w / 2, oz = -Math.sin(yaw) * s * w / 2; T.add(P.box, x + ox, g0 - 0.2, z + oz, yaw, 0.22, g1 - g0 + 0.2 + L.plat, len, ZH2C.kerb); });
  }
  // the route's own road where OSM maps nothing paved (the start in front of the GLC): a paved strip along it over
  // every run of the route whose width crosses unpaved ground
  { const hw = ZH2C.apron, bare = (i) => { for (let v = -hw; v <= hw; v += 1) { const [x, z] = st.posAt(i, 1, v); if (ok(x, z) && surfAt(x, z) === 0) return true; } return false; };
    let run = []; for (let i = 0; i < c.N; i++) { if (bare(i)) run.push([c.X[i], c.Z[i]]); else { if (run.length > 1) ribbon('paving', run, 2 * hw, 2); run = []; } } if (run.length > 1) ribbon('paving', run, 2 * hw, 2); }
  // kerbs: along a street's edge wherever paving lies just beyond it (not across a junction's mouth or a car park's entrance)
  { const kc = col(ZH2C.kerb);
    for (const [p, w] of cars) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Ls < 0.5) continue; const ux = (b[0] - a[0]) / Ls, uz = (b[1] - a[1]) / Ls;
      for (const s of [-1, 1]) for (let q = 0; q < Ls; q += 1) { const q1 = Math.min(Ls, q + 1), m = (q + q1) / 2, ex = a[0] + ux * m - uz * s * (w / 2 + 0.6), ez = a[1] + uz * m + ux * s * (w / 2 + 0.6), ix = a[0] + ux * m - uz * s * (w / 2 - 0.4), iz = a[1] + uz * m + ux * s * (w / 2 - 0.4);
        if (surfAt(ex, ez) === 2 && surfAt(ix, iz) === 1) strip('mark', [a[0] + ux * q, a[1] + uz * q], [a[0] + ux * q1, a[1] + uz * q1], 0.25, kc, s * w / 2); } } }
  // tram tracks: two rails a metre apart (Zürich's trams run on metre gauge)
  { const rc = col(ZH2C.rail); for (const a of O.tram) { const p = pl(a); for (let i = 0; i + 1 < p.length; i++) for (const s of [-1, 1]) strip('mark', p[i], p[i + 1], ZH2C.railW, rc, s * ZH2C.railGauge / 2); } }
  // marked crossings: yellow bars across the street, half a metre wide and apart, on the asphalt only
  { const zc = col(ZH2C.zebra); for (const a of O.cross) { const [p0, p1] = pl(a), Ls = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / Ls, uz = (p1[1] - p0[1]) / Ls;
    for (let s = 0.25; s < Ls; s += 1.0) { const x = p0[0] + ux * s, z = p0[1] + uz * s; if (surfAt(x, z) !== 1) continue; strip('mark', [x - uz * 1.6, z + ux * 1.6], [x + uz * 1.6, z - ux * 1.6], 0.5, zc); } } }
  // the layers' meshes (one per layer and chunk), each with its own polygon offset
  { const mats = {}, mat = (k) => mats[k] || (mats[k] = (() => { const m = k === 'asphalt' ? zh2AsphaltMat() : k === 'mark' ? new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true }) : zhGroundMat(k === 'plat' ? 'paving' : k === 'dirt' ? 'gravel' : k); if (k === 'dirt') m.color.set(ZH2C.dirt); m.polygonOffset = true; m.polygonOffsetFactor = -ZH2C.offset[k]; m.polygonOffsetUnits = -2 * ZH2C.offset[k]; return m; })());
    for (const A of Object.values(lay)) { if (!A.pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
      if (A.k === 'mark') g.setAttribute('color', new THREE.Float32BufferAttribute(A.col, 3)); else g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2)); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat(A.k)); m.receiveShadow = true; W.group.add(m); } }
  // the paved ground drives as tarmac, gravel as gravel; no progress of its own (main), so the route still counts
  st.sideRoadAt = (x, z) => { const s = surfAt(x, z); return s ? { surf: s === 3 ? 1 : 0, gap: false, main: null, street: true } : null; };

  /* ---- buildings: their footprints at their heights, c8_city's facades; a wall collider along every outer edge ---- */
  const M = new CityMesh(), parapet = (a, b, nx, nz) => { const Lp = Math.hypot(b[0] - a[0], b[2] - a[2]), x = (a[0] + b[0]) / 2 - nx * 0.15, z = (a[2] + b[2]) / 2 - nz * 0.15; T.add(P.box, x, (a[1] + b[1]) / 2 - 0.1, z, Math.atan2(b[0] - a[0], b[2] - a[2]), 0.35, 0.65, Lp + 0.3, '#d6d2c8'); };
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
  const style = (kind, flatRoof, h, name, r) => {
    if (/Hauptgebäude/.test(name)) return { wall: 'sand', plinth: 'plinth', gf: 'plinth', tint: '#e8dcc6', roof: 'tile', roofTint: '#8a5a48', shops: 0 };
    if (/GLC/.test(name)) return { wall: 'glass', plinth: 'lobby', gf: 'lobby', tint: '#e6e8e8', roof: 'flat', roofTint: '#a9a69e', shops: 0 };
    if (kind === 'shed') { const wl = r() < 0.6 ? 'blank' : 'plank'; return { wall: wl, plinth: wl, gf: wl, tint: pick(r, CITY.plaster), roof: flatRoof ? 'flat' : 'tile', roofTint: pick(r, flatRoof ? CITY.flat : CITY.tile), shops: 0 }; }
    if (kind === 'home') { const wl = pick(r, ['old_a', 'old_a', 'old_b', 'old_b', 'sand', 'post']); return { wall: wl, plinth: 'plinth', gf: 'auto', tint: pick(r, wl === 'sand' ? CITY.sandstone : CITY.plaster), roof: flatRoof ? (r() < 0.2 ? 'green' : 'flat') : 'tile', roofTint: pick(r, flatRoof ? CITY.flat : CITY.tile), shops: 0.3 }; }
    if (!flatRoof) return { wall: pick(r, ['sand', 'old_b']), plinth: 'plinth', gf: 'plinth', tint: pick(r, CITY.sandstone), roof: r() < 0.25 ? 'copper' : 'tile', roofTint: pick(r, CITY.tile), shops: 0 };
    const wl = h > 14 && r() < 0.3 ? 'glass' : pick(r, ['post', 'ribbon', 'post', 'ribbon', 'old_b']), green = r() < 0.15;
    return { wall: wl, plinth: wl === 'glass' || wl === 'ribbon' ? 'lobby' : 'plinth', gf: 'auto', tint: pick(r, wl === 'old_b' ? CITY.plaster : CITY.modern), roof: green ? 'green' : 'flat', roofTint: green ? '#ffffff' : pick(r, CITY.flat), shops: kind === 'yes' ? 0.3 : 0.08 };
  };
  O.bld.forEach((b, n) => {
    const h = b[0] / 10, kind = b[1], roofShape = b[2], name = b[b.length - 1], outer = pl(b[3]), holes = b.slice(4, -1).map(pl);
    if (outer.some(q => !ok(q[0], q[1]))) return; const g = outer.map(q => gy(q[0], q[1]));
    const r = mulberry32(n * 7919 + 13), gMin = Math.min(...g), gMax = Math.max(...g), ob = zhOBB(outer), fill = Math.abs(zhArea(outer)) / ob.A;
    const pitched = /hipped|gabled|pyramidal|half-hip|mansard|gambrel|skillion/.test(roofShape) && fill > 0.78 && !holes.length;
    const st2 = style(kind, !pitched, h, name, r), y1 = Math.max(gMin + h, gMax + 3);
    let faces;
    if (pitched) { const rise = Math.min(7, Math.min(ob.len, ob.wid) * 0.36), eave = Math.max(y1 - rise, gMax + 2.6); faces = ob.len >= ob.wid ? cityHipRoof(ob.x, ob.z, ob.yaw, ob.len, ob.wid, eave, rise) : cityHipRoof(ob.x, ob.z, ob.yaw + Math.PI / 2, ob.wid, ob.len, eave, rise); }
    else { const ccw = (q) => zhArea(q) > 0 ? q : q.slice().reverse(), cw = (q) => zhArea(q) > 0 ? q.slice().reverse() : q; faces = [[ccw(outer).map(q => [q[0], y1, q[1]]), ...holes.map(hq => cw(hq).map(q => [q[0], y1, q[1]]))]]; }
    cityBuilding(M, faces, Object.assign({ base: gMin, rd, R: { f: r }, c: null, parapet }, st2));
    for (let i = 0; i < outer.length; i++) { const a = outer[i], e = outer[(i + 1) % outer.length], dx = e[0] - a[0], dz = e[1] - a[1], Le = Math.hypot(dx, dz); if (Le < 0.3) continue;
      const s = zhArea(outer) > 0 ? 1 : -1, nx = dz / Le * s, nz = -dx / Le * s; c.addBox((a[0] + e[0]) / 2 + nx * 0.3, (a[1] + e[1]) / 2 + nz * 0.3, 0.35, Le / 2, Math.atan2(dx, dz), 'house'); }
    for (let x = ob.x - ob.len; x <= ob.x + ob.len; x += 3) for (let z = ob.z - ob.len; z <= ob.z + ob.len; z += 3) if (zhIn(x, z, outer)) c.occAdd(x, z, 2.2);
  });
  for (const m of M.meshes()) W.group.add(m);
  // canopies (building=roof): a thin roof on four posts
  for (const [h10, a] of O.roofs) { const p = pl(a); if (p.some(q => !ok(q[0], q[1]))) continue; const g = p.map(q => gy(q[0], q[1])); const ob = zhOBB(p), y = Math.min(...g) + h10 / 10;
    T.add(P.box, ob.x, y, ob.z, ob.yaw, ob.wid, 0.22, ob.len, '#d4d6d6'); T.add(P.box, ob.x, y + 0.22, ob.z, ob.yaw, ob.wid * 0.98, 0.04, ob.len * 0.98, '#9ea6aa');
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const [x, z] = T.at(ob.x, ob.z, ob.yaw, u * (ob.len / 2 - 0.4), v * (ob.wid / 2 - 0.4)); if (!ok(x, z) || corridor(x, z, 0.4)) continue; T.add(P.cyl8, x, gy(x, z) - 0.1, z, 0, 0.09, y - gy(x, z) + 0.1, 0.09, '#6a6e70'); c.addCircle(x, z, 0.12, 'pole'); } }

  /* ---- walls, hedges, fences ---- */
  for (const [kind, h10, a] of O.walls) {
    const p = pl(a), hh = h10 / 10;
    if (kind === 'hedge') pieces(p, 2, (x, z, yaw, len, g0) => { T.add(P.box, x, g0 - 0.1, z, yaw, 0.9, (hh || 1.4) + 0.1, len * 1.05, ZH2C.hedge, 0.12); c.addBox(x, z, 0.45, len / 2, yaw, 'wall'); c.occAdd(x, z, 1); });
    else if (kind === 'fence' || kind === 'guard_rail') pieces(p, 2.5, (x, z, yaw, len, g0) => { const fh = hh || (kind === 'fence' ? 1.3 : 0.8); T.add(P.box, x, g0, z, yaw, 0.04, fh, len, ZH2C.fence); const [px, pz] = T.at(x, z, yaw, -len / 2, 0); T.add(P.cyl5, px, g0 - 0.1, pz, 0, 0.05, fh + 0.15, 0.05, ZH2C.fence); c.addBox(x, z, 0.06, len / 2, yaw, 'wall'); });
    else pieces(p, 3, (x, z, yaw, len, g0, g1) => { const top = kind === 'retaining_wall' ? g1 + (hh || 0.7) : g0 + (hh || 1.1); T.add(P.box, x, g0 - 0.4, z, yaw, 0.35, top - g0 + 0.4, len * 1.02, kind === 'retaining_wall' ? ZH2C.retain : ZH2C.wall, 0.04); c.addBox(x, z, 0.2, len / 2, yaw, 'wall'); c.occAdd(x, z, 0.8); });
  }
  /* ---- trees: every one OSM knows, sized by its height ---- */
  for (let k = 0; k < O.trees.length; k += 3) { const x = O.trees[k] / 10, z = O.trees[k + 1] / 10, h = O.trees[k + 2] / 10 || ZH2C.tree.h; if (!ok(x, z) || corridor(x, z, 1.2)) continue; c.addTree(x, z, clamp(h / ZH2C.tree.k, ZH2C.tree.min, ZH2C.tree.max), 'tree'); }
  /* ---- street furniture ---- */
  const faceRoad = (x, z) => { const p = st.project(x, z); return p ? T.face(p.i, p.lat > 0 ? 1 : -1) : 0; };
  for (const [kind, x10, z10, dir] of O.pts) {
    const x = x10 / 10, z = z10 / 10; if (!ok(x, z) || corridor(x, z, 0.8)) continue;
    const y = gy(x, z), yaw = dir >= 0 ? (180 - dir) * Math.PI / 180 : faceRoad(x, z);
    if (kind === 'lamp') T.lamp(x, z, 6.5);
    else if (kind === 'bench') Z.bench(x, z, yaw);
    else if (kind === 'bin') Z.bin(x, z);
    else if (kind === 'bikes') Z.rack(x, z, yaw);
    else if (kind === 'fountain') { Z.fountain(x, z, yaw); c.addBox(x, z, 0.5, 1.1, yaw, 'wall'); }
    else if (kind === 'bollard') { T.add(P.cyl8, x, y, z, 0, 0.1, 0.9, 0.1, '#3a3c3f'); c.addCircle(x, z, 0.12, 'pole'); }
    else if (kind === 'post') { T.add(P.box, x, y, z, yaw, 0.45, 1.1, 0.35, ZH2C.post); T.add(P.box, x, y + 1.1, z, yaw, 0.47, 0.06, 0.37, '#3a3c3f'); }
    else if (kind === 'ticket') { T.add(P.box, x, y, z, yaw, 0.6, 1.7, 0.45, ZH2C.ticket); T.add(P.box, x, y + 1.0, z, yaw, 0.5, 0.35, 0.47, '#d8dde2'); c.addBox(x, z, 0.3, 0.25, yaw, 'wall'); }
    else if (kind === 'cabinet') { T.add(P.box, x, y, z, yaw, 0.9, 1.3, 0.4, '#9a9e9c'); c.addBox(x, z, 0.45, 0.2, yaw, 'wall'); }
    else if (kind === 'shelter') { // a tram shelter: glass back and sides, a flat roof on two posts
      const [bx, bz] = T.at(x, z, yaw, -0.8, 0); T.add(P.box, bx, y, bz, yaw + Math.PI / 2, 4.2, 2.3, 0.06, '#a9c3cf'); T.add(P.box, x, y + 2.4, z, yaw + Math.PI / 2, 4.6, 0.14, 1.9, '#e9ecec');
      for (const v of [-2.05, 2.05]) { const [px, pz] = T.at(x, z, yaw, 0, v); T.add(P.box, px, y, pz, yaw, 1.5, 2.3, 0.05, '#a9c3cf'); T.add(P.cyl8, px, y, pz, 0, 0.06, 2.45, 0.06, '#5f6466'); }
      c.addBox(bx, bz, 2.1, 0.1, yaw + Math.PI / 2, 'wall'); c.occAdd(x, z, 2.6); }
  }
}

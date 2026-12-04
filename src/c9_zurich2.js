/* ============================================================
   The Zürich city map, phase 1: the layout (docs/zurich-city-map.md). Only in the Lab tab (LAB_STAGES, gl_lab), never
   in the campaign, online races or the leaderboards, while it is being built.
   Step 1, the terrain: the ground is swisstopo's terrain model (ZH2_DEM in c9_zurich2_dem.js, made by
   tools/zh2_terrain.js), a 2 m grid within 150 m of the route; buildWorld (c_world) takes it for the ground everywhere
   (gen.dem) instead of shaping land round a road, and draws no road ribbon. The route (Google Earth's "Main 2",
   tools/zurich2/main2.kml, nudged onto the streets' middles) is an orange line on the ground. From the GLC past the ETH
   main building, down through the Polyterrasse and down the Seilergraben under the Polybahn to Central (1,990 m), stopping
   short of the Limmat (no Bahnhofbrücke yet).
   Where the model is wrong for a car: under the Polyterrasse the model is filled up to the terrace, so the tool cuts the
   road back down into it (ZH2_DEM.cuts: an open cut for now, no tunnel roof), and a
   retaining wall is a steep slope between two grid points (a step of WALL.rise or more becomes a solid wall, solid only
   below its top, so a car on the upper level drives off it; its face is painted stone).
   Step 4, the buildings (from the start to the turn onto Rämistrasse for now): Stadt Zürich's 3D model as it is (ZH2_BLD in
   c9_zurich2_bld.js, made by tools/zh2_buildings.js), walls and roofs in one plain colour (no facades or colours yet),
   the walls run down into the ground, and each footprint's edges are solid (zh2Buildings).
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
    LINE: { w: 0.35, lift: 0.07, col: '#f08a1c', run: '#9a9a96' }, // the route's line: half-width, height over the ground, colour (the run-out grey)
    // retaining walls: a step of rise m or more between two neighbouring grid points is a wall, solid from under m below its
    // foot to clear m below its top; neighbours along it join into one collider while their feet and tops stay within
    // join m, at most run points long
    WALL: { rise: 0.8, under: 1, clear: 0.25, join: 0.6, run: 8 },
    // the buildings: one plain colour for now; walls reach sink m below the ground under them; a footprint edge is a
    // collider half thick m thick, inside the wall, solid up to clear m under the building's top
    BLD: { col: '#e4e1da', sink: 0.6, thick: 0.3, clear: 0.3 },
    def: {
      id: 'zurich2', name: 'Zürich · Layout', mode: 'rally', biome: 'zurich', seed: 4114, tod: 0, weather: 'clear', lab: true, noBoard: true,
      blurb: 'Work in progress (Lab only): from the GLC down the Gloriarank, past the ETH main building, down through the Polyterrasse and down the Seilergraben to Central, on swisstopo’s terrain. The orange line is the route.',
      gen: { dem: { cs, reach: 150, at }, path: D.route, landmarks: 'zurich2', half: 5, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 0, runout: D.runout, groupB: false,
        // steep faces (the retaining walls) in stone
        at: { surf: [[0, 'tarmac']], rockFaces: { from: 0.72, full: 0.5, cols: ['#9c968a', '#8a857b', '#a8a397'] } } } },
  };
})();
const LAB_STAGES = [ZH2.def]; // maps that show only in the Lab tab (gl_lab)

// the route as a line on the ground: orange from start to finish, grey on the run-out
LANDMARKS.zurich2 = (c) => {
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
  const m = new THREE.Mesh(g, MAT.vc); m.receiveShadow = true; W.group.add(m);
  zh2Walls(c); zh2Buildings(c);
};
// retaining walls: every step of WALL.rise or more between two neighbouring grid points, as box colliders over the step's
// upper half (from its middle to the higher point: the grid's smoothing spreads a wall over the whole step), joined along
// the wall
function zh2Walls(c) {
  const D = ZH2_DEM, g = ZH2.grid, nx = D.nx, nz = D.nz, cs = D.cs, WL = ZH2.WALL;
  const step = (a, b) => { const ha = g[a], hb = g[b]; if (ha !== ha || hb !== hb || Math.abs(hb - ha) < WL.rise) return null; return { lo: Math.min(ha, hb), hi: Math.max(ha, hb), up: hb > ha }; };
  let n = 0;
  // dir 0: steps along x (between (i, j) and (i + 1, j)), joined along z; dir 1: steps along z, joined along x
  for (const dir of [0, 1]) {
    const A = dir ? nz - 1 : nx - 1, Bn = dir ? nx : nz;
    for (let a = 0; a < A; a++) {
      let run = null;
      const flush = () => {
        if (!run) return;
        const k = run.k1 - run.k0 + 1, mid = (run.k0 + run.k1) / 2, y = [run.lo - WL.under, run.hiMin - WL.clear];
        const across = (a + (run.up ? 0.75 : 0.25)) * cs;
        if (dir) c.addBox(D.x0 + mid * cs, D.z0 + across, k * cs / 2, cs / 4, 0, 'wall', y);
        else c.addBox(D.x0 + across, D.z0 + mid * cs, cs / 4, k * cs / 2, 0, 'wall', y);
        n++; run = null;
      };
      for (let b = 0; b < Bn; b++) {
        const s = dir ? step(a * nx + b, (a + 1) * nx + b) : step(b * nx + a, b * nx + a + 1);
        if (s && run && s.up === run.up && b - run.k0 < WL.run && Math.max(run.loMax, s.lo) - Math.min(run.lo, s.lo) < WL.join && Math.max(run.hiMax, s.hi) - Math.min(run.hiMin, s.hi) < WL.join) {
          run.k1 = b; run.lo = Math.min(run.lo, s.lo); run.loMax = Math.max(run.loMax, s.lo); run.hiMin = Math.min(run.hiMin, s.hi); run.hiMax = Math.max(run.hiMax, s.hi); continue;
        }
        flush();
        if (s) run = { k0: b, k1: b, up: s.up, lo: s.lo, loMax: s.lo, hiMin: s.hi, hiMax: s.hi };
      }
      flush();
    }
  }
  ZH2.walls = n;
}

// the buildings: every face of the model triangulated in its own plane (holes kept), one mesh in one colour; points at
// the building's foot go down to sink m under the ground there (or its own base, beyond the terrain) (the terrain's 2 m grid is not the city's ground);
// each footprint edge a box collider just inside the wall, so a car on a roof at street level still drives over it
function zh2Buildings(c) {
  const { W, st } = c, BL = ZH2.BLD, d = atob(ZH2_BLD.data), n16 = d.length >> 1;
  const v16 = new Int16Array(n16); for (let k = 0; k < n16; k++) { const u = d.charCodeAt(2 * k) | (d.charCodeAt(2 * k + 1) << 8); v16[k] = u > 32767 ? u - 65536 : u; }
  const pos = [], cols = [], cc = col(BL.col), V3 = THREE.Vector3, V2 = THREE.Vector2;
  let p = 0, nb = 0;
  while (p < n16) {
    const x0 = v16[p++], z0 = v16[p++], y0 = v16[p++] / 10, np = v16[p++], P = [];
    for (let k = 0; k < np; k++) { P.push([x0 + v16[p] / 10, y0 + v16[p + 1] / 10, z0 + v16[p + 2] / 10]); p += 3; }
    let top = -1e9; for (const q of P) top = Math.max(top, q[1]);
    // the foot: points within 5 cm of the building's base, lowered under the ground
    for (const q of P) if (q[1] < y0 + 0.05) { const h = ZH2.at(q[0], q[2]); q[1] = (h === h ? Math.min(y0, h) : y0) - BL.sink; } // beyond the terrain: its own base
    const nf = v16[p++];
    for (let f = 0; f < nf; f++) {
      const nr = v16[p++], rings = [];
      for (let r = 0; r < nr; r++) { const n = v16[p++], ring = []; for (let k = 0; k < n; k++) ring.push(P[v16[p++]]); rings.push(ring); }
      // Newell normal of the outline, and its plane's two axes
      let nx = 0, ny = 0, nz = 0; const o = rings[0];
      for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
      const N = new V3(nx, ny, nz); if (N.lengthSq() < 1e-8) continue; N.normalize();
      const U = Math.abs(N.y) < 0.9 ? new V3(0, 1, 0).cross(N).normalize() : new V3(1, 0, 0).cross(N).normalize(), Vv = new V3().crossVectors(N, U);
      const to2 = (q) => new V2(q[0] * U.x + q[1] * U.y + q[2] * U.z, q[0] * Vv.x + q[1] * Vv.y + q[2] * Vv.z);
      const flatR = rings.map(rg => rg.slice()), tris = THREE.ShapeUtils.triangulateShape(flatR[0].map(to2), flatR.slice(1).map(h => h.map(to2)));
      const all = flatR.flat();
      for (const t of tris) {
        let [a, b, e] = t.map(i => all[i]);
        // wound to face outwards (the model's outline is)
        const cx = (b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), cy = (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), cz = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
        if (cx * N.x + cy * N.y + cz * N.z < 0) { const t2 = b; b = e; e = t2; }
        pos.push(...a, ...b, ...e); for (let q = 0; q < 3; q++) cols.push(cc.r, cc.g, cc.b);
      }
    }
    // the footprint's edges: colliders just inside the walls
    const nfp = v16[p++], fp = []; for (let k = 0; k < nfp; k++) fp.push(P[v16[p++]]);
    let area = 0; for (let i = 0; i < fp.length; i++) { const a = fp[i], b = fp[(i + 1) % fp.length]; area += a[0] * b[2] - b[0] * a[2]; }
    const inward = area > 0 ? 1 : -1;
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i], b = fp[(i + 1) % fp.length], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.2) continue;
      const ix = -dz / L * inward * BL.thick, iz = dx / L * inward * BL.thick;
      c.addBox((a[0] + b[0]) / 2 + ix, (a[2] + b[2]) / 2 + iz, BL.thick, L / 2, Math.atan2(dx, dz), 'house', [Math.min(a[1], b[1]) - 1, top - BL.clear]);
    }
    nb++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, MAT.vc); m.castShadow = m.receiveShadow = true; W.group.add(m);
  ZH2.bld = { n: nb, tris: pos.length / 9 };
}

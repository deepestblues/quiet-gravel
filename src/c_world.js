/* ============================================================
   World building: terrain, road, scenery, colliders, crowd
   ============================================================ */
const MAT = {};
// a drawn map's own look for its road ribbon (P.at.roadStyle names one): { on(st, i), offs(st, i, hw), paint(st, i, d, hw,
// base, ground, out), face(st, i) }. Where on(), offs gives the columns across sample i's ring (ascending; the first and
// last are the outer shoulder, on the ground), paint colours each, face colours a gap's faces. Rings of different column
// counts are zipped together. Used by c4_alpine
const ROAD_STYLES = {};
function initMaterials() {
  // the land and all merged scenery: Lambert, not PBR. Every triangle has its own vertices (flat faces), so lighting per
  // vertex looks the same as the old rough (0.93) standard material and costs far less per pixel
  MAT.vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.road = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  MAT.glow = new THREE.MeshBasicMaterial({ color: 0x2c2f33 });
  MAT.wire = new THREE.LineBasicMaterial({ color: 0x3a3632, transparent: true, opacity: 0.5 });
  MAT.inst = new THREE.MeshLambertMaterial({ vertexColors: true });
  // instanced meshes with a colour per instance (the crowd, the ice's shards) need a material of their own: three.js
  // r128 compiles a material once, and MAT.inst's first user (hay, fences, cones) has no instance colours, so the
  // crowd drawn with it came out white
  MAT.instC = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.skid = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}

/* A corner whose inside may be cut (gen.cuts: [{ i, r }]: its middle sample, metres round it): a patch of worn dirt, finer
   than the 6 m ground grid, that runs straight from one leg's road edge to the other's, so a car crosses it level. Its
   grip is the ground's (off the road). */
// shaped shores (water.shore): the ground top m over the water at the shoreline function's 0, falling k m per metre out into
// the water (the waterline about top / k m out, the bed some metres further)
const SHORE = { top: 0.35, k: 0.3 };
const CUT = { fade: 4, ease: 22, under: 0.25, cell: 1, reach: 8, lift: 0.02, sub: 0.25, soft: 0.15 }; // fade: the patch's rim easing into the ground; ease: the ground grid's, beyond it (m)
function cornerCuts(st) {
  return ((st.P && st.P.cuts) || []).map(({ i: m, r }) => {
    const { X, Z, Y, H, half } = st, n = Math.ceil(r / DS) + CUT.reach, a0 = Math.max(0, m - n), b0 = Math.min(st.N - 1, m + n);
    const sg = Math.sign(wrapA(H[b0] - H[a0])) || 1, P = [], ct = { m, r, x: X[m], z: Z[m] };
    for (let i = a0; i < b0; i++) for (let t = 0; t < 1; t += CUT.sub) P.push([lerp(X[i], X[i + 1], t), lerp(Z[i], Z[i + 1], t), lerp(Y[i], Y[i + 1], t), H[i] + wrapA(H[i + 1] - H[i]) * t]);
    // every bit of road near weighs by its nearness (from its edge), so the ground meets each leg at its own height, smoothly
    ct.y = (x, z) => { let sw = 0, sy = 0; for (const p of P) { const u = Math.max(0, Math.hypot(x - p[0], z - p[1]) - half) + CUT.soft, w = 1 / (u * u); sw += w; sy += w * p[2]; } return sy / sw + 0.03; };
    ct.inside = (x, z, road) => { // off the road, on the corner's inside (road: or on the road)
      let best = 1e18, k = P[0]; for (const p of P) { const d = (x - p[0]) ** 2 + (z - p[1]) ** 2; if (d < best) { best = d; k = p; } }
      return Math.sqrt(best) <= half ? !!road : ((x - k[0]) * Math.cos(k[3]) - (z - k[1]) * Math.sin(k[3])) * sg > 0;
    };
    ct.weight = (x, z) => { const d = Math.hypot(x - ct.x, z - ct.z); return d < r && ct.inside(x, z) ? smoothstep(r, r - CUT.fade, d) : 0; };
    return ct;
  });
}
function cutMesh(st, ct) {
  const pos = [], cl = [], n = Math.ceil(ct.r / CUT.cell), base = col('#8d7a5c'), R = rngTools(mulberry32(ct.m + 77)), e = CUT.cell;
  const v = (a, b) => { // under the road's edge it dips out of sight
    const x = ct.x + a * e, z = ct.z + b * e;
    return [x, ct.inside(x, z) ? st.heightAt(x, z, ct.m) + CUT.lift : ct.y(x, z) - 0.06, z];
  };
  for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) {
    if (!(ct.weight(ct.x + (a + 0.5) * e, ct.z + (b + 0.5) * e) > 0)) continue;
    const A = v(a, b), B = v(a, b + 1), C = v(a + 1, b + 1), D = v(a + 1, b), tri = (...p) => { const k = R.range(0.93, 1.05); for (const q of p) { pos.push(...q); cl.push(base.r * k, base.g * k, base.b * k); } };
    tri(A, B, C); tri(A, C, D);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, MAT.vc); mesh.receiveShadow = true; return mesh;
}
// the road's ends (see melt in the road ribbon): samples of 2 m; edge: how much sooner the shoulders fade
const ROAD_END = { len: 12, cap: 3, edge: 0.3, wobble: 0.18, spread: 0.08 }; // spread: wider at the very end by this share
function buildWorld(st, weather) {
  const B = st.biome, N = st.N, X = st.X, Z = st.Z, H = st.H, half = st.half;
  const R = rngTools(mulberry32((st.seed * 7 + 13) >>> 0));
  const W = {
    group: new THREE.Group(), colliders: new Hash2(8), knock: [], knHash: new Hash2(8), spect: [],
    occ: new Hash2(4), glowMeshes: [], dontCut: new Set(), knockLooks: {}, stats: { trees: 0, rocks: 0, houses: 0, spect: 0, knock: 0 },
  };
  attachWorldMethods(W, st);
  const _q = [];
  /* ---------- terrain grid ---------- */
  // a map with a terrain model (P.dem, the Zürich city map: c9_zurich2): its own grid, and the ground is the model's
  const DEM = st.P && st.P.dem;
  const LID = DEM && DEM.lid; // a terrain model's lids: levels laid over its grid (c9_zurich2's retaining wall at Central, zh2WallLid)
  const CS = DEM ? DEM.cs : (st.P && st.P.cell) || 6, PAD = DEM ? DEM.reach : (st.P && st.P.pad) || (st.P && st.P.path ? 190 : 118); // drawn maps need ground under whole city blocks and infields; a stage can ask for less (gen.cell: a finer ground grid, the Everglades' shores, 3 m) (gen.pad: the highway, 8 km long, whose barriers hide the rest)
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < N; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
  minX = Math.floor((minX - PAD) / CS) * CS; minZ = Math.floor((minZ - PAD) / CS) * CS;
  const nx = Math.ceil((maxX + PAD - minX) / CS), nz = Math.ceil((maxZ + PAD - minZ) / CS);
  const VW = nx + 1, NV = (nx + 1) * (nz + 1);
  const Dd = new Float32Array(NV).fill(1e9), Ii = new Int32Array(NV).fill(-1), Hh = new Float32Array(NV).fill(NaN);
  const rr = Math.ceil(PAD / CS);
  for (let i = 0; i < N; i++) {
    const ci = Math.round((X[i] - minX) / CS), cj = Math.round((Z[i] - minZ) / CS);
    for (let a = ci - rr; a <= ci + rr; a++) {
      if (a < 0 || a > nx) continue;
      const vx = minX + a * CS, ddx = vx - X[i];
      for (let b = cj - rr; b <= cj + rr; b++) {
        if (b < 0 || b > nz) continue;
        const vz = minZ + b * CS, ddz = vz - Z[i], d = ddx * ddx + ddz * ddz;
        const id = b * VW + a;
        if (d < Dd[id]) { Dd[id] = d; Ii[id] = i; }
      }
    }
  }
  const relief = B.relief, sd = st.seed * 3 + 5;
  for (let id = 0; id < NV; id++) {
    if (Ii[id] < 0) continue;
    const d = Math.sqrt(Dd[id]); if (d > PAD) continue;
    Dd[id] = d;
    const a = id % VW, b = (id / VW) | 0, vx = minX + a * CS, vz = minZ + b * CS, i = Ii[id];
    if (DEM) { Hh[id] = DEM.at(vx, vz); continue; } // NaN where the model has no data: no ground there
    // a drawn map (P.path) has no random hills: the land follows the road's own heights, gently rolling
    const far = st.P && st.P.path ? st.YB[i] - 0.05 + relief * 0.25 * fbm(vx / 60, vz / 60, sd, 2) * smoothstep(20, 60, d) : st.base(vx, vz) + relief * 0.35 * fbm(vx / 70, vz / 70, sd, 3) * smoothstep(8, 50, d);
    const hw = st.halfW ? st.halfW[i] : half, w = smoothstep(hw + 2.5, hw + 18, d);
    const ry = st.YB[i] - 0.03; // the ground meets the road at road level: no raised strip
    let hgt = lerp(ry, far, w);
    const PP = st.P || {};
    hgt = Math.min(hgt, ry + Math.max(0, d - (hw + 2.5)) * 0.2);
    hgt = Math.max(hgt, ry - Math.max(0, d - (hw + 2.0)) * 0.45);
    if (PP.cliff) {
      // a shelf road: on the side facing down the mountain the ground drops away, on the other it rises as a rock face
      const Lx = Math.cos(H[i]), Lz = -Math.sin(H[i]), side = Math.sign((vx - X[i]) * Lx + (vz - Z[i]) * Lz) || 1;
      const valley = side * (Lx * st.downX + Lz * st.downZ), e = Math.max(0, d - (half + 1.6));
      const cliffH = valley > 0 ? ry - 0.12 - Math.min(75, e * 2.3) : ry - 0.12 + Math.min(32, e * 0.95) + fbm(vx / 9, vz / 9, sd + 4, 2) * Math.min(3, e * 0.2);
      hgt = lerp(hgt, cliffH, Math.min(1, Math.abs(valley) * 1.6) * smoothstep(half + 1.4, half + 3.5, d));
    }
    Hh[id] = hgt;
  }
  // river channels: cut the ground below the water line across the whole valley
  // a river's centreline: straight across the road, then bending away from it on both sides
  st.riverOff = (rv, t) => rv.amp * Math.sin(t * rv.freq + rv.ph) * smoothstep(half + 3, half + 26, Math.abs(t)) - rv.amp * Math.sin(rv.ph) * smoothstep(half + 3, half + 26, Math.abs(t)) * 0;
  st.riverAlong = (rv, px, pz) => { const dx = px - rv.x, dz = pz - rv.z, t = dx * rv.lx + dz * rv.lz; return dx * rv.ax + dz * rv.az - st.riverOff(rv, t); };
  // Each river follows the lie of the land: its water sits a little below the natural ground, except at the ford,
  // where it is level with the road. A river stops before it reaches another part of the road, so its channel
  // never carves the ground out from under a different stretch of track.
  const RT = 118, natAt = (x, z) => {
    const a = Math.round((x - minX) / CS), b = Math.round((z - minZ) / CS);
    if (a < 0 || b < 0 || a > nx || b > nz) return { h: st.base(x, z), i: -1, d: 1e9 };
    const id = b * VW + a; return Hh[id] === Hh[id] ? { h: Hh[id], i: Ii[id], d: Dd[id] } : { h: st.base(x, z), i: -1, d: 1e9 };
  };
  for (const rv of st.rivers) {
    const h = H[rv.i], cx = X[rv.i], cz = Z[rv.i];
    rv.x = cx; rv.z = cz; rv.ax = Math.sin(h); rv.az = Math.cos(h); rv.lx = Math.cos(h); rv.lz = -Math.sin(h);
    const hn = new Float32Array(2 * RT + 1); rv.tlo = -RT; rv.thi = RT;
    for (let t = -RT; t <= RT; t++) {
      const o = st.riverOff(rv, t), q = natAt(rv.x + rv.lx * t + rv.ax * o, rv.z + rv.lz * t + rv.az * o); hn[t + RT] = q.h;
      // another stretch of road ahead: end the river here
      if (q.i >= 0 && Math.abs(q.i - rv.i) > 30 && q.d < half + rv.w / 2 + 8) { if (t < 0) rv.tlo = Math.max(rv.tlo, t + 1); else rv.thi = Math.min(rv.thi, t - 1); }
    }
    const ws = new Float32Array(2 * RT + 1);
    for (let t = -RT; t <= RT; t++) {
      let sum = 0, n = 0; for (let k = -6; k <= 6; k++) { const j = t + k; if (j >= -RT && j <= RT) { sum += hn[j + RT]; n++; } }
      // a canyon's river runs deep below the ground all the way across
      ws[t + RT] = rv.canyon ? sum / n - rv.depth : lerp(rv.y, sum / n - 0.45, smoothstep(half + 2, half + 12, Math.abs(t)));
    }
    rv.ws = ws;
  }
  // water height of a river at a distance t along it (t = 0 at the ford)
  st.riverY = (rv, t) => { const f = clamp(t, -RT, RT) + RT, k = Math.min(2 * RT - 1, Math.floor(f)); return lerp(rv.ws[k], rv.ws[k + 1], f - k); };
  st.riverT = (rv, px, pz) => (px - rv.x) * rv.lx + (pz - rv.z) * rv.lz;
  for (const rv of st.rivers) {
    for (let id = 0; id < NV; id++) {
      if (Hh[id] !== Hh[id]) continue;
      const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS, along = Math.abs(st.riverAlong(rv, vx, vz));
      if (along > rv.w / 2 + 7) continue;
      const t = st.riverT(rv, vx, vz);
      if (rv.canyon) { const b = smoothstep(rv.w / 2 + 2, rv.w / 2 - 1, along) * smoothstep(rv.tlo - 6, rv.tlo + 4, t) * smoothstep(rv.thi + 6, rv.thi - 4, t); Hh[id] = Math.min(Hh[id], lerp(Hh[id], st.riverY(rv, t) - 0.6, b)); continue; } if (t < rv.tlo - 6 || t > rv.thi + 6) continue;
      // the channel narrows to nothing over the last few metres where the river ends
      const end = smoothstep(rv.tlo - 6, rv.tlo + 4, t) * smoothstep(rv.thi + 6, rv.thi - 4, t);
      const bank = smoothstep(rv.w / 2 + 7, rv.w / 2 - 1, along) * end;
      Hh[id] = Math.min(Hh[id], lerp(Hh[id], st.riverY(rv, t) - 0.9, bank));
    }
  }
  // corners whose inside may be cut (cornerCuts): the ground grid runs a little under the patch, easing back outside it
  const cuts = cornerCuts(st);
  for (const ct of cuts) for (let id = 0; id < NV; id++) {
    if (Hh[id] !== Hh[id]) continue;
    const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS, d = Math.hypot(vx - ct.x, vz - ct.z), w = smoothstep(ct.r + CUT.ease, ct.r + CS, d);
    if (w > 0 && ct.inside(vx, vz, true)) Hh[id] = lerp(Hh[id], ct.y(vx, vz) - CUT.under, w);
  }
  const terrainAt = (x, z) => {
    const fx = (x - minX) / CS, fz = (z - minZ) / CS;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return st.base(x, z);
    const u = fx - i, v = fz - j;
    const hA = Hh[j * VW + i], hB = Hh[j * VW + i + 1], hC = Hh[(j + 1) * VW + i + 1], hD = Hh[(j + 1) * VW + i];
    if (hA !== hA || hB !== hB || hC !== hC || hD !== hD) return st.base(x, z);
    const y = v > u ? hA + u * (hC - hD) + v * (hD - hA) : hA + u * (hB - hA) + v * (hC - hB);
    return LID ? LID(x, z, y) : y;
  };
  st.terrainAt = terrainAt;
  // the ground mesh is a coarse 6 m grid, so a triangle can reach from a rising rock face across the road edge and
  // poke through the road. Sample the road surface and press down every triangle that rises above it there.
  for (let pass = 0; pass < 3 && !DEM; pass++) { // (a terrain model is the road's ground itself)
    let moved = 0;
    for (let i = 0; i < N; i++) {
      if (st.gaps && st.gaps.some(g => !g.fly && i >= g.a && i <= g.b)) continue;
      const lim = st.Y[i] - 0.1, ew = (st.edge ? st.edge(i) : half) + 0.4;
      for (let lat = -ew; lat <= ew; lat += 0.8) {
        const [x, z] = st.posAt(i, 1, lat), fx = (x - minX) / CS, fz = (z - minZ) / CS, a = Math.floor(fx), b = Math.floor(fz);
        if (a < 0 || b < 0 || a >= nx || b >= nz || terrainAt(x, z) <= lim) continue;
        const iA = b * VW + a, ids = fz - b > fx - a ? [iA, iA + VW, iA + VW + 1] : [iA, iA + VW + 1, iA + 1];
        for (const id of ids) if (Hh[id] > lim) { Hh[id] = lim; moved++; }
      }
    }
    if (!moved) break;
  }
  // the same under a drawn map's shortcuts
  for (const o of st.shortcuts || []) for (let pass = 0; pass < 3; pass++) {
    let moved = 0;
    for (let i = 0; i < o.N; i++) {
      if (o.gaps.some(g => i >= g.a && i <= g.b)) continue;
      const lim = o.Y[i] - 0.1;
      for (let lat = -(o.half + 0.4); lat <= o.half + 0.4; lat += 0.8) {
        const [x, z] = o.posAt(i, 1, lat), fx = (x - minX) / CS, fz = (z - minZ) / CS, a = Math.floor(fx), b = Math.floor(fz);
        if (a < 0 || b < 0 || a >= nx || b >= nz || terrainAt(x, z) <= lim) continue;
        const iA = b * VW + a, ids = fz - b > fx - a ? [iA, iA + VW, iA + VW + 1] : [iA, iA + VW + 1, iA + 1];
        for (const id of ids) if (Hh[id] > lim) { Hh[id] = lim; moved++; }
      }
    }
    if (!moved) break;
  }
  // logs across the track: a round bump the wheels climb over
  // the wheels ride a gentle 2.6 m hump rather than the log's own steep profile, so a log jolts the car without launching it
  const logBump = (sAlong) => { for (const L of st.logs) { const ds = sAlong - L.i * DS; if (ds > -1.3 && ds < 1.3) { const c = Math.cos(Math.PI * ds / 2.6); return L.r * 0.95 * c * c; } } return 0; };
  const plainHeightAt = (x, z, hint) => {
    const p = st.project(x, z, hint);
    if (st.thinIce && st.thinIce.hole) { const h = st.thinIce.hole(p, x, z); if (h != null) return h; } // a broken shard, or flat ice beside the road
    if (p && st.gaps.length && st.gaps.some(g => p.i >= g.a && p.i < g.b)) return terrainAt(x, z);
    if (p) {
      const a = Math.abs(p.lat), hw = st.halfW ? st.halfW[p.i] : half;
      if (a <= hw) { let y = p.y + 0.03 + 0.02 * (1 - a / hw); if (st.logs.length) y += logBump(p.s); return y; }
      if (a < hw + 1.7) {
        const sg = p.lat > 0 ? 1 : -1, Lx = Math.cos(p.heading), Lz = -Math.sin(p.heading), k = sg * (hw + 1.7) - p.lat;
        return lerp(p.y + 0.03, terrainAt(x + Lx * k, z + Lz * k) + 0.02, (a - hw) / 1.7);
      }
    }
    return terrainAt(x, z);
  };
  const roadHeightAt = !cuts.length ? plainHeightAt : (x, z, hint) => {
    const y = plainHeightAt(x, z, hint);
    for (const ct of cuts) { const w = ct.weight(x, z); if (w > 0) return lerp(y, ct.y(x, z), w); }
    return y;
  };
  // flat tops a drawn map puts beside its road (roofs, a quay apron; see pathPads): the higher of the road model and any
  // top you are over. A stage without them keeps the plain road model.
  // A drawn map's shortcuts are roads too: on one, the higher of it and the main road model (its edges ease into the ground).
  const hasPads = !!(st.pads && st.pads.length), hasSide = !!((st.shortcuts && st.shortcuts.length) || st.floor);
  if (hasPads || hasSide) {
    const _pq = [];
    st.heightAt = (x, z, hint) => {
      let y = roadHeightAt(x, z, hint);
      if (hasPads) {
        const a = st.padHash.query(x, z, 0, _pq);
        for (let q = 0; q < a.length; q++) {
          const pd = a[q], dx = x - pd.x, dz = z - pd.z;
          if (pd.lay && (hint == null || Math.abs(hint - pd.i) > 8)) continue; // a walk over the road below: only for a car on its own stretch
          if (pd.y > y && Math.abs(dx * pd.c - dz * pd.s) <= pd.hx && Math.abs(dx * pd.s + dz * pd.c) <= pd.hz) y = pd.y;
        }
      }
      if (hasSide) {
        const q = st.sideRoadAt(x, z, 1.7);
        if (q && q.floor) return q.y; // a floor (the hangar's): its own plane, whatever the road and the ground under it do (hallFloor in b_stage)
        if (q && !q.gap) { const a = Math.abs(q.lat), hw = q.o.half, ys = a <= hw ? q.y + 0.03 + 0.02 * (1 - a / hw) : lerp(q.y + 0.03, terrainAt(x, z) + 0.02, (a - hw) / 1.7); if (ys > y) y = ys; }
      }
      return y;
    };
  } else st.heightAt = roadHeightAt;
  if (DEM) st.heightAt = (x, z) => terrainAt(x, z); // a terrain model: the ground everywhere, no road ribbon of its own

  // a drawn map takes its land heights from the nearest stretch of road, which steps where the nearest stretch changes:
  // smooth the open ground (never the strip beside the road) so infields and hillsides roll instead
  if (st.P && st.P.path && !DEM) {
    // fill the ground left out far from any road (the middle of a circuit's infield) with the mean road height
    let ym = 0; for (let i = 0; i < N; i++) ym += st.YB[i]; ym /= N;
    const MT = st.P.at && st.P.at.mountains;
    if (MT) { // a mountain map (gen.at.mountains: { rise, amp }): far from the road the land climbs into peaks. Each empty
      // vertex takes the nearest road sample of a neighbour (two sweeps), then rises with its distance from it
      for (let id = 0; id < NV; id++) if (Hh[id] !== Hh[id] && Ii[id] >= 0) Dd[id] = Math.sqrt(Dd[id]); // left squared beyond PAD
      for (const dir of [1, -1]) for (let k = 0; k < NV; k++) {
        const id = dir > 0 ? k : NV - 1 - k, a = id % VW; if (Ii[id] >= 0 && Hh[id] === Hh[id]) continue;
        const vx = minX + a * CS, vz = minZ + ((id / VW) | 0) * CS;
        for (const o of dir > 0 ? [-1, -VW, -VW - 1, -VW + 1] : [1, VW, VW + 1, VW - 1]) {
          const q = id + o; if (q < 0 || q >= NV || Math.abs((q % VW) - a) > 1 || Ii[q] < 0) continue;
          const i = Ii[q], d = Math.hypot(X[i] - vx, Z[i] - vz); if (Ii[id] < 0 || d < Dd[id]) { Ii[id] = i; Dd[id] = d; }
        }
      }
      for (let id = 0; id < NV; id++) if (Hh[id] !== Hh[id] && Ii[id] >= 0) {
        const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS, e = Math.max(0, Dd[id] - PAD);
        Hh[id] = st.YB[Ii[id]] + e * (MT.rise || 0.45) + (MT.amp || 60) * (fbm(vx / 240, vz / 240, sd + 9, 3) * 0.5 + 0.5) * smoothstep(0, 160, e); Dd[id] = PAD + 50;
      }
    }
    for (let id = 0; id < NV; id++) if (Hh[id] !== Hh[id]) { Hh[id] = ym - 0.3; Dd[id] = PAD + 50; }
    const tmp = new Float32Array(NV);
    for (let pass = 0; pass < 14; pass++) {
      for (let id = 0; id < NV; id++) {
        const h0 = Hh[id]; tmp[id] = h0; if (h0 !== h0 || Dd[id] < half + 9) continue;
        const a = id % VW; let s = 0, n = 0;
        for (const o of [-1, 1, -VW, VW]) { const q = id + o; if (q < 0 || q >= NV || (o === -1 && a === 0) || (o === 1 && a === nx)) continue; const v = Hh[q]; if (v === v) { s += v; n++; } }
        if (n) tmp[id] = lerp(h0, s / n, smoothstep(half + 9, half + 24, Dd[id]));
      }
      Hh.set(tmp);
    }
    // level ground (gen.at.flats: [{ x, z, yaw, hx, hz, y, ease, slope }]): flat at y inside the rectangle (hz along yaw),
    // easing out over ease metres; with slope, a plane rising slope m per metre along yaw (y at its middle: a sloping floor)
    for (const f of (st.P.at && st.P.at.flats) || []) { const sn = Math.sin(f.yaw), cs = Math.cos(f.yaw);
      for (let id = 0; id < NV; id++) { if (Hh[id] !== Hh[id]) continue;
        const dx = minX + (id % VW) * CS - f.x, dz = minZ + ((id / VW) | 0) * CS - f.z, al = dx * sn + dz * cs, e = Math.hypot(Math.max(0, Math.abs(dx * cs - dz * sn) - f.hx), Math.max(0, Math.abs(al) - f.hz));
        const fy = f.y + (f.slope || 0) * clamp(al, -f.hz, f.hz);
        if (e < f.ease && (Ii[id] < 0 || Dd[id] > half + 3 || Math.abs(st.Y[Ii[id]] - fy) < 0.6)) Hh[id] = lerp(fy, Hh[id], smoothstep(0, f.ease, e)); } }
    // a desert map (gen.at.dunes: { amp, wave }): away from the road the sand rises into dune ridges across the wind, a long
    // gentle windward slope and a steep lee face, their lines bent by noise
    const DU = st.P.at && st.P.at.dunes;
    if (DU) for (let id = 0; id < NV; id++) {
      if (Hh[id] !== Hh[id] || Dd[id] < half + 4) continue;
      const si = Ii[id] * DS, fl = (DU.flat || []).reduce((m, [a, b]) => Math.min(m, si < a ? smoothstep(a - 60, a, si) * -1 + 1 : si > b ? 1 - (1 - smoothstep(b, b + 60, si)) : 0), 1); // 0 on a flat stretch, 1 clear of them
      if (fl <= 0) continue;
      const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS, u = (vx * 0.83 + vz * 0.56) / (DU.wave || 70) + 1.6 * fbm(vx / 260, vz / 260, sd + 21, 2);
      const f = u - Math.floor(u), prof = f < 0.72 ? Math.pow(f / 0.72, 1.6) : Math.pow(1 - (f - 0.72) / 0.28, 1.3);
      Hh[id] += fl * (DU.amp || 12) * prof * (0.55 + 0.45 * (fbm(vx / 140, vz / 140, sd + 22, 2) * 0.5 + 0.5)) * smoothstep(half + 4, half + 30, Dd[id]);
    }
  }
  // a harbour (st.sea): beyond the apron on the water side of its stretch of road, the ground drops to a deep basin.
  // A point belongs to the basin when its nearest road sample is on that stretch and it lies on the water side; far
  // points the road grid never reached find their nearest sample the slow way (only on a stage with a harbour).
  if (st.sea) {
    const S = st.sea, bed = S.y - 5;
    for (let id = 0; id < NV; id++) {
      const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS;
      let i = Ii[id];
      if (i < 0) { let bd = 1e18; for (let k = 0; k < N; k += 2) { const d = (X[k] - vx) ** 2 + (Z[k] - vz) ** 2; if (d < bd) { bd = d; i = k; } } }
      if (i < S.a || i > S.b) continue;
      const lat = (vx - X[i]) * Math.cos(H[i]) - (vz - Z[i]) * Math.sin(H[i]);
      if (lat * S.side > half + 1) Hh[id] = bed;
    }
  }
  // water areas (st.water: { y, polys: [[[x, z], ...], ...], bed }): inside a polygon the ground drops to a bed below
  // the surface, except along a road
  // Also, by distance along the road (bands [{ s0, s1, d, side }]: water beyond d metres from the road, on one side or
  // both), everywhere the road grid never reached (far), except round dry islands (dry [[x, z, r]]); under an open
  // stretch (open [[s0, s1]], a bridge) the water runs right under the road as well.
  if (st.water) {
    const Wt = st.water, bed = Wt.y - (Wt.bed || 5);
    const bands = Wt.bands || [], opens = Wt.open || [], drys = Wt.dry || [], strips = Wt.strips || [];
    for (let id = 0; id < NV; id++) {
      const i = Ii[id], s = i * DS, open = i >= 0 && opens.some(o => s >= o[0] && s <= o[1]);
      const vx = minX + (id % VW) * CS, vz = minZ + ((id / VW) | 0) * CS;
      // strips ({ s0, s1, w }): water within w metres of the road, the road included (under Frozen Lake's thin ice)
      const strip = i >= 0 && strips.some(b => s >= b.s0 && s <= b.s1 && Math.abs((vx - X[i]) * Math.cos(H[i]) - (vz - Z[i]) * Math.sin(H[i])) <= b.w);
      if (Dd[id] < half + 1.5 && !open && !strip) continue;
      // a map that shapes its own shores (water.shore(i, side, d, x, z, st): how far into the water that point lies, in metres,
      // negative on land; side 1 left of the road, -1 right; d its distance from the road): the ground slopes through the
      // waterline as a shallow beach (SHORE) instead of dropping to the bed vertex by vertex, so the shoreline is the smooth
      // contour of that function, not the ground grid's steps
      if (Wt.shore && i >= 0 && !open && !strip && !(Wt.far && Dd[id] > PAD - 8)) {
        const lat = (vx - X[i]) * Math.cos(H[i]) - (vz - Z[i]) * Math.sin(H[i]), e = Wt.shore(i, lat >= 0 ? 1 : -1, Dd[id], vx, vz, st);
        Hh[id] = Math.max(bed, Math.min(Hh[id], Wt.y + SHORE.top - e * SHORE.k)); continue;
      }
      let wet = open || strip || (Wt.polys || []).some(pl => inPoly(vx, vz, pl));
      if (!wet && i >= 0) for (const b of bands) {
        if (s < b.s0 || s > b.s1) continue;
        const lat = (vx - X[i]) * Math.cos(H[i]) - (vz - Z[i]) * Math.sin(H[i]);
        if ((b.side ? lat * b.side : Math.abs(lat)) > b.d) { wet = true; break; }
      }
      if (!wet && Wt.far && Dd[id] > PAD - 8) wet = true;
      if (wet && !drys.some(([x, z, r]) => (vx - x) * (vx - x) + (vz - z) * (vz - z) < r * r)) Hh[id] = bed;
    }
  }
  /* ---------- chunked batches ---------- */
  const CH = 72, chunks = new Map(), gchunks = new Map();
  let sink = null; // the lab's models (x_models): while set, what the game's own builders draw goes here and is dropped
  const getB = (x, z, glow) => {
    if (sink) return sink;
    const k = Math.floor(x / CH) * 100000 + Math.floor(z / CH);
    const m = glow ? gchunks : chunks;
    let b = m.get(k); if (!b) { b = new Batch(); m.set(k, b); } return b;
  };

  /* terrain triangles */
  {
    const tb = new Map();
    // a ploughed road (P.clearRoad) has a gritty verge instead of a snowy one
    // a drawn map can name its own verge colour (P.at.verge) and have its steep faces bare rock (P.at.rockFaces: { from,
    // full, cols }: from that steepness (the face normal's y) on, all rock at full, in bands of cols across the face)
    const PA = (st.P && st.P.at) || {}, rockF = PA.rockFaces, rockC = rockF ? (rockF.cols || B.rock).map(c => col(c)) : null;
    const clearRoad = !!(st.P && st.P.clearRoad), gcol = B.ground.map(c => col(c)), slopeC = col(B.slope), shC = PA.verge ? col(PA.verge) : clearRoad ? col(B.surf.gravel).clone().multiplyScalar(0.92) : col(B.shoulder); // col() is a shared cache: never change what it returns
    const c0 = new THREE.Color();
    // a terrain model's map can lay a grass texture over its open ground (zh2GrassMat: Zürich's mossy lawn), weighted
    // per corner (gw) so its stone faces and the pale verge keep their own colour; every other stage keeps MAT.vc
    const grass = DEM && typeof zh2GrassMat === 'function' ? zh2GrassMat(gcol) : null;
    const pA = new THREE.Vector3(), pB = new THREE.Vector3(), pC = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    // colour is worked out per corner and blended across each triangle, so colour changes (ground shades, the pale
    // shoulder by the road) follow smooth lines instead of stepping along the 6 m grid; the terrain model also shares lighting across the chunk boundaries
    const groundAt = (x, z, out) => {
      const f = clamp((fbm(x / 150, z / 150, sd + 9, 2) * 0.5 + 0.5) * gcol.length * 1.15 - 0.07 * gcol.length - 0.5, 0, gcol.length - 1);
      const k = Math.min(gcol.length - 2, Math.floor(f)); return out.copy(gcol[k]).lerp(gcol[k + 1], f - k);
    };
    // the ground's own colour at a point (no slope, rock or ice): the road's ends fade into it (road ribbon below)
    st.groundCol = (x, z, out) => groundAt(x, z, out).lerp(shC, smoothstep(half + 6, half + 1.5, st.roadDist(x, z)) * (clearRoad ? 0.9 : 0.55));
    // a frozen lake (P.at.ice: { below }): ground below that height is ice, pale and streaked
    // shores (water.mud: { a, b }): ground just above and below the waterline is mud and wet sand, fading into the grass
    const mudAt = st.water && st.water.mud, mudA = col(mudAt && mudAt.a || '#7d6a4a'), mudB = col(mudAt && mudAt.b || '#a8946a'), wY = st.water ? st.water.y : 0, c2 = new THREE.Color();
    const iceAt = st.P && st.P.at && st.P.at.ice, iceA = col(iceAt && iceAt.a || '#a2bfcc'), iceB = col(iceAt && iceAt.b || '#c9dce4'), c1 = new THREE.Color();
    // the ground's own colour, worked out once per grid vertex (each is a corner of six triangles; the same numbers as before)
    const gcv = new Float64Array(NV * 3).fill(NaN);
    const vtx = (b, x, y, z, dist, slope, ny, id) => {
      if (gcv[id * 3] === gcv[id * 3]) c0.setRGB(gcv[id * 3], gcv[id * 3 + 1], gcv[id * 3 + 2]); else { groundAt(x, z, c0); gcv[id * 3] = c0.r; gcv[id * 3 + 1] = c0.g; gcv[id * 3 + 2] = c0.b; }
      if (grass) {
        // Use the same gradient for all six corners at a survey sample. Face
        // normals and per-face tint otherwise draw diagonals across the lawns.
        const dx = (Hh[id - 1] - Hh[id + 1]) || 0, dz = (Hh[id - VW] - Hh[id + VW]) || 0;
        const inv = 1 / Math.sqrt(dx * dx + dz * dz + 4 * CS * CS);
        ny = 2 * CS * inv;
        slope = clamp((0.95 - ny) * 2.2, 0, 0.6);
        (b.normals || (b.normals = [])).push(dx * inv, ny, dz * inv);
      }
      c0.lerp(slopeC, slope);
      let rk = 0; if (rockC && ny < rockF.from) { const t = clamp(fbm(x / 16 + z / 40, y / 2.6, sd + 21, 2) * 0.6 + 0.5, 0, 1) * (rockC.length - 1), k = Math.min(rockC.length - 2, Math.floor(t)); c1.copy(rockC[k]).lerp(rockC[k + 1], t - k); c0.lerp(c1, rk = smoothstep(rockF.from, rockF.full, ny)); }
      if (mudAt && y < wY + SHORE.top + 0.25) { c2.copy(mudA).lerp(mudB, clamp((y - wY + 0.2) / (SHORE.top + 0.3), 0, 1) * (0.6 + 0.4 * (fbm(x / 9, z / 9, sd + 5, 2) * 0.5 + 0.5))); c0.lerp(c2, smoothstep(wY + SHORE.top + 0.25, wY + SHORE.top - 0.15, y)); }
      if (iceAt && y < iceAt.below) { const f = clamp(fbm(x / 60, z / 22, sd + 3, 2) * 0.7 + 0.5, 0, 1); c1.copy(iceA).lerp(iceB, f); c0.lerp(c1, smoothstep(iceAt.below, iceAt.below - 0.5, y)); } const sh = smoothstep(half + 6, half + 1.5, dist) * (clearRoad ? 0.9 : 0.55); c0.lerp(shC, sh);
      const j = 1 + (hash2(Math.floor(x / 9), Math.floor(z / 9), sd) - 0.5) * 0.03;
      b.p.push(x, y, z); b.c.push(c0.r * j, c0.g * j, c0.b * j);
      if (grass) (b.w || (b.w = [])).push((1 - rk) * (1 - sh));
    };
    const tri = (b, ax, ay, az, da, ia, bx, by, bz, db, ib, cx, cy, cz, dc, ic) => {
      pA.set(ax, ay, az); pB.set(bx, by, bz); pC.set(cx, cy, cz);
      e1.subVectors(pB, pA); e2.subVectors(pC, pA); e1.cross(e2).normalize();
      const slope = clamp((0.95 - Math.abs(e1.y)) * 2.2, 0, 0.6);
      const ny = Math.abs(e1.y); vtx(b, ax, ay, az, da, slope, ny, ia); vtx(b, bx, by, bz, db, slope, ny, ib); vtx(b, cx, cy, cz, dc, slope, ny, ic);
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const iA = j * VW + i, iB = iA + 1, iC = iA + VW + 1, iD = iA + VW;
      const hA = Hh[iA], hB = Hh[iB], hC = Hh[iC], hD = Hh[iD];
      if (hA !== hA || hB !== hB || hC !== hC || hD !== hD) continue;
      const x0 = minX + i * CS, z0 = minZ + j * CS, x1 = x0 + CS, z1 = z0 + CS;
      const k = Math.floor(i * CS / 72) * 10000 + Math.floor(j * CS / 72); // (72 m chunks, whatever the grid: a finer grid in more, smaller chunks was more draw calls)
      let b = tb.get(k); if (!b) { b = new Batch(); tb.set(k, b); }
      tri(b, x0, hA, z0, Dd[iA], iA, x0, hD, z1, Dd[iD], iD, x1, hC, z1, Dd[iC], iC);
      tri(b, x0, hA, z0, Dd[iA], iA, x1, hC, z1, Dd[iC], iC, x1, hB, z0, Dd[iB], iB);
    }
    for (const b of tb.values()) {
      const g = b.geometry();
      if (grass) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      if (grass) { const P_ = b.p, uv = new Float32Array(P_.length / 3 * 2); for (let i = 0, k = 0; i < P_.length; i += 3, k += 2) { uv[k] = P_[i] / 7; uv[k + 1] = P_[i + 2] / 7; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('gw', new THREE.Float32BufferAttribute(b.w, 1)); }
      const m = new THREE.Mesh(g, grass || MAT.vc); m.receiveShadow = true; W.group.add(m);
    }
  }

  /* ---------- road ribbon ---------- */
  if (DEM) W.decks = []; // a terrain model has no ribbon: the map draws its own streets
  else {
    const offs0 = [-(half + 1.7), -half, -1.9, -0.9, 0.9, 1.9, half, half + 1.7];
    const NO = offs0.length;
    const pos = [], cols = [];
    const surfCols = SURF_IDX.map(s => col(B.surf[s] || (s === 'ice' ? '#cfe1ea' : '#888888')));
    const wetDark = weather === 'rain' ? 0.86 : 1;
    const ground = st.P && st.P.clearRoad ? col(B.surf.gravel).clone().multiplyScalar(0.92) : col(B.shoulder);
    const ring = [];
    // a drawn map's decks (roofs, a flyover) stand clear of the ground: the ribbon's outer edge stays just under the
    // road there instead of reaching down to the ground (it would hang like a curtain over the tracks below)
    const decks = !!(st.P && st.P.at);
    const RS = st.P && st.P.at && ROAD_STYLES[st.P.at.roadStyle];
    for (let i = 0; i < N; i++) {
      const Lx = Math.cos(H[i]), Lz = -Math.sin(H[i]), hw = st.halfW ? st.halfW[i] : half;
      const offs = hw === half ? offs0 : [-(hw + 1.7), -hw, -1.9, -0.9, 0.9, 1.9, hw, hw + 1.7];
      // blended surface colour across transitions
      const c = new THREE.Color(0, 0, 0); let wsum = 0;
      for (let k = -4; k <= 4; k++) { const q = clamp(i + k, 0, N - 1); c.r += surfCols[st.surf[q]].r; c.g += surfCols[st.surf[q]].g; c.b += surfCols[st.surf[q]].b; wsum++; }
      c.multiplyScalar(wetDark / wsum);
      if (st.flyIdx >= 0 && i > st.flyIdx && st.P.at.white) { const W2 = st.P.at.white, dn = Math.max(0, st.Y[Math.max(st.flyIdx + 1, i - 3)] - st.Y[Math.min(N - 1, i + 3)]) / (6 * DS); c.set(W2.col).multiplyScalar(W2.flat + W2.steep * dn); } // the second piece white, brighter where it is steep (it lies away from the sun)
      const nv = 1 + fbm(i * 0.11, 0.3, sd + 3, 2) * 0.05;
      const verts = [];
      if (RS && RS.on(st, i)) { // the map's own columns and colours
        const so = RS.offs(st, i, hw), base = c.clone().multiplyScalar(nv);
        for (let o = 0; o < so.length; o++) {
          const d = so[o], px = X[i] + Lx * d, pz = Z[i] + Lz * d, out = o === 0 || o === so.length - 1;
          const py = out ? (decks ? Math.max(terrainAt(px, pz) + 0.02, st.Y[i] - 0.6) : terrainAt(px, pz) + 0.02) : st.Y[i] + 0.03 + 0.02 * (1 - Math.min(1, Math.abs(d) / hw));
          verts.push([px, py, pz, RS.paint(st, i, d, hw, base, ground, new THREE.Color())]);
        }
        ring.push(verts); continue;
      }
      for (let o = 0; o < NO; o++) {
        const d = offs[o];
        const px = X[i] + Lx * d, pz = Z[i] + Lz * d;
        let py;
        if (o === 0 || o === NO - 1) py = decks ? Math.max(terrainAt(px, pz) + 0.02, st.Y[i] - 0.6) : terrainAt(px, pz) + 0.02;
        else py = st.Y[i] + 0.03 + 0.02 * (1 - Math.abs(d) / hw);
        const cc = c.clone().multiplyScalar(nv);
        if (o === 0 || o === NO - 1) cc.lerp(ground, 0.65);
        else if (o === 2 || o === 3 || o === 4 || o === 5) { if (o === 2 || o === 5) cc.multiplyScalar(0.985); else cc.multiplyScalar(1.0); }
        verts.push([px, py, pz, cc]);
      }
      // ruts darker on inner strips: colour per strip handled by vertex colours of strip edges
      verts[2][3].multiplyScalar(0.9); verts[5][3].multiplyScalar(0.9);
      verts[3][3].multiplyScalar(0.9); verts[4][3].multiplyScalar(0.9);
      ring.push(verts);
    }
    // the road's ends melt into the ground instead of stopping in a straight cut. Behind the start the ribbon runs on for
    // ROAD_END.len more samples (lead, drawn below: the road's own samples, the online grid's places and the start line
    // stay whole), and at the far end the run-out's last samples do the same. The road keeps its width (a taper to a
    // point read as unnatural) and ends in a softly rounded cap over its last `cap` samples; its colour runs into the
    // ground's own colour there, the shoulders first, with a gentle unevenness that varies slowly along and across it
    // (noise per vertex made the edge spiky), and its last metres lie on the ground
    const _gc = new THREE.Color(), lead = [];
    // the highest ground within a metre: the lead lies on the ground, but the ground mesh is coarser than its strips and
    // would poke up between their corners
    const groundTop = (x, z) => { let m = -1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, terrainAt(x + a, z + b)); return m; };
    const melt = (R0, i, k, len) => { // k: samples from the very end (0) inwards (len)
      const cx = R0.cx, cz = R0.cz, n = R0.length, mid = (n - 1) / 2;
      for (let o = 0; o < n; o++) {
        const v = R0[o], side = Math.abs(o - mid) / mid; // 0 middle, 1 outer edge
        // it spreads a little as it fades (loose gravel fanning out, not a strip that stops), and the last `cap` samples
        // round off: the further from the middle, the more the end is pulled in
        let w = 1 + ROAD_END.spread * (1 - k / len) ** 2;
        if (k < ROAD_END.cap) { const u = 1 - k / ROAD_END.cap; w *= Math.sqrt(Math.max(0, 1 - (u * side) ** 2)) * (1 - 0.25 * u * u * side); }
        if (w !== 1) { v[0] = cx + (v[0] - cx) * w; v[2] = cz + (v[2] - cz) * w; }
        const lat = (o - mid) / mid; // -1..1 across, the same for every ring: the unevenness runs along the road smoothly
        const t = clamp(1 - k / len + ROAD_END.edge * side * side + fbm(i * 0.12, lat * 1.3, sd + 17, 2) * ROAD_END.wobble, 0, 1), f = t * t * (3 - 2 * t);
        v[3].lerp(st.groundCol(v[0], v[2], _gc), f); // into the colour of the ground right there
        if (o === 0 || o === n - 1) v[1] = terrainAt(v[0], v[2]) + 0.02; // its outer edge on the ground (after spreading)
        else if (k <= 1) v[1] = lerp(v[1], groundTop(v[0], v[2]) + 0.02, f * (k ? 0.5 : 1)); // no end face standing proud
      }
    };
    if (!st.loop && ring[0]) {
      const L = ROAD_END.len, fx = Math.sin(H[0]), fz = Math.cos(H[0]);
      for (let k = L; k >= 1; k--) { // far end first, so the strips run forward like the road's
        const d = k * DS, R0 = ring[0].map(v => { const px = v[0] - fx * d, pz = v[2] - fz * d; return [px, lerp(v[1], groundTop(px, pz) + 0.04, smoothstep(0, L, k)), pz, v[3].clone()]; });
        R0.cx = X[0] - fx * d; R0.cz = Z[0] - fz * d; melt(R0, -k, L - k, L); lead.push(R0);
      }
      const fin = st.finishIdx != null ? st.finishIdx : N - 1, len = Math.min(L, N - 1 - fin - 4);
      if (len > 1) for (let k = 0; k <= len; k++) { const i = N - 1 - k, R0 = ring[i]; if (!R0) continue; R0.cx = X[i]; R0.cz = Z[i]; melt(R0, i, k, len); }
    }
    const inGap = (i) => st.gaps.some(g => i >= g.a && i < g.b);
    for (const g of st.gaps) for (const k of [g.a, g.b]) {
      const A = ring[k]; if (!A) continue;
      for (let o = 0; o < A.length - 1; o++) {
        const a = A[o], b = A[o + 1], lo = (v) => [v[0], Math.min(v[1], terrainAt(v[0], v[2])) - 2.5, v[2]];
        const c = lo(b), d = lo(a), face = RS && RS.on(st, k) && RS.face ? RS.face(st, k) : col(B.shoulder).clone().multiplyScalar(0.7); // a copy: darkening the cached colour itself turned it black, gap after gap
        const quad = [a, b, c, a, c, d, a, c, b, a, d, c]; // both windings: seen from the canyon whichever way the ribbon faces
        for (const v of quad) { pos.push(v[0], v[1], v[2]); cols.push(face.r, face.g, face.b); }
      }
    }
    // a drawn map's decks (the road over another stretch of itself) get meshes of their own, so they can fade
    const deckOf = st.decks ? new Int16Array(N).fill(-1) : null, dpos = [], dcol = [];
    if (deckOf) st.decks.forEach((dk, k) => { for (let i = dk.a; i < dk.b; i++) deckOf[i] = k; dpos.push([]); dcol.push([]); });
    const thin = st.thinIce; // thin ice: its shards are the road there (c1_ice)
    // a drawn map's stretches with no ribbon (gen.at.bare: [[s0, s1], ...] metres): a floor of its own is the road there
    // (Carrier Run's hangar: a grey floor, no road drawn on it). The car drives the road model as everywhere
    const bare = ((st.P && st.P.at && st.P.at.bare) || []).map(([s0, s1]) => [Math.round(s0 / DS), Math.round(s1 / DS)]);
    for (let i = 0; i < N - 1; i++) {
      if (inGap(i) || (thin && i >= thin.a && i < thin.b) || bare.some(([a, b]) => i >= a && i < b)) continue;
      const A = ring[i], Bv = ring[i + 1], dk = deckOf ? deckOf[i] : -1, P_ = dk >= 0 ? dpos[dk] : pos, C_ = dk >= 0 ? dcol[dk] : cols;
      if (A.length !== Bv.length) { // a styled ring next to one with another column count: zip them by place across the road
        const u = (R_, o) => (R_[o][0] - R_[0][0]) * (R_[R_.length - 1][0] - R_[0][0]) + (R_[o][2] - R_[0][2]) * (R_[R_.length - 1][2] - R_[0][2]);
        const uA = A.map((v, o) => u(A, o) / Math.max(1e-9, u(A, A.length - 1))), uB = Bv.map((v, o) => u(Bv, o) / Math.max(1e-9, u(Bv, Bv.length - 1)));
        let p = 0, q = 0;
        while (p < A.length - 1 || q < Bv.length - 1) {
          const tri = q === Bv.length - 1 || (p < A.length - 1 && uA[p + 1] <= uB[q + 1]) ? [A[p], A[++p], Bv[q]] : [A[p], Bv[q + 1], Bv[q++]];
          for (const v of tri) { P_.push(v[0], v[1], v[2]); C_.push(v[3].r, v[3].g, v[3].b); }
        }
        continue;
      }
      for (let o = 0; o < A.length - 1; o++) {
        const a = A[o], b = A[o + 1], c = Bv[o + 1], d = Bv[o];
        // winding: forward = +i, offsets increase to the right? offs negative = right side (lat positive = left)
        P_.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        P_.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
        for (const v of [a, b, c, a, c, d]) C_.push(v[3].r, v[3].g, v[3].b);
      }
    }
    // the lead-in behind the start (see melt above): its strips, then its join to the road's first sample
    if (lead.length) { const seq = lead.concat([ring[0]]); for (let j = 0; j < seq.length - 1; j++) { const A = seq[j], Bv = seq[j + 1]; if (A.length !== Bv.length) continue;
      for (let o = 0; o < A.length - 1; o++) { const a = A[o], b = A[o + 1], c = Bv[o + 1], d = Bv[o]; pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]); for (const v of [a, b, c, a, c, d]) cols.push(v[3].r, v[3].g, v[3].b); } } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    // ensure normals face up (fix winding if needed)
    const nrm = g.attributes.normal.array; let up = 0;
    for (let k = 1; k < nrm.length; k += 3 * 60) up += nrm[k];
    if (up < 0) { for (let k = 0; k < pos.length; k += 9) { for (let q = 0; q < 3; q++) { const t = pos[k + 3 + q]; pos[k + 3 + q] = pos[k + 6 + q]; pos[k + 6 + q] = t; } }
      for (let k = 0; k < cols.length; k += 9) { for (let q = 0; q < 3; q++) { const t = cols[k + 3 + q]; cols[k + 3 + q] = cols[k + 6 + q]; cols[k + 6 + q] = t; } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, MAT.road); m.receiveShadow = true; W.group.add(m);
    W.roadMesh = m;
    // the decks: same surface and winding, a material of their own that can fade, and a plain concrete slab beneath;
    // set pieces add their bridge parts to each deck's group so the whole bridge fades together (g4_extras layersStep)
    W.decks = [];
    if (st.decks) st.decks.forEach((dk, k) => {
      const P_ = dpos[k], C_ = dcol[k]; if (!P_.length) return;
      if (up < 0) for (const arr of [P_, C_]) for (let q = 0; q < arr.length; q += 9) for (let r = 0; r < 3; r++) { const t = arr[q + 3 + r]; arr[q + 3 + r] = arr[q + 6 + r]; arr[q + 6 + r] = t; }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(C_, 3)); dg.computeVertexNormals(); dg.computeBoundingSphere();
      const mat = MAT.road.clone(); mat.transparent = true;
      const group = new THREE.Group(), mesh = new THREE.Mesh(dg, mat); mesh.receiveShadow = true; group.add(mesh);
      const slab = new Batch(), sc = col('#b3ad9e');
      for (let i = dk.a; i < dk.b; i++) { const [x, z] = st.posAt(i + 0.5, 1, 0), y = (st.Y[i] + st.Y[i + 1]) / 2; slab.add(P.box, mkMat(x, y - 1.3, z, H[i], 2 * half + 1.0, 1.2, DS * 1.06), sc); }
      const smat = MAT.vc.clone(); smat.transparent = true;
      const sm = new THREE.Mesh(slab.geometry(), smat); sm.castShadow = true; group.add(sm);
      W.group.add(group);
      W.decks.push(Object.assign({ group, mats: [mat, smat], k: 1 }, dk));
    });
  }
  // a drawn map's water areas: a flat surface over each polygon (the ground inside was cut below it)
  if (st.water) {
    const wm = new THREE.MeshPhongMaterial({ color: st.water.color || '#3d6c7d', specular: st.water.spec || '#d8ecf2', shininess: 45, flatShading: true });
    // one sheet at the water level under the whole map (st.water.sheet): the land stands above it, the cut ground below
    if (st.water.sheet) {
      const sw = (maxX - minX) + 1600, sh = (maxZ - minZ) + 1600, sg = new THREE.PlaneGeometry(sw, sh, 1, 1); sg.rotateX(-Math.PI / 2);
      const sm = new THREE.Mesh(sg, wm); sm.position.set((minX + maxX) / 2, st.water.y, (minZ + maxZ) / 2); sm.receiveShadow = true; W.group.add(sm);
    }
    for (const pl of st.water.polys || []) {
      const sh = new THREE.Shape(pl.map(([x, z]) => new THREE.Vector2(x, -z))), wg = new THREE.ShapeGeometry(sh); wg.rotateX(-Math.PI / 2);
      const wmesh = new THREE.Mesh(wg, wm); wmesh.position.y = st.water.y; wmesh.receiveShadow = true; W.group.add(wmesh);
    }
    W.seaMat = wm;
  }
  // a drawn map's shortcuts: narrow ribbons of their own, their edges just under the road like a deck's
  for (const o of st.shortcuts || []) {
    const sp = [], sc2 = [], offs2 = [-(o.half + 1.2), -o.half, o.half, o.half + 1.2], sCol = col(B.surf[SURF_IDX[o.surf]] || '#888888'), gnd = col(B.shoulder);
    const rows = [];
    for (let i = 0; i < o.N; i++) rows.push(offs2.map((d, q) => { const [x, z] = o.posAt(i, 1, d), edge = q === 0 || q === 3; const y = edge ? Math.max(terrainAt(x, z) + 0.02, o.Y[i] - 0.6) : o.Y[i] + 0.04; const c = sCol.clone(); if (edge) c.lerp(gnd, 0.65); return [x, y, z, c]; }));
    for (let i = 0; i < o.N - 1; i++) {
      if (o.gaps.some(g => i >= g.a && i < g.b)) continue;
      for (let q = 0; q < 3; q++) { const a = rows[i][q], b = rows[i][q + 1], c = rows[i + 1][q + 1], d = rows[i + 1][q]; for (const v of [a, c, b, a, d, c]) { sp.push(v[0], v[1], v[2]); sc2.push(v[3].r, v[3].g, v[3].b); } }
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc2, 3)); sg.computeVertexNormals();
    if (sg.attributes.normal.array[1] < 0) { for (let q = 0; q < sp.length; q += 9) for (let r = 0; r < 3; r++) { const t = sp[q + 3 + r]; sp[q + 3 + r] = sp[q + 6 + r]; sp[q + 6 + r] = t; } sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.computeVertexNormals(); }
    sg.computeBoundingSphere();
    const sm = new THREE.Mesh(sg, MAT.road); sm.receiveShadow = true; W.group.add(sm);
  }

  /* ---------- placement helpers ---------- */
  const occFree = (x, z, r) => { const a = W.occ.query(x, z, r + 3, _q); for (const o of a) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz < (o.r + r) * (o.r + r)) return false; } return true; };
  const occAdd = (x, z, r) => W.occ.insert(x, z, r, { x, z, r });
  const roadOK = (x, z, need) => st.roadDist(x, z) >= half + need;
  const addCircle = (x, z, r, kind) => { const c = { t: 'c', x, z, r, kind }; W.colliders.insert(x, z, r, c); };
  // yr [y0, y1]: a collider only between those heights (a bridge's parapet must not stop the road below it)
  const addBox = (x, z, hx, hz, yaw, kind, yr) => { const c = { t: 'b', x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), kind }; if (yr) { c.y0 = yr[0]; c.y1 = yr[1]; } W.colliders.insert(x, z, Math.hypot(hx, hz), c); };
  const gy = (x, z) => terrainAt(x, z);
  // set pieces claim their ground before any scenery is placed
  for (const sp of (st.P && st.P.setpieces) || []) if (SETPIECES[sp] && SETPIECES[sp].reserve) SETPIECES[sp].reserve({ st, half, occAdd, R });
  // and a drawn map's shortcuts keep their corridor clear of scenery
  for (const o of st.shortcuts || []) for (let i = 0; i < o.N; i += 2) occAdd(o.X[i], o.Z[i], o.half + 3);
  // keep scenery out of river channels
  for (const rv of st.rivers) for (let t = Math.ceil(rv.tlo); t <= rv.thi; t += 4) { const o = st.riverOff(rv, t); occAdd(rv.x + rv.lx * t + rv.ax * o, rv.z + rv.lz * t + rv.az * o, rv.w / 2 + 1.6); }
  const hpCopses = hairpinCopses({ st, B, N, X, Z, half, occAdd, occFree, roadOK, gy });
  const snowy = B.key === 'taiga';
  // the lab's 3D models (x_models): on a stage it dresses, its models stand in for the trees, bushes and rocks; null
  // everywhere else (always outside the Lab tab), and then nothing below changes
  const LM = typeof MDL !== 'undefined' && LAB.on('models') ? MDL.dress(st, { B, half, getB, gy, setSink: (b) => { sink = b; } }) : null;

  const addPine = (x, z, s) => {
    const y = gy(x, z) - 0.15, b = getB(x, z), ry = R.f() * TAU, c = col(R.pick(B.key === 'vale' ? B.cypress : B.tree));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.17 * s, 1.4 * s, 0.17 * s), col(B.trunk));
    b.add(P.cone6, mkMat(x, y + 1.0 * s, z, ry, 1.55 * s, 3.2 * s, 1.55 * s), c, 0.06, R.f);
    b.add(P.cone6, mkMat(x, y + 2.6 * s, z, ry + 0.5, 1.1 * s, 2.6 * s, 1.1 * s), c, 0.06, R.f);
    if (snowy) {
      b.add(P.cone6, mkMat(x, y + 4.15 * s, z, ry + 0.5, 0.5 * s, 1.05 * s, 0.5 * s), col(B.snowcap));
      b.add(P.cone6, mkMat(x, y + 2.35 * s, z, ry, 1.2 * s, 0.55 * s, 1.2 * s), col(B.snowcap), 0.03, R.f);
    }
    addCircle(x, z, 0.35 * s, 'tree'); occAdd(x, z, 1.1 * s); W.stats.trees++;
  };
  const addDecid = (x, z, s) => {
    const y = gy(x, z) - 0.15, b = getB(x, z), c = col(R.pick(B.tree));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.2 * s, 2.2 * s, 0.2 * s), col(B.trunk));
    b.add(P.ico, mkMat(x, y + 3.0 * s, z, R.f() * TAU, 1.75 * s, 1.55 * s, 1.75 * s, R.range(-.2, .2)), c, 0.07, R.f);
    if (R.chance(0.5)) b.add(P.ico, mkMat(x + R.range(-.6, .6) * s, y + 3.9 * s, z + R.range(-.6, .6) * s, R.f() * 3, 1.1 * s, 1.0 * s, 1.1 * s), c, 0.1, R.f);
    addCircle(x, z, 0.35 * s, 'tree'); occAdd(x, z, 1.4 * s); W.stats.trees++;
  };
  const addOlive = (x, z, s) => {
    const y = gy(x, z) - 0.1, b = getB(x, z), c = col(R.pick(B.tree));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.22 * s, 1.2 * s, 0.22 * s, 0, R.range(-.15, .15)), col(B.trunk));
    b.add(P.ico, mkMat(x, y + 1.8 * s, z, R.f() * TAU, 1.6 * s, 1.0 * s, 1.6 * s), c, 0.06, R.f);
    b.add(P.ico, mkMat(x + 0.6 * s, y + 2.25 * s, z - 0.3 * s, R.f() * TAU, 1.05 * s, 0.75 * s, 1.05 * s), c, 0.08, R.f);
    addCircle(x, z, 0.35 * s, 'tree'); occAdd(x, z, 1.3 * s); W.stats.trees++;
  };
  const addCypress = (x, z, s) => {
    const y = gy(x, z) - 0.1, b = getB(x, z), c = col(R.pick(B.cypress));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.14 * s, 0.9 * s, 0.14 * s), col(B.trunk));
    b.add(P.cone6, mkMat(x, y + 0.5 * s, z, R.f() * TAU, 0.78 * s, 6.6 * s, 0.78 * s), c, 0.05, R.f);
    addCircle(x, z, 0.4 * s, 'tree'); occAdd(x, z, 0.9 * s); W.stats.trees++;
  };
  // a coconut palm: a leaning trunk in a few segments, fronds drooping from the top
  const addPalm = (x, z, s) => {
    const y = gy(x, z) - 0.1, b = getB(x, z), lean = R.range(0.05, 0.32), dir = R.f() * TAU, segs = 4, segL = R.range(1.6, 2.1) * s;
    let px = x, py = y, pz = z;
    for (let k = 0; k < segs; k++) {
      const a = lean * (k + 1) / segs; b.add(P.cyl5, mkMat(px, py, pz, dir, 0.19 * s * (1 - k * 0.1), segL * 1.04, 0.19 * s * (1 - k * 0.1), a), col(B.trunk), 0.05, R.f);
      px += Math.sin(dir) * Math.sin(a) * segL; pz += Math.cos(dir) * Math.sin(a) * segL; py += Math.cos(a) * segL;
    }
    const fc = col(R.pick(B.tree));
    for (let f = 0; f < 7; f++) { const fa = f / 7 * TAU + R.range(-.2, .2); b.add(P.box, mkMat(px + Math.sin(fa) * 1.2 * s, py - 0.25 * s, pz + Math.cos(fa) * 1.2 * s, fa, 0.75 * s, 0.1 * s, 2.7 * s, R.range(0.25, 0.55)), fc, 0.08, R.f); }
    b.add(P.ico, mkMat(px, py - 0.2 * s, pz, 0, 0.42 * s, 0.38 * s, 0.42 * s), col('#7a6a3a'));
    addCircle(x, z, 0.3 * s, 'tree'); occAdd(x, z, 1.0 * s); W.stats.trees++;
  };
  // a red mangrove: a tangle of arching prop roots and a dense low crown
  const addMangrove = (x, z, s) => {
    const y = gy(x, z) - 0.2, b = getB(x, z), c = col(R.pick(B.bush)), rc = col('#6a5a48');
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + R.f() * 0.5; b.add(P.cyl5, mkMat(x + Math.sin(a) * 0.9 * s, y, z + Math.cos(a) * 0.9 * s, a, 0.07 * s, 1.5 * s, 0.07 * s, -0.5), rc); }
    b.add(P.cyl5, mkMat(x, y + 0.6 * s, z, 0, 0.14 * s, 1.0 * s, 0.14 * s), rc);
    b.add(P.ico, mkMat(x, y + 1.9 * s, z, R.f() * TAU, 1.9 * s, 1.1 * s, 1.9 * s), c, 0.08, R.f);
    b.add(P.ico, mkMat(x + R.range(-.8, .8) * s, y + 2.3 * s, z + R.range(-.8, .8) * s, R.f() * TAU, 1.2 * s, 0.8 * s, 1.2 * s), c, 0.1, R.f);
    addCircle(x, z, 0.5 * s, 'tree'); occAdd(x, z, 1.6 * s); W.stats.trees++;
  };
  // a bald cypress: a flared base, a tall straight trunk, flat tiers of feathery green and grey moss hanging from them
  const addBaldCypress = (x, z, s) => {
    const y = gy(x, z) - 0.3, b = getB(x, z), c = col(R.pick(B.cypress)), ht = R.range(6, 9) * s;
    b.add(P.cone7c, mkMat(x, y, z, 0, 0.55 * s, 1.2 * s, 0.55 * s), col(B.trunk));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.2 * s, ht, 0.2 * s), col(B.trunk));
    for (let t = 0; t < 3; t++) { const ty = y + ht * (0.55 + t * 0.17), r = (1.9 - t * 0.45) * s; b.add(P.ico, mkMat(x + R.range(-.4, .4), ty, z + R.range(-.4, .4), R.f() * TAU, r, 0.55 * s, r), c, 0.08, R.f); if (R.chance(0.6)) b.add(P.cone5, mkMat(x + r * 0.6, ty - 1.3 * s, z, R.f() * 3, 0.3 * s, 1.3 * s, 0.3 * s), col('#a7aa98'), 0.05, R.f); }
    addCircle(x, z, 0.4 * s, 'tree'); occAdd(x, z, 1.4 * s); W.stats.trees++;
  };
  // a cherry tree in bloom: a dark crooked trunk forking into a wide, soft crown of pink clouds
  const addSakura = (x, z, s) => {
    const y = gy(x, z) - 0.1, b = getB(x, z), lean = R.range(-0.25, 0.25), dir = R.f() * TAU, tc = col(B.trunk);
    b.add(P.cyl5, mkMat(x, y, z, dir, 0.24 * s, 1.8 * s, 0.24 * s, lean), tc);
    const tx = x + Math.sin(dir) * Math.sin(lean) * 1.8 * s, tz = z + Math.cos(dir) * Math.sin(lean) * 1.8 * s, ty = y + 1.7 * s;
    for (let k = 0; k < 3; k++) { const a = dir + k * 2.1 + R.range(-.3, .3); b.add(P.cyl5, mkMat(tx, ty, tz, a, 0.12 * s, 1.5 * s, 0.12 * s, 0.75), tc); }
    for (let k = 0; k < 5; k++) { const a = R.f() * TAU, r = R.range(0.4, 1.5) * s; b.add(P.ico, mkMat(tx + Math.cos(a) * r, ty + R.range(1.1, 2.1) * s, tz + Math.sin(a) * r, R.f() * 3, R.range(1.1, 1.6) * s, R.range(0.8, 1.1) * s, R.range(1.1, 1.6) * s), col(R.pick(B.tree)), 0.06, R.f); }
    addCircle(x, z, 0.35 * s, 'tree'); occAdd(x, z, 1.9 * s); W.stats.trees++;
  };
  // a Japanese cedar: a straight dark column of foliage
  const addCedar = (x, z, s) => {
    const y = gy(x, z) - 0.1, b = getB(x, z), c = col(R.pick(B.cypress));
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.2 * s, 2.0 * s, 0.2 * s), col('#5a4030'));
    b.add(P.cone6, mkMat(x, y + 1.6 * s, z, R.f() * TAU, 1.3 * s, 7.5 * s, 1.3 * s), c, 0.05, R.f);
    addCircle(x, z, 0.4 * s, 'tree'); occAdd(x, z, 1.3 * s); W.stats.trees++;
  };
  const addTree = (x, z, s, kind) => LM ? LM.tree(() => ownTree(x, z, s, kind), x, z, s, kind) : ownTree(x, z, s, kind);
  const ownTree = (x, z, s, kind) => {
    kind = kind || B.treeKind;
    if (kind === 'sakura') addSakura(x, z, s);
    else if (kind === 'cedar') addCedar(x, z, s);
    else if (kind === 'palm') addPalm(x, z, s);
    else if (kind === 'mangrove') addMangrove(x, z, s);
    else if (kind === 'baldcypress') addBaldCypress(x, z, s);
    else if (kind === 'pine') addPine(x, z, s);
    else if (kind === 'olive') addOlive(x, z, s);
    else if (kind === 'cypress') addCypress(x, z, s);
    else { if (R.chance(0.18)) addPine(x, z, s * 0.95); else addDecid(x, z, s); }
  };
  const addBush = (x, z, s) => LM ? LM.bush(() => ownBush(x, z, s), x, z, s) : ownBush(x, z, s);
  const ownBush = (x, z, s) => {
    const y = gy(x, z), b = getB(x, z);
    b.add(P.ico, mkMat(x, y + 0.25 * s, z, R.f() * TAU, 0.95 * s, 0.6 * s, 0.95 * s), col(R.pick(B.bush)), 0.08, R.f);
    if (snowy) b.add(P.ico, mkMat(x, y + 0.5 * s, z, R.f() * TAU, 0.6 * s, 0.3 * s, 0.6 * s), col(B.snowcap));
    occAdd(x, z, 0.8 * s);
  };
  const addRock = (x, z, s, solid = true) => LM ? LM.rock(() => ownRock(x, z, s, solid), x, z, s, solid) : ownRock(x, z, s, solid);
  const ownRock = (x, z, s, solid) => {
    const y = gy(x, z), b = getB(x, z);
    const sx = s * R.range(0.85, 1.3), sz = s * R.range(0.85, 1.3), sy = s * R.range(0.55, 0.9);
    b.add(P.dodec, mkMat(x, y + sy * 0.25, z, R.f() * TAU, sx, sy, sz, R.range(-.3, .3), R.range(-.3, .3)), col(R.pick(B.rock)), 0.06, R.f);
    if (snowy && s > 0.7) b.add(P.dodec, mkMat(x, y + sy * 0.75, z, R.f() * TAU, sx * 0.7, sy * 0.35, sz * 0.7), col(B.snowcap));
    if (solid && s > 0.45) addCircle(x, z, Math.max(sx, sz) * 0.9, 'rock');
    occAdd(x, z, Math.max(sx, sz)); W.stats.rocks++;
  };
  const addTuft = (x, z) => {
    const y = gy(x, z), b = getB(x, z), c = col(B.tuft);
    for (let k = 0; k < 4; k++) b.add(P.cone5, mkMat(x + R.range(-.6, .6), y - 0.05, z + R.range(-.6, .6), R.f() * 3, 0.24, R.range(.45, .8), 0.24), c, 0.1, R.f);
  };
  // the hairpins' copses (hairpinCopses): planted by the usual builders, which draw on the copses' own random numbers
  // while they do (R's methods swapped for HR's and put back), so the rest of the scenery is the same with them or without
  if (hpCopses.length) {
    const keep = { ...R }; Object.assign(R, hpCopses.R);
    for (const p of hpCopses) p.kind === 'tree' ? addTree(p.x, p.z, p.s) : p.kind === 'rock' ? addRock(p.x, p.z, p.s, true) : p.kind === 'bush' ? addBush(p.x, p.z, p.s) : addTuft(p.x, p.z);
    Object.assign(R, keep);
  }
  const addWall = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1) return;
    // a straight wall beside a tight bend can cut across the apex: keep its whole length off the road
    for (let k = 1; k < 4; k++) if (!roadOK(ax + dx * k / 4, az + dz * k / 4, 1.6)) return;
    // and no wall across a river
    for (const rv of st.rivers) for (let k = 0; k <= 4; k++) { const px = ax + dx * k / 4, pz = az + dz * k / 4, t = st.riverT(rv, px, pz);
      if (t > rv.tlo - 4 && t < rv.thi + 4 && Math.abs(st.riverAlong(rv, px, pz)) < rv.w / 2 + 2.5) return; }
    const yaw = Math.atan2(-dz, dx), n = Math.max(1, Math.round(L / 1.0));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, px = ax + dx * t, pz = az + dz * t, py = gy(px, pz);
      const hh = R.range(0.75, 1.0);
      getB(px, pz).add(P.box, mkMat(px, py - 0.2, pz, yaw + R.range(-.05, .05), (L / n) * 1.03, hh + 0.2, R.range(0.6, 0.74)), col(R.pick(B.wall)), 0.06, R.f);
      if (snowy) getB(px, pz).add(P.box, mkMat(px, py + hh - 0.02, pz, yaw, (L / n) * 1.0, 0.12, 0.62), col(B.snowcap));
    }
    addBox((ax + bx) / 2, (az + bz) / 2, L / 2, 0.38, yaw, 'wall');
    occAdd((ax + bx) / 2, (az + bz) / 2, L / 2);
  };
  const lw = (x, z, yaw, lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  const addHouse = (x, z, yaw) => {
    const w = R.range(5.5, 7.2), d = R.range(7, 9.5), hgt = R.range(3.2, 4.3);
    let y = Infinity;
    for (const [px, pz] of [lw(x, z, yaw, -w / 2, -d / 2), lw(x, z, yaw, w / 2, -d / 2), lw(x, z, yaw, w / 2, d / 2), lw(x, z, yaw, -w / 2, d / 2)]) y = Math.min(y, gy(px, pz));
    const b = getB(x, z), gb = getB(x, z, true);
    const wallC = col(R.pick(B.house));
    b.add(P.box, mkMat(x, y - 0.4, z, yaw, w, hgt + 0.4, d), wallC);
    const rh = R.range(1.8, 2.5);
    b.add(P.roof, mkMat(x, y + hgt, z, yaw, w + 0.7, rh, d + 0.7), col(R.pick(B.roof)), 0.04, R.f);
    const [chx, chz] = lw(x, z, yaw, w * 0.22, d * 0.2);
    b.add(P.box, mkMat(chx, y + hgt + rh * 0.2, chz, yaw, 0.6, rh * 0.9, 0.6), wallC.clone().multiplyScalar(0.9));
    const [dx_, dz_] = lw(x, z, yaw, w / 2 + 0.03, 0);
    b.add(P.boxC, mkMat(dx_, y + 1.0, dz_, yaw, 0.08, 2.0, 1.0), col(B.door));
    for (const zz of [-d * 0.32, d * 0.32]) { const [wx, wz] = lw(x, z, yaw, w / 2 + 0.04, zz); gb.add(P.boxC, mkMat(wx, y + 1.8, wz, yaw, 0.08, 0.85, 0.8), col('#ffffff')); }
    for (const zz of [-d * 0.3, 0, d * 0.3]) { const [wx, wz] = lw(x, z, yaw, -w / 2 - 0.04, zz); gb.add(P.boxC, mkMat(wx, y + 1.8, wz, yaw, 0.08, 0.85, 0.8), col('#ffffff')); }
    for (const xx of [-w * 0.2, w * 0.2]) { const [wx, wz] = lw(x, z, yaw, xx, d / 2 + 0.04); gb.add(P.boxC, mkMat(wx, y + 1.8, wz, yaw, 0.7, 0.8, 0.08), col('#ffffff')); }
    addBox(x, z, w / 2 + 0.15, d / 2 + 0.15, yaw, 'house');
    occAdd(x, z, Math.max(w, d) * 0.65); W.stats.houses++;
  };
  const poleTops = [];
  const addPole = (x, z, yaw) => {
    const y = gy(x, z) - 0.2, b = getB(x, z), wood = col('#5d5048');
    b.add(P.cyl5, mkMat(x, y, z, 0, 0.12, 7.6, 0.12), wood);
    b.add(P.boxC, mkMat(x, y + 7.1, z, yaw, 1.7, 0.12, 0.12), wood);
    addCircle(x, z, 0.3, 'pole'); occAdd(x, z, 0.8);
    const a = lw(x, z, yaw, -0.72, 0), c = lw(x, z, yaw, 0.72, 0);
    poleTops.push([[a[0], y + 7.18, a[1]], [c[0], y + 7.18, c[1]]]);
  };
  const addLogPile = (x, z, yaw) => {
    const y = gy(x, z), b = getB(x, z), wood = col(B.hay);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) {
      const lx = (k - (2 - r) / 2) * 0.55;
      const [px, pz] = lw(x, z, yaw, lx, 0);
      b.add(P.cyl8, mkMat(px, y + 0.27 + r * 0.46, pz, yaw, 0.26, 3.0, 0.26, Math.PI / 2), wood, 0.08, R.f);
    }
    if (snowy) b.add(P.box, mkMat(x, y + 1.25, z, yaw, 0.9, 0.12, 2.9), col(B.snowcap));
    addBox(x, z, 0.9, 1.6, yaw, 'logs'); occAdd(x, z, 1.8);
  };

  /* knockables: fence / hay / cone. A landmark may give a fence a look of its own (look: a key of W.knockLooks, { geo, half }:
     its mesh and half its length), set before it adds one; it knocks over as a fence */
  const addKnock = (kind, x, z, yaw, look) => {
    const y = st.heightAt(x, z), hl = look ? W.knockLooks[look].half : 1.45;
    let ax, az, bx, bz, rad;
    if (kind === 'fence') { [ax, az] = lw(x, z, yaw, -hl, 0); [bx, bz] = lw(x, z, yaw, hl, 0); rad = 0.18; }
    else if (kind === 'hay') { [ax, az] = lw(x, z, yaw, -0.55, 0); [bx, bz] = lw(x, z, yaw, 0.55, 0); rad = 0.72; }
    else { ax = bx = x; az = bz = z; rad = 0.3; }
    const k = { kind, look: look || kind, x, y, z, yaw, ax, az, bx, bz, rad, state: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), w: new THREE.Vector3(), idx: 0, t: 0 };
    k.home = { x, y, z, q: k.q.clone(), ax, az, bx, bz };
    W.knock.push(k); W.knHash.insert(x, z, 2, k); occAdd(x, z, kind === 'fence' ? 1.4 : 0.8);
    W.stats.knock++;
    return k;
  };
  /* spectators */
  // can someone standing here see the road? Eyes SPECT.eye up, looking at a car's bonnet in the middle of the road: no
  // ground in between may rise above that line (the road's own shoulder hides it from anyone standing down the slope)
  const sees = (x, z, p) => {
    p = p || st.project(x, z); if (!p) return true;
    const ey = gy(x, z) + SPECT.eye, tx = st.X[p.i], tz = st.Z[p.i], ry = st.Y[p.i], ty = ry + SPECT.look;
    for (let k = 1; k < SPECT.rays; k++) {
      const f = k / SPECT.rays, qx = x + (tx - x) * f, qz = z + (tz - z) * f, g = st.roadDist(qx, qz) < half ? ry : gy(qx, qz);
      if (g > ey + (ty - ey) * f + SPECT.slack) return false;
    }
    return true;
  };
  // free ground beside the road, out of the water
  const spotOK = (x, z) => roadOK(x, z, 2.2) && occFree(x, z, 0.6) && !underWater(st.water, gy(x, z), -0.15, x, z);
  // and a place to stand: not inside a wall, a tree or a rock, and the road in sight
  const standOK = (x, z) => !spectSolid(W, x, z, gy(x, z), SPECT.r) && sees(x, z);
  // someone at (x, z), or nobody (put: false: the spot the stage's random numbers chose, (x0, z0), is no place to
  // stand and there is none near). Either way it draws the same random numbers and claims (x0, z0), so the rest of the
  // stage's scenery stands where it always did
  /* Spectator density (Graphics, crowdMul) changes only the people, never the scenery: every crowd draws the stage's
     random numbers and claims its ground exactly as at density 1 (the people it would place there), then keeps each of
     those people with probability crowdMul (CK, its own random numbers); above 1 it adds more from XR, who claim
     nothing the scenery looks at (only XOCC, so they don't stand in each other). Before, the setting changed how many
     numbers the crowds drew, and every tree, rock, wall and house after them stood somewhere else */
  const CROWD_MUL = typeof TUNE !== 'undefined' ? TUNE.v.crowdMul : 1;
  const CK = rngTools(mulberry32((st.seed * 53 + 11) >>> 0)), XR = rngTools(mulberry32((st.seed * 97 + 23) >>> 0)), XOCC = new Hash2(4);
  const keepOne = () => CROWD_MUL >= 1 || CK.f() < CROWD_MUL;
  const xFree = (x, z, r) => { const a = XOCC.query(x, z, r + 3, _q); for (const o of a) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz < (o.r + r) * (o.r + r)) return false; } return true; };
  const xAdd = (x, z, r) => XOCC.insert(x, z, r, { x, z, r });
  const spectAt = (x, z, Rn) => {
    const p = st.project(x, z);
    const face = p ? Math.atan2(st.X[p.i] - x, st.Z[p.i] - z) : 0;
    return { hx: x, hz: z, x, z, y: gy(x, z), yaw: face + Rn.range(-.4, .4), face, side: p ? Math.sign(p.lat) || 1 : 1, i: p ? p.i : 0, state: 0, t: 0, ph: Rn.f() * 10, vx: 0, vz: 0, col: Rn.pick(B.spect), skin: Rn.pick(['#e0bfa0', '#c99b78', '#a87757', '#f0d2b8', '#8d6046']), hop: 0, cheer: 0 };
  };
  const addSpect = (x, z, put = true, x0 = x, z0 = z) => {
    const one = spectAt(x, z, R);
    occAdd(x0, z0, 0.7); if (!put) return;
    if (x !== x0 || z !== z0) occAdd(x, z, 0.7);
    if (keepOne()) { W.spect.push(one); W.stats.spect++; }
  };
  /* Group B crowds (rally stages only): people packed in the road and along its edges, who step aside just in front of a
     car and fill the road again behind it (worldSpectUpdate). A stage can opt out with gen.groupB: false */
  const GP = st.P || {}, GB_K = gbWanted(), GB_ON = GB_K > 0 && GP.groupB !== false && !GP.path && !GP.landmarks && !GP.city; W.gbMode = GB_ON ? GB_K : 0;
  // a few on each stage (GB_MAX, at most GB_CORNERS of them at a corner), mostly at the big moments: the notes loop below
  // only collects candidates (gbCand) and gbPick places the best ones. They draw on their own random numbers (GR), so
  // the rest of the scenery is the same with them or without
  const GB_MAX = 3, GB_CORNERS = 1, GB_SPACE = 300, gbCand = [], GR = rngTools(mulberry32((st.seed * 31 + 7) >>> 0));
  const gbOK = (i) => {
    if (!GB_ON || i < st.startIdx + 20 || i > st.finishIdx - 10) return false;
    for (const g of st.gaps || []) if (i > g.a - 40 && i < g.b + 20) return false; // not over a gap or its run-up
    if (st.crossing && Math.abs(i - st.crossing.i) < 30) return false; // nor on the railway
    for (const r of st.rivers || []) if (r.i != null && Math.abs(i - r.i) < 15) return false; // nor in a ford
    return true;
  };
  const gbPick = () => {
    const score = { jump: 3, crest: 2, corner: 1 }, picked = [];
    const cand = gbCand.filter(c => gbOK(c.i)).map(c => Object.assign(c, { sc: score[c.kind] + (c.big || 0) + GR.f() * 0.5 })).sort((a, b) => b.sc - a.sc);
    for (const c of cand) {
      if (picked.length >= GB_MAX) break;
      if (c.kind === 'corner' && picked.filter(p => p.kind === 'corner').length >= GB_CORNERS) continue;
      if (picked.some(p => Math.abs(p.i - c.i) * DS < GB_SPACE)) continue;
      picked.push(c);
    }
    for (const c of picked) gbCrowd(c.i, c.count, c.spread);
  };
  // one person of a Group B crowd at a spot drawn from Rn, or null (no place there). put: false claims nothing (an extra
  // person beyond density 1, from XR)
  const gbOne = (i, spread, Rn, put) => {
    // packed thickest in the middle of the stretch, thinning out towards its ends
    const ii = clamp(i + (Rn.f() + Rn.f() - 1) * spread / DS, 2, N - 3), road = Rn.chance(0.8), sd = Rn.chance(0.5) ? 1 : -1;
    const d = road ? Rn.range(0, half - 0.35) : half + Rn.range(0.3, 2.6), [x, z] = st.posAt(ii, sd, d);
    if (!occFree(x, z, 0.32) || (!put && !xFree(x, z, 0.32)) || underWater(st.water, gy(x, z), -0.15, x, z) || spectSolid(W, x, z, gy(x, z), SPECT.r)) return null;
    const p = st.project(x, z, Math.round(ii)); if (!p) return null;
    if (!road && !sees(x, z, p)) return null;
    const hh = p.heading, y = road ? st.heightAt(x, z, p.i) : gy(x, z), up = hh + Math.PI + Rn.range(-0.5, 0.5); // in the road they look up it, at the car coming
    const one = { hx: x, hz: z, x, z, y, yaw: road ? up : Math.atan2(st.X[p.i] - x, st.Z[p.i] - z), face: 0, side: Math.sign(p.lat) || 1, i: p.i, state: 0, t: 0, ph: Rn.f() * 10, vx: 0, vz: 0,
      col: Rn.pick(B.spect), skin: Rn.pick(['#e0bfa0', '#c99b78', '#a87757', '#f0d2b8', '#8d6046']), hop: 0, cheer: 0,
      gb: true, s: p.s, lat: p.lat, cur: p.lat, nx: Math.cos(hh), nz: -Math.sin(hh), jit: Rn.range(0, 0.8), react: Rn.range(0.85, 1.15) };
    one.face = one.yaw;
    if (put) occAdd(x, z, 0.34); else xAdd(x, z, 0.34);
    return one;
  };
  const gbCrowd = (i, count0, spread) => {
    const count = Math.round(count0 * CROWD_K1 * GB_K); // as at density 1, whatever the setting (GR, its own numbers; it claims ground)
    for (let n = 0, placed = 0; n < count * 4 && placed < count; n++) {
      const one = gbOne(i, spread, GR, true); if (!one) continue;
      if (keepOne()) { W.spect.push(one); W.stats.spect++; W.gb = true; }
      placed++;
    }
    const more = Math.round(count0 * CROWD_K1 * CROWD_MUL * GB_K) - count; // denser than 1: more people, from XR
    for (let n = 0, placed = 0; n < more * 4 && placed < more; n++) {
      const one = gbOne(i, spread, XR, false); if (!one) continue;
      W.spect.push(one); W.stats.spect++; W.gb = true; placed++;
    }
  };
  const CROWD_K1 = 2.5; // denser crowds than version 29, at density 1 (the setting thins them out or adds more: CROWD_MUL)
  const crowd = (i, side, dMin, dMax0, count0, spread0) => {
    const wide = (k) => [spread0 * (1 + 0.25 * Math.max(0, k - 1)), dMax0 + Math.min(6, 1.2 * Math.max(0, k - 1))];
    // as at density 1, whatever the setting: these draw the stage's numbers and claim the ground
    let placed = 0; const count = Math.round(count0 * CROWD_K1), [spread, dMax] = wide(CROWD_K1);
    for (let n = 0; n < count * 3 && placed < count; n++) {
      const ii = i + R.range(-spread, spread) / DS, d = R.range(dMin, dMax);
      const [x0, z0] = st.posAt(ii, side, d); if (!spotOK(x0, z0)) continue;
      // no place to stand (the road out of sight down the slope or behind a rise, something solid): closer to the
      // road, else across it, else nobody
      let x = x0, z = z0, ok = standOK(x, z);
      for (let dd = d - 1.5; dd >= half + 2.4 && !ok; dd -= 1.5) { [x, z] = st.posAt(ii, side, dd); ok = spotOK(x, z) && standOK(x, z); }
      if (!ok) { [x, z] = st.posAt(ii, -side, d); ok = spotOK(x, z) && standOK(x, z); }
      addSpect(x, z, ok, x0, z0); placed++;
    }
    // keep scenery out of the crowd area
    const [cx, cz] = st.posAt(i, side, (dMin + dMax) / 2);
    occAdd(cx, cz, Math.max(4, spread * 0.6));
    // denser than 1: more people, a little wider, from XR; they claim nothing the scenery looks at
    const more = Math.round(count0 * CROWD_K1 * CROWD_MUL) - count, [xs, xd] = wide(CROWD_K1 * CROWD_MUL);
    for (let n = 0, put = 0; n < more * 3 && put < more; n++) {
      const ii = i + XR.range(-xs, xs) / DS, d = XR.range(dMin, xd), [x, z] = st.posAt(ii, side, d);
      if (!xFree(x, z, 0.6) || !spotOK(x, z) || !standOK(x, z)) continue;
      xAdd(x, z, 0.7); W.spect.push(spectAt(x, z, XR)); W.stats.spect++; put++;
    }
  };

  /* ---------- gates ---------- */
  const startLine = (i) => { // across the road, as wide as it is there
    const half = i === st.startIdx && st.edge ? st.edge(i) : st.half;
    // line on the road
    const ln = new THREE.Mesh(new THREE.BoxGeometry(2 * half, 0.02, 0.45), new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    ln.position.set(X[i], st.Y[i] + 0.07, Z[i]); ln.rotation.y = H[i]; ln.receiveShadow = true; W.group.add(ln);
  };
  const gate = (i, text) => {
    const half = i === st.startIdx && st.edge ? st.edge(i) : st.half, h = H[i], Lx = Math.cos(h), Lz = -Math.sin(h), y = st.Y[i];
    for (const side of [1, -1]) {
      const px = X[i] + Lx * side * (half + 0.9), pz = Z[i] + Lz * side * (half + 0.9);
      getB(px, pz).add(P.cyl5, mkMat(px, gy(px, pz) - 0.3, pz, 0, 0.14, 5.0, 0.14), col('#3b3936'));
      addCircle(px, pz, 0.3, 'pole'); occAdd(px, pz, 2);
    }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#efe9dc'; cx.fillRect(0, 0, 1024, 96);
    cx.fillStyle = col(B.car.body).getStyle(); cx.fillRect(0, 0, 1024, 8); cx.fillRect(0, 88, 1024, 8);
    cx.fillStyle = '#2a2824'; cx.font = '300 54px Jost, Futura, "Helvetica Neue", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const spaced = text.split('').join(String.fromCharCode(8202) + ' ');
    cx.fillText(spaced, 512, 50);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    const side = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.9 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(2 * half + 1.8, 0.95, 0.08), [side, side, side, side, mat, mat]);
    m.position.set(X[i], y + 4.3, Z[i]); m.rotation.y = h; m.castShadow = true;
    W.group.add(m);
    // Some surveyed roads paint their own timing lines to follow the crossfall.
    if (st.P && st.P.at && st.P.at.paintedGates) return;
    startLine(i);
  };
  if (st.P && st.P.ownGates) { startLine(st.startIdx); startLine(st.finishIdx); } // (its landmark builds its own)
  else if (st.loop) gate(st.startIdx, 'START · FINISH');
  else { gate(st.startIdx, 'START'); gate(st.finishIdx, 'FINISH'); }
  { const SC = (st.P && st.P.startCrowd) || [1, -1]; // the start's two crowds; a map can keep one side (zurich2: the street is on its left)
    if (SC.includes(1)) crowd(st.startIdx + 4, 1, half + 4, half + 9, 6, 10);
    if (SC.includes(-1)) crowd(st.startIdx + 4, -1, half + 4, half + 9, 5, 10); }
  crowd(st.finishIdx + 6, 1, half + 4, half + 9, 7, 12);
  crowd(st.finishIdx + 6, -1, half + 4, half + 9, 6, 12);

  /* ---------- corner & jump features ---------- */
  for (const n of st.notes) {
    if (n.kind === 'corner') {
      const inside = n.dir === 'L' ? 1 : -1;
      if ((n.sev <= 4 || n.hairpin) && R.chance(0.5) && !st.P.landmarks) {
        // inside apex marker: rock (solid, "don't cut") or hay bales (knockable)
        if (R.chance(0.55)) {
          const [x, z] = st.posAt(n.apex, inside, half + 1.9);
          if (roadOK(x, z, 0.9)) { addRock(x, z, R.range(1.0, 1.35), true); n.mods.push("don't cut"); W.dontCut.add(n); }
        } else {
          for (let k = -2; k <= 2; k++) { const [x, z] = st.posAt(n.apex + k * 1.6, inside, half + 1.4); if (roadOK(x, z, 0.7)) addKnock('hay', x, z, H[clamp(n.apex, 0, N - 1)]); }
        }
      }
      if (n.hairpin && !st.P.landmarks) for (let k = -3; k <= 3; k += 2) { const [x, z] = st.posAt(n.apex + k * 2, inside, half + 0.5); if (roadOK(x, z, 0.4)) addKnock('cone', x, z, 0); }
      if ((n.sev <= 3 || n.hairpin) && R.chance(0.55)) gbCand.push({ kind: 'corner', i: n.apex, count: R.int(60, 76), spread: 22, big: n.hairpin ? 0.3 : 0 });
      if ((n.sev <= 3 || n.hairpin) && R.chance(0.65)) crowd(n.apex, -inside, half + 7, half + 12, R.int(5, 9), 14);
      else if (n.sev <= 4 && R.chance(0.25)) crowd(n.apex, inside, half + 6, half + 10, R.int(3, 6), 10);
    } else if (n.kind === 'jump' && n.canyon) {
      const g = st.gaps.find(g => g.a === n.i0);
      for (const side of [1, -1]) { crowd(n.i0 - 6, side, half + 5, half + 10, R.int(5, 8), 14); crowd(g.b + 8, side, half + 5, half + 10, R.int(4, 7), 14); }
    } else if (n.kind === 'jump') {
      const il = n.i0 + 10; gbCand.push({ kind: 'jump', i: n.i0 - 18, count: R.int(44, 54), spread: 14, big: (st.feats.find(f => f.i0 === n.i0) || {}).js > 1 ? 1 : 0 }); // on the run-up, the kicker right behind them
      crowd(il, 1, half + 5.5, half + 10, R.int(5, 8), 16);
      crowd(il, -1, half + 5.5, half + 10, R.int(4, 7), 16);
      for (const side of [1, -1]) for (let k = -2; k <= 1; k++) { const [x, z] = st.posAt(n.i0 + k * 1.2, side, half + 1.6); addKnock('hay', x, z, H[n.i0]); }
    } else if (n.kind === 'crest' && !n.drawn && R.chance(0.6)) gbCand.push({ kind: 'crest', i: n.i0, count: R.int(52, 64), spread: 18 }); // over the brow, where you can't see them
    else if (n.kind === 'crest' && !n.drawn && R.chance(0.35)) crowd(n.i0, R.chance(.5) ? 1 : -1, half + 5, half + 9, R.int(3, 5), 10);
  }
  rampSides(st, terrainAt, addBox, half);

  gbPick(); // the Group B crowds: the best few of the spots above

  /* ---------- villages ---------- */
  const inVillage = (i) => st.villages.some(v => i >= v.a && i <= v.b);
  for (const v of st.villages) {
    for (const side of [1, -1]) {
      for (let i = v.a; i < v.b;) {
        const d = half + R.range(8.5, 13);
        const [x, z] = st.posAt(i, side, d);
        const yaw = H[i] + (R.chance(0.5) ? 0 : Math.PI / 2);
        if (roadOK(x, z, 7) && occFree(x, z, 4.5)) addHouse(x, z, yaw);
        // garden wall / fence segment towards next house
        if (R.chance(0.5)) {
          const [ax, az] = st.posAt(i + 2, side, half + 3.2), [bx, bz] = st.posAt(i + 5, side, half + 3.2);
          if (roadOK(ax, az, 2.6) && roadOK(bx, bz, 2.6)) addWall(ax, az, bx, bz);
        }
        if (R.chance(0.4)) { const [tx, tz] = st.posAt(i + 3, side, half + R.range(6, 9)); if (roadOK(tx, tz, 3) && occFree(tx, tz, 1.4)) addTree(tx, tz, R.range(0.8, 1.1)); }
        i += Math.round(R.range(13, 18) / DS);
      }
      if (side === 1) for (let i = v.a - 10; i < v.b + 10; i += 16) { const [x, z] = st.posAt(i, side, half + 3.6); if (roadOK(x, z, 3.2) && occFree(x, z, 0.4)) addPole(x, z, H[i]); }
    }
    crowd(Math.floor((v.a + v.b) / 2), 1, half + 3.5, half + 6, R.int(4, 7), 20);
    crowd(Math.floor((v.a + v.b) / 2), -1, half + 3.5, half + 6, R.int(3, 6), 20);
  }

  /* ---------- zones ---------- */
  for (const side of (st.P && (st.P.city || st.P.landmarks) ? [] : [1, -1])) {
    for (const zn of st.zones[side]) {
      const a = Math.max(zn.a, 4), b = Math.min(zn.b, N - 2);
      if (b <= a) continue;
      const type = zn.type;
      const inV = (i) => inVillage(i);
      const tryTree = (i, d, s, kind) => { const [x, z] = st.posAt(i, side, d); if (roadOK(x, z, 3.2) && occFree(x, z, 1.0 * s)) { addTree(x, z, s, kind); return true; } return false; };
      if (type === 'forest') {
        for (let i = a; i < b; i += 2) {
          if (inV(i)) continue;
          const edge = half + 5.5 + 3.5 * (vnoise(i * 0.05, side * 3.3, sd) * 0.5 + 0.5);
          for (let d = edge; d < 58; d += R.range(3.6, 5.6)) {
            const prob = d < edge + 5 ? 0.5 : 0.82;
            if (!R.chance(prob)) continue;
            const s = d < edge + 4 ? R.range(0.75, 1.05) : R.range(0.95, 1.55);
            tryTree(i + R.range(-1, 1), d + R.range(-1, 1), s);
          }
          if (R.chance(0.08)) { const [x, z] = st.posAt(i, side, edge - R.range(1, 3)); if (roadOK(x, z, 1.8) && occFree(x, z, 0.8)) addBush(x, z, R.range(.7, 1.2)); }
        }
      } else if (type === 'olive' || type === 'orchard') {
        const kind = type === 'olive' ? 'olive' : 'decid';
        const start = half + R.range(8, 11);
        for (let i = a + 2; i < b - 2; i += 4) {
          if (inV(i)) continue;
          for (let d = start; d < 52; d += 7) if (R.chance(0.85)) tryTree(i + R.range(-.75, .75), d + R.range(-1.5, 1.5), R.range(0.8, 1.05), kind);
        }
        if (zn.wall && b - a > 12) {
          for (let i = a + 2; i < b - 4; i += 3) {
            const [ax, az] = st.posAt(i, side, half + 5.5), [bx, bz] = st.posAt(i + 3, side, half + 5.5);
            if (roadOK(ax, az, 4.5) && roadOK(bx, bz, 4.5) && !inV(i)) addWall(ax, az, bx, bz);
          }
        }
        for (let n = 0; n < (b - a) / 3; n++) { const [x, z] = st.posAt(R.range(a, b), side, R.range(half + 3, 50)); if (roadOK(x, z, 2) && occFree(x, z, .5)) addTuft(x, z); }
      } else if (type === 'field' || type === 'clearing') {
        if (zn.fence && type === 'field') {
          for (let i = a + 1; i < b - 1; i += 1.5) {
            if (inV(Math.floor(i)) || R.chance(0.06)) continue;
            const ii = Math.floor(i);
            const [x, z] = st.posAt(i, side, half + 4.6);
            const [x2, z2] = st.posAt(i + 1.5, side, half + 4.6);
            const yaw = Math.atan2(-(z2 - z), x2 - x);
            if (roadOK(x, z, 3.9) && occFree(x, z, 0.5)) addKnock('fence', (x + x2) / 2, (z + z2) / 2, yaw);
            if (ii > b) break;
          }
        }
        // hay clusters / log piles
        const clusters = R.int(1, 3);
        for (let c = 0; c < clusters; c++) {
          const ci = R.range(a, b), cd = R.range(half + 10, 40);
          if (type === 'clearing') { const [x, z] = st.posAt(ci, side, cd); if (roadOK(x, z, 5) && occFree(x, z, 2)) addLogPile(x, z, H[Math.floor(ci)] + R.range(-.3, .3)); continue; }
          for (let k = 0; k < R.int(3, 7); k++) { const [x, z] = st.posAt(ci + R.range(-3, 3), side, cd + R.range(-4, 4)); if (roadOK(x, z, 4) && occFree(x, z, 0.8)) addKnock('hay', x, z, R.f() * TAU); }
        }
        if (zn.wall && type === 'field') {
          const wd = R.range(20, 28);
          for (let i = a + 3; i < b - 6; i += 3) {
            const [ax, az] = st.posAt(i, side, wd), [bx, bz] = st.posAt(i + 3, side, wd);
            if (roadOK(ax, az, 8) && roadOK(bx, bz, 8)) addWall(ax, az, bx, bz);
          }
        }
        for (let n = 0; n < R.int(2, 5); n++) tryTree(R.range(a, b), R.range(half + 10, 55), R.range(0.9, 1.4));
        if (type === 'clearing') for (let n = 0; n < (b - a) / 8; n++) { const [x, z] = st.posAt(R.range(a, b), side, R.range(half + 6, 45)); if (roadOK(x, z, 2) && occFree(x, z, 1)) addRock(x, z, R.range(0.4, 1.2)); }
        for (let n = 0; n < (b - a) / 2; n++) { const [x, z] = st.posAt(R.range(a, b), side, R.range(half + 3, 55)); if (roadOK(x, z, 2) && occFree(x, z, .5)) addTuft(x, z); }
        // forest backdrop far away
        for (let i = a; i < b; i += 3) for (let d = R.range(44, 52); d < 62; d += 5) if (R.chance(0.6)) tryTree(i, d, R.range(1, 1.5));
      } else if (type === 'rocky' || type === 'scrub') {
        const rocky = type === 'rocky';
        for (let i = a; i < b; i += Math.round(R.range(rocky ? 8 : 14, rocky ? 14 : 22))) {
          if (inV(i)) continue;
          const cd = R.range(half + (rocky ? 4 : 6), 38);
          const n = R.int(rocky ? 2 : 1, rocky ? 6 : 3);
          for (let k = 0; k < n; k++) {
            const [x, z] = st.posAt(i + R.range(-2, 2), side, cd + R.range(-3, 3));
            const s = R.chance(0.2) && rocky ? R.range(1.6, 2.6) : R.range(0.5, 1.3);
            if (roadOK(x, z, 1.4 + s) && occFree(x, z, s)) addRock(x, z, s);
          }
          for (let k = 0; k < R.int(1, 4); k++) { const [x, z] = st.posAt(i + R.range(-4, 4), side, R.range(half + 4, 40)); if (roadOK(x, z, 2) && occFree(x, z, 0.9)) addBush(x, z, R.range(.6, 1.3)); }
        }
        for (let n = 0; n < (b - a) / (rocky ? 12 : 6); n++) tryTree(R.range(a, b), R.range(half + 8, 55), R.range(0.8, 1.3));
        for (let n = 0; n < (b - a) / 3; n++) { const [x, z] = st.posAt(R.range(a, b), side, R.range(half + 3, 55)); if (roadOK(x, z, 2) && occFree(x, z, .5)) addTuft(x, z); }
      } else if (type === 'cypress') {
        for (let i = a + 2; i < b - 2; i += 4) { if (inV(i)) continue; tryTree(i, half + 5.2, R.range(0.9, 1.1), 'cypress'); }
        for (let n = 0; n < (b - a) / 3; n++) { const [x, z] = st.posAt(R.range(a, b), side, R.range(half + 8, 55)); if (roadOK(x, z, 2) && occFree(x, z, .5)) addTuft(x, z); }
        for (let n = 0; n < (b - a) / 10; n++) tryTree(R.range(a, b), R.range(half + 12, 55), R.range(0.9, 1.2), 'olive');
      }
      if (zn.poles && type !== 'forest' && side === -1) {
        for (let i = a + 4; i < b - 4; i += 16) { const [x, z] = st.posAt(i, side, half + 3.8); if (roadOK(x, z, 3.4) && occFree(x, z, 0.4)) addPole(x, z, H[i]); }
      }
    }
  }

  /* ---------- ground cover: patchy small things so open ground reads as land ---------- */
  for (const side of (st.P && (st.P.city || st.P.landmarks) ? [] : [1, -1])) {
    for (let n = 0; n < N * 2.6; n++) {
      const i = R.range(4, N - 4), d = half + R.range(2.5, 58);
      const [x, z] = st.posAt(i, side, d);
      if (fbm(x / 38, z / 38, sd + 21, 2) < -0.05) continue;
      if (!roadOK(x, z, 2) || !occFree(x, z, 0.5)) continue;
      const r = R.f();
      if (r < 0.6) addTuft(x, z);
      else if (r < 0.88) addBush(x, z, R.range(0.45, 0.95));
      else if (snowy) addPine(x, z, R.range(0.32, 0.5));
      else addRock(x, z, R.range(0.25, 0.5), false);
    }
  }

  /* ---------- stage features ---------- */
  const PP = st.P || {};
  // cliff guardrails where the ground drops away, with gaps you can go through
  if (PP.cliff) {
    const rail = col('#9aa0a3'), post = col('#5f6366');
    for (const side of [1, -1]) {
      let run = [];
      const flush = () => {
        if (run.length > 2) for (let k = 0; k < run.length - 1; k++) {
          if (run[k].gap) continue;
          const [ax, az] = st.posAt(run[k].i, side, half + 1.15), [bx, bz] = st.posAt(run[k + 1].i, side, half + 1.15);
          const ya = gy(ax, az), yb = gy(bx, bz), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
          getB(ax, az).add(P.box, mkMat(ax, Math.min(ya, st.Y[run[k].i]) - 0.4, az, yaw, 0.24, 1.2 + Math.max(0, st.Y[run[k].i] - ya), 0.24), post);
          getB(ax, az).add(P.boxC, mkMat((ax + bx) / 2, (st.Y[run[k].i] + st.Y[run[k + 1].i]) / 2 + 0.58, (az + bz) / 2, yaw, L * 1.02, 0.42, 0.22), rail);
          addBox((ax + bx) / 2, (az + bz) / 2, L / 2, 0.2, yaw, 'rail');
        }
        run = [];
      };
      let gapLeft = 0;
      for (let i = 12; i < N - 6; i += 2) {
        const [x, z] = st.posAt(i, side, half + 8), drop = st.Y[i] - gy(x, z);
        if (st.tunnel && i > st.tunnel.a - 4 && i < st.tunnel.b + 4) { flush(); continue; } // the gallery has its own walls
        if (drop > 3.5) {
          if (gapLeft <= 0 && R.chance(0.06)) gapLeft = R.int(3, 6);
          run.push({ i, gap: gapLeft-- > 0 });
        } else flush();
      }
      flush();
    }
  }
  // river water. A ford (a generated stage's river) is a muddy stream with its banks, in the bog's look (fordLook); a
  // canyon's river is a meandering, faceted strip of clear water deep in its cut
  W.rivers = [];
  if (st.rivers.length) {
    const wm = new THREE.MeshPhongMaterial({ color: B.key === 'taiga' ? '#6f8f9c' : '#5d7f86', specular: '#d8ecff', shininess: 55, flatShading: true, transparent: true, opacity: 0.84, side: THREE.DoubleSide });
    W.waterMat = wm;
    for (const rv of st.rivers) {
      // sample the centreline and its normal
      const pts = [];
      for (let t = Math.ceil(rv.tlo); t <= rv.thi; t += 3) {
        if (Math.abs(t) < 1) continue;
        const o = st.riverOff(rv, t), o2 = st.riverOff(rv, t + 0.5), dodt = (o2 - o) / 0.5;
        let nx = rv.ax - rv.lx * dodt, nz = rv.az - rv.lz * dodt; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        // the water narrows over its last metres so a river that ends does so in a point, not a cut-off edge
        const end = Math.min(1, (t - rv.tlo) / 8, (rv.thi - t) / 8);
        pts.push({ x: rv.x + rv.lx * t + rv.ax * o, z: rv.z + rv.lz * t + rv.az * o, nx, nz, t, y: st.riverY(rv, t), wf: Math.max(0.15, end) });
      }
      if (rv.dry) continue; // a dry trench (a drawn map's pipeline cut): no water, no reeds
      if (rv.canyon) {
        const pos = [], idx = [], cols = 4, halfW = rv.w / 2 - 2;
        for (const p of pts) for (let c = 0; c < cols; c++) { const u = (c / (cols - 1)) * 2 - 1, hw = halfW * p.wf; pos.push(p.x + p.nx * u * hw, p.y - 0.3, p.z + p.nz * u * hw); }
        for (let r = 0; r < pts.length - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1; idx.push(a, d, b, b, d, e); }
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); wg.computeVertexNormals(); W.group.add(new THREE.Mesh(wg, wm));
        const base = wg.attributes.position.array.slice(), amp = new Float32Array(base.length / 3);
        for (let k = 0; k < amp.length; k++) amp[k] = smoothstep(half + 1.5, half + 7, Math.abs((base[k * 3] - rv.x) * rv.lx + (base[k * 3 + 2] - rv.z) * rv.lz));
        W.rivers.push({ g: wg, base, amp });
      }
      // reeds and stones on the banks
      for (let k = 0; k < 34; k++) { const p = pts[R.int(0, pts.length - 1)], sd = R.chance(0.5) ? 1 : -1, d = rv.w / 2 + R.range(0.4, 3);
        const x = p.x + p.nx * d * sd, z = p.z + p.nz * d * sd; if (st.roadDist(x, z) < half + 2.5) continue;
        if (R.chance(0.7)) addTuft(x, z); else addRock(x, z, R.range(0.25, 0.55), false); }
    }
    fordLook({ st, B, W, half, gy }); // every ford's water and banks, two meshes (on its own random numbers)
  }
  // gentle moving ripples on the water
  W.waterUpdate = (t) => {
    for (const r of W.rivers) {
      const a = r.g.attributes.position.array, b = r.base;
      for (let k = 0; k < a.length; k += 3) a[k + 1] = b[k + 1] + Math.sin(b[k] * 0.55 + t * 1.9) * Math.sin(b[k + 2] * 0.47 - t * 1.3) * 0.06 * r.amp[k / 3];
      r.g.attributes.position.needsUpdate = true;
    }
  };
  // logs across the track
  for (const L of st.logs) {
    // the cylinder grows from one end, so start it half a length to the right to span the whole track
    const i = L.i, h = H[i], len = half * 2 + 2.2, wood = col(B.trunk || '#6b5a48'), [sx, sz] = st.posAt(i, -1, len / 2);
    getB(X[i], Z[i]).add(P.cyl8, mkMat(sx, st.Y[i] + 0.06 + L.r * 0.3, sz, h + Math.PI / 2, L.r * 1.25, len, L.r * 1.25, Math.PI / 2), wood, 0.08, R.f);
  }
  // rain puddles: a sky reflection that is brightest in the middle, a darker wet ring around it, and rain rings on top
  st.puddles = [];
  if (weather === 'rain') {
    const pos = [], cols = [], hpos = [];
    for (let i = 14; i < N - 14; i += R.int(5, 11)) {
      if (!R.chance(0.6) || st.rivers.some(rv => Math.abs(rv.i - i) < 18)) continue;
      const lat = R.range(-half + 1.0, half - 1.0), rad = R.range(0.8, 2.1), h = H[i], Lx = Math.cos(h), Lz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
      const cx = X[i] + Lx * lat, cz = Z[i] + Lz * lat, n = 12, ring = [];
      for (let k = 0; k < n; k++) { const a = k / n * TAU, rr = rad * R.range(0.72, 1.12); ring.push([Math.cos(a) * rr * 0.8, Math.sin(a) * rr * 1.45]); }
      const yAt = (la) => st.Y[i] + 0.03 + 0.02 * (1 - Math.min(1, Math.abs(la) / half));
      const W3 = (q, dy) => [cx + Lx * q[0] + fx * q[1], yAt(lat + q[0]) + dy, cz + Lz * q[0] + fz * q[1]];
      for (let k = 0; k < n; k++) {
        const A = ring[k], Bq = ring[(k + 1) % n];
        // surface: centre bright (reflected sky), rim darker
        pos.push(...W3([0, 0], 0.024), ...W3(A, 0.02), ...W3(Bq, 0.02)); cols.push(1.0, 1.04, 1.1, 0.5, 0.53, 0.58, 0.5, 0.53, 0.58);
        // wet halo: the rim pushed out by 40%
        const A2 = [A[0] * 1.4, A[1] * 1.3], B2 = [Bq[0] * 1.4, Bq[1] * 1.3];
        hpos.push(...W3(A, 0.012), ...W3(A2, 0.012), ...W3(B2, 0.012), ...W3(A, 0.012), ...W3(B2, 0.012), ...W3(Bq, 0.012));
      }
      st.puddles.push({ x: cx, z: cz, r: rad * 1.1, fx, fz, Lx, Lz, y: yAt(lat) + 0.03 });
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
      const pm = new THREE.MeshPhongMaterial({ color: '#8fa2b0', vertexColors: true, specular: '#ffffff', shininess: 90, transparent: true, opacity: 0.86, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
      W.puddleMat = pm; W.group.add(new THREE.Mesh(g, pm));
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hpos, 3));
      const hm = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      W.group.add(new THREE.Mesh(hg, hm));
      // a pool of ripple rings, spawned in puddles near the camera
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx2 = cv.getContext('2d');
      cx2.strokeStyle = 'rgba(255,255,255,1)'; cx2.lineWidth = 3; cx2.beginPath(); cx2.arc(32, 32, 27, 0, TAU); cx2.stroke();
      const tex = new THREE.CanvasTexture(cv), rm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, color: '#dfe9f0' });
      const rg = new THREE.PlaneGeometry(1, 1); rg.rotateX(-Math.PI / 2);
      W.ripples = []; for (let k = 0; k < 40; k++) { const m = new THREE.Mesh(rg, rm.clone()); m.visible = false; W.group.add(m); W.ripples.push({ m, t: 9 }); }
      W.rippleTex = tex;
    }
    st.puddleHash = new Hash2(8); for (const pd of st.puddles) st.puddleHash.insert(pd.x, pd.z, pd.r, pd);
  }
  W.rippleUpdate = (dt, cx, cz) => {
    if (!W.ripples) return;
    const near = st.puddleHash.query(cx, cz, 55, []);
    for (const r of W.ripples) {
      r.t += dt;
      if (r.t > 0.75) {
        if (!near.length || Math.random() > 0.55) { r.m.visible = false; continue; }
        const pd = near[Math.floor(Math.random() * near.length)], a = Math.random() * TAU, d = Math.sqrt(Math.random()) * pd.r * 0.7;
        r.m.position.set(pd.x + Math.cos(a) * d, pd.y, pd.z + Math.sin(a) * d * 1.4); r.t = 0; r.m.visible = true;
      }
      const u = r.t / 0.75; r.m.scale.setScalar(0.15 + u * 0.85); r.m.material.opacity = 0.7 * (1 - u) * (1 - u);
    }
  };
  // city: street lamps and shipping containers on the corners
  for (const ct of cuts) W.group.add(cutMesh(st, ct));
  if (PP.city) {
    const metal = col('#4a4c4f'), lamp = col('#fff1cf'), cc = ['#a8493c', '#3e6676', '#c08a3e', '#5d6670', '#4e6a45'];
    for (let i = 10, sd2 = 1; i < N - 10; i += 12, sd2 = -sd2) {
      const [x, z] = st.posAt(i, sd2, half + 1.6); if (!roadOK(x, z, 1.2) || !occFree(x, z, 0.4)) continue;
      if (cuts.some(ct => Math.hypot(x - ct.x, z - ct.z) < ct.r && ct.inside(x, z))) { occAdd(x, z, 0.6); continue; } // no lamp in the way of a cut
      const y = gy(x, z); getB(x, z).add(P.cyl5, mkMat(x, y - 0.2, z, 0, 0.09, 5.4, 0.09), metal);
      getB(x, z, true).add(P.box, mkMat(x, y + 5.0, z, H[i], 0.5, 0.18, 0.3), lamp); addCircle(x, z, 0.2, 'pole'); occAdd(x, z, 0.6);
    }
    for (const n of st.notes) if (n.kind === 'corner') {
      const out = n.dir === 'L' ? -1 : 1;
      for (let k = 0; k < 2; k++) { const [x, z] = st.posAt(n.apex + (k - 0.5) * 4, out, half + 3.4); if (!roadOK(x, z, 2.2) || !occFree(x, z, 2.2)) continue;
        const yaw = H[n.apex] + Math.PI / 2 + R.range(-.1, .1), y = gy(x, z); getB(x, z).add(P.box, mkMat(x, y - 0.1, z, yaw, 2.4, 2.6, 6), col(R.pick(cc)), 0.05, R.f);
        addBox(x, z, 1.2, 3, yaw, 'container'); occAdd(x, z, 3.2); }
    }
  }
  // extra crowds for spectator stages
  if (PP.crowd) for (let i = st.startIdx + 30; i < st.finishIdx - 10; i += Math.round(55 / PP.crowd)) crowd(i, R.chance(0.5) ? 1 : -1, half + 4.5, half + 9, R.int(4, 8), 14);

  // drawn maps: their own buildings and track furniture (c2_landmarks.js)
  // quiet(fn): fn's drawing goes nowhere and its colliders aren't added; the random numbers it draws and the ground it claims
  // stay as they were (the Zürich city map's measured stretch, zh2Survey: OpenStreetMap's trees and walls there give way to
  // the survey's, and everything placed after them stays where it was)
  const quiet = (fn) => { const s0 = sink, ins = W.colliders.insert; sink = new Batch(); W.colliders.insert = () => {}; try { fn(); } finally { sink = s0; W.colliders.insert = ins; } };
  const lmCtx = { W, st, R, B, N, X, Z, H, half, getB, addBox, addCircle, occAdd, occFree, roadOK, gy, crowd, addTree, addKnock, quiet };
  if (PP.landmarks && LANDMARKS[PP.landmarks]) LANDMARKS[PP.landmarks](lmCtx);
  for (const sp of PP.setpieces || []) if (SETPIECES[sp]) SETPIECES[sp](lmCtx); // one signature moment per stage

  // what was built after the crowds (landmarks, set pieces) may stand where someone already stood: they go
  W.spect = W.spect.filter(s => !spectSolid(W, s.x, s.z, s.y, SPECT.r));
  // a drawn map can keep people off stretches of its road (gen.at.noPeople: [[s0, s1], ...] in metres; the Everglades:
  // wherever its alligators are), whoever placed them
  const NP = PP.path && PP.at && PP.at.noPeople;
  if (NP) { W.spect = W.spect.filter(p => { let b = 1e18, bi = 0; for (let k = 0; k < N; k += 2) { const d = (X[k] - p.x) ** 2 + (Z[k] - p.z) ** 2; if (d < b) { b = d; bi = k; } } return !NP.some(([a, c]) => bi * DS >= a && bi * DS <= c); }); W.stats.spect = W.spect.length; }

  /* ---------- emit merged meshes ---------- */
  for (const b of chunks.values()) {
    if (b.empty) continue;
    const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.receiveShadow = true; W.group.add(m);
  }
  for (const b of gchunks.values()) {
    if (b.empty) continue;
    const m = new THREE.Mesh(b.geometry(), MAT.glow); W.group.add(m);
  }
  /* telegraph wires */
  if (poleTops.length > 1) {
    const pts = [];
    for (let k = 0; k < poleTops.length - 1; k++) {
      const A = poleTops[k], Bp = poleTops[k + 1];
      for (let w = 0; w < 2; w++) {
        const a = A[w], b = Bp[w];
        const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L > 45) continue;
        const SEG = 8;
        for (let s = 0; s < SEG; s++) {
          const t0 = s / SEG, t1 = (s + 1) / SEG;
          const sag = (t) => -4 * 0.9 * t * (1 - t);
          pts.push(lerp(a[0], b[0], t0), lerp(a[1], b[1], t0) + sag(t0), lerp(a[2], b[2], t0));
          pts.push(lerp(a[0], b[0], t1), lerp(a[1], b[1], t1) + sag(t1), lerp(a[2], b[2], t1));
        }
      }
    }
    if (pts.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); W.group.add(new THREE.LineSegments(g, MAT.wire)); }
  }

  /* knockable instanced meshes */
  const kindGeo = {};
  {
    const fb = new Batch(), wood = col(B.fence);
    for (const lx of [-1.45, 0, 1.45]) fb.add(P.box, mkMat(lx, -0.1, 0, 0, 0.13, 1.25, 0.13), wood);
    fb.add(P.boxC, mkMat(0, 0.48, 0, 0, 3.0, 0.11, 0.06), wood);
    fb.add(P.boxC, mkMat(0, 0.86, 0, 0, 3.0, 0.11, 0.06), wood);
    if (snowy) fb.add(P.boxC, mkMat(0, 0.93, 0, 0, 3.0, 0.05, 0.1), col(B.snowcap));
    kindGeo.fence = fb.geometry();
    const hb = new Batch(); hb.add(P.hay, mkMat(0, 0, 0), col(B.hay)); kindGeo.hay = hb.geometry();
    const cb = new Batch();
    cb.add(P.box, mkMat(0, 0, 0, 0, 0.42, 0.05, 0.42), col(B.cone));
    cb.add(P.cone7c, mkMat(0, 0.04, 0, 0, 0.21, 0.68, 0.21), col(B.cone));
    cb.add(P.cyl8, mkMat(0, 0.36, 0, 0, 0.12, 0.09, 0.12), col('#f1ede4'));
    kindGeo.cone = cb.geometry();
  }
  W.kinds = {};
  for (const kind of ['fence', 'hay', 'cone', ...Object.keys(W.knockLooks)]) {
    const list = W.knock.filter(k => k.look === kind);
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(kindGeo[kind] || W.knockLooks[kind].geo, MAT.inst, list.length);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    list.forEach((k, i) => { k.idx = i; k.mesh = im; p.set(k.x, k.y, k.z); m.compose(p, k.q, one); im.setMatrixAt(i, m); });
    im.instanceMatrix.needsUpdate = true;
    W.group.add(im); W.kinds[kind] = im;
  }
  /* spectators */
  if (W.spect.length) {
    const bb = new Batch(), hb = new Batch();
    bb.add(P.box, mkMat(0, 0, 0, 0, 0.36, 0.8, 0.24), col('#4a4845'));
    bb.add(P.box, mkMat(0, 0.78, 0, 0, 0.54, 0.64, 0.32), col('#ffffff'));
    bb.add(P.box, mkMat(-0.33, 0.85, 0, 0, 0.12, 0.55, 0.14), col('#ffffff'));
    bb.add(P.box, mkMat(0.33, 0.85, 0, 0, 0.12, 0.55, 0.14), col('#ffffff'));
    hb.add(P.ico, mkMat(0, 1.62, 0, 0, 0.19, 0.2, 0.19), col('#ffffff'));
    const n = W.spect.length;
    const body = new THREE.InstancedMesh(bb.geometry(), MAT.instC, n), head = new THREE.InstancedMesh(hb.geometry(), MAT.instC, n);
    body.castShadow = head.castShadow = true; body.frustumCulled = head.frustumCulled = false;
    W.spect.forEach((s, i) => { body.setColorAt(i, col(s.col)); head.setColorAt(i, col(s.skin)); });
    body.instanceColor.needsUpdate = true; head.instanceColor.needsUpdate = true;
    W.spBody = body; W.spHead = head; W.group.add(body, head);
    // knocked down: stars circling on a thin white ring over the head (KNOCK.cap people at a time; MAT.instC, no new shader)
    // built as batches like the bodies, so they carry the white vertex colours MAT.instC tints per instance
    const cap = Math.min(n, KNOCK.cap), rb = new Batch(), sb = new Batch(), segs = 16, seg = 2 * Math.PI * KNOCK.ringR / segs * 1.15;
    for (let k = 0; k < segs; k++) { const a = k / segs * 2 * Math.PI; rb.add(P.box, mkMat(Math.cos(a) * KNOCK.ringR, 0, Math.sin(a) * KNOCK.ringR, -(a + Math.PI / 2), seg, 0.035, 0.045), col('#ffffff')); }
    sb.add(P.ico, mkMat(0, 0, 0, 0, 0.13, 0.13, 0.13), col('#ffffff'));
    const stars = new THREE.InstancedMesh(sb.geometry(), MAT.instC, cap * KNOCK.stars), ring = new THREE.InstancedMesh(rb.geometry(), MAT.instC, cap);
    for (let k = 0; k < cap * KNOCK.stars; k++) stars.setColorAt(k, col('#ffd84a'));
    for (let k = 0; k < cap; k++) ring.setColorAt(k, col('#ffffff'));
    stars.instanceColor.needsUpdate = ring.instanceColor.needsUpdate = true; stars.count = ring.count = 0; stars.frustumCulled = ring.frustumCulled = false;
    W.spStars = stars; W.spRing = ring; W.group.add(stars, ring); W.knockLog = [];
    W.updateSpectMatrices(true);
  }
  return W;
}

/* ---------- the fords: a stream in a muddy ditch ----------
   A generated stage's river (not a canyon's): light blue water in hard-edged facets, darker by the shore and streaked
   with sky along its flow, shallow and see-through over the road with flecks of foam at its edges, between banks in the
   tutorial bog's look (tutBog in g9x_tutorial): a damp ring, churned mud in lumps, a dark wet line at the water, puddles
   with a glint of sky, clods and splashes. The banks run straight on across the road, lying on its ribbon (its crown and
   shoulders, as buildWorld builds it), so the crossing reads as a ditch the road dips through; the puddles, clods and
   splashes stay off it. Every ford of a stage is one mesh of banks (Lambert with vertex colours, laid over the ground
   and the road like the bog: depthWrite off, polygon offset, drawn after them) and one of water (one Phong with vertex
   colours and alpha, rippled by W.waterUpdate). Look only: the river's heights, width and channel and the road's dip
   are st's, as before, and it draws on its own random numbers, so the scenery's don't move. Edges wobble about the
   river's width (rv.w), which still sets where it is water. */
const FORD = {
  row: 1.6, lift: 0.08, // m between rows along the river; height over the ground (polygon offset does the rest)
  road: 0.8, // m past the road's edge the banks begin
  mud: [0.7, 1.2], damp: [2.2, 2.2], under: 1.3, // outer edge of the mud and of the damp ring past the water (min, + up to); how far the mud runs under it
  water: { a: '#5f97a6', b: '#6ba3b1', shore: '#4d7b80', glint: ['#86b6c1', '#93bfc9'], road: ['#5f98a7', '#6ca3b1', 0.66], foam: ['#a9cbd1', '#b6d3d8', 0.7] }, // its two blues, darker and browner by the shore by band
  bank: { damp: '#7c6241', mud: '#533d2a', lumpA: '#46331f', lumpB: '#69503a', wet: '#35271a', clod: ['#4f3a27', '#6d5239'], splashA: '#5a432e', splashB: '#4a3625',
    pool: ['#35271a', '#655848', '#8d8576'] },
};
function fordLook({ st, B, W, half, gy }) {
  const F = FORD, bp = [], bc = [], wp = [], wc = [], wt = [], C = new THREE.Color(), C2 = new THREE.Color();
  let hs = 0; const rnd = () => hash2(++hs, 53, 1291);
  const damp = col(F.bank.damp).clone().lerp(col(B.ground[0]), 0.22); // col() hands out shared colours: never change one
  // a triangle of world points, wound to face up; its colour between two by k, alpha a (water only)
  const tri = (pos, cols, p, q, r, c1, c2, k, a) => {
    if ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) < 0) [q, r] = [r, q];
    C.set(c1); if (c2) C.lerp(C2.set(c2), k);
    for (const w of [p, q, r]) { pos.push(w[0], w[1], w[2]); a == null ? cols.push(C.r, C.g, C.b) : cols.push(C.r, C.g, C.b, a); }
  };
  for (const rv of st.rivers) {
    if (rv.canyon) continue;
    const ph = rnd() * 6.3, ph2 = rnd() * 6.3, seed = 7000 + (rnd() * 1e5 | 0), rd = half + F.road;
    // the river's frame at t: centre and the normal across it (as the river's own sampling in buildWorld)
    const frame = (t) => {
      const o = st.riverOff(rv, t), d = (st.riverOff(rv, t + 0.5) - o) * 2; let nx = rv.ax - rv.lx * d, nz = rv.az - rv.lz * d; const l = Math.hypot(nx, nz);
      return { x: rv.x + rv.lx * t + rv.ax * o, z: rv.z + rv.lz * t + rv.az * o, nx: nx / l, nz: nz / l };
    };
    // rows along the river, a little jittered, with one exactly at each edge of the road, of the banks' start and of the
    // ribbon's shoulder (so the banks lying on it fold where it does)
    const hwR = st.halfW ? st.halfW[rv.i] : half, ts = [rv.tlo], cuts = [-(hwR + 1.7), -rd, -hwR, hwR, rd, hwR + 1.7, rv.thi].filter((c, k, a) => c > rv.tlo + 0.5 && c <= rv.thi && (k === 0 || c > a[k - 1] + 0.2));
    for (const b of cuts) {
      const a = ts[ts.length - 1], n = Math.max(1, Math.round((b - a) / F.row));
      for (let k = 1; k <= n; k++) ts.push(k === n ? b : a + (b - a) * (k + (rnd() - 0.5) * 0.5) / n);
    }
    // each row: its frame, the water's height, how much of its width is left near an end, and per side (0: -, 1: +) the
    // water's edge, the mud's and the damp ring's (ragged: a slow wave and a jitter of their own)
    const rows = ts.map((t, r) => {
      const f = frame(t), wf = Math.max(0.15, Math.min(1, (t - rv.tlo) / 8, (rv.thi - t) / 8)), ww = Math.max(0.4, wf), e = [], m = [], d = [];
      for (const s of [0, 1]) {
        const sg = s ? 1 : -1;
        e.push(rv.w / 2 * wf * (1 + 0.08 * Math.sin(t * 0.41 + ph + s * 2.1) + 0.05 * Math.sin(t * 1.13 + ph2 * sg) + (hash2(r, s, seed) - 0.5) * 0.07));
        m.push(e[s] + (F.mud[0] + F.mud[1] * (0.5 + 0.5 * vnoise(t / 7, s * 5, seed + 1)) + (hash2(r, s, seed + 2) - 0.5) * 0.35) * ww);
        d.push(m[s] + (F.damp[0] * 0.5 + F.damp[1] * (0.5 + 0.5 * vnoise(t / 9, s * 5, seed + 3)) + (hash2(r, s, seed + 4) - 0.5) * 0.7) * ww);
      }
      return { t, f, y: st.riverY(rv, t), wf, e, m, d, road: Math.abs(t) < rd - 0.01 };
    });
    // the surface a bank lies on: the road's ribbon where it reaches (its crown and its shoulder down to the ground, as
    // the ribbon is built in buildWorld), the ground beyond. The ford is on a near-straight stretch (pick in b_stage)
    const X = st.X, Z = st.Z, Y = st.Y, H = st.H, h0 = H[rv.i], fx = Math.sin(h0), fz = Math.cos(h0);
    const surf = (x, z) => {
      const i = clamp(rv.i + ((x - X[rv.i]) * fx + (z - Z[rv.i]) * fz) / DS, 0, st.N - 1.001), k = Math.floor(i), f = i - k;
      const hk = lerp(H[k], H[k + 1], f), cx = lerp(X[k], X[k + 1], f), cz = lerp(Z[k], Z[k + 1], f), d = Math.abs((x - cx) * Math.cos(hk) - (z - cz) * Math.sin(hk));
      const hw = st.halfW ? lerp(st.halfW[k], st.halfW[k + 1], f) : half; if (d >= hw + 1.7) return gy(x, z);
      const top = lerp(Y[k], Y[k + 1], f) + 0.03 + 0.02 * (1 - Math.min(1, d / hw));
      return d <= hw ? top : lerp(top, gy(x, z) + 0.02, (d - hw) / 1.7);
    };
    const P = (row, u, h = 0, y) => { const x = row.f.x + row.f.nx * u, z = row.f.z + row.f.nz * u; return [x, y != null ? y + h : surf(x, z) + F.lift + h, z]; };
    /* ---- the water: seven points across each row, the inner ones jittered; facets by band, streaks of sky along the flow ---- */
    const KS = [-1, -0.72, -0.38, 0, 0.38, 0.72, 1];
    const wv = rows.map((row, r) => KS.map((k, j) => {
      const s = k < 0 ? 0 : 1, inner = j > 0 && j < KS.length - 1, u = k * row.e[s] + (inner ? (hash2(r, j, seed + 5) - 0.5) * 1.1 * row.wf : 0);
      return P(row, u, 0, row.y);
    }));
    for (let r = 0; r < rows.length - 1; r++) for (let b = 0; b < KS.length - 1; b++) {
      const A = wv[r][b], Bq = wv[r][b + 1], D = wv[r + 1][b], E = wv[r + 1][b + 1], tm = (rows[r].t + rows[r + 1].t) / 2, edge = b === 0 || b === KS.length - 2, mid = b === 1 || b === KS.length - 3;
      const road = Math.abs(tm) < rd;
      // each facet its own brown, darker and clearer towards the shore; streaks of sky along the flow; over the road shallow, with flecks of foam where it spills over its edges
      const fc = (k) => {
        if (road) return edge && hash2(r, b * 2 + k, seed + 9) < 0.3 ? [F.water.foam[0], F.water.foam[1], rnd(), F.water.foam[2]] : [F.water.road[0], F.water.road[1], rnd(), F.water.road[2]];
        if (!edge && vnoise(tm / 5 + b * 1.7, b * 3.3 + k * 0.4, seed + 6) > (mid ? 0.64 : 0.55)) return [F.water.glint[0], F.water.glint[1], rnd(), 0.95];
        C2.set(F.water.a).lerp(C.set(F.water.b), rnd()).lerp(C.set(F.water.shore), edge ? 0.45 + rnd() * 0.25 : mid ? rnd() * 0.25 : 0);
        return [C2.clone(), null, 0, edge ? 0.86 : mid ? 0.93 : 0.95];
      };
      tri(wp, wc, A, D, Bq, ...fc(0)); tri(wp, wc, Bq, D, E, ...fc(1));
    }
    /* ---- the banks on both sides, straight on across the road (a ditch the road dips through); layers in the order they are drawn ---- */
    const bank = rows.filter(r => !r.road); // the puddles, clods and splashes stay off the road
    const quads = (us, colour) => { // us(row, s) → the points' offsets across; colour(r, s, band) → [c1, c2, k]
      for (let r = 0; r < rows.length - 1; r++) {
        for (const s of [0, 1]) {
          const sg = s ? 1 : -1, ua = us(rows[r], s, r), ub = us(rows[r + 1], s, r + 1);
          for (let b = 0; b < ua.length - 1; b++) {
            const A = P(rows[r], sg * ua[b][0], ua[b][1]), Bq = P(rows[r], sg * ua[b + 1][0], ua[b + 1][1]), D = P(rows[r + 1], sg * ub[b][0], ub[b][1]), E = P(rows[r + 1], sg * ub[b + 1][0], ub[b + 1][1]);
            let c = colour(r, s, b); tri(bp, bc, A, D, Bq, ...c); c = colour(r, s, b); tri(bp, bc, Bq, D, E, ...c);
          }
        }
      }
    };
    // the damp ring: from under the water's edge to its ragged outer line
    quads((w, s) => [[w.e[s] - 0.4, 0], [(w.m[s] + w.d[s]) / 2, 0], [w.d[s], 0]], () => [damp, damp, 0]);
    hs = 400; // the mud: lumps on a jittered strip, darker and wetter towards the water
    quads((w, s, r) => [[w.e[s] - F.under * w.wf, 0], [w.e[s] + 0.15, 0], [lerp(w.e[s], w.m[s], 0.55), hash2(r, s, seed + 7) * 0.12], [w.m[s], 0]], (r, s, b) => {
      const dry = clamp(fbm(rows[r].t / 4, s * 3 + b, seed + 8, 2) + 0.35 + b * 0.15, 0, 1);
      return b === 0 ? [F.bank.mud, F.bank.lumpA, rnd() * 0.6] : [F.bank.lumpA, F.bank.lumpB, clamp(dry * 0.7 + rnd() * 0.3, 0, 1)];
    });
    // the dark wet line where the water meets the mud
    quads((w, s) => [[w.e[s] - 0.25, 0.01], [w.e[s] + 0.3 + 0.15 * w.wf, 0.01]], () => [F.bank.wet, F.bank.wet, 0]);
    // a blob in (t, u) on one side: its outline wobbles; a fan of facets from its middle
    const blob = (tc, uc, ra, rb, n, wob, c1, c2, h = 0) => {
      const p0 = rnd() * 6.3, p1 = rnd() * 6.3, k = rnd(), rim = [], tf = (t) => frame(t);
      for (let j = 0; j < n; j++) { const a = j / n * TAU, e = 1 + wob * (0.5 * Math.sin(2 * a + p0) + 0.4 * Math.sin(3 * a + p1) + (rnd() - 0.5) * 0.6); rim.push([tc + Math.cos(a) * ra * e, uc + Math.sin(a) * rb * e]); }
      const at = ([t, u], dh = 0) => { const f = tf(t), x = f.x + f.nx * u, z = f.z + f.nz * u; return [x, gy(x, z) + F.lift + dh, z]; }, mid = at([tc, uc], h);
      for (let j = 0; j < n; j++) tri(bp, bc, mid, at(rim[j]), at(rim[(j + 1) % n]), c1, c2, k);
    };
    // puddles in the mud and the damp ring: a dark wet edge, the brown water, a glint of sky
    const span = Math.max(0, (rv.thi - rd) + (-rd - rv.tlo)), nPool = Math.round(span / 14);
    for (let k = 0; k < nPool; k++) {
      const row = bank[Math.floor(rnd() * bank.length)], s = rnd() < 0.5 ? 0 : 1, sg = s ? 1 : -1; if (!row || row.wf < 0.6) continue;
      const a = 0.6 + rnd() * 0.9, b = 0.35 + rnd() * 0.4, uc = sg * lerp(row.m[s] - 0.2, row.d[s] - b - 0.3, rnd()); if (Math.abs(row.t) - a < rd) continue;
      blob(row.t, uc, a + 0.22, b + 0.22, 13, 0.24, F.bank.pool[0], F.bank.pool[0]); blob(row.t, uc, a, b, 13, 0.24, F.bank.pool[1], F.bank.pool[1], 0.01);
      blob(row.t - a * 0.15, uc + sg * b * 0.2, a * 0.5, b * 0.22, 7, 0.3, F.bank.pool[2], F.bank.pool[2], 0.02);
    }
    // clods on the mud and along its edge, splashes of it out on the damp ground
    for (let k = 0; k < span * 1.1; k++) {
      const row = bank[Math.floor(rnd() * bank.length)], s = rnd() < 0.5 ? 0 : 1, sg = s ? 1 : -1; if (!row) continue;
      const out = rnd() < 0.55, u = sg * (out ? row.m[s] + (rnd() - 0.4) * 0.6 : lerp(row.e[s] + 0.4, row.m[s], rnd())), r = 0.1 + rnd() * 0.2;
      if (Math.abs(row.t) - r < rd) continue;
      const t0 = rnd() * 6, q = []; for (let j = 0; j < 5; j++) { const a = t0 + j * 1.257, e = r * (0.8 + rnd() * 0.4); q.push([row.t + Math.cos(a) * e, u + Math.sin(a) * e]); }
      const f = frame(row.t), x = f.x + f.nx * u, z = f.z + f.nz * u, top = [x, gy(x, z) + F.lift + r * (0.6 + rnd() * 0.4), z], kk = rnd() * 0.5;
      for (let j = 0; j < 5; j++) { const A = q[j], Bq = q[(j + 1) % 5], fa = frame(A[0]), fb = frame(Bq[0]); const pa = [fa.x + fa.nx * A[1], 0, fa.z + fa.nz * A[1]], pb = [fb.x + fb.nx * Bq[1], 0, fb.z + fb.nz * Bq[1]]; pa[1] = gy(pa[0], pa[2]) + F.lift; pb[1] = gy(pb[0], pb[2]) + F.lift; tri(bp, bc, pa, pb, top, F.bank.clod[0], F.bank.clod[1], kk); }
    }
    for (let k = 0; k < span * 0.5; k++) {
      const row = bank[Math.floor(rnd() * bank.length)], s = rnd() < 0.5 ? 0 : 1, sg = s ? 1 : -1; if (!row) continue;
      const r = 0.15 + rnd() * 0.35, u = sg * lerp(row.m[s] + 0.3, row.d[s] + 0.6, rnd()); if (Math.abs(row.t) - r * 1.3 < rd) continue;
      blob(row.t, u, r * 1.3, r, 7, 0.3, F.bank.splashA, F.bank.splashB);
    }
    // ripples: none over the road (a flat surface meets it in one clean line), fading in beside it
    for (let k = wt.length; k < wp.length / 3; k++) wt.push(smoothstep(half + 1.5, half + 7, Math.abs((wp[k * 3] - rv.x) * rv.lx + (wp[k * 3 + 2] - rv.z) * rv.lz)));
  }
  if (!wp.length) return;
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); bg.computeVertexNormals();
  const banks = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  banks.renderOrder = 1; banks.receiveShadow = true; W.group.add(banks); // after the ground it lies on
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 4)); wg.computeVertexNormals();
  W.fordMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#8fb4bf', shininess: 45, flatShading: true, transparent: true, side: THREE.DoubleSide });
  W.group.add(new THREE.Mesh(wg, W.fordMat));
  W.rivers.push({ g: wg, base: wg.attributes.position.array.slice(), amp: Float32Array.from(wt) });
}

/* per-frame updates shared by world */
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sv = new THREE.Vector3(), _ss = new THREE.Vector3(1.15, 1.15, 1.15), _se = new THREE.Euler(), _stw = new THREE.Quaternion(), _sY = new THREE.Vector3(0, 1, 0); // _stw: a knocked-down body's twist about its own length
// Group B crowds: every car on the road (yours or the replay's pose, rivals, other players), in road coordinates: how far
// along it is (s), its line (lat) and how fast it is coming (along) and drifting across (lv). Velocity comes from the car
// when it has one, else from how far it moved since the last frame.
// only in the campaign: never in the Multiplayer or Daily tab or an online race (setTab rebuilds the stage when this changes)
/* ---------- the sides of a jump's ramp are solid ----------
   A kicker raises the road (launch() in b_stage) but not the ground beside it, so the road's 1.7 m shoulder becomes a
   steep slope, and the height model only looks under the car's centre: a car beside the ramp sat with its inner half
   inside it. Each side of every ramp gets RAMP.strips thin colliders across that slope, each solid only below the slope's
   height at its outer edge: a car on the ramp passes over all of them, a car sliding off its edge or standing beside it
   is pushed out by the ones above it. Only at jumps and canyon run-ups: an ordinary embankment stays drivable. */
const RAMP = { strips: 4, minRise: 0.7, clear: 0.25, run: 20, after: 11 };
/* ---------- the inside of every hairpin: a copse you can't cut straight across ----------
   Inside each hairpin (a corner note with n.hairpin), and on along both legs while the other leg is within
   HP_COPSE.legW metres and a cut across to it would pay, a ragged copse starts HP_COPSE.gap m beyond the road's edge
   (about a car length and a bit; where the legs are too close for that, halfway across the strip between them): the biome's own trees with boulders between them, a second staggered row behind,
   bushes and tufts in among them. Clipping the apex and running a car length over the inside verge are fine; only a
   blatant cut straight across meets the trees. In two steps: hairpinCopses plans the spots on its own random numbers
   (HR) and claims their ground as soon as the set pieces have claimed theirs, so the rest of the scenery keeps clear;
   once the tree builders exist, buildWorld plants them with those same random numbers (plantCopses), so a stage
   without a hairpin builds exactly as before. Skips reserved ground, rivers, shortcuts, water, gaps and any road.
   Not on a circuit, whose run-off belongs to the track. */
const HP_COPSE = { gap: 5, minGap: 1.5, legW: 40, legS: 16, legMax: 14, ends: 10, step: [1.7, 2.4], row2: [1.6, 2.8], deep: 6 };
function hairpinCopses({ st, B, N, X, Z, half, occAdd, occFree, roadOK, gy }) {
  const spots = []; spots.R = null;
  if (st.loop || (st.P && st.P.copses === false) || !st.notes.some(n => n.kind === 'corner' && n.hairpin)) return spots; // a stage can opt out (gen.copses: false, the Zürich city map)
  const HR = spots.R = rngTools(mulberry32((st.seed * 53 + 11) >>> 0)), C = HP_COPSE;
  const treeShare = B.key === 'desert' ? 0.3 : B.key === 'industrial' ? 0.5 : 0.68;
  const edgeAt = (u) => st.edge ? st.edge(clamp(Math.round(u), 0, N - 1)) : half;
  const inGap = (u) => (st.gaps || []).some(g => u > g.a - 3 && u < g.b + 3) || (st.flyIdx >= 0 && Math.abs(u - st.flyIdx) < 3);
  // a cut from road sample u straight across to the other leg would pay: some sample in [from, to] is within legW
  // metres and the road to it is more than legS metres longer than the straight line
  const pays = (u, from, to) => { for (let j = Math.max(2, from); j <= Math.min(N - 3, to); j++) { const d = Math.hypot(X[j] - X[u], Z[j] - Z[u]); if (d < C.legW && Math.abs(j - u) * DS - d > C.legS) return true; } return false; };
  const fits = (x, z, back) => roadOK(x, z, back) && occFree(x, z, 0.6) && !underWater(st.water, gy(x, z), -0.15, x, z);
  const solid = () => HR.chance(treeShare) ? { kind: 'tree', s: HR.range(0.8, 1.2) } : { kind: 'rock', s: HR.range(0.75, 1.15) };
  for (const n of st.notes) {
    if (n.kind !== 'corner' || !n.hairpin) continue;
    const side = n.dir === 'L' ? 1 : -1, ap = n.apex;
    let u0 = n.i0 - C.ends, u1 = n.i1 + C.ends; // a little way past the bend's ends whatever the legs do
    while (u0 > Math.max(3, n.i0 - C.legMax) && pays(u0 - 1, ap, n.i1 + C.legMax + 20)) u0--;
    while (u1 < Math.min(N - 4, n.i1 + C.legMax) && pays(u1 + 1, n.i0 - C.legMax - 20, ap)) u1++;
    // the front row: a trunk or a boulder every 2-3 m along a line gap m off the edge, set back a little at random
    let prev = null, next = HR.range(0, C.step[1]), walked = 0, lx = null, lz = null;
    for (let u = u0; u <= u1; u += 0.25) {
      const [x, z] = st.posAt(u, side, edgeAt(u) + C.gap + 0.5);
      if (lx !== null) walked += Math.hypot(x - lx, z - lz); lx = x; lz = z;
      if (walked < next) continue;
      next = walked + HR.range(C.step[0], C.step[1]);
      // where the legs run too close for gap m off both edges, the row steps out towards the middle of the strip
      const sb = HR.range(0, 0.8); let fx = 0, fz = 0, g = C.gap;
      for (; g >= C.minGap; g -= 0.5) { [fx, fz] = st.posAt(u, side, edgeAt(u) + g + 0.5 + sb); if (fits(fx, fz, g + sb)) break; }
      if (inGap(u) || g < C.minGap) { prev = null; continue; }
      const p = { x: fx, z: fz, ...solid() }; spots.push(p);
      // the second row, staggered behind the gap between this one and the last
      if (prev) {
        const um = (u + prev.u) / 2, [bx, bz] = st.posAt(um, side, edgeAt(um) + C.gap + 0.5 + HR.range(C.row2[0], C.row2[1]));
        if (fits(bx, bz, C.gap + 1.5)) spots.push({ x: bx, z: bz, ...solid() });
      }
      // undergrowth in among them, never nearer the road than the front row
      for (let k = HR.int(0, 2); k > 0; k--) { const [x, z] = st.posAt(u + HR.range(-1.5, 1.5), side, edgeAt(u) + C.gap + HR.range(0, C.deep)); if (fits(x, z, C.gap - 0.3)) spots.push({ x, z, kind: HR.chance(0.75) ? 'bush' : 'tuft', s: HR.range(0.6, 1.05) }); }
      prev = { u };
    }
  }
  for (const p of spots) if (p.kind === 'tree' || p.kind === 'rock') occAdd(p.x, p.z, 1.1);
  return spots;
}
function rampSides(st, terrainAt, addBox, half) {
  const N = st.N, ranges = [];
  for (const f of st.feats || []) {
    if (f.type === 'canyon') { ranges.push([f.i0 - RAMP.run, f.i0]); ranges.push([f.i0 + f.gap, f.i0 + f.gap + RAMP.after]); }
    else if (f.type === 'jump') ranges.push([f.i0 - RAMP.run, f.i0 + (f.js > 1 ? RAMP.after : 4)]);
  }
  const inGap = (i) => (st.gaps || []).some(g => i >= g.a && i < g.b);
  for (const [a, b] of ranges) for (let i = Math.max(1, a); i <= Math.min(N - 2, b); i++) {
    if (inGap(i)) continue;
    const hw = st.halfW ? st.halfW[i] : half, top = st.Y[i] + 0.03, h = st.H[i];
    for (const side of [1, -1]) {
      const [ox, oz] = st.posAt(i, side, hw + 1.7), foot = terrainAt(ox, oz) + 0.02, rise = top - foot;
      if (!(rise > RAMP.minRise)) continue;
      const w = 1.7 / RAMP.strips;
      for (let k = 0; k < RAMP.strips; k++) {
        const out = (k + 1) * w, y1 = lerp(top, foot, out / 1.7) - RAMP.clear; // the slope's height at the strip's outer edge
        if (y1 < foot + 0.15) continue; // the last strip sits on the ground: nothing to stand off
        const [x, z] = st.posAt(i, side, hw + out - w / 2);
        addBox(x, z, w / 2, DS / 2 + 0.05, h, 'ramp', [foot - 3, y1]);
      }
    }
  }
}
// how thick the Group B crowds are here (after Max's #59): 1 in the campaign; gbMpMul in the Multiplayer tab and in online
// races (fewer people, so a race of several cars stays light, and there is still a crowd to knock over); none in the
// Daily tab. setTab rebuilds the stage when this changes
function gbWanted() {
  if (typeof TUNE === 'undefined' || !TUNE.v.groupB || typeof G === 'undefined' || !G.sel) return 0;
  const race = typeof MP !== 'undefined' && !!MP.race;
  if (G.sel.tab === 'campaign' && !race) return 1;
  return G.sel.tab === 'multi' || race ? TUNE.v.gbMpMul : 0;
}
/* ---------- spectators and what stands around them: nobody is placed inside a collider (a wall, a house, a tree, a
   rock, a rail) or where the road can't be seen, and nobody walks through one: a step into a collider slides along it
   (spectPush), a step into water or over a drop isn't taken (spectStep). Someone who ran from a car walks back the
   way they came (s.trail), so the way home is as free as the way out was. Visual only. */
// eye, look: eye height and the height of what is looked at on the road (m); rays: samples along the line of sight;
// slack: ground this far above the line still doesn't hide it; r: a person's radius; drop: steepest ground walked
// (rise over run); trail: m between the points remembered on the way out; late: s for the next point on the way back
const SPECT = { eye: 1.6, look: 0.6, rays: 6, slack: 0.15, r: 0.3, drop: 1.3, trail: 0.8, late: 4 };
const _spq = [];
function spectSolid(W, x, z, y, r) {
  for (const c of W.colliders.query(x, z, r + 0.5, _spq)) {
    if (c.y0 !== undefined && (y < c.y0 - 0.5 || y > c.y1 + 0.5)) continue; // another level's collider
    if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true; }
    else { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx * c.c - dz * c.s) < c.hx + r && Math.abs(dx * c.s + dz * c.c) < c.hz + r) return true; }
  }
  return false;
}
// s pushed out of every collider it stands in (the shortest way out of each)
function spectPush(W, s) {
  const r = SPECT.r;
  for (const c of W.colliders.query(s.x, s.z, r + 0.5, _spq)) {
    if (c.y0 !== undefined && (s.y < c.y0 - 0.5 || s.y > c.y1 + 0.5)) continue;
    if (c.t === 'c') {
      const dx = s.x - c.x, dz = s.z - c.z, d = Math.hypot(dx, dz), need = c.r + r; if (d >= need) continue;
      if (d > 1e-4) { s.x = c.x + dx / d * need; s.z = c.z + dz / d * need; } else s.x = c.x + need;
    } else {
      const dx = s.x - c.x, dz = s.z - c.z; let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const px = c.hx + r - Math.abs(lx), pz = c.hz + r - Math.abs(lz); if (px <= 0 || pz <= 0) continue;
      if (px < pz) lx = (Math.sign(lx) || 1) * (c.hx + r); else lz = (Math.sign(lz) || 1) * (c.hz + r);
      s.x = c.x + lx * c.c + lz * c.s; s.z = c.z - lx * c.s + lz * c.c;
    }
  }
}
// s walks to (x, z) if the ground lets it: not into water, not up or down anything steeper than SPECT.drop; then out
// of whatever solid it walked into. False: it stayed where it was
function spectStep(W, s, x, z) {
  const st = W.st, d = Math.hypot(x - s.x, z - s.z); if (d < 1e-5) return true;
  const g = st.terrainAt(x, z);
  if (Math.abs(g - st.terrainAt(s.x, s.z)) > SPECT.drop * d + 0.05 || underWater(st.water, g, -0.15, x, z)) return false;
  const px = s.x, pz = s.z; s.x = x; s.z = z; spectPush(W, s);
  if (spectSolid(W, s.x, s.z, g, SPECT.r - 0.02)) { s.x = px; s.z = pz; return false; } // wedged between two: not that way
  return true;
}
const GB_CARS = new Map();
function gbMovers(W, car, dt) {
  const list = [car]; if (RV.on) { for (const T of RV.list) if (T.id !== 'me' && T.here) list.push(T.mesh.root.position); }
  else if (typeof RIV !== 'undefined') for (const r of RIV.list) list.push(r.car);
  if (!RV.on && typeof MP !== 'undefined' && MP.remote) for (const R of MP.remote.values()) if (R.cm.root.visible) list.push(R.cm.root.position);
  const out = W._gbOut || (W._gbOut = []); out.length = 0;
  list.forEach((o, k) => {
    const key = k ? o : 'me'; let m = GB_CARS.get(key); if (!m || m.st !== W.st) GB_CARS.set(key, m = { st: W.st, x: o.x, z: o.z, vx: 0, vz: 0, hint: -1, p: {} });
    if (o.vx || o.vz) { m.vx = o.vx; m.vz = o.vz; } else if (dt > 0) { m.vx = damp(m.vx, (o.x - m.x) / dt, 10, dt); m.vz = damp(m.vz, (o.z - m.z) / dt, 10, dt); }
    m.x = o.x; m.z = o.z;
    const p = W.st.project(o.x, o.z, m.hint, m.p); if (!p || p.dist > W.st.half + 30) return; m.hint = p.i; // off the road too: into the crowd at the edge
    const h = p.heading; out.push({ x: o.x, z: o.z, vx: m.vx, vz: m.vz, spd: Math.hypot(m.vx, m.vz), s: p.s, lat: p.lat, along: m.vx * Math.sin(h) + m.vz * Math.cos(h), lv: m.vx * Math.cos(h) - m.vz * Math.sin(h) });
  });
  return out;
}
// one person of a Group B crowd: where they would stand (lat across the road) given the cars coming, and the step there
function gbStep(W, s, cars, dt, t) {
  let L = s.lat, near = 1e9, threat = false;
  for (const m of cars) {
    const ds = s.s - m.s; near = Math.min(near, Math.abs(ds));
    if (ds < -6 || ds > Math.max(m.along, 0.5 * m.spd) * TUNE.v.gbReact * s.react + 4) continue; // past them, or not close enough yet
    // where it could be when it gets here: on its line round the road, or straight on (a car that doesn't make the corner,
    // or slides wide); people clear the whole band between the two, plus the gap
    const tt = clamp(ds / Math.max(m.spd, 4), 0, 1.5), pa = m.lat + clamp(m.lv * tt, -3, 3);
    const cx = s.hx - s.lat * s.nx, cz = s.hz - s.lat * s.nz, qx = m.x + m.vx * tt - cx, qz = m.z + m.vz * tt - cz;
    const pb = Math.abs(qz * s.nx - qx * s.nz) < 8 ? clamp(qx * s.nx + qz * s.nz, -W.st.half - 1.5, W.st.half + 1.5) : pa; // straight on only counts if it ends up here
    const gap = TUNE.v.gbGap + s.jit, lo = Math.min(pa, pb) - gap, hi = Math.max(pa, pb) + gap;
    // which way to go is decided once, from where they stand, and kept: switching sides would cross the car's path
    if (!s.dir) s.dir = Math.sign(s.cur - (pa + pb) / 2) || s.side; threat = true;
    if (s.dir > 0 ? L < hi : L > lo) L = s.dir > 0 ? hi : lo;
  }
  if (!threat) s.dir = 0;
  if (near > 120 && s.cur === s.lat && !s.hop) return false;
  const away = Math.abs(L - s.lat) > Math.abs(s.cur - s.lat) + 1e-3, v = away ? 8.5 : 1.6; // a jump out of the way, a stroll back
  const d = L - s.cur, prev = s.cur; s.cur += clamp(d, -v * dt, v * dt);
  if (s.cur !== prev && spectSolid(W, s.hx + (s.cur - s.lat) * s.nx, s.hz + (s.cur - s.lat) * s.nz, s.y, SPECT.r)) s.cur = prev; // something solid in the way: no further
  if (s.cur === prev && !s.hop && !s.cheer && !(near < 34)) return false;
  s.x = s.hx + (s.cur - s.lat) * s.nx; s.z = s.hz + (s.cur - s.lat) * s.nz;
  const moving = Math.abs(d) > 0.05;
  s.yaw = moving ? Math.atan2(s.nx * Math.sign(d), s.nz * Math.sign(d)) : s.face;
  // cheering as the car goes by (and while the crowd is worked up), a quicker trot while stepping out
  const ex = W.excite || 0; s.cheer = damp(s.cheer, near < 30 || (near < 70 && ex > 0.35) ? 1 : 0, 4, dt); if (s.cheer < 0.01) s.cheer = 0;
  s.hop = moving && away ? Math.abs(Math.sin(t * 15 + s.ph)) * 0.25 : s.cheer * Math.abs(Math.sin(t * (9 + ex * 5) + s.ph)) * (0.22 + ex * 0.4);
  // never inside a car, whatever it does: shoved out across the road (and they stay shoved, their line moves with them)
  for (const m of cars) { const ex2 = s.x - m.x, ez2 = s.z - m.z, e = Math.hypot(ex2, ez2); if (e < 2.4) { const dn = ex2 * s.nx + ez2 * s.nz, k = Math.sqrt(Math.max(0, 2.4 * 2.4 - (e * e - dn * dn))) - Math.abs(dn); s.cur += (Math.sign(dn) || s.side) * k; s.x = s.hx + (s.cur - s.lat) * s.nx; s.z = s.hz + (s.cur - s.lat) * s.nz; } }
  s.y = W.st.roadDist(s.x, s.z) < W.st.half ? W.st.heightAt(s.x, s.z, s.i) : W.st.terrainAt(s.x, s.z);
  return true;
}
/* ---------- knocked down: any car that touches someone (faster than knockMinV, a crawl) knocks them over. A slow one
   makes them stumble back and topple; a fast one throws them through the air on a real ballistic flight (launched at
   the car's speed times knockLaunch, upward at knockLift times it, gravity knockGrav, drag knockDrag), tumbling
   (knockSpin) so that they always come down on their back. They bounce once, slide a little (knockSlide) and stay
   lying there with stars circling their head. A flight stops at walls. Visual only, like the rest of the crowd:
   nothing here touches the physics. Every car on this screen can do it (yours, rivals, other players), so each screen
   works it out on its own; a replay repeats the run's knock-downs (and throws of someone already down) from
   W.knockLog, and every "random" part comes from the person's index, so the replay's flight is the same. */
// com: the body's centre above the feet (it turns about it in the air); along/reach: where a car touches someone,
// a capsule round its line of travel (the crowd is pushed 3 m off a car's centre, so contact is reached from there);
// stumble: least speed backwards; bounce: below this landing speed there is no bounce; fric: sliding on the ground;
// settle: s to turn onto the back after touching down; thick: half the body's depth (lying, it rests on its back); lift0: m/s up even from a crawl, so they go over
const KNOCK = { cap: 48, stars: 3, ringR: 0.34, along: 2.6, reach: 1.25, com: 0.9, stumble: 1.2, lift0: 1.0, bounce: 3, bounceK: 0.25, fric: 7, settle: 0.3, twist: 0.6, thick: 0.18 };
// the car that hits s now, if any: s within reach of its centre line (along its velocity) while it comes at s
function knockHit(s, cars, vmin = TUNE.v.knockMinV / 3.6) {
  const r = KNOCK.along + KNOCK.reach;
  for (const m of cars) {
    if (m.spd < vmin) continue;
    const ex = s.x - m.x, ez = s.z - m.z; if (ex * ex + ez * ez > r * r) continue;
    const fx = m.vx / m.spd, fz = m.vz / m.spd, a = clamp(ex * fx + ez * fz, -KNOCK.along, KNOCK.along), qx = ex - fx * a, qz = ez - fz * a;
    if (qx * qx + qz * qz > KNOCK.reach * KNOCK.reach) continue;
    const e = Math.hypot(ex, ez) || 1; if ((m.vx * ex + m.vz * ez) / e < vmin * 0.5) continue; // brushing past, not coming at them
    return m;
  }
  return null;
}
// a number in [0, 1) from a person's index, the same on every screen and in every replay
const knockHash = (i, k) => { let h = Math.imul(i + 1, 2654435761) ^ Math.imul(k + 7, 40503); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// the body's up direction for a pose (pitch then yaw, as the matrices are built)
const knockUp = (p, yaw) => [Math.sin(yaw) * Math.sin(p), Math.cos(p), Math.cos(yaw) * Math.sin(p)];
function knockStart(W, s, m, i) {
  const ex = s.x - m.x, ez = s.z - m.z, e = Math.hypot(ex, ez) || 1, T = TUNE.v;
  let dx = m.vx / m.spd * 0.7 + ex / e * 0.3, dz = m.vz / m.spd * 0.7 + ez / e * 0.3; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const u = Math.max(KNOCK.stumble, m.spd * T.knockLaunch), w = KNOCK.lift0 + m.spd * T.knockLift, g = T.knockGrav;
  // where the flight starts: the body's centre, standing (or lying, when thrown again)
  const p0 = s.pitch || 0, up = knockUp(p0, s.yaw), cx = s.x + up[0] * KNOCK.com, cy = s.y + up[1] * KNOCK.com, cz = s.z + up[2] * KNOCK.com;
  // the time in the air, roughly (no drag, ground as at the start), so the tumbling ends on the back
  const tf = (w + Math.sqrt(w * w + 2 * g * Math.max(0.05, cy - s.y))) / g;
  const ws = m.spd * T.knockSpin * (0.85 + 0.3 * knockHash(i, 1)), n = Math.max(0, Math.round((ws * tf - Math.PI / 2) / (Math.PI * 2)));
  const pitchEnd = p0 < -1 ? p0 - n * Math.PI * 2 : -Math.PI / 2 - n * Math.PI * 2; // thrown again: from lying, back onto the back
  const tw = Math.round(ws * KNOCK.twist * tf / (Math.PI * 2)) * Math.PI * 2 * (knockHash(i, 2) < 0.5 ? -1 : 1);
  const yaw = p0 < -1 ? s.yaw : Math.atan2(-dx, -dz); // facing the car: they go over backwards
  s.down = { t: 0, tf, cx, cy, cz, vx: dx * u, vz: dz * u, vy: w, x0: cx, z0: cz, p0, pitchEnd, tw0: s.twist || 0, tw, yaw, land: 0, rest: false, ph: s.ph };
  s.yaw = yaw; s.hop = 0; s.cheer = 0; s.sink = 0;
  if (typeof AU !== 'undefined' && AU.personHit) AU.personHit(m.spd, typeof G !== 'undefined' && G.car ? Math.hypot(s.x - G.car.x, s.z - G.car.z) : 0); // the thump on the bonnet
}
const knockGround = (W, x, z) => W.st.roadDist(x, z) < W.st.half ? W.st.heightAt(x, z) : W.st.terrainAt(x, z);
const _kdc = [];
// a flight that ends inside a wall, a building or a tree: true (the step is undone)
function knockWall(W, x, z, y) {
  const near = W.colliders.query(x, z, 1, _kdc);
  for (const c of near) {
    if (c.y0 !== undefined && (y < c.y0 - 0.5 || y > c.y1 + 0.5)) continue; // another level's collider
    if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r + 0.2) return true; }
    else { const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx + 0.2 && Math.abs(lz) < c.hz + 0.2) return true; }
  }
  return false;
}
// one step of someone who is down: the flight (the body's centre on a ballistic path, turning about it), the
// bounce and slide onto their back, then lying still; a car shoves them along, a fast one throws them again
function knockStep(W, s, cars, dt, i, replay) {
  const d = s.down, T = TUNE.v; d.t += dt;
  if (!d.rest) {
    const k = Math.exp(-T.knockDrag * dt), px = d.cx, pz = d.cz;
    d.vx *= k; d.vz *= k; d.vy = d.vy * k - T.knockGrav * dt;
    d.cx += d.vx * dt; d.cz += d.vz * dt; d.cy += d.vy * dt;
    if (Math.hypot(d.cx - d.x0, d.cz - d.z0) > T.knockMax) { d.cx = px; d.cz = pz; d.vx = d.vz = 0; } // the longest throw
    if (knockWall(W, d.cx, d.cz, d.cy)) { d.cx = px; d.cz = pz; d.vx *= -0.15; d.vz *= -0.15; } // hits the wall, drops
    // the turn: on schedule through the flight, then onto the back on the ground
    const a = d.land ? Math.min(1, d.land / KNOCK.settle) : Math.min(1, d.t / d.tf), ease = d.land ? smoothstep(0, 1, a) : a;
    if (d.land) { d.land += dt; s.pitch = lerp(d.pl, d.pitchEnd, ease); s.twist = lerp(d.twl, d.tw0 + d.tw, ease); }
    else { s.pitch = lerp(d.p0, d.pitchEnd, a); s.twist = d.tw0 + d.tw * a; }
    const g = knockGround(W, d.cx, d.cz), up = knockUp(s.pitch, d.yaw), low = d.cy - KNOCK.com * Math.abs(up[1]) - KNOCK.thick * Math.sqrt(Math.max(0, 1 - up[1] * up[1]));
    if (low <= g && d.vy <= 0) { // on the ground
      d.cy += g - low;
      if (!d.land) { d.land = dt; d.pl = s.pitch; d.twl = s.twist; d.vx *= T.knockSlide; d.vz *= T.knockSlide; }
      if (-d.vy > KNOCK.bounce && !d.bounced) { d.vy = -d.vy * KNOCK.bounceK; d.bounced = true; } else d.vy = 0;
      if (d.vy === 0) { const h = Math.hypot(d.vx, d.vz), f = h > 0 ? Math.max(0, h - KNOCK.fric * dt) / h : 0; d.vx *= f; d.vz *= f; }
    }
    s.x = d.cx - up[0] * KNOCK.com; s.y = d.cy - up[1] * KNOCK.com; s.z = d.cz - up[2] * KNOCK.com;
    if (d.land >= KNOCK.settle && d.vy === 0 && Math.hypot(d.vx, d.vz) < 0.05) { d.rest = true; s.pitch = d.pitchEnd; s.twist = d.tw0 + d.tw; s.y = knockGround(W, s.x, s.z) + KNOCK.thick; }
  } else {
    // lying down: a fast car throws them again (logged, so a replay does it too), a slow one shoves them along
    if (!replay) { const m = knockHit(s, cars, T.knockAgain / 3.6); if (m) { W.knockLog.push(knockEntry(s, m, i, true)); knockStart(W, s, m, i); return knockStep(W, s, cars, dt, i, replay); } }
    for (const m of cars) { const ex = s.x - m.x, ez = s.z - m.z, e = Math.hypot(ex, ez); if (e < 2.4) { const k = (2.4 - e) / (e || 1); s.x += ex * k; s.z += ez * k; s.y = knockGround(W, s.x, s.z) + KNOCK.thick; } }
  }
  if (s.gb) s.cur = s.lat + (s.x - s.hx) * s.nx + (s.z - s.hz) * s.nz;
}
// a replay puts someone back as they were when the run threw them: standing, or lying (thrown again)
function knockPose(sp, k, lying) {
  sp.x = k.x; sp.z = k.z; sp.y = k.y; sp.yaw = k.yaw; sp.sink = 0; if (sp.gb) sp.cur = k.cur;
  sp.pitch = lying ? k.pitch : 0; sp.twist = lying ? k.twist : 0; sp.down = lying ? { t: 0, rest: true, ph: sp.ph } : null;
}
// what a replay needs to throw someone the same way again
function knockEntry(s, m, i, again) {
  return { i, again, x: s.x, z: s.z, y: s.y, yaw: s.yaw, pitch: s.pitch || 0, twist: s.twist || 0, cur: s.cur, m: { x: m.x, z: m.z, vx: m.vx, vz: m.vz, spd: m.spd }, rt: typeof G !== 'undefined' ? G.recTotal || 0 : 0 };
}
// the stars and ring over every head that is down (sitting up, or lying)
const _kdh = new THREE.Vector3(), _kdq = new THREE.Quaternion(), _kde = new THREE.Euler(0, 0, 0, 'YXZ'), _kdm = new THREE.Matrix4(), _kdp = new THREE.Vector3(), _kd1 = new THREE.Vector3(1, 1, 1), _kdI = new THREE.Quaternion();
function knockStars(W, t) {
  if (!W.spStars) return;
  let n = 0;
  for (const i of W.downIdx || []) {
    const s = W.spect[i]; if (!s.down || !s.down.rest || n >= KNOCK.cap) continue;
    _kde.set(s.pitch || 0, s.yaw, 0, 'YXZ'); _kdq.setFromEuler(_kde); _kdh.set(0, 1.62 * 1.15, 0).applyQuaternion(_kdq); // the head, from the feet
    const cx = s.x + _kdh.x, cy = s.y - 0.05 - (s.sink || 0) + _kdh.y + 0.38, cz = s.z + _kdh.z;
    _kdp.set(cx, cy, cz); _kdm.compose(_kdp, _kdI, _kd1); W.spRing.setMatrixAt(n, _kdm);
    for (let k = 0; k < KNOCK.stars; k++) {
      const a = t * 3.2 + s.ph + k * Math.PI * 2 / KNOCK.stars;
      _kdp.set(cx + Math.cos(a) * KNOCK.ringR, cy + Math.sin(t * 6 + k) * 0.03, cz + Math.sin(a) * KNOCK.ringR); _kde.set(0, a * 2, 0); _kdq.setFromEuler(_kde);
      _kdm.compose(_kdp, _kdq, _kd1); W.spStars.setMatrixAt(n * KNOCK.stars + k, _kdm);
    }
    n++;
  }
  W.spRing.count = n; W.spStars.count = n * KNOCK.stars;
  if (n || W._starsN) { W.spRing.instanceMatrix.needsUpdate = W.spStars.instanceMatrix.needsUpdate = true; } W._starsN = n;
}
function worldSpectUpdate(W, dt, car, t, force, replay) {
  if (!W.spBody) return;
  let dirty = force; const moved = W._moved || (W._moved = []); moved.length = 0;
  const gbCars = gbMovers(W, car, dt); // every car on this screen, also for the knock-downs
  for (let i = 0; i < W.spect.length; i++) {
    const s = W.spect[i];
    if (s.down) { knockStep(W, s, gbCars, dt, i, replay); moved.push(i); continue; }
    if (!replay && (W.sinceReset || 0) > 0.5) { const m = knockHit(s, gbCars); if (m) { W.knockLog.push(knockEntry(s, m, i, false)); knockStart(W, s, m, i); (W.downIdx || (W.downIdx = [])).push(i); knockStep(W, s, gbCars, dt, i, replay); moved.push(i); continue; } }
  }
  W.sinceReset = (W.sinceReset || 0) + dt;
  const spd = Math.hypot(car.vx, car.vz);
  const vhx = spd > 0.1 ? car.vx / spd : 0, vhz = spd > 0.1 ? car.vz / spd : 0;
  for (let i = 0; i < W.spect.length; i++) {
    const s = W.spect[i];
    if (s.down) continue; // knocked down: knockStep moved them above
    if (s.gb) { if (gbStep(W, s, gbCars, dt, t) || force) moved.push(i); continue; }
    const dx = s.x - car.x, dz = s.z - car.z, dist = Math.hypot(dx, dz);
    if (dist > 90 && s.state === 0 && !force) continue;
    const prevX = s.x, prevZ = s.z, prevY = s.hop, prevYaw = s.yaw;
    if (s.state === 0) {
      // threat: is the car heading at me?
      if (spd > 4 && dist < 45) {
        const along = dx * vhx + dz * vhz, perp = dx * vhz - dz * vhx;
        if (along > -2 && along < spd * 1.7 + 6 && Math.abs(perp) < 6.5) {
          s.state = 1; s.t = 1.3 + Math.random() * 0.6;
          // run outward, away from the road (never across it), with a little of "away from the car"
          const hh = W.st.H[s.i] || 0, ox = Math.cos(hh) * s.side, oz = -Math.sin(hh) * s.side;
          let fx = ox * 0.8 + (dx / (dist || 1)) * 0.2, fz = oz * 0.8 + (dz / (dist || 1)) * 0.2;
          const l = Math.hypot(fx, fz) || 1; s.vx = fx / l * 6.8; s.vz = fz / l * 6.8;
          s.yaw = Math.atan2(s.vx, s.vz); s.trail = []; s.late = 0;
        }
      }
      // cheering: close and fast, and much more when the crowd is worked up (a jump coming, the car in the air)
      const ex = W.excite || 0;
      s.cheer = damp(s.cheer, (dist < 34 && spd > 6) || (dist < 70 && ex > 0.35) ? 1 : 0, 4, dt);
      s.hop = s.cheer * Math.abs(Math.sin(t * (9 + ex * 5) + s.ph)) * (0.22 + ex * 0.4);
      if (s.cheer > 0.02) dirty = true;
    } else if (s.state === 1) {
      const tr = s.trail || (s.trail = []), last = tr.length ? tr[tr.length - 1] : null;
      if (Math.hypot(s.x - (last ? last.x : s.hx), s.z - (last ? last.z : s.hz)) > SPECT.trail) tr.push({ x: s.x, z: s.z }); // the way back
      spectStep(W, s, s.x + s.vx * dt, s.z + s.vz * dt); s.t -= dt;
      s.hop = Math.abs(Math.sin(t * 15 + s.ph)) * 0.3;
      if (s.t <= 0) { s.state = 2; }
      dirty = true;
    } else {
      const tr = s.trail, via = tr && tr.length ? tr[tr.length - 1] : null; // back the way they came, point by point
      s.late = (s.late || 0) + dt; // a point that can't be reached (they were pushed off their way) is skipped, home too in the end
      if (via && (Math.hypot(via.x - s.x, via.z - s.z) < 0.3 || s.late > SPECT.late)) { if (s.late > SPECT.late) tr.length = 0; else tr.pop(); s.late = 0; }
      const hx = (via ? via.x : s.hx) - s.x, hz = (via ? via.z : s.hz) - s.z, hd = Math.hypot(hx, hz), onRoad = W.st.roadDist(s.x, s.z) < W.st.half + 1.2;
      if (dist < 12 && spd > 3 && !onRoad) { /* wait while the car is close, but never on the road */ }
      else if (!via && (hd < 0.15 || s.late > SPECT.late * 3)) { s.state = 0; s.x = s.hx; s.z = s.hz; s.yaw = s.face; s.late = 0; }
      else if (hd > 1e-3) { const v = via ? 1.7 : Math.min(1.7, hd * 2); spectStep(W, s, s.x + hx / hd * v * dt, s.z + hz / hd * v * dt); s.yaw = Math.atan2(hx, hz); s.hop = Math.abs(Math.sin(t * 8 + s.ph)) * 0.08; }
      dirty = true;
    }
    // hard guarantee: never inside the car's footprint
    const ex = s.x - car.x, ez = s.z - car.z, ed = Math.hypot(ex, ez);
    if (ed < 3.0) { const k = (3.0 - ed) / (ed || 1); s.x += ex * k; s.z += ez * k; dirty = true; }
    // and nobody stays in the road: anyone who ends up on it steps back off, outward, and heads home
    if (s.state !== 0 && dist < 60) {
      const hh = W.st.H[s.i] || 0, rd = W.st.roadDist(s.x, s.z), lim = W.st.half + 0.9;
      if (rd < lim) { const k = Math.min(lim - rd, 4 * dt + 0.02); s.x += Math.cos(hh) * s.side * k; s.z -= Math.sin(hh) * s.side * k; if (s.state === 1 && s.t < 0.6) s.state = 2; dirty = true; }
    }
    if (s.x !== prevX || s.z !== prevZ) { spectPush(W, s); s.y = W.st.terrainAt(s.x, s.z); }
    if (s.x !== prevX || s.z !== prevZ || s.hop !== prevY || s.yaw !== prevYaw) moved.push(i);
  }
  if (force) W.updateSpectMatrices(); else if (moved.length) W.updateSpectMatrices(moved); // only the people who moved
  knockStars(W, t);
}
function attachWorldMethods(W, st) {
  W.st = st;
  W.updateSpectMatrices = (only) => {
    if (!W.spBody) return;
    const n = only ? only.length : W.spect.length;
    for (let q = 0; q < n; q++) {
      const i = only ? only[q] : q, s = W.spect[i];
      _se.set(s.pitch || 0, s.yaw, 0, 'YXZ'); _sq.setFromEuler(_se); if (s.twist) _sq.multiply(_stw.setFromAxisAngle(_sY, s.twist)); _sv.set(s.x, s.y + s.hop - 0.05 - (s.sink || 0), s.z); // pitch: knocked over backwards (knockStep)
      _sm.compose(_sv, _sq, _ss); W.spBody.setMatrixAt(i, _sm); W.spHead.setMatrixAt(i, _sm);
    }
    W.spBody.instanceMatrix.needsUpdate = true; W.spHead.instanceMatrix.needsUpdate = true;
  };
  W.resetDynamic = () => {
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), dirty = new Set();
    for (const k of W.knock) {
      if (k.state === 0) continue;
      const h = k.home; k.state = 0; k.x = h.x; k.y = h.y; k.z = h.z; k.q.copy(h.q); k.vx = k.vy = k.vz = 0; k.w.set(0, 0, 0); k.t = 0;
      p.set(k.x, k.y, k.z); m.compose(p, k.q, one); k.mesh.setMatrixAt(k.idx, m); dirty.add(k.mesh);
    }
    for (const mm of dirty) mm.instanceMatrix.needsUpdate = true;
    W.knockLog = []; W.downIdx = []; W.sinceReset = 0;
    for (const s of W.spect) { s.x = s.hx; s.z = s.hz; s.state = 0; s.yaw = s.face; s.hop = 0; s.cheer = 0; s.down = null; s.pitch = 0; s.twist = 0; s.sink = 0; if (s.gb) { s.cur = s.lat; s.y = st.roadDist(s.x, s.z) < st.half ? st.heightAt(s.x, s.z, s.i) : st.terrainAt(s.x, s.z); } else s.y = st.terrainAt(s.x, s.z); }
    W.updateSpectMatrices();
  };
  W.dispose = () => {
    W.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose(); // its instance buffers too, not left to the garbage collector
      if (o.material && Array.isArray(o.material)) o.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      else if (o.material && !Object.values(MAT).includes(o.material)) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
  };
}
const _km = new THREE.Matrix4(), _kq = new THREE.Quaternion(), _kv = new THREE.Vector3(), _k1 = new THREE.Vector3(1, 1, 1), _kw = new THREE.Vector3();
function worldKnockUpdate(W, dt) {
  const dirty = new Set();
  for (const k of W.knock) {
    if (k.state !== 1) continue;
    k.t += dt;
    k.vy -= GRAV * dt;
    k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
    const ang = k.w.length();
    if (ang > 1e-4) { _kw.copy(k.w).multiplyScalar(1 / ang); _kq.setFromAxisAngle(_kw, ang * dt); k.q.premultiply(_kq); }
    const g = W.st.heightAt(k.x, k.z) + (k.kind === 'hay' ? -0.05 : 0);
    if (k.y < g) {
      k.y = g;
      if (k.vy < -1.5) { k.vy = -k.vy * 0.3; } else k.vy = 0;
      k.vx *= 0.6; k.vz *= 0.6; k.w.multiplyScalar(0.6);
      if (Math.hypot(k.vx, k.vz) < 0.4 && Math.abs(k.vy) < 0.5 && k.t > 0.4) {
        k.state = 2;
        // settle lying down
        const e = new THREE.Euler().setFromQuaternion(k.q, 'YXZ');
        if (k.kind === 'fence') e.set(Math.PI / 2 * Math.sign(e.x || 1), e.y, 0, 'YXZ');
        else if (k.kind === 'cone') e.set(Math.PI / 2, e.y, 0, 'YXZ');
        else e.set(0, e.y, 0, 'YXZ');
        k.q.setFromEuler(e);
        k.y = g + (k.kind === 'cone' ? 0.15 : k.kind === 'fence' ? 0.05 : 0);
      }
    }
    _kv.set(k.x, k.y, k.z); _km.compose(_kv, k.q, _k1); k.mesh.setMatrixAt(k.idx, _km); dirty.add(k.mesh);
  }
  for (const m of dirty) m.instanceMatrix.needsUpdate = true;
}

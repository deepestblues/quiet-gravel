/* ============================================================
   Ice, shared by every frozen lake (Frozen Lake).
   - Thin ice (gen.at.thinIce: { s0, s1 }, SETPIECES.thinIce): a stretch of road whose ice is a field of irregular
     shards over a hole cut in the lake (gen.at.water.strips). Once you are on it the ice breaks up behind and beside
     you; a broken shard tips and slides under, and if the break catches you (you average under vMin across it, or you
     wander onto the ice beside the road, which goes first), the shard under the car tips it into the water and the
     car goes through (Car.startSink, from the water check in g4_extras). The break follows your own car only:
     rivals ride the ice whole (ti.solid while they step, g2_rivals).
   - Cracks (gen.at.cracks: { s0, s1, gap }, SETPIECES.iceCracks): fracture systems that start at a stress point as
     the car comes near and spread outward along branching lines, fast at first and slowing, with rings round the
     stress point; a crack opens up behind its tip.
   Runtime: iceStep (from setpieceStep). A car put back on the road refreezes the ice ahead of the break (iceRefreeze,
   from placeCarAt and roadSpot), a new run makes it all whole (iceReset), a replay rebuilds both on the live run's own
   timeline. All the ice is seeded; only splashes and sounds use runtime randomness.
   ============================================================ */
// the ice: its level and the bed under the hole. The shard field reaches w metres either side of the road; shards
// wholly within wb of it can break (the hole under them is gen.at.water.strips). Shards are cut from a jittered grid of
// cells about `cell` metres. The break follows the car tau seconds and d0 metres behind it (by each shard's front
// edge, so a shard never breaks under a car that keeps ahead of it); under it runs a floor that moves at vMin (m/s)
// from lag metres behind the entry. Average less than vMin across the thin ice and the floor catches you. A car put
// back on the ice gets the floor relag metres behind it, still for grace seconds: it starts from rest, and on ice it
// could not outrun a floor already at vMin (it went through again and again). gen.at.thinIce can set y and vMin.
const ICE = { y: 0.3, bed: -3.5, w: 25.6, wb: 17, cell: 3.4, tau: 0.1, d0: 2.2, vMin: 16, lag: 20, relag: 40, grace: 3 };
// cracks: how fast a fracture runs (m/s at the stress point, slowing past Lc metres), how far ahead of the car a
// stress point lets go (metres), how long a crack takes to open behind its tip (s)
const CRACK = { v0: 42, Lc: 10, ahead: [26, 46], open: 0.4, step: 1.2 };
const R2 = { f: Math.random }; // runtime randomness (splashes, sound); the ice itself is seeded

/* ---------- the thin ice: a field of shards over a hole in the lake; a break chases the car across it ---------- */
SETPIECES.thinIce = (c) => {
  const { st, R, half, W } = c, ti = st.thinIce; if (!ti) return;
  const iceY = ti.y != null ? ti.y : ICE.y, waterY = st.water ? st.water.y : iceY - 0.8;
  // the grid in (s along the road, lat across it): rows every du metres, columns fixed at the road's edges and the
  // field's, about `cell` apart between; every inner vertex jittered, so no line runs straight
  const L = ti.s1 - ti.s0, nu = Math.max(2, Math.round(L / ICE.cell)), du = L / nu;
  const cols = [], nIn = Math.max(2, Math.round(2 * half / ICE.cell)), nOut = Math.max(1, Math.round((ICE.w - half) / ICE.cell));
  for (let k = nOut; k >= 1; k--) cols.push(-half - (ICE.w - half) * k / nOut);
  for (let k = 0; k <= nIn; k++) cols.push(-half + 2 * half * k / nIn);
  for (let k = 1; k <= nOut; k++) cols.push(half + (ICE.w - half) * k / nOut);
  const nv = cols.length, VS = new Float32Array((nu + 1) * nv), VL = new Float32Array((nu + 1) * nv);
  for (let u = 0; u <= nu; u++) for (let j = 0; j < nv; j++) {
    const fixL = j === 0 || j === nv - 1 || Math.abs(Math.abs(cols[j]) - half) < 1e-4, wj = j > 0 && j < nv - 1 ? Math.min(cols[j] - cols[j - 1], cols[j + 1] - cols[j]) : 0;
    VS[u * nv + j] = ti.s0 + u * du + (u > 0 && u < nu ? R.range(-0.3, 0.3) * du : 0);
    VL[u * nv + j] = cols[j] + (fixL ? 0 : R.range(-0.28, 0.28) * wj);
  }
  // cells to triangles (a random diagonal), and many triangles split again from a corner to the opposite edge: shards
  const shards = [], cellOf = []; // shard: [s0, l0, s1, l1, s2, l2]
  const split = (t, d) => {
    if (d > 1 || !R.chance(d ? 0.22 : 0.5)) return [t];
    const k = R.int(0, 2), a = [t[2 * k], t[2 * k + 1]], b = [t[2 * ((k + 1) % 3)], t[2 * ((k + 1) % 3) + 1]], e = [t[2 * ((k + 2) % 3)], t[2 * ((k + 2) % 3) + 1]], f = R.range(0.3, 0.7);
    const m = [lerp(b[0], e[0], f), lerp(b[1], e[1], f)];
    return split([...a, ...b, ...m], d + 1).concat(split([...a, ...m, ...e], d + 1));
  };
  for (let u = 0; u < nu; u++) for (let j = 0; j < nv - 1; j++) {
    const P_ = (uu, jj) => [VS[uu * nv + jj], VL[uu * nv + jj]], A = P_(u, j), B_ = P_(u + 1, j), C_ = P_(u + 1, j + 1), D = P_(u, j + 1);
    const tris = R.chance(0.5) ? [[...A, ...B_, ...C_], [...A, ...C_, ...D]] : [[...A, ...B_, ...D], [...B_, ...C_, ...D]];
    const list = []; for (const t of tris) for (const q of split(t, 0)) { list.push(shards.length); shards.push(q); }
    cellOf.push(list);
  }
  const n = shards.length;
  // the shard prism: a unit triangle (centroid at the origin), top at y 0, 1 deep; each instance maps it onto its shard
  const geo = new THREE.BufferGeometry(), tv = [[-1 / 3, -1 / 3], [2 / 3, -1 / 3], [-1 / 3, 2 / 3]], gp = [];
  const tri = (a, b, cc) => gp.push(...a, ...b, ...cc);
  const top = tv.map(([x, z]) => [x, 0, z]), bot = tv.map(([x, z]) => [x, -1, z]);
  tri(top[0], top[2], top[1]); tri(bot[0], bot[1], bot[2]);
  for (let k = 0; k < 3; k++) { const k2 = (k + 1) % 3; tri(top[k], top[k2], bot[k2]); tri(top[k], bot[k2], bot[k]); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); geo.computeVertexNormals();
  // the sides a little darker than the top (light passes into the ice)
  const gc = new Float32Array(gp.length).fill(1); for (let q = 6; q < gp.length / 3; q++) gc.set([0.72, 0.78, 0.82], q * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  const mesh = new THREE.InstancedMesh(geo, MAT.instC, n); mesh.receiveShadow = true; mesh.castShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // lumps of ploughed snow riding on the shards along the road's edges (they tip and sink with them)
  // white vertex colours for MAT.instC to tint per lump (without them the colour read as 0: black lumps); the icosahedron
  // is already non-indexed in r128
  const lgeo = new THREE.IcosahedronGeometry(1, 0);
  lgeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lgeo.attributes.position.count * 3).fill(1), 3));
  const S = { n, x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), ax: new Float32Array(n), az: new Float32Array(n), bx: new Float32Array(n), bz: new Float32Array(n),
    key: new Float32Array(n), axis: new Float32Array(n), tilt: new Float32Array(n), float: new Uint8Array(n), sink: new Float32Array(n), tb: new Float32Array(n).fill(NaN), shr: new Float32Array(n), tri: shards };
  const lumpOf = new Int32Array(n).fill(-1), lumpSc = [];
  const roadC = col((c.B.surf && c.B.surf.ice) || '#86a8b8'), iceC = col(ti.color || '#a6c3cf'), bankC = col('#b9cfd8'), cc = new THREE.Color(), lumpCols = [];
  for (let k = 0; k < n; k++) {
    let t = shards[k];
    const w = [0, 1, 2].map(q => st.posAt(t[2 * q] / DS, 1, t[2 * q + 1]));
    let [p0, p1, p2] = w;
    // the instance maps (1, 0) and (0, 1) to two edges: keep the turn positive so the faces stay outward
    if ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]) < 0) { [p1, p2] = [p2, p1]; t = [t[0], t[1], t[4], t[5], t[2], t[3]]; shards[k] = t; }
    const cs = (t[0] + t[2] + t[4]) / 3, cl = (t[1] + t[3] + t[5]) / 3, a = Math.abs(cl), road = a < half, ia = clamp(Math.round(cs / DS), 0, st.N - 1);
    S.x[k] = (p0[0] + p1[0] + p2[0]) / 3; S.z[k] = (p0[1] + p1[1] + p2[1]) / 3;
    S.ax[k] = p1[0] - p0[0]; S.az[k] = p1[1] - p0[1]; S.bx[k] = p2[0] - p0[0]; S.bz[k] = p2[1] - p0[1];
    // flush with the lake round it (the road shards with the road ribbon either side), so the field only shows once it breaks
    S.y[k] = road ? st.Y[ia] + 0.03 : iceY + 0.02;
    // only shards over the hole can break; the field's margin stays whole. The break goes by a shard's front edge (it
    // never breaks under a car ahead of it) and runs ahead along both sides, the further out the earlier
    const sMax = Math.max(t[0], t[2], t[4]), sMin = Math.min(t[0], t[2], t[4]), lMin = Math.min(Math.abs(t[1]), Math.abs(t[3]), Math.abs(t[5])), lMax = Math.max(Math.abs(t[1]), Math.abs(t[3]), Math.abs(t[5]));
    const breaks = lMax <= ICE.wb && sMin > ti.s0 + 10 && sMax < ti.s1 - 10;
    S.key[k] = breaks ? sMax - Math.max(0, lMin - half - 3) * 1.5 + R.range(0, 2.5) : Infinity;
    // how it goes: about a horizontal axis, small shards further; half float as floes, the rest slide under
    const area = Math.abs(S.ax[k] * S.bz[k] - S.bx[k] * S.az[k]) / 2;
    S.axis[k] = R.f() * TAU; S.tilt[k] = clamp(R.range(0.25, 0.7) * Math.sqrt(4 / Math.max(1, area)), 0.18, 1.1); S.float[k] = R.chance(0.4) ? 1 : 0; S.shr[k] = R.range(0.78, 0.9);
    S.sink[k] = S.float[k] ? S.y[k] - (waterY + R.range(-0.08, 0.06)) : S.y[k] - ICE.bed;
    const bank = !road && a < half + 3;
    cc.copy(road ? roadC : bank ? bankC : iceC).offsetHSL(0, 0, R.range(-0.008, 0.008)); mesh.setColorAt(k, cc);
    if (bank && area > 1.2) { lumpOf[k] = lumpSc.length; lumpSc.push([R.range(0.7, 1.1), R.range(0.3, 0.5), R.range(0.9, 1.4), R.range(-0.4, 0.4)]); lumpCols.push(R.pick(['#f1f4f5', '#e4ebee'])); }
  }
  const lumps = new THREE.InstancedMesh(lgeo, MAT.instC, Math.max(1, lumpSc.length)); lumps.castShadow = true; lumps.receiveShadow = true; lumps.frustumCulled = false; lumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lumpCols.forEach((h, q) => lumps.setColorAt(q, cc.set(h)));
  S.order = Uint32Array.from([...Array(n).keys()].sort((a, b) => S.key[a] - S.key[b]));
  // a broken shard's pose `age` seconds after it went: it cracks free (a few cm down, gaps open round it), then tips
  // about its axis and goes down, a floe to just under the water line, the rest to the bed (and out of sight)
  const pose = (k, age, o) => {
    if (!(age > 0)) { o.drop = 0; o.th = 0; o.sh = 1.002; return o; }
    const f = Math.min(1, age / 0.12);
    if (age < 0.12) { o.drop = 0.05 * f; o.th = 0.04 * f; o.sh = 1 - 0.05 * f; return o; }
    const a = age - 0.12, D = S.sink[k];
    o.sh = lerp(0.95, S.shr[k], 1 - Math.exp(-a * 1.5)); // the floes drift apart: open water between them
    if (S.float[k]) { o.drop = 0.05 + (D - 0.05) * (1 - Math.exp(-a * 3.2)); o.th = 0.04 + (S.tilt[k] * 0.3 - 0.04) * (1 - Math.exp(-a * 2)) + S.tilt[k] * 0.9 * Math.exp(-a * 1.4) * Math.sin(a * 4.5); }
    else { o.drop = Math.min(D, 0.05 + 0.45 * a + 0.9 * a * a); o.th = 0.04 + S.tilt[k] * (1 - Math.exp(-a * 2.4)); }
    return o;
  };
  const m4 = new THREE.Matrix4(), mA = new THREE.Matrix4(), q4 = new THREE.Quaternion(), ax3 = new THREE.Vector3(), O = {}, up = new THREE.Vector3(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  S.place = (k, age) => {
    const L_ = lumpOf[k];
    if (!S.float[k] && age > 3.4) { m4.makeScale(0, 0, 0); m4.setPosition(S.x[k], ICE.bed, S.z[k]); mesh.setMatrixAt(k, m4); if (L_ >= 0) lumps.setMatrixAt(L_, m4); return; }
    pose(k, age, O);
    ax3.set(Math.cos(S.axis[k]), 0, Math.sin(S.axis[k])); q4.setFromAxisAngle(ax3, O.th); m4.makeRotationFromQuaternion(q4);
    const sh = O.sh; mA.set(S.ax[k] * sh, 0, S.bx[k] * sh, 0, 0, 0.42, 0, 0, S.az[k] * sh, 0, S.bz[k] * sh, 0, 0, 0, 0, 1);
    m4.multiply(mA); m4.setPosition(S.x[k], S.y[k] - O.drop, S.z[k]); mesh.setMatrixAt(k, m4);
    if (L_ >= 0) { const l = lumpSc[L_]; up.set(0, 0.04, 0).applyQuaternion(q4); p3.set(S.x[k], S.y[k] - O.drop, S.z[k]).add(up); s3.set(l[0], l[1], l[2]); q4.multiply(new THREE.Quaternion().setFromAxisAngle(ax3.set(0, 1, 0), l[3])); m4.compose(p3, q4, s3); lumps.setMatrixAt(L_, m4); }
  };
  for (let k = 0; k < n; k++) S.place(k, 0);
  mesh.instanceColor.needsUpdate = true; W.group.add(mesh);
  lumps.count = lumpSc.length; if (lumps.instanceColor) lumps.instanceColor.needsUpdate = true; W.group.add(lumps);
  // where the road grid left no water (a lake without a sheet), a surface of its own over the hole
  if (st.water && !st.water.sheet && W.seaMat) {
    const sp = [], rows = []; for (let s = ti.s0 - 2; s <= ti.s1 + 2; s += 4) rows.push([-ICE.w, ICE.w].map(l => st.posAt(s / DS, 1, l)));
    for (let r = 0; r < rows.length - 1; r++) { const [a, b] = rows[r], [d, e] = rows[r + 1]; sp.push(a[0], waterY, a[1], d[0], waterY, d[1], e[0], waterY, e[1], a[0], waterY, a[1], e[0], waterY, e[1], b[0], waterY, b[1]); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); wg.computeVertexNormals();
    if (wg.attributes.normal.array[1] < 0) { for (let q = 0; q < sp.length; q += 9) for (let r = 0; r < 3; r++) { const tt = sp[q + 3 + r]; sp[q + 3 + r] = sp[q + 6 + r]; sp[q + 6 + r] = tt; } wg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); wg.computeVertexNormals(); }
    const wm = new THREE.Mesh(wg, W.seaMat); wm.receiveShadow = true; W.group.add(wm);
  }
  Object.assign(ti, { mesh, lumps, S, iceY, waterY, ptr: 0, live: [], tEnter: null, floor0: 0, front: -1e9, hist: [], now: 0, lastT: 0, lastS: null, cue: 0 });
  // which shard is under (s, lat): its cell and the cells round it, by barycentric test in (s, lat)
  const colAt = (l) => { let j = 0; while (j < nv - 2 && cols[j + 1] < l) j++; return j; };
  const inTri = (t, s, l) => {
    const d = (t[3] - t[5]) * (t[0] - t[4]) + (t[4] - t[2]) * (t[1] - t[5]); if (!d) return false;
    const a = ((t[3] - t[5]) * (s - t[4]) + (t[4] - t[2]) * (l - t[5])) / d, b = ((t[5] - t[1]) * (s - t[4]) + (t[0] - t[4]) * (l - t[5])) / d;
    return a >= -1e-4 && b >= -1e-4 && a + b <= 1 + 1e-4;
  };
  ti.shardAt = (s, l) => {
    const u0 = Math.floor((s - ti.s0) / du), j0 = colAt(l);
    for (const du_ of [0, -1, 1]) for (const dj of [0, -1, 1]) {
      const u = u0 + du_, j = j0 + dj; if (u < 0 || u >= nu || j < 0 || j >= nv - 1) continue;
      for (const k of cellOf[u * (nv - 1) + j]) if (inTri(shards[k], s, l)) return k;
    }
    return -1;
  };
  // the height model: a shard that has just broken carries a car as it tips; after `hold` seconds it is water. Whole
  // shards off the road are flat ice (the ground under them was cut); on the road the road model holds
    ti.hole = (p, x, z) => {
    if (!p || p.i < ti.a || p.i >= ti.b) return null;
    const a = Math.abs(p.lat); if (a > ICE.w) return null;
    const k = ti.shardAt(p.s, p.lat); if (k < 0) return a > half ? ti.iceY + 0.02 : null;
    const tb = ti.solid ? NaN : S.tb[k], age = ti.now - tb;
    if (!(age > 0)) return a > half ? S.y[k] : null;
    // under a car's weight even a floe goes under, and the car with it until it is in the water. Once the car is caught
    // (on broken ice) all of it round the car goes down as one, timed from that moment: floes at different depths
    // would bounce it between them, and a sudden drop would be a hard landing
    const e0 = ti.tCaught != null ? ti.now - ti.tCaught : age, e = Math.max(0, e0 - 0.12), drop = e0 < 0.12 ? 0.05 * e0 / 0.12 : 0.05 + 0.45 * e + 0.9 * e * e;
    return Math.max(ICE.bed, S.y[k] - drop);
  };
};
SETPIECES.thinIce.reserve = (c) => { const ti = c.st.thinIce; if (!ti) return; for (let s = ti.s0 - 4; s < ti.s1 + 4; s += 6) for (let lat = -ICE.w; lat <= ICE.w; lat += 6) { const [x, z] = c.st.posAt(s / DS, 1, lat); c.occAdd(x, z, 4); } };

/* ---------- cracks: fracture systems that spread from stress points as the car comes near ---------- */
SETPIECES.iceCracks = (c) => {
  const { st, R, half, W } = c, C = st.P.at && st.P.at.cracks; if (!C) return;
  const ti = st.thinIce, iceY = ti && ti.y != null ? ti.y : ICE.y, land = C.land != null ? C.land : 1;
  // cracks stay on the open ice: off land, off the thin ice's shard field
  const ok = (x, z) => { if (st.terrainAt(x, z) > land) return false; const p = st.project(x, z); if (!p) return true; if (ti && p.s > ti.s0 - 6 && p.s < ti.s1 + 6 && Math.abs(p.lat) < ICE.w + 1) return false; return !(C.avoid && C.avoid.some(([a, b]) => p.s > a && p.s < b)); };
  const yAt = (x, z) => Math.max(st.heightAt(x, z), iceY) + 0.04;
  const segs = [], sys = [];
  // one fracture: steps of CRACK.step metres, the direction wandering, branching now and then; its tip runs at
  // v0 / (1 + L / Lc) from where it started (fast, then slowing), so it reaches L metres at tau0 + (L + L^2 / 2Lc) / v0
  const grow = (x, z, dir, len, tau0, v0, w0, depth) => {
    for (let L = 0; L < len; L += CRACK.step) {
      dir += R.range(-0.2, 0.2);
      const nx = x + Math.sin(dir) * CRACK.step, nz = z + Math.cos(dir) * CRACK.step;
      if (!ok(nx, nz)) return;
      const tA = tau0 + (L + L * L / (2 * CRACK.Lc)) / v0, L2 = L + CRACK.step, tB = tau0 + (L2 + L2 * L2 / (2 * CRACK.Lc)) / v0;
      segs.push([x, z, nx, nz, yAt(x, z), yAt(nx, nz), tA, tB, w0 * (1 - 0.6 * L / len)]);
      x = nx; z = nz;
      if (depth < 3 && L > 3 && R.chance([0.07, 0.05, 0.03][depth])) grow(x, z, dir + R.pick([-1, 1]) * R.range(0.35, 0.85), (len - L) * R.range(0.35, 0.7), tB, v0 / (1 + L / CRACK.Lc), w0 * 0.65, depth + 1);
    }
  };
  for (let s = C.s0 + R.range(0, C.gap || 60); s < C.s1; s += R.range(0.6, 1.4) * (C.gap || 60)) {
    const i = s / DS, side = R.chance(0.5) ? 1 : -1, onRoad = R.chance(0.25), d = onRoad ? R.range(0, half + 2) : R.range(half + 4, 30);
    const [x, z] = st.posAt(i, side, d); if (!ok(x, z)) continue;
    const a0 = segs.length, nArm = R.int(3, 6), base = R.f() * TAU, dirs = [], h = st.H[Math.round(i)];
    for (let k = 0; k < nArm; k++) dirs.push(base + k * TAU / nArm + R.range(-0.35, 0.35));
    // off the road, one arm makes for the road and runs on across it
    if (!onRoad) dirs[0] = h - side * Math.PI / 2 + R.range(-0.35, 0.35);
    dirs.forEach((dr, k) => grow(x, z, dr, !onRoad && k === 0 ? R.range(d + 18, d + 45) : R.range(12, 40), 0, CRACK.v0, R.range(0.14, 0.2), 0));
    // rings round the stress point: from one arm to the next at a radius, once the arms have got there
    for (const r of [R.range(2.2, 3.6), R.range(5.5, 8.5)]) dirs.forEach((dr, k) => {
      if (!R.chance(r < 4 ? 0.85 : 0.55)) return;
      const d2 = dirs[(k + 1) % nArm] + (k === nArm - 1 ? TAU : 0), n = Math.max(2, Math.round(Math.abs(d2 - dr) * r / 1.4)), t0 = (r + r * r / (2 * CRACK.Lc)) / CRACK.v0 + R.range(0.05, 0.25);
      let px = x + Math.sin(dr) * r, pz = z + Math.cos(dr) * r;
      for (let q = 1; q <= n; q++) {
        const a = lerp(dr, d2, q / n), rr = r * R.range(0.9, 1.1), qx = x + Math.sin(a) * rr, qz = z + Math.cos(a) * rr;
        if (ok(px, pz) && ok(qx, qz)) segs.push([px, pz, qx, qz, yAt(px, pz), yAt(qx, qz), t0 + (q - 1) * 0.06, t0 + q * 0.06, 0.09]);
        px = qx; pz = qz;
      }
    });
    if (segs.length > a0) sys.push({ a: a0, b: segs.length, trig: s - R.range(CRACK.ahead[0], CRACK.ahead[1]), x, z, t0: Infinity, end: Math.max(...segs.slice(a0).map(g => g[7])) + CRACK.open, done: false });
  }
  // each segment: a band of white shattered ice, a dark line of open water down its middle (12 vertices). Until its
  // tip gets there a segment is collapsed onto its start, so the whole lot is one mesh drawn once
  const n = segs.length, pos = new Float32Array(n * 36), cols = new Float32Array(n * 36), core = col(C.core || '#1f3642'), halo = col(C.halo || '#e8f1f4');
  for (let k = 0; k < n; k++) for (let q = 0; q < 12; q++) { const cc = q < 6 ? halo : core; cols.set([cc.r, cc.g, cc.b], k * 36 + q * 3); }
  const geo = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pa); geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const nrm = new Float32Array(n * 36); for (let q = 0; q < n * 12; q++) nrm[q * 3 + 1] = 1; geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const mesh = new THREE.Mesh(geo, MAT.vc); mesh.receiveShadow = true; mesh.frustumCulled = false; W.group.add(mesh);
  const v = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], quad = [0, 1, 2, 0, 2, 3];
  // draw segment k with its tip f of the way along and opened g of the way
  const put = (k, f, g) => {
    const s_ = segs[k], [x0, z0, x1, z1, y0, y1, , , w] = s_, ex = x0 + (x1 - x0) * f, ez = z0 + (z1 - z0) * f, ey = y0 + (y1 - y0) * f;
    const Lx = ex - x0, Lz = ez - z0, L = Math.hypot(Lx, Lz) || 1;
    [[w * (1.2 + 2 * g), 0], [w * g, 0.012]].forEach(([ww, dy], hh) => {
      const nx = -Lz / L * ww, nz = Lx / L * ww;
      v[0][0] = x0 - nx; v[0][1] = y0 + dy; v[0][2] = z0 - nz; v[1][0] = x0 + nx; v[1][1] = y0 + dy; v[1][2] = z0 + nz;
      v[2][0] = ex + nx * 0.35; v[2][1] = ey + dy; v[2][2] = ez + nz * 0.35; v[3][0] = ex - nx * 0.35; v[3][1] = ey + dy; v[3][2] = ez - nz * 0.35;
      for (let q = 0; q < 6; q++) pos.set(v[quad[q]], k * 36 + hh * 18 + q * 3);
    });
  };
  const collapse = (k) => { const s_ = segs[k]; for (let q = 0; q < 12; q++) pos.set([s_[0], s_[4], s_[1]], k * 36 + q * 3); };
  for (let k = 0; k < n; k++) collapse(k);
  // draw a whole system as it stands e seconds after it let go; returns whether anything is still moving
  const draw = (Y, e) => {
    let moving = false;
    for (let k = Y.a; k < Y.b; k++) { const s_ = segs[k]; if (e < s_[6]) { collapse(k); moving = true; continue; } const f = Math.min(1, (e - s_[6]) / (s_[7] - s_[6])), g = Math.min(1, (e - s_[6]) / CRACK.open); put(k, f, g); if (g < 1) moving = true; }
    return moving;
  };
  W.iceCracks = { sys, pa, n, draw, lo: Infinity, hi: -1,
    mark(Y) { this.lo = Math.min(this.lo, Y.a); this.hi = Math.max(this.hi, Y.b); },
    flush() { if (this.hi < 0) return; pa.updateRange.offset = this.lo * 36; pa.updateRange.count = (this.hi - this.lo) * 36; pa.needsUpdate = true; this.lo = Infinity; this.hi = -1; },
    reset(keep) { for (let k = 0; k < n; k++) collapse(k); for (const Y of sys) { Y.done = false; if (!keep) Y.t0 = Infinity; } pa.updateRange.offset = 0; pa.updateRange.count = -1; pa.needsUpdate = true; } };
};

/* ---------- runtime ---------- */
// the ice at the break and behind it whole again, and the break restarted for a car at s: the floor relag metres back
function iceRestart(ti, s, t) {
  const S = ti.S, f = s - ICE.relag;
  let p = 0; while (p < S.n && S.key[S.order[p]] <= f) p++;
  for (let q = p; q < S.n; q++) { const k = S.order[q]; if (S.tb[k] === S.tb[k]) { S.tb[k] = NaN; S.place(k, 0); } }
  ti.ptr = p; ti.live = ti.live.filter(k => S.tb[k] === S.tb[k]); ti.mesh.instanceMatrix.needsUpdate = true; ti.lumps.instanceMatrix.needsUpdate = true;
  ti.hist = []; ti.front = f; ti.lastS = s; ti.tCaught = null;
  if (s < ti.s0) ti.tEnter = null; else { ti.tEnter = t + ICE.grace; ti.floor0 = f; } // the floor waits while the car gets going
}
// a car put back on the road at s (a crash, the crane)
function iceRefreeze(s) { const ti = G.st && G.st.thinIce; if (ti && ti.S && ti.tEnter != null) iceRestart(ti, s, ti.now); }
function iceWhole(ti) { ti.tCaught = null; const S = ti.S; for (let k = 0; k < S.n; k++) if (S.tb[k] === S.tb[k]) { S.tb[k] = NaN; S.place(k, 0); } ti.mesh.instanceMatrix.needsUpdate = true; ti.lumps.instanceMatrix.needsUpdate = true; }
// a replay starting: the ice whole again, the break replayed from the live run's entry time and floor; the cracks
// redrawn from their own start times
function iceReplayStart(ti) {
  if (ti && ti.S) { iceWhole(ti); Object.assign(ti, { ptr: 0, live: [], front: -1e9, hist: [], lastS: null, catchUp: true }); }
  const K = G.W && G.W.iceCracks; if (K) K.reset(true);
}
// a new run: all the ice is whole again
function iceReset() {
  const ti = G.st && G.st.thinIce;
  if (ti && ti.S) { iceWhole(ti); Object.assign(ti, { ptr: 0, live: [], tEnter: null, front: -1e9, hist: [], lastS: null }); }
  const K = G.W && G.W.iceCracks; if (K) K.reset(false);
}
function iceStep(dt) {
  const W = G.W, st = G.st; if (!W || !st || G.state === 'paused' || G.state === 'title') return;
  if (!['run', 'countdown', 'finish', 'crash', 'replay'].includes(G.state)) return;
  // a car going down in the water: bubbles
  const cr = G.car; if (G.state === 'crash' && cr && cr.tumble && cr.tumble.sink != null && cr.tumble.t < 2.6 && R2.f() < dt * 9) splash(cr.x + (R2.f() - 0.5) * 2, cr.tumble.sink, cr.z + (R2.f() - 0.5) * 2, 0, 0, 2, 0.35);
  const ti = st.thinIce, K = W.iceCracks; if (!(ti && ti.S) && !K) return;
  const t = ownTime(), car = RV.on ? G.carMesh.root.position : flCarPos(), p = st.project(car.x, car.z, G.state === 'replay' ? -1 : G.car.hint), s = p ? p.s : null;
  // the clock went back: a new run (all whole again), or a replay, which rebuilds the ice on the live run's own timeline
  if (t < (iceStep.lastT || 0) - 0.5) { if (G.state === 'replay') iceReplayStart(ti); else iceReset(); }
  iceStep.lastT = t;
  // the cracks: a stress point lets go as the car comes within reach (its time kept for the replay), then spreads
  if (K) {
    for (const Y of K.sys) {
      if (Y.t0 === Infinity) { if (G.state !== 'replay' && s != null && s >= Y.trig && s < Y.trig + 120) { Y.t0 = t; const d = Math.hypot(Y.x - car.x, Y.z - car.z); if (AU.iceCrack && d < 90) AU.iceCrack(clamp(1 - d / 90, 0.25, 1)); } else continue; }
      if (Y.done) continue; const e = t - Y.t0; if (e < 0) continue;
      if (!K.draw(Y, e)) Y.done = true; K.mark(Y);
    }
    K.flush();
  }
  if (!ti || !ti.S) return;
  ti.now = t; ti.lastT = t;
  const S = ti.S;
  if (s == null || s < ti.s0 - 60 || s > ti.s1 + 60) return;
  // a replay shows a car put back as a jump backwards: restart the break there as the live run did
  if (G.state === 'replay' && ti.tEnter != null && ti.lastS != null && s < ti.lastS - 6) iceRestart(ti, s, t);
  ti.lastS = s;
  if (ti.tEnter == null) { if (s > ti.s0 + 1 && s < ti.s1) { ti.tEnter = t; ti.floor0 = ti.s0 - ICE.lag; ti.front = ti.floor0; ti.hist = []; } else return; }
  // the break: where the car was tau seconds ago (less d0), never behind the floor, never going back
  ti.hist.push(t, s); while (ti.hist.length > 4 && ti.hist[2] < t - ICE.tau) ti.hist.splice(0, 2);
  const follow = ti.hist[0] <= t - ICE.tau ? ti.hist[1] - ICE.d0 : -1e9, floor = ti.floor0 + (ti.vMin || ICE.vMin) * Math.max(0, t - ti.tEnter);
  ti.front = Math.max(ti.front, follow, floor);
  // the floor has caught the car (it is at its tail): the ice round it all goes at once, so it drops in instead of
  // climbing onto the floe ahead
  if (floor > s - 3 && G.state === 'run') ti.front = Math.max(ti.front, s + 6);
  // the car on broken ice: caught (the ice round it goes too, and from now it all sinks as one under the car)
  if (ti.tCaught == null && G.state === 'run' && p) { const k = ti.shardAt(s, p.lat); if (k >= 0 && S.tb[k] === S.tb[k] && t - S.tb[k] > 0) { ti.tCaught = t - Math.min(0.12, t - S.tb[k]); ti.front = Math.max(ti.front, s + 6); } }
  let broke = 0;
  // a replay's first frame: the ice the break had already taken is gone (sunk or floating), not still going
  if (ti.catchUp) { while (ti.ptr < S.n && S.key[S.order[ti.ptr]] <= ti.front - 12) { const k = S.order[ti.ptr++]; S.tb[k] = -1e9; S.place(k, 1e9); } ti.catchUp = false; ti.mesh.instanceMatrix.needsUpdate = true; ti.lumps.instanceMatrix.needsUpdate = true; }
  while (ti.ptr < S.n && S.key[S.order[ti.ptr]] <= ti.front) { const k = S.order[ti.ptr++]; S.tb[k] = t; ti.live.push(k); broke++; if (R2.f() < 0.12) splash(S.x[k], ti.waterY + 0.2, S.z[k], 0, 0, 4, 0.7); }
  if (ti.live.length) { ti.live = ti.live.filter(k => { const age = t - S.tb[k]; S.place(k, age); return age <= 4; }); ti.mesh.instanceMatrix.needsUpdate = true; ti.lumps.instanceMatrix.needsUpdate = true; }
  if (broke && t > ti.cue) { ti.cue = t + 0.13; if (AU.iceCrack) AU.iceCrack(clamp(1 - (s - ti.front) / 60, 0.25, 1)); if (AU.splash && R2.f() < 0.25) AU.splash(0.25); }
}

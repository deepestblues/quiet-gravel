/* ============================================================
   Trail mode maps: three open 520 m maps with obstacles the wheels can feel, and six flags each.
   The physics ground is exactly the rendered terrain (same triangles) plus obstacle shapes:
   boulders (domes), slabs (flat-topped ledges), logs (cylinders) and ramps (wedges).
   ============================================================ */
const TRAIL_SURF = {
  gravel: { mu: 0.9, rr: 0.025, sink: 0, col: null },
  rock: { mu: 1.05, rr: 0.015, sink: 0 },
  grass: { mu: 0.8, rr: 0.035, sink: 0.04 },
  dirt: { mu: 0.85, rr: 0.03, sink: 0.03 },
  mud: { mu: 0.5, rr: 0.1, sink: 0.2 },
  deep: { mu: 0.36, rr: 0.18, sink: 0.5 },
  sand: { mu: 0.62, rr: 0.08, sink: 0.14 },
  slick: { mu: 1.15, rr: 0.015, sink: 0 },
};
const TRAIL_SURF_IDX = Object.keys(TRAIL_SURF);
const TRAIL_MAPS = [
  { id: 'quarry', name: 'Old Quarry', biome: 'sierra', tod: 0, weather: 'clear', seed: 311,
    blurb: 'A terraced pit, spoil heaps and rock gardens. Ramps link the benches; the walls between them do not.',
    flags: ['Pit floor', 'Spoil heap', 'Rock garden', 'Slab stairs', 'North rim', 'Lower bench'] },
  { id: 'forest', name: 'Birch Hollow', biome: 'vale', tod: 1, weather: 'rain', seed: 812,
    blurb: 'Wet woods, a river with fords, bogs that swallow wheels and logs across every trail.',
    flags: ['Hilltop', 'Far bank', 'The bog', 'Log crossing', 'Old cabin', 'Ridge'] },
  { id: 'canyon', name: 'Red Canyon', biome: 'sierra', tod: 1, weather: 'clear', seed: 547,
    blurb: 'Soft sand washes between sandstone walls, grippy slickrock domes, ramps to jump and a mesa to climb.',
    flags: ['Dome top', 'Wash end', 'Mesa', 'Jump landing', 'Dune crest', 'Boulder field'],
    palette: { ground: ['#d29a6a', '#c98d5c', '#d9a77a', '#c28456', '#dcae82'], slope: '#a5603d', rock: ['#b5694a', '#a65d40', '#c07656'], dust: '#d9a57a' } },
];
const TRAIL_BY_ID = Object.fromEntries(TRAIL_MAPS.map(m => [m.id, m]));
const TSIZE = 260, TCELL = 2.5, TN = Math.round(TSIZE * 2 / TCELL); // half size, cell, cells per side

function buildTrailMap(def) {
  const R = rngTools(mulberry32(def.seed * 7919 + 3)), sd = def.seed;
  const B0 = BIOMES[def.biome], B = Object.assign({}, B0, def.palette || {});
  const VW = TN + 1, Hh = new Float32Array(VW * VW), Sf = new Uint8Array(TN * TN);
  const vx = (i) => -TSIZE + i * TCELL;
  const SI = (name) => TRAIL_SURF_IDX.indexOf(name);
  const M = { def, B, obs: [], obsHash: new Hash2(6), trees: [], treeHash: new Hash2(6), flags: [], water: null, rivers: [], group: new THREE.Group(), spawn: { x: 0, z: -200, yaw: 0 } };
  const paths = [];            // trails painted on the ground, with trees cleared
  const pits = [];             // mud pits
  let hf, surfAt;
  /* ---------- height and surface fields per map ---------- */
  if (def.id === 'quarry') {
    const cx = 0, cz = 40, Rp = 135, step = 5.5, bench = 22;
    const rampA = (lvl) => 0.6 + lvl * 1.9;           // each ramp sits at a different angle around the pit
    hf = (x, z) => {
      let h = 6 * fbm(x / 140, z / 140, sd, 3) + 2 * fbm(x / 40, z / 40, sd + 4, 2);
      const d = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx);
      if (d < Rp + 6) {
        // terraces: flat benches separated by steep walls; a ramp band smooths each wall
        const t = (Rp - d) / bench, lvl = Math.floor(t), frac = t - lvl;
        let drop = lvl * step;
        const wall = smoothstep(0.86, 1.0, frac);
        let ramp = 0; for (let L = 0; L < 6; L++) { const da = Math.abs(wrapA(a - rampA(L))); if (L === lvl) ramp = Math.max(ramp, smoothstep(0.16, 0.08, da)); }
        drop += step * lerp(wall, frac, ramp);
        if (d > Rp) drop *= smoothstep(Rp + 6, Rp, d);
        h -= drop + 1.2 * fbm(x / 25, z / 25, sd + 9, 2);
      }
      // spoil heap: a steep cone south-west of the pit
      const sh = Math.hypot(x + 150, z + 120); h += Math.max(0, 26 - sh * 0.62) + Math.max(0, 6 - sh * 0.1);
      return h;
    };
    surfAt = (x, z, slope) => slope > 0.85 ? 'rock' : Math.hypot(x - cx, z - cz) < Rp ? (slope > 0.45 ? 'rock' : 'gravel') : (fbm(x / 60, z / 60, sd + 2, 2) > 0.15 ? 'grass' : 'dirt');
    M.spawn = { x: 10, z: -215, yaw: 0 };
  } else if (def.id === 'forest') {
    // a river meanders east-west across the middle
    const rz = (x) => 18 * Math.sin(x / 70 + 1.3) + 10 * Math.sin(x / 31);
    hf = (x, z) => {
      let h = 15 * fbm(x / 160, z / 160, sd, 4) + 3 * fbm(x / 35, z / 35, sd + 5, 2);
      const hill = Math.hypot(x - 140, z - 150); h += Math.max(0, 22 - hill * 0.3);       // the big hill
      const ridge = Math.abs(z + 150 + 25 * Math.sin(x / 50)); h += Math.max(0, 9 - ridge * 0.35); // a ridge in the south
      const dr = Math.abs(z - rz(x)); h = lerp(h, -2.0, smoothstep(14, 4, dr));              // river valley
      for (const p of pits) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) h -= (1 - d / p.r) * 0.6; }
      return h;
    };
    M.rivers.push({ rz, w: 9, y: -1.15 });
    for (const [x, z, r, deep] of [[-60, -90, 12, false], [70, 70, 10, true], [-150, 120, 14, true], [180, -60, 9, false], [-20, 175, 11, false], [40, -170, 13, true]]) pits.push({ x, z, r, deep });
    surfAt = (x, z, slope) => {
      for (const p of pits) if (Math.hypot(x - p.x, z - p.z) < p.r) return p.deep && Math.hypot(x - p.x, z - p.z) < p.r * 0.65 ? 'deep' : 'mud';
      const dr = Math.abs(z - rz(x)); if (dr < 9) return 'mud';
      return slope > 0.7 ? 'rock' : 'grass';
    };
    M.spawn = { x: -200, z: -200, yaw: 0.8 };
  } else {
    // canyon: a winding sandy wash between tall sandstone walls, dunes outside, slickrock domes
    const wx = (z) => 40 * Math.sin(z / 85) + 18 * Math.sin(z / 37 + 0.7);
    hf = (x, z) => {
      const dw = Math.abs(x - wx(z));
      let h = 2.5 * Math.sin(x / 13 + z / 23) * Math.sin(z / 17 - x / 41) + 3 * fbm(x / 90, z / 90, sd, 3);      // dunes
      const wall = smoothstep(26, 40, dw); h += wall * (18 + 6 * fbm(x / 60, z / 60, sd + 1, 2));                 // canyon rims
      const mesa = Math.max(Math.abs(x + 150) / 45, Math.abs(z - 120) / 30); h += 24 * smoothstep(1.15, 0.95, mesa); // a mesa
      for (const [dx, dz, r, ht] of [[120, -120, 32, 9], [-140, -90, 26, 7], [160, 160, 22, 6]]) { const d = Math.hypot(x - dx, z - dz); if (d < r) h += ht * Math.cos(d / r * Math.PI / 2) ** 1.4; }
      return h;
    };
    surfAt = (x, z, slope) => {
      for (const [dx, dz, r] of [[120, -120, 32], [-140, -90, 26], [160, 160, 22]]) if (Math.hypot(x - dx, z - dz) < r) return 'slick';
      return slope > 0.6 ? 'rock' : 'sand';
    };
    M.spawn = { x: wx(-215), z: -215, yaw: 0 };
    M.wx = wx;
  }
  // sample the grid
  for (let j = 0; j <= TN; j++) for (let i = 0; i <= TN; i++) Hh[j * VW + i] = hf(vx(i), vx(j));
  const terrainAt = (x, z) => {
    const fx = (x + TSIZE) / TCELL, fz = (z + TSIZE) / TCELL;
    const i = clamp(Math.floor(fx), 0, TN - 1), j = clamp(Math.floor(fz), 0, TN - 1), u = clamp(fx - i, 0, 1), v = clamp(fz - j, 0, 1);
    const hA = Hh[j * VW + i], hB = Hh[j * VW + i + 1], hC = Hh[(j + 1) * VW + i + 1], hD = Hh[(j + 1) * VW + i];
    return v > u ? hA + u * (hC - hD) + v * (hD - hA) : hA + u * (hB - hA) + v * (hC - hB);
  };
  const slopeAt = (x, z) => { const e = 1.5, gx = (terrainAt(x + e, z) - terrainAt(x - e, z)) / (2 * e), gz = (terrainAt(x, z + e) - terrainAt(x, z - e)) / (2 * e); return Math.hypot(gx, gz); };
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const x = vx(i) + TCELL / 2, z = vx(j) + TCELL / 2; Sf[j * TN + i] = SI(surfAt(x, z, slopeAt(x, z))); }
  // trails: paths from the spawn to every flag, painted and cleared
  /* ---------- obstacles ---------- */
  const addObs = (o) => { o.r = o.r || Math.hypot(o.hx || 1, o.hz || 1); M.obs.push(o); M.obsHash.insert(o.x, o.z, o.bound || o.r + 0.5, o); return o; };
  const rock = (x, z, r, hs = 0.75) => addObs({ t: 'rock', x, z, r, hs, y0: terrainAt(x, z) - r * 0.15, bound: r });
  const slab = (x, z, hx, hz, yaw, ht) => addObs({ t: 'slab', x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, top: terrainAt(x, z) + ht, ht, bound: Math.hypot(hx, hz) });
  const log = (x, z, len, r, yaw) => addObs({ t: 'log', x, z, len, r, ax: Math.sin(yaw), az: Math.cos(yaw), yaw, y0: terrainAt(x, z) + r * 0.8, bound: len / 2 + r });
  const ramp = (x, z, hx, hz, yaw, ht) => addObs({ t: 'ramp', x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, ht, base: terrainAt(x, z), bound: Math.hypot(hx, hz) });
  const tree = (x, z, s, kind) => { const t = { x, z, r: 0.32 * s + 0.1, s, kind }; M.trees.push(t); M.treeHash.insert(x, z, t.r, t); return t; };
  const flag = (x, z, name) => M.flags.push({ x, z, y: terrainAt(x, z), name, id: M.flags.length });
  const clear = (x, z, r) => { for (const o of M.obs) if (Math.hypot(o.x - x, o.z - z) < r) o.dead = true; };
  if (def.id === 'quarry') {
    // rock gardens on the benches, a slab staircase, boulders around the rim
    for (let g = 0; g < 4; g++) { const a = 2.2 + g * 1.4, d = 135 - 22 * (g + 0.5), gx = Math.cos(a) * d, gz = 40 + Math.sin(a) * d;
      for (let k = 0; k < 26; k++) rock(gx + R.range(-11, 11), gz + R.range(-11, 11), R.range(0.35, 1.0)); }
    for (let k = 0; k < 7; k++) slab(-60 + k * 3.2, -30, 1.7, 3.0, Math.PI / 2, 0.32 + k * 0.32);
    for (let k = 0; k < 60; k++) { const a = R.range(0, TAU), d = R.range(140, 230); rock(Math.cos(a) * d, 40 + Math.sin(a) * d, R.range(0.4, 1.6)); }
    for (let k = 0; k < 90; k++) { const x = R.range(-250, 250), z = R.range(-250, 250); if (Math.hypot(x, z - 40) > 150 && Math.hypot(x + 150, z + 120) > 45) tree(x, z, R.range(0.8, 1.3), 'olive'); }
    flag(0, 40, 'Pit floor'); flag(-150, -120, 'Spoil heap'); { const a = 2.2 + 2 * 1.4, d = 135 - 22 * 2.5; flag(Math.cos(a) * d, 40 + Math.sin(a) * d, 'Rock garden'); }
    flag(-60 + 6 * 3.2, -30, 'Slab stairs'); flag(0, 40 + 150, 'North rim'); flag(Math.cos(0.6) * 124, 40 + Math.sin(0.6) * 124, 'Lower bench');
  } else if (def.id === 'forest') {
    const rz = M.rivers[0].rz;
    // trails: a loop and spurs, kept clear of trees
    const pts = [[-200, -200], [-120, -150], [-60, -90], [-10, -40], [30, rz(30)], [60, 40], [70, 70], [120, 120], [140, 150], [60, 175], [-20, 175], [-100, 150], [-150, 120], [-190, 40], [-170, -60], [-200, -200]];
    paths.push(pts); paths.push([[30, rz(30)], [120, -20], [180, -60], [200, -150], [120, -170], [40, -170]]);
    // dense woods off the trails
    const nearPath = (x, z, d) => paths.some(P2 => P2.some((p, k) => k < P2.length - 1 && segDist(x, z, p, P2[k + 1]) < d));
    for (let k = 0; k < 2600; k++) { const x = R.range(-255, 255), z = R.range(-255, 255);
      if (Math.abs(z - rz(x)) < 12 || nearPath(x, z, 6) || pits.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 3) || Math.hypot(x + 60, z - 120) < 22) continue;
      if (fbm(x / 50, z / 50, sd + 8, 2) < -0.25) continue; // clearings
      tree(x, z, R.range(0.8, 1.45), R.chance(0.6) ? 'decid' : 'pine'); }
    // fallen logs across the trails and log piles
    for (const P2 of paths) for (let k = 1; k < P2.length - 1; k += 1) { const [ax, az] = P2[k], [bx, bz] = P2[k + 1], t = R.range(0.3, 0.7), x = lerp(ax, bx, t), z = lerp(az, bz, t), yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2 + R.range(-0.3, 0.3);
      if (Math.abs(z - rz(x)) > 14) log(x, z, R.range(6, 8), R.range(0.22, 0.38), yaw); }
    for (let k = 0; k < 6; k++) { const x = -80 + k * 1.1, z = 40; log(x, z, 7, 0.3, 0.1); }
    for (let k = 0; k < 40; k++) rock(R.range(-250, 250), R.range(-250, 250), R.range(0.4, 1.3));
    flag(140, 150, 'Hilltop'); flag(60, rz(60) + 22, 'Far bank'); flag(-150, 120, 'The bog'); flag(-80 + 3, 40, 'Log crossing'); flag(-60, 120, 'Old cabin'); flag(0, -150, 'Ridge');
    M.cabin = { x: -60, z: 125 };
  } else {
    const wx = M.wx;
    // ramps on the wash floor, boulder field, rocks at the wall feet
    for (const z of [-140, -40, 60, 150]) ramp(wx(z), z, 2.2, 3.5, Math.atan2(wx(z + 1) - wx(z - 1), 2), 1.3);
    for (let k = 0; k < 70; k++) { const z = R.range(-200, 200); rock(wx(z) + R.range(-22, 22), z, R.range(0.35, 1.2)); }
    for (let k = 0; k < 50; k++) rock(60 + R.range(-18, 18), 60 + R.range(-18, 18), R.range(0.4, 1.3));
    for (let k = 0; k < 60; k++) { const x = R.range(-250, 250), z = R.range(-250, 250); if (Math.abs(x - wx(z)) > 45) tree(x, z, R.range(0.6, 1.0), 'scrub'); }
    flag(120, -120, 'Dome top'); flag(wx(225), 225, 'Wash end'); flag(-150, 120, 'Mesa'); flag(wx(60) , 60 + 16, 'Jump landing'); flag(170, 40, 'Dune crest'); flag(60, 60, 'Boulder field');
  }
  M.obs = M.obs.filter(o => !o.dead);
  // the flags stand on whatever is there
  /* ---------- physics queries ---------- */
  const _oq = [];
  const obsH = (x, z) => {
    let best = -1e9; M.obsHash.query(x, z, 0.1, _oq);
    for (const o of _oq) {
      const dx = x - o.x, dz = z - o.z;
      if (o.t === 'rock') { const d2 = dx * dx + dz * dz; if (d2 < o.r * o.r) best = Math.max(best, o.y0 + o.r * o.hs * Math.sqrt(1 - d2 / (o.r * o.r)) + o.r * 0.15); }
      else if (o.t === 'slab') { const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) best = Math.max(best, o.top); }
      else if (o.t === 'log') { const al = dx * o.ax + dz * o.az, pd = Math.abs(dx * o.az - dz * o.ax); if (Math.abs(al) < o.len / 2 && pd < o.r) best = Math.max(best, o.y0 + Math.sqrt(o.r * o.r - pd * pd)); }
      else if (o.t === 'ramp') { const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) best = Math.max(best, o.base + o.ht * (lz + o.hz) / (2 * o.hz)); }
    }
    return best;
  };
  M.terrainAt = terrainAt;
  M.h = (x, z) => Math.max(terrainAt(x, z), obsH(x, z));
  M.n = (x, z) => { const e = 0.3, gx = (M.h(x + e, z) - M.h(x - e, z)) / (2 * e), gz = (M.h(x, z + e) - M.h(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
  M.surfName = (x, z) => { const i = clamp(Math.floor((x + TSIZE) / TCELL), 0, TN - 1), j = clamp(Math.floor((z + TSIZE) / TCELL), 0, TN - 1); return TRAIL_SURF_IDX[Sf[j * TN + i]]; };
  M.surf = (x, z) => { if (obsH(x, z) > terrainAt(x, z) + 0.05) return TRAIL_SURF.rock; return TRAIL_SURF[M.surfName(x, z)]; };
  M.water = (x, z) => { for (const rv of M.rivers) if (Math.abs(z - rv.rz(x)) < rv.w / 2 + 1) return rv.y; return null; };
  const _tq = []; M.treesNear = (x, z, r) => M.treeHash.query(x, z, r, _tq);
  for (const f of M.flags) f.y = M.h(f.x, f.z);
  /* ---------- meshes ---------- */
  const tb = new Map(), c0 = new THREE.Color(), gcol = B.ground.map(c => col(c)), slopeC = col(B.slope), mudC = col(B.surf.mud || '#6b5a45').clone().multiplyScalar(0.8), deepC = col(B.surf.mud || '#6b5a45').clone().multiplyScalar(0.55);
  const pathC = col(def.id === 'forest' ? '#7d6a4e' : '#cdb48c'), sandC = col('#dcae82'), slickC = col('#c98b64'), rockC = col((B.rock || ['#999'])[0]);
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), pC = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const onPath = (x, z) => paths.some(P2 => P2.some((p, k) => k < P2.length - 1 && segDist(x, z, p, P2[k + 1]) < 2.4));
  const tri = (b, ax, ay, az, bx, by, bz, cx, cy, cz) => {
    pA.set(ax, ay, az); pB.set(bx, by, bz); pC.set(cx, cy, cz); e1.subVectors(pB, pA); e2.subVectors(pC, pA); e1.cross(e2).normalize();
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, sn = M.surfName(mx, mz);
    const nn = fbm(mx / 90, mz / 90, sd + 9, 2) * 0.5 + 0.5; c0.copy(gcol[clamp(Math.floor(nn * gcol.length), 0, gcol.length - 1)]);
    if (sn === 'mud') c0.copy(mudC); else if (sn === 'deep') c0.copy(deepC); else if (sn === 'sand') c0.lerp(sandC, 0.5); else if (sn === 'slick') c0.copy(slickC); else if (sn === 'rock') c0.lerp(rockC, 0.6);
    c0.lerp(slopeC, clamp((0.95 - Math.abs(e1.y)) * 2, 0, 0.6));
    if (paths.length && onPath(mx, mz)) c0.lerp(pathC, 0.7);
    const j = 1 + (hash2(Math.floor(mx * 3), Math.floor(mz * 3), sd) - 0.5) * 0.05;
    b.p.push(ax, ay, az, bx, by, bz, cx, cy, cz); for (let q = 0; q < 3; q++) b.c.push(c0.r * j, c0.g * j, c0.b * j);
  };
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
    const k = Math.floor(i / 26) * 1000 + Math.floor(j / 26); let b = tb.get(k); if (!b) { b = new Batch(); tb.set(k, b); }
    const x0 = vx(i), z0 = vx(j), x1 = x0 + TCELL, z1 = z0 + TCELL, hA = Hh[j * VW + i], hB = Hh[j * VW + i + 1], hC = Hh[(j + 1) * VW + i + 1], hD = Hh[(j + 1) * VW + i];
    tri(b, x0, hA, z0, x0, hD, z1, x1, hC, z1); tri(b, x0, hA, z0, x1, hC, z1, x1, hB, z0);
  }
  for (const b of tb.values()) { const m = new THREE.Mesh(b.geometry(), MAT.vc); m.receiveShadow = true; M.group.add(m); }
  // scenery batches
  const sb = new Map(), getB = (x, z) => { const k = Math.floor(x / 60) * 1000 + Math.floor(z / 60); let b = sb.get(k); if (!b) { b = new Batch(); sb.set(k, b); } return b; };
  for (const o of M.obs) {
    const b = getB(o.x, o.z);
    if (o.t === 'rock') b.add(P.dodec, mkMat(o.x, o.y0 + o.r * 0.15, o.z, hash2(o.x | 0, o.z | 0, 3) * TAU, o.r, o.r * o.hs, o.r), col(R.pick(B.rock)), 0.06, R.f);
    else if (o.t === 'slab') b.add(P.box, mkMat(o.x, o.top - o.ht - 0.3, o.z, o.yaw, o.hx * 2, o.ht + 0.3, o.hz * 2), col(R.pick(B.rock)), 0.05, R.f);
    else if (o.t === 'log') { const [sx, sz] = [o.x - o.ax * o.len / 2, o.z - o.az * o.len / 2]; b.add(P.cyl8, mkMat(sx, o.y0, sz, o.yaw, o.r, o.len, o.r, Math.PI / 2), col(B.trunk || '#6b5a48'), 0.08, R.f); }
    else if (o.t === 'ramp') { b.add(P.box, mkMat(o.x, o.base - 0.4, o.z, o.yaw, o.hx * 2, 0.4, o.hz * 2), col('#8a6a4a')); rampMesh(M.group, o); }
  }
  for (const t of M.trees) {
    const b = getB(t.x, t.z), y = terrainAt(t.x, t.z) - 0.15, s = t.s * 1.15, ry = hash2(t.x | 0, t.z | 0, 5) * TAU;
    if (t.kind === 'pine') { b.add(P.cyl5, mkMat(t.x, y, t.z, 0, 0.17 * s, 1.4 * s, 0.17 * s), col(B.trunk)); const c = col(R.pick(B.tree)); b.add(P.cone6, mkMat(t.x, y + s, t.z, ry, 1.55 * s, 3.2 * s, 1.55 * s), c, 0.06, R.f); b.add(P.cone6, mkMat(t.x, y + 2.6 * s, t.z, ry + 0.5, 1.1 * s, 2.6 * s, 1.1 * s), c, 0.06, R.f); }
    else if (t.kind === 'scrub') { b.add(P.ico, mkMat(t.x, y + 0.5 * s, t.z, ry, 1.1 * s, 0.8 * s, 1.1 * s), col('#8f8a5a'), 0.08, R.f); }
    else { b.add(P.cyl5, mkMat(t.x, y, t.z, 0, 0.16 * s, 2.2 * s, 0.16 * s), col(B.trunk)); b.add(P.ico, mkMat(t.x, y + 2.9 * s, t.z, ry, 1.7 * s, 1.6 * s, 1.7 * s), col(R.pick(B.tree)), 0.08, R.f); }
  }
  if (M.cabin) { const b = getB(M.cabin.x, M.cabin.z), y = terrainAt(M.cabin.x, M.cabin.z); b.add(P.box, mkMat(M.cabin.x, y - 0.3, M.cabin.z, 0.3, 6, 3.4, 8), col('#7d6a52')); b.add(P.roof, mkMat(M.cabin.x, y + 3.1, M.cabin.z, 0.3, 6.8, 2.2, 8.8), col('#5a4a3c')); M.trees.push({ x: M.cabin.x, z: M.cabin.z, r: 4.6, s: 0 }); M.treeHash.insert(M.cabin.x, M.cabin.z, 4.6, M.trees[M.trees.length - 1]); }
  for (const b of sb.values()) { if (b.empty) continue; const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.receiveShadow = true; M.group.add(m); }
  // river water: a ribbon along the meander
  for (const rv of M.rivers) {
    const pos = [], idx = [], cols = 4;
    for (let x = -TSIZE, r = 0; x <= TSIZE; x += 4, r++) { const z = rv.rz(x), z2 = rv.rz(x + 0.5), tx = 0.5, tz = z2 - z, tl = Math.hypot(tx, tz), nx = -tz / tl, nz = tx / tl;
      for (let c = 0; c < cols; c++) { const u = (c / (cols - 1)) * 2 - 1; pos.push(x + nx * u * (rv.w / 2 + 1), rv.y, z + nz * u * (rv.w / 2 + 1)); }
      if (x > -TSIZE) for (let c = 0; c < cols - 1; c++) { const a = (r - 1) * cols + c; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const wm = new THREE.MeshPhongMaterial({ color: '#5d7f86', specular: '#d8ecff', shininess: 55, flatShading: true, transparent: true, opacity: 0.84, side: THREE.DoubleSide });
    M.waterMat = wm; const water = new THREE.Mesh(g, wm); M.group.add(water); M.waterGeo = { g, base: g.attributes.position.array.slice() };
  }
  // flags: a pole and a cloth that flutters
  M.flagMeshes = M.flags.map(f => {
    const grp = new THREE.Group(); grp.position.set(f.x, f.y, f.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), new THREE.MeshStandardMaterial({ color: '#efe6d2', flatShading: true })); pole.position.y = 2.1; pole.castShadow = true; grp.add(pole);
    const cg = new THREE.PlaneGeometry(1.6, 1.0, 6, 3); cg.translate(0.8, 0, 0);
    const cloth = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: '#d0673c', emissive: '#d0673c', emissiveIntensity: 0.15, flatShading: true, side: THREE.DoubleSide })); cloth.position.y = 3.6; cloth.castShadow = true; grp.add(cloth);
    M.group.add(grp); return { grp, cloth, base: cg.attributes.position.array.slice() };
  });
  M.dispose = () => M.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(MAT).includes(o.material)) o.material.dispose(); });
  return M;
}
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz; let t = L2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / L2 : 0; t = clamp(t, 0, 1); return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)); }
// a wooden wedge for the ramps
function rampMesh(group, o) {
  const g = new THREE.BufferGeometry(), hx = o.hx, hz = o.hz, h = o.ht;
  const v = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, hz], [hx, h, hz]];
  const f = [[0, 3, 4], [0, 4, 5], [0, 5, 1], [1, 5, 2], [3, 2, 5], [3, 5, 4], [0, 1, 2], [0, 2, 3]];
  const pos = []; for (const t of f) for (const k of t) pos.push(...v[k]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#9a7652', flatShading: true, side: THREE.DoubleSide, roughness: 0.85 }));
  m.position.set(o.x, o.base, o.z); m.rotation.y = o.yaw; m.castShadow = true; m.receiveShadow = true; group.add(m);
}

/* ============================================================
   Meltdown: an obstacle course for online races only (Hanno, 2026-12-11: "a wipeout type of map, like a Fall Guys
   mission ... more industrial ... lava, or spikes: you get incinerated"). A foundry on a lake of lava: 3.3 km of steel
   causeway and ten obstacles in a row, every one of them run by the race's clock (worksTime), so every screen in the
   room has the ball, the arm and the hatch in the same place at the same moment:
     balls    wrecking balls swinging across the causeway        doors    two walls of doors: some burst, some are steel
     sweep    a round platform with a sweeper bar turning           flames   vents in the road that erupt in turn
     hammer   a jump with a hammer swinging through its flight     press    hydraulic presses slamming down in a wave
     bumpers  a pinball field between two strips of spikes          plates   hatches that open in a wave down the road
     discs    two turntables turning opposite ways, a jump between them    fan     a jump through a turning fan
   Everything big that swings obliterates the car at a touch (mdSmash: the balls, the sweeper, the hammers, the fan). The
   bumpers, posts and steel doors shove it (mdKnock), and the lava beside the causeway does the rest; hit faster than
   MD.hard, they crash it too. The presses, flames and spikes crash it (movers: g4_extras).
   Falling off is into the lava: the drawn map's water (gen.at.water, lava: true), with fire for the splash ('Incinerated').
   A fall on a platform, the hatches or a jump puts the car back at that obstacle's start (mdBack, from safeSpot).
   Its floors (the round platform, the turntables, the hatches, the arenas) are ground the stage's heightAt doesn't have:
   mdFloor wraps it (as TRAFFIC.ground does for its ramps) and st.sideRoadAt makes them road (grip, progress, no cuts).
   Every prop is a Blender model (c9_meltdown_models, tools/meltdown_models.py); a missing one draws as a grey box.
   Only in online races: the stage is in no campaign, board, daily or random pool (mpOnly in g0_stages).
   ============================================================ */

// its region: a foundry's slag and steel under a smoky sky, the lava's glow from below (not offered for random stages)
BIOMES.foundry = {
  key: 'foundry', name: 'Foundry', desc: 'Steel causeways over a lake of lava', noRandom: true,
  ground: ['#4a4440', '#524a44', '#443f3b', '#57504a', '#4d4743'],
  slope: '#3a3431', shoulder: '#5d5650',
  surf: { tarmac: '#4c4b4c', gravel: '#6a625a', mud: '#5a4a3e', snow: '#d0d3d3' },
  tree: ['#6b6a52', '#5f5f4a'], cypress: ['#4f5544'], trunk: '#6a6460',
  bush: ['#5f5c4a', '#69654f'],
  rock: ['#3e3a37', '#2f2c2a'], wall: ['#7a746c', '#6d675f'],
  house: ['#8a8278', '#7a7268', '#958d80', '#6f6a62'], roof: ['#3e4245', '#4a4d4f', '#6a3a2a'], door: '#2f3438',
  fence: '#3c3a38', hay: '#b88a4a', cone: '#e07a3c', tuft: '#6a6650', snowcap: '#ffffff',
  spect: ['#e07a3c', '#f2c230', '#e8e4da', '#2f5f8a', '#c8382c', '#2a2824', '#3d6b52'],
  car: { body: '#f2c230', stripe: '#2a2824' },
  dust: '#7a7068', precip: 'rain', treeKind: 'decid',
  sky: { day: '#c9b8a4', golden: '#e08a4e', night: '#1a1214' },
  light: { day: { sun: 1.0, hemi: 0.8, bounce: '#b0582a', bounceK: 0.75, sat: 1.1, con: 1.1 }, golden: { exp: 1.05, sat: 1.08, bounce: '#c0602a' }, night: { hemi: 1.4, exp: 1.25, bounce: '#ff6a20' } },
  zones: [['field', 1]], village: 0,
  surfaces: [['tarmac', 1]], relief: 1,
  off: { name: 'off', mu: 0.74, B: 6.0, C: 1.34, roll: 150, loose: 1 },
  palette: ['#4a4440', '#ff6a1a', '#4c4b4c', '#f2c230'],
};

// the course as a walk: ['S', m] straight, ['L' | 'R', radius, degrees] a bend, ['M', name] where a section starts.
// Every obstacle stands on a straight, laid out in metres from its mark (MD)
const MD_ROUTE = [ // (Hanno, 2026-12-11: bends between everything, no straight much over 100-250 m, nothing to drive straight through)
  ['S', 110],
  ['M', 'balls'], ['S', 30], ['L', 55, 45], ['S', 25], ['R', 55, 90], ['S', 25], ['L', 55, 45], ['S', 40],
  ['R', 40, 60], ['S', 30], ['L', 40, 60], ['S', 30],
  ['M', 'sweep'], ['S', 116],
  ['L', 40, 90], ['S', 30], ['R', 35, 70], ['S', 40],
  ['M', 'hammer'], ['S', 150],
  ['R', 50, 70], ['S', 25],
  ['M', 'flames'], ['L', 50, 50], ['S', 15], ['R', 50, 100], ['S', 15], ['L', 50, 50], ['S', 25],
  ['M', 'doors'], ['S', 150],
  ['L', 45, 90], ['S', 30], ['R', 45, 60], ['S', 30],
  ['M', 'press'], ['S', 40], ['R', 70, 40], ['S', 30], ['L', 70, 40], ['S', 40],
  ['R', 40, 90], ['S', 35],
  ['M', 'bumpers'], ['S', 170],
  ['L', 50, 60], ['S', 20], ['R', 50, 60], ['S', 30],
  ['M', 'plates'], ['S', 160],
  ['R', 45, 90], ['S', 30], ['L', 40, 60], ['S', 30],
  ['M', 'discs'], ['S', 120],
  ['L', 45, 90], ['S', 40], ['R', 40, 70], ['S', 40],
  ['M', 'fan'], ['S', 130],
  ['M', 'home'], ['L', 60, 30], ['S', 100],
];
// the walk into control points (x east, z south; heading 0 north, a right bend turns it clockwise), the marks, the length,
// and the dry ground: the start and finish plazas, and islands off the causeway for the foundry's buildings
const MD_R = (() => {
  let x = 0, z = 0, h = 0, s = 0; const path = [[0, 0, 0]], at = {}, seg = [];
  const put = () => path.push([+x.toFixed(2), +z.toFixed(2), 0]);
  for (const r of MD_ROUTE) {
    if (r[0] === 'M') { at[r[1]] = s; continue; }
    if (r[0] === 'S') { const n = Math.max(1, Math.round(r[1] / 20)); seg.push({ s0: s, s1: s + r[1], x, z, h }); for (let k = 0; k < n; k++) { x += Math.sin(h) * r[1] / n; z -= Math.cos(h) * r[1] / n; put(); } s += r[1]; continue; }
    const [, rad, deg] = r, sg = r[0] === 'R' ? 1 : -1, a = deg * Math.PI / 180, n = Math.max(3, Math.ceil(rad * a / 8)), da = sg * a / n, ch = 2 * rad * Math.sin(a / n / 2);
    for (let k = 0; k < n; k++) { x += Math.sin(h + da / 2) * ch; z -= Math.cos(h + da / 2) * ch; h += da; put(); }
    s += rad * a;
  }
  // islands for the buildings: every ~85 m, either side, clear of the causeway; dropped where they would sit on the road
  const near = (px, pz, r) => { for (let k = 0; k < path.length - 1; k++) { const [ax, az] = path[k], [bx, bz] = path[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1); if (Math.hypot(px - ax - dx * t, pz - az - dz * t) < r) return true; } return false; };
  // the obstacles with floors wider than the causeway (MD's round platform, arenas and turntables) keep the islands further off,
  // so a car thrown off one lands in the lava, never on an island's bank
  const wide = [['sweep', -30, 110], ['doors', 0, 155], ['bumpers', 0, 175], ['discs', -25, 140]], wideAt = (s) => wide.some(([nm, a, b]) => s > at[nm] + a && s < at[nm] + b);
  const dry = [];
  for (const g of seg) for (let u = 30; u < g.s1 - g.s0 - 20; u += 85) for (const side of [1, -1]) {
    const lat = side * (34 + ((u * 7) % 9)), r = 15 + ((u * 3) % 5); // left of a heading h is (-cos h, -sin h)
    const px = g.x + Math.sin(g.h) * u - Math.cos(g.h) * lat, pz = g.z - Math.cos(g.h) * u - Math.sin(g.h) * lat;
    if (!near(px, pz, r + 9) && !(wideAt(g.s0 + u) && near(px, pz, r + 34))) dry.push([+px.toFixed(1), +pz.toFixed(1), r]);
  }
  return { path, at, len: s, dry };
})();
// each obstacle, in metres from its section's mark (u along, v across: + to the left) and seconds
const MD = {
  half: 5,                      // the causeway's half-width
  lift: 0.05,                   // the floors' tops: level with the road's surface (its heightAt is 0.05 over its centre line)
  show: 0.14,                   // and where they are drawn: over the road ribbon (which the depth offset pulls forward)
  lava: -2.4, bed: 3.2,         // the lava's surface below the road, and how deep the ground under it lies
  balls: { u: [22, 68, 112, 150, 195, 245], L: 13.6, piv: 16, r: 2.3, T: 3.6, A: 0.95, ph: 1.15 },
  sweep: { u: 38, R: 26, hub: 2.6, arm: 25.5, w: 0.6, top: 1.5, n: 2, om: 0.5 },
  hammer: { kick: 60, gap: 18, air: { u: 69, L: 15, piv: 17.6, T: 3.2, A: 0.9, ph: 0 }, ground: [{ u: 102, L: 12, piv: 13.9, T: 2.8, A: 0.95, ph: 0.4 }, { u: 126, L: 12, piv: 13.9, T: 2.8, A: 0.95, ph: 2.1 }], r: 1.6, len: 4.4 },
  flames: { u: [16, 40, 64, 88, 112, 136, 160, 184, 208], v: [0, 2.6, -2.6, 0, -2.8, 2.8, 0, 2.4, -2.4], T: 3.2, on: [0.66, 0.84], warn: 0.2, r: 1.1 },
  doors: { u0: 15, u1: 140, half: 16, walls: [55, 105], n: 6, w: 4.4, post: 0.8, h: 3.6, burst: [3, 2] },
  press: { u: [22, 62, 100, 140, 182], T: 4.0, hx: 6.4, hz: 2.6, hy: 1.1, top: 7.5, ph: 0.16, col: 7.6 },
  bumpers: { u0: 10, u1: 165, half: 17, r: 1.4, kick: 12, rows: [[28, [-10, 10]], [45, [-14, -5, 5, 14]], [65, [-10, 0, 10]], [85, [-14, -5, 5, 14]], [105, [-10, 0, 10]], [125, [-14, -5, 5, 14]], [145, [-9, 0, 9]]] },
  plates: { u0: 16, u1: 146, n: 8, hw: 5.2, T: 5, step: 1.0, open: 1.6, ramp: 0.25 },
  discs: { a: { u: 25, r: 19.5, om: 0.32 }, kick: 58, gap: 10, b: { u: 88, r: 19.5, om: -0.32, posts: 3, pr: 11, prad: 0.9 } },
  fan: { kick: 50, gap: 24, u: 62, hub: 7.5, len: 10.2, root: 1.3, w: 1.1, th: 0.35, om: 1.3, n: 3 },
  hard: 15,                     // a knock closing faster than this (m/s, 54 km/h) is a crash
  len: { balls: 293, sweep: 116, hammer: 150, flames: 230, doors: 150, press: 208, bumpers: 170, plates: 160, discs: 120, fan: 130 },
  // back here after a fall (mdBack): from inside an obstacle to just before it
  back: [['sweep', 0, 70], ['hammer', 40, 150], ['plates', 0, 150], ['discs', 0, 120], ['fan', 30, 80]],
};
MD.at = MD_R.at;
// the stage's own gen: a drawn map with its kickers, gaps and the lava (g0_stages takes it as it is)
const MD_GEN = (() => {
  const A = MD_R.at, end = MD_R.len;
  const gaps = [
    { s: A.hammer + MD.hammer.kick, len: MD.hammer.gap },
    { s: A.plates + MD.plates.u0, len: MD.plates.u1 - MD.plates.u0 },
    { s: A.discs + MD.discs.kick, len: MD.discs.gap },
    { s: A.fan + MD.fan.kick, len: MD.fan.gap },
  ].map(g => ({ s: Math.round(g.s / 2) * 2, len: Math.round(g.len / 2) * 2 })); // kicks and gaps on whole 2 m samples
  return {
    landmarks: 'meltdown', half: MD.half, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 160, cell: 4, startIdx: 40, groupB: false,
    path: MD_R.path,
    at: {
      surf: [[0, 'tarmac']],
      kick: [{ s: gaps[0].s, h: 1.6, L: 24 }, { s: gaps[2].s, h: 1.2, L: 12 }, { s: gaps[3].s, h: 2.0, L: 26 }],
      // the fan's landing: from 1.6 m up at the far side easing down to the road, so a fast car lands on a slope
      lift: [{ s0: gaps[3].s + gaps[3].len, s1: gaps[3].s + gaps[3].len + 44, h: 1.6, rin: 0, rout: 44 }],
      gap: gaps,
      // lava beyond the causeway's edge from the start plaza to the finish plaza, under every gap; dry islands for the buildings
      water: { y: MD.lava, bed: MD.bed, color: '#ff5a14', spec: '#ffb070', sheet: true, lava: true, msg: 'Incinerated',
        bands: [{ s0: 120, s1: end - 30, d: MD.half + 1.4 }], open: gaps.map(g => [g.s - 1, g.s + g.len + 1]), dry: MD_R.dry },
      noPeople: [[140, end - 90]],
    },
  };
})();

/* ---------- models ---------- */
const MELTL = { raw: typeof MDM_RAW !== 'undefined' ? MDM_RAW : {}, got: {} };
const _mdGrey = new THREE.Color('#7a7672');
// a model into batch b through matrix m (or a grey box of size fb [sx, sy, sz] where the model is missing)
function mdPut(b, name, m, fb, tint = 1) {
  if (MELTL.raw[name]) { dkPut(b, name, m, null, tint, MELTL); return; }
  if (fb) b.add(P.box, m.clone().multiply(new THREE.Matrix4().makeScale(fb[0], fb[1], fb[2])), _mdGrey);
}
// a model as a mesh of its own (what moves), its origin the model's
function mdMesh(name, fb) { const b = new Batch(); mdPut(b, name, new THREE.Matrix4(), fb); const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.receiveShadow = true; return m; }

/* ---------- the lava ---------- */
// a tileable picture of lava: glowing cracks between dark crust, from a few octaves of value noise on a torus
function mdLavaTex() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N);
  const vn = (x, y, p, sd) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (a, b) => { const v = Math.sin(((a % p + p) % p) * 127.1 + ((b % p + p) % p) * 311.7 + sd * 74.7) * 43758.5453; return v - Math.floor(v); }, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), sx), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), sx), sy); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let n = 0, a = 0.5, f = 4; for (let o = 0; o < 5; o++) { n += a * vn(x / N * f, y / N * f, f, o); a *= 0.5; f *= 2; }
    const ridge = 1 - Math.abs(n * 2 - 1.04) * 2.2, hot = clamp(ridge, 0, 1) ** 2.2, k = (y * N + x) * 4;
    im.data[k] = 70 + 185 * Math.min(1, hot * 1.4 + 0.1); im.data[k + 1] = 18 + 200 * hot ** 1.6; im.data[k + 2] = 8 + 90 * hot ** 3; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* ---------- the build ---------- */
// a section's frame: its mark's point on the road, forward f and left l, and the road's height there
function mdFrame(st, name) { return mdFrameS(st, MD.at[name]); }
// the frame at s metres along the road (a ball or a press on a bend: its own stretch's heading)
function mdFrameS(st, s0) {
  const i = Math.round(s0 / DS), h = st.H[i];
  return { i, s: s0, x: st.X[i], z: st.Z[i], y: st.Y[i], h, fx: Math.sin(h), fz: Math.cos(h), lx: Math.cos(h), lz: -Math.sin(h),
    p(u, v = 0) { return [this.x + this.fx * u + this.lx * v, this.z + this.fz * u + this.lz * v]; },
    loc(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.fx + dz * this.fz, dx * this.lx + dz * this.lz]; } };
}
LANDMARKS.meltdown = (c) => {
  mdHooks();
  const { W, st, getB, addBox, addCircle, occAdd } = c, half = MD.half, Y0 = st.Y[0];
  const F = {}; for (const k of Object.keys(MD.at)) F[k] = mdFrame(st, k);
  const M = W.md = { F, posts: [], balls: [], arms: null, hammers: [], doors: [], bumpers: [], plates: [], discs: [], fan: null, flames: [], press: [], hits: new Map(), seed: -1 };
  const put = (name, x, y, z, yaw, fb, s = 1) => mdPut(getB(x, z), name, mkMat(x, y, z, yaw, s, s, s), fb);
  const glow = (x, y, z, yaw, sx, sy, sz, hex) => getB(x, z, true).add(P.box, mkMat(x, y, z, yaw, sx, sy, sz), col(hex));
  // the lava's surface: the water sheet with the lava's own material, flowing slowly
  const tex = mdLavaTex(); tex.repeat.set(160, 160);
  const lm = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff }); M.lavaMat = lm; M.lavaTex = tex;
  W.group.traverse(o => { if (o.isMesh && o.material === W.seaMat) o.material = lm; });
  for (const g of st.gaps) g.back = true; // a fall at a jump or the hatches: back to its run-up, never past it (gapSafeIdx)
  const floors = M.floors = [];  // ground of its own: { kind, f (frame), u0, u1, hw } rectangles, { kind 'disc', x, z, r } circles
  // the causeway: its sides down into the lava, a hazard stripe along each edge (not where a floor covers the road)
  const onAnyFloor = (i) => { const s = i * DS; return [['sweep', MD.sweep.u - MD.sweep.R, MD.sweep.u + MD.sweep.R], ['doors', MD.doors.u0, MD.doors.u1], ['bumpers', MD.bumpers.u0, MD.bumpers.u1], ['discs', MD.discs.a.u - MD.discs.a.r, MD.discs.a.u + MD.discs.a.r], ['discs', MD.discs.b.u - MD.discs.b.r, MD.discs.b.u + MD.discs.b.r]].some(([nm, a, b]) => s > MD.at[nm] + a - 1 && s < MD.at[nm] + b + 1); };
  for (let i = 2; i < st.N - 2; i += 2) {
    if (st.gaps.some(g => i >= g.a - 1 && i < g.b + 1) || onAnyFloor(i) || onAnyFloor(i + 2)) continue;
    const s = i * DS, dryEnd = s < 120 || s > MD_R.len - 30; if (dryEnd) continue;
    for (const sd of [1, -1]) { const [x, z] = st.posAt(i + 1, sd, half + 0.55), y = (st.Y[i] + st.Y[i + 2]) / 2;
      getB(x, z).add(P.box, mkMat(x, MD.lava - 1, z, st.H[i + 1], 1.1, y - MD.lava + 0.9, DS * 2.04), col('#5d5852'));
      getB(x, z).add(P.box, mkMat(x, y - 0.02, z, st.H[i + 1], 1.1, 0.14, DS * 2.04), col((i >> 1) % 2 ? '#f2c230' : '#2a2824')); }
  }
  /* --- the wrecking balls: a gantry over the causeway for each, its ball on a chain swinging across --- */
  { const B = MD.balls;
    B.u.forEach((u, k) => {
      const f = mdFrameS(st, MD.at.balls + u); u = 0; const [x, z] = f.p(0), y = f.y + B.piv; put('md_gantry', x, f.y, z, f.h, [20, 1, 1.4]);
      for (const sd of [1, -1]) { const [px, pz] = f.p(u, sd * 10.5); addBox(px, pz, 0.9, 0.9, f.h, 'gantry'); occAdd(px, pz, 2); }
      const g = new THREE.Group(), m = mdMesh('md_ball', [2 * B.r, 2 * B.r, 2 * B.r]); g.add(m); g.position.set(x, y, z); W.group.add(g);
      M.balls.push({ g, x, y, z, k, f, u, om: TAU / B.T, A: B.A, ph: k * B.ph, L: B.L, r: B.r });
    }); }
  /* --- the sweeper: a round steel platform, a hub, four padded arms --- */
  { const S = MD.sweep, f = F.sweep, [x, z] = f.p(S.u), y = f.y + MD.lift;
    put('md_platform', x, f.y + MD.show, z, f.h, [2 * S.R, 0.4, 2 * S.R]); // (its hub shoves, mdCheck: no crash)
    const m = mdMesh('md_sweeper', [2 * S.arm, S.top, 2 * S.w]); m.position.set(x, y, z); W.group.add(m);
    M.arms = { m, x, y, z, ...S }; floors.push({ kind: 'disc', x, z, r: S.R, y, i: f.i + S.u / DS }); }
  /* --- the hammer: one swinging through the jump's flight, two across its landing --- */
  { const Hm = MD.hammer, f = F.hammer;
    for (const q of [Hm.air, ...Hm.ground]) {
      const [x, z] = f.p(q.u), y = f.y + q.piv; put(q === Hm.air ? 'md_hframe_l' : 'md_hframe', x, f.y, z, f.h, [22, 1, 1.4]);
      const g = new THREE.Group(), m = mdMesh(q === Hm.air ? 'md_hammer_l' : 'md_hammer', [Hm.r * 2, q.L, Hm.len]); g.add(m); g.position.set(x, y, z); W.group.add(g);
      M.hammers.push({ g, x, y, z, f, L: q.L, om: TAU / q.T, A: q.A, ph: q.ph, r: Hm.r, len: Hm.len });
    } }
  /* --- the flame vents --- */
  { const Fl = MD.flames, f0 = F.flames;
    Fl.u.forEach((u, k) => {
      const i = Math.round((f0.s + u) / DS), [x, z] = st.posAt(i, 1, Fl.v[k]), y = st.Y[i], h = st.H[i];
      put('md_vent', x, y + 0.02, z, h, [2.6, 0.08, 2.6]);
      const fm = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 7, 9, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      W.group.add(fm); const o = { x, y, z, h, ph: (k * 0.29) % 1, mesh: fm };
      M.flames.push(o);
      W.movers = W.movers || [];
      W.movers.push({ mesh: fm, msg: 'Incinerated', mat: 'fire', box: { hx: Fl.r, hy: 2.5, hz: Fl.r }, pose: (t) => mdFlameOn(o, t) ? { x, y, z, ry: h } : null });
    }); }
  /* --- the doors: two walls across a wide floor, posts and a lintel, six doors each --- */
  { const D = MD.doors, f = F.doors;
    floors.push({ kind: 'rect', f, u0: D.u0, u1: D.u1, hw: D.half, y: f.y + MD.lift });
    { const [x, z] = f.p((D.u0 + D.u1) / 2); put('md_arena_doors', x, f.y + MD.show, z, f.h, [2 * D.half, 0.3, D.u1 - D.u0]); }
    D.walls.forEach((u, w) => {
      const [x, z] = f.p(u); put('md_doorwall', x, f.y + MD.lift, z, f.h, [2 * D.half, 4.4, 0.8]);
      for (let k = 0; k <= D.n; k++) M.posts.push({ f, u, v: -D.half + D.post / 2 + k * (D.w + D.post), k: w * 10 + k }); // the posts shove (mdDoorsHit), no crash
      for (let k = 0; k < D.n; k++) {
        const v = -D.half + D.post + D.w / 2 + k * (D.w + D.post), [dx, dz] = f.p(u, v), m = mdMesh('md_door', [D.w, D.h, 0.4]);
        m.position.set(dx, f.y + MD.lift, dz); m.rotation.y = f.h; W.group.add(m);
        M.doors.push({ m, w, k, u, v, x: dx, z: dz, y: f.y + MD.lift, f, burst: false, gone: false, t: 0, vel: null, wob: 0 });
      }
    }); }
  /* --- the presses: a frame over the causeway, a head that slams down (a mover: touching it is a crash) --- */
  { const Pr = MD.press;
    Pr.u.forEach((u, k) => {
      const f = mdFrameS(st, MD.at.press + u); u = 0; const [x, z] = f.p(0), fr = mdMesh('md_pframe', [2 * Pr.col + 2, 1, 2 * Pr.hz + 1]); fr.position.set(x, f.y, z); fr.rotation.y = f.h; W.group.add(fr);
      for (const sd of [1, -1]) { const [px, pz] = f.p(u, sd * Pr.col); addBox(px, pz, 0.8, Pr.hz + 0.4, f.h, 'press'); }
      const m = mdMesh('md_phead', [2 * Pr.hx, 2 * Pr.hy, 2 * Pr.hz]); W.group.add(m);
      // a press fades while the car is under it (the camera above would lose the car): its own see-through material
      const mat = MAT.vc.clone(); mat.transparent = true; fr.material = m.material = mat;
      const o = { x, z, y: f.y, u, f, ph: k * Pr.ph, m, mat, k: 1, slam: -1 }; M.press.push(o);
      W.movers.push({ mesh: m, msg: 'Crushed', mat: 'metal', box: { hx: Pr.hx, hy: Pr.hy, hz: Pr.hz }, pose: (t) => ({ x, y: f.y + mdPressY(o, t), z, ry: f.h }) });
    }); }
  /* --- the bumpers: a wide floor, rows of bumpers, spikes along both edges (movers: a crash) --- */
  { const Bm = MD.bumpers, f = F.bumpers, L = Bm.u1 - Bm.u0;
    floors.push({ kind: 'rect', f, u0: Bm.u0, u1: Bm.u1, hw: Bm.half, y: f.y + MD.lift });
    { const [x, z] = f.p((Bm.u0 + Bm.u1) / 2); put('md_arena_bump', x, f.y + MD.show, z, f.h, [2 * Bm.half, 0.3, L]); }
    for (const [u, vs] of Bm.rows) for (const v of vs) { const [x, z] = f.p(u, v); put('md_bumper', x, f.y + MD.lift, z, f.h, [2 * Bm.r, 1.2, 2 * Bm.r]); M.bumpers.push({ x, z, y: f.y, r: Bm.r, flash: 0 }); }
    for (const sd of [1, -1]) {
      for (let u = Bm.u0 + 2; u < Bm.u1; u += 4) { const [x, z] = f.p(u, sd * (Bm.half - 0.5)); put('md_spikes', x, f.y + MD.lift, z, f.h + (sd > 0 ? 0 : Math.PI), [1, 1, 4]); }
      const [x, z] = f.p((Bm.u0 + Bm.u1) / 2, sd * (Bm.half - 0.5)), o = new THREE.Object3D(); W.group.add(o);
      W.movers.push({ mesh: o, msg: 'Impaled', mat: 'metal', box: { hx: 0.5, hy: 0.6, hz: L / 2 }, pose: () => ({ x, y: f.y, z, ry: f.h }) });
    }
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(Bm.r * 1.25, Bm.r * 1.25, 1.4, 16, 1, true).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    W.group.add(fl); M.bumpFlash = fl; }
  /* --- the hatches: two halves each, sliding apart into the housings beside the road --- */
  { const Pl = MD.plates, f = F.plates, L = (Pl.u1 - Pl.u0) / Pl.n;
    for (let k = 0; k < Pl.n; k++) {
      const u = Pl.u0 + (k + 0.5) * L, halves = [];
      for (const sd of [1, -1]) { const m = mdMesh('md_hatch', [Pl.hw, 0.4, L - 0.2]); m.rotation.y = f.h + (sd > 0 ? 0 : Math.PI); W.group.add(m); halves.push({ m, sd }); }
      M.plates.push({ k, u, L, halves, f, ph: k * Pl.step });
    }
    for (const sd of [1, -1]) {
      for (let u = Pl.u0 - 2; u < Pl.u1 + 2; u += 10) { const [x, z] = f.p(u + 5, sd * (Pl.hw + 2.6)); put('md_housing', x, f.y, z, f.h + (sd > 0 ? 0 : Math.PI), [5, 1, 10]); }
      const [x, z] = f.p((Pl.u0 + Pl.u1) / 2, sd * (Pl.hw + 2.6)); addBox(x, z, 2.6, (Pl.u1 - Pl.u0) / 2 + 3, f.h, 'housing');
    }
    floors.push({ kind: 'plates', f, u0: Pl.u0, u1: Pl.u1, hw: Pl.hw, y: f.y + MD.lift }); }
  /* --- the turntables, posts on the second; the jump from the deck between them --- */
  { const Dd = MD.discs, f = F.discs;
    for (const q of [Dd.a, Dd.b]) {
      const [x, z] = f.p(q.u), y = f.y + MD.lift, m = mdMesh(q === Dd.b ? 'md_disc_posts' : 'md_disc', [2 * q.r, 0.4, 2 * q.r]); m.position.set(x, f.y + MD.show, z); W.group.add(m);
      const d = { m, x, z, y, r: q.r, om: q.om, posts: q.posts || 0, pr: q.pr, prad: q.prad }; M.discs.push(d);
      floors.push({ kind: 'disc', x, z, r: q.r, y, i: f.i + q.u / DS, disc: d });
    } }
  /* --- the fan: a ring frame across the last jump, three blades turning in it --- */
  { const Fn = MD.fan, f = F.fan, [x, z] = f.p(Fn.u), y = f.y + Fn.hub;
    put('md_fanring', x, y, z, f.h, [24, 24, 1]);
    for (const sd of [1, -1]) { const [px, pz] = f.p(Fn.u, sd * 11.4); addBox(px, pz, 0.8, 0.8, f.h, 'ring'); }
    const m = mdMesh('md_fan', [2 * Fn.len, 2 * Fn.len, Fn.th]); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = f.h; W.group.add(m);
    M.fan = { m, x, y, z, f, ...Fn }; }
  /* --- the start and the finish: gates over the road, stands on the plazas --- */
  { const s0 = st.startIdx, sf = st.finishIdx;
    for (const [i, nm] of [[s0, 'md_gate'], [sf, 'md_gate']]) { const [x, z] = st.posAt(i, 1, 0); put(nm, x, st.Y[i], z, st.H[i], [16, 9, 1.5]); for (const sd of [1, -1]) { const [px, pz] = st.posAt(i, sd, half + 2.4); addBox(px, pz, 1, 1, st.H[i], 'gate'); } }
    for (const [a, b] of [[4, 56], [sf - 26, sf + 36]]) for (let i = a; i < b; i += 7) for (const sd of [1, -1]) {
      const [x, z] = st.posAt(i, sd, half + 13); put('md_stand', x, st.Y[i], z, st.H[i] + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), [12, 5, 6]); occAdd(x, z, 7.5);
      const [cx, cz] = st.posAt(i, sd, half + 6.5); addBox(cx, cz, 0.3, DS * 3.5, st.H[i], 'fence');
      c.crowd(i, sd, half + 4, half + 7, 3, 7);
    }
  }
  /* --- the foundry round the course: buildings on the islands, slag in the lava, pipes and gantries over the road --- */
  { const kinds = ['md_furnace', 'md_tower', 'md_tanks', 'md_hall', 'md_ladle', 'md_stack'], sz = { md_furnace: [14, 26, 14], md_tower: [12, 30, 12], md_tanks: [16, 12, 10], md_hall: [22, 14, 16], md_ladle: [10, 10, 10], md_stack: [6, 40, 6] };
    MD_R.dry.forEach(([x, z, r], k) => { const nm = kinds[k % kinds.length], y = st.terrainAt(x, z), yaw = (k * 1.7) % TAU; put(nm, x, y, z, yaw, sz[nm]); occAdd(x, z, r); });
    let k = 0;
    for (let i = 70; i < st.N - 70; i += 9) {
      const s = i * DS; if (s < 120 || s > MD_R.len - 30) continue; k++;
      const sd = k % 2 ? 1 : -1, d = half + 6 + ((k * 37) % 14), [x, z] = st.posAt(i, sd, d), y = st.terrainAt(x, z);
      if (st.gaps.some(g => i >= g.a - 4 && i <= g.b + 4) || floors.some(fl => mdOnFloor(fl, x, z, 6))) continue;
      put(k % 3 ? 'md_slag' : 'md_pillar', x, MD.lava, z, k * 2.1, [3, 2, 3], 0.8 + ((k * 13) % 7) / 10);
      if (k % 5 === 0 && !mdInObstacle(s)) { const [gx, gz] = st.posAt(i, 1, 0); put('md_pipebridge', gx, st.Y[i], gz, st.H[i], [30, 1, 2]); for (const s2 of [1, -1]) { const [px, pz] = st.posAt(i, s2, half + 4); addBox(px, pz, 0.6, 0.6, st.H[i], 'pipe'); } }
    }
  }
  // the pace notes call a jump at every gap: not at the hatches, where the road is only open now and then
  { const P_ = MD_GEN.at.gap[1], a = P_.s / DS - 12, b = (P_.s + P_.len) / DS; st.notes = st.notes.filter(n => !(n.kind === 'jump' && n.i0 >= a && n.i0 <= b)); }
  mdGround(st, M);
};
// is s (metres along the road) on one of the obstacles?
function mdInObstacle(s) { for (const [nm, L] of Object.entries(MD.len)) if (s > MD.at[nm] - 15 && s < MD.at[nm] + L + 10) return true; return false; }
// is (x, z) on floor fl (within m metres beyond its edge)?
function mdOnFloor(fl, x, z, m = 0) {
  if (fl.kind === 'disc') return (x - fl.x) ** 2 + (z - fl.z) ** 2 < (fl.r + m) ** 2;
  const [u, v] = fl.f.loc(x, z); return u > fl.u0 - m && u < fl.u1 + m && Math.abs(v) < fl.hw + m;
}
// the floors as ground: the stage's heightAt takes the highest of the road and any floor under (x, z) that is there now
// (the hatches open and close); st.sideRoadAt makes them road for the tyres, the progress and the corner-cut check
function mdGround(st, M) {
  if (st._mdBase) return; const base = st._mdBase = st.heightAt, side0 = st.sideRoadAt, tarmac = SURF_IDX.indexOf('tarmac');
  const at = (x, z) => { for (const fl of M.floors) if (mdOnFloor(fl, x, z)) { if (fl.kind !== 'plates') return fl; const [u, v] = fl.f.loc(x, z); if (!mdPlateOpenAt(M, u, v)) return fl; } return null; };
  st.heightAt = (x, z, hint) => { const h = base(x, z, hint), fl = at(x, z); return fl && fl.y > h ? fl.y : h; };
  st.sideRoadAt = (x, z, margin = 0.25) => {
    const q = side0 ? side0(x, z, margin) : null; if (q) return q;
    const fl = at(x, z); if (!fl) return null;
    const main = fl.kind === 'disc' ? Math.round((st.project(x, z) || { i: fl.i }).i) : Math.round(fl.f.i + fl.f.loc(x, z)[0] / DS);
    return { floor: true, lat: 0, y: fl.y, main, surf: tarmac, gap: false, o: { half: 1e9 } };
  };
  // back after a fall: to the start of the obstacle it happened in
  st.mdBack = (idx) => {
    // the wrecking balls: back to 24 m before the ball that got you (they are 40-50 m apart)
    { const s = idx * DS, s0 = MD.at.balls; if (s > s0 - 10 && s < s0 + MD.len.balls) for (const u of MD.balls.u) if (s0 + u > s - 6) return Math.round((s0 + u - 24) / DS); }
    for (const [nm, a, b] of MD.back) { const s0 = MD.at[nm]; if (idx * DS > s0 + a - 4 && idx * DS < s0 + b) return Math.round((s0 + a - 6) / DS); } return idx; };
}

/* ---------- the obstacles' motion (all on the race's clock) ---------- */
const mdPend = (o, t) => o.A * Math.sin(o.om * t + o.ph);
const mdPendV = (o, t) => o.A * o.om * Math.cos(o.om * t + o.ph);
function mdFlameOn(o, t) { const p = ((t / MD.flames.T + o.ph) % 1 + 1) % 1; return p > MD.flames.on[0] && p < MD.flames.on[1]; }
function mdFlameWarn(o, t) { const p = ((t / MD.flames.T + o.ph) % 1 + 1) % 1; return p > MD.flames.on[0] - MD.flames.warn && p <= MD.flames.on[0]; }
// a press head's bottom over the road: up, a slam, a moment down, up again
function mdPressY(o, t) {
  const Pr = MD.press, p = ((t / Pr.T + o.ph) % 1 + 1) % 1;
  if (p < 0.6) return Pr.top;
  if (p < 0.66) { const u = (p - 0.6) / 0.06; return Pr.top * (1 - u * u); }
  if (p < 0.8) return 0;
  const u = (p - 0.8) / 0.2; return Pr.top * (0.5 - 0.5 * Math.cos(Math.PI * u));
}
// how far open hatch k is at t (0 shut, 1 open): a wave of openings runs down the hatches
function mdPlateOpen(k, t) {
  const Pl = MD.plates, p = (((t - k * Pl.step) % Pl.T) + Pl.T) % Pl.T, a = Pl.T - Pl.open;
  if (p < a) return 0; const q = p - a; return q < Pl.ramp ? q / Pl.ramp : q > Pl.open - Pl.ramp ? (Pl.open - q) / Pl.ramp : 1;
}
function mdPlateOpenAt(M, u, v) {
  const Pl = MD.plates; if (u < Pl.u0 || u > Pl.u1) return false;
  const k = Math.min(Pl.n - 1, Math.floor((u - Pl.u0) / ((Pl.u1 - Pl.u0) / Pl.n))), t = mdClock();
  return Math.abs(v) < mdPlateOpen(k, t) * Pl.hw;
}
// the clock everything runs on: the race's (worksTime) while driving or replaying, the page's in the menus
function mdClock() { return clockLive() || (G.state === 'replay' && G.rp) ? worksTime() : G.time; }

/* ---------- each frame: pose what moves ---------- */
function mdStep(dt) {
  const M = G.W && G.W.md; if (!M) return;
  const t = mdClock();
  for (const b of M.balls) b.g.rotation.set(0, b.f.h, mdPend(b, t), 'YXZ');
  { const A = M.arms; A.m.rotation.y = -A.om * t; }
  for (const h of M.hammers) h.g.rotation.set(0, h.f.h, mdPend(h, t), 'YXZ');
  for (const d of M.discs) d.m.rotation.y = -d.om * t;
  { const Fn = M.fan; Fn.m.rotation.z = Fn.om * t; }
  for (const p of M.plates) { const o = mdPlateOpen(p.k, t); for (const hv of p.halves) { const [x, z] = p.f.p(p.u, hv.sd * (MD.plates.hw / 2 + o * MD.plates.hw)); hv.m.position.set(x, p.f.y + MD.lift, z); } }
  // flames: a flicker while they burn, smoke and sparks while they warn
  for (const o of M.flames) {
    const on = mdFlameOn(o, t), warn = mdFlameWarn(o, t);
    if (on) { o.mesh.scale.set(1 + Math.sin(G.time * 37 + o.x) * 0.1, 0.9 + Math.sin(G.time * 23 + o.z) * 0.12, 1 + Math.cos(G.time * 31) * 0.1); o.mesh.material.opacity = 0.75 + Math.sin(G.time * 41) * 0.15; }
    if ((on || warn) && Math.random() < dt * (on ? 40 : 14) && Math.hypot(o.x - G.camT.x, o.z - G.camT.z) < 90) mdFire(o.x, o.y + (on ? 1 + Math.random() * 4 : 0.3), o.z, on ? 1 : 0.4);
  }
  // presses: see-through while the car (or the replay's camera target) is under one, and a bang as each lands near the car
  for (const o of M.press) { const du = o.f.loc(G.camT.x, G.camT.z)[0] - o.u, k = du > -5 && du < 12 ? 0.22 : 1; o.k = damp(o.k, k, 6, dt); o.mat.opacity = o.k; o.mat.depthWrite = o.k > 0.95; }
  // presses: a bang as each lands near the car
  for (const o of M.press) { const y = mdPressY(o, t); if (y < 0.05 && o.slam !== Math.floor(t / MD.press.T + o.ph)) { o.slam = Math.floor(t / MD.press.T + o.ph); const d = Math.hypot(o.x - G.camT.x, o.z - G.camT.z); if (d < 70 && clockLive()) { AU.cannon && AU.cannon(clamp(1 - d / 70, 0.1, 0.8)); if (d < 25) G.shake = Math.max(G.shake, 0.25); } } }
  // doors that burst fly off and fall into the lava; a steel one shakes when hit
  for (const d of M.doors) {
    if (d.burst && !d.gone) { d.t += dt; d.vel.y -= 14 * dt; d.m.position.x += d.vel.x * dt; d.m.position.y += d.vel.y * dt; d.m.position.z += d.vel.z * dt; d.m.rotation.x += d.vel.rx * dt; d.m.rotation.z += d.vel.rz * dt; if (d.t > 3) { d.gone = true; d.m.visible = false; } }
    else if (d.wob > 0) { d.wob = Math.max(0, d.wob - dt * 2.5); d.m.rotation.set(Math.sin(G.time * 40) * 0.05 * d.wob, d.f.h, 0); }
  }
  { const fl = M.bumpFlash, b = M.bumpHit; if (b && b.flash > 0) { b.flash = Math.max(0, b.flash - dt * 3); fl.position.set(b.x, b.y, b.z); fl.material.opacity = b.flash; fl.scale.setScalar(1 + (1 - b.flash) * 0.4); } else fl.material.opacity = 0; }
  // the lava flows, glows and throws up embers round the camera
  M.lavaTex.offset.x = (t * 0.0018) % 1; M.lavaTex.offset.y = (t * 0.0011) % 1;
  M.lavaMat.color.setScalar(0.92 + 0.08 * Math.sin(G.time * 0.9));
  if (Math.random() < dt * 9) { const a = Math.random() * TAU, r = 12 + Math.random() * 40, x = G.camT.x + Math.cos(a) * r, z = G.camT.z + Math.sin(a) * r, Wt = G.st.water; if (underWater(Wt, G.st.terrainAt(x, z), 0.3, x, z)) mdFire(x, MD.lava + 0.2, z, 0.3); }
  // the doors' layout for this race (the race's id, so everyone's walls are the same), new on each start
  if (G.state === 'countdown') { if (!M.inCd) { M.inCd = true; M.runs = (M.runs || 0) + 1; mdDoorsReset(M); } } else M.inCd = false;
  if (M.seed < 0) mdDoorsReset(M);
  if (G.state === 'run') mdPeerDoors();
}
// fire and smoke rising from (x, y, z), k its size
const _mdF = new THREE.Color(), _mdS = new THREE.Color('#3a3230');
function mdFire(x, y, z, k) {
  _mdF.setHSL(0.04 + Math.random() * 0.08, 1, 0.5 + Math.random() * 0.2);
  emitDust(x + (Math.random() - 0.5) * k, y, z + (Math.random() - 0.5) * k, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 4 * k, (Math.random() - 0.5) * 1.5, 0.5 * k + 0.2, 1.6 * k + 0.4, 0.6 + Math.random() * 0.5, 0.9, _mdF, -2);
  if (Math.random() < 0.3) emitDust(x, y + 1, z, (Math.random() - 0.5), 1.5 + Math.random() * 2, (Math.random() - 0.5), 1 * k + 0.4, 4 * k + 1, 1.6, 0.35, _mdS, -0.6);
}
// which doors burst in each wall: from the race's id (online) or the stage's seed and the run (alone)
function mdDoorsReset(M) {
  const seed = (typeof MP !== 'undefined' && MP.race && MP.race.id) || (G.st.def.seed * 31 + (M.runs || 0)); M.seed = seed;
  let a = seed % 2147483647 || 7; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647;
  MD.doors.walls.forEach((u, w) => {
    const ds = M.doors.filter(d => d.w === w), pick = new Set(); while (pick.size < MD.doors.burst[w]) pick.add(Math.floor(rnd() * ds.length));
    ds.forEach((d, n) => { d.soft = pick.has(n); d.burst = d.gone = false; d.t = 0; d.wob = 0; d.m.visible = true; d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(0, d.f.h, 0); });
  });
}

/* ---------- each physics step: the knocks, the turntables carrying the car, the doors ---------- */
// the car as three spheres along its length (as Car.collide's circles), 0.6 m up, 1 m round
const _mdPts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
function mdCarPts(c) { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); [1.35, 0, -1.35].forEach((o, k) => { const p = _mdPts[k]; p[0] = c.x + sn * o; p[1] = c.y + 0.6; p[2] = c.z + cs * o; }); return _mdPts; } // (no garbage a step)
/* a shove: n (unit, 3D) away from what hit it, the thing's own speed along n (vs), pen how far in. The car's speed along n
   becomes at least vs plus kick, it hops (up), spins a little, and is put outside. One knock per thing per 0.35 s.
   Closing faster than MD.hard (the car into it, or it into the car) it is a crash instead (Hanno: fast enough should
   just crash you). Returns true if it crashed */
function mdKnock(c, key, n, vs, pen, kick, up) {
  const M = G.W.md, t = G.time, last = M.hits.get(key);
  const L = Math.hypot(n[0], n[2]) || 1, nx = n[0] / L, nz = n[2] / L, vn = c.vx * nx + c.vz * nz, want = Math.max(0, vs) + kick;
  if (vs - vn > MD.hard) { mdSmash(c, n, Math.max(vs, 4), 'Wrecked'); return true; }
  c.x += n[0] * pen; c.z += n[2] * pen;
  if (vn < want) { c.vx += (want - vn) * nx; c.vz += (want - vn) * nz; }
  if (n[1] < -0.5) c.vy = Math.min(c.vy, vs * n[1]); // swatted down (the fan's blade going down)
  else if (up > 0) { c.vy = Math.max(c.vy, up); c.grounded = false; }
  if (last != null && t - last < 0.35) return;
  M.hits.set(key, t);
  c.w += (Math.random() - 0.5) * 3 + (nx * Math.cos(c.yaw) - nz * Math.sin(c.yaw)) * 2;
  const k = clamp((want - vn) / 18, 0.2, 1); AU.bump && AU.bump(8 + 14 * k, 'metal'); G.shake = Math.max(G.shake, 0.3 * k + 0.1);
  return false;
}
// obliterated (the wrecking balls, the sweeper, the hammers, the fan; and any hit closing faster than MD.hard): the car is
// thrown along n at the thing's own speed and more, and crashes: dents, flying parts, the crash's replay, back at the
// obstacle's start (mdBack)
function mdSmash(c, n, vs, msg) {
  const L = Math.hypot(n[0], n[2]) || 1, k = Math.max(8, vs) + 6;
  c.vx = c.vx * 0.4 + n[0] / L * k; c.vz = c.vz * 0.4 + n[2] / L * k; c.vy = Math.max(c.vy, 5 + Math.max(0, n[1]) * k * 0.5);
  c.lastHit = null; crash(clamp(18 + vs * 1.2, 22, 40), { kind: 'metal' }); showMsg(msg, 2.5); G.shake = 1;
}
function mdCheck() {
  const W = G.W, M = W && W.md, c = G.car; if (!M || G.state !== 'run' || c.tumble) return;
  // the protection after a respawn (G.safeT) holds only near where the car came back: driving on with it, a car went
  // straight through the fan
  if (G.safeT > (M.safe0 || 0) + 0.01) M.spawn = [c.x, c.z]; M.safe0 = G.safeT;
  const t = worksTime(), prot = G.safeT > 0 && M.spawn && Math.hypot(c.x - M.spawn[0], c.z - M.spawn[1]) < 12, pts = mdCarPts(c);
  // the turntables drag a car on them round with them: its place turns with the disc, not its heading or its speed (an
  // arcade turntable: crossing one through its middle pushes you one way, then the other). Turning the car with it
  // (frame and all, as on a real one) made a straight run across at speed all but impossible
  for (const d of M.discs) if (c.grounded && (c.x - d.x) ** 2 + (c.z - d.z) ** 2 < d.r * d.r && c.y < d.y + 0.4) {
    // the disc turns by om t round +y; seen from above (x east, z south) its mesh's rotation.y is -om t, which turns x towards z
    const a = d.om * DT, cs = Math.cos(a), sn = Math.sin(a), dx = c.x - d.x, dz = c.z - d.z; c.x = d.x + dx * cs - dz * sn; c.z = d.z + dx * sn + dz * cs;
  }
  if (prot) return;
  // a sphere (centre q, radius r, velocity v) against the car's spheres
  // (smash: a message, and the touch is a crash; else a knock)
  const hit = (key, n, vs, pen, kick, up, smash) => { if (smash) mdSmash(c, n, vs, smash); else mdKnock(c, key, n, vs, pen, kick, up); };
  const sphere = (key, q, r, v, kick, up, smash) => { for (const p of pts) { const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = Math.hypot(dx, dy, dz); if (d < r + 1) { const n = d > 1e-4 ? [dx / d, dy / d, dz / d] : [1, 0, 0]; hit(key, n, v[0] * n[0] + v[1] * n[1] + v[2] * n[2], r + 1 - d, kick, up, smash); return true; } } return false; };
  // a segment (a to b, radius r, velocity v) against the car's spheres
  const capsule = (key, a, b, r, v, kick, up, smash) => { const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], L2 = ex * ex + ey * ey + ez * ez;
    for (const p of pts) { const s = clamp(((p[0] - a[0]) * ex + (p[1] - a[1]) * ey + (p[2] - a[2]) * ez) / L2, 0, 1), qx = a[0] + ex * s, qy = a[1] + ey * s, qz = a[2] + ez * s, dx = p[0] - qx, dy = p[1] - qy, dz = p[2] - qz, d = Math.hypot(dx, dy, dz);
      if (d < r + 1) { const n = d > 1e-4 ? [dx / d, dy / d, dz / d] : [1, 0, 0]; hit(key, n, v[0] * n[0] + v[1] * n[1] + v[2] * n[2], r + 1 - d, kick, up, smash); return true; } }
    return false; };
  // the wrecking balls: L sin(th) across, the pivot less L cos(th) up
  for (const b of M.balls) {
    const th = mdPend(b, t), w = mdPendV(b, t), sx = Math.sin(th), cy = Math.cos(th), f = b.f;
    const q = [b.x + f.lx * b.L * sx, b.y - b.L * cy, b.z + f.lz * b.L * sx], vl = b.L * w * cy, vu = b.L * w * sx;
    if (q[1] - b.r > c.y + 1.6) continue;
    if (sphere('b' + b.k, q, b.r, [f.lx * vl, vu, f.lz * vl], 6, 3.2, 'Wrecking ball')) return;
  }
  // the sweeper's arms (round the hub, low over the platform)
  { const A = M.arms; if (c.y < A.y + A.top && (c.x - A.x) ** 2 + (c.z - A.z) ** 2 < (A.arm + 1.5) ** 2) for (let j = 0; j < A.n; j++) {
    const ph = A.om * t + j * TAU / A.n, dx = Math.cos(ph), dz = Math.sin(ph), px = -dz, pz = dx; // arm along (dx, dz), turning towards (px, pz)
    for (const p of pts) { const rx = p[0] - A.x, rz = p[2] - A.z, a = rx * dx + rz * dz, b = rx * px + rz * pz;
      if (a > A.hub && a < A.arm && Math.abs(b) < A.w + 1) { const sg = Math.sign(b) || 1; mdSmash(c, [px * sg, 0, pz * sg], A.om * a, 'Swept away'); return; } }
  } }
  // the sweeper's hub
  { const A = M.arms, dx = c.x - A.x, dz = c.z - A.z, d = Math.hypot(dx, dz);
    if (d < A.hub + 2.4) for (const p of pts) { const ex = p[0] - A.x, ez = p[2] - A.z, e = Math.hypot(ex, ez); if (e < A.hub + 1) { if (mdKnock(c, 'hub', [ex / e, 0, ez / e], 0, A.hub + 1 - e, Math.max(3, c.speed() * 0.35), 0.8)) return; break; } } }
  // the hammers: a head across the road's direction at the end of each arm
  for (const [n, h] of M.hammers.entries()) {
    const th = mdPend(h, t), w = mdPendV(h, t), sx = Math.sin(th), cy = Math.cos(th), f = h.f, cx = h.x + f.lx * h.L * sx, cyy = h.y - h.L * cy, cz = h.z + f.lz * h.L * sx;
    if (cyy - h.r > c.y + 1.6) continue;
    const vl = h.L * w * cy, vu = h.L * w * sx, hl = h.len / 2;
    if (capsule('h' + n, [cx - f.fx * hl, cyy, cz - f.fz * hl], [cx + f.fx * hl, cyy, cz + f.fz * hl], h.r, [f.lx * vl, vu, f.lz * vl], 7, 3.5, 'Hammered')) return;
  }
  // the turntables' posts, turning with the second one
  for (const d of M.discs) for (let j = 0; j < d.posts; j++) {
    const ph = d.om * t + j * TAU / d.posts, x = d.x + Math.cos(ph) * d.pr, z = d.z + Math.sin(ph) * d.pr;
    for (const p of pts) { const dx = p[0] - x, dz = p[2] - z, dd = Math.hypot(dx, dz); if (dd < d.prad + 1 && p[1] < d.y + 2.5) { mdKnock(c, 'p' + j, [dx / dd, 0, dz / dd], d.om * d.pr * (-Math.sin(ph) * dx / dd + Math.cos(ph) * dz / dd), d.prad + 1 - dd, 4, 1.2); if (G.state !== 'run') return; break; } }
  }
  // the bumpers: thrown off hard, as from a pinball bumper
  for (const [n, b] of M.bumpers.entries()) {
    if ((c.x - b.x) ** 2 + (c.z - b.z) ** 2 > 16) continue;
    for (const p of pts) { const dx = p[0] - b.x, dz = p[2] - b.z, dd = Math.hypot(dx, dz); if (dd < b.r + 1 && p[1] < b.y + 1.6) { b.flash = 1; M.bumpHit = b; if (mdKnock(c, 'u' + n, [dx / dd, 0, dz / dd], 0, b.r + 1 - dd, MD.bumpers.kick, 1.6)) return; break; } }
  }
  // the fan: three blades turning across the last jump; a blade swats the car sideways, up or down
  { const Fn = M.fan, f = Fn.f, rx = c.x - Fn.x, rz = c.z - Fn.z, ry = c.y + 0.6 - Fn.y, along = rx * f.fx + rz * f.fz;
    if (Math.abs(along) < Fn.th + 2.6) for (let j = 0; j < Fn.n; j++) {
      const al = Fn.om * t + j * TAU / Fn.n, dl = Math.cos(al), du = Math.sin(al); // the blade along l cos + up sin (the mesh turns +x, which is l, towards +y)
      for (const p of pts) { const qx = p[0] - Fn.x, qz = p[2] - Fn.z, qy = p[1] - Fn.y, al2 = qx * f.fx + qz * f.fz; if (Math.abs(al2) > Fn.th + 1) continue;
        const lat = qx * f.lx + qz * f.lz, a = lat * dl + qy * du, b = -lat * du + qy * dl;
        if (a > Fn.root && a < Fn.len && Math.abs(b) < Fn.w + 1) { const sg = Math.sign(b) || 1, nl = -du * sg, nu = dl * sg; mdSmash(c, [f.lx * nl, nu, f.lz * nl], Fn.om * a, 'Shredded'); return; } }
    }
    if (Math.abs(along) < 2.6 && sphere('fh', [Fn.x, Fn.y, Fn.z], 1.7, [0, 0, 0], 0, 0, 'Shredded')) return; }
  // the doors: one that bursts flies off as the car goes through; a steel one stops it
  mdDoorsHit(M, c, pts);
}
// the doors against my car (which bounces off a steel one) and everyone else's (whose doors burst on my screen too)
function mdDoorsHit(M, c, pts) {
  const D = MD.doors;
  for (const q of M.posts) { const [u, v] = q.f.loc(c.x, c.z); if (Math.abs(u - q.u) > 3.5 || Math.abs(v - q.v) > 2.5) continue;
    for (const p of pts) { const [pu, pv] = q.f.loc(p[0], p[2]), du = pu - q.u, dv = pv - q.v, ou = 0.5 + 1 - Math.abs(du), ov = D.post / 2 + 1 - Math.abs(dv); if (ou <= 0 || ov <= 0) continue;
      const n = ou < ov ? [q.f.fx * (Math.sign(du) || -1), 0, q.f.fz * (Math.sign(du) || -1)] : [q.f.lx * (Math.sign(dv) || 1), 0, q.f.lz * (Math.sign(dv) || 1)];
      if (mdKnock(c, 'q' + q.k, n, 0, Math.min(ou, ov), Math.max(2.5, c.speed() * 0.3), 0)) return; break; } }
  for (const d of M.doors) {
    if (d.burst) continue;
    const [u, v] = d.f.loc(c.x, c.z); if (Math.abs(u - d.u) > 3.5 || Math.abs(v - d.v) > D.w / 2 + 2) continue;
    for (const p of pts) {
      const [pu, pv] = d.f.loc(p[0], p[2]), du = pu - d.u, dv = pv - d.v;
      if (Math.abs(dv) > D.w / 2 + 0.6 || Math.abs(du) > 0.2 + 1) continue;
      if (d.soft) { mdBurst(d, c.vx, c.vz); c.vx *= 0.9; c.vz *= 0.9; break; }
      const sg = Math.sign(du) || -1; d.wob = 1; if (mdKnock(c, 'd' + d.w + d.k, [d.f.fx * sg, 0, d.f.fz * sg], 0, 1.2 - Math.abs(du), Math.max(2, -(c.vx * d.f.fx + c.vz * d.f.fz) * sg * 0.3), 0)) return; break;
    }
  }
}
function mdBurst(d, vx, vz) {
  d.burst = true; d.t = 0; d.vel = { x: vx * 0.9 + (Math.random() - 0.5) * 4, y: 4 + Math.random() * 3, z: vz * 0.9 + (Math.random() - 0.5) * 4, rx: (Math.random() - 0.5) * 8, rz: (Math.random() - 0.5) * 8 };
  const dist = Math.hypot(d.x - G.camT.x, d.z - G.camT.z); if (dist < 80) { AU.knock && AU.knock('fence'); AU.thump && AU.thump(clamp(1.2 - dist / 60, 0.2, 1)); }
}
// everyone else's cars burst doors on my screen as they drive through them (where their games draw them)
function mdPeerDoors() {
  const M = G.W && G.W.md; if (!M || typeof MP === 'undefined' || !MP.remote || !MP.race) return;
  for (const R of MP.remote.values()) { const o = R.cm && R.cm.root; if (!o || !o.visible) continue;
    for (const d of M.doors) { if (d.burst || !d.soft) continue; const [u, v] = d.f.loc(o.position.x, o.position.z); if (Math.abs(u - d.u) < 2.2 && Math.abs(v - d.v) < MD.doors.w / 2 + 0.5) mdBurst(d, Math.sin(o.rotation.y) * 20, Math.cos(o.rotation.y) * 20); } }
}

/* ---------- into the lava: fire, not a splash (wrapped once, at the first build: AU comes later in the page) ---------- */
function mdHooks() { if (mdHooks.done) return; mdHooks.done = true;
  const sp = splash; splash = function (x, y, z, vx, vz, n, power) { if (!(G.st && G.st.water && G.st.water.lava)) return sp.apply(this, arguments); for (let k = 0; k < n; k++) mdFire(x + (Math.random() - 0.5) * 2, y + 0.2, z + (Math.random() - 0.5) * 2, 0.8 * power); };
  const as = AU.splash; AU.splash = function (k) { if (!(G.st && G.st.water && G.st.water.lava)) return as.apply(this, arguments); this.whoosh && this.whoosh(k * 1.2, 0.9); this.thump && this.thump(k); };
}

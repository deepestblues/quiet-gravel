/* ============================================================
   South Florida: two drawn maps, Everglades (LANDMARKS.glades) and Florida Keys (LANDMARKS.keys), with their set
   pieces. Road shapes and water come from the stage's P.at (b_stage, c_world: water bands, an open stretch under the
   bridge, a lift for the deck); these builders dress them densely, since the camera only ever sees about 40 m either
   side of the road, so every metre of that strip gets something. Runtime (sliding gators, airboats, the crossing gator,
   the sea battle) is floridaStep at the bottom, called from setpieceStep.
   Florida Keys is shelved (2026-12-05, at Hanno's request): its stage entry left STAGES (it is in git history, in
   g0_stages before that date), its builders here and its peek in g9u_unlock stay for when it comes back.
   ============================================================ */
// where the set pieces sit, in metres along their stage (the stage definitions in g0_stages use these too)
// Everglades (version 4, 2026-12-07) is laid out the way the levee roads out there are: straights and circular bends, as a
// walk (GL_ROUTE): ['S', m] straight on, ['L' or 'R', radius m, degrees] a bend, ['M', name] a mark, its metre along the
// road kept in GL_AT. Speed is held in check by the layout itself (Hanno: on 3 it built up on gravel and the next bend came
// too fast to brake for): the airboat channel up to the jump is the only long straight; after the landing a straight
// braking zone runs into a plain left (brk), never a hairpin, and the hairpins come after it, slow. Everywhere else the
// straights between bends are short, so a bend after one is taken from 90-100 km/h at most.
const GL_ROUTE = [
  ['S', 140], ['R', 30, 90], ['S', 90], ['L', 30, 90], // the gator park, on tarmac
  ['M', 'alley'], ['S', 80], ['R', 25, 90], ['S', 82], ['M', 'gator'], ['S', 28], ['L', 40, 60], ['S', 50], ['R', 40, 60], ['S', 70], // gator alley: a causeway between canals
  ['R', 25, 90], ['S', 60], ['L', 25, 90], ['S', 75], ['M', 'levee'], ['L', 45, 90], // (its last left opened from 35 m, its straight shortened as much: the levee starts here)
  ['M', 'chan'], ['S', 60], ['R', 35, 90], ['S', 170], ['M', 'lip'], // the airboat channel, the jump over the cross canal
  ['S', 120], ['M', 'brk'], ['L', 45, 80], ['S', 40], ['M', 'esses'], ['L', 16, 140], ['S', 35], ['R', 16, 140], // the braking zone, a left, the two hairpins
  ['M', 'mang'], ['S', 70], ['R', 30, 70], ['S', 40], ['L', 30, 100], ['S', 50], ['R', 25, 90], ['S', 60], ['L', 40, 60], ['S', 80], ['R', 35, 80], // the mangroves
  ['M', 'camp'], ['S', 100], ['L', 60, 40], ['S', 120]]; // the fish camp
// the walk as control points [x, z, y] (x east, z south; heading north from (x0, z0)): points every few metres round a
// bend, so the spline keeps to the arc; marks; and the bends' extents (turns: s0, s1, radius, dir: 1 left, -1 right)
function glRoute(cmds, x0, z0, y) {
  let x = x0, z = z0, h = Math.PI, s = 0; const path = [[x, z, y]], at = {}, turns = [], r1 = (v) => Math.round(v * 10) / 10;
  for (const c of cmds) {
    if (c[0] === 'M') { at[c[1]] = Math.round(s); continue; }
    if (c[0] === 'S') { const n = Math.max(1, Math.round(c[1] / 24)); for (let k = 1; k <= n; k++) path.push([r1(x + Math.sin(h) * c[1] * k / n), r1(z + Math.cos(h) * c[1] * k / n), y]); x += Math.sin(h) * c[1]; z += Math.cos(h) * c[1]; s += c[1]; continue; }
    const [, R, deg] = c, dir = c[0] === 'L' ? 1 : -1, a = deg * Math.PI / 180, n = Math.max(2, Math.ceil(R * a / 8)), side = h + dir * Math.PI / 2, cx = x + Math.sin(side) * R, cz = z + Math.cos(side) * R;
    for (let k = 1; k <= n; k++) { const hh = h + dir * a * k / n + dir * Math.PI / 2; path.push([r1(cx - Math.sin(hh) * R), r1(cz - Math.cos(hh) * R), y]); }
    h += dir * a; x = cx - Math.sin(h + dir * Math.PI / 2) * R; z = cz - Math.cos(h + dir * Math.PI / 2) * R;
    turns.push({ s0: s, s1: s + R * a, R, dir }); s += R * a;
  }
  return { path, at, turns, len: s };
}
const GL_R = glRoute(GL_ROUTE, 0, 40, 0.9), GL_AT = GL_R.at;
// GL_JUMP on a whole 2 m sample: at an odd metre (1255, version 3) the ramp's last sample sloped down into the gap and threw
// the car down into the cut. GL_GATOR: the crossing gator's seconds from bank to bank (it crosses in front of you: glGatorPlan)
const GL_JUMP = Math.round(GL_AT.lip / 2) * 2, GL_CAMP = GL_AT.camp, GL_GATOR = 3.5, KY_BRIDGE = [705, 1150], KY_KEY = [1150, 1660]; // KY_KEY: after the bridge the highway runs along a key, sea on the right
// the water: where it starts and ends off the road, by zones along it (GL_ZONES; from its s0 on), as a smooth function
// the ground's shore follows (water.shore in c_world: the ground slopes through the waterline along its contour, on a 4 m
// grid, gen.cell), so every shore is a curve, not the ground grid's steps. Per side (l left, r right): [near, far], water
// from near to far metres off the road's middle, land beyond (the zone null: dry land). Never open water out to the
// world's edge: its rim would show, and everything the camera sees beyond the far shore is dressed (flFill out to
// GL_REACH). Round a bend of radius 90 or less the outside keeps at least `out` m of bank, from 30 m before it to 25 m after,
// so a car that runs wide lands on the bank, not in the swamp (version 3 had 4 m of bank everywhere); fixL keeps the
// channel's left open for the airboats. The zones ease into each other over about 40 m (GL_SHORE.ease) and every shore
// wanders: coves and points along the road (GL_SHORE.wave), small bays and spits in the ground (GL_SHORE.cove). The cross
// canal (hard) stays open its whole width; round its mouth the banks flare out.
const GL_REACH = 92, GL_NEAR = 46; // (within GL_NEAR m everything; beyond, only what reads from afar) // how far off the road the scenery is dressed: all the game camera sees, even from off the road on a wide bend
const GL_SHORE = { ease: 10, wave: 0.2, waveMax: 4.5, cove: 2.4, coveL: 16, dry: 999 };
const GL_ZONES = [
  { s0: 0, l: null, r: [20, 80], out: 26 }, // the park: the lot on the left, the lagoon and its docks on the right
  { s0: GL_AT.alley, l: [10, 27], r: [10, 27], out: 26 }, // gator alley: a canal either side of the levee, sawgrass prairie beyond
  { s0: GL_AT.levee, l: [5.6, 75], r: [5.6, 60] }, // from gator alley's last left to the jump: the levee no wider than the road, open water at both verges (as all of version 3 had it), round two bends (no run-off: Hanno wanted that style, so the left is opened to 45 m and comes after a short straight), the airboats' lanes on the left
  { s0: GL_JUMP - 8, l: [0, 75], r: [0, 75], hard: true }, // the cross canal (carved on out by glShore)
  { s0: GL_JUMP + 22, l: [15, 38], r: [15, 38], out: 30 }, // the braking zone: canals again, a wide dry bank round the left
  { s0: GL_AT.esses, l: null, r: null }, // the hairpins climb over a hardwood hammock, dry
  { s0: GL_AT.mang, l: [10, 55], r: [10, 55], out: 22 }, // the mangroves: in the water right by the road, mangrove forest beyond
  { s0: GL_CAMP, l: null, r: [11, 80], out: 22 }]; // the camp: the bay on the right
function glShores(route, zones, end) {
  const n = Math.ceil(end / DS) + 1, D = GL_SHORE.dry, sides = [];
  for (const [k, key] of [[0, 'l'], [1, 'r']]) {
    const near = new Float32Array(n), far = new Float32Array(n), hard = new Float32Array(n).fill(D);
    for (let i = 0; i < n; i++) {
      const s = i * DS; let zi = 0; while (zi + 1 < zones.length && zones[zi + 1].s0 <= s) zi++;
      const zn = zones[zi], w = zn[key]; let a = w ? w[0] : D, b = w ? (w[1] == null ? D : w[1]) : D;
      if (w && zn.out && !(k === 0 && zn.fixL)) for (const t of route.turns) if (t.R <= 90 && (k === 0 ? t.dir < 0 : t.dir > 0) && s > t.s0 - 30 && s < t.s1 + 25) { a = Math.max(a, zn.out); if (b < D) b = Math.max(b, a + 14); }
      if (zn.hard) hard[i] = a;
      // the shore wanders: two slow waves along the road, on their own phase per side
      const wv = (Math.sin(s / 37 + k * 2.1) * 0.6 + Math.sin(s / 89 + k * 4.4 + 1) * 0.4) * GL_SHORE.wave;
      near[i] = a < D ? a + Math.max(-GL_SHORE.waveMax, Math.min(GL_SHORE.waveMax, a * wv)) : D;
      far[i] = b < D ? b + Math.max(-GL_SHORE.waveMax, Math.min(GL_SHORE.waveMax, b * -wv)) * 1.4 : D;
    }
    // ease the zones into each other (a box blur, twice), then the cross canal open its whole width again
    const blur = (A) => { for (let pass = 0; pass < 2; pass++) { const c = Float32Array.from(A), r = GL_SHORE.ease / DS; for (let i = 0; i < n; i++) { let sum = 0, m = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { sum += Math.min(c[j], 150); m++; } A[i] = c[i] >= D && sum / m >= 149 ? D : sum / m; } } };
    blur(near); blur(far);
    for (let i = 0; i < n; i++) if (hard[i] < D) near[i] = Math.min(near[i], hard[i]);
    sides.push({ near, far });
  }
  return sides;
}
const GL_SH = glShores(GL_R, GL_ZONES, GL_R.len + 300);
// how far into the water (x, z) lies (negative: on land), d metres off the road beside sample i, on that side; the
// canals the airboats use (GL_BOAT's runs, the cross canal under the jump) are carved through whatever is there
const GL_CARVE = { run: 8, cross: 11, cell: 12 };
let _glCarve = null;
function glCarveAt(st, x, z) {
  if (!_glCarve || _glCarve.st !== st) {
    const pts = [], add = (x, z, r) => pts.push([x, z, r]), m = new Map(), C = GL_CARVE.cell;
    GL_BOAT.lanes.forEach((lat, k) => { const r = glBoatPath(st, lat, GL_BOAT.sIn[k], GL_BOAT.sOut[k]); for (let q = 0; q <= r.n; q += 2) add(r.X[q], r.Z[q], GL_CARVE.run); });
    const ic = (GL_JUMP + 6.5) / DS; for (let lat = -90; lat <= 190; lat += 3) { const [px, pz] = st.posAt(ic, 1, lat); add(px, pz, GL_CARVE.cross); }
    for (const p of pts) { const k = Math.floor(p[0] / C) * 100000 + Math.floor(p[1] / C); if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    _glCarve = { st, m };
  }
  const C = GL_CARVE.cell, cx = Math.floor(x / C), cz = Math.floor(z / C); let e = -99;
  for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) for (const p of _glCarve.m.get(a * 100000 + b) || []) e = Math.max(e, p[2] - Math.hypot(p[0] - x, p[1] - z));
  return e;
}
function glShore(i, side, d, x, z, st) {
  const S = GL_SH[side > 0 ? 0 : 1], k = Math.min(S.near.length - 1, Math.max(0, i)), nr = S.near[k], fr = S.far[k];
  const cove = fbm(x / GL_SHORE.coveL, z / GL_SHORE.coveL, 4242, 2) * GL_SHORE.cove;
  const e = fr >= GL_SHORE.dry ? d - nr : Math.min(d - nr, fr - d);
  return Math.max(e + cove, st ? glCarveAt(st, x, z) : -99);
}
const FL = {
  white: '#f6f2e8', wood: '#9a7a58', wood2: '#7f6448', plank: '#b39672', tin: '#c9ccc8', dark: '#2f3133', glass: '#5f7f8a', red: '#c8382c',
  navy: '#2f4a6f', thatch: '#b8975a', thatch2: '#a38449', gator: '#4a5233', gator2: '#3c4329', belly: '#8f8b62', asphalt: '#5a5a58',
  concrete: '#cfcac0', rust: '#8c5a44', usHull: '#8e979c', usDeck: '#7d7468', jpHull: '#6f757b', jpDeck: '#6a6256', teal: '#2f8a8a',
  carCols: ['#c8382c', '#2f6fb0', '#f1ede4', '#2a2928', '#e3b23c', '#3d8a62', '#9aa3a8', '#d65a7a', '#5a3f7a'],
  boatCols: ['#f6f2e8', '#2f8a8a', '#c8382c', '#2f4a6f', '#e3b23c'],
};
/* ---------- the airboat (2026-12-07) ----------
   A flat-bottomed aluminium hull with a raked bow, a dark rub rail round the gunwale and a grey deck; two padded benches
   for passengers; the driver's seat raised on a frame behind them, its rudder stick beside it; a V8 behind the seat
   driving, through a reduction drive, a two-bladed wooden propeller (yellow tips) in a round cage with a guard on its
   front, stayed to the deck; three air rudders behind the cage on a linkage, and the orange whip flag every airboat
   flies. In the boat's own frame (z: bow, y: up, the waterline at 0, about 6.4 m long), into a Batch, so a boat is one
   mesh (and its spinning propeller another) of the land's vertex-colour material: nothing new to compile. GL_AB.hub:
   where the propeller turns, about z. */
const GL_AB = { hub: [0, 1.85, -2.55], R: 1.28, alu: '#c3c6c4', dark: '#2a2b2c', deck: '#bdb8ac', seat: '#2f4a6f' };
function glAirboat(b, cl, o = {}) {
  const L = new THREE.Matrix4(), I = new THREE.Matrix4(), PI = Math.PI, { alu, dark } = GL_AB, [, hy, hz] = GL_AB.hub;
  const put = (proto, x, y, z, sx, sy, sz, c, ry = 0, rx = 0, rz = 0) => { L.copy(mkMat(x, y, z, ry, sx, sy, sz, rx, rz)); b.add(proto, L, col(c)); };
  const slab = (lo, hi, c) => b.add(dkSlab([...lo, ...hi]), I, col(c)); // four corners round the bottom, the same four on top
  const ring4 = (xs, zs, xb, zb, y) => [[-xs, y, zs], [xs, y, zs], [xb, y, zb], [-xb, y, zb]]; // stern half-width and z, bow half-width and z
  // a bar from p to q (w thick)
  const bar = (p, q, w, c) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], h = Math.hypot(dx, dz), l = Math.hypot(h, dy); put(P.boxC, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, w, w, l, c, Math.atan2(dx, dz), -Math.atan2(dy, h)); };
  // the hull: the painted sides and decks, the aluminium bottom band, the rub rail, the grey floor
  slab(ring4(1.1, -3.0, 0.8, 2.2, -0.3), ring4(1.18, -3.0, 0.9, 3.2, 0.42), cl);
  slab(ring4(1.13, -3.02, 0.83, 2.21, -0.32), ring4(1.15, -3.02, 0.86, 2.57, -0.05), alu);
  slab(ring4(1.2, -3.04, 0.93, 2.95, 0.27), ring4(1.22, -3.04, 0.95, 3.14, 0.39), dark);
  slab(ring4(0.86, -2.75, 0.72, 2.05, 0.42), ring4(0.86, -2.75, 0.72, 2.05, 0.45), GL_AB.deck); // the floor; the bow deck and the gunwales stay painted
  // two benches for the passengers, a grab rail in front of them
  for (const z of [1.6, 0.55]) { put(P.box, 0, 0.5, z, 1.86, 0.3, 0.55, alu); put(P.box, 0, 0.8, z, 1.86, 0.13, 0.55, GL_AB.seat); put(P.box, 0, 0.8, z - 0.3, 1.86, 0.5, 0.1, GL_AB.seat, 0, -0.18); }
  bar([-0.98, 0.5, 2.25], [-0.98, 1.25, 2.25], 0.05, alu); bar([0.98, 0.5, 2.25], [0.98, 1.25, 2.25], 0.05, alu); bar([-0.98, 1.25, 2.25], [0.98, 1.25, 2.25], 0.05, alu);
  // the driver's seat up on its frame, the footrest, the rudder stick
  for (const x of [-0.38, 0.38]) for (const z of [-1.3, -0.7]) put(P.box, x, 0.5, z, 0.06, 0.95, 0.06, alu);
  put(P.box, 0, 1.45, -1.0, 0.95, 0.1, 0.75, alu); put(P.box, 0, 1.55, -0.95, 0.82, 0.14, 0.62, GL_AB.seat); put(P.box, 0, 1.55, -1.32, 0.82, 0.8, 0.12, GL_AB.seat, 0, -0.12);
  put(P.box, 0, 0.95, -0.42, 0.7, 0.06, 0.32, alu); bar([-0.58, 0.5, -0.9], [-0.58, 1.75, -0.55], 0.05, dark); put(P.ico, -0.58, 1.75, -0.55, 0.07, 0.07, 0.07, '#c8382c');
  // the engine: a V8 on its mount, two banks of heads, the air cleaner, stub exhausts, the reduction drive up to the hub
  put(P.box, 0, 0.5, -1.95, 0.95, 0.3, 0.95, dark); put(P.box, 0, 0.8, -1.95, 0.6, 0.5, 0.85, '#4a4e52');
  for (const sd of [-1, 1]) { put(P.boxC, sd * 0.36, 1.18, -1.95, 0.3, 0.3, 0.8, '#6e7275', 0, 0, -sd * 0.55); for (const z of [-2.2, -1.95, -1.7]) bar([sd * 0.5, 1.15, z], [sd * 0.72, 1.55, z - 0.05], 0.06, '#8a8d8f'); }
  put(P.cyl8, 0, 1.32, -1.9, 0.24, 0.14, 0.24, alu); put(P.box, 0, 1.0, -2.32, 0.34, hy - 0.9, 0.3, dark);
  // the cage: a ring of short tangent bars, a guard of two rings and eight spokes on its front, stays down to the deck
  const ring = (r, z, th, dep, n, c) => { for (let k = 0; k < n; k++) { const a = k / n * 2 * PI; put(P.boxC, Math.sin(a) * r, hy + Math.cos(a) * r, z, 2 * PI * r / n * 1.06, th, dep, c, 0, 0, -a); } };
  ring(GL_AB.R, hz - 0.05, 0.09, 0.32, 18, alu); ring(0.86, hz + 0.22, 0.035, 0.035, 14, alu); ring(0.46, hz + 0.22, 0.035, 0.035, 10, alu);
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 2 * PI; put(P.boxC, Math.sin(a) * 0.66, hy + Math.cos(a) * 0.66, hz + 0.22, 0.035, 1.24, 0.035, alu, 0, 0, -a); }
  for (const sd of [-1, 1]) {
    const lo = [sd * Math.sin(0.75 * PI) * GL_AB.R, hy + Math.cos(0.75 * PI) * GL_AB.R, hz], up = [sd * Math.sin(0.3 * PI) * GL_AB.R, hy + Math.cos(0.3 * PI) * GL_AB.R, hz + 0.1];
    bar(lo, [sd * 1.0, 0.5, hz + 0.25], 0.07, alu); bar(lo, [sd * 1.0, 0.5, -2.9], 0.07, alu); bar(up, [sd * 0.85, 0.5, -1.45], 0.06, alu);
  }
  // three air rudders behind the cage, the linkage across their tops, its post down to the stern
  for (const x of [-0.72, 0, 0.72]) put(P.boxC, x, hy, hz - 0.65, 0.05, 1.55, 0.58, cl);
  bar([-0.85, hy + 0.8, hz - 0.45], [0.85, hy + 0.8, hz - 0.45], 0.045, alu); bar([0, hy + 0.8, hz - 0.45], [0, 0.5, -2.98], 0.06, alu);
  // the whip flag
  bar([0.55, hy + 1.1, hz], [0.62, hy + 4.0, hz - 0.2], 0.04, dark); put(P.boxC, 0.62, hy + 3.78, hz - 0.5, 0.02, 0.36, 0.56, '#ff6a1f');
  // a driver in ear defenders, if it's under way
  if (o.driver) {
    const sh = o.shirt || '#d8d2c2';
    put(P.box, 0, 1.62, -0.98, 0.5, 0.6, 0.3, sh); for (const sd of [-1, 1]) { put(P.box, sd * 0.13, 1.48, -0.6, 0.16, 0.15, 0.55, '#3c4a5c'); put(P.boxC, sd * 0.3, 1.95, -0.78, 0.12, 0.12, 0.45, sh, 0, 0.5); }
    put(P.ico, 0, 2.42, -0.95, 0.16, 0.17, 0.16, '#d9a77f'); put(P.boxC, 0, 2.43, -0.95, 0.38, 0.15, 0.13, '#e3b23c'); put(P.boxC, 0, 2.58, -0.9, 0.33, 0.07, 0.38, o.cap || '#2f4a6f');
  }
}
// the propeller: hub and spinner along z, two wooden blades with yellow tips, twisted; centred on the hub (GL_AB.hub)
function glAirboatProp(b) {
  const L = new THREE.Matrix4(), put = (proto, x, y, z, sx, sy, sz, c, ry = 0, rx = 0, rz = 0) => { L.copy(mkMat(x, y, z, ry, sx, sy, sz, rx, rz)); b.add(proto, L, col(c)); };
  put(P.cyl8, 0, 0, -0.2, 0.15, 0.36, 0.15, GL_AB.dark, 0, Math.PI / 2); put(P.cone7c, 0, 0, -0.2, 0.15, 0.3, 0.15, GL_AB.alu, 0, -Math.PI / 2);
  for (const sd of [-1, 1]) { put(P.boxC, 0, sd * 0.6, 0, 0.22, 1.0, 0.05, '#8a6a4e', sd * 0.35); put(P.boxC, 0, sd * 1.08, 0, 0.23, 0.14, 0.055, '#e3b23c', sd * 0.35); }
}
// a model's triangles (Batch arrays p, c) into another batch through the matrix M (k: a shade for this copy)
function glPutRaw(dst, g, M, k = 1) {
  const e = M.elements, p = g.p;
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; dst.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
  if (k === 1) for (let i = 0; i < g.c.length; i++) dst.c.push(g.c[i]); else for (let i = 0; i < g.c.length; i++) dst.c.push(g.c[i] * k);
}
// a lily pad: a flat disc of 7 faces, facing up (made once)
let _glPad = null;
const GL_PAD = () => _glPad || (_glPad = prepProto(new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2)));
// a gator at the origin, lying or afloat, its tail swung by `swing` (to 0.1), built once (gatorC)
const _glGator = new Map();
function glGatorRaw(sub, swing, walk = null, sway = 0) {
  const sw = Math.round(swing * 10) / 10, key = (sub ? 's' : 'l') + sw + (walk == null ? '' : 'w' + walk) + (sway ? 'y' + sway : ''); let g = _glGator.get(key);
  if (!g) { const b = new Batch(); gatorC(b, { sub, swing: sw, walk, sway, rf: mulberry32(11) }); g = { p: b.p, c: b.c }; _glGator.set(key, g); }
  return g;
}
// a gator's geometry of its own (at the origin, size 1) for a mesh that moves
function glGatorGeo(sub, swing, walk, sway) { const b = new Batch(); glPutRaw(b, glGatorRaw(sub, swing, walk, sway), new THREE.Matrix4()); return b.geometry(); }
// a moored or parked airboat into a scenery batch (dst, at the matrix M): built once per colour, its propeller standing still
const _glAB = new Map();
function glAirboatInto(dst, M, cl) {
  M = M.clone(); // (mkMat hands out one shared matrix, and building the boat below calls it: the first boat of each colour came out a jumble of parts at the origin, the glitched boat by the start)
  let g = _glAB.get(cl);
  if (!g) {
    const b = new Batch(), pb = new Batch(), [x, y, z] = GL_AB.hub; glAirboat(b, cl); glAirboatProp(pb);
    const e = mkMat(x, y, z, 0, 1, 1, 1, 0, 0.4).elements;
    for (let i = 0; i < pb.p.length; i += 3) { const u = pb.p[i], v = pb.p[i + 1], w = pb.p[i + 2]; b.p.push(e[0] * u + e[4] * v + e[8] * w + e[12], e[1] * u + e[5] * v + e[9] * w + e[13], e[2] * u + e[6] * v + e[10] * w + e[14]); }
    g = { p: b.p, c: b.c.concat(pb.c) }; _glAB.set(cl, g);
  }
  glPutRaw(dst, g, M);
}
/* ===================================================================================================================
   THE GATORS (2026-12-07, design C of the mockups, picked by Hanno). gatorC(b, o) builds one alligator straight into
   the Batch b, a colour per triangle, in its own frame: x across, y up from the ground under its belly, z forward (the
   snout tip at +2.2, the tail tip near -2.9; 1 = a 5 m adult). o.m (mkMat(x, y, z, yaw, s, s, s)) puts it in the world,
   so it goes straight into a scenery batch (getB(x, z)) or, at the origin, into a geometry of its own for a mover;
   o.sub: floating, sunk so only the back, eyes and nostrils are above the waterline (y = 0 there) and no legs;
   o.swing: the tail's bend (radians a metre, signed); o.rf: random numbers for the mottling (R.f).
   =================================================================================================================== */
// floating: the body sinks body m (the waterline just under the top of its back, the scutes out), the head only head m
// (eyes, the nostril boss and the top of the skull out), eased between over the neck (z from h0 to h1)
const GT = { body: 0.37, head: 0.2, h0: 0.75, h1: 1.35, clear: 0.065 };
// the triangle writer every piece uses: faces turned away from an inside point, a colour per face with a little
// mottling, then through o.m (rigid plus a uniform scale, so the facing holds)
function gtKit(b, o) {
  const e = o.m ? o.m.elements : null, rf = o.rf || mulberry32(11), sk = o.sink || GT, sink = (z) => lerp(sk.body, sk.head, smoothstep(GT.h0, GT.h1, z));
  // afloat, nothing lies within GT.clear of the surface (y 0): a corner that close is moved out to it, up or down, so no
  // face lies on the water and flickers through it
  const tw = (p) => { const x = p[0], z = p[2]; let y = p[1] - (o.sub ? lerp(sk.body, sk.head, smoothstep(GT.h0, GT.h1, z)) : 0); if (o.sub && Math.abs(y) < GT.clear) y = y < 0 ? -GT.clear : GT.clear; return e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z]; };
  const tri = (a, c, d, cl, ins, vary = 0.045) => {
    const u0 = c[0] - a[0], u1 = c[1] - a[1], u2 = c[2] - a[2], v0 = d[0] - a[0], v1 = d[1] - a[1], v2 = d[2] - a[2];
    const n0 = u1 * v2 - u2 * v1, n1 = u2 * v0 - u0 * v2, n2 = u0 * v1 - u1 * v0;
    const q0 = (a[0] + c[0] + d[0]) / 3 - ins[0], q1 = (a[1] + c[1] + d[1]) / 3 - ins[1], q2 = (a[2] + c[2] + d[2]) / 3 - ins[2];
    if (o.sub && a[1] - sink(a[2]) < -0.15 && c[1] - sink(c[2]) < -0.15 && d[1] - sink(d[2]) < -0.15) return; // afloat and wholly under: unseen
    if (n0 * q0 + n1 * q1 + n2 * q2 < 0) { const t = c; c = d; d = t; }
    const k = 1 + (rf() * 2 - 1) * vary, C = col(cl);
    for (const p of [a, c, d]) { const w = tw(p); b.p.push(w[0], w[1], w[2]); b.c.push(C.r * k, C.g * k, C.b * k); }
  };
  return { tri, quad: (a, c, d, f, cl, ins, vary) => { const k = rf(); tri(a, c, d, cl, ins, 0); tri(a, d, f, cl, ins, 0); void k; }, rf, sub: !!o.sub };
}
// the spine: from the snout tip at z0 straight back down -z, bending bend(s) radians a metre at s metres from the snout.
// pt(s, x, y): the point x across it (x > 0 on the gator's left, +x in its frame) and y up, s back from the snout
function gtSpine(z0, bend) {
  const ds = 0.02, n = 300, X = [0], Z = [z0], H = [0];
  for (let i = 1; i < n; i++) { const h = H[i - 1] + bend((i - 0.5) * ds) * ds; H.push(h); X.push(X[i - 1] - Math.sin(h) * ds); Z.push(Z[i - 1] - Math.cos(h) * ds); }
  const at = (s) => { const f = clamp(s / ds, 0, n - 1.001), i = Math.floor(f), t = f - i; return [lerp(X[i], X[i + 1], t), lerp(Z[i], Z[i + 1], t), lerp(H[i], H[i + 1], t)]; };
  return { at, pt: (s, x, y) => { const [cx, cz, h] = at(s); return [cx + Math.cos(h) * x, y, cz - Math.sin(h) * x]; } };
}
// a ring table [s, half-width, bottom, top] read at any s
const gtRing = (R, s) => { if (s <= R[0][0]) return R[0]; for (let i = 1; i < R.length; i++) if (s <= R[i][0]) { const a = R[i - 1], c = R[i], t = (s - a[0]) / (c[0] - a[0]); return [s, lerp(a[1], c[1], t), lerp(a[2], c[2], t), lerp(a[3], c[3], t)]; } return R[R.length - 1]; };
// a body lofted through rings along a spine: prof is the ring's outline ([-1..1 across, 0..1 bottom to top]), paint(i,
// j, s) the colour of the face between rings i, i + 1 and outline points j, j + 1; pt maps (s, x, y) to the frame
function gtLoft(K, pt, rings, prof, paint) {
  const at = (r, j) => pt(r[0], prof[j][0] * r[1], r[2] + prof[j][1] * (r[3] - r[2]));
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i], r1 = rings[i + 1], sm = (r0[0] + r1[0]) / 2, ins = pt(sm, 0, (r0[2] + r0[3] + r1[2] + r1[3]) / 4);
    for (let j = 0; j < prof.length - 1; j++) K.quad(at(r0, j), at(r0, j + 1), at(r1, j + 1), at(r1, j), paint(i, j, sm), ins);
  }
}
// a scute: a low pyramid on the back, its keel leaning back; cf faces forward and out, cb the other two (plates of light and dark)
function gtBump(K, pt, s, x, y, ls, ws, h, cf, cb) {
  const A = pt(s + ls, x - ws, y), B = pt(s + ls, x + ws, y), C = pt(s - ls, x + ws, y), D = pt(s - ls, x - ws, y), T = pt(s - ls * 0.25, x, y + h), ins = pt(s, x, y - 0.06);
  K.tri(A, B, T, cf, ins); K.tri(B, C, T, x > 0 ? cf : cb, ins); K.tri(C, D, T, cb, ins); K.tri(D, A, T, x > 0 ? cb : cf, ins);
}
// a crest tooth on the tail (a thin ridge leaning back), or a tooth in the jaw (h < 0: pointing down)
function gtTooth(K, pt, s, x, y, l, t, h, c1, c2) {
  const ins = pt(s, x, y - Math.sign(h) * 0.05), T = pt(s - (h > 0 ? l * 0.45 : 0), x, y + h);
  K.tri(pt(s + l, x - t, y), pt(s - l, x - t, y), T, c1, ins); K.tri(pt(s + l, x + t, y), pt(s - l, x + t, y), T, c2, ins);
}
// a limb through joints pts with radii rs: a prism of `sides` faces, each joint's ring square to the limb there
function gtLimb(K, pts, rs, cl, sides = 4, cl2) {
  const V = THREE.Vector3, up = new V(0, 1, 0), rings = pts.map((p, i) => {
    const a = new V(...pts[Math.max(0, i - 1)]), c = new V(...pts[Math.min(pts.length - 1, i + 1)]), d = c.sub(a).normalize();
    const sd = new V().crossVectors(d, up).normalize(), u2 = new V().crossVectors(sd, d).normalize();
    return Array.from({ length: sides }, (_, k) => { const a2 = k / sides * TAU; return [p[0] + (u2.x * Math.cos(a2) + sd.x * Math.sin(a2)) * rs[i], p[1] + (u2.y * Math.cos(a2) + sd.y * Math.sin(a2)) * rs[i] * 0.8, p[2] + (u2.z * Math.cos(a2) + sd.z * Math.sin(a2)) * rs[i]]; });
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const ins = pts[i].map((v, k) => (v + pts[i + 1][k]) / 2);
    for (let k = 0; k < sides; k++) { const k1 = (k + 1) % sides; K.quad(rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k], cl2 && (k === 0 || k1 === 0) ? cl2 : cl, ins); }
  }
}
// a webbed foot flat on the ground: toes fanned round the direction yaw (0: +z), a low dome over the palm
function gtFoot(K, c, yaw, len, toes, spread, cl, claw) {
  const out = [], P_ = (a, r) => [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r];
  out.push(P_(yaw + Math.PI - 0.75, len * 0.42));
  for (let k = 0; k < toes; k++) { const a = yaw + spread - 2 * spread * k / (toes - 1); out.push(P_(a, len)); if (k < toes - 1) out.push(P_(a - spread / (toes - 1), len * 0.48)); }
  out.push(P_(yaw + Math.PI + 0.75, len * 0.42));
  const top = [c[0], c[1] + len * 0.28, c[2]], ins = [c[0], c[1] - 0.2, c[2]];
  for (let k = 0; k < out.length; k++) { const n = out[(k + 1) % out.length], tip = k % 2 === 1 || (k + 1) % 2 === 1; K.tri(top, out[k], n, claw && k % 2 === 1 && k < out.length - 1 ? cl : cl, ins); void tip; }
}
// a cone of n faces on a base point (eyes, nostrils), its apex nudged by (ax, az)
function gtCone(K, c, r, h, n, cl, ax = 0, az = 0, cl2) {
  const ap = [c[0] + ax, c[1] + h, c[2] + az], ins = [c[0], c[1] - 0.05, c[2]];
  for (let k = 0; k < n; k++) { const a0 = k / n * TAU, a1 = (k + 1) / n * TAU; K.tri([c[0] + Math.sin(a0) * r, c[1], c[2] + Math.cos(a0) * r], [c[0] + Math.sin(a1) * r, c[1], c[2] + Math.cos(a1) * r], ap, cl2 && k % 2 ? cl2 : cl, ins); }
}
// a low dome of n faces (an eye, a nostril boss): a ring at 0.62 of its height, then a point; cl2 on every other face
function gtDome(K, c, r, h, n, cl, ax = 0, az = 0, cl2) {
  const ins = [c[0], c[1] - 0.05, c[2]], top = [c[0] + ax, c[1] + h, c[2] + az], ring = (f, y, dx, dz) => Array.from({ length: n }, (_, k) => [c[0] + dx + Math.sin(k / n * TAU) * r * f, c[1] + y, c[2] + dz + Math.cos(k / n * TAU) * r * f]);
  const A = ring(1, 0, 0, 0), B = ring(0.7, h * 0.62, ax * 0.62, az * 0.62);
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n, cc = cl2 && k % 2 ? cl2 : cl; K.quad(A[k], A[k1], B[k1], B[k], cc, ins); K.tri(B[k], B[k1], top, cc, ins); }
}
// the outline of a flat-backed body (left bottom, over the top, right bottom)
const GT_FLAT = [[-0.84, 0], [-1, 0.4], [-0.84, 0.78], [-0.4, 1], [0.4, 1], [0.84, 0.78], [1, 0.4], [0.84, 0]];

/* C: the character. Chunkier, a bigger head held up with the jaw ajar (the lower jaw on the ground, the skull tipped up
   at the hinge), a pale mouth, a row of white teeth top and bottom, a cream belly showing along the flanks, big yellow
   eyes with slit pupils, round bumps of scutes. */
// how deep the floating C sinks: the body (its belly to the surface, m at size 1) and the head
const GT_C = { body: 0.42, head: 0.22 };
// the walk (Hanno: a rough walk cycle for the gators that move): poses of the cycle built once (n), the body's travelling
// S (bend: radians a metre at its peak, over a wave of `wave` m), each foot's stride either way and lift (m), the metres
// travelled in one cycle (len, at size 1); afloat, the tail sways (sway: radians a metre at the tail, poses ns, period s)
const GT_WALK = { n: 6, bend: 0.45, wave: 2.6, stride: 0.2, lift: 0.08, len: 1.3, sway: 0.35, ns: 4, period: 3.2 };
function gatorC(b, o = {}) {
  const K = gtKit(b, { ...o, sink: GT_C }), sw = o.swing == null ? 0.3 : o.swing, z0 = 2.25, gape = K.sub ? 0 : (o.gape == null ? 0.17 : o.gape);
  const wk = o.walk, sy = o.sway || 0, W_ = GT_WALK;
  const sp = gtSpine(z0, (s) => sw * smoothstep(2.85, 3.6, s) + (wk == null ? 0 : W_.bend * Math.sin(TAU * (s / W_.wave - wk)) * smoothstep(0.95, 1.7, s)) + sy * W_.sway * smoothstep(2.6, 3.4, s)), pt = sp.pt;
  const C = { top: '#3d4529', top2: '#454e30', side: '#5a643c', belly: '#ddd2a6', head: '#4a5335', jaw: '#cfc398', mouth: '#e6b9a0', tooth: '#fbf7ea', eye: '#f2c63a', pupil: '#16170f', bump: '#56603b', bumpD: '#2f3522', foot: '#434b30' };
  // the skull tips up about the hinge (s hs, y hy): its tip rises, the lower jaw stays on the ground
  const hs = 1.02, hy = 0.13, ca = Math.cos(gape), sa = Math.sin(gape);
  const ptH = (s, x, y) => { const ds = hs - s, dy = y - hy, [cx, , cz] = pt(hs, x, 0); return [cx, hy + dy * ca + ds * sa, cz + ds * ca - dy * sa]; };
  // the skull (its underside the roof of the mouth) and the lower jaw (its top the mouth's floor)
  const RH = [[0.0, 0.05, 0.13, 0.18], [0.06, 0.155, 0.1, 0.225], [0.2, 0.2, 0.1, 0.26], [0.42, 0.19, 0.1, 0.26], [0.7, 0.27, 0.11, 0.31], [0.92, 0.32, 0.12, 0.35], [1.1, 0.33, 0.13, 0.35]];
  gtLoft(K, ptH, RH, [[-1, 0], [-1, 0.42], [-0.8, 0.82], [-0.38, 1], [0.38, 1], [0.8, 0.82], [1, 0.42], [1, 0], [-1, 0]], (i, j) => j === 7 ? C.mouth : j === 0 || j === 6 ? C.side : j === 3 ? C.top2 : C.head);
  const RJ = [[0.04, 0.06, 0.03, 0.1], [0.1, 0.14, 0.01, 0.11], [0.24, 0.18, 0.0, 0.11], [0.48, 0.18, 0.0, 0.11], [0.76, 0.26, 0.01, 0.12], [1.04, 0.3, 0.03, 0.14]];
  gtLoft(K, pt, RJ, [[0.72, 0], [1, 0.5], [0.94, 1], [-0.94, 1], [-1, 0.5], [-0.72, 0]], (i, j) => j === 2 ? C.mouth : C.jaw); // (no underside: it lies on the ground)
  for (let s = 0.12; s < 0.8; s += 0.15) for (const sd of [-1, 1]) {
    { const r = gtRing(RH, s); gtTooth(K, ptH, s, sd * r[1] * 0.97, r[2] + 0.005, 0.026, 0.02, -0.055, C.tooth, C.tooth); }
    { const r = gtRing(RJ, s + 0.05); gtTooth(K, pt, s + 0.05, sd * r[1] * 0.9, r[3] - 0.005, 0.024, 0.018, 0.05, C.tooth, C.tooth); }
  }
  // the body from the neck
  const R = [[0.98, 0.28, 0.04, 0.33], [1.22, 0.32, 0.03, 0.37], [1.5, 0.42, 0.03, 0.44], [1.92, 0.52, 0.02, 0.5], [2.34, 0.53, 0.02, 0.5], [2.7, 0.43, 0.03, 0.46],
    [3.0, 0.3, 0.04, 0.41], [3.6, 0.2, 0.055, 0.34], [4.5, 0.09, 0.07, 0.21], [5.05, 0.012, 0.08, 0.12]];
  gtLoft(K, pt, R, GT_FLAT, (i, j, s) => j === 0 || j === 6 ? (s < 2.9 ? C.belly : C.side) : j === 1 || j === 5 ? C.side : j === 2 || j === 4 ? C.top2 : C.top);
  for (let s = 1.35; s < 2.85; s += 0.26) { const r = gtRing(R, s); for (const sd of [-1, 1]) gtBump(K, pt, s, sd * r[1] * 0.27, r[3] - 0.015, 0.08, 0.075, 0.08, C.bump, C.bumpD); }
  for (let s = 3.0; s < 4.9; s += 0.19) { const r = gtRing(R, s); gtTooth(K, pt, s, 0, r[3] - 0.01, 0.075, 0.03, 0.08 * (1.25 - (s - 3) * 0.45), C.bump, C.bumpD); }
  // big eyes: a boss, a yellow iris, a black slit; two nostrils
  for (const sd of [-1, 1]) {
    const r = gtRing(RH, 0.9), e = ptH(0.9, sd * 0.19, r[3] - 0.03), ei = ptH(0.9, sd * 0.205, r[3] + 0.02);
    gtCone(K, e, 0.115, 0.09, 6, C.head); gtDome(K, ei, 0.075, 0.06, 5, C.eye, sd * 0.012);
    K.tri([ei[0] + sd * 0.02, ei[1] + 0.066, ei[2] + 0.05], [ei[0] + sd * 0.02, ei[1] + 0.066, ei[2] - 0.05], [ei[0] + sd * 0.062, ei[1] + 0.03, ei[2]], C.pupil, [ei[0] - sd * 0.1, ei[1], ei[2]], 0);
    gtCone(K, ptH(0.07, sd * 0.045, 0.19), 0.035, 0.035, 4, C.pupil);
  }
  if (!K.sub) for (const sd of [-1, 1]) {
    // walking, the legs step in diagonal pairs (front left with rear right): each foot sweeps back along the ground
    // (stance) and comes forward lifted (swing); f: how far forward (m), l: how high
    const leg = (p) => { if (wk == null) return [0, 0]; const a = TAU * (wk + p); return [-W_.stride * Math.sin(a), W_.lift * Math.max(0, Math.cos(a))]; };
    const [ff, fl] = leg(sd > 0 ? 0 : 0.5), [rf, rl] = leg(sd > 0 ? 0.5 : 0);
    gtLimb(K, [pt(1.5, sd * 0.26, 0.22), pt(1.64 + ff * 0.5, sd * 0.68, 0.15 + fl * 0.6), pt(1.36 + ff, sd * 0.82, 0.06 + fl)], [0.125, 0.095, 0.075], C.side, 4, C.top2);
    gtFoot(K, pt(1.25 + ff, sd * 0.86, 0.012 + fl), sd * 0.45, 0.19, 4, 0.7, C.foot);
    gtLimb(K, [pt(2.62, sd * 0.28, 0.24), pt(2.44 + rf * 0.5, sd * 0.76, 0.17 + rl * 0.6), pt(2.8 + rf, sd * 0.94, 0.06 + rl)], [0.15, 0.11, 0.085], C.side, 4, C.top2);
    gtFoot(K, pt(2.93 + rf, sd * 1.0, 0.012 + rl), Math.PI - sd * 0.55, 0.25, 4, 0.6, C.foot);
  }
}

// what every Florida builder uses: placement tests against the water and the road, a local frame, and the props
function flTools(c) {
  const { st, R, half, gy, getB } = c, L = lmTools(c), wy = st.water ? st.water.y : -99;
  const add = (proto, x, y, z, ry, sx, sy, sz, cl, vary, rx, rz) => getB(x, z).add(proto, mkMat(x, y, z, ry, sx, sy, sz, rx || 0, rz || 0), col(cl), vary || 0, R.f);
  const dry = (x, z, m = 0.25) => !underWater(st.water, gy(x, z), -m, x, z);
  const wet = (x, z) => underWater(st.water, gy(x, z), 0.3, x, z);
  const free = (x, z, r, road = 1.5) => c.occFree(x, z, r) && c.roadOK(x, z, r + road);
  // (u along yaw, v to its left) from x, z
  const at = (x, z, yaw, u, v) => [x + Math.sin(yaw) * u + Math.cos(yaw) * v, z + Math.cos(yaw) * u - Math.sin(yaw) * v];
  // the yaw that turns a thing at lat side `side` of road sample i to face the road
  const face = (i, side) => st.H[clamp(Math.round(i), 0, st.N - 1)] - side * Math.PI / 2;
  const ground = (x, z, yaw, w, d) => { let g = 1e9; for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]]) { const [px, pz] = at(x, z, yaw, u * d / 2, v * w / 2); g = Math.min(g, gy(px, pz)); } return g; };
  const T = { st, R, half, gy, getB, wy, add, dry, wet, free, at, face, ground, box: L.box, solid: L.solid };
  // a house: on stilts over sand or water if o.stilts, a porch on its front (+u, facing the road), pitched tin roof,
  // shuttered windows; a collider and a scenery exclusion round it
  T.house = (x, z, yaw, w, d, h, o = {}) => {
    const g0 = Math.max(ground(x, z, yaw, w + 3, d + 3), wy), y0 = o.stilts ? g0 + o.stilts : g0 + 0.25;
    const wall = o.wall || R.pick(c.B.house), roof = o.roof || R.pick(c.B.roof), trim = o.trim || FL.white, P2 = (u, v) => at(x, z, yaw, u, v);
    if (o.stilts) for (const u of [-d / 2 + 0.4, 0, d / 2 - 0.4]) for (const v of [-w / 2 + 0.4, w / 2 - 0.4]) { const [px, pz] = P2(u, v); add(P.box, px, Math.min(gy(px, pz), wy) - 0.8, pz, yaw, 0.32, y0 - Math.min(gy(px, pz), wy) + 0.8, 0.32, FL.wood2); }
    add(P.box, x, y0 - 0.3, z, yaw, w + 0.3, 0.3, d + 0.3, FL.white);
    add(P.box, x, y0, z, yaw, w, h, d, wall, 0.03);
    getB(x, z).add(P.roof, mkMat(x, y0 + h, z, yaw, w * 1.12, o.pitch || h * 0.42, d * 1.1), col(roof), 0.02, R.f);
    // porch: floor, posts, rail and its own low roof
    const pd = o.porch === false ? 0 : 2.2;
    if (pd) {
      const [qx, qz] = P2(d / 2 + pd / 2, 0);
      add(P.box, qx, y0 - 0.25, qz, yaw, w, 0.25, pd, FL.plank);
      for (const v of [-w / 2 + 0.2, -w / 6, w / 6, w / 2 - 0.2]) { const [px, pz] = P2(d / 2 + pd - 0.15, v); add(P.box, px, y0, pz, yaw, 0.16, 2.6, 0.16, trim); }
      const [rx, rz] = P2(d / 2 + pd - 0.15, 0); add(P.box, rx, y0 + 0.85, rz, yaw, w, 0.1, 0.1, trim);
      add(P.box, qx, y0 + 2.6, qz, yaw, w + 0.2, 0.14, pd + 0.2, roof);
      if (o.stilts) { const [sx, sz] = P2(d / 2 + pd + 1.3, w / 2 - 0.8); add(P.box, sx, (y0 + g0) / 2 - 0.4, sz, yaw, 0.9, 0.2, 3.2, FL.plank, 0, -Math.atan2(y0 - g0, 2.6)); }
    }
    // windows with shutters on the front and the sides, a door
    const sh = o.shutter || R.pick(['#3f7f8a', '#2f6f5a', '#5a7fae', '#b8566a', '#ffffff']);
    for (const v of [-w / 3, w / 3]) { const [px, pz] = P2(d / 2 + 0.04, v); add(P.box, px, y0 + 1.0, pz, yaw, 0.9, 1.1, 0.06, FL.glass); for (const e of [-0.6, 0.6]) { const [qx2, qz2] = P2(d / 2 + 0.05, v + e); add(P.box, qx2, y0 + 1.0, qz2, yaw, 0.32, 1.15, 0.06, sh); } }
    { const [px, pz] = P2(d / 2 + 0.05, 0); add(P.box, px, y0, pz, yaw, 0.95, 2.05, 0.06, o.door || c.B.door); }
    for (const sv of [1, -1]) for (let u = -d / 2 + 1.6; u < d / 2 - 1; u += 2.8) { const [px, pz] = P2(u, sv * (w / 2 + 0.04)); add(P.box, px, y0 + 1.0, pz, yaw + Math.PI / 2, 0.8, 1.0, 0.06, FL.glass); }
    if (h > 5) for (const v of [-w / 3, w / 3]) { const [px, pz] = P2(d / 2 + 0.04, v); add(P.box, px, y0 + 3.9, pz, yaw, 0.9, 1.1, 0.06, FL.glass); }
    if (!o.noAC) { const [ax, az] = P2(-d / 2 - 0.5, w / 4); add(P.box, ax, y0 - (o.stilts ? 0.3 : 0.25), az, yaw, 0.8, 0.7, 0.6, '#d6d8d4'); }
    T.solid(x, z, yaw, w + 0.4, d + 0.4 + pd * 2); c.occAdd(x, z, Math.hypot(w, d + pd * 2) / 2 + 1.2);
    return y0;
  };
  // a board on two posts with a painted name (its own small canvas texture; a stage has only a handful)
  T.sign = (x, z, yaw, w, h, text, o = {}) => {
    const y = (o.y != null ? o.y : gy(x, z)) + (o.lift != null ? o.lift : 2.2), cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const cx = cv.getContext('2d'); cx.fillStyle = o.bg || '#f1ede4'; cx.fillRect(0, 0, cv.width, cv.height);
    if (o.band) { cx.fillStyle = o.band; cx.fillRect(0, 0, cv.width, cv.height * 0.14); cx.fillRect(0, cv.height * 0.86, cv.width, cv.height * 0.14); }
    cx.fillStyle = o.fg || '#2a2824'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const lines = String(text).split('\n'); let fs = Math.min(cv.height / (lines.length + 0.6), 130); cx.font = `${o.weight || 500} ${fs}px Jost, Futura, "Helvetica Neue", sans-serif`;
    for (const ln of lines) while (cx.measureText(ln).width > cv.width * 0.9 && fs > 10) { fs -= 4; cx.font = `${o.weight || 500} ${fs}px Jost, Futura, "Helvetica Neue", sans-serif`; }
    lines.forEach((ln, k) => cx.fillText(ln, cv.width / 2, cv.height * (k + 0.5) / lines.length + (lines.length > 1 ? 0 : 4)));
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const fm = new THREE.MeshLambertMaterial({ map: tex }), sm = new THREE.MeshLambertMaterial({ color: o.bg || '#f1ede4' });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [sm, sm, sm, sm, fm, fm]); m.position.set(x, y + h / 2, z); m.rotation.y = yaw; m.castShadow = true; c.W.group.add(m);
    if (o.posts !== false) for (const v of [-w / 2 + 0.3, w / 2 - 0.3]) { const [px, pz] = at(x, z, yaw, 0, v); add(P.box, px, gy(px, pz) - 0.3, pz, yaw, 0.16, y - gy(px, pz) + 0.3, 0.16, o.post || FL.dark); }
    c.occAdd(x, z, w / 2 + 0.5);
  };
  // a parked car: body, cabin, glass and wheels
  T.car = (x, z, yaw, cl) => {
    const y = gy(x, z) - 0.05; cl = cl || R.pick(FL.carCols);
    add(P.box, x, y + 0.35, z, yaw, 1.8, 0.62, 4.3, cl, 0.03); const [cx2, cz2] = at(x, z, yaw, -0.3, 0); add(P.box, cx2, y + 0.95, cz2, yaw, 1.6, 0.6, 2.3, cl);
    add(P.box, cx2, y + 1.0, cz2, yaw, 1.64, 0.42, 2.0, FL.glass);
    for (const u of [-1.35, 1.35]) for (const v of [-0.85, 0.85]) { const [wx, wz] = at(x, z, yaw, u, v); add(P.cyl8, wx, y + 0.34, wz, yaw + Math.PI / 2, 0.34, 0.24, 0.34, '#222', 0, 0, Math.PI / 2); }
    T.solid(x, z, yaw, 1.9, 4.4); c.occAdd(x, z, 2.5);
  };
  // boats: a centre-console fisherman, a sailboat, an airboat. y is the waterline
  T.boat = (x, y, z, yaw, len, cl, kind = 'fish', b = null, ox = 0, oy = 0, oz = 0) => {
    const ad = b ? (proto, px, py, pz, ry, sx, sy, sz, c2, rx2, rz2) => b.add(proto, mkMat(px - ox, py - oy, pz - oz, ry, sx, sy, sz, rx2 || 0, rz2 || 0), col(c2)) : (proto, px, py, pz, ry, sx, sy, sz, c2, rx2, rz2) => add(proto, px, py, pz, ry, sx, sy, sz, c2, 0.02, rx2, rz2);
    const w = len * 0.34, P2 = (u, v) => at(x, z, yaw, u, v);
    if (kind === 'airboat') { glAirboatInto(b || getB(x, z), mkMat(x - (b ? ox : 0), y - (b ? oy : 0), z - (b ? oz : 0), yaw, len / 6.4, len / 6.4, len / 6.4), cl); return; } // (glAirboat)
    ad(P.box, x, y - 0.4, z, yaw, w, 0.9, len * 0.72, cl);
    const [nx, nz] = P2(len * 0.36, 0); ad(P.box, nx, y - 0.4, nz, yaw + Math.PI / 4, w * 0.7, 0.9, w * 0.7, cl);
    ad(P.box, x, y + 0.48, z, yaw, w * 0.9, 0.06, len * 0.7, '#ece6d6');
    if (kind === 'sail') {
      const [cx3, cz3] = P2(-len * 0.05, 0); ad(P.box, cx3, y + 0.5, cz3, yaw, w * 0.6, 0.7, len * 0.32, FL.white);
      const [mx, mz] = P2(len * 0.12, 0); ad(P.cyl5, mx, y + 0.5, mz, yaw, 0.07, len * 1.15, 0.07, '#d8d2c2');
      const [gx, gz] = P2(-len * 0.08, 0); ad(P.box, gx, y + 1.7, gz, yaw, 0.12, 0.12, len * 0.42, '#d8d2c2'); ad(P.box, gx, y + 1.85, gz, yaw, 0.3, 0.25, len * 0.4, '#2f4a6f');
    } else {
      const [cx3, cz3] = P2(0, 0); ad(P.box, cx3, y + 0.5, cz3, yaw, w * 0.45, 0.9, len * 0.14, FL.white);
      for (const u of [len * 0.1, -len * 0.1]) for (const v of [-w * 0.3, w * 0.3]) { const [px, pz] = P2(u, v); ad(P.box, px, y + 0.5, pz, yaw, 0.06, 1.9, 0.06, '#c9ccc8'); }
      ad(P.box, cx3, y + 2.4, cz3, yaw, w * 0.75, 0.1, len * 0.26, cl === FL.white ? FL.teal : FL.white);
      const [ex, ez] = P2(-len * 0.38, 0); ad(P.box, ex, y + 0.1, ez, yaw, 0.5, 1.0, 0.5, '#2a2a2a');
    }
  };
  // an alligator (gatorC): lying on the ground at y, or afloat (sub) with y the water's surface. In b (a Batch) at a local
  // origin, or in the world's batches. Built once per pose and tail swing (glGatorRaw) and copied in through its matrix,
  // each a shade lighter or darker (built one by one, two hundred of them cost the stage most of a second)
  T.gator = (x, y, z, yaw, s, sub, b = null, ox = 0, oy = 0, oz = 0, swing = 0.3) => {
    glPutRaw(b || getB(x, z), glGatorRaw(!!sub, swing), mkMat(x - ox, y - oy, z - oz, yaw, s, s, s), b ? 1 : 1 + (R.f() * 2 - 1) * 0.07);
  };
  // a wading bird: an egret (white) or a heron (blue-grey), standing on one spot
  T.bird = (x, y, z, yaw, cl = FL.white, s = 1) => {
    add(P.box, x, y + 0.55 * s, z, yaw, 0.26 * s, 0.32 * s, 0.6 * s, cl); const [nx, nz] = at(x, z, yaw, 0.32 * s, 0); add(P.box, nx, y + 0.8 * s, nz, yaw, 0.08 * s, 0.5 * s, 0.08 * s, cl);
    const [bx, bz] = at(x, z, yaw, 0.46 * s, 0); add(P.box, bx, y + 1.25 * s, bz, yaw, 0.06 * s, 0.06 * s, 0.32 * s, '#e3b23c');
    for (const v of [-0.06, 0.06]) { const [lx, lz] = at(x, z, yaw, 0, v * s); add(P.box, lx, y, lz, 0, 0.03, 0.56 * s, 0.03, '#2a2928'); }
  };
  // sawgrass in the shallows, a lily pad, a cluster of cattails
  // reeds stand in the water where it is water (up to just under its surface), on their own ground everywhere else: a
  // lake given as polygons (Sakura Pass's, high on the mountain) is no level for the town below it
  T.sawgrass = (x, z, s = 1, n = 5) => { const y = wet(x, z) ? Math.max(gy(x, z), wy - 0.1) : gy(x, z); for (let k = 0; k < n; k++) add(P.cone5, x + R.range(-.8, .8) * s, y - 0.1, z + R.range(-.8, .8) * s, R.f() * 3, 0.22 * s, R.range(0.9, 1.5) * s, 0.22 * s, c.B.tuft, 0.12); };
  // reeds and cattails at the waterline; a clump of the prairie's golden sawgrass (the river of grass)
  T.reeds = (x, z, s = 1) => { const y = Math.max(gy(x, z), wy - 0.2); for (let k = 0; k < 4; k++) { const px = x + R.range(-.9, .9) * s, pz = z + R.range(-.9, .9) * s, h = R.range(1.1, 2.1) * s; add(P.cyl5, px, y - 0.1, pz, 0, 0.045, h, 0.045, R.pick(['#6f7f45', '#7f8a4c', '#8a8f52', '#94904f']), 0.08, R.range(-.15, .15), R.range(-.15, .15)); if (k < 1) add(P.cyl5, px, y - 0.1 + h * 0.8, pz, 0, 0.08, 0.32, 0.08, '#6b4a32'); } };
  T.prairie = (x, z, s = 1, n = 6) => { const y = gy(x, z); for (let k = 0; k < n; k++) add(P.cone5, x + R.range(-1.3, 1.3) * s, y - 0.1, z + R.range(-1.3, 1.3) * s, R.f() * 3, R.range(0.25, 0.4) * s, R.range(0.8, 1.5) * s, R.range(0.25, 0.4) * s, R.pick(['#b3a35b', '#a39a52', '#c2b06a', '#8f9150', '#9fa05a']), 0.1); };
  T.lily = (x, z) => { add(P.cyl8, x, wy + 0.01, z, R.f() * 3, R.range(0.35, 0.7), 0.03, R.range(0.35, 0.7), R.pick(['#5f8a45', '#6f9a4f', '#4f7a3f'])); if (R.chance(0.15)) add(P.ico, x + 0.2, wy + 0.08, z, 0, 0.1, 0.07, 0.1, R.pick(['#f1ede4', '#f2c9d4'])); };
  // a palmetto: a fan of stiff fronds low to the ground
  T.palmetto = (x, z, s = 1, n = 7) => { const y = gy(x, z), cl = R.pick(c.B.bush); for (let k = 0; k < n; k++) { const a = k / n * TAU + R.f() * 0.3; add(P.box, x + Math.sin(a) * 0.5 * s, y + 0.35 * s, z + Math.cos(a) * 0.5 * s, a, 0.55 * s, 0.05, 1.3 * s, cl, 0.08, 0.6); } c.occAdd(x, z, 1.1 * s); };
  // a dock on posts: planks at deck height y over len metres along yaw
  T.dock = (x, z, yaw, len, w, y = wy + 0.6) => {
    add(P.box, x, y - 0.15, z, yaw, w, 0.15, len, FL.plank, 0.04);
    for (let u = -len / 2 + 0.5; u <= len / 2; u += 3) for (const v of [-w / 2 + 0.15, w / 2 - 0.15]) { const [px, pz] = at(x, z, yaw, u, v); add(P.cyl5, px, wy - 1.2, pz, 0, 0.13, y - wy + 1.6, 0.13, FL.wood2); }
    c.occAdd(x, z, Math.max(len, w) / 2 + 0.5);
  };
  // a chickee: the Seminole hut, a thatched roof on four cypress poles
  T.chickee = (x, z, yaw, w = 4, d = 5) => {
    const y = gy(x, z) - 0.1;
    for (const u of [-d / 2, d / 2]) for (const v of [-w / 2, w / 2]) { const [px, pz] = at(x, z, yaw, u, v); add(P.cyl5, px, y, pz, 0, 0.14, 3.0, 0.14, FL.wood); }
    getB(x, z).add(P.roof, mkMat(x, y + 2.9, z, yaw, w + 1.6, 2.2, d + 1.4), col(R.pick([FL.thatch, FL.thatch2])), 0.04, R.f);
    add(P.box, x, y + 0.75, z, yaw, 1.4, 0.08, 2.4, FL.plank); T.solid(x, z, yaw, w, d); c.occAdd(x, z, Math.hypot(w, d) / 2 + 1);
  };
  T.picket = (x0, z0, x1, z1, cl = FL.white) => { const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0); for (let s = 0; s <= L; s += 0.5) { const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; add(P.box, x, gy(x, z) - 0.1, z, yaw, 0.1, 1.0, 0.08, cl); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; add(P.box, mx, gy(mx, mz) + 0.6, mz, yaw, 0.05, 0.08, L, cl); };
  T.lamp = (x, z, h = 7, y) => { const yy = y != null ? y : gy(x, z); add(P.cyl5, x, yy - 0.2, z, 0, 0.1, h, 0.1, '#4a4c4f'); add(P.box, x, yy + h - 0.3, z, 0, 0.6, 0.2, 0.4, '#fff1cf'); c.addCircle(x, z, 0.2, 'pole'); c.occAdd(x, z, 0.8); };
  T.umbrella = (x, z, cl) => { const y = gy(x, z); add(P.cyl5, x, y, z, 0, 0.05, 2.2, 0.05, '#d8d2c2'); add(P.cone7c, x, y + 1.9, z, 0, 1.4, 0.6, 1.4, cl || R.pick(['#e8556a', '#2fa5b0', '#f2b43c', '#f6f2e8'])); c.occAdd(x, z, 1.5); };
  T.table = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y + 0.7, z, yaw, 0.9, 0.08, 1.8, FL.plank); for (const v of [-0.75, 0.75]) { const [px, pz] = at(x, z, yaw, 0, v); add(P.box, px, y + 0.4, pz, yaw, 0.3, 0.06, 1.8, FL.plank); } add(P.box, x, y, z, yaw, 0.12, 0.7, 1.2, FL.wood2); c.occAdd(x, z, 1.4); };
  T.trap = (x, z) => { const y = gy(x, z), n = R.int(2, 5); for (let q = 0; q < n; q++) add(P.box, x + R.range(-.1, .1), y + q * 0.62, z + R.range(-.1, .1), R.f() * 0.3, 0.9, 0.6, 0.9, R.pick(['#c9a24f', '#2f8a8a', '#c8382c', '#8a8d8f']), 0.08); c.occAdd(x, z, 1.1); };
  return T;
}
// fill whatever is still empty within `reach` metres of the road from sample a to b: wet spots get the water's
// plants, dry ones the land's (pick(x, z, wet, d) does the placing)
function flFill(c, T, a, b, reach, step, pick, d0) {
  const { st, half, R } = c;
  for (let i = Math.max(2, a); i < Math.min(st.N - 2, b); i += step / DS) for (const side of [1, -1]) for (let d = d0 || half + 2.4; d < reach; d += step) {
    const [x, z] = st.posAt(i + R.range(-0.4, 0.4) * step / DS, side, d + R.range(-0.45, 0.45) * step);
    if (!c.roadOK(x, z, 1.8) || !c.occFree(x, z, 0.9)) continue;
    pick(x, z, T.wet(x, z), d, i, side);
  }
}

/* ============================================================ Everglades ============================================================ */
// the sections, in metres (the channel runs on past the cut through the braking zone to the first hairpin; the hairpins
// climb over a dry hardwood hammock, esses; then the mangroves)
const GL = { park: [0, GL_AT.alley], alley: [GL_AT.alley, GL_AT.chan], channel: [GL_AT.chan, GL_AT.esses], hammock: [GL_AT.esses, GL_AT.mang], mangrove: [GL_AT.mang, GL_CAMP], camp: [GL_CAMP, 9e9], esses: [GL_AT.esses, GL_AT.mang] };
// is sample i on the outside of a bend (radius 90 m or less) on that side, from 30 m before it to 25 m after? There the
// bank is kept clear of anything solid, so a car that runs wide has room (glShores gives it land)
const glOutside = (i, side) => GL_R.turns.some(t => t.R <= 90 && -t.dir === side && i * DS > t.s0 - 30 && i * DS < t.s1 + 25);
// The airboats' runs, one per lane (lat metres left of the road): waiting in a side canal on the left, in towards the road,
// a corner into the channel (sIn), alongside the road (round the right-hander into the channel on its outside, then down the straight), then a left at sOut into the cross canal under the jump and away.
// Outer lanes come in later and leave earlier, so no run crosses another. R: the corners' size, E: the legs' length (60 m:
// the side canal's far end stays 40 m off gator alley, where each boat waits in sight until it sets off; the cross canal's
// end, where it stops, as far from the road after the jump).
const GL_BOAT = { lanes: [13, 17.5, 22], sIn: [GL_AT.chan, GL_AT.chan + 9, GL_AT.chan + 18], sOut: [GL_JUMP + 15, GL_JUMP + 1, GL_JUMP - 5], R: 24, E: 60, aLat: 26 };
// a run as a polyline resampled every metre: X, Z, heading Hd, the corner speed cap; lIn/lOut where it joins and leaves the
// lane, so the runtime can map the car's progress onto it (glBoatAt)
function glBoatPath(st, lat, sIn, sOut) {
  const { R, E } = GL_BOAT, q = (s) => st.posAt(s / DS, 1, lat), nrm = (s) => { const a = st.posAt(s / DS, 1, 0), b = st.posAt(s / DS, 1, 1); return [b[0] - a[0], b[1] - a[1]]; };
  const pts = [], bez = (a, b, c) => { for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]); } };
  const ci = q(sIn), ni = nrm(sIn), co = q(sOut), no = nrm(sOut);
  pts.push([ci[0] + ni[0] * (R + E), ci[1] + ni[1] * (R + E)], [ci[0] + ni[0] * R, ci[1] + ni[1] * R]);
  bez(pts[1], ci, q(sIn + R)); const kIn = pts.length - 1;
  for (let s = sIn + R + 2; s < sOut - R - 1; s += 2) pts.push(q(s));
  pts.push(q(sOut - R)); const kOut = pts.length - 1;
  bez(q(sOut - R), co, [co[0] + no[0] * R, co[1] + no[1] * R]); pts.push([co[0] + no[0] * (R + E), co[1] + no[1] * (R + E)]);
  const L = [0]; for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const n = Math.floor(L[L.length - 1]), X = new Float32Array(n + 1), Z = new Float32Array(n + 1), Hd = new Float32Array(n + 1), cap = new Float32Array(n + 1);
  for (let m = 0, k = 0; m <= n; m++) { while (k < pts.length - 2 && L[k + 1] < m) k++; const t = (m - L[k]) / Math.max(1e-6, L[k + 1] - L[k]); X[m] = lerp(pts[k][0], pts[k + 1][0], t); Z[m] = lerp(pts[k][1], pts[k + 1][1], t); }
  for (let m = 0; m <= n; m++) { const a = Math.max(0, m - 1), b = Math.min(n, m + 1); Hd[m] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  for (let m = 0; m <= n; m++) { const a = Math.max(0, m - 3), b = Math.min(n, m + 3), turn = Math.abs(wrapA(Hd[b] - Hd[a])) / Math.max(1, b - a); cap[m] = Math.min(60, Math.sqrt(GL_BOAT.aLat / Math.max(1e-4, turn))); }
  return { X, Z, Hd, cap, n, lIn: L[kIn], lOut: L[kOut], sA: sIn + R, sB: sOut - R };
}
// where on its run a boat belongs when the car is at s (its place in the lane is s + lead): before the lane, the metres still to
// go to it; along it, its share of the lane; after it, the metres beyond
function glBoatAt(r, s) { return s <= r.sA ? r.lIn - (r.sA - s) : s <= r.sB ? r.lIn + (s - r.sA) * (r.lOut - r.lIn) / (r.sB - r.sA) : r.lOut + (s - r.sB); }
const glTheme = (s) => s < GL.park[1] ? 'park' : s < GL.alley[1] ? 'alley' : s < GL.channel[1] ? 'channel' : s < GL.hammock[1] ? 'hammock' : s < GL.mangrove[1] ? 'mangrove' : 'camp';
LANDMARKS.glades = (c) => {
  const { st, R, N, H, half, gy } = c, T = flTools(c), W = c.W;
  W.flGators = []; W.flBoats = [];
  // lighter clumps (the stage plants thousands; the other maps keep theirs): fewer blades and fronds, and a lily pad that is
  // one flat disc of 7 faces (GL_PAD) instead of a closed cylinder of 32
  { const sg = T.sawgrass, pm = T.palmetto, wy = T.wy; T.sawgrass = (x, z, s) => sg(x, z, s, 3); T.palmetto = (x, z, s) => pm(x, z, s, 4);
    T.lily = (x, z) => { T.add(GL_PAD(), x, wy + 0.02, z, R.f() * 3, R.range(0.35, 0.7), 1, R.range(0.35, 0.7), R.pick(['#5f8a45', '#6f9a4f', '#4f7a3f'])); if (R.chance(0.15)) T.add(P.ico, x + 0.2, wy + 0.08, z, 0, 0.1, 0.07, 0.1, R.pick(['#f1ede4', '#f2c9d4'])); }; }
  const gB = new Batch(); T.gator(0, 0, 0, 0, 1, false, gB); const gatorGeo = gB.geometry();
  const gS = new Batch(); T.gator(0, 0, 0, 0, 1, true, gS); const gatorSubGeo = gS.geometry(); // afloat: only the back, head and eyes over the water (its origin on the surface)
  // the moving gators' poses (GT_WALK): the walk cycle on land, the tail's sway afloat; a mesh takes the pose of its
  // distance walked or of the clock (glGatorPose), so it costs no more a frame than a still one
  const gW = Array.from({ length: GT_WALK.n }, (_, k) => glGatorGeo(false, 0.3, k / GT_WALK.n, 0));
  const gF = Array.from({ length: GT_WALK.ns }, (_, k) => glGatorGeo(true, 0.3, null, Math.sin(k / GT_WALK.ns * TAU)));
  W.glPoses = { walk: gW, float: gF };
  { const d0 = W.dispose; W.dispose = () => { d0(); for (const g of [gatorGeo, gatorSubGeo, ...gW, ...gF]) g.dispose(); }; }
  const deep = (x, z) => gy(x, z) < T.wy - GL_GATOR_DEEP; // water deep enough to float in, clear of the bed and the beach
  // gators: some lie still on the banks or in the water; near the road a few wait and slide in as the car comes
  // A gator is solid (Hanno: you could drive through them): one on dry ground is a box collider round its body, head and
  // tail; one that slides into the water as you come is a mover, a crash like the crossing gator ('Hit a gator'), and it
  // slides to the first water it faces (within 14 m) and floats there, swimming slowly on: it never vanishes. None lie on
  // a bend's run-off (glOutside), where a car that runs wide must find clear ground.
  const bankGator = (i, side, d, slide) => {
    const [x, z] = st.posAt(i, side, d); if (!c.occFree(x, z, 1.6) || !c.roadOK(x, z, 1.2) || (glOutside(i, side) && d < half + 32)) return false;
    const w = T.wet(x, z), s = R.range(0.8, 1.25), yaw = T.face(i, -side) + R.range(-0.9, 0.9); // facing away from the road, toward the water
    if (w && !deep(x, z)) return false; // the shallows by the beach: it would sit in the mud, half in the ground
    if (!w && d < half + GL_GATOR_OFF + (GL_R.turns.some(t => t.R <= 90 && i * DS > t.s0 - 20 && i * DS < t.s1 + 30) ? 3 : 0)) return false; // on dry ground, off the verge a car uses (more round the bends)
    const y = w ? T.wy : gy(x, z) + 0.02; // (afloat: its origin on the surface; lying: its feet on the ground)
    let run = 0, swim = 0; if (slide && !w) for (let u = 1; u <= 16; u += 0.5) { const [px, pz] = T.at(x, z, yaw, u, 0); if (deep(px, pz)) { run = u + 0.5; break; } }
    if (run) { for (let u = 0.5; u <= 4; u += 0.5) { const [px, pz] = T.at(x, z, yaw, run + u + 2.6 * s, 0); if (!deep(px, pz)) break; swim = u; } } // (its snout stays over deep water too)
    if (run) {
      const m = new THREE.Mesh(gatorGeo, MAT.vc); m.castShadow = true; m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(s); W.group.add(m);
      const g = { m, x, y, z, yaw, s, k: 0, run, swim, geo: gatorGeo, sub: gatorSubGeo, ph: R.f() }; W.flGators.push(g);
      W.movers = (W.movers || []).concat([{ mesh: m, msg: 'Hit a gator', box: { hx: GL_GBOX.hx * s, hy: GL_GBOX.hy * s, hz: GL_GBOX.hz * s }, pose: () => ({ x: m.position.x, y: m.position.y, z: m.position.z, ry: yaw }) }]);
    } else {
      T.gator(x, y, z, yaw, s, w);
      if (!w) { const [bx, bz] = T.at(x, z, yaw, GL_GBOX.z * s, 0); c.addBox(bx, bz, GL_GBOX.hx * s, GL_GBOX.hz * s, yaw, 'rock'); }
    }
    c.occAdd(x, z, 1.8 * s); return true;
  };
  const birds = (x, z, n) => { for (let k = 0; k < n; k++) { const bx = x + R.range(-4, 4), bz = z + R.range(-4, 4); if (!c.roadOK(bx, bz, 1.5)) continue; const w = T.wet(bx, bz); T.bird(bx, w ? T.wy - 0.25 : gy(bx, bz), bz, R.f() * TAU, R.chance(0.7) ? FL.white : '#7f8f9f', R.range(0.9, 1.3)); } };

  // the airboats' runs (GL_BOAT), kept clear before anything is placed: the side canal they come in by, their lanes and the
  // cross canal they leave by read as open water
  const boatRuns = GL_BOAT.lanes.map((lat, k) => glBoatPath(st, lat, GL_BOAT.sIn[k], GL_BOAT.sOut[k]));
  for (const r of boatRuns) for (let m = 0; m <= r.n; m += 2) c.occAdd(r.X[m], r.Z[m], m < r.lIn || m > r.lOut ? 5 : 3);
  for (let s = GL_JUMP - 6; s <= GL_JUMP + 20; s += 4) for (let d = half + 6; d < 160; d += 5) { const [x, z] = st.posAt(s / DS, 1, d); c.occAdd(x, z, 3); }

  /* ---- the gator park: a gift shop, chickees, a parking lot full of cars, the airboat dock on the lagoon ---- */
  {
    const i0 = st.startIdx;
    // left of the road: the lot, the gift shop and the pen
    for (let i = i0 - 12; i < i0 + 120; i += 3) { // (from sample 0: a sample before it has no heading)
      if (i < 0 || glOutside(i, 1)) continue; // the bend's outside is grass, run-off (and the lot's strips fanned out round it)
      const [x, z] = st.posAt(i, 1, half + 11); T.add(P.box, x, gy(x, z) + 0.02, z, H[i], 14, 0.06, DS * 3.05, FL.asphalt, 0.02);
      for (const d of [half + 6.5, half + 15.5]) if ((i - i0) % 6 === 0 && R.chance(0.8) && !glOutside(i, 1) && !(d > half + 10 && Math.abs(i - i0 - 36) < 8)) { const [cx, cz] = st.posAt(i, 1, d); T.car(cx, cz, H[i] + Math.PI / 2 + R.range(-.06, .06)); } // (none under the gator statue)
      c.occAdd(x, z, 6);
    }
    { const k = i0 + 45, [x, z] = st.posAt(k, 1, half + 32), yaw = T.face(k, 1);
      T.house(x, z, yaw, 22, 12, 5, { wall: '#efe2c9', roof: '#5d6a6e', trim: FL.white, noAC: true });
      const [sx, sz] = st.posAt(k + 1, 1, half + 22); T.sign(sx, sz, yaw, 9, 2.4, 'GATOR PARK\nAIRBOAT RIDES · GIFTS', { bg: '#2f6f5a', fg: '#f6f2e8', lift: 3.2 });
      // a big gator statue out front
      const [gx, gz] = st.posAt(k - 9, 1, half + 18); T.add(P.box, gx, gy(gx, gz) - 0.2, gz, yaw, 4, 0.9, 9, '#cfcac0'); T.gator(gx, gy(gx, gz) + 0.7, gz, yaw + 0.4, 2.6, false); // (on the plinth's top) c.occAdd(gx, gz, 5);
    }
    { const k = i0 + 85, [px, pz] = st.posAt(k, 1, half + 30);
      for (let a = 0; a < TAU; a += 0.32) { const fx = px + Math.cos(a) * 9, fz = pz + Math.sin(a) * 7; T.add(P.box, fx, gy(fx, fz) - 0.1, fz, -a, 0.12, 1.2, 1.9, FL.wood); }
      T.add(P.cyl8, px, gy(px, pz) + 0.04, pz, 0, 7, 0.06, 5, '#55705c');
      for (let k2 = 0; k2 < 7; k2++) { const qx = px + R.range(-6, 6), qz = pz + R.range(-4, 4); T.gator(qx, gy(qx, qz) + 0.02, qz, R.f() * TAU, R.range(0.8, 1.3), false, null, 0, 0, 0, R.range(-0.4, 0.4)); }
      c.occAdd(px, pz, 10); c.crowd(k, 1, half + 20, half + 23, 7, 12);
    }
    for (let k = i0 + 20; k < i0 + 130; k += 22) { const [x, z] = st.posAt(k, 1, half + R.range(22, 28)); if (c.occFree(x, z, 3) && !glOutside(k, 1)) T.chickee(x, z, H[k] + R.range(-.3, .3)); }
    // right of the road: the docks and their airboats on the lagoon, tourists queueing (on the straights either side of the
    // first bend; inside it they would pile up)
    for (const i of [i0 + 20, i0 + 36, i0 + 52, i0 + 106, i0 + 122]) {
      const [x, z] = st.posAt(i, -1, half + 24); T.dock(x, z, H[i] + Math.PI / 2, 20, 2.4);
      for (const o of [-6, 6]) { const [bx, bz] = st.posAt(i + o / DS, -1, half + 33); T.boat(bx, T.wy + 0.05, bz, H[i] + Math.PI / 2 + R.range(-.1, .1), 6, R.pick(FL.boatCols), 'airboat'); c.occAdd(bx, bz, 3); }
    }
    { const k = i0 + 44, [sx, sz] = st.posAt(k, -1, half + 9); T.sign(sx, sz, T.face(k, -1), 6, 1.8, 'AIRBOAT TOURS\nEVERY 20 MINUTES', { bg: '#f1ede4', band: FL.teal }); c.crowd(k + 8, -1, half + 6, half + 14, 9, 16); }
    for (let i = i0 + 10; i < i0 + 150; i += 5) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 3.2); if (c.occFree(x, z, 0.5) && T.dry(x, z)) { T.add(P.box, x, gy(x, z) - 0.1, z, H[i], 0.2, 0.9, 0.2, FL.wood); } }
  }

  /* ---- gator alley: canals both sides, gators on every bank, egrets, cypress domes out in the water ---- */
  const [a0, a1] = [Math.round(GL.alley[0] / DS), Math.round(GL.alley[1] / DS)];
  for (let i = a0; i < a1; i += 3) for (const side of [1, -1]) {
    if (R.chance(0.6)) bankGator(i, side, half + R.range(4.6, 8.5), R.chance(0.35)); // on the bank by the canal, off the verge
    if (R.chance(0.45)) bankGator(i, side, half + R.range(5, 16), false);
  }
  for (let i = a0; i < a1; i += 14) { const side = R.chance(0.5) ? 1 : -1, [x, z] = st.posAt(i, side, half + R.range(4, 12)); birds(x, z, R.int(1, 4)); }
  // cypress domes: tight round clumps of cypress standing in the water
  for (let i = a0 + 8; i < a1; i += 22) {
    const side = (i >> 3) % 2 ? 1 : -1, [x, z] = st.posAt(i, side, half + R.range(16, 32)); if (glOutside(i, side)) continue;
    for (let k = 0; k < 16; k++) { const a = R.f() * TAU, r = Math.sqrt(R.f()) * 9, tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r; if (c.roadOK(tx, tz, 4) && c.occFree(tx, tz, 1)) c.addTree(tx, tz, R.range(0.9, 1.35) * (1.2 - r / 18), 'baldcypress'); }
  }
  { const k = a0 + 30, [sx, sz] = st.posAt(k, 1, half + 3.4); T.sign(sx, sz, T.face(k, 1), 3.6, 1.6, 'DANGER\nALLIGATORS · NO SWIMMING', { bg: '#e3b23c', lift: 1.2 }); }
  // the crossing gator: waits on the bank, then crosses just in front of you, timed to your own approach (glGatorPlan):
  // off the road GL_GX.clear s before you get there. Quick (GL_GATOR s bank to bank). Before, it was halfway across when a
  // silver-pace driver got there, and every driver near that pace hit it
  {
    const sX = GL_AT.gator, i = Math.round(sX / DS), m = new THREE.Mesh(gatorGeo, MAT.vc); m.scale.setScalar(1.25); m.castShadow = true; W.group.add(m);
    const h = H[i], L0 = half + 4, box = { hx: GL_GBOX.hx * 1.25, hy: GL_GBOX.hy * 1.25, hz: GL_GBOX.hz * 1.25 };
    // from the middle of the road to its tail off the far side, with the car's half-width (s)
    const mv = { mesh: m, box, msg: 'Hit a gator', i, plan: null, cross: ((L0 + half + box.hz + 1.2) / (2 * L0) - 0.5) * GL_GATOR,
      // (on past the far bank, GL_GX.on m, into the canal: there afloat, its origin on the surface, in the model without legs)
      pose: (t) => { const tc = mv.plan ? mv.plan.tc : RV.lead ? paceTime(sX) - 2 : null, u = tc == null ? 0 : clamp((t - tc + GL_GATOR / 2) / GL_GATOR, 0, 1 + GL_GX.on / (2 * L0)), lat = L0 - 2 * L0 * u, [x, z] = st.posAt(i, 1, lat), gr = st.heightAt(x, z, i) + 0.02, ws = st.water ? st.water.y : -99; mv.afloat = gr < ws - 0.3; mv.lat = lat; mv.lat0 = L0; mv.moved = u > 0; return { x, y: mv.afloat ? ws : gr, z, ry: h - Math.PI / 2 }; }, geo: gatorGeo, sub: gatorSubGeo };
    W.movers = (W.movers || []).concat([mv]); W.glGator = mv;
    for (const sv of [1, -1]) { const [ox, oz] = st.posAt(i, sv, L0 + 2); c.occAdd(ox, oz, 4.5); } // (nothing planted over it where it waits)
    for (const sv of [1, -1]) { const [bx, bz] = st.posAt(i - 20, sv, half + 2.6); T.sign(bx, bz, T.face(i - 20, sv), 2.2, 1.2, 'GATOR\nCROSSING', { bg: '#e3b23c', lift: 1.0 }); }
  }

  /* ---- the airboat channel: a broad canal on the left, airboats racing you down it, marsh and hammocks on the right ---- */
  const [c0, c1] = [Math.round(GL.channel[0] / DS), Math.round(GL_JUMP / DS)];
  {
    const hullOf = (cl, k) => { const b = new Batch(); glAirboat(b, cl, { driver: true, shirt: ['#d8d2c2', '#3d8a62', '#f1ede4', '#c8382c', '#5a7fae', '#e3b23c'][k], cap: ['#2f4a6f', '#c8382c', '#2a2928', '#f1ede4', '#2f4a6f', '#3d8a62'][k] }); return b.geometry(); };
    const pB = new Batch(); glAirboatProp(pB); const propGeo = pB.geometry(), hub = GL_AB.hub;
    const cols = ['#c8382c', '#2f6fb0', '#e3b23c', '#f1ede4', FL.teal], runs = boatRuns;
    for (let k = 0; k < 5; k++) {
      const g = new THREE.Group(); const hull = new THREE.Mesh(hullOf(cols[k], k), MAT.vc); hull.castShadow = true; g.add(hull); // one colour per boat, baked in: no new material
      const prop = new THREE.Mesh(propGeo, MAT.vc); prop.position.set(...hub); g.add(prop); W.group.add(g);
      const r = runs[k % 3], p0 = [0, 9, 0, 9, 0][k]; // p0: two share a canal, the one that leaves first waits 9 m ahead
      g.rotation.order = 'YXZ'; g.position.set(r.X[p0], T.wy + 0.25, r.Z[p0]); g.rotation.y = r.Hd[p0]; // waiting from the start (until the first frame moved them, every boat stood at the world's origin, on the road just past the start line: the glitched boat by the start)
      W.flBoats.push({ g, prop, run: r, lead: [-14, 6, -4, 16, -24][k], p0, p: p0, v: 0, vmax: 42 + k * 1.5, bob: k });
    }
    // one more waits in the cross canal and runs under the jump as you fly over it
    const g = new THREE.Group(), hull = new THREE.Mesh(hullOf('#f1ede4', 5), MAT.vc); hull.castShadow = true; g.add(hull); const prop = new THREE.Mesh(propGeo, MAT.vc); prop.position.set(...hub); g.add(prop); W.group.add(g);
    W.flCross = { g, prop, i: Math.round((GL_JUMP + 6.5) / DS), lat: -70, v: 0 };
    { const X0 = W.flCross, [x, z] = st.posAt(X0.i, 1, X0.lat); g.position.set(x, T.wy + 0.25, z); g.rotation.y = st.H[X0.i] + Math.PI / 2; }
  }
  for (let i = c0; i < c1; i += 2) {
    // channel markers on the canal's far bank, reed edges, a few moored boats; hammocks and birds on the marsh side
    if (i % 20 === 0 && c.occFree(...st.posAt(i, 1, half + 30), 0.3)) { const [x, z] = st.posAt(i, 1, half + 30); T.add(P.cyl5, x, T.wy - 1, z, 0, 0.12, 3.6, 0.12, FL.wood2); T.add(P.box, x, T.wy + 2.2, z, H[i], 0.7, 0.7, 0.06, (i / 20) % 2 ? '#3d8a62' : FL.red); }
    if (R.chance(0.3)) bankGator(i, 1, half + R.range(2.6, 6), R.chance(0.3)); // (fewer than in the alley: they lined the levee like a fence)
    if (R.chance(0.25)) bankGator(i, -1, half + R.range(2.6, 6), R.chance(0.3));
    if (i % 3 === 0) for (const d of [half + 9.5, half + 33]) { const [x, z] = st.posAt(i, 1, d + R.range(-1, 1)); if (c.occFree(x, z, 0.8)) T.sawgrass(x, z, R.range(0.8, 1.2)); }
  }
  for (let i = c0 + 6; i < c1 - 6; i += 18) { const [x, z] = st.posAt(i, -1, half + R.range(24, 34)); for (let k = 0; k < 10; k++) { const tx = x + R.range(-8, 8), tz = z + R.range(-8, 8); if (c.occFree(tx, tz, 1.5) && c.roadOK(tx, tz, 8)) c.addTree(tx, tz, R.range(0.9, 1.3), T.wet(tx, tz) ? 'baldcypress' : R.chance(0.5) ? 'palm' : 'baldcypress'); } birds(x + 6, z, 3); } // cypress islands in the open water, palms where there is ground
  { const k = c0 + 20, [sx, sz] = st.posAt(k, 1, half + 3.4); T.sign(sx, sz, T.face(k, 1), 4, 1.5, 'NO WAKE\nMANATEE ZONE', { bg: '#f1ede4', band: '#2f6fb0', lift: 1.4 }); }
  // the cut: a wooden bridge's broken abutments either side of the gap, warning boards, people waiting on the far bank
  {
    const g = st.gaps[0];
    if (g) {
      for (const k of [g.a, g.b]) for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 0.6); T.add(P.box, x, T.wy - 1.2, z, H[k], 1.0, st.Y[k] + 1.1 - (T.wy - 1.2), 1.0, FL.wood2); c.addCircle(x, z, 0.6, 'pole'); }
      for (let k = g.a; k <= g.b; k += 2) for (const sv of [1, -1]) { const [x, z] = st.posAt(k, sv, half + 1.4); T.add(P.cyl5, x, T.wy - 1.2, z, 0, 0.16, 1.6, 0.16, FL.wood2); }
      for (const d of [70, 40]) for (const sv of [1, -1]) { const [x, z] = st.posAt(g.a - d / DS, sv, half + 2.6); T.sign(x, z, T.face(g.a - d / DS, sv), 2.2, 1.0, d === 40 ? 'JUMP' : 'BRIDGE OUT', { bg: '#e3b23c', lift: 1.0 }); }
    }
  }
  // the braking zone after the landing: countdown boards 100 and 50 m out both sides; round the outside of the left at
  // its end yellow chevrons on the bank, leant back so the camera above sees them, each arrow pointing into the bend
  // (the bank beyond is low and clear: its run-off)
  {
    const kb = Math.round(GL_AT.brk / DS), bend = (s) => GL_R.turns.find(t => Math.abs(t.s0 - s) < 1);
    for (const d of [100, 50]) for (const sv of [1, -1]) { const k = kb - d / DS, [x, z] = st.posAt(k, sv, half + 2.4); T.sign(x, z, H[k] + Math.PI, 1.8, 1.3, String(d), { bg: '#f6f2e8', band: '#2a2824', lift: 0.7, weight: 700 }); }
    const tn = bend(GL_AT.brk);
    if (tn) {
      for (let s = tn.s0 + 3; s < tn.s1; s += 7) {
        const k = Math.round(s / DS), yaw = H[k] + Math.PI, tip = -tn.dir, [x, z] = st.posAt(k, -tn.dir, half + 2.6), y = gy(x, z), lean = -0.55; // (top away from the car)
        T.add(P.box, x, y - 0.2, z, yaw, 0.1, 1.1, 0.1, FL.dark);
        T.add(P.boxC, x, y + 1.25, z, yaw, 1.6, 1.0, 0.05, '#e3b23c', 0, lean);
        for (const sy of [1, -1]) { const u = 0.035 * Math.cos(lean) + sy * 0.17 * Math.sin(lean), h = sy * 0.17 * Math.cos(lean) - 0.035 * Math.sin(lean), [px, pz] = T.at(x, z, yaw, u, 0); T.add(P.boxC, px, y + 1.25 + h, pz, yaw, 0.9, 0.17, 0.03, '#1f1f1f', 0, lean, -0.35 * tip * sy); }
        c.occAdd(x, z, 0.8);
      }
    }
  }
  /* ---- the mangroves: a tunnel of them right up to the road, a boardwalk, kayaks in the creeks ---- */
  const [m0, m1] = [Math.round(GL.mangrove[0] / DS), Math.round(GL.mangrove[1] / DS)];
  for (let i = m0; i < m1; i += 1.5) for (const side of [1, -1]) {
    const [x, z] = st.posAt(i + R.range(-.3, .3), side, half + (glOutside(i, side) ? R.range(9, 12) : R.range(2.8, 5.5))); if (c.occFree(x, z, 1.4) && c.roadOK(x, z, 1.6)) c.addTree(x, z, R.range(0.9, 1.25), 'mangrove');
  }
  const bw = Math.round(GL.esses[1] / DS) + 10; // the boardwalk and its crowd past the esses (inside the right hairpin it folded on itself)
  for (let i = bw; i < bw + 120; i += 1) { const [x, z] = st.posAt(i, -1, half + 11); T.add(P.box, x, T.wy + 0.55, z, H[i], 2.0, 0.12, DS * 1.05, FL.plank); if (i % 3 === 0) for (const v of [-1, 1]) { const [px, pz] = st.posAt(i, -1, half + 11 + v); T.add(P.cyl5, px, T.wy - 1, pz, 0, 0.08, 2.6, 0.08, FL.wood2); } c.occAdd(x, z, 1.4); }
  c.crowd(bw + 50, -1, half + 10, half + 12, 7, 30);
  for (let i = m0; i < m1; i += 25) { const [x, z] = st.posAt(i, 1, half + R.range(14, 22)); if (T.wet(x, z) && c.occFree(x, z, 2)) { const yaw = H[i] + R.range(-.6, .6); T.add(P.box, x, T.wy - 0.1, z, yaw, 0.7, 0.35, 3.6, R.pick(['#e8556a', '#e3b23c', '#2fa5b0'])); T.add(P.ico, x, T.wy + 0.35, z, 0, 0.22, 0.25, 0.22, '#e0bfa0'); c.occAdd(x, z, 2.4); } }

  /* ---- the fish camp: stilt houses and docks over the bay on the right, the store and the finish crowd on the left ---- */
  const [f0] = [Math.round(GL.camp[0] / DS)];
  for (let i = f0 + 6; i < N - 4; i += 9) {
    const [x, z] = st.posAt(i, -1, half + R.range(17, 22)); if (c.occFree(x, z, 5)) { const yaw = T.face(i, -1); T.house(x, z, yaw, R.range(6, 8), R.range(6, 7.5), 3, { stilts: 2.6, roof: '#c9ccc8' }); const [dx, dz] = st.posAt(i, -1, half + 9); T.dock(dx, dz, yaw, 8, 1.8); }
    const [bx, bz] = st.posAt(i + 3, -1, half + R.range(10, 14)); if (c.occFree(bx, bz, 2.8)) { T.boat(bx, T.wy + 0.05, bz, H[i] + R.range(-.3, .3), R.range(5, 7), R.pick(FL.boatCols), R.chance(0.3) ? 'airboat' : 'fish'); c.occAdd(bx, bz, 3); }
    const [lx, lz] = st.posAt(i + 2, 1, half + R.range(9, 16)); if (c.occFree(lx, lz, 4.5) && T.dry(lx, lz)) T.house(lx, lz, T.face(i, 1), R.range(7, 10), R.range(6, 8), 3.2, { roof: '#9b7b55' });
    for (let q = 0; q < 2; q++) { const [tx, tz] = st.posAt(i + R.range(0, 8), 1, half + R.range(3.5, 7)); if (c.occFree(tx, tz, 1.2) && T.dry(tx, tz)) T.trap(tx, tz); }
    for (let q = 0; q < 2; q++) { const [bx2, bz2] = st.posAt(i + R.range(0, 9), -1, half + R.range(24, 40)); if (T.wet(bx2, bz2) && c.occFree(bx2, bz2, 2.8)) { T.boat(bx2, T.wy + 0.05, bz2, R.f() * TAU, R.range(5, 8), R.pick(FL.boatCols), R.pick(['fish', 'fish', 'airboat', 'sail'])); c.occAdd(bx2, bz2, 3.2); } }
    { const [cx2, cz2] = st.posAt(i + 5, 1, half + R.range(5, 7)); if (c.occFree(cx2, cz2, 2.6) && T.dry(cx2, cz2) && R.chance(0.5) && !glOutside(i + 5, 1)) T.car(cx2, cz2, H[i] + R.range(-.2, .2), R.pick(['#c8382c', '#f1ede4', '#2f4a6f', '#8a6a4e'])); }
  }
  { const k = f0 + 24, [x, z] = st.posAt(k, 1, half + 24), yaw = T.face(k, 1); T.house(x, z, yaw, 14, 9, 4, { wall: '#d8e2dc', roof: '#8a6a4e' }); const [sx, sz] = st.posAt(k, 1, half + 15); T.sign(sx, sz, yaw, 7, 2, 'GATOR BAY FISH CAMP\nBAIT · ICE · BEER', { bg: '#8a6a4e', fg: '#f6f2e8', lift: 2.6 });
    // a water tower over the camp
    const [wx, wz] = st.posAt(k + 18, 1, half + 30), wyy = gy(wx, wz); for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) T.add(P.box, wx + u, wyy, wz + v, 0, 0.3, 12, 0.3, FL.wood2); T.add(P.cyl8, wx, wyy + 12, wz, 0, 3, 4, 3, FL.wood); T.add(P.cone7c, wx, wyy + 16, wz, 0, 3.2, 1.6, 3.2, '#5d6a6e'); c.addCircle(wx, wz, 3, 'house'); c.occAdd(wx, wz, 4.5); }

  /* ---- the shores: wherever land meets water within the camera's reach, reeds and cattails along the waterline, lilies
     off it, egrets and herons wading; in the mangroves, mangroves on their roots right at the water ---- */
  for (let i = 2; i < N - 2; i += 1.5) for (const side of [1, -1]) {
    const th = glTheme(i * DS); let was = null;
    for (let d = half + 2; d < GL_REACH; d += d < GL_NEAR ? 0.75 : 2) {
      if (d >= GL_NEAR && (i * 2) % 6) continue; // (the outskirts: a shore every 6 m along the road is plenty)
      const [x, z] = st.posAt(i, side, d), w = gy(x, z) < T.wy + 0.05;
      if (was !== null && w !== was && c.occFree(x, z, 0.9) && c.roadOK(x, z, 1.4)) {
        const r = R.f(), out = w ? 1 : -1; // which way the water lies, in d
        if (th === 'mangrove' && r < 0.5 && !(glOutside(i, side) && d < half + 14)) c.addTree(x, z, R.range(0.9, 1.3), 'mangrove');
        else if (r < 0.7) T.reeds(x, z, R.range(0.8, 1.2));
        else if (r < 0.8 && th !== 'camp') { const [bx, bz] = st.posAt(i, side, d + out * R.range(0.5, 2)); T.bird(bx, T.wy - 0.25, bz, R.f() * TAU, R.chance(0.65) ? FL.white : '#7f8f9f', R.range(1, 1.3)); }
        else T.sawgrass(x, z, R.range(0.8, 1.1));
        if (R.chance(0.45)) { const [lx, lz] = st.posAt(i + R.range(-1, 1), side, d + out * R.range(2.5, 6)); if (T.wet(lx, lz)) T.lily(lx, lz); }
      }
      was = w;
    }
  }

  /* ---- and then fill every gap: in the gators' stretch the sawgrass prairie, hammocks and cypress in the water; palmettos,
     palms and hardwoods on land elsewhere; lilies, reeds and mangroves in the water ---- */
  const fillPick = (x, z, w, d, i, side) => {
    const th = glTheme(i * DS), r = R.f(), mg = th === 'mangrove' || th === 'camp';
    if (d >= GL_NEAR) { // the outskirts (seen only from a wide bend or off the road): trees, tree islands and the prairie's clumps, nothing small
      if (w) { if (r < 0.16) c.addTree(x, z, R.range(0.9, 1.3), 'baldcypress'); else if (r < 0.22) T.lily(x, z); }
      else if (th === 'alley' || th === 'channel') { if (r < 0.5) T.prairie(x, z, R.range(0.9, 1.3), 4); else if (r < 0.62) c.addTree(x, z, R.range(0.9, 1.3), R.chance(0.5) ? 'palm' : 'baldcypress'); }
      else if (r < 0.3) c.addTree(x, z, R.range(0.85, 1.3), mg ? 'mangrove' : R.chance(0.5) ? 'palm' : 'decid'); else if (r < 0.55) T.palmetto(x, z, R.range(0.8, 1.2));
      return;
    }
    if (w) {
      if (mg && d > half + 5 && r < 0.4) c.addTree(x, z, R.range(0.9, 1.3), 'mangrove');
      else if (r < 0.36) T.sawgrass(x, z, R.range(0.8, 1.3)); else if (r < 0.62) T.lily(x, z); else if (r < 0.8 && d > half + 8) c.addTree(x, z, R.range(0.8, 1.2), mg ? 'mangrove' : 'baldcypress');
      else if (r < 0.85) { if (th === 'alley' || th === 'channel') bankGator(i, side, d, false); else T.lily(x, z); } else if (r < 0.9) T.bird(x, T.wy - 0.25, z, R.f() * TAU, R.chance(0.7) ? FL.white : '#7f8f9f', 1.1); else T.sawgrass(x, z, 0.7);
      return;
    }
    if (th === 'camp' && r < 0.2) { if (R.chance(0.5)) T.trap(x, z); else T.table(x, z, R.f() * 3); return; }
    if (d < half + 16 && glOutside(i, side)) { // a bend's run-off: nothing that stops a car, but low and thick
      for (let q = 0; q < 2; q++) { const px = x + R.range(-1.4, 1.4), pz = z + R.range(-1.4, 1.4), rr = R.f(); if (rr < 0.4) T.palmetto(px, pz, R.range(0.6, 0.95)); else if (rr < 0.75) T.sawgrass(px, pz, R.range(0.7, 1.1)); else T.prairie(px, pz, R.range(0.6, 0.85)); }
      return;
    }
    if (th === 'hammock') { // the hardwood hammock: live oaks, cabbage palms, gumbo limbo, a floor of palmettos and ferns
      if (r < 0.34) c.addTree(x, z, R.range(0.85, 1.3), R.chance(0.6) ? 'decid' : 'palm'); else if (r < 0.75) T.palmetto(x, z, R.range(0.8, 1.2)); else T.add(P.ico, x, gy(x, z) + 0.25, z, R.f() * 3, R.range(0.9, 1.4), R.range(0.45, 0.7), R.range(0.9, 1.4), R.pick(c.B.bush), 0.08);
      return;
    }
    if ((th === 'alley' || th === 'channel') && d > half + 7) { // the river of grass, its tree islands
      if (r < 0.5) T.prairie(x, z, R.range(0.9, 1.3), 4); else if (r < 0.58) c.addTree(x, z, R.range(0.8, 1.2), R.chance(0.5) ? 'palm' : 'baldcypress'); else if (r < 0.85) T.sawgrass(x, z, R.range(0.8, 1.2)); else T.palmetto(x, z, R.range(0.8, 1.1));
      return;
    }
    if (r < 0.3) T.palmetto(x, z, R.range(0.8, 1.2)); else if (r < 0.48) c.addTree(x, z, R.range(0.8, 1.25), mg ? 'mangrove' : R.chance(0.55) ? 'palm' : 'decid');
    else if (r < 0.8) T.sawgrass(x, z, R.range(0.7, 1.1)); else { T.add(P.ico, x, gy(x, z) + 0.3, z, R.f() * 3, R.range(0.8, 1.3), R.range(0.5, 0.8), R.range(0.8, 1.3), R.pick(c.B.bush), 0.08); c.occAdd(x, z, 1.2); }
  };
  flFill(c, T, 2, N - 2, GL_NEAR, 3.0, fillPick); flFill(c, T, 2, N - 2, GL_REACH, 6, fillPick, GL_NEAR); // close in, then the outskirts
};
SETPIECES.gatorPark = () => { }; SETPIECES.airboats = () => { }; SETPIECES.fishCamp = () => { }; // all built in LANDMARKS.glades

/* ============================================================ Florida Keys ============================================================ */
const KY = { largo: [0, 600], causeway: [600, KY_BRIDGE[0]], bridge: KY_BRIDGE, key: KY_KEY, west: [KY_KEY[1], 9e9] };
LANDMARKS.keys = (c) => {
  const { st, R, N, H, half, gy } = c, T = flTools(c), W = c.W, Y = st.Y;
  const [b0, b1] = [Math.round(KY_BRIDGE[0] / DS), Math.round(KY_BRIDGE[1] / DS)];
  const lift = st.P.at.lift[0], [r0, r1] = [Math.round(lift.s0 / DS), Math.round(lift.s1 / DS)];

  /* ---- the bridge: a concrete deck on piers over the open water, parapets, lamps; the old rail bridge alongside, one span gone ---- */
  for (let k = r0; k <= r1; k++) {
    const [x, z] = st.posAt(k + 0.5, 1, 0), y = (Y[k] + Y[Math.min(N - 1, k + 1)]) / 2, g = gy(x, z);
    if (k >= b0 && k <= b1) T.add(P.box, x, y - 1.3, z, H[k], 2 * half + 1.8, 1.25, DS * 1.04, FL.concrete, 0.02);
    else if (y - 0.6 - g > 0.15) T.add(P.box, x, g - 0.3, z, H[k], 2 * half + 1.8, y - g + 0.25, DS * 1.04, '#b9b2a2', 0.02);
    if (k >= b0 && k <= b1 && k % 10 === 0) for (const sv of [1, -1]) { const [px, pz] = st.posAt(k, sv, half - 1); T.add(P.box, px, T.wy - 3, pz, H[k], 1.6, y - 1.2 - (T.wy - 3), 1.6, '#bdb7a8'); }
  }
  iwSideWalls(c, r0, b0, { parapet: 0.85, color: '#d8d3c6' }); iwSideWalls(c, b1, r1, { parapet: 0.85, color: '#d8d3c6' });
  for (let k = b0; k <= b1; k++) for (const sv of [1, -1]) { const [x, z] = st.posAt(k + 0.5, sv, half + 0.6); T.add(P.box, x, Y[k] - 0.35, z, H[k], 0.55, 1.2, DS * 1.06, '#d8d3c6', 0.02); T.solid(x, z, H[k], 0.55, DS * 1.06, 'wall'); if (k % 2 === 0) T.add(P.box, x, Y[k] + 0.85, z, H[k], 0.57, 0.06, DS, (k >> 1) % 2 ? '#c8382c' : '#f1ede4'); }
  for (let k = r0 + 10; k < r1; k += 20) { const sv = (k / 20) % 2 ? 1 : -1, [x, z] = st.posAt(k, sv, half + 0.9); T.lamp(x, z, 6, Y[k] + 0.85); }
  // the old rail bridge, 28 m to the right: steel girders on stone piers, rusted; one span has fallen into the sea
  {
    const off = -19, miss = Math.round((b0 + b1) / 2 + 30);
    for (let k = b0 - 6; k <= b1 + 6; k++) {
      const [x, z] = st.posAt(k, 1, off), gap = Math.abs(k - miss) < 10;
      if (k % 12 === 0) T.add(P.box, x, T.wy - 3, z, H[k], 5, 3 + 2.6, 2.4, '#a8a092');
      if (!gap) { T.add(P.box, x, T.wy + 2.6, z, H[k], 5.2, 0.5, DS * 1.05, '#7a5a48', 0.04); for (const v of [-2.4, 2.4]) { const [gx, gz] = st.posAt(k, 1, off + v); T.add(P.box, gx, T.wy + 3.1, gz, H[k], 0.3, 1.6, DS * 1.05, FL.rust, 0.05); } }
    }
    const [fx, fz] = st.posAt(miss, 1, off); T.add(P.box, fx, T.wy - 1.4, fz, H[miss] + 0.25, 5.2, 0.6, 22, '#6a4a3a', 0, 0.12, 0.2); // the fallen span, half under water
  }
  /* ---- the fleets: the US Navy to the south (right), the Japanese navy to the north (left), broadside to the bridge ---- */
  W.fleet = { ships: [], s0: KY_BRIDGE[0], s1: KY_KEY[1] - 40 };
  const ship = (k, side, big) => {
    const us = side < 0, h = H[k] + (us ? 0 : Math.PI) + R.range(-0.08, 0.08), lat = (big ? R.range(32, 35) : R.range(23, 25)) + (us ? 6 : 0), [x, z] = st.posAt(k, side, lat);
    const Ls = big ? 78 : 48, Bs = big ? 11.5 : 7, fb = big ? 3.6 : 2.6, hull = us ? FL.usHull : FL.jpHull, deck = us ? FL.usDeck : FL.jpDeck, y0 = T.wy, P2 = (u, v) => T.at(x, z, h, u, v);
    const sb = (u, v, y, w, hh, l, cl, ry = 0) => { const [px, pz] = P2(u, v); T.add(P.box, px, y, pz, h + ry, w, hh, l, cl, 0.02); };
    sb(0, 0, y0 - 2, Bs, fb + 2, Ls * 0.78, hull); sb(Ls * 0.39, 0, y0 - 2, Bs * 0.71, fb + 2.2, Bs * 0.71, hull, Math.PI / 4); sb(Ls * 0.45, 0, y0 - 2, Bs * 0.35, fb + 2.3, Bs * 0.35, hull, Math.PI / 4);
    sb(-Ls * 0.39, 0, y0 - 2, Bs * 0.84, fb + 1.6, Bs * 0.4, hull); sb(0, 0, y0 - 0.25, Bs + 0.06, 0.45, Ls * 0.78 + 0.05, '#7a3b2e');
    sb(0, 0, y0 + fb, Bs - 0.6, 0.12, Ls * 0.76, deck);
    // superstructure, funnels and the mast: the US ships a tower and two funnels, the Japanese a tall pagoda mast and one raked funnel
    sb(0, 0, y0 + fb, Bs * 0.55, big ? 5 : 3, Ls * 0.24, hull);
    if (us) { sb(Ls * 0.08, 0, y0 + fb + (big ? 5 : 3), Bs * 0.42, big ? 4 : 2.6, Ls * 0.1, hull); sb(Ls * 0.08, 0, y0 + fb + (big ? 9 : 5.6), Bs * 0.3, 1.2, Ls * 0.06, '#3a4a52');
      for (const u of [-0.02, -0.12]) { const [fx, fz] = P2(u * Ls, 0); T.add(P.cyl8, fx, y0 + fb + 3, fz, 0, big ? 1.4 : 0.9, big ? 7 : 4.5, big ? 1.4 : 0.9, '#7f878c'); }
      const [mx, mz] = P2(Ls * 0.05, 0); T.add(P.cyl5, mx, y0 + fb + 8, mz, 0, 0.15, big ? 14 : 9, 0.15, '#5d6266');
    } else { for (let q = 0; q < (big ? 6 : 3); q++) sb(Ls * 0.1, 0, y0 + fb + 5 + q * 2.4, Bs * (0.5 - q * 0.06), 2.0, Ls * (0.09 - q * 0.008), q % 2 ? hull : '#5d6266');
      const [fx, fz] = P2(-Ls * 0.06, 0); T.add(P.cyl8, fx, y0 + fb + 3, fz, 0, big ? 1.8 : 1.1, big ? 8 : 5, big ? 1.4 : 0.9, '#62686e', 0, -0.28, 0); }
    // smoke from the funnels
    for (let q = 0; q < 5; q++) { const [sx, sz] = P2(-Ls * 0.06 - q * 3, q * 1.2); T.add(P.dodec, sx, y0 + fb + 12 + q * 2.4, sz, q, 2 + q * 0.7, 1.6 + q * 0.5, 2 + q * 0.7, q < 2 ? '#6a6a6a' : '#9a9a98', 0.05); }
    // turrets (trained on the bridge, guns elevated) and the flag at the stern
    const turrets = [];
    const tur = (u, lift2, n) => { const [tx, tz] = P2(u, 0), ty = y0 + fb + lift2, face = h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) * (us ? -1 : 1);
      const toRoad = Math.atan2(st.X[k] - tx, st.Z[k] - tz);
      T.add(P.box, tx, ty, tz, toRoad, big ? 4.2 : 2.6, big ? 1.8 : 1.3, big ? 4.6 : 2.8, hull); void face;
      for (let q = 0; q < n; q++) { const v = (q - (n - 1) / 2) * (big ? 1.1 : 0.6), [bx, bz] = T.at(tx, tz, toRoad, big ? 1.9 : 1.2, v); T.add(P.cyl5, bx, ty + 0.9, bz, toRoad, 0.2, big ? 6.4 : 3.8, 0.2, '#4a5056', 0, Math.PI / 2 - 0.35, 0); }
      turrets.push([tx, ty + 1.2, tz]); };
    if (big) { tur(Ls * 0.27, 0, 3); tur(Ls * 0.16, 2.2, 3); tur(-Ls * 0.27, 0, 3); } else { tur(Ls * 0.26, 0, 1); tur(-Ls * 0.27, 0, 1); }
    const [fx, fz] = P2(-Ls * 0.42, 0); T.add(P.cyl5, fx, y0 + fb, fz, 0, 0.08, 6, 0.08, '#d8d2c2');
    const [gx, gz] = P2(-Ls * 0.42, -1.2);
    if (us) { T.add(P.box, gx, y0 + fb + 4.6, gz, h + Math.PI / 2, 2.4, 1.3, 0.05, '#f1ede4'); for (let q = 0; q < 3; q++) T.add(P.box, gx, y0 + fb + 4.65 + q * 0.42, gz, h + Math.PI / 2, 2.42, 0.2, 0.06, '#b22234'); const [cx2, cz2] = P2(-Ls * 0.42, -0.65); T.add(P.box, cx2, y0 + fb + 5.25, cz2, h + Math.PI / 2, 1.1, 0.7, 0.07, '#3c3b6e'); }
    else { T.add(P.box, gx, y0 + fb + 4.6, gz, h + Math.PI / 2, 2.4, 1.5, 0.05, '#ffffff'); T.add(P.cyl8, gx, y0 + fb + 5.35, gz, h + Math.PI / 2, 0.45, 0.07, 0.45, '#bc002d', Math.PI / 2); }
    // a white bow wave and wake: they are under way
    for (const [u, w2, l2] of [[Ls * 0.47, Bs * 0.9, 3], [-Ls * 0.44, Bs * 0.7, 6], [-Ls * 0.53, Bs * 1.0, 8]]) sb(u, 0, y0 - 0.06, w2, 0.1, l2, '#a9ddd9');
    for (let u = -Ls / 2; u <= Ls / 2; u += 8) { const [ox, oz] = P2(u, 0); c.occAdd(ox, oz, Bs * 0.7); }
    W.fleet.ships.push({ k, side, big, turrets, next: R.range(0, 1.5) });
  };
  // both fleets along the bridge; past it the Japanese side is land, so only the US ships carry on down the key
  for (let k = b0 + 25, n = 0; k < Math.round((KY_KEY[1] - 60) / DS); k += 34, n++) { if (k < b1 - 15) ship(k, 1, n % 2 === 0); ship(k + 17, -1, n % 2 === 1); }
  // buoys, a few sailboats keeping clear, pelicans on the piers
  for (let k = b0; k < b1; k += 9) for (const sv of [1, -1]) { const [x, z] = st.posAt(k + R.range(-3, 3), sv, R.range(9, 16)); if (!c.occFree(x, z, 2) || (sv < 0 && Math.abs(Math.abs(st.project(x, z) ? st.project(x, z).lat : 0) - 19) < 5)) continue; const r = R.f(); if (r < 0.3) T.boat(x, T.wy + 0.05, z, H[k] + R.range(-1, 1), R.range(6, 9), FL.white, R.chance(0.6) ? 'sail' : 'fish'); else if (r < 0.45) { T.add(P.cyl8, x, T.wy - 0.3, z, 0, 0.5, 1.4, 0.5, R.pick([FL.red, '#3d8a62'])); } else if (r < 0.6) T.bird(x, T.wy - 0.2, z, R.f() * TAU, '#8a7a66', 1.2); c.occAdd(x, z, 3); }

  /* ---- Key Largo: motels, bait shops, a dive shop, stilt houses, palms and parked cars all along the strip; the marina on the right ---- */
  const lot = (i, side, d) => { const [x, z] = st.posAt(i, side, d); T.add(P.box, x, gy(x, z) + 0.02, z, H[i], 9, 0.05, DS * 4.1, FL.asphalt, 0.02); };
  const shopNames = ['BAIT & TACKLE', 'DIVE SHOP\nREEF TRIPS', 'CONCH FRITTERS', 'KEY LIME PIE', 'MOTEL · VACANCY', 'MARINA', 'SUNSET BAR', 'GAS · ICE · BAIT'];
  let sn = 0;
  const strip = (from, to, density, sides = [1, -1]) => {
    for (let i = Math.round(from / DS); i < Math.round(to / DS); i += 4) for (const side of sides) {
      if (!R.chance(density)) continue;
      const d = half + R.range(10, 14), [x, z] = st.posAt(i, side, d); if (!T.dry(x, z, 0.4) || !c.occFree(x, z, 6)) continue;
      const yaw = T.face(i, side), r = R.f();
      if (r < 0.28) { T.house(x, z, yaw, R.range(10, 16), R.range(8, 11), R.range(4, 6.5), { wall: R.pick(c.B.house), roof: R.pick(['#f4f1ea', '#c7d1d4']) }); if (sn < shopNames.length && R.chance(0.6)) { const [sx, sz] = st.posAt(i + 2, side, half + 4.2); T.sign(sx, sz, yaw, 4.2, 1.6, shopNames[sn++], { bg: R.pick(['#f6f2e8', '#2fa5b0', '#e8556a', '#f2b43c']), fg: '#2a2824', lift: 2.6 }); } lot(i, side, half + 4.6); }
      else T.house(x, z, yaw, R.range(7, 9), R.range(6.5, 8), 3.2, { stilts: R.chance(0.6) ? 2.4 : 0 });
    }
  };
  strip(20, 560, 0.85);
  // the key after the bridge: a village on the left all the way along, the shore and the sea on the right
  strip(KY_KEY[0] + 50, KY_KEY[1], 0.95, [1]);
  for (let i = Math.round((KY_KEY[0] + 40) / DS); i < Math.round(KY_KEY[1] / DS); i++) { const [x, z] = st.posAt(i, -1, half + R.range(3.5, 6)); if (c.occFree(x, z, 0.8)) { T.add(P.dodec, x, T.wy - 0.2, z, R.f() * 3, R.range(0.7, 1.3), R.range(0.5, 0.9), R.range(0.7, 1.3), R.pick(['#e3dccb', '#cfc8b5', '#bdb6a3']), 0.05); c.occAdd(x, z, 1); } }
  for (let i = Math.round((KY_KEY[0] + 70) / DS); i < Math.round((KY_KEY[1] - 20) / DS); i += 18) { c.crowd(i, -1, half + 2.4, half + 3.2, 2, 4); c.crowd(i + 9, 1, half + 3, half + 6, R.int(2, 5), 8); }
  { const k = Math.round((KY_KEY[0] + 160) / DS), [x, z] = st.posAt(k, 1, half + 13); if (c.occFree(x, z, 2)) { const [sx, sz] = st.posAt(k, 1, half + 4); T.sign(sx, sz, T.face(k, 1), 4.6, 1.6, 'STONE CRAB\nFRESH TODAY', { bg: '#f2b43c', lift: 2.4 }); } }
  // the marina basin on the right: docks, boats, a fuel dock
  for (let i = Math.round(310 / DS); i < Math.round(460 / DS); i += 7) {
    const [x, z] = st.posAt(i, -1, half + 38), yaw = H[i] + Math.PI / 2; T.dock(x, z, yaw, 22, 2);
    for (const v of [-3.2, 3.2]) { const [bx, bz] = st.posAt(i + v / DS * 3, -1, half + 40 + R.range(-6, 6)); if (T.wet(bx, bz) && c.occFree(bx, bz, 2.5)) { T.boat(bx, T.wy + 0.05, bz, yaw + R.range(-.1, .1), R.range(7, 11), R.pick(FL.boatCols), R.chance(0.4) ? 'sail' : 'fish'); c.occAdd(bx, bz, 3); } }
  }
  // a gas station canopy at the start of town
  { const k = st.startIdx + 30, [x, z] = st.posAt(k, -1, half + 11), yaw = H[k]; T.add(P.box, x, gy(x, z) + 4.4, z, yaw, 10, 0.6, 14, '#f1ede4'); T.add(P.box, x, gy(x, z) + 4.4, z, yaw, 10.1, 0.25, 14.1, '#c8382c');
    for (const [u, v] of [[-5, -3], [-5, 3], [5, -3], [5, 3]]) { const [px, pz] = T.at(x, z, yaw, u, v); T.add(P.box, px, gy(px, pz), pz, yaw, 0.4, 4.4, 0.4, '#e9e6dd'); c.addCircle(px, pz, 0.3, 'pole'); }
    for (const u of [-3, 3]) { const [px, pz] = T.at(x, z, yaw, u, 0); T.add(P.box, px, gy(px, pz), pz, yaw, 0.8, 1.6, 1.2, '#d8d6d0'); }
    c.occAdd(x, z, 8); T.car(...T.at(x, z, yaw, 3, -2.5), yaw); }
  { const k = st.startIdx + 8, [sx, sz] = st.posAt(k, 1, half + 4); T.sign(sx, sz, T.face(k, 1), 5, 1.6, 'KEY LARGO\nMILE 100', { bg: '#2f6f5a', fg: '#f6f2e8', lift: 2.6 }); }
  // a dive flag here and there, mailboxes and palms right along the kerb
  for (let i = st.startIdx; i < st.N - 6; i += 6) for (const side of [1, -1]) {
    if (i * DS > 600 && i * DS < KY_KEY[0] + 40) continue;
    const [x, z] = st.posAt(i + R.range(-1, 1), side, half + R.range(2.8, 4.5)); if (!c.occFree(x, z, 1.4) || !T.dry(x, z)) continue;
    const r = R.f(); if (r < 0.55) c.addTree(x, z, R.range(1.0, 1.4), 'palm'); else if (r < 0.7) { T.add(P.box, x, gy(x, z), z, 0, 0.12, 1.1, 0.12, '#5d6266'); T.add(P.box, x, gy(x, z) + 1.1, z, H[i], 0.35, 0.35, 0.55, R.pick(['#f1ede4', '#2f6fb0', '#e8556a'])); c.occAdd(x, z, 0.6); }
    else if (r < 0.78) { T.add(P.cyl5, x, gy(x, z), z, 0, 0.05, 3, 0.05, '#d8d2c2'); T.add(P.box, x, gy(x, z) + 2.4, z, H[i], 0.05, 0.6, 0.9, '#c8382c'); c.occAdd(x, z, 0.6); }
  }
  for (let i = st.startIdx + 10; i < Math.round(560 / DS); i += 30) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 3, half + 7, R.int(4, 8), 12);
  // the causeway: rocks on the banks, people fishing, pelicans on the posts
  for (let i = Math.round(600 / DS); i < b0; i += 1) for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + R.range(3.5, 6)); if (c.occFree(x, z, 0.8)) { T.add(P.dodec, x, T.wy - 0.2, z, R.f() * 3, R.range(0.7, 1.3), R.range(0.5, 0.9), R.range(0.7, 1.3), R.pick(['#e3dccb', '#cfc8b5', '#bdb6a3']), 0.05); c.occAdd(x, z, 1); } }
  for (let i = Math.round(610 / DS); i < b0 - 4; i += 12) { const side = (i / 12) % 2 ? 1 : -1; c.crowd(i, side, half + 2.6, half + 3.6, 2, 4); const [px, pz] = st.posAt(i + 4, side, half + 6.5); T.add(P.cyl5, px, T.wy - 0.5, pz, 0, 0.15, 2.2, 0.15, FL.wood2); T.bird(px, T.wy + 1.7, pz, R.f() * TAU, '#8a7a66', 1.1); }

  /* ---- Key West: conch houses with porches and picket fences, a lighthouse, the Mile 0 sign and the southernmost point ---- */
  const w0 = Math.round(KY_KEY[1] / DS);
  for (let i = w0; i < N - 6; i += 4.2) for (const side of [1, -1]) {
    const d = half + R.range(8.5, 11), [x, z] = st.posAt(i, side, d); if (!T.dry(x, z, 0.4) || !c.occFree(x, z, 5)) continue;
    const yaw = T.face(i, side); T.house(x, z, yaw, R.range(6.5, 8.5), R.range(7, 9), R.chance(0.4) ? 6 : 3.4, { wall: R.pick(['#ffffff', '#f3d36b', '#8fd3c6', '#f0a98c', '#9dbcec', '#ee9fb8', '#ffffff']), roof: R.pick(['#c7d1d4', '#f4f1ea']), shutter: R.pick(['#2f6f5a', '#3f7f8a', '#5a7fae']) });
    const [ax, az] = st.posAt(i - 1.8, side, half + 2.6), [bx, bz] = st.posAt(i + 1.8, side, half + 2.6); T.picket(ax, az, bx, bz);
  }
  { const k = w0 + 120, [x, z] = st.posAt(k, 1, half + 30), y = gy(x, z); T.add(P.cyl8, x, y, z, 0, 2.2, 22, 2.2, '#ffffff', 0); T.add(P.cyl8, x, y + 22, z, 0, 1.6, 2.6, 1.6, '#2a2928'); T.add(P.box, x, y + 23, z, 0, 1.2, 1.2, 1.2, '#f2d79a'); T.add(P.cone7c, x, y + 24.6, z, 0, 1.8, 1.6, 1.8, '#2a2928'); c.addCircle(x, z, 2.4, 'house'); c.occAdd(x, z, 6);
    T.house(...st.posAt(k, 1, half + 16), T.face(k, 1), 9, 7, 4, { wall: '#ffffff', roof: '#d06a4a' }); }
  { const k = st.finishIdx - 14, [sx, sz] = st.posAt(k, 1, half + 2.8); T.sign(sx, sz, T.face(k, 1), 1.6, 2.2, 'END\nU.S.\n1\nMILE 0', { bg: '#2f6f3f', fg: '#ffffff', lift: 1.6, weight: 600 }); }
  { const k = st.finishIdx + 8, [x, z] = st.posAt(k, 1, half + 16), y = gy(x, z); let yy = y; /* the southernmost point buoy, in bands */ for (const [cl, hh] of [['#2a2928', 0.6], ['#c8382c', 1.2], ['#2a2928', 0.3], ['#e3b23c', 1.0], ['#c8382c', 0.6]]) { T.add(P.cyl8, x, yy, z, 0, 1.5 - (yy - y) * 0.15, hh, 1.5 - (yy - y) * 0.15, cl); yy += hh; } c.addCircle(x, z, 1.6, 'house'); c.occAdd(x, z, 4); c.crowd(k, 1, half + 9, half + 14, 12, 14); }
  for (let i = w0; i < N - 6; i += 26) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 3, half + 6, R.int(4, 9), 10);

  /* ---- fill the rest: palms, sea grape and hibiscus on land, mangrove islets and seagrass in the shallows ---- */
  flFill(c, T, 2, N - 2, 46, 3.0, (x, z, w, d, i) => {
    const s = i * DS, r = R.f(); if (s > KY_BRIDGE[0] - 10 && s < KY_BRIDGE[1] + 10 && w) { if (r < 0.04 && d > 16) c.addTree(x, z, R.range(0.8, 1.1), 'mangrove'); else c.occAdd(x, z, 1); return; }
    if (w) { if (r < 0.18 && d > half + 6) c.addTree(x, z, R.range(0.8, 1.2), 'mangrove'); else if (r < 0.32) T.add(P.cyl8, x, T.wy - 0.25, z, R.f() * 3, R.range(1, 2.4), 0.3, R.range(1, 2.4), '#4f9a8a'); else c.occAdd(x, z, 1.2); return; }
    if (r < 0.32) c.addTree(x, z, R.range(0.9, 1.4), 'palm'); else if (r < 0.52) T.palmetto(x, z, R.range(0.9, 1.3)); else if (r < 0.62) { T.add(P.ico, x, gy(x, z) + 0.5, z, R.f() * 3, R.range(0.8, 1.4), R.range(0.6, 1.0), R.range(0.8, 1.4), R.pick(['#e8556a', '#f2b43c', '#5f9a5a', '#d65a7a']), 0.08); c.occAdd(x, z, 1.4); }
    else if (r < 0.68 && (s < 600 || s > KY_KEY[0])) T.car(x, z, R.f() * TAU); else if (r < 0.74) T.umbrella(x, z); else if (r < 0.8) T.table(x, z, R.f() * 3); else T.sawgrass(x, z, 0.7);
  });
};
SETPIECES.keyLargo = () => { }; SETPIECES.seaBattle = () => { }; SETPIECES.keyWest = () => { }; // all built in LANDMARKS.keys

/* ============================================================ runtime ============================================================ */
const _flRed = new THREE.Color('#ffb347'), _flSmoke = new THREE.Color('#8f8c86'), _flFoam = new THREE.Color('#f4f8f8'), _flShell = new THREE.Color('#ffd27a');
const FLX = { shells: [], splashes: [], flashes: [] };
function flCarPos() { if (RV.on) return RV.fpos; /* the car the full replay follows (g9r_replay) */ const rp = G.state === 'replay' && G.rp; return rp ? G.carMesh.root.position : G.car; }
// the crossing gator (Everglades), timed to you: while you come (from GL_GX.from m out) its crossing is set so that its
// tail is off the far side of the road GL_GX.clear s before you get there, at your speed now plus GL_GX.dv (speeding up
// doesn't catch it); fixed once it moves. Kept on the mover (plan), so a crash's replay and the full replay see the same
// crossing; only a new run (the clock going back) plans afresh. Watching the leader's ghost it keeps the old timetable
// a gator's box (gatorC at size 1): half its width and height, half its length, its middle (m along it from its origin)
const GL_GBOX = { hx: 0.6, hy: 0.5, hz: 2.55, z: -0.27 };
const GL_GATOR_DEEP = 0.7; // a gator floats only where the bed is this far under the surface
const GL_GATOR_OFF = 4.5; // a gator on dry ground lies at least this far off the road's edge (+3 m round a bend), clear of a car's line
const GL_GX = { from: 160, clear: 0.45, dv: 4, on: 14 }; // on: how far it carries on past the far side of the road, into the water
function glGatorPlan(m, t) {
  if (G.state !== 'run' || RV.on) return;
  if (m.plan && t < m.plan.at - 0.5) m.plan = null; // a new run
  if (m.plan && (m.plan.lock || t >= m.plan.tc - GL_GATOR / 2)) { m.plan.lock = true; return; } // it's moving
  const c = G.car, p = c.prog; if (!p || p.i > m.i || p.i < m.i - GL_GX.from / DS) return;
  const eta = (m.i - p.i) * DS / (Math.max(c.speed(), 4) + GL_GX.dv);
  m.plan = { at: t, tc: t + eta - GL_GX.clear - m.cross };
}
// the airboats' sound (AU.boatVoice in f_audio): the nearest few boats to the camera's target, the racing ones and the one
// under the jump, each a voice: loudness by distance (full within r0 m, falling off as (r0 / d)^ex, gone by far m), quieter
// idling (idle), panned to its side, its revs and blade rate with its speed (BOAT_SND) and a touch of Doppler (dop: how much of
// it). A voice keeps its boat while it is among the nearest, else fades out and is free for another. Moored boats are silent.
// Silent in the menus, a paused full replay, and on any other stage
const GL_SND = { r0: 14, far: 115, ex: 1.15, idle: 0.3, dop: 0.6 };
// (no allocation a frame: the candidates live in a pool of entries, the work is plain loops)
const _glSnd = { pool: Array.from({ length: 8 }, () => ({ b: null, g: 0, pan: 0, k: 1, sp: 0, v: null })), n: 0 };
function glBoatSounds(dt) {
  if (!AU.ready) return;
  const W = G.W, st = G.st, K = GL_SND, S = _glSnd, E = S.pool; S.n = 0;
  if (W && st && W.flBoats && (G.state === 'countdown' || G.state === 'run' || G.state === 'finish' || G.state === 'crash' || G.state === 'replay') && !(RV.on && !RV.rate)) {
    const L = G.camT, rx = -Math.cos(G.camYaw), rz = Math.sin(G.camYaw), car = G.car, live = G.state === 'run' || G.state === 'finish', lvx = live ? car.vx : 0, lvz = live ? car.vz : 0;
    for (let q = 0; q <= W.flBoats.length; q++) {
      const b = q < W.flBoats.length ? W.flBoats[q] : W.flCross; if (!b || !b.g.visible || S.n >= E.length) continue;
      const x = b.g.position.x, z = b.g.position.z, v = b.v, h = q < W.flBoats.length && b.h !== undefined ? b.h : b.g.rotation.y;
      const dx = L.x - x, dz = L.z - z, d = Math.hypot(dx, dz); if (d > K.far) continue;
      const e = E[S.n++]; e.b = b; e.v = null; e.sp = v;
      e.g = Math.pow(K.r0 / Math.max(d, K.r0), K.ex) * (1 - smoothstep(K.far * 0.7, K.far, d)) * (K.idle + (1 - K.idle) * clamp(v / 30, 0, 1));
      const vr = ((Math.sin(h) * v - lvx) * dx + (Math.cos(h) * v - lvz) * dz) / Math.max(d, 1); // closing speed
      e.k = clamp(1 / (1 - K.dop * vr / 343), 0.88, 1.15) * (RV.on ? RV.rate : 1);
      e.pan = clamp(-(dx * rx + dz * rz) / Math.max(d, 15), -0.9, 0.9);
    }
    // the loudest first (an insertion sort: a handful of entries), the rest dropped
    for (let a = 1; a < S.n; a++) { const t = E[a]; let j = a - 1; while (j >= 0 && E[j].g < t.g) { E[j + 1] = E[j]; j--; } E[j + 1] = t; }
    S.n = Math.min(S.n, BOAT_SND.voices);
  }
  if (!AU.boatVoices) { let any = false; for (let a = 0; a < S.n; a++) if (E[a].g > 0.005) any = true; if (!any) return; AU.boatVoices = []; for (let k = 0; k < BOAT_SND.voices; k++) AU.boatVoices.push(AU.boatVoice()); }
  const V = AU.boatVoices, kd = 1 - Math.exp(-dt / 0.12);
  for (const v of V) { v.used = false; for (let a = 0; a < S.n; a++) if (E[a].b === v.boat) { E[a].v = v; v.used = true; } }
  // a boat without a voice takes a free one, else the quietest one fading out (its pitch glides over: no gap, no click)
  for (let a = 0; a < S.n; a++) {
    const e = E[a]; if (e.v) continue; let best = null;
    for (const v of V) if (!v.used && (best === null || (v.boat === null ? -1 : v.lvl) < (best.boat === null ? -1 : best.lvl))) best = v;
    if (best && (best.boat === null || best.lvl < 0.004 || e.g > best.lvl * 2)) { best.boat = e.b; best.used = true; e.v = best; }
  }
  for (const v of V) {
    let e = null; for (let a = 0; a < S.n; a++) if (E[a].v === v) e = E[a];
    if (e) { AU.boatSet(v, e.g, e.pan, e.sp, e.k); v.lvl += (e.g - v.lvl) * kd; }
    else if (v.lvl > 0 || v.boat) { AU.boatSet(v, 0, 0); v.lvl += (0 - v.lvl) * kd; if (v.lvl < 0.004) v.boat = null; if (v.lvl < 0.0005) v.lvl = 0; } // (once silent, left alone)
  }
  if (S.n === 0 && V.every(v => v.lvl === 0 && !v.boat)) AU.boatsFree(); // no boat near and all silent: stop them (built again when one comes)
}
// a moving gator's pose (W.glPoses, GT_WALK): afloat, its tail's sway by the clock; walking, the step of its cycle by the
// metres it has walked (dist, at size 1; ph its own offset); still (dist < 0), the model it has. A pointer to one of a few
// geometries built with the stage: nothing is rebuilt or uploaded a frame
function glGatorPose(m, afloat, dist, ph) {
  const P = G.W && G.W.glPoses; if (!P) return; let geo;
  if (afloat) { const n = P.float.length; geo = P.float[Math.floor(((G.time / GT_WALK.period + ph) % 1) * n) % n]; }
  else if (dist >= 0) { const n = P.walk.length; geo = P.walk[Math.floor(((dist / GT_WALK.len + ph) % 1) * n) % n]; }
  else return;
  if (m.geometry !== geo) m.geometry = geo;
}
function floridaStep(dt) {
  glBoatSounds(dt);
  const W = G.W, st = G.st; if (!W || !st) return;
  if (W.glGator) { glGatorPlan(W.glGator, worksTime()); const g = W.glGator; glGatorPose(g.mesh, g.afloat, g.moved ? Math.abs(g.lat0 - g.lat) / 1.25 : -1, 0.37); }
  if (!W.flGators && !W.fleet) { if (FLX.shells.length || FLX.splashes.some(o => o.on)) fleetStep(dt, false, G.car, 0, G.car); return; }
  const live = ['run', 'countdown', 'finish', 'crash'].includes(G.state) || G.state === 'replay', c = flCarPos(), car = G.car;
  const hint = RV.on ? RV.fhint : car.hint, ci = G.state === 'replay' ? (st.project(c.x, c.z, hint) || { i: hint }).i : car.hint, cs = Math.max(0, ci) * DS;
  const rewound = RV.on && W.flCs !== undefined && cs < W.flCs - 40; W.flCs = cs; // the full replay started again or was wound back
  if (G.state === 'countdown' || G.runTime < 0.05 || rewound) { // a new run: everything back where it started
    for (const g of W.flGators || []) { g.k = 0; g.splashed = false; g.m.visible = true; g.m.geometry = g.geo; g.m.position.set(g.x, g.y, g.z); }
    if (W.glGator) W.glGator.mesh.geometry = W.glGator.geo;
    for (const b of W.flBoats || []) { b.p = b.p0; b.v = 0; b.h = undefined; b.roll = 0; }
    if (W.flCross) { W.flCross.lat = -70; W.flCross.v = 0; W.flCross.g.visible = true; }
  }
  // gators near the road slide off the bank into the canal as you come
  for (const g of W.flGators || []) {
    if (!g.k && live && (g.x - c.x) ** 2 + (g.z - c.z) ** 2 < 26 * 26) g.k = 0.001;
    // into the water over 1.5 s, then afloat (the back and eyes showing) and swimming on, slowly, for 4 m more; never hidden
    if (g.k > 0 && g.k < 2) {
      g.k = Math.min(2, g.k + dt / (g.k < 1 ? 1.5 : 9)); const u = Math.min(1, g.k), f = Math.sin(g.yaw), h = Math.cos(g.yaw), dd = g.run * u + g.swim * Math.max(0, g.k - 1), ws = st.water ? st.water.y : 0;
      // into the water with its legs (the full model, its belly to the surface less 0.3 of its size), then afloat: the
      // model without legs, its origin on the surface (the same pose, the legs gone under), so its height is the water's
      g.m.position.set(g.x + f * dd, u >= 1 ? ws : lerp(g.y, ws - GT_C.body * g.s, smoothstep(0.35, 1, u)), g.z + h * dd);
      if (u > 0.6 && !g.splashed) { g.splashed = true; emitDust(g.m.position.x, 0.2, g.m.position.z, 0, 1.5, 0, 0.6, 2.4, 0.9, 0.45, _flFoam); }
      if (u < 1) glGatorPose(g.m, false, dd / g.s, g.ph); // walking in
    }
    if (g.k >= 1) glGatorPose(g.m, true, -1, g.ph); // afloat: the tail sways
  }
  // the airboats: waiting at the end of the side canal until their place round the car (s + lead) comes up, then in through the
  // corner, alongside the car down the channel, and left into the cross canal and away; slower through the corners (cap)
  const cv = car.speed ? car.speed() : 30;
  for (const b of W.flBoats || []) {
    const r = b.run, pt = live ? glBoatAt(r, cs + b.lead) : -1e9;
    if (b.p <= b.p0 && pt > b.p0) b.v = Math.max(b.v, Math.min(cv, b.vmax) * 0.6); // off with a lunge (an airboat has nothing to spin up)
    let want = b.p >= r.lOut ? b.vmax * 0.85 : b.p > b.p0 || pt > b.p0 ? clamp((pt - b.p) * 1.6 + cv, 0, b.vmax) : 0;
    if (b.p > b.p0) want = Math.min(want, r.cap[Math.min(r.n, Math.round(b.p) + 10)]);
    const h0 = b.h;
    b.v = b.p >= r.n ? 0 : damp(b.v, want, 2.6, dt); b.p = Math.min(r.n, b.p + b.v * dt);
    b.g.visible = true; // waiting at the side canal's end, then racing, then stopped at the cross canal's end
    const m = Math.min(r.n - 1, Math.floor(b.p)), t = b.p - m, x = lerp(r.X[m], r.X[m + 1], t), z = lerp(r.Z[m], r.Z[m + 1], t), h = r.Hd[m] + wrapA(r.Hd[m + 1] - r.Hd[m]) * t;
    const yr = h0 === undefined || dt <= 0 ? 0 : wrapA(h - h0) / dt; b.h = h; b.roll = damp(b.roll || 0, clamp(-yr * 0.08, -0.16, 0.16), 6, dt); // leans into its turns
    b.g.position.set(x, (st.water ? st.water.y : 0) + 0.25 + Math.sin(G.time * 3 + b.bob) * 0.05, z); b.g.rotation.set(-0.04 * clamp(b.v / 30, 0, 1), h, b.roll);
    b.prop.rotation.z += dt * (10 + b.v * 1.5);
    if (b.v > 6 && Math.random() < dt * 30) { const bx = x - Math.sin(h) * 3.2, bz = z - Math.cos(h) * 3.2; emitDust(bx, 0.3, bz, -Math.sin(h) * 3, 1.2, -Math.cos(h) * 3, 0.5, 2.2, 0.8, 0.5, _flFoam); }
  }
  // the one in the cross canal runs under the jump as the car gets there
  const X0 = W.flCross;
  if (X0) {
    const ds = X0.i * DS - cs, cvX = Math.max(10, cv || 20);
    // smooth all the way (before, it planned afresh every frame and slowed to a crawl just as you flew over it, then shot
    // off): it sets off as you come within 160 m, eases towards the speed that brings it under the jump as you get there,
    // and from 20 m out of the road on only ever gains speed, up to its cruise
    if (X0.lat >= 170 || !live) X0.v = 0;
    else if (X0.lat < -20) { if (ds < 160 || X0.v > 0) X0.v = damp(X0.v, clamp(-X0.lat / Math.max(0.8, ds / cvX), 14, 42), 1.4, dt); }
    else X0.v = Math.max(X0.v, damp(X0.v, 32, 0.5, dt));
    X0.g.visible = X0.lat < 165;
    X0.lat += X0.v * dt; const [x, z] = st.posAt(X0.i, 1, X0.lat), h = st.H[X0.i] + Math.PI / 2;
    X0.g.position.set(x, 0.25, z); X0.g.rotation.y = h; X0.prop.rotation.z += dt * 30;
    if (X0.v > 6 && Math.random() < dt * 30) emitDust(x - Math.sin(h) * 3, 0.3, z - Math.cos(h) * 3, 0, 1.2, 0, 0.5, 2.2, 0.8, 0.5, _flFoam);
  }
  fleetStep(dt, live, c, cs, car);
}
// the sea battle: while the car is on or near the bridge the ships nearest it fire across the road; every shell flies
// over the bridge and lands in the water on the far side. Spectacle only: nothing here can touch the car.
function fleetStep(dt, live, c, cs, car) {
  const F = G.W.fleet, st = G.st;
  if (!F || G.state === 'title') { for (const s of FLX.shells) { s.o.on = false; s.mesh.visible = false; } FLX.shells.length = 0; for (const l of [FLX.splashes, FLX.flashes]) for (const o of l) { o.on = false; o.m.visible = false; } if (!F) return; }
  const on = live && G.state !== 'countdown' && cs > F.s0 - 140 && cs < F.s1 + 40;
  if (on) for (const sh of F.ships) {
    const du = sh.k * DS - cs; if (du < -90 || du > 200) continue;
    sh.next -= dt; if (sh.next > 0) continue;
    sh.next = sh.big ? 1.6 + Math.random() * 1.6 : 1.0 + Math.random() * 1.2;
    const t0 = sh.turrets[(Math.random() * sh.turrets.length) | 0], v = Math.max(8, car.speed ? car.speed() : 20), fl = 1.5 + Math.random() * 0.5;
    const ai = clamp((cs + v * fl * 0.85 + (Math.random() - 0.3) * 30) / DS, 1, st.N - 2), [tx, tz] = st.posAt(ai, -sh.side, st.half + 10 + Math.random() * 26);
    const so = flShell(); FLX.shells.push({ x0: t0[0], y0: t0[1], z0: t0[2], x1: tx, z1: tz, t: 0, T: fl, H: 26 + Math.random() * 16, mesh: so.m, o: so });
    flFlash(t0[0], t0[1], t0[2]);
    const dist = Math.hypot(t0[0] - c.x, t0[2] - c.z); if (AU.cannon) AU.cannon(clamp(1.1 - dist / 160, 0.12, 0.9)); G.shake = Math.max(G.shake, clamp(0.5 - dist / 300, 0.05, 0.4));
  }
  for (const s of FLX.shells.slice()) {
    s.t += dt; const u = Math.min(1, s.t / s.T), x = lerp(s.x0, s.x1, u), z = lerp(s.z0, s.z1, u), y = lerp(s.y0, 0, u) + 4 * s.H * u * (1 - u);
    s.mesh.position.set(x, y, z); s.mesh.lookAt(lerp(s.x0, s.x1, u + 0.02), lerp(s.y0, 0, u + 0.02) + 4 * s.H * (u + 0.02) * (1 - u - 0.02), lerp(s.z0, s.z1, u + 0.02));
    if (Math.random() < 0.8) emitDust(x, y, z, 0, 0, 0, 0.5, 1.3, 0.45, 0.55, _flRed);
    if (u >= 1) { FLX.shells.splice(FLX.shells.indexOf(s), 1); s.o.on = false; s.mesh.visible = false; flSplash(s.x1, s.z1, c); }
  }
  for (const s of FLX.splashes) { if (!s.on) continue; s.t += dt; const u = s.t / 1.8; if (u >= 1) { s.on = false; s.m.visible = false; continue; } const hgt = Math.sin(Math.min(1, u * 2.2) * Math.PI / 2) * (1 - Math.max(0, u - 0.45) / 0.55); s.m.scale.set(1 + u * 1.4, Math.max(0.01, hgt) * 16, 1 + u * 1.4); }
  for (const f of FLX.flashes) { if (!f.on) continue; f.t += dt; const u = f.t / 0.28; if (u >= 1) { f.on = false; f.m.visible = false; continue; } f.m.scale.setScalar(2.6 * Math.sin(u * Math.PI)); }
}
// pools: built once per page, from the land's vertex-colour material so nothing new needs compiling mid-run
function flPool(list, make) { let o = list.find(q => !q.on); if (!o) { o = { m: make(), on: false, t: 0 }; list.push(o); } if (o.m.parent !== GFX.scene) GFX.scene.add(o.m); o.on = true; o.t = 0; o.m.visible = true; return o; }
const flGeo = (fn) => { const b = new Batch(); fn(b); return b.geometry(); };
let _flShellG, _flSplashG, _flFlashG;
function flShell() {
  _flShellG = _flShellG || flGeo(b => { b.add(P.boxC, mkMat(0, 0, 0, 0, 0.36, 0.36, 1.5), col('#fff0c0')); b.add(P.boxC, mkMat(0, 0, -1.0, 0, 0.26, 0.26, 0.8), col('#ff9a3c')); });
  return flPool(FLX.shellPool || (FLX.shellPool = []), () => new THREE.Mesh(_flShellG, MAT.vc));
}
function flSplash(x, z, c) {
  _flSplashG = _flSplashG || flGeo(b => { b.add(P.cyl8, mkMat(0, 0, 0, 0, 1.2, 1, 1.2), col('#f4f8f8')); b.add(P.cyl8, mkMat(1.6, 0, 0.6, 0, 0.6, 0.65, 0.6), col('#e8f2f2')); b.add(P.cyl8, mkMat(-1.2, 0, -1.2, 0, 0.7, 0.5, 0.7), col('#e8f2f2')); });
  const o = flPool(FLX.splashes, () => new THREE.Mesh(_flSplashG, MAT.vc)); o.m.position.set(x, -0.5, z); o.m.scale.set(1, 0.01, 1);
  for (let k = 0; k < 12; k++) { const a = Math.random() * TAU, sp = 2 + Math.random() * 6; emitDust(x, 1, z, Math.cos(a) * sp, 6 + Math.random() * 8, Math.sin(a) * sp, 0.8, 2.6, 1.2, 0.45, _flFoam, 9); }
  const d = Math.hypot(x - c.x, z - c.z); if (AU.splash) AU.splash(clamp(1.2 - d / 60, 0.1, 1)); if (d < 40) G.shake = Math.max(G.shake, 0.45 * (1 - d / 40));
}
function flFlash(x, y, z) {
  _flFlashG = _flFlashG || flGeo(b => { b.add(P.ico, mkMat(0, 0, 0), col('#ffd27a')); b.add(P.ico, mkMat(0.8, 0.2, 0, 0, 0.6, 0.6, 0.6), col('#ff8a3c')); });
  const o = flPool(FLX.flashes, () => new THREE.Mesh(_flFlashG, MAT.vc)); o.m.position.set(x, y, z);
  for (let k = 0; k < 10; k++) emitDust(x + (Math.random() - 0.5) * 3, y + Math.random() * 2, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 2.5, 7, 2.4, 0.5, _flSmoke);
}

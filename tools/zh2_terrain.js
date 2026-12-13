// Builds src/c9_zurich2_dem.js (the Zürich city map's terrain and route, phase 1) from swisstopo's swissALTI3D and the
// route traced in Google Earth (tools/zurich2/main2.kml):
//   node tools/zh2_terrain.js <folder with the swissALTI3D tiles> [--to metres]
// The tiles: swissALTI3D, 0.5 m, Cloud Optimized GeoTIFF, LV95 (swissalti3d_<year>_<E>-<N>_0.5_2056_5728.tif, 1 x 1 km,
// named by their south-west corner in km; download list from swisstopo.admin.ch, swissALTI3D, selection by rectangle).
// The whole route (3,382 m: the GLC, the ETH main building, the cut under the Polyterrasse, the Seilergraben under the
// Polybahn, Mühlegasse, Zähringerstrasse, round Central, over the Bahnhofbrücke, the Bahnhofquai's hairpin and underpass,
// Werdmühlestrasse, Werdmühleplatz, Uraniastrasse and Bahnhofstrasse to the Hauptbahnhof's main entrance; the old loop over
// the Lindenhof, the KML's "Lindenhof loop", is built as scenery) needs 2682-1247, 2682-1248, 2683-1247, 2683-1248,
// 2684-1247, 2684-1248.
// --to: how far along the route (metres from the start) this build goes, by default all of it; the map's own run-out
// (RUNOUT) follows it.
// The frame: Swiss coordinates in metres, x = E - E0 (east), z = N0 - N (south), y = H - Y0 (height above the lake).
// The terrain: a grid of GRID m within REACH m of the route (and its run-out), each point the mean of the 0.5 m samples
// round it (that mean is the only smoothing for now). Where the road dips under a structure (CUTS: the Polyterrasse) the
// model is filled up to the structure's top, so the road is cut back down into it: an open cut, level between the floors
// at its two ends (roofed over in the game by zh2Link, c9_zurich2).
// FLATTEN smooths the streets' ripples where they shook the car.
// BRIDGES raise the river to a deck where a bridge the model has no deck for carries the road (the run-out's Bahnhofbrücke).
// NUDGES move the traced line sideways onto the middle of the street where it runs beside it (in a cutting or a lane it
// ran into the walls), easing in and out; the route's metres stay those of the traced line. Heights in cm, stored per row as runs of deltas (one byte each,
// a two-byte escape for a bigger step), base64. No dependencies: the tiles' LZW is decoded here.
// Data © swisstopo (swissALTI3D, open data: free use, source must be given).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), dir = args[0];
if (!dir) { console.error('usage: node tools/zh2_terrain.js <tiles folder> [--to metres]'); process.exit(1); }
const TO = args.includes('--to') ? +args[args.indexOf('--to') + 1] : Infinity;
// RUNOUT: the map's straight run-out past the route's end (the finish in the Hauptbahnhof's main entrance: through the
// Südtrakt into the Haupthalle, where the cars land and stop)
const E0 = 2683500, N0 = 1247500, Y0 = 406, GRID = 2, REACH = 150, RUNOUT = 80;
// the line moved off m to the right (left if negative) from s0 to s1 metres along it, easing in over ease m either side;
// measured from the 0.5 m data (the middle of the floor between the walls)
const NUDGES = [
  { s0: 1015, s1: 1165, off: 2.25, ease: 10 }, // the cutting down under the Polyterrasse and up again
  { s0: 1300, s1: 1385, off: 2, ease: 12 }, // a narrow lane with walls on both sides
  { s0: 2540, s1: 2708, off: 1, ease: 8 }, // the Bahnhofquai underpass: OSM's line is the carriageway's, its cycle lane on the right
];
// open cuts on the route: from s0 to s1 metres along it, a floor w m either side of the (nudged) line; it follows the road's
// own floor in the model (the middle of the cutting), except over level, where the model has the structure's top: there it
// runs straight between the floor's heights at either end. A little wider than the real cutting (about 7.5 m): on the 2 m
// grid the walls take a metre off each side.
// The Bahnhofquai's underpass (2,587-2,639 m) runs under the Bahnhofbrücke's junction: the model has the junction on top
// (level: two metres either side of it, past the 5 m running mean's reach into the covered part).
const CUTS = [{ name: 'Polyterrasse', s0: 1004, s1: 1172, w: 4, level: [1053, 1120] },
  { name: 'Bahnhofquai underpass', s0: 2575, s1: 2652, w: 4, level: [2584, 2642] }];
// bridges the model has no deck for (swissALTI3D is the bare ground: under a bridge, the river): from a to b (game frame), w m
// either side of the line between them, the ground is raised to a deck running straight between the model's heights at a and
// b (nothing is lowered). The Bahnhofbrücke, both carriageways: the map's run-out goes onto it.
const BRIDGES = [{ name: 'Bahnhofbrücke', a: [-76, -419], b: [-166, -431], w: 15 }];
// holes the model has where a car must not fall: ventilation shafts of the railway under the Bahnhofquai's hairpin, the
// stairwells down to the station's underground by the end of Bahnhofstrasse (under the jump's ramp); boxes [x0, x1, z0, z1]
const PITS = [{ name: 'hairpin shafts', box: [-216, -184, -586, -558] }, { name: 'Bahnhofplatz stairs', box: [-346, -322, -432, -418] }], PITS_DEPTH = 0.3;
// flattened streets: from s0 to s1 metres along the route, between l0 and l1 m beside it (negative: left), the ground is
// a smooth surface: the street's own height and cross-fall (a straight line fitted across it every metre, kerbs and
// islands averaged away), each smoothed along the road over SMOOTH m, so the real slopes stay and the ripples go (0.1-
// 0.2 m every few metres, at speed they shook the car). It eases into the model over ease m at its edges and easeS m at
// its ends (both ends clear of a sharp corner, where beside the line is no longer well defined). fit: [l0, l1] where the line
// is fitted, if not the whole width (a street along a drop: fitted on the street, laid out to the parapet).
const SMOOTH = 21;
const FLATTEN = [
  // from the Platte's stop on (the route runs between its platforms, 291-362 m, 0.2-5.6 m left of the traced line: their edges
  // rippled the tracks between them by up to 0.15 m)
  { name: 'Gloriastrasse, Platte', s0: 258, s1: 548, l0: -10, l1: 4, ease: 5, easeS: 10 },
  { name: 'Straight before the cut', s0: 872, s1: 972, l0: -6, l1: 7, ease: 5, easeS: 10 },
  // streets along a drop on their left (a parapet stands 2.6 m left, ZH2PW in c9_zurich2): fitted on the street, flat out a
  // grid cell's diagonal past the parapet (else the 2 m grid's triangles slope into the drop from inside it): Bahnhofquai beside
  // the open ramp of the northbound underpass, Oetenbachgasse above the Urania car park's ramp
  { name: 'Bahnhofquai, beside the ramp', s0: 2352, s1: 2410, l0: -5.6, l1: 4.5, ease: 0.4, easeS: 6, fit: [-1.5, 4.5] },
  { name: 'Oetenbachgasse, above the car park', s0: 3086, s1: 3130, l0: -5.6, l1: 3, ease: 0.4, easeS: 6, fit: [-1, 3] },
];

// ---- the route: Main 2 from the KML, WGS84 -> LV95 (swisstopo's approximate formulas, about 1 m) ----
// The KML's second placemark, "Lindenhof loop", is the route's old way from Werdmühlestrasse to Uraniastrasse (over the
// Lindenhofstrasse bridge, until 2026-12-12): its first and last points are Main 2's. Main 2 with the loop in its place is
// the old route (legacy): the cuts and the flattened streets are measured along it, so their metres stay the old ones and
// the ground comes out as it did; the terrain reaches round the loop too, and the loop goes out with its heights (loop), for
// the scenery still built along it (the bridge over Uraniastrasse, c9_zurich2).
const kml = fs.readFileSync(path.join(__dirname, 'zurich2', 'main2.kml'), 'utf8');
const coords = (pm) => pm.split('<coordinates>')[1].split('</coordinates>')[0].trim().split(/\s+/).map(s => s.split(',').map(Number));
const ll = coords(kml), loopPm = kml.split('<Placemark>').find(pm => pm.includes('<name>Lindenhof loop</name>'));
const lv95 = ([lon, lat]) => {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l,
    1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p];
};
const same = (p, q) => p[0] === q[0] && p[1] === q[1];
const legacyLL = (() => {
  if (!loopPm) return ll;
  const lp = coords(loopPm), i0 = ll.findIndex(q => same(q, lp[0])), i1 = ll.findIndex(q => same(q, lp[lp.length - 1]));
  if (i0 < 0 || i1 <= i0) throw new Error('the Lindenhof loop must start and end on points of Main 2');
  return ll.slice(0, i0).concat(lp, ll.slice(i1 + 1));
})();
// a line from the KML's points, in the game's frame, cut at TO metres along and nudged
function line(ll, TO) {
const full = ll.map(lv95).map(([E, N]) => [E - E0, N0 - N]);
// cut it at TO metres along
const route = [full[0]]; let s = 0;
for (let i = 1; i < full.length; i++) {
  const a = full[i - 1], b = full[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (s + L >= TO) { const t = (TO - s) / L; route.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); s = TO; break; }
  route.push(b); s += L;
}
const LEN = Math.round(s * 100) / 100; // the route's length as built
// nudge it: points every NSTEP m through each nudge (and its easing), each moved sideways by the eased offset
{
  const NSTEP = 5, w = (m) => { let o = 0; for (const n of NUDGES) { const e = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); o += n.off * e((m - n.s0 + n.ease) / n.ease) * e((n.s1 + n.ease - m) / n.ease); } return o; };
  const out = []; let m = 0;
  for (let i = 0; i < route.length; i++) {
    const a = route[i], b = route[i + 1], L = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
    const dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const d0 = dir(i ? route[i - 1] : a, b || a), d1 = b ? dir(a, b) : d0, dv = [(i ? d0[0] : d1[0]) + d1[0], (i ? d0[1] : d1[1]) + d1[1]], dl = Math.hypot(dv[0], dv[1]);
    const o = w(m); out.push([a[0] - dv[1] / dl * o, a[1] + dv[0] / dl * o]);
    if (b && NUDGES.some(n => m + L > n.s0 - n.ease && m < n.s1 + n.ease)) for (let t = NSTEP; t < L - NSTEP / 2; t += NSTEP) { const ot = w(m + t); out.push([a[0] + d1[0] * t - d1[1] * ot, a[1] + d1[1] * t + d1[0] * ot]); }
    m += L;
  }
  route.length = 0; route.push(...out);
}
return { route, LEN };
}
const { route, LEN } = line(ll, TO);
// the old route, and the loop on it: from where it leaves Main 2 to where it rejoins it (the nudges end before it, so its
// points are Main 2's to the bit). Only once the route reaches the loop (--to).
const legacy = line(legacyLL, Infinity).route, lk0 = legacy.findIndex(q => !route.some(p => same(p, q))) - 1;
const lk1 = lk0 < 0 ? -1 : legacy.findIndex((q, k) => k > lk0 + 1 && route.some(p => same(p, q)));
const hasLoop = lk0 >= 0 && route.some(p => same(p, legacy[lk0])) && lk1 > lk0;
const loop = hasLoop ? legacy.slice(lk0, lk1 + 1) : [];
const along = (pts, k) => { let m = 0; for (let i = 1; i <= k; i++) m += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return m; };
const loopS0 = hasLoop ? along(legacy, lk0) : 0, loopS1 = hasLoop ? along(legacy, lk1) : 0;
// what the cuts and flattened streets measure along: the old route where the loop is built, else the route
const meas = hasLoop ? legacy : route;
// the stretch the terrain has to reach: the route and the map's straight run-out past its end, and the loop
const a = route[route.length - 2], b = route[route.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
const reach = route.concat([[b[0] + (b[0] - a[0]) / L * RUNOUT, b[1] + (b[1] - a[1]) / L * RUNOUT]]);

// ---- the tiles ----
function lzw(src) { // TIFF's LZW: MSB-first codes of 9-12 bits, 256 clear, 257 end, early change
  const out = []; let dict = [], nbits = 9, pos = 0, prev = null; const total = src.length * 8;
  const reset = () => { dict = []; for (let i = 0; i < 256; i++) dict.push([i]); dict.push(null, null); nbits = 9; prev = null; };
  reset();
  while (pos + nbits <= total) {
    const byte = pos >> 3, v = ((src[byte] << 16) | ((src[byte + 1] || 0) << 8) | (src[byte + 2] || 0)) >>> 0;
    const code = (v >> (24 - nbits - (pos & 7))) & ((1 << nbits) - 1); pos += nbits;
    if (code === 256) { reset(); continue; }
    if (code === 257) break;
    let e;
    if (prev === null) e = dict[code];
    else { e = code < dict.length ? dict[code] : prev.concat(prev[0]); dict.push(prev.concat(e[0])); }
    for (const x of e) out.push(x); prev = e;
    if (dict.length + 1 >= (1 << nbits) && nbits < 12) nbits++;
  }
  return Buffer.from(out);
}
function readTile(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('latin1', 0, 2) !== 'II') throw new Error(file + ': not a little-endian TIFF');
  const ifd = buf.readUInt32LE(4), n = buf.readUInt16LE(ifd), T = {};
  for (let k = 0; k < n; k++) { const o = ifd + 2 + 12 * k; T[buf.readUInt16LE(o)] = { type: buf.readUInt16LE(o + 2), count: buf.readUInt32LE(o + 4), val: buf.readUInt32LE(o + 8), o: o + 8 }; }
  const one = (t) => T[t].type === 3 && T[t].count === 1 ? buf.readUInt16LE(T[t].o) : T[t].val;
  const W = one(256), Hh = one(257), tw = one(322), th = one(323);
  if (one(259) !== 5 || one(258) !== 32 || one(339) !== 3 || (T[317] && one(317) !== 1)) throw new Error(file + ': expected LZW, float32, no predictor');
  const offs = [], cnts = []; for (let k = 0; k < T[324].count; k++) { offs.push(buf.readUInt32LE(T[324].val + 4 * k)); cnts.push(buf.readUInt32LE(T[325].val + 4 * k)); }
  const tie = [0, 1, 2, 3, 4, 5].map(k => buf.readDoubleLE(T[33922].val + 8 * k)), sc = buf.readDoubleLE(T[33550].val);
  const data = new Float32Array(W * Hh), across = Math.ceil(W / tw);
  for (let k = 0; k < offs.length; k++) {
    const d = lzw(buf.subarray(offs[k], offs[k] + cnts[k])), r0 = Math.floor(k / across) * th, c0 = (k % across) * tw;
    for (let r = 0; r < th && r0 + r < Hh; r++) for (let c = 0; c < tw && c0 + c < W; c++) data[(r0 + r) * W + c0 + c] = d.readFloatLE(4 * (r * tw + c));
  }
  return { E: tie[3], N: tie[4], sc, W, H: Hh, data };
}
const tiles = new Map();
for (const f of fs.readdirSync(dir).filter(f => /^swissalti3d_.*_0\.5_2056_5728\.tif$/.test(f))) {
  const t = readTile(path.join(dir, f)); tiles.set(`${Math.round(t.E / 1000)}-${Math.round((t.N - 1000) / 1000)}`, t);
}
// a 0.5 m sample at LV95 (E, N): the cell whose centre is nearest
const sample = (E, N) => {
  const t = tiles.get(`${Math.floor(E / 1000)}-${Math.floor(N / 1000)}`); if (!t) return NaN;
  const c = Math.floor((E - t.E) / t.sc), r = Math.floor((t.N - N) / t.sc);
  const v = t.data[r * t.W + c]; return v > -1000 ? v : NaN;
};

// ---- the grid ----
const dseg = (px, pz, p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1; let t = ((px - p[0]) * dx + (pz - p[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - p[0] - t * dx, pz - p[1] - t * dz); };
const dist = (x, z) => { let m = 1e9; for (const P of [reach, loop]) for (let i = 0; i + 1 < P.length; i++) m = Math.min(m, dseg(x, z, P[i], P[i + 1])); return m; };
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const [x, z] of reach.concat(loop)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
x0 = Math.floor((x0 - REACH) / GRID) * GRID; z0 = Math.floor((z0 - REACH) / GRID) * GRID; x1 = Math.ceil((x1 + REACH) / GRID) * GRID; z1 = Math.ceil((z1 + REACH) / GRID) * GRID;
const nx = (x1 - x0) / GRID + 1, nz = (z1 - z0) / GRID + 1;
// height at a grid point (game frame): the mean of the 0.5 m samples within GRID/2 of it
const heightAt = (x, z) => {
  const E = E0 + x, N = N0 - z; let sum = 0, n = 0;
  for (let u = -GRID / 2 + 0.25; u < GRID / 2; u += 0.5) for (let v = -GRID / 2 + 0.25; v < GRID / 2; v += 0.5) { const h = sample(E + u, N + v); if (h === h) { sum += h; n++; } }
  return n ? sum / n : NaN;
};
// a cut's footprint: where a point lies along the route (s) and beside it (l, to the right), on the nearest segment (of the
// old route, meas: the cuts' and flattened streets' metres are its)
const routeSeg = []; { let s0 = 0; for (let i = 0; i + 1 < meas.length; i++) { const p = meas[i], q = meas[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); routeSeg.push({ p, dx: (q[0] - p[0]) / L, dz: (q[1] - p[1]) / L, L, s0 }); s0 += L; } }
const alongRoute = (x, z) => {
  let best = null;
  for (const g of routeSeg) { const rx = x - g.p[0], rz = z - g.p[1], t = Math.max(0, Math.min(g.L, rx * g.dx + rz * g.dz)), d = Math.hypot(rx - g.dx * t, rz - g.dz * t); if (!best || d < best.d) best = { d, s: g.s0 + t, l: -rx * g.dz + rz * g.dx }; }
  return best;
};
const inCut = (T, x, z, ext = 0) => { const a = alongRoute(x, z); return a.s >= T.s0 - ext && a.s <= T.s1 + ext && Math.abs(a.l) <= T.w; };
for (const T of CUTS) {
  // the floor every metre: the median of the 0.5 m samples within 1.5 m of the line and 1 m along, then a 5 m running mean
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (let x = x0; x <= x1; x += GRID) for (let z = z0; z <= z1; z += GRID) if (inCut(T, x, z, 4)) { bx0 = Math.min(bx0, x - GRID); bx1 = Math.max(bx1, x + GRID); bz0 = Math.min(bz0, z - GRID); bz1 = Math.max(bz1, z + GRID); }
  const n = Math.round(T.s1 - T.s0) + 1, bins = Array.from({ length: n }, () => []);
  for (let x = bx0; x <= bx1; x += 0.5) for (let z = bz0; z <= bz1; z += 0.5) {
    const a = alongRoute(x, z), k = Math.round(a.s - T.s0); if (k < 0 || k >= n || Math.abs(a.l) > 1.5) continue;
    const h = sample(E0 + x, N0 - z); if (h === h) bins[k].push(h);
  }
  const raw = bins.map(v => v.sort((p, q) => p - q)[v.length >> 1]);
  T.floor = raw.map((_, k) => { let sum = 0, c = 0; for (let q = Math.max(0, k - 2); q <= Math.min(n - 1, k + 2); q++) if (raw[q] === raw[q]) { sum += raw[q]; c++; } return sum / c; });
  const k0 = Math.round(T.level[0] - T.s0), k1 = Math.round(T.level[1] - T.s0);
  T.y0 = T.floor[k0 - 2]; T.y1 = T.floor[k1 + 2];
  for (let k = k0 - 2; k <= k1 + 2; k++) T.floor[k] = T.y0 + (T.y1 - T.y0) * (k - k0 + 2) / (k1 - k0 + 4);
}
const cutFloor = (x, z) => { for (const T of CUTS) if (inCut(T, x, z)) { const a = alongRoute(x, z), f = Math.max(0, Math.min(T.floor.length - 1.001, a.s - T.s0)), k = Math.floor(f); return T.floor[k] + (T.floor[k + 1] - T.floor[k]) * (f - k); } return NaN; };
const ROUND_EXACT = 2228;
const ease01 = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// the flattening measures along and beside a rounded copy of the line (every metre, three running means over 11 m): beside
// the traced line's corners every point of a fan would project onto the corner and take one height (a crease)
const roundSeg = []; {
  const pts = []; for (const g of routeSeg) for (let t = 0; t < g.L; t += 1) pts.push([g.p[0] + g.dx * t, g.p[1] + g.dz * t]);
  pts.push(meas[meas.length - 1]);
  let P = pts; for (let pass = 0; pass < 3; pass++) P = P.map((q, k) => { if (k < 5 || k >= P.length - 5) return q; let x = 0, z = 0; for (let j = k - 5; j <= k + 5; j++) { x += P[j][0]; z += P[j][1]; } return [x / 11, z / 11]; });
  let m = 0; for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6; roundSeg.push({ p, dx: (q[0] - p[0]) / L, dz: (q[1] - p[1]) / L, L, s0: m }); m += L; }
  let top = 0; for (const g of roundSeg) { top = Math.max(top, alongRoute(g.p[0], g.p[1]).s); g.rs = top; }
}
const alongRound = (x, z, near) => {
  // near: metres along the route. Before 2.2 km a segment's index is about that (Main 2's own stretches are tuned so); past
  // it the rounded copy runs ever further short of the route (each corner drops its last part metre), so the segment
  // nearest that route metre is looked up (rs, the route metre of each segment)
  let lo = Math.floor(near);
  if (near > ROUND_EXACT) { lo = 0; let hi = roundSeg.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (roundSeg[mid].rs <= near) lo = mid; else hi = mid - 1; } }
  let best = null; const k0 = Math.max(0, lo - 40), k1 = Math.min(roundSeg.length - 1, lo + 40);
  for (let i = k0; i <= k1; i++) { const g = roundSeg[i], rx = x - g.p[0], rz = z - g.p[1], t = Math.max(0, Math.min(g.L, rx * g.dx + rz * g.dz)), d = Math.hypot(rx - g.dx * t, rz - g.dz * t); if (!best || d < best.d) best = { d, s: g.s0 + t, l: -rx * g.dz + rz * g.dx }; }
  return best;
};
// a stretch past ROUND_EXACT gives its s0 and s1 in the route's metres: into the rounded copy's
const toRound = (s) => { if (s <= ROUND_EXACT) return s; const k = roundSeg.findIndex(g => g.rs >= s); const g = roundSeg[k < 0 ? roundSeg.length - 1 : k]; return g.s0; };
for (const F of FLATTEN) { F.r0 = F.s0; F.r1 = F.s1; F.s0 = toRound(F.s0); F.s1 = toRound(F.s1); }
for (const F of FLATTEN) {
  // every metre from SMOOTH m before s0 - easeS to SMOOTH m past s1 + easeS: a line fitted across the street (height at the
  // line c, fall per metre g), refitted without the points more than 8 cm off it (kerbs); then a running mean along
  const m0 = F.s0 - F.easeS - SMOOTH, n = Math.round(F.s1 + F.easeS + SMOOTH - m0) + 1, c = [], g = [];
  for (let k = 0; k < n; k++) {
    const m = m0 + k, sg = roundSeg.find(q => m <= q.s0 + q.L) || roundSeg[roundSeg.length - 1], t = m - sg.s0;
    let pts = [];
    for (let l = F.fit ? F.fit[0] : F.l0; l <= (F.fit ? F.fit[1] : F.l1); l += 1) { const h = heightAt(sg.p[0] + sg.dx * t - sg.dz * l, sg.p[1] + sg.dz * t + sg.dx * l); if (h === h) pts.push([l, h]); }
    const fit = (P) => { const N = P.length, ml = P.reduce((a, q) => a + q[0], 0) / N, mh = P.reduce((a, q) => a + q[1], 0) / N; let sxy = 0, sxx = 0; for (const [l, h] of P) { sxy += (l - ml) * (h - mh); sxx += (l - ml) * (l - ml); } const b = sxx ? sxy / sxx : 0; return [mh - b * ml, b]; };
    let [a, b] = fit(pts); const keep = pts.filter(([l, h]) => Math.abs(h - a - b * l) <= 0.08); if (keep.length >= 4) [a, b] = fit(keep);
    c.push(a); g.push(b);
  }
  const H = Math.floor(SMOOTH / 2), mean = (arr, k) => { let sum = 0, q = 0; for (let j = k - H; j <= k + H; j++) if (j >= 0 && j < n) { sum += arr[j]; q++; } return sum / q; };
  F.c = c.map((_, k) => mean(c, k)); F.g = g.map((_, k) => mean(g, k)); F.m0 = m0;
}
// the flattened height at a grid point, blended with the model's (h) by how far inside the stretch it lies
const flatten = (x, z, h) => {
  const a0 = alongRoute(x, z);
  for (const F of FLATTEN) {
    if (a0.s < F.r0 - F.easeS - 15 || a0.s > F.r1 + F.easeS + 15 || a0.d > 30) continue;
    const a = alongRound(x, z, a0.s), w = ease01((a.s - F.s0 + F.easeS) / F.easeS) * ease01((F.s1 + F.easeS - a.s) / F.easeS) * ease01((a.l - F.l0 + F.ease) / F.ease) * ease01((F.l1 + F.ease - a.l) / F.ease);
    if (w <= 0) continue;
    const f = Math.max(0, Math.min(F.c.length - 1.001, a.s - F.m0)), k = Math.floor(f), u = f - k;
    const fl = F.c[k] + (F.c[k + 1] - F.c[k]) * u + (F.g[k] + (F.g[k + 1] - F.g[k]) * u) * a.l;
    return h + (fl - h) * w;
  }
  return h;
};
for (const B of BRIDGES) { B.ya = heightAt(B.a[0], B.a[1]); B.yb = heightAt(B.b[0], B.b[1]); }
// the ground at a point: the model, a cut's floor, flattened, raised to a bridge's deck
const ground = (x, z) => {
  let h = heightAt(x, z); const tf = cutFloor(x, z); if (tf === tf) h = tf;
  if (h === h) h = flatten(x, z, h);
  for (const B of BRIDGES) { const dx = B.b[0] - B.a[0], dz = B.b[1] - B.a[1], L2 = dx * dx + dz * dz, u = ((x - B.a[0]) * dx + (z - B.a[1]) * dz) / L2; if (u < 0 || u > 1 || Math.abs((x - B.a[0]) * dz - (z - B.a[1]) * dx) / Math.sqrt(L2) > B.w) continue; const y = B.ya + (B.yb - B.ya) * u; if (!(h >= y)) h = y; }
  return h;
};
const Hg = new Float64Array(nx * nz).fill(NaN); let missing = 0;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * GRID, z = z0 + j * GRID; if (dist(x, z) > REACH) continue; const h = ground(x, z); if (h !== h) missing++; Hg[j * nx + i] = h; }
// shafts and stairwells: in each PITS box, a grid point more than PITS_DEPTH m under the lower quartile of the ring of points two
// cells round it is filled to the ring's median (three times: a pit's edge, half in it, comes out on the next pass)
for (let pass = 0; pass < 3; pass++) for (const Pt of PITS) {
  const i0 = Math.max(2, Math.ceil((Pt.box[0] - x0) / GRID)), i1 = Math.min(nx - 3, Math.floor((Pt.box[1] - x0) / GRID));
  const j0 = Math.max(2, Math.ceil((Pt.box[2] - z0) / GRID)), j1 = Math.min(nz - 3, Math.floor((Pt.box[3] - z0) / GRID)), fill = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const h = Hg[j * nx + i]; if (h !== h) continue; const ring = [];
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.max(Math.abs(a), Math.abs(b)) === 2) { const v = Hg[(j + a) * nx + i + b]; if (v === v) ring.push(v); }
    if (ring.length < 12) continue; ring.sort((p, q) => p - q);
    if (h < ring[3] - PITS_DEPTH) fill.push([j * nx + i, (ring[7] + ring[8]) / 2]);
  }
  for (const [id, v] of fill) Hg[id] = v; Pt.filled = (Pt.filled || 0) + fill.length;
}
const rows = [], bytes = []; let count = 0, hmin = 1e9, hmax = -1e9;
const push16 = (v) => { bytes.push(v & 255, (v >> 8) & 255); };
for (let j = 0; j < nz; j++) {
  const z = z0 + j * GRID; let run = null;
  const close = () => { if (run) { rows.push(j, run.i0, run.vals.length); let prev = run.vals[0]; push16(prev); for (let k = 1; k < run.vals.length; k++) { const d = run.vals[k] - prev; if (d >= -127 && d <= 127) bytes.push(d & 255); else { bytes.push(128); push16(d); } prev = run.vals[k]; } run = null; } };
  for (let i = 0; i < nx; i++) {
    const h = Hg[j * nx + i];
    if (h === h) { const cm = Math.round((h - Y0) * 100); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); if (!run) run = { i0: i, vals: [] }; run.vals.push(cm); count++; } else close();
  }
  close();
}
// the route's heights: the ground under each point as built (a cut's floor, a bridge's deck, a pit filled)
const bilinear = (x, z) => { const fx = (x - x0) / GRID, fz = (z - z0) / GRID, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; return (Hg[j * nx + i] * (1 - u) + Hg[j * nx + i + 1] * u) * (1 - v) + (Hg[(j + 1) * nx + i] * (1 - u) + Hg[(j + 1) * nx + i + 1] * u) * v; };
const inPits = (x, z) => PITS.some(P => x >= P.box[0] && x <= P.box[1] && z >= P.box[2] && z <= P.box[3]);
const yOf = ([x, z]) => Math.round(((inPits(x, z) ? bilinear(x, z) : ground(x, z)) - Y0) * 100) / 100;
const routeY = route.map(yOf);
const b64 = (arr) => Buffer.from(arr).toString('base64');
const rowsBuf = Buffer.alloc(rows.length * 2); rows.forEach((v, k) => rowsBuf.writeUInt16LE(v, 2 * k));
const out = `// The Zürich city map's terrain and route (phase 1, ${LEN} m), generated by tools/zh2_terrain.js from
// swisstopo's swissALTI3D (0.5 m, ${[...tiles.keys()].sort().join(', ')}) and tools/zurich2/main2.kml. Do not edit by hand.
// Frame: x = E - ${E0} (east), z = ${N0} - N (south), y = H - ${Y0} m. Route: nudged onto the streets' middles where the traced
// line ran beside them. Cuts: s0-s1 m along the route, the floor w m either side of it, level over level from y0 to y1.
// Flattened: s0-s1 m along the route, l0-l1 m beside it.${hasLoop ? ` The metres of both are the old route's (the Lindenhof loop in
// place of Werdmühlestrasse and Werdmühleplatz: the same as the route's up to ${loopS0.toFixed(0)} m; Oetenbachgasse's is on the loop).
// Loop: the old route's way over the Lindenhof, from s0 to s1 m along the old route (it leaves the route at s0 and rejoins it
// at ${along(route, route.findIndex(p => same(p, legacy[lk1]))).toFixed(2)} m), x, z, y as the route's: the scenery still built along it.` : ''}
// Bridges (${BRIDGES.map(B => B.name).join(', ')}): the river raised to a deck. Grid: ${GRID} m, ${nx} x ${nz} from (${x0}, ${z0}), points within
// ${REACH} m of the route; heights in cm above ${Y0} m, rows as [row, first column, count], values as byte deltas (128 escapes a
// two-byte one). Data © swisstopo (swissALTI3D).
const ZH2_DEM = { E0: ${E0}, N0: ${N0}, Y0: ${Y0}, cs: ${GRID}, x0: ${x0}, z0: ${z0}, nx: ${nx}, nz: ${nz}, to: ${LEN}, runout: ${RUNOUT},
  flat: ${JSON.stringify(FLATTEN.map(F => ({ name: F.name, s0: F.r0, s1: F.r1, l0: F.l0, l1: F.l1 })))},
  cuts: ${JSON.stringify(CUTS.map(T => ({ name: T.name, s0: T.s0, s1: T.s1, w: T.w, level: T.level, y0: +(T.y0 - Y0).toFixed(2), y1: +(T.y1 - Y0).toFixed(2) })))},
  route: ${JSON.stringify(route.map(([x, z], k) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100, routeY[k]]))},${hasLoop ? `
  loop: { s0: ${loopS0.toFixed(2)}, s1: ${loopS1.toFixed(2)}, route: ${JSON.stringify(loop.map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100, yOf([x, z])]))} },` : ''}
  rows: '${rowsBuf.toString('base64')}',
  data: '${b64(bytes)}' };
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'c9_zurich2_dem.js'), out);
console.log(`route ${LEN} m, ${route.length} points; grid ${nx} x ${nz}, ${count} points (${missing} without data), heights ${hmin.toFixed(1)}-${hmax.toFixed(1)} m; pits filled: ${PITS.map(P => `${P.name} ${P.filled}`).join(', ')}; ${CUTS.map(T => `${T.name} cut: ${T.floor[0].toFixed(1)} m down to ${Math.min(...T.floor).toFixed(1)} m and up to ${T.floor[T.floor.length - 1].toFixed(1)} m, level ${T.y0.toFixed(2)}-${T.y1.toFixed(2)} m`).join(', ')}; file ${(out.length / 1024).toFixed(0)} KB`);

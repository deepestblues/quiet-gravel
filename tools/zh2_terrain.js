// Builds src/c9_zurich2_dem.js (the Zürich city map's terrain and route, phase 1) from swisstopo's swissALTI3D and the
// route traced in Google Earth (tools/zurich2/main2.kml):
//   node tools/zh2_terrain.js <folder with the swissALTI3D tiles> [--to 1030]
// The tiles: swissALTI3D, 0.5 m, Cloud Optimized GeoTIFF, LV95 (swissalti3d_<year>_<E>-<N>_0.5_2056_5728.tif, 1 x 1 km,
// named by their south-west corner in km; download list from swisstopo.admin.ch, swissALTI3D, selection by rectangle).
// Section 1 (GLC to the ETH main building) needs 2683-1247, 2683-1248, 2684-1247, 2684-1248.
// --to: how far along the route (metres from the start) this build goes; the map's own run-out follows it.
// The frame: Swiss coordinates in metres, x = E - E0 (east), z = N0 - N (south), y = H - Y0 (height above the lake).
// The terrain: a grid of GRID m within REACH m of the route (and its run-out), each point the mean of the 0.5 m samples
// round it (that mean is the only smoothing for now). Heights in cm, stored per row as runs of deltas (one byte each,
// a two-byte escape for a bigger step), base64. No dependencies: the tiles' LZW is decoded here.
// Data © swisstopo (swissALTI3D, open data: free use, source must be given).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), dir = args[0];
if (!dir) { console.error('usage: node tools/zh2_terrain.js <tiles folder> [--to metres]'); process.exit(1); }
const TO = args.includes('--to') ? +args[args.indexOf('--to') + 1] : 1030;
const E0 = 2683500, N0 = 1247500, Y0 = 406, GRID = 2, REACH = 150, RUNOUT = 80;

// ---- the route: Main 2 from the KML, WGS84 -> LV95 (swisstopo's approximate formulas, about 1 m) ----
const kml = fs.readFileSync(path.join(__dirname, 'zurich2', 'main2.kml'), 'utf8');
const ll = kml.split('<coordinates>')[1].split('</coordinates>')[0].trim().split(/\s+/).map(s => s.split(',').map(Number));
const lv95 = ([lon, lat]) => {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l,
    1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p];
};
const full = ll.map(lv95).map(([E, N]) => [E - E0, N0 - N]);
// cut it at TO metres along
const route = [full[0]]; let s = 0;
for (let i = 1; i < full.length; i++) {
  const a = full[i - 1], b = full[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (s + L >= TO) { const t = (TO - s) / L; route.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); s = TO; break; }
  route.push(b); s += L;
}
// the stretch the terrain has to reach: the route and the map's straight run-out past its end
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
const dist = (x, z) => { let m = 1e9; for (let i = 0; i + 1 < reach.length; i++) m = Math.min(m, dseg(x, z, reach[i], reach[i + 1])); return m; };
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const [x, z] of reach) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
x0 = Math.floor((x0 - REACH) / GRID) * GRID; z0 = Math.floor((z0 - REACH) / GRID) * GRID; x1 = Math.ceil((x1 + REACH) / GRID) * GRID; z1 = Math.ceil((z1 + REACH) / GRID) * GRID;
const nx = (x1 - x0) / GRID + 1, nz = (z1 - z0) / GRID + 1;
// height at a grid point (game frame): the mean of the 0.5 m samples within GRID/2 of it
const heightAt = (x, z) => {
  const E = E0 + x, N = N0 - z; let sum = 0, n = 0;
  for (let u = -GRID / 2 + 0.25; u < GRID / 2; u += 0.5) for (let v = -GRID / 2 + 0.25; v < GRID / 2; v += 0.5) { const h = sample(E + u, N + v); if (h === h) { sum += h; n++; } }
  return n ? sum / n : NaN;
};
const rows = [], bytes = []; let count = 0, missing = 0, hmin = 1e9, hmax = -1e9;
const push16 = (v) => { bytes.push(v & 255, (v >> 8) & 255); };
for (let j = 0; j < nz; j++) {
  const z = z0 + j * GRID; let run = null;
  const close = () => { if (run) { rows.push(j, run.i0, run.vals.length); let prev = run.vals[0]; push16(prev); for (let k = 1; k < run.vals.length; k++) { const d = run.vals[k] - prev; if (d >= -127 && d <= 127) bytes.push(d & 255); else { bytes.push(128); push16(d); } prev = run.vals[k]; } run = null; } };
  for (let i = 0; i < nx; i++) {
    const x = x0 + i * GRID, inside = dist(x, z) <= REACH; let h = inside ? heightAt(x, z) : NaN;
    if (inside && h !== h) missing++;
    if (h === h) { const cm = Math.round((h - Y0) * 100); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); if (!run) run = { i0: i, vals: [] }; run.vals.push(cm); count++; } else close();
  }
  close();
}
// the route's heights: the terrain under each point
const routeY = route.map(([x, z]) => Math.round((heightAt(x, z) - Y0) * 100) / 100);
const b64 = (arr) => Buffer.from(arr).toString('base64');
const rowsBuf = Buffer.alloc(rows.length * 2); rows.forEach((v, k) => rowsBuf.writeUInt16LE(v, 2 * k));
const out = `// The Zürich city map's terrain and route (phase 1, up to ${TO} m along the route), generated by tools/zh2_terrain.js from
// swisstopo's swissALTI3D (0.5 m, ${[...tiles.keys()].sort().join(', ')}) and tools/zurich2/main2.kml. Do not edit by hand.
// Frame: x = E - ${E0} (east), z = ${N0} - N (south), y = H - ${Y0} m. Grid: ${GRID} m, ${nx} x ${nz} from (${x0}, ${z0}), points within
// ${REACH} m of the route; heights in cm above ${Y0} m, rows as [row, first column, count], values as byte deltas (128 escapes a
// two-byte one). Data © swisstopo (swissALTI3D).
const ZH2_DEM = { E0: ${E0}, N0: ${N0}, Y0: ${Y0}, cs: ${GRID}, x0: ${x0}, z0: ${z0}, nx: ${nx}, nz: ${nz}, to: ${TO},
  route: ${JSON.stringify(route.map(([x, z], k) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100, routeY[k]]))},
  rows: '${rowsBuf.toString('base64')}',
  data: '${b64(bytes)}' };
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'c9_zurich2_dem.js'), out);
console.log(`route ${TO} m, ${route.length} points; grid ${nx} x ${nz}, ${count} points (${missing} without data), heights ${hmin.toFixed(1)}-${hmax.toFixed(1)} m; file ${(out.length / 1024).toFixed(0)} KB`);

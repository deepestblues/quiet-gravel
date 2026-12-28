// Builds src/c9_zurich2_bld.js (the Zürich city map's buildings, phase 1) from Stadt Zürich's 3D building model
// ("Bauten - Kombinierte Darstellung heute", LoD2, a GeoPackage from the city's geodata shop: www.stadt-zuerich.ch/geodaten):
//   node tools/zh2_buildings.js "<path>/data.gpkg" --range 0-570 --range 860-1040
// Keeps every building (table geoz.kombi_lod1_2_heute_3d, MultiPolygonZ per building, LV95 = EPSG:2056, heights above sea)
// within REACH m of the route within one of the --range stretches (metres along it, the route as src/c9_zurich2_dem.js has
// it; --from and --to give a single one), the first range's buildings first, then the next's (so a range added later leaves
// the buildings before it, their order and so their looks and random numbers, as they were), and
// at least partly where the terrain model reaches. Its faces go into the map's frame as they are (x = E - E0, z = N0 - N,
// y = H - Y0, as the terrain): walls and roofs, turned to face outwards; the ground faces are left out, the largest is
// kept as the footprint (the game's colliders). Since tools/zh2_city.py models every building, faces are written only for
// the ETH main building and those in FACED; of the others the footprint and the highest point. A building within ROAD m of the route line stands in the street the
// route takes (anywhere along it), and is left out (listed when the tool runs). Needs Node 22+ (node:sqlite), no other dependencies.
// Data © Stadt Zürich (Open Government Data).
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const args = process.argv.slice(2), src = args[0];
if (!src) { console.error('usage: node tools/zh2_buildings.js <data.gpkg> [--range from-to ...] [--from m --to m]'); process.exit(1); }
const opt = (k, d) => args.includes(k) ? +args[args.indexOf(k) + 1] : d;
const RANGES = args.map((a, i) => a === '--range' ? args[i + 1].split('-').map(Number) : null).filter(Boolean);
if (!RANGES.length) RANGES.push([opt('--from', 0), opt('--to', 570)]);
const REACH = 80, ROAD = 3; // the camera sees 30-40 m either side of the road
// not buildings for this map: piers, landing stages, bridges (EO12, EO25, EO08) and unnamed parts (EO02)
const SKIP = ['EO12', 'EO25', 'EO08', 'EO02'];
// the ETH main building (its main solid, art BB07): always kept, whatever --from and --to, and written apart (ZH2_BLD.eth),
// because the map dresses it by hand from its faces (zh2Eth in src/c9_zurich2.js)
const ETH = 3169989;
// the ETZ (its terrace by the statue is paved and planted on the model's own faces: zh2Terrace)
const FACED = [3207];

// the terrain and route (to place the buildings and keep them off the street)
const DEM = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'c9_zurich2_dem.js'), 'utf8') + '; return ZH2_DEM;')();
const { E0, N0, Y0 } = DEM, R = DEM.route;
const segs = []; { let s = 0; for (let i = 0; i + 1 < R.length; i++) { const a = R[i], b = R[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, s, L }); s += L; } }
// distance to the route between s0 and s1 metres along it
const distTo = (x, z, s0, s1) => {
  let m = 1e9;
  for (const g of segs) {
    if (g.s + g.L < s0 || g.s > s1) continue;
    const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1]; let t = ((x - g.a[0]) * dx + (z - g.a[1]) * dz) / (g.L * g.L); t = Math.max((s0 - g.s) / g.L, Math.min((s1 - g.s) / g.L, Math.max(0, Math.min(1, t))));
    m = Math.min(m, Math.hypot(x - g.a[0] - dx * t, z - g.a[1] - dz * t));
  }
  return m;
};
// where the terrain model has a height (its rows of runs)
const dem = new Set(); {
  const rows = Buffer.from(DEM.rows, 'base64');
  for (let q = 0; q < rows.length; q += 6) { const j = rows.readUInt16LE(q), i0 = rows.readUInt16LE(q + 2), n = rows.readUInt16LE(q + 4); for (let i = i0; i < i0 + n; i++) dem.add(j * DEM.nx + i); }
}
const onDem = (x, z) => { const i = Math.round((x - DEM.x0) / DEM.cs), j = Math.round((z - DEM.z0) / DEM.cs); return i >= 0 && j >= 0 && i < DEM.nx && j < DEM.nz && dem.has(j * DEM.nx + i); };

// GeoPackage geometry: "GP", version, flags (bit 0 little endian, bits 1-3 the envelope's kind), srs id, envelope, then WKB
function parse(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), env = (buf[3] >> 1) & 7; let o = 8 + [0, 32, 48, 48, 64][env];
  const head = () => { const le = dv.getUint8(o) === 1; o++; const t = dv.getUint32(o, le); o += 4; return [le, t]; };
  const poly = (le) => { const nr = dv.getUint32(o, le); o += 4; const rings = []; for (let r = 0; r < nr; r++) { const n = dv.getUint32(o, le); o += 4; const p = []; for (let k = 0; k < n; k++) { p.push([dv.getFloat64(o, le), dv.getFloat64(o + 8, le), dv.getFloat64(o + 16, le)]); o += 24; } rings.push(p); } return rings; };
  const [le, t] = head(), out = [];
  if (t % 1000 === 6) { const n = dv.getUint32(o, le); o += 4; for (let k = 0; k < n; k++) { const [l2] = head(); out.push(poly(l2)); } } else if (t % 1000 === 3) out.push(poly(le));
  return out;
}
// Newell normal of a ring in (E, N, up)
const newell = (ring) => { let nx = 0, ny = 0, nz = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } return [nx, ny, nz]; };

const db = new DatabaseSync(src, { readOnly: true });
const rows = db.prepare('select id, egid, art, h_boden, geom from "geoz.kombi_lod1_2_heute_3d"').all();
const out = [], dropped = [], taken = new Set(); let faces = 0, verts = 0, eth = null;
for (const [FROM, TO] of RANGES) for (const r of rows) {
  if (taken.has(r.id)) continue;
  if (SKIP.includes(r.art)) continue;
  const isEth = r.egid === ETH && r.art === 'BB07';
  // the faces as rings without their closing point; a quick test on the first point before the full one
  const poly = parse(r.geom).map(f => f.map(ring => ring.slice(0, -1))).filter(f => f[0].length >= 3);
  if (!poly.length) continue;
  const p0 = poly[0][0][0]; if (!isEth && distTo(p0[0] - E0, N0 - p0[1], FROM, TO) > REACH + 200) continue;
  const all = poly.flatMap(f => f.flat()), game = all.map(([E, N]) => [E - E0, N0 - N]);
  if (!isEth) {
    const dmin = Math.min(...game.map(([x, z]) => distTo(x, z, FROM, TO)));
    if (dmin > REACH) continue;
    if (!game.some(([x, z]) => onDem(x, z))) continue; // wholly beyond the terrain
  }
  // outward: the solid's signed volume (fan triangles of each ring) must be positive, else every ring turns round
  let vol = 0; const c = all[0];
  for (const f of poly) for (const ring of f) for (let i = 1; i + 1 < ring.length; i++) {
    const a = ring[0].map((v, k) => v - c[k]), b = ring[i].map((v, k) => v - c[k]), d = ring[i + 1].map((v, k) => v - c[k]);
    vol += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
  }
  if (vol < 0) for (const f of poly) for (const ring of f) ring.reverse();
  // ground faces (pointing down) go; the largest is the footprint
  let foot = null, footA = 0; const keep = [];
  for (const f of poly) {
    const n = newell(f[0]), L = Math.hypot(...n) || 1;
    if (n[2] / L < -0.9) { const A = Math.abs(n[2]) / 2; if (A > footA) { footA = A; foot = f[0]; } continue; }
    keep.push(f);
  }
  if (!keep.length) continue;
  // in the street the route takes: left out
  const footG = (foot || keep.flatMap(f => f[0])).map(([E, N]) => [E - E0, N0 - N]);
  const inside = (x, z) => { let k = false; for (let a = 0, b = footG.length - 1; a < footG.length; b = a++) { const [xa, za] = footG[a], [xb, zb] = footG[b]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) k = !k; } return k; };
  // (against the whole route: one reached from one stretch may stand on the road of another, the Polyterrasse over the cut)
  let road = Math.min(...footG.map(([x, z]) => distTo(x, z, 0, 1e9)));
  for (const g of segs) { for (let t = 0; t <= g.L; t += 1) if (inside(g.a[0] + (g.b[0] - g.a[0]) * t / g.L, g.a[1] + (g.b[1] - g.a[1]) * t / g.L)) road = 0; }
  if (road < ROAD && !isEth) { dropped.push(`${r.id} (${r.art}, ${road.toFixed(1)} m)`); continue; }
  // pack: the building's origin (whole metres, y in dm), its points in dm from it, its faces, its footprint
  const x0 = Math.round(game[0][0]), z0 = Math.round(game[0][1]), y0 = Math.round((r.h_boden - Y0) * 10);
  const idx = new Map(), pts = [];
  const id = ([E, N, H]) => { const q = [Math.round((E - E0 - x0) * 10), Math.round((H - Y0) * 10) - y0, Math.round((N0 - N - z0) * 10)], k = q.join(','); if (!idx.has(k)) { idx.set(k, pts.length); pts.push(q); } return idx.get(k); };
  // the game draws these buildings from tools/zh2_city.py's model: of each only its footprint and its highest point are kept
  // (the colliders), and all faces of those in FACED
  const bare = !isEth && foot && !FACED.includes(r.id), F = bare ? [] : keep.map(f => f.map(ring => ring.map(id)));
  const FP = foot ? foot.map(id) : [];
  if (bare) id(all.reduce((a, b) => b[2] > a[2] ? b : a));
  const buf = [x0, z0, y0, pts.length, ...pts.flat(), F.length];
  for (const f of F) { buf.push(f.length); for (const ring of f) buf.push(ring.length, ...ring); }
  buf.push(FP.length, ...FP);
  if (buf.some(v => v < -32768 || v > 32767)) throw new Error('building ' + r.id + ' does not fit 16 bits');
  taken.add(r.id);
  if (isEth) { eth = buf; continue; }
  out.push(buf); faces += F.length; verts += pts.length;
}
if (!eth) throw new Error('the ETH main building (EGID ' + ETH + ') is not in the GeoPackage');
const b64 = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, k) => b.writeInt16LE(v, 2 * k)); return b.toString('base64'); };
const flat = out.flat(), b16 = { toString: () => b64(flat) };
const span = RANGES.map(([a, b]) => a + '-' + b).join(', ');
const file = `// The Zürich city map's buildings (phase 1, ${span} m along the route, within ${REACH} m of it), generated by
// tools/zh2_buildings.js from Stadt Zürich's 3D building model (Bauten - Kombinierte Darstellung heute, LoD2). Do not edit by hand.
// Frame as ZH2_DEM. Int16 little endian, base64, per building: x0, z0 (m), y0 (dm), the number of points, each point
// (x, y, z in dm from the origin), the number of faces, each face (its rings, each ring its length and point indices;
// the first ring is the outline, the rest holes, all facing outwards; none for most), the footprint (its length and point indices).
// eth: the ETH main building alone (EGID ${ETH}), in the same form, dressed by zh2Eth.
// Data © Stadt Zürich (Open Government Data).
const ZH2_BLD = { ranges: ${JSON.stringify(RANGES)}, n: ${out.length}, data: '${b16.toString('base64')}',
  eth: '${b64(eth)}' };
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'c9_zurich2_bld.js'), file);
console.log(`${out.length} buildings and the ETH main building (${eth[3]} points), ${faces} faces, ${verts} points; ${dropped.length} left out in the street${dropped.length ? ': ' + dropped.join(', ') : ''}; file ${(file.length / 1024).toFixed(0)} KB`);

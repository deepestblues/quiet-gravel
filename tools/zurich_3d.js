// Builds src/c8_zurich_3d.js (the Rämistrasse map's buildings in 3D) from Stadt Zürich's 3D building model
// ("Bauten - Kombinierte Darstellung heute", LoD2, a GeoPackage from the city's geodata shop: www.stadt-zuerich.ch/geodaten).
//   node tools/zurich_3d.js "<path>/data.gpkg"
// Reads table geoz.kombi_lod1_2_heute_3d (MultiPolygonZ per building, Swiss LV95 = EPSG:2056, heights above sea level),
// converts it to the game's frame (metres from Bellevue, 47.3668 N 8.5455 E: x east, z south, as tools/zurich_osm.js) with
// swisstopo's approximate LV95 -> WGS84 formulas, then shifts it by the median offset against the OpenStreetMap footprints
// (c8_zurich_data.js) so both line up. Keeps only the roof faces of the buildings near the route (the walls are rebuilt
// in the game from the roofs' outer edges), heights relative to each building's ground (h_boden). Needs Node 22+
// (node:sqlite). Data © Stadt Zürich (Open Government Data).
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const src = process.argv[2]; if (!src) { console.error('usage: node tools/zurich_3d.js <data.gpkg>'); process.exit(1); }
const ZH_DATA = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'c8_zurich_data.js'), 'utf8') + '; return ZH_DATA;')();
const db = new DatabaseSync(src, { readOnly: true });
const rows = db.prepare('select id, egid, art, h_boden, h_first, geom from "geoz.kombi_lod1_2_heute_3d"').all();

// GeoPackage geometry: "GP", version, flags (bit 0 little endian, bits 1-3 the envelope's kind), srs id, envelope, then WKB
function parse(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), env = (buf[3] >> 1) & 7; let o = 8 + [0, 32, 48, 48, 64][env];
  const head = () => { const le = dv.getUint8(o) === 1; o++; const t = dv.getUint32(o, le); o += 4; return [le, t]; };
  const poly = (le) => { const nr = dv.getUint32(o, le); o += 4; const rings = []; for (let r = 0; r < nr; r++) { const n = dv.getUint32(o, le); o += 4; const p = []; for (let k = 0; k < n; k++) { p.push([dv.getFloat64(o, le), dv.getFloat64(o + 8, le), dv.getFloat64(o + 16, le)]); o += 24; } rings.push(p); } return rings; };
  const [le, t] = head(), out = [];
  if (t % 1000 === 6) { const n = dv.getUint32(o, le); o += 4; for (let k = 0; k < n; k++) { const [l2] = head(); out.push(poly(l2)); } } else if (t % 1000 === 3) out.push(poly(le));
  return out;
}
// LV95 -> WGS84 (swisstopo's approximate formulas, about 1 m) -> the game's frame
const lat0 = 47.3668, lon0 = 8.5455, k = 111320, kc = k * Math.cos(lat0 * Math.PI / 180);
const toGame = (E, N) => {
  const y = (E - 2600000) / 1e6, x = (N - 1200000) / 1e6;
  const lam = (2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y) * 100 / 36;
  const phi = (16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x * x * x) * 100 / 36;
  return [(lam - lon0) * kc, -(phi - lat0) * k];
};
// the route and its 80 m run-out (as in zurich_osm.js)
const ROUTE = ZH_DATA.ROUTE, RL = ROUTE.slice(); { const a = ROUTE[ROUTE.length - 2], b = ROUTE[ROUTE.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); RL.push([b[0] + (b[0] - a[0]) / L * 80, b[1] + (b[1] - a[1]) / L * 80]); }
const dseg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
const dist = (x, z) => { let m = 1e9; for (let i = 0; i + 1 < RL.length; i++) m = Math.min(m, dseg(x, z, RL[i], RL[i + 1])); return m; };
const inP = (x, z, pl) => { let c = false; for (let a = 0, b = pl.length - 1; a < pl.length; b = a++) { const [xa, za] = pl[a], [xb, zb] = pl[b]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
const HALF = 5.5, KEEP = HALF + 2.6, REACH = 100; // the road and its pavement; how far from the route a building still counts
const ARTS = ['BB00', 'BB01', 'BB02', 'BB03', 'BB04', 'BB05', 'BB06', 'BB07', 'EO03', 'EO08', 'EO13'];

// each building: its roof faces (upward normals), in the game's frame
const B = [];
for (const r of rows) {
  if (!ARTS.includes(r.art)) continue; // piers, landing stages
  const faces = parse(r.geom).map(rings => rings.map(ring => { const p = ring.slice(0, -1).map(([E, N, h]) => { const [x, z] = toGame(E, N); return [x, h - r.h_boden, z]; }); return p; }));
  // the normal's up component (Newell, in E/N/up: z south flips the handedness, so take it from the source rings)
  const up = (ring) => { let nx = 0, ny = 0, nz = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } return nz / (Math.hypot(nx, ny, nz) || 1); };
  const src = parse(r.geom), ups = src.map(f => up(f[0].slice(0, -1)));
  // a building whose rings run the other way round: its highest flat-ish face points down
  let top = -1, topY = -1e9; faces.forEach((f, i) => { if (Math.abs(ups[i]) < 0.17) return; const y = f[0].reduce((s, q) => s + q[1], 0) / f[0].length; if (y > topY) { topY = y; top = i; } });
  if (top < 0) continue; const sgn = ups[top] < 0 ? -1 : 1;
  const roofs = faces.filter((f, i) => ups[i] * sgn > 0.17 && f[0].length >= 3);
  if (!roofs.length) continue;
  const pts = roofs.flatMap(f => f[0]);
  const dmin = Math.min(...pts.map(q => dist(q[0], q[2])));
  if (dmin > REACH) continue;
  B.push({ r, roofs, pts, dmin });
}
// line the city up with OpenStreetMap's footprints: the median offset of their box centres
{
  const osm = ZH_DATA.B.map(b => b[5]), dx = [], dz = [];
  for (const b of B) {
    const cx = b.pts.reduce((s, q) => s + q[0], 0) / b.pts.length, cz = b.pts.reduce((s, q) => s + q[2], 0) / b.pts.length, m = osm.filter(p => inP(cx, cz, p)); if (m.length !== 1) continue;
    const bx = (Math.min(...b.pts.map(q => q[0])) + Math.max(...b.pts.map(q => q[0]))) / 2, bz = (Math.min(...b.pts.map(q => q[2])) + Math.max(...b.pts.map(q => q[2]))) / 2, p = m[0];
    dx.push((Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2 - bx); dz.push((Math.min(...p.map(q => q[1])) + Math.max(...p.map(q => q[1]))) / 2 - bz);
  }
  const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1], ox = med(dx), oz = med(dz);
  console.log(`matched ${dx.length} footprints, offset ${ox.toFixed(2)} ${oz.toFixed(2)} m`);
  for (const b of B) for (const f of b.roofs) for (const ring of f) for (const q of ring) { q[0] += ox; q[2] += oz; }
}
// leave out: the ETH main building (built by hand), anything on the road or its pavement
const out = [], HG = ZH_DATA.HG; let onRoad = 0, eth = 0;
for (const b of B) {
  const cx = b.pts.reduce((s, q) => s + q[0], 0) / b.pts.length, cz = b.pts.reduce((s, q) => s + q[2], 0) / b.pts.length;
  if (inP(cx, cz, HG)) { eth++; continue; }
  let cross = false;
  for (const f of b.roofs) for (const ring of f) for (let i = 0; i < ring.length && !cross; i++) { const a = ring[i], c = ring[(i + 1) % ring.length]; for (let s = 0; s <= 6; s++) if (dist(a[0] + (c[0] - a[0]) * s / 6, a[2] + (c[2] - a[2]) * s / 6) < KEEP) { cross = true; break; } }
  if (cross) { onRoad++; continue; }
  // vertices shared at 0.1 m, relative to the building's first point; faces as index rings (a face with holes: [outer, hole, ...])
  const o = b.roofs[0][0][0], ox = Math.round(o[0] * 10) / 10, oz = Math.round(o[2] * 10) / 10, V = [], idx = new Map();
  const vi = (q) => { const key = [Math.round((q[0] - ox) * 10), Math.round(q[1] * 10), Math.round((q[2] - oz) * 10)]; const s = key.join(); if (!idx.has(s)) { idx.set(s, V.length / 3); V.push(...key); } return idx.get(s); };
  const F = [];
  for (const f of b.roofs) {
    const rings = f.map(ring => { const ix = []; for (const q of ring) { const i = vi(q); if (ix[ix.length - 1] !== i) ix.push(i); } if (ix.length > 1 && ix[0] === ix[ix.length - 1]) ix.pop(); return ix; }).filter(r => r.length >= 3);
    if (!rings.length) continue; F.push(rings.length === 1 ? rings[0] : rings);
  }
  if (!F.length) continue;
  out.push([ARTS.indexOf(b.r.art), b.r.egid || b.r.id, ox, oz, V, F]);
}
// the stretch the model covers (its bounding box in the game's frame): outside it the OpenStreetMap footprints stay
const bb = db.prepare('select min(minx) a, min(miny) b, max(maxx) c, max(maxy) d from "rtree_geoz.kombi_lod1_2_heute_3d_geom"').get();
const cover = [[bb.a, bb.b], [bb.c, bb.b], [bb.c, bb.d], [bb.a, bb.d]].map(([E, N]) => toGame(E, N).map(v => Math.round(v)));
const js = `/* The Rämistrasse map's buildings in 3D (generated by tools/zurich_3d.js from Stadt Zürich's 3D building model, LoD2;
   data © Stadt Zürich, Open Government Data). Metres from Bellevue: x east, z south, y up from the building's ground.
   B: [kind (ARTS), id, x0, z0, vertices (dm from x0/z0: x, y, z, ...), roof faces (index rings; with holes [outer, hole..])];
   ARTS: Stadt Zürich's building kinds; COVER: the stretch the model covers (outside it OpenStreetMap's footprints stay). */
const ZH_3D = { ARTS: ${JSON.stringify(ARTS)}, COVER: ${JSON.stringify(cover)}, B: ${JSON.stringify(out)} };
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'c8_zurich_3d.js'), js);
console.log(`buildings ${out.length} (on the road ${onRoad}, the ETH ${eth}), faces ${out.reduce((s, b) => s + b[5].length, 0)}, vertices ${out.reduce((s, b) => s + b[4].length / 3, 0)}, ${js.length} bytes`);

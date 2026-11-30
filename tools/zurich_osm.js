// Builds src/c8_zurich_data.js (the Rämistrasse map's real city) from an OpenStreetMap extract.
//   curl -A "Mozilla/5.0" "https://api.openstreetmap.org/api/0.6/map.json?bbox=8.5375,47.3650,8.5530,47.3802" -o zurich.json
//   node tools/zurich_osm.js zurich.json
// Metres from Bellevue (47.3668 N, 8.5455 E): x east, z south. Data © OpenStreetMap contributors (ODbL).
const fs = require('fs'), path = require('path');
const d = JSON.parse(fs.readFileSync(process.argv[2] || 'zurich.json', 'utf8'));
const lat0 = 47.3668, lon0 = 8.5455, k = 111320, kc = k * Math.cos(lat0 * Math.PI / 180);
const N = new Map(); for (const e of d.elements) if (e.type === 'node') N.set(e.id, e);
const W = new Map(); for (const e of d.elements) if (e.type === 'way') W.set(e.id, e);
const P = (n) => [(n.lon - lon0) * kc, -(n.lat - lat0) * k];
const pts = (w) => w.nodes.map(id => N.get(id)).filter(Boolean).map(P);
const r1 = (v) => Math.round(v), rp = (p) => [r1(p[0]), r1(p[1])];

// the route: real centrelines where they exist (Leonhardstrasse, Rämistrasse, Quaibrücke), [x, z, height above Bellevue]
// from Central up the line of the Polybahn straight at the ETH's dome, a hard right in front of it, down Leonhardstrasse
const ROUTE = [[-130, -1112, 0], [-90, -1110, 1.5], [-40, -1104, 9], [10, -1100, 19], [45, -1099, 27], [66, -1098, 31.5], [82, -1086, 34], [90, -1062, 35],
  [96, -1036, 35.5], [103, -1010, 36], [120, -965, 36.5], [140, -925, 37], [157, -893, 37], [174, -849, 37], [205, -866, 37], [245, -874, 37], [285, -868, 36.5], [315, -853, 36], [331, -800, 35],
  [343, -757, 34], [353, -716, 33], [370, -650, 31], [386, -583, 29], [368, -546, 27.5], [339, -502, 26], [325, -479, 25], [301, -443, 23.5], [282, -414, 22],
  [264, -406, 21], [249, -374, 20], [216, -315, 17], [187, -270, 15], [147, -208, 12], [127, -184, 10.5], [98, -163, 9], [57, -135, 6.5], [44, -126, 5.5],
  [-7, -91, 3], [-30, -74, 2], [-42, -66, 1.6], [-75, -51, 1], [-91, -43, 0.8], [-119, -30, 0.8], [-237, 0, 0.8], [-258, 4, 0.8], [-275, 9, 0.8]];
const dseg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
// the route plus its 70 m run-out straight on past the finish
const RL = ROUTE.slice(); { const a = ROUTE[ROUTE.length - 2], b = ROUTE[ROUTE.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); RL.push([b[0] + (b[0] - a[0]) / L * 80, b[1] + (b[1] - a[1]) / L * 80]); }
const dist = (x, z) => { let m = 1e9; for (let i = 0; i + 1 < RL.length; i++) m = Math.min(m, dseg(x, z, RL[i], RL[i + 1])); return m; };
const dp = (p, eps) => { if (p.length < 3) return p; let dm = 0, ix = 0; const a = p[0], b = p[p.length - 1]; for (let i = 1; i < p.length - 1; i++) { const q = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dd = Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (dd > dm) { dm = dd; ix = i; } } if (dm > eps) return dp(p.slice(0, ix + 1), eps).slice(0, -1).concat(dp(p.slice(ix), eps)); return [a, b]; };
const ring = (p, eps) => { p = p.slice(); if (p.length > 2 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); if (p.length < 5) return p; const h = p.length >> 1; return dp(p.slice(0, h + 1), eps).slice(0, -1).concat(dp(p.slice(h).concat([p[0]]), eps).slice(0, -1)); };
const HALF = 5.5, KEEP = HALF + 2.6, REACH = 125;

const out = { B: [], L: [], T: [], K: [] };
for (const w of W.values()) {
  const t = w.tags || {}; if (!t.building) continue;
  const p = pts(w); if (p.length < 3) continue;
  if (/Hauptgebäude/.test(t.name || '')) { out.HG = ring(p, 0.6).map(rp); continue; }
  if (/ETH MM/.test(t.name || '')) { out.MM = ring(p, 0.6).map(rp); continue; }
  if (Math.min(...p.map(q => dist(q[0], q[1]))) > REACH) continue;
  let cross = false; // any of its edges within the road and its pavement: it would stand on the road
  for (let i = 0; i + 1 < p.length && !cross; i++) for (let s = 0; s <= 8; s++) { const x = p[i][0] + (p[i + 1][0] - p[i][0]) * s / 8, z = p[i][1] + (p[i + 1][1] - p[i][1]) * s / 8; if (dist(x, z) < KEEP) { cross = true; break; } }
  if (cross) continue;
  const q = ring(p, 0.35).map(rp); if (q.length < 3) continue;
  out.B.push([+(t['building:levels'] || 0), +(String(t.height || '0').replace(/[^0-9.]/g, '')) || 0, (t['roof:shape'] || '').slice(0, 6), (t.building || 'yes').slice(0, 10), (t.name || '').slice(0, 30), q]);
}
for (const w of W.values()) {
  const t = w.tags || {}, p = pts(w); if (p.length < 2) continue;
  const near = p.some(q => dist(q[0], q[1]) < 110); if (!near) continue;
  if (t.railway === 'tram') { const q = dp(p, 0.6).filter(q => dist(q[0], q[1]) < 70).map(rp); if (q.length > 1) out.T.push(q); continue; }
  if (t.highway && !/steps|corridor|elevator|proposed|construction|platform|footway|path|cycleway|track/.test(t.highway)) {
    const wd = /primary|secondary|tertiary/.test(t.highway) ? 9 : 6; let run = [];
    for (const q of dp(p, 0.6)) { if (dist(q[0], q[1]) < 110) run.push(rp(q)); else { if (run.length > 1) out.L.push([wd, run]); run = []; } }
    if (run.length > 1) out.L.push([wd, run]); continue;
  }
  if ((t.leisure && /park|garden|playground/.test(t.leisure)) || (t.landuse && /grass|recreation_ground|cemetery/.test(t.landuse))) out.K.push(ring(p, 0.8).map(rp));
}
// the shores of the Limmat and the lake by the Quaibrücke: every water multipolygon's member ways near it
out.S = [];
for (const r of d.elements) {
  if (r.type !== 'relation' || !r.tags || !(r.tags.natural === 'water' || r.tags.waterway === 'riverbank' || r.tags.water)) continue;
  for (const m of r.members) { const w = m.type === 'way' && W.get(m.ref); if (!w) continue; const p = pts(w).filter(q => Math.hypot(q[0] + 170, q[1] + 20) < 330); if (p.length > 1) out.S.push([r.tags.name || '', dp(p, 0.8).map(rp)]); }
}
out.ROUTE = ROUTE;
const js = `/* The Rämistrasse map's city (generated by tools/zurich_osm.js from OpenStreetMap; data © OpenStreetMap contributors, ODbL).
   Metres from Bellevue: x east, z south. B buildings [levels, height, roof shape, kind, name, footprint]; L streets [width,
   line]; T tram tracks; K parks; S shores [name, line]; HG the ETH main building; MM the Polyterrasse; ROUTE [x, z, y]. */
const ZH_DATA = ${JSON.stringify(out)};
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'c8_zurich_data.js'), js);
console.log(`buildings ${out.B.length}, streets ${out.L.length}, tram ${out.T.length}, parks ${out.K.length}, shores ${out.S.length}, ${js.length} bytes`);

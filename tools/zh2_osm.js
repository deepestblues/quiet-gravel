// Builds src/c9_zurich2_osm.js (the Zürich city map's streets, buildings and street furniture, phase 1) from an
// OpenStreetMap extract, in the map's own frame (the one src/c9_zurich2_dem.js uses):
//   curl -A "Mozilla/5.0" "https://api.openstreetmap.org/api/0.6/map.json?bbox=8.5395,47.3715,8.5575,47.3810" -o route.json
//   node tools/zh2_osm.js route.json [west.json ...]
// The bbox is the route from the GLC to Central with the terrain's 150 m either side of it; the route
// and how far along it this build goes come from src/c9_zurich2_dem.js (run tools/zh2_terrain.js first).
// More extracts may follow the first (data/zurich/osm-west.json.gz: the last passage, Bahnhofquai to the Hauptbahnhof):
// an element already in an earlier file keeps that file's version, so adding an area never changes the map elsewhere.
// WGS84 -> LV95 with swisstopo's approximate formulas (about 1 m, as for the route), then x = E - E0, z = N0 - N.
// What it keeps, within REACH m of the route: car streets, service roads, pedestrian streets, footways and pavements,
// cycleways, paths and steps (their widths from width, else lanes, else the kind of road; their surface where given); squares, car parks and their
// bays, lawns, parks, gardens, flower beds, pitches, building sites, tram platforms; tram tracks; kerbs; marked
// crossings; walls, retaining walls, hedges and fences; building footprints (multipolygons with their courtyards) with a
// height from height, else building:levels; single trees and tree rows; street lamps, benches, bins, bicycle stands,
// bollards, drinking fountains, post boxes, ticket machines, shelters and sculptures (no tower cranes: their jibs would
// cross the follow camera's view). Tunnels, anything below ground and indoor ways
// are left out. A building, wall or tree that stands on the route's own road (within CLEAR or CLEAR_PT m of its centreline) is
// dropped and listed, so the route can always be driven (the route's old loop over the Lindenhof, DEM.loop, counts as route). Coordinates in decimetres. Data © OpenStreetMap contributors
// (ODbL).
const fs = require('fs'), path = require('path');
const srcs = process.argv.slice(2);
if (!srcs.length) { console.error('usage: node tools/zh2_osm.js <osm extract .json> [more extracts .json ...]'); process.exit(1); }
const d = { elements: [] }; { const seen = new Set();
  for (const f of srcs) for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).elements) { const k = e.type + e.id; if (!seen.has(k)) { seen.add(k); d.elements.push(e); } } }
const DEM = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'c9_zurich2_dem.js'), 'utf8') + '\nreturn ZH2_DEM;')();
const E0 = DEM.E0, N0 = DEM.N0, REACH = 135, RUNOUT = 80;
// clearance from the route's centreline (m): a building closer is dropped; furniture and trees closer are dropped too
const CLEAR = 3, CLEAR_PT = 4;

const lv95 = (lat, lon) => {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l - E0,
    N0 - (1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p)];
};
const N = new Map(), W = new Map();
for (const e of d.elements) { if (e.type === 'node') N.set(e.id, Object.assign(e, { p: lv95(e.lat, e.lon) })); else if (e.type === 'way') W.set(e.id, e); }
const pts = (w) => w.nodes.map(id => N.get(id)).filter(Boolean).map(n => n.p);

// the route and its run-out straight on past the end (the map's ground reaches that far)
const R0 = DEM.route.map(q => [q[0], q[1]]);
{ const a = R0[R0.length - 2], b = R0[R0.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); R0.push([b[0] + (b[0] - a[0]) / L * RUNOUT, b[1] + (b[1] - a[1]) / L * RUNOUT]); }
const ROUTE = DEM.route.map(q => [q[0], q[1]]);
// the route's old loop over the Lindenhof (DEM.loop, until 2026-12-12; still built as scenery): it counts as the route here,
// for the reach and the clearance, so the city along it stays as it was and its streets stay clear to drive
const LOOP = DEM.loop ? DEM.loop.route.map(q => [q[0], q[1]]) : [];
const dseg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); };
const distTo = (line) => (x, z) => { let m = 1e9; for (let i = 0; i + 1 < line.length; i++) m = Math.min(m, dseg(x, z, line[i], line[i + 1])); return m; };
const both = (f, g) => (x, z) => Math.min(f(x, z), g(x, z));
const reach = both(distTo(R0), distTo(LOOP)), onRoute = both(distTo(ROUTE), distTo(LOOP));
const inPoly = (x, z, pl) => { let c = false; for (let k = 0, m = pl.length - 1; k < pl.length; m = k++) { const [xa, za] = pl[k], [xb, zb] = pl[m]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
// how close a polygon comes to the route's centreline (0 if the route runs through it)
const polyToRoute = (pl) => {
  let m = 1e9;
  for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; for (let s = 0; s <= 10; s++) m = Math.min(m, onRoute(a[0] + (b[0] - a[0]) * s / 10, a[1] + (b[1] - a[1]) * s / 10)); }
  for (const R of [ROUTE, LOOP]) for (let i = 0; i + 1 < R.length; i++) for (let s = 0; s <= 10; s++) { const x = R[i][0] + (R[i + 1][0] - R[i][0]) * s / 10, z = R[i][1] + (R[i + 1][1] - R[i][1]) * s / 10; if (inPoly(x, z, pl)) return 0; }
  return m;
};
const dp = (p, eps) => { if (p.length < 3) return p; let dm = 0, ix = 0; const a = p[0], b = p[p.length - 1]; for (let i = 1; i < p.length - 1; i++) { const q = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dd = Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (dd > dm) { dm = dd; ix = i; } } if (dm > eps) return dp(p.slice(0, ix + 1), eps).slice(0, -1).concat(dp(p.slice(ix), eps)); return [a, b]; };
const closed = (w) => w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const ring = (p, eps) => { p = p.slice(); if (p.length > 2 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); if (p.length < 5) return p; const h = p.length >> 1; return dp(p.slice(0, h + 1), eps).slice(0, -1).concat(dp(p.slice(h).concat([p[0]]), eps).slice(0, -1)); };
const dm = (v) => Math.round(v * 10), flat = (p) => p.flatMap(q => [dm(q[0]), dm(q[1])]);
const near = (p, r = REACH) => p.some(q => reach(q[0], q[1]) < r);
// a line's runs within reach (a long street leaves the strip and may come back)
const runs = (p, eps, r = REACH) => { const out = []; let run = []; for (const q of dp(p, eps)) { if (reach(q[0], q[1]) < r) run.push(q); else { if (run.length) { run.push(q); if (run.length > 1) out.push(run); } run = []; } } if (run.length > 1) out.push(run); return out; };
// ways on a bridge the terrain model doesn't carry, which the map builds itself: laid on the ground they crossed the street below
// (the Lindenhofstrasse bridge over Uraniastrasse, its pavements and the landing of the Amtshaus III stairs: zh2Lindenhof)
const DECKS = new Set([24978194, 623562573, 1363113533, 31976476]);
const below = (t) => +(t.layer || 0) < 0 || /underground|indoor/.test(t.location || '') || t.tunnel && t.tunnel !== 'no' || t.indoor === 'yes' || t.level && +t.level < 0;
const num = (s) => { const v = parseFloat(String(s || '').replace(',', '.')); return isFinite(v) ? v : 0; };
// a way's surface as one letter after its kind ('f:a'): a asphalt, c concrete, p paving stones or setts, g gravel; none if not given
const surf = (t) => { const v = t.surface || ''; const k = /asphalt/.test(v) ? 'a' : /concrete/.test(v) ? 'c' : /paving|sett|stone|cobble|brick/.test(v) ? 'p' : /gravel|compacted|ground|dirt|sand/.test(v) ? 'g' : ''; return k ? ':' + k : ''; };

// multipolygons: their member ways joined into rings (outer and inner)
const rings = (rel, role) => {
  const segs = rel.members.filter(m => m.type === 'way' && (m.role || 'outer') === role && W.get(m.ref)).map(m => W.get(m.ref).nodes.slice()), out = [];
  while (segs.length) {
    let cur = segs.shift();
    for (let guard = 0; guard < 500 && cur[0] !== cur[cur.length - 1]; guard++) {
      const k = segs.findIndex(s => s[0] === cur[cur.length - 1] || s[s.length - 1] === cur[cur.length - 1]); if (k < 0) break;
      const s = segs.splice(k, 1)[0]; cur = cur.concat((s[0] === cur[cur.length - 1] ? s : s.reverse()).slice(1));
    }
    if (cur.length > 3 && cur[0] === cur[cur.length - 1]) out.push(cur.map(id => N.get(id)).filter(Boolean).map(n => n.p));
  }
  return out;
};
const polys = []; // [tags, outer, inners, id]
for (const w of W.values()) if (closed(w)) polys.push([w.tags || {}, pts(w), [], 'w' + w.id]);
for (const r of d.elements) if (r.type === 'relation' && r.tags && r.tags.type === 'multipolygon') for (const o of rings(r, 'outer')) polys.push([r.tags, o, rings(r, 'inner').filter(h => inPoly(h[0][0], h[0][1], o)), 'r' + r.id]);

const out = { roads: [], areas: [], bld: [], roofs: [], tram: [], kerb: [], walls: [], cross: [], trees: [], pts: [] }, dropped = [];

// ---- streets and paths: [kind, width in dm, points] ----
// kind: r car street, s service road, a parking aisle, p pedestrian street, f footway / pavement, c cycleway, g path (gravel), t steps
const WIDTH = { motorway: 10, trunk: 10, primary: 9.5, secondary: 8, tertiary: 7, unclassified: 5.5, residential: 6, living_street: 5, service: 4, pedestrian: 5, footway: 2, cycleway: 2, path: 1.6, steps: 2, track: 3, busway: 6.5 };
for (const w of W.values()) {
  const t = w.tags || {}; if (!t.highway || below(t) || DECKS.has(w.id) || t.area === 'yes' || closed(w) && /pedestrian|footway/.test(t.highway) && t.area !== 'no') continue;
  const hw = t.highway; if (/proposed|construction|corridor|elevator|platform|bus_stop|raceway|bridleway/.test(hw) || !(hw in WIDTH) && !/_link$/.test(hw)) continue;
  const kind = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|busway)/.test(hw) ? 'r' : hw === 'service' ? (t.service === 'parking_aisle' ? 'a' : 's') : hw === 'pedestrian' ? 'p' : hw === 'cycleway' ? 'c' : hw === 'steps' ? 't' : hw === 'path' || hw === 'track' ? 'g' : 'f';
  let wd = num(t.width) || num(t['est_width']);
  if (!wd && kind === 'r' && t.lanes) wd = Math.max(5, +t.lanes * 3.2 + (/primary|secondary/.test(hw) ? 0.6 : 0));
  if (!wd) wd = WIDTH[hw.replace('_link', '')] || 5;
  if (kind === 'a') wd = Math.max(wd, 5); if (kind === 'f' && t.footway === 'sidewalk') wd = Math.max(wd, 2.2);
  wd = Math.min(wd, kind === 'r' ? 16 : 9);
  for (const run of runs(pts(w), 0.25)) out.roads.push([kind + surf(t), dm(wd), flat(run)]);
  // a marked crossing (footway=crossing): yellow stripes across the road (Swiss crossings are yellow)
  if (t.footway === 'crossing' || hw === 'footway' && t.crossing) {
    const mk = t['crossing:markings'] || t.crossing_ref || t.crossing || '';
    if (/zebra|yes|marked|uncontrolled|traffic_signals|dashes/.test(mk) && t['crossing:markings'] !== 'no') { const p = pts(w); if (p.length >= 2 && near(p)) out.cross.push(flat([p[0], p[p.length - 1]])); }
  }
}
// areas: [kind, outer, inner...]. kind: grass, park, flowers, plaza, parking, bay (one parking space), pitch, site (building site), platform
for (const [t, o, inn, id] of polys) {
  if (below(t) || !near(o)) continue;
  let kind = null;
  if (t.amenity === 'parking' && !/underground|multi-storey|rooftop/.test(t.parking || '')) kind = 'parking';
  else if (t.amenity === 'parking_space') kind = 'bay';
  else if (t.highway === 'pedestrian' || t.highway === 'footway' || t['area:highway'] || t.place === 'square' || t.amenity === 'marketplace') kind = 'plaza';
  else if (t.railway === 'platform' || t.public_transport === 'platform') kind = 'platform';
  else if (t.landuse === 'construction' || t.construction) kind = 'site';
  else if (t.leisure === 'pitch' || t.leisure === 'playground') kind = 'pitch';
  else if (t.landuse === 'flowerbed' || t.natural === 'shrubbery' || t.landuse === 'plant_nursery') kind = 'flowers';
  else if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'recreation_ground' || t.landuse === 'village_green' || t.landuse === 'cemetery') kind = 'park';
  else if (t.landuse === 'grass' || t.landuse === 'meadow' || t.natural === 'grassland' || t.natural === 'scrub') kind = 'grass';
  if (!kind) continue;
  const q = ring(o, kind === 'bay' ? 0.05 : 0.3); if (q.length < 3) continue;
  out.areas.push([kind + (kind === 'plaza' || kind === 'parking' ? surf(t) : ''), flat(q), ...inn.map(h => flat(ring(h, 0.3)))]);
}
// platforms mapped as lines: a strip of their width (else 2.5 m)
for (const w of W.values()) { const t = w.tags || {}; if (closed(w) || !(t.railway === 'platform' || t.public_transport === 'platform' && t.highway === 'platform') || below(t)) continue; for (const run of runs(pts(w), 0.2)) out.roads.push(['P', dm(num(t.width) || 2.5), flat(run)]); }

// ---- buildings: [height dm, kind, roof shape, outer, inner...]; building=roof (canopies): roofs [height dm, outer] ----
const LEV = 3.3;
for (const [t, o, inn, id] of polys) {
  if (!t.building || t.building === 'no' || t.building === 'construction' || below(t) || !near(o, REACH + 15)) continue; // under construction: still a pit (the site's area)
  const q = ring(o, 0.15); if (q.length < 3) continue;
  const gap = polyToRoute(q), name = t.name || t['addr:housename'] || (t['addr:street'] && t['addr:housenumber'] ? t['addr:street'] + ' ' + t['addr:housenumber'] : '') || (t.start_date ? 'built ' + t.start_date : '');
  if (gap < CLEAR) { dropped.push(`building ${id} ${t.building} ${name} (${gap.toFixed(1)} m from the route)`); continue; }
  if (t.building === 'roof' || t.building === 'carport') { out.roofs.push([dm(num(t.height) || num(t.min_height) + 1 || 3.4), flat(q)]); continue; }
  let h = num(t.height) || num(t['building:height']);
  const lv = num(t['building:levels']), rl = num(t['roof:levels']);
  if (!h) h = lv ? lv * LEV + 0.9 + rl * 2.4 : /garage|shed|hut|kiosk|toilets|service|transformer_tower/.test(t.building) ? 3.2 : /house|detached|residential|apartments/.test(t.building) ? 3 * LEV + 1 : 4 * LEV + 1;
  const roof = (t['roof:shape'] || (/house|detached|residential|apartments|church/.test(t.building) && !lv ? 'hipped' : 'flat')).slice(0, 8);
  const kind = /university|college|school|hospital|office|public|commercial|civic|government|construction/.test(t.building) ? 'inst' : /apartments|residential|house|detached|terrace|semidetached/.test(t.building) ? 'home' : /garage|shed|hut|kiosk|service|transportation|industrial|toilets|transformer_tower|parking/.test(t.building) ? 'shed' : /church|chapel/.test(t.building) ? 'church' : 'yes';
  out.bld.push([dm(Math.min(h, 70)), kind, roof, flat(q), ...inn.map(r => flat(ring(r, 0.15))), name.slice(0, 32)]);
}

// ---- lines: tram tracks, kerbs, walls ----
for (const w of W.values()) {
  const t = w.tags || {}; if (below(t)) continue;
  if (t.railway === 'tram') { for (const run of runs(pts(w), 0.08)) out.tram.push(flat(run)); continue; }
  if (t.barrier === 'kerb') { for (const run of runs(pts(w), 0.1)) out.kerb.push(flat(run)); continue; }
  if (/^(wall|retaining_wall|city_wall|hedge|fence|guard_rail|handrail)$/.test(t.barrier || '')) {
    const kind = t.barrier === 'city_wall' ? 'wall' : t.barrier === 'handrail' ? 'fence' : t.barrier;
    for (const run of runs(pts(w), 0.15)) out.walls.push([kind, dm(num(t.height)), flat(run)]);
  }
  if (t.natural === 'tree_row') for (const run of runs(pts(w), 0.3)) { // a tree every 8 m along it
    for (let i = 0; i + 1 < run.length; i++) { const a = run[i], b = run[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = i ? 8 : 0; s <= L; s += 8) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; if (onRoute(x, z) > CLEAR_PT && reach(x, z) < REACH) out.trees.push(dm(x), dm(z), 0); } }
  }
}
// ---- points: trees [x, z, height dm, ...] (0: not given) and furniture [kind, x, z, yaw (deg) or -1] ----
for (const n of N.values()) {
  const t = n.tags; if (!t || below(t)) continue;
  const [x, z] = n.p; if (reach(x, z) > REACH) continue;
  if (t.natural === 'tree') { if (onRoute(x, z) < CLEAR_PT) { dropped.push(`tree ${n.id} (${onRoute(x, z).toFixed(1)} m from the route)`); continue; } out.trees.push(dm(x), dm(z), dm(num(t.height))); continue; }
  const kind = t.highway === 'street_lamp' ? 'lamp' : t.amenity === 'bench' ? 'bench' : t.amenity === 'waste_basket' ? 'bin' : t.amenity === 'bicycle_parking' ? 'bikes'
    : t.barrier === 'bollard' ? 'bollard' : t.amenity === 'drinking_water' || t.amenity === 'fountain' ? 'fountain' : t.amenity === 'post_box' ? 'post' : t.amenity === 'shelter' ? 'shelter'
    : t.highway === 'traffic_signals' ? 'signal' : t.man_made === 'street_cabinet' ? 'cabinet' : t.amenity === 'vending_machine' && /public_transport|parking_tickets/.test(t.vending || '') ? 'ticket'
    : t.tourism === 'artwork' && /sculpture|statue/.test(t.artwork_type || '') ? 'art' : null;
  if (!kind) continue;
  if (onRoute(x, z) < CLEAR_PT && kind !== 'signal') { dropped.push(`${kind} ${n.id} (${onRoute(x, z).toFixed(1)} m from the route)`); continue; }
  const dir = t.direction != null && isFinite(+t.direction) ? Math.round(+t.direction) : -1;
  out.pts.push(kind === 'art' ? [kind, dm(x), dm(z), dir, dm(num(t.height) || 4)] : [kind, dm(x), dm(z), dir]);
}
// shelters mapped as areas (not buildings): their outline's middle
for (const [t, o, , id] of polys) if (t.amenity === 'shelter' && !t.building && near(o)) { const x = o.reduce((s, q) => s + q[0], 0) / o.length, z = o.reduce((s, q) => s + q[1], 0) / o.length; out.pts.push(['shelter', dm(x), dm(z), -1]); }

// ---- check: how far the route runs from the nearest car street's centreline ----
const cars = out.roads.filter(r => r[0][0] === 'r').map(r => { const p = []; for (let k = 0; k < r[2].length; k += 2) p.push([r[2][k] / 10, r[2][k + 1] / 10]); return p; });
let off = []; for (let s = 0, i = 0; i + 1 < ROUTE.length; i++) { const a = ROUTE[i], b = ROUTE[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let u = 0; u < L; u += 10) { const x = a[0] + (b[0] - a[0]) * u / L, z = a[1] + (b[1] - a[1]) * u / L; off.push([Math.round(s + u), Math.min(...cars.map(c => distTo(c)(x, z)))]); } s += L; }

const js = `// The Zürich city map's streets, buildings and street furniture (phase 1, up to ${DEM.to} m along the route), generated by
// tools/zh2_osm.js from an OpenStreetMap extract. Do not edit by hand. Frame as src/c9_zurich2_dem.js: x = E - ${E0} (east),
// z = ${N0} - N (south); every coordinate in decimetres. roads: [kind, width, points] (r street, s service, a parking aisle,
// p pedestrian, f footway or pavement, c cycleway, g path, t steps, P platform; ':a' asphalt, ':c' concrete, ':p' paving, ':g'
// gravel after it where OSM gives a surface); areas: [kind(:surface), outer, inner...]; bld: [height, kind, roof shape, outer,
// inner..., name (else its address, else 'built' and its year)]; roofs (canopies): [height, outline]; tram, kerb: centrelines; walls:
// [kind, height (0: not given), points]; cross: marked crossings [x0, z0, x1, z1]; trees: [x, z, height (0: not given)];
// pts: [kind, x, z, direction in degrees or -1 (, height for a sculpture)]. Data © OpenStreetMap contributors (ODbL).
const ZH2_OSM = ${JSON.stringify(out).replace(/\],\[/g, '],\n[').replace(/"([a-z]+)":/g, '\n$1:')};
`;
const file = path.join(__dirname, '..', 'src', 'c9_zurich2_osm.js');
fs.writeFileSync(file, js);
console.log(`wrote ${file}: ${(js.length / 1024).toFixed(0)} KB`);
console.log(Object.entries(out).map(([k, v]) => `${k} ${k === 'trees' ? v.length / 3 : v.length}`).join(', '));
console.log('areas:', Object.entries(out.areas.reduce((m, a) => (m[a[0]] = (m[a[0]] || 0) + 1, m), {})).map(e => e.join(' ')).join(', '));
console.log('roads:', Object.entries(out.roads.reduce((m, a) => (m[a[0]] = (m[a[0]] || 0) + 1, m), {})).map(e => e.join(' ')).join(', '));
console.log('pts:', Object.entries(out.pts.reduce((m, a) => (m[a[0]] = (m[a[0]] || 0) + 1, m), {})).map(e => e.join(' ')).join(', '));
console.log('route off the nearest street centreline (m along: m off), worst ten:', off.sort((a, b) => b[1] - a[1]).slice(0, 10).map(([s, v]) => `${s}: ${v.toFixed(1)}`).join(', '));
console.log('dropped (on the route):'); for (const s of dropped) console.log('  ' + s);

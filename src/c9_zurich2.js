/* ============================================================
   The Zürich city map, phase 1: the layout (docs/zurich-city-map.md). Only in the Lab tab (LAB_STAGES, gl_lab), never
   in the campaign, online races or the leaderboards, while it is being built.
   Step 1, the terrain: the ground is swisstopo's terrain model (ZH2_DEM in c9_zurich2_dem.js, made by
   tools/zh2_terrain.js), a 2 m grid within 150 m of the route; buildWorld (c_world) takes it for the ground everywhere
   (gen.dem) instead of shaping land round a road, and draws no road ribbon. The route (Google Earth's "Main 2",
   tools/zurich2/main2.kml, nudged onto the streets' middles) is an orange line on the ground. From the GLC past the ETH
   main building, down through the Polyterrasse, down the Seilergraben under the Polybahn, Mühlegasse and Zähringerstrasse,
   round Central, across the Bahnhofbrücke, first left along Bahnhofquai at street level and first right to finish on
   Beatenplatz. The original trace beyond the bridge still places the scenery.
   Until 2026-12-12 the route went from Werdmühlestrasse over the Lindenhof instead: through the Amtshaus's passage, over the
   Lindenhofstrasse bridge, round by Oetenbachgasse and back under the bridge along Uraniastrasse (3,672 m). That loop
   (ZH2.loop, ZH2_DEM.loop) is scenery now, built as it was: the bridge (zh2Lindenhof, ZH2LB), the parapets over the Urania
   car park (ZH2PW), its streets clear to drive.
   Where the model is wrong for a car: under the Polyterrasse the model is filled up to the terrace, so the tool cuts the
   road back down into it (ZH2_DEM.cuts), and zh2Link roofs it over as the ETH Link's hall (ZH2K: the Polyterrasse's slab,
   which fades over the car, bus bays either side of the road; the cut's walls before it dressed), and a
   retaining wall is a steep slope between two grid points (a step of WALL.rise or more becomes a solid wall, solid only
   below its top, so a car on the upper level drives off it; its face is painted stone). In the walled streets (LANES:
   the cut, Künstlergasse) those slopes took a cell off either side of the street, so their floors are laid out to the
   real width (ZH2) and their walls run smooth along the line (zh2Lanes); the grid's steps keep off the street (zh2OnRoad).
   Step 4, the buildings: Stadt Zürich's 3D model modelled in Blender along the whole route, with 3D facades, roof edges and
   what stands on the roofs, the roofs in their measured colours (tools/zh2_city.py, ZH2_CITY in c9_zurich2_city.js, drawn by
   zh2CityModel in a material of its own, zh2BldMat); each footprint's edges are solid (from the start to the turn onto
   Rämistrasse and round the ML from ZH2_BLD in c9_zurich2_bld.js, tools/zh2_buildings.js, zh2Buildings).
   Streets, pavements, squares, trees, street furniture and the buildings the 3D model doesn't reach yet: OpenStreetMap
   (ZH2_OSM in c9_zurich2_osm.js, made by tools/zh2_osm.js), laid on the terrain by zh2City below; its paved ground drives
   as tarmac (st.sideRoadAt). Where the 3D model has a building, OSM's is left out (ZH2.bldFoot).
   The ETH main building is modelled in Blender (tools/zh2_eth.py, ZH2_ETH in c9_zurich2_eth.js, drawn by zh2EthModel):
   swisstopo's LoD2 shell with 3D facades on it. Without that file, the 3D model's (ZH2_BLD.eth), dressed face by face
   (zh2Eth, ZH2E: sandstone walls over a rusticated base, slate mansards with dormers, flat tops, glazed courtyards, the
   drum, dome and lantern).
   Frame: x = E - ZH2_DEM.E0 (east), z = ZH2_DEM.N0 - N (south), y = H - ZH2_DEM.Y0 (metres above the lake).
   ============================================================ */
// the ETH Link under the Polyterrasse (zh2Link): the cut runs into a hall from s0 to s1 (the route's metres, where it is straight),
// its floor the street's own (Leonhardstrasse's), walls hw m either side of the line; the ground is lowered to the floor within
// low m of the line from cut m inside each end (portal blocks port m deep hide its edges, the opening open m either side). Inside
// the road (road m either side) splits round two bus bays (out to bay m, tapering in over taper m at each end, bay0..bay1 at
// full width) with raised platforms behind them (platH high) out to the walls; the terrace's slab over all of it (top: the
// plaza's own height, thick m) fades while you drive through (layersStep). west and east: the hall's outer edges (the east one
// stops at the ETH main building, its OSM ring 11.9 m from the line)
const ZH2K = { s0: 1060, s1: 1118, hw: 11, low: 13.7, cut: 2.9, port: 6, open: 5.2, road: 3.5, bay: 7, bay0: 1072, bay1: 1106, platH: 0.25, top: 44.665, thick: 0.6, west: 15.5, east: -11.8, probe: [180, -360],
  tv: { s: 1114, l: 2, down: 0.9, from: 1035, to: 1127 } }; // tv: the replay's trackside camera in the hall (zh2Link): s along, l to the side, down m under the slab's underside, filming the car from..to
// the Lindenhofstrasse bridge over Uraniastrasse (zh2Lindenhof; OpenStreetMap's 24978194 and its pavements, which tools/zh2_osm.js
// leaves out): on the route's old loop (ZH2.loop), which crossed it northbound from s0 to s1 m along it (the old route's metres)
// and came back under it along Uraniastrasse. The terrain model is bare earth, so its deck isn't in it (the model has Uraniastrasse there, 7.7 m below): the
// deck's top from swissSURFACE3D, y0 at s0 rising by rise a metre to top; road: the carriageway's half-width, its pavements kerb m
// higher out to half, then the parapet (a concrete upstand, railing m of steel railing on it); thick: the slab. The open span
// between its abutments runs from a to b; under it the ground is the street's (ABUT in ZH2)
const ZH2LB = { s0: 2933, s1: 3000, a: 2948, b: 2989, y0: 9.6, rise: 0.07, top: 10.7, road: 4.6, half: 7.3, kerb: 0.12, thick: 1.1, rail: 1.1,
  y(s) { return Math.min(this.top, this.y0 + this.rise * Math.max(0, s - this.s0)); } };
// The station and the fountain stay in the city beyond the race. Each tier of the fountain has its own collider.
const ZH2_ESCHER = [[0.6, 9.5], [1.15, 6.1], [1.3, 2.9], [2.6, 2.3], [5.2, 0.7]];
// the Polybahn (zh2Polybahn): its line from OpenStreetMap (the funicular from the Talstation in Central's building to the
// Bergstation by the Polyterrasse; where the loop's two tracks run apart, the line between them), smoothed, in metres d from the
// Talstation; the rail's height from Stadt Zürich's 3D model of the bridge (its slab) and the stations: g1 to dk, then g2 (eased
// over ease m). The loop where the cars pass: out over loop[0]-[1], apart to [2], back in by [3], each track off m beside the
// line (car 1 left, car 2 right going up). bridge: the truss from Central's east face (face: its x) to the abutment past
// Seilergraben; hill: the track in its cut from there; top: the Bergstation's face. The cars: len m, their middles at lo and hi
// at the stations, a trip of trip s (acc m/s², v m/s), dwell s at each end, phase: the time a trip up of car 1 starts, so car 1
// is over the road, coming up, when a driver at the timetable's pace gets there
const ZH2PB = {
  pts: [[-8.7, -385.8], [11.8, -386.4], [43.9, -387.5], [65.3, -387.9], [77.3, -390.7], [87.55, -393.0], [97.25, -396.2], [112.1, -403.7], [153.1, -423.0]],
  y0: 5.1, g1: 0.213, dk: 72.3, g2: 0.229, ease: 6,
  loop: [72, 80, 116, 124], off: 1.5, gauge: 1.0,
  face: 11.75, bridge: [20.4, 52.6], hill: 72.3, top: 160.4, end: 168,
  car: { len: 9, lo: 10, hi: 164, acc: 0.5, v: 3, dwell: 15, phase: 67.3 },
  init() {
    if (this.S) return this; const P = this.pts, raw = [];
    for (let k = 0; k + 1 < P.length; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L)); for (let q = 0; q < n; q++) raw.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]); }
    raw.push(P[P.length - 1].slice());
    // a running mean over 13 m (less at the ends, which stay put), then the metres along it
    const S = raw.map((p, k) => { const w = Math.min(6, k, raw.length - 1 - k); let x = 0, z = 0; for (let q = -w; q <= w; q++) { x += raw[k + q][0]; z += raw[k + q][1]; } return [x / (2 * w + 1), z / (2 * w + 1)]; });
    const D = [0]; for (let k = 1; k < S.length; k++) D.push(D[k - 1] + Math.hypot(S[k][0] - S[k - 1][0], S[k][1] - S[k - 1][1]));
    this.S = S; this.D = D; this.L = D[D.length - 1]; return this;
  },
  // the line's point and direction at d
  at(d) { const S = this.init().S, D = this.D; d = Math.max(0, Math.min(this.L - 1e-6, d)); let lo = 0, hi = D.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] <= d) lo = m; else hi = m; }
    const t = (d - D[lo]) / (D[hi] - D[lo]), dx = S[hi][0] - S[lo][0], dz = S[hi][1] - S[lo][1], L = Math.hypot(dx, dz); return [S[lo][0] + dx * t, S[lo][1] + dz * t, dx / L, dz / L]; },
  // a point v m to the left of the line at d (going up), and the rail's height there
  p(d, v) { const [x, z, dx, dz] = this.at(d); return [x + dz * v, z - dx * v]; },
  y(d) { const { y0, g1, g2, dk, ease: w } = this, e = d - dk; return y0 + g1 * d + (g2 - g1) * (e <= -w ? 0 : e >= w ? e : (e + w) * (e + w) / (4 * w)); },
  // how far apart the loop's tracks are at d (0 on the single track, 1 apart)
  o(d) { const [a, b, c, e] = this.loop, u = d <= a || d >= e ? 0 : d < b ? (d - a) / (b - a) : d > c ? (e - d) / (e - c) : 1; return u * u * (3 - 2 * u); },
  // where a point lies from the line: d along it, l to the left, on the nearest piece
  near(x, z) { const S = this.init().S, D = this.D; let best = null;
    for (let k = 0; k + 1 < S.length; k++) { const [ax, az] = S[k], dx = S[k + 1][0] - ax, dz = S[k + 1][1] - az, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * t, pz = az + dz * t, q = Math.hypot(x - px, z - pz);
      if (!best || q < best.q) { const L = Math.sqrt(L2); best = { q, d: D[k] + t * L, l: ((x - ax) * dz - (z - az) * dx) / L }; } }
    return best; },
};
// the hairpin from Künstlergasse down onto Seilergraben by the Haus zum Rechberg (the user's drone view, 2026-12-09): the traced
// line bent in three separate places there (radius 30 m at 1390-1405 and at 1416, 22 m at the foot), so its heading is smoothed
// from line.s0 to line.s1 (a Gaussian of sig m, eased in and out over ease m; ZH2's line and the stage's path both take it, a
// point every step m) into one bend whose radius changes smoothly (51 m at 1405, opening to 105 m at 1440, 26 m at 1482 into
// Seilergraben), never more than 1.8 m off the traced line; its metres are kept (ZH2: the smoothed stretch counts as long as
// the traced one), so everything placed after it by metres stays put. Its road is widened on the inside of the bend (ZH2.LANES'
// Künstlergasse: side, with a raised pavement, zh2Kunst), its walls run as one smooth line (wall, zh2RbFace, zh2RbWalls), the
// house that stood at its kerb (Hirschengraben 40a) is gone (gone: a point inside the 3D model's footprint, which is kept in
// ZH2.bldFoot so OpenStreetMap's outline of it stays out too), a pavement and a hedge run where it stood (the lane's out), and
// the ground round it is planted (green, zh2RbGreen)
// wall: faced where the ground behind the floor's edge rises rise m or more (its top the highest ground on the deck, up to deck
// m deep, smoothed over sig m; no run under run m), only from the cut's from to its to (ZH2.LANES), a hedge from hedge[0]
// to hedge[1] m behind the face, h m high; ivy and formwork joints on the face; its own random numbers (seed); out: the hedge
// on the ground behind the outside pavement (the lane's out), gap m behind it, d m thick, h m high, in runs of run m or more
const ZH2RB = { line: { s0: 1336, s1: 1532, sig: 11, ease: 18, step: 1 }, gone: [[285.6, -27.0]],
  wall: { rise: 0.8, deck: 6, sig: 1.5, run: 8, hedge: [0.55, 1.5], h: [0.95, 1.2], seed: 6163, out: { gap: 0.15, d: 0.85, h: [0.9, 1.1], run: 3 } },
  // green: the planting (zh2RbGreen, its own random numbers, seed) within reach m of the route from s0 to s1: a bed bed m deep
  // behind the inside pavement with a tree every tree.gap m (scale tree.s), shrubs between; trees, bushes and shrubs on the lawns
  // on a jittered grid (as zh2PolyGreen's), road m clear of the route's road; on the walls' decks shrubs every deckStep m; the
  // house's ground a garden; cars parked along the parking aisle into the inside lawn (cars: a side and every m)
  green: { s0: 1330, s1: 1500, reach: 34, seed: 6164, bed: 1.6, tree: { gap: 10, s: [1.2, 1.6] }, shrub: 2.2, deckStep: 5.5,
    lawn: { tree: { step: 9, jit: 2.6, p: 0.55, s: [1.2, 1.8], road: 6, clear: 1.8 }, bush: { step: 3.6, jit: 1.2, p: 0.3, r: [0.8, 1.4], road: 3.5, clear: 1.0 }, low: { step: 2.8, p: 0.18, road: 2 } },
    cars: { every: 5.2, off: 3.4, n: 6 } } };
// Seilergraben's east side (2026-12-12; docs/zurich-refs 14 and 15, Google Earth views): the retaining wall up to
// Hirschengraben, the raised pavement at its foot and the flight of steps beside the crossing, by ref (ZH2L.refs.S: the middle
// between Seilergraben's tracks from the Rechberg north to the Mühlegasse junction; s m along it, off m to its right, east).
// The 2 m grid had drawn the 2-4 m from the street up to Hirschengraben as a slope of dark saw teeth round the survey's wall
// boxes. Here (ZH2's terrain) every grid point takes the street's height (lo: the ground at.lo m out, Seilergraben's edge)
// if any triangle round it reaches in front of the face (face, by s), the stair's (a step under its treads) under the flight,
// and Hirschengraben's (hi: the ground at.hi m beyond its kerb, hk) out to past m beyond that kerb: so the grid's slope lies
// within two triangles' reach (at most 3.44 m here) behind the face, and there (band m from the face, bandStart) the ground
// layers and all that stands on the ground take hi (zh2SgGy): Hirschengraben's pavement lies flat on the wall's top. The
// wall (zh2SgWall): thick m of concrete, its top cap m over hi with a railing where the pavement behind is flush with it,
// par m over it (a parapet) where the survey's tops say so (parAt), from s0 to s1 (the ground eased back over ease m at each end);
// the pavement at its foot from Seilergraben's kerb (ks, the survey's) raised as every pavement is, its kerb lowered at the
// crossings (low); the steps (stair) up from bot to top m along between a side wall on the street's side (side to side +
// thick) and the back wall at back, landings at both ends, on the survey's stairs. Its own random numbers (seed)
const ZH2SG = { s0: 8, s1: 212, ease: 4, band: 3.5, road: 8.6, at: { lo: 8.4, hi: 1.2 }, past: 1, thick: 0.5, cap: 0.12, par: 1.15, seed: 6167,
  ref: [[223.55, -8.35], [218.53, -17.0], [213.49, -25.64], [208.41, -34.25], [203.33, -42.86], [198.24, -51.47], [193.15, -60.08], [188.06, -68.69], [182.97, -77.3], [177.89, -85.9], [172.8, -94.51],
      [167.71, -103.12], [162.62, -111.73], [157.53, -120.34], [152.45, -128.95], [147.36, -137.56], [142.27, -146.16], [137.17, -154.77], [132.13, -163.41], [127.36, -172.2], [122.72, -181.05], [118.72, -189.2]],
  ks: [[7, 9.18], [120, 9.05], [185, 8.76], [192, 8.44], [212, 8.3]], // Seilergraben's kerb
  hk: [[0, 14.38], [100, 14.38], [107, 16.0], [135, 16.0], [137, 14.9], [212, 14.9]], // Hirschengraben's
  face: [[105.5, 11.15], [117, 13.4], [1e9, 11.9]], // the wall's face up to each s (the survey's walls' faces); between 105.5 and 117 the steps' back wall
  parAt: [117, 1e9], low: [[115.4, 121], [207.1, 212.7]], // where it is a parapet; the kerb lowered at the crossings
  stair: { s0: 105.5, top: 107.5, bot: 113.3, s1: 117, side: 11.15, back: 13.4, rise: 0.17 } };
// where x, z lies by ZH2SG.ref: s along it, off to its right (the nearest segment's, straight on beyond the ends)
function zh2SgProj(x, z) {
  const P = ZH2SG.ref; if (!P.seg) { P.seg = []; let c = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); P.seg.push({ a, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, L, c }); c += L; } }
  let best = null; for (let i = 0; i < P.seg.length; i++) { const g = P.seg[i], rx = x - g.a[0], rz = z - g.a[1]; let t = rx * g.ux + rz * g.uz;
    if (i > 0) t = Math.max(0, t); if (i < P.seg.length - 1) t = Math.min(g.L, t);
    const d = Math.hypot(rx - g.ux * t, rz - g.uz * t); if (!best || d < best.d) best = { d, s: g.c + t, off: -rx * g.uz + rz * g.ux }; }
  return best;
}
const zh2Lerp = (T, s) => { if (s <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (s <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * (s - a) / (b - a); } return T[T.length - 1][1]; };
const zh2SgFace = (s) => { for (const [s1, f] of ZH2SG.face) if (s < s1) return f; return ZH2SG.face[ZH2SG.face.length - 1][1]; };
// where the ground behind the wall is Hirschengraben's: from the face (or, beside the steps, from the side wall on the top landing,
// from the back wall along the flight and the bottom landing)
const zh2SgBand = (s) => { const A = ZH2SG.stair; return (s >= A.s0 && s < A.top ? A.side : zh2SgFace(s)) + 0.1; }; // a little inside the wall, so a piece of ground at its face is no part of it
// the height of the ground in the band (hi, smoothed along it), or NaN outside it
function zh2SgY(x, z) {
  const A = ZH2SG; if (!A.hi || x < 105 || x > 240 || z < -205 || z > 10) return NaN;
  const q = zh2SgProj(x, z); if (q.s < A.s0 - 0.02 || q.s > A.s1 + 0.02) return NaN; const b = zh2SgBand(q.s); if (q.off < b - 0.05 || q.off > b + A.band) return NaN; // (a corner cut on its start is in it)
  const f = Math.max(0, Math.min(A.hi.length - 1.001, q.s - A.hi.s0)), k = Math.floor(f); return A.hi[k] + (A.hi[k + 1] - A.hi[k]) * (f - k);
}
// a polygon laid on the ground cut where the band starts (a piece across it would rise from the street to the wall's top): first
// across ref where the band begins, ends or steps (so each piece has one start), then along that start
function zh2SgCut(P) {
  const A = ZH2SG, St = A.stair; if (P.every(q => q[0] < 105 || q[0] > 240 || q[1] < -205 || q[1] > 10)) return [P];
  const cut = (Q, f, sg) => { const v = Q.map(f), o = []; for (let i = 0; i < Q.length; i++) { const j = (i + 1) % Q.length, a = Q[i], b = Q[j], fa = sg * v[i], fb = sg * v[j]; if (fa >= 0) o.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  const split = (Q, f) => { const v = Q.map(f); return v.every(x => x >= 0) || v.every(x => x < 0) ? [Q] : [cut(Q, f, 1), cut(Q, f, -1)].filter(o => o.length > 2); };
  let out = [P]; for (const L of [A.s0, St.s0, St.top, St.s1, A.s1]) out = out.flatMap(Q => split(Q, q => zh2SgProj(q[0], q[1]).s - L));
  return out.flatMap(Q => { let sm = 0; for (const q of Q) sm += zh2SgProj(q[0], q[1]).s; sm /= Q.length; if (sm < A.s0 || sm > A.s1) return [Q]; const b = zh2SgBand(sm); return split(Q, q => zh2SgProj(q[0], q[1]).off - b); });
}
// what of the survey's lies where the wall, its pavement and its steps are (its walls, the steps' lines): left out
const zh2SgOwn = (x, z) => { const A = ZH2SG; if (x < 105 || x > 240 || z < -205 || z > 10) return false; const q = zh2SgProj(x, z); return q.s >= A.s0 - 1 && q.s <= A.s1 + 1 && q.off > 9.3 && q.off < zh2Lerp(A.hk, q.s) - 0.2; };
// where zh2Walls' steps of the grid lie under the wall and its band (it builds its own colliders)
const zh2SgIn = (x, z) => { const A = ZH2SG; if (x < 105 || x > 240 || z < -205 || z > 10) return false; const q = zh2SgProj(x, z); return q.s >= A.s0 - A.ease && q.s <= A.s1 + A.ease && q.off > A.road - 1 && q.off < zh2Lerp(A.hk, q.s) + A.past; };
// the ground under the band at hi: gy as it is everywhere else
const zh2SgGy = (gy) => (x, z) => { const y = zh2SgY(x, z); return y === y ? y : gy(x, z); };
// in Hirschengraben's angled bays (ZH2L.bays, behind the wall): OpenStreetMap's parking strip there parks along it, the paint at an angle
const zh2SgBay = (x, z) => { if (x < 180 || x > 245 || z < -125 || z > -10) return false; const q = zh2SgProj(x, z); return q.off > 13.9 && q.off < 18.8 && (q.s > 12.5 && q.s < 31 || q.s > 43 && q.s < 99.5); };
// the traced route RT with its heading smoothed between o.s0 and o.s1 (metres along it): headings every half metre, a Gaussian
// over them eased in from s0 and out to s1, integrated from s0, the last metre's drift spread back over the stretch so it meets
// the traced line again at s1. Returns the new points (the traced ones before and after, one every o.step m between), where
// the stretch starts and ends in them (ia, ib: indices; the segments ia..ib-1 replace the traced ones), and k: the traced
// stretch's length over the new one's
function zh2SmoothRoute(RT, o) {
  const S = [0]; for (let i = 1; i < RT.length; i++) S.push(S[i - 1] + Math.hypot(RT[i][0] - RT[i - 1][0], RT[i][1] - RT[i - 1][1]));
  const P = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = Math.max(0, Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1]))), a = RT[i - 1], b = RT[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  const d = 0.5, a0 = o.s0 - 3 * o.sig, n = Math.round((o.s1 + 3 * o.sig - a0) / d), th = [];
  for (let k = 0; k <= n; k++) { const s = a0 + k * d, p = P(s - d / 2), q = P(s + d / 2); let h = Math.atan2(q[0] - p[0], q[1] - p[1]); if (k) h = th[k - 1] + wrapA(h - th[k - 1]); th.push(h); }
  const r = Math.ceil(3 * o.sig / d), G = []; for (let j = -r; j <= r; j++) G.push(Math.exp(-0.5 * (j * d / o.sig) ** 2));
  const hd = (s) => { const k = Math.round((s - a0) / d); let t = 0, w = 0; for (let j = -r; j <= r; j++) { const q = Math.max(0, Math.min(n, k + j)); t += th[q] * G[j + r]; w += G[j + r]; }
    const u = Math.max(0, Math.min(1, (s - o.s0) / o.ease, (o.s1 - s) / o.ease)), e = u * u * (3 - 2 * u); return th[k] + (t / w - th[k]) * e; };
  const m = Math.round((o.s1 - o.s0) / d), Q = [P(o.s0)];
  for (let k = 0; k < m; k++) { const h = hd(o.s0 + (k + 0.5) * d), q = Q[k]; Q.push([q[0] + Math.sin(h) * d, q[1] + Math.cos(h) * d]); }
  const E = P(o.s1), ex = E[0] - Q[m][0], ez = E[1] - Q[m][1];
  for (let k = 0; k <= m; k++) { const u = k / m, e = u * u * (3 - 2 * u); Q[k] = [Q[k][0] + ex * e, Q[k][1] + ez * e, P(o.s0 + k * d)[2]]; }
  let ia = 0; while (S[ia + 1] < o.s0) ia++; let ib = ia; while (S[ib] <= o.s1) ib++;
  const pts = RT.slice(0, ia + 1), step = Math.round(o.step / d); for (let k = 0; k <= m; k += step) pts.push(Q[k]); if (m % step) pts.push(Q[m]);
  const ja = ia, jb = pts.length; pts.push(...RT.slice(ib));
  let Ln = 0; for (let i = ja; i < jb; i++) Ln += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return { pts, ia: ja, ib: jb, k: (S[ib] - S[ia]) / Ln, drift: Math.hypot(ex, ez) };
}
/* ---- the corner of Tannenstrasse and Leonhardstrasse, the path up to the Polyterrasse beside the cut and the Polybahn's upper
   station (ZH2PU, zh2PolyUp): laid out on the city's survey (pavements, walls, steps, beds), SWISSIMAGE 2025 (paint, hedges,
   bicycles) and Stadt Zürich's 3D model (the station house's walls and roof); a Google Earth view looked at, nothing measured
   from it. Inside `zone` OpenStreetMap's ground layers give way (zh2City's puCut) and its walls, trees and furniture are built
   quietly, so nothing outside moves; the survey's stretch north of it keeps its own. Beds, hedges, bushes and people on their
   own random numbers (seed) ---- */
const ZH2PU = { seed: 6180,
  zone: [[148.5, -441], [208, -441], [214.8, -429], [198.7, -420.2], [190.8, -417.7], [195.2, -404.3], [197.9, -405.2], [200.6, -396.3], [195.2, -394.5], [193.9, -389.6], [196, -382.5], [177.2, -376.2], [165.9, -378.2], [163.4, -385.8], [167.2, -387.2], [165.4, -393], [164.2, -396], [158, -411.6], [152.2, -410.3], [150.2, -407.3], [148.4, -407.7], [148.5, -409.4], [144.9, -408.7], [143.8, -411.2], [145.4, -416.3], [147.6, -417.3], [145.1, -422.5]],
  terrace: [150, -395], // the lower terrace by the pavilion: in the Polyterrasse's slabs too
  yards: [5], // the survey's yard beside it that is asphalt in the photo, not slabs (ZH2_SV.yard)
  // the path's own height by z (the 2 m grid had taken the street's floor out to 7 m from the line, a trough across the path, and
  // the station's steps for a mound): every grid point of the path takes it (zh2PuGrade, in ZH2)
  grade: { y: [[-437, 42.85], [-430, 42.75], [-422, 42.75], [-417, 42.88], [-412, 43.05], [-404, 43.2], [-394, 43.42], [-388, 43.72], [-382, 44.15], [-377, 44.6]],
    path: [[165.2, -433], [172.9, -433], [173.2, -427], [173.2, -417.2], [177.6, -404], [182.4, -389], [184.3, -381.5], [177.8, -379.4], [174.6, -389.4], [171.2, -388.6], [168.9, -394.2], [168.2, -396], [162.4, -414.8], [163, -421], [160.4, -429.5]] },
  // the wall along Tannenstrasse east of the cut (its line a to b): the pavement before it level with the street up to its foot
  // (the 2 m grid sloped through it), h0 at a and k a metre east; behind it, `back` m deep, the bank at `top`
  bank: { a: [180.2, -433.1], b: [208.5, -442.3], front: 4, foot: 1.6, back: 3.6, h0: 42.85, k: 0.055, top: 46.72 },
  kerb: [[170.2, -436.35], [171.25, -433.1], [173.25, -427.2]], // the street's west kerb, on to the hedge's strip
  strip: [[173.25, -427.2], [172.35, -427.2]], // that strip's north end (its street side, its path side)
  hedge: { h: 0.95, w: [0.75, 1.3], s: [1012, 1026] }, east: 3.35, // the hedge along the cut's west wall, w wide, from the first to the second over s; the cut's east kerb, m left of the line's straight
  road: [[170.6, -438.2], [184, -438.2], [184, -435]], // the asphalt north of the walls, out into the survey's stretch (cut there)
  pav: [[163.1, -414.6], [168.9, -396.2]], // the pavilion's wall along the path
  lines: { w: [[168.5, -419], [168.6, -415], [174.8, -396.2]], e: [[171.75, -427.2], [171.75, -416], [178.4, -392.6]], cap: 0.9 }, // the fire lane's yellow lines
  text: { at: [170.0, -426.35], dy: 0.92, h: 0.62, w: 0.24 }, // FEUERWEHR ZUFAHRT FREIHALTEN, read coming down the street
  zebra: { a: [172.6, -431.5], n: 4, step: [1.22, 0.2], len: 4.6, w: 0.58, dir: [0.27, 0.963] }, // four bars along the cut's mouth
  slabs: -392.2, // from here on up the path is laid in the terrace's slabs
  // the station's steps: the outside of the lowest and the inside of the top one, point by point; the landing on them
  tip: [[177, -437.7], [180.65, -437.6], [180.2, -437.1], [179.75, -436.5], [179.6, -436.2], [177, -436.2]], // a sliver of the survey's pavement past the kerb line: street
  steps: { out: [[165.35, -432.9], [167.95, -425.6], [168.08, -424.6], [167.85, -423.6], [167.3, -422.8], [166.6, -422.35], [164.05, -421.15]], in: [[163.55, -431.9], [165.8, -425.0], [165.84, -424.8], [165.82, -424.62], [165.75, -424.5], [165.6, -424.4], [163.1, -423.3]], n: 5, y0: 42.74, y1: 43.52 },
  // the station house: a corner, its long and its short side's directions and lengths, the eaves' and the ridge's heights
  house: { o: [145.1, -422.5], u: [0.9003, -0.4352], v: [0.4352, 0.9003], L: 16.55, W: 6.8, floor: 43.52, eave: 46.85, ridge: 48.7, base: 40.2, over: [1.25, 0.95] },
  bikes: { a: [165.7, -415.2], b: [170.7, -399.2], step: 0.62 },
  // flights of steps down from a to b (left end, right end), y0 to y1: to the lower terrace, on from it, and west of the station
  stairs: [{ a: [[165.6, -393.0], [168.9, -394.1]], b: [[167.5, -387.4], [170.8, -388.5]], y0: 43.42, y1: 41.5, n: 12 },
    { a: [[163.8, -385.4], [167.4, -386.6]], b: [[164.6, -382.9], [168.2, -384.1]], y0: 41.5, y1: 40.45, n: 7 },
    { a: [[153.7, -417.4], [154.5, -414.9]], b: [[151.4, -416.7], [152.2, -414.1]], y0: 42.75, y1: 41.45, n: 8 }],
  tables: [[146.2, -401.5], [147.9, -396], [149.6, -390.5], [152.2, -402.6], [154, -396.8]], // long wooden tables on the lower terrace
  bed: [[170.9, -388.3], [174.2, -389.3], [177.2, -379.9], [172.6, -378.4], [169.6, -387.9]], // the raised bed by the slabs
  garden: [[148.6, -440.8], [159.4, -440.8], [163.4, -433.9], [163.4, -432.2], [160.3, -430], [145.4, -422.8]], // north of the house, under trees
  beds: [ // on top of the cut's east wall: the bed along it and the ETH's garden; an asphalt lane between them and round the front
    [[181.4, -433.6], [184.4, -434.6], [184.5, -432.7], [185.4, -429.9], [190.1, -431.4], [191.7, -426.4], [188.3, -425.3], [189.9, -420.6], [184.6, -418.9], [182.4, -424.5]],
    [[193.2, -432.4], [196.2, -423.1], [213.6, -428.9], [210.8, -437.2]]],
lane: [[184.4, -438], [208, -441], [214.8, -429], [198.7, -420.2], [190.8, -417.7], [195.2, -404.3], [197.9, -405.2], [200.6, -396.3], [195.2, -394.5], [193.9, -389.6], [193.4, -389.8], [184.6, -418.9], [189.9, -420.6], [188.3, -425.3], [191.7, -426.4], [190.1, -431.4], [185.4, -429.9], [184.5, -432.7]],
  col: { panel: '#ebe5d6', timber: '#43302a', stone: '#a9a498', roof: ['#4b372e', '#443129', '#523d33', '#48352d'], step: '#bcb8ad', riser: '#85827a', landing: '#8b8882', hedge: ['#3b5a2c', '#36542a', '#41612f', '#3d5d2b', '#4a6a31'], ivy: ['#2f4a24', '#3a5a2a', '#2a3f22', '#456b30'], conc: '#a4a198', cope: '#b9b6ad', soil: '#5a4c3c' },
};
const ZH2 = (() => {
  const D = ZH2_DEM, cs = D.cs, nx = D.nx, nz = D.nz, grid = new Float32Array(nx * nz).fill(NaN);
  // decode: rows of [row, first column, count], each run a 16-bit first value then byte deltas (128: a 16-bit one), in cm
  const bin = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const rows = bin(D.rows), data = bin(D.data), r16 = (u, o) => { const v = u[o] | (u[o + 1] << 8); return v > 32767 ? v - 65536 : v; };
  let p = 0;
  for (let q = 0; q < rows.length; q += 6) {
    const j = rows[q] | (rows[q + 1] << 8), i0 = rows[q + 2] | (rows[q + 3] << 8), n = rows[q + 4] | (rows[q + 5] << 8);
    let v = r16(data, p); p += 2; grid[j * nx + i0] = v / 100;
    for (let k = 1; k < n; k++) { const b = data[p++]; if (b === 128) { v += r16(data, p); p += 2; } else v += b > 127 ? b - 256 : b; grid[j * nx + i0 + k] = v / 100; }
  }
  // the traced line (the route's own metres): where a point lies along it (s) and beside it (l, to the right; d its distance),
  // on the nearest segment between s0 and s1; and the line's point and direction at s
  // the route: the traced line, smoothed through the hairpin onto Seilergraben (ZH2RB); a segment there counts k m a metre, so
  // the metres after it are the traced line's
  const SM = zh2SmoothRoute(D.route, ZH2RB.line), RT = SM.pts, seg = [];
  { let s = 0; for (let i = 0; i + 1 < RT.length; i++) { const a = RT[i], b = RT[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = i >= SM.ia && i < SM.ib ? SM.k : 1; seg.push({ a, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L, L, k, s }); s += L * k; } }
  const lineOf = (seg) => { const line = {
    along(x, z, s0 = -1e9, s1 = 1e9) {
      let best = null;
      for (const g of seg) {
        if (g.s + g.L * g.k < s0 || g.s > s1) continue;
        const rx = x - g.a[0], rz = z - g.a[1], t = Math.max(0, Math.min(g.L, rx * g.dx + rz * g.dz)), d = Math.hypot(rx - g.dx * t, rz - g.dz * t);
        if (!best || d < best.d) best = { d, s: g.s + t * g.k, l: -rx * g.dz + rz * g.dx };
      }
      return best;
    },
    at(s) { let g = seg[0]; for (const q of seg) { if (q.s > s) break; g = q; } const t = Math.min(g.L, (s - g.s) / g.k); return [g.a[0] + g.dx * t, g.a[1] + g.dz * t, g.dx, g.dz]; },
    // the point at s and the line's direction over a metre either side (at's is its segment's own, which turns at every point:
    // offset by 10 m through a bend, at's steps a few dm at each)
    fr(s) { const a = line.at(s - 1), b = line.at(s + 1), p = line.at(s), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [p[0], p[1], dx / L, dz / L]; },
  }; return line; };
  const line = lineOf(seg);
  // the route's old loop over the Lindenhof (D.loop: the route until 2026-12-12, from Werdmühlestrasse through the Amtshaus's
  // passage, over the Lindenhofstrasse bridge, round by Oetenbachgasse and back along Uraniastrasse), in the old route's metres:
  // it leaves the route at its first point, and the scenery still built along it (ZH2LB, ABUT, ZH2PW) is placed by them
  const loop = (() => { const P = D.loop ? D.loop.route : [], sg = []; let s = P.length ? line.along(P[0][0], P[0][1]).s : 0; const s0 = s;
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); sg.push({ a, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L, L, k: 1, s }); s += L; }
    return Object.assign(lineOf(sg), { s0, s1: s }); })();
  // the walled streets: on the 2 m grid a wall takes a cell off the street at its foot (the grid's slope runs from the
  // street's last point to the first on top), and the street's floor ended 2-3 m from the line, so a car on it hit the walls
  // (the cut under the Polyterrasse at 1022 m). Along each lane every grid point within half + margin of the line takes the
  // street's own height there (the line's, a 5 m running mean), easing in and out over ease m at its ends; its walls are
  // smooth (zh2Lanes) in place of the grid's steps (zh2Walls). half: OpenStreetMap's road and pavements between the walls
  const LANES = { margin: 1.4, ease: 6, list: [
    { name: 'Leonhardstrasse', s0: 994, s1: 1180, half: 3.75, hall: ZH2K,
      wide: { s0: 1120, s1: 1140, half: 4.9 }, // the straight launch line passes inside the survey bend
      side: { sd: 1, s0: 995, s1: 1059, half: 5.2, ease: 16 } }, // open the outside of the left, taper back before the portal
    // a 4.7 m road, 2.5 m pavements, retaining walls 3-4.5 m off the line; through the long right-hander at its end the cut is
    // wider (wide: from half at s0 to half m by s1, held to the lane's end), so the bend is easier to take; on into the hairpin onto
    // Seilergraben (ZH2RB), widened there on its inside (side, below) out to half m with a raised pavement walk m wide on it (the
    // floor laid out under it and flat m further, so every 2 m cell under the pavement lies level: on cells half levelled it was
    // shaded in facets, saw teeth along the kerb), easing in and out over ease m
    // cut: from from to to m, a clean retaining wall on any side where the ground rises at least rise m: the ground from the floor's
    // edge out to back m is raised to the ground's height just beyond (the 2 m grid had rounded the slope's top into the street's
    // edge, rough rock); over: the floor laid on under the wall for over m first, so no slope of the grid comes out in front of its
    // face (zh2RbWalls: the wall's body and its top cover them); where no wall stands on the side of out, a raised pavement walk m
    // wide on the outside of the hairpin too (sd, from s0 to s1, easing in and out over ease m: from the outside wall's end, where the
    // house stood (ZH2RB.gone), to the lane into the Rechberg's garden; past it the corner building's front stands 4 m off the line,
    // on the floor's outer edge, and is the road's edge), the ground laid level flat m further back (as side's; under its
    // hedge, and the garden's lawns and paths, coarser than the pavement, no longer come up through it), and beyond that
    // no higher than a rise of bank in 1 (the mound at the wall's end, where OSM's steps came down from the Rechberg's garden)
    { name: 'Künstlergasse', s0: 1288, s1: 1500, half: 3.5, wide: { s0: 1340, s1: 1362, half: 3.9 }, side: { sd: 1, s0: 1404, s1: 1494, half: 4.8, ease: 18, walk: 2.4, flat: 2 },
      out: { sd: -1, s0: 1416, s1: 1452, walk: 2.4, flat: 2, ease: 4, bank: 1 },
      cut: { back: 5, rise: 0.8, from: 1300, to: 1428, over: 3 } },
  ] };
  for (const C of LANES.list) {
    const E = C.wide; C.hw = (s) => { if (!E || s <= E.s0) return C.half; const u = Math.min(1, (s - E.s0) / (E.s1 - E.s0)); return C.half + (E.half - C.half) * u * u * (3 - 2 * u); };
    const SD = C.side; C.sideU = (s) => { if (!SD || s <= SD.s0 || s >= SD.s1) return 0; const u = Math.min(1, (s - SD.s0) / SD.ease, (SD.s1 - s) / SD.ease); return u * u * (3 - 2 * u); }; // how far side's widening has come at s
    C.hws = (s, sd) => !SD || sd !== SD.sd ? C.hw(s) : C.hw(s) + (SD.half - C.hw(s)) * C.sideU(s); // the floor's half-width on side sd
    C.edge = (s, sd) => C.hws(s, sd) + LANES.margin; // where the road ends on side sd (a wall's face, a kerb)
    const O = C.out; C.outU = (s) => { if (!O || s <= O.s0 || s >= O.s1) return 0; const u = Math.min(1, (s - O.s0) / O.ease, (O.s1 - s) / O.ease); return u * u * (3 - 2 * u); };
    C.walk = (s, sd) => (SD && SD.walk && sd === SD.sd ? SD.walk * C.sideU(s) : 0) + (O && sd === O.sd ? O.walk * C.outU(s) : 0); // the pavement on the widened side, on out's
    const flat = (s, sd) => (SD && sd === SD.sd ? (SD.flat || 0) * C.sideU(s) : 0) + (O && sd === O.sd ? (O.flat || 0) * C.outU(s) : 0); // the ground laid level behind the pavements
    const n = Math.round(C.s1 - C.s0) + 1, own = [], fl = [], W = Math.max(E ? Math.max(C.half, E.half) : C.half, SD ? SD.half + (SD.walk || 0) + (SD.flat || 0) : 0, O ? (E ? E.half : C.half) + O.walk + (O.flat || 0) : 0) + LANES.margin, Ws = (s, sd) => C.edge(s, sd) + C.walk(s, sd) + flat(s, sd);
    // the line's own height every metre (bilinear on the model as it came), then a 5 m running mean
    for (let k = 0; k < n; k++) {
      const [x, z] = line.at(C.s0 + k), fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      own.push((grid[j * nx + i] * (1 - u) + grid[j * nx + i + 1] * u) * (1 - v) + (grid[(j + 1) * nx + i] * (1 - u) + grid[(j + 1) * nx + i + 1] * u) * v);
    }
    for (let k = 0; k < n; k++) { let sum = 0, c = 0; for (let q = Math.max(0, k - 2); q <= Math.min(n - 1, k + 2); q++) if (own[q] === own[q]) { sum += own[q]; c++; } fl.push(c ? sum / c : NaN); }
    C.floor = fl;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let k = 0; k < n; k++) { const [x, z] = line.at(C.s0 + k); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const K = C.hall, Wb = K ? Math.max(W, K.low) : W; // the ETH Link's hall: its whole floor at the street's height (ZH2K)
    const i0 = Math.max(0, Math.floor((x0 - Wb - 2 - D.x0) / cs)), i1 = Math.min(nx - 1, Math.ceil((x1 + Wb + 2 - D.x0) / cs));
    const j0 = Math.max(0, Math.floor((z0 - Wb - 2 - D.z0) / cs)), j1 = Math.min(nz - 1, Math.ceil((z1 + Wb + 2 - D.z0) / cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const id = j * nx + i, h0 = grid[id]; if (h0 !== h0) continue;
      const q = line.along(D.x0 + i * cs, D.z0 + j * cs, C.s0 - 20, C.s1 + 20);
      const inH = K && q && q.s > K.s0 + K.cut && q.s < K.s1 - K.cut && Math.abs(q.l) <= K.low;
      // Continue the floor under both verges at the entrance to Künstlergasse.
      // Otherwise the outer triangles slope into the cut before the kerb.
      const verge = C.cut && q ? 2.5 * (1 - smoothstep(1370, 1400, q.s)) : 0;
      if (!q || q.s < C.s0 || q.s > C.s1 || (Math.abs(q.l) > Ws(q.s, Math.sign(q.l)) + verge && !inH)) continue;
      const f = Math.min(n - 1.001, q.s - C.s0), k = Math.floor(f), h = fl[k] + (fl[k + 1] - fl[k]) * (f - k); if (h !== h) continue;
      const w = inH ? 1 : Math.max(0, Math.min(1, (q.s - C.s0) / LANES.ease, (C.s1 - q.s) / LANES.ease));
      grid[id] = h0 + (h - h0) * w * w * (3 - 2 * w);
    }
    const U = C.cut; if (!U) continue;
    const g0 = grid.slice(), b0 = (x, z) => { const fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      return (g0[j * nx + i] * (1 - u) + g0[j * nx + i + 1] * u) * (1 - v) + (g0[(j + 1) * nx + i] * (1 - u) + g0[(j + 1) * nx + i + 1] * u) * v; };
    const ov = U.over || 0, uTo = U.to != null ? U.to : C.s1 - LANES.ease, Wc = W + ov + U.back + 2, ci0 = Math.max(0, Math.floor((x0 - Wc - D.x0) / cs)), ci1 = Math.min(nx - 1, Math.ceil((x1 + Wc - D.x0) / cs));
    const cj0 = Math.max(0, Math.floor((z0 - Wc - D.z0) / cs)), cj1 = Math.min(nz - 1, Math.ceil((z1 + Wc - D.z0) / cs));
    for (let j = cj0; j <= cj1; j++) for (let i = ci0; i <= ci1; i++) {
      const id = j * nx + i; if (g0[id] !== g0[id]) continue;
      const q = line.along(D.x0 + i * cs, D.z0 + j * cs, C.s0 - 20, C.s1 + 20); if (!q || q.s < U.from || q.s > uTo) continue;
      const w0 = C.edge(q.s, Math.sign(q.l)), l = Math.abs(q.l); if (l <= w0 || l > w0 + ov + U.back) continue;
      const sd = Math.sign(q.l), [lx, lz, dx, dz] = line.at(q.s), f = Math.min(n - 1.001, q.s - C.s0), k = Math.floor(f), h = fl[k] + (fl[k + 1] - fl[k]) * (f - k);
      const lb = w0 + ov + U.back + 1, P = b0(lx - dz * lb * sd, lz + dx * lb * sd); // the ground just beyond (the line's right: -dz, dx)
      const high = P === P && P - h >= U.rise;
      // under a wall's face the floor, wherever one will stand (zh2RbFace: the ground rises rise m within its deck; that ridge can
      // fall away again before lb, as the inside wall's last metres do, and the grid's slope up to it came out in front of the face)
      if (l <= w0 + ov && (high || (() => { for (let t = w0 + 0.5; t <= w0 + ZH2RB.wall.deck; t += 1) if (b0(lx - dz * t * sd, lz + dx * t * sd) - h >= U.rise) return true; return false; })())) { grid[id] = h; continue; }
      if (!high) { if (O && sd === O.sd && C.outU(q.s) > 0) { const wk = w0 + C.walk(q.s, sd) + flat(q.s, sd); if (l > wk) grid[id] = Math.min(grid[id], h + (l - wk) * O.bank); } continue; } // no wall: behind out's pavement no higher than its bank
      if (P > grid[id]) grid[id] = P; // behind the face: the ground just beyond
    }
  }
  // the path up to the Polyterrasse and the ground under the Polybahn station's steps, at their own height (zh2PuGrade)
  for (let j = Math.floor((-448 - D.z0) / cs); j <= (-376 - D.z0) / cs; j++) for (let i = Math.floor((158 - D.x0) / cs); i <= (210 - D.x0) / cs; i++) { const h = zh2PuGrade(D.x0 + i * cs, D.z0 + j * cs, grid[j * nx + i]); if (h !== null && grid[j * nx + i] === grid[j * nx + i]) grid[j * nx + i] = h; }
  // the stairs up to the ETZ's entrance by the start (OSM: a bridge of 32 steps from b to t over the path at the annex's foot): the
  // model is the ground under them and rounds the terrace's edge into them, so no grid point under them (left and right of the line
  // from b to t, m) stands above their slope less below m
  const STAIR = { b: [673.4, -475.9], t: [660.7, -487.9], left: 3.2, right: 5, below: 0.2 };
  { const S = STAIR, ga = (x, z) => { const fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.round(fx), j = Math.round(fz); return grid[j * nx + i]; };
    const L = Math.hypot(S.t[0] - S.b[0], S.t[1] - S.b[1]), dx = (S.t[0] - S.b[0]) / L, dz = (S.t[1] - S.b[1]) / L, yB = S.yB = ga(...S.b), yT = S.yT = ga(...S.t);
    for (let j = Math.floor((Math.min(S.b[1], S.t[1]) - 6 - D.z0) / cs); j <= Math.ceil((Math.max(S.b[1], S.t[1]) + 6 - D.z0) / cs); j++)
      for (let i = Math.floor((Math.min(S.b[0], S.t[0]) - 6 - D.x0) / cs); i <= Math.ceil((Math.max(S.b[0], S.t[0]) + 6 - D.x0) / cs); i++) {
        const id = j * nx + i, x = D.x0 + i * cs - S.b[0], z = D.z0 + j * cs - S.b[1], u = (x * dx + z * dz) / L, v = -x * dz + z * dx; // v: to the right
        if (u < 0 || u > 1 || v < -S.left || v > S.right || !(grid[id] === grid[id])) continue;
        grid[id] = Math.min(grid[id], yB + (yT - yB) * u - S.below); } }
  // the island in front of the ETZ's annex, beside the stairs' foot (ZH2S.island), and the ground along the annex's front to the
  // garage ramp: no higher than the island's road edge (at `at`, plus up m) up to the annex's walls; the grid's 2 m rounded the
  // terrace above into a slope across them, and the annex's walls stood in it
  const ISLE = { poly: [[640.4, -473.4], [651.4, -472.3], [663, -470.1], [670.2, -475.3], [665.2, -481.0], [657.6, -487.0], [649.5, -482.1], [642.2, -489.7], [638.2, -484.6]], at: [657, -471.6], up: 0.3 };
  { const S = ISLE, ga = (x, z) => grid[Math.round((z - D.z0) / cs) * nx + Math.round((x - D.x0) / cs)], top = ga(...S.at) + S.up, xs = S.poly.map(q => q[0]), zs = S.poly.map(q => q[1]);
    const inP = (x, z) => { let c = false; for (let a = 0, b = S.poly.length - 1; a < S.poly.length; b = a++) { const [xa, za] = S.poly[a], [xb, zb] = S.poly[b]; if ((za > z) !== (zb > z) && x < xa + (xb - xa) * (z - za) / (zb - za)) c = !c; } return c; };
    for (let j = Math.floor((Math.min(...zs) - D.z0) / cs); j <= Math.ceil((Math.max(...zs) - D.z0) / cs); j++) for (let i = Math.floor((Math.min(...xs) - D.x0) / cs); i <= Math.ceil((Math.max(...xs) - D.x0) / cs); i++) {
      const id = j * nx + i; if (grid[id] === grid[id] && inP(D.x0 + i * cs, D.z0 + j * cs)) grid[id] = Math.min(grid[id], top); } }
  // the verge between the road and a fence beside it (Gloriastrasse after the first right, along the USZ site's hoarding): the
  // model falls 1-8 m from the pavement's edge down to the site, in front of the fence, so a car off the road dropped into the
  // slope and was thrown into the air. Every grid point on that side up to past m behind the fence (OSM's) is raised to the
  // ground at edge m out from the line (the pavement's edge, along the same normal), easing in and out over ease m at the ends;
  // the drop is behind the fence, a retaining wall (zh2Walls)
  const FILL = { past: 2.2, edge: 8, ease: 6, reach: 16, list: [{ s0: 100, s1: 270, side: 1 }] };
  { const fen = []; for (const [k, , a] of ZH2_OSM.walls) if (k === 'fence') for (let q = 0; q + 3 < a.length; q += 2) fen.push([a[q] / 10, a[q + 1] / 10, a[q + 2] / 10, a[q + 3] / 10]);
    const g0 = grid.slice(), b0 = (x, z) => { const fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      return (g0[j * nx + i] * (1 - u) + g0[j * nx + i + 1] * u) * (1 - v) + (g0[(j + 1) * nx + i] * (1 - u) + g0[(j + 1) * nx + i + 1] * u) * v; };
    for (const F of FILL.list) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let s = F.s0; s <= F.s1; s += 2) { const [x, z] = line.at(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const R = FILL.reach + 2;
      for (let j = Math.max(0, Math.floor((z0 - R - D.z0) / cs)); j <= Math.min(nz - 1, Math.ceil((z1 + R - D.z0) / cs)); j++) for (let i = Math.max(0, Math.floor((x0 - R - D.x0) / cs)); i <= Math.min(nx - 1, Math.ceil((x1 + R - D.x0) / cs)); i++) {
        const id = j * nx + i; if (grid[id] !== grid[id]) continue;
        const q = line.along(D.x0 + i * cs, D.z0 + j * cs, F.s0 - 20, F.s1 + 20); if (!q || q.s < F.s0 || q.s > F.s1 || q.l * F.side <= FILL.edge || q.l * F.side > FILL.reach) continue;
        const [lx, lz, dx, dz] = line.at(q.s), nX = -dz * F.side, nZ = dx * F.side; // along the normal, out to that side
        let fl = null; for (const [ax, az, bx, bz] of fen) { const ex = bx - ax, ez = bz - az, den = nX * ez - nZ * ex; if (Math.abs(den) < 1e-6) continue;
          const t = ((ax - lx) * ez - (az - lz) * ex) / den, u = ((ax - lx) * nZ - (az - lz) * nX) / den; if (u >= 0 && u <= 1 && t > 0 && t < FILL.reach && (fl === null || t < fl)) fl = t; }
        if (fl === null || q.l * F.side > fl + FILL.past) continue;
        const h = b0(lx + nX * FILL.edge, lz + nZ * FILL.edge); if (h !== h || h <= grid[id]) continue;
        const w = Math.max(0, Math.min(1, (q.s - F.s0) / FILL.ease, (F.s1 - q.s) / FILL.ease));
        grid[id] += (h - grid[id]) * w * w * (3 - 2 * w);
      } } }
  // the height at a point of a grid: its own value at its points, bilinear between them (NaN off the model)
  const bil = (g, x, z) => {
    const fx = (x - D.x0) / cs, fz = (z - D.z0) / cs, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return NaN;
    const u = fx - i, v = fz - j, i1 = Math.min(nx - 1, i + 1), j1 = Math.min(nz - 1, j + 1);
    const a = g[j * nx + i], b = g[j * nx + i1], c = g[j1 * nx + i], d = g[j1 * nx + i1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  // the wall behind the start (OSM: the edge of the GLC's garden, 1172351606, and the wall along the tram stop, 1196003170): the
  // forecourt and the platform run flat to its foot and the garden stands behind it at its own height. The 2 m grid smeared its
  // 1.5 m into a ramp 6 m wide across the forecourt, so every grid point in front of it within reach m, and every corner of a
  // cell it crosses, is lowered to the ground front m in front of it (as the model came, grid0); the garden is laid over the
  // hollow that leaves behind it at the model's own heights (at0), at least top m over that ground (zh2Garden)
  const FORE = { wall: [[698.3, -478.2], [710.4, -466.3], [709.1, -460.1], [718.8, -458.0], [719.1, -460.1], [729.2, -457.5], [730.3, -457.3], [733.5, -454.0]], front: 3.5, reach: 3.5, top: 1.3 };
  const grid0 = grid.slice(), at0 = (x, z) => bil(grid0, x, z);
  // where a point lies from the wall: s m in front of it (negative behind), the foot of it on the wall, the front's normal there,
  // end: the foot is one of the wall's two ends
  FORE.sd = (x, z) => { const W = FORE.wall; let best = null;
    for (let k = 0; k + 1 < W.length; k++) { const a = W[k], b = W[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const t = Math.max(0, Math.min(L, (x - a[0]) * ux + (z - a[1]) * uz)), fx = a[0] + ux * t, fz = a[1] + uz * t, d = Math.hypot(x - fx, z - fz);
      if (!best || d < best.d - 1e-6) best = { d, s: Math.sign(ux * (z - a[1]) - uz * (x - a[0])) * d, fx, fz, nx: -uz, nz: ux, end: (k === 0 && t === 0) || (k === W.length - 2 && t === L) }; }
    return best; };
  FORE.ref = (x, z) => { const q = FORE.sd(x, z); return at0(q.fx + q.nx * FORE.front, q.fz + q.nz * FORE.front); }; // the ground in front of the wall there
  { const F = FORE, lo = new Map(), xs = F.wall.map(q => q[0]), zs = F.wall.map(q => q[1]);
    const i0 = Math.floor((Math.min(...xs) - 8 - D.x0) / cs), i1 = Math.ceil((Math.max(...xs) + 8 - D.x0) / cs), j0 = Math.floor((Math.min(...zs) - 8 - D.z0) / cs), j1 = Math.ceil((Math.max(...zs) + 8 - D.z0) / cs);
    const want = (i, j) => { const x = D.x0 + i * cs, z = D.z0 + j * cs, r = F.ref(x, z), id = j * nx + i; if (r === r) lo.set(id, Math.min(lo.has(id) ? lo.get(id) : 1e9, r)); };
    const S = (i, j) => F.sd(D.x0 + i * cs, D.z0 + j * cs);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = S(i, j); if (q.s > 0 && q.s < F.reach && !q.end) want(i, j); }
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const c4 = [S(i, j), S(i + 1, j), S(i, j + 1), S(i + 1, j + 1)];
      if (c4.some(q => q.end) || !c4.some(q => q.s > 0) || !c4.some(q => q.s < 0) || c4.some(q => Math.abs(q.s) > 3)) continue;
      want(i, j); want(i + 1, j); want(i, j + 1); want(i + 1, j + 1); }
    for (const [id, r] of lo) if (grid[id] === grid[id]) grid[id] = Math.min(grid[id], r);
    F.lowered = lo.size; }
  // the Polybahn's cut (ZH2PB): up the hill the ground within reach m of its track bed (wider round the loop) goes down to
  // under m below the rail, so the ballast lies in it; where that is deep the steps are the cut's retaining walls (zh2Walls)
  const PBCUT = { reach: 2.9, under: 0.55 };
  { const B = ZH2PB.init(), xs = B.S.map(q => q[0]), zs = B.S.map(q => q[1]), r = PBCUT.reach + B.off + 2;
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - r - D.z0) / cs)); j <= Math.min(nz - 1, Math.ceil((Math.max(...zs) + r - D.z0) / cs)); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - r - D.x0) / cs)); i <= Math.min(nx - 1, Math.ceil((Math.max(...xs) + r - D.x0) / cs)); i++) {
        const id = j * nx + i; if (grid[id] !== grid[id]) continue;
        const q = B.near(D.x0 + i * cs, D.z0 + j * cs); if (q.d < B.bridge[1] || q.d > B.top + 2 || Math.abs(q.l) > PBCUT.reach + B.off * B.o(q.d)) continue;
        grid[id] = Math.min(grid[id], B.y(q.d) - PBCUT.under); } }
  // under the Lindenhofstrasse bridge (ZH2LB): the model is bare earth and smeared each abutment into a slope 10 m long down to
  // Uraniastrasse. Within reach m of the line, under the open span (a to b) the ground goes down to the street's (the model's
  // across the street at in[0] or in[1] m, the nearer); between the deck's ends and the span it comes up to under m below the
  // deck (the abutment's fill), so each abutment is one step, a retaining wall (zh2Walls) faced in concrete (zh2Lindenhof)
  // (on the route's old loop: its metres, ZH2.loop)
  const ABUT = { reach: ZH2LB.half + 3, in: [2955, 2982], under: ZH2LB.thick + 0.1 };
  if (loop.s1 > ZH2LB.s1) { const B = ZH2LB, g0 = grid.slice(), b0 = (x, z) => bil(g0, x, z), r = ABUT.reach + 2, line = loop;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let s = B.s0; s <= B.s1; s += 2) { const [x, z] = line.at(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.max(0, Math.floor((z0 - r - D.z0) / cs)); j <= Math.min(nz - 1, Math.ceil((z1 + r - D.z0) / cs)); j++) for (let i = Math.max(0, Math.floor((x0 - r - D.x0) / cs)); i <= Math.min(nx - 1, Math.ceil((x1 + r - D.x0) / cs)); i++) {
      const id = j * nx + i; if (grid[id] !== grid[id]) continue;
      const q = line.along(D.x0 + i * cs, D.z0 + j * cs, B.s0 - 10, B.s1 + 10); if (!q || q.s < B.s0 || q.s > B.s1 || Math.abs(q.l) > ABUT.reach) continue;
      if (q.s >= B.a && q.s <= B.b) { const [lx, lz, dx, dz] = line.at(Math.max(ABUT.in[0], Math.min(ABUT.in[1], q.s))), h = b0(lx - dz * q.l, lz + dx * q.l); if (h === h) grid[id] = Math.min(grid[id], h); }
      else if (Math.abs(q.l) <= B.half) grid[id] = Math.max(grid[id], B.y(q.s) - ABUT.under); } }
  // Seilergraben's east side (ZH2SG): each grid point round the wall takes the lowest height any triangle round it may have (C: the
  // street's in front of the face, a step under the flight's treads, Hirschengraben's behind), so nothing comes up in front of the
  // face or through the steps and the slope lies behind the face; eased in and out over ease m at the ends. The heights as the model
  // came (lo, hi: every metre, a 7 m running mean) are kept on ZH2SG for the band and the wall (zh2SgY, zh2SgWall), the flight's
  // steps on ZH2SG.flight
  { const A = ZH2SG, St = A.stair, g0 = grid.slice(), b0 = (x, z) => bil(g0, x, z), S0 = A.s0 - A.ease, S1 = A.s1 + A.ease, lo = [], hi = [];
    const pt = (s, off) => { const q = zh2Ref(A.ref, s, off); return [q.x, q.z]; };
    for (let s = S0 - 3; s <= S1 + 3; s++) { lo.push(b0(...pt(s, A.at.lo))); hi.push(b0(...pt(s, zh2Lerp(A.hk, s) + A.at.hi))); }
    const mean = (a) => a.map((_, k) => { let t = 0, n = 0; for (let q = Math.max(0, k - 3); q <= Math.min(a.length - 1, k + 3); q++) if (a[q] === a[q]) { t += a[q]; n++; } return n ? t / n : NaN; });
    A.lo = mean(lo).slice(3, -3); A.hi = mean(hi).slice(3, -3); A.lo.s0 = A.hi.s0 = S0;
    const L = (a, s) => { const f = Math.max(0, Math.min(a.length - 1.001, s - S0)), k = Math.floor(f); return a[k] + (a[k + 1] - a[k]) * (f - k); };
    A.yLo = (s) => L(A.lo, s); A.yHi = (s) => L(A.hi, s);
    const F = A.flight = { loB: L(A.lo, St.bot), hiT: L(A.hi, St.top) }; F.n = Math.max(2, Math.round((F.hiT - F.loB) / St.rise)); F.dh = (F.hiT - F.loB) / F.n; F.tr = (St.bot - St.top) / F.n;
    const C = (s, off) => {
      if (s < S0 || s > S1) return Infinity;
      const lw = s >= St.s0 && s < St.bot ? St.side : s >= St.bot && s < St.s1 ? St.back : zh2SgFace(s); // in front of it: the street's
      if (off < lw) return L(A.lo, s);
      if (s >= St.top && s < St.bot && off < St.back) return off < St.side + A.thick ? Infinity : F.loB + Math.max(0, Math.ceil((St.bot - s) / F.tr) - 1) * F.dh - 0.05; // the side wall; the flight
      return L(A.hi, s);
    };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let s = S0; s <= S1; s += 2) for (const o of [A.road, 18]) { const [x, z] = pt(s, o); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const I0 = Math.max(1, Math.floor((x0 - 4 - D.x0) / cs)), I1 = Math.min(nx - 2, Math.ceil((x1 + 4 - D.x0) / cs)), J0 = Math.max(1, Math.floor((z0 - 4 - D.z0) / cs)), J1 = Math.min(nz - 2, Math.ceil((z1 + 4 - D.z0) / cs));
    const W = I1 - I0 + 3, Hn = J1 - J0 + 3, ss = new Float32Array(W * Hn), oo = new Float32Array(W * Hn);
    for (let j = 0; j < Hn; j++) for (let i = 0; i < W; i++) { const q = zh2SgProj(D.x0 + (I0 - 1 + i) * cs, D.z0 + (J0 - 1 + j) * cs); ss[j * W + i] = q.s; oo[j * W + i] = q.off; }
    const star = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]; // a point's neighbours in the triangles round it (cells cut along their (1, 1) diagonal)
    let n = 0;
    for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) {
      const id = j * nx + i, k0 = (j - J0 + 1) * W + (i - I0 + 1), s = ss[k0], off = oo[k0]; if (g0[id] !== g0[id]) continue;
      if (s < S0 || s > S1 || off < A.road || off > zh2Lerp(A.hk, s) + A.past) continue;
      let v = L(A.hi, s); for (const [di, dj] of star) { const k = k0 + dj * W + di; v = Math.min(v, C(ss[k], oo[k])); }
      const w = Math.max(0, Math.min(1, (s - S0) / A.ease, (S1 - s) / A.ease)), e = w * w * (3 - 2 * w);
      grid[id] = g0[id] + (v - g0[id]) * e; n++; }
    A.points = n; }
  // the retaining wall on Central's east side (ZH2_WALL, zh2Wall): the grid's points round it go down to the street, where its
  // faces stand, and the levels behind it are its lids (gen.dem.lid: c_world's ground is the higher of the grid's and a lid's)
  if (typeof ZH2_WALL !== 'undefined') for (const [id, h] of ZH2_WALL.low) if (grid[id] === grid[id]) grid[id] = Math.min(grid[id], h / 100);
  // the Bahnhofbrücke (ZH2_BRG, zh2Bridge): the grid's points under its span (BRIDGES in tools/zh2_terrain.js had raised the river
  // to a deck there) go down to the river bed, and the deck is a lid (zh2Lids)
  if (typeof ZH2_BRG !== 'undefined') for (const [id, h] of ZH2_BRG.low) if (grid[id] === grid[id]) grid[id] = Math.min(grid[id], h / 100);
  // the quays along the Limmat by the bridge (ZH2_QUAY, zh2Quays): the grid's points in front of each wall and just behind it go
  // down to the river bed, and the ground behind it is a lid (zh2Lids) at the old heights
  if (typeof ZH2_QUAY !== 'undefined') for (const [id, h] of ZH2_QUAY.low) if (grid[id] === grid[id]) grid[id] = Math.min(grid[id], h / 100);
  // Shape the terrain itself so the asphalt, markings, walls and tyres all follow the same profile.
  const editGround = (x0, z0, x1, z1, height) => {
    for (let j = Math.ceil((z0 - D.z0) / cs); j <= (z1 - D.z0) / cs; j++)
      for (let i = Math.ceil((x0 - D.x0) / cs); i <= (x1 - D.x0) / cs; i++) {
        const id = j * nx + i;
        grid[id] = height(D.x0 + i * cs, D.z0 + j * cs, grid[id]);
      }
  };
  // Remove survey ridges between the kerbs. Average 12 m either way and retain the
  // crossfall measured 2 m either side of the centre. Read only the original heights.
  const grade = (start, end) => (x, z, y) => {
    const q = line.along(x, z, start - 12, end + 12);
    if (q.s <= start || q.s >= end || q.d >= 8) return y;
    let sum = 0, weight = 0;
    for (let d = -12; d <= 12; d += cs) {
      const [a, b, dx, dz] = line.fr(q.s + d), w = 13 - Math.abs(d);
      const left = at0(a + 2 * dz, b - 2 * dx), right = at0(a - 2 * dz, b + 2 * dx);
      sum += w * (left + 2 * at0(a, b) + right + (right - left) * q.l) / 4;
      weight += w;
    }
    const fade = smoothstep(start, start + 15, q.s) * (1 - smoothstep(end - 18, end, q.s));
    return lerp(y, sum / weight, fade * (1 - smoothstep(5.5, 8, q.d)));
  };
  editGround(340, -352, 400, -230, grade(625, 714)); // Rämistrasse, including the ridge by the crossing
  editGround(214, -276, 284, -126, grade(1196, 1288)); // touch down on one continuous descent
  editGround(8, -398, 44, -140, grade(1795, 2048)); // Zähringerstrasse after the Mühlegasse hairpin
  // The bridge slab stops just short of the recessed doors of Bahnhofbrücke 1.
  // Bring the strip beneath the canopy up from the river bed to the pavement.
  editGround(-160, -418, -142, -412, (x, z, y) => Math.max(2.58, y));
  // Fill the old Bahnhofquai cutting and both ramps up to the adjoining street. Its south exit flared
  // over the parking aisle. Keep the higher ground and the separate northbound ramp intact.
  const quay = [[2530, 1.85], [2590, 2.35], [2640, 2.42], [2716, 2.13]];
  editGround(-230, -530, -165, -330, (x, z, y) => {
    const q = line.along(x, z, 2510, 2725);
    if (q.s < 2530 || q.s > 2716 || q.d > (q.s > 2635 && q.l < 0 ? 15 : 9)) return y;
    return Math.max(y, zh2Lerp(quay, q.s));
  });
  const at = (x, z) => bil(grid, x, z);
  // the start: the road begins at `at`, 5.4 m behind the traced line's first point along it (the forecourt, a metre short of the
  // wall), and the start line idx samples along it, so the car stands at idx - 3 (g_game), its tail a few metres off the wall
  const START = { at: [702.65, -472.61, 67.06], idx: 5 };
  // the Limmat beside the Bahnhofbrücke at the run-out (traced from the terrain model's river bed, which lies at -0.3 m; the
  // bridge's band, 16 m either side of the road, left out): water, so nobody stands on it and a car off the bank goes in; and
  // under the bridge's span (ZH2_BRG.water, between its abutments), where the grid now goes down to the bed
  const LIMMAT = { y: 0, bed: 0.3, polys: [
    [[-103,-150],[-101,-156],[-101,-162],[-101,-168],[-99,-174],[-97,-180],[-97,-186],[-95,-192],[-93,-198],[-93,-204],[-91,-210],[-89,-216],[-87,-222],[-87,-228],[-85,-234],[-85,-240],[-83,-246],[-81,-252],[-81,-258],[-79,-264],[-79,-270],[-77,-276],[-75,-282],[-75,-288],[-73,-294],[-73,-300],[-71,-306],[-71,-312],[-69,-318],[-69,-324],[-67,-330],[-67,-336],[-67,-342],[-67,-348],[-67,-354],[-67,-360],[-67,-366],[-69,-372],[-71,-378],[-71,-384],[-73,-390],[-75,-394],[-80,-397],[-88,-401],[-115,-408],[-145,-412],[-157,-412],[-161,-408],[-157,-402],[-153,-396],[-151,-390],[-151,-384],[-151,-378],[-151,-372],[-151,-366],[-151,-360],[-151,-354],[-151,-348],[-147,-342],[-147,-336],[-145,-330],[-145,-324],[-145,-318],[-147,-312],[-147,-306],[-149,-300],[-149,-294],[-151,-288],[-153,-282],[-157,-276],[-159,-270],[-161,-264],[-163,-258],[-157,-252],[-151,-246],[-143,-240],[-135,-234],[-125,-228],[-123,-222],[-123,-216],[-121,-210],[-121,-204],[-121,-198],[-121,-192],[-121,-186],[-119,-180],[-119,-174],[-119,-168],[-119,-162],[-119,-156],[-117,-150]],
    [[-83,-438],[-83,-444],[-83,-450],[-83,-456],[-85,-462],[-87,-468],[-89,-474],[-93,-480],[-95,-486],[-97,-492],[-99,-498],[-101,-504],[-103,-510],[-105,-516],[-107,-522],[-109,-528],[-111,-534],[-113,-540],[-117,-546],[-119,-552],[-121,-558],[-123,-564],[-125,-570],[-127,-576],[-129,-582],[-131,-586],[-145,-586],[-163,-582],[-179,-576],[-177,-570],[-179,-564],[-179,-558],[-177,-552],[-175,-546],[-173,-540],[-171,-534],[-169,-528],[-169,-522],[-167,-516],[-167,-510],[-165,-504],[-165,-498],[-165,-492],[-165,-486],[-165,-480],[-165,-474],[-165,-468],[-157,-462],[-155,-456],[-153,-450],[-143,-444],[-97,-438]]] };
  if (typeof ZH2_BRG !== 'undefined') LIMMAT.polys.push(ZH2_BRG.water.map(([x, z]) => [x / 100, z / 100]));
  if (typeof ZH2_QUAY !== 'undefined') for (const pg of ZH2_QUAY.water) LIMMAT.polys.push(pg.map(([x, z]) => [x / 100, z / 100])); // up to the quays' walls
  // through the Platte the route runs between the tram tracks, between the two platforms (zh2Platte): the traced line's points
  // from..to (D.route's indices) are swapped for these, each at the height of the traced line where it lies nearest; the traced
  // line itself (ZH2.line) stays as it was, so everything placed by its metres stays put
  const GATE = { from: 10, to: 12, pts: [[651.9, -257.6], [647.0, -245.4], [640.4, -236.0], [632.2, -227.0], [622.5, -216.9], [613.6, -209.6], [602.5, -207.6]] };
  const yNear = (RT, x, z) => { let b = 1e9, y = RT[0][2]; for (let i = 0; i + 1 < RT.length; i++) { const a = RT[i], c = RT[i + 1], dx = c[0] - a[0], dz = c[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); if (d < b) { b = d; y = a[2] + (c[2] - a[2]) * t; } } return y; }; // the traced line's height where it lies nearest
  const gatePath = (RT) => { const yAt = (x, z) => yNear(RT, x, z);
    return RT.slice(0, GATE.from).concat(GATE.pts.map(([x, z]) => [x, z, yAt(x, z)]), RT.slice(GATE.to + 1)); };
  // the start's hairpin (the Gloriarank): its outer track is the Flexity's, coming down through it as you take it (zh2StartFlexity),
  // so the route keeps off it, nearer the apex: the traced line's points from..to (D.route's indices) are swapped for these (every
  // 4 m from 12 m after the start to 140 m), each at the traced line's height where it lies nearest. From where it crosses the outer
  // track the line runs straight for the turn-in, 4-5.7 m off the track's middle (it swung out to 1.9-2.9 m off it), round the
  // turn up to 3.3 m nearer the inner kerb (3.3-4.9 m off it, was 7.1-8.6) and back onto the old line down the leg (2.9 m off the
  // inner kerb at the closest). The stage's metres after it are 5.4 m shorter (ZH2UZ's trig and cross moved with them); the traced
  // line (ZH2.line) stays as it was, so everything placed by its metres stays put
  const HAIRPIN = { from: 1, to: 5, pts: [[691.98, -467.15], [688.55, -465.08], [685.04, -463.07], [681.31, -461.31], [677.41, -460.31], [673.4, -460.09], [669.39, -460.41], [665.48, -461.03], [661.55, -461.76], [657.61, -462.42], [653.6, -462.83], [649.81, -462.78], [646.06, -462.32], [642.54, -461.47], [639.54, -460.11], [637.04, -458.04], [635.06, -455.53], [633.72, -452.77], [633.05, -449.78], [632.96, -446.26], [633.29, -442.46], [633.97, -438.59], [634.97, -434.74], [636.24, -430.95], [637.71, -427.24], [639.45, -423.66], [641.44, -420.2], [643.61, -416.84], [645.88, -413.55], [648.21, -410.3], [650.58, -407.08], [652.95, -403.86], [655.28, -400.61]] };
  const hairPath = (RT) => RT.slice(0, HAIRPIN.from).concat(HAIRPIN.pts.map(([x, z]) => [x, z, yNear(RT, x, z)]), RT.slice(HAIRPIN.to + 1));
  // Tannenstrasse, from the corner off Rämistrasse (by the ML) to the turn into Leonhardstrasse: the Flexity comes up it towards
  // you on the eastbound track, on your left (zh2TramTannenUp), so the route keeps right, off its track: the traced line's points
  // strictly between from and to (the corner's exit and the cut) are swapped for these, each
  // at the traced line's height where it lies nearest. Along the tram island (the westbound stop) the line runs just left of it,
  // 0.4-1.1 m right of the westbound track's middle; past the island it eases out to about 2 m right of it (the kerb is 5-7 m
  // beyond the track there), so it comes to the left turn from the right (it wove from 1.4 m right of the track to 0.4 m left of
  // it). The tram's track is 3.3-5 m to the line's left
  const TANN = { from: [295.96, -475.09], to: [183.62, -405.45], pts: [[275.99, -473.91], [267.34, -471.43], [259.68, -469.11], [252.04, -466.74], [244.4, -464.37], [236.72, -462.1],
    [229.0, -459.97], [221.28, -457.84], [213.6, -455.61], [205.94, -453.29], [198.31, -450.87], [190.7, -448.41],
    // Start turning before the cycle lane. One continuous left between the survey kerbs into the cut.
    [184.4, -446.1], [179.0, -442.4], [176.1, -437.2], [175.65, -431.4], [176.94, -425.2], [178.94, -418.6], [181.27, -412.0]] };
  const nearest = (pts, [x, z]) => pts.reduce((b, p, k) => Math.hypot(p[0] - x, p[1] - z) < Math.hypot(pts[b][0] - x, pts[b][1] - z) ? k : b, 0);
  const tannPath = (RT) => {
    const a = nearest(RT, TANN.from), b = nearest(RT, TANN.to);
    return RT.slice(0, a + 1).concat(TANN.pts.map(([x, z]) => [x, z, yNear(RT, x, z)]), RT.slice(b)); };
  // the hairpin at Central, under the Polybahn's truss and round its valley station: a Flexity comes in from Seilergraben on the
  // outside of it as you take it (zh2CentralTrams' `in`), so the route keeps in, off its track: the traced line's points strictly
  // between from and to are swapped for these (every 4 m), each at the traced line's height where it lies nearest. The line runs
  // 6 m off the track's middle at the closest (it was 3.5), up to 2.7 m nearer the station, its tightest radius 14.6 m (16.3
  // before). The stage's metres after it are 4.5 m shorter
  const CENTRAL = { from: [20, -376], to: [-21.5, -403], pts: [[20.49, -382.64], [20.56, -386.57], [20.36, -390.48], [19.85, -394.34], [18.99, -398.15], [17.76, -401.84], [16.16, -405.35],
    [14.21, -408.6], [11.92, -411.49], [9.31, -413.89], [6.43, -415.7], [3.31, -416.84], [0.02, -417.25], [-3.37, -416.92], [-6.79, -415.85], [-10.16, -414.13], [-13.4, -411.82], [-16.45, -409.07], [-19.22, -406.01]] };
  const ctrPath = (RT) => {
    const a = nearest(RT, CENTRAL.from), b = nearest(RT, CENTRAL.to);
    return RT.slice(0, a + 1).concat(CENTRAL.pts.map(([x, z]) => [x, z, yNear(RT, x, z)]), RT.slice(b)); };
  // Use the first left off the bridge, sweep through the filled cut, then the first right.
  // The last two points lie on Beatenplatz's straight. b_stage places the timing gate 14 m beyond them.
  const finishPath = (path) => {
    const last = nearest(path, [-164.04, -426.35]); // west end of the bridge, before the old right turn
    const home = [[-171, -426.7], [-178, -426.1], [-184.3, -423.8], [-189.3, -419.5], [-192.5, -413.9],
      [-193.9, -407.2], [-193.7, -400], [-191.5, -383], [-188.3, -365], [-185.7, -350], [-184.8, -343],
      [-185.1, -337.6], [-186.8, -332.8], [-190.2, -328.9], [-195.1, -326.1], [-200.4, -324.85], [-205.7, -323.6]];
    return path.slice(0, last + 1).concat(home.map(([x, z]) => [x, z, at(x, z)]));
  };
  const path = [START.at].concat(hairPath(gatePath(tannPath(finishPath(ctrPath(RT))))));
  // Ease the small dogleg over the brow. Use the existing path on both sides and sample the new ground
  // between them. The crest call below is at 1180 race metres (1176 on the original survey line).
  const from = nearest(path, line.at(ZH2K.s1)), to = nearest(path, line.at(1257));
  const [ax, az] = path[from], [bx, bz] = path[to];
  for (let i = from + 1; i < to; i++) {
    const z = path[i][1], x = lerp(ax, bx, (z - az) / (bz - az));
    path[i] = [x, z, at(x, z)];
  }

  // Resurface the full racing width in world space. At hairpins two adjacent vertices can
  // project onto different legs of the road. Fit one local plane per vertex from all nearby
  // samples instead. This keeps the grade and crossfall without a seam on the inside line.
  const cells = new Map(), radius = 16;
  const pavement = (x, z) => {
    const y = at(x, z);
    // Carry the surveyed slope of the separate bridge deck onto both approaches.
    // Sampling the terrain alone here would pull the tarmac down towards the river bed.
    if (z > -395 || x < -172 || x > -59) return y;
    return lerp(y, 3 + (x + 83) * 0.00625, smoothstep(-172, -155, x) * (1 - smoothstep(-82, -59, x)));
  };
  const sample = (x, z, y, step, centre) => {
    if (!Number.isFinite(y)) return;
    const u = (x - D.x0) / cs, v = (z - D.z0) / cs;
    for (let j = Math.ceil(v - radius / cs); j <= v + radius / cs; j++)
      for (let i = Math.ceil(u - radius / cs); i <= u + radius / cs; i++) {
        const a = (u - i) * cs, b = (v - j) * cs, d2 = a * a + b * b;
        if (d2 >= radius * radius) continue;
        const id = j * nx + i, w = step * (1 - d2 / (radius * radius)) ** 4;
        let p = cells.get(id);
        if (!p) cells.set(id, p = { d2: Infinity, w: 0, x: 0, z: 0, y: 0, xx: 0, xz: 0, zz: 0, xy: 0, zy: 0 });
        if (centre) p.d2 = Math.min(p.d2, d2);
        p.w += w; p.x += w * a; p.z += w * b; p.y += w * y;
        p.xx += w * a * a; p.xz += w * a * b; p.zz += w * b * b;
        p.xy += w * a * y; p.zy += w * b * y;
      }
  };
  const road = path.concat([[-250, -313.15]]); // include the braking area beyond the finish
  for (let k = 1; k < road.length; k++) {
    const [x0, z0] = road[k - 1], [x1, z1] = road[k], len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(len / cs), dx = (x1 - x0) / len, dz = (z1 - z0) / len;
    for (let i = 0; i < n; i++) {
      const s = len * (i + 0.5) / n, x = x0 + dx * s, z = z0 + dz * s, y = pavement(x, z);
      sample(x, z, y, len / n, true);
      for (const l of [-2.5, 2.5]) {
        const a = x + l * dz, b = z - l * dx, h = pavement(a, b);
        if (Math.abs(h - y) < 0.25) sample(a, b, h, len / n, false);
      }
    }
  }
  for (const [id, p] of cells) {
    if (p.d2 >= 121 || !Number.isFinite(grid[id])) continue;
    // Solve the weighted least squares equations about the sample centroid.
    const xx = p.xx - p.x * p.x / p.w, zz = p.zz - p.z * p.z / p.w, xz = p.xz - p.x * p.z / p.w;
    const xy = p.xy - p.x * p.y / p.w, zy = p.zy - p.z * p.y / p.w, det = xx * zz - xz * xz;
    if (det < 1e-6) continue;
    const dx = (xy * zz - zy * xz) / det, dz = (zy * xx - xy * xz) / det;
    const y = (p.y - dx * p.x - dz * p.z) / p.w;
    if (Math.abs(y - grid[id]) > 1.25) continue; // leave walls and the river intact
    grid[id] = lerp(grid[id], y, 1 - smoothstep(8, 11, Math.sqrt(p.d2)));
  }
  // The ETH Link exit. Carry the uphill grade to the lip, then drop away onto the long downhill.
  // Measure along a single tangent across the old dogleg so both sides of the car take off together.
  const [cx, cz, tx, tz] = line.fr(1176);
  editGround(200, -308, 260, -235, (x, z, y) => {
    const u = ((x - cx) * tx + (z - cz) * tz) / 20;
    const across = Math.abs((x - cx) * tz - (z - cz) * tx);
    return Math.abs(u) >= 1 ? y : y + 1.33 * (1 - u * u) ** 2 * (1 - smoothstep(6, 13, across));
  });

  return {
    at, at0, grid, line, loop, LANES, STAIR, FORE, smooth: SM, HAIRPIN, TANN,
    LINE: { w: 0.35, lift: 0.2, col: '#f08a1c', run: '#9a9a96' }, // the route's line: half-width, height over the ground, colour (the run-out grey)
    SKID: { factor: 8, units: 800, opacity: 0.4, lift: 0.16 }, // skid marks here (W.skid, applyEnv in g_game): drawn over the street layers (ZH2C.offset) and the route's line, which hid them; units: about 0.3 m of depth from the game camera, what it takes to clear the line's lift. Darker than elsewhere, the asphalt is dark
    // retaining walls: a step of rise m or more between two neighbouring grid points is a wall, solid from under m below its
    // foot to clear m below its top; neighbours along it join into one collider while their feet and tops stay within
    // join m, at most run points long
    WALL: { rise: 0.8, under: 1, clear: 0.25, join: 0.6, run: 8 },
    // the walled streets' walls (zh2Lanes): where the floor ends (the first point beside the line lift m above it, looked
    // for out to reach m), at most cone m further out per metre along the line than the nearest such end, a box thick m
    // thick each way, its solid top clear m under the highest ground back m behind it; zh2Walls leaves out its own steps
    // within gap m of them, and elsewhere within off m of the line (on the route's own road)
    LANE_W: { lift: 0.15, reach: 7, cone: 0.25, back: 3, thick: 1, gap: 0.3, off: 2.5 },
    // the buildings: walls reach sink m below the ground under them; a footprint edge is a collider half thick m thick,
    // inside the wall, solid up to clear m under the building's top (their looks: tools/zh2_city.py)
    BLD: { sink: 0.6, thick: 0.3, clear: 0.3 },
    def: {
      id: 'zurich2', name: 'Zürich · Beatenplatz', mode: 'rally', biome: 'zurich', seed: 4114, tod: 0, weather: 'clear', lab: true, noBoard: true, noGhost: true,
      // its own light by day (e_render's profiles): the zurich biome's strong sky fill (Rämistrasse's) washed out every shadow but the
      // tall buildings' at the start; a stronger sun and less fill, the same brightness, so trees, lamps, walls and houses all cast them
      light: { day: { sun: 1.25, hemi: 0.9, bounceK: 0.35, exp: 1.1 } },
      blurb: 'Follow the orange line from the GLC past ETH. Keep straight over the jump after the tunnel, then brake for the descent to Central. Take the first left off Bahnhofbrücke and the first right into Beatenplatz.',
      gen: { dem: { cs, reach: 150, at, lid: zh2Lids() }, path, startIdx: START.idx, startCrowd: [], landmarks: 'zurich2', half: 5, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 0, runout: 68, groupB: false, copses: false, // no hairpin copse (c_world): the city's own kerbs, walls and buildings line the hairpin
        // steep faces (the retaining walls) in stone
        at: { paintedGates: true, finishGate: 5, crests: [1180], surf: [[0, 'tarmac']], water: { y: LIMMAT.y, bed: LIMMAT.bed, polys: LIMMAT.polys, color: '#3f7f92', spec: '#5d8a96', msg: 'Into the Limmat' }, rockFaces: { from: 0.72, full: 0.5, cols: ['#9c968a', '#8a857b', '#a8a397'] } } } },
  };
})();
// where Ctrl+1 starts a run on this map (LAB.spot in gl_lab), metres along the road: on Seilergraben's straight along the
// Zentralbibliothek, 80 m before Central's trams' trigger (ZH2CC.trig) and about 130 m before the left into Mühlegasse
ZH2.def.spots = [{ key: 'Digit1', s: 1570 }];
const LAB_STAGES = [ZH2.def]; // maps that show only in the Lab tab (gl_lab)

// the map: the walled streets' walls and the retaining walls, the 3D model's buildings, the city from OpenStreetMap (zh2City), then the route as a line on the ground over it
LANDMARKS.zurich2 = (c) => { c.W.skid = ZH2.SKID; c.gy = zh2SgGy(c.gy); zh2Water(c); const M = new CityMesh(); zh2Lanes(c); zh2Walls(c); zh2Buildings(c); zh2CityModel(c); zh2HbModel(c); zh2Terrasse(c, M); const lift = zh2City(c, M); for (const m of M.meshes()) c.W.group.add(m); zh2Lindenhof(c); zh2Parapets(c); zh2Line(c); zh2Finish(c); zh2DrawOrder(c.W);
  if (lift) { const st = c.st, h0 = st.heightAt; st.heightAt = (x, z, h) => h0(x, z, h) + lift(x, z); } }; // the Platte's platforms: a car drives up onto them (zh2PlatLift)
// something the car can drive under off the route (W.decks fade by the route's road samples): its materials fade while the car
// (the one the camera follows, flCarPos) stands where under(x, z) holds, lower than 2.5 m under y, as layersStep fades a deck
function zh2FadeAt(c, mats, under, y) {
  const W = c.W; let k = 1; (W.steps || (W.steps = [])).push((dt) => {
    const p = flCarPos(); if (!p) return; const u = p.y < y - 2.5 && under(p.x, p.z);
    k = damp(k, u ? 0.2 : 1, u ? 6 : 3, dt || 0); for (const m of mats) { m.opacity = k; m.depthWrite = k > 0.97; } });
}
// the Lindenhofstrasse bridge over Uraniastrasse (ZH2LB), on the route's old loop (ZH2.loop): scenery since the route went
// down Werdmühlestrasse instead (2026-12-12), its streets still open to drive. A car on the deck or level with it stands on it
// (st.heightAt for a car, which asks with its road sample: the terrain model has the street below there; by your car's own
// height, as the highway's ramps, g9t_traffic, since the road samples are the route's, which no longer comes here); everything
// else (a car on Uraniastrasse, the scenery) stands on the ground. The deck: the slab, asphalt between kerbs, raised
// pavements, a concrete upstand with a steel railing on each side (solid only at the deck's height, so the street below drives
// on under them), two lamps; it fades while the car is on Uraniastrasse under it (zh2FadeAt). The abutments at each end of the
// span: concrete over the step ABUT leaves in the ground
function zh2Lindenhof(c) {
  const B = ZH2LB, st = c.st, ln = ZH2.loop, gy = c.gy; if (!(ln.s1 > B.s1)) return;
  // the deck's box (a margin round it), then where a point lies on the deck: its height there, or -Infinity off it
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (let s = B.s0; s <= B.s1; s += 1) { const [x, z] = ln.at(s); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  const M = B.half + 2; bx0 -= M; bx1 += M; bz0 -= M; bz1 += M;
  const deck = (x, z) => { if (x < bx0 || x > bx1 || z < bz0 || z > bz1) return -Infinity; const q = ln.along(x, z, B.s0 - 4, B.s1 + 4);
    if (!q || q.s < B.s0 || q.s > B.s1 || Math.abs(q.l) > B.half + 0.35) return -Infinity; return B.y(q.s) + (Math.abs(q.l) > B.road + 0.25 ? B.kerb : 0); };
  // for a car (a hint) near your car while your car is no more than 1.5 m under the deck there: on it, or coming onto it from a street at its height
  const on = (x, z, h) => { const A = G.car; if (h == null || !A || Math.abs(A.x - x) > 6 || Math.abs(A.z - z) > 6) return -Infinity; const y = deck(x, z); return A.y > y - 1.5 ? y : -Infinity; };
  { const h0 = st.heightAt; st.heightAt = (x, z, h) => { const g = h0(x, z, h), d = on(x, z, h); return d > g ? d : g; }; }
  const FB = new Batch(), P2 = (s, l) => { const [x, z, dx, dz] = ln.at(s); return [x - dz * l, z + dx * l, Math.atan2(dx, dz)]; };
  const fadd = (pr, s, l, y, sx, sy, sz, cl) => { const [x, z, yw] = P2(s, l); FB.add(pr, mkMat(x, y, z, yw, sx, sy, sz), col(cl)); };
  const conc = '#a9a69d', concD = '#8f8c84', asph = '#55585b', walk = '#b4b1a8', kerbC = '#cfccc3', steel = '#3d4a46';
  for (let s = B.s0; s < B.s1; s += 1) { const m = s + 0.5, y = B.y(m), L = 1.02;
    fadd(P.box, m, 0, y - B.thick, 2 * (B.half + 0.35), B.thick - 0.04, L, conc); // the slab (its sides the fascia)
    fadd(P.box, m, 0, y - 0.06, 2 * B.road, 0.06, L, asph);
    for (const sd of [-1, 1]) {
      fadd(P.box, m, sd * (B.road + 0.12), y - 0.06, 0.24, 0.07 + B.kerb, L, kerbC); // the kerb
      fadd(P.box, m, sd * (B.road + 0.24 + B.half) / 2, y - 0.06, B.half - B.road - 0.24, 0.06 + B.kerb, L, walk); // the pavement
      fadd(P.box, m, sd * (B.half + 0.17), y - 0.06, 0.35, 0.42 + B.kerb, L, concD); // the upstand
      fadd(P.box, m, sd * (B.half + 0.17), y + 0.36 + B.kerb + B.rail - 0.42 - 0.06, 0.07, 0.06, L, steel); // the railing's top rail
      fadd(P.box, m, sd * (B.half + 0.17), y + 0.36 + B.kerb + 0.35, 0.04, 0.04, L, steel); // its middle rail
      if (Math.round(s) % 2 === 0) fadd(P.box, m, sd * (B.half + 0.17), y + 0.36 + B.kerb, 0.06, B.rail - 0.42, 0.06, steel); // a post
    }
  }
  for (const s of [2956, 2981]) { const y = B.y(s) + B.kerb, l = B.half - 0.6; // street lamps on the east pavement, their arms over the road
    fadd(P.cyl8, s, l, y, 0.08, 6, 0.08, '#4a4e50'); fadd(P.box, s, l - 0.9, y + 5.85, 1.8, 0.08, 0.1, '#4a4e50'); fadd(P.box, s, l - 1.8, y + 5.7, 0.5, 0.16, 0.3, '#2f3335'); }
  const mat = MAT.vc.clone(); mat.transparent = true;
  const group = new THREE.Group(), body = new THREE.Mesh(FB.geometry(), mat); body.castShadow = true; body.receiveShadow = true; group.add(body); c.W.group.add(group);
  zh2FadeAt(c, [mat], (x, z) => deck(x, z) > -Infinity, B.y0);
  // the parapets: solid from just under the deck to over the railing, so a car on Uraniastrasse drives on under them
  for (let s = B.s0 + 2; s < B.s1; s += 4) { const y = B.y(s); for (const sd of [-1, 1]) { const [x, z, yw] = P2(s, sd * (B.half + 0.2)); c.addBox(x, z, 0.22, 2.05, yw, 'wall', [y - 0.6, y + B.rail + 0.5]); } }
  // the abutments: concrete from the street up to the slab across the bridge's width, solid only below the slab
  const T = flTools(c);
  for (const [s, sg] of [[B.a, -1], [B.b, 1]]) { const sm = s + sg * 0.3, y = B.y(s) - B.thick, [x, z, yw] = P2(sm, 0); let g = 1e9; for (let l = -B.half; l <= B.half; l += 1) { const [px, pz] = P2(sm - sg * 0.8, l); g = Math.min(g, gy(px, pz)); }
    T.add(P.box, x, g - 0.5, z, yw, 2 * (B.half + 0.6), y - g + 0.5, 0.6, conc); c.addBox(x, z, B.half + 0.6, 0.3, yw, 'wall', [g - 1, y - 0.1]); }
}
// parapets where the ground drops beside the street (the terrain model is bare earth: what stands at the street's level beside
// it, a ramp's deck or a wall's top, isn't in it, and a car running wide fell 4 m): from s0 to s1 m along the traced line, l m
// beside it (negative: left), a concrete wall from the low ground to up m over the street with a steel railing rail m high
// on it, solid from the low ground to over the railing (the street flat to it: FLATTEN in tools/zh2_terrain.js)
const ZH2PW = { up: 0.35, rail: 1.1, thick: 0.3, list: [
  { name: 'Bahnhofquai, over the open ramp of the northbound underpass', s0: 2356, s1: 2406, l: -2.6 },
  { name: 'Oetenbachgasse, over the Urania car park’s ramp', s0: 3088, s1: 3128, l: -2.6, loop: true }, // on the route's old loop (ZH2.loop, its metres)
] };
function zh2Parapets(c) {
  const T = flTools(c), gy = c.gy, PW = ZH2PW, conc = '#a9a69d', steel = '#3d4a46';
  for (const W of PW.list) { const sd = Math.sign(W.l), ln = W.loop ? ZH2.loop : ZH2.line; if (W.loop && !(ln.s1 > W.s1)) continue;
    for (let s = W.s0; s < W.s1; s += 1) {
      const m = s + 0.5, [x0, z0, dx, dz] = ln.at(m), at = (l) => [x0 - dz * l, z0 + dx * l], yw = Math.atan2(dx, dz);
      const top = gy(...at(W.l - sd * 0.5)), low = Math.min(top, gy(...at(W.l + sd * 0.6)), gy(...at(W.l + sd * 1.6))), [x, z] = at(W.l + sd * PW.thick / 2), y = top + PW.up;
      T.add(P.box, x, low - 0.3, z, yw, PW.thick, y - low + 0.3, 1.02, conc);
      T.add(P.box, x, y + PW.rail - 0.06, z, yw, 0.07, 0.06, 1.02, steel); T.add(P.box, x, y + PW.rail * 0.5, z, yw, 0.04, 0.04, 1.02, steel); // the top and middle rails
      if (s % 2 === 0) { T.add(P.box, x, y, z, yw, 0.06, PW.rail, 0.06, steel); c.addBox(x, z, PW.thick / 2 + 0.05, 1.05, yw, 'wall', [low - 1, y + PW.rail + 0.3]); } // a post; solid
    } }
}
// the Alfred Escher fountain (tools/zh2_hb.py's escher placement in ZH2_HB): [x, y, z] of its foot, or null
function zh2Escher() {
  if (typeof ZH2_HB === 'undefined' || !ZH2_HB.put || !ZH2_HB.put.escher) return null;
  const t = atob(ZH2_HB.put.escher), r = (k) => { const v = t.charCodeAt(2 * k) | (t.charCodeAt(2 * k + 1) << 8); return v > 32767 ? v - 65536 : v; }, o = ZH2_HB.o;
  return [o[0] + r(0) / 100, o[1] + r(1) / 100, o[2] + r(2) / 100];
}
// Bahnhofbrücke 1, the Globusprovisorium. The north canopy overhangs the storefront by
// 1.85 m. Both roof signs share three extrusions, including the deeper orange overlap.
function zh2Coop(c, T) {
  const co = new THREE.Shape(), op = new THREE.Shape(), overlap = new THREE.Shape();
  co.moveTo(83, -7);
  co.bezierCurveTo(45, 12, 0, -8, 0, -43);
  co.bezierCurveTo(0, -87, 58, -101, 91, -67);
  co.bezierCurveTo(109, -89, 152, -92, 177.5, -73);
  co.bezierCurveTo(156, -57, 156, -29, 177.5, -13);
  co.bezierCurveTo(142, 13, 73, -3, 83, -54);
  co.bezierCurveTo(65, -76, 33, -68, 33, -43);
  co.bezierCurveTo(33, -24, 51, -15, 72, -24);
  co.closePath();
  op.moveTo(177.5, -13);
  op.bezierCurveTo(200, 5, 240, 3, 262, -16);
  op.lineTo(262, -4); op.lineTo(288, -4); op.lineTo(288, -14);
  op.bezierCurveTo(313, 11, 366, -2, 366, -43);
  op.bezierCurveTo(366, -86, 314, -97, 288, -72);
  op.lineTo(288, -110); op.lineTo(262, -110); op.lineTo(262, -70);
  op.bezierCurveTo(239, -89, 201, -91, 177.5, -73);
  op.bezierCurveTo(199, -57, 199, -29, 177.5, -13);
  overlap.moveTo(177.5, -13);
  overlap.bezierCurveTo(156, -29, 156, -57, 177.5, -73);
  overlap.bezierCurveTo(199, -57, 199, -29, 177.5, -13);
  for (const x of [136, 219, 311]) {
    const hole = new THREE.Path();
    hole.absellipse(x, -43, 23.5, 23.5, 0, TAU, false);
    (x === 136 ? co : op).holes.push(hole);
  }
  const letter = (shape, colour, edge, depth) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 1, bevelSize: 0.8, bevelSegments: 2, curveSegments: 10 });
    geo.translate(-183, 55, -depth / 2); geo.scale(0.025, 0.025, 0.025);
    const face = new THREE.MeshLambertMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.34 });
    return new THREE.Mesh(geo, [face, new THREE.MeshLambertMaterial({ color: edge })]);
  };
  const parts = [letter(co, '#e65c08', '#9b340d', 16), letter(op, '#f59b00', '#bb5908', 16),
    letter(overlap, '#be470b', '#943309', 18)];
  const sign = (x, z, yaw) => {
    const frame = new THREE.Group();
    frame.position.set(x, 11.84, z); frame.rotation.y = yaw; c.W.group.add(frame);
    for (const part of parts) {
      const m = part.clone(); m.castShadow = m.receiveShadow = true; frame.add(m);
    }
    const box = (u, v, y, w, h, d, colour) => {
      const [a, b] = T.at(x, z, yaw, u, v); T.add(P.box, a, y, b, yaw, w, h, d, colour);
    };
    box(-0.33, 0, 10.24, 9.35, 0.12, 0.18, '#42484b');
    for (const v of [-3.4, -1.2, 1.1, 3.8]) {
      box(-0.33, v, 10.43, 0.12, 1.48, 0.15, '#555a5c');
      box(-0.24, v, 11.15, 0.12, 0.12, 0.28, '#555a5c');
    }
  };
  sign(-158.7, -413.85, Math.PI);
  sign(-141.32, -408.2, 1.522);
  // Glazed shopfront and recessed sliding doors below the projecting roof.
  // Keep the shop plinth under the canopy, clear of the sloping quay.
  T.add(P.box, -151.5, 2.47, -413.25, 0, 19, 0.24, 1.6, '#77797a');
  T.add(P.box, -158.7, 2.25, -412.54, 0, 31.8, 3.8, 0.36, '#354650');
  for (let j = -8; j <= 8; j++) {
    const x = -158.7 + j * 1.84;
    T.add(P.box, x, 2.53, -412.76, 0, 1.74, 3.12, 0.08, Math.abs(j) <= 1 ? '#21333b' : '#617986');
    T.add(P.box, x - 0.89, 2.53, -412.83, 0, 0.08, 3.47, 0.09, '#a8afb0');
    T.add(P.box, x, 5.68, -412.78, 0, 1.74, 0.13, 0.09, '#ffce88');
  }
  T.add(P.box, -158.7, 6, -413.18, 0, 32.2, 0.28, 1.94, '#43494c');
  T.add(P.box, -158.7, 6.23, -414.13, 0, 32.2, 0.10, 0.08, '#dcd9cd');
}

// Blue and white crowd rails on the ETH forecourt, along Bahnhofquai and at the last right.
// Follow the pavement, keeping the junctions, crossing and gate clear.
function zh2Spectators(c, T) {
  const st = c.st, r = c.R.f;
  for (const [start, end, offset] of [[762, 796, 12], [2368, 2394, 7], [2414, 2438, -7]]) {
    const side = Math.sign(offset), pt = (s, d = 0) => st.posAt(s / DS, side, Math.abs(offset) + d);
    for (let s = start; s < end; s += 2) {
      const [ax, az] = pt(s), [bx, bz] = pt(s + 2);
      const x = (ax + bx) / 2, z = (az + bz) / 2, y = c.gy(x, z);
      const h = Math.atan2(bx - ax, bz - az), len = Math.hypot(bx - ax, bz - az);
      T.add(P.box, x, y + 0.21, z, h, 0.19, 0.77, len, (s - start) % 4 ? '#f6f6ef' : '#1473b3');
      T.add(P.box, ax, c.gy(ax, az), az, h, 0.26, 1.06, 0.12, '#555c62');
      T.add(P.box, x, y + 0.98, z, h, 0.22, 0.08, len, '#e8e6db');
      c.addBox(x, z, 0.12, len / 2, h, 'wall', [y - 0.3, y + 1.06]);
      for (let j = 0; j < 3; j++) if (r() < 0.73) {
        const [px, pz] = pt(s + (j + 0.5) * 2 / 3, 0.62 + r() * 0.72);
        zh2Person(T, r, px, c.gy(px, pz), pz, h - side * Math.PI / 2 + r() - 0.5);
      }
    }
  }
}

// Two yielding nets catch cars before the buildings across the square.
function zh2Finish(c) {
  const st = c.st, i = st.finishIdx, T = flTools(c), yaw = st.H[i], dx = Math.sin(yaw), dz = Math.cos(yaw);
  const pt = (u, v) => [st.X[i] + dx * u - dz * v, st.Z[i] + dz * u + dx * v];
  const nets = c.W.nets || (c.W.nets = []);
  for (const u of [31, 37]) {
    const [ax, az] = pt(u, -6), [bx, bz] = pt(u, 6), [mx, mz] = pt(u, 0), y = c.gy(mx, mz);
    nets.push({ ax, az, bx, bz, nx: -dx, nz: -dz, mx, mz, ext: 6, y, t: 0 });
    for (let v = -6; v <= 6; v += 2) { const [x, z] = pt(u, v); T.add(P.box, x, y, z, yaw, 0.1, 2.2, 0.1, '#535658'); }
    for (let h = 0.25; h < 2.2; h += 0.3) T.add(P.box, mx, y + h, mz, yaw, 12, 0.05, 0.04, '#f08a1c');
  }
}
// The order the ground is drawn in, for speed only (the picture is the same in any order: every layer writes depth and
// wins by its polygon offset). By default three draws by material, so the terrain went first and every street, pavement,
// lawn and marking was shaded again over it, each pixel with its shadow lookups. Now what stands on the ground (buildings,
// scenery, cars: renderOrder 0) goes first, then the layers from the top one down (the most negative offset first), then
// the terrain: the depth test throws out what lies under a layer before it is shaded (about a quarter of the frame).
function zh2DrawOrder(W) {
  W.group.traverse(o => {
    if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m.customProgramCacheKey && m.customProgramCacheKey() === 'zh2grass') o.renderOrder = 3; // the terrain (zh2GrassMat)
    else if (m.polygonOffset && !m.transparent && m.depthWrite && o.renderOrder === 0) o.renderOrder = 2 + m.polygonOffsetUnits / 100; // -12 (the route's line) first
  });
}
// the route as a line on the ground: orange from start to finish, grey on the run-out
function zh2Line(c) {
  const { W, st, N } = c, L = ZH2.LINE, pos = [], cols = [], oc = col(L.col), rc = col(L.run);
  const edge = (i, side) => { const [x, z] = st.posAt(i, side, L.w); return [x, st.heightAt(x, z) + L.lift, z]; };
  const margin = j => j === st.startIdx ? 0.24 : j === st.finishIdx ? 0.52 : 0;
  const end = Math.min(N - 1, st.finishIdx + Math.floor(30 / DS)); // end just before the catch nets
  for (let i = 0; i < end; i++) {
    const a = i + margin(i) / DS, b = i + 1 - margin(i + 1) / DS;
    const a0 = edge(a, -1), a1 = edge(a, 1), b0 = edge(b, -1), b1 = edge(b, 1), k = i >= st.finishIdx ? rc : oc;
    pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    for (let q = 0; q < 6; q++) cols.push(k.r, k.g, k.b);
  }
  // face up: if the first triangle's normal points down, turn every triangle round
  const ux = pos[3] - pos[0], uz = pos[5] - pos[2], vx = pos[6] - pos[0], vz = pos[8] - pos[2];
  if (uz * vx - ux * vz < 0) for (let k = 0; k < pos.length; k += 9) for (let q = 0; q < 3; q++) { const t = pos[k + 3 + q]; pos[k + 3 + q] = pos[k + 6 + q]; pos[k + 6 + q] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x421b03, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 })); m.receiveShadow = true; W.group.add(m); // over the streets (c9 zh2City's layers)
}

// retaining walls: every step of WALL.rise or more between two neighbouring grid points, as box colliders over the step's
// upper half (from its middle to the higher point: the grid's smoothing spreads a wall over the whole step), joined along
// the wall
function zh2Walls(c) {
  const D = ZH2_DEM, g = ZH2.grid, nx = D.nx, nz = D.nz, cs = D.cs, WL = ZH2.WALL, WZ = zh2WallZone(), BZ = zh2BrgZone(), QZ = zh2QuayZone();
  const step = (a, b) => { const ha = g[a], hb = g[b]; if (ha !== ha || hb !== hb || Math.abs(hb - ha) < WL.rise) return null; return { lo: Math.min(ha, hb), hi: Math.max(ha, hb), up: hb > ha }; };
  let n = 0, off = 0;
  // dir 0: steps along x (between (i, j) and (i + 1, j)), joined along z; dir 1: steps along z, joined along x
  for (const dir of [0, 1]) {
    const A = dir ? nz - 1 : nx - 1, Bn = dir ? nx : nz;
    for (let a = 0; a < A; a++) {
      let run = null;
      const flush = () => {
        if (!run) return;
        const k = run.k1 - run.k0 + 1, mid = (run.k0 + run.k1) / 2, y = [run.lo - WL.under, run.hiMin - WL.clear];
        const across = (a + (run.up ? 0.75 : 0.25)) * cs;
        const bx = dir ? D.x0 + mid * cs : D.x0 + across, bz = dir ? D.z0 + across : D.z0 + mid * cs, hx = dir ? k * cs / 2 : cs / 4, hz = dir ? cs / 4 : k * cs / 2;
        run = null;
        if (zh2OnRoad(bx, bz, hx, hz) || zh2SgIn(bx, bz) || WZ && WZ.inside(bx, bz) || BZ && BZ.inside(bx, bz) || QZ && QZ.inside(bx, bz)) { off++; return; } // the route's road; under Seilergraben's east wall (zh2SgWall's own); the wall at Central (zh2Wall's own); the Bahnhofbrücke's abutments; the quays' walls
        c.addBox(bx, bz, hx, hz, 0, 'wall', y); n++;
      };
      for (let b = 0; b < Bn; b++) {
        const s = dir ? step(a * nx + b, (a + 1) * nx + b) : step(b * nx + a, b * nx + a + 1);
        if (s && run && s.up === run.up && b - run.k0 < WL.run && Math.max(run.loMax, s.lo) - Math.min(run.lo, s.lo) < WL.join && Math.max(run.hiMax, s.hi) - Math.min(run.hiMin, s.hi) < WL.join) {
          run.k1 = b; run.lo = Math.min(run.lo, s.lo); run.loMax = Math.max(run.loMax, s.lo); run.hiMin = Math.min(run.hiMin, s.hi); run.hiMax = Math.max(run.hiMax, s.hi); continue;
        }
        flush();
        if (s) run = { k0: b, k1: b, up: s.up, lo: s.lo, loMax: s.lo, hiMin: s.hi, hiMax: s.hi };
      }
      flush();
    }
  }
  ZH2.walls = n; ZH2.wallsOff = off;
}
// whether a box of zh2Walls (turned with the grid) reaches into the route's street: in a lane (ZH2.LANES) within gap of its
// wall or its floor's edge, elsewhere within off m of the line (a step of the grid there stands on the road itself)
function zh2OnRoad(x, z, hx, hz) {
  const LW = ZH2.LANE_W, LN = ZH2.LANES, ln = ZH2.line, q0 = ln.along(x, z);
  if (!q0 || q0.d > Math.hypot(hx, hz) + LW.reach + LW.thick) return false;
  for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) {
    const q = ln.along(x + u * hx, z + v * hz), C = LN.list.find(C => q.s >= C.s0 && q.s <= C.s1);
    if (!C) { if (q.d < LW.off) return true; continue; }
    const sd = q.l < 0 ? -1 : 1, inn = C.inner && C.inner[sd], w = inn ? inn[Math.round(q.s - C.s0)] : Infinity;
    if (Math.abs(q.l) < Math.min(w, C.cut && C.cut.over ? C.edge(q.s, sd) + C.walk(q.s, sd) : C.hw(q.s) + LN.margin) + LW.gap) return true;
  }
  return false;
}

// the walled streets' walls (ZH2.LANES, their floors laid out in ZH2): every metre along a lane, on each side, a box turned
// along the line where the street's floor ends (LANE_W), held to the nearest ends before and after it by at most cone m per
// metre, so it never stands on the slope behind and no corner of it pokes into the street; solid from WALL.under below the
// floor to WALL.clear under the top of the ground behind it, none where that rises less than WALL.rise (a car drives up it)
function zh2Lanes(c) {
  const LW = ZH2.LANE_W, WL = ZH2.WALL, ln = ZH2.line, at = ZH2.at, R = Math.ceil(LW.reach / LW.cone);
  let n = 0;
  for (const C of ZH2.LANES.list) {
    const N = Math.round(C.s1 - C.s0) + 1, P = [];
    if (C.cut && C.cut.over) { // its walls stand on the floor's edge, as one smooth line (zh2RbFace): a box every metre along the face
      const Fc = zh2RbFace(C); C.inner = {};
      for (const sd of [-1, 1]) { const { F, h, T } = Fc[sd], inn = new Float32Array(N).fill(Infinity);
        for (let k = 0; k < N; k++) { if (T[k] !== T[k]) continue; inn[k] = F[k]; const [x, z, dx, dz] = ln.fr(C.s0 + k), l = (F[k] + LW.thick) * sd;
          c.addBox(x - dz * l, z + dx * l, LW.thick, 0.6, Math.atan2(dx, dz), 'wall', [h[k] - WL.under, T[k] - WL.clear]); n++; }
        C.inner[sd] = inn; }
      continue; }
    for (let k = 0; k < N; k++) { const q = ln.at(C.s0 + k); P.push([q[0], q[1], q[2], q[3], at(q[0], q[1])]); }
    C.inner = {};
    for (const side of [-1, 1]) {
      const foot = new Float32Array(N).fill(Infinity), inn = new Float32Array(N).fill(Infinity);
      const pt = (k, l) => { const [x, z, dx, dz] = P[k]; return [x - dz * l * side, z + dx * l * side]; };
      for (let k = 0; k < N; k++) for (let l = 0; l <= LW.reach; l += 0.1) { const [x, z] = pt(k, l), y = at(x, z); if (y - P[k][4] > LW.lift) { foot[k] = l; break; } }
      for (let k = 0; k < N; k++) { let m = Infinity; for (let q = Math.max(0, k - R); q <= Math.min(N - 1, k + R); q++) m = Math.min(m, foot[q] + LW.cone * Math.abs(k - q)); inn[k] = m; }
      for (let k = 0; k < N; k++) {
        // The first two samples still face along Tannenstrasse. Their offsets cross
        // the open junction before the retaining wall starts on Leonhardstrasse.
        if (C.hall && side === -1 && k < 2) { inn[k] = Infinity; continue; }
        const l0 = inn[k], h = P[k][4]; if (!(l0 <= LW.reach) || h !== h) { inn[k] = Infinity; continue; }
        let top = -1e9; for (let l = l0; l <= l0 + LW.back; l += 0.5) { const [x, z] = pt(k, l), y = at(x, z); if (y === y) top = Math.max(top, y); }
        if (top - h < WL.rise) { inn[k] = Infinity; continue; }
        const [x, z] = pt(k, l0 + LW.thick);
        c.addBox(x, z, LW.thick, 0.6, Math.atan2(P[k][2], P[k][3]), 'wall', [h - WL.under, top - WL.clear]); n++;
      }
      C.inner[side] = inn;
    }
  }
  ZH2.laneWalls = n;
}
// a lane's walls where they stand on the floor's edge (a lane whose cut has over, ZH2.LANES' Künstlergasse; after the grid is laid):
// per metre from its s0 (index k) on each side the face's offset F (the floor's edge, C.edge), the floor's height h, and the top T
// where the ground behind rises ZH2RB.wall.rise or more over the floor, within the cut's stretch (else NaN): the highest ground on
// the deck (F to F + deck), smoothed over sig m, so the top runs as one line however the 2 m grid steps (none in a run shorter
// than run m); and the deck's depth behind the face, B
function zh2RbFace(C) {
  if (C.face) return C.face;
  const A = ZH2RB.wall, U = C.cut, ln = ZH2.line, at = ZH2.at, N = Math.round(C.s1 - C.s0) + 1, out = {}, r = Math.ceil(3 * A.sig);
  for (const sd of [-1, 1]) {
    const F = new Float32Array(N), h = new Float32Array(N), P = new Float32Array(N).fill(NaN), T = new Float32Array(N).fill(NaN);
    for (let k = 0; k < N; k++) { const s = C.s0 + k, [x, z, dx, dz] = ln.fr(s); F[k] = C.edge(s, sd); h[k] = C.floor[k];
      let m = -1e9; for (let l = F[k] + 0.3; l <= F[k] + A.deck + 0.01; l += 0.5) { const y = at(x - dz * l * sd, z + dx * l * sd); if (y === y && y > m) m = y; } if (m > -1e8) P[k] = m; }
    for (let k = 0; k < N; k++) { const s = C.s0 + k; if (s < U.from || s > U.to) continue;
      let t = 0, w = 0; for (let j = -r; j <= r; j++) { const q = k + j; if (q < 0 || q >= N || P[q] !== P[q]) continue; const g = Math.exp(-0.5 * (j / A.sig) ** 2); t += P[q] * g; w += g; }
      const v = w ? t / w + 0.03 : NaN; if (P[k] - h[k] >= A.rise) T[k] = Math.max(v, h[k] + A.rise); }
    for (let k = 0; k < N; k++) { if (T[k] !== T[k]) continue; let j = k; while (j + 1 < N && T[j + 1] === T[j + 1]) j++; if (j - k + 1 < A.run) for (let q = k; q <= j; q++) T[q] = NaN; k = j; } // no short runs
    // the deck's depth: out to where the ground behind, once up at the top, falls away a metre below it (a terrace lower down
    // behind the wall, the street past a corner), at least 2 m, the least of the metres either side (its back one even line)
    const B0 = new Float32Array(N).fill(A.deck), B = new Float32Array(N).fill(A.deck);
    for (let k = 0; k < N; k++) { if (T[k] !== T[k]) continue; const [x, z, dx, dz] = ln.fr(C.s0 + k); let up = false;
      for (let l = 0.3; l <= A.deck + 0.01; l += 0.5) { const y = at(x - dz * (F[k] + l) * sd, z + dx * (F[k] + l) * sd); if (!(y === y)) continue; if (y >= T[k] - 0.6) up = true; else if (up && y < T[k] - 1) { B0[k] = Math.max(2, l - 0.3); break; } } }
    for (let k = 0; k < N; k++) { if (T[k] !== T[k]) continue; let m = A.deck; for (let j = Math.max(0, k - 2); j <= Math.min(N - 1, k + 2); j++) if (T[j] === T[j]) m = Math.min(m, B0[j]); B[k] = m; }
    out[sd] = { F, h, T, B };
  }
  return (C.face = out);
}
// where x, z lies on the hairpin onto Seilergraben (ZH2RB, ZH2.LANES' Künstlergasse): 1 on its road, its pavements and the first
// metre behind them (the outside's hedge, the inside's bed), or a wall's coping and hedge, 2 on a wall's deck behind them, else 0
// (zh2City builds OpenStreetMap's steps, walls, hedges and furniture there quietly, and its trees on the first: their random
// numbers still drawn, so nothing else on the map moves)
function zh2RbZone() {
  const C = ZH2.LANES.list[1], Fc = zh2RbFace(C), ln = ZH2.line, A = ZH2RB.wall, m = 20; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = C.s0; s <= C.s1; s += 2) { const [x, z] = ln.at(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return (x, z) => { if (x < x0 - m || x > x1 + m || z < z0 - m || z > z1 + m) return 0; const q = ln.along(x, z, C.s0 - 2, C.s1 + 2); if (!q || q.s < C.s0 || q.s > C.s1) return 0;
    const sd = q.l < 0 ? -1 : 1, k = Math.round(q.s - C.s0), l = Math.abs(q.l), F = C.edge(q.s, sd);
    if (Fc[sd].T[k] === Fc[sd].T[k]) return l < F + A.hedge[1] + 0.6 ? 1 : l < F + Fc[sd].B[k] + 0.3 ? 2 : 0;
    const wk = C.walk(q.s, sd); return l < F + wk + (wk > 0 ? A.out.gap + A.out.d + 0.3 : 0.3) ? 1 : 0; };
}
// the planting round the hairpin onto Seilergraben (ZH2RB.green; zh2City calls it near the end, on its own random numbers, so
// nothing else moves): a bed behind the inside pavement with a tree every tree.gap m and shrubs between, shrubs and bushes on the
// walls' decks, trees, bushes and shrubs on the lawns inside the bend (off the paths, the buildings, the road and whatever is
// solid), the ground where the house stood (ZH2RB.gone) a garden, cars parked along the parking aisle into the inside lawn
function zh2RbGreen(c, H, corridor, RBZ) {
  const A = ZH2RB.green, { T, gy, ok, surfAt } = H, R = mulberry32(A.seed), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), st = c.st, ln = ZH2.line;
  const C = ZH2.LANES.list[1], Fc = zh2RbFace(C), W = ZH2RB.wall, N = Fc[1].F.length;
  const Q = (s, l) => { const [x, z, dx, dz] = ln.fr(s); return [x - dz * l, z + dx * l]; };
  const box = [1e9, 1e9, -1e9, -1e9]; for (let s = A.s0; s <= A.s1; s += 4) { const [x, z] = ln.at(s); box[0] = Math.min(box[0], x - A.reach); box[1] = Math.min(box[1], z - A.reach); box[2] = Math.max(box[2], x + A.reach); box[3] = Math.max(box[3], z + A.reach); }
  const inB = zh2Blds(H, box), gone = (ZH2.gone || []).map(f => ({ f, x: f.reduce((t, q) => t + q[0], 0) / f.length, z: f.reduce((t, q) => t + q[1], 0) / f.length }));
  const q = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, q)) {
    if (o.y0 !== undefined && (o.kind === 'wall' && o.t === 'b' && o.s === 0 && Math.min(o.hx, o.hz) === ZH2_DEM.cs / 4 || y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const ring = (x, z, r, f) => { for (let k = 0; k < 8; k++) if (f(x + Math.cos(k * TAU / 8) * r, z + Math.sin(k * TAU / 8) * r)) return true; return false; };
  const paved = (x, z) => !!surfAt(x, z) || inB(x, z) || !!RBZ(x, z);
  // inside the bend (the route's right, nearest to this stretch of it), or the house's ground
  const inGone = (x, z, m = 0) => gone.some(g => zhIn(x, z, g.f) || m && g.f.some((a, i) => zh2SegD(x, z, a, g.f[(i + 1) % g.f.length]) < m));
  const here = (x, z) => { if (!ok(x, z)) return false; if (inGone(x, z, 3)) return true; const p = ln.along(x, z, A.s0 - 2, A.s1 + 2);
    return !!p && p.l > 0 && p.s > A.s0 && p.s < A.s1 && p.d < A.reach && st.roadDist(x, z) > p.d - 2.5; };
  const free = (x, z, r, road) => here(x, z) && !paved(x, z) && !ring(x, z, r, paved) && !corridor(x, z, road) && !solid(x, z, r) && c.occFree(x, z, r);
  const n = { bed: 0, tree: 0, bush: 0, low: 0, deck: 0, car: 0 };
  // the bed behind the inside pavement
  let last = -1e9, lastS = -1e9;
  for (const [s, e0, e1, w0, w1, sd] of ZH2.rbWalk || []) { if (sd < 0) continue; // the outside's has a hedge behind it (zh2RbWalls)
    const a = Q(s, e0 + w0), b = Q(s + 1, e1 + w1), f = Q(s + 1, e1 + w1 + A.bed), pf = Q(s, e0 + w0 + A.bed), g = Q(s + 0.5, (e0 + e1 + w0 + w1) / 2 + A.bed / 2);
    if (!ok(f[0], f[1]) || surfAt(f[0], f[1]) || surfAt(g[0], g[1]) || inB(g[0], g[1]) || solid(g[0], g[1], 0.3)) continue;
    H.drape('plant', [a, b, f, pf]); n.bed++;
    if (s - last >= A.tree.gap && !solid(g[0], g[1], 1.0) && c.occFree(g[0], g[1], 1.0)) { c.addTree(g[0], g[1], rg(A.tree.s[0], A.tree.s[1]), 'tree'); c.occAdd(g[0], g[1], 1.6); last = lastS = s; n.tree++; }
    else if (s - lastS >= A.shrub && s - last > 1.5) { PL.shrub(g[0] + rg(-0.2, 0.2), gy(g[0], g[1]), g[1] + rg(-0.2, 0.2), rg(0.55, 0.75)); lastS = s; n.low++; } }
  // the walls' decks: shrubs and bushes behind the hedge
  for (const sd of [-1, 1]) { const { F, T: Tt, B } = Fc[sd];
    for (let kf = 2; kf < N - 2; kf += A.deckStep + rg(-1.5, 1.5)) { const k = Math.round(kf); if (Tt[k] !== Tt[k] || Tt[k - 2] !== Tt[k - 2] || Tt[k + 2] !== Tt[k + 2] || R() < 0.25) continue;
      if (B[k] < W.hedge[1] + 2.2) continue; const [x, z] = Q(C.s0 + k, sd * (F[k] + rg(W.hedge[1] + 0.9, B[k] - 0.9))); if (!c.occFree(x, z, 0.9) || solid(x, z, 0.4)) continue;
      if (R() < 0.45) PL.bush(x, Tt[k] + 0.02, z, rg(0.7, 1.1)); else { PL.shrub(x, Tt[k] + 0.02, z, rg(0.7, 0.95)); PL.shrub(x + rg(-0.9, 0.9), Tt[k] + 0.02, z + rg(-0.9, 0.9), rg(0.55, 0.8)); } n.deck++; } }
  // the house's ground: a lawn (the pavement and its hedge run over its front), bushes round its edges (the lawns' trees below)
  for (const g of gone) { H.area('lawn', g.f, [], 0);
    for (let i = 0; i < g.f.length; i++) { const a = g.f[i], b = g.f[(i + 1) % g.f.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 1.2; u < L - 0.8; u += rg(2.2, 3.4)) { const x = a[0] + (b[0] - a[0]) * u / L + (g.x - a[0]) * 0.12, z = a[1] + (b[1] - a[1]) * u / L + (g.z - a[1]) * 0.12;
        if (!RBZ(x, z) && !corridor(x, z, 2.5) && c.occFree(x, z, 0.7) && !solid(x, z, 0.5)) { (R() < 0.5 ? PL.bush(x, gy(x, z), z, rg(0.7, 1.0)) : PL.shrub(x, gy(x, z), z, rg(0.7, 0.9))); n.bush++; } } } }
  // cars along the parking aisle into the inside lawn (OpenStreetMap's 'a' way there): one behind the other by its edges, from cars.off m in
  const CA = A.cars; let cars = 0;
  for (const [kind0, w10, pts] of H.O.roads) { if (kind0.split(':')[0] !== 'a') continue; const p = H.pl(pts), mid = p[Math.floor(p.length / 2)], pq = ln.along(mid[0], mid[1], A.s0, A.s1);
    if (!pq || pq.l < 0 || pq.d > A.reach || !here(mid[0], mid[1])) continue; const w = w10 / 10;
    const d0 = (r) => ln.along(r[0], r[1], A.s0, A.s1).d; if (d0(p[0]) > d0(p[p.length - 1])) p.reverse(); // from its mouth on the route
    let walked = 0; for (let i = 0; i + 1 < p.length && cars < CA.n; i++) { const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, yaw = Math.atan2(ux, uz);
      for (let u = 0; u + 2.2 < L && cars < CA.n; u += CA.every) { if (walked + u < CA.off) continue;
        for (const sd of [1, -1]) { const v = sd * (w / 2 - 1.05), x = a[0] + ux * (u + 2.2) - uz * v, z = a[1] + uz * (u + 2.2) + ux * v;
          if (R() < 0.3 || RBZ(x, z) || corridor(x, z, 2.5) || !c.occFree(x, z, 2.2) || solid(x, z, 1.1)) continue; T.car(x, z, yaw + (R() < 0.5 ? Math.PI : 0)); cars++; } } walked += L; } }
  n.car = cars;
  // the lawns inside the bend: trees on a jittered grid, bushes nearer the paths and kerbs, shrubs and tufts between
  const L = A.lawn, tr = L.tree; for (let x = box[0]; x < box[2]; x += tr.step) for (let z = box[1]; z < box[3]; z += tr.step) {
    const tx = x + rg(-tr.jit, tr.jit), tz = z + rg(-tr.jit, tr.jit), sc = rg(tr.s[0], tr.s[1]); if (R() > tr.p || !free(tx, tz, tr.clear, tr.road)) continue;
    c.addTree(tx, tz, sc, 'tree'); c.occAdd(tx, tz, 1.4 * sc); n.tree++; }
  const bu = L.bush; for (let x = box[0]; x < box[2]; x += bu.step) for (let z = box[1]; z < box[3]; z += bu.step) {
    const tx = x + rg(-bu.jit, bu.jit), tz = z + rg(-bu.jit, bu.jit), r = rg(bu.r[0], bu.r[1]); if (R() > bu.p || !free(tx, tz, bu.clear, bu.road)) continue;
    const y = gy(tx, tz); if (R() < 0.55) PL.bush(tx, y, tz, r); else { PL.shrub(tx, y, tz, r + 0.2); PL.shrub(tx + rg(-1, 1), y, tz + rg(-1, 1), r); } n.bush++; }
  const lo = L.low; for (let x = box[0]; x < box[2]; x += lo.step) for (let z = box[1]; z < box[3]; z += lo.step) {
    const tx = x + rg(-1, 1), tz = z + rg(-1, 1); if (R() > lo.p || !here(tx, tz) || paved(tx, tz) || corridor(tx, tz, lo.road) || !c.occFree(tx, tz, 0.5)) continue;
    const y = gy(tx, tz); if (R() < 0.35) PL.shrub(tx, y, tz, rg(0.55, 0.8)); else { PL.tuft(tx, y, tz, rg(0.9, 1.3)); c.occAdd(tx, tz, 0.5); } n.low++; }
  ZH2.rbGreen = n;
}
// a building of ZH2_BLD's packed form at v16[p]: its origin, points, faces (rings of points) and footprint, and where the next one starts
function zh2BldRead(v16, p) {
  const x0 = v16[p++], z0 = v16[p++], y0 = v16[p++] / 10, np = v16[p++], P = [];
  for (let k = 0; k < np; k++) { P.push([x0 + v16[p] / 10, y0 + v16[p + 1] / 10, z0 + v16[p + 2] / 10]); p += 3; }
  const nf = v16[p++], F = [];
  for (let f = 0; f < nf; f++) { const nr = v16[p++], rings = []; for (let r = 0; r < nr; r++) { const n = v16[p++], ring = []; for (let k = 0; k < n; k++) ring.push(P[v16[p++]]); rings.push(ring); } F.push(rings); }
  const nfp = v16[p++], fp = []; for (let k = 0; k < nfp; k++) fp.push(P[v16[p++]]);
  return { x0, z0, y0, P, F, fp, p };
}
const zh2B64 = (s) => { const d = atob(s), n = d.length >> 1, v = new Int16Array(n); for (let k = 0; k < n; k++) { const u = d.charCodeAt(2 * k) | (d.charCodeAt(2 * k + 1) << 8); v[k] = u > 32767 ? u - 65536 : u; } return v; };
// a face's rings as triangles wound to face along its Newell normal N (unit, THREE.Vector3)
function zh2Tris(rings) {
  const V3 = THREE.Vector3, V2 = THREE.Vector2, o = rings[0]; let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  const N = new V3(nx, ny, nz), A = N.length() / 2; if (N.lengthSq() < 1e-8) return null; N.normalize();
  const U = Math.abs(N.y) < 0.9 ? new V3(0, 1, 0).cross(N).normalize() : new V3(1, 0, 0).cross(N).normalize(), Vv = new V3().crossVectors(N, U);
  const to2 = (q) => new V2(q[0] * U.x + q[1] * U.y + q[2] * U.z, q[0] * Vv.x + q[1] * Vv.y + q[2] * Vv.z);
  const all = rings.flat(), tris = [];
  for (const t of THREE.ShapeUtils.triangulateShape(o.map(to2), rings.slice(1).map(h => h.map(to2)))) {
    let [a, b, e] = t.map(i => all[i]);
    const cx = (b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), cy = (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), cz = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
    if (cx * N.x + cy * N.y + cz * N.z < 0) { const t2 = b; b = e; e = t2; }
    tris.push([a, b, e]);
  }
  return { N, A, tris };
}

// the footprints of the buildings round the start and the ETH ML (ZH2_BLD): each edge a box collider just inside the wall,
// up to just under the top, so a car on a roof at street level still drives over it; the ETZ's terrace. They are drawn by
// zh2CityModel, as all the others
// the 3D model's tram shelters (the two at the GLC): small, narrow, low, with OpenStreetMap's shelter point on or by them
function zh2ModelShelter(f, h) {
  const ob = zhOBB(f); if (Math.min(ob.len, ob.wid) > 2.5 || Math.max(ob.len, ob.wid) > 15 || h > 4.5) return false;
  return ZH2_OSM.pts.some(([k, x10, z10]) => k === 'shelter' && (zhIn(x10 / 10, z10 / 10, f) || Math.hypot(x10 / 10 - ob.x, z10 / 10 - ob.z) < Math.max(ob.len, ob.wid) / 2 + 3));
}
function zh2Buildings(c) {
  const BL = ZH2.BLD, v16 = zh2B64(ZH2_BLD.data), n16 = v16.length;
  let p = 0, nb = 0; ZH2.terrace = []; ZH2.cutFoot = null; // (zh2CityModel fills it: a stage built again laid those floors twice)
  const foot = ZH2.bldFoot = [], named = ZH2.bldNames = []; // the footprints, so OpenStreetMap's buildings stay off them (zh2City); what each was taken for
  while (p < n16) {
    const B = zh2BldRead(v16, p), { y0, P, fp } = B; p = B.p;
    let top = -1e9; for (const q of P) top = Math.max(top, q[1]);
    // the foot: points within 5 cm of the building's base, lowered under the ground
    for (const q of P) if (q[1] < y0 + 0.05) { const h = ZH2.at(q[0], q[2]); q[1] = (h === h ? Math.min(y0, h) : y0) - BL.sink; } // beyond the terrain: its own base
    const tris = [];
    for (const rings of B.F) { const F = zh2Tris(rings); if (F) for (const t of F.tris) tris.push([...t, F.N]); }
    // the footprint's edges: colliders just inside the walls
    const f2 = fp.map(q => [q[0], q[2]]);
    { const xs = f2.map(q => q[0]), zs = f2.map(q => q[1]); foot.push({ f: f2, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }); } // for zh2City
    if (zh2ModelShelter(f2, top - y0)) { named.push('tram shelter'); nb++; continue; } // a tram shelter: OSM marks it, and zh2City builds the stop there (zh2Stop)
    let area = 0; for (let i = 0; i < fp.length; i++) { const a = fp[i], b = fp[(i + 1) % fp.length]; area += a[0] * b[2] - b[0] * a[2]; }
    const inward = area > 0 ? 1 : -1;
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i], b = fp[(i + 1) % fp.length], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.2) continue;
      const ix = -dz / L * inward * BL.thick, iz = dx / L * inward * BL.thick;
      c.addBox((a[0] + b[0]) / 2 + ix, (a[2] + b[2]) / 2 + iz, BL.thick, L / 2, Math.atan2(dx, dz), 'house', [Math.min(a[1], b[1]) - 1, top - BL.clear]);
    }
    named.push(zh2OsmAt(f2).name || '?');
    // the ETZ's terrace by the statue: paved and planted (zh2StartDress)
    for (const [a, b, e, N] of tris) if (N.y > 0.96 && zh2Terrace(a, b, e, y0)) ZH2.terrace.push([a, b, e]);
    nb++;
  }
  ZH2.bld = { n: nb };
}
// the Polyterrasse's west front (the 3D model's building 7292, left out of ZH2_BLD since it roofs the cut): the terrain model
// carries its plaza and terraces down to the streets as a slope of rock, so a facade stands at that slope's foot instead,
// floors of ribbon windows over a glazed ground floor, a parapet along its top and a concrete strip from it back to the
// plaza's edge (the plaza's own slabs). pts: the footprint's west side from the south terrace round to the north (x, z);
// seg k runs pts[k] to pts[k + 1]: off, how far out the slope's foot is (m), t0/t1 the top at its ends (the plaza 44.6, its
// highest ground, so none pokes through; the terraces 40.3, the north one 41.8), how far inside the footprint the strip
// reaches. Nothing here draws a random number.
const ZH2T = {
  runs: [
    { pts: [[194.2, -291.6], [186.5, -289.2], [178.8, -313.1], [171.8, -310.9], [152.4, -370.8], [144.4, -368.2], [132.5, -404.9], [141.2, -407.7], [140.7, -409.2], [144.9, -410.5]],
      seg: [[4.5, 41.1, 40.4, 1], [2, 40.3, 40.3, 1.5], [2, 44.6, 44.6, 3], [3.5, 44.6, 44.6, 3.5], [6, 41.8, 41.8, 2], [2, 41.8, 41.8, 6], [3, 41.8, 41.8, 5], [1, 41.8, 41.8, 2], [1, 41.8, 41.8, 2]] },
    // the plaza's south edge, down to the south terrace (inside the footprint): a glazed front one floor high
    { pts: [[191.5, -316.6], [178.4, -316.6]], seg: [[2.3, 44.6, 44.6, 1.5]] },
    // and its north-west edge, down to the north terrace (cap: no end face where it meets the west run)
    { pts: [[153.5, -369.5], [172, -378.3], [181, -381.6]], seg: [[0.5, 44.6, 44.6, 3], [0.5, 44.6, 44.6, 3]], cap: [0, 1] },
  ],
  over: 0.06, // the strip this much over the plaza's own surface (where they overlap, it covers)
  lip: 3, // a face goes down this far below the top at the strip's inner edge (where the ground inside lies lower)
  par: [1.0, 0.32, '#d8d4ca'], // the parapet: height, thickness, colour
  wall: 'ribbon', tint: '#e6e3dc', gf: 'lobby', gfTint: '#7f8a90', side: 'blank', sideTint: '#d6d2c8', fh: 3.2,
};
function zh2Terrasse(c, M) {
  const Q = ZH2T, CM = CITY.M, T = flTools(c), at = ZH2.at, strip = [], foot = ZH2.bldFoot || (ZH2.bldFoot = []);
  const tint = col(Q.tint), gfTint = col(Q.gfTint), sideTint = col(Q.sideTint);
  for (const RN of Q.runs) {
    const n = RN.pts.length, S = RN.seg;
    // each segment's outward normal (on the left of its direction: a run goes round with the building on its right)
    const nrm = S.map((_, k) => { const a = RN.pts[k], b = RN.pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; });
    const line = (k, d) => { const a = RN.pts[k], b = RN.pts[k + 1], N = nrm[k]; return [[a[0] + N[0] * d, a[1] + N[1] * d], [b[0] - a[0], b[1] - a[1]]]; };
    const meet = (k, dk, j, dj) => { const [p, u] = line(k, dk), [q, v] = line(j, dj), den = u[0] * v[1] - u[1] * v[0]; const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den; return [p[0] + u[0] * t, p[1] + u[1] * t]; };
    // the facade's corners (F) and the strip's inner edge (I), mitred; the run's two ends straight out from the footprint
    const F = [], I = [];
    for (let k = 0; k < n; k++) {
      const s0 = Math.max(0, k - 1), s1 = Math.min(n - 2, k);
      if (s0 === s1) { const N = nrm[s0], a = RN.pts[k]; F.push([a[0] + N[0] * S[s0][0], a[1] + N[1] * S[s0][0]]); I.push([a[0] - N[0] * S[s0][3], a[1] - N[1] * S[s0][3]]); }
      else { F.push(meet(s0, S[s0][0], s1, S[s1][0])); I.push(meet(s0, -S[s0][3], s1, -S[s1][3])); }
    }
    const clipT = (Pl, g, sg) => { const out = []; for (let i = 0; i < Pl.length; i++) { const a = Pl[i], b = Pl[(i + 1) % Pl.length], ia = sg < 0 ? a[1] <= g : a[1] >= g, ib = sg < 0 ? b[1] <= g : b[1] >= g; if (ia) out.push(a); if (ia !== ib) { const t = (g - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, g, a[2] + (b[2] - a[2]) * t]); } } return out; };
    // a vertical quad from a to b ([x, z]) between y0 and the tops ta, tb, facing (nx, nz)
    const face = (a, b, y0, ta, tb, nx, nz, cells) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) return;
      let Pl = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]];
      if ((dz * nx - dx * nz) * 1 > 0) Pl = Pl.reverse(); // so the face's front looks out
      const tx = dx / L, tz = dz / L, u = (q) => (q[0] * tx + q[2] * tz) / CM;
      if (!cells) { const Pc = Pl; if (Pc.length >= 3) M.poly(Pc, Pc.map(q => [u(q), q[1] / CM]), Q.side, sideTint); return; }
      const [gy0] = cells, emit = (Pc, uv, cell, cl) => { if (Pc.length >= 3) M.poly(Pc, Pc.map(uv), cell, cl); };
      emit(clipT(Pl, gy0, -1), q => [u(q), (q[1] - (gy0 - CITY.GF)) / CM], Q.gf, gfTint);
      emit(clipT(Pl, gy0, 1), q => [u(q), (q[1] - gy0) / (2 * Q.fh)], Q.wall, tint);
    };
    for (let k = 0; k < n - 1; k++) {
      const [, t0, t1] = S[k], a = F[k], b = F[k + 1], N = nrm[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let g = 1e9; for (let t = 0; t <= L; t += 1) { const y = at(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L); if (y === y) g = Math.min(g, y); }
      if (g > 1e8) g = Math.min(t0, t1) - 3;
      face(a, b, g - 1.5, t0, t1, N[0], N[1], [Math.max(t0, t1) - g < CITY.GF + 1.5 ? Math.max(t0, t1) + 1 : g + CITY.GF]); // the front (one floor high: all ground floor)
      face(I[k], I[k + 1], Math.min(t0, t1) - Q.lip, t0 + ZH2C.lift.slab + Q.over, t1 + ZH2C.lift.slab + Q.over, -N[0], -N[1]); // the strip's inner edge, down to the terrace's ground
      // the strip on top: the plaza's slabs out to the facade
      strip.push([[a[0], t0, a[1]], [b[0], t1, b[1]], [I[k + 1][0], t1, I[k + 1][1]], [I[k][0], t0, I[k][1]]]);
      // the parapet
      { const [h, w, pc] = Q.par, mx = (a[0] + b[0]) / 2 - N[0] * w / 2, mz = (a[1] + b[1]) / 2 - N[1] * w / 2; T.add(P.box, mx, (t0 + t1) / 2, mz, Math.atan2(b[0] - a[0], b[1] - a[1]), w, h, L + w, pc); }
      // solid from the foot to the top, just inside the front
      c.addBox((a[0] + b[0]) / 2 - N[0] * 0.4, (a[1] + b[1]) / 2 - N[1] * 0.4, 0.4, L / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 'house', [g - 1.5, Math.max(t0, t1) + Q.par[0]]);
      // OpenStreetMap's ground, trees and furniture keep off the slope behind it (zh2City)
      const f = [a, b, I[k + 1], I[k]], xs = f.map(q => q[0]), zs = f.map(q => q[1]);
      foot.push({ f, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
      // where the next segment's top differs, the higher block's side along the mitre
      if (k + 1 < n - 1) { const tn = S[k + 1][1]; if (Math.abs(tn - t1) > 0.05) {
        const lw = tn > t1 ? k : k + 1, cx = (F[lw][0] + F[lw + 1][0] + I[lw][0] + I[lw + 1][0]) / 4, cz = (F[lw][1] + F[lw + 1][1] + I[lw][1] + I[lw + 1][1]) / 4;
        const A = I[k + 1], B = F[k + 1], sx = B[0] - A[0], sz = B[1] - A[1], sl = Math.hypot(sx, sz) || 1; let nx = -sz / sl, nz = sx / sl;
        if (nx * (cx - A[0]) + nz * (cz - A[1]) < 0) { nx = -nx; nz = -nz; }
        face(A, B, Math.min(tn, t1) - Q.lip, Math.max(tn, t1), Math.max(tn, t1), nx, nz); } }
    }
    // the run's two ends: closed back to the footprint
    for (const [k, s] of [[0, 0], [n - 1, n - 2]]) { if (RN.cap && !RN.cap[k ? 1 : 0]) continue; const tp = k ? S[s][2] : S[s][1], N = nrm[s], ex = RN.pts[k], d = k ? 1 : -1, tx = (RN.pts[s + 1][0] - RN.pts[s][0]), tz = (RN.pts[s + 1][1] - RN.pts[s][1]), tl = Math.hypot(tx, tz);
      face(I[k], F[k], tp - Q.lip - 6, tp, tp, tx / tl * d, tz / tl * d); }
  }
  // the strip: one mesh in the plaza's slab material and offset
  { const pos = [], uv = [], nor = []; const tri = (A, B, C) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { [B, C] = [C, B]; nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz) || 1; for (const p of [A, B, C]) { pos.push(p[0], p[1] + ZH2C.lift.slab + Q.over, p[2]); uv.push(p[0] / 10, p[2] / 10); nor.push(nx / l, ny / l, nz / l); } };
    for (const q of strip) { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.computeBoundingSphere();
    const m = zh2ConcMat(ZH2P.slab); m.polygonOffset = true; m.polygonOffsetFactor = -ZH2C.offset.slab; m.polygonOffsetUnits = -2 * ZH2C.offset.slab;
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = true; c.W.group.add(me); }
}
// the OpenStreetMap building a footprint stands on (most of its points on a 3 m grid inside one): its name (else its address) and kind
function zh2OsmAt(f2) {
  const B = ZH2.osmBld || (ZH2.osmBld = ZH2_OSM.bld.map(b => { const o = []; for (let k = 0; k + 1 < b[3].length; k += 2) o.push([b[3][k] / 10, b[3][k + 1] / 10]); const xs = o.map(q => q[0]), zs = o.map(q => q[1]); return { o, kind: b[1], name: b[b.length - 1], x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }));
  const xs = f2.map(q => q[0]), zs = f2.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const near = B.filter(b => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0), n = new Map();
  for (let x = x0 + 1.5; x < x1; x += 3) for (let z = z0 + 1.5; z < z1; z += 3) if (zhIn(x, z, f2)) for (const b of near) if (zhIn(x, z, b.o)) n.set(b, (n.get(b) || 0) + 1);
  let best = null, bn = 0; for (const [b, k] of n) if (k > bn || k === bn && b.name && !best.name) { best = b; bn = k; }
  return best || { name: '', kind: '' };
}
/* What an OpenStreetMap building the 3D model lacks looks like (the reference photos in docs/zurich-refs), by its name or
   address (zh2City; the model's buildings have their looks in tools/zh2_city.py). wall/gf: the atlas cells (c8_city) for its floors and its ground floor; tint, gfTint; roof (flat roofs), roofTint;
   pitch (slopes), pitchTint; high, highCell, highTint: slopes more than high m over its base (a tower's roof); fh: floor height;
   upper: [m, cell, tint], walls wholly more than m over the base (rooftop boxes, a tower); glass: [m, ±m], glassTint, flat roofs
   at that height over the base under glass (a hall). A third element [x, z]: only for the building whose footprint holds it */
const ZH2_LOOKS = [
  // around the ML on Tannenstrasse (the Google Earth view): the ML's front of rust-brown fins between cream bands, its main
  // block light grey with the white tower and the glass hall, CLA and LEO blue-grey with punched windows, the TAN villa
  // cream under dark slate; roofs of brown moss, white boxes on them
  [/ETH ML/, { wall: 'fins', gf: 'lobby', tint: '#ffffff', gfTint: '#6c7378', roof: 'green', roofTint: '#d4ae8c', upper: [36.5, 'blank', '#f2f2ee'], fh: 3.6 }, [253, -494]],
  [/ETH ML/, { wall: 'post', gf: 'lobby', tint: '#dadbd6', gfTint: '#7d858a', roof: 'green', roofTint: '#d4ae8c', upper: [31.5, 'blank', '#f4f4f0'], glass: [16, 0.6], glassTint: '#e4e6e6', pitch: 'panel', pitchTint: '#c2c7c9', fh: 3.6 }],
  [/ETH (CLA|LEO)/, { wall: 'punch', gf: 'plinth', tint: '#ffffff', gfTint: '#9aa2a8', roof: 'green', roofTint: '#d4ae8c', upper: [38.5, 'blank', '#f0f0ec'], pitch: 'panel', pitchTint: '#a6aeb4', fh: 3.4 }],
  [/ETH MM C 78/, { wall: 'glass', gf: 'lobby', tint: '#e8eef0', gfTint: '#8a9aa2', roof: 'green', roofTint: '#b8d48c', fh: 4.2 }], // the Alumni Pavillon on the Polyterrasse: glass under a green roof (zh2Link dresses it)
  [/ETH TAN/, { wall: 'sand', gf: 'plinth', tint: '#efe6d2', roof: 'flat', roofTint: '#9a9a96', pitch: 'slate', pitchTint: '#6a6c72', fh: 3.8 }],
  [/ETH GLC/, { wall: 'grid', gf: 'lobby', tint: '#ffffff', gfTint: '#8a9298', roof: 'sedsol', roofTint: '#ffffff', fh: 3.8 }],
  [/ETH (ETZ|ETF|ETA)|Scherrer/, { wall: 'band', gf: 'band', tint: '#e2e1dc', roof: 'flat', roofTint: '#a5a29a', pitch: 'copper', pitchTint: '#76a08e', fh: 3.4 }],
  [/ASVZ|Gloriastrasse 32\b/, { wall: 'slats', gf: 'slats', tint: '#ffffff', roof: 'solar', roofTint: '#ffffff', fh: 3.6 }],
  [/UZH-GLL/, { wall: 'panel', gf: 'panel', tint: '#a7b2b8', roof: 'flat', roofTint: '#a08676' }],
  [/UZH-HA[HL]/, { wall: 'post', gf: 'post', tint: '#cec7ba', roof: 'moss', roofTint: '#ffffff' }],
  [/Careum Hochhaus/, { wall: 'panel', gf: 'panel', tint: '#e8e6e0', roof: 'flat', roofTint: '#a9a69e', fh: 3.0 }], // wrapped in scaffolding (photo 22)
  // the Careum (the Google Earth view): red-brown brick, the Bildungszentrum's windows in bands along each floor, its two
  // skylights glazed, the others' tall narrow windows; roofs of olive and brown moss
  [/Careum Bildungszentrum/, { wall: 'brickrib', gf: 'lobby', tint: '#ffffff', gfTint: '#7a6a64', roof: 'moss', roofTint: '#ffffff', glass: [20.85, 0.2], glassTint: '#dfe6e8', fh: 3.4 }],
  [/Careum|UZH-C\dR|Pestalozzistrasse [357]\b/, { wall: 'brick', gf: 'brick', tint: '#ffffff', roof: 'moss', roofTint: '#ffffff', fh: 3.4 }],
  [/USZ RAE84/, { wall: 'old_b', gf: 'plinth', tint: '#eea392', roof: 'flat', roofTint: '#a29e95', pitch: 'tile', pitchTint: '#7a5a4e' }], // the pink house at the University junction (photo 06)
  [/USZ/, { wall: 'band', gf: 'band', tint: '#f4f2ec', roof: 'flat', roofTint: '#a08676', fh: 3.6 }],
  [/UZH-GLM/, { wall: 'band', gf: 'band', tint: '#dcd6ca', roof: 'flat', roofTint: '#a29e95' }],
  [/ZZM|UZH-ZUI|UZH-GLT/, { wall: 'band', gf: 'band', tint: '#f2f1ec', roof: 'green', roofTint: '#ffffff', pitch: 'panel', pitchTint: '#c2c7c9' }], // white, mossy roofs, the vaults in grey metal (photo 22)
  [/UZH-PLM/, { wall: 'old_b', gf: 'plinth', tint: '#e8ae82', roof: 'flat', roofTint: '#a29e95', pitch: 'panel', pitchTint: '#97a3ab' }], // salmon, a grey metal roof (photo 22)
  [/KOL|Universität Zürich|Rämistrasse 71\b|built 1[89]\d\d|built 19[01]\d/, { wall: 'sand', gf: 'plinth', tint: '#e8dcc6', roof: 'flat', roofTint: '#a29e95', pitch: 'tile', pitchTint: '#7f5e52', high: 40, highCell: 'copper', highTint: '#76a08e', fh: 4.2 }],
  [/ETH HA[AC]|Häldeliweg|Voltastrasse|Gloriastrasse 54/, { wall: 'old_b', gf: 'plinth', tint: '#efe0c4', roof: 'flat', roofTint: '#a9a69e', pitch: 'tile', pitchTint: '#9a5a44' }],
];

/* ---- Steps 3 and 4 from OpenStreetMap (ZH2_OSM in c9_zurich2_osm.js, made by tools/zh2_osm.js): the real streets at their
   real widths, pavements, paths and steps, squares, car parks and their bays, lawns, parks and flower beds, building sites,
   tram platforms and shelters, tram tracks, marked (yellow) crossings, kerbs where a street meets its pavement, walls,
   hedges and fences, every building on its own footprint at its own height (dressed with c8_city's facades), the trees
   OSM knows one by one, and the street furniture (lamps, benches, bins, bicycle stands, bollards, drinking fountains,
   post boxes, ticket machines). Everything is laid on the terrain model; the paved ground drives as tarmac
   (st.sideRoadAt), and buildings, walls, hedges, fences, trees and poles are walls for the car. Nothing stands on the
   route's own road (the tool leaves it out). ---- */
const ZH2C = {
  lift: { ctr: 0.03, qwalk: 0.035, pave: 0.07, red: 0.105, turf: 0.112, court: 0.02, grass: 0.04, lawn: 0.045, plant: 0.05, dirt: 0.1, gravel: 0.052, paving: 0.062, walk: 0.057, conc: 0.066, stair: 0.075, slab: 0.065, asphalt: 0.09, plat: 0.24, platp: 0.24, platm: 0.25, mark: 0.12, side: 0.14, bed: 0.3 }, // height over the ground per layer (higher wins where they overlap); ctr: Central's road surface (zh2Central), under every other; qwalk: the quays' paving behind their promenades (zh2Quays), under every other but ctr
  offset: { ctr: 0.6, qwalk: 0.8, pave: 2.5, red: 3.5, turf: 3.8, court: 0.5, grass: 1, lawn: 1.2, plant: 1.5, dirt: 1, gravel: 1.7, paving: 2.1, walk: 1.9, conc: 2.2, stair: 2.4, slab: 2.2, plat: 2, platp: 2, platm: 4, asphalt: 3, mark: 4, side: 3, bed: 3 }, // side: the start's raised pavements (ZH2S), bed: its planted island // and its polygon offset (the depth buffer can't tell a few cm apart from the camera's height)
  foot: 2, // the grid zh2InModel tests an OSM building's footprint on (m)
  chunk: 160, // the layers' meshes are cut into squares this size, so the ones off screen aren't drawn
  asph: '#6e6f72', walk: '#8b8c8d', dirt: '#b39a74', kerb: '#bdb8ac', rail: '#8e9194', zebra: '#f0c43a', bay: '#ecebe4', railGauge: 1.0, railW: 0.11,
  wall: '#b9b2a4', retain: '#a8a49a', hedge: '#4f6b3c', fence: '#5f6366', hoard: '#e9e7e0', post: '#f2c400', ticket: '#2b5d9c',
  apron: 4.5, // the route's own road, paved where OSM has nothing (half-width, m)
  court: { s: 90, d: 26, side: 1, back: 18 }, // the GLC's and ETF's forecourts: unmapped ground within d m of the route's first s m, on its side (1: the right, the GLC's; both sides over its first back m, behind the start line), is grey asphalt (the photos)
  art: '#e4e2dc', // sculptures: white concrete
  tree: { h: 9, k: 7, min: 1.1, max: 2.0 },
  // parks planted as a wood (zh2Woods): those holding a point of `at`, the ones the reference photos show as one (the
  // Universitätsspital's park, photos 04-06: OSM maps a dozen of its trees); big trees on a jittered grid of step m within
  // reach m of the route, scale s, clear m off any path, road m beyond the route's road; and a row along the route's kerb, a tree
  // every row m in the first bare strip at least 2 edge wide beyond its pavement, scale rs
  wood: { at: [[456, -324]], reach: 55, step: 7, jit: 2.6, p: 0.85, s: [1.4, 2.2], clear: 1.6, road: 4, row: 8, edge: 1.1, rs: [1.5, 2.0] },
  // after the Polyterrasse (zh2PolyGreen): the lawns either side of the route from s0 to s1 m (and within reach m of it), south of
  // the terrace (z above zN, its edge): big trees on a jittered grid (step, jit, kept with p; road m beyond the route's
  // road, clear m off any path), bushes in clumps along the paths and the buildings' feet (near m: pNear of the points, else pFar),
  // shrubs and tufts in the grass between; its own random numbers (seed)
  polyGreen: { s0: 1138, s1: 1262, reach: 72, zN: -311, seed: 6158,
    tree: { step: 7, jit: 2.4, p: 0.85, s: [1.35, 2.05], road: 5, clear: 1.6 },
    bush: { step: 3.2, jit: 1.1, near: 3.6, pNear: 0.45, pFar: 0.1, r: [0.9, 1.6], road: 3, clear: 0.9 },
    low: { step: 2.6, p: 0.16, road: 1.5 } },
  // car parks' cars (zh2Lots): bays bay m wide and deep m deep, nose in along both sides of every aisle; one behind the other
  // every para m in a car park too narrow for that; a few empty; the bays marked in line (yellow, the photos); the cars'
  // colours (the greys, whites and blacks of a Swiss car park)
  // the USZ car park (photo 23): a planted island wherever a free patch of its asphalt is wide enough (a tree or bushes on each), a belt
  // of trees and bushes on the lawn round it (belt m wide, a point every beltStep m, p of them planted)
  lotGreen: { at: [[466.8, -232.4], [480, -238], [500, -228], [430, -250]], step: 4.2, jit: 1.1, clear: 1.25, bed: 1.5, bedCol: '#5b6b3a', tree: 0.55, belt: 13, beltStep: 4.6, beltP: 0.8 },
  lot: { bay: 2.5, deep: 5, para: 5.8, narrow: 4.6, two: 10.5, empty: 0.15, line: '#dcc04c', cols: ['#2a2928', '#9aa3a8', '#f1ede4', '#c9ccce', '#3a4250', '#5b6066', '#2f4a6f', '#8c2f2a', '#e8e6e0', '#1d2430', '#7d8288'] },
  site: { step: 11, reach: 70, huts: ['#2f6fb0', '#3d8a62', '#e3b23c', '#e9e9e4', '#4aa0b8'], earth: ['#8f7656', '#856c4e', '#9a805e'], digger: '#e8b21c' }, // building sites' dressing (zh2Site) // a tree's scale from its height in OSM (h when not given): h / k, clamped
};
// a layer from its kind's default and the surface OpenStreetMap gives (a asphalt, c concrete, p paving, g gravel): [layer, raster code]
function zh2Surf(def, sf) {
  const [k, code] = def; if (!sf || k === 'plat' || k === 'grass') return def;
  if (sf === 'g') return ['gravel', 3];
  const paved = code === 3 ? 2 : code;
  if (sf === 'c') return ['conc', paved];
  if (sf === 'p') return [k === 'asphalt' ? 'paving' : k === 'gravel' ? 'paving' : k, paved];
  return [k === 'asphalt' ? 'asphalt' : 'walk', paved]; // asphalt: the street's, or a pavement's lighter one
}
// concrete: slabs in a grid with their joints, weathered
function zh2ConcMat(tint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(77);
  x.fillStyle = '#cfcdc6'; x.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '255,255,250' : '90,88,80'},${0.03 + R() * 0.06})`; x.fillRect(k * 64, r * 64, 64, 64); }
  for (let k = 0; k < 5000; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + R() * 0.08})`; x.fillRect(R() * 256, R() * 256, 1 + R(), 1 + R()); }
  for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(70,65,55,0.06)'; x.beginPath(); x.arc(R() * 256, R() * 256, 6 + R() * 22, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(80,78,72,0.45)'; for (let r = 0; r <= 4; r++) { x.fillRect(0, r * 64 - 1, 256, 2); x.fillRect(r * 64 - 1, 0, 2, 256); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t, color: tint || '#ffffff' });
}
function zh2AsphaltMat(tint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(2026);
  x.fillStyle = '#c4c5c7'; x.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.012 + R() * 0.02})`; const r0 = 20 + R() * 60, px = R() * 256, py = R() * 256; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.arc(px + ox, py + oy, r0, 0, TAU); x.fill(); } } // soft patches
  for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + R() * 0.12})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R() * 1.6); } // grain
  x.strokeStyle = 'rgba(30,30,30,0.18)'; x.lineWidth = 1; for (let k = 0; k < 5; k++) { x.beginPath(); let px = R() * 256, py = R() * 256; x.moveTo(px, py); for (let q = 0; q < 6; q++) { px += (R() - 0.5) * 40; py += (R() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } // cracks
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t, color: tint || ZH2C.asph, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
}
// an OSM footprint the 3D model already covers: a third or more of the points on a ZH2C.foot m grid inside it (its middle
// if it is smaller than that) lie inside one of the model's footprints
function zh2InModel(pl) {
  const F = ZH2.bldFoot || [], g = ZH2C.foot; if (!F.length) return false;
  const xs = pl.map(q => q[0]), zs = pl.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const near = F.filter(b => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0); if (!near.length) return false;
  let n = 0, k = 0;
  for (let x = x0 + g / 2; x < x1; x += g) for (let z = z0 + g / 2; z < z1; z += g) if (zhIn(x, z, pl)) { n++; if (near.some(b => zhIn(x, z, b.f))) k++; }
  if (!n) { const cx = xs.reduce((a, b) => a + b) / xs.length, cz = zs.reduce((a, b) => a + b) / zs.length; return near.some(b => zhIn(cx, cz, b.f)); }
  return k / n >= 1 / 3;
}
/* a building site (the reference photos: the hospital's and the university's new buildings): site huts of stacked containers,
   white tents, heaps of earth, diggers and stacks of material on its ground, within ZH2C.site.reach m of the route */
function zh2Site(c, T, outer, holes, f) {
  const S = ZH2C.site, R = mulberry32(Math.round(outer[0][0] * 31 + outer[0][1] * 17)), xs = outer.map(q => q[0]), zs = outer.map(q => q[1]);
  const inside = (x, z, r) => { for (let a = 0; a < 6; a++) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!zhIn(px, pz, outer) || holes.some(h => zhIn(px, pz, h)) || !f.ok(px, pz)) return false; } return zhIn(x, z, outer); };
  for (let x = Math.min(...xs) + S.step / 2; x < Math.max(...xs); x += S.step) for (let z = Math.min(...zs) + S.step / 2; z < Math.max(...zs); z += S.step) {
    const px = x + (R() - 0.5) * S.step * 0.6, pz = z + (R() - 0.5) * S.step * 0.6, yaw = R() < 0.6 ? Math.round(R() * 4) * Math.PI / 2 + 0.3 : R() * TAU, r = R();
    if (f.rd(px, pz) > S.reach || f.corridor(px, pz, 4) || !inside(px, pz, 4.5) || !c.occFree(px, pz, 4)) continue;
    const g = T.ground(px, pz, yaw, 6, 6);
    if (r < 0.28) { // site huts: one to three containers, some stacked, a window band each
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) { const [cx, cz] = T.at(px, pz, yaw, 0, (k % 2) * 2.6 - 1.3), y = g + (k > 1 ? 2.6 : 0), cl = S.huts[Math.floor(R() * S.huts.length)];
        T.add(P.box, cx, y, cz, yaw, 2.45, 2.55, 6, cl); T.add(P.box, cx, y + 1.2, cz, yaw, 2.5, 0.7, 5, '#3c4650'); T.add(P.box, cx, y + 2.55, cz, yaw, 2.5, 0.08, 6.05, '#d8dcdc'); }
      c.addBox(px, pz, 2.6, 3.1, yaw, 'wall'); c.occAdd(px, pz, 4.5);
    } else if (r < 0.46) { // a white tent: walls and a pitched roof
      const L = 6 + R() * 5, W = 4 + R() * 2; T.add(P.box, px, g, pz, yaw, W, 2.2, L, '#f1f1ee'); T.add(P.roof, px, g + 2.2, pz, yaw, W, 1.3, L, '#f6f6f3');
      c.addBox(px, pz, W / 2, L / 2, yaw, 'wall'); c.occAdd(px, pz, Math.max(L, W) / 2 + 0.5);
    } else if (r < 0.7) { // a heap of earth
      const h = 0.8 + R() * 1.4, w = h * (1.8 + R()); T.add(P.dodec, px, g - h * 0.45, pz, yaw, w, h, w * (0.7 + R() * 0.5), S.earth[Math.floor(R() * S.earth.length)], 0.08);
      c.addCircle(px, pz, w * 0.7, 'wall'); c.occAdd(px, pz, w + 0.5);
    } else if (r < 0.84) { // a digger: tracks, a turning body, the cab and its arm down to the bucket
      const yb = yaw + R() * 1.5, Y = S.digger; for (const v of [-1.05, 1.05]) { const [tx, tz] = T.at(px, pz, yaw, 0, v); T.add(P.box, tx, g, tz, yaw, 0.7, 0.85, 3.8, '#2b2b2b'); }
      T.add(P.box, px, g + 0.85, pz, yb, 2.6, 1.1, 3.2, Y); const [kx, kz] = T.at(px, pz, yb, 0.4, 0.55); T.add(P.box, kx, g + 1.95, kz, yb, 1.0, 1.2, 1.1, '#3a4650');
      const [ax, az] = T.at(px, pz, yb, 2.6, -0.3); T.add(P.box, ax, g + 2.0, az, yb, 0.35, 0.35, 3.4, Y, 0, -0.55); const [bx, bz] = T.at(px, pz, yb, 4.4, -0.3); T.add(P.box, bx, g + 0.4, bz, yb, 0.3, 2.2, 0.3, Y); T.add(P.box, bx, g, bz, yb, 1.0, 0.7, 0.8, '#3a3a38');
      c.addBox(px, pz, 1.4, 1.9, yaw, 'wall'); c.occAdd(px, pz, 4);
    } else { // stacks of material on pallets, a skip
      for (let k = 0; k < 3; k++) { const [mx, mz] = T.at(px, pz, yaw, (k - 1) * 1.6, 0); T.add(P.box, mx, g, mz, yaw, 1.2, 0.15, 1.0, '#a07a4e'); T.add(P.box, mx, g + 0.15, mz, yaw, 1.1, 0.4 + R() * 0.8, 0.95, ['#c9c5bb', '#8a7a68', '#5f6a72'][k]); }
      const [sx, sz] = T.at(px, pz, yaw, 0, 2.5); T.add(P.box, sx, g, sz, yaw, 1.8, 1.4, 3.6, '#d6a21e'); c.addBox(px, pz, 2.4, 2.4, yaw, 'wall'); c.occAdd(px, pz, 3.5);
    }
  }
}
// car parks (ZH2C.lot): cars nose in along both sides of every aisle OSM maps in one, a bay apart, the bays marked; a car
// park without aisles (a parking lane, cars along a street) takes a row along its length (two back to back where it is deep
// enough), side by side, or one behind the other where it is too narrow for that. Every car stands wholly inside its car
// park, off every other street and path (a parking lane: every path), the route's road, buildings, walls and trees; a few
// bays stay empty. Its own random numbers, so the rest of the map is the same with it or without
function zh2Lots(c, T, lots, ways, f) {
  const C = ZH2C.lot, R = mulberry32(4711), lc = col(C.line), PI2 = Math.PI / 2;
  const segs = []; for (const [k, p, w] of ways) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], r = w / 2 + 0.15;
    segs.push({ k, a, b, w, r, x0: Math.min(a[0], b[0]) - r, x1: Math.max(a[0], b[0]) + r, z0: Math.min(a[1], b[1]) - r, z1: Math.max(a[1], b[1]) + r }); }
  const dseg = (x, z, s) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - s.a[0] - t * dx, z - s.a[1] - t * dz); };
  const onWay = (x, z, skip, all) => segs.some(s => s !== skip && (all || !'rsa'.includes(s.k)) && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && dseg(x, z, s) < s.r);
  const inL = (x, z, L) => zhIn(x, z, L.outer) && !L.holes.some(h => zhIn(x, z, h));
  // a bay: its middle, the car's heading (yaw), half its length along that (hl) and half its width (hw)
  const pts = (B) => { const o = []; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) o.push(T.at(B.x, B.z, B.yaw, u * (B.hl - 0.1), v * (B.hw - 0.1))); return o; };
  const reach = (A, B, yaw) => { const ux = Math.sin(yaw), uz = Math.cos(yaw), r = (Q) => Q.hl * Math.abs(Math.cos(Q.yaw - yaw)) + Q.hw * Math.abs(Math.sin(Q.yaw - yaw)); return Math.abs((A.x - B.x) * ux + (A.z - B.z) * uz) < r(A) + r(B) - 0.05; };
  const overlap = (A, B) => [A.yaw, A.yaw + PI2, B.yaw, B.yaw + PI2].every(yaw => reach(A, B, yaw));
  const placed = [];
  const take = (B, L, skip, all) => {
    if (!pts(B).every(([x, z]) => inL(x, z, L) && f.ok(x, z) && !f.corridor(x, z, 1.2) && !onWay(x, z, skip, all))) return false;
    if (![-1, 0, 1].every(u => { const [x, z] = T.at(B.x, B.z, B.yaw, u * (B.hl - 0.9), 0); return c.occFree(x, z, 0.5); })) return false;
    if (placed.some(A => Math.abs(A.x - B.x) < 7 && Math.abs(A.z - B.z) < 7 && overlap(A, B))) return false;
    placed.push(B); return true;
  };
  const park = (B, along) => { if (R() < C.empty) return; const put = () => T.car(B.x, B.z, B.yaw + (along ? 0 : PI2) + (R() < 0.5 ? Math.PI : 0), C.cols[Math.floor(R() * C.cols.length)]);
    if (zh2SgBay(B.x, B.z)) c.quiet(put); else put(); }; // in Hirschengraben's angled bays: built quietly (the same random numbers), zh2SgDress parks them at the bays' angle
  // along the aisles: a bay every C.bay m of each piece, on both sides, its lines from the aisle's edge to the bay's back
  for (const sg of segs) {
    if (sg.k !== 'a') continue;
    const mx = (sg.a[0] + sg.b[0]) / 2, mz = (sg.a[1] + sg.b[1]) / 2, L = lots.find(Q => inL(mx, mz, Q)); if (!L) continue; L.aisle = true;
    const Ls = Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]), yaw = Math.atan2(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]), n = Math.floor(Ls / C.bay), u0 = (Ls - n * C.bay) / 2;
    for (const sd of [1, -1]) {
      const got = []; for (let j = 0; j < n; j++) { const u = u0 + C.bay * (j + 0.5), [x, z] = T.at(sg.a[0], sg.a[1], yaw, u, sd * (sg.w / 2 + C.deep / 2)); const B = { x, z, yaw: yaw + PI2, hl: C.deep / 2, hw: C.bay / 2 }; got.push(take(B, L, sg, true) ? B : null); }
      got.forEach((B, j) => { if (!B) return; park(B, true);
        for (const e of j + 1 < n && got[j + 1] ? [-1] : [-1, 1]) { const u = u0 + C.bay * (j + 0.5 + e / 2); f.strip('mark', T.at(sg.a[0], sg.a[1], yaw, u, sd * (sg.w / 2 + 0.15)), T.at(sg.a[0], sg.a[1], yaw, u, sd * (sg.w / 2 + C.deep)), 0.12, lc); } });
    }
  }
  // car parks without aisles: rows along their length
  for (const L of lots) {
    if (L.aisle) continue;
    const ob = zhOBB(L.outer); if (ob.wid < 1.9 || ob.len < 4.6) continue;
    const side = ob.wid >= C.narrow, step = side ? C.bay : C.para, n = Math.floor(ob.len / step), u0 = -n * step / 2;
    for (const v of ob.wid >= C.two ? [C.deep / 2 - ob.wid / 2, ob.wid / 2 - C.deep / 2] : [0]) for (let j = 0; j < n; j++) {
      const [x, z] = T.at(ob.x, ob.z, ob.yaw, u0 + step * (j + 0.5), v), B = side ? { x, z, yaw: ob.yaw + PI2, hl: C.deep / 2, hw: C.bay / 2 } : { x, z, yaw: ob.yaw, hl: 2.4, hw: 1.0 };
      if (take(B, L, null, false)) park(B, true);
    }
  }
  ZH2.lotCars = placed.length;
  // the USZ car park's planting (ZH2C.lotGreen): islands clear of every bay and aisle by clear m, then the belt round it
  const G = ZH2C.lotGreen, R2 = mulberry32(9029), Pl = zh2Plants(c, T, R2), rg = (a, b) => a + (b - a) * R2(), bc = col(G.bedCol); let nG = 0;
  const inBay = (x, z, m) => placed.some(B => { const dx = x - B.x, dz = z - B.z, du = dx * Math.sin(B.yaw) + dz * Math.cos(B.yaw), dv = dx * Math.cos(B.yaw) - dz * Math.sin(B.yaw); return Math.abs(du) < B.hl + m && Math.abs(dv) < B.hw + m; });
  const nearWay = (x, z, m) => segs.some(s => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && dseg(x, z, s) < s.w / 2 + m);
  const plant = (x, z, big) => { const y = f.gy(x, z); if (R2() < (big ? 0.8 : G.tree)) { c.addTree(x, z, rg(1.25, big ? 1.95 : 1.7), 'tree'); c.occAdd(x, z, 1.8); } else if (R2() < 0.55) Pl.bush(x, y, z, rg(0.9, 1.5)); else { Pl.shrub(x, y, z, rg(0.9, 1.3)); Pl.shrub(x + rg(-1, 1), y, z + rg(-1, 1), rg(0.7, 1.1)); } nG++; };
  return () => zh2OwnR(c, 6153, () => { for (const L of lots) { // planted after the woods (zh2Woods), so they stay as they were
    if (!G.at.some(([x, z]) => inL(x, z, L))) continue;
    const xs = L.outer.map(q => q[0]), zs = L.outer.map(q => q[1]), x0 = Math.min(...xs) - G.belt, x1 = Math.max(...xs) + G.belt, z0 = Math.min(...zs) - G.belt, z1 = Math.max(...zs) + G.belt;
    for (let x = x0; x < x1; x += G.step) for (let z = z0; z < z1; z += G.step) { // the islands
      const tx = x + rg(-G.jit, G.jit), tz = z + rg(-G.jit, G.jit); if (!inL(tx, tz, L) || !f.ok(tx, tz) || f.corridor(tx, tz, 3)) continue;
      if (![0, 1, 2, 3, 4, 5].every(k => inL(tx + Math.cos(k) * G.bed, tz + Math.sin(k) * G.bed, L)) || inBay(tx, tz, G.clear) || nearWay(tx, tz, G.clear + 0.6) || !c.occFree(tx, tz, 1.2)) continue;
      f.disc('turf', tx, tz, G.bed, bc); plant(tx, tz, false);
    }
    const near = (x, z) => { for (let k = 0; k < 8; k++) for (const r of [G.belt / 2, G.belt]) if (inL(x + Math.cos(k * TAU / 8) * r, z + Math.sin(k * TAU / 8) * r, L)) return true; return false; };
    for (let x = x0; x < x1; x += G.beltStep) for (let z = z0; z < z1; z += G.beltStep) { // the belt round it, on bare lawn
      const tx = x + rg(-1.5, 1.5), tz = z + rg(-1.5, 1.5); if (R2() > G.beltP || inL(tx, tz, L) || !near(tx, tz) || !f.ok(tx, tz) || f.corridor(tx, tz, 3.5)) continue;
      if ([0, 1, 2, 3, 4, 5, 6, 7].some(k => f.surfAt(tx + Math.cos(k * TAU / 8) * 1.8, tz + Math.sin(k * TAU / 8) * 1.8)) || f.surfAt(tx, tz) || nearWay(tx, tz, 1.5) || !c.occFree(tx, tz, 1.3)) continue;
      plant(tx, tz, true);
    }
  } ZH2.lotGreen = nG; });
}
// after the Polyterrasse (ZH2C.polyGreen; the user's drone view, 2026-12-07): its lawns were bare but for OSM's six trees. Big trees
// on a jittered grid, bushes in clumps where the grass meets a path or a building, shrubs and tufts in between; off the paths and
// squares (the ground clear m round each unpaved), the buildings, every collider (walls, hedges, OSM's trees; not the terrain's steps), the terrace
// and the hall, and road m beyond the route's road; only where the route's nearest stretch is s0-s1 m
function zh2PolyGreen(c, H, corridor) {
  const A = ZH2C.polyGreen, { T, gy, ok, surfAt } = H, R = mulberry32(A.seed), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), st = c.st;
  const i0 = Math.floor((A.s0 - A.reach - 20) / DS), i1 = Math.ceil((A.s1 + A.reach + 20) / DS), box = [1e9, 1e9, -1e9, -1e9];
  for (let i = Math.floor(A.s0 / DS); i <= A.s1 / DS; i++) { const [x, z] = st.posAt(i, 1, 0); box[0] = Math.min(box[0], x - A.reach); box[1] = Math.min(box[1], z - A.reach); box[2] = Math.max(box[2], x + A.reach); box[3] = Math.max(box[3], z + A.reach); }
  const inB = zh2Blds(H, box);
  // the route's nearest metre, if that stretch is the nearest of all (another stretch of the route nearer: not this place)
  const nearS = (x, z) => { let b = 1e18, bi = -1; for (let i = i0; i <= i1; i++) { const [px, pz] = st.posAt(i, 1, 0), d = (px - x) * (px - x) + (pz - z) * (pz - z); if (d < b) { b = d; bi = i; } } return Math.sqrt(b) < st.roadDist(x, z) + 2 ? bi * DS : -1; };
  const here = (x, z) => { if (z < A.zN || !ok(x, z)) return false; const s = nearS(x, z); return s > A.s0 && s < A.s1 && st.roadDist(x, z) < A.reach; };
  const ring = (x, z, r, f) => { for (let k = 0; k < 8; k++) if (f(x + Math.cos(k * TAU / 8) * r, z + Math.sin(k * TAU / 8) * r)) return true; return false; };
  const paved = (x, z) => !!surfAt(x, z) || inB(x, z);
  // a collider in the way, but not a step of the terrain (zh2Walls: grid-aligned, a quarter cell across): those are its slopes of lawn
  const q = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, q)) {
    if (o.y0 !== undefined && (o.kind === 'wall' && o.t === 'b' && o.s === 0 && Math.min(o.hx, o.hz) === ZH2_DEM.cs / 4 || y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const free = (x, z, r, road) => here(x, z) && !paved(x, z) && !ring(x, z, r, paved) && !corridor(x, z, road) && !solid(x, z, r) && c.occFree(x, z, r);
  let nT = 0, nB = 0, nL = 0;
  const tr = A.tree; for (let x = box[0]; x < box[2]; x += tr.step) for (let z = box[1]; z < box[3]; z += tr.step) {
    const tx = x + rg(-tr.jit, tr.jit), tz = z + rg(-tr.jit, tr.jit), s = rg(tr.s[0], tr.s[1]); if (R() > tr.p || !free(tx, tz, tr.clear, tr.road)) continue;
    c.addTree(tx, tz, s, 'tree'); c.occAdd(tx, tz, 1.4 * s); nT++; }
  const bu = A.bush; for (let x = box[0]; x < box[2]; x += bu.step) for (let z = box[1]; z < box[3]; z += bu.step) {
    const tx = x + rg(-bu.jit, bu.jit), tz = z + rg(-bu.jit, bu.jit), p = R(), r = rg(bu.r[0], bu.r[1]); if (p > bu.pNear) continue;
    if (!free(tx, tz, bu.clear, bu.road)) continue; const near = ring(tx, tz, bu.near, paved) || ring(tx, tz, bu.near / 2, paved); if (!near && p > bu.pFar) continue;
    const y = gy(tx, tz); if (R() < 0.6) PL.bush(tx, y, tz, r); else { PL.shrub(tx, y, tz, r + 0.2); PL.shrub(tx + rg(-1, 1), y, tz + rg(-1, 1), r); } nB++; }
  const lo = A.low; for (let x = box[0]; x < box[2]; x += lo.step) for (let z = box[1]; z < box[3]; z += lo.step) {
    const tx = x + rg(-1, 1), tz = z + rg(-1, 1); if (R() > lo.p || !here(tx, tz) || paved(tx, tz) || corridor(tx, tz, lo.road) || !c.occFree(tx, tz, 0.5)) continue;
    const y = gy(tx, tz); if (R() < 0.35) PL.shrub(tx, y, tz, rg(0.55, 0.8)); else { PL.tuft(tx, y, tz, rg(0.9, 1.3)); c.occAdd(tx, tz, 0.5); } nL++; }
  ZH2.polyGreen = [nT, nB, nL];
}
// parks planted as a wood (ZH2C.wood): a row of big trees along the route's kerb where it runs past one, then more on a jittered
// grid within reach m of the route, off the park's paths (the ground clear m round each trunk unpaved), its buildings, walls
// and the trees OSM has, and road m beyond the route's road.
// Its own random numbers for the places (the trees' own looks draw on the stage's)
function zh2Woods(c, woods, f) {
  const W = ZH2C.wood, R = mulberry32(2718), rg = (a, b) => a + (b - a) * R();
  const bare = (x, z) => { if (f.surfAt(x, z)) return false; for (let k = 0; k < 8; k++) if (f.surfAt(x + Math.cos(k * TAU / 8) * W.clear, z + Math.sin(k * TAU / 8) * W.clear)) return false; return true; };
  const inW = (x, z) => woods.some(({ outer, holes }) => zhIn(x, z, outer) && !holes.some(h => zhIn(x, z, h)));
  let n = 0;
  // the row along the route's kerb first (the photos: big trees right behind the pavement)
  for (let i = 0; i < c.N; i += Math.round(W.row / DS)) for (const sd of [1, -1]) {
    let a = null, b = null; for (let l = c.half + 1; l < c.half + 14 && b == null; l += 0.5) { const [x, z] = c.st.posAt(i, sd, l), bare = !f.surfAt(x, z) && inW(x, z); if (bare && a == null) a = l; else if (!bare && a != null) { if (l - a >= 2 * W.edge) b = l; else a = null; } }
    if (a == null) continue; const l = b == null ? a + W.edge + 0.5 : (a + b) / 2, [x, z] = c.st.posAt(i, sd, l), s = rg(W.rs[0], W.rs[1]);
    if (b == null && c.half + 14 - a < 2 * W.edge) continue;
    if (!f.ok(x, z) || !c.occFree(x, z, 0.6 * s)) continue; c.addTree(x, z, s, 'tree'); n++;
  }
  for (const { outer, holes } of woods) {
    const xs = outer.map(q => q[0]), zs = outer.map(q => q[1]);
    for (let x = Math.min(...xs) + W.step / 2; x < Math.max(...xs); x += W.step) for (let z = Math.min(...zs) + W.step / 2; z < Math.max(...zs); z += W.step) {
      const tx = x + rg(-W.jit, W.jit), tz = z + rg(-W.jit, W.jit), s = rg(W.s[0], W.s[1]), keep = R() < W.p;
      if (!keep || !zhIn(tx, tz, outer) || holes.some(h => zhIn(tx, tz, h)) || !f.ok(tx, tz)) continue;
      const d = f.rd(tx, tz); if (d > W.reach || d < c.half + W.road || !bare(tx, tz) || !c.occFree(tx, tz, 0.8 * s)) continue;
      c.addTree(tx, tz, s, 'tree'); n++;
    }
  }
  ZH2.woodTrees = n;
}
/* ---- The start and the first curve (the GLC forecourt and the hairpin round the ASVZ, about 0-140 m), matched by eye to two
   Google Earth views sent on 2026-12-05 (from above the start looking west into the hairpin; the statue and its stairs from the
   south). Nothing is traced from them: every line comes from OpenStreetMap (the street's ways with their lanes and cycleway
   tags, the pavements, the tram tracks, the stairs' way and step count, the statue's node) or from the 3D model (the ETZ's
   terrace); the sizes of what neither maps (the island, the planters, the bank's tree) are estimates.
   - The street (zh2StreetFill): OSM draws Gloriastrasse 9.6 m wide round its centreline, but its kerbs are the pavements', 13 m
     apart round the hairpin (a lane down with its tram, the tram's own lane up, a lane for cars and an advisory bike lane: OSM's
     lanes, vehicle:lanes and cycleway tags), so grass showed between the road and its pavements. Every metre along it a ray goes
     out either side of the centreline to the first pavement, path, lawn, site or building: the kerb. The asphalt fills the
     street out to it; beyond max m an unmapped strip is a pavement (the photos); another street's asphalt beyond our own is a
     junction's mouth (no kerb).
   - Pavements there: grey asphalt, raised, a granite kerb along every kerb line (zh2StartDress); the GLC's forecourt is grey
     asphalt too (photo 1 of the second set).
   - Behind the start (zh2Garden, ZH2.FORE): the forecourt's wall along OSM's wall line, its foot on the forecourt, a raised
     planted bed behind it at the garden's own height (the terrain 3.5 m in front of the wall lowered to the forecourt's), a
     railing along the path above, shrubs, tufts and three trees; the car starts 4-5 m from the wall (START, gen.startIdx).
   - By the ASVZ (zh2Lawn, ZH2S.lawn): a lawn on every unpaved metre between the road, the ASVZ, the GLL and the GLM, the
     paths over it plain grey, the big bush, shrubs, two staggered rows of shrubs along the GLL's car park, three trees.
   - The junction on the right curve (zh2Junction, zh2JunctionDress, ZH2S.junction): asphalt from the main road out to the
     pavements round the mouths of Häldeliweg and Moussonstrasse, Häldeliweg's mouth open (the pavement across it left out),
     granite kerbs, give-way teeth along the main road's edge at both mouths, the yellow zebra across Moussonstrasse, the
     Zone 30 chequers across Häldeliweg, the planted wedge between the two with three big trees and shrubs, a planted bed
     with bushes between the GLL's car park and Häldeliweg.
   - The markings as the photos show them (zh2StartDress): a solid white edge line along both kerbs (the outer one clear of the
     tram), a dashed white line between the two tram tracks, a dashed white line between the tram's lane and the cars', the yellow
     dashed line of the bike lane (Switzerland's colour for them) along the inner kerb, the detector loop with its short dashes in
     the lane up past the GLC, give-way teeth across Sternwartstrasse's mouth and the yellow zebra on the south leg (OSM: unmarked).
   - The island in front of the ETZ's annex: its white kerb wall, gravel and shrubs, Thalmann's sculpture (10.5 m of white
     concrete, OSM), the garage's green vent box on the pavement beside it; the stairs (OSM: 32 steps up to the ETZ's entrance)
     widening towards the street, white cheek walls; the ETZ's terrace on its annex (the 3D model's roof) in brown slabs with
     planters of grass and shrubs along its edges over the island and the garage ramp, a tactile strip at the top of the stairs;
     the green bank inside the hairpin by the ASVZ with its big tree and shrubs (the copse every hairpin gets is off here). ---- */
const ZH2S = {
  box: [590, -505, 720, -385], // the start's area (x0, z0, x1, z1): its pavements are drawn as raised slabs
  // Gloriastrasse: its ways east of the hairpin (OSM: any of their points within 0.6 m of one of these), the hairpin's way (points near
  // both of these; Sternwartstrasse meets it at its apex), the lane down's centreline
  // east of it (the rays' centreline starts there), where the rays stop on the south leg (z1), how far each looks, the furthest a
  // kerb may be from the centreline either side (out: the hairpin's outside along the GLC, outW west of xW or south of zW; in: its inside; inE
  // east of xE, where the lane up joins and the street is two ways wide; another street's asphalt beyond `mouth` m is a junction), and a pavement's width where the photos show one OSM doesn't map
  street: { ways: [[696.3, -456.0], [681.9, -455.1]], hp: [[628.5, -445.9], [672.6, -461.7]], down: [[704.5, -454.1], [696.3, -456.0]], z1: -300, reach: 13,
    on: [[687.8, -337.2], [663.6, -283.7]], // past the junction: Gloriastrasse on round the right curve (OSM's way with both points)
    mouth: 4.8, max: { out: 6.4, outW: 9, xW: 645, zW: -455, in: 8.8, inE: 12.2, xE: 673, zS: -440, outS: 6.6 }, walk: 2.4 }, // outS: the site's side south of zS (a pavement along its hoarding, photos 2 and 3)
  // the markings (m across the street from the kerb or track named): the inner edge line from the inner kerb, the bike lane's yellow
  // line from it, the car lane's line from the inner track (and at least laneMin from the bike lane's), the outer edge line from the
  // outer track (and at least edgeOutMin inside the outer kerb); dashes [dash, period]; the detector loop at x, its short dashes
  // either side of it out to x `to`; the give-way teeth
  mark: { w: 0.13, edgeIn: 0.3, bike: 1.7, lane: 2.9, laneMin: 2.8, edgeOut: 1.8, edgeOutMin: 0.4, dashLane: [2.6, 5.6], dashMid: [3, 6], dashBike: [2, 5.6], white: '#ecebe6', yellow: '#e8c23a',
    loop: { x: 688, len: 2.6, wid: 1.1, pair: 1.05, to: 703, dash: [1, 2] }, teeth: { base: 0.55, h: 0.65, step: 1.0, off: 0.3 } },
  zebra: [[621.1, -435.6], [637.4, -441.2]], // the south leg's crossing (OSM's way, mapped unmarked; the photos: yellow bars)
  kerb: { w: 0.22, up: 0.17, col: '#cfcbc1' },
  col: { court: '#828385', side: '#97989a', bed: '#ddd7c8', wall: '#f1efe9', art: '#e9e7e1', step: ['#dbd9d2', '#cbc8c0'], vent: '#3e6a4c', grate: '#b9bdb9', tactile: '#e3b33a',
    green: ['#55703a', '#4b6634', '#64803f', '#6f8a44'], grass: ['#a69a55', '#b3a35c', '#8f8a4c'] },
  statue: [663.1, -479.7], // Fredi Thalmann's sculpture (OSM's node): white slabs along the stairs, the tallest 10.5 m
  // the island: its outline (between the pavement, the path along the annex's foot and the stairs), the corner toward the stairs'
  // foot rounded (from, control, to), its kerb wall's height
  island: { poly: [[651.8, -472.7], [662.8, -470.6], [669.6, -475.3], [664.5, -480.6], [661.3, -483.8], [652.6, -476.3]], round: [[662.8, -470.6], [668.6, -471.0], [669.6, -475.3]], wall: 0.45,
    shrubs: [[654.6, -474.0, 1.0], [656.2, -476.4, 1.15], [658.4, -478.6, 1.05], [653.8, -475.6, 0.8], [660.2, -480.8, 0.85]] },
  vent: [655.8, -471.1, 2.4, 1.2, 0.8], // the garage's green vent box on the pavement by the island: x, z, length, width, height
  // the stairs (OSM: 32 steps from b up to t): half-widths left and right at the bottom and the top (they widen towards the street,
  // the photos), the cheek walls' height over the steps
  stair: { b: ZH2.STAIR.b, t: ZH2.STAIR.t, n: 32, left: [2.7, 2.2], right: [4.4, 2.4], cheek: 0.95 },
  // the terrace on the ETZ's annex (the 3D model's flat roofs within r m of x, z and less than h m over the building's base): brown
  // slabs; planters along its edges over the island and the garage ramp (each from a to b, inside toward `in`), pw wide, ph high
  terrace: { x: 652, z: -488, r: 15, h: 13, planters: [[[640.4, -486.1], [649.2, -477.0]], [[649.8, -477.5], [658.6, -486.2]]], in: [645, -487], pw: 1.3, ph: 0.6 },
  // inside the hairpin by the ASVZ: a green bank (between the pavement and the ASVZ's north-west front), its big tree, shrubs
  // behind the start (zh2Garden, photo 1): the garden over the wall (OSM's 1172351606), its ground at least min m over the forecourt
  // and lift m over the model's; the wall thick m thick, over_ m over the garden at its back; the railing along the path's
  // garden side (that garden's outline); the gardens beyond the path (1172351607, 1172351608); tufts and shrubs [over the wall, beyond];
  // a few small trees (x, z, scale) where the photos show them
  garden: { over: [[698.3, -478.2], [701.6, -481.4], [712.1, -471.1], [714.5, -464.6], [729.5, -458.2], [729.2, -457.5], [719.1, -460.1], [718.8, -458.0], [709.1, -460.1], [710.4, -466.3]],
    min: 1.3, lift: 0.04, thick: 0.35, over_: 0.12, wall: '#d3c6a6', coping: '#e2d9c3', steel: '#6f7477',
    rail: [[701.6, -481.4], [712.1, -471.1], [714.5, -464.6], [729.5, -458.2]],
    beds: [[[716.2, -466.3], [730.7, -459.9], [736.9, -454.1], [744.9, -452.4], [745.4, -452.6], [740.9, -457.7], [742.9, -460.4], [722.6, -480.2], [720.8, -478.8], [712.7, -486.2], [710.7, -484.4]],
      [[711.1, -490.8], [724.8, -504.3], [734.9, -494.8], [721.0, -481.5], [715.8, -485.8]]],
    tufts: [150, 320], shrubs: [26, 60], trees: [[724.5, -470.5, 1.2], [719.0, -476.5, 1.0], [733.0, -461.5, 1.1]] },
  // between the straight and the ASVZ (photo 2): the lawns (every unpaved metre inside poly but the buildings), its paths in plain
  // grey (no paving), the big bush (x, z, radius), a few shrubs by the GLL; the strip between the pavement and the GLL's car park
  // (photos 2 and 3): shrubs along `strip` (from, to: a line beside the pavement), every step m, two rows w apart, and its small trees
  lawn: { poly: [[640.5, -432.0], [650.5, -415.3], [658.9, -402.6], [690.2, -357.9], [699.3, -367.1], [691.2, -375.4], [688.6, -372.9], [674.9, -387.0], [688.2, -399.8], [692.7, -403.5], [700.2, -410.7], [688.5, -422.8], [682.0, -416.0], [670.5, -404.7], [655.6, -419.7], [647.3, -428.2], [651.6, -432.4], [644.9, -439.2]],
    bush: [667.0, -398.5, 1.9], shrubs: [[676.2, -390.4, 1.1], [672.5, -393.0, 0.9], [679.8, -388.6, 1.0], [652.6, -424.6, 0.9], [649.0, -429.5, 1.0]],
    strip: [[689.3, -362.4], [677.4, -379.2]], step: 1.25, w: 1.1, trees: [[686.6, -366.3, 1.25], [682.8, -371.6, 1.15], [679.3, -376.6, 1.3]] },
  // the junction on the right curve (photo 3): its asphalt from the main road's centre out to the pavements' lines round the mouths of
  // Häldeliweg and Moussonstrasse (zone; the raised pavements over its edge), the pavements in `box` raised (OSM's footways but the
  // crossing, which is the yellow zebra), give-way teeth across both mouths (from, to; the teeth point into the side street), the
  // Zone 30 gate's chequers across Häldeliweg (centre, across: the street's direction, its width, two rows), the planted wedge between
  // the two (its outline) with two big trees and shrubs (the photo; OSM maps none there)
  junction: { box: [660, -372, 730, -300],
    zone: [[686.6, -363.0], [690.2, -357.9], [693.2, -353.4], [695.6, -352.9], [697.9, -345.0], [699.0, -342.1], [707.0, -339.4], [713.9, -336.4], [721.6, -332.5], [715.7, -326.7], [713.5, -328.0], [706.2, -330.1], [701.1, -330.4], [697.4, -329.5], [695.3, -327.3], [692.7, -323.5], [689.9, -318.0], [681.6, -318.0], [684.2, -323.0], [686.4, -328.4], [687.2, -331.4], [687.8, -337.2], [687.2, -343.2], [686.4, -346.2], [684.8, -350.2], [681.5, -356.1], [677.0, -363.0]],
    zebra: [[701.1, -330.4], [702.4, -340.9]], teeth: [[[697.9, -342.6], [696.6, -329.3]], [[691.3, -352.6], [694.0, -345.6]]],
    mouth: [[695.4, -342.6], [698.6, -344.2], [695.4, -354.6], [691.6, -353.8]], /* Häldeliweg's mouth is open asphalt: the pavement stops either side */ chequer: { at: [699.6, -353.6], dir: [0.588, -0.809], w: 4.2, sq: 0.5 },
    wedge: [[697.6, -344.4], [699.6, -343.2], [707.3, -340.6], [711.3, -338.8], [715.4, -345.6], [719.9, -351.0], [722.0, -378.4], [720.0, -380.0], [697.0, -347.6]],
    trees: [[705.0, -345.5, 2.4], [713.0, -351.0, 2.3], [717.5, -362.0, 1.9]], shrubs: 26,
    bed: [[687.5, -367.5], [693.5, -357.5], [695.0, -353.5], [699.5, -352.0], [707.0, -361.0], [699.5, -365.0], [694.5, -371.5]], bedShrubs: 16 }, // the bed between the GLL's car park, the pavement and Häldeliweg: bushes
  bank: { poly: [[639.0, -441.4], [639.7, -448.0], [643.8, -452.7], [650.3, -455.1], [654.6, -454.6], [656.4, -451.2], [645.0, -440.2]], tree: [[642.6, -444.8, 2.1]], shrubs: 10 },
};
const zh2Near = (p, q, r) => p.some(a => Math.hypot(a[0] - q[0], a[1] - q[1]) < r);
const zh2InBox = (p, b) => p.some(a => a[0] > b[0] && a[0] < b[2] && a[1] > b[1] && a[1] < b[3]);
function zh2Terrace(a, b, e, base) { const T = ZH2S.terrace, x = (a[0] + b[0] + e[0]) / 3, z = (a[2] + b[2] + e[2]) / 3; return Math.hypot(x - T.x, z - T.z) < T.r && a[1] - base < T.h; }

// Gloriastrasse from kerb to kerb round the start's hairpin (ZH2S.street): returns its centreline samples and each side's kerb
// ({ t: m from the centreline, kind: 'kerb' | 'open' (a pavement drawn behind it) | 'mouth' (a junction), road: the kind of street
// in a mouth }), for zh2StartDress
function zh2StreetFill(c, H) {
  const S = ZH2S.street, MX = S.max, { ways, area } = H;
  area('grass', ZH2S.bank.poly, [], 0); // the bank inside the hairpin: a lawn, so the rays stop at it and nothing paves it
  const hp = ways.find(([k, p]) => k === 'r' && S.hp.every(q => zh2Near(p, q, 0.6))); if (!hp) return null;
  const on = ways.find(([k, p]) => k === 'r' && S.on.every(q => zh2Near(p, q, 0.6)));
  const ours = new Set(ways.filter(([k, p]) => k === 'r' && S.ways.some(q => zh2Near(p, q, 0.6))).concat([hp], on ? [on] : []));
  const hpP = hp[1].slice(); if (hpP[0][1] > hpP[hpP.length - 1][1]) hpP.reverse(); // from its east end round the hairpin to the south leg
  const onP = on ? on[1].slice() : []; if (onP.length && Math.hypot(onP[0][0] - hpP[hpP.length - 1][0], onP[0][1] - hpP[hpP.length - 1][1]) > 1) onP.reverse(); // on from the junction
  const line = S.down.concat(hpP, onP.slice(1)), pts = [];
  // every metre along it, stopping on the south leg; the direction over 2 m either side
  for (let i = 0, rest = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let u = rest;
    for (; u < L; u += 1) { const x = a[0] + (b[0] - a[0]) * u / L, z = a[1] + (b[1] - a[1]) * u / L; if (z > S.z1) { i = line.length; break; } pts.push({ x, z }); }
    rest = u - L;
  }
  const max = (q, sd) => sd > 0 ? (q.z > MX.zS ? MX.outS : q.x > MX.xW && q.z < MX.zW ? MX.out : MX.outW) : q.x > MX.xE && q.z < MX.zW ? MX.inE : MX.in;
  const SF = zh2Kerbs(c, H, pts, { reach: S.reach, mouth: S.mouth, walk: S.walk, max, ours, platformEnd: 2 }); if (!SF) return null;
  ZH2.startSF = SF;
  ZH2.startStreet = { n: SF.pts.length, mouths: SF.out.filter(q => q.kind === 'mouth').length + SF.inn.filter(q => q.kind === 'mouth').length, open: SF.out.filter(q => q.kind === 'open').length + SF.inn.filter(q => q.kind === 'open').length };
  return SF;
}

// a street from kerb to kerb along centreline samples pts ({ x, z }, a metre apart): each sample looks out either side (rays every
// 0.1 m from 1.5 m to S.reach) for the first pavement, path, lawn, gravel or building (its kerb), another street's asphalt beyond
// S.mouth m (a junction's mouth) or, with S.merge, its own asphalt at S.max (another carriageway of the same street beside it,
// 'merge': no kerb); S.max(q, sd) the furthest a kerb may be (sd 1 right, -1 left), S.ours the street's own ways. Fills the
// asphalt (and an open side's pavement, S.walk m) and returns { pts, out: right side, inn: left side }, each side's
// { t: m from the centreline, kind: 'kerb' | 'open' | 'mouth' | 'merge', road, walk }
function zh2Kerbs(c, H, pts, S) {
  const { ways, drape, stamp, surfAt, greenAt, O, pl } = H, ours = S.ours;
  const n = pts.length; if (n < 4) return null;
  pts.forEach((q, k) => { const a = pts[Math.max(0, k - 2)], b = pts[Math.min(n - 1, k + 2)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; q.dx = (b.x - a.x) / L; q.dz = (b.z - a.z) / L; q.nx = -q.dz; q.nz = q.dx; }); // n: to the right, the hairpin's outside
  // what lies beside the street: segments of every street and path in 4 m buckets, buildings, lawns and sites
  const PED = new Set(['f', 'p', 't', 'g', 'P', 'c']), BK = 4, bk = new Map(), key = (i, j) => i * 100003 + j;
  const xs = pts.map(q => q.x), zs = pts.map(q => q.z), X0 = Math.min(...xs) - S.reach - 6, X1 = Math.max(...xs) + S.reach + 6, Z0 = Math.min(...zs) - S.reach - 6, Z1 = Math.max(...zs) + S.reach + 6;
  for (const wy of ways) { const [k, p, w] = wy; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], r = w / 2;
    if (Math.max(a[0], b[0]) < X0 || Math.min(a[0], b[0]) > X1 || Math.max(a[1], b[1]) < Z0 || Math.min(a[1], b[1]) > Z1) continue;
    const g = { k, a, b, r, own: ours.has(wy) };
    for (let I = Math.floor((Math.min(a[0], b[0]) - r) / BK); I <= Math.floor((Math.max(a[0], b[0]) + r) / BK); I++) for (let J = Math.floor((Math.min(a[1], b[1]) - r) / BK); J <= Math.floor((Math.max(a[1], b[1]) + r) / BK); J++) { const kk = key(I, J); if (!bk.has(kk)) bk.set(kk, []); bk.get(kk).push(g); } } }
  const blds = O.bld.map(b => pl(b[3])).concat((ZH2.bldFoot || []).map(b => b.f)).filter(f => f.some(q => q[0] > X0 && q[0] < X1 && q[1] > Z0 && q[1] < Z1))
    .map(f => ({ f, x0: Math.min(...f.map(q => q[0])), x1: Math.max(...f.map(q => q[0])), z0: Math.min(...f.map(q => q[1])), z1: Math.max(...f.map(q => q[1])) }));
  const dseg = (x, z, s) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - s.a[0] - t * dx, z - s.a[1] - t * dz); };
  const what = (x, z) => { let road = null, own = false; for (const g of bk.get(key(Math.floor(x / BK), Math.floor(z / BK))) || []) if (dseg(x, z, g) < g.r) { if (PED.has(g.k)) return 'kerb'; if (!g.own) road = g.k; else own = true; }
    if (greenAt(x, z) || surfAt(x, z) === 3) return 'kerb'; for (const B of blds) if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1 && zhIn(x, z, B.f)) return 'kerb'; return road ? 'road:' + road : own ? 'own' : null; };
  const side = (sd) => pts.map(q => {
    const mx = S.max(q, sd), mg = S.merge && S.merge(q, sd), reach = mg ? Math.min(S.reach, mx + 0.6) : S.reach; let kerb = null, road = null, rk = null; // a side that merges looks no further than its own half
    for (let t = 1.5; t <= reach; t += 0.1) { const h = what(q.x + q.nx * t * sd, q.z + q.nz * t * sd); if (h === 'kerb') { kerb = t; break; } if (h && h !== 'own' && road == null && t > S.mouth) { road = t; rk = h.slice(5); } }
    if (kerb != null && kerb <= mx && road == null) return { t: kerb, kind: 'kerb' };
    if (road != null && (kerb == null || road < kerb)) return { t: mx, kind: 'mouth', road: rk };
    if (mg) return { t: mx, kind: 'merge' };
    return { t: mx, kind: 'open', walk: Math.min(kerb == null ? 1e9 : kerb, mx + S.walk) };
  });
  const out = side(1), inn = side(-1);
  // smoothing: a lone sample of another kind takes its neighbours'; the kerb's offset a running median of 5, then a mean of 3, within
  // each run of one kind; a mouth's kerb line runs straight across from the kerb before it to the one after it
  for (const A of [out, inn]) {
    for (let k = 1; k + 1 < n; k++) if (A[k - 1].kind === A[k + 1].kind && A[k].kind !== A[k - 1].kind) Object.assign(A[k], { kind: A[k - 1].kind, t: (A[k - 1].t + A[k + 1].t) / 2, road: A[k - 1].road, walk: A[k - 1].walk });
    const same = (k, j) => A[j] && A[j].kind === A[k].kind;
    const med = A.map((q, k) => { const v = []; for (let j = k - 2; j <= k + 2; j++) if (same(k, j)) v.push(A[j].t); v.sort((a, b) => a - b); return v[v.length >> 1]; });
    A.forEach((q, k) => { let s = 0, m = 0; for (let j = k - 1; j <= k + 1; j++) if (same(k, j)) { s += med[j]; m++; } q.t = s / m; });
    for (let k = 0; k < n; k++) if (A[k].kind === 'mouth') { let a = k; while (a >= 0 && A[a].kind === 'mouth') a--; let b = k; while (b < n && A[b].kind === 'mouth') b++;
      const ta = a >= 0 ? A[a].t : null, tb = b < n ? A[b].t : null; A[k].t = ta != null && tb != null ? ta + (tb - ta) * (k - a) / (b - a) : ta != null ? ta : tb != null ? tb : A[k].t; }
    // ease: a kerb that runs straight but is found in steps (kerb and open by turns: the sports field's side), its offset a mean over
    // ±ease samples of the run of kerb and open it lies in
    if (S.ease) { const kb = (q) => q && (q.kind === 'kerb' || q.kind === 'open'), t0 = A.map(q => q.t);
      A.forEach((q, k) => { if (!kb(q)) return; let s = 0, m = 0; for (let j = k; j >= k - S.ease && kb(A[j]); j--) { s += t0[j]; m++; } for (let j = k + 1; j <= k + S.ease && kb(A[j]); j++) { s += t0[j]; m++; } q.t = s / m; }); }
  }
  // At the start, the first two rays hit the platform noses across the
  // crossing. Carry the straight street width back to the end of the stop.
  if (S.platformEnd) for (const side of [inn, out]) {
    for (let k = 0; k < S.platformEnd; k++) side[k].t = side[S.platformEnd].t;
  }
  // the asphalt from kerb to kerb (two triangles a metre, laid exactly) and its cells; the pavements behind the open kerbs
  const at = (k, t) => [pts[k].x + pts[k].nx * t, pts[k].z + pts[k].nz * t];
  const fillTri = (k, a, b, d) => { drape(k, [a, b, d]); const x0 = Math.floor(Math.min(a[0], b[0], d[0])), x1 = Math.ceil(Math.max(a[0], b[0], d[0])), z0 = Math.floor(Math.min(a[1], b[1], d[1])), z1 = Math.ceil(Math.max(a[1], b[1], d[1]));
    const sg = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) { const P2 = [x + 0.5, z + 0.5], s1 = sg(a, b, P2), s2 = sg(b, d, P2), s3 = sg(d, a, P2); if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) stamp(P2[0], P2[1], k === 'asphalt' ? 1 : 2); } };
  for (let k = 0; k + 1 < n; k++) {
    const l0 = at(k, -inn[k].t), l1 = at(k + 1, -inn[k + 1].t), r0 = at(k, out[k].t), r1 = at(k + 1, out[k + 1].t);
    fillTri('asphalt', l0, l1, r1); fillTri('asphalt', l0, r1, r0);
    for (const [A, sd] of [[out, 1], [inn, -1]]) if (A[k].kind === 'open' && A[k + 1].kind === 'open') {
      const a0 = at(k, sd * A[k].t), a1 = at(k + 1, sd * A[k + 1].t), b0 = at(k, sd * A[k].walk), b1 = at(k + 1, sd * A[k + 1].walk);
      if (A[k].walk - A[k].t > 0.3 && A[k + 1].walk - A[k + 1].t > 0.3) { fillTri('side', a0, a1, b1); fillTri('side', a0, b1, b0); } }
  }
  return { pts, out, inn };
}

// the footprints of the buildings round a box (x0, z0, x1, z1), and a test for a point in one of them
function zh2Blds(H, b) { const f = H.O.bld.map(q => H.pl(q[3])).concat((ZH2.bldFoot || []).map(q => q.f)).filter(f => f.some(q => q[0] > b[0] - 40 && q[0] < b[2] + 40 && q[1] > b[1] - 40 && q[1] < b[3] + 40));
  return (x, z) => f.some(p => zhIn(x, z, p)); }
// the metre cells inside poly whose middle passes want(x, z), laid as layer k; then every paved cell next to one too (the pavement or
// street over it covers it, so the layer reaches under their edges; spill: a layer name lays the street's cells in that one, below
// the asphalt, for a raised layer that would cover its edge; false: none); returns the cells
function zh2Cells(H, k, poly, want, spill = true) { const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]), X0 = Math.floor(Math.min(...xs)), X1 = Math.ceil(Math.max(...xs)), Z0 = Math.floor(Math.min(...zs)), Z1 = Math.ceil(Math.max(...zs)), W = X1 - X0, on = new Uint8Array(W * (Z1 - Z0)), cells = [];
  for (let z = Z0; z < Z1; z++) for (let x = X0; x < X1; x++) if (zhIn(x + 0.5, z + 0.5, poly) && H.ok(x + 0.5, z + 0.5) && want(x + 0.5, z + 0.5)) { on[(z - Z0) * W + x - X0] = 1; cells.push([x + 0.5, z + 0.5]); }
  for (let z = Z0 - 1; z <= Z1; z++) for (let x = X0 - 1; x <= X1; x++) { const me = z >= Z0 && z < Z1 && x >= X0 && x < X1 && on[(z - Z0) * W + x - X0];
    let k2 = k; if (!me) { const sf = H.surfAt(x + 0.5, z + 0.5); if (!spill || !sf || !H.ok(x + 0.5, z + 0.5)) continue; if (spill !== true && sf === 1) k2 = spill; let nb = false; for (let dz = -1; dz <= 1 && !nb; dz++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx - X0, v = z + dz - Z0; if (u >= 0 && v >= 0 && u < W && v < Z1 - Z0 && on[v * W + u]) { nb = true; break; } } if (!nb) continue; }
    H.drape(k2, [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]]); }
  return cells; }

// the junction on the right curve (photo 3, ZH2S.junction): asphalt over the zone, from the main road out to the pavements' lines
function zh2Junction(c, H) { H.area('asphalt', ZH2S.junction.zone, [], 1); }
// its kerbs along the raised pavements, the zebra across Moussonstrasse, the give-way teeth, Häldeliweg's chequers, the planted wedge
function zh2JunctionDress(c, H) {
  const J = ZH2S.junction, { T, gy, ok, strip, drape, surfAt } = H, K = ZH2S.kerb, R = mulberry32(3373), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), wc = col(ZH2S.mark.white);
  // granite kerbs on both edges of every raised pavement here, wherever the street's asphalt lies just beyond the edge
  for (const [k, p, w] of H.ways) { if (k !== 'f' || !zh2InBox(p, J.box) || [ZH2S.zebra, J.zebra].some(zb => zb.every(q => zh2Near(p, q, 0.6)))) continue;
    for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, n = Math.ceil(L);
      for (let q = 0; q < n; q++) { const um = (q + 0.5) * L / n, mx = a[0] + ux * um, mz = a[1] + uz * um; if (!zh2InBox([[mx, mz]], J.box)) continue;
        for (const sd of [-1, 1]) { const ex = mx + nx * sd * (w / 2 + 0.45), ez = mz + nz * sd * (w / 2 + 0.45), ix = mx + nx * sd * (w / 2 - 0.4), iz = mz + nz * sd * (w / 2 - 0.4); if (!ok(ex, ez) || surfAt(ex, ez) !== 1 || !zhIn(ex, ez, J.zone)) continue;
          const kx = mx + nx * sd * (w / 2 - K.w / 2), kz = mz + nz * sd * (w / 2 - K.w / 2), g = Math.min(gy(kx, kz), gy(ex, ez)); T.add(P.box, kx, g - 0.1, kz, Math.atan2(ux, uz), K.w, K.up + 0.1 + Math.max(0, gy(ix, iz) - g), L / n + 0.04, K.col); } } } }
  // the yellow zebra across Moussonstrasse: bars along the street, on its asphalt only
  { const [p0, p1] = J.zebra, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L, zc = col(ZH2C.zebra);
    for (let s = 0.25; s < L; s += 1.0) { const x = p0[0] + ux * s, z = p0[1] + uz * s; if (surfAt(x, z) !== 1) continue; strip('mark', [x - uz * 1.6, z + ux * 1.6], [x + uz * 1.6, z - ux * 1.6], 0.5, zc); } }
  // give-way teeth across both mouths, pointing into the side street (away from the main road's centre)
  for (const [a, b] of J.teeth) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, T2 = ZH2S.mark.teeth; let nx = -uz, nz = ux;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [cx, cz] = [687.8, -337.2]; if ((m[0] - cx) * nx + (m[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
    for (let s = T2.step / 2; s < L; s += T2.step) { const bx = a[0] + ux * s, bz = a[1] + uz * s, hb = T2.base / 2; drape('mark', [[bx - ux * hb, bz - uz * hb], [bx + ux * hb, bz + uz * hb], [bx + nx * T2.h, bz + nz * T2.h]], wc); } }
  // the Zone 30 gate's chequers across Häldeliweg: two rows of white squares, every other one
  { const C2 = J.chequer, [dx, dz] = C2.dir, ax = -dz, az = dx, n = Math.round(C2.w / C2.sq);
    for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) { if ((r + k) % 2) continue; const u = (r - 1) * C2.sq, v = -C2.w / 2 + k * C2.sq, x0 = C2.at[0] + dx * u + ax * v, z0 = C2.at[1] + dz * u + az * v;
      drape('mark', [[x0, z0], [x0 + dx * C2.sq, z0 + dz * C2.sq], [x0 + dx * C2.sq + ax * C2.sq, z0 + dz * C2.sq + az * C2.sq], [x0 + ax * C2.sq, z0 + az * C2.sq]], wc); } }
  // the wedge between Häldeliweg and Moussonstrasse: planted under two big trees, shrubs
  const inB = zh2Blds(H, [690, -385, 730, -325]), cells = zh2Cells(H, 'plant', J.wedge, (x, z) => !surfAt(x, z) && !inB(x, z));
  for (const [x, z, sc] of J.trees) if (ok(x, z)) PL.tree(x, gy(x, z), z, sc);
  for (let k = 0, t = 0; k < J.shrubs && t < 400 && cells.length; t++) { const [x0, z0] = cells[Math.floor(R() * cells.length)], x = x0 + rg(-0.4, 0.4), z = z0 + rg(-0.4, 0.4); if (!c.occFree(x, z, 1.0)) continue; PL.shrub(x, gy(x, z), z, rg(0.9, 1.4)); k++; }
  for (const [x, z] of cells) if (R() < 0.25 && c.occFree(x, z, 0.3)) PL.tuft(x, gy(x, z), z, rg(0.8, 1.2));
  const bed = zh2Cells(H, 'plant', J.bed, (x, z) => !surfAt(x, z) && !inB(x, z));
  for (let k = 0, t = 0; k < J.bedShrubs && t < 300 && bed.length; t++) { const [x0, z0] = bed[Math.floor(R() * bed.length)], x = x0 + rg(-0.4, 0.4), z = z0 + rg(-0.4, 0.4); if (!c.occFree(x, z, 1.1)) continue; PL.shrub(x, gy(x, z), z, rg(1.0, 1.5)); k++; }
}

// by the ASVZ (photo 2, ZH2S.lawn): lawns on every unpaved metre, the big bush, shrubs, the strip by the GLL's car park
function zh2Lawn(c, H) {
  const LW = ZH2S.lawn, { T, gy, ok, surfAt } = H, R = mulberry32(2929), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R);
  const xs = LW.poly.map(q => q[0]), zs = LW.poly.map(q => q[1]), inB = zh2Blds(H, [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]);
  zh2Cells(H, 'lawn', LW.poly, (x, z) => !surfAt(x, z) && !inB(x, z));
  const bare = (x, z, r) => ok(x, z) && !surfAt(x, z) && !inB(x, z) && c.occFree(x, z, r);
  { const [x, z, r] = LW.bush; PL.bush(x, gy(x, z), z, r); }
  for (const [x, z, sc] of LW.shrubs) if (bare(x, z, 0.8)) PL.shrub(x, gy(x, z), z, sc);
  for (const [x, z, sc] of LW.trees) if (ok(x, z)) PL.tree(x, gy(x, z), z, sc);
  // the strip: two staggered rows of shrubs along it, a gap here and there
  { const [a, b] = LW.strip, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux;
    for (let s = 0.4, r = 0; s < L; s += LW.step, r++) { if (R() < 0.12) continue; const v = (r % 2 ? 0.5 : -0.5) * LW.w + rg(-0.2, 0.2), x = a[0] + ux * s + nx * v, z = a[1] + uz * s + nz * v; if (!ok(x, z) || surfAt(x, z) || inB(x, z)) continue; PL.shrub(x, gy(x, z), z, rg(0.95, 1.35)); } }
}

// the start's dressing (ZH2S): the kerbs and markings of Gloriastrasse round the hairpin (from zh2StreetFill), the statue's island,
// the stairs, the ETZ's terrace and its planters, the bank inside the hairpin
function zh2StartDress(c, H, SF) {
  const { T, strip, drape, area, surfAt, gy, ok } = H, M = ZH2S.mark, C = ZH2S.col, R = mulberry32(5121), rg = (a, b) => a + (b - a) * R();
  const wc = col(M.white), yc = col(M.yellow);
  const seg = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[0] - a[0], b[1] - a[1])];
  // a line along points (null breaks it): solid, or dashed [dash, period] by its length so far
  const line = (P2, cl, dash, w = M.w) => { let s = 0;
    for (let k = 0; k + 1 < P2.length; k++) { const a = P2[k], b = P2[k + 1]; if (!a || !b) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
      const pt = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      if (!dash) strip('mark', a, b, w, cl);
      else { let u = s; while (u < s + L - 1e-6) { const m = Math.floor(u / dash[1] + 1e-9), on1 = m * dash[1] + dash[0]; if (u < on1) { const e = Math.min(on1, s + L); strip('mark', pt((u - s) / L), pt((e - s) / L), w, cl); u = e; } else u = (m + 1) * dash[1]; } }
      s += L; } };
  if (SF) {
    const { pts, out, inn } = SF, n = pts.length;
    const at = (k, t) => [pts[k].x + pts[k].nx * t, pts[k].z + pts[k].nz * t];
    // granite kerbs along the kerb lines (not across a mouth)
    for (const [A, sd] of [[out, 1], [inn, -1]]) for (let k = 0; k + 1 < n; k++) { if (A[k].kind === 'mouth' || A[k + 1].kind === 'mouth') continue;
      const a = at(k, sd * A[k].t), b = at(k + 1, sd * A[k + 1].t); if (!ok(a[0], a[1]) || !ok(b[0], b[1])) continue;
      zh2Kerb(T, gy, a, b); }
    // the tram tracks across the street at each sample (OSM's tram ways)
    const tr = zh2Tracks(H.O, H.pl), cross = pts.map(q => { const ts = []; for (const p of tr) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], den = q.nx * ez - q.nz * ex; if (Math.abs(den) < 1e-6) continue;
      const t = ((a[0] - q.x) * ez - (a[1] - q.z) * ex) / den, u = ((a[0] - q.x) * q.nz - (a[1] - q.z) * q.nx) / den; if (u >= 0 && u <= 1 && t > -12 && t < 12) ts.push(t); } ts.sort((a, b) => a - b); return ts; });
    const tracks = cross.map((ts, k) => { const v = ts.filter(t => t > -inn[k].t + 1 && t < out[k].t - 0.5); return v.length >= 2 && v[v.length - 1] - v[0] > 2.4 && v[v.length - 1] - v[0] < 5 ? [v[0], v[v.length - 1]] : null; });
    const kerbed = (q) => q.kind !== 'mouth';
    const edgeIn = pts.map((q, k) => kerbed(inn[k]) ? at(k, -inn[k].t + M.edgeIn) : null);
    const bike = pts.map((q, k) => kerbed(inn[k]) ? at(k, -inn[k].t + M.bike) : null);
    const edgeOut = pts.map((q, k) => kerbed(out[k]) ? at(k, tracks[k] ? Math.min(tracks[k][1] + M.edgeOut, out[k].t - M.edgeOutMin) : out[k].t - M.edgeOutMin) : null);
    const mid = pts.map((q, k) => tracks[k] ? at(k, (tracks[k][0] + tracks[k][1]) / 2) : null);
    const laneT = pts.map((q, k) => { if (!tracks[k]) return null; const b = -inn[k].t + M.bike; let t = tracks[k][0] - M.lane; if (t - b < M.laneMin) t = b + M.laneMin; return tracks[k][0] - t < 1.6 ? null : t; });
    // the detector loop in the lane up, its short dashes either side of it east to the loop's `to`
    const LP = M.loop; let kl = -1, dl = 1e9; pts.forEach((q, k) => { if (laneT[k] != null && Math.abs(q.x - LP.x) < dl && q.z < -440) { dl = Math.abs(q.x - LP.x); kl = k; } });
    const lane = pts.map((q, k) => laneT[k] == null || (kl >= 0 && k <= kl + 2 && q.x <= LP.to + 2) ? null : at(k, laneT[k]));
    if (kl >= 0 && dl < 3) {
      const q = pts[kl], [cx, cz] = at(kl, laneT[kl]), ring = []; for (let a = 0; a <= 24; a++) { const th = a / 24 * TAU, hl = LP.len / 2 - LP.wid / 2, s = Math.cos(th) >= 0 ? 1 : -1, u = s * hl + Math.cos(th) * LP.wid / 2, v = Math.sin(th) * LP.wid / 2; ring.push([cx + q.dx * u + q.nx * v, cz + q.dz * u + q.nz * v]); }
      line(ring, wc, null, 0.16);
      for (const v of [-LP.pair, LP.pair]) line(pts.map((p, k) => k <= kl + 2 && p.x <= LP.to && laneT[k] != null && Math.abs(k - kl) > 1 ? at(k, laneT[k] + v) : null), wc, LP.dash);
    }
    // End the painted lines before the yellow bars.
    for (const path of [edgeIn, edgeOut, mid, lane, bike]) path.fill(null, 0, 2);
    line(edgeIn, wc); line(edgeOut, wc); line(mid, wc, M.dashMid); line(lane, wc, M.dashLane); line(bike, yc, M.dashBike);
    // give-way teeth across a street's mouth on the outside (Sternwartstrasse; not the garage's driveway), just beyond the kerb line
    for (let k = 0; k < n; k++) { if (out[k].kind !== 'mouth' || out[k].road !== 'r') continue;
      let a = k; while (a + 1 < n && out[a + 1].kind === 'mouth') a++; const P2 = []; for (let j = k; j <= a; j++) P2.push(at(j, out[j].t + M.teeth.off));
      let s = 0, next = M.teeth.step / 2; for (let j = 0; j + 1 < P2.length; j++) { const p = P2[j], q2 = P2[j + 1], L = Math.hypot(q2[0] - p[0], q2[1] - p[1]); if (L < 1e-3) continue; const ux = (q2[0] - p[0]) / L, uz = (q2[1] - p[1]) / L, q = pts[k + j];
        while (next <= s + L) { const u = next - s, bx = p[0] + ux * u, bz = p[1] + uz * u, hb = M.teeth.base / 2; drape('mark', [[bx - ux * hb, bz - uz * hb], [bx + ux * hb, bz + uz * hb], [bx + q.nx * M.teeth.h, bz + q.nz * M.teeth.h]], wc); next += M.teeth.step; }
        s += L; }
      k = a; }
  }
  // the yellow zebra on the south leg: bars half a metre wide and apart along the street, on its asphalt only
  { const [p0, p1] = ZH2S.zebra, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L, zc = col(ZH2C.zebra);
    for (let s = 0.25; s < L; s += 1.0) { const x = p0[0] + ux * s, z = p0[1] + uz * s; if (surfAt(x, z) !== 1) continue; strip('mark', [x - uz * 1.6, z + ux * 1.6], [x + uz * 1.6, z - ux * 1.6], 0.5, zc); } }

  /* ---- the island in front of the ETZ's annex ---- */
  const I = ZH2S.island, rnd = I.round, poly = [];
  for (const q of I.poly) { if (q === I.poly[2]) for (let a = 1; a < 8; a++) { const u = a / 8, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u; poly.push([w0 * rnd[0][0] + w1 * rnd[1][0] + w2 * rnd[2][0], w0 * rnd[0][1] + w1 * rnd[1][1] + w2 * rnd[2][1]]); } poly.push(q); }
  area('bed', poly, [], 0);
  // its white kerb wall: along the pavement and round the corner to the stairs' cheek (the annex closes it behind)
  for (let i = 0, e = poly.indexOf(I.poly[2]); i < e; i++) { const a = poly[i], b = poly[i + 1], [mx, mz, L, yaw] = seg(a, b), ga = gy(a[0], a[1]), gb = gy(b[0], b[1]);
    T.add(P.box, mx, Math.min(ga, gb) - 0.2, mz, yaw, 0.28, I.wall + 0.2 + Math.abs(ga - gb), L + 0.12, C.wall); c.addBox(mx, mz, 0.15, L / 2, yaw, 'wall'); }
  for (const [x, z, s] of I.shrubs) { const y = gy(x, z) + 0.25; for (let k = 0; k < 3; k++) T.add(P.ico, x + rg(-0.35, 0.35) * s, y + 0.3 * s, z + rg(-0.35, 0.35) * s, R() * 3, rg(0.55, 0.8) * s, rg(0.5, 0.7) * s, rg(0.55, 0.8) * s, C.green[Math.floor(R() * C.green.length)], 0.06); c.occAdd(x, z, s); }
  // Thalmann's sculpture: rough white slabs side by side along the stairs, 10.5 m at the most
  { const [sx, sz] = ZH2S.statue, S2 = ZH2S.stair, yaw = Math.atan2(S2.t[0] - S2.b[0], S2.t[1] - S2.b[1]), y = gy(sx, sz);
    T.add(P.box, sx, y - 0.1, sz, yaw, 1.9, 0.4, 4.6, '#d8d5cc');
    for (const [u, v, w, d, h, lean] of [[0, 0, 1.25, 2.0, 10.5, 0.015], [-1.55, 0.15, 1.0, 1.3, 7.6, -0.03], [1.55, -0.2, 1.05, 1.2, 5.4, 0.04], [2.0, 0.35, 0.8, 0.9, 2.9, 0], [-0.4, -0.55, 0.6, 1.4, 8.8, -0.02]]) {
      const [x, z] = T.at(sx, sz, yaw, u, v); T.add(P.box, x, y, z, yaw + rg(-0.06, 0.06), w, h, d, C.art, 0.03, lean, rg(-0.02, 0.02)); }
    c.addBox(sx, sz, 0.95, 2.3, yaw, 'wall'); c.occAdd(sx, sz, 2.4); }
  // the garage's vent box on the pavement: green sides, a grating on top
  { const [x, z, l, w, h] = ZH2S.vent, p = c.st.project(x, z), yaw = Math.atan2(662.8 - 651.8, -470.6 + 472.7), y = gy(x, z);
    T.add(P.box, x, y - 0.1, z, yaw, w, h + 0.1, l, C.vent); T.add(P.box, x, y + h, z, yaw, w * 0.92, 0.05, l * 0.94, C.grate); c.addBox(x, z, w / 2, l / 2, yaw, 'wall'); c.occAdd(x, z, 1.4); }

  /* ---- the stairs: 32 steps widening towards the street, white cheek walls ---- */
  { const S2 = ZH2S.stair, [bx, bz] = S2.b, [tx, tz] = S2.t, L = Math.hypot(tx - bx, tz - bz), dx = (tx - bx) / L, dz = (tz - bz) / L, rx = -dz, rz = dx, yaw = Math.atan2(dx, dz);
    const yB = ZH2.STAIR.yB, yT = ZH2.STAIR.yT, tread = L / S2.n, lerp2 = (a, u) => a[0] + (a[1] - a[0]) * u;
    for (let k = 0; k < S2.n; k++) {
      const um = (k + 0.5) / S2.n, wl = lerp2(S2.left, um), wr = lerp2(S2.right, um), top = yB + (yT - yB) * (k + 1) / S2.n;
      const cx = bx + dx * um * L + rx * (wr - wl) / 2, cz = bz + dz * um * L + rz * (wr - wl) / 2;
      let g = top; for (const [u, v] of [[-0.5, -wl], [-0.5, wr], [0.5, -wl], [0.5, wr], [0, 0]]) { const x = bx + dx * (um * L + u * tread) + rx * v, z = bz + dz * (um * L + u * tread) + rz * v; if (ok(x, z)) g = Math.min(g, gy(x, z)); }
      T.add(P.box, cx, g - 0.4, cz, yaw, wl + wr, top - g + 0.4, tread + 0.02, C.step[k % 2]);
      for (const v of [-wl - 0.14, wr + 0.14]) { const x = bx + dx * um * L + rx * v, z = bz + dz * um * L + rz * v; const gg = Math.min(g, ok(x, z) ? gy(x, z) : g); T.add(P.box, x, gg - 0.4, z, yaw, 0.28, top - gg + 0.4 + S2.cheek, tread + 0.03, C.wall); }
    }
    for (const sd of [-1, 1]) { const w0 = sd < 0 ? S2.left : S2.right, wm = (w0[0] + w0[1]) / 2 + 0.14, x = (bx + tx) / 2 + rx * sd * wm, z = (bz + tz) / 2 + rz * sd * wm; c.addBox(x, z, 0.16, L / 2, yaw, 'wall', [Math.min(yB, yT) - 3, Math.max(yB, yT) + S2.cheek]); }
    c.occAdd((bx + tx) / 2, (bz + tz) / 2, L / 2 + 1);
  }

  /* ---- the ETZ's terrace on its annex: brown slabs, planters along its edges, the tactile strip at the top of the stairs ---- */
  { const TR = ZH2S.terrace, tris = ZH2.terrace || [];
    if (tris.length) {
      // each roof triangle cut into pieces of about a metre, each corner on the roof or on the terrain where that is higher (the plateau's
      // 2 m grid and the layers laid on it poke through the roof here and there)
      const pos = [], uv = [], ys = [];
      for (const [a, b, e] of tris) { const m = Math.max(1, Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(e[0] - b[0], e[2] - b[2]), Math.hypot(a[0] - e[0], a[2] - e[2])) / 1.0));
        const V = (i, j) => { const u = i / m, v = j / m, w = 1 - u - v, x = a[0] * w + b[0] * u + e[0] * v, z = a[2] * w + b[2] * u + e[2] * v, y = Math.max(a[1] * w + b[1] * u + e[1] * v + 0.05, (ZH2.at(x, z) || -1e9) + 0.35); return [x, y, z]; };
        const put = (...q) => { for (const [x, y, z] of q) { pos.push(x, y, z); uv.push(x / 4, z / 4); ys.push(y); } };
        for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) { put(V(i, j), V(i + 1, j), V(i, j + 1)); if (i + j + 1 < m) put(V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, zh2SlabMat()); m.receiveShadow = true; c.W.group.add(m);
      ys.sort((a, b) => a - b); const y0 = ys[ys.length >> 1];
      for (const [a, b] of TR.planters) { const [mx, mz, L, yaw] = seg(a, b), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let nx = -uz, nz = ux; if ((TR.in[0] - mx) * nx + (TR.in[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }
        const P3 = (u, v) => [a[0] + ux * u + nx * v, a[1] + uz * u + nz * v];
        for (const v of [0.1, TR.pw - 0.08]) { const [x, z] = P3(L / 2, v); T.add(P.box, x, y0, z, yaw, 0.16, TR.ph, L, C.wall); }
        for (const u of [0.08, L - 0.08]) { const [x, z] = P3(u, TR.pw / 2); T.add(P.box, x, y0, z, yaw + Math.PI / 2, 0.16, TR.ph, TR.pw - 0.1, C.wall); }
        { const [x, z] = P3(L / 2, TR.pw / 2 + 0.01); T.add(P.box, x, y0, z, yaw, TR.pw - 0.3, TR.ph - 0.08, L - 0.25, '#6d6040'); }
        for (let u = 0.45; u < L - 0.3; u += 0.55) { const [x, z] = P3(u + rg(-0.12, 0.12), rg(0.35, 0.7)); T.add(P.ico, x, y0 + TR.ph - 0.02, z, R() * 3, rg(0.32, 0.45), rg(0.25, 0.4), rg(0.32, 0.45), C.grass[Math.floor(R() * C.grass.length)], 0.08); }
        for (let u = 0.7; u < L - 0.5; u += rg(1.0, 1.6)) { const [x, z] = P3(u, rg(0.85, 1.0)); T.add(P.ico, x, y0 + TR.ph + 0.08, z, R() * 3, rg(0.45, 0.6), rg(0.4, 0.55), rg(0.45, 0.6), C.green[Math.floor(R() * C.green.length)], 0.06); }
      }
      const S2 = ZH2S.stair, L = Math.hypot(S2.t[0] - S2.b[0], S2.t[1] - S2.b[1]), dx = (S2.t[0] - S2.b[0]) / L, dz = (S2.t[1] - S2.b[1]) / L;
      T.add(P.box, S2.t[0] + dx * 0.6, ZH2.STAIR.yT + 0.02, S2.t[1] + dz * 0.6, Math.atan2(dx, dz), 3.2, 0.04, 0.6, C.tactile);
    } }

  /* ---- the bank inside the hairpin: its big tree, shrubs along it ---- */
  { const B = ZH2S.bank, xs = B.poly.map(q => q[0]), zs = B.poly.map(q => q[1]);
    for (const [x, z, s] of B.tree) { const y = gy(x, z); // a big lime in summer green (the photos), not the biome's autumn tree
      T.add(P.cyl8, x, y - 0.2, z, 0, 0.32 * s / 2, 4.2 * s / 2 + 0.2, 0.32 * s / 2, '#5a4636');
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + rg(-0.3, 0.3), r = k ? rg(1.6, 2.6) * s / 2 : 0, h = (k ? rg(4.6, 6.6) : 7.6) * s / 2;
        T.add(P.dodec, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, R() * 3, rg(1.7, 2.3) * s / 2, rg(1.5, 2.0) * s / 2, rg(1.7, 2.3) * s / 2, C.green[k % C.green.length], 0.05); }
      c.addCircle(x, z, 0.4, 'tree'); c.occAdd(x, z, 2.5); }
    for (let k = 0, tries = 0; k < B.shrubs && tries < 200; tries++) { const x = rg(Math.min(...xs), Math.max(...xs)), z = rg(Math.min(...zs), Math.max(...zs)); if (!zhIn(x, z, B.poly) || !c.occFree(x, z, 1.1)) continue;
      const s = rg(0.8, 1.2), y = gy(x, z); for (let q = 0; q < 3; q++) T.add(P.ico, x + rg(-0.4, 0.4) * s, y + 0.35 * s, z + rg(-0.4, 0.4) * s, R() * 3, rg(0.55, 0.85) * s, rg(0.45, 0.7) * s, rg(0.55, 0.85) * s, C.green[Math.floor(R() * C.green.length)], 0.06);
      c.occAdd(x, z, 1.1 * s); k++; } }
}
// summer planting the photos show (not the biome's autumn colours): ochre grass tufts, shrubs, big bushes, trees; y: the ground's
// height there (gy, or the garden's own over the wall); each claims its ground (occAdd) and trees and bushes are colliders
function zh2Plants(c, T, R) {
  const C = ZH2S.col, rg = (a, b) => a + (b - a) * R(), pk = (a) => a[Math.floor(R() * a.length) % a.length];
  return {
    tuft: (x, y, z, s = 1) => { T.add(P.ico, x, y + 0.12 * s, z, R() * 3, rg(0.35, 0.55) * s, rg(0.3, 0.5) * s, rg(0.35, 0.55) * s, pk(C.grass), 0.1); },
    shrub: (x, y, z, s = 1) => { for (let q = 0; q < 3; q++) T.add(P.ico, x + rg(-0.4, 0.4) * s, y + 0.35 * s, z + rg(-0.4, 0.4) * s, R() * 3, rg(0.55, 0.85) * s, rg(0.45, 0.7) * s, rg(0.55, 0.85) * s, pk(C.green), 0.06); c.occAdd(x, z, 1.0 * s); },
    // a big bush (the one by the ASVZ's path, photo 2): lumps of dark and olive green, solid
    bush: (x, y, z, r) => { for (let q = 0; q < 7; q++) { const a = q / 7 * TAU + rg(-0.4, 0.4), d = q ? rg(0.4, 0.75) * r : 0, h = q ? rg(0.5, 0.9) * r : 1.0 * r;
      T.add(P.dodec, x + Math.cos(a) * d, y + h, z + Math.sin(a) * d, R() * 3, rg(0.5, 0.7) * r, rg(0.5, 0.75) * r, rg(0.5, 0.7) * r, pk(['#4f6436', '#5c6e3a', '#6b7340', '#46592f']), 0.07); }
      c.addCircle(x, z, 0.6 * r, 'tree'); c.occAdd(x, z, 1.1 * r); },
    // a tree in summer green: a trunk and a crown of lumps, s its scale (2: a big lime, 9 m)
    tree: (x, y, z, s) => { T.add(P.cyl8, x, y - 0.2, z, 0, 0.32 * s / 2, 4.2 * s / 2 + 0.2, 0.32 * s / 2, '#5a4636');
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + rg(-0.3, 0.3), r = k ? rg(1.6, 2.6) * s / 2 : 0, h = (k ? rg(4.6, 6.6) : 7.6) * s / 2;
        T.add(P.dodec, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, R() * 3, rg(1.7, 2.3) * s / 2, rg(1.5, 2.0) * s / 2, rg(1.7, 2.3) * s / 2, C.green[k % C.green.length], 0.05); }
      c.addCircle(x, z, 0.2 * s, 'tree'); c.occAdd(x, z, 1.3 * s); },
  };
}
// scatter in a polygon: n tries of fn(x, z), each kept only where ok(x, z)
function zh2Scatter(poly, n, R, ok, fn) { const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * R(), z = z0 + (z1 - z0) * R(); if (zhIn(x, z, poly) && ok(x, z)) fn(x, z); } }

// behind the start (photo 1): the wall along the GLC's garden and the tram stop (ZH2.FORE: the forecourt runs flat to its foot),
// the garden on it at the model's own height, the path above it with its railing, the gardens either side of the path planted
// with ochre grasses, shrubs and a few small trees
function zh2Garden(c, H) {
  const F = ZH2.FORE, G = ZH2S.garden, { T, gy, ok } = H, R = mulberry32(6061), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R);
  const top = (x, z) => Math.max(ZH2.at0(x, z), F.ref(x, z) + G.min) + G.lift; // the garden's ground over the wall
  // the garden over the wall: its outline cut into pieces under a metre, each corner on `top`
  { const poly = G.over, pos = [], uv = []; let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(poly.map(q => new THREE.Vector2(q[0], q[1])), []); } catch (e) { tris = []; }
    for (const [ia, ib, ie] of tris) { const a = poly[ia], b = poly[ib], e = poly[ie], m = Math.max(1, Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(e[0] - b[0], e[1] - b[1]), Math.hypot(a[0] - e[0], a[1] - e[1])) / 0.8));
      const V = (i, j) => { const u = i / m, v = j / m, w = 1 - u - v, x = a[0] * w + b[0] * u + e[0] * v, z = a[1] * w + b[1] * u + e[1] * v; return [x, top(x, z), z]; };
      const put = (...q) => { const [p0, p1, p2] = q; if ((p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]) < 0) q = [p0, p2, p1]; for (const [x, y, z] of q) { pos.push(x, y, z); uv.push(x / 7, z / 7); } };
      for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) { put(V(i, j), V(i + 1, j), V(i, j + 1)); if (i + j + 1 < m) put(V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, zh2PlantMat()); m.receiveShadow = true; c.W.group.add(m); }
  // the wall: sandstone-coloured concrete from below the forecourt to just over the garden, a lighter coping, solid
  for (let k = 0; k + 1 < F.wall.length; k++) { const a = F.wall[k], b = F.wall[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 1.5)), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, yaw = Math.atan2(ux, uz);
    for (let q = 0; q < n; q++) { const u0 = L * q / n, u1 = L * (q + 1) / n, um = (u0 + u1) / 2, x = a[0] + ux * um - nx * G.thick / 2, z = a[1] + uz * um - nz * G.thick / 2;
      let lo = 1e9, hi = -1e9; for (const u of [u0, um, u1]) { const fx = a[0] + ux * u, fz = a[1] + uz * u; lo = Math.min(lo, F.ref(fx, fz), gy(fx + nx * 0.5, fz + nz * 0.5)); hi = Math.max(hi, top(fx - nx * 0.6, fz - nz * 0.6)); }
      const y1 = hi + G.over_; T.add(P.box, x, lo - 0.3, z, yaw, G.thick, y1 - lo + 0.3, u1 - u0 + 0.36, G.wall, 0.025);
      T.add(P.box, x, y1, z, yaw, G.thick + 0.08, 0.07, u1 - u0 + 0.4, G.coping);
      c.addBox(x, z, G.thick / 2 + 0.05, (u1 - u0) / 2 + 0.1, yaw, 'wall'); c.occAdd(x, z, 0.8); } }
  // the railing along the path's garden side: posts every 2 m, a top rail and a middle rail
  for (let k = 0; k + 1 < G.rail.length; k++) { const a = G.rail[k], b = G.rail[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2)), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let q = 0; q <= n; q++) { const x = a[0] + (b[0] - a[0]) * q / n, z = a[1] + (b[1] - a[1]) * q / n; if (q < n || k === G.rail.length - 2) T.add(P.cyl5, x, gy(x, z) - 0.1, z, 0, 0.035, 1.1, 0.035, G.steel); }
    for (let q = 0; q < n; q++) { const x = a[0] + (b[0] - a[0]) * (q + 0.5) / n, z = a[1] + (b[1] - a[1]) * (q + 0.5) / n, y = (gy(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n) + gy(a[0] + (b[0] - a[0]) * (q + 1) / n, a[1] + (b[1] - a[1]) * (q + 1) / n)) / 2;
      for (const h of [1.0, 0.5]) T.add(P.box, x, y + h, z, yaw, 0.04, 0.04, L / n + 0.02, G.steel); } }
  // planting: the garden over the wall on `top`, the two beyond the path on the ground
  const free = (x, z, r) => ok(x, z) && c.occFree(x, z, r);
  zh2Scatter(G.over, G.tufts[0], R, (x, z) => free(x, z, 0.3) && F.sd(x, z).s < -0.5, (x, z) => PL.tuft(x, top(x, z), z, rg(0.8, 1.3)));
  zh2Scatter(G.over, G.shrubs[0], R, (x, z) => free(x, z, 0.9) && F.sd(x, z).s < -0.8, (x, z) => PL.shrub(x, top(x, z), z, rg(0.8, 1.3)));
  for (const poly of G.beds) { H.area('plant', poly, [], 0);
    zh2Scatter(poly, G.tufts[1], R, (x, z) => free(x, z, 0.3), (x, z) => PL.tuft(x, gy(x, z), z, rg(0.8, 1.4)));
    zh2Scatter(poly, G.shrubs[1], R, (x, z) => free(x, z, 1.0), (x, z) => PL.shrub(x, gy(x, z), z, rg(0.9, 1.5)));
  }
  for (const [x, z, s] of G.trees) if (ok(x, z)) PL.tree(x, gy(x, z), z, s);
}
// a lawn in high summer (photo 2): green, worn and dry in patches, no fallen leaves
/* ---- Gloriastrasse on from the start's section (ZH2S): past Careum, the Platte and on to Rämistrasse (photos 20-23) ----
   Every line from OpenStreetMap (the ways, crossings, lowered kerbs and give-way nodes named in each entry); what OSM doesn't map
   (the markings' offsets, the red bike lane's length, the shelters' look) is measured off the photos, to about half a metre */
const ZH2P = {
  box: [425, -312, 700, -170], // the pavements here are drawn raised, with granite kerbs (the photos)
  // the carriageways, each along its OSM way (heading down towards Rämistrasse): a kerb at most l m left and r m right of it; merge:
  // a side that runs into another carriageway of the street (no kerb) where `m` says so; walk: the pavement along an unmapped side
  fills: {
    careum: { line: [[669.5, -294.9], [663.6, -283.7], [659.2, -274.6], [652.1, -258.8], [650.2, -252.9]], l: 9.2, r: 7.6, walk: 2.0, m: (q) => q.z > -264, smooth: 4 }, // OSM 559462245 (4 lanes)
    se: { line: [[654.7, -246.9], [652.9, -241.4], [646.0, -231.6], [637.7, -221.7], [626.6, -210.1], [617.5, -203.0], [613.1, -200.5], [608.0, -198.9], [604.9, -198.2], [577.7, -194.3], [570.7, -194.1], [565.9, -196.8], [562.4, -200.2]], l: 5, r: 4.2, m: (q, sd) => sd > 0, smooth: 4, cut: 571 }, // 521240513, up only, its bike lane on the left here
    mid: { line: [[650.2, -252.9], [646.8, -244.7], [643.5, -239.6], [639.8, -235.0], [634.4, -229.3], [618.6, -212.8], [613.6, -209.4], [608.6, -206.8], [604.6, -205.3], [599.1, -204.2], [589.3, -202.6], [576.8, -201.5], [562.4, -200.2]], l: 4.2, r: 4.2, m: () => true }, // 760873586, trams and buses
    nw: { line: [[646.1, -256.6], [641.6, -253.6], [637.7, -246.5], [633.3, -240.0], [627.2, -233.0], [618.0, -224.6], [608.5, -217.9], [600.7, -213.5], [596.7, -212.0], [586.0, -209.7], [576.0, -208.0], [570.3, -207.3], [565.3, -204.1], [562.4, -200.2]], l: 4.2, r: 5, m: (q, sd) => sd < 0, smooth: 4, cut: 565.5 }, // 501215198, down only
    west: { line: [[562.4, -200.2], [548.9, -199.1], [536.1, -198.1], [490.9, -193.9], [446.0, -190.0], [431.3, -188.8]], l: 6.2, r: 8, walk: 2.2, m: () => false, smooth: 12, cutL: 446 }, // 576864697, 564121200 (4 lanes, the inner two the trams'); its kerbs found in steps, eased (zh2Kerbs' ease)
  },
  // smooth: the kerbs eased over that many samples (zh2Kerbs' ease: found as kerb and open by turns, they zigzagged); cut: no kerb or
  // line west of that x, where the carriageway's way bends into the junction with west (its kerb is west's own); cutL: the same on
  // the left side only (west's south kerb turns away into Rämistrasse there, its line ran on straight)
  // a crossing's bits between two carriageways (OSM 'f' across them) are no islands of their own (zh2City): at x 577 the one under
  // the route's line was driven through, by the platforms' ends each was a blob of pavement; the mapped refuges are `islands`
  // where no way OSM maps reaches (the terrain's grass showed through): by a platform's end and the fence, the pavement's corner at
  // Pestalozzistrasse's mouth, the western platform's end; [layer, outline] (each the gap's hull, measured from above, 0.35 m wider)
  patch: [['asphalt', [[641.8, -247.8], [642.2, -248.2], [644.6, -250.4], [644.4, -247], [642.8, -247], [642.4, -247.2], [642, -247.4], [641.8, -247.6]]],
    ['side', [[661.1, -256.2], [661.3, -256.8], [662.5, -259.6], [662.7, -259.8], [664.9, -261.2], [663.9, -258], [661.9, -256], [661.1, -256]]],
    ['side', [[656.1, -238.2], [656.5, -241.4], [656.9, -241.8], [656.9, -238], [656.1, -238]]],
    ['asphalt', [[608.2, -212.8], [608.4, -213], [610.4, -214.2], [610.6, -214.2], [610.8, -214], [610.8, -213]]],
    ['asphalt', [[599.6, -208.6], [600.2, -208.8], [600.6, -208.8], [600.1, -208.3]]]], patchGrow: 0.35,
  // markings per carriageway: lines from the left kerb (L), the right kerb (R), the left or right track (tL, tR) or between them (tM),
  // off m inside (kerbs) or outside (tracks); y: yellow; dash [dash, period]; min: at least that far inside the kerb on its side
  marks: {
    careum: [{ at: 'L', off: 0.3 }, { at: 'L', off: 1.7, y: 1, dash: 'bike' }, { at: 'tL', off: 2.9, dash: 'lane', min: 4.5 }, { at: 'tM', dash: 'mid' }, { at: 'tR', off: 1.8, min: 0.4 }],
    se: [{ at: 'L', off: 0.3 }, { at: 'L', off: 1.6, y: 1, dash: 'bike', thru: [606, 614.0] }, { at: 'R', off: 0.3 }], // thru: on across Plattenstrasse's mouth
    mid: [{ at: 'tM', dash: 'mid' }, { at: 'L', off: 0.3 }, { at: 'R', off: 0.3 }],
    nw: [{ at: 'L', off: 0.3 }, { at: 'R', off: 0.3 }],
    west: [{ at: 'L', off: 0.3 }, { at: 'L', off: 1.6, y: 1, dash: 'bike' }, { at: 'tL', off: 1.9, dash: 'lane', min: 3.2 }, { at: 'tM', dash: 'mid' }, { at: 'tR', off: 1.9, dash: 'lane', min: 3.2 }, { at: 'R', off: 1.6, y: 1, dash: 'bike' }, { at: 'R', off: 0.3 }],
  },
  dash: { bike: [2, 5.6], lane: [2.6, 5.6], mid: [3, 6] },
  // the red bike lane up to Plattenstrasse (photos 21, 22): on the up carriageway's bike lane between x0 and x1, its colour
  red: { fill: 'se', x0: 582, x1: 613.0, thru: 606, col: '#b5473b' }, // on across Plattenstrasse's mouth (from thru) to its far corner
  // give-way teeth across the side streets' mouths (OSM's give_way nodes; from, to: across the street), pointing into the side street
  teeth: [[[658.2, -251.3], [661.3, -255.7]], [[608.8, -190.8], [615.1, -195.8]], [[561.1, -190.2], [565.6, -190.2]]], // Plattenstrasse's along its crossing, 2.9 m before it; the sports ground's street
  // the Zone 30 gate on Pestalozzistrasse (photos 20, 21): chequers across it (centre, direction into the street, width) and the
  // lettering in the lane in, first ZONE then 30 (start, letters h m long, w wide)
  zone: { chequer: { at: [666.4, -248.4], dir: [0.751, 0.661], w: 5.6, sq: 0.5 }, text: [[['ZONE', [669.8, -244.2]], ['30', [673.4, -241.0]]]], dir: [0.751, 0.661], side: 1.2, h: 1.6, w: 0.42 },
  // the islands (OSM's traffic_island footways): middle, long axis, half length, half width
  islands: [{ at: [663.2, -251.5], dir: [0.82, 0.57], hl: 2.6, hw: 1.05 }, { at: [577.4, -197.9], dir: [-0.994, 0.11], hl: 3.4, hw: 0.85 }],
  // lowered kerbs (OSM's kerb=lowered nodes, and the crossings' ends): no step within r m
  lowered: { r: 1.5, at: [[615.0, -207.0], [612.4, -211.3], [649.6, -243.0], [660.0, -242.7], [655.3, -240.1], [651.3, -242.2], [575.8, -210.0], [576.3, -206.1], [577.4, -196.8], [578.0, -191.8], [619.2, -200.4], [616.5, -204.7], [668.3, -256.5], [616.9, -193.5], [610.6, -188.5], [663.8, -252.4], [662.6, -250.7], [644.8, -245.9], [548.7, -205.9], [549.2, -191.6]] },
  // the shelters on the two platforms (OSM 501215184, 501215187, mapped as areas): long, low roofs in blue-grey glass on posts, a bench
  // the Platte's platforms: OSM maps each as a line along its edge; laid along its own track (zh2Tracks) from edge m out to edge + w,
  // away from the other track, between where OSM's ends meet the track (the shelters stand 2.8-2.9 m out). A car drives up onto
  // one: the ground under it rises by its height over the street (zh2PlatLift), easing in over ramp m outside its edge; nothing
  // solid along its kerbs (a car sliding over one was stopped dead by them and crashed). line: the white line along the track's
  // side (m in from the edge, wide); reach: OSM's line no further than that from a track; walk: OSM's footways along a platform
  // (at least that share of them within d m of a track) aren't drawn, the platform is the walk
  platform: { w: 2.6, edge: 1.45, ramp: 0.3, back: 0.2, line: { in: 0.45, w: 0.12, col: '#e9e7df' }, reach: 4, walk: { d: 4.5, share: 0.6, min: 15 } },
  // between the platforms the route's own road is only half m wide each side (zh2City's corridor), so their kerbs and furniture stay
  gate: { poly: [[657.0, -252.0], [645.0, -233.0], [620.0, -207.0], [606.0, -201.0], [602.0, -214.0], [628.0, -238.0], [643.0, -258.0]], half: 1.8 },
  // the down carriageway on the route's right past the platforms (fill nw) closed for the USZ site: from s0 to s1 m along its
  // line, barriers across its mouth and its end, a fence of site panels along its left kerb (the platform's back), and parked
  // in it a tipper, an excavator on a heap, a mobile crane with its outriggers down, a mixer, a wheel loader, an arrow board
  // that sends you left between the platforms; each [kind, m along, m to the right of the line, turned by]
  works: { fill: 'nw', s0: 1, s1: 52, fence: { off: 0.6, panel: 3.5 },
    // each machine at s, its middle off from the right kerb ('r') or from the fence ('f'), turned: in a file along the right kerb,
    // so 3 m and more behind the fence stay clear (a car drifting off the platform knocks the fence over, then has room)
    kit: [['arrow', 5, 'r', 1.6, 0], ['tipper', 11.5, 'r', 1.65, 0], ['pallets', 16.5, 'r', 2.2, 0], ['excavator', 23, 'r', 1.75, 0], ['heap', 29.5, 'r', 2.3, 0], ['crane', 38, 'r', 1.75, 0],
      ['mixer', 47.5, 'r', 1.65, 0], ['loader', 46.5, 'f', 4.4, 0]],
    cones: [8, 50, 3.2] }, // cones along the left edge every so many m
  shelters: [[[622.75, -223.3], [629.9, -229.95], 1.55], [[635.45, -223.4], [641.85, -230.65], 1.55]], shelterCol: ['#8fa6b2', '#6f8590', '#5a5f62'],
  // Careum's forecourt (photo 20): big grey concrete slabs on every unmapped metre between its west front, Careum 2 and the pavement
  court: [[668.8, -262.3], [704.5, -291.3], [700.5, -306.0], [693.6, -314.7], [689.1, -316.3], [674.2, -286.8], [665.6, -270.2], [664.9, -266.8], [665.7, -262.0]], slab: '#b3b1aa', // laid as 'slab': 2.5 m slabs, a mid grey
  // its dressing (the Google Earth view, zh2CareumDress): along the Bildungszentrum's front (face: from, to; the plaza on its left)
  // a planted strip at its foot (bed: from m out, w wide, gaps along it for the doors), young honey locusts in grates in two staggered
  // rows (trees: [m along, m out]), concrete benches with wooden tops between them, bins; bicycles along Careum 2's end (racks:
  // [x, z, yaw]); the lawn on the corner by the side street planted with big trees and bushes, a row of trees along that street
  careumFace: [[668.8, -262.3], [704.5, -291.3]], bed: { out: 0.3, w: 1.6, gaps: [[13, 17], [27, 31]] },
  trees: [[6, 6.5], [12, 11.5], [18, 6.5], [24, 11.5], [30, 6.5], [36, 11.5], [9, 18], [21, 18.5], [33, 18]],
  benches: [[9, 9, 0], [21, 9, 0], [33, 9, 0], [15, 15, 1], [27, 15, 1]], bins: [[3, 4], [39, 4]], honey: ['#a9b44a', '#bcc15a', '#97a640', '#c6c46a'],
  racks: { edge: [[704.5, -291.3], [700.5, -306.0]], out: 2.0, s0: 1.5, s1: 13, step: 0.75 },
  corner: [[684.0, -334.0], [716.0, -334.0], [716.0, -312.0], [684.0, -312.0]], street: [[709.0, -326.0], [748.0, -309.0]],
  // Pestalozzistrasse's sides between the GLT's pavement and Careum (photo 21): paved, every unmapped metre
  pesta: [[654.7, -248.0], [676.86, -228.44], [690.08, -243.46], [667.9, -262.95]],
  // the pavement along the USZ site's hoarding (OSM's fence 1103578105) out siteW m towards the street (photos 20-22): paved
  site: [[662.5, -302.0], [661.0, -299.2], [653.4, -286.1], [647.6, -275.8], [639.3, -257.9], [633.3, -247.9], [630.0, -243.3], [625.6, -237.7], [619.5, -231.9], [614.9, -228.2], [605.5, -222.7], [599.4, -219.6], [594.7, -217.4], [589.9, -215.5]], siteW: -9,
  // and its bays (photo 21): a ladder of white lines either side of it (from s0 to s1 m along it from the mouth at `at`, from the
  // carriageway's edge `e` out `d` m, a rung every `step` m; side 1: Careum's)
  bays: { at: [663.0, -251.3], dir: [0.751, 0.661], e: 2.65, d: 2.0, step: 1.0, runs: [[1, 9, 21], [-1, 8, 21]] },
  // the unmapped ground beside the street's pavements, from the kerb out to d m, paved like them where it runs into a pavement,
  // a building, a bed or the site (the photos show no verge here); open ground beyond that stays as it is
  verge: { d: 12 },
  noVerge: [],
  // the GLT (ZZM Seminarräume) along Gloriastrasse (photos 21, 22): planted between the pavement and its front, a clipped hedge along
  // the pavement (from, to; off m to its right, w wide, h high), dark round shrubs, its tree by the corner, pale shrubs at the corner
  glt: { bed: [[624.0, -199.0], [647.5, -205.5], [648.0, -212.4], [663.5, -224.3], [666.4, -220.5], [668.5, -226.5], [674.0, -231.0], [661.5, -240.0], [657.5, -238.8], [654.5, -236.8], [640.5, -221.5], [628.5, -208.0]],
    hedge: [[[625.6, -204.4], [642.9, -223.4]], [[643.4, -224.0], [651.0, -233.6]]], off: 2.3, w: 1.3, h: 1.1, col: ['#3f5a32', '#46613a', '#4b6a3a'], tree: [659.3, -232.4, 1.7], shrubs: 34, pale: [[656.8, -235.2], [655.0, -233.4], [657.9, -233.9]] },
};

/* ---- the two side streets off Gloriastrasse's south side by the sports ground (~385 m along the route) ----
   The street into the ground (with its cycleway beside it) and Plattenstrasse: each corner rounded (a kerb on an arc from the main
   kerb into the side street's edge), the raised pavement round it, the island between the cycleway and the street, the planted
   ground behind the pavements. Lines from OpenStreetMap (the streets' ways, the crossings); the radii and the pavements' widths
   measured off the views from above */
const ZH2M = { seed: 6159,
  // the side streets' ways (heading out of Gloriastrasse) and their widths
  streets: { w: { line: [[562.4, -200.2], [563.6, -186.5], [565.9, -173.6], [568.9, -162.3]], w: 4.7 }, // OSM: the street into the sports ground
    cyc: { line: [[562.4, -200.2], [558.1, -191.4], [558.7, -183.0], [563.9, -168.2]], w: 1.6 }, // its cycleway
    pl: { line: [[608.0, -198.9], [609.8, -195.8], [613.8, -191.0], [621.0, -183.0], [630.1, -171.4]], w: 6.4 } }, // Plattenstrasse
  // each corner: the main kerb's line (its far end, then a point towards the corner), the side street and its edge (1: its right,
  // heading out), the kerb's radius, how far it runs on along the side street, the pavement's width along the main kerb and along
  // the side street
  corners: [{ main: [[576.7, -189.85], [568.0, -189.07]], st: 'w', sd: -1, r: 3.5, len: 15, walk: [2.6, 4.3] }, // out to the footway's far edge
    { main: [[550.5, -193.45], [558.9, -194.3]], st: 'cyc', sd: 1, r: 1.5, len: 8, walk: [2.2, 1.4] },
    { main: [[592.6, -191.4], [607.9, -193.7]], st: 'pl', sd: 1, r: 6, len: 12, walk: [3.0, 2.6] },
    { main: [[627.2, -207.4], [617.0, -198.5]], st: 'pl', sd: -1, r: 2.5, len: 12, walk: [2.6, 2.6] }],
  // the island between the cycleway (its left edge) and the street (its right edge): from its nose at z0 to where it narrows to min
  island: { a: 'cyc-1', b: 'w1', z0: -191.4, z1: -172, inset: 0.12, min: 0.9 },
  // where the Platte's own kerbs and lines give way to these (zh2PlatteDress)
  clear: [[[550.6, -198.2], [576.65, -198.2], [576.65, -160], [550.6, -160]], [[592.5, -194.2], [606, -196], [614, -199.2], [627.3, -209.6], [636, -203], [636, -165], [592.5, -165]]],
  // and where the street's lines stop short of a corner's kerb (all: the bike lane's line too)
  noLine: [{ p: [[551.0, -198.6], [570.0, -198.6], [570.0, -188.0], [551.0, -188.0]], all: true }, { p: [[604.2, -198.0], [616.0, -198.0], [616.0, -190.0], [604.2, -190.0]] }],
  // asphalt where neither carriageway nor side street reaches (between Gloriastrasse's mouth and the street's corner), pavement
  // between a corner's and the footway beside it
  fill: [[[563.0, -197.0], [565.6, -189.25], [569.2, -189.2], [568.5, -189.8], [567.2, -190.8]]],
  paves: [[[615.0, -190.3], [617.3, -187.9], [619.9, -188.0], [618.7, -190.0], [617.7, -191.6], [617.2, -193.5]]],
  // planted ground: beds (a bed of shrubs and tufts; hedge: along from, to, off m to its right) and the lawns' trees
  beds: [{ poly: [[619.3, -197.6], [620.5, -199.6], [624.6, -196.0], [627.0, -193.0], [622.0, -190.6], [620.3, -190.8], [619.2, -193.6]], shrubs: 7, tree: [621.6, -194.4, 1.2] }, // the pocket between the paths on Plattenstrasse's east corner
    { poly: [[598.5, -189.3], [605.3, -190.4], [607.6, -189.5], [608.6, -188.4], [605.7, -186.1], [604.2, -186.4], [601.0, -187.8]], shrubs: 4 }], // Plattenstrasse's west corner, between the pavement and the paths
  hedges: [[[575.5, -186.5], [583.5, -186.8]], [[588.6, -187.0], [595.6, -187.4]]], hedge: { w: 0.9, h: 0.9, col: ['#3f5a32', '#46613a', '#4b6a3a'] },
  // the lawn behind the pavement: a row of limes along it, big trees and bushes further back (x, z, scale)
  trees: [[576.8, -184.4, 1.7], [586.5, -184.8, 1.9], [596.2, -184.4, 1.6], [580.0, -176.5, 2.1], [592.5, -177.0, 1.8], [553.0, -184.5, 1.3], [553.6, -188.9, 1.5]],
  bushes: [[574.4, -179.8, 1.3], [585.0, -173.5, 1.5], [598.0, -180.5, 1.2], [602.0, -175.0, 1.4], [556.6, -178.4, 1.1]],
};
// a kerb on an arc of radius r round the corner C between the directions dA and dB (both pointing away from C, along the two
// kerbs): its centre, where it leaves each line (t m from C), n + 1 points along it from the first line to the second
function zh2Fillet(C, dA, dB, r, n) { const cs = clamp(dA[0] * dB[0] + dA[1] * dB[1], -1, 1), th = Math.acos(cs), t = r / Math.tan(th / 2), bx = dA[0] + dB[0], bz = dA[1] + dB[1], bl = Math.hypot(bx, bz) || 1, d = r / Math.sin(th / 2);
  const O = [C[0] + bx / bl * d, C[1] + bz / bl * d], T1 = [C[0] + dA[0] * t, C[1] + dA[1] * t], T2 = [C[0] + dB[0] * t, C[1] + dB[1] * t];
  const a1 = Math.atan2(T1[1] - O[1], T1[0] - O[0]); let da = Math.atan2(T2[1] - O[1], T2[0] - O[0]) - a1; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
  const arc = []; for (let i = 0; i <= n; i++) { const a = a1 + da * i / n; arc.push([O[0] + Math.cos(a) * r, O[1] + Math.sin(a) * r]); } return { O, t, arc }; }
// two lines P + u s, Q + v w: where they cross
function zh2LineX(P, u, Q, v) { const den = u[0] * v[1] - u[1] * v[0]; if (Math.abs(den) < 1e-9) return null; const s = ((Q[0] - P[0]) * v[1] - (Q[1] - P[1]) * v[0]) / den; return [P[0] + u[0] * s, P[1] + u[1] * s]; }
// the corners' geometry (the data never changes): kerb lines, pavements, the asphalt they round off, the island
function zh2MouthGeo() { const M = ZH2M; if (M.geo) return M.geo;
  const nrm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }, edge = {}, G = { corners: [] };
  for (const [k, s] of Object.entries(M.streets)) for (const sd of [-1, 1]) edge[k + sd] = zh2Offset(s.line, sd * s.w / 2);
  for (const K of M.corners) { const E = edge[K.st + K.sd], [A, B] = K.main, u = nrm([B[0] - A[0], B[1] - A[1]]); let C = null, j = 0;
    for (let i = 0; i + 1 < E.length && !C; i++) { const p = E[i], q = E[i + 1], e = [q[0] - p[0], q[1] - p[1]], X = zh2LineX(A, u, p, e); if (!X) continue;
      const v = ((X[0] - p[0]) * e[0] + (X[1] - p[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1]); if (v >= 0 && v <= 1) { C = X; j = i; } }
    if (!C) continue;
    const dA = nrm([A[0] - C[0], A[1] - C[1]]), dB = nrm([E[j + 1][0] - C[0], E[j + 1][1] - C[1]]), f = zh2Fillet(C, dA, dB, K.r, 12);
    const es = zh2Samples([C, ...E.slice(j + 1)]), st = []; for (let m = Math.ceil(f.t + 0.5); m < es.length && m <= f.t + K.len; m++) st.push([es[m].x, es[m].z]);
    const kerb = [A, ...f.arc, ...st];
    // the pavement: from the kerb back to its own lines (the main kerb's and the side street's, each moved by its width), rounded where they meet
    const toO = [f.O[0] - C[0], f.O[1] - C[1]], perp = (d) => { const n = [-d[1], d[0]]; return n[0] * toO[0] + n[1] * toO[1] > 0 ? n : [-n[0], -n[1]]; }, nA = perp(dA), nB = perp(dB);
    const Cb = zh2LineX([C[0] + nA[0] * K.walk[0], C[1] + nA[1] * K.walk[0]], dA, [C[0] + nB[0] * K.walk[1], C[1] + nB[1] * K.walk[1]], dB), fb = zh2Fillet(Cb, dA, dB, Math.max(0.6, K.r - (K.walk[0] + K.walk[1]) / 2), 8);
    const sgn = (() => { const q = st.length > 1 ? st : [C, E[j + 1]], o = zh2Offset(q, 1); return ((o[0][0] - q[0][0]) * nB[0] + (o[0][1] - q[0][1]) * nB[1]) > 0 ? 1 : -1; })();
    const stB = st.length > 1 ? zh2Offset(st, sgn * K.walk[1]) : [], back = [[A[0] + nA[0] * K.walk[0], A[1] + nA[1] * K.walk[0]], ...fb.arc, ...stB.filter(q => ((q[0] - Cb[0]) * dB[0] + (q[1] - Cb[1]) * dB[1]) > fb.t + 0.3)];
    G.corners.push({ K, C, f, kerb, walk: kerb.concat(back.slice().reverse()), cut: [C, ...f.arc] }); }
  // the island: between two edges, sampled along z, inset from both, a round nose at z0
  { const I = M.island, xAt = (p, z) => { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1]; if ((z - a[1]) * (z - b[1]) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); } return null; };
    const L = [], R = []; for (let z = I.z0; z <= I.z1 + 1e-6; z += 1) { const xa = xAt(edge[I.a], z), xb = xAt(edge[I.b], z); if (xa == null || xb == null) break; const l = Math.min(xa, xb) + I.inset, r = Math.max(xa, xb) - I.inset; if (r - l < I.min) break; L.push([l, z]); R.push([r, z]); }
    if (L.length > 1) { const hw = (R[0][0] - L[0][0]) / 2, cx = (R[0][0] + L[0][0]) / 2, nose = []; for (let a = 1; a < 8; a++) { const th = Math.PI * a / 8; nose.push([cx - Math.cos(th) * hw, I.z0 - Math.sin(th) * Math.min(hw, 1.1)]); }
      const tail = R[R.length - 1], tl = L[L.length - 1]; G.island = [...L.slice().reverse(), ...nose, ...R, [(tail[0] + tl[0]) / 2, tail[1] + 0.6]]; } }
  G.edge = edge; return (M.geo = G); }
function zh2MouthClear(x, z) { return ZH2M.clear.some(p => zhIn(x, z, p)); }
function zh2Mouths(c, H, part) {
  const M = ZH2M, G = zh2MouthGeo(), { T, gy, ok, surfAt } = H;
  // a polygon's metres owned: the raster cleared, then paved (code) or green
  const own = (poly, code) => { const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]); for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) { const px = x + 0.5, pz = z + 0.5;
    if (!zhIn(px, pz, poly) || !ok(px, pz)) continue; H.clearAt(px, pz); if (code) H.setAt(px, pz, code); else H.greenSet(px, pz); } };
  if (part === 'ground') {
    H.ribbon('asphalt', M.streets.cyc.line.slice(0, 3), M.streets.cyc.w, 1); // the cycleway at its width
    for (const g of G.corners) { H.area('asphalt', g.cut, [], 1); own(g.cut, 1); } // the corners rounded off
    for (const B of M.beds) { H.area('plant', B.poly, [], 0); own(B.poly, 0); }
    if (G.island) { H.area('lawn', G.island, [], 0); own(G.island, 0); }
    for (const g of G.corners) { H.area('side', g.walk, [], 2); own(g.walk, 2); }
    for (const p of M.fill) { H.area('asphalt', p, [], 1); own(p, 1); }
    for (const p of M.paves) { H.area('side', p, [], 2); own(p, 2); }
    return; }
  // the kerbs: granite, up where the pavement or the island is raised, low at a crossing's ends
  const K = ZH2S.kerb, low = (x, z) => ZH2P.lowered.at.some(q => Math.hypot(q[0] - x, q[1] - z) < ZH2P.lowered.r);
  const kerbLine = (p, closed) => { const n = p.length - (closed ? 0 : 1); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L));
    for (let q = 0; q < m; q++) { const x0 = a[0] + (b[0] - a[0]) * q / m, z0 = a[1] + (b[1] - a[1]) * q / m, x1 = a[0] + (b[0] - a[0]) * (q + 1) / m, z1 = a[1] + (b[1] - a[1]) * (q + 1) / m, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (!ok(x0, z0) || !ok(x1, z1)) continue;
      zh2Kerb(T, gy, [x0, z0], [x1, z1], low(mx, mz) ? 0.03 : K.up); } } };
  for (const g of G.corners) kerbLine(g.kerb);
  if (G.island) kerbLine(G.island, true);
  // the planting
  const R = mulberry32(M.seed), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), free = (x, z, r) => ok(x, z) && c.occFree(x, z, r) && surfAt(x, z) === 0;
  for (const [a, b] of M.hedges) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, yaw = Math.atan2(ux, uz), Hd = M.hedge;
    for (let s = 0; s < L - 0.1; s += 1.5) { const l = Math.min(1.5, L - s), x = a[0] + ux * (s + l / 2), z = a[1] + uz * (s + l / 2); if (!ok(x, z)) continue; const y = Math.min(gy(a[0] + ux * s, a[1] + uz * s), gy(a[0] + ux * (s + l), a[1] + uz * (s + l)));
      T.add(P.box, x, y - 0.15, z, yaw, Hd.w, Hd.h + 0.15, l + 0.05, Hd.col[Math.floor(R() * Hd.col.length)], 0.08); c.addBox(x, z, Hd.w / 2, l / 2, yaw, 'wall'); c.occAdd(x, z, 1); } }
  for (const B of M.beds) { if (B.tree) { const [x, z, s] = B.tree; if (ok(x, z)) PL.tree(x, gy(x, z), z, s); }
    zh2Scatter(B.poly, B.shrubs * 6, R, (x, z) => free(x, z, 0.9), (x, z) => PL.shrub(x, gy(x, z), z, rg(0.8, 1.2)));
    zh2Scatter(B.poly, B.shrubs * 8, R, (x, z) => free(x, z, 0.3), (x, z) => PL.tuft(x, gy(x, z), z, rg(0.8, 1.2))); }
  if (G.island) zh2Scatter(G.island, 40, R, (x, z) => free(x, z, 0.35), (x, z) => PL.tuft(x, gy(x, z) + 0.05, z, rg(0.7, 1.0)));
  for (const [x, z, s] of M.trees) if (ok(x, z) && c.occFree(x, z, 1)) PL.tree(x, gy(x, z), z, s);
  for (const [x, z, r] of M.bushes) if (ok(x, z) && c.occFree(x, z, 1)) PL.bush(x, gy(x, z), z, r);
}
// a painted line along points (null breaks it): solid, or dashed [dash, period] by its length so far
// Pitch each granite section between its two surveyed heights. Horizontal
// boxes set to the higher end form a staircase on Zürich's grades.
function zh2Kerb(T, gy, a, b, up = ZH2S.kerb.up) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  if (len < 0.01 || !ZH2GL.own && ZH2GL.old.some(p => zhIn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, p))) return; // a jog in it, laid anew by zh2LineGaps
  const ga = gy(...a), gb = gy(...b), K = ZH2S.kerb;
  T.add(P.box, (a[0] + b[0]) / 2, (ga + gb) / 2 - 0.08, (a[1] + b[1]) / 2,
    Math.atan2(dx, dz), K.w, 0.08 + up, Math.hypot(len, gb - ga) + 0.03, K.col, 0, -Math.atan2(gb - ga, len));
}

function zh2Paint(H, P2, cl, dash, w = ZH2S.mark.w, k = 'mark') { let s = 0;
  for (let i = 0; i + 1 < P2.length; i++) { const a = P2[i], b = P2[i + 1]; if (!a || !b) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
    const pt = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    if (!dash) H.strip(k, a, b, w, cl);
    else { let u = s; while (u < s + L - 1e-6) { const m = Math.floor(u / dash[1] + 1e-9), on1 = m * dash[1] + dash[0]; if (u < on1) { const e = Math.min(on1, s + L); H.strip(k, pt((u - s) / L), pt((e - s) / L), w, cl); u = e; } else u = (m + 1) * dash[1]; } }
    s += L; } }
// a polyline moved o m to its right (each point along the mitre of its two pieces)
function zh2Offset(p, o) { return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
  if (i > 0 && i < p.length - 1) { const l0 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, l1 = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1, n0 = [-(q[1] - a[1]) / l0, (q[0] - a[0]) / l0], n1 = [-(b[1] - q[1]) / l1, (b[0] - q[0]) / l1], mx = n0[0] + n1[0], mz = n0[1] + n1[1], ml = Math.hypot(mx, mz) || 1, c2 = (mx * n0[0] + mz * n0[1]) / ml; nx = mx / ml / Math.max(0.5, c2); nz = mz / ml / Math.max(0.5, c2); }
  return [q[0] + nx * o, q[1] + nz * o]; }); }
// a line's samples a metre apart (from, to: [x, z]), as zh2Kerbs takes them
function zh2Samples(line) { const pts = [];
  for (let i = 0, rest = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let u = rest;
    for (; u < L; u += 1) pts.push({ x: a[0] + (b[0] - a[0]) * u / L, z: a[1] + (b[1] - a[1]) * u / L }); rest = u - L; }
  const e = line[line.length - 1]; pts.push({ x: e[0], z: e[1] }); return pts; }
// the tram tracks as clean lines: OpenStreetMap's ways joined end to end where one runs straight on into the next (not into a
// switch's branch), sampled every metre and evened out over ±ZH2_TRACK.h m (the ways' nodes kinked them, and each piece's rails
// were drawn on their own: at every node they broke); cached, the data never changes
const ZH2_TRACK = { h: 4, turn: 0.45 };
function zh2Tracks(O, pl) { if (ZH2.tracks) return ZH2.tracks;
  const ws = O.tram.map(pl).filter(p => p.length > 1), used = new Array(ws.length).fill(false), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2, out = [];
  const hd = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), on = (h0, h1) => Math.abs(wrapA(h1 - h0)) < ZH2_TRACK.turn; // straight on, not round into a branch
  for (let i = 0; i < ws.length; i++) { if (used[i]) continue; used[i] = true; let ch = ws[i].slice();
    for (let grow = true; grow;) { grow = false;
      for (let j = 0; j < ws.length; j++) { if (used[j]) continue; const w = ws[j], e = ch[ch.length - 1], s = ch[0], he = hd(ch[ch.length - 2], e), hs = hd(ch[1], s), n = w.length;
        if (near(e, w[0]) && on(he, hd(w[0], w[1]))) ch = ch.concat(w.slice(1)); else if (near(e, w[n - 1]) && on(he, hd(w[n - 1], w[n - 2]))) ch = ch.concat(w.slice(0, -1).reverse());
        else if (near(s, w[n - 1]) && on(hs, hd(w[n - 1], w[n - 2]))) ch = w.slice(0, -1).concat(ch); else if (near(s, w[0]) && on(hs, hd(w[0], w[1]))) ch = w.slice(1).reverse().concat(ch); else continue;
        used[j] = true; grow = true; } }
    const q = zh2Samples(ch).map(o => [o.x, o.z]), n = q.length, H = ZH2_TRACK.h;
    out.push(q.map((p, k) => { const h = Math.min(H, k, n - 1 - k); let x = 0, z = 0; for (let j = k - h; j <= k + h; j++) { x += q[j][0]; z += q[j][1]; } return [x / (2 * h + 1), z / (2 * h + 1)]; })); }
  return ZH2.tracks = out; }
// a point's nearest place on the clean tracks: { d, x, z, nx, nz (to the right of the track), i (its track), k (its sample) }
function zh2TrackAt(TR, x, z) { let best = null;
  for (let i = 0; i < TR.length; i++) { const p = TR[i]; for (let k = 0; k + 1 < p.length; k++) { const a = p[k], b = p[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz); if (!best || d < best.d) { const L = Math.sqrt(L2); best = { d, x: px, z: pz, nx: -dz / L, nz: dx / L, i, k: k + t }; } } }
  return best; }
// a platform of the Platte along its track: OSM's line p (its edge) projected onto the nearest clean track, ks the metres along that
// track from end to end, at(k, v) the point v m out from the track on the platform's side (away from the other track)
function zh2PlatFrame(p, TR) {
  const PF = ZH2P.platform, m = p[p.length >> 1], tm = zh2TrackAt(TR, m[0], m[1]); if (!tm || tm.d > PF.reach) return null;
  const ch = TR[tm.i], kOf = (q) => zh2TrackAt([ch], q[0], q[1]).k; let ka = kOf(p[0]), kb = kOf(p[p.length - 1]); if (ka > kb) { const t = ka; ka = kb; kb = t; }
  const o = TR.map((q, i) => i === tm.i ? null : zh2TrackAt([q], tm.x, tm.z)).filter(Boolean).sort((a, b) => a.d - b.d)[0];
  const sd = o && o.d < 8 ? ((o.x - tm.x) * tm.nx + (o.z - tm.z) * tm.nz > 0 ? -1 : 1) : ((m[0] - tm.x) * tm.nx + (m[1] - tm.z) * tm.nz > 0 ? 1 : -1);
  const pt = (k) => { const i = clamp(Math.floor(k), 0, ch.length - 2), t = k - i; return [ch[i][0] + (ch[i + 1][0] - ch[i][0]) * t, ch[i][1] + (ch[i + 1][1] - ch[i][1]) * t]; };
  const nrm = (k) => { const a = pt(Math.max(0, k - 1.5)), b = pt(Math.min(ch.length - 1, k + 1.5)), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L * sd, (b[0] - a[0]) / L * sd]; };
  const at = (k, v) => { const q = pt(k), n = nrm(k); return [q[0] + n[0] * v, q[1] + n[1] * v]; };
  const ks = [ka]; for (let k = Math.floor(ka) + 1; k < kb - 0.3; k++) ks.push(k); ks.push(kb);
  // the frame's own coordinates of a point near it: metres along (k) and out from the track on its side (v)
  const k0 = Math.max(0, Math.floor(ka) - 4), sub = ch.slice(k0, Math.min(ch.length, Math.ceil(kb) + 6));
  const local = (x, z) => { const t = zh2TrackAt([sub], x, z); return { k: k0 + t.k, v: ((x - t.x) * t.nx + (z - t.z) * t.nz) * sd }; };
  return { i: tm.i, sd, ka, kb, ks, at, local, e0: PF.edge, e1: PF.edge + PF.w };
}
// a line of road lettering (capitals and figures from strokes in a 1 x 2 box, stretched along the road as Swiss road text is):
// starting at p, reading along dir, each letter h m long and w wide, from the left of its lane
const ZH2_GLYPH = { Z: [[0, 2, 1, 2], [1, 2, 0, 0], [0, 0, 1, 0]], O: [[0, 0, 1, 0], [1, 0, 1, 2], [1, 2, 0, 2], [0, 2, 0, 0]], N: [[0, 0, 0, 2], [0, 2, 1, 0], [1, 0, 1, 2]], E: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0], [0, 1, 0.8, 1]],
  // the digits as they are painted: corners cut, the 3 rounded at its two bowls
  3: [[0, 1.75, 0.22, 2], [0.22, 2, 0.78, 2], [0.78, 2, 1, 1.75], [1, 1.75, 1, 1.27], [1, 1.27, 0.75, 1.02], [0.75, 1.02, 0.3, 1.02], [0.75, 0.98, 1, 0.73], [1, 0.73, 1, 0.25], [1, 0.25, 0.78, 0], [0.78, 0, 0.22, 0], [0.22, 0, 0, 0.25]],
  0: [[0.22, 0, 0.78, 0], [0.78, 0, 1, 0.3], [1, 0.3, 1, 1.7], [1, 1.7, 0.78, 2], [0.78, 2, 0.22, 2], [0.22, 2, 0, 1.7], [0, 1.7, 0, 0.3], [0, 0.3, 0.22, 0]],
  F: [[0, 0, 0, 2], [0, 2, 1, 2], [0, 1, 0.8, 1]], U: [[0, 2, 0, 0], [0, 0, 1, 0], [1, 0, 1, 2]], R: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1], [0.4, 1, 1, 0]],
  W: [[0, 2, 0.2, 0], [0.2, 0, 0.5, 1.2], [0.5, 1.2, 0.8, 0], [0.8, 0, 1, 2]], H: [[0, 0, 0, 2], [1, 0, 1, 2], [0, 1, 1, 1]], A: [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.2, 0.8, 0.8, 0.8]],
  T: [[0, 2, 1, 2], [0.5, 2, 0.5, 0]], I: [[0.5, 0, 0.5, 2]], L: [[0, 2, 0, 0], [0, 0, 1, 0]], S: [[1, 2, 0, 2], [0, 2, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]],
  B: [[0, 0, 0, 2], [0, 2, 0.8, 2], [0.8, 2, 1, 1.6], [1, 1.6, 0.8, 1], [0, 1, 0.8, 1], [0.8, 1, 1, 0.5], [1, 0.5, 0.8, 0], [0.8, 0, 0, 0]], X: [[0, 0, 1, 2], [1, 0, 0, 2]] };
function zh2Text(H, str, p, dir, h, w, cl) { const [dx, dz] = dir, rx = -dz, rz = dx, lw = Math.max(0.12, w * 0.2), n = str.length;
  for (let k = 0; k < n; k++) { const g = ZH2_GLYPH[str[k]]; if (!g) continue; const v0 = (k - (n - 1) / 2) * w * 1.35; // the letters side by side across the lane, read from the driver's seat
    for (const [x0, y0, x1, y1] of g) { const P0 = [p[0] + dx * y0 / 2 * h + rx * (v0 + (x0 - 0.5) * w), p[1] + dz * y0 / 2 * h + rz * (v0 + (x0 - 0.5) * w)], P1 = [p[0] + dx * y1 / 2 * h + rx * (v0 + (x1 - 0.5) * w), p[1] + dz * y1 / 2 * h + rz * (v0 + (x1 - 0.5) * w)];
      const L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), ex = (P1[0] - P0[0]) / L * lw / 2, ez = (P1[1] - P0[1]) / L * lw / 2; H.strip('mark', [P0[0] - ex, P0[1] - ez], [P1[0] + ex, P1[1] + ez], lw, cl); } } }

// cells laid by zh2Cells, stamped paved (code) so nothing else lays them (as 'pave': the raised pavements' colour, below the asphalt,
// so the street's edge stays exact)
function zh2Pave(H, cells, code) { for (const [x, z] of cells) H.stamp(x, z, code); }
// Careum's forecourt and the unmapped ground beside the pavements, paved (before the apron and the GLC's forecourt): from each
// carriageway's kerb out to ZH2P.verge.d m, through paving, stopping at anything else
function zh2PlatteGround(c, H, FS) {
  const Z = ZH2P, { surfAt, greenAt, ok } = H, inB = zh2Blds(H, Z.box), bed = (x, z) => zhIn(x, z, Z.glt.bed) || Z.noVerge.some(p => zhIn(x, z, p));
  H.area('slab', Z.court, [], 2); // the whole forecourt, under the walls' feet and over its footway (the photo shows one plaza)
  for (const poly of [Z.pesta, Z.site.concat(zh2Offset(Z.site, Z.siteW).reverse())]) zh2Pave(H, zh2Cells(H, 'pave', poly, (x, z) => !surfAt(x, z) && !greenAt(x, z) && !inB(x, z) && !bed(x, z)), 2);
  const want = new Map();
  for (const F of Object.values(FS)) { if (!F) continue; const { pts, out, inn } = F;
    for (const [A, sd] of [[out, 1], [inn, -1]]) pts.forEach((q, k) => { if (A[k].kind !== 'kerb' && A[k].kind !== 'open') return;
      let buf = []; const put = () => { for (const c2 of buf) want.set(c2[0] * 4099 + c2[1], [c2[0] + 0.5, c2[1] + 0.5]); buf = []; };
      for (let t = A[k].t + 0.4; t < A[k].t + Z.verge.d; t += 0.5) { const x = q.x + q.nx * t * sd, z = q.z + q.nz * t * sd, s = surfAt(x, z); if (!zh2InBox([[x, z]], Z.box) || !ok(x, z)) break;
        if (s === 2) { put(); continue; } if (s || greenAt(x, z) || inB(x, z) || bed(x, z)) { put(); break; } buf.push([Math.floor(x), Math.floor(z)]); } }); }
  const cells = [...want.values()]; if (!cells.length) return;
  const xs = cells.map(q => q[0]), zs = cells.map(q => q[1]), box = [[Math.min(...xs) - 1, Math.min(...zs) - 1], [Math.max(...xs) + 1, Math.min(...zs) - 1], [Math.max(...xs) + 1, Math.max(...zs) + 1], [Math.min(...xs) - 1, Math.max(...zs) + 1]];
  zh2Pave(H, zh2Cells(H, 'pave', box, (x, z) => want.has(Math.floor(x) * 4099 + Math.floor(z))), 2);
}
// the GLT's planting along Gloriastrasse: a bed on every unpaved metre, the hedge, shrubs, its tree
function zh2PlatteGreen(c, H) {
  const G = ZH2P.glt, { T, gy, ok, surfAt } = H, R = mulberry32(6262), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), inB = zh2Blds(H, ZH2P.box);
  const cells = zh2Cells(H, 'plant', G.bed, (x, z) => !surfAt(x, z) && !inB(x, z));
  for (const [a, b] of G.hedge) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, yaw = Math.atan2(ux, uz);
    for (let s = 0; s < L; s += 1.5) { const l = Math.min(1.5, L - s), x = a[0] + ux * (s + l / 2) + nx * G.off, z = a[1] + uz * (s + l / 2) + nz * G.off; if (!ok(x, z) || surfAt(x, z) === 1 || inB(x, z)) continue; const y = gy(x, z);
      T.add(P.box, x, y - 0.15, z, yaw, G.w, G.h + 0.15, l + 0.05, G.col[Math.floor(R() * G.col.length)], 0.08); c.addBox(x, z, G.w / 2, l / 2, yaw, 'wall'); c.occAdd(x, z, 1); } }
  { const [x, z, s] = G.tree; if (ok(x, z)) PL.tree(x, gy(x, z), z, s); }
  for (const [x, z] of G.pale) if (ok(x, z) && c.occFree(x, z, 0.6)) { const y = gy(x, z); for (let k = 0; k < 3; k++) T.add(P.ico, x + rg(-0.3, 0.3), y + 0.4, z + rg(-0.3, 0.3), R() * 3, rg(0.6, 0.8), rg(0.55, 0.7), rg(0.6, 0.8), ['#c9cdb5', '#d6d8c4', '#b9c0a0'][k], 0.05); c.occAdd(x, z, 0.9); }
  for (let k = 0, t = 0; k < G.shrubs && t < 600 && cells.length; t++) { const [x0, z0] = cells[Math.floor(R() * cells.length)], x = x0 + rg(-0.4, 0.4), z = z0 + rg(-0.4, 0.4); if (!c.occFree(x, z, 1.0)) continue; PL.shrub(x, gy(x, z), z, rg(0.9, 1.4)); k++; }
  for (const [x, z] of cells) if (R() < 0.2 && c.occFree(x, z, 0.3)) PL.tuft(x, gy(x, z), z, rg(0.8, 1.1));
}

// Careum's forecourt dressed (ZH2P.careumFace and after): the bed at the Bildungszentrum's foot, honey locusts in grates, concrete
// benches, bins, bicycles at Careum 2's end; big trees and bushes on the corner lawn, a row of trees along the side street
function zh2CareumDress(c, H) {
  const Z = ZH2P, { T, gy, ok, surfAt } = H, R = mulberry32(6363), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R), inB = zh2Blds(H, [640, -340, 760, -240]);
  const rd = (x, z) => c.st.roadDist(x, z), clear = (x, z, r) => ok(x, z) && !inB(x, z) && rd(x, z) > c.half + 3 && c.occFree(x, z, r);
  const [A, B] = Z.careumFace, L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = uz, nz = -ux, yaw = Math.atan2(ux, uz);
  const on = (s, o) => [A[0] + ux * s + nx * o, A[1] + uz * s + nz * o], inCourt = (x, z) => zhIn(x, z, Z.court);
  // the bed: a strip of planting with a low concrete edge, shrubs and tufts, open at the doors
  const bd = Z.bed; let runs = [[0, L]]; for (const [g0, g1] of bd.gaps) runs = runs.flatMap(([a, b]) => [[a, Math.min(b, g0)], [Math.max(a, g1), b]]).filter(([a, b]) => b - a > 1);
  for (const [s0, s1] of runs) for (let s = s0; s < s1 - 0.01; s += 1) { const l = Math.min(1, s1 - s), [x, z] = on(s + l / 2, bd.out + bd.w / 2); if (!ok(x, z) || inB(x, z)) continue;
    H.strip('plant', on(s, bd.out + bd.w / 2), on(s + l, bd.out + bd.w / 2), bd.w); const y = gy(x, z), [ex, ez] = on(s + l / 2, bd.out + bd.w);
    T.add(P.box, ex, gy(ex, ez) - 0.1, ez, yaw, 0.18, 0.32, l + 0.02, '#a9a69e'); c.occAdd(x, z, 0.8);
    if (R() < 0.55) PL.shrub(x + rg(-0.2, 0.2) * nx, y, z + rg(-0.2, 0.2) * nz, rg(0.7, 1.05)); else PL.tuft(x, y, z, rg(0.9, 1.2)); }
  // a young honey locust in its grate: a slim trunk, an airy crown of yellow-green lumps
  const locust = (x, z, s) => { const y = gy(x, z); T.add(P.box, x, y + 0.04, z, yaw, 1.5, 0.05, 1.5, '#3d3c38'); T.add(P.cyl8, x, y - 0.2, z, 0, 0.13 * s, 3.4 * s + 0.2, 0.13 * s, '#4e4034');
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + rg(-0.4, 0.4), r = k ? rg(0.9, 1.8) * s : 0, h = (k ? rg(3.6, 5.2) : 5.8) * s;
      T.add(P.dodec, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, R() * 3, rg(1.0, 1.5) * s, rg(0.8, 1.2) * s, rg(1.0, 1.5) * s, Z.honey[k % Z.honey.length], 0.05); }
    c.addCircle(x, z, 0.25, 'tree'); c.occAdd(x, z, 1.6); };
  for (const [s, o] of Z.trees) { const [x, z] = on(s, o); if (inCourt(x, z) && clear(x, z, 1.6)) locust(x, z, rg(0.95, 1.15)); }
  // concrete benches with a wooden top, along the front (0) or across it (1)
  for (const [s, o, q] of Z.benches) { const [x, z] = on(s, o), by = q ? yaw + Math.PI / 2 : yaw; if (!inCourt(x, z) || !clear(x, z, 1.4)) continue; const y = gy(x, z);
    T.add(P.box, x, y - 0.1, z, by, 0.6, 0.52, 3.0, '#bcb9b1'); T.add(P.box, x, y + 0.42, z, by, 0.64, 0.06, 3.04, '#8a6a48'); c.addBox(x, z, 0.32, 1.52, by, 'wall'); c.occAdd(x, z, 1.6); }
  for (const [s, o] of Z.bins) { const [x, z] = on(s, o); if (inCourt(x, z) && clear(x, z, 0.5)) H.Z.bin(x, z); }
  // bicycles side by side along Careum 2's end
  { const { edge: [a, b], out, s0, s1, step } = Z.racks, l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, by = Math.atan2(dz, -dx);
    for (let s = s0; s <= s1; s += step) { const x = a[0] + dx * s + dz * out, z = a[1] + dz * s - dx * out; if (R() < 0.25 || !ok(x, z) || inB(x, z)) continue; zhBike(T, c, x, z, by); }
    c.occAdd(a[0] + dx * (s0 + s1) / 2 + dz * out, a[1] + dz * (s0 + s1) / 2 - dx * out, (s1 - s0) / 2); }
  // the corner lawn: big trees, then bushes between them
  const lawn = (x, z) => !surfAt(x, z); // open ground (the city's lawns, and the green the terrain model leaves)
  zh2Scatter(Z.corner, 400, R, (x, z) => lawn(x, z) && clear(x, z, 4.2), (x, z) => PL.tree(x, gy(x, z), z, rg(1.7, 2.2)));
  zh2Scatter(Z.corner, 300, R, (x, z) => lawn(x, z) && clear(x, z, 1.6), (x, z) => R() < 0.5 ? PL.bush(x, gy(x, z), z, rg(0.9, 1.3)) : PL.shrub(x, gy(x, z), z, rg(1.0, 1.4)));
  // the side street's trees, every 8 m on the green beside it
  { const [a, b] = Z.street, l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    for (let s = 2; s < l; s += 8) for (const o of [0, 1.5, -1.5, 3, -3]) { const x = a[0] + dx * s - dz * o, z = a[1] + dz * s + dx * o; if (!lawn(x, z) || !clear(x, z, 2.6)) continue; PL.tree(x, gy(x, z), z, rg(1.5, 1.9)); break; } }
}

// the carriageways from kerb to kerb (before the forecourts fill what is left); returns each one's samples and kerbs for zh2PlatteDress
function zh2Platte(c, H, SF) {
  const F = ZH2P.fills, out = {}, onRoad = new Set(['r', 's', 'a']);
  // the street's own ways: Gloriastrasse's carriageways here (car ways with 25 m, or 60 % of their length, within a metre of a fill's line)
  const dLine = (x, z, l) => { let m = 1e9; for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return m; };
  const ours = new Set(H.ways.filter(([k, p]) => { if (!onRoad.has(k)) return false; const q = zh2Samples(p); return q.filter(o => Object.values(F).some(f => dLine(o.x, o.z, f.line) < 1)).length >= Math.min(25, 0.6 * q.length); }));
  for (const [id, f] of Object.entries(F)) {
    let line = f.line;
    if (id === 'careum' && SF) { const e = SF.pts[SF.pts.length - 1]; line = [[e.x, e.z]].concat(line); } // on from the start's last sample, no gap
    const pts = zh2Samples(line);
    out[id] = zh2Kerbs(c, H, pts, { reach: Math.max(f.l, f.r) + 4, mouth: 4.8, walk: f.walk || 0, ease: f.smooth, ours, max: (q, sd) => sd > 0 ? f.r : f.l, merge: (q, sd) => f.m(q, sd) });
  }
  ZH2.platte = out; return out;
}

// their kerbs, markings, the red bike lane, the teeth, the Zone 30 gate, the islands, the raised pavements' kerbs, the shelters
// a point's distance from the segment a-b
function zh2SegD(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); }
// a line along a carriageway, clean: its offsets (null: none) broken where they step more than 0.25 m from one metre to the next,
// each run a mean over ±3 samples, no run under 5 m (the bits a kerb found in steps left: stubs, diagonals), none on a crossing
// (stop(x, z)); the points at(k, t)
function zh2CleanLine(ts, at, stop) { const n = ts.length, runs = []; let r = null;
  for (let k = 0; k < n; k++) { const t = ts[k]; if (t == null) { r = null; continue; } const p0 = at(k, t); if (stop(p0[0], p0[1])) { r = null; continue; }
    if (!r || Math.abs(t - ts[k - 1]) > 0.25) runs.push(r = []); r.push(k); }
  const P2 = new Array(n).fill(null), brk = [];
  for (const R of runs) { if (R.length < 6) continue; R.forEach((k, i) => { let s = 0, m = 0; for (let j = Math.max(0, i - 3); j <= Math.min(R.length - 1, i + 3); j++) { s += ts[R[j]]; m++; } P2[k] = at(k, s / m); }); brk.push(R[R.length - 1]); }
  const o = []; for (let k = 0; k < n; k++) { o.push(P2[k]); if (brk.includes(k)) o.push(null); } return o; }
function zh2PlatteDress(c, H, FS) {
  const { T, strip, drape, surfAt, gy, ok } = H, M = ZH2S.mark, K = ZH2S.kerb, wc = col(M.white), yc = col(M.yellow), Z = ZH2P;
  const low = (x, z) => Z.lowered.at.some(q => Math.hypot(q[0] - x, q[1] - z) < Z.lowered.r);
  const seg = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[0] - a[0], b[1] - a[1])];
  const kerbAt = new Set(), kk = (x, z) => Math.floor(x) * 4099 + Math.floor(z); // the metres a carriageway's kerb runs through
  const inStation = (x, z) => (H.plats || []).some(f => { const { k, v } = f.local(x, z); return k > f.ka - 3 && k < f.kb + 3 && v > -6 && v < f.e0; }); // between a platform and the other track
  const onPlat = (x, z, m = 0.4, mv = m) => (H.plats || []).some(f => { const { k, v } = f.local(x, z); return k > f.ka - m && k < f.kb + m && v > f.e0 - mv && v < f.e1 + mv; }); // the platforms have their own kerbs (zh2City's platte)
  const kerb = (a, b) => { const [mx, mz, L] = seg(a, b); if (!ok(a[0], a[1]) || !ok(b[0], b[1]) || L < 0.05 || zhIn(mx, mz, ZH2U.corner.clear) || zh2MouthClear(mx, mz) || onPlat(mx, mz, 0.4, 1.2)) return;
    zh2Kerb(T, gy, a, b, low(mx, mz) ? 0.03 : K.up); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) kerbAt.add(kk(mx + x, mz + z)); };
  const tr = zh2Tracks(H.O, H.pl), zbar = H.O.cross.map(H.pl).concat(ZH2SF.zebras); // the marked crossings (and the ones OSM leaves unmarked): lines stop short of their bars
  for (const [id, F] of Object.entries(FS)) { if (!F) continue;
    const { pts, out, inn } = F, n = pts.length, at = (k, t) => [pts[k].x + pts[k].nx * t, pts[k].z + pts[k].nz * t], cut = Z.fills[id].cut, cutL = Z.fills[id].cutL, live = (k, sd) => (cut == null || pts[k].x >= cut) && (sd > 0 || cutL == null || pts[k].x >= cutL);
    // granite kerbs along both kerb lines (not across a mouth or where another carriageway runs on)
    for (const [A, sd] of [[out, 1], [inn, -1]]) for (let k = 0; k + 1 < n; k++) { if (!/kerb|open/.test(A[k].kind) || !/kerb|open/.test(A[k + 1].kind) || !live(k + 1, sd)) continue; kerb(at(k, sd * A[k].t), at(k + 1, sd * A[k + 1].t)); }
    // the tracks across the street at each sample: the outermost pair within it
    const tracks = pts.map((q, k) => { const ts = []; for (const p of tr) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], den = q.nx * ez - q.nz * ex; if (Math.abs(den) < 1e-6) continue;
      const t = ((a[0] - q.x) * ez - (a[1] - q.z) * ex) / den, u = ((a[0] - q.x) * q.nz - (a[1] - q.z) * q.nx) / den; if (u >= 0 && u <= 1 && t > -inn[k].t + 1 && t < out[k].t - 0.5) ts.push(t); }
      ts.sort((a, b) => a - b); return ts.length >= 2 && ts[ts.length - 1] - ts[0] > 2.4 && ts[ts.length - 1] - ts[0] < 5 ? [ts[0], ts[ts.length - 1]] : null; });
    const kerbed = (q) => q.kind === 'kerb' || q.kind === 'open';
    for (const L of Z.marks[id] || []) {
      const P2 = pts.map((q, k) => { let t = null;
        if (L.at === 'L') t = kerbed(inn[k]) || (L.thru && pts[k].x >= L.thru[0] && pts[k].x <= L.thru[1]) ? -inn[k].t + L.off : null;
        else if (L.at === 'R') t = kerbed(out[k]) ? out[k].t - L.off : null;
        else if (!tracks[k]) t = null;
        else if (L.at === 'tM') t = (tracks[k][0] + tracks[k][1]) / 2;
        else if (L.at === 'tL') { t = tracks[k][0] - L.off; if (L.min != null) t = Math.max(t, -inn[k].t + L.min); if (tracks[k][0] - t < 1.2) t = null; }
        else if (L.at === 'tR') { t = tracks[k][1] + L.off; if (L.min != null) t = Math.min(t, out[k].t - L.min); if (t - tracks[k][1] < 1.2) t = null; }
        return t == null || !live(k, L.at === 'L' || L.at === 'tL' ? -1 : 1) || onPlat(...at(k, t), L.at === 'L' || L.at === 'R' ? 1.6 : 0.7) || (L.at === 'tM' && inStation(...at(k, t))) ? null : t; }); // no edge line along a platform's back (its kerb is the edge), none between the tracks through the stop
      zh2Paint(H, zh2CleanLine(P2, at, (x, z) => zbar.some(([a, b]) => zh2SegD(x, z, a, b) < 2.3) || ZH2M.noLine.some(o => (o.all || L.off <= 0.5) && zhIn(x, z, o.p))), L.y ? yc : wc, L.dash ? Z.dash[L.dash] : null);
    }
    // the red bike lane
    if (id === Z.red.fill) { const rc = col(Z.red.col);
      for (let k = 0; k + 1 < n; k++) { const q = pts[k]; const thru = (j) => kerbed(inn[j]) || pts[j].x >= Z.red.thru; if (q.x < Z.red.x0 || q.x > Z.red.x1 || !thru(k) || !thru(k + 1)) continue;
        drape('red', [at(k, -inn[k].t + 0.12), at(k + 1, -inn[k + 1].t + 0.12), at(k + 1, -inn[k + 1].t + 1.55), at(k, -inn[k].t + 1.55)], rc); } }
  }
  // the gaps no way reaches (ZH2P.patch), filled as the ground round them
  for (const [k, poly] of Z.patch) { const cx = poly.reduce((a, q) => a + q[0], 0) / poly.length, cz = poly.reduce((a, q) => a + q[1], 0) / poly.length;
    H.area(k, poly.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1; return [x + (x - cx) / d * Z.patchGrow, z + (z - cz) / d * Z.patchGrow]; }), [], 1); }
  // the give-way teeth, pointing into the side street (away from the nearest carriageway's middle)
  for (const [a, b] of Z.teeth) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, T2 = M.teeth, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let nx = -uz, nz = ux;
    let best = null, bd = 1e9; for (const F of Object.values(FS)) if (F) for (const q of F.pts) { const d = Math.hypot(q.x - m[0], q.z - m[1]); if (d < bd) { bd = d; best = q; } }
    if (best && (m[0] - best.x) * nx + (m[1] - best.z) * nz < 0) { nx = -nx; nz = -nz; }
    for (let s = T2.step / 2; s < L; s += T2.step) { const bx = a[0] + ux * s, bz = a[1] + uz * s, hb = T2.base / 2; if (surfAt(bx + nx * T2.h / 2, bz + nz * T2.h / 2) !== 1) continue; drape('mark', [[bx - ux * hb, bz - uz * hb], [bx + ux * hb, bz + uz * hb], [bx + nx * T2.h, bz + nz * T2.h]], wc); } }
  // the Zone 30 gate: chequers across Pestalozzistrasse, then ZONE and 30 in the lane in
  { const C2 = Z.zone.chequer, [dx, dz] = C2.dir, ax = -dz, az = dx, nq = Math.round(C2.w / C2.sq);
    for (let r = 0; r < 2; r++) for (let k = 0; k < nq; k++) { if ((r + k) % 2) continue; const u = (r - 1) * C2.sq, v = -C2.w / 2 + k * C2.sq, x0 = C2.at[0] + dx * u + ax * v, z0 = C2.at[1] + dz * u + az * v;
      drape('mark', [[x0, z0], [x0 + dx * C2.sq, z0 + dz * C2.sq], [x0 + dx * C2.sq + ax * C2.sq, z0 + dz * C2.sq + az * C2.sq], [x0 + ax * C2.sq, z0 + az * C2.sq]], wc); }
    const [tx, tz] = Z.zone.dir; for (const row of Z.zone.text) for (const [s, p] of row) zh2Text(H, s, [p[0] - tz * Z.zone.side, p[1] + tx * Z.zone.side], Z.zone.dir, Z.zone.h, Z.zone.w, wc); }
  // Pestalozzistrasse's bays: two long lines and a rung every step m
  { const B = Z.bays, [dx, dz] = B.dir, nx = dz, nz = -dx, P3 = (s2, v) => [B.at[0] + dx * s2 + nx * v, B.at[1] + dz * s2 + nz * v];
    for (const [sd, s0, s1] of B.runs) { for (const v of [B.e, B.e + B.d]) zh2Paint(H, [P3(s0, sd * v), P3(s1, sd * v)], wc, null, 0.12);
      for (let s2 = s0; s2 <= s1 + 1e-6; s2 += B.step) zh2Paint(H, [P3(s2, sd * B.e), P3(s2, sd * (B.e + B.d))], wc, null, 0.12); } }
  // the islands: raised, a granite kerb round them, rounded ends
  for (const I of Z.islands) { const [dx, dz] = I.dir, rx = -dz, rz = dx, ring = [];
    for (let a = 0; a <= 20; a++) { const th = a / 20 * TAU, s = Math.cos(th) >= 0 ? 1 : -1, u = s * (I.hl - I.hw) + Math.cos(th) * I.hw, v = Math.sin(th) * I.hw; ring.push([I.at[0] + dx * u + rx * v, I.at[1] + dz * u + rz * v]); }
    drape('side', ring.slice(0, -1)); for (let a = 0; a + 1 < ring.length; a++) kerb(ring[a], ring[a + 1]); }
  // the raised pavements' own kerbs: along both edges of every pavement here where the street's asphalt lies just beyond, and no
  // carriageway's kerb runs already
  for (const [k, p, w] of H.ways) { if (k !== 'f' || !zh2InBox(p, Z.box) || p.zh2Cross) continue;
    for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, nn = Math.ceil(L);
      for (let q = 0; q < nn; q++) { const u0 = q * L / nn, u1 = (q + 1) * L / nn, um = (u0 + u1) / 2, mx = a[0] + ux * um, mz = a[1] + uz * um; if (!zh2InBox([[mx, mz]], Z.box)) continue;
        for (const sd of [-1, 1]) { const ex = mx + nx * sd * (w / 2 + 0.45), ez = mz + nz * sd * (w / 2 + 0.45); if (!ok(ex, ez) || surfAt(ex, ez) !== 1 || kerbAt.has(kk(mx + nx * sd * w / 2, mz + nz * sd * w / 2))) continue;
          const o = sd * (w / 2 - K.w / 2); kerb([a[0] + ux * u0 + nx * o, a[1] + uz * u0 + nz * o], [a[0] + ux * u1 + nx * o, a[1] + uz * u1 + nz * o]); } } } }
  // the platforms' shelters: a long low roof of blue-grey glass on posts down its middle, glass along its back, a bench
  for (let [a, b, w] of Z.shelters) {
    // on its platform: along it, its back the platform's outer kerb's width off the far edge (zh2City's platte, H.plats)
    { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = (H.plats || []).map(f => ({ f, q: f.local(m[0], m[1]) })).filter(o => o.q.k > o.f.ka && o.q.k < o.f.kb && Math.abs(o.q.v - (o.f.e0 + o.f.e1) / 2) < 4)
        .sort((o, p) => Math.abs(o.q.v - (o.f.e0 + o.f.e1) / 2) - Math.abs(p.q.v - (p.f.e0 + p.f.e1) / 2))[0];
      if (f) { const F = f.f, v = F.e1 - w / 2 - Z.platform.back, k0 = clamp(F.local(a[0], a[1]).k, F.ka + 0.6, F.kb - 0.6), k1 = clamp(F.local(b[0], b[1]).k, F.ka + 0.6, F.kb - 0.6); a = F.at(k0, v); b = F.at(k1, v); } }
    const [mx, mz, L, yaw] = seg(a, b), y = gy(mx, mz) + ZH2C.lift.plat, [g1, g2, g3] = Z.shelterCol;
    T.add(P.box, mx, y + 2.45, mz, yaw, w, 0.1, L, g1); T.add(P.box, mx, y + 2.38, mz, yaw, w + 0.08, 0.07, L + 0.08, g3);
    for (let u = -L / 2 + 0.5; u <= L / 2 - 0.4; u += (L - 0.9) / 3) { const [px, pz] = T.at(mx, mz, yaw, u, 0); T.add(P.cyl8, px, y, pz, 0, 0.07, 2.4, 0.07, g3); }
    c.addBox(mx, mz, 0.12, (L - 0.8) / 2, yaw, 'wall'); // its posts and glass as one thin wall along it: a car drifting into it slides along
    T.add(P.box, mx, y + 0.35, mz, yaw, 0.04, 1.85, L * 0.6, g2); { const [bx, bz] = T.at(mx, mz, yaw, 0, 0.3); T.add(P.box, bx, y + 0.42, bz, yaw, 0.4, 0.06, L * 0.4, '#8a6d4a'); }
    // people waiting on the tracks' side (the route runs on them), on the shelter's own random numbers (zh2StopR)
    const r = zh2StopR(mx, mz), sd = c.st.roadDist(...T.at(mx, mz, yaw, 0, 1)) < c.st.roadDist(...T.at(mx, mz, yaw, 0, -1)) ? 1 : -1, at = [], fy = yaw + sd * Math.PI / 2;
    if (sd > 0 && r() < 0.6) { const [px, pz] = T.at(mx, mz, yaw, (r() - 0.5) * L * 0.3, 0.32); zh2Person(T, r, px, y, pz, fy + (r() - 0.5) * 0.3, true); }
    for (let k = 0, n = 2 + Math.floor(r() * 4), tries = 0; k < n && tries < 30; tries++) { const u = (r() - 0.5) * (L - 1), v = sd * (0.65 + r() * 0.55); if (at.some(([u2, v2]) => Math.hypot(u - u2, v - v2) < 0.7)) continue;
      at.push([u, v]); k++; const [px, pz] = T.at(mx, mz, yaw, u, v); zh2Person(T, r, px, y, pz, fy + (r() < 0.3 ? (r() < 0.5 ? 1 : -1) * Math.PI / 2 : 0) + (r() - 0.5) * 0.6); }
    c.occAdd(mx, mz, L / 2); }
}

// the down carriageway past the platforms closed for the USZ site (ZH2P.works): barriers across it, site fencing along its left kerb,
// the site's machines parked in it, so the way on is the trams' between the platforms. In each machine's frame u runs forward and
// v to the driver's right; every machine is solid
const ZH2W = { yel: '#e9b21d', yel2: '#d39c12', org: '#e8742a', red: '#c8302a', wht: '#f1f0ec', dark: '#2a2b2c', steel: '#8d9196', glass: '#33414a', tyre: '#232323', earth: '#8f7656', amber: '#ffb52e', fence: '#a6aaad', foot: '#9b9a95', tarp: '#2f6b4f' };
function zh2PlatteWorks(c, H, FS) {
  const Wk = ZH2P.works, F = FS && FS[Wk.fill], { T, gy, ok } = H, C = ZH2W; if (!F) return;
  const { pts, out, inn } = F, n = pts.length, k0 = Math.max(0, Math.round(Wk.s0)), k1 = Math.min(n - 2, Math.round(Wk.s1));
  const lw = (k) => inn[k] && /kerb|open/.test(inn[k].kind) ? inn[k].t : 4.2, rw = (k) => out[k] && /kerb|open/.test(out[k].kind) ? out[k].t : 4.2;
  const frame = (s, l) => { const k = Math.max(0, Math.min(n - 2, Math.floor(s))), f = s - k, a = pts[k], b = pts[k + 1], x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f,
    nx = a.nx + (b.nx - a.nx) * f, nz = a.nz + (b.nz - a.nz) * f; return { x: x + nx * l, z: z + nz * l, yaw: Math.atan2(b.x - a.x, b.z - a.z), k }; };
  // a machine's kit, placed at (x, z) facing yaw on the ground there
  const kit = (x, z, yaw) => { const fx = Math.sin(yaw), fz = Math.cos(yaw), y = gy(x, z), at = (u, v) => [x + fx * u - fz * v, z + fz * u + fx * v];
    const box = (u, v, y0, w, h, l, cl, rx = 0, yw = 0) => { const [px, pz] = at(u, v); T.add(P.box, px, y + y0, pz, yaw + yw, w, h, l, cl, 0, rx, 0); };
    const cyl = (u, v, y0, r, h, cl) => { const [px, pz] = at(u, v); T.add(P.cyl8, px, y + y0, pz, 0, r, h, r, cl); };
    const wheel = (u, r, W, cl = C.tyre) => { const [px, pz] = at(u, W / 2); T.add(P.cyl8, px, y + r, pz, yaw + Math.PI / 2, r, W, r, cl, 0, Math.PI / 2, 0); };
    const solid = (u, v, w, l, h = 4) => { const [px, pz] = at(u, v); c.addBox(px, pz, w / 2, l / 2, yaw, 'wall', [y - 1, y + h]); c.occAdd(px, pz, Math.max(w, l) / 2); };
    return { box, cyl, wheel, solid, at, y, yaw }; };
  // a lorry's cab at u (its front at u + 1.1), w wide, in cl
  const cab = (K, u, w, cl) => { K.box(u, 0, 0.9, w, 2.0, 2.2, cl); K.box(u + 1.12, 0, 1.75, w - 0.2, 0.9, 0.04, C.glass); for (const v of [-1, 1]) K.box(u + 0.35, v * (w / 2 + 0.01), 1.8, 0.02, 0.75, 1.0, C.glass);
    K.box(u + 1.13, 0, 0.55, w - 0.1, 0.4, 0.1, C.dark); for (const v of [-0.85, 0.85]) K.box(u + 1.16, v, 0.75, 0.3, 0.16, 0.04, '#fff3d4'); K.box(u - 0.2, 0, 2.92, 1.2, 0.12, 0.3, C.amber); };
  const B = {
    tipper(K) { cab(K, 3.0, 2.5, C.org); K.box(-1.2, 0, 0.75, 1.0, 0.35, 7.6, C.dark); K.box(-1.4, 0, 1.25, 2.5, 1.35, 5.0, C.steel); K.box(-1.4, 0, 2.55, 2.5, 0.06, 5.0, '#7d8186');
      K.box(-1.4, 0, 2.25, 2.3, 0.35, 4.8, C.earth); K.box(1.15, 0, 1.25, 2.5, 1.7, 0.12, C.steel); for (const u of [3.0, -1.6, -3.0]) K.wheel(u, 0.55, 2.4); K.solid(0, 0, 2.6, 8.2); },
    mixer(K) { cab(K, 3.0, 2.5, C.wht); K.box(-1.0, 0, 0.75, 1.0, 0.35, 7.4, C.dark); const tl = 0.2, d0 = K.at(-0.5, 0); // the drum, high at the back, in stripes
      for (let i = 0; i < 5; i++) { const a = i * 0.8, r = 1.05 - 0.12 * Math.abs(i - 1.6), [px, pz] = K.at(-0.5 - a * Math.cos(tl), 0); T.add(P.cyl8, px, K.y + 2.3 + a * Math.sin(tl), pz, K.yaw, r, 0.82, r, i % 2 ? C.org : C.wht, 0, -(Math.PI / 2 - tl), 0); }
      K.box(-3.7, 0, 1.8, 0.4, 0.5, 0.8, C.steel); for (const u of [3.0, -1.4, -2.8]) K.wheel(u, 0.55, 2.4); K.solid(0, 0, 2.6, 8.0); },
    crane(K) { cab(K, 4.4, 2.6, C.yel); K.box(-0.4, 0, 0.6, 2.6, 1.1, 8.2, C.yel2); K.box(-0.4, 0, 0.45, 2.4, 0.2, 8.6, C.dark); // carrier, chassis
      K.box(-2.2, 0, 1.7, 2.2, 0.9, 2.6, C.yel); K.box(-1.4, 0.7, 1.7, 0.9, 1.4, 1.2, C.glass); K.box(-3.9, 0, 1.7, 2.2, 1.1, 1.1, C.dark); // turret, its cab, counterweight
      const ang = 0.62, Lb = 15;
      for (const [L2, w2, d] of [[Lb, 0.9, 0], [Lb * 0.62, 0.7, 0.2]]) { const cu = -2.2 + Math.cos(ang) * (L2 / 2 + d), cy = 2.3 + Math.sin(ang) * (L2 / 2 + d); K.box(cu, 0, cy - w2 / 2, w2, w2, L2, d ? C.yel2 : C.yel, -ang); }
      const tu = -2.2 + Math.cos(ang) * Lb * 1.0, ty = 2.3 + Math.sin(ang) * Lb; K.box(tu, 0, 1.6, 0.04, ty - 1.6, 0.04, C.dark); K.box(tu, 0, 1.2, 0.5, 0.45, 0.5, C.red); // hook block
      for (const u of [2.6, -3.2]) for (const v of [-1, 1]) { K.box(u, v * 2.0, 0.55, 1.6, 0.25, 0.3, C.wht); K.box(u, v * 2.75, 0, 0.6, 0.6, 0.6, C.dark); } // outriggers, pads
      for (const u of [4.4, 1.2, -0.3, -1.8, -3.3]) K.wheel(u, 0.6, 2.5); K.solid(0, 0, 2.8, 10.4); },
    excavator(K) { for (const v of [-1.05, 1.05]) K.box(0, v, 0, 0.75, 0.85, 4.0, C.dark); K.box(0, 0, 0.85, 2.6, 0.25, 2.6, '#3a3a3a'); // tracks, turntable
      K.box(-0.3, 0.25, 1.1, 2.4, 1.0, 3.0, C.yel); K.box(-1.7, 0.25, 1.1, 2.4, 1.1, 0.5, C.yel2); K.box(0.6, -0.55, 2.1, 0.95, 1.4, 1.1, C.yel); K.box(0.6, -0.55, 2.2, 1.0, 1.0, 0.9, C.glass); // body, counterweight, cab
      K.box(2.35, 0.3, 2.5, 0.45, 0.5, 3.3, C.yel2, -0.48); K.box(4.35, 0.3, 1.8, 0.4, 0.4, 3.2, C.yel2, 1.22); K.box(4.9, 0.3, 0.05, 1.0, 0.6, 0.8, C.dark); K.solid(0.6, 0, 2.9, 5.6); }, // boom, stick, bucket
    loader(K) { for (const u of [1.3, -1.3]) K.wheel(u, 0.75, 2.3); K.box(-1.1, 0, 0.7, 2.0, 1.2, 2.6, C.yel); K.box(0.9, 0, 0.7, 1.7, 0.9, 1.4, C.yel2); // rear body, front frame
      K.box(-0.4, 0, 1.9, 1.5, 1.3, 1.4, C.yel); K.box(-0.4, 0, 2.0, 1.55, 1.0, 1.2, C.glass); K.box(-0.4, 0, 3.22, 1.7, 0.08, 1.6, C.yel2); // cab
      for (const v of [-0.7, 0.7]) K.box(2.0, v, 0.8, 0.2, 0.25, 1.6, C.dark, 0.35); K.box(3.0, 0, 0.1, 2.5, 0.8, 0.5, C.steel); K.box(3.0, 0, 0.06, 2.4, 0.08, 1.0, C.steel); K.solid(0.6, 0, 2.6, 5.6); },
    arrow(K) { K.box(0, 0, 0.35, 1.9, 0.12, 2.6, C.dark); K.wheel(-0.4, 0.3, 1.9); K.box(0.6, 0, 0.45, 0.1, 2.2, 0.1, C.dark); // trailer, mast
      K.box(0.65, 0, 1.25, 2.4, 1.6, 0.08, C.dark); K.box(0.7, 0, 1.3, 2.2, 1.5, 0.04, '#f4c430'); // the board, facing the traffic
      const dots = [[0.6, 0], [0.3, 0], [0, 0], [-0.3, 0], [-0.6, 0], [-0.4, 0.25], [-0.4, -0.25], [-0.2, 0.45], [-0.2, -0.45]]; // an arrow pointing left (into the trams' way)
      for (const [a, b] of dots) K.box(0.73, a, 1.95 + b * 0.9 - 0.06, 0.18, 0.18, 0.04, C.dark);
      for (const v of [-1.0, 1.0]) K.box(0.75, v, 2.15, 0.22, 0.22, 0.06, C.amber); K.solid(0.2, 0, 2.4, 2.8, 3); },
    pallets(K) { for (const [u, v] of [[0, 0], [1.3, 0], [0, 1.15], [2.6, 0.5]]) { K.box(u, v, 0, 1.0, 0.14, 1.2, '#a3815a'); K.box(u, v, 0.14, 0.95, 0.7, 1.15, '#bdbbb3'); } K.solid(1.1, 0.5, 2.4, 4.0, 1.2); },
    heap(K) { for (const [u, v, r, h] of [[0, 0, 2.2, 1.6], [1.2, 0.6, 1.4, 1.1], [-1.3, -0.4, 1.5, 0.9]]) { const [px, pz] = K.at(u, v); T.add(P.cone7c, px, K.y - 0.1, pz, u, r, h, r * 0.9, C.earth, 0.08); } K.solid(0, 0, 3.8, 4.4, 1.6); },
    hut(K) { K.box(0, 0, 0, 2.4, 2.6, 6.0, '#2f6fb0'); K.box(0, 0, 2.6, 2.5, 0.1, 6.1, '#e9e9e4'); for (const u of [-1.5, 1.5]) K.box(u, -1.21, 1.1, 0.02, 0.9, 1.2, C.glass); K.solid(0, 0, 2.5, 6.1, 3); },
  };
  for (const [kind, s0, side, off, turn] of Wk.kit) { const k = Math.round(s0), f = frame(s0, side === 'r' ? rw(k) - off : -lw(k) + Wk.fence.off + off), K = kit(f.x, f.z, f.yaw + turn); if (!ok(f.x, f.z)) continue; B[kind](K); }
  // red and white barrier boards on yellow feet across the carriageway, from kerb to kerb, at its mouth and at its end: knockable
  // fences (W.knockLooks, one look per board length), so a car sliding into one throws it over
  const board = (wl) => { const id = 'zhBar' + wl.toFixed(1); if (c.W.knockLooks[id]) return id; const g = new Batch();
    for (const e of [-1, 1]) { g.add(P.box, mkMat(e * wl / 2 * 0.85, 0, 0, 0, 0.7, 0.12, 0.4), col('#e3c21c')); g.add(P.box, mkMat(e * wl / 2 * 0.85, 0, 0, 0, 0.06, 1.0, 0.06), col(C.wht)); }
    for (const h of [0.45, 0.8]) for (let j = 0; j < 6; j++) g.add(P.box, mkMat(-wl / 2 + (j + 0.5) * wl / 6, h, 0, 0, wl / 6, 0.25, 0.04), col(j % 2 ? C.wht : C.red));
    g.add(P.box, mkMat(0, 1.1, 0, 0, 0.14, 0.14, 0.14), col(C.amber)); c.W.knockLooks[id] = { geo: g.geometry(), half: wl / 2 }; return id; };
  for (const s0 of [Wk.s0, Wk.s1]) { const k = Math.round(s0), w0 = -lw(k) + 0.3, w1 = rw(k) - 0.3, f = frame(s0, 0), N = Math.max(2, Math.ceil((w1 - w0) / 2));
    for (let i = 0; i < N; i++) { const v = w0 + (i + 0.5) * (w1 - w0) / N, g = frame(s0 + (i % 2) * 0.4, v), yw = f.yaw + Math.PI / 2, wl = Math.round(((w1 - w0) / N - 0.15) * 10) / 10;
      c.addKnock('fence', g.x, g.z, Math.atan2(-Math.cos(yw), Math.sin(yw)), board(wl)); } }
  // the site's fence along the left kerb (the platform's back): panels of mesh on concrete feet, a green tarp on every other one.
  // Each panel is a knockable fence (W.knockLooks): a car drifting off the platform knocks panels over, it doesn't hit a wall
  { const Fe = Wk.fence, hl = Fe.panel / 2, line = [];
    if (!c.W.knockLooks.zhSite) for (const tarp of [0, 1]) { const g = new Batch(), fc = col(C.fence), ft = col(C.foot);
      for (const e of [-1, 1]) { g.add(P.box, mkMat(e * (hl - 0.175), 0, 0, 0, 0.35, 0.14, 0.25), ft); g.add(P.box, mkMat(e * (hl - 0.03), 0.14, 0, 0, 0.05, 1.86, 0.05), fc); }
      for (const h of [0.15, 1.95]) g.add(P.box, mkMat(0, h, 0, 0, Fe.panel, 0.05, 0.04), fc);
      for (let h = 0.45; h < 1.9; h += 0.3) g.add(P.box, mkMat(0, h, 0, 0, Fe.panel, 0.015, 0.015), col('#8a8e91'));
      if (tarp) g.add(P.box, mkMat(0, 0.2, 0.025, 0, Fe.panel - 0.1, 1.6, 0.02), col(C.tarp));
      c.W.knockLooks[tarp ? 'zhSiteT' : 'zhSite'] = { geo: g.geometry(), half: hl }; }
    for (let k = k0; k <= k1; k++) line.push(frame(k, -lw(k) + Fe.off));
    const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    const pt = (d) => { let i = 1; while (i < line.length - 1 && S[i] < d) i++; const f = Math.max(0, Math.min(1, (d - S[i - 1]) / (S[i] - S[i - 1] || 1)));
      return [line[i - 1].x + (line[i].x - line[i - 1].x) * f, line[i - 1].z + (line[i].z - line[i - 1].z) * f]; };
    for (let d = 0, j = 0; d + Fe.panel <= S[S.length - 1] + 0.5; d += Fe.panel, j++) { const [ax, az] = pt(d), [bx, bz] = pt(d + Fe.panel);
      c.addKnock('fence', (ax + bx) / 2, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), j % 2 ? 'zhSiteT' : 'zhSite'); } }
  // cones along the left edge (inside the fence), every so many m
  { const [a, b, st2] = Wk.cones; for (let s0 = a; s0 <= b; s0 += st2) { const f = frame(s0, -lw(Math.round(s0)) + 1.3), y = gy(f.x, f.z); T.add(P.cone7c, f.x, y, f.z, 0, 0.2, 0.75, 0.2, C.org); T.add(P.box, f.x, y + 0.35, f.z, 0, 0.27, 0.1, 0.27, C.wht); T.add(P.box, f.x, y, f.z, 0, 0.42, 0.05, 0.42, C.dark); } }
}

/* ---- the sports field at Gloriastrasse and Rämistrasse (photos 22-23; OSM and the 3D model have only the Forum UZH
   building site there, so everything is placed off the two photos, in the site's own frame: u south and v east of the
   ASVZ hall's north-west corner, square to Gloriastrasse). The ASVZ hall along Rämistrasse (a long building of two
   gabled roofs in brown tile, its glazed side to the field) with its gabled end block by the junction, the white air
   hall east of it, red tartan round them with two red canopies, a green container and the long jump (its pit under a
   green cover, the run-up along the air hall), a grey pad and two throwing circles by the track's north bend; the
   track (six lanes round a stadium of straights and half circles) round a mown pitch marked for a small game across it,
   with its goals; trees along Gloriastrasse's pavement and Rämistrasse's. The rest of the site is lawn ---- */
const ZH2SF = {
  probe: [500, -140], o: [431, -172.5], yaw: 0.12, // a point inside the site's polygon; the frame's origin and its u axis
  block: { u: [0, 22], v: [0, 26], eave: 49.5, rise: 6, wall: 'post', tint: '#e6e2d8', roof: '#7a5a4c' }, // the end block (absolute heights), its ridge along v
  hall: [{ u: [22, 84], v: [3, 15], eave: 48.5, rise: 3.5, wall: 'ribbon', tint: '#ecebe6', roof: '#7f5e52' }, // the hall: its west roof and its lower east one
    { u: [22, 84], v: [15, 25], eave: 46.2, rise: 2.4, wall: 'ribbon', tint: '#e4e3de', roof: '#6f5d55' }],
  dome: { u: [17, 77], v: [26, 54], h: 11, n: 3.2, col: '#eef0ec', trim: '#2f6b4f' }, // the air hall: its plan a superellipse of exponent n
  pave: [[[-6.5, -1], [-6.5, 27], [22, 27], [22, -1]], [[-6.5, 85], [-6.5, 127], [-2.5, 127], [-2.5, 85]]], // grey paving: the block's forecourt, the strip by the track's bend
  red: [[[-4, 26], [-4, 57.6], [17, 57.6], [17, 26]], [[17, 54.2], [17, 57.6], [80, 57.6], [80, 54.2]], [[-3, 70.5], [-3, 112], [5, 112], [5, 70.5]], [[10.5, 57.6], [10.5, 70.5], [22, 70.5], [22, 57.6]]], // tartan
  tartan: '#b04a3a', tartan2: '#a8463a', line: '#f2f2ee',
  padC: [[1.5, 60.5], [1.5, 70.5], [10.5, 70.5], [10.5, 60.5]], // the grey pad by the bend
  track: { u: 35, v: 93, L: 24, r: 28.7, lane: 1.22, lanes: 6 }, // the north bend's centre, the straights' length (along u), the inside edge's radius
  pitch: { u: [32, 62], v: [68, 118], box: [9, 20], goalBox: [3, 9], spot: 7, arc: 6, circle: 6, goal: [5, 2], mow: 5, g1: '#5f8f3e', g2: '#6a9a45' },
  jump: { pit: [[1.5, 53.3], [8, 57.3]], run: [[8, 54.3], [45, 56.3]], sand: '#d8c49a', cover: '#3c8a68' },
  canopies: [[10.3, 39.8], [4.2, 38.8]], canopy: '#c23a34', container: [13.5, 47], throws: [[0.6, 71.2], [0.9, 75.6]],
  car: [-3, 23.5], // a car on the forecourt
  trees: { road: [-4.6, -2, 128, 7.4], walk: [[36, -3.6], [49, -4.6], [61, -3.2]], more: [[3, 30.2], [12.5, 29.4], [24, 135], [34, 136.6], [44, 138.2], [54, 139.8], [88, 60], [92, 72], [86, 46]] },
  // the pavements' lines (OSM: Rämistrasse's east pavement and the one round the site, closed since 2024): trees keep off them
  walks: [[[429.4, -76.2], [420.5, -109.3], [416.8, -120.8], [408.4, -147.3], [398.6, -176.9]], [[445.7, -69.3], [437.4, -100.9], [423.7, -145.8], [422.5, -156.3], [422.7, -162.2], [423.5, -166.9], [425.7, -171.9], [427.9, -174.3], [430.9, -176.4], [434.8, -178.2], [443.3, -181.3], [453, -183.2], [472.5, -185.3], [530.8, -190.2], [542.6, -190.1], [549.2, -189.7], [553.5, -188.7], [555.7, -186.9], [558.7, -183]], [[563.9, -168.2], [563.7, -165.5], [575.9, -125.9], [582.3, -108.6]]],
  // crossings the photos show as zebras that OSM doesn't mark: the two closed since the building site (its disused ones), and the
  // junction's across Gloriastrasse and Rämistrasse's south arm (OSM marks only their nodes)
  zebras: [[[548.7, -205.9], [549.2, -191.6]], [[425.7, -171.9], [415.8, -182.1]], [[415.8, -182.1], [418.2, -197]], [[415.8, -182.1], [398.6, -176.9]]]
};
// run fn with the stage's random numbers swapped for its own (as c_world's hairpin copses do): the trees' looks and the scenery's
// colour jitter draw on c.R, so what is added here leaves everything placed after it (the start's crowd, the woods) the same
function zh2OwnR(c, seed, fn) { const R = c.R, keep = { ...R }; Object.assign(R, rngTools(mulberry32(seed))); try { fn(); } finally { Object.assign(R, keep); } }
// a gabled roof over a box as roof faces for cityBuilding (its ridge along yaw)
function zh2Gable(x, z, yaw, len, wid, y, rise) {
  const s = Math.sin(yaw), cs = Math.cos(yaw), at = (u, v, h) => [x + s * u + cs * v, h, z + cs * u - s * v], L2 = len / 2, W2 = wid / 2;
  return [[[at(-L2, -W2, y), at(L2, -W2, y), at(L2, 0, y + rise), at(-L2, 0, y + rise)]], [[at(L2, W2, y), at(-L2, W2, y), at(-L2, 0, y + rise), at(L2, 0, y + rise)]]];
}
function zh2Sports(c, H, outer, SVZ) {
  const { T, strip, drape, area, gy, ok, stamp } = H, S = ZH2SF, yaw = S.yaw, F = (u, v) => T.at(S.o[0], S.o[1], yaw, u, v), FP = (p) => p.map(([u, v]) => F(u, v));
  const lc = col(S.line), tc = col(S.tartan), rd = (x, z) => c.st.roadDist(x, z), inSite = (x, z) => zhIn(x, z, outer);
  const dWalk = (x, z) => { let m = 1e9; for (const q of S.walks) for (let i = 0; i + 1 < q.length; i++) { const a = q[i], b = q[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return m; };
  const fill = (k, quad, code, cl) => { drape(k, FP(quad), cl); const us = quad.map(q => q[0]), vs = quad.map(q => q[1]); for (let u = Math.min(...us); u < Math.max(...us); u += 0.7) for (let v = Math.min(...vs); v < Math.max(...vs); v += 0.7) { const [x, z] = F(u, v); if (inSite(x, z)) stamp(x, z, code); } };
  // a convex polygon in the frame clipped to a half-plane f >= 0
  const clip = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  const line = (a, b, w = 0.08, cl = lc) => strip('mark', F(a[0], a[1]), F(b[0], b[1]), w, cl);
  const ring = (u, v, r, w = 0.08, cl = lc, a0 = 0, a1 = TAU, n = 24) => { for (let q = 0; q < n; q++) { const t0 = a0 + (a1 - a0) * q / n, t1 = a0 + (a1 - a0) * (q + 1) / n; line([u + Math.cos(t0) * r, v + Math.sin(t0) * r], [u + Math.cos(t1) * r, v + Math.sin(t1) * r], w, cl); } };
  /* the ground: paving, tartan, the pad */
  for (const q of S.pave) fill('pave', q, 2);
  for (const q of S.red) fill('red', q, 2, tc);
  fill('conc', S.padC, 2);
  /* the track: a stadium of n points a side at radius r (the north bend round (u, v), the south one L further along u) */
  const K = S.track, stad = (r, n = 40) => { const o = []; for (let q = 0; q <= n; q++) { const t = Math.PI * q / n; o.push([K.u - r * Math.sin(t), K.v - r * Math.cos(t)]); } for (let q = 0; q <= n; q++) { const t = Math.PI * q / n; o.push([K.u + K.L + r * Math.sin(t), K.v + r * Math.cos(t)]); } return o; };
  const rOut = K.r + K.lane * K.lanes, inn = stad(K.r), out = stad(rOut + 0.3), tc2 = col(S.tartan2);
  for (let i = 0; i < inn.length; i++) { const j = (i + 1) % inn.length; drape('red', FP([inn[i], out[i], out[j], inn[j]]), i % 2 ? tc : tc2);
    const [ux, uz] = F(...inn[i]); for (let r = 0; r <= rOut - K.r + 0.3; r += 0.7) { const p = stad(K.r + r)[i], [x, z] = F(p[0], p[1]); if (inSite(x, z)) stamp(x, z, 2); } }
  for (let k = 0; k <= K.lanes; k++) { const p = stad(K.r + k * K.lane, 48); for (let i = 0; i < p.length; i++) line(p[i], p[(i + 1) % p.length], k === 0 ? 0.12 : 0.06); }
  // the starts on the west straight: a line across every lane, staggered dashes of the relay zones on the east one
  line([K.u + K.L, K.v - rOut], [K.u + K.L, K.v - K.r], 0.08); line([K.u + 4, K.v + K.r], [K.u + 4, K.v + rOut], 0.08);
  for (let k = 0; k < K.lanes; k++) { const v = K.v - K.r - K.lane * (k + 0.5); line([K.u + K.L - 1.2, v], [K.u + K.L - 0.6, v], 0.1, col('#e8c44a')); }
  /* the pitch: mown in bands across it, marked for a small game across the field (its goals on the west and east) */
  { const Pt = S.pitch, g1 = col(Pt.g1), g2 = col(Pt.g2), field = stad(K.r - 0.06, 32);
    for (let v = K.v - K.r - 1, n = 0; v < K.v + K.r + 1; v += Pt.mow, n++) { const band = clip(clip(field, p => p[1] - v), p => v + Pt.mow - p[1]); if (band.length > 2) drape('turf', FP(band), n % 2 ? g1 : g2); }
    const [u0, u1] = Pt.u, [v0, v1] = Pt.v, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, W = 0.1;
    line([u0, v0], [u0, v1], W); line([u1, v0], [u1, v1], W); line([u0, v0], [u1, v0], W); line([u0, v1], [u1, v1], W); line([u0, vm], [u1, vm], W); ring(um, vm, Pt.circle, W); ring(um, vm, 0.15, 0.3, lc, 0, TAU, 6);
    for (const [vg, s] of [[v0, 1], [v1, -1]]) {
      const [bd, bw] = Pt.box, [gd, gw] = Pt.goalBox, vb = vg + s * bd, vgb = vg + s * gd, vs = vg + s * Pt.spot;
      line([um - bw / 2, vg], [um - bw / 2, vb], W); line([um + bw / 2, vg], [um + bw / 2, vb], W); line([um - bw / 2, vb], [um + bw / 2, vb], W);
      line([um - gw / 2, vg], [um - gw / 2, vgb], W); line([um + gw / 2, vg], [um + gw / 2, vgb], W); line([um - gw / 2, vgb], [um + gw / 2, vgb], W); ring(um, vs, 0.12, 0.25, lc, 0, TAU, 6);
      const da = Math.acos(clamp((bd - Pt.spot) / Pt.arc, -1, 1)), a0 = s > 0 ? Math.PI / 2 - da : -Math.PI / 2 - da; ring(um, vs, Pt.arc, W, lc, a0, a0 + 2 * da, 10); // the arc outside the box
      // the goal: two posts and a bar, its net sloping back to the ground
      const [gW, gH] = Pt.goal, y = gy(...F(um, vg)); for (const du of [-gW / 2, gW / 2]) { const [px, pz] = F(um + du, vg); T.add(P.cyl8, px, y, pz, 0, 0.06, gH, 0.06, '#f4f4f2'); c.addCircle(px, pz, 0.1, 'pole'); }
      { const [bx, bz] = F(um, vg); T.add(P.box, bx, y + gH - 0.06, bz, yaw, 0.12, 0.12, gW, '#f4f4f2'); const [nx, nz] = F(um, vg - s * 0.75); T.add(P.box, nx, y, nz, yaw, 0.02, gH, gW, '#d9dddb', 0, s * 0.36, 0); c.addBox(nx, nz, 0.75, gW / 2, yaw, 'wall'); } } }
  /* the long jump: its pit under a green cover, the run-up's lines */
  { const J = S.jump, [[pu0, pv0], [pu1, pv1]] = J.pit, [[ru0, rv0], [ru1, rv1]] = J.run; drape('mark', FP([[pu0, pv0], [pu0, pv1], [pu1, pv1], [pu1, pv0]]), col(J.sand));
    const [cx, cz] = F((pu0 + pu1) / 2, (pv0 + pv1) / 2); T.add(P.box, cx, gy(cx, cz) - 0.05, cz, yaw, pv1 - pv0 - 0.5, 0.38, pu1 - pu0 - 0.6, J.cover, 0.04); // the cover over its frame
    line([ru0, rv0], [ru1, rv0], 0.06); line([ru0, rv1], [ru1, rv1], 0.06); line([ru0 + 1, rv0], [ru0 + 1, rv1], 0.2); }
  /* the throwing circles by the bend: a white ring, a toe board */
  for (const [u, v] of S.throws) { ring(u, v, 1.07, 0.06, lc, 0, TAU, 16); const [bx, bz] = F(u + 1.18, v); T.add(P.box, bx, gy(bx, bz), bz, yaw + Math.PI / 2, 0.12, 0.1, 1.2, '#f2f2ee'); }
  /* the buildings: the end block (its ridge east to west), the hall's two roofs; walls down to the lowest ground under them */
  const house = (B, ridgeV) => { const um = (B.u[0] + B.u[1]) / 2, vm = (B.v[0] + B.v[1]) / 2, lu = B.u[1] - B.u[0], lv = B.v[1] - B.v[0], [x, z] = F(um, vm);
    let base = 1e9; for (const u of [B.u[0], um, B.u[1]]) for (const v of [B.v[0], vm, B.v[1]]) { const [px, pz] = F(u, v); base = Math.min(base, gy(px, pz)); }
    const faces = ridgeV ? zh2Gable(x, z, yaw + Math.PI / 2, lv, lu, B.eave, B.rise) : zh2Gable(x, z, yaw, lu, lv, B.eave, B.rise);
    cityBuilding(H.M, faces, { base, rd, R: { f: () => 0.5 }, c: null, wall: B.wall, plinth: 'plinth', gf: B.wall === 'post' ? 'plinth' : 'lobby', tint: B.tint, roof: 'tile', roofTint: B.roof, shops: 0 });
    c.addBox(x, z, lv / 2, lu / 2, yaw, 'house'); for (let u = B.u[0]; u <= B.u[1]; u += 3) for (let v = B.v[0]; v <= B.v[1]; v += 3) c.occAdd(...F(u, v), 2.5); };
  house(S.block, true); for (const B of S.hall) house(B, false);
  /* the air hall: a white skin over a superellipse, its rim trimmed green, an air lock at its north end */
  { const D = S.dome, a = (D.u[1] - D.u[0]) / 2, b = (D.v[1] - D.v[0]) / 2, um = (D.u[0] + D.u[1]) / 2, vm = (D.v[0] + D.v[1]) / 2, nt = 64, nr = 9, e = 2 / D.n, pos = [], idx = [];
    let y0 = 1e9; for (let q = 0; q < 16; q++) { const t = q / 16 * TAU, [x, z] = F(um + a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** e, vm + b * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e); y0 = Math.min(y0, gy(x, z)); }
    for (let k = 0; k <= nr; k++) { const r = Math.sin(k / nr * Math.PI / 2), y = y0 - 0.3 + D.h * Math.sqrt(Math.max(0, 1 - r * r)) + (k === nr ? 0 : 0.3);
      for (let q = 0; q < nt; q++) { const t = q / nt * TAU, [x, z] = F(um + a * r * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** e, vm + b * r * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e); pos.push(x, k === nr ? y0 - 0.3 : y, z); } }
    for (let k = 0; k < nr; k++) for (let q = 0; q < nt; q++) { const A = k * nt + q, B = k * nt + (q + 1) % nt, C2 = A + nt, D2 = B + nt; idx.push(A, C2, B, B, C2, D2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    { const n = g.attributes.normal; let flip = 0; for (let i = 0; i < n.count; i++) flip += n.getY(i); if (flip < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); } }
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: D.col })); m.castShadow = true; m.receiveShadow = true; c.W.group.add(m);
    const rim = []; for (let q = 0; q <= nt; q++) { const t = q / nt * TAU; rim.push([um + (a + 0.3) * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** e, vm + (b + 0.3) * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e]); }
    for (let q = 0; q < nt; q++) line(rim[q], rim[q + 1], 0.6, col(D.trim));
    c.addBox(...F(um, vm), b, a, yaw, 'house'); for (let u = D.u[0]; u <= D.u[1]; u += 3) for (let v = D.v[0]; v <= D.v[1]; v += 3) c.occAdd(...F(u, v), 2.5);
    const [lx, lz] = F(D.u[0] - 1.2, vm - 4); T.add(P.box, lx, gy(lx, lz), lz, yaw, 3.2, 2.7, 3.2, '#e9ebe8'); const [dx, dz] = F(D.u[0] - 2.82, vm - 4); T.add(P.box, dx, gy(dx, dz), dz, yaw, 1.3, 2.1, 0.06, '#5d6a70'); c.addBox(lx, lz, 1.6, 1.6, yaw, 'wall'); }
  /* on the tartan: the red canopies, the green container; a car on the forecourt */
  for (const [u, v] of S.canopies) { const [x, z] = F(u, v), y = gy(x, z); T.add(P.box, x, y + 2.35, z, yaw, 3.2, 0.12, 4.6, S.canopy); T.add(P.roof, x, y + 2.47, z, yaw + Math.PI / 2, 4.6, 0.45, 3.2, S.canopy);
    for (const [du, dv] of [[-2.2, -1.5], [-2.2, 1.5], [2.2, -1.5], [2.2, 1.5]]) { const [px, pz] = F(u + du, v + dv); T.add(P.cyl8, px, y, pz, 0, 0.04, 2.4, 0.04, '#9a9c9c'); c.addCircle(px, pz, 0.08, 'pole'); } c.occAdd(x, z, 2.8); }
  { const [x, z] = F(...S.container), y = gy(x, z); T.add(P.box, x, y, z, yaw, 2.45, 2.6, 6, '#3d6b56'); T.add(P.box, x, y + 2.6, z, yaw, 2.5, 0.08, 6.05, '#2f5545'); c.addBox(x, z, 1.25, 3, yaw, 'wall'); c.occAdd(x, z, 3.4); }
  { const [x, z] = F(...S.car); T.car(x, z, yaw + Math.PI / 2, '#d9dcde'); }
  /* trees: a row along Gloriastrasse's pavement, along Rämistrasse's, by the block and round the field; every one off the pavements and the route */
  const tree = (u, v, s, placed) => { const [x, z] = F(u, v); if (!ok(x, z) || rd(x, z) < c.half + 1.2 || dWalk(x, z) < 1.8 || (!placed && !c.occFree(x, z, 1.2))) return; /* placed: by hand off the photos */
    if (SVZ && SVZ.inside(x, z)) { c.quiet(() => c.addTree(x, z, s, 'tree')); return; } c.addTree(x, z, s, 'tree'); c.occAdd(x, z, 1.5); }; // in a measured stretch the survey's trees stand (its random numbers still drawn)
  { const R = mulberry32(5153), [u, v0, v1, dv] = S.trees.road; for (let v = v0; v <= v1; v += dv) tree(u + (R() - 0.5) * 0.6, v + (R() - 0.5) * 1.2, 0.95 + R() * 0.35, true);
    for (const [u, v] of S.trees.walk) tree(u, v, 1.25 + R() * 0.25, true); for (const [u, v] of S.trees.more) tree(u, v, 1.0 + R() * 0.4, true); }
  /* the crossings OSM doesn't mark (ZH2SF.zebras): yellow bars on the asphalt */
  { const zc = col(ZH2C.zebra); for (const [p0, p1] of S.zebras) { if (SVZ && SVZ.inside((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue; /* the junction's: ZH2L */ const Ls = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / Ls, uz = (p1[1] - p0[1]) / Ls;
    for (let s = 0.25; s < Ls; s += 1.0) { const x = p0[0] + ux * s, z = p0[1] + uz * s; if (H.surfAt(x, z) !== 1) continue; strip('mark', [x - uz * 1.6, z + ux * 1.6], [x + uz * 1.6, z - ux * 1.6], 0.5, zc); } } }
}
function zh2LawnMat() { return new THREE.MeshLambertMaterial({ map: zh2LawnTex() }); }
// the terrain's open ground as the same mossy lawn (c_world, buildWorld, for a terrain model): the lawn texture over the
// ground's own shades (divided by their mean, so plain ground comes out as the lawn), by each corner's weight gw
function zh2GrassMat(gcol) {
  const g = gcol.reduce((a, c) => [a[0] + c.r / gcol.length, a[1] + c.g / gcol.length, a[2] + c.b / gcol.length], [0, 0, 0]);
  const m = new THREE.MeshLambertMaterial({ map: zh2LawnTex(), vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gMean = { value: new THREE.Vector3(g[0], g[1], g[2]) };
    sh.vertexShader = 'attribute float gw;\nvarying float vGw;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vGw = gw;');
    sh.fragmentShader = 'uniform vec3 gMean;\nvarying float vGw;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'vec4 texelColor = texture2D( map, vUv );\n  diffuseColor.rgb *= mix( vec3( 1.0 ), texelColor.rgb / gMean, vGw );');
  };
  m.customProgramCacheKey = () => 'zh2grass';
  return m;
}
function zh2LawnTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(5150);
  x.fillStyle = '#78903f'; x.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 26; k++) { x.fillStyle = R() < 0.55 ? 'rgba(178,164,96,0.22)' : 'rgba(70,96,40,0.22)'; const px = R() * 256, py = R() * 256, r = 14 + R() * 40; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, TAU); x.fill(); } }
  for (let k = 0; k < 4000; k++) { x.fillStyle = R() < 0.5 ? 'rgba(52,74,30,0.22)' : 'rgba(196,196,120,0.18)'; x.fillRect(R() * 256, R() * 256, 1 + R() * 2, 1 + R() * 2.5); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// planted beds (the photos, high summer): olive ground under ochre grasses and dark shrubs, no fallen leaves
function zh2PlantMat() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(8181);
  x.fillStyle = '#7f8146'; x.fillRect(0, 0, 256, 256);
  const cols = ['rgba(176,160,92,0.5)', 'rgba(70,88,44,0.45)', 'rgba(150,140,80,0.4)', 'rgba(96,104,56,0.5)', 'rgba(196,182,120,0.35)'];
  for (let k = 0; k < 2600; k++) { x.fillStyle = cols[k % cols.length]; const px = R() * 256, py = R() * 256, r = 1 + R() * 3.5; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.ellipse(px + ox, py + oy, r, r * (0.5 + R() * 0.5), R() * 3, 0, TAU); x.fill(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t });
}
// the terrace's slabs: brown concrete pavers, 40 cm, light joints
function zh2SlabMat() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(404), n = 10, s = 256 / n;
  x.fillStyle = '#c9b9ad'; x.fillRect(0, 0, 256, 256);
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) { const v = 0.9 + R() * 0.2; x.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(122 * v)},${Math.round(113 * v)})`; x.fillRect(k * s + 1, r * s + 1, s - 2, s - 2); }
  for (let k = 0; k < 2500; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + R() * 0.06})`; x.fillRect(R() * 256, R() * 256, 1 + R(), 1 + R()); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}
/* ---- The ETH main building (Semper, 1858-64; Gull's east front, rotunda and dome, 1915-25; docs/zurich-refs 07-09).
   Its walls and roofs are Stadt Zürich's 3D model, face for face (ZH2_BLD.eth, from tools/zh2_buildings.js): the slate
   mansards round every wing, the hipped corner pavilions, the flat tops at their own heights, the raised roof over the
   main hall, the courtyards' glass roofs, the drum, the dome and the lantern. OSM's ring matches the model's footprint to
   0.4 m, so its edges stay the colliders (zh2City). zh2Eth only dresses the faces, by what each one is (its slope, its
   height, where it stands), coloured from a Google Earth view of the roofs (2026-12-06; looked at, never traced):
   sandstone over a rusticated base, dark slate slopes, light grey flat tops, a lighter hall roof, the courtyards' walls in
   white plaster down to their glass, a near-black dome under a copper lantern. Dormers on the slopes, the cornice along
   the eaves, the copper flashing round the courtyards' glass and the rotunda's giant columns are scenery, set on the
   model's faces. ---- */
const ZH2E = {
  name: /ETH Hauptgebäude/,
  gf: 5.5, fh: 5.2, bay: 4.6, sink: 0.6, // the rusticated base's top over the ground under a wall, a floor's height and a window bay's width (m); the base goes sink m into the ground
  court: { y: 60.49, tol: 0.4, min: 150 }, // the courtyards' glass roofs in the model: their height (m over the lake's level, the map's y) and least area (m²)
  flash: { w: 0.45, h: 0.18 }, // the copper flashing round their edges (m)
  dome: { r: 15.5, low: 25 }, // faces within r m of the lantern's axis and more than low m over the base are the drum, the dome and the lantern
  lantern: 4.2, cap: 2.6, // within this many m of the axis: the lantern; its top cap m: copper
  rot: { reach: 21, out: 1.0, n: 13, arc: Math.PI - 0.24, cr: 0.75, under: 1.4 }, // the rotunda: facade within reach m of the axis; its columns out m beyond its wall, n over arc, radius cr, up to under m below its top
  box: 30, // flat faces smaller than this (m²) standing over the roofs: plant rooms and stair heads, darker
  dormer: { gap: 8.5, min: 0.3, max: 0.92, len: 6, inset: 2.2 }, // a dormer every gap m along a slope's eaves (slopes of ny min-max, eaves at least len m), inset m up the slope
  ledge: { min: 3, out: 0.55, h: 0.7 }, // the cornice: along every facade's top edge longer than min m, out m proud, h m deep
  col: { wall: '#e6d9bf', gf: '#d9cab0', slate: '#555456', flat: '#a6a39d', hall: '#c8c7c1', box: '#6e6f70', ledge: '#dcd0b6', court: '#f2efe8', glass: '#b9c9c6', dome: '#424245', drum: '#ddd0b5', copper: '#76a08e', dormer: '#d9d6cf', step: '#8f8c87' },
};
function zh2Eth(c, M, T, outer) {
  if (!ZH2_BLD.eth) return false;
  const Z = ZH2E, B = zh2BldRead(zh2B64(ZH2_BLD.eth), 0), gy = c.gy, CM = CITY.M, cl = {};
  for (const k in Z.col) cl[k] = col(Z.col[k]);
  const base = B.y0, yaw = zhOBB(outer).yaw, s = Math.sin(yaw), co = Math.cos(yaw);
  // the foot: points on the model's base go down into the ground (the base is the lowest ground round the building)
  for (const q of B.P) if (q[1] < base + 0.05) { const h = gy(q[0], q[2]); q[1] = (h === h ? Math.min(base, h) : base) - Z.sink; }
  // the lantern's axis: the model's highest point
  let ax = 0, az = 0, top = -1e9; for (const q of B.P) if (q[1] > top) { top = q[1]; ax = q[0]; az = q[2]; }
  const fp = B.fp.map(q => [q[0], q[2]]);
  let nt = 0;
  const emit = (Pl, uv, cell, tint) => { if (Pl.length >= 3) { M.poly(Pl, Pl.map(uv), cell, tint); nt += Pl.length - 2; } };
  const clipY = (Pl, g, sg) => { const out = []; for (let i = 0; i < Pl.length; i++) { const a = Pl[i], b = Pl[(i + 1) % Pl.length], ia = sg < 0 ? a[1] <= g : a[1] >= g, ib = sg < 0 ? b[1] <= g : b[1] >= g; if (ia) out.push(a); if (ia !== ib) { const t = (g - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, g, a[2] + (b[2] - a[2]) * t]); } } return out; };
  const flatUV = (q) => [(q[0] * co - q[2] * s) / CM, (q[0] * s + q[2] * co) / CM]; // flat roofs: the pattern along the building
  const slopeUV = (N) => { const hl = Math.hypot(N.x, N.z) || 1, sx = N.x / hl, sz = N.z / hl; return (q) => [(q[0] * -sz + q[2] * sx) / CM, -(q[0] * sx + q[2] * sz) / (Math.max(N.y, 0.2) * CM)]; };
  const wallUV = (N, y0, fh, bay) => { const hl = Math.hypot(N.x, N.z) || 1, tx = -N.z / hl, tz = N.x / hl; return (q) => [(q[0] * tx + q[2] * tz) / (2 * bay), (q[1] - y0) / (2 * fh)]; };
  const ledges = [], slopes = [], rot = { r: 0, top: -1e9 };
  for (const rings of B.F) {
    const F = zh2Tris(rings); if (!F) continue;
    const { N, A, tris } = F, o = rings[0];
    let y0 = 1e9, y1 = -1e9, mx = 0, mz = 0; for (const q of o) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); mx += q[0] / o.length; mz += q[2] / o.length; }
    const rAx = Math.hypot(mx - ax, mz - az), dome = rAx < Z.dome.r && y0 > base + Z.dome.low, lantern = dome && rAx < Z.lantern;
    const cap = lantern && y0 > top - Z.cap; // the lantern's copper cap
    if (N.y < -0.2) { for (const t of tris) emit(t, wallUV(N, 0, CM / 2, CM / 2), 'blank', cl.ledge); continue; } // an overhang's underside
    if (N.y < 0.2) { // a wall
      if (dome) { for (const t of tris) emit(t, wallUV(N, y0, lantern ? 1.2 : 4.5, lantern ? 0.8 : 2.7), 'sand', lantern ? cl.ledge : cl.drum); continue; } // the drum's arched windows, the lantern's columns
      if (y0 < base) { // a facade from the ground: the rusticated base up to Z.gf over the ground under it, sandstone floors over it
        let g = 1e9; for (const q of o) if (q[1] < base) { const h = gy(q[0], q[2]); if (h === h) g = Math.min(g, h); }
        const yP = (g < 1e9 ? g : base) + Z.gf;
        for (const t of tris) { emit(clipY(t, yP, -1), wallUV(N, yP - Z.gf, CM * Z.gf / 8, Z.bay), 'plinth', cl.gf); emit(clipY(t, yP, 1), wallUV(N, yP, Z.fh, Z.bay), 'sand', cl.wall); }
        if (rAx < Z.rot.reach) for (const q of o) { const d = Math.hypot(q[0] - ax, q[2] - az); if (d < Z.rot.reach) { rot.r = Math.max(rot.r, d); rot.top = Math.max(rot.top, q[1]); } } // the rotunda
        for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if (Math.abs(a[1] - b[1]) < 0.05 && a[1] > yP + Z.fh && a[1] > y1 - 0.05 && Math.hypot(b[0] - a[0], b[2] - a[2]) > Z.ledge.min) ledges.push([a, b, N]); }
        continue;
      }
      if (Math.abs(y0 - Z.court.y) < Z.court.tol) { for (const t of tris) emit(t, wallUV(N, y0, 3.9, 3.0), 'old_b', cl.court); continue; } // a courtyard's wall, rows of windows down to its glass roof
      for (const t of tris) emit(t, wallUV(N, y0, CM / 2, CM / 2), 'flat', cl.step); continue; // a step between two roofs
    }
    if (N.y > 0.96) { // a flat roof
      const glass = Math.abs(y0 - Z.court.y) < Z.court.tol && A > Z.court.min;
      const tint = cap ? cl.copper : glass ? cl.glass : dome ? cl.ledge : A < Z.box ? cl.box : y0 > base + 34 ? cl.hall : cl.flat;
      for (const t of tris) emit(t, flatUV, cap ? 'copper' : glass ? 'glassroof' : 'flat', tint);
      if (glass) for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[2] - a[2]); // its copper flashing
        if (L > 0.3) T.add(P.box, (a[0] + b[0]) / 2, y0, (a[2] + b[2]) / 2, Math.atan2(b[0] - a[0], b[2] - a[2]), Z.flash.w, Z.flash.h, L + Z.flash.w, Z.col.copper); }
      continue;
    }
    // a slope: the dome, the lantern's cap, or slate
    const uv = slopeUV(N);
    for (const t of tris) emit(t, uv, cap ? 'copper' : 'slate', cap ? cl.copper : dome ? cl.dome : cl.slate);
    if (!dome && N.y > Z.dormer.min && N.y < Z.dormer.max) slopes.push([o, N, y0]);
  }
  /* the cornice: a ledge along the top of every facade, under the slopes */
  for (const [a, b, N] of ledges) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), hl = Math.hypot(N.x, N.z) || 1, ox = N.x / hl * Z.ledge.out / 2, oz = N.z / hl * Z.ledge.out / 2;
    T.add(P.box, (a[0] + b[0]) / 2 + ox, a[1] - Z.ledge.h, (a[2] + b[2]) / 2 + oz, Math.atan2(b[0] - a[0], b[2] - a[2]), Z.ledge.out + 0.2, Z.ledge.h, L + Z.ledge.out, Z.col.ledge); }
  /* the rotunda: its giant columns round the front that faces away from the building (the forecourt) */
  if (rot.r > 0) { let cx = 0, cz = 0; for (const q of fp) { cx += q[0] / fp.length; cz += q[1] / fp.length; }
    const th = Math.atan2(az - cz, ax - cx), RT = Z.rot, rr = rot.r + RT.out;
    for (let j = 0; j < RT.n; j++) { const a = th - RT.arc / 2 + RT.arc * j / (RT.n - 1), x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr, g = gy(x, z); if (g !== g) continue;
      const y0 = g + Z.gf, y1 = rot.top - RT.under; if (y1 - y0 < 4) continue;
      T.add(P.cyl8, x, y0, z, 0, RT.cr, y1 - y0, RT.cr, '#e9dfc8'); T.add(P.box, x, y1, z, a, 1.8, 0.5, 1.8, '#efe6d2'); } }
  /* dormers: along each slope's eaves (its lowest edge), set into the slope, a window in their face */
  let nd = 0;
  for (const [o, N, y0] of slopes) {
    const hl = Math.hypot(N.x, N.z), ox = N.x / hl, oz = N.z / hl, rise = hl / N.y, yawD = Math.atan2(-ox, -oz);
    for (let i = 0; i < o.length; i++) {
      const a = o[i], b = o[(i + 1) % o.length]; if (Math.abs(a[1] - y0) > 0.1 || Math.abs(b[1] - y0) > 0.1) continue;
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]), m = Math.floor((L - 3) / Z.dormer.gap); if (L < Z.dormer.len || m < 1) continue;
      for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, x = a[0] + (b[0] - a[0]) * t - ox * Z.dormer.inset, z = a[2] + (b[2] - a[2]) * t - oz * Z.dormer.inset, y = y0 + rise * (Z.dormer.inset - 1.1) - 0.25;
        if (!zhIn(x, z, fp)) continue;
        T.add(P.box, x, y, z, yawD, 1.3, 1.4, 2.2, Z.col.dormer); T.add(P.box, x + ox * 1.12, y + 0.3, z + oz * 1.12, yawD, 0.75, 0.85, 0.06, '#3c454d'); nd++; }
    }
  }
  ZH2.eth = { base, top, axis: [ax, az], tris: nt, dormers: nd, ledges: ledges.length };
  return true;
}
/* ---- The measured stretches (tools/zh2_survey.py, ZH2_SV in src/c9_zurich2_sv.js; docs/zurich-city-map.md): from the city's
   official survey, its tree inventory and swisstopo's orthophoto and surface model, nothing from Google Earth. Inside them
   (ZH2_SV.zone) OpenStreetMap's ground, kerbs, tram rails, crossings, trees and walls give way: its layers are cut out exactly
   (zh2SvZone, in zh2City's tri), and its trees and walls there are built quietly (c.quiet: drawn nowhere, no colliders; their
   random numbers and ground stay as they were, so nothing outside moves). zh2Survey lays the survey's surfaces (carriageway,
   pavements and islands raised as the photos show them, paths, yards, car parks, lawns, verges), granite kerbs along every
   edge of the carriageway (lowered at a crossing, a path, a yard), the tram rails, the paint the orthophoto shows (white,
   yellow, red, as it lies), stairs step by step, walls to the surface model's height, the bushes and hedges it shows, and
   every tree of the inventory at its height, its crown's width and its kind's shape and autumn colour ---- */
const ZH2V = {
  layer: { road: ['asphalt', 1], walk: ['side', 2], isle: ['side', 2], path: ['walk', 2], yard: ['paving', 2], park: ['asphalt', 1], bld: ['paving', 2], pool: ['conc', 2], lawn: ['lawn', 0], green: ['lawn', 0] },
  rail: '#6c6f73', red: '#b5473b', stairs: '#c9c5bb', riser: '#8d8a84', wall: '#b9b2a4',
  // trees: autumn by genus (ZH2_SV.genus; the inventory's species), conifers evergreen; a crown the register doesn't give: 0.55 x its height
  autumn: { other: ['#b0913e', '#c08a3a', '#8f8a40', '#a6743a'], Acer: ['#c4552b', '#d9772f', '#b8452a', '#d38a2e'], Tilia: ['#d9b23a', '#c9a536', '#b8a03a'],
    Platanus: ['#b99a4a', '#a88b44', '#9c8a4a'], Quercus: ['#8d7a3a', '#9a6f35', '#7f7a3c'], Fagus: ['#b8642e', '#a65a2a', '#c27434'], Betula: ['#e0c14a', '#d4b443'],
    Aesculus: ['#b5702f', '#9d6a35', '#a87d3a'], Fraxinus: ['#a8a845', '#9aa04a'], Prunus: ['#b23a2e', '#c4552b', '#a8402f'], Carpinus: ['#c9a03a', '#b8923a'],
    Ginkgo: ['#e8c53a', '#f0cf45'], Liquidambar: ['#a62a35', '#8d2440', '#b8452a'], Robinia: ['#c9b443', '#b5a83f'], Sophora: ['#b8b048'], Styphnolobium: ['#b8b048'],
    Ulmus: ['#b39a3a'], Gleditsia: ['#d6bc3a'], Celtis: ['#b8a648'], Larix: ['#d19a3a'], Metasequoia: ['#c0703a'], Parrotia: ['#c44a2e', '#d77a2e'], Cercidiphyllum: ['#d49a3a'],
    Sorbus: ['#c4552b'], Malus: ['#b8823a'], Pyrus: ['#a8402f'], Magnolia: ['#a89a4a'], Alnus: ['#7f8a3c'], Corylus: ['#b8a03a'], Zelkova: ['#b8642e'], Populus: ['#d4b443'], Salix: ['#a8b048'] },
  conifer: { evergreen: '#34503a', Pinus: '#3f5a37', Picea: '#2f4a30', Abies: '#33502f', Taxus: '#2c4528', Thuja: '#3a5532', Cedrus: '#4d6449', Sequoiadendron: '#3a5232', Chamaecyparis: '#3d5735', Ilex: '#2f4a2c' },
  unknown: ['Acer', // a species the inventory doesn't know: one of these, per tree
    'Tilia', 'Fagus', 'Quercus', 'Carpinus', 'Aesculus', 'Fraxinus', 'Platanus', 'other'],
  trunk: '#5a4636', crownK: 0.55, hedge: ['#3f5a32', '#46613a', '#4b6a3a'], bush: ['#4f6436', '#5c6e3a', '#6b7340', '#46592f', '#7a6a38', '#8a6a3a'],
};
// the stretches' triangles, their box, and the part of a polygon outside them (convex pieces)
function zh2SvZone() {
  if (typeof ZH2_SV === 'undefined') return null;
  const tris = ZH2_SV.zone.map(a => { const p = [[a[0] / 10, a[1] / 10], [a[2] / 10, a[3] / 10], [a[4] / 10, a[5] / 10]]; if ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0) p.reverse();
    return { p, b: [Math.min(p[0][0], p[1][0], p[2][0]), Math.min(p[0][1], p[1][1], p[2][1]), Math.max(p[0][0], p[1][0], p[2][0]), Math.max(p[0][1], p[1][1], p[2][1])] }; });
  const B = [Math.min(...tris.map(t => t.b[0])), Math.min(...tris.map(t => t.b[1])), Math.max(...tris.map(t => t.b[2])), Math.max(...tris.map(t => t.b[3]))];
  const clip = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  const side = (t, k) => { const a = t.p[k], b = t.p[(k + 1) % 3]; return (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); }; // > 0: inside (ccw in x, z)
  const bb = (P) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const q of P) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; } return [x0, z0, x1, z1]; };
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  return {
    box: B,
    inside: (x, z) => x > B[0] && x < B[2] && z > B[1] && z < B[3] && tris.some(t => x >= t.b[0] && x <= t.b[2] && z >= t.b[1] && z <= t.b[3] && [0, 1, 2].every(k => side(t, k)([x, z]) >= 0)),
    near: (P) => over(bb(P), B),
    outside: (P) => { let pieces = [P];
      for (const t of tris) { const next = [];
        for (const q of pieces) { if (!over(bb(q), t.b)) { next.push(q); continue; } let rem = q;
          for (let k = 0; k < 3 && rem.length > 2; k++) { const f = side(t, k), o = clip(rem, p => -f(p)); if (o.length > 2) next.push(o); rem = clip(rem, f); } }
        pieces = next; if (!pieces.length) break; }
      return pieces; },
  };
}
// a measured tree: trunk and crown at the surface model's height, the crown as wide as the register (or the surface model) gives it;
// broad (lumps), columnar (a tall narrow stack) or a conifer (cones), in its genus's autumn colour
function zh2SvTree(c, T, R, x, z, h, cw, gname, shape) {
  const y = c.gy(x, z), rg = (a, b) => a + (b - a) * R(), V = ZH2V, con = V.conifer[gname], cols = V.autumn[gname] || V.autumn[V.unknown[Math.floor(R() * V.unknown.length) % V.unknown.length]], pk = () => cols[Math.floor(R() * cols.length) % cols.length];
  h = clamp(h || 9, 3, 38); let r = clamp((cw || h * V.crownK) / 2, 1.0, 11);
  const tr = clamp(h * 0.018, 0.12, 0.55);
  if (con && gname !== 'Larix') { // a conifer: three cones (a yew or thuja: lower and rounder)
    const low = gname === 'Taxus' || gname === 'Thuja' || gname === 'Ilex', base = low ? 0.25 : 0.12;
    T.add(P.cyl5, x, y - 0.2, z, 0, tr, h * 0.3, tr, V.trunk);
    for (let k = 0; k < 3; k++) { const f = k / 3, w = r * (low ? 1.0 - f * 0.35 : 1.05 - f * 0.4), ch = h * (low ? 0.6 : 0.5);
      T.add(P.cone6, x, y + h * (base + f * (low ? 0.18 : 0.25)), z, R() * TAU, w, ch * (1 - f * 0.25), w, con, 0.06); }
    c.addCircle(x, z, tr + 0.1, 'tree'); c.occAdd(x, z, r * 0.8); return;
  }
  if (shape === 2) { r = Math.min(r, h * 0.18); } // columnar
  const bole = h * (shape === 2 ? 0.18 : 0.38), cy = bole + (h - bole) / 2, ry = (h - bole) / 2;
  T.add(P.cyl5, x, y - 0.2, z, 0, tr, bole + ry * 0.5, tr, V.trunk);
  const n = r > 5 ? 9 : r > 3 ? 7 : 5;
  T.add(P.ico, x, y + cy, z, R() * TAU, r * 0.78, ry * 0.85, r * 0.78, pk(), 0.06);
  for (let k = 0; k < n; k++) { const a = k / n * TAU + rg(-0.3, 0.3), d = r * rg(0.38, 0.55), lh = cy + ry * rg(-0.25, 0.45), lr = r * rg(0.42, 0.58);
    T.add(P.ico, x + Math.cos(a) * d, y + lh, z + Math.sin(a) * d, R() * TAU, lr, Math.min(lr, ry * 0.7), lr, pk(), 0.08); }
  c.addCircle(x, z, tr + 0.12, 'tree'); c.occAdd(x, z, Math.min(r, 3));
}
// the measured stretches' road markings, drawn clean (the traced paint in ZH2_SV is only the guide to what goes where): lines at
// a fixed offset from a reference line through the tracks' middle, dashes in an even rhythm starting and ending on a full
// dash, zebras whole and square to their walking line (bars only where the whole bar lies on the carriageway), teeth, lettering,
// an arrow and the red bike lane. refs: R Rämistrasse from the Tannenstrasse corner south to Gloriastrasse (off > 0: west),
// T Tannenstrasse from Universitätstrasse east to the corner (off > 0: south); s in metres along them (beyond an end, straight on)
const ZH2L = {
  refs: { R: [[319.95, -449.6], [330.3, -417.6], [343.41, -373.78], [349.41, -355.17], [366.7, -302.19], [370.33, -290.75], [377.1, -268.59], [382.65, -251], [392.19, -221.28],
      [395.15, -212], [416.8, -144.4], [419.2, -136.9], [423.3, -124], [427.0, -112], [429.65, -103]], // on past the Gloriastrasse junction and the UZH (2026-12-06)
    // S Seilergraben from the Rechberg north to the Mühlegasse junction, the middle between its tram tracks' axes (off > 0: east,
    // the Hirschengraben side); M Mühlegasse from the junction west to Zähringerstrasse, the middle between its kerbs (off > 0: north)
    S: ZH2SG.ref,
    M: [[120.15, -180.43], [27.71, -130.62]],
    // Central's north side (stretch D): N Neumühlequai from the square north along its middle line's dashes (off > 0: east,
    // the Hotel Central Plaza's side), F Stampfenbachstrasse from its mouth north (off > 0: east), W Weinbergstrasse from its
    // mouth north between its tracks (off > 0: east, the wall's side), C the square's road in front of the hotel, from the
    // platforms' east end west (off > 0: north)
    N: [[-71.2, -436], [-71.2, -449], [-71.6, -452.5], [-72.4, -456], [-73.5, -459.8], [-74.5, -462.7], [-94.6, -516.2]],
    F: [[-27.0, -452.0], [-30.5, -462], [-34.4, -476], [-38.6, -492], [-41.3, -504], [-43.6, -517]],
    W: [[-3.3, -446.0], [-3.25, -470], [-3.2, -520]],
    C: [[-20.0, -440.6], [-37.9, -437.6], [-43.7, -436.0], [-49.8, -435.2], [-55.7, -435.3], [-66, -435.3]],
    T: [[153.75, -476.03], [158.78, -465.12], [162.25, -458.08], [164.57, -453.71], [165.65, -451.95], [166.97, -450.28], [168.15, -448.95], [169.81, -447.46], [171.35, -446.35], [172.97, -445.44], [174.85, -444.6], [176.85, -443.95], [178.76, -443.56], [180.55, -443.4], [182.3, -443.4], [183.9, -443.5], [185.1, -443.65], [188.8, -444.46], [191.35, -445.1], [200.67, -447.87], [225.4, -455.88], [231.28, -457.76], [235.11, -458.91], [242.83, -461.09], [257.8, -464.95], [262.11, -466.14], [277.7, -470.93]] },
  dash: { bike: [3, 6], lane: [3, 6], sg: [3.16, 6.08], tram: [1.5, 3], nq: [3.6, 6.05], wb: [3.2, 6], cz: [3.3, 6] }, smooth: 4, // dashes [dash, period]; offsets eased over ±smooth m
  // [ref, s0, s1, off (m, or [[s, off], ...]), w(hite) | y(ellow), dash]
  lines: [
    ['R', -33, -6, -7.5, 'y', 'bike'], ['R', 1, 52.5, [[1, -7.55], [14, -7.35], [30, -6.1], [52, -6.0]], 'y', 'bike'], ['R', 59.5, 132.5, [[60, -5.85], [125, -5.95], [132, -6.1]], 'y', 'bike'], // east bike lane
    ['R', 141, 164.5, [[141, -6.6], [150, -7.5], [164, -7.9]], 'y', 'bike'], ['R', 172, 187, [[172, -8.0], [180, -7.6], [187, -7.1]], 'y', 'bike'],
    ['R', 1, 52.5, [[1, 9.6], [25, 9.4], [52, 9.05]], 'y', 'bike'], ['R', 59.5, 132.5, [[60, 8.7], [75, 8.3], [132, 8.2]], 'y', 'bike'], // west bike lane
    ['R', 0.5, 53, [[0.5, -4.7], [10, -4.0], [20, -3.45], [30, -3.1], [42, -2.95], [53, -2.9]], 'w'], ['R', 59, 132.5, [[59, 5.45], [93, 4.6], [132, 4.6]], 'w'], // beside the tracks
    ['R', 145, 160, -2.9, 'w'], ['R', 172, 240, [[172, -4.6], [180, -4.2], [195, -3.0], [205, -2.9], [240, -2.85]], 'w', 'lane'], ['R', 174, 240, 2.9, 'w', 'lane'],
    // the Gloriastrasse junction and Rämistrasse past the UZH: the west line runs on through the junction (nothing turns across
    // it), the east one stops where Gloriastrasse's tracks come in and starts again beside them after the zebra
    ['R', 246, 276, 2.9, 'w', 'lane'], ['R', 288, 360, 2.9, 'w', 'lane'], ['R', 288, 360, [[288, -6.3], [300, -6.2], [312, -4.6], [322, -3.0], [330, -2.9]], 'w', 'lane'],
    ['T', 2, 44, 0, 'w', 'lane'], ['T', 47, 81.5, 0, 'w'], // the middle
    ['T', 2, 26, 3.4, 'y', 'bike'], ['T', 52, 81.5, [[52, 3.3], [81, 3.2]], 'y', 'bike'], ['T', 88.5, 118, [[88.5, 3.2], [100, 3.2], [112, 2.85], [118, 2.6]], 'y', 'bike'], // south bike lane
    ['T', 103, 142, [[103, -8.7], [115, -9.5], [128, -10.2], [142, -10.45]], 'y', 'bike'], // the north carriageway's bike lane
    // Seilergraben (2026-12-12, the orthophoto's paint and Google Earth views): white between the tracks, yellow either side of
    // them (the west one broken north of the crossing), the northbound lanes' dashes, the left-turn lane's line before the junction
    ['S', 2.8, 116.8, 0, 'w'], ['S', 121.5, 195, 0, 'w'], ['S', 3, 116.5, -2.95, 'y'], ['S', 121.5, 195, -2.95, 'y', 'tram'],
    ['S', 3, 116.5, 2.96, 'y'], ['S', 121.3, 184.2, 2.96, 'y'], ['S', 2.8, 109.8, 6.05, 'w', 'sg'], ['S', 121.5, 167.2, 6.05, 'w', 'sg'],
    ['S', 172, 185, [[172, 4.8], [185, 5.1]], 'w'], ['S', 215.5, 239, [[215.5, 1.2], [239, 1.5]], 'w'], ['S', 215.5, 232, 3.8, 'y'], // and north of the junction
    ['S', 13, 31, 18.0, 'w'], ['S', 43, 98.6, 18.0, 'w'], // Hirschengraben: the back of its parking bays
    // Mühlegasse: the middle (solid by the junction), the lane line to the corner, the right-turn lane's line, the bike lane
    ['M', 12, 48, 1.81, 'w'], ['M', 48, 64.6, 1.81, 'w', 'lane'], ['M', 64.6, 80.7, 1.81, 'w'], ['M', 28, 70.5, -0.84, 'w', 'lane'], ['M', 86.5, 104, -0.84, 'w', 'lane'],
    ['M', 14, 30.5, -3.58, 'y', 'bike'], ['M', 91, 104, -3.58, 'y', 'bike'],
    // Central's north side (2026-12-13, the orthophoto's paint and two Google Earth views): Neumühlequai's middle, the bus
    // lane's yellow line (its stop's zigzag in zig), the parking lane's edge and the no-stopping stretch's before it (its crosses
    // in cross); Stampfenbachstrasse's no-parking lines along both kerbs and its middle; Weinbergstrasse's lane line, the line
    // between its tracks, the bike lane's yellow line (solid along the red); the square's yellow dashes in front of the hotel
    ['N', 7.5, 78.5, 0, 'w', 'nq'], ['N', 23.5, 88, -3.2, 'y'], ['N', 16.8, 28.4, 3.0, 'y'], ['N', 28.4, 69, 3.0, 'w'],
    ['F', 7, 48.5, [[7, -3.0], [29, -3.3], [48.5, -4.4]], 'y'], ['F', 27, 39, 2.2, 'y'], ['F', 7, 46, 0.3, 'w', 'lane'],
    ['W', 9.5, 73, -1.55, 'w', 'wb'], ['W', 9, 74, 1.2, 'w'], ['W', 9.5, 19.5, 4.9, 'y'], ['W', 19.5, 74, 4.9, 'y', 'bike'],
    ['C', 16.5, 39.5, 0, 'y', 'cz'],
  ],
  // red by its outline, [x, z]: Weinbergstrasse's bike lane before its zebra and where it bends round onto the square after it
  // (beyond the stretch, on the wall's street)
  redP: [[[1.6, -465.0], [3.8, -465.0], [3.8, -454.4], [1.6, -454.4]], [[1.6, -450.0], [3.6, -450.0], [5.2, -445.8], [3.4, -445.6]]],
  // zebras: a -> b the walking line ([s, off] on ref, or [x, z]), w the bars' length, gap: [t0, t1] m along it left bare (a
  // tram's lane between two islands), lean: the bars turned that many degrees off square to it (laid along a street that meets
  // the crossing on the slant), all: every bar, on the carriageway or not (one that runs on beyond the stretches)
  zebras: [
    { ref: 'R', a: [55.75, -9], b: [55.75, 11], w: 5.2, gap: [11.3, 16.5] }, // none on the tram island's tip { ref: 'R', a: [136.8, -9], b: [136.8, 10.5], w: 6 },
    { ref: 'R', a: [168.25, -10.5], b: [168.25, -4.3], w: 5.3 }, { ref: 'R', a: [168.25, 4.5], b: [168.25, 10.5], w: 5.3 },
    { ref: 'R', a: [4.2, -12.7], b: [20, -11.9], w: 5 }, // across the USZ's road at the corner
    { ref: 'T', a: [85.2, -6.2], b: [85.2, 5.5], w: 5 }, { ref: 'T', a: [99.4, -4.8], b: [100.7, -10.8], w: 4.4 },
    { a: [313.0, -504.2], b: [290.8, -497.3], w: 5.2, gap: [5.6, 17.4] }, // Universitätstrasse, north of the corner
    { a: [329.1, -454.4], b: [307.0, -446.9], w: 5.2, gap: [5.6, 16.6] }, // Rämistrasse's north end
    { a: [289.3, -488.3], b: [292.2, -481.3], w: 4.2 },
    { ref: 'R', a: [282, 9], b: [282, -13], w: 5 }, // across Rämistrasse south of the junction, by the islands (bars only on the carriageway)
    { a: [417.9, -194.6], b: [416.4, -185.6], w: 4.6 }, // across Gloriastrasse's mouth
    { ref: 'S', a: [1.8, -6.15], b: [1.8, 8.9], w: 4.2, all: true }, { ref: 'S', a: [118.2, -6.4], b: [118.2, 9.2], w: 5.2 }, { ref: 'S', a: [209.9, -6.6], b: [209.9, 9.2], w: 5.2 }, // Seilergraben's three
    { ref: 'M', a: [7.5, -5.4], b: [7.5, 5.4], w: 4.3 }, { ref: 'M', a: [84, -5.4], b: [84, 5.4], w: 4.8 }, // and Mühlegasse's two (the island's left bare)
    // Central's north side: across Neumühlequai's mouth (its bars along the street as it bends in), across the side street
    // north of the hotel, to the platforms' west end, to their east end, across Stampfenbachstrasse's mouth on the slant and
    // across Weinbergstrasse, on into the wall's street
    { a: [-76.8, -441.55], b: [-66.6, -440.8], w: 4.5, lean: 16.5, all: true }, { a: [-79.1, -510.1], b: [-82.0, -518.3], w: 4.6 },
    { a: [-63.5, -436.3], b: [-63.5, -433.3], w: 5.4, all: true }, { a: [-28.95, -442.9], b: [-27.1, -438.4], w: 5 },
    { a: [-22.0, -451.3], b: [-28.2, -446.6], w: 4.5, lean: -7 }, { a: [-9.3, -452.3], b: [3.7, -452.1], w: 4, all: true },
  ],
  // give-way teeth: [ref, from [s, off], to [s, off], point (+1: towards off > 0)], or [null, from [x, z], to [x, z], point [dx, dz]]
  teeth: [['R', [2, -8.9], [21.5, -8.1], -1], ['M', [91.9, 5.6], [98.9, 5.95], 1], // the second: Zähringerstrasse's north arm gives way
    [null, [-82.0, -437.6], [-69.0, -437.6], [0, -1]], [null, [-13.2, -448.6], [-5.0, -448.6], [0, -1]]], // Neumühlequai and Weinbergstrasse into Central
  // lettering: [ref, s, off, reading along +s (1) or -s (-1), text]; arrows: [ref, s, off, dir]
  // (a sixth 'y': yellow, a seventh the letters' width, 0.85 m); arrows: [ref, s, off, dir, kind: straight (none), 'L' left, 'R' right]
  text: [['R', 5.5, 7.4, 1, '30'], ['R', 107, 6.7, 1, '30'], ['R', 116, -4.8, -1, '30'], ['R', 300, 4.2, -1, '30'], ['R', 345, -4.2, 1, '30'],
    ['S', 5.4, 1.4, 1, 'BUS', 'y'], ['S', 124.0, 1.2, 1, 'BUS', 'y'], ['S', 191.9, -1.5, -1, 'BUS', 'y'], ['S', 83.7, 19.6, 1, '30'], ['M', 31.5, 0.5, -1, '30'],
    ['N', 61, -4.8, -1, 'BUS', 'y', 0.7], ['N', 54.5, -4.8, -1, 'TAXI', 'y', 0.6]], // Neumühlequai's bus lane
  arrows: [['R', 224, 4.2, 1], ['S', 19, 4.5, 1, 'L'], ['S', 19, 7.55, 1], ['S', 73.6, 4.5, 1, 'L'], ['S', 73.6, 7.55, 1], ['S', 131.5, 4.5, 1, 'L'], ['S', 131.5, 7.55, 1], ['S', 179, 3.95, 1, 'L'],
    ['M', 23.7, 3.4, 1], ['M', 22.8, 0.4, -1], ['M', 22.7, -2.4, -1], ['M', 64.5, 0.5, 1], ['M', 64.5, 3.35, 1, 'R'], ['M', 64.3, -2.4, -1],
    ['N', 20.5, -3.3, -1], ['W', 21.8, -3.1, -1]], // into Central from Neumühlequai and Weinbergstrasse
  // bars across a reference line (stop lines): [ref, s, off0, off1, w(hite) | y(ellow), width, dash]
  bars: [['S', 6.5, -6.0, -3.05, 'w', 0.5], ['S', 112.6, 3.05, 8.95, 'w', 0.5], ['S', 185.3, 4.95, 8.95, 'w', 0.5], ['S', 184.5, 0.2, 2.85, 'y', 0.6, [0.6, 1.0]],
    ...[28.4, 34.2, 40, 45.8, 51.6, 57.4, 63.2, 69].map(s => ['N', s, 3.0, 5.0, 'w', 0.12])], // the ends of Neumühlequai's parking bays
  // a bus stop's yellow zigzag: [ref, s0, s1, off of its line, off of its tips, one zig and back in m]
  zig: [['N', 24, 48, -3.2, -5.6, 4.8]],
  // no-stopping crosses, side by side: [ref, s0, s1, off0, off1, how many]
  cross: [['N', 16.8, 28.4, 3.15, 5.0, 3], ['F', 46.5, 65, -5.1, -3.15, 6], ['F', 53.2, 64, 0, 1.9, 4]],
  // the red lane across Leonhardstrasse's mouth: its middle, its width, the dashes along its edges
  cross1: { pts: [[161.9, -447.9], [163.6, -445.2], [166.0, -442.6], [168.5, -440.9], [171.2, -439.5], [174.3, -438.4], [177.7, -437.95]], w: 1.35, dash: [1.3, 2.5] },
  // bike symbols: [x, z, dx, dz (the way it rides), w(hite) | y(ellow), its size (1: 0.95 m wide)]
  bikes: [[2.7, -459.5, 0, -1, 'y', 1.4], [164.75, -443.95, 0.70, 0.71, 'w', 1.05], [174.4, -438.42, 0.985, 0.17, 'w', 1.05], [159.2, -454.4, 0.45, 0.893, 'w', 1.15]],
  // where OpenStreetMap's flat kerb lines give way to this paint beyond the stretches: [x0, z0, x1, z1]
  clear: [[1.0, -466, 6.0, -444]],
  // angled parking bays' lines: [ref, s where the first crosses off oc, every ds m, n, oc, from off0 to off1, m along per metre across, left out [s0, s1]]
  bays: [['S', 15.17, 3.43, 25, 15, 14.45, 18.0, -0.84, [[31, 43]]]],
};
// a point s m along a reference line, off m to its right, and its direction there (straight on beyond either end)
function zh2Ref(p, s, off = 0) {
  if (!p.cum) { p.cum = [0]; for (let i = 1; i < p.length; i++) p.cum.push(p.cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
  const at = (u) => { const n = p.length; let i = 0; while (i < n - 2 && p.cum[i + 1] < u) i++; const L = p.cum[i + 1] - p.cum[i], t = (u - p.cum[i]) / L; return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]; };
  const q = at(s), a = at(s - 2.5), b = at(s + 2.5), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
  return { x: q[0] - uz * off, z: q[1] + ux * off, ux, uz };
}
// where a point lies by a reference line: s along it, off to its right
function zh2RefProj(p, x, z) { zh2Ref(p, 0); const d = (u) => { const q = zh2Ref(p, u); return Math.hypot(q.x - x, q.z - z); }; let best = -40;
  for (let u = -40; u <= p.cum[p.length - 1] + 40; u += 2) if (d(u) < d(best)) best = u;
  let lo = best - 2, hi = best + 2; for (let i = 0; i < 40; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (d(m1) < d(m2)) hi = m2; else lo = m1; }
  const s = (lo + hi) / 2, q = zh2Ref(p, s); return { s, off: (x - q.x) * -q.uz + (z - q.z) * q.ux }; }
function zh2SvPaint(c, H) {
  const Z = ZH2L, S = ZH2_SV, M = ZH2S.mark, { strip, drape } = H, wc = col(M.white), yc = col(M.yellow), zc = col(ZH2C.zebra);
  const pl = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 10, a[k + 1] / 10]); return p; };
  const road = S.road.map(r => r.map(pl)), onRoad = (x, z) => road.some(r => zhIn(x, z, r[0]) && !r.slice(1).some(h => zhIn(x, z, h)));
  const ref = (k) => Z.refs[k], P2 = (k, s, o) => { const q = zh2Ref(ref(k), s, o); return [q.x, q.z]; };
  const offAt = (o, s) => { if (!Array.isArray(o)) return o; const f = (u) => { if (u <= o[0][0]) return o[0][1]; for (let i = 0; i + 1 < o.length; i++) if (u <= o[i + 1][0]) return o[i][1] + (o[i + 1][1] - o[i][1]) * (u - o[i][0]) / (o[i + 1][0] - o[i][0]); return o[o.length - 1][1]; };
    let m = 0, n = 0; for (let d = -Z.smooth; d <= Z.smooth; d += 0.5) { m += f(s + d); n++; } return m / n; };
  // Seilergraben. Continue the footways between the façades, the park
  // path and the cycle racks, underneath the two joining carriageways.
  H.area('pave', [[192,-5], [209,-18], [218,-18], [242,24], [236,26], [224,13],
    [218,13], [211,6], [194,7]], [], 2);
  H.area('pave', [[216,-34], [229,-42], [249,-12], [230,-7]], [], 2);
  H.area('asphalt', [[210,-22], [219,-30], [230,-21], [232,-16], [234,-13], [238,-12],
    [241,-6], [239,-1], [238,2], [239,5], [252,27], [236,31], [216,-2], [211,-10]], [], 1);
  // Continue the surveyed parking kerb to the tip of the cycle island.
  H.area('side', [[229.5,-26.8], [231.1,-27.7], [233.1,-25.55], [239.5,-14.3], [239.55,-13.6], [238.6,-13],
    [235.4,-13.8], [232,-16.2], [229.5,-20.8], [230,-21.5]], [], 2);
  // the lines: a dashed one ends on a full dash
  for (const [k, s0, s1a, off, cl, dk] of Z.lines) { const dash = dk ? Z.dash[dk] : null, s1 = dash ? s0 + Math.max(0, Math.floor((s1a - s0 - dash[0]) / dash[1] + 1e-6)) * dash[1] + dash[0] : s1a, pts = [];
    for (let s = s0; s < s1 - 1e-6; s += 1) pts.push(P2(k, s, offAt(off, s))); pts.push(P2(k, s1, offAt(off, s1))); zh2Paint(H, pts, cl === 'y' ? yc : wc, dash); }
  // the red bike lane across Leonhardstrasse's mouth (SWISSIMAGE): yellow dashes along both its edges, a bicycle on it
  const link = zh2LinkFrame(), bike = [], turn = (a, control, b) => Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, u = 1 - t;
    return a.map((x, j) => u * u * x + 2 * u * t * control[j] + t * t * b[j]);
  });
  { const B = Z.cross1; for (let i = 0; i + 1 < B.pts.length; i++) { const p = B.pts, a = i ? [(p[i - 1][0] + p[i][0]) / 2, (p[i - 1][1] + p[i][1]) / 2] : p[0], b = [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]; bike.push(...turn(a, p[i], b)); } bike.push(B.pts[B.pts.length - 1]);
    for (let i = bike.length - 1; i > 0; i--) if (Math.hypot(bike[i][0] - bike[i - 1][0], bike[i][1] - bike[i - 1][1]) < 0.02) bike.splice(i, 1);
    const inside = zh2Offset(bike, -B.w / 2), outside = zh2Offset(bike, B.w / 2), red = col(ZH2V.red);
    for (let i = 1; i < bike.length; i++) drape('red', [inside[i - 1], inside[i], outside[i], outside[i - 1]], red);
    for (const o of [-1, 1]) zh2Paint(H, zh2Offset(bike, o * (B.w / 2 + 0.1)), yc, B.dash, 0.13); }
  // A straight approach rounding the inside of the left.
  const edge = [[206, -444.5], [189, -439.65], ...turn([183.5, -438.5], [178.1, -437.5], link.p(1006, -3.35)), link.p(1022, -3.35)];
  ZH2PU.edge = edge; // on into the cut (zh2PuGround)
  const shoulder = zh2Offset(edge, -0.35);
  for (let i = 1; i < edge.length; i++) {
    drape('asphalt', [edge[i - 1], edge[i], shoulder[i], shoulder[i - 1]]);
  }
  zh2Paint(H, edge, wc, null, 0.16);
  for (const p of Z.redP || []) { const rc = col(ZH2V.red); for (let i = 1; i + 1 < p.length; i++) drape('red', [p[0], p[i], p[i + 1]], rc); } // by outline (convex)
  // zebras: yellow bars half a metre wide and apart, whole or not at all
  for (const Zb of Z.zebras) { const a = Zb.ref ? P2(Zb.ref, ...Zb.a) : Zb.a, b = Zb.ref ? P2(Zb.ref, ...Zb.b) : Zb.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, hw = Zb.w / 2;
    const ln = (Zb.lean || 0) * Math.PI / 180, bx = uz * Math.cos(ln) + ux * Math.sin(ln), bz = -ux * Math.cos(ln) + uz * Math.sin(ln); // the bar's way (square to the walking line, turned by lean)
    for (let t = 0; t <= L + 1e-6; t += 1) { if (Zb.gap && t > Zb.gap[0] && t < Zb.gap[1]) continue; const x = a[0] + ux * t, z = a[1] + uz * t;
      let whole = true; if (!Zb.all) for (const v of [-hw - 0.15, -hw / 2, 0, hw / 2, hw + 0.15]) for (const u of [-0.4, 0.4]) if (!onRoad(x - bx * v + ux * u, z - bz * v + uz * u)) whole = false;
      if (whole) strip('mark', [x - bx * hw, z - bz * hw], [x + bx * hw, z + bz * hw], 0.5, zc); } }
  // give-way teeth
  for (const [k, f, t, sd] of Z.teeth) { const a = k ? P2(k, ...f) : f, b = k ? P2(k, ...t) : t, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, T2 = M.teeth;
    let nx = -uz, nz = ux; if (k) { const mid = zh2Ref(ref(k), (f[0] + t[0]) / 2); if ((-mid.uz * nx + mid.ux * nz) * sd < 0) { nx = -nx; nz = -nz; } } else if (nx * sd[0] + nz * sd[1] < 0) { nx = -nx; nz = -nz; }
    for (let s = T2.step / 2; s < L; s += T2.step) { const bx = a[0] + ux * s, bz = a[1] + uz * s, hb = T2.base / 2; drape('mark', [[bx - ux * hb, bz - uz * hb], [bx + ux * hb, bz + uz * hb], [bx + nx * T2.h, bz + nz * T2.h]], wc); } }
  // lettering and arrows, along the lane
  for (const [k, s, o, d, str, cl, w] of Z.text) { const q = zh2Ref(ref(k), s, o), h = 2.5; zh2Text(H, str, [q.x - q.ux * d * h / 2, q.z - q.uz * d * h / 2], [q.ux * d, q.uz * d], h, w || 0.85, cl === 'y' ? yc : wc); }
  for (const [k, s, o, d, kind] of Z.arrows) { const q = zh2Ref(ref(k), s, o), dx = q.ux * d, dz = q.uz * d, at = (u, v) => [q.x + dx * u - dz * v, q.z + dz * u + dx * v];
    if (!kind) { strip('mark', at(-2.5, 0), at(1.2, 0), 0.18, wc); drape('mark', [at(1.0, -0.42), at(2.5, 0), at(1.0, 0.42)], wc); continue; }
    const sd = kind === 'L' ? -1 : 1, r2 = Math.SQRT1_2; // a turn: the stem, then off at 45° to that side, its head pointing that way
    strip('mark', at(-2.5, 0), at(0.35, 0), 0.18, wc); strip('mark', at(0.3, 0), at(1.25, sd * 0.95), 0.18, wc);
    const hu = 1.25, hv = sd * 0.95, lu = sd * r2 * 0.55, lv = -r2 * 0.55; // the head's base square to its way, its left corner first (as the straight one's)
    drape('mark', [at(hu + lu, hv + lv), at(hu + 1.1 * r2, hv + sd * 1.1 * r2), at(hu - lu, hv - lv)], wc); }
  // bars across a reference line (stop lines; a dashed one in squares)
  for (const [k, s, o0, o1, cl, w, dash] of Z.bars || []) { const q0 = P2(k, s, o0), q1 = P2(k, s, o1); zh2Paint(H, [q0, q1], cl === 'y' ? yc : wc, dash || null, w); }
  // angled parking bays: a line each, off0 to off1, leaning lean m along per metre across
  for (const [k, s0, ds, n, oc, o0, o1, lean, skip] of Z.bays || []) for (let i = 0; i < n; i++) { const sc = s0 + ds * i; if (skip.some(([a, b]) => sc > a && sc < b)) continue;
    zh2Paint(H, [P2(k, sc + (o0 - oc) * lean, o0), P2(k, sc + (o1 - oc) * lean, o1)], wc, null, 0.14); }
  // a bus stop's zigzag: from its line out to its tips and back, a whole number of zigs
  for (const [k, s0, s1, o0, o1, per] of Z.zig || []) { const n = Math.max(1, Math.round((s1 - s0) / per)), d = (s1 - s0) / n, pts = [];
    for (let i = 0; i <= 2 * n; i++) pts.push(P2(k, s0 + d * i / 2, i % 2 ? o1 : o0)); for (let i = 0; i + 1 < pts.length; i++) zh2Paint(H, [pts[i], pts[i + 1]], yc, null); }
  // no-stopping crosses side by side, each a box's two diagonals
  for (const [k, s0, s1, o0, o1, n] of Z.cross || []) { const d = (s1 - s0) / n;
    for (let i = 0; i < n; i++) { const a = s0 + d * i, b = a + d; zh2Paint(H, [P2(k, a, o0), P2(k, b, o1)], yc, null); zh2Paint(H, [P2(k, a, o1), P2(k, b, o0)], yc, null); } }
  for (const [x, z, dx, dz, cl, k] of Z.bikes || []) zh2Bike2(H, [x, z], [dx, dz], cl === 'y' ? yc : undefined, k);
}
// by hand in the measured stretches, what the open data doesn't have: the grid of trees on the UZH's forecourt (its middle at s
// along ZH2L's R, off m west of the tracks' middle; nu along the street du m apart, nv across it dv m apart)
// the survey's trees left out by hand (x, z in metres, within 1.5 m): the big one (19 m, a 12 m crown) at the sharp left
// into the cut (998 m), whose crown hid the car through the corner. Built quietly, so the random numbers after it stay the same
const ZH2SV_DROP = [[183.4, -435.6]], ZH2SV_SEED = [6166, 6177]; // each later group's own random numbers: 6166 (C), 6177 (D); a new group takes one no other part of the map uses
const ZH2U = { grid: { s: 265, off: 27, nu: 4, nv: 3, du: 5.4, dv: 5, h: 7.5, cw: 5.2, g: 'Platanus', clear: 3.2 },
  // the corner between the junction and the ASVZ's end block, made tidy (not to the survey: there the survey's pavement, the
  // block's forecourt, OSM's grass and the Platte's road met in scraps): one smooth kerb (kerb: a cubic) from the survey's to the Platte's,
  // one raised pavement (walk) from it to the block, a lawn bed along the block's wall (in ZH2SF's frame: u along the wall,
  // v out from it) with a clipped hedge on its road side; the survey's bushes inside drop are left out
  corner: { kerb: [[424.73, -171.88], [424.91, -172.30], [425.08, -172.76], [425.27, -173.26], [425.48, -173.78], [425.71, -174.34], [425.98, -174.92], [426.30, -175.51], [426.67, -176.12], [427.09, -176.74], [427.59, -177.37], [428.16, -177.99], [428.82, -178.62], [429.57, -179.24], [430.43, -179.85], [431.39, -180.45], [432.48, -181.02], [433.68, -181.57], [435.03, -182.10], [436.52, -182.60], [438.16, -183.06], [439.96, -183.48], [441.93, -183.85], [444.07, -184.18], [446.40, -184.46]],
    walk: [[[424.73, -171.88], [424.91, -172.30], [425.08, -172.76], [425.27, -173.26], [425.48, -173.78], [425.71, -174.34], [425.98, -174.92], [426.30, -175.51], [426.67, -176.12], [427.09, -176.74], [427.59, -177.37], [428.16, -177.99], [428.82, -178.62], [429.57, -179.24], [430.43, -179.85], [431.39, -180.45], [432.48, -181.02], [433.68, -181.57], [435.03, -182.10], [436.52, -182.60], [438.16, -183.06], [439.96, -183.48], [441.93, -183.85], [444.07, -184.18], [446.40, -184.46], [446.4, -183.9], [445, -183.9], [445, -177.5], [431.18, -171.01], [427.41, -170.56]],
      [[427.41, -170.56], [429.92, -149.71], [423.6, -149.7], [423.0, -152.5], [422.55, -157.5], [422.7, -162.5], [423.6, -166.25], [424.55, -169.4], [424.73, -171.88]],
      [[429.68, -151.69], [429.92, -149.71], [433.69, -150.16], [433.45, -152.14]]],
    apron: 1.6, // asphalt this far out from the kerb (over any gap to the road)
    bed: { u: [1.5, 20.5], v: [-3.8, 0.3] }, hedge: { v: -3.35, w: 0.8, h: 1.2, col: '#46613a' },
    drop: [[424.5, -172], [431, -172], [431, -158], [424.5, -158]], // and the Platte's kerb pieces inside clear (the tidy kerb takes over)
    clear: [[424, -170], [433, -170], [446.3, -182], [446.3, -186.5], [431.5, -184.5], [424, -180]] } };
function zh2Survey(c, H, SVZ, part) {
  if (!SVZ) return;
  const S = ZH2_SV, V = ZH2V, { T, drape, strip, gy, ok } = H, K = ZH2S.kerb, M = ZH2S.mark; let R = c.R.f;
  const pl = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 10, a[k + 1] / 10]); if (p.length > 2 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); return p; };
  const fillPoly = (k, rings, cl) => { const outer = rings[0], holes = rings.slice(1); let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(outer.map(q => new THREE.Vector2(q[0], q[1])), holes.map(h => h.map(q => new THREE.Vector2(q[0], q[1])))); } catch (e) { tris = []; }
    const all = outer.concat(...holes); for (const [a, b, d] of tris) if (all[a] && all[b] && all[d]) for (const q of zh2SgCut([all[a], all[b], all[d]])) drape(k, q, cl); }; // cut where Seilergraben's wall's band starts (zh2SgCut)
  if (part === 'ground') {
  // the raster under the car: the stretches start empty, then each surface stamps its code
  { const [x0, z0, x1, z1] = SVZ.box; for (let x = Math.floor(x0); x < x1; x++) for (let z = Math.floor(z0); z < z1; z++) if (SVZ.inside(x + 0.5, z + 0.5)) H.clearAt(x + 0.5, z + 0.5); }
  // the ground: each surface on its layer (the carriageway drawn last of the paved ones, so it wins its edges)
  for (const kind of ['bld', 'lawn', 'green', 'yard', 'park', 'path', 'pool', 'walk', 'isle', 'road']) for (const [n, a] of (S[kind] || []).entries()) {
    // Two kerb returns from the old alley cross Zähringerstrasse. Its
    // continuous section in zh2RouteLines replaces both footway fragments.
    if (kind === 'walk' && ((a[0][0] === 369 && a[0][1] === -1808) || (a[0][0] === 277 && a[0][1] === -1759))) continue;
    const rings = a.map(pl), [k0, code] = V.layer[kind === 'isle' && a[0][0] === 494 && a[0][1] === -1417 ? 'road' : kind], // Mühlegasse's island: flush (its kerb below)
       k = kind === 'yard' && (S.yardAsphalt[n] || ZH2PU.yards.includes(n)) ? 'walk' : k0; fillPoly(k, rings);
    const xs = rings[0].map(q => q[0]), zs = rings[0].map(q => q[1]);
    for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) { const px = x + 0.5, pz = z + 0.5;
      if (!zhIn(px, pz, rings[0]) || rings.slice(1).some(h => zhIn(px, pz, h)) || !SVZ.inside(px, pz)) continue; if (code) H.setAt(px, pz, code); else H.greenSet(px, pz); } }
  // Complete the street across the survey boundary at the narrow approach.
  fillPoly('asphalt', [[[25.9,-182], [35,-182], [35.5,-173], [26.4,-173]]]);
  fillPoly('pave', [[[18,-156], [48,-159], [42,-142], [24,-140]]]);
  fillPoly('pave', [[[27,-220], [43,-225], [44,-201], [28,-198]]]);
  // kerbs: granite along the carriageway's edge, up K.up where it meets a pavement, an island or a verge, 3 cm at a crossing, path or yard
  for (const [up, a] of S.kerb) {
    if ((a[0] === 277 && a[1] === -1759) || (a[0] === 326 && a[1] === -1768)) continue;
    const p = pl(a); if (a[0] === 485 && a[1] === -1436) { zh2Paint(H, zh2Offset(p, 0.1), col(M.white), null, 0.16); continue; } // Mühlegasse's little island, on the route's line: painted, no kerb
    for (let i = 0; i + 1 < p.length; i++) { const q0 = p[i], q1 = p[i + 1], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); if (L < 0.05 || !ok(q0[0], q0[1]) || !ok(q1[0], q1[1])) continue;
      const n = Math.ceil(L / 2); for (let k = 0; k < n; k++) { const a0 = [q0[0] + (q1[0] - q0[0]) * k / n, q0[1] + (q1[1] - q0[1]) * k / n], a1 = [q0[0] + (q1[0] - q0[0]) * (k + 1) / n, q0[1] + (q1[1] - q0[1]) * (k + 1) / n];
        const mx = (a0[0] + a1[0]) / 2, mz = (a0[1] + a1[1]) / 2; if (mz < ZH2U.corner.kerb[0][1] - 0.3 && zhIn(mx, mz, ZH2U.corner.clear)) continue; // past where the tidy corner's kerb takes over
        if (mx > 175 && mx < 187 && mz > -439 && mz < -435) continue; // open corner
        if (zh2OwnIn(mx, mz)) continue;
        zh2Kerb(T, gy, a0, a1, up ? K.up : 0.03); } } }
  // the tram rails: the survey gives each track's axis, the rails a metre apart either side of it (as OSM's below)
  { const rc = col(V.rail); for (const a of S.rails) { const p = pl(a); for (let i = 0; i + 1 < p.length; i++) for (const s of [-1, 1]) strip('mark', p[i], p[i + 1], ZH2C.railW, rc, s * ZH2C.railGauge / 2); } }
  // the paint: drawn clean from ZH2L (the orthophoto's, traced into ZH2_SV.white, yellow and red, is only its guide)
  zh2SvPaint(c, H);
  // the tidy corner by the ASVZ (ZH2U.corner): asphalt out from its kerb, the pavement, the bed, the kerb
  { const C = ZH2U.corner, F = (u, v) => T.at(ZH2SF.o[0], ZH2SF.o[1], ZH2SF.yaw, u, v), kp = C.kerb;
    const set = (poly, code) => { const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]); for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) if (zhIn(x + 0.5, z + 0.5, poly)) { if (code) H.setAt(x + 0.5, z + 0.5, code); else H.greenSet(x + 0.5, z + 0.5); } };
    const out = kp.map((q, k) => { const a = kp[Math.max(0, k - 1)], b = kp[Math.min(kp.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return [q[0] + dz / L * C.apron, q[1] - dx / L * C.apron]; }); // out to the road's side
    const ap = kp.concat(out.slice().reverse()); fillPoly('asphalt', [ap]); set(ap, 1);
    for (const w of C.walk) { fillPoly('side', [w]); set(w, 2); }
    const B = C.bed, bed = [F(B.u[0], B.v[0]), F(B.u[1], B.v[0]), F(B.u[1], B.v[1]), F(B.u[0], B.v[1])]; fillPoly('lawn', [bed]); set(bed, 0);
    for (let i = 0; i + 1 < kp.length; i++) { const a0 = kp[i], a1 = kp[i + 1];
      zh2Kerb(T, gy, a0, a1); } }
  // stairs: the flight in stone, a dark line at every step's edge
  // (a layer of their own, over the yards and paths they lie on: on theirs, 'conc', they z-fought them, ETH's stairs flickered)
  for (const a of S.stairs) fillPoly('stair', a.map(pl), col(V.stairs));
  { const sc = col(V.riser); for (const a of S.steps) { const p = pl(a); for (let i = 0; i + 1 < p.length; i++) if (!zh2SgOwn((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)) strip('mark', p[i], p[i + 1], 0.06, sc); } } // (Seilergraben's steps are zh2SgWall's)
  return;
  } // part 'objects': the rest
  // walls: boxes from the ground to their top
  // a later group of stretches (ZH2_SV.groups: C) builds its walls, bushes and trees after the first group's, on random numbers
  // of its own (ZH2SV_SEED, by its number), so a stretch added later moves nothing in those before it
  const G0 = (S.groups || [])[0], wall = ([x10, z10, yaw, len, wd, top]) => { const x = x10 / 10, z = z10 / 10, L = len / 10, w = wd / 10, yw = yaw / 1000; if (!ok(x, z) || zh2SgOwn(x, z)) return; // Seilergraben's east wall is zh2SgWall's
    const [ax, az] = [x - Math.sin(yw) * L / 2, z - Math.cos(yw) * L / 2], [bx, bz] = [x + Math.sin(yw) * L / 2, z + Math.cos(yw) * L / 2], g0 = Math.min(gy(x, z), ok(ax, az) ? gy(ax, az) : 1e9, ok(bx, bz) ? gy(bx, bz) : 1e9);
    const y1 = Math.max(top / 10, g0 + 0.3); T.add(P.box, x, g0 - 0.3, z, yw, Math.max(0.2, w), y1 - g0 + 0.3, L + 0.04, V.wall, 0.04); if (c.st.roadDist(x, z) > c.half + 0.5) c.addBox(x, z, Math.max(0.1, w / 2), L / 2, yw, 'wall'); };
  S.walls.forEach((a, n) => { if (!G0 || n < G0[3]) wall(a); });
  // bushes and hedges where the surface model and the photos show them, laid tidy in each one's own frame (its outline's main
  // direction, from its smallest bounding rectangle): a hedge clipped square, rows of blocks along it at one height and colour;
  // a bed full of round shrubs on an even staggered grid, all inside its outline, in one colour pair
  const lift = ZH2C.lift.lawn;
  { const C = ZH2U.corner, Hd = C.hedge, B = C.bed, um = (B.u[0] + B.u[1]) / 2, L = B.u[1] - B.u[0], [x, z] = T.at(ZH2SF.o[0], ZH2SF.o[1], ZH2SF.yaw, um, Hd.v); // the tidy corner's hedge
    let y = 1e9; for (const u of [B.u[0], um, B.u[1]]) { const [px, pz] = T.at(ZH2SF.o[0], ZH2SF.o[1], ZH2SF.yaw, u, Hd.v); y = Math.min(y, gy(px, pz)); }
    T.add(P.box, x, y - 0.15, z, ZH2SF.yaw, Hd.w, Hd.h + 0.15, L, Hd.col, 0.02); c.addBox(x, z, Hd.w / 2, L / 2, ZH2SF.yaw, 'wall'); c.occAdd(x, z, L / 2); }
  const bush = (n, [hedge, h10, a]) => { const p = pl(a), h = clamp(h10 / 10, 0.5, 3); if (p.length < 3 || !p.every(q => ok(q[0], q[1])) || p.every(q => zhIn(q[0], q[1], ZH2U.corner.drop))) return;
    let F = null; for (let i = 0; i < p.length; i++) { const q0 = p[i], q1 = p[(i + 1) % p.length], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); if (L < 0.3) continue; const ux = (q1[0] - q0[0]) / L, uz = (q1[1] - q0[1]) / L;
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of p) { const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const A2 = (u1 - u0) * (v1 - v0); if (!F || A2 < F.A) F = { A: A2, ux, uz, u0, u1, v0, v1 }; }
    if (!F) return; const W = (u, v) => [F.ux * u - F.uz * v, F.uz * u + F.ux * v], yaw = Math.atan2(F.ux, F.uz);
    const edge = (x, z) => { let m = 1e9; for (let i = 0; i < p.length; i++) { const q0 = p[i], q1 = p[(i + 1) % p.length], dx = q1[0] - q0[0], dz = q1[1] - q0[1], L2 = dx * dx + dz * dz || 1; let t = ((x - q0[0]) * dx + (z - q0[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - q0[0] - t * dx, z - q0[1] - t * dz)); } return m; };
    const low = (x, z, r) => Math.min(gy(x, z), gy(x + r, z), gy(x - r, z), gy(x, z + r), gy(x, z - r)); // the lowest ground under it: nothing floats on a slope
    if (hedge) { const hc = V.hedge[n % V.hedge.length], hh = h * 0.95; let A2 = 0, Pm = 0; // clipped along its own outline (straightened: the traced one wobbles): a strip inside each edge, as wide as the hedge
      const dp = (q, e) => { if (q.length < 3) return q; const a0 = q[0], b0 = q[q.length - 1], L = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1; let im = 0, dm = 0;
        for (let i = 1; i < q.length - 1; i++) { const dd = Math.abs((b0[0] - a0[0]) * (a0[1] - q[i][1]) - (a0[0] - q[i][0]) * (b0[1] - a0[1])) / L; if (dd > dm) { dm = dd; im = i; } }
        return dm < e ? [a0, b0] : dp(q.slice(0, im + 1), e).slice(0, -1).concat(dp(q.slice(im), e)); };
      { let far = 0; for (let i = 1; i < p.length; i++) if (Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]) > Math.hypot(p[far][0] - p[0][0], p[far][1] - p[0][1])) far = i;
        const q = dp(p.slice(0, far + 1), 0.5).slice(0, -1).concat(dp(p.slice(far).concat([p[0]]), 0.5).slice(0, -1)); if (q.length >= 3) p.splice(0, p.length, ...q); }
      for (let i = 0; i < p.length; i++) { const q0 = p[i], q1 = p[(i + 1) % p.length]; A2 += q0[0] * q1[1] - q1[0] * q0[1]; Pm += Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); }
      const wH = clamp(Math.abs(A2) / Pm, 0.6, 3.5), sg = A2 > 0 ? 1 : -1, put = (x, z, yw, w, L) => { const y = low(x, z, Math.max(w, L) / 2);
        T.add(P.box, x, y - 0.15, z, yw, w, hh + 0.15 + lift, L, hc, 0.02); if (c.st.roadDist(x, z) > c.half + 1) c.addBox(x, z, w / 2, L / 2, yw, 'wall'); c.occAdd(x, z, Math.max(w, L) / 2); };
      for (let i = 0; i < p.length; i++) { const q0 = p[i], q1 = p[(i + 1) % p.length], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); if (L < 0.4) continue;
        const ux = (q1[0] - q0[0]) / L, uz = (q1[1] - q0[1]) / L; let nx = -uz * sg, nz = ux * sg; const mx = (q0[0] + q1[0]) / 2, mz = (q0[1] + q1[1]) / 2;
        if (!zhIn(mx + nx * 0.2, mz + nz * 0.2, p)) { nx = -nx; nz = -nz; } put(mx + nx * wH / 2, mz + nz * wH / 2, Math.atan2(ux, uz), wH, L + 0.06);
        const pe = p[(i + p.length - 1) % p.length], Le = Math.hypot(q0[0] - pe[0], q0[1] - pe[1]) || 1, bx = nx + -(q0[1] - pe[1]) / Le * sg, bz = nz + (q0[0] - pe[0]) / Le * sg, bl = Math.hypot(bx, bz); // its corner: a square post
        if (bl > 0.3) { const cx = q0[0] + bx / bl * wH * 0.5, cz = q0[1] + bz / bl * wH * 0.5; if (zhIn(cx, cz, p)) put(cx, cz, Math.atan2(ux, uz), wH * 0.9, wH * 0.9); } }
      const st = 0.5; for (let v = F.v0 + st / 2; v < F.v1; v += st) for (let u = F.u0 + st / 2; u < F.u1; u += st) { const [x, z] = W(u, v); if (zhIn(x, z, p) && edge(x, z) > wH * 0.95 && ok(x, z)) put(x, z, yaw, st + 0.05, st + 0.05); } } // what the strips don't reach
    else { const d = clamp(h * 0.6, 0.75, 1.1), cols = [V.bush[(n * 2) % V.bush.length], V.bush[(n * 2 + 1) % V.bush.length]], pts = [];
      for (let v = F.v0 + d / 2, row = 0; v < F.v1; v += d * 0.87, row++) for (let u = F.u0 + d / 2 + (row % 2) * d / 2; u < F.u1; u += d) { const [x, z] = W(u, v); if (zhIn(x, z, p) && edge(x, z) > d * 0.38 && ok(x, z)) pts.push([x, z]); }
      if (!pts.length) { const um = (F.u0 + F.u1) / 2, vm = (F.v0 + F.v1) / 2, [x, z] = W(um, vm); if (zhIn(x, z, p) && ok(x, z)) pts.push([x, z]); }
      const r = pts.length === 1 ? clamp(Math.min(F.u1 - F.u0, F.v1 - F.v0) / 2, 0.5, 1.2) : d * 0.6;
      for (const [x, z] of pts) { const y = low(x, z, r * 0.6), hs = h * (0.9 + R() * 0.12); T.add(P.ico, x, y + hs * 0.45, z, R() * 3, r * (0.95 + R() * 0.1), hs * 0.52, r * (0.95 + R() * 0.1), cols[R() < 0.65 ? 0 : 1], 0.05);
        if (c.st.roadDist(x, z) > c.half + 1) c.addCircle(x, z, r * 0.6, 'wall'); c.occAdd(x, z, r); } } };
  S.bushes.forEach((b, n) => { if (!G0 || n < G0[2]) bush(n, b); });
  // the trees: the inventory's, those along a street set in an even row (the row's line, spacing even from its first to its
  // last), none on the carriageway, a tree on a pavement in its own pit
  const polys = (k) => (S[k] || []).map(r => r.map(pl)), inK = (L, x, z) => L.some(r => zhIn(x, z, r[0]) && !r.slice(1).some(hh => zhIn(x, z, hh)));
  const roadP = polys('road'), paved = ['walk', 'path', 'yard', 'park'].map(polys);
  const TR = S.trees.map(([x10, z10, h10, c10, g, sh]) => ({ x: x10 / 10, z: z10 / 10, h: h10 / 10, cw: c10 / 10, g: S.genus[g], sh, drop: ZH2SV_DROP.some(([dx, dz]) => Math.hypot(x10 / 10 - dx, z10 / 10 - dz) < 1.5) }));
  for (const [k, rf] of Object.entries(ZH2L.refs)) { const on = []; // project onto the reference lines; a row: 3+ trees on one side, 1.2 m across, 4-12 m apart
    for (const t of TR) { if (t.row) continue; const { s: s2, off } = zh2RefProj(rf, t.x, t.z); if (Math.abs(off) < 16 && Math.abs(off) > 6 && s2 > -8 && s2 < rf.cum[rf.cum.length - 1] + 8) on.push({ t, s: s2, off }); }
    on.sort((a2, b2) => a2.off - b2.off); const groups = [];
    for (const o of on) { const gq = groups.find(G2 => Math.sign(G2[0].off) === Math.sign(o.off) && Math.abs(G2.reduce((m, q2) => m + q2.off, 0) / G2.length - o.off) < 1.2); if (gq) gq.push(o); else groups.push([o]); }
    for (const G2 of groups) { G2.sort((a2, b2) => a2.s - b2.s); if (G2.length < 3) continue; const gaps = G2.slice(1).map((o, i) => o.s - G2[i].s); if (gaps.some(gp => gp < 4 || gp > 12)) continue;
      const off = G2.map(o => o.off).sort((a2, b2) => a2 - b2)[G2.length >> 1], s0 = G2[0].s, ds = (G2[G2.length - 1].s - s0) / (G2.length - 1);
      G2.forEach((o, i) => { const q = zh2Ref(rf, s0 + ds * i, off); Object.assign(o.t, { x: q.x, z: q.z, row: true }); }); } }
  const pit = (x, z) => { const y = gy(x, z) + ZH2C.lift.side; T.add(P.box, x, y - 0.05, z, 0, 1.6, 0.065, 1.6, '#a9a59b'); T.add(P.box, x, y - 0.04, z, 0, 1.3, 0.065, 1.3, '#4e4034'); };
  const tree = (t) => { if (!ok(t.x, t.z) || c.st.roadDist(t.x, t.z) < c.half + 0.8 || inK(roadP, t.x, t.z)) return;
    if (t.drop) { c.quiet(() => zh2SvTree(c, { add() { } }, R, t.x, t.z, t.h, t.cw, t.g, t.sh)); return; }
    if (paved.some(L => inK(L, t.x, t.z))) pit(t.x, t.z); zh2SvTree(c, T, R, t.x, t.z, t.h, t.cw, t.g, t.sh); };
  TR.forEach((t, i) => { if (!G0 || i < G0[1]) tree(t); });
  // the UZH's forecourt: its grid of clipped plane trees (in neither the inventory nor the register), square to Rämistrasse, each
  // in its pit; one that would stand on a measured tree's foot, a building or the carriageway is left out
  { const U = ZH2U.grid, q0 = zh2Ref(ZH2L.refs.R, U.s, U.off), ux = q0.ux, uz = q0.uz; let n = 0;
    for (let i = 0; i < U.nu; i++) for (let j = 0; j < U.nv; j++) { const u = (i - (U.nu - 1) / 2) * U.du, v = (j - (U.nv - 1) / 2) * U.dv, x = q0.x + ux * u + uz * v, z = q0.z + uz * u - ux * v;
      if (!ok(x, z) || inK(roadP, x, z) || inK(polys('bld'), x, z) || TR.some(t => Math.hypot(t.x - x, t.z - z) < U.clear)) continue;
      pit(x, z); zh2SvTree(c, T, R, x, z, U.h * (0.94 + R() * 0.12), U.cw, U.g, 0); n++; }
    ZH2U.n = n; }
  (S.groups || []).forEach(([, t0, b0, w0], k) => { const nx = S.groups[k + 1], in_ = (i, a, j) => i >= a && (!nx || i < nx[j]);
    zh2OwnR(c, ZH2SV_SEED[k], () => { R = c.R.f; S.walls.forEach((a, n) => { if (in_(n, w0, 3)) wall(a); });
      S.bushes.forEach((b, n) => { if (in_(n, b0, 2)) bush(n, b); }); TR.forEach((t, i) => { if (in_(i, t0, 1)) tree(t); }); }); });
  ZH2.sv = { trees: S.trees.length, bushes: S.bushes.length };
}

// a tram stop (the "glass box"): posts and a glass back at the rear, a white roof with a blue fascia over the front, a glass wing at one
// end and a poster case at the other, a bench, the departure board under the roof, the stop's sign and a bin. (x, z) its middle on the
// platform's centre line, y the ground; u runs across the platform (it opens towards +u), v along it. In T.add a box's sx lies along v
// and its sz along u; c.addBox's half-extents pair with them at the same yaw (hx with sx, hz with sz), as every collider in this file
const TS = { anth: '#3b3f42', glass: '#a9c3cf', roof: '#e9ecec', roofTop: '#c9cdcf', blue: '#1d5fa8', wood: '#9a7552', disp: '#1b1d1f', amber: '#f2a33a', poster: '#ecebe6', art: '#d0583a', sign: '#f4f4f2', bin: '#3a3c3f' };
function zh2Stop(T, c, x, y, z, yaw, o = {}) {
  const box = (u, v, y0, lv, h, lu, col, rx) => { const [px, pz] = T.at(x, z, yaw, u, v); T.add(P.box, px, y + y0, pz, yaw, lv, h, lu, col, 0, rx || 0, 0); };
  const cyl = (u, v, y0, r, h, col) => { const [px, pz] = T.at(x, z, yaw, u, v); T.add(P.cyl8, px, y + y0, pz, 0, r, h, r, col); };
  const solid = (u, v, lv, lu) => { const [px, pz] = T.at(x, z, yaw, u, v); c.addBox(px, pz, lv / 2, lu / 2, yaw, 'wall'); };
  const pole = (u, v, r) => { const [px, pz] = T.at(x, z, yaw, u, v); c.addCircle(px, pz, r, 'pole'); };
  for (const v of [-2.3, 0, 2.3]) box(-0.85, v, 0, 0.08, 2.52, 0.08, TS.anth);                 // posts
  box(-0.85, 0, 0.14, 4.6, 2.2, 0.04, TS.glass); box(-0.85, 0, 2.34, 4.7, 0.08, 0.08, TS.anth); // back glass, top rail
  box(0.05, 0, 2.5, 5.3, 0.12, 1.95, TS.roof, -0.03); box(0.05, 0, 2.6, 5.1, 0.04, 1.75, TS.roofTop, -0.03); // roof
  box(1.0, 0, 2.4, 5.3, 0.24, 0.05, TS.blue);                                                   // blue fascia
  box(-0.4, 2.3, 0.14, 0.04, 2.2, 0.9, TS.glass);                                               // glass wing
  box(-0.3, -2.3, 0.06, 0.16, 2.36, 1.12, TS.poster); box(-0.3, -2.3, 0.4, 0.18, 1.7, 0.92, TS.art); // poster case
  box(-0.56, 0.5, 0.44, 2.1, 0.05, 0.38, TS.wood); for (const v of [-0.4, 1.4]) box(-0.56, v, 0, 0.05, 0.44, 0.3, TS.anth); // bench
  box(0.7, -1.2, 2.04, 1.0, 0.32, 0.08, TS.disp); box(0.7, -1.2, 2.13, 0.84, 0.14, 0.1, TS.amber); // departure board
  cyl(0.85, 3.2, 0, 0.05, 2.9, TS.anth); box(0.85, 3.2, 2.3, 0.04, 0.5, 0.62, TS.sign); box(0.85, 3.2, 2.68, 0.06, 0.14, 0.64, TS.blue); pole(0.85, 3.2, 0.08); // stop sign
  cyl(0.75, -3.1, 0, 0.2, 0.8, TS.bin); pole(0.75, -3.1, 0.22);                                 // bin
  solid(-0.85, 0, 4.7, 0.12); solid(-0.3, -2.3, 0.2, 1.12); solid(-0.4, 2.3, 0.1, 0.9);
  if (o.ticket) { box(-0.6, -1.3, 0, 0.6, 1.7, 0.42, ZH2C.ticket); box(-0.6, -1.3, 1.0, 0.5, 0.35, 0.44, '#d8dde2'); solid(-0.6, -1.3, 0.6, 0.42); } // its ticket machine, by the back glass (OSM's loose ones are left out: zh2City)
  // people waiting for their tram, on the stop's own random numbers (nothing else moves): standing in front of it, looking out for the
  // tram or towards the tracks, now and then one on the bench
  const r = zh2StopR(x, z), n = 2 + Math.floor(r() * 4), at = [];
  if (r() < 0.55) { const v = [-0.2, 0.5, 1.2][Math.floor(r() * 3)], [px, pz] = T.at(x, z, yaw, -0.5, v); zh2Person(T, r, px, y, pz, yaw + (r() - 0.5) * 0.3, true); }
  for (let k = 0, tries = 0; k < n && tries < 30; tries++) { const u = 0.35 + r() * 0.55, v = (r() * 2 - 1) * 2.7; if (at.some(([u2, v2]) => Math.hypot(u - u2, v - v2) < 0.7)) continue;
    at.push([u, v]); k++; const [px, pz] = T.at(x, z, yaw, u, v), look = r(); zh2Person(T, r, px, y, pz, yaw + (look < 0.3 ? (r() < 0.5 ? 1 : -1) * Math.PI / 2 : 0) + (r() - 0.5) * 0.6); }
  c.occAdd(x, z, 3);
}
// a stop's own random numbers, from where it stands
function zh2StopR(x, z) { return mulberry32(((Math.round(x * 10) * 73856093) ^ (Math.round(z * 10) * 19349663)) >>> 0); }
// a person (r: their random numbers), standing at (x, y, z) facing yw, or sitting (on a seat 0.44-0.5 m up)
function zh2Person(T, r, x, y, z, yw, sit) {
  const pick = (a) => a[Math.floor(r() * a.length)], cl = pick(ZHC.cloth), legs = pick(['#2f3a4a', '#3a3836', '#4b4f57', '#5a4a3a']);
  if (sit) { T.add(P.box, x, y + 0.42, z, yw, 0.4, 0.14, 0.42, legs); T.add(P.box, x, y + 0.45, z, yw, 0.42, 0.56, 0.26, cl); T.add(P.ico, x, y + 1.15, z, r() * 3, 0.13, 0.15, 0.13, pick(ZHC.skin)); return; }
  T.add(P.box, x, y, z, yw, 0.36, 0.84, 0.22, legs); T.add(P.box, x, y + 0.84, z, yw, 0.44, 0.62, 0.27, cl); T.add(P.ico, x, y + 1.62, z, r() * 3, 0.12, 0.14, 0.12, pick(ZHC.skin));
  if (r() < 0.3) T.add(P.box, x, y + 0.5, z, yw, 0.1, 0.38, 0.3, pick(['#3a3836', '#8a4a2a', '#2f4a6f'])); // a bag
}
// the GLC's platforms (at the start) keep their light paving; every other platform is the pavements' grey (zh2City)
function zh2Glc(q) { let x = 0, z = 0; for (const p of q) { x += p[0]; z += p[1]; } const [gx, gz, r] = ZH2_STOP.glc; return Math.hypot(x / q.length - gx, z / q.length - gz) < r; }
// where a stop stands on a platform (ob: its zhOBB): on its centre line, level with (x, z) along it (moved dv m on) but clear of its
// ends, opening towards the edge on (x, z)'s side (or, with toward, towards that point: the tracks)
function zh2StopOn(ob, x, z, toward, dv = 0) {
  const yl = ob.len >= ob.wid ? ob.yaw : ob.yaw + Math.PI / 2, L = Math.max(ob.len, ob.wid), ax = Math.sin(yl), az = Math.cos(yl), nx = az, nz = -ax;
  const m = L / 2 - ZH2_STOP.end, v = m > 0 ? clamp((x - ob.x) * ax + (z - ob.z) * az + dv, -m, m) : 0;
  const [tx, tz] = toward || [x, z], s = (tx - ob.x) * nx + (tz - ob.z) * nz >= 0 ? 1 : -1;
  return { x: ob.x + ax * v, z: ob.z + az * v, yaw: Math.atan2(nx * s, nz * s) };
}
// end: metres from the stop's middle to the platform's end; near: an OSM shelter this close to a platform stands on it; seen: a platform
// with no OSM shelter within this many metres (nor a canopy within roof m) gets a stop of its own (OSM leaves many out); foot: the stop's footprint (u0, u1, v), which
// keeps clear m off the route's road; slide: how far along its platform it may move to get there; track: a shelter OSM maps on no
// platform opens towards its tracks (within reach m) and stands at least off m from their middle; every stop opens towards its nearest track and
// runs along it (its front corners within par m of the same distance from it)
const ZH2_STOP = { end: 3.4, near: 4, seen: 25, roof: 3, foot: [-0.95, 1.05, 3.4], clear: 0.2, slide: 30, track: { reach: 15, off: 2.8, par: 1 },
  // plats: platforms OSM leaves out ([a, b, w]: from a to b, w m wide), drawn as its own; extra: a stop OSM has no shelter for, on the platform
  // there or by its tracks. Both for the ML building's on Tannenstrasse (ETH/Universitätsspital), across the tracks from OSM's
  plats: [[[297.4, -501.1], [289.4, -525.1], 2.6]], extra: [[293.4, -513.5]],
  glc: [727, -450, 30] }; // glc: the GLC's stops, at the start (x, z, within r m), as they were: their light paving, no ticket machine of their own

// the ETH Link under the Polyterrasse (ZH2K): the route's frame along the hall, s0 at u 0, l to the west (the terrace's side)
function zh2LinkFrame() {
  const K = ZH2K, [ax, az, dx, dz] = ZH2.line.at(K.s0);
  return { ax, az, dx, dz, yaw: Math.atan2(dx, dz), u0: -0.5, u1: K.s1 - K.s0 + 0.5, l0: K.east, l1: K.west,
    u: (x, z) => (x - ax) * dx + (z - az) * dz, l: (x, z) => -(x - ax) * dz + (z - az) * dx,
    p: (s, l) => [ax + dx * (s - K.s0) - dz * l, az + dz * (s - K.s0) + dx * l] };
}
// the ETH Link's hall: Leonhardstrasse runs straight through under the Polyterrasse, and inside it two bus bays open off it, one
// either side, each along a raised platform: an underground bus station. Its floor (asphalt, the bays, the platforms and their kerbs,
// the markings), the portals' concrete, the walls (concrete with posters on the terrace's side, glass to the ETH's), columns, two
// VBZ buses and people waiting; over it the terrace's slab with its vents and benches, which fades as the car passes under it as
// Carrier Run's hangar roof does (W.decks, hall), and W.hall for the echo and the gloom. Before it the cut's markings (FEUERWEHR
// ZUFAHRT FREIHALTEN, the red bike lane curving in) and the cut's walls dressed: concrete, ivy, a hedge along the top
function zh2Link(c, H) {
  const K = ZH2K, F = zh2LinkFrame(), { T, gy } = H, st = c.st, R = mulberry32(6464), rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
  const yaw = F.yaw, LN = ZH2.LANES.list[0], yAt = (s) => LN.floor[Math.max(0, Math.min(LN.floor.length - 1, Math.round(s - LN.s0)))];
  const add = (pr, s, l, y, sx, sy, sz, cl, yw = yaw, rx = 0, rz = 0) => { const [x, z] = F.p(s, l); T.add(pr, x, y, z, yw, sx, sy, sz, cl, 0, rx, rz); };
  const solid = (s, l, hw, hl, y0, y1) => { const [x, z] = F.p(s, l); c.addBox(x, z, hw, hl, yaw, 'wall', [y0, y1]); };
  const bot = K.top - K.thick, wtop = K.top - 0.03, e = (s) => s <= K.s0 + 2 ? K.road : s < K.bay0 ? K.road + (K.bay - K.road) * (s - K.s0 - 2) / (K.bay0 - K.s0 - 2) : s <= K.bay1 ? K.bay : s < K.s1 - 2 ? K.bay - (K.bay - K.road) * (s - K.bay1) / (K.s1 - 2 - K.bay1) : K.road;
  const sA = K.s0 + K.port, sB = K.s1 - K.port; // the platforms between the portals
  /* ---- the floor: asphalt wall to wall, the platforms raised along the bays ---- */
  H.cut(false);
  for (let s = K.s0; s < K.s1; s += 2) H.drape('asphalt', [F.p(s, -K.hw), F.p(s + 2, -K.hw), F.p(s + 2, K.hw), F.p(s, K.hw)]);
  for (let s = K.s0; s <= K.s1; s += 0.5) for (let l = -K.hw; l <= K.hw; l += 0.5) { const [x, z] = F.p(s, l); H.setAt(x, z, s > sA && s < sB && Math.abs(l) > e(s) ? 2 : 1); }
  const plat = '#b9b6ae', kerbC = '#d4d1c8', yel = new THREE.Color('#f2c418'), wht = new THREE.Color('#eeeeea');
  for (const sg of [-1, 1]) {
    const edge = []; for (let s = sA; s <= sB + 0.01; s += 1) edge.push([s, e(s)]);
    for (let k = 0; k + 1 < edge.length; k++) { const [s, l] = edge[k], [s2, l2] = edge[k + 1]; H.drape('platp', [F.p(s, sg * l), F.p(s2, sg * l2), F.p(s2, sg * K.hw), F.p(s, sg * K.hw)], new THREE.Color(plat)); }
    // the kerb along the bay (a bus kerb, its top flush with the platform), solid to the car
    for (let k = 0; k + 1 < edge.length; k++) { const [s, l] = edge[k], [s2, l2] = edge[k + 1], sm = (s + s2) / 2, lm = sg * (l + l2) / 2, y = yAt(sm), len = Math.hypot(s2 - s, l2 - l), ky = yaw + Math.atan2(sg * (l2 - l), s2 - s);
      const [x, z] = F.p(sm, lm + sg * 0.15); T.add(P.box, x, y - 0.1, z, ky, 0.3, K.platH + 0.1, len + 0.04, kerbC); c.addBox(x, z, 0.15, len / 2, ky, 'wall', [y - 1, y + 1.2]); H.strip('mark', F.p(s, sg * (l + 0.5)), F.p(s2, sg * (l2 + 0.5)), 0.12, wht); } // the white line along the platform's edge
    // the platform's ends at the portals: a ramp down to the floor
    for (const s of [sA, sB]) { const l = e(s); solid(s, sg * (l + K.hw) / 2, (K.hw - l) / 2, 0.3, yAt(s) - 1, yAt(s) + 1.2); }
    // the bay: a yellow edge line along the through road (dashed) and BUS in it, read by the bus coming in
    for (let s = K.s0 + 3; s < K.s1 - 3; s += 3) H.strip('mark', F.p(s, sg * (K.road + 0.1)), F.p(s + 1.6, sg * (K.road + 0.1)), 0.15, yel);
    for (const s of sg > 0 ? [1080, 1098] : [1078, 1096]) { const d = sg > 0 ? [F.dx, F.dz] : [-F.dx, -F.dz]; zh2Text(H, 'BUS', F.p(s, sg * 5.25), d, 2.2, 0.55, yel); }
    for (let s = K.bay0; s < K.bay1; s += 0.6) H.strip('mark', F.p(s, sg * (K.bay - 0.35)), F.p(s + 0.3, sg * (K.bay - 0.65)), 0.1, yel); // the stop's yellow zigzag... kept to a hatch along the kerb
  }
  // the through road's edge lines (white, solid) and its middle (dashed)
  for (const sg of [-1, 1]) H.strip('mark', F.p(K.s0 - 2, sg * (K.road - 0.15)), F.p(K.s1 + 2, sg * (K.road - 0.15)), 0.12, wht);
  for (let s = K.s0; s < K.s1; s += 6) H.strip('mark', F.p(s, 0), F.p(s + 3, 0), 0.12, wht);
  H.cut(true);
  /* ---- the portals, the walls, the columns (solid, never fading) ---- */
  const conc = '#a9a69d', concD = '#8f8c84', glass = '#6f8792', mull = '#33373b';
  for (const [s0, s1] of [[K.s0, sA], [sB, K.s1]]) { const sm = (s0 + s1) / 2, y = yAt(sm) - 0.5, h = bot - y;
    add(P.box, sm, (K.open + K.west) / 2, y, K.west - K.open, wtop - y, s1 - s0, conc); solid(sm, (K.open + K.west) / 2, (K.west - K.open) / 2, (s1 - s0) / 2, y, bot);
    add(P.box, sm, (K.east - K.open) / 2, y, -K.open - K.east, wtop - y, s1 - s0, conc); solid(sm, (K.east - K.open) / 2, (-K.open - K.east) / 2, (s1 - s0) / 2, y, bot);
    for (const sg of [-1, 1]) for (const f of [s0, s1]) add(P.box, f, sg * (K.open + 0.12), y + 0.5, 0.24, h - 0.5, 0.24, concD); } // the opening's arrises
  // the terrace's side: concrete, posters in light boxes; the ETH's side: glass from the floor to the slab between steel mullions
  { const y = yAt((sA + sB) / 2) - 0.5; add(P.box, (sA + sB) / 2, (K.hw + K.west) / 2, y, K.west - K.hw, wtop - y, sB - sA, conc); solid((sA + sB) / 2, (K.hw + K.west) / 2, (K.west - K.hw) / 2, (sB - sA) / 2, y, bot);
    const posters = ['#d24d3a', '#2f6db3', '#f0c23a', '#3f9a6a', '#e8e2d6', '#8a4fa8', '#1f2a36', '#e07a2f'];
    for (let s = sA + 4; s < sB - 3; s += 7.5) { if (Math.abs(s - (sA + 4 + 15)) < 1) continue; const y1 = yAt(s) + K.platH;
      add(P.box, s, K.hw - 0.06, y1 + 0.7, 0.12, 2.0, 1.4, '#2b2e31'); add(P.box, s, K.hw - 0.13, y1 + 0.78, 0.04, 1.84, 1.24, pick(posters));
      add(P.box, s, K.hw - 0.14, y1 + 1.9, 0.03, 0.45, 1.1, '#f5f3ea'); } // its headline
    add(P.box, (sA + sB) / 2, K.hw - 0.05, yAt(sA) + 2.9, 0.1, 0.5, sB - sA, '#3b3f44'); // a band for the hall's name over the posters
    const ye = yAt((sA + sB) / 2) - 0.2; solid((sA + sB) / 2, (-K.hw + K.east) / 2, (K.hw + K.east) / 2 + 0.1, (sB - sA) / 2, ye, bot);
    add(P.box, (sA + sB) / 2, -K.hw - 0.2, ye, 0.5, 0.6 + K.platH, sB - sA, concD); // the glass's plinth
    for (let s = sA; s <= sB + 0.01; s += 2.5) add(P.box, s, -K.hw - 0.2, ye, 0.16, bot - ye, 0.12, mull);
    for (let s = sA; s < sB - 0.01; s += 2.5) { add(P.box, s + 1.25, -K.hw - 0.25, ye + 0.6 + K.platH, 0.06, bot - ye - 0.9 - K.platH, 2.38, glass); add(P.box, s + 1.25, -K.hw - 0.2, ye + 2.6, 0.1, 0.08, 2.4, mull); }
    // behind the glass: the ETH Link's lounge (warm light, a counter, people), seen through it
    for (let s = sA + 3; s < sB - 3; s += 6) { add(P.box, s, -K.hw - 0.55, ye + 2.2, 0.3, 0.2, 2.2, '#ffe3a8'); }
    // the edge over the glass up to the ETH's ground (its 2 m grid rounded the step into a slope behind the slab's end)
    const top = Math.max(K.top, ZH2.at(...F.p((K.s0 + K.s1) / 2, K.east - 4)) || K.top);
    add(P.box, (K.s0 + K.s1) / 2, K.east - 0.9, ye, 1.8, top + 0.02 - ye, K.s1 - K.s0 + 1, concD); }
  // columns along both platforms, by the walls
  for (const sg of [-1, 1]) for (let s = sA + 3.5; s < sB - 1; s += 7.5) { const y = yAt(s), [x, z] = F.p(s, sg * 9.9);
    T.add(P.box, x, y, z, yaw, 0.6, bot - y, 0.6, '#bdbab2'); c.addBox(x, z, 0.32, 0.32, yaw, 'pole', [y - 1, bot]); c.occAdd(x, z, 0.6); }
  /* ---- on the platforms: shelters' benches, departure boards, bins, people waiting ---- */
  const person = (s, l, y, yw, sit) => { const [x, z] = F.p(s, l), cl = pick(ZHC.cloth);
    if (sit) { T.add(P.box, x, y + 0.42, z, yw, 0.4, 0.14, 0.42, pick(['#2f3a4a', '#3a3836', '#5a4a3a'])); T.add(P.box, x, y + 0.45, z, yw, 0.42, 0.56, 0.26, cl, 0.06); T.add(P.ico, x, y + 1.15, z, R() * 3, 0.13, 0.15, 0.13, pick(ZHC.skin)); return; }
    T.add(P.box, x, y, z, yw, 0.36, 0.84, 0.22, pick(['#2f3a4a', '#3a3836', '#4b4f57', '#5a4a3a']), 0.05); T.add(P.box, x, y + 0.84, z, yw, 0.44, 0.62, 0.27, cl, 0.06);
    T.add(P.ico, x, y + 1.62, z, R() * 3, 0.12, 0.14, 0.12, pick(ZHC.skin)); };
  for (const sg of [-1, 1]) {
    const toBay = Math.atan2(-F.dz, F.dx) + (sg > 0 ? Math.PI : 0); // facing the bay
    // benches against the wall, a board at each end of the stop, bins
    for (let s = K.bay0 + 4; s < K.bay1 - 2; s += 9) { const y = yAt(s) + K.platH, l = sg * (K.hw - 0.6);
      add(P.box, s, l, y - 0.05, 0.5, 0.5, 2.4, '#9b978e'); add(P.box, s, l, y + 0.44, 0.56, 0.06, 2.5, '#8a6a48'); solid(s, l, 0.3, 1.25, y - 1, y + 1);
      if (R() < 0.8) person(s + rg(-0.8, 0.8), l, y, toBay, true); }
    for (const s of [K.bay0 + 1, K.bay1 - 1]) { const y = yAt(s) + K.platH, l = sg * (K.bay + 1.2);
      add(P.cyl8, s, l, y, 0.07, 2.6, 0.07, '#3a3d40'); add(P.box, s, l, y + 2.2, 0.16, 0.7, 1.5, '#1d2125'); add(P.box, s, l - sg * 0.09, y + 2.3, 0.02, 0.5, 1.3, '#ff9d2e');
      add(P.box, s, l + sg * 0.09, y + 2.3, 0.02, 0.5, 1.3, '#ff9d2e'); solid(s, l, 0.15, 0.15, y - 1, y + 3); }
    for (const s of [K.bay0 + 9, K.bay1 - 9]) { const y = yAt(s) + K.platH, [x, z] = F.p(s, sg * (K.bay + 2.2)); T.add(P.cyl8, x, y, z, 0, 0.25, 0.9, 0.25, '#4a5a4e'); }
    // people: a queue by the bus's doors, a few spread along the stop
    for (let n = 0; n < 9; n++) { const s = rg(K.bay0 + 2, K.bay1 - 2), l = sg * rg(K.bay + 0.8, K.hw - 1.4), y = yAt(s) + K.platH, [x, z] = F.p(s, l);
      if (!c.occFree(x, z, 0.5)) continue; person(s, l, y, toBay + rg(-0.6, 0.6) + (R() < 0.3 ? Math.PI / 2 : 0)); c.occAdd(x, z, 0.45); }
  }
  // the hall's light: strips along the ceiling over the bays and the road (lit things, so they shine at night too)
  /* ---- two VBZ buses at the stops: an articulated one going north on the ETH's side, a twelve-metre one going south ---- */
  zh2Bus(T, c, ...F.p(1089, -5.25), yAt(1089), yaw + Math.PI, 18.1);
  zh2Bus(T, c, ...F.p(1093, 5.25), yAt(1093), yaw, 12);
  /* ---- the terrace's slab over it all, fading as the car passes under it ---- */
  const FB = new Batch(), fadd = (pr, s, l, y, sx, sy, sz, cl, yw = yaw) => { const [x, z] = F.p(s, l); FB.add(pr, mkMat(x, y, z, yw, sx, sy, sz), col(cl)); };
  const sm = (K.s0 + K.s1) / 2, lm = (K.east + K.west) / 2, Ls = K.s1 - K.s0 + 1;
  fadd(P.box, sm, lm, bot, K.west - K.east, K.thick - 0.15, Ls, '#b5b2a9'); // its top a little under the paving (laid over it), or the paving's shadow flickered
  fadd(P.box, sm, lm, bot - 0.35, K.west - K.east - 0.4, 0.35, Ls - 0.6, '#9e9b93'); // the ceiling's coffer under it
  for (const l of [-7.8, -2.2, 2.2, 7.8]) fadd(P.box, sm, l, bot - 0.42, 0.35, 0.07, Ls - 8, '#fffaf0'); // light strips
  for (const s of [K.s0 + 0.3, K.s1 - 0.3]) fadd(P.box, s, 0, yAt(s) + 3.9, 2 * K.open, bot - yAt(s) - 3.9, 0.6, '#a9a69d'); // the portal's header over the opening
  // on the terrace: the slab's vents (grey boxes with louvres), long stone benches, the lamps, people crossing
  const vents = [[1068, 9], [1068, -6], [1083, 11.5], [1097, 9], [1097, -6], [1112, 11.5]];
  for (const [s, l] of vents) { fadd(P.box, s, l, K.top, 2.4, 0.9, 3.6, '#8e8f8d'); fadd(P.box, s, l, K.top + 0.9, 2.6, 0.08, 3.8, '#6d6e6c');
    for (let u = -1.4; u <= 1.41; u += 0.35) fadd(P.box, s + u, l + 1.21, K.top + 0.2, 0.03, 0.55, 0.12, '#4a4b4a'); }
  for (const [s, l, n] of [[1075, 4, 6], [1090, -2, 7], [1104, 4, 6]]) { fadd(P.box, s, l, K.top, 0.7, 0.45, n, '#c9c5bb'); fadd(P.box, s, l, K.top + 0.45, 0.74, 0.06, n + 0.04, '#7b5b40'); }
  for (let n = 0; n < 14; n++) { const s = rg(K.s0 + 2, K.s1 - 2), l = rg(K.east + 1, K.west - 1), cl = pick(ZHC.cloth), yw = R() * TAU;
    if (vents.some(([vs, vl]) => Math.abs(vs - s) < 2.6 && Math.abs(vl - l) < 2)) continue;
    fadd(P.box, s, l, K.top, 0.36, 0.84, 0.22, '#33373e', yw); fadd(P.box, s, l, K.top + 0.84, 0.44, 0.62, 0.27, cl, yw); fadd(P.ico, s, l, K.top + 1.62, 0.12, 0.14, 0.12, pick(ZHC.skin), yw); }
  const mat = MAT.vc.clone(); mat.transparent = true;
  const group = new THREE.Group(), body = new THREE.Mesh(FB.geometry(), mat); body.castShadow = true; body.receiveShadow = true; group.add(body);
  { const pos = [], uv = []; for (const [s, l] of [[K.s0 - 0.5, K.east], [K.s1 + 0.5, K.east], [K.s1 + 0.5, K.west], [K.s0 - 0.5, K.east], [K.s1 + 0.5, K.west], [K.s0 - 0.5, K.west]]) { const [x, z] = F.p(s, l); pos.push(x, K.top + 0.003, z); uv.push(x / 10, z / 10); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position.array, u = g.attributes.uv.array; for (let q = 0; q < p.length / 3; q += 3) { for (let k = 0; k < 3; k++) { const t = p[3 * q + 3 + k]; p[3 * q + 3 + k] = p[3 * q + 6 + k]; p[3 * q + 6 + k] = t; } for (let k = 0; k < 2; k++) { const t = u[2 * q + 2 + k]; u[2 * q + 2 + k] = u[2 * q + 4 + k]; u[2 * q + 4 + k] = t; } } g.computeVertexNormals(); } // turned face up: its uvs with it (the slabs ran skewed into long planks)
    const tm = zh2ConcMat(ZH2P.slab); tm.transparent = true; const top = new THREE.Mesh(g, tm); top.receiveShadow = true; group.add(top); var topMat = tm; }
  c.W.group.add(group);
  const ia = (st.project(...F.p(K.s0, 0)) || { i: 0 }).i, ib = (st.project(...F.p(K.s1, 0)) || { i: 0 }).i;
  c.W.decks.push({ hall: true, group, mats: [mat, topMat], a: ia, b: ib, u0: ia, u1: ib, ymin: K.top, k: 1 });
  c.W.hall = [].concat(c.W.hall || [], { a: ia, b: ib, ear: 10 }); // the echo comes in 20 m before the hall, as the cut's walls close in (the gloom only inside)
  // the replay's trackside camera inside the hall (RV.tvFixed): under the ceiling near the way out, a little right of the
  // middle, filming the car from the cut (from tv[0] m) in through the portal, along the bays and out under it (to tv[1])
  { const T = ZH2K.tv, [x, z] = F.p(T.s, T.l), at = (s) => (st.project(...F.p(s, 0)) || { i: -1 }).i;
    (c.W.tvSpots || (c.W.tvSpots = [])).push({ a: at(T.from), b: at(T.to), p: [x, bot - T.down, z], solid: true }); }
  // the cut's walls after the hall: faced in concrete, ivy hanging over them in runs, a hedge along the top (before it: zh2PolyUp)
  zh2LaneFace(c, T, LN, yAt, (s) => s < K.s1 + 0.5, R);
  // the Alumni Pavillon (OSM "ETH MM C 78.1", which zh2City draws as glass under a green roof): skylights on its roof (the
  // bicycles along its east side: zh2PolyUp)
  { const at = ZH2.at, PV = [[168.9, -396.3], [163.1, -414.4], [152.9, -411.1], [153.6, -409.1], [158.8, -393]], g = PV.map(q => at(q[0], q[1]));
    const y1 = Math.max(Math.min(...g) + 4.2, Math.max(...g) + 3), [ax, az] = PV[0], [bx, bz] = PV[1], Le = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / Le, tz = (bz - az) / Le;
    let nx = tz, nz = -tx; if (nx * (159.5 - ax) + nz * (-404.8 - az) > 0) { nx = -nx; nz = -nz; }
    const Q = (u, v) => [ax + tx * u + nx * v, az + tz * u + nz * v], wy = Math.atan2(tx, tz);
    for (const u of [0.2, 0.4, 0.6, 0.8]) for (const v of [-3, -7.6]) { const [x, z] = Q(u * Le, v); // skylights: a kerb, a glazed box, its frame
      T.add(P.box, x, y1, z, wy, 2.6, 0.18, 1.9, '#cfccc4'); T.add(P.box, x, y1 + 0.18, z, wy, 2.3, 0.5, 1.6, '#8fb0bf', 0.03); T.add(P.box, x, y1 + 0.68, z, wy, 2.4, 0.05, 1.7, '#7f9fae', 0.02); T.add(P.box, x, y1 + 0.73, z, wy, 0.08, 0.03, 1.7, '#d9dfe1'); } }
  ZH2.link = { F, yAt, e };
}
// Künstlergasse (ZH2.LANES.list[1]) and the hairpin at its end onto Seilergraben (ZH2RB), widened and cut clean (ZH2's wide, side
// and cut): its floor paved from wall to wall (the apron's 4.5 m left grass and rock between the road and the walls), from the
// floor's edges at the lane's end easing back to the apron over ZH2KG.ease m; on the widened inside of the hairpin a granite kerb
// and a raised pavement (side's walk, as zh2Exit's) where no wall stands and no street opens off it; its walls (zh2RbWalls)
const ZH2KG = { ease: 24, mouth: 3.2 };
function zh2Kunst(c, H) {
  const C = ZH2.LANES.list[1], ln = ZH2.line, S1 = C.s1 + ZH2KG.ease, { T, gy, surfAt } = H;
  const half = (s, sd) => { if (s <= C.s1) return C.edge(s, sd); const u = Math.min(1, (s - C.s1) / ZH2KG.ease), e = u * u * (3 - 2 * u); return C.edge(C.s1, sd) + (ZH2C.apron - C.edge(C.s1, sd)) * e; };
  const Q = (s, l) => { const [x, z, dx, dz] = ln.fr(s); return [x - dz * l, z + dx * l]; };
  // the pavements first: where they go is read from the raster as OpenStreetMap left it (a street or the parking aisle opening off
  // the inside: none; on the outside nor a paved way into the garden, nor where OSM's own pavement comes out from under the road)
  const Fc = zh2RbFace(C), walk = [];
  for (const sd of [1, -1]) for (let s = C.s0; s < C.s1; s += 1) { const k = s - C.s0, w0 = C.walk(s, sd), w1 = C.walk(s + 1, sd); if (Math.min(w0, w1) < 0.6 || Fc[sd].T[k] === Fc[sd].T[k] || Fc[sd].T[k + 1] === Fc[sd].T[k + 1]) continue;
    const e0 = C.edge(s, sd), e1 = C.edge(s + 1, sd), m = [0.5, 1].some(u => { const [x, z] = Q(s + u, sd * ((e0 + e1) / 2 + ZH2KG.mouth)), f = surfAt(x, z); return f === 1 || sd < 0 && f === 2; });
    if (!m) walk.push([s, e0, e1, w0, w1, sd]); }
  for (let s = C.s0 + 6; s < S1; s += 1) { const a0 = half(s, -1), a1 = half(s + 1, -1), b0 = half(s, 1), b1 = half(s + 1, 1);
    H.drape('asphalt', [Q(s, -a0), Q(s + 1, -a1), Q(s + 1, b1), Q(s, b0)]);
    for (let l = -a0 + 0.5; l < b0; l += 0.5) H.setAt(...Q(s + 0.5, l), 1); }
  for (const [s, e0, e1, w0, w1, sd] of walk) { const a0 = Q(s, sd * e0), a1 = Q(s + 1, sd * e1), b0 = Q(s, sd * (e0 + w0)), b1 = Q(s + 1, sd * (e1 + w1));
    H.drape('side', [a0, a1, b1, b0]); zh2Kerb(T, gy, a0, a1);
    for (let u = 0.25; u < 1; u += 0.5) for (let v = 0.15; v < 1; v += 0.25) { const [x, z] = Q(s + u, sd * (e0 + (e1 - e0) * u + v * (w0 + (w1 - w0) * u))); H.setAt(x, z, 2); } }
  ZH2.rbWalk = walk; // for its planting (zh2RbGreen) and the hedge behind the outside one (zh2RbWalls)
  zh2RbWalls(c, H, C, walk);
}
// the walls of a lane that stand on its floor's edge (zh2RbFace), one mesh: per run, a concrete face from under the floor up to its
// top, a coping, a hedge along the top (ZH2RB.wall.hedge), the top deck m deep in lawn (a mesh of its own), the back faced down to
// the ground behind, the ends closed; a shadow joint along the foot, the formwork's joints, ivy hanging over it in runs (own
// random numbers, wall.seed). Nothing in it fades or moves: drawn once, in MAT.vc (the lawn in zh2LawnMat)
function zh2RbWalls(c, H, C, walk) {
  const A = ZH2RB.wall, Fc = zh2RbFace(C), ln = ZH2.line, at = ZH2.at, T0 = H.T, R = mulberry32(A.seed), rg = (a, b) => a + (b - a) * R(), N = Fc[1].F.length;
  const pos = [], nor = [], cl = [], lp = [], luv = [], ivy = ['#2f4a24', '#3a5a2a', '#2a3f22', '#456b30'];
  const conc = col('#a4a198'), cope = col('#b5b2a9'), joint = col('#6f6c66'), back = col('#8f8b80'), hedges = ['#3b5a2c', '#36542a', '#41612f', '#3d5d2b'].map(col);
  // a triangle facing out (hint: a vector it should face along), its colour
  const tri = (a, b, d, hint, q) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { const t = b; b = d; d = t; nx = -nx; ny = -ny; nz = -nz; }
    const L = Math.hypot(nx, ny, nz) || 1; for (const p of [a, b, d]) { pos.push(p[0], p[1], p[2]); nor.push(nx / L, ny / L, nz / L); const c2 = p[3] || q; cl.push(c2.r, c2.g, c2.b); } };
  const quad = (a, b, d, e, hint, q) => { tri(a, b, d, hint, q); tri(a, d, e, hint, q); };
  for (const sd of [-1, 1]) { const { F, h, T, B } = Fc[sd];
    // the runs of metres with a wall
    for (let k = 0; k < N; k++) { if (T[k] !== T[k]) continue; let j = k; while (j + 1 < N && T[j + 1] === T[j + 1]) j++; if (j - k < 2) { k = j; continue; }
      const S = []; for (let q = k; q <= j; q++) { const s = C.s0 + q, [x, z, dx, dz] = ln.fr(s), nx = -dz * sd, nz = dx * sd;
        const p = (l, y, c2) => [x + nx * l, y, z + nz * l, c2];
        const D = F[q] + B[q]; let g = 1e9; for (let l = D; l <= D + 1.01; l += 0.5) { const y = at(x + nx * l, z + nz * l); if (y === y) g = Math.min(g, y); }
        S.push({ s, x, z, dx, dz, nx, nz, p, F: F[q], D, h: h[q], T: T[q], g: g < 1e8 ? g : T[q], hh: rg(A.h[0], A.h[1]) }); }
      for (let q = 1; q + 1 < S.length; q++) S[q].hs = (S[q - 1].hh + S[q].hh * 2 + S[q + 1].hh) / 4; S[0].hs = S[0].hh; S[S.length - 1].hs = S[S.length - 1].hh;
      let run = 0;
      for (let q = 0; q + 1 < S.length; q++) { const a = S[q], b = S[q + 1], inw = [-(a.nx + b.nx) / 2, 0, -(a.nz + b.nz) / 2], up = [0, 1, 0], outw = [-inw[0], 0, -inw[2]];
        const yb = (o) => o.h - 0.4, ya = a.T, yB = b.T;
        quad(a.p(a.F, yb(a), conc), b.p(b.F, yb(b), conc), b.p(b.F, yB, conc), a.p(a.F, ya, conc), inw, conc); // the face
        quad(a.p(a.F - 0.012, a.h + 0.06), b.p(b.F - 0.012, b.h + 0.06), b.p(b.F - 0.012, b.h + 0.15), a.p(a.F - 0.012, a.h + 0.15), inw, joint); // the joint at its foot
        quad(a.p(a.F - 0.06, ya - 0.06), b.p(b.F - 0.06, yB - 0.06), b.p(b.F - 0.06, yB + 0.1), a.p(a.F - 0.06, ya + 0.1), inw, cope); // the coping: its front
        quad(a.p(a.F - 0.06, ya + 0.1), b.p(b.F - 0.06, yB + 0.1), b.p(b.F + 0.45, yB + 0.1), a.p(a.F + 0.45, ya + 0.1), up, cope); // its top
        quad(a.p(a.F + 0.45, ya + 0.1), b.p(b.F + 0.45, yB + 0.1), b.p(b.F + 0.45, yB), a.p(a.F + 0.45, ya), outw, cope); // its back
        const [h0, h1] = A.hedge, ca = hedges[q % hedges.length], cb = hedges[(q + 1) % hedges.length]; // the hedge
        quad(a.p(a.F + h0, ya, ca), b.p(b.F + h0, yB, cb), b.p(b.F + h0, yB + b.hs, cb), a.p(a.F + h0, ya + a.hs, ca), inw, ca);
        quad(a.p(a.F + h0, ya + a.hs, ca), b.p(b.F + h0, yB + b.hs, cb), b.p(b.F + h1, yB + b.hs - 0.05, cb), a.p(a.F + h1, ya + a.hs - 0.05, ca), up, ca);
        quad(a.p(a.F + h1, ya + a.hs - 0.05, ca), b.p(b.F + h1, yB + b.hs - 0.05, cb), b.p(b.F + h1, yB, cb), a.p(a.F + h1, ya, ca), outw, ca);
        // the back: down to the ground behind where it lies lower
        if (Math.min(a.g, b.g) < Math.min(ya, yB) - 0.05) quad(a.p(a.D, ya), b.p(b.D, yB), b.p(b.D, Math.min(yB, b.g) - 0.3), a.p(a.D, Math.min(ya, a.g) - 0.3), outw, back);
        // the lawn on top, from the coping's back to the deck's
        { const L = [a.p(a.F + 0.45, ya + 0.02), b.p(b.F + 0.45, yB + 0.02), b.p(b.D, yB + 0.02), a.p(a.D, ya + 0.02)];
          for (const t of [[0, 1, 2], [0, 2, 3]]) for (const i of t) { lp.push(L[i][0], L[i][1], L[i][2]); luv.push(L[i][0] / 7, L[i][2] / 7); } }
        // the formwork's joints every 6 m, ivy over the top in runs
        const wy = Math.atan2(a.dx + b.dx, a.dz + b.dz), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, l0 = (a.F + b.F) / 2, top = (ya + yB) / 2, hf = (a.h + b.h) / 2;
        if (Math.round(a.s) % 6 === 0) T0.add(P.box, mx + nx * (l0 - 0.01), hf + 0.1, mz + nz * (l0 - 0.01), wy, 0.03, top - hf - 0.1, 0.05, '#8d8a83');
        if (run <= 0 && R() < 0.12) run = Math.floor(rg(3, 9));
        if (run > 0) { run--; const f = rg(0.35, 0.9); T0.add(P.box, mx + nx * (l0 - 0.05), top + 0.1 - (top - hf) * f, mz + nz * (l0 - 0.05), wy, 0.12, (top - hf) * f, 1.15, ivy[Math.floor(R() * 4)], 0.08); }
      }
      // the ends: closed across the wall's body
      for (const [o, dir] of [[S[0], -1], [S[S.length - 1], 1]]) { const hint = [o.dx * dir, 0, o.dz * dir];
        quad(o.p(o.F - 0.06, o.h - 0.4), o.p(o.D, o.h - 0.4), o.p(o.D, o.T + 0.02), o.p(o.F - 0.06, o.T + 0.1), hint, conc);
        quad(o.p(o.F + A.hedge[0], o.T), o.p(o.F + A.hedge[1], o.T), o.p(o.F + A.hedge[1], o.T + o.hs - 0.05), o.p(o.F + A.hedge[0], o.T + o.hs), hint, hedges[0]); }
      k = j; } }
  // the hedge behind the outside pavement (ZH2.LANES' out), on the ground, the garden behind it: in runs of the pavement's metres
  // where nothing paved (a street or a pavement; the garden's gravel paths run on behind it) meets its back, none under OS.run m; solid
  const OS = A.out, bk = (e, w) => e + w + OS.gap, hedgeOK = (s, e, w) => [0.5, 1.2].every(v => { const [x, z, dx, dz] = ln.fr(s + 0.5), l = -(bk(e, w) + v), f = H.surfAt(x - dz * l, z + dx * l); return f !== 1 && f !== 2; });
  const ow = (walk || []).filter(r => r[5] < 0 && hedgeOK(r[0], (r[1] + r[2]) / 2, (r[3] + r[4]) / 2));
  for (let i = 0; i < ow.length; i++) { let j = i; while (j + 1 < ow.length && ow[j + 1][0] === ow[j][0] + 1) j++; if (ow[j][0] - ow[i][0] + 1 < OS.run) { i = j; continue; }
    const S = []; for (let q = i; q <= j + 1; q++) { const r = ow[Math.min(q, j)], s = q <= j ? r[0] : r[0] + 1, e = q <= j ? r[1] : r[2], w = q <= j ? r[3] : r[4], [x, z, dx, dz] = ln.fr(s), nx = dz, nz = -dx; // the line's left: (dz, -dx)
      const l0 = bk(e, w), p = (l, dy, c2) => { const px = x + nx * l, pz = z + nz * l; return [px, H.gy(px, pz) + dy, pz, c2]; };
      S.push({ s, x, z, dx, dz, nx, nz, l0, p, hs: rg(OS.h[0], OS.h[1]) }); }
    for (let q = 1; q + 1 < S.length; q++) S[q].hm = (S[q - 1].hs + S[q].hs * 2 + S[q + 1].hs) / 4; S[0].hm = S[0].hs; S[S.length - 1].hm = S[S.length - 1].hs;
    for (let q = 0; q + 1 < S.length; q++) { const a = S[q], b = S[q + 1], inw = [-(a.nx + b.nx) / 2, 0, -(a.nz + b.nz) / 2], outw = [-inw[0], 0, -inw[2]], up = [0, 1, 0], ca = hedges[(q + i) % hedges.length], cb = hedges[(q + i + 1) % hedges.length];
      const a0 = a.l0, a1 = a.l0 + OS.d, b0 = b.l0, b1 = b.l0 + OS.d;
      quad(a.p(a0, -0.2, ca), b.p(b0, -0.2, cb), b.p(b0, b.hm, cb), a.p(a0, a.hm, ca), inw, ca);
      quad(a.p(a0, a.hm, ca), b.p(b0, b.hm, cb), b.p(b1, b.hm - 0.06, cb), a.p(a1, a.hm - 0.06, ca), up, ca);
      quad(a.p(a1, a.hm - 0.06, ca), b.p(b1, b.hm - 0.06, cb), b.p(b1, -0.2, cb), a.p(a1, -0.2, ca), outw, ca);
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, lm = (a0 + b0) / 2 + OS.d / 2;
      c.addBox(mx + nx * lm, mz + nz * lm, OS.d / 2, 0.55, Math.atan2(a.dx + b.dx, a.dz + b.dz), 'wall'); }
    for (const [o, dir] of [[S[0], -1], [S[S.length - 1], 1]]) quad(o.p(o.l0, -0.2), o.p(o.l0 + OS.d, -0.2), o.p(o.l0 + OS.d, o.hm - 0.06), o.p(o.l0, o.hm), [o.dx * dir, 0, o.dz * dir], hedges[0]);
    i = j; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, MAT.vc); m.castShadow = true; m.receiveShadow = true; c.W.group.add(m);
  if (lp.length) { const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); gl.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2)); gl.computeVertexNormals(); gl.computeBoundingSphere();
    const ml = new THREE.Mesh(gl, zh2LawnMat()); ml.receiveShadow = true; c.W.group.add(ml); }
  ZH2.rbWalls = pos.length / 9;
}
// Seilergraben's east side (ZH2SG): the wall up to Hirschengraben, the raised pavement at its foot, the steps by the crossing. The
// wall is one mesh in MAT.vc (as zh2RbWalls'): per metre along ref a concrete face from under the pavement to its top, a shadow
// joint over the pavement, a coping, the back down to the pavement behind where it stands over it (a parapet), the ends closed;
// formwork joints every 3 m; a steel railing on it where the pavement behind is flush with it; solid, a box every 2 m. The
// steps are boxes in the survey's stone, a dark line on each nose, a handrail on the back wall
function zh2SgWall(c, H) {
  const A = ZH2SG, St = A.stair, F = A.flight, { T, drape, gy } = H, K = ZH2S.kerb, lo = A.yLo, hi = A.yHi; if (!A.hi) return;
  const pos = [], nor = [], cl = [], conc = col('#c4beb1'), cope = col('#d2cdc1'), joint = col('#77736c'), steel = '#3d4144';
  const tri = (a, b, d, hint, q) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { const t = b; b = d; d = t; nx = -nx; ny = -ny; nz = -nz; }
    const L = Math.hypot(nx, ny, nz) || 1; for (const p of [a, b, d]) { pos.push(p[0], p[1], p[2]); nor.push(nx / L, ny / L, nz / L); cl.push(q.r, q.g, q.b); } };
  const quad = (a, b, d, e, hint, q) => { tri(a, b, d, hint, q); tri(a, d, e, hint, q); };
  const R2 = (s, off) => zh2Ref(A.ref, s, off), yawAt = (s) => { const q = R2(s, 0); return Math.atan2(q.ux, q.uz); };
  // a run of wall from s0 to s1, its face fo m out, its top top(s), the ground behind it back(s); o.rail: a railing on it up to there
  const run = (s0, s1, fo, top, back, o = {}) => {
    const n = Math.max(1, Math.ceil(s1 - s0)), S = [], f1 = fo + A.thick;
    for (let k = 0; k <= n; k++) { const s = s0 + (s1 - s0) * k / n, q = R2(s, 0); S.push({ s, ux: q.ux, uz: q.uz, t: top(s), b: back(s), f: lo(s) }); }
    const p = (e, off, y) => { const q = R2(e.s, off); return [q.x, y, q.z]; };
    for (let k = 0; k < n; k++) { const a = S[k], b = S[k + 1], inw = [(a.uz + b.uz) / 2, 0, -(a.ux + b.ux) / 2], outw = [-inw[0], 0, -inw[2]], up = [0, 1, 0];
      quad(p(a, fo, a.f - 0.3), p(b, fo, b.f - 0.3), p(b, fo, b.t), p(a, fo, a.t), inw, conc); // the face
      quad(p(a, fo - 0.012, a.f + 0.15), p(b, fo - 0.012, b.f + 0.15), p(b, fo - 0.012, b.f + 0.24), p(a, fo - 0.012, a.f + 0.24), inw, joint); // the joint over the pavement
      quad(p(a, fo - 0.05, a.t - 0.06), p(b, fo - 0.05, b.t - 0.06), p(b, fo - 0.05, b.t + 0.08), p(a, fo - 0.05, a.t + 0.08), inw, cope); // the coping: its front
      quad(p(a, fo - 0.05, a.t + 0.08), p(b, fo - 0.05, b.t + 0.08), p(b, f1 + 0.05, b.t + 0.08), p(a, f1 + 0.05, a.t + 0.08), up, cope); // its top
      quad(p(a, f1 + 0.05, a.t + 0.08), p(b, f1 + 0.05, b.t + 0.08), p(b, f1 + 0.05, b.t - 0.06), p(a, f1 + 0.05, a.t - 0.06), outw, cope); // its back
      if (Math.max(a.t - a.b, b.t - b.b) > 0.1) quad(p(a, f1, a.t - 0.06), p(b, f1, b.t - 0.06), p(b, f1, b.b - 0.2), p(a, f1, a.b - 0.2), outw, conc); // the back, down to the ground behind
      if (Math.floor(a.s / 3) !== Math.floor(b.s / 3)) { const sj = Math.floor(b.s / 3) * 3, q = R2(sj, fo - 0.01); T.add(P.box, q.x, lo(sj) + 0.3, q.z, yawAt(sj), 0.03, top(sj) - lo(sj) - 0.38, 0.04, '#8e8a82'); } } // formwork joints
    for (const [e, dir] of [[S[0], -1], [S[n], 1]]) quad(p(e, fo - 0.05, e.f - 0.3), p(e, f1 + 0.05, e.f - 0.3), p(e, f1 + 0.05, e.t + 0.08), p(e, fo - 0.05, e.t + 0.08), [e.ux * dir, 0, e.uz * dir], conc); // the ends
    for (let s = s0; s < s1 - 0.01; s += 2) { const s2 = Math.min(s1, s + 2), q = R2((s + s2) / 2, fo + A.thick / 2); c.addBox(q.x, q.z, A.thick / 2, (s2 - s) / 2, Math.atan2(q.ux, q.uz), 'wall'); }
    if (o.rail) { const r1 = Math.min(s1, o.rail), m = Math.max(1, Math.round((r1 - s0 - 0.3) / 1.6)), fr = f1 - 0.12; // posts, a top rail and a middle one
      for (let k = 0; k <= m; k++) { const s = s0 + 0.15 + (r1 - s0 - 0.3) * k / m, q = R2(s, fr); T.add(P.box, q.x, top(s) + 0.08, q.z, yawAt(s), 0.05, 1.0, 0.05, steel); }
      for (let s = s0 + 0.15; s < r1 - 0.2; s += 2) { const s2 = Math.min(r1 - 0.15, s + 2), sm = (s + s2) / 2, q = R2(sm, fr), t = top(sm);
        for (const h of [0.55, 1.05]) T.add(P.box, q.x, t + 0.08 + h - 0.025, q.z, yawAt(sm), 0.045, 0.05, s2 - s + 0.02, steel); } }
  };
  const hiT = (d) => (s) => hi(s) + d;
  run(A.s0, St.bot, St.side, hiT(A.cap), (s) => s < St.top ? hi(s) : lo(s), { rail: St.top }); // from the Rechberg to the steps, then beside the flight
  run(St.top, St.s1, St.back, hiT(A.par), hi); // behind the flight and its foot
  run(St.s1, A.s1, zh2SgFace(St.s1), hiT(A.par), hi); // north of the steps, a parapet over Hirschengraben's pavement
  { const f0 = zh2SgFace(St.s1) + A.thick, f1 = St.back + A.thick, q = R2(St.s1 + A.thick / 2, (f0 + f1) / 2), y0 = lo(St.s1) - 0.3, y1 = hi(St.s1) + A.par + 0.08; // the return at the steps' foot
    T.add(P.box, q.x, y0, q.z, yawAt(St.s1), f1 - f0 + 0.04, y1 - y0, A.thick, '#c4beb1'); c.addBox(q.x, q.z, (f1 - f0) / 2, A.thick / 2, yawAt(St.s1), 'wall'); }
  // the flight: n steps from bot up to top, between the side wall and the back wall, a dark line on each nose; a handrail on the back wall
  { const u0 = St.side + A.thick, u1 = St.back, w = u1 - u0, um = (u0 + u1) / 2;
    for (let k = 1; k <= F.n; k++) { const sa = St.bot - k * F.tr, sb = sa + F.tr, sm = (sa + sb) / 2, y = F.loB + k * F.dh, y0 = Math.min(lo(sm), F.loB) - 0.25, q = R2(sm, um), qn = R2(sb - 0.025, um);
      T.add(P.box, q.x, y0, q.z, yawAt(sm), w, y - y0, F.tr + 0.01, ZH2V.stairs); T.add(P.box, qn.x, y - 0.035, qn.z, yawAt(sb), w, 0.04, 0.05, ZH2V.riser); }
    const a = R2(St.top, u1 - 0.08), b = R2(St.bot, u1 - 0.08), ya = F.hiT + 0.9, yb = F.loB + F.dh + 0.9, L = Math.hypot(b.x - a.x, b.z - a.z);
    T.add(P.box, (a.x + b.x) / 2, (ya + yb) / 2 - 0.025, (a.z + b.z) / 2, yawAt((St.top + St.bot) / 2), 0.05, 0.05, Math.hypot(L, ya - yb), steel, 0, Math.atan2(ya - yb, L)); }
  // the pavement at the wall's foot: raised behind Seilergraben's kerb (the ground layers' side), the kerb lowered at the crossings
  { const pb = (s) => s < St.s0 ? zh2SgFace(s) : s < St.bot ? St.side : s < St.s1 ? St.back : zh2SgFace(s), low = (s) => A.low.some(([a, b]) => s >= a && s <= b);
    const cuts = [St.s0, St.bot, St.s1, ...A.low.flat()].filter(v => v > A.s0 && v < A.s1), br = []; for (let s = A.s0; s <= A.s1; s++) br.push(s); br.push(...cuts); br.sort((a, b) => a - b);
    for (let k = 0; k + 1 < br.length; k++) { const a = br[k], b = br[k + 1]; if (b - a < 0.05) continue; const m = (a + b) / 2, ka = zh2Lerp(A.ks, a), kb = zh2Lerp(A.ks, b), P0 = R2(a, ka), P1 = R2(b, kb), e = pb(m);
      if (!low(m)) { const P2 = R2(b, e), P3 = R2(a, e); drape('side', [[P0.x, P0.z], [P1.x, P1.z], [P2.x, P2.z], [P3.x, P3.z]]); }
      zh2Kerb(T, gy, [P0.x, P0.z], [P1.x, P1.z], low(m) ? 0.03 : K.up); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, MAT.vc); m.castShadow = true; m.receiveShadow = true; c.W.group.add(m);
  ZH2.sgWall = pos.length / 9;
}
// Seilergraben's traffic lights (2026-12-13; where OpenStreetMap has traffic_signals, at the crossings the survey and ZH2L draw):
// the Rechberg's crossing over Seilergraben's mouth, the crossing at the steps, the Mühlegasse junction (zh2Signals). A pole: `at`
// [ref, s, off] on ZH2L's reference lines (S Seilergraben, M Mühlegasse), set `behind` m behind the survey's nearest kerb within
// `snap` m (else where it says), or `xz` [x, z] as it is (its heads still turn by `at`); `arm` [off, [off, ...]]: a white mast
// whose arm reaches over the lanes to that off, a signal hanging over each lane at those offs. A head: [kind, faces, group]: v a
// signal (red, amber, green), p a pedestrians' (red, green), b an amber blinker for traffic turning across a crossing, k a push
// button; faces +s, -s, +o, -o along its reference line. Each group follows its junction's plan on the set pieces' clock
// (worksTime: replays and online races agree): [t0, state] over T s, shifted by `at` s; states r, a, g and ra (red and amber
// before green, as in Switzerland) for v, r and g for p, f (flashing) and o (off) for b. The lamps are one instanced mesh, unlit
// (they glow at night too); poles, heads, visors and buttons are batched; the poles are colliders.
const ZH2SIG = { seed: 6169, snap: 3, behind: 0.55, h: 3.7, mast: 6.3, armY: 5.75,
  poles: [
    { at: ['S', 5.1, -7.3], heads: [['v', '+s', 'R.v'], ['p', '+o', 'R.p'], ['k', '-o']] }, // the Rechberg: southbound, and the crossing
    { at: ['S', 2.5, 10.4], xz: [231.4, -15.9], heads: [['v', '-s', 'R.v'], ['p', '-o', 'R.p'], ['k', '+o']] }, // the island's tip: the route's own
    { at: ['S', 114.6, 9.4], arm: [3.6, [7.6, 4.6]], heads: [['v', '-s', 'X.v'], ['p', '-o', 'X.p'], ['k', '+o']] }, // the steps: northbound (the route)
    { at: ['S', 121.9, -6.8], arm: [-2.6, [-4.6]], heads: [['v', '+s', 'X.v'], ['p', '+o', 'X.p'], ['k', '-o']] }, // southbound
    { at: ['S', 186.2, 9.2], arm: [3.0, [7.0, 4.1]], heads: [['v', '-s', 'J.n']] }, // Mühlegasse: northbound, straight on and left (the route)
    { at: ['S', 212.7, -6.8], heads: [['v', '+s', 'J.s'], ['p', '+o', 'J.pn'], ['k', '-o']] }, // southbound, and the crossing north of it
    { at: ['S', 212.7, 9.2], heads: [['v', '-s', 'J.n'], ['p', '-o', 'J.pn'], ['k', '+o']] },
    { at: ['M', 4.6, 5.2], heads: [['b', '-s', 'J.bm'], ['p', '-o', 'J.pm'], ['k', '+o']] }, // into Mühlegasse: the crossing's blinker
    { at: ['M', 10.2, -5.2], heads: [['v', '+s', 'J.m'], ['p', '+o', 'J.pm'], ['k', '-o']] }, // Mühlegasse, eastbound
    // the crossing by the Coop (ZH2CX; B the bridge's way west, Q the Bahnhofquai's south)
    { at: ['B', 12.6, -4], xz: [-162.6, -421.2], arm: [2.8, [-1.6, 1.4]], heads: [['v', '-s', 'C.b'], ['p', '+o', 'C.pb'], ['k', '-o']] }, // off the bridge (the route)
    { at: ['B', 15.4, 18.6], xz: [-162.2, -444.2], heads: [['p', '-o', 'C.pb'], ['k', '+o']] }, // the bridge's zebra, north end
    { at: ['B', 64, 2], xz: [-214.2, -419.4], heads: [['v', '+s', 'C.w'], ['k', '-o']] }, // from the Bahnhofplatz
    { at: ['B', 37, 23.6], xz: [-187.2, -451.2], heads: [['v', '+o', 'C.w']] }, // from the north
    { at: ['Q', 79, -11.5], xz: [-167.4, -328.2], heads: [['v', '+s', 'C.q'], ['p', '+o', 'C.pq'], ['k', '-o']] }, // the Bahnhofquai's zebra, by the quay
    { at: ['Q', 88, 9.5], xz: [-189.2, -318.8], heads: [['p', '-o', 'C.pq'], ['k', '+o']] }, // and by the finish street
  ],
  plans: {
    R: { T: 56, at: 0, v: [[0, 'g'], [28, 'a'], [31, 'r'], [54.5, 'ra']], p: [[0, 'r'], [34, 'g'], [48, 'r']] },
    X: { T: 48, at: 17, v: [[0, 'g'], [26, 'a'], [29, 'r'], [46.5, 'ra']], p: [[0, 'r'], [31, 'g'], [41, 'r']] },
    J: { T: 64, at: 31, n: [[0, 'g'], [22, 'a'], [25, 'r'], [62.5, 'ra']], s: [[0, 'g'], [22, 'a'], [25, 'r'], [62.5, 'ra']],
      m: [[0, 'r'], [26.5, 'ra'], [28, 'g'], [40, 'a'], [43, 'r']], pn: [[0, 'r'], [46, 'g'], [58, 'r']],
      pm: [[0, 'r'], [3, 'g'], [17, 'r'], [46, 'g'], [58, 'r']], bm: [[0, 'o'], [3, 'f'], [17, 'o']] },
    C: { T: 60, at: 6, b: [[0, 'g'], [24, 'a'], [27, 'r'], [58.5, 'ra']], q: [[0, 'g'], [24, 'a'], [27, 'r'], [58.5, 'ra']], w: [[0, 'r'], [28.5, 'ra'], [30, 'g'], [42, 'a'], [45, 'r']], pb: [[0, 'r'], [30, 'g'], [52, 'r']], pq: [[0, 'r'], [30, 'g'], [52, 'r']] } },
  lit: { r: '#ff3a26', a: '#ffb020', g: '#34f0a0' }, dim: { r: '#3a1612', a: '#3a2c12', g: '#123026' },
  col: { pole: '#5d6266', white: '#e6e6e1', head: '#1b1d1f', button: '#f0c419', plate: '#2a2c2e' },
  // the heads: [width, height, depth, [lamp: colour, height over the foot, radius]...], their foot over the ground
  head: { v: [0.32, 0.96, 0.22, ['r', 0.8, 0.1], ['a', 0.48, 0.1], ['g', 0.16, 0.1]], p: [0.3, 0.62, 0.2, ['r', 0.45, 0.09], ['g', 0.15, 0.09]], b: [0.28, 0.34, 0.2, ['a', 0.17, 0.1]] },
  foot: { v: 2.5, p: 1.85, b: 2.55 } };
function zh2Signals(c, H) {
  const A = ZH2SIG, { T, gy } = H, W = c.W, C = A.col, refs = { S: ZH2SG.ref, M: ZH2L.refs.M, B: [[-150, -425], [-230, -425]], Q: [[-196, -405], [-178, -325], [-172, -290]] };
  const segs = []; for (const [, a] of ZH2_SV.kerb) for (let k = 0; k + 3 < a.length; k += 2) segs.push([a[k] / 10, a[k + 1] / 10, a[k + 2] / 10, a[k + 3] / 10]);
  // behind the nearest kerb, on the side away from the reference line (ox, oz: the way out to the pole)
  const snap = (x, z, ox, oz) => { let b = null, bd = A.snap;
    for (const [ax, az, bx, bz] of segs) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; const L = Math.sqrt(L2), sd = -dz * ox + dx * oz >= 0 ? 1 : -1; b = [px - dz / L * sd * A.behind, pz + dx / L * sd * A.behind]; } }
    return b || [x, z]; };
  const turn = (q, f) => { const y = Math.atan2(q.ux, q.uz); return f === '+s' ? y : f === '-s' ? y + Math.PI : f === '+o' ? y - Math.PI / 2 : y + Math.PI / 2; };
  const lamps = []; // { x, y, z, yaw, r, c: colour, k: kind, g: group }
  // a head at x, z (the pole's axis), its foot at y, facing yaw, `out` m in front of the axis
  const head = (x, y, z, yaw, k, g, out) => { const [w, h, d, ...ls] = A.head[k], fx = Math.sin(yaw), fz = Math.cos(yaw), cx = x + fx * (out + d / 2), cz = z + fz * (out + d / 2);
    T.add(P.box, cx, y, cz, yaw, w, h, d, C.head);
    for (const [cl, ly, r] of ls) { const f = out + d + 0.004; lamps.push({ x: x + fx * f, y: y + ly, z: z + fz * f, yaw, r, c: cl, k, g });
      T.add(P.box, x + fx * (out + d + 0.07), y + ly + r + 0.005, z + fz * (out + d + 0.07), yaw, r * 2.5, 0.025, 0.14, C.head); } }; // its visor
  const button = (x, y, z, yaw) => { const fx = Math.sin(yaw), fz = Math.cos(yaw); T.add(P.box, x + fx * 0.1, y + 0.92, z + fz * 0.1, yaw, 0.13, 0.25, 0.1, C.button); T.add(P.box, x + fx * 0.152, y + 1.0, z + fz * 0.152, yaw, 0.08, 0.09, 0.01, C.plate); };
  for (const p of A.poles) {
    const [rk, s, off] = p.at, ref = refs[rk], q = zh2Ref(ref, s, off), q0 = zh2Ref(ref, s, 0), sd = off >= 0 ? 1 : -1;
    const [x, z] = p.xz || snap(q.x, q.z, -q.uz * sd, q.ux * sd), g = gy(x, z), po = (x - q0.x) * -q0.uz + (z - q0.z) * q0.ux; // its own offset
    if (p.arm) { const [to, at] = p.arm, ds = Math.sign(to - po), dx = -q0.uz * ds, dz = q0.ux * ds, L = Math.abs(to - po), ya = Math.atan2(dx, dz), yA = g + A.armY;
      T.add(P.cyl8, x, g - 0.1, z, 0, 0.1, A.mast + 0.1, 0.1, C.white); T.add(P.cyl8, x, g + A.mast, z, 0, 0.115, 0.05, 0.115, C.white); // the mast, its cap
      T.add(P.box, x + dx * L / 2, yA - 0.07, z + dz * L / 2, ya, 0.11, 0.14, L + 0.1, C.white); // the arm
      for (const ho of at) { const u = Math.abs(ho - po), hx = x + dx * u, hz = z + dz * u, yaw = turn(q0, '-s' === p.heads[0][1] ? '-s' : '+s'), [, hh] = A.head.v;
        T.add(P.box, hx, yA - 0.2, hz, yaw, 0.06, 0.14, 0.06, C.head); head(hx - Math.sin(yaw) * 0.11, yA - 0.2 - hh, hz - Math.cos(yaw) * 0.11, yaw, 'v', p.heads[0][2], 0); } // hanging from it
      c.addCircle(x, z, 0.14, 'pole'); }
    else { T.add(P.cyl8, x, g - 0.1, z, 0, 0.065, A.h + 0.1, 0.065, C.pole); T.add(P.cyl8, x, g + A.h, z, 0, 0.075, 0.04, 0.075, C.pole); c.addCircle(x, z, 0.1, 'pole'); }
    for (const [k, f, grp] of p.heads) { const yaw = turn(q0, f); if (k === 'k') button(x, g, z, yaw); else head(x, g + A.foot[k], z, yaw, k, grp, 0.05); }
  }
  if (!lamps.length) return;
  // the lamps: discs facing out of their heads, lit or dim by the plans
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }), lamps.length), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const lit = {}, dim = {}; for (const k of 'rag') { lit[k] = new THREE.Color(A.lit[k]); dim[k] = new THREE.Color(A.dim[k]); }
  lamps.forEach((L, i) => { im.setMatrixAt(i, m4.compose(v.set(L.x, L.y, L.z), qt.setFromEuler(e.set(0, L.yaw, 0)), sc.set(L.r, L.r, 1))); im.setColorAt(i, dim[L.c]); });
  im.name = 'zh2:signals'; W.group.add(im);
  const groups = {}; lamps.forEach((L, i) => (groups[L.g] || (groups[L.g] = [])).push(i));
  const state = (g, t) => { const [j, k] = g.split('.'), P = A.plans[j], seq = P[k], u = ((t + P.at) % P.T + P.T) % P.T; let s = seq[0][1]; for (const [t0, w] of seq) if (u >= t0) s = w; return s === 'f' ? ((t % 1) + 1) % 1 < 0.5 ? 'f1' : 'o' : s; };
  const last = {}, show = (t) => { let ch = false;
    for (const g in groups) { const s = state(g, t); if (last[g] === s) continue; last[g] = s; ch = true;
      for (const i of groups[g]) { const L = lamps[i]; im.setColorAt(i, (L.k === 'b' ? s === 'f1' : s.includes(L.c)) ? lit[L.c] : dim[L.c]); } }
    if (ch) im.instanceColor.needsUpdate = true; };
  show(0); (W.steps || (W.steps = [])).push(() => show(worksTime()));
  ZH2.signals = { poles: A.poles.length, lamps: lamps.length };
}
// Seilergraben dressed (zh2SgDress, 2026-12-13): the empty bays on Hirschengraben filled with parked cars (park: the share of
// bays taken), people waiting at the lights' crossings (wait: how many at each end) and walking the pavements of Seilergraben
// and Mühlegasse (walk: a try every `every` m a side, a person with p, `in` m behind the kerb; pair: two side by side), a bin by
// some of the lights. Its own random numbers (seed), after the lights; people are scenery only (no colliders).
const ZH2SGD = { seed: 6168, park: 0.85, wait: [1, 3], bins: 0.6,
  walk: { every: 6.5, p: 0.5, pair: 0.25, in: [0.6, 1.5], S: [[8, 206, -1], [8, 206, 1]], M: [[14, 80, -1], [14, 80, 1]] } };
function zh2SgDress(c, H) {
  const D = ZH2SGD, { T, Z, gy, ok } = H, R = () => c.R.f(), rg = (a, b) => a + (b - a) * R(), refs = { S: ZH2SG.ref, M: ZH2L.refs.M };
  const q = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, q)) { if (o.y0 !== undefined && (y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const segs = []; for (const [, a] of ZH2_SV.kerb) for (let k = 0; k + 3 < a.length; k += 2) segs.push([a[k] / 10, a[k + 1] / 10, a[k + 2] / 10, a[k + 3] / 10]);
  const kerb = (x, z, r) => { let b = null, bd = r; for (const [ax, az, bx, bz] of segs) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; b = [px, pz]; } } return b; };
  const person = (x, z, yaw) => zh2Person(T, R, x, gy(x, z), z, yaw);
  const n = { cars: 0, wait: 0, walk: 0, bins: 0 };
  // Hirschengraben's bays (ZH2L.bays): a car in each empty one, nose in or out
  for (const [rk, s0, ds, nl, oc, o0, o1, m, gaps] of ZH2L.bays) { const ref = refs[rk], om = (o0 + o1) / 2;
    for (let k = 0; k + 1 < nl; k++) { const s = s0 + (k + 0.5) * ds + m * (om - oc); if ((gaps || []).some(([a, b]) => s > a - 1.5 && s < b + 1.5) || R() > D.park) continue;
      const p = zh2Ref(ref, s, om), dx = m * p.ux - p.uz, dz = m * p.uz + p.ux, yaw = Math.atan2(dx, dz) + (R() < 0.3 ? Math.PI : 0);
      const hx = dx / Math.hypot(dx, dz), hz = dz / Math.hypot(dx, dz); if (!ok(p.x, p.z) || [-1.5, 0, 1.5].some(u => solid(p.x + hx * u, p.z + hz * u, 0.8))) continue; /* the strip's own cars, built quietly, still claim their ground: only colliders count */ T.car(p.x, p.z, yaw, pick(ZH2C.lot.cols)); n.cars++; } }
  function pick(a) { return a[Math.floor(R() * a.length)]; }
  // at the lights' crossings: people waiting by each pole with a pedestrians' light, looking across; a bin by some
  for (const p of ZH2SIG.poles) { const ph = p.heads.find(h => h[0] === 'p'); if (!ph || !refs[p.at[0]]) continue;
    const [rk, s, off] = p.at, q0 = zh2Ref(refs[rk], s, 0), yb = Math.atan2(q0.ux, q0.uz), yaw = ph[1] === '+o' ? yb - Math.PI / 2 : ph[1] === '-o' ? yb + Math.PI / 2 : ph[1] === '+s' ? yb : yb + Math.PI;
    const pq = zh2Ref(refs[rk], s, off), [x0, z0] = p.xz || [pq.x, pq.z], fx = Math.sin(yaw), fz = Math.cos(yaw), w = Math.round(rg(D.wait[0], D.wait[1] + 0.99));
    for (let k = 0, tries = 0; k < w && tries < 12; tries++) { const u = rg(-0.9, 0.1), v = (R() < 0.5 ? -1 : 1) * rg(0.6, 2.2), x = x0 + fx * u + fz * v, z = z0 + fz * u - fx * v;
      if (!ok(x, z) || solid(x, z, 0.3) || !c.occFree(x, z, 0.35)) continue; person(x, z, yaw + rg(-0.35, 0.35)); c.occAdd(x, z, 0.4); k++; n.wait++; }
    if (R() < D.bins) { const v = R() < 0.5 ? -0.75 : 0.75, x = x0 - fx * 0.5 + fz * v, z = z0 - fz * 0.5 - fx * v; if (ok(x, z) && !solid(x, z, 0.3) && c.occFree(x, z, 0.4)) { Z.bin(x, z); n.bins++; } } }
  // along the pavements: behind the survey's kerb, on the kerb's level (not on a wall or in a doorway's steps), along the street
  const W = D.walk;
  for (const rk of ['S', 'M']) for (const [sa, sb, sd] of W[rk]) for (let s = sa; s < sb; s += W.every) { if (R() > W.p) continue;
    const ss = s + rg(0, W.every * 0.8), q0 = zh2Ref(refs[rk], ss, 0), probe = zh2Ref(refs[rk], ss, sd * (rk === 'S' ? (sd > 0 ? 8.6 : 6.2) : 5.2)), kb = kerb(probe.x, probe.z, 2.5); if (!kb) continue;
    const nx = -q0.uz * sd, nz = q0.ux * sd, dir = (R() < 0.5 ? 0 : Math.PI) + Math.atan2(q0.ux, q0.uz), d = rg(W.in[0], W.in[1]), x = kb[0] + nx * d, z = kb[1] + nz * d, gk = gy(kb[0] + nx * 0.4, kb[1] + nz * 0.4);
    const two = R() < W.pair, sp = [[x, z]]; if (two) sp.push([x - nx * 0.65, z - nz * 0.65]);
    if (!sp.every(([px, pz]) => ok(px, pz) && Math.abs(gy(px, pz) - gk) < 0.3 && !solid(px, pz, 0.3) && c.occFree(px, pz, 0.35))) continue;
    for (const [px, pz] of sp) { person(px, pz, dir + rg(-0.2, 0.2)); c.occAdd(px, pz, 0.4); n.walk++; } }
  ZH2.sgDress = n;
}
// Central's north side dressed (2026-12-13, two Google Earth views; stretch D): Neumühlequai's parking bays (ZH2L.bars) with a car
// in most (park), the Hotel Central Plaza's café terrace on the pavement where it widens at its south-west corner (cafe: square
// green parasols on a grid along its west facade from o, along u, rows v m out from it, every gap m from s0 to s1 m, at most max,
// each only where its canopy (r m) is over pavement and clear of the building; a bistro table round each pole, two to four
// chairs, people at some), people waiting at both ends of the crossings (wait: how many at each end), standing and walking
// about the pavements (stand: n in box, tries), a bin by some crossings. Its own random numbers (seed), last (after the wall),
// so nothing else moves; the cars and the parasols' poles are solid, the people and chairs scenery only
const ZH2CN = { seed: 6178, park: 0.8, wait: [0, 2], bins: 0.3,
  cafe: { o: [-67.6, -466.4], u: [0.341, 0.94], v: [2.0, 4.9, 7.8, 10.7], gap: 2.9, s0: 9, s1: 31, r: 1.45, max: 8, sit: 0.55,
    cl: '#2e6a3b', hub: '#3e7f4a', top: '#e8e3d6', chair: '#4b4f52' },
  stand: { n: 30, tries: 400, box: [-92, -518, -20, -436] } };
function zh2CtrNorth(c, H) {
  const D = ZH2CN, { T, Z, gy, ok } = H, R = () => c.R.f(), rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)], N = ZH2L.refs.N;
  const q = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, q)) { if (o.y0 !== undefined && (y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const pave = (x, z, r = 0) => { for (let a = 0; a < (r ? 8 : 1); a++) { const px = x + Math.cos(a * TAU / 8) * r, pz = z + Math.sin(a * TAU / 8) * r; if (!ok(px, pz) || H.surfAt(px, pz) !== 2) return false; } return true; };
  const person = (x, z, yaw, sit) => zh2Person(T, R, x, gy(x, z), z, yaw, sit), n = { cars: 0, tables: 0, seated: 0, wait: 0, stand: 0, bins: 0 };
  // Neumühlequai's bays: a car in most, along the kerb, facing the lane's way (north)
  const ends = ZH2L.bars.filter(b => b[0] === 'N').map(b => b[1]);
  for (let i = 0; i + 1 < ends.length; i++) { if (R() > D.park) continue; const p = zh2Ref(N, (ends[i] + ends[i + 1]) / 2 + rg(-0.4, 0.4), 4.05);
    if (!ok(p.x, p.z) || [-1.6, 0, 1.6].some(u => solid(p.x + p.ux * u, p.z + p.uz * u, 0.8))) continue; T.car(p.x, p.z, Math.atan2(p.ux, p.uz), pick(ZH2C.lot.cols)); n.cars++; }
  // the café terrace: a parasol, its table and chairs in each spot that has room
  { const C = D.cafe, [ux, uz] = C.u, nx = -uz, nz = ux, yw = Math.atan2(ux, uz);
    const chair = (x, z, f) => { const y = gy(x, z), bx = x - Math.sin(f) * 0.2, bz = z - Math.cos(f) * 0.2; T.add(P.box, x, y, z, f, 0.42, 0.45, 0.42, C.chair); T.add(P.box, bx, y + 0.45, bz, f, 0.42, 0.42, 0.05, C.chair); };
    for (const v of C.v) for (let s = C.s0; s <= C.s1 && n.tables < C.max; s += C.gap) { const x = C.o[0] + ux * s + nx * v, z = C.o[1] + uz * s + nz * v;
      if (!pave(x, z, C.r + 0.2) || solid(x, z, C.r) || !c.occFree(x, z, C.r)) continue; const y = gy(x, z), h = C.r;
      T.add(P.cyl8, x, y, z, 0, 0.045, 2.5, 0.045, '#d9d5cb'); T.add(P.box, x, y + 2.28, z, yw, 2 * h, 0.07, 2 * h, C.cl); T.add(P.box, x, y + 2.35, z, yw, 1.1, 0.12, 1.1, C.hub); // the pole, the canopy and its raised middle
      for (const [a, b, t] of [[h, 0, 0], [-h, 0, 0], [0, h, 1], [0, -h, 1]]) T.add(P.box, x + ux * a + nx * b, y + 2.12, z + uz * a + nz * b, yw + t * Math.PI / 2, 2 * h, 0.18, 0.03, C.cl); // its valance
      T.add(P.cyl8, x, y + 0.71, z, 0, 0.4, 0.04, 0.4, C.top); // the table round the pole
      const nc = 2 + Math.floor(R() * 3), a0 = R() * TAU; for (let i = 0; i < nc; i++) { const a = a0 + i * TAU / nc, cx = x + Math.sin(a) * 0.78, cz = z + Math.cos(a) * 0.78, f = a + Math.PI;
        chair(cx, cz, f); if (R() < C.sit) { person(cx, cz, f, true); n.seated++; } }
      c.addCircle(x, z, 0.45, 'pole'); c.occAdd(x, z, h); n.tables++; } }
  // at both ends of the crossings: people waiting to cross, looking across; a bin by some
  for (const zb of ZH2L.zebras) { if (zb.ref || zb.a[0] > 10 || zb.a[1] > -400 || zb.a[1] < -530) continue; const [a, b] = [zb.a, zb.b], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (const [e, d] of [[a, -1], [b, 1]]) { const w = Math.round(rg(D.wait[0], D.wait[1] + 0.99)), yaw = Math.atan2(-ux * d, -uz * d);
      for (let k = 0, tries = 0; k < w && tries < 10; tries++) { const t = rg(0.8, 1.8), v = rg(-1.8, 1.8), x = e[0] + ux * d * t - uz * v, z = e[1] + uz * d * t + ux * v;
        if (!pave(x, z, 0.3) || solid(x, z, 0.3) || !c.occFree(x, z, 0.35)) continue; person(x, z, yaw + rg(-0.35, 0.35)); c.occAdd(x, z, 0.4); k++; n.wait++; }
      if (R() < D.bins) { const x = e[0] + ux * d * 2.4 + uz * 2, z = e[1] + uz * d * 2.4 - ux * 2; if (pave(x, z, 0.4) && !solid(x, z, 0.3) && c.occFree(x, z, 0.4)) { Z.bin(x, z); n.bins++; } } } }
  // about the pavements: alone or two together, standing or walking
  { const S = D.stand, [x0, z0, x1, z1] = S.box;
    for (let t = 0; t < S.tries && n.stand < S.n; t++) { const x = rg(x0, x1), z = rg(z0, z1), yaw = R() * TAU, two = R() < 0.3, sp = [[x, z]]; if (two) sp.push([x + Math.cos(yaw) * 0.65, z - Math.sin(yaw) * 0.65]);
      if (!sp.every(([px, pz]) => pave(px, pz, 0.5) && !solid(px, pz, 0.3) && c.occFree(px, pz, 0.4))) continue;
      for (const [px, pz] of sp) { person(px, pz, yaw + rg(-0.2, 0.2)); c.occAdd(px, pz, 0.45); n.stand++; } } }
  ZH2.ctrNorth = n;
}
// Zähringerstrasse, from Mühlegasse up to the Polybahn's truss, and the ground under it (2026-12-28; the bays from OpenStreetMap's
// parking areas, the paint, trees and the plaza from SWISSIMAGE 2022 and 2025). A zone of its own: OpenStreetMap's and the survey's
// ground and paint are cut out of it (zh2OwnZones, H.own) and it is laid whole: the carriageway between two granite kerbs, the
// pavements to the houses, the mouth of the side street (alley), the plaza between the two streets, the paint. Everything is asphalt or
// paving to the car as before, and the only new solid things are the trees, the plaza's column and lamps, all behind the kerbs.
// sec: along the route's line [m, west kerb, west end, east kerb, east end] (m from the line; the ends lie under the houses);
// north: the kerbs on past it (world), W the west one round to the station's corner, E the plaza's, wall what the pavement runs to;
// low: stretches of kerb at 3 cm (z from, to): the passages; bays, noPark, load: [side, z0, z1] (side -1 west)
const ZH2ZS = { seed: 6181, step: 2,
  sec: [[1800, 3.6, 5.9, 4.6, 7.0], [1836, 3.6, 5.9, 4.6, 7.0], [1841, 3.6, 5.9, 4.6, 8.2], [1866, 3.6, 5.9, 4.6, 7.4], [1872, 3.6, 5.9, 4.6, 7.0], [1926, 3.6, 5.9, 4.6, 7.0], [1940, 3.4, 5.7, 4.8, 8.0],
    [1950, 3.2, 5.4, 5.0, 7.7], [1976, 3.1, 5.3, 5.1, 7.8], [1990, 3.1, 5.3, 5.0, 7.7], [2000, 3.3, 5.6, 4.7, 7.4], [2007, 3.5, 5.8, 4.2, 6.4], [2012, 3.6, 6.0, 4.1, 6.2]],
  south: { line: [[54.9, -150.9], [19.4, -131.8]], west: [26.6, -135.7], corner: [27.3, -139.7], east: [[45.2, -145.7], [44.2, -150.4], [40.6, -154.2]], rW: 2.4, rE: 4.2 }, // Mühlegasse's kerb (the survey's), the zone's south end along it
  north: { W: [[15.25, -364.5], [15.4, -372], [15.7, -380], [15.75, -387], [15.35, -392.5], [14.2, -397.5], [12.4, -402.2]], wall: [[13.0, -365], [12.3, -374.5], [11.5, -385], [11.0, -391], [10.5, -402.2]],
    E: [[23.2, -365], [23.65, -370], [24.1, -375], [24.4, -378.6], [24.65, -379.9], [25.15, -380.3], [25.55, -379.9]], back: [[28.6, -373.7], [32.2, -366.4]], house: [[31.6, -365.2], [24.6, -362.6]], end: [16.0, -402.2] },
  alley: { a: [29, -205], b: [99, -233], w: 6.4, to: 41.5, side: [-202.5, -215.5], rS: 3, rN: 4.2 }, // the side street to Seilergraben: its mouth
  low: { W: [[-210, -198.5], [-281.5, -274], [-332, -324.5]], E: [[-283, -276]] },
  bay: { w: 1.95, len: 5.4 }, bays: [[-1, -166, -151], [-1, -198, -183], [-1, -233, -221.5], [-1, -273, -244], [-1, -317, -289], [-1, -365, -346], [1, -196, -184], [1, -233, -220], [1, -254, -238], [1, -273, -259], [1, -305, -291], [1, -356, -331]],
  noPark: [[1, -181, -152], [-1, -181, -168], [-1, -220, -212], [-1, -242, -235], [-1, -344, -334], [1, -289, -284.5], [1, -315, -307]], cross: 4.6, // yellow lines with their crosses
  load: [[1, -328, -317.5], [1, -366.5, -358.5]], text: [[1817, 0.9], [1934, 0.9]], bikes: [[1850, 1.65], [1960, 1.65]],
  // Seilergraben's paint beside the plaza and on into Central, in line with its tracks: [points, colour, dash]
  graben: [[[[47.3, -345], [43.2, -354.5], [38.6, -365], [33.7, -376]], 'w'], [[[33.7, -376], [28.6, -387.5], [22.5, -401]], 'w', [3, 6]], [[[48.6, -345], [37.2, -370]], 'y'], [[[37.2, -370], [23.6, -400.2], [19.9, -408.4]], 'y', [1.5, 3]], [[[52.0, -345], [40.6, -370]], 'y'], [[[40.6, -370], [27.0, -400.2], [22.7, -409.6]], 'y', [3, 6]],
    [[[41.4, -353], [36.0, -365], [31.2, -375.6]], 'w', [3, 6]]],
  bus: [[36.9, -370.6], [-0.414, -0.91]],
  // the furniture: a tree every so often in the east pavement's kerb and one on the plaza [x, z, height, crown]; racks [side, z]; lamps on wires between the houses [z]
  trees: [[1, -150.5], [1, -168], [1, -182.6], [1, -198.6], [1, -219], [1, -235.5], [1, -256.5], [1, -290], [1, -306], [1, -329.5], [1, -343.5], [1, -357.2]], plaza: [[26.4, -372.6, 8.2, 5.2]], tree: { d: 0.85, h: [5.6, 6.8], w: [2.7, 3.3], pit: 1.2 },
  racks: [[-1, -214.5, 3], [-1, -372.5, 8], [-1, -379, 6], [1, -201.5, 0]], wires: { at: [-160, -178, -222, -243, -268, -296, -320, -347], h: 7.4, sag: 0.35 },
  walk: { every: 7, p: 0.72, pair: 0.3 }, cafes: [[1, -243, -237], [1, -268.5, -260], [1, -336, -330.5]], tubs: 9,
  furniture: { column: [[29.0, -368.2]], bench: [[25.0, -374.6, 1.35], [27.9, -375.0, -1.97]], tub: [[26.2, -364.7], [30.6, -367.2]], lamp: [[25.6, -378.2]], bin: [[24.5, -371.4]], bikes: [[24.6, -366.2, 1.5, 4]] } };
// a stretch laid whole by its own builder: where every other layer's ground and paint is left out (zh2City's tri), as polygons
// (only: just these layers are cut there: Central's square, which the survey's road surface lies under)
function zh2OwnZones() {
  if (ZH2.own) return ZH2.own; const C = ZH2CL, sq = zh2Curve(C.P).concat(C.square.flatMap(q => q ? [q] : zh2Curve(C.L).filter(q => q[1] < -357 && q[1] > -404)));
  return (ZH2.own = [[zh2ZsGeo().zone], [zh2CxGeo().zone], [sq, ['walk', 'pave']], ...ZH2GL.wipe].map(([poly, only]) => ({ poly, only, cut: zh2PuZone(poly) })));
}
// a triangle at its own heights, less what lies in those stretches
function zh2Lay3Out(H, k, a, b, d) {
  let P = [[[a[0], a[2]], [b[0], b[2]], [d[0], d[2]]]]; const den = (b[2] - d[2]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[2] - d[2]); if (Math.abs(den) < 1e-9) return;
  const zones = zh2OwnZones().filter(({ cut, only }) => (!only || only.includes(k)) && cut.near(P[0])); if (!zones.length) { H.lay3(k, a, b, d); return; }
  for (const { cut } of zones) P = P.flatMap(q => cut.near(q) ? cut.outside(q) : [q]);
  const y = ([x, z]) => { const u = ((b[2] - d[2]) * (x - d[0]) + (d[0] - b[0]) * (z - d[2])) / den, v = ((d[2] - a[2]) * (x - d[0]) + (a[0] - d[0]) * (z - d[2])) / den; return u * a[1] + v * b[1] + (1 - u - v) * d[1]; };
  for (const q of P) for (let n = 1; n + 1 < q.length; n++) H.lay3(k, ...[q[0], q[n], q[n + 1]].map(p => [p[0], y(p), p[1]]));
}
function zh2OwnIn(x, z) { return zh2OwnZones().some(o => !o.only && zhIn(x, z, o.poly)); }
// Zähringerstrasse's outlines (the data never changes): kerbs W, E1 (south of the alley), E2 (north of it, round the plaza), the zone
function zh2ZsGeo() {
  const D = ZH2ZS; if (D.geo) return D.geo; const ln = ZH2.line, S = D.sec, s0 = S[0][0], s1 = S[S.length - 1][0];
  const at = (s, o) => { const [x, z, dx, dz] = ln.fr(s); return [x - dz * o, z + dx * o]; };
  const sec = (s, k) => { let i = 0; while (i + 2 < S.length && S[i + 1][0] < s) i++; const u = clamp((s - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1); return S[i][k] + (S[i + 1][k] - S[i][k]) * u; };
  const sOf = (z) => { let a = s0, b = s1; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (ln.fr(m)[1] > z) a = m; else b = m; } return (a + b) / 2; }; // the metre level with z: the street runs north, z falls along it
  const run = (k, sg, a, b) => { const p = [], n = Math.max(1, Math.ceil((b - a) / D.step)); for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; p.push(at(s, sg * sec(s, k))); } return p; };
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, neg = (v) => [-v[0], -v[1]];
  // where a kerb line meets another: its corner rounded off (r), and the metre the kerb's own run starts or ends at
  const mu = dir(...D.south.line), [, , ux, uz] = ln.fr(s0 + 4), up = [ux, uz], K = D.south, A = D.alley, au = dir(A.a, A.b), an = [-au[1], au[0]];
  const cW = zh2LineX(at(s0 + 4, -sec(s0 + 4, 1)), up, K.line[0], mu), cE = zh2LineX(at(s0 + 4, sec(s0 + 4, 3)), up, K.line[0], mu), fW = zh2Fillet(cW, mu, up, K.rW, 6), fE = zh2Fillet(cE, neg(mu), up, K.rE, 8);
  const eS = [A.a[0] + an[0] * A.w / 2, A.a[1] + an[1] * A.w / 2], eN = [A.a[0] - an[0] * A.w / 2, A.a[1] - an[1] * A.w / 2], sA = sOf(-206), kA = at(sA, sec(sA, 3)), ka = ln.fr(sA).slice(2);
  const cS = zh2LineX(kA, ka, eS, au), cN = zh2LineX(kA, ka, eN, au), fS = zh2Fillet(cS, neg(ka), au, A.rS, 6), fN = zh2Fillet(cN, au, ka, A.rN, 8), end = (e) => { const t = (A.to - e[0]) / au[0]; return [A.to, e[1] + au[1] * t]; };
  const last = (f) => f.arc[f.arc.length - 1], N = D.north;
  const W = fW.arc.concat(run(1, -1, sOf(last(fW)[1]) + 0.5, s1), N.W), E1 = fE.arc.concat(run(3, 1, sOf(last(fE)[1]) + 0.5, sOf(fS.arc[0][1]) - 0.5), fS.arc, [end(eS)]);
  const E2 = [end(eN)].concat(fN.arc, run(3, 1, sOf(last(fN)[1]) + 0.5, s1), N.E), rev = (a) => a.slice().reverse(); // to the plaza's tip
  const oW = run(2, -1, s0 + 2, s1).concat(N.wall), o1 = K.east.concat(run(4, 1, s0 + 8, sOf(A.side[0])), [[A.to, A.side[0] - 1.2]]), o2 = [[A.to, A.side[1] - 0.5]].concat(run(4, 1, sOf(A.side[1]), s1), rev(N.house));
  const pW = [K.west].concat(W, rev(oW), [K.corner]), pE1 = E1.concat(rev(o1)), pE2 = E2.concat(N.back, rev(o2)), road = W.concat([N.end], rev(E2), rev(E1));
  const zone = [K.west, K.corner].concat(oW, [W[W.length - 1], N.end, N.E[N.E.length - 1]], N.back, rev(o2), rev(o1));
  return (D.geo = { at, sec, sOf, W, E1, E2, pW, pE1, pE2, road, zone, up, mouth: [fW.arc[0], fE.arc[0]], alley: [fS.arc[0], last(fN)] }); // mouth, alley: where Mühlegasse's kerb and the street's own break off
}

function zh2Zaehringer(c, H, part) {
  const D = ZH2ZS, Q = zh2ZsGeo(), { T, Z, gy, ok } = H, wc = col(ZH2S.mark.white), yc = col(ZH2S.mark.yellow), M = ZH2S.mark, dirAt = (s) => ZH2.line.fr(s).slice(2);
  const kerbO = (sd, z) => { const s = Q.sOf(z); return Q.sec(s, sd < 0 ? 1 : 3); }, P2 = (sd, z, o) => Q.at(Q.sOf(z), sd * o); // o m from the route's line on side sd, level with z
  if (part === 'ground') {
    for (const p of [Q.pW, Q.pE1, Q.pE2]) H.area('side', p, [], 2);
    H.area('asphalt', Q.road, [], 1);
    // the kerbs, a piece every two metres, at 3 cm along the passages
    for (const [k, line] of [['W', Q.W], ['E', Q.E1], ['E', Q.E2.concat(D.north.back)]]) for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], m = (a[1] + b[1]) / 2;
      if (ok(a[0], a[1]) && ok(b[0], b[1])) zh2Kerb(T, gy, a, b, D.low[k].some(([z0, z1]) => m > z0 && m < z1) ? 0.03 : ZH2S.kerb.up); }
    // the parking bays: the lane's side in one line, a bar at every bay's end
    const span = (sd, z0, z1, o0, o1, n) => { const p = []; for (let i = 0; i <= n; i++) { const z = z1 + (z0 - z1) * i / n; p.push(P2(sd, z, kerbO(sd, z) - o0)); } return p; };
    for (const [sd, z0, z1] of D.bays) { const n = Math.max(1, Math.round((z1 - z0) / D.bay.len)); zh2Paint(H, span(sd, z0, z1, D.bay.w, 0, n * 2), wc, null);
      for (let i = 0; i <= n; i++) { const z = z1 + (z0 - z1) * i / n, k = kerbO(sd, z); H.strip('mark', P2(sd, z, k - D.bay.w - M.w / 2), P2(sd, z, k - 0.12), M.w, wc); } }
    // no parking: a yellow line along the kerb, crossed out every few metres; and the loading boxes, a cross in each
    for (const [sd, z0, z1] of D.noPark) { const n = Math.max(1, Math.round((z1 - z0) / D.cross)); zh2Paint(H, span(sd, z0, z1, 0.5, 0, n * 2), yc, null);
      for (let i = 0; i < n; i++) { const z = z1 + (z0 - z1) * (i + 0.5) / n, o = kerbO(sd, z) - 0.5; for (const e of [-1, 1]) H.strip('mark', P2(sd, z - 0.5, o - 0.5 * e), P2(sd, z + 0.5, o + 0.5 * e), M.w, yc); } }
    for (const [sd, z0, z1] of D.load) { const i = (z) => P2(sd, z, kerbO(sd, z) - D.bay.w), o = (z) => P2(sd, z, kerbO(sd, z) - 0.2), q = [i(z0), i(z1), o(z1), o(z0)]; for (let k = 0; k < 4; k++) H.strip('mark', q[k], q[(k + 1) % 4], M.w, yc); H.strip('mark', q[0], q[2], M.w, yc); H.strip('mark', q[1], q[3], M.w, yc); }
    for (const [s, o] of D.text) zh2Text(H, '30', Q.at(s, o), dirAt(s), 2.6, 0.75, wc);
    for (const [s, o] of D.bikes) zh2Bike2(H, Q.at(s, o), dirAt(s), yc, 1.15);
    // give way: teeth along Mühlegasse's kerb line across the mouth, a dashed line across the side street's
    { const [a, b] = Q.mouth, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = Math.floor((L - 1.2) / 0.75), t0 = (L - (n - 1) * 0.75) / 2; // towards the street the driver comes from
      for (let k = 0; k < n; k++) { const t = t0 + k * 0.75, x = a[0] + u[0] * t, z = a[1] + u[1] * t; H.drape('mark', [[x - u[0] * 0.25, z - u[1] * 0.25], [x + u[0] * 0.25, z + u[1] * 0.25], [x + u[1] * 0.6, z - u[0] * 0.6]], wc); }
      zh2Paint(H, [Q.alley[0], Q.alley[1]], wc, [0.9, 1.8], 0.2); }
    for (const [p, cl, dash] of D.graben) zh2Paint(H, p, cl === 'w' ? wc : yc, dash);
    zh2Text(H, 'BUS', D.bus[0], D.bus[1], 3, 0.8, yc);
    return;
  }
  const R = () => c.R.f(), rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)], n = { trees: 0, bikes: 0, cafe: 0, seated: 0, walk: 0 };
  const near = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, near)) { if (o.y0 !== undefined && (y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const yawAt = (z) => { const [dx, dz] = dirAt(Q.sOf(z)); return Math.atan2(dx, dz); }, free = (x, z, r) => ok(x, z) && !solid(x, z, r) && c.occFree(x, z, r);
  // the trees, each in a square pit behind the kerb
  const tree = (x, z, h, w, yaw) => { T.add(P.box, x, gy(x, z) + 0.1, z, yaw, D.tree.pit, 0.06, D.tree.pit, '#4a4640'); zh2SvTree(c, T, R, x, z, h, w, 'Tilia'); n.trees++; };
  for (const [sd, z] of D.trees) { const [x, zz] = P2(sd, z, kerbO(sd, z) + D.tree.d); if (!solid(x, zz, 0.3)) tree(x, zz, rg(...D.tree.h), rg(...D.tree.w), yawAt(z)); }
  for (const [x, z, h, w] of D.plaza) tree(x, z, h, w, 0.42);
  // bicycles in rows, parked square to the kerb
  for (const [sd, z, m] of D.racks) for (let k = 0; k < m; k++) { const zk = z + (k - (m - 1) / 2) * 0.62, [x, zz] = P2(sd, zk, (z < -364 ? 5.4 : kerbO(sd, z) + 1.0)); if (solid(x, zz, 0.35) || R() < 0.15) continue; zhBike(T, c, x, zz, yawAt(zk) + sd * Math.PI / 2 + rg(-0.08, 0.08)); n.bikes++; }
  // lamps on wires from house to house, over the middle of the lane
  for (const z of D.wires.at) { const s = Q.sOf(z), a = Q.at(s, -Q.sec(s, 2)), b = Q.at(s, Q.sec(s, 4)), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y = gy(m[0], m[1]) + D.wires.h, L = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), t = Math.atan2(D.wires.sag, L);
    for (const [e, sg] of [[a, 1], [b, -1]]) T.add(P.box, (e[0] + m[0]) / 2, y + D.wires.sag / 2, (e[1] + m[1]) / 2, yaw, 0.035, 0.035, Math.hypot(L, D.wires.sag), '#3a3c3f', 0, sg * t);
    T.add(P.box, m[0], y - 0.32, m[1], yaw, 0.34, 0.16, 0.7, '#5a5e60'); T.add(P.box, m[0], y - 0.36, m[1], yaw, 0.28, 0.05, 0.6, '#fff1cf'); }
  // cafes along the houses: small round tables with two chairs, a board at the kerb's end; people at most of them
  const chair = (x, z, f) => { const y = gy(x, z); T.add(P.box, x, y, z, f, 0.4, 0.45, 0.4, '#4b4f52'); T.add(P.box, x - Math.sin(f) * 0.19, y + 0.45, z - Math.cos(f) * 0.19, f, 0.4, 0.4, 0.05, '#4b4f52'); };
  for (const [sd, z0, z1] of D.cafes) { const cl = pick(['#8a3b3b', '#3d6b52', '#2f4a6f']);
    for (let z = z1 - 0.9; z > z0 + 0.6; z -= 2.1) { const [x, zz] = P2(sd, z, kerbO(sd, z) + 1.48), yw = yawAt(z); if (solid(x, zz, 0.36) || !c.occFree(x, zz, 0.36)) continue; const y = gy(x, zz);
      T.add(P.cyl8, x, y, zz, 0, 0.05, 0.7, 0.05, '#3a3836'); T.add(P.cyl8, x, y + 0.7, zz, 0, 0.36, 0.04, 0.36, cl); n.cafe++;
      for (const e of [-1, 1]) { const cx = x + Math.sin(yw) * 0.68 * e, cz = zz + Math.cos(yw) * 0.68 * e, f = yw + (e > 0 ? Math.PI : 0); chair(cx, cz, f); if (R() < 0.65) { zh2Person(T, R, cx, gy(cx, cz), cz, f, true); n.seated++; } }
      c.occAdd(x, zz, 1.0); }
    const [bx, bz] = P2(sd, z0 - 0.3, kerbO(sd, z0) + 0.55); if (free(bx, bz, 0.4)) { T.add(P.box, bx, gy(bx, bz) + 0.12, bz, yawAt(z0), 0.62, 1.0, 0.09, '#2a2826', 0, -0.14); c.occAdd(bx, bz, 0.5); } }
  // the plaza between the two streets: an advertising column and a tub by the house, benches under the tree, a lamp, bicycles
  { const F = D.furniture; for (const [x, z] of F.column) Z.column(x, z); for (const [x, z, yaw] of F.bench) Z.bench(x, z, yaw); for (const [x, z] of F.tub) Z.tub(x, z); for (const [x, z] of F.lamp) T.lamp(x, z, 6.5); for (const [x, z] of F.bin) Z.bin(x, z);
    for (const [x, z, yaw, m] of F.bikes) for (let k = 0; k < m; k++) { const bx = x + Math.cos(yaw) * k * 0.62, bz = z - Math.sin(yaw) * k * 0.62; if (R() > 0.12) { zhBike(T, c, bx, bz, yaw + rg(-0.08, 0.08)); n.bikes++; } } }
  // tubs of flowers and bins along the houses, then people: alone or two together, along both pavements and on the plaza
  for (let k = 0; k < D.tubs * 4 && n.tubs !== D.tubs; k++) { const z = rg(-352, -156), [x, zz] = P2(1, z, kerbO(1, z) + rg(1.4, 1.55)); if (solid(x, zz, 0.32) || !c.occFree(x, zz, 0.6) || (z > -216 && z < -200)) continue; if (k % 3) Z.tub(x, zz); else Z.bin(x, zz); n.tubs = (n.tubs || 0) + 1; }
  const person = (x, z, yaw) => { zh2Person(T, R, x, gy(x, z), z, yaw); c.occAdd(x, z, 0.4); n.walk++; };
  for (const sd of [-1, 1]) for (let z = -152; z > -398; z -= D.walk.every) { if (R() > D.walk.p) continue;
    const zk = z - rg(0, D.walk.every * 0.8); if (sd > 0 && (zk < -356 || (zk < -200 && zk > -216))) continue; const s = Q.sOf(zk), far = zk < -362, two = R() < D.walk.pair, yw = yawAt(zk) + (R() < 0.5 ? Math.PI : 0);
    for (let q = 0; q < (two ? 2 : 1); q++) { const [x, zz] = far ? [15.4 - rg(0.8, 2.4) - q * 0.6, zk] : Q.at(s, sd * (Q.sec(s, sd < 0 ? 1 : 3) + (sd < 0 ? rg(0.4, 0.8) : rg(0.6, 1.3)) + q * 0.6)); if (free(x, zz, 0.3)) person(x, zz, yw + rg(-0.2, 0.2)); } }
  for (let k = 0; k < 40 && n.plaza !== 7; k++) { const x = rg(24.5, 31), z = rg(-378, -364); if (!zhIn(x, z, Q.pE2) || !free(x, z, 0.5)) continue; person(x, z, R() * TAU); n.plaza = (n.plaza || 0) + 1; }
  ZH2.zaehringer = n;
}
// ---- shared by the stretches laid by hand (zh2Zaehringer, zh2CoopCross, zh2CentralLines) ----
// a smooth line through control points (Catmull-Rom, the knots by the root of the distance: no loops), about d m a piece
function zh2Curve(P, d = 1.2) {
  const o = [P[0]], n = P.length, D = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3, L = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  for (let i = 0; i + 1 < n; i++) { const b = P[i], e = P[i + 1], a = P[i - 1] || [2 * b[0] - e[0], 2 * b[1] - e[1]], f = P[i + 2] || [2 * e[0] - b[0], 2 * e[1] - b[1]];
    const t1 = D(a, b), t2 = t1 + D(b, e), t3 = t2 + D(e, f), m = Math.max(1, Math.round(Math.hypot(e[0] - b[0], e[1] - b[1]) / d));
    for (let k = 1; k <= m; k++) { const t = t1 + (t2 - t1) * k / m, A = L(a, b, t / t1), B = L(b, e, (t - t1) / (t2 - t1)), C = L(e, f, (t - t2) / (t3 - t2)); o.push(L(L(A, B, t / t2), L(B, C, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1))); } }
  return o;
}
// the marks of a list, by kind: l a line [points, colour, dash, width]; e the same along the race [from, to (stage metres), m to the
// driver's left (- right), colour, dash, width]; z a zebra [a, b (the walking line), width, gaps [from, to] m along it]; b a bar
// [a, b, width]; a an arrow [x, z, way]; t lettering [text, x, z, way, height, width, colour]; x a crossed box [corners, crosses];
// r a red cycle lane [points, width]; k a bicycle [x, z, way, size]. Colours: w white, y yellow
function zh2Marks(c, H, list) {
  const wc = col(ZH2S.mark.white), yc = col(ZH2S.mark.yellow), zc = col(ZH2C.zebra), rc = col(ZH2V.red), C = (k) => k === 'y' ? yc : wc, nrm = ([a, b]) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  for (const [k, ...a] of list) {
    if (k === 'l') zh2Paint(H, zh2Curve(a[0], 1), C(a[1]), a[2] || null, a[3]);
    else if (k === 'e') { const p = [], n = Math.max(1, Math.round(a[1] - a[0])); for (let i = 0; i <= n; i++) p.push(c.st.posAt((a[0] + (a[1] - a[0]) * i / n) / DS, Math.sign(a[2]) || 1, Math.abs(a[2]))); zh2Paint(H, p, C(a[3]), a[4] || null, a[5]); }
    else if (k === 'z') { const [p, q, w, gaps = []] = a, L = Math.hypot(q[0] - p[0], q[1] - p[1]), [ux, uz] = nrm([q[0] - p[0], q[1] - p[1]]);
      for (let t = 0.25; t <= L - 0.2; t += 1) { if (gaps.some(([g0, g1]) => t > g0 && t < g1)) continue; const x = p[0] + ux * t, z = p[1] + uz * t; H.strip('mark', [x + uz * w / 2, z - ux * w / 2], [x - uz * w / 2, z + ux * w / 2], 0.5, zc); } }
    else if (k === 'b') H.strip('mark', a[0], a[1], a[2] || 0.4, C(a[3]));
    else if (k === 'a') { const [dx, dz] = nrm(a[2]), at = (u, v) => [a[0] + dx * u - dz * v, a[1] + dz * u + dx * v]; H.strip('mark', at(-2.2, 0), at(1.1, 0), 0.18, wc); H.drape('mark', [at(0.9, -0.42), at(2.3, 0), at(0.9, 0.42)], wc); }
    else if (k === 't') zh2Text(H, a[0], [a[1], a[2]], nrm(a[3]), a[4], a[5], C(a[6]));
    else if (k === 'x') { const [q, n = 1] = a, E = (i, j, u) => [q[i][0] + (q[j][0] - q[i][0]) * u, q[i][1] + (q[j][1] - q[i][1]) * u]; for (let i = 0; i < 4; i++) H.strip('mark', q[i], q[(i + 1) % 4], 0.13, yc); // corners in turn, the first two one short side
      for (let i = 0; i < n; i++) { const l0 = E(0, 3, i / n), r0 = E(1, 2, i / n), l1 = E(0, 3, (i + 1) / n), r1 = E(1, 2, (i + 1) / n); H.strip('mark', l0, r1, 0.12, yc); H.strip('mark', r0, l1, 0.12, yc); if (i) H.strip('mark', l0, r0, 0.12, yc); } }
    else if (k === 'r') { const p = zh2Curve(a[0], 1), l = zh2Offset(p, -a[1] / 2), r = zh2Offset(p, a[1] / 2); for (let i = 0; i + 1 < p.length; i++) H.drape('red', [l[i], l[i + 1], r[i + 1], r[i]], rc); for (const o of [-1, 1]) zh2Paint(H, zh2Offset(p, o * (a[1] / 2 + 0.1)), yc, [2.2, 4.4], 0.13); }
    else if (k === 'k') zh2Bike2(H, [a[0], a[1]], nrm(a[2]), yc, a[3] || 1);
  }
}
// a granite kerb along a line of points, lowered to 3 cm where a zebra ends at it ([a, b, width], the walking line run on 3 m)
function zh2KerbRun(H, line, zebras = [], up = ZH2S.kerb.up) {
  const Zb = zebras.map(([a, b, w]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / L * 3, v = (b[1] - a[1]) / L * 3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v], w / 2]; });
  for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1]; if (!H.ok(a[0], a[1]) || !H.ok(b[0], b[1])) continue; const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; zh2Kerb(H.T, H.gy, a, b, Zb.some(([p, q, w]) => zh2SegD(x, z, p, q) < w) ? 0.03 : up); }
}
// the crossing at the Bahnhofbrücke's west end by the Coop, the Bahnhofquai and the turn at Beatenplatz (2026-12-28), a stretch
// laid whole like Zähringerstrasse (zh2OwnZones): every place from SWISSIMAGE 2025, but for what would stand on the race's road: the
// underpass's ramp and the deck over it are gone (the route runs over them), the refuges on it are paint alone. kerb: E round the Coop's
// corner, along the taxi rank and the quay, W round the hotel's corner, along the parked cars and Beatenplatz, S the finish street's
// south side round into the Bahnhofquai; back: what the pavements run to (the houses, the bank); isles: raised, clear of the race;
// cars: the kerbside bays' line x = x0 + k (z - z0), `more` cars in the bays OpenStreetMap leaves empty; ranks: the taxis' middles
const ZH2CX = { seed: 6182,
  kerb: {
    E: [[-153.6, -422.35], [-160, -422.1], [-167, -421.7], [-173.5, -421.2], [-177.6, -420.4], [-180.8, -418.6], [-183, -415.6], [-183.7, -412.2], [-182.9, -409.6], [-180.8, -407.6], [-178.9, -404.2], [-177.7, -398], [-177.2, -388], [-173.9, -373.2], [-170.3, -357], [-168.5, -347], [-168.1, -338], [-168.3, -329], [-167.9, -319], [-166.9, -309], [-166.4, -298], [-166.3, -290]],
    W: [[-240.2, -424.7], [-232, -424.2], [-225, -423.5], [-220.6, -422.6], [-217.4, -420.6], [-215.4, -417.2], [-213.9, -411.5], [-212, -405], [-208.65, -390], [-204.2, -370], [-200.4, -353.2], [-199.6, -351.1], [-197.6, -350.5], [-194, -350.1], [-192, -349.3], [-190.95, -347.6], [-190.45, -343.5], [-190.5, -339.4], [-191.1, -336.8], [-192.2, -334.8], [-194, -333], [-196.4, -331.6], [-201, -330.4], [-208.9, -328.6], [-224.5, -324.9], [-247.9, -319.4]],
    S: [[-245.3, -308.5], [-229.7, -312.2], [-214.1, -315.9], [-198.7, -319.5], [-193.8, -320.8], [-190.6, -321.2], [-188.6, -320.3], [-187.6, -318.5], [-187.6, -316.5], [-188.8, -315], [-190.4, -313.5], [-190.7, -311.4], [-187.0, -294], [-186.2, -290]] },
  back: {
    E: [[-153.2, -290], [-152.6, -296], [-150.4, -304], [-147.6, -311], [-146.7, -327.9], [-146.7, -330.2], [-158.8, -334.8], [-162.4, -336.2], [-164.4, -337.6], [-164.8, -344], [-167.0, -353.8], [-174.5, -387.7], [-174.5, -412.2], [-153.6, -412.2]],
    W: [[-245.4, -338.4], [-201.5, -347], [-203.1, -354.7], [-202.5, -356.2], [-205.7, -371.3], [-209.2, -387.1], [-210.4, -387.3], [-214.7, -406.9], [-216.9, -416.4], [-218.5, -418.2], [-221.8, -419.2], [-230, -419.7], [-240.2, -419.8]],
    S: [[-190.4, -290], [-192.2, -303.3], [-194.7, -315.2], [-197, -315.1], [-197.9, -317.2], [-210, -314.2], [-229.1, -309.9], [-233.2, -305.4], [-244.4, -304.9]] },
  north: [[-240.2, -452.6], [-199.4, -452.9], [-192.2, -451.7], [-181.3, -449], [-179.9, -457], [-174.6, -457], [-175.6, -447.2], [-159.6, -442.3], [-158.6, -440.4], [-153.6, -439.9]],
  isles: [[[-208.4, -420.3], [-202.8, -419.9], [-201.6, -418.9], [-202.2, -414.4], [-203, -413.6], [-207.6, -414.4], [-208.6, -415.4], [-209, -419.4]], [[-179.6, -317.4], [-177.4, -317.9], [-175.1, -300.6], [-176, -299.7], [-177.1, -300.6]]],
  zebras: [[[-166.4, -421.9], [-166.2, -427.7], 5.6], [[-165.6, -437], [-164.2, -443.5], 4.6], [[-179.7, -454.2], [-174.7, -454.6], 5.4], [[-187, -321.7], [-168.4, -325], 4.6, [[6.1, 7.4], [11.9, 13]]]],
  marks: [
    // the race's own edges: a guide line across the open crossing, a full one from the Bahnhofquai on to the finish and past it
    ['e', 2311, 2357, -4.95, 'w', [1.6, 3.2]], ['e', 2357, 2504, -4.95, 'w'], ['e', 2353, 2416, 4.95, 'w'], ['e', 2417.6, 2445, 4.95, 'w', [1.6, 3.2]], ['e', 2447, 2504, 4.95, 'w'],
    ['l', [[-184.3, -412.4], [-188.6, -411.6]], 'w', [0.6, 1.1], 0.4], ['e', 2349, 2424, 2.4, 'y', [3, 6]], // across the rank's way in; the bus and cycle lane
    ['l', [[-178.2, -347.6], [-174.6, -330.6]], 'y'],
    // the lanes from the Bahnhofplatz, their lines swung round to the bridge, stop lines, arrows; the tram's clearance
    ['l', [[-258, -431.8], [-232, -431], [-212, -429.7]], 'w', [3, 6]], ['l', [[-258, -428.2], [-230, -427.6], [-212, -426]], 'w', [3, 6]],
    ['l', [[-209, -429.4], [-200, -428.4], [-194, -428.3], [-189, -429.1], [-185.6, -430.7], [-182.8, -432.7]], 'w'], ['l', [[-209, -425.7], [-201, -424.7], [-192, -424.4], [-184.6, -424.5]], 'w'],
    ['b', [-199.2, -432], [-199, -428.7]], ['b', [-187.4, -429.2], [-185.3, -425.8]], ['b', [-189.9, -451.2], [-190.7, -445.4]], ['b', [-158.9, -441.9], [-159.9, -436.4]],
    ['a', -227, -433.3, [1, 0.03]], ['a', -227, -429.4, [1, 0.04]], ['a', -227, -425.9, [1, 0.06]], ['a', -205, -427.2, [1, 0.1]], ['a', -210.6, -423, [1, 0.12]],
    ['l', [[-208, -447.7], [-200, -446.2], [-191.4, -444.7], [-187.6, -444], [-186, -442.6], [-185.3, -440.4], [-185.4, -438.6], [-186.6, -437]], 'w', null, 0.1],
    ['l', [[-239, -449.7], [-226, -450.2], [-214, -450.7]], 'y'], ['t', 'BUS', -219, -452, [1, 0], 2.4, 0.55, 'y'],
    // the refuge before the Coop, flush: its outline, hatched
    ['l', [[-181, -422.5], [-179.4, -424.7]], 'w'], ['l', [[-179.4, -424.7], [-171.4, -425.1]], 'w'], ['l', [[-171.4, -425.1], [-171.4, -423.2]], 'w'], ['l', [[-171.4, -423.2], [-181, -422.5]], 'w'],
    ['b', [-178.5, -422.8], [-177.2, -424.7], 0.25], ['b', [-176, -423], [-174.7, -424.8], 0.25], ['b', [-173.6, -423.2], [-172.4, -424.9], 0.25],
    // the Bahnhofquai: the lane beside the race's, loading boxes, the way out of the rank
    ['l', [[-205.4, -410], [-203.7, -401], [-201.9, -390], [-198.3, -371], [-195.3, -356.5]], 'w', [3, 6]], ['x', [[-213.3, -411.2], [-211.3, -411.7], [-209.8, -405.6], [-211.8, -405.1]]], ['x', [[-173.3, -346.7], [-171.5, -347.1], [-169.5, -338.4], [-171.3, -338]], 2], ['t', 'TAXI', -178.6, -355.4, [-0.2, -0.98], 2.4, 0.5, 'y'],
    // south of the zebra: the cycle lanes, the arrows, the coaches' bay
    ['r', [[-184.7, -318.6], [-183.2, -310], [-181.6, -300], [-179.9, -290]], 1.2], ['r', [[-173.4, -314.2], [-171.9, -306.5], [-170.6, -302], [-170.5, -296], [-171.1, -290]], 1.2], ['k', -183.4, -311.2, [0.16, 1], 1.1], ['k', -172.4, -308.8, [-0.16, -1], 1.1],
    ['a', -184.4, -299.5, [0.13, 1]], ['a', -178.7, -297.5, [0.17, 1]], ['l', [[-173.6, -318.5], [-173.8, -314.8]], 'w'], ['l', [[-174.7, -299], [-174.4, -290]], 'w', [1.6, 3.2]], ['x', [[-190.3, -311.2], [-188.2, -311.7], [-184.7, -294.8], [-186.8, -294.2]], 2] ],
  bays: { x0: -207.5, z0: -390, k: 0.2239, w: 1.15, from: -404.3, to: -352.6, len: 5.75, more: [-395.75, -401.5] }, ticks: [2354, 2415, 5.75],
  rank: { at: [[-182.5, -404], [-173.4, -358]], n: 10, empty: [7], way: [0.45, -0.893], line: [[-185.2, -401.3], [-182.7, -391], [-179, -374.6], [-175.8, -360.2], [-174.2, -352.6]] } };
function zh2CxGeo() {
  const D = ZH2CX; if (D.geo) return D.geo; const E = zh2Curve(D.kerb.E), W = zh2Curve(D.kerb.W), S = zh2Curve(D.kerb.S), rev = (a) => a.slice().reverse(), B = D.back;
  return (D.geo = { E, W, S, pE: E.concat(B.E), pW: W.concat(B.W), pS: S.concat(B.S), road: E.concat(rev(S), rev(W), D.north), zone: D.north.concat(rev(B.E), B.S, [S[0], W[W.length - 1]], B.W) });
}
function zh2CoopCross(c, H, part) {
  const D = ZH2CX, Q = zh2CxGeo(), { T, Z, gy, ok } = H, B = D.bays, xc = (z) => B.x0 + (z - B.z0) * B.k, W2 = [B.k, 1].map(v => v / Math.hypot(B.k, 1)); // the parked cars' line, its way (south)
  if (part === 'ground') {
    const curbs = D.isles.map(p => zh2Curve(p.concat([p[0]]), 0.8));
    for (const p of [Q.pE, Q.pW, Q.pS]) H.area('side', p, [], 2);
    H.area('asphalt', Q.road, curbs, 1); for (const p of curbs) { H.area('side', p, [], 2); zh2KerbRun(H, p, [], 0.12); }
    for (const l of [Q.E, Q.W, Q.S]) zh2KerbRun(H, l, D.zebras);
    zh2Marks(c, H, D.marks); zh2Marks(c, H, D.zebras.map(z => ['z', ...z]));
    const wc = col(ZH2S.mark.white), P2 = (z, o) => [xc(z) + W2[1] * o, z - W2[0] * o]; // o m to the road's side
    zh2Paint(H, zh2Offset(Q.E.filter(q => q[1] < -412.6 && q[0] < -154), 0.4), wc, null); // the Coop's side of the race, inside the kerb
    H.strip('mark', P2(B.from, B.w), P2(B.to, B.w), 0.12, wc); for (let z = B.to; z >= B.from - 0.1; z -= B.len * W2[1]) H.strip('mark', P2(z, B.w), P2(z, -0.9), 0.12, wc); // the kerbside bays
    { const [s0, s1, l] = D.ticks; for (let s = s0; s <= s1; s += l) H.strip('mark', c.st.posAt(s / DS, 1, 5), c.st.posAt(s / DS, 1, 6.15), 0.13, wc); }
    { const R = D.rank, [a, b] = R.at, n = R.n - 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; zh2Paint(H, zh2Curve(R.line, 1), wc, null, 0.12);
      for (let i = 0; i < n; i++) { const x = a[0] + u[0] * (i + 0.5), z = a[1] + u[1] * (i + 0.5); H.strip('mark', [x - R.way[0] * 1.9, z - R.way[1] * 1.9], [x + R.way[0] * 1.9, z + R.way[1] * 1.9], 0.12, wc); } }
    return;
  }
  const R = () => c.R.f(), rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)], n = { cars: 0, taxis: 0, bikes: 0, tables: 0, people: 0 };
  const near = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, near)) { if (o.y0 !== undefined && (y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const walk = (x, z, r = 0.3) => { for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!ok(x + dx, z + dz) || H.surfAt(x + dx, z + dz) !== 2) return false; return true; }, free = (x, z, r) => walk(x, z, r) && !solid(x, z, r) && c.occFree(x, z, r);
  const person = (x, z, yaw, sit) => { zh2Person(T, R, x, gy(x, z), z, yaw, sit); if (!sit) c.occAdd(x, z, 0.4); n.people++; };
  // the cars at the kerb and the taxis in echelon before the Coop, a lit sign on each roof
  for (const z of B.more) { T.car(xc(z), z, Math.atan2(...W2), pick(ZH2C.lot.cols)); n.cars++; }
  { const K = D.rank, [a, b] = K.at, yaw = Math.atan2(...K.way); for (let i = 0; i < K.n; i++) { if (K.empty.includes(i)) continue; const t = i / (K.n - 1), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (solid(x, z, 1)) continue; T.car(x, z, yaw, pick(['#1b1c1f', '#24262a', '#1b1c1f', '#d9d9d4'])); T.add(P.box, x - K.way[0] * 0.3, gy(x, z) + 1.5, z - K.way[1] * 0.3, yaw, 0.62, 0.17, 0.2, '#f5c531'); n.taxis++; } }
  // bicycles at the Coop's corner and in the stands on Beatenplatz
  for (const [x0, z0, dx, dz, yaw, m] of D.bikes) for (let k = 0; k < m; k++) { const x = x0 + dx * k, z = z0 + dz * k; if (R() < 0.14 || solid(x, z, 0.3)) continue; zhBike(T, c, x, z, yaw + rg(-0.09, 0.09)); n.bikes++; }
  { const F = D.furniture; for (const [x, z] of F.column) Z.column(x, z); for (const q of F.bench) Z.bench(...q); for (const q of F.tub) if (!solid(...q, 0.4)) Z.tub(...q); for (const q of F.bin) Z.bin(...q); for (const q of F.lamp) T.lamp(...q, 7); }
  // the terraces: on Beatenplatz under red parasols, on the quay under light ones
  for (const Cf of D.cafes) { const [ux, uz] = Cf.u, nx = -uz, nz = ux, yw = Math.atan2(ux, uz), h = 1.35;
    for (let i = 0; i < Cf.nu; i++) for (let j = 0; j < Cf.nv; j++) { const x = Cf.o[0] + ux * i * Cf.gap + nx * j * Cf.gap, z = Cf.o[1] + uz * i * Cf.gap + nz * j * Cf.gap; if (!free(x, z, 1)) continue; const y = gy(x, z);
      T.add(P.cyl8, x, y, z, 0, 0.045, 2.5, 0.045, '#d9d5cb'); T.add(P.box, x, y + 2.28, z, yw, 2 * h, 0.07, 2 * h, Cf.cl); T.add(P.box, x, y + 2.35, z, yw, 1.1, 0.12, 1.1, Cf.hub);
      for (const [a, b, t] of [[h, 0, 0], [-h, 0, 0], [0, h, 1], [0, -h, 1]]) T.add(P.box, x + ux * a + nx * b, y + 2.12, z + uz * a + nz * b, yw + t * Math.PI / 2, 2 * h, 0.18, 0.03, Cf.cl);
      T.add(P.cyl8, x, y + 0.71, z, 0, 0.4, 0.04, 0.4, '#e8e3d6'); const nc = 2 + Math.floor(R() * 3), a0 = R() * TAU;
      for (let q = 0; q < nc; q++) { const a = a0 + q * TAU / nc, cx = x + Math.sin(a) * 0.78, cz = z + Math.cos(a) * 0.78, f = a + Math.PI, yy = gy(cx, cz); T.add(P.box, cx, yy, cz, f, 0.42, 0.45, 0.42, '#4b4f52'); T.add(P.box, cx - Math.sin(f) * 0.2, yy + 0.45, cz - Math.cos(f) * 0.2, f, 0.42, 0.42, 0.05, '#4b4f52'); if (R() < 0.55) person(cx, cz, f, true); }
      c.addCircle(x, z, 0.45, 'pole'); c.occAdd(x, z, h); n.tables++; } }
  // the bank past the Coop: a low wall with a rail, so nobody (and no car) drops into the Limmat
  for (let i = 0; i + 1 < 5; i++) { const a = D.back.E[i], b = D.back.E[i + 1], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), y = Math.max(gy(...a), gy(...b), gy(x, z)); if (l < 0.5) continue;
    T.add(P.box, x, y - 1.6, z, yaw, 0.36, 2.1, l + 0.2, '#b9b4a6'); T.add(P.box, x, y + 0.98, z, yaw, 0.07, 0.07, l, '#4a5054'); for (let u = 0; u <= l; u += 2) T.add(P.box, a[0] + (b[0] - a[0]) * u / l, y + 0.5, a[1] + (b[1] - a[1]) * u / l, yaw, 0.06, 0.5, 0.06, '#4a5054'); c.addBox(x, z, 0.2, l / 2, yaw, 'wall', [y - 1, y + 1]); }
  // people: waiting where the zebras end, then along the pavements, alone or two together
  for (const [a, b, w] of D.zebras) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; for (const [e, d] of [[a, -1], [b, 1]]) for (let k = 0, t = 0; k < 3 && t < 9; t++) { const u = rg(0.8, 2.2), v = rg(-w / 2, w / 2), x = e[0] + ux * d * u - uz * v, z = e[1] + uz * d * u + ux * v; if (!free(x, z, 0.35)) continue; person(x, z, Math.atan2(-ux * d, -uz * d) + rg(-0.4, 0.4)); k++; } }
  for (const line of [Q.E, Q.W, Q.S]) { let s = 0, nx = 3; const p = zh2Offset(line, -1.35); for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s < nx) continue; nx = s + rg(3.5, 8); const yaw = Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) + (R() < 0.5 ? Math.PI : 0), two = R() < 0.3;
      for (let q = 0; q < (two ? 2 : 1); q++) { const x = p[i][0] + Math.cos(yaw) * 0.62 * q, z = p[i][1] - Math.sin(yaw) * 0.62 * q; if (free(x, z, 0.3)) person(x, z, yaw + rg(-0.2, 0.2)); } } }
  ZH2.coopCross = n;
}
Object.assign(ZH2CX, {
  bikes: [[-182.4, -412.9, 0.33, 0.52, 1.0, 7], [-204.6, -343.6, 0.12, 0.6, 1.4, 9], [-201.4, -343.2, 0.12, 0.6, 1.4, 8]],
  furniture: { column: [[-176.2, -417.4]], bench: [[-171.4, -415.6, Math.PI], [-149, -415.6, Math.PI], [-168.9, -365.5, -1.35], [-198.8, -336.6, -1.8]], tub: [[-168.6, -415.3], [-173.4, -415.3], [-198.4, -348.2], [-198.9, -345.2], [-197.4, -334.2], [-164.6, -330], [-164.4, -322], [-163.9, -314], [-163.6, -306], [-163.5, -298]], bin: [[-179.6, -415.8], [-170.4, -352], [-196.2, -345.2], [-165.6, -327.6]], lamp: [[-175.9, -395], [-169.5, -360.5], [-166.6, -332.5], [-193.6, -345.8]] },
  cafes: [{ o: [-210.4, -341.8], u: [-0.981, 0.195], nu: 7, nv: 2, gap: 3.1, cl: '#b3392f', hub: '#c65145' }, { o: [-160.6, -326], u: [0.05, 0.999], nu: 9, nv: 1, gap: 3.4, cl: '#e4dccb', hub: '#d8ceb8' }, { o: [-155.8, -324.5], u: [0.05, 0.999], nu: 7, nv: 1, gap: 3.4, cl: '#e4dccb', hub: '#d8ceb8' }] });
// Central's lines (2026-12-28), from the Polybahn's truss round the two hairpins to the bridge: the kerbs of the pavement before the
// Polybahn's station (P) and of the promenade along the Limmat (L), the carriageway laid up to them, the pavement just behind, a white
// line inside each, and dashes where the race crosses the open square. The tram platforms' own kerbs are the other edge
const ZH2CL = {
  square: [[-62.7, -356], null, [-73, -414], [-72, -430], [-10, -436], [14, -424], [20.5, -412], [16, -402.2]], // the open square between them (null: L's kerb): no footways' scraps on its road
  P: [[12.4, -402.2], [11.3, -404.7], [8.2, -406.6], [2.5, -407.7], [-4, -407.9], [-9.3, -406.9], [-13.6, -404.2], [-17.4, -399.6], [-20.1, -394.4], [-23.5, -385], [-27.3, -374.6], [-31.2, -364.9], [-34.6, -357.4], [-36.6, -353.2]],
  L: [[-62.6, -343], [-62.5, -352], [-62.8, -362], [-63.6, -371], [-65.1, -380.5], [-67.6, -389.5], [-70.6, -397.3], [-74.7, -404], [-79.6, -408.7], [-85.6, -411.7], [-91.5, -413.8]],
  race: { P: [2056, 2162], L: [2166, 2240] }, patch: [[-90.5, -421], [-84, -424.6], [-76, -421.5], [-72.5, -413.5], [-80, -412.5], [-90, -414.6]],
  marks: [['e', 2062, 2095, -4.95, 'w', [1.6, 3.2]], ['e', 2150, 2173, -4.95, 'w', [1.6, 3.2]], ['e', 2158, 2176, 4.95, 'w', [1.6, 3.2]], ['e', 2223, 2244, -4.6, 'w', [1.6, 3.2]]] };
function zh2CentralLines(c, H) {
  const D = ZH2CL, wc = col(ZH2S.mark.white), zb = H.O.cross.map(H.pl), zs = zb.map(([a, b]) => [a, b, 3.4]);
  const run = ([a, b]) => { const p = []; for (let s = b; s >= a; s -= 2) p.push(c.st.posAt(s / DS, 1, 0)); return p; };
  for (const [k, back] of [['P', 'side'], ['L', 'side']]) { const K = zh2Curve(D[k]), r = run(D.race[k]), out = zh2Offset(K, k === 'P' ? -1.6 : -3.2), line = zh2Offset(K, 0.4);
    H.area('asphalt', K.concat(r), [], 1); H.area(back, K.concat(out.reverse()), [], 2); zh2KerbRun(H, K, zs);
    let p = []; for (const q of line.concat([null])) { if (q && !zb.some(([a, b]) => zh2SegD(q[0], q[1], a, b) < 2.4)) { p.push(q); continue; } if (p.length > 3) zh2Paint(H, p, wc, null); p = []; } }
  H.area('asphalt', D.patch, [], 1);
  { const K = zh2Curve(D.L).filter(q => q[1] < -394 && q[1] > -411), n = 4; // the promenade's own paving dips under the ground there: laid over it, each piece at its corners' heights
    for (let i = 0; i + 1 < K.length; i++) for (let j = 0; j < n; j++) { const P2 = (q, r, u) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, x = (r[1] - q[1]) / l, z = -(r[0] - q[0]) / l, p = [q[0] + x * u, q[1] + z * u]; return [p[0], H.gy(...p), p[1]]; };
      const a = K[i], b = K[i + 1], e = K[i + 2] || [2 * b[0] - a[0], 2 * b[1] - a[1]], u0 = j * 0.8, u1 = u0 + 0.8, q = [P2(a, b, u0), P2(b, e, u0), P2(b, e, u1), P2(a, b, u1)]; if (Math.max(...q.map(v => v[1])) - Math.min(...q.map(v => v[1])) > 0.4) continue; H.lay3('side', q[0], q[1], q[2]); H.lay3('side', q[0], q[2], q[3]); } }
  zh2Marks(c, H, D.marks);
}
// the gaps in the race's edges on the rest of the way (2026-12-28), found from above, metre by metre: guide dashes where it crosses
// an open junction (a side street's mouth keeps its own teeth), and three kerbs that broke off or jumped. wipe: ground cleared
// first ([outline, the layers]; no layers: all of them), then ground laid, kerbs, marks (zh2Marks)
const ZH2GL = {
  wipe: [[[[666.6, -304.2], [665.3, -303.9], [656.1, -285], [647.6, -267.6], [651.5, -267.2], [658, -281], [670.5, -308.5]], ['side', 'walk', 'pave']],
    [[[584, -215], [584, -212.2], [576, -209.4], [560.6, -206.9], [560.6, -209.6], [568, -212], [577, -214]]],
    [[[575.6, -195], [579.4, -195], [579.4, -190.5], [575.6, -190.3]], ['side', 'walk', 'pave']],
    [[[31.1, -130.8], [45.2, -138.6], [44.6, -139.6], [30.5, -131.8]], ['mark']]], // Mühlegasse's middle line, across the turn into Zähringerstrasse
  ground: [['asphalt', [[666.6, -304.2], [665.3, -303.9], [656.1, -285], [647.6, -267.6], [651.5, -267.2], [658, -281], [670.5, -308.5]]],
    ['side', [[584, -215], [584, -213.6], [577, -211.4], [570, -209.5], [564, -208.3], [560.6, -207.8], [560.6, -209.6], [568, -212], [577, -214]]], ['asphalt', [[584, -213.6], [584, -212.2], [576, -209.4], [560.6, -206.9], [560.6, -207.8], [564, -208.3], [570, -209.5], [577, -211.4]]],
    ['asphalt', [[575.6, -195], [579.4, -195], [579.4, -190.5], [575.6, -190.3]]], ['side', [[423.6, -198.2], [431.4, -197.8], [431.4, -195.15], [427.5, -194.85], [423.6, -194.75]]], ['asphalt', [[424.4, -194.8], [427.5, -194.85], [431.4, -195.15], [431.4, -193.2], [424.4, -193.2]]]],
  old: [[[667.6, -308.6], [671.2, -308.6], [667.8, -303], [664.6, -299.4], [662.4, -299.4], [665, -305]], [[424.6, -195.7], [431.1, -196], [431.1, -194.6], [424.6, -194.3]]], // the kerbs' ends taken out there
  kerbs: [[[669.9, -309.9], [668.4, -307], [666.6, -304.6], [665, -302.4], [663.7, -300.1], [662.95, -298.8]], [[584, -213.6], [577, -211.4], [570, -209.5], [564, -208.3], [560.6, -207.8]], [[431.4, -195.15], [427.5, -194.85], [423.6, -194.75]]],
  marks: [['l', [[584, -213.2], [577, -211], [570, -209.1], [564, -207.9], [560.6, -207.4]], 'w'], ['l', [[431.4, -194.8], [427.5, -194.5], [423.6, -194.4]], 'w'], ['l', [[530.6, -204.6], [536.4, -205.2]], 'w', [0.9, 1.8], 0.2],
    ['e', 534, 567, 4.95, 'w', [1.6, 3.2]], ['e', 847, 885, -4.95, 'w', [1.6, 3.2]], ['e', 993, 1007, -4.6, 'w', [1.6, 3.2]],
    ['l', [[233.2, -268], [238.4, -258.8]], 'w', [0.9, 1.8], 0.2], ['l', [[283.2, -42.6], [276.6, -35.2]], 'w', [0.9, 1.8], 0.2],
    ['e', 1478, 1513, 4.95, 'w', [1.6, 3.2]], ['e', 1481, 1499, -4.6, 'w', [1.6, 3.2]], ['e', 1689, 1707, -4.95, 'w', [1.6, 3.2]], ['e', 1784, 1798, 4.7, 'w', [1.6, 3.2]]] };
function zh2LineGaps(c, H) {
  const D = ZH2GL; for (const [k, p] of D.ground) H.area(k, p, [], k === 'asphalt' ? 1 : 2);
  D.own = true; for (const k of D.kerbs) zh2KerbRun(H, zh2Curve(k)); D.own = false; zh2Marks(c, H, D.marks);
}
// the route's lining after the ETH Link (ZH2RL: s0 to s1 m along it): white edge lines inset `in` m from where its asphalt ends either
// side (found every metre in the raster; a junction's mouth or a platform's nose, where the edge strays more than `stray` m from its
// median over ±`med` m, left open; then a mean over ±`mean` m, broken where it steps, no run under `min` m), and a dashed line down the
// middle where the carriageway is `mid` m or wider; none within `rail` m of a tram track or 2.3 m of a crossing's bars
const ZH2RL = { s0: 1124, s1: 2226, paint: 2044, gap: 10, scan: 14, in: 0.45, med: 12, stray: 1.2, mean: 4, min: 8, mid: 6.5, rail: 1.3, railMid: 2.4, foot: 0.06, wall: 0.5 };
function zh2RouteLines(c, H) {
  const R = ZH2RL, ln = ZH2.line, wc = col(ZH2S.mark.white), N = Math.floor(R.s1 - R.s0) + 1;
  const tr = []; for (const p of zh2Tracks(H.O, H.pl)) for (let i = 0; i + 1 < p.length; i++) tr.push([p[i], p[i + 1]]);
  const zb = H.O.cross.map(H.pl), rail = (x, z, d) => tr.some(([a, b]) => Math.abs(a[0] - x) < 60 && Math.abs(a[1] - z) < 60 && zh2SegD(x, z, a, b) < d);
  const Q = []; for (let k = 0; k < N; k++) { const [x, z, dx, dz] = ln.at(R.s0 + k); Q.push({ x, z, nx: -dz, nz: dx }); }
  const at = (k, t) => [Q[k].x + Q[k].nx * t, Q[k].z + Q[k].nz * t], asph = (k, t) => { const [x, z] = at(k, t); return H.ok(x, z) && H.surfAt(x, z) === 1; };
  // the raw edges: the last asphalt from the route line outwards (null: no asphalt under the line, or none ends within scan m)
  // or the foot of a wall: where the ground climbs more than `foot` in a quarter metre (the walled lanes' asphalt runs on under
  // their facing), and wall m further in there, clear of the facing's foot
  const flat = (k, t0, t1) => { const [x0, z0] = at(k, t0), [x1, z1] = at(k, t1); return Math.abs(H.gy(x1, z1) - H.gy(x0, z0)) < R.foot; };
  const raw = [-1, 1].map(sd => Q.map((q, k) => { if (!asph(k, 0)) return null; let t = 0; while (t < R.scan && (asph(k, sd * (t + 0.25)) || asph(k, sd * (t + 0.5))) && flat(k, sd * t, sd * (t + 0.25))) t += 0.25; return t >= R.scan ? null : t + 0.25 - (flat(k, sd * t, sd * (t + 0.25)) ? 0 : R.wall); }));
  const median = (a, k) => { const v = []; for (let j = Math.max(0, k - R.med); j <= Math.min(N - 1, k + R.med); j++) if (a[j] != null) v.push(a[j]); if (v.length < R.med) return null; v.sort((p, q) => p - q); return v[v.length >> 1]; };
  const edge = raw.map(a => { const m = a.map((t, k) => median(a, k)), keep = a.map((t, k) => t != null && m[k] != null && Math.abs(t - m[k]) <= R.stray ? m[k] : null);
    return keep.map((t, k) => { if (t == null) return null; let s = 0, n = 0; for (let j = Math.max(0, k - R.mean); j <= Math.min(N - 1, k + R.mean); j++) if (keep[j] != null) { s += keep[j]; n++; } return s / n; }); });
  // runs of a line's offsets (null breaks), broken where they step more than 0.3 m a metre, none under min m, stopped at crossings
  const runs = (ts) => { const o = []; let r = null; for (let k = 0; k < ts.length; k++) { const t = ts[k], p = t == null ? null : at(k, t);
      if (!p || zb.some(([a, b]) => zh2SegD(p[0], p[1], a, b) < 2.3)) { r = null; continue; } if (!r || Math.abs(t - ts[k - 1]) > 0.3) o.push(r = []); r.push(p); }
    return o.filter(r => r.length >= R.min); };
  // laid exactly on the ground (in the walled lanes the grid folds across the road); none in the measured stretches (ZH2_SV), which
  // have their own (ZH2L): left out piece by piece, so the dashes outside them keep their rhythm
  const HX = { strip: (k, a, b, w, cl) => { if (!(H.svz && H.svz.inside((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) H.strip(k, a, b, w, cl); } };
  const paint = (ts, dash) => { for (const r of runs(ts.slice(0, R.paint - R.s0))) zh2Paint(HX, r, wc, dash); }; // past R.paint: zh2CentralLines
  // a short gap (up to gap m) with no asphalt beyond the line across it is the raster's noise, not a mouth: bridged straight across
  edge.forEach((e, i) => { const sd = i ? 1 : -1; for (let k = 1; k < N; k++) { if (e[k] != null || e[k - 1] == null) continue; let j = k; while (j < N && e[j] == null) j++;
    if (j >= N || j - k > R.gap || Math.abs(e[j] - e[k - 1]) > 0.6) { k = j; continue; } const ta = e[k - 1], tb = e[j], f = (m) => ta + (tb - ta) * (m - k + 1) / (j - k + 1);
    let open = false; for (let m = k; m < j && !open; m++) { if (!asph(m, 0)) open = true; for (let u = 0.75; u <= 2.5 && !open; u += 0.25) if (asph(m, sd * (f(m) + u))) open = true; }
    if (!open) for (let m = k; m < j; m++) e[m] = f(m); k = j; } });
  // On the descent a single section defines asphalt,
  // footway and paint. The metre raster includes side paths and door recesses
  // here, so its last occupied cell is a poor guide to the street edge.
  const street = (sections, walk) => {
    for (let j = 1; j < sections.length; j++) {
      const [s0, l0, r0] = sections[j - 1], [s1, l1, r1] = sections[j];
      for (let s = s0; s <= s1; s++) {
        const k = s - R.s0, t = (s - s0) / (s1 - s0);
        const [x, z, dx, dz] = ln.fr(s);
        Q[k] = { x, z, nx: -dz, nz: dx };
        edge[0][k] = l0 + (l1 - l0) * t;
        edge[1][k] = r0 + (r1 - r0) * t;
        if (s === s0) continue;
        for (const [sd, e] of [[-1, edge[0]], [1, edge[1]]]) {
          const band = (d) => [at(k - 1, sd * (e[k - 1] + d)), at(k, sd * (e[k] + d))];
          const [a, b] = band(0), [u, v] = band(walk);
          for (let l = 0; l < e[k]; l += 0.5) H.stamp(...at(k, sd * l), 1);
          H.drape('asphalt', [at(k - 1, 0), at(k, 0), b, a]);
          H.drape('side', [a, b, v, u]);
        }
      }
    }
  };
  street([[1194, 3.5, 7.4], [1216, 3.85, 8], [1230, 4.15, 7.8], [1288, 4.8, 5], [1310, 4.85, 5.1]], ZH2X.w);
  // Keep the edge line parallel to the station kerb through the crossing.
  for (let s = 2102; s <= 2148; s++) {
    const k = s - R.s0, t = smoothstep(2102, 2114, s) * (1 - smoothstep(2139, 2148, s));
    if (edge[0][k] != null) edge[0][k] += (4.4 - edge[0][k]) * t;
  }
  const [eL, eR] = edge;
  for (const [sd, e] of [[-1, eL], [1, eR]]) paint(e.map((t, k) => { if (t == null || t < 2) return null; const o = sd * (t - R.in), [x, z] = at(k, o); return rail(x, z, R.rail) ? null : o; }), null);
  paint(Q.map((q, k) => { if (eL[k] == null || eR[k] == null || eL[k] + eR[k] < R.mid) return null; const o = (eR[k] - eL[k]) / 2, [x, z] = at(k, o); return rail(x, z, R.railMid) ? null : o; }), ZH2S.mark.dashMid);
  ZH2.rl = { s0: R.s0, N, at, eL, eR }; // the carriageway's edges, for the kerbs out of the Polyterrasse's cut (zh2Exit)
}
// out of the Polyterrasse's cut (the user's drone view, 2026-12-08): from s0 to s1 m along the route, on each side where the
// carriageway has an edge (zh2RouteLines': none across a junction's mouth), a granite kerb on that edge (lowered within low m of a
// crossing), a raised pavement w m wide behind it (paving under the car), and behind that, where the ground is free, a planted
// bed bed m wide: a street tree every tree.gap m (scale tree.s), shrubs between them every shrub m; its own random numbers (seed)
const ZH2X = { s0: 1160, s1: 1287, fill: 1.5, w: 2.4, step: 0.3, low: 2.2, bed: 1.8, tree: { gap: 9, s: [1.25, 1.6] }, shrub: 1.6, seed: 6160 };
function zh2Exit(c, H) {
  const X = ZH2X, E = ZH2.rl; if (!E) return;
  const { T, gy, ok, surfAt } = H, K = ZH2S.kerb, R = mulberry32(X.seed), rg = (a, b) => a + (b - a) * R(), PL = zh2Plants(c, T, R);
  const zb = H.O.cross.map(H.pl), nearZ = (x, z, d) => zb.some(([a, b]) => zh2SegD(x, z, a, b) < d);
  const q = [], solid = (x, z, r) => { const y = gy(x, z); for (const o of c.W.colliders.query(x, z, r + 0.5, q)) { if (o.y0 !== undefined && (y < o.y0 - 0.5 || y > o.y1 + 0.5)) continue;
    if (o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + r) return true; } return false; };
  const k0 = Math.max(0, Math.round(X.s0 - E.s0)), k1 = Math.min(E.N - 1, Math.round(X.s1 - E.s0)), L2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const kerb = (a, b) => { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05 || !ok(a[0], a[1]) || !ok(b[0], b[1])) return;
    zh2Kerb(T, gy, a, b, nearZ(mx, mz, X.low) ? 0.03 : K.up); };
  const beds = [], r = X.w, P2 = (kf, o) => { const i = Math.min(Math.floor(kf), k1 - 1), u = kf - i; return L2(E.at(i, o), E.at(i + 1, o), u); };
  for (const [sd, e] of [[-1, E.eL], [1, E.eR]]) {
    // each metre: the edge t, whether the pavement fits (free) and whether what stops it is another road's asphalt (a mouth)
    const S = []; for (let k = k0; k <= k1; k++) { const t = e[k]; if (t == null || t < 2) { const p = e[k - 1] != null ? E.at(k, sd * (e[k - 1] + 1.5)) : null; S[k] = { mouth: !!p && surfAt(p[0], p[1]) === 1 }; continue; }
      const b = E.at(k, sd * (t + X.w)), m = E.at(k, sd * (t + X.w / 2)), road = surfAt(b[0], b[1]) === 1 || surfAt(m[0], m[1]) === 1;
      S[k] = { t, free: ok(b[0], b[1]) && !road && !solid(m[0], m[1], 0.2), mouth: road }; } // not into another road or a wall
    const on = (k) => k > k0 && S[k].free && S[k - 1].free && Math.abs(S[k].t - S[k - 1].t) <= 0.3; // the metre k-1..k is laid
    // runs of laid metres; an end next to a mouth turns its kerb round a quarter circle of radius r into the side street's edge
    for (let k = k0 + 1; k <= k1; k++) { if (!on(k)) continue; let j = k; while (j + 1 <= k1 && on(j + 1)) j++;
      const ka = k - 1, kb = j, ma = ka > k0 && S[ka - 1].mouth, mb = kb < k1 && S[kb + 1].mouth;
      const tf = (kf) => { const i = Math.min(Math.floor(kf), kb - 1), u = kf - i; return S[i].t + (S[i + 1].t - S[i].t) * u; };
      const rnd = (kf) => { const d = Math.min(ma ? kf - ka : 1e9, mb ? kb - kf : 1e9); return d < r ? r - Math.sqrt(r * r - (r - d) * (r - d)) : 0; };
      const sub = (kf) => { const t = tf(kf), o = rnd(kf); return { t, o, e: P2(kf, sd * t), a: P2(kf, sd * (t + o)), b: P2(kf, sd * (t + X.w)) }; };
      for (let q = ka; q < kb; q++) { const n = (ma && q - ka < r) || (mb && kb - q - 1 < r) ? 4 : 1; // finer through a corner
        for (let w = 0; w < n; w++) { const A = sub(q + w / n), B = sub(q + (w + 1) / n);
          if (A.o < X.w - 0.02 || B.o < X.w - 0.02) { H.drape('side', [A.a, B.a, B.b, A.b]); kerb(A.a, B.a); }
          if (A.o > 0.01 || B.o > 0.01) { H.drape('asphalt', [A.e, B.e, B.a, A.a]); for (let v = 0.15; v < 1; v += 0.3) for (let u = 0.25; u < 1; u += 0.5) { const p = L2(L2(A.e, A.a, v), L2(B.e, B.a, v), u); H.stamp(p[0], p[1], 1); } } }
        const a0 = E.at(q, sd * S[q].t), a1 = E.at(q + 1, sd * S[q + 1].t), b0 = E.at(q, sd * (S[q].t + X.w)), b1 = E.at(q + 1, sd * (S[q + 1].t + X.w));
        // the carriageway out to the kerb: where the raster's asphalt stops short of the smoothed edge (by a crossing), the gap paved
        { const g0 = E.at(q, sd * (S[q].t - X.fill)), g1 = E.at(q + 1, sd * (S[q + 1].t - X.fill));
          for (let v = 0.1; v < 1; v += 0.2) for (const u of [0.25, 0.75]) { const p = L2(L2(g0, a0, v), L2(g1, a1, v), u); if (!surfAt(p[0], p[1])) H.stamp(p[0], p[1], 1); }
          H.drape('asphalt', [g0, g1, a1, a0]); }
        for (let u = 0.25; u < 1; u += 0.5) for (let v = 0.1; v < 1; v += X.step / X.w) { const p = L2(L2(a0, b0, v), L2(a1, b1, v), u), o = rnd(q + u); if (v * X.w > o + 0.15) H.stamp(p[0], p[1], 2); }
        const f = E.at(q + 1, sd * (S[q + 1].t + X.w + X.bed)), g = E.at(q + 1, sd * (S[q + 1].t + X.w + X.bed / 2)), pf = E.at(q, sd * (S[q].t + X.w + X.bed));
        if (ok(f[0], f[1]) && !surfAt(f[0], f[1]) && !surfAt(g[0], g[1]) && !solid(g[0], g[1], 0.3) && c.occFree(g[0], g[1], 0.3)) beds.push({ sd, k: q + 1, a: b0, b: b1, f, pf, g }); }
      // the bed's end at a mouth kerbed too, along the side street's edge
      for (const [m, kk] of [[ma, ka], [mb, kb]]) if (m) kerb(E.at(kk, sd * (S[kk].t + X.w)), E.at(kk, sd * (S[kk].t + X.w + X.bed)));
      k = j; } }
  // the beds: one strip each run of free metres, a tree every gap m along it, shrubs between
  let last = { '-1': -1e9, '1': -1e9 }, lastS = { '-1': -1e9, '1': -1e9 }, nT = 0, nS = 0;
  for (const B of beds) { H.drape('plant', [B.a, B.b, B.f, B.pf]); const [x, z] = B.g, y = gy(x, z);
    if (B.k - last[B.sd] >= X.tree.gap && !solid(x, z, 1.0)) { PL.tree(x, y, z, rg(X.tree.s[0], X.tree.s[1])); last[B.sd] = lastS[B.sd] = B.k; nT++; }
    else if (B.k - lastS[B.sd] >= X.shrub && B.k - last[B.sd] > 1.5) { PL.shrub(x + rg(-0.2, 0.2), y, z + rg(-0.2, 0.2), rg(0.55, 0.75)); lastS[B.sd] = B.k; nS++; } }
  ZH2.exit = { beds: beds.length, trees: nT, shrubs: nS };
}
function zh2PuZone(Z = ZH2PU.zone) {
  const cm = [];
  for (const t of THREE.ShapeUtils.triangulateShape(Z.map(q => new THREE.Vector2(q[0], q[1])), [])) for (const i of t) cm.push(Math.round(Z[i][0] * 100), Math.round(Z[i][1] * 100));
  return zh2ZoneOf({ zone: cm, cut: cm, o: [0, 0, 0] });
}
// how far behind the wall along Tannenstrasse (ZH2PU.bank) a point is, null past its ends
function zh2PuBank(x, z) {
  const { a, b } = ZH2PU.bank, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), u = ((x - a[0]) * dx + (z - a[1]) * dz) / L;
  return u < 0 || u > L ? null : ((z - a[1]) * dx - (x - a[0]) * dz) / L;
}
// the path's grid points at its own height (from ZH2, once the lanes' floors are laid; x, z, the grid's own y -> the height or null)
function zh2PuGrade(x, z, y) {
  const G = ZH2PU.grade, P = G.path; let c = false;
  for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const [xa, za] = P[a], [xb, zb] = P[b]; if ((za > z) !== (zb > z) && x < xa + (xb - xa) * (z - za) / (zb - za)) c = !c; }
  if (!c) { const B = ZH2PU.bank, d = zh2PuBank(x, z); return d !== null && d > -B.front && d < B.foot ? Math.min(y, B.h0 + B.k * (x - B.a[0])) : null; }
  for (let i = 0; i + 1 < G.y.length; i++) { const [z0, y0] = G.y[i], [z1, y1] = G.y[i + 1]; if (z >= z0 && z <= z1) return y0 + (y1 - y0) * (z - z0) / (z1 - z0); }
  return null;
}
// triangles collected into one mesh in MAT.vc: tri/quad face along hint, a colour per face; ribbonOf a closed or open profile swept
function zh2Mesher() {
  const pos = [], nor = [], cl = [], cache = {}, C = (q) => typeof q === 'string' ? cache[q] || (cache[q] = col(q)) : q;
  const tri = (a, b, d, hint, q) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.hypot(nx, ny, nz); if (L < 1e-7) return;
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { const t = b; b = d; d = t; nx = -nx; ny = -ny; nz = -nz; }
    const c2 = C(q); for (const p of [a, b, d]) { pos.push(p[0], p[1], p[2]); nor.push(nx / L, ny / L, nz / L); cl.push(c2.r, c2.g, c2.b); } };
  const quad = (a, b, d, e, hint, q) => { tri(a, b, d, hint, q); tri(a, d, e, hint, q); };
  // a flat polygon [x, z] at height y, facing up
  const flat = (P, y, q) => { for (const t of THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), [])) tri(...t.map(i => [P[i][0], y, P[i][1]]), [0, 1, 0], q); };
  // a clipped hedge along S ({ p: (off, y) -> [x, y, z], y: its foot, n: [x, z] the offsets' way }), off from w0 to w1 (or its own width w), h high, its lumps by r
  const hedge = (S, w0, w1, h, cols, r) => {
    const rg = (a, b) => a + (b - a) * r(), prof = [[0, -0.15], [-0.04, 0.55], [0.12, 0.92], [0.5, 1], [0.88, 0.93], [1.04, 0.55], [1, -0.15]], W = w1 - w0;
    const rings = S.map(s => { const k = rg(0.93, 1.08); return prof.map(([u, v]) => s.p(w0 + (s.w || W) * u + (v > 0 ? rg(-0.05, 0.05) : 0), s.y + (v > 0 ? v * h * k + rg(-0.03, 0.03) : v))); });
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < prof.length; j++) { const n = S[i].n, um = (prof[j][0] + prof[j + 1][0]) / 2 - 0.5, up = j > 0 && j < 5 ? 1 : 0.1, q = cols[Math.floor(r() * cols.length) % cols.length], h2 = [n[0] * um * 2, up, n[1] * um * 2];
      tri(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], h2, q); tri(rings[i][j], rings[i + 1][j + 1], rings[i][j + 1], h2, cols[Math.floor(r() * cols.length) % cols.length]); }
    for (const [i, sg] of [[0, -1], [rings.length - 1, 1]]) { const o = rings[i], k = sg < 0 ? 1 : i - 1, d = [o[0][0] - rings[k][0][0], 0, o[0][2] - rings[k][0][2]]; for (let j = 1; j + 1 < prof.length; j++) tri(o[0], o[j], o[j + 1], d, cols[0]); } };
  const mesh = (W, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, MAT.vc); m.name = name; m.castShadow = true; m.receiveShadow = true; W.group.add(m); return pos.length / 9; };
  return { tri, quad, flat, hedge, mesh };
}
// a walled lane's two faces from s0 to s1 on their feet (LN.inner, zh2Lanes), each smoothed into one line: per side and metre
// { s, l: the face's offset, h: the floor, T: the wall's top, p: (offset beyond the face, y) -> [x, y, z], n }
function zh2PuFaces(s0, s1) {
  const LN = ZH2.LANES.list[0], ln = ZH2.line, at = ZH2.at, out = {};
  for (const sd of [-1, 1]) { const inn = LN.inner[sd], k0 = Math.round(s0 - LN.s0), k1 = Math.round(s1 - LN.s0), L = [], T = [];
    let first = k0; while (first < k1 && !(inn[first] < 9)) first++;
    for (let k = 0; k < inn.length; k++) { const l = k < first ? inn[first] : inn[k]; L[k] = l < 9 ? l : NaN; const [x, z, dx, dz] = ln.fr(LN.s0 + k); let m = -1e9; for (let v = 0.5; v <= 3; v += 0.5) { const y = at(x - dz * (L[k] + v) * sd, z + dx * (L[k] + v) * sd); if (y === y && y > m) m = y; } T[k] = m > -1e8 ? m : NaN; }
    const sm = (A, k, sig) => { let t = 0, w = 0; for (let j = -3 * sig; j <= 3 * sig; j++) { const q = Math.max(first - 8, Math.min(k1, k + j)), v = A[q]; if (v !== v || v === undefined) continue; const g = Math.exp(-0.5 * (j / sig) ** 2); t += v * g; w += g; } return w ? t / w : NaN; };
    const S = []; for (let k = k0; k <= k1; k++) { const s = LN.s0 + k, [x, z, dx, dz] = ln.fr(s), nx = -dz * sd, nz = dx * sd, l = sm(L, k, 3) - (sd > 0 ? 0.4 * (1 - smoothstep(1012, 1024, s)) : 0), Tk = Math.max(sm(T, k, 3), sd < 0 && s < 1013 ? ZH2PU.bank.top : -1e9) + 0.03; if (l !== l || Tk !== Tk) continue; const f = smoothstep(ZH2PU.hedge.s[0], ZH2PU.hedge.s[1], s), hw = sd > 0 ? lerp(...ZH2PU.hedge.w, f) : 1.65;
      S.push({ s, l, h: LN.floor[k], T: Tk, y: Tk, wall: k >= first, hw, dk: hw + 0.62, n: [nx, nz], d: [dx, dz], p: (o, y) => [x + nx * (l + o), y, z + nz * (l + o)] }); }
    out[sd] = S; }
  return out;
}
// the ground: before the objects, with OpenStreetMap's layers out of the zone and the survey's stretch cut from what is laid here
function zh2PuGround(c, H) {
  const U = ZH2PU, F = U.faces = zh2PuFaces(1003, ZH2K.s0 - 0.5), W = F[1], E = F[-1], Z = U.zone, K = ZH2S.kerb, LF = zh2LinkFrame(), q2 = (p) => [p[0], p[2]];
  for (let x = 145; x < 215; x++) for (let z = -441; z < -376; z++) if (zhIn(x + 0.5, z + 0.5, Z) && !(H.svz && H.svz.inside(x + 0.5, z + 0.5))) H.clearAt(x + 0.5, z + 0.5);
  H.puCut(false);
  // the street into the cut: kerb to kerb, from where the hedge's strip meets the wall wall to wall
  const wS = W.filter(o => o.s >= 1013), wall = wS.map(o => q2(o.p(0.15, 0)));
  const kE = U.edge.filter(q => q[0] < 180.6 && q[1] < -430); for (let s = 1010; s <= ZH2K.s0; s += 5) kE.push(LF.p(s, -U.east)); kE.push(LF.p(ZH2K.s0, -U.east));
  H.area('asphalt', [U.road[0], ...U.kerb, ...wall, LF.p(ZH2K.s0, 5.4), ...kE.slice().reverse()], [], 1);
  // the pavement along its east wall, behind a flat granite kerb
  H.area('side', [...kE, ...E.slice().reverse().map(o => q2(o.p(0.2, 0))), [186, -435], [186, -439]], [], 2);
  // the path: asphalt from the street up to the slabs, round the station's steps and along the house
  const back = wS.filter(o => o.s >= 1015).map(o => q2(o.p(o.dk, 0))), zq = (o) => o[1], up = back.filter(o => zq(o) < U.slabs), rest = back.filter(o => zq(o) >= U.slabs), cutAt = [up[up.length - 1][0] + (U.slabs - zq(up[up.length - 1])) * 0.31, U.slabs];
  H.area('side', [[163.9, -438.2], U.road[0], ...U.kerb, ...U.strip.slice(1), ...up, cutAt, [168.4, U.slabs], U.pav[1], U.pav[0], [164.4, -417.1], [156.2, -414.4], [154.4, -414.9], [153.4, -418.9], [163.1, -423.3], ...U.steps.out.slice().reverse(), [164.5, -434.6]], [], 2);
  H.area('slab', [[165.2, -395.2], U.pav[1], [168.4, U.slabs], cutAt, ...rest, LF.p(ZH2K.s0 - 0.4, 7.6), LF.p(ZH2K.s0 - 0.4, 15.6), [177.2, -379.9], [174.2, -389.3], [170.8, -388.4], [168.9, -394.1], [165.6, -393]], [], 2);
  // the planted strips: under the hedge from its end by the street to the wall, the garden's, the raised bed's, the beds up by the ETH
  H.area('plant', [U.kerb[2], ...wall.filter((q, i) => wS[i].s <= 1016), ...back.slice(0, 2).reverse(), U.strip[1]], [], 0);
  H.area('plant', U.garden, [], 0); H.area('plant', U.bed, [], 0);
  H.area('plant', [[156.2, -414.4], [164.4, -417.1], [163.1, -414.4], [154.5, -411.6], [154.4, -414.9]], [], 0);
  H.area('side', [[153.7, -417.4], [154.5, -414.9], [152.9, -411.1], [152.2, -410.3], [150.2, -407.3], [148.4, -407.7], [148.5, -409.4], [144.9, -408.7], [143.8, -411.2], [145.6, -414.7], [147.5, -415.5]], [], 2); // west of the station, down its steps
  H.area('plant', [[153.4, -418.9], [153.7, -417.4], [147.5, -415.5], [145.6, -414.7], [145.4, -416.3], [148.1, -416.4]], [], 0);
  H.area('slab', [[163.4, -385.8], [170.9, -388.3], [169.6, -387.9], [172.2, -379.6], [171.5, -378], [165.9, -378.2]], [], 2);
  H.area('side', U.lane, [U.beds[1]], 2); for (const b of U.beds) H.area('plant', b, [], 0);
  // the kerbs: raised along the street's west side, flat along the east pavement
  for (let i = 0; i + 1 < U.kerb.length; i++) zh2Kerb(H.T, H.gy, U.kerb[i], U.kerb[i + 1]);
  const kc = new THREE.Color('#f1efe8'); for (let i = 0; i + 1 < kE.length; i++) H.strip('mark', kE[i], kE[i + 1], 0.16, kc);
  // under the seam with the survey's stretch: its asphalt and this one's end a hair apart
  H.svCut(false); for (const [k, a, b] of [['pave', [160, -434.6], [170.4, -434.6]], ['asphalt', [170.9, -436.9], [178.6, -436.9]], ['pave', [180.4, -436.9], [186, -436.9]], ['pave', [184, -434.8], [192, -434.8]]]) H.strip(k, a, b, 1);
  { const arc = U.edge.filter(q => q[0] > 179.7 && q[0] < 186); H.area('side', [[186.3, -438.95], ...arc, [180, -436.4], [186.3, -437.4]], [], 2); // the pavement out to the kerb's white line round the corner
    H.area('asphalt', U.tip, [], 1); } H.svCut(true);
  // the paint: the fire lane's lines with their caps, its lettering, the four yellow bars across the cut's mouth
  const yc = col(ZH2S.mark.yellow), LN = U.lines, cap = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L * LN.cap / 2, nz = (q[0] - p[0]) / L * LN.cap / 2; H.strip('mark', [p[0] - nx, p[1] - nz], [p[0] + nx, p[1] + nz], 0.14, yc); };
  for (const P of [LN.w, LN.e]) { zh2Paint(H, P, yc, null, 0.14); cap(P[0], P[1]); cap(P[P.length - 1], P[P.length - 2]); }
  ['FREIHALTEN', 'ZUFAHRT', 'FEUERWEHR'].forEach((t, i) => zh2Text(H, t, [U.text.at[0], U.text.at[1] + (i - 1) * U.text.dy - U.text.h / 2], [0, 1], U.text.h, U.text.w, yc));
  const B = U.zebra, zc = col(ZH2C.zebra); for (let i = 0; i < B.n; i++) { const x = B.a[0] + B.step[0] * i, z = B.a[1] + B.step[1] * i, u = B.len / 2; H.strip('mark', [x - B.dir[0] * u, z - B.dir[1] * u], [x + B.dir[0] * u, z + B.dir[1] * u], B.w, zc); }
  H.puCut(true);
}
// what stands on it: the cut's walls with their hedge and ivy, the station with its steps, bicycles, beds, trees, people
function zh2PolyUp(c, H) {
  const U = ZH2PU, { T, gy } = H, C = U.col, R = c.R.f, rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length) % a.length], M = zh2Mesher(), up = [0, 1, 0], PL = zh2Plants(c, T, R), L = ZH2C.lift;
  /* the cut's walls: face, coping, the deck behind it; the hedge (west) or ivy and a low hedge (east) */
  for (const sd of [1, -1]) { const S = U.faces[sd].filter(o => sd > 0 ? o.s >= 1013 : true);
    for (let q = 0; q + 1 < S.length; q++) { const a = S[q], b = S[q + 1], inw = [-(a.n[0] + b.n[0]), 0, -(a.n[1] + b.n[1])], outw = [-inw[0], 0, -inw[2]];
      M.quad(a.p(0, a.h - 0.4), b.p(0, b.h - 0.4), b.p(0, b.T), a.p(0, a.T), inw, C.conc);
      M.quad(a.p(-0.012, a.h + 0.08), b.p(-0.012, b.h + 0.08), b.p(-0.012, b.h + 0.16), a.p(-0.012, a.h + 0.16), inw, '#6f6c66');
      M.quad(a.p(-0.06, a.T - 0.06), b.p(-0.06, b.T - 0.06), b.p(-0.06, b.T + 0.12), a.p(-0.06, a.T + 0.12), inw, C.cope);
      M.quad(a.p(-0.06, a.T + 0.12), b.p(-0.06, b.T + 0.12), b.p(0.32, b.T + 0.12), a.p(0.32, a.T + 0.12), up, C.cope);
      M.quad(a.p(0.32, a.T + 0.12), b.p(0.32, b.T + 0.12), b.p(0.32, b.T), a.p(0.32, a.T), outw, C.cope);
      M.quad(a.p(0.32, a.T + 0.03), b.p(0.32, b.T + 0.03), b.p(b.dk, b.T + 0.03), a.p(a.dk, a.T + 0.03), up, C.soil);
      // a flush granite edging at the deck's back, down into the ground
      M.quad(a.p(a.dk, a.T + 0.16), b.p(b.dk, b.T + 0.16), b.p(b.dk + 0.14, b.T + 0.16), a.p(a.dk + 0.14, a.T + 0.16), up, C.cope); M.quad(a.p(a.dk, a.T + 0.16), b.p(b.dk, b.T + 0.16), b.p(b.dk, b.T), a.p(a.dk, a.T), inw, C.cope);
      M.quad(a.p(a.dk + 0.14, a.T + 0.16), b.p(b.dk + 0.14, b.T + 0.16), b.p(b.dk + 0.14, b.T - 0.7), a.p(a.dk + 0.14, a.T - 0.7), outw, C.cope);
      if (Math.round(a.s) % 6 === 0 && a.T - a.h > 0.9) { const p = a.p(-0.01, a.h + 0.1); T.add(P.box, p[0], p[1], p[2], Math.atan2(a.d[0], a.d[1]), 0.03, a.T - a.h - 0.16, 0.05, '#8d8a83'); } }
    { const o = S[0], hint = [-o.d[0], 0, -o.d[1]]; M.quad(o.p(-0.06, o.h - 0.4), o.p(o.dk + 0.14, o.h - 0.4), o.p(o.dk + 0.14, o.T + 0.14), o.p(-0.06, o.T + 0.12), hint, C.conc); }
    // ivy hanging over the face: a ragged curtain, its hem from a slow wave and a jitter
    { const ph = rg(0, 9), n = S.length * 2 - 1, P0 = []; for (let i = 0; i < n; i++) { const o = S[i >> 1], o1 = S[Math.min(S.length - 1, (i >> 1) + 1)], f = (i & 1) / 2, wv = 0.5 + 0.32 * Math.sin(i * 0.21 + ph) + 0.18 * Math.sin(i * 0.53 + ph * 2), mx = o.T - o.h, d = Math.max(0, sd < 0 ? 0.2 + 0.72 * wv : (wv - 0.62) * 1.7) * mx + (sd < 0 || wv > 0.62 ? rg(-0.12, 0.16) : 0);
        const pt = (off, dy) => { const a = o.p(off, o.T + dy), b = o1.p(off, o1.T + dy); return a.map((v, k) => v + (b[k] - v) * f); }; P0.push({ d: Math.min(d, mx - 0.25), pt, bulge: rg(0.1, 0.2), n: o.n }); }
      for (let i = 0; i + 1 < n; i++) { const a = P0[i], b = P0[i + 1]; if (a.d < 0.12 && b.d < 0.12) continue; const inw = [-a.n[0], 0.1, -a.n[1]], da = Math.max(a.d, 0.05), db = Math.max(b.d, 0.05);
        const A0 = a.pt(0.2, 0.17), B0 = b.pt(0.2, 0.17), A1 = a.pt(-a.bulge, 0.1), B1 = b.pt(-b.bulge, 0.1), A2 = a.pt(-a.bulge * 0.9, -da * 0.5), B2 = b.pt(-b.bulge * 0.9, -db * 0.5), A3 = a.pt(-0.03, -da), B3 = b.pt(-0.03, -db);
        M.tri(A0, B0, B1, [inw[0], 2, inw[2]], pick(C.ivy)); M.tri(A0, B1, A1, [inw[0], 2, inw[2]], pick(C.ivy)); M.tri(A1, B1, B2, inw, pick(C.ivy)); M.tri(A1, B2, A2, inw, pick(C.ivy)); M.tri(A2, B2, B3, inw, pick(C.ivy)); M.tri(A2, B3, A3, inw, pick(C.ivy)); } }
    M.hedge(S.map(o => ({ p: o.p, y: o.T + 0.02, n: o.n, w: o.hw })), 0.42, 0, sd > 0 ? U.hedge.h : 0.8, C.hedge, R);
    for (const o of S) c.occAdd(...[0, 2].map(k => o.p(1.3, 0)[k]), 1.2); }
  // the corner by Tannenstrasse: the east wall's end round to the survey's wall, and the bank behind that one (ZH2PU.bank)
  { const B = U.bank, o = U.faces[-1][0], a = o.p(0, 0), Lb = Math.hypot(B.b[0] - B.a[0], B.b[1] - B.a[1]), t = [(B.b[0] - B.a[0]) / Lb, (B.b[1] - B.a[1]) / Lb], n = [t[1], 0, -t[0]], q = (u, d, y) => [B.a[0] + t[0] * u - n[0] * d, y, B.a[1] + t[1] * u - n[2] * d], ua = (a[0] - B.a[0]) * t[0] + (a[2] - B.a[1]) * t[1], ub = ua + 3.2, T1 = o.T;
    M.quad(q(ua, 0, 42.3), q(ub, 0, 42.3), q(ub, 0, T1), q(ua, 0, T1), n, C.conc); M.quad(q(ua, -0.05, T1 + 0.12), q(ub, -0.05, T1 + 0.12), q(ub, 0.32, T1 + 0.12), q(ua, 0.32, T1 + 0.12), up, C.cope); M.quad(q(ua, -0.05, T1 - 0.06), q(ub, -0.05, T1 - 0.06), q(ub, -0.05, T1 + 0.12), q(ua, -0.05, T1 + 0.12), n, C.cope);
    for (let u = ua; u < Lb; u += 2) M.quad(q(u, 0.1, B.top), q(Math.min(Lb, u + 2), 0.1, B.top), q(Math.min(Lb, u + 2), B.back, B.top), q(u, B.back, B.top), up, pick(['#5f7038', '#66773c', '#596a35']));
    for (let u = ua + 2.2; u < ua + 5; u += 0.9) { const p = q(u, 1.2 + rg(-0.2, 0.4), B.top); PL.shrub(p[0], p[1], p[2], rg(0.7, 0.95)); }
    { const m = q((ua + ub) / 2, 0.25, 0); c.addBox(m[0], m[2], 0.3, (ub - ua) / 2, Math.atan2(t[0], t[1]), 'wall'); } }
  // the strip north of the wall, by the street: low shrubs
  { const a = U.kerb[2], b = U.strip[1], o = U.faces[1].find(q => q.s >= 1013), e = o.p(1.2, 0), m = [(a[0] + b[0]) / 2, -426.6]; for (let k = 0; k <= 7; k++) { const f = k / 7, x = m[0] + (e[0] - m[0]) * f, z = m[1] + (e[2] - m[1]) * f; PL.shrub(x, gy(x, z), z, 0.42 + 0.12 * f); } }
  /* the station's steps and landing */
  { const S = U.steps, n = S.n, at = (i, t) => { const a = S.out[i], b = S.in[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, N = S.out.length;
    for (let k = 0; k < n; k++) { const y0 = S.y0 + (S.y1 - S.y0) * k / n - (k ? 0 : 0.4), y1 = S.y0 + (S.y1 - S.y0) * (k + 1) / n, t0 = k / n, t1 = k === n - 1 ? 1 : (k + 1) / n;
      for (let i = 0; i + 1 < N; i++) { const a = at(i, t0), b = at(i + 1, t0), a1 = at(i, t1), b1 = at(i + 1, t1), h = [a[0] - a1[0], 0, a[1] - a1[1]];
        M.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], h, C.riser); M.quad([a[0], y1, a[1]], [b[0], y1, b[1]], [b1[0], y1, b1[1]], [a1[0], y1, a1[1]], up, C.step); }
      for (const [i, j] of [[0, 1], [N - 1, N - 2]]) { const a = at(i, t0), a1 = at(i, 1), o = S.out[j], h = [S.out[i][0] - o[0], 0, S.out[i][1] - o[1]]; M.quad([a[0], 41.4, a[1]], [a1[0], 41.4, a1[1]], [a1[0], y1, a1[1]], [a[0], y1, a[1]], h, C.riser); } }
    M.flat([...S.in, [160.0, -429.6], [160.6, -430.4]], S.y1, C.landing);
    // the wall down to the garden on the landing's north side, its railing; a handrail either end of the steps and one down the middle
    const wl = (a, b, y0, y1, w, cl) => { const Lw = Math.hypot(b[0] - a[0], b[1] - a[1]); T.add(P.box, (a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), w, y1 - y0, Lw, cl); };
    wl([160.2, -430.2], [163.6, -432.1], 41, S.y1 + 0.12, 0.25, C.conc); wl([163.6, -432.1], [165.5, -433.1], 41, S.y0 + 0.75, 0.25, C.conc);
    for (let k = 0; k <= 4; k++) T.add(P.cyl5, 160.3 + 3.2 * k / 4, S.y1 + 0.1, -430.25 - 1.8 * k / 4, 0, 0.03, 0.95, 0.03, '#3a3d40'); wl([160.3, -430.25], [163.5, -432.05], S.y1 + 1.0, S.y1 + 1.06, 0.05, '#3a3d40');
    for (const i of [1, 5]) { const a = at(i, 0.02), b = at(i, 1.02), Lh = Math.hypot(b[0] - a[0], b[1] - a[1]), dy = S.y1 - S.y0; for (const [p, y] of [[a, S.y0], [b, S.y1]]) T.add(P.cyl5, p[0], y, p[1], 0, 0.03, 0.95, 0.03, '#3a3d40');
      T.add(P.box, (a[0] + b[0]) / 2, (S.y0 + S.y1) / 2 + 0.92, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 0.05, 0.05, Math.hypot(Lh, dy), '#3a3d40', 0, -Math.atan2(dy, Lh)); }
    for (let i = 0; i + 1 < N; i++) { const a = S.out[i], b = S.out[i + 1]; c.addBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.15, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.1, Math.atan2(b[0] - a[0], b[1] - a[1]), 'wall'); }
    U.landY = S.y1; }
  zh2PuHouse(c, H, M);
  /* the steps down to the lower terrace between the pavilion and the raised bed, the bed's edge */
  { for (const S of U.stairs) { const n = S.n, at = (e, t) => [S.a[e][0] + (S.b[e][0] - S.a[e][0]) * t, S.a[e][1] + (S.b[e][1] - S.a[e][1]) * t], fwd = [S.b[0][0] - S.a[0][0], 0, S.b[0][1] - S.a[0][1]];
    for (let k = 0; k < n; k++) { const y1 = S.y0 + 0.1 + (S.y1 - S.y0) * k / n, y0 = y1 + (S.y1 - S.y0) / n - (k === n - 1 ? 0.3 : 0), a = at(0, k / n), b = at(1, k / n), a1 = at(0, (k + 1) / n), b1 = at(1, (k + 1) / n);
      M.quad([a[0], y1, a[1]], [b[0], y1, b[1]], [b1[0], y1, b1[1]], [a1[0], y1, a1[1]], up, C.step); M.quad([a1[0], y0, a1[1]], [b1[0], y0, b1[1]], [b1[0], y1, b1[1]], [a1[0], y1, a1[1]], fwd, C.riser); } }
    const wl = (a, b, y0, y1) => { const Lw = Math.hypot(b[0] - a[0], b[1] - a[1]); T.add(P.box, (a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 0.24, y1 - y0, Lw + 0.24, C.conc); c.addBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.14, Lw / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 'wall'); };
    const S = U.stairs[0]; wl(S.a[1], S.b[1], 41, 44.0); wl(S.a[0], S.b[0], 41, 43.75); const B = U.bed; wl(B[0], B[1], 42, 44.1); wl(B[1], B[2], 42, 44.55); }
  /* bicycles on their stands along the pavilion */
  { const B = U.bikes, dx = B.b[0] - B.a[0], dz = B.b[1] - B.a[1], Lb = Math.hypot(dx, dz), ux = dx / Lb, uz = dz / Lb, yw = Math.atan2(uz, -ux), n = Math.floor(Lb / B.step); // square to the wall, a little askew
    for (let k = 0; k <= n; k++) { const s = k * B.step, x = B.a[0] + ux * s, z = B.a[1] + uz * s; if (k % 2 === 0) T.add(P.box, x - uz * 0.55, gy(x, z) + L.side, z + ux * 0.55, yw, 0.04, 0.75, 0.6, '#7d8286'); if (R() < 0.82) zhBike(T, c, x, z, yw + rg(-0.16, 0.16) + 0.35); }
    c.addBox((B.a[0] + B.b[0]) / 2, (B.a[1] + B.b[1]) / 2, 0.9, Lb / 2 + 0.5, Math.atan2(dx, dz), 'house'); }
  /* long wooden tables with benches on the lower terrace, people at them */
  for (const [x, z] of U.tables) { const y = gy(x, z) + L.slab, yw = 0.303, w = ['#a8774c', '#ad7b51', '#a37249'], q = (u, v) => [x + Math.cos(yw) * u + Math.sin(yw) * v, z - Math.sin(yw) * u + Math.cos(yw) * v];
    for (const v of [-1.1, 1.1]) { const p = q(0, v); T.add(P.box, p[0], y, p[1], yw, 0.7, 0.7, 0.08, '#4a4c4e'); } T.add(P.box, x, y + 0.7, z, yw, 0.85, 0.07, 3, pick(w));
    for (const u of [-0.85, 0.85]) { const p = q(u, 0); T.add(P.box, p[0], y, p[1], yw, 0.12, 0.42, 2.6, '#4a4c4e'); T.add(P.box, p[0], y + 0.42, p[1], yw, 0.36, 0.06, 2.9, pick(w)); for (const v of [-0.9, 0, 0.9]) if (R() < 0.4) { const g = q(u, v); zh2Person(T, R, g[0], y, g[1], yw + (u > 0 ? -1 : 1) * Math.PI / 2, true); } }
    c.addBox(x, z, 1.1, 1.5, yw, 'house'); }
  /* the beds: bushes, shrubs, trees */
  const plant = (poly, o) => { const kept = []; zh2Scatter(poly, o.n, R, (x, z) => { const e = Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); })); return e > 0.75 && !kept.some(q => Math.hypot(q[0] - x, q[1] - z) < o.gap) && !(H.svz && H.svz.inside(x, z)); }, (x, z) => { kept.push([x, z]); const y = gy(x, z) + L.plant; if (R() < o.big) PL.bush(x, y, z, rg(0.8, 1.25)); else PL.shrub(x, y, z, rg(0.7, 1.05)); }); };
  plant(U.garden, { n: 260, gap: 1.35, big: 0.45 }); plant(U.beds[0], { n: 200, gap: 1.3, big: 0.3 }); plant(U.beds[1], { n: 220, gap: 1.6, big: 0.3 }); plant(U.bed, { n: 120, gap: 1.0, big: 0.25 });
  plant([[156.2, -414.2], [164.4, -416.9], [165, -415.2], [156.8, -412.4]], { n: 60, gap: 1.0, big: 0 }); plant([[153.4, -418.9], [153.7, -417.4], [147.5, -415.5], [145.6, -414.7], [145.4, -416.3], [148.1, -416.4]], { n: 90, gap: 0.9, big: 0 });
  for (const [x, z, h, w, g] of [[149.8, -429.6, 7, 5, 'Taxus'], [184, -430.6, 6.5, 4.6, 'Prunus'], [186.6, -425.6, 4.2, 2.8, 'Taxus'], [200.5, -428.6, 8.5, 6.5, 'Tilia'], [208.5, -432.2, 8.5, 6.5, 'Tilia'], [158.6, -418.6, 5.2, 3.6, 'Prunus'], [162.4, -419.6, 5, 3.4, 'Prunus']]) zh2SvTree(c, T, R, x, z, h, w, g);
  /* lamps, a post box, benches, people */
  for (const [x, z] of [[165.3, -419.6], [172.6, -396.8]]) T.lamp(x, z, 5.5);
  T.add(P.box, 164.75, gy(165, -434.6) + 0.55, -434.9, 0.5, 0.45, 0.75, 0.38, ZH2C.post); T.add(P.box, 164.75, gy(165, -434.6), -434.9, 0.5, 0.12, 0.6, 0.12, '#3a3c3f');
  const person = (x, z, yw, y = gy(x, z) + L.side) => zh2Person(T, R, x, y, z, yw, false);
  person(162.9, -427.4, 1.2, U.landY); person(163.6, -429.3, 2.2, U.landY); person(162.4, -430.1, 0.6, U.landY);
  for (const [x, z, yw] of [[169.6, -431.4, 0.4], [168.9, -430.6, 2.6], [170.4, -423.4, 0.2], [170.9, -421.9, 3.0], [170.2, -413.2, 0.35], [172.6, -406.2, 3.4], [173.3, -405.7, 3.5], [175.7, -394.6, 0.3], [167.4, -437.2, 5.6], [178.3, -386.7, 0.3], [180.7, -384.2, 3.4], [190.3, -408.4, 0.3], [193.6, -398.7, 3.4], [160.5, -420.4, 1.7]]) person(x, z, yw);
  U.tris = M.mesh(c.W, 'zh2:polyup');
}
// the Polybahn's upper station: a half-timbered house on a stone base (Stadt Zürich's model, building 5335, its walls and roof),
// white panels between dark timbers, a gabled roof in dark brown tiles laid in courses; the way in under the gable by the steps
function zh2PuHouse(c, H, M) {
  const Q = ZH2PU.house, C = ZH2PU.col, { T } = H, [ou, ov] = Q.over, up = [0, 1, 0], uy = Math.atan2(Q.u[0], Q.u[1]), vy = Math.atan2(Q.v[0], Q.v[1]);
  const p = (u, v, y) => [Q.o[0] + Q.u[0] * u + Q.v[0] * v, y, Q.o[1] + Q.u[1] * u + Q.v[1] * v], dir = (u, v) => [Q.u[0] * u + Q.v[0] * v, 0, Q.u[1] * u + Q.v[1] * v];
  const f = Q.floor, e = Q.eave, W = Q.W, L = Q.L, rise = (Q.ridge - e) / (W / 2 + 0), topAt = (v) => e + rise * (W / 2 - Math.abs(v - W / 2));
  // the walls: the base, the panels (the gables up to the roof)
  const side = (a, b, h) => { M.quad(p(...a, Q.base), p(...b, Q.base), p(...b, f), p(...a, f), h, C.stone); M.quad(p(...a, f), p(...b, f), p(...b, e), p(...a, e), h, C.panel); };
  side([0, 0], [L, 0], dir(0, -1)); side([0, W], [L, W], dir(0, 1)); side([L, 0], [L, W], dir(1, 0)); side([0, 0], [0, W], dir(-1, 0));
  for (const [u, s] of [[0, -1], [L, 1]]) M.tri(p(u, 0, e), p(u, W, e), p(u, W / 2, Q.ridge), dir(s, 0), C.panel);
  // a beam on a wall: from (a, ya) to (b, yb) along it, w wide, standing 5 cm proud. wall: 'n' | 's' (along u), 'e' | 'w' (along v)
  const beam = (wall, a, ya, b, yb, w = 0.2, cl = C.timber, out = 0.05) => { const lo = wall === 'n' || wall === 's', at = (t, y) => lo ? p(t, wall === 'n' ? -out / 2 : W + out / 2, y) : p(wall === 'e' ? L + out / 2 : -out / 2, t, y), A = at(a, ya), B = at(b, yb), Lh = Math.hypot(b - a, yb - ya);
    const n = lo ? dir(0, wall === 'n' ? -1 : 1) : dir(wall === 'e' ? 1 : -1, 0), t = [(B[0] - A[0]) / Lh, (B[1] - A[1]) / Lh, (B[2] - A[2]) / Lh], cr = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]].map(q => q * w / 2), o = n.map(q => q * out), P1 = (P0, k, d) => P0.map((v, i) => v + cr[i] * k + o[i] * d);
    M.quad(P1(A, 1, 1), P1(B, 1, 1), P1(B, -1, 1), P1(A, -1, 1), n, cl); for (const k of [1, -1]) M.quad(P1(A, k, 1), P1(B, k, 1), P1(B, k, -1), P1(A, k, -1), cr.map(v => v * k), cl); };
  const win = (wall, a, b, y0, y1) => { beam(wall, a, (y0 + y1) / 2, b, (y0 + y1) / 2, y1 - y0, '#2c3a42', 0.03); beam(wall, a, y0, b, y0, 0.1); beam(wall, a, y1, b, y1, 0.1); beam(wall, (a + b) / 2, y0, (a + b) / 2, y1, 0.07, '#e9e4d8', 0.06); beam(wall, a, y0 + (y1 - y0) * 0.62, b, y0 + (y1 - y0) * 0.62, 0.06, '#e9e4d8', 0.06); };
  for (const wall of ['n', 's']) { beam(wall, 0, f + 0.1, L, f + 0.1, 0.24); beam(wall, 0, e - 0.12, L, e - 0.12, 0.24); beam(wall, 0, f + 1.25, L, f + 1.25, 0.16);
    const n = 10; for (let k = 0; k <= n; k++) { const u = L * k / n; beam(wall, Math.min(L - 0.1, Math.max(0.1, u)), f, Math.min(L - 0.1, Math.max(0.1, u)), e, 0.2); if (k === n) break; const u1 = L * (k + 1) / n;
      if (k === 0 || k === n - 1) beam(wall, k ? u + 0.1 : u1 - 0.1, f + 0.15, k ? u1 - 0.1 : u + 0.1, e - 0.2, 0.15); else if (k % 3 === 0) beam(wall, u + 0.1, f + 1.25, u1 - 0.1, f + 0.2, 0.13); else win(wall, u + 0.22, u1 - 0.22, f + 1.38, e - 0.4); } }
  for (const wall of ['e', 'w']) { beam(wall, 0, e, W, e, 0.24); beam(wall, 0.1, f, 0.1, e, 0.2); beam(wall, W - 0.1, f, W - 0.1, e, 0.2);
    // the gable: a king post, a collar, posts and struts
    beam(wall, W / 2, e, W / 2, Q.ridge - 0.15, 0.18); for (const s of [-1, 1]) { beam(wall, W / 2 + s * 1.7, e, W / 2 + s * 1.7, topAt(W / 2 + s * 1.7) - 0.05, 0.16); beam(wall, W / 2 + s * 0.1, e + 0.95, W / 2 + s * 1.65, e + 0.08, 0.14); beam(wall, W / 2 + s * (W / 2), e + 0.02, W / 2, Q.ridge - 0.04, 0.2); }
    if (wall === 'w') continue; // the west end: the Polybahn's portal (zh2Polybahn)
    beam(wall, 0, f + 0.1, 2.1, f + 0.1, 0.24); beam(wall, W - 2.1, f + 0.1, W, f + 0.1, 0.24);
    for (const s of [0, 1]) { const m = (v) => s ? W - v : v; beam(wall, m(2.1), f, m(2.1), e, 0.22); beam(wall, m(0), f + 1.1, m(2.1), f + 1.1, 0.16); beam(wall, m(0.2), f + 1.0, m(1.95), f + 0.2, 0.14); win(wall, Math.min(m(0.45), m(1.8)), Math.max(m(0.45), m(1.8)), f + 1.3, f + 2.5); beam(wall, m(0), f + 2.7, m(2.1), f + 2.7, 0.14); }
    beam(wall, 2.2, f + 1.2, W - 2.2, f + 1.2, 2.4, '#26343b', 0.02); beam(wall, 2.2, f + 2.45, W - 2.2, f + 2.45, 0.16); for (const v of [2.95, W / 2, W - 2.95]) beam(wall, v, f, v, f + 2.4, 0.08, '#c9ccc9', 0.05); } // the glazed doors
  { const q = p(L + 0.14, W / 2, f + 2.62); T.sign(q[0], q[2], uy, 2.5, 0.52, 'POLYBAHN', { bg: '#d8282a', fg: '#ffffff', y: q[1], lift: 0, posts: false, weight: 600 }); }
  // the roof: courses of tiles, each lying a little over the one below, its underside, the bargeboards, ridge tiles
  const vA = -ov, n = 11, ya = (v) => topAt(v) + 0.16;
  for (const s of [0, 1]) { const m = (v) => s ? W - v : v, out = dir(0, s ? 1 : -1);
    for (let k = 0; k < n; k++) { const v0 = vA + (W / 2 - vA) * k / n, v1 = vA + (W / 2 - vA) * (k + 1) / n, cols = 14;
      for (let j = 0; j < cols; j++) { const u0 = -ou + (L + 2 * ou) * j / cols, u1 = -ou + (L + 2 * ou) * (j + 1) / cols; M.quad(p(u0, m(v0), ya(v0) + 0.05), p(u1, m(v0), ya(v0) + 0.05), p(u1, m(v1), ya(v1)), p(u0, m(v1), ya(v1)), [out[0], 3, out[2]], C.roof[(k * 3 + j * 5 + s) % 4]); }
      M.quad(p(-ou, m(v0), ya(v0) + 0.05), p(L + ou, m(v0), ya(v0) + 0.05), p(L + ou, m(v0), ya(v0) - 0.03), p(-ou, m(v0), ya(v0) - 0.03), out, '#2f221d'); }
    M.quad(p(-ou, m(vA), ya(vA) - 0.03), p(L + ou, m(vA), ya(vA) - 0.03), p(L + ou, m(W / 2), ya(W / 2) - 0.12), p(-ou, m(W / 2), ya(W / 2) - 0.12), [0, -1, 0], '#5b463b');
    for (const [u, d] of [[-ou, -1], [L + ou, 1]]) for (const o of [0, 0.06]) M.quad(p(u + d * o, m(vA), ya(vA) - 0.2), p(u + d * o, m(W / 2), ya(W / 2) - 0.2), p(u + d * o, m(W / 2), ya(W / 2) + 0.07), p(u + d * o, m(vA), ya(vA) + 0.07), dir(o ? d : -d, 0), C.timber); }
  { const a = p(L / 2, W / 2, Q.ridge + 0.13); T.add(P.box, a[0], a[1], a[2], uy, 0.3, 0.12, L + 2 * ou, '#3a2a23'); }
}
// a walled street's walls (ZH2.LANES, their feet from zh2Lanes) faced in concrete, one clean line along it (the foot and the
// ground behind smoothed per metre), ivy hanging over them in runs, a hedge along the top; none where skip(s); R its random numbers
function zh2LaneFace(c, T, C, yAt, skip, R, o = {}) {
  const LW = o.lw || 3, TW = o.tw || 2; // how far the foot and the top are smoothed (m either side); o.tmax: the top over the highest ground within tw
  const ln = ZH2.line, at = ZH2.at, ivy = ['#2f4a24', '#3a5a2a', '#2a3f22', '#456b30'], rg = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
  {
    for (const side of [-1, 1]) { const inn = C.inner && C.inner[side]; if (!inn) continue; let run = 0, hedge = 0, hh = 1;
      // the lane wall's foot and the ground's height behind it, per metre, smoothed so the facing runs as one clean line (raw, it stepped with the 2 m grid)
      const N = inn.length, L0 = new Float32Array(N).fill(NaN), TP0 = new Float32Array(N).fill(NaN);
      for (let k = 0; k < N; k++) { const s = C.s0 + k + 0.5, l0 = inn[k]; if (!(l0 < 9) || skip(s)) continue;
        const [x0, z0, dx, dz] = ln.at(s); let top = -1e9; for (let l = l0; l <= l0 + 3; l += 0.5) { const y = at(x0 - dz * l * side, z0 + dx * l * side); if (y === y) top = Math.max(top, y); } L0[k] = l0; TP0[k] = top; }
      const sm = (A, k, w) => { let n = 0, t = 0; for (let j = k - w; j <= k + w; j++) if (j >= 0 && j < N && A[j] === A[j]) { n++; t += A[j]; } return n ? t / n : NaN; };
      const TP = o.tmax ? TP0.map((v, k) => { if (v !== v) return v; let m = v; for (let j = Math.max(0, k - TW); j <= Math.min(N - 1, k + TW); j++) if (TP0[j] > m) m = TP0[j]; return m; }) : TP0;
      for (let k = 0; k < N; k++) { if (L0[k] !== L0[k]) { run = 0; hedge = 0; continue; } const s = C.s0 + k + 0.5, l0 = sm(L0, k, LW), top = sm(TP, k, TW), h = yAt(s);
        const [x0, z0, dx, dz] = ln.at(s), pt = (l) => [x0 - dz * l * side, z0 + dx * l * side];
        if (top - h < 0.8) { hedge = 0; continue; } const la = sm(L0, k - 1, LW), lb = sm(L0, k + 1, LW), wy = Math.atan2(dx, dz) - side * Math.atan2((lb - la) / 2, 1), [wx, wz] = pt(l0 + 1.1);
        // the top slopes from the metre before to the one after: a pitched cap and hedge (per metre level boxes stepped down the slope)
        const tp = (j) => { const v = sm(TP, j, TW); return v === v ? v : top; }, ta = (tp(k - 1) + top) / 2, tb = (tp(k + 1) + top) / 2, pit = -Math.atan2(tb - ta, 1), lo = Math.min(ta, tb);
        T.add(P.box, wx, h - 0.3, wz, wy, 2.2, lo - h + 0.2, 1.12, '#a4a198', 0.02); // the wall up to its top's low end
        T.add(P.box, wx, top - Math.abs(tb - ta) / 2 - 0.12, wz, wy, 2.2, Math.abs(tb - ta) + 0.3, 1.16, '#a4a198', 0.02, pit); // its cap along the slope
        T.add(P.box, ...pt(l0 + 0.06), h + 0.02, wy, 0.04, 0.05, 1.12, '#6f6c66'); // a shadow joint at its foot
        if (k % 6 === 0) T.add(P.box, ...pt(l0 - 0.01), h + 0.02, wy, 0.03, top - h + 0.04, 0.05, '#8d8a83'); // the formwork's joints
        if (run <= 0 && R() < 0.12) run = Math.floor(rg(3, 9)); if (run > 0) { run--; const f = rg(0.45, 0.95); const [ix, iz] = pt(l0 - 0.05);
          T.add(P.box, ix, top + 0.08 - (top - h) * f, iz, wy, 0.12, (top - h) * f, 1.15, pick(ivy), 0.08); T.add(P.box, ...pt(l0 + 0.6), top + 0.06, wy, 1.3, 0.16, 1.15, pick(ivy), 0.08, pit); }
        if (hedge <= 0 && R() < 0.3) { hedge = Math.floor(rg(8, 22)); hh = rg(0.95, 1.2); } if (hedge > 0) { hedge--; const [hx, hz] = pt(l0 + 1.55); if (c.occFree(hx, hz, 0.4)) T.add(P.box, hx, top + 0.05, hz, wy, 1.0, hh + rg(-0.03, 0.03), 1.2, '#3b5a2c', 0.04, pit); else hedge = 0; } } } }
}
// the bicycle painted on a bike lane, as Swiss lanes have it: seen from the side, upright to the rider coming (dir the way it
// rides), drawn out along the lane; k its size (1: 0.95 m wide, 1.05 m long)
function zh2Bike2(H, p, dir, cl, k = 1) {
  const [dx, dz] = dir, wht = cl || new THREE.Color('#f1efe8'), q = ([v, u]) => [p[0] + (dx * (u - 0.17) * 1.45 - dz * v) * k, p[1] + (dz * (u - 0.17) * 1.45 + dx * v) * k], w = 0.055 * k;
  const line = (a, b) => H.strip('mark', q(a), q(b), w, wht), r = 0.2, N = 14, rear = [-0.27, 0], front = [0.27, 0], bb = [-0.03, 0], seat = [-0.11, 0.33], head = [0.17, 0.33];
  for (const h of [rear, front]) for (let a = 0; a < N; a++) { const a0 = a / N * TAU, a1 = (a + 1) / N * TAU, e = 0.012; H.strip('mark', q([h[0] + Math.cos(a0 - e) * r, h[1] + Math.sin(a0 - e) * r]), q([h[0] + Math.cos(a1 + e) * r, h[1] + Math.sin(a1 + e) * r]), w, wht); }
  line(rear, bb); line(rear, seat); line(bb, seat); line(bb, head); line([-0.095, 0.27], [0.155, 0.27]); // the frame
  line(front, [0.145, 0.42]); line([0.12, 0.43], [0.25, 0.43]); line(seat, [-0.125, 0.4]); line([-0.21, 0.41], [-0.05, 0.41]); // the fork and stem, the handlebar, the saddle
}
// a VBZ bus (white, the blue band under its windows, the route's display), len 12 or 18 m (articulated), at x, z facing yaw; solid
function zh2Bus(T, c, x, z, y, yaw, len) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx, W = 2.55, wht = '#f1f1ee', blue = '#1f5fa8', dark = '#1e2a33';
  const at = (u, v) => [x + fx * u + rx * v, z + fz * u + rz * v];
  const box = (u, v, y0, w, h, l, cl, yw = yaw) => { const [px, pz] = at(u, v); T.add(P.box, px, y + y0, pz, yw, w, h, l, cl); };
  const secs = len > 14 ? [[len / 2 - 5.6, 11.2], [-len / 2 + 3.25, 6.5]] : [[0, len]];
  for (const [u, l] of secs) {
    box(u, 0, 0.32, W, 2.7, l, wht); box(u, 0, 3.02, W - 0.2, 0.12, l - 0.3, '#d8d8d4'); // the body, its roof
    for (const sd of [-1, 1]) { box(u, sd * (W / 2 + 0.005), 1.25, 0.02, 1.25, l - 0.6, dark); box(u, sd * (W / 2 + 0.006), 0.55, 0.02, 0.5, l - 0.2, blue); } // windows, the band
    box(u, 0, 3.14, 1.6, 0.35, Math.min(3.5, l * 0.4), '#c9cac8'); // the roof's units
    for (const a of [-1, 1]) { if (l < 7 && a > 0) continue; const [wx, wz] = at(u + a * (l / 2 - 2.3), -(W + 0.04) / 2); T.add(P.cyl8, wx, y + 0.5, wz, yaw + Math.PI / 2, 0.5, W + 0.04, 0.5, '#222', 0, Math.PI / 2, 0); }
    c.addBox(...at(u, 0), W / 2, l / 2, yaw, 'wall', [y - 1, y + 3.3]);
  }
  if (secs.length > 1) { box(len / 2 - 11.2 - 0.25, 0, 0.45, W - 0.2, 2.5, 0.7, '#2c2c2c'); } // the bellows
  const fu = len / 2; box(fu - 0.05, 0, 1.0, W - 0.1, 1.9, 0.12, dark); box(fu - 0.05, 0, 2.7, 1.6, 0.26, 0.14, '#ff9d2e'); // the windscreen, the route's display
  for (const sd of [-1, 1]) box(fu - 0.03, sd * 0.95, 0.55, 0.3, 0.14, 0.08, '#fff6d8'); // headlights
  const bu = -len / 2; for (const sd of [-1, 1]) box(bu + 0.03, sd * 0.95, 0.6, 0.25, 0.3, 0.08, '#c0281e'); // tail lights
  for (const [u] of secs) for (const d of [-0.3, 0.3]) box(u + d * 4, -(W / 2 + 0.007), 0.35, 0.02, 2.4, 1.2, '#3c4a52'); // doors (kerb side: right)
}
/* ---- the Polybahn (ZH2PB, after photos of it): a dark grey lattice truss from Central's east face over Seilergraben, its floor
   of steel plate with the track and the service stair on it; a stone-walled embankment from its abutment to the hill; the track
   up the hill in its cut (ballast, sleepers, metre-gauge rails, the haul cable on its rollers, the service stair and its rail),
   splitting into the loop where the cars pass; the portals in Central's building and the Bergstation, their name boards; and
   the two red cars, their three compartments stepped to keep level on the slope, on a timetable (worksTime). The truss stays
   solid while the car drives under the bridge (Hanno's call) ---- */
function zh2Polybahn(c, H) {
  const B = ZH2PB.init(), { T, gy } = H, st = c.st, R = c.R, PI = Math.PI;
  c.W.movers = c.W.movers || [];
  const steel = '#474c50', steel2 = '#3b3f43', plate = '#3e4245', stone = '#a39a8a', cope = '#c3bcae', ballast = '#77695b', sleeper = '#5e4d3c', rail = ZHC.rail, cable = '#2a2a2b';
  const mat = MAT.vc.clone(); const FB = new Batch(); // opaque: the truss stays solid as you drive under it (Hanno's call)
  const ry = (d) => { const [, , dx, dz] = B.at(d); return Math.atan2(dx, dz); };
  // a box along a line from a to b ([x, y, z]: its bottom's middle), w wide, h tall: into the fading truss (F) or the scenery
  const bm = (F, a, b, w, h, cl, vary = 0) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], hl = Math.hypot(dx, dz), L = Math.hypot(hl, dy), yw = hl < 1e-6 ? 0 : Math.atan2(dx, dz), rx = -Math.atan2(dy, hl);
    const m = mkMat((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, yw, w, h, L, rx, 0); if (F) FB.add(P.box, m, col(cl)); else T.add(P.box, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, yw, w, h, L, cl, vary, rx); };
  const put = (F, pr, x, y, z, yw, sx, sy, sz, cl, rx = 0, rz = 0, vary = 0) => F ? FB.add(pr, mkMat(x, y, z, yw, sx, sy, sz, rx, rz), col(cl)) : T.add(pr, x, y, z, yw, sx, sy, sz, cl, vary, rx, rz);
  const P3 = (d, v, dy) => { const [x, z] = B.p(d, v); return [x, B.y(d) + dy, z]; };
  const tv = (d, sd) => sd * B.off * B.o(d); // the middle of car 1's (sd 1) or car 2's (-1) track
  const [dA, dB] = B.bridge, top = B.top;
  /* ---- the truss: two lattice girders (chords, posts, crossed diagonals), cross girders and bracing under the floor ---- */
  const TW = 2.2, TH = 2.5, n = 12, pd = (dB - dA) / n, yb = -0.75, yt = yb + TH; // its half-width, height, panels; chords' bottoms from the rail
  for (let k = 0; k < n; k++) {
    const d0 = dA + k * pd, d1 = d0 + pd;
    for (const v of [-TW, TW]) {
      bm(1, P3(d0, v, yb), P3(d1, v, yb), 0.32, 0.36, steel); bm(1, P3(d0, v, yt), P3(d1, v, yt), 0.3, 0.26, steel); // the chords
      bm(1, P3(d0, v, yb + 0.3), P3(d0, v, yt), 0.22, 0.2, steel2); // a post
      bm(1, P3(d0, v, yb + 0.3), P3(d1, v, yt - 0.05), 0.08, 0.14, steel2); bm(1, P3(d0, v, yt - 0.05), P3(d1, v, yb + 0.3), 0.08, 0.14, steel2); // the lattice
      bm(1, P3(d0 + pd / 2, v, yb + 0.3), P3(d0 + pd / 2, v, yt), 0.06, 0.1, steel2); // a light post between
    }
    bm(1, P3(d0, -TW, yb - 0.1), P3(d0, TW, yb - 0.1), 0.3, 0.42, steel2); // the cross girder
    bm(1, P3(d0, -TW, yb), P3(d1, TW, yb), 0.06, 0.1, steel2); bm(1, P3(d0, TW, yb), P3(d1, -TW, yb), 0.06, 0.1, steel2); // bracing under the floor
    bm(1, P3(d0, 0, -0.48), P3(d1, 0, -0.48), 2 * TW - 0.1, 0.12, plate); // the floor plate
    for (const v of [-0.6, 0.6]) bm(1, P3(d0, v, -0.7), P3(d1, v, -0.7), 0.2, 0.34, steel2); // the stringers under the track
  }
  for (const v of [-TW, TW]) bm(1, P3(dB, v, yb + 0.3), P3(dB, v, yt), 0.22, 0.2, steel2); bm(1, P3(dB, -TW, yb - 0.1), P3(dB, TW, yb - 0.1), 0.3, 0.42, steel2);
  // the service stair on the floor (right going up), its treads level
  for (let d = dA + 0.3; d < dB - 0.2; d += 0.45) { const [x, z] = B.p(d, -1.62); FB.add(P.box, mkMat(x, B.y(d) - 0.5, z, ry(d), 0.78, 0.3, 0.46), col('#5a5f62')); }
  // lamps on the girders' top chord
  for (const d of [dA + pd * 3, dA + pd * 9]) for (const v of [-TW, TW]) { const [x, z] = B.p(d, v); FB.add(P.box, mkMat(x, B.y(d) + yt + 0.26, z, ry(d), 0.06, 0.7, 0.06), col(steel)); FB.add(P.box, mkMat(x, B.y(d) + yt + 0.9, z, ry(d), 0.24, 0.14, 0.32), col('#fff2cc')); }
  /* ---- the abutment past Seilergraben and the stone-walled embankment up to the hill ---- */
  { const [x, z] = B.p(dB + 0.9, 0), g = gy(x, z); T.add(P.box, x, g - 0.6, z, ry(dB), 5.4, B.y(dB) + yb - 0.12 - g + 0.6, 2.2, stone); T.add(P.box, x, B.y(dB) + yb - 0.2, z, ry(dB), 5.8, 0.2, 2.4, cope);
    c.addBox(x, z, 2.7, 1.1, ry(dB), 'wall'); }
  for (let d = dB + 2; d < B.hill + 6; d += 2) {
    const d1 = Math.min(d + 2, B.hill + 6), dm = (d + d1) / 2, o = B.off * B.o(dm), wl = 2.0 + o, wr = 2.9 + o, lo = Math.min(...[d, d1].flatMap(q => [-wr, 0, wl].map(v => gy(...B.p(q, v))))), tp = -0.3;
    if (B.y(dm) + tp - lo < 0.35) continue;
    const h = Math.max(B.y(d), B.y(d1)) + tp - lo + 0.6, vm = (wl - wr) / 2; bm(0, P3(d, vm, tp - h), P3(d1, vm, tp - h), wl + wr, h, stone, 0.04);
    for (const v of [-wr, wl]) { const vi = v - Math.sign(v) * 0.12; bm(0, P3(d, v - Math.sign(v) * 0.2, tp), P3(d1, v - Math.sign(v) * 0.2, tp), 0.55, 0.18, cope);
      const [x, z] = B.p(d, vi); T.add(P.box, x, B.y(d) + tp + 0.18, z, ry(d), 0.06, 1.0, 0.06, steel); bm(0, P3(d, vi, tp + 1.12), P3(d1, vi, tp + 1.12), 0.05, 0.05, steel); bm(0, P3(d, vi, tp + 0.62), P3(d1, vi, tp + 0.62), 0.03, 0.03, steel); }
    const [x, z] = B.p(dm, vm); c.addBox(x, z, (wl + wr) / 2, 1.05, ry(dm), 'wall');
  }
  /* ---- the track: from the Talstation over the truss (on its floor), the embankment and up the hill (on ballast, in the cut) ---- */
  const d0 = 14, d1 = B.end;
  for (let d = Math.max(dB, d0); d < top + 1; d += 2) { const e = Math.min(d + 2, top + 1), w = 1.5 + B.off * B.o((d + e) / 2); bm(0, P3(d, 0, -1.3), P3(e, 0, -1.3), 2 * w, 1.08, ballast, 0.06); }
  for (let d = d0; d < d1; d += 0.75) { // sleepers: one across both tracks round the loop
    const o = B.off * B.o(d), [x, z] = B.p(d, 0); put(d > dA && d < dB, P.box, x, B.y(d) - 0.27, z, ry(d), 2.0 + 2 * o, 0.15, 0.24, sleeper, 0, 0, 0.08);
  }
  for (const sd of [1, -1]) for (let d = d0; d < d1; d += 1.5) {
    const e = Math.min(d + 1.5, d1); if (sd < 0 && B.o(d) < 0.01 && B.o(e) < 0.01) continue; // one track but round the loop
    const F = d < dB && e > dA ? 1 : 0;
    for (const g of [-B.gauge / 2, B.gauge / 2]) bm(F, P3(d, tv(d, sd) + g, -0.13), P3(e, tv(e, sd) + g, -0.13), 0.07, 0.13, rail);
    bm(F, P3(d, tv(d, sd), -0.2), P3(e, tv(e, sd), -0.2), 0.05, 0.05, cable); // the haul cable
  }
  for (const sd of [1, -1]) for (let d = d0 + 3; d < d1 - 2; d += 6) { if (sd < 0 && B.o(d) < 0.01) continue; // its rollers
    const [x, z] = B.p(d, tv(d, sd) - 0.17); put(d > dA && d < dB, P.cyl8, x, B.y(d) - 0.3, z, ry(d) + PI / 2, 0.11, 0.34, 0.11, '#7b7e80', PI / 2); }
  // the service stair up the hill (right going up), its handrail on posts, lamps along it
  for (let d = dB + 0.4; d < top - 1; d += 0.5) { const v = -(1.5 + B.off * B.o(d) + 0.6), [x, z] = B.p(d, v); T.add(P.box, x, B.y(d) - 0.75, z, ry(d), 0.8, 0.6, 0.52, '#a7a39b', 0.03); }
  for (let d = B.hill + 6; d < top - 1; d += 2.5) { const v = -(1.5 + B.off * B.o(d) + 1.05), [x, z] = B.p(d, v); T.add(P.box, x, B.y(d) - 0.15, z, ry(d), 0.05, 1.05, 0.05, steel);
    const e = Math.min(d + 2.5, top - 1), ve = -(1.5 + B.off * B.o(e) + 1.05); bm(0, P3(d, v, 0.88), P3(e, ve, 0.88), 0.05, 0.05, steel);
    if (Math.round((d - B.hill - 6) / 2.5) % 7 === 3) { T.add(P.box, x, B.y(d) - 0.15, z, ry(d), 0.1, 3.2, 0.1, '#55595c'); T.add(P.box, x, B.y(d) + 3.0, z, ry(d), 0.3, 0.16, 0.36, '#fff2cc'); } }
  // the ground they take, so nothing later stands on the track
  for (let d = dB; d < top; d += 2) { const [x, z] = B.p(d, 0); c.occAdd(x, z, 2.6 + B.off * B.o(d)); }
  /* ---- the portals: in Central's east face (the truss goes in at the first floor), the Bergstation's west face; the name
     boards; and the way in at the street on Central's front ---- */
  const portal = (x, z, yaw, y0, y1, w) => { const at = (u, v) => [x + Math.sin(yaw) * u + Math.cos(yaw) * v, z + Math.cos(yaw) * u - Math.sin(yaw) * v];
    { const [a, b] = at(0.06, 0); T.add(P.box, a, y0, b, yaw, w, y1 - y0, 0.12, '#121518'); }
    for (const s of [-1, 1]) { const [a, b] = at(0.2, s * (w / 2 + 0.25)); T.add(P.box, a, y0 - 0.3, b, yaw, 0.5, y1 - y0 + 0.3, 0.36, ZHC.stone2); }
    { const [a, b] = at(0.2, 0); T.add(P.box, a, y1, b, yaw, w + 1.0, 0.7, 0.4, ZHC.stone2); T.add(P.box, a, y0 - 0.32, b, yaw, w + 1.0, 0.3, 0.4, ZHC.stone2); T.add(P.box, a, y1 + 0.05, b, yaw, 0.5, 0.75, 0.46, ZHC.stone); }
    const [sx, sz] = at(0.44, 0); T.sign(sx, sz, yaw, Math.min(4.4, w), 0.8, 'POLYBAHN', { bg: '#d8282a', fg: '#ffffff', y: y1 + 0.85, lift: 0, posts: false, weight: 600 }); };
  { const [x, z] = B.p(dA, 0), fy = Math.atan2(0.998, -0.064); portal(x, z, fy, B.y(dA) + yb - 0.5, B.y(dA) + 3.75, 5.2); }
  { const fy = Math.atan2(-0.906, 0.424), q = B.at(top), x = q[0], z = q[1]; portal(x, z, fy, B.y(top) - 0.45, B.y(top) + 3.7, 4.2); }
  if (typeof ZH2_TAL !== 'undefined') { const d = ZH2_TAL.door; T.sign(d[0] / 100, d[2] / 100, d[3] / 1e4, 3.4, 0.7, 'POLYBAHN', { bg: '#d8282a', fg: '#ffffff', y: d[1] / 100, lift: 0, posts: false, weight: 600 }); } // over the valley station's way in (zh2Talstation: the arch, its doors)
  else { const x = -16.1, z = -391, fy = -PI / 2 - 0.025, at = (u, v) => [x + Math.sin(fy) * u + Math.cos(fy) * v, z + Math.cos(fy) * u - Math.sin(fy) * v], g = gy(...at(1.2, 0));
    { const [a, b] = at(0.05, 0); T.add(P.box, a, g, b, fy, 2.4, 2.6, 0.1, '#2a3036'); } // the door
    { const [a, b] = at(1.0, 0); T.add(P.box, a, g + 2.9, b, fy, 3.4, 0.14, 2.0, '#2f3336'); } // its canopy
    const [sx, sz] = at(0.3, 0); T.sign(sx, sz, fy, 3.4, 0.7, 'POLYBAHN', { bg: '#d8282a', fg: '#ffffff', y: g + 3.1, lift: 0, posts: false, weight: 600 }); }
  /* ---- the cars ---- */
  const C = B.car, Lt = C.hi - C.lo, ta = C.v / C.acc, da = 0.5 * C.acc * ta * ta, Tt = 2 * ta + (Lt - 2 * da) / C.v, cyc = 2 * (Tt + C.dwell);
  const trav = (t) => t <= 0 ? 0 : t >= Tt ? Lt : t < ta ? 0.5 * C.acc * t * t : t > Tt - ta ? Lt - 0.5 * C.acc * (Tt - t) * (Tt - t) : da + C.v * (t - ta);
  const dOf = (t) => { const p = ((t - C.phase) % cyc + cyc) % cyc; return p < Tt ? C.lo + trav(p) : p < Tt + C.dwell ? C.hi : p < 2 * Tt + C.dwell ? C.hi - trav(p - Tt - C.dwell) : C.lo; };
  const g = (B.y(C.hi) - B.y(C.lo)) / (C.hi - C.lo), geo = zh2PolyCar(C.len, g), mats = [mat];
  for (const sd of [1, -1]) {
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; c.W.group.add(mesh);
    for (const s of [-1, 1]) { const m = zh2PolyName(); m.material.transparent = true; mats.push(m.material); m.position.set(s * 1.222, 1.42, 0.5 * Math.cos(Math.atan(g))); m.rotation.y = s * PI / 2; mesh.add(m); }
    c.W.movers.push({ mesh, box: { hx: 1.25, hy: 1.75, hz: C.len / 2 }, msg: 'Hit by the Polybahn', pose(t) {
      const d = sd > 0 ? dOf(t) : C.lo + C.hi - dOf(t), [x, z] = B.p(d, tv(d, sd)), [xa, za] = B.p(d - 0.5, tv(d - 0.5, sd)), [xb, zb] = B.p(d + 0.5, tv(d + 0.5, sd));
      return { x, y: B.y(d), z, ry: Math.atan2(xb - xa, zb - za) };
    } });
  }
  /* ---- the truss: solid over the road, it never fades as the car passes under it ---- */
  const tm = new THREE.Mesh(FB.geometry(), mat); tm.castShadow = true; tm.receiveShadow = true; c.W.group.add(tm);
}
// a Polybahn car: len m long on a grade g, its middle at the rail's height, +z up the hill. Underframe and bogies follow the
// slope; the three compartments are level, each a step up the hill: red sides, a white band under the windows, doors in their
// middles, white roofs, windscreens and lights at both ends
function zh2PolyCar(len, g) {
  const b = new Batch(), th = Math.atan(g), cs = Math.cos(th), sn = Math.sin(th), red = '#c81f2a', red2 = '#a3161f', glass = '#25313a', wht = '#f2f2ee', dark = '#2b2e31';
  const add = (pr, x, y, z, w, h, l, hex, rx = 0, ry = 0, rz = 0) => b.add(pr, mkMat(x, y, z, ry, w, h, l, rx, rz), col(hex));
  add(P.box, 0, 0.55, 0, 2.2, 0.45, len - 0.2, dark, -th); // the underframe
  for (const u of [-len / 3, len / 3]) { add(P.box, 0, u * sn + 0.12, u * cs, 1.3, 0.34, 1.7, '#202225', -th); // a bogie and its wheels
    for (const du of [-0.55, 0.55]) for (const x of [-0.56, 0.44]) add(P.cyl8, x, (u + du) * sn + 0.3, (u + du) * cs, 0.3, 0.12, 0.3, '#1c1d1f', Math.PI / 2, Math.PI / 2); }
  add(P.box, 0, -len / 2 * sn + 0.4, -len / 2 * cs + 0.2, 0.4, 0.3, 0.6, '#2a2a2b', -th); // the cable's clamp
  const lc = len / 3 * cs;
  for (let k = 0; k < 3; k++) {
    const u = (k - 1) * len / 3, zc = u * cs, yf = u * sn + 1.0;
    add(P.box, 0, yf - 0.42, zc, 2.36, 0.42, lc, dark); // the skirt down to the frame
    add(P.box, 0, yf, zc, 2.4, 2.25, lc + 0.01, red); // the body
    add(P.box, 0, yf + 0.86, zc, 2.425, 0.08, lc + 0.02, wht); // the band
    for (const dz of [0.05, 0.95]) add(P.box, 0, yf + 1.0, zc + dz, 2.43, 1.05, 0.8, glass); // windows
    add(P.box, 0, yf + 0.04, zc - 0.85, 2.43, 2.0, 0.92, red2); add(P.box, 0, yf + 0.95, zc - 0.85, 2.44, 0.95, 0.56, glass); add(P.box, 0, yf + 0.08, zc - 0.85, 2.445, 1.86, 0.03, '#6a6c6e'); // the door, its glass, the seam
    add(P.box, 0, yf + 2.25, zc, 2.46, 0.16, lc + 0.06, wht); add(P.box, 0, yf + 2.41, zc, 2.1, 0.06, lc - 0.3, '#d9d9d4'); // the roof
    if (k === 1) add(P.box, 0, yf + 2.45, zc, 1.0, 0.28, 1.4, '#b9bbbb'); // the roof's unit
    for (const e of k === 0 ? [-1] : k === 2 ? [1] : []) { const ze = zc + e * (lc / 2 + 0.01); // the ends: windscreen, display, lights
      add(P.box, 0, yf + 0.95, ze, 2.0, 1.2, 0.04, glass); add(P.box, 0, yf + 2.0, ze, 1.2, 0.2, 0.05, '#1b1d1f');
      for (const x of [-0.8, 0.8]) add(P.box, x, yf + 0.38, ze, 0.3, 0.16, 0.05, '#fff3c8'); }
    if (k < 2) add(P.box, 0, yf + 2.43, zc + lc / 2 - 0.03, 2.0, len / 3 * sn - 0.24, 0.04, glass); // a strip of glass on the step up to the next
  }
  return b.geometry();
}
// the name along a car's side: a canvas board, white on the car's red
function zh2PolyName() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = '#c81f2a'; x.fillRect(0, 0, 512, 96);
  x.fillStyle = '#ffffff'; x.font = '600 62px Jost, Futura, "Helvetica Neue", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLYBAHN', 256, 52);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), new THREE.MeshLambertMaterial({ map: t }));
}
/* ---- Zürich's Flexity tram (VBZ Be 6/8), modelled in Blender to Alstom's data sheet (tools/zh2_flexity.py, ZH2_FLEXITY in
   c9_zurich2_flexity.js; the same tram as models/zurich/flexity.glb), an asset for any map: the start's hairpin has one
   (zh2StartFlexity).
   zh2Flexity(parent, line) builds one tram into parent (W.group): its seven modules (the pantograph on the first bogie
   module), then its six bellows, meshes of MAT.vc whose geometries are decoded once and shared by every tram (~31k
   triangles a tram); its displays show line (one of ZH2_FLEXITY.lines: '6' Bahnhof Enge, the default, or '9' Hirzenbach),
   each module's own part (<name>@<line>) on it. Every part's frame: x to the tram's left (its doors are on its right, -x), y up from the rails'
   top, z forward.
   zh2FlexityPose(tram, at, s, dir, apply) puts it on a track: at(d) gives [x, y, z] of the track's middle (y the
   rails' top) d metres along it; s is where the nose is, dir +1 when the tram runs towards a growing d. Each module's
   two ends are on the track (a cab's nose and its joint, a middle module's two joints), a chord of its own length
   apart, so on a curve the joints meet exactly and the middles hang inside it, as a real one's do. Returns the poses
   ({ x, y, z, ry, rx }, the movers' form) of the parts and the bellows, and tail (the track it takes, nose to tail);
   apply (default true) sets the meshes too (their rotation order is YXZ: yaw, then pitch).
   zh2FlexityMovers(tram, at, sAt, dir, msg) makes it W.movers (sAt(t): the nose at the clock t, or null where it
   isn't running): the modules with their boxes (touching one is a crash), the bellows without. ---- */
const ZH2F = { geo: null };
function zh2FlexityGeo() {
  if (ZH2F.geo) return ZH2F.geo;
  const D = ZH2_FLEXITY, pal = D.pal.map(h => col(h)), geo = {};
  const bytes = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  for (const nm in D.parts) {
    const p = D.parts[nm], v = new Int16Array(bytes(p.v).buffer), n = new Int8Array(bytes(p.n).buffer), idx = new Uint16Array(bytes(p.i).buffer), c = bytes(p.c);
    const nv = v.length / 3, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), C = new Float32Array(nv * 3);
    for (let k = 0; k < nv * 3; k++) { pos[k] = v[k] / 1000; nor[k] = n[k] / 127; }
    for (let t = 0; t < c.length; t++) { const q = pal[c[t]]; for (let j = 0; j < 3; j++) { const o = idx[t * 3 + j] * 3; C[o] = q.r; C[o + 1] = q.g; C[o + 2] = q.b; } } // the tool splits vertices by colour
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); geo[nm] = g;
  }
  return (ZH2F.geo = geo);
}
function zh2Flexity(parent, line) {
  const D = ZH2_FLEXITY, geo = zh2FlexityGeo(), mk = (g) => { const m = new THREE.Mesh(g, MAT.vc); m.castShadow = true; m.rotation.order = 'YXZ'; return m; };
  const ln = line || (D.lines && D.lines[0]);
  const parts = D.train.map(([name, a, b, extra]) => {
    const mesh = mk(geo[name]); if (extra) mesh.add(mk(geo[extra])); parent.add(mesh);
    const sg = geo[name + '@' + ln]; if (sg) { const m = mk(sg); m.castShadow = false; mesh.add(m); } // its displays
    return { name, a, b, mesh, box: { hx: D.box.hx, hy: D.box.hy, hz: (b - a) / 2 } };
  });
  const bellows = D.joints.map(d => { const mesh = mk(geo.bellows); parent.add(mesh); return { d, mesh }; });
  return { parts, bellows, len: D.len };
}
function zh2FlexityPose(tram, at, s, dir = 1, apply = true) {
  const set = (m, q) => { if (apply) { m.position.set(q.x, q.y, q.z); m.rotation.set(q.rx, q.ry, 0); } return q; };
  const dist = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]);
  // from the nose back: each module's rear end is the point on the track its own length (a chord, not the arc) behind
  // its front end, so on a curve the joints meet exactly and the tram takes a little more track than when straight
  let d = 0, A = at(s); const joints = [];
  const parts = tram.parts.map(p => {
    const L = p.b - p.a; let e = d + L, B = at(s - dir * e);
    for (let it = 0; it < 6; it++) { const c = dist(A, B); if (Math.abs(c - L) < 1e-4) break; e += L - c; B = at(s - dir * e); }
    const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
    const q = set(p.mesh, { x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2, z: (A[2] + B[2]) / 2, ry: Math.atan2(dx, dz), rx: -Math.atan2(dy, Math.hypot(dx, dz)) });
    joints.push(B); d = e; A = B; return q;
  });
  const bellows = tram.bellows.map((j, k) => {
    const P = joints[k], q0 = parts[k], q1 = parts[k + 1]; let a = q1.ry - q0.ry; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; // halfway between its two modules
    return set(j.mesh, { x: P[0], y: P[1], z: P[2], ry: q0.ry + a / 2, rx: (q0.rx + q1.rx) / 2 });
  });
  return { parts, bellows, tail: d };
}
/* ---- Central's trams (zh2CentralTrams, ZH2CC): three Flexities (zh2Flexity) timed to you, so every pace meets the same
   scene. Until 2026-12-24 two stood at the platforms and eased 11 and 16 m along them.
   `in`: from Seilergraben under the Polybahn's truss into Central, on the outside of the hairpin round the valley station:
   it comes out from behind the houses as you come down Zähringerstrasse and fills the outside of the bend while you take
   it (the route keeps in there: CENTRAL in ZH2), then stops along the platform.
   `out` and `up`: at the next hairpin, where the route crosses the Limmatquai's two tracks: one leaves Central down the
   Limmatquai, the other comes up it into Central. They pass each other right on the route, a wall of trams across it as
   you come, and draw apart: their tails open a gap as you turn in, and you go through between them.
   Each waits with its nose at `wait` until you pass `trig` (the road's metres), then sets off once your time to its first
   mark is what it needs from rest (vcr, acc; `early` s more). Its marks (`plan`: the road's metres, where its nose is when
   you are there) set its pace from then on: the way left to the next one over your time to it (zh2PaceTo), vmin to vmax (`in`'s own in the bend);
   while you stand (under `still` m/s) more than `far` m before the mark, it waits too, so after a crash the scene is still there.
   After the last it carries on at the pace it had (within `go`) and brakes (`brake`) to a stop with its nose at `stop`. Its bell rings
   as its nose comes within `ring` m of you. Touching one is a crash ('Hit by a tram'); no spectator stands within `clear`
   m of their tracks. Their ways are logged as driven (zh2T2kClock), so a replay sees the same; a restart clears them.
   Tracks: OpenStreetMap's (zh2Tracks), each a list of stretches [from, to] along the track nearest to both points. No
   random numbers drawn. ---- */
const ZH2CC = {
  trig: 1650, vmin: 1.5, vmax: 12, acc: 1.2, brake: 1.2, hard: 2.5, smooth: 2, clear: 2, still: 2, far: 40,
  in: { line: '6', way: [[[81.1, -275.9], [-62.8, -417.8]]], wait: [44.3, -358.0], stop: [-38.8, -412.4], vcr: 7, vmax: 7, early: 1, go: [4, 5.5], ring: 45, // its nose is abreast of the car as it leaves the bend, its tail still under the truss
    plan: [[2050, [11.9, -420.6]], [2084, [-2.1, -424.7]]] },
  out: { line: '9', way: [[[-76.7, -418.6], [-56.9, -329.7]], [[-56.9, -329.7], [-110.2, 28]]], wait: [-52.4, -375.6], stop: [-96.6, -132.1], vcr: 6.5, early: 0.5, go: [4, 7], ring: 40,
    plan: [[2167, [-62.15, -303.81]]] }, // 4 m further down the Limmatquai than at first: the gap a little wider for a fast driver
  up: { line: '6', way: [[[-80, -204], [-80, -424]]], wait: [-54.4, -328.3], stop: [-69.5, -418.5], vcr: 6.5, early: 0.5, go: [4, 7], ring: 40,
    plan: [[2165, [-59.53, -409.78]]] }, // (and this one 4 m further into Central)
  car: { alat: 8, brk: 8, acc: 5, vmin: 5, vmax: 45 }, // your pace to a mark (zh2PaceTo): across, braking and speeding up (m/s²), the speeds it is kept between (m/s)
};
// your time to a mark on the road: from your speed on, speeding up at C.acc, as fast as the bends (C.alat across) and the
// braking for them (C.brk) allow; returns eta(s, v, m): seconds from s to m m along the road at v m/s
function zh2PaceTo(st, C) {
  const V = new Float32Array(st.N); // the fastest a car can be at each sample and still make the bends after it
  for (let i = st.N - 1; i >= 0; i--) { const v = clamp(Math.sqrt(C.alat / (Math.abs(st.K[i]) || 1e-6)), C.vmin, C.vmax); V[i] = i + 1 < st.N ? Math.min(v, Math.sqrt(V[i + 1] * V[i + 1] + 2 * C.brk * DS)) : v; }
  return (s, v, m) => { let t = 0; v = Math.max(v, C.vmin);
    for (let d = s; d < m;) { const i = clamp(Math.floor(d / DS), 0, st.N - 1), h = Math.min(m - d, (i + 1) * DS - d || DS); t += h / v; v = Math.min(Math.sqrt(v * v + 2 * C.acc * h), Math.max(V[i], C.vmin)); d += h; }
    return t; };
}
function zh2CentralTrams(c, H, tracks) {
  const st = c.st, W = c.W, X = ZH2CC, eta = zh2PaceTo(st, X.car);
  const near = (p, q) => { let b = 0; for (let k = 1; k < p.length; k++) if (Math.hypot(p[k][0] - q[0], p[k][1] - q[1]) < Math.hypot(p[b][0] - q[0], p[b][1] - q[1])) b = k; return b; };
  const off = (p, q) => { const a = p[near(p, q)]; return Math.hypot(a[0] - q[0], a[1] - q[1]); };
  const piece = ([a, b]) => { const p = tracks.reduce((m, t) => off(t, a) + off(t, b) < off(m, a) + off(m, b) ? t : m), i = near(p, a), j = near(p, b); return i <= j ? p.slice(i, j + 1) : p.slice(j, i + 1).reverse(); };
  const stopAt = (d) => Math.sqrt(2 * X.brake * Math.max(0, d)); // the speed that still stops in d m
  const trams = ['in', 'out', 'up'].map(key => {
    const Z = X[key], ln = zh2T2kLine({ line: [].concat(...Z.way.map(piece)), smooth: X.smooth }, H), m = (p) => ln.near(p[0], p[1]);
    const tram = zh2Flexity(W.group, Z.line); for (const p of tram.parts) p.mesh.visible = false; for (const j of tram.bellows) j.mesh.visible = false;
    const U = { key, ln, len: tram.len, log: [], s0: m(Z.wait), stop: m(Z.stop), plan: Z.plan.map(([s, p]) => [s, m(p)]), k: 0, met: null, rang: false };
    const d = U.plan[0][1] - U.s0, da = Z.vcr * Z.vcr / (2 * X.acc); U.need = (d <= da ? Math.sqrt(2 * d / X.acc) : Z.vcr / X.acc + (d - da) / Z.vcr) + Z.early; // from rest to its first mark
    U.sNose = zh2T2kClock(U, U.s0); (W.movers = W.movers || []).push(...zh2FlexityMovers(tram, ln.at, U.sNose, 1));
    if (W.spect) W.spect = W.spect.filter(p => { for (let d = Math.max(0, U.s0 - U.len); d <= U.stop; d++) { const [x, , z] = ln.at(d); if (Math.hypot(p.x - x, p.z - z) < X.clear) return false; } return true; }); // nobody stands on its track
    return { Z, U };
  });
  W.zhCc = trams.map(r => r.U); // (for tests)
  (W.steps = W.steps || []).push(() => {
    const t = worksTime(), car = G.car, live = ['run', 'finish', 'replay'].includes(G.state);
    for (const { Z, U } of trams) {
      zh2T2kNewRun(U, t, () => { U.k = 0; U.met = null; U.rang = false; }); // a restart
      if (G.state === 'run' && !RV.on && car.prog) {
        const s = car.prog.s, q = U.log[U.log.length - 1];
        if (!q) { if (s >= X.trig && s < U.plan[0][0] && eta(s, car.speed(), U.plan[0][0]) <= U.need) U.log.push([t, U.s0, 0]); } // it sets off
        else if (t > q[0]) {
          const h = t - q[0], v = q[2], nose = q[1];
          while (U.k < U.plan.length && (s >= U.plan[U.k][0] || nose >= U.plan[U.k][1])) { U.k++; if (U.k === U.plan.length) U.met = clamp(v, ...Z.go); } // on to the next mark, after the last at about this pace
          const p = U.plan[U.k], d = U.stop - nose;
          const wait = p && car.speed() < X.still && s < p[0] - X.far; // you stand well before it (back on the road after a crash): so does the tram
          const vt = Math.min(wait ? 0 : p ? clamp((p[1] - nose) / Math.max(0.3, eta(s, car.speed(), p[0])), X.vmin, Z.vmax || X.vmax) : U.met, stopAt(d));
          const dec = vt < v ? Math.min(X.hard, Math.max(X.brake, v * v / (2 * Math.max(0.05, d)))) : 0;
          const v1 = vt < v ? Math.max(vt, v - dec * h) : Math.min(vt, v + X.acc * h);
          const r = U.log[U.log.length - 2];
          if (v1 === 0 && v === 0 && r && r[1] === nose && r[2] === 0) q[0] = t; else U.log.push([t, nose + (v + v1) / 2 * h, v1]); // standing: its last entry runs on
        }
      }
      // its bell as its nose comes near you (in a replay too)
      const going = U.log.length > 0 && t >= U.log[0][0];
      if (going && !U.rang) { const [x, , z] = U.ln.at(U.sNose(t)), cp = flCarPos(); if (cp && Math.hypot(cp.x - x, cp.z - z) < Z.ring) { U.rang = true; if (live && AU.bell) AU.bell(0.6); } }
      if (!going) U.rang = false;
    }
  });
}
function zh2FlexityMovers(tram, at, sAt, dir = 1, msg = 'Hit by a tram') {
  let tc = NaN, qs = null;
  const all = (t) => { if (t !== tc) { tc = t; const s = sAt(t); qs = s == null ? null : zh2FlexityPose(tram, at, s, dir, false); } return qs; };
  return [...tram.parts.map((p, k) => ({ mesh: p.mesh, box: p.box, msg, pose: (t) => { const q = all(t); return q && q.parts[k]; } })),
          ...tram.bellows.map((j, k) => ({ mesh: j.mesh, pose: (t) => { const q = all(t); return q && q.bellows[k]; } }))];
}
/* ---- The Flexity down the start's hairpin (zh2StartFlexity): Zürich's Flexity (VBZ Be 6/8, zh2Flexity, modelled in Blender
   to Alstom's data sheet) comes down Gloriastrasse from past the GLC on the hairpin's outer track (ZH2FX.line: OpenStreetMap's,
   from the east round the outside of the hairpin and on down the south leg to where its curve right begins), the way you go,
   and is in the bend as you take it: its middle passes the outer track's apex (apex) at `at` s on the set pieces' clock
   (worksTime), v m/s, so at the scripted driver's pace (at the route's apex at about 6 s) it fills the whole outside of the
   bend beside you, its tail on the way in and its nose on the way out; a driver a few seconds slower still meets it there.
   You come up on its tail on the way in and pass it on the inside, so the route keeps in towards the apex (HAIRPIN in ZH2);
   touching it is a crash ('Hit by a tram'). Its seven modules ride the track, articulated (zh2FlexityPose), its height the
   ground's under it. Past the bend it runs on down the south leg and brakes (brake m/s²) to a stop at the end of its line,
   at its signal before the curve right, beside the road, where it waits. Its bell rings as you come up on it (zhStep,
   W.zhTrams). Its own random numbers (none drawn). ---- */
const ZH2FX = {
  line: [[819.2, -421.0], [812.3, -425.4], [806.5, -428.8], [799.2, -432.4], [793.0, -435.1], [780.4, -439.5], [773.7, -441.2], [711.2, -455.7], [662.5, -466.7], [658.3, -467.5], [653.8, -468.1],
    [651.8, -468.3], [648.6, -468.3], [646.3, -468.1], [643.9, -467.7], [641.3, -467.1], [637.6, -465.5], [634.5, -463.6], [632.9, -462.4], [631.3, -460.7], [629.4, -458.4], [628.3, -456.7],
    [627.5, -455.1], [626.8, -453.5], [625.8, -450.2], [625.5, -448.5], [625.2, -444.7], [625.4, -442.7], [625.7, -440.5], [626.8, -436.8], [628.2, -433.3], [630.1, -429.4], [633.1, -424.6],
    [675.1, -361.1], [678.4, -355.9], [681.3, -350.6], [683.2, -346.0], [684.2, -342.2], [684.7, -338.3], [684.7, -336.2], [684.2, -331.9], [683.4, -328.6]],
  apex: [625.2, -444.7], v: 4.5, at: 6.8, brake: 1.0, smooth: 2,
};
// a tram's line of track (Z.line, [x, z] points): every 0.5 m, a running mean over ±Z.smooth m (the bends' corners
// rounded), its metres along it (Ds), the ground's height under it, and at(s): x, y, z at s m along it
function zh2T2kLine(Z, H) {
  const raw = []; for (let k = 0; k + 1 < Z.line.length; k++) { const [ax, az] = Z.line[k], [bx, bz] = Z.line[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) * 2)); for (let q = 0; q < n; q++) raw.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]); }
  raw.push(Z.line[Z.line.length - 1].slice());
  const w0 = Z.smooth * 2, S = raw.map((p, k) => { const w = Math.min(w0, k, raw.length - 1 - k); let x = 0, z = 0; for (let q = -w; q <= w; q++) { x += raw[k + q][0]; z += raw[k + q][1]; } return [x / (2 * w + 1), z / (2 * w + 1)]; });
  const Ds = [0]; for (let k = 1; k < S.length; k++) Ds.push(Ds[k - 1] + Math.hypot(S[k][0] - S[k - 1][0], S[k][1] - S[k - 1][1]));
  const Y = S.map(([x, z]) => H.gy(x, z)), L = Ds[Ds.length - 1];
  let k0 = 0; const at = (s) => { // x, y, z at s m along the line
    s = clamp(s, 0, L); while (k0 > 0 && Ds[k0] > s) k0--; while (k0 < Ds.length - 2 && Ds[k0 + 1] < s) k0++;
    const f = (s - Ds[k0]) / (Ds[k0 + 1] - Ds[k0] || 1); return [S[k0][0] + (S[k0 + 1][0] - S[k0][0]) * f, Y[k0] + (Y[k0 + 1] - Y[k0]) * f, S[k0][1] + (S[k0 + 1][1] - S[k0][1]) * f]; };
  const near = (x, z) => { let kb = 0; for (let k = 1; k < S.length; k++) if (Math.hypot(S[k][0] - x, S[k][1] - z) < Math.hypot(S[kb][0] - x, S[kb][1] - z)) kb = k; return Ds[kb]; }; // the metres nearest a point
  return { S, Ds, Y, L, at, near };
}
// a Tram 2000 (ZH2_T2K, c9_zurich2_tram.js) on its line (zh2T2kLine): its two sections and the bellows as movers, posed
// by sArt(t), the articulation's metres along the line at clock t (null: not out). Each section rides the track at its two
// pivots (its outer bogie and the articulation, 2 piv m apart), the bellows at the articulation between them; touching
// either section is a crash. The destination display shows Z.dest; Z.tilt(t), if given, pitches the whole tram nose down by
// that many radians (a hard stop). Returns gone(s): the tram wholly off its line (its meshes on it: gone.front, rear, bel)
function zh2T2kCars(c, Z, ln, sArt) {
  const D = ZH2_T2K, PIV = D.piv, W = c.W, pal = D.pal.map(h => col(h)), { at, L } = ln;
  const gone = (s) => s == null || s + 2 * PIV + Z.nose < 0 || s - 2 * PIV - Z.nose > L - 0.5;
  /* ---- the parts: Blender's triangles, a colour each, flat (every face its own vertices) ---- */
  const bytes = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const geo = (p) => { const v = new Int16Array(bytes(p.v).buffer), idx = new Uint16Array(bytes(p.i).buffer), cl = bytes(p.c), n = v.length / 3, pos = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let k = 0; k < n * 3; k++) pos[k] = v[k] / 1000;
    for (let t = 0; t < idx.length / 3; t++) { const q = pal[cl[t]]; for (let j = 0; j < 3; j++) { const o = idx[t * 3 + j] * 3; C[o] = q.r; C[o + 1] = q.g; C[o + 2] = q.b; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); g.computeBoundingSphere(); return g; };
  const mesh = (k) => { const m = new THREE.Mesh(geo(D.parts[k]), MAT.vc); m.castShadow = true; m.receiveShadow = true; m.rotation.order = 'YXZ'; m.visible = false; W.group.add(m); return m; };
  const front = mesh('front'), rear = mesh('rear'), bel = mesh('bellows');
  // the destination displays: line and destination in front, the line at the back
  const sign = (w, h, wide) => { const cv = document.createElement('canvas'); cv.width = wide ? 512 : 256; cv.height = 80; const x = cv.getContext('2d'); x.fillStyle = '#0c0d0f'; x.fillRect(0, 0, cv.width, 80);
    x.fillStyle = Z.dest.col; x.fillRect(10, 10, 60, 60); x.fillStyle = '#ffffff'; x.font = '700 50px Jost, Futura, "Helvetica Neue", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Z.dest.line, 40, 43);
    if (wide) { x.fillStyle = '#ffb21e'; x.font = '600 46px Jost, Futura, "Helvetica Neue", sans-serif'; x.fillText(Z.dest.to, 290, 43); }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: true })); };
  { const s = sign(1.56, 0.24, true); s.position.set(0, 3.13, PIV + Z.nose - 0.13 + 0.012); front.add(s); }
  { const s = sign(0.86, 0.18, false); s.position.set(0, 3.02, -PIV - Z.nose - 0.012); s.rotation.y = Math.PI; rear.add(s); }
  /* ---- on the track: each section between its two pivots, the bellows at the articulation ---- */
  let tilt = 0; // this frame's pitch from Z.tilt
  const pose2 = (sa, sb) => { const a = at(sa), b = at(sb), dx = a[0] - b[0], dz = a[2] - b[2], h = Math.hypot(dx, dz) || 1;
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, ry: Math.atan2(dx, dz), rx: -Math.atan2(a[1] - b[1], h) + tilt }; };
  const box = { hx: Z.hw, hy: Z.hy, hz: 5.3 }, len = (u0, u1) => [0, (u0 + u1) / 2, Z.hw, (u1 - u0) / 2]; // a section's body, off its pivots' middle
  W.movers = W.movers || [];
  W.movers.push({ mesh: front, box, boxes: [len(-PIV + Z.gap, PIV + Z.nose)], msg: 'Hit by a tram', pose(t) { const s = sArt(t); if (gone(s)) return null; tilt = Z.tilt ? Z.tilt(t) : 0; return pose2(s + 2 * PIV, s); } });
  W.movers.push({ mesh: rear, box, boxes: [len(-PIV - Z.nose, PIV - Z.gap)], msg: 'Hit by a tram', pose(t) { const s = sArt(t); if (gone(s)) return null; return pose2(s, s - 2 * PIV); } });
  W.movers.push({ mesh: bel, pose(t) { const s = sArt(t); if (gone(s)) return null; const a = pose2(s + 2 * PIV, s), b = pose2(s, s - 2 * PIV), [x, y, z] = at(s);
    return { x, y, z, ry: a.ry + wrapA(b.ry - a.ry) / 2, rx: (a.rx + b.rx) / 2 }; } });
  Object.assign(gone, { front, rear, bel });
  return gone;
}
// a tram's way along its line as it was driven (U.log: [clock, the articulation's metres, speed], pushed as you drive, kept so a
// replay sees the same): sArt(t), its metres at clock t, s0 until the log's first entry (waiting), carried on at the last
// speed after its last. zh2T2kNewRun(U, t, reset): a restart (the clock back at the start in a live run) clears the log and
// calls reset; nothing else does: a crash's replay runs the clock back too, and the log must outlive it
function zh2T2kClock(U, s0) {
  return (t) => { const g = U.log, n = g.length; if (!n || t < g[0][0]) return s0;
    if (t >= g[n - 1][0]) return g[n - 1][1] + g[n - 1][2] * (t - g[n - 1][0]);
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g[m][0] <= t) lo = m; else hi = m; }
    const f = (t - g[lo][0]) / (g[hi][0] - g[lo][0] || 1); return g[lo][1] + (g[hi][1] - g[lo][1]) * f; };
}
function zh2T2kNewRun(U, t, reset) { const g = U.log; if (G.state === 'run' && !RV.on && g.length && t < g[g.length - 1][0] - 0.5) { U.log = []; if (reset) reset(); } }
function zh2StartFlexity(c, H) {
  if (typeof ZH2_FLEXITY === 'undefined') return;
  const Z = ZH2FX, st = c.st, W = c.W, ln = zh2T2kLine(Z, H), { S, Ds, L, at } = ln, tram = zh2Flexity(W.group), half = tram.len / 2;
  let ka = 0; for (let k = 1; k < S.length; k++) if (Math.hypot(S[k][0] - Z.apex[0], S[k][1] - Z.apex[1]) < Math.hypot(S[ka][0] - Z.apex[0], S[ka][1] - Z.apex[1])) ka = k;
  const sApex = Ds[ka], v = Z.v, end = L - 0.5;
  // the nose's metres along the line by the clock: at v, then braking at `brake` to a stop at the line's end
  const sb = end - v * v / (2 * Z.brake), tb = Z.at + (sb - half - sApex) / v;
  const sNose = (t) => { t = Math.max(0, t); if (t <= tb) return sApex + half + v * (t - Z.at); const u = Math.min(t - tb, v / Z.brake); return sb + v * u - Z.brake * u * u / 2; };
  for (const p of tram.parts) p.mesh.visible = false; for (const j of tram.bellows) j.mesh.visible = false;
  W.movers = W.movers || []; W.movers.push(...zh2FlexityMovers(tram, at, sNose, 1));
  /* ---- its bell as you come up on it: the road's metres of its nose (zhStep rings once it is within 25 m ahead of the car) ---- */
  const rs = S.map(([x, z]) => { const q = st.project(x, z); return q ? q.s : 0; });
  W.zhTrams = W.zhTrams || [];
  W.zhTrams.push({ dir: 1, lane: -1, rang: false, called: true, sAt(t) { const k = clamp(Math.round(sNose(t) * 2), 0, rs.length - 1); return rs[k]; } });
  ZH2.fx = { sApex, L, at, sNose, tram, half }; // for tests
}
/* ---- A Tram 2000 through the UZH junction (zh2TramUzh): up Rämistrasse from Heimplatz (from the left as you come down
   Gloriastrasse to the junction) and on up it past the ETH, on the northbound track (ZH2UZ.line: the survey's axes). It
   waits at its signal on the junction's south arm, its nose ZH2UZ.wait m short of where the route crosses its track
   (cross, the road's metres), and sets off with its bell once you reach the trigger (ZH2UZ.trig, metres along the road
   before the junction), pulling away (acc) to 25 km/h (v), so as you take the turn it is always about the same way off:
   on your left, coming on, and it rolls through the junction just behind you. It never gets in your way: until you are
   past its track (past m beyond the crossing) it holds `hold` m short of the crossing, and up the street, where the route
   runs between Rämistrasse's two tracks close by this one, it brakes for a car on its track ahead (as a tram would: to
   stop `room` m short of it, `brake` m/s², at most `emerg`), so it never runs into one that is slow or stopped. Its way
   along the line is worked out as you drive and kept (W.zhUz.log: [clock, metres, speed] each frame), so a replay sees the
   same; a restart clears it. At the end of its line, well up the street behind you, it is gone. ---- */
const ZH2UZ = {
  line: [[431.1, -103.0], [429.1, -109.9], [426.0, -120.0], [423.0, -129.6], [420.6, -136.9], [393.5, -221.7], [383.9, -251.4], [378.4, -269.0], [375.5, -278.6],
    [371.8, -290.6], [368.0, -302.6], [350.1, -357.5], [344.7, -374.2], [339.7, -391.0], [336.8, -400.6], [331.6, -418.0], [326.0, -435.3], [319.9, -454.2]],
  trig: 464.5, cross: 578.5, wait: 45, v: 25 / 3.6, acc: 1.2, hold: 12, past: 4, brake: 2.0, emerg: 4, room: 3.5, side: 2.7, look: 60,
  smooth: 2, nose: 2.85, gap: 0.3, hy: 1.75, hw: 1.1,
  dest: { line: '9', to: 'Hirzenbach', col: '#7d5aa6' }, // the display: line 9 up past the ETH (its colour)
};
function zh2TramUzh(c, H) {
  if (typeof ZH2_T2K === 'undefined') return;
  const Z = ZH2UZ, PIV = ZH2_T2K.piv, NOSE = 2 * PIV + Z.nose, st = c.st, W = c.W, ln = zh2T2kLine(Z, H), { S, Ds } = ln;
  const [cx, cz] = st.posAt(Math.round(Z.cross / DS), 1, 0), sX = ln.near(cx, cz), s0 = sX - Z.wait - NOSE; // the crossing; the articulation waiting
  const U = W.zhUz = { log: [], went: false, sX, s0 };
  const sArt = U.sArt = zh2T2kClock(U, s0); // waiting at its signal until it sets off
  const gone = zh2T2kCars(c, Z, ln, sArt); ZH2.uz = ln; // (the line, for tests)
  // a car on its track ahead: its metres along the line (searched from the nose on), or null
  const ahead = (x, z, nose) => { let kb = -1, db = Z.side; for (let k = Math.max(0, Math.floor(nose * 2)), k1 = Math.min(S.length - 1, k + Z.look * 2); k <= k1; k++) { const d = Math.hypot(S[k][0] - x, S[k][1] - z); if (d < db) { db = d; kb = k; } } return kb < 0 ? null : Ds[kb]; };
  const stopAt = (d) => Math.sqrt(2 * Z.brake * Math.max(0, d)); // the speed that still stops in d m
  W.steps = W.steps || [];
  W.steps.push(() => {
    const t = worksTime(); zh2T2kNewRun(U, t); // a new run
    if (G.state === 'run' && !RV.on) {
      const c = G.car, p = c.prog, q = U.log[U.log.length - 1];
      if (!q) { if (p && p.s >= Z.trig && p.s < Z.cross) U.log.push([t, s0, 0]); } // you reach the trigger: it sets off
      else if (t > q[0] && !gone(q[1])) {
        const h = t - q[0], nose = q[1] + NOSE, sc = ahead(c.x, c.z, nose);
        let vt = Z.v; if (sc != null) vt = Math.min(vt, stopAt(sc - nose - Z.room)); // a car on its track ahead
        if ((!p || p.s < Z.cross + Z.past) && nose < sX - Z.hold + 0.01) vt = Math.min(vt, stopAt(sX - Z.hold - nose)); // you aren't past its track yet
        const v = vt < q[2] ? Math.max(vt, q[2] - Z.emerg * h) : Math.min(vt, q[2] + Z.acc * h);
        U.log.push([t, q[1] + (q[2] + v) / 2 * h, v]);
      }
    }
    // its bell as it sets off (in a replay too)
    const went = U.log.length > 0 && t >= U.log[0][0];
    if (went && !U.went && ['run', 'finish', 'replay'].includes(G.state) && AU.bell) AU.bell(0.6);
    U.went = went;
  });
}
/* ---- Two trams at the Tannenstrasse corner (zh2TramsTannen, ZH2TN), where the route turns left off Rämistrasse into
   Tannenstrasse (about 860 m), at the stop ETH/Universitätsspital. Line 9 (nine, a Flexity) runs ahead of you up Rämistrasse's northbound
   track and straight on through the junction into the stop on Universitätstrasse beyond it: as you come to the corner it is
   just pulling in there, the way straight on full of tram, and you take the turn. Line 10 (ten, a Tram 2000) is just turning out of the
   stop on the far side, down the curve into Tannenstrasse, on the outside of your turn; as you drift past it, it makes an
   emergency stop (emerg m/s², the bell, the brakes' squeal), its hazard lights on, short of your road, and stays there.
   Both are timed to you, so a fast and a slow driver meet the same scene: each waits (its nose at `wait`) until you pass its
   trigger (`trig`, the road's metres), then sets off once your time to `meet` (zh2EtaTo: your speed, no more than the bends
   ahead allow) is what it needs from rest to have its nose at `goal` (at vcr, acc), and `early` s more (a driver who speeds
   up is caught up with by a tram that is early, never by one that is late); from then on it keeps adjusting its pace
   (vmin to vmax) to be there as you get to `meet`, and carries on at the pace it had there. Nine then brakes (brake) to a stop
   with its nose at `stop`, along the platform. Ten never has its nose past `hold` (still clear of your road) before you are
   past `pass`, never so fast that its emergency brake couldn't stop it there; the moment you are past, it stops as hard as
   it can. Their ways are logged as driven (zh2T2kClock), so a replay sees
   the same; a restart clears them. Lines: the survey's track axes, OpenStreetMap's beyond them. ---- */
const ZH2TN = {
  nine: { // a Flexity (zh2Flexity, its displays on line 9) up Rämistrasse's northbound track, straight on through the junction to the far end of the stop's platform
    line: [[350.1, -357.5], [344.7, -374.2], [339.7, -391.0], [336.8, -400.6], [331.6, -418.0], [326.0, -435.3], [319.9, -454.2], [317.7, -460.8], [313.3, -474.0],
      [309.6, -484.8], [305.4, -497.4], [303.8, -502.1], [301.4, -509.6], [299.0, -517.0], [293.7, -531.2], [291.2, -539.5], [290.0, -544.7], [289.0, -551.4], [288.5, -557.0], [288.2, -566.3]],
    flexity: true, wait: [321.6, -449.0], goal: [298.0, -519.7], stop: [290.7, -541.5], trig: 400, meet: 846, // goal: 42.9 m long, its tail is past the corner as you get there
    vmin: 3, vmax: 13, vcr: 10, acc: 1.4, brake: 1.1, early: 2, ring: 30,
    dest: { line: '9', to: 'Hirzenbach', col: '#7d5aa6' } },
  ten: { // from the stop on Universitätstrasse's southbound track round the curve into Tannenstrasse, westbound
    line: [[285.5, -556.1], [286.6, -546.4], [289.1, -535.4], [292.6, -525.0], [296.1, -517.1], [297.4, -513.1], [298.2, -510.6], [298.9, -508.2], [299.6, -505.8], [300.2, -503.3],
      [300.6, -501.8], [301.0, -500.2], [301.3, -498.6], [301.5, -496.9], [301.6, -495.4], [301.6, -493.9], [301.5, -492.3], [301.3, -490.7], [300.9, -489.2], [300.4, -487.7], [299.8, -486.2],
      [299.0, -484.8], [298.1, -483.5], [297.1, -482.2], [296.0, -481.1], [294.8, -480.0], [293.5, -479.0], [292.0, -478.1], [290.3, -477.2], [287.8, -476.1], [284.6, -474.9], [282.2, -474.0],
      [279.8, -473.1], [277.4, -472.3], [275.4, -471.7], [270.9, -470.3], [266.3, -468.9], [261.6, -467.6], [257.0, -466.4], [249.6, -464.5]],
    wait: [300.8, -501.0], goal: [300.7, -488.5], hold: [296.6, -481.7], trig: 700, meet: 866, pass: 875,
    vmin: 1.5, vmax: 6.5, vcr: 5.5, acc: 1.2, brake: 1.3, emerg: 3.6, early: 0,
    dest: { line: '10', to: 'Bahnhofplatz/HB', col: '#e2127a' } },
  dims: { smooth: 2, nose: 2.85, gap: 0.3, hy: 1.75, hw: 1.1 }, // as ZH2UZ's
  car: { alat: 8, vmin: 5, vmax: 34 }, // your pace to `meet`: your speed (at least vmin, at most vmax), no faster than alat m/s² across allows in a bend
  dive: 0.02, // an emergency stop pitches the tram this far nose down (rad), and it rocks back as it stops
  lamp: { hz: 1.5, on: 0.55, col: '#ffa31a', glow: 1.9 }, // hazard lights: flashes a second, the share lit, colour, the glow's size (m)
};
// your time from s to m along the road at speed v: v (ZH2TN.car's bounds), no faster than each bend ahead allows
function zh2EtaTo(st, s, v, m) {
  const C = ZH2TN.car, vv = clamp(v, C.vmin, C.vmax); let t = 0;
  for (let d = s; d < m; d += DS) { const k = Math.abs(st.K[clamp(Math.round(d / DS), 0, st.N - 1)]) || 1e-6; t += Math.min(DS, m - d) / Math.min(vv, Math.max(C.vmin, Math.sqrt(C.alat / k))); }
  return t;
}
// hazard lights on a Tram 2000 (zh2T2kCars' meshes): lamps over its indicators front and back and repeaters on its sides, each
// with a glow the camera sees from above; returns set(on)
function zh2T2kHazards(cars, Z) {
  const L = ZH2TN.lamp, e = ZH2_T2K.piv + Z.nose, lit = new THREE.MeshBasicMaterial({ color: L.col }), all = [];
  const sm = new THREE.SpriteMaterial({ map: GFX.glowTex, color: L.col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const put = (m, x, y, z, bx, by, bz, gw) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bx, by, bz), lit), g = new THREE.Sprite(sm); b.position.set(x, y, z); g.position.set(x, y, z); g.scale.set(gw, gw, 1); b.visible = g.visible = false; m.add(b, g); all.push(b, g); };
  for (const s of [-1, 1]) {
    put(cars.front, s * 0.66, 1.09, e + 0.02, 0.26, 0.1, 0.03, L.glow); put(cars.rear, s * 0.62, 1.055, -e - 0.02, 0.26, 0.1, 0.03, L.glow); // over the indicators
    put(cars.front, s * (Z.hw + 0.01), 1.1, e - 1.5, 0.03, 0.09, 0.22, L.glow * 0.6); put(cars.rear, s * (Z.hw + 0.01), 1.1, 1.5 - e, 0.03, 0.09, 0.22, L.glow * 0.6); // the side repeaters
  }
  let was = false; return (on) => { if (on !== was) { was = on; for (const o of all) o.visible = on; } };
}
function zh2TramsTannen(c, H) {
  if (typeof ZH2_T2K === 'undefined') return;
  const st = c.st, W = c.W, PIV = ZH2_T2K.piv, T = ZH2TN, L = T.lamp;
  const stopAt = (d, b) => Math.sqrt(2 * b * Math.max(0, d)); // the speed that still stops in d m at b m/s²
  const need = (Z, d) => { const da = Z.vcr * Z.vcr / (2 * Z.acc); return d <= da ? Math.sqrt(2 * d / Z.acc) : Z.vcr / Z.acc + (d - da) / Z.vcr; }; // from rest to d m on: up to vcr at acc
  const trams = ['nine', 'ten'].map(key => {
    const Z = Object.assign({}, T.dims, T[key]), fx = Z.flexity && typeof ZH2_FLEXITY !== 'undefined', ln = zh2T2kLine(Z, H), m = (p) => ln.near(p[0], p[1]);
    const NOSE = fx ? 0 : 2 * PIV + Z.nose; // the log's metres to its nose: a Tram 2000 logs its articulation, the Flexity its nose
    const U = { key, ln, log: [], s0: m(Z.wait) - NOSE, goal: m(Z.goal), stop: Z.stop ? m(Z.stop) : Infinity, hold: Z.hold ? m(Z.hold) : Infinity, met: null, em: null, vEm: 0, ts: null, rang: false, on: false, rung: 0 };
    U.reset = () => { U.met = U.em = U.ts = null; U.vEm = 0; U.rang = false; };
    // an emergency stop pitches it nose down while it brakes, and it rocks back once it stands
    Z.tilt = (t) => { if (U.em == null || t < U.em) return 0; const k = T.dive * Math.min(1, U.vEm / 4); if (U.ts == null || t < U.ts) return k * Math.min(1, (t - U.em) / 0.25);
      const u = t - U.ts; return k * Math.cos(u * 2 * Math.PI / 0.9) * Math.exp(-u / 0.45); };
    const sArt = U.sArt = zh2T2kClock(U, U.s0); let haz = () => {}, tail;
    if (fx) { const tram = zh2Flexity(W.group, Z.dest.line); for (const p of tram.parts) p.mesh.visible = false; for (const j of tram.bellows) j.mesh.visible = false;
      W.movers = W.movers || []; W.movers.push(...zh2FlexityMovers(tram, ln.at, sArt, 1)); tail = (t) => sArt(t) - tram.len; }
    else { const cars = zh2T2kCars(c, Z, ln, sArt); if (Z.emerg) haz = zh2T2kHazards(cars, Z); tail = (t) => sArt(t) - 2 * PIV - Z.nose; }
    U.nose = (t) => sArt(t) + NOSE; // (for tests)
    return { Z, U, NOSE, sArt, haz, tail };
  });
  W.zhTn = trams.map(r => r.U); // (for tests)
  W.steps = W.steps || [];
  W.steps.push(() => {
    const t = worksTime(), car = G.car;
    for (const { Z, U, NOSE, haz, tail } of trams) {
      zh2T2kNewRun(U, t, U.reset);
      if (G.state === 'run' && !RV.on) {
        const p = car.prog, s = p ? p.s : 0, q = U.log[U.log.length - 1];
        if (!q) { if (p && s >= Z.trig && s < Z.meet && zh2EtaTo(st, s, car.speed(), Z.meet) <= need(Z, U.goal - U.s0 - NOSE) + Z.early) U.log.push([t, U.s0, 0]); } // it sets off
        else if (t > q[0]) {
          const h = t - q[0], v = q[2], nose = q[1] + NOSE;
          if (U.met == null && (s >= Z.meet || nose >= U.goal)) U.met = Math.max(v, Z.vmin); // there: on at this pace
          let vt = U.met != null ? U.met : clamp((U.goal - nose) / Math.max(0.3, zh2EtaTo(st, s, car.speed(), Z.meet)), Z.vmin, Z.vmax), dec = Z.brake;
          let d = U.stop - nose; vt = Math.min(vt, stopAt(d, Z.brake));
          if (Z.pass != null) { if (s < Z.pass) { d = Math.min(d, U.hold - nose); vt = Math.min(vt, stopAt(U.hold - nose, Z.emerg * 0.9)); } else if (U.em == null) { U.em = t; U.vEm = v; if (v === 0) U.ts = t; } } // you are past: it stops dead
          if (vt < v) dec = Math.min(Z.emerg || 4, Math.max(dec, v * v / (2 * Math.max(0.05, d)))); // as hard as it takes to stop short of `stop` and `hold`
          if (U.em != null) { vt = 0; dec = Z.emerg; }
          const v1 = vt < v ? Math.max(vt, v - dec * h) : Math.min(vt, v + Z.acc * h);
          if (v1 > 0 || v > 0) U.log.push([t, q[1] + (v + v1) / 2 * h, v1]);
          if (v1 === 0 && v > 0 && U.em != null && U.ts == null) U.ts = t;
        }
      }
      // in a replay too: the hazard lights, the bell twice and the squeal of its emergency stop; nine's bell as you come up behind it
      const on = U.em != null && t >= U.em, live = ['run', 'finish', 'replay'].includes(G.state);
      haz(on && ((t - U.em) * L.hz) % 1 < L.on);
      if (on && !U.on && live && t - U.em < 0.5) { if (AU.bell) AU.bell(0.75); if (AU.tramBrake && U.vEm > 0.5) AU.tramBrake(Math.min(1, U.vEm / 4), U.vEm / Z.emerg); U.rung = 1; }
      if (on && U.rung === 1 && t - U.em > 0.32) { if (live && AU.bell) AU.bell(0.75); U.rung = 2; }
      if (!on) U.rung = 0; U.on = on;
      if (Z.ring) { const [x, , z] = U.ln.at(tail(t)), near = U.log.length > 0 && t >= U.log[0][0] && Math.hypot(car.x - x, car.z - z) < Z.ring;
        if (near && !U.rang && live && AU.bell) AU.bell(0.6); if (near) U.rang = true; }
    }
  });
}
/* ---- The Flexity up Tannenstrasse (zh2TramTannenUp, ZH2TU): line 6 to the Zoo (zh2Flexity, its displays '6z') comes up
   Tannenstrasse from Haldenegg on the eastbound track, towards you as you come out of the corner off Rämistrasse (by the ML)
   and run wide on the right: on your left, the westbound stop's island on your right (the route keeps right there: TANN in
   ZH2). It is timed to you, so every pace meets the same scene: it waits at Haldenegg, its nose at `wait` (out of sight,
   short of where its track crosses the route at the turn into Leonhardstrasse), until you pass the trigger (`trig`, the
   road's metres), then sets off once your time to `meet` (zh2EtaTo) is what it needs from rest to have its nose at `goal`
   (vcr, acc; `early` s more), and keeps adjusting its pace (vmin to vmax) to be abreast of you as you get to `meet`: you pass
   its nose there and its 43 m alongside. It carries on at that pace, slows to `vc` through the junction's curve (from `c0`
   to `c1`, the curve right onto Rämistrasse's southbound track) and brakes (`brake`) to a stop with its nose at `stop`, along
   the southbound stop's platform, where it waits. Its bell rings as its nose comes within `ring` m of you. Touching it is a
   crash ('Hit by a tram'). Its way is logged as driven (zh2T2kClock), so a replay sees the same; a restart clears it. Lines:
   OpenStreetMap's tracks; before the first of them (160, -458.7) the eastbound track is the westbound one's line moved 3 m
   over (OSM's extract ends there). Its own random numbers (none drawn). ---- */
const ZH2TU = {
  line: [[110.9, -567.2], [150.9, -478.8], [160.0, -458.7], [162.3, -454.3], [164.4, -450.3], [167.5, -446.4], [170.1, -444.3], [173.3, -442.6], [176.0, -441.8], [178.6, -441.3],
    [182.2, -441.2], [184.9, -441.6], [187.9, -442.2], [235.0, -457.4], [263.3, -466.6], [274.1, -470.0], [277.8, -471.1], [284.4, -473.0], [289.2, -474.2], [293.1, -474.7], [296.5, -474.5],
    [300.0, -473.8], [302.7, -472.9], [306.0, -470.9], [308.2, -469.0], [311.4, -464.7], [312.7, -462.2], [316.4, -454.0], [319.6, -445.9], [327.1, -423.5], [332.6, -405.8], [341.9, -374.4]],
  wait: [148.2, -484.7], goal: [262.0, -466.2], meet: 912, trig: 380, stop: [332.0, -406.8], c0: [277.8, -471.1], c1: [319.6, -445.9],
  vmin: 3, vmax: 12, vcr: 9, acc: 1.3, brake: 1.1, vc: 5, early: 1, ring: 60, smooth: 2, line6: '6z',
};
function zh2TramTannenUp(c, H) {
  if (typeof ZH2_FLEXITY === 'undefined') return;
  const Z = ZH2TU, st = c.st, W = c.W, ln = zh2T2kLine(Z, H), m = (p) => ln.near(p[0], p[1]);
  const lines = ZH2_FLEXITY.lines || [], tram = zh2Flexity(W.group, lines.includes(Z.line6) ? Z.line6 : undefined);
  for (const p of tram.parts) p.mesh.visible = false; for (const j of tram.bellows) j.mesh.visible = false;
  const U = { ln, log: [], s0: m(Z.wait), goal: m(Z.goal), stop: m(Z.stop), c0: m(Z.c0), c1: m(Z.c1), met: null, rang: false };
  const sNose = U.sNose = zh2T2kClock(U, U.s0); // the nose's metres along its line: waiting at `wait` until it sets off
  W.movers = W.movers || []; W.movers.push(...zh2FlexityMovers(tram, ln.at, sNose, 1));
  const stopAt = (d, b) => Math.sqrt(2 * b * Math.max(0, d)); // the speed that still stops in d m at b m/s²
  const need = (d) => { const da = Z.vcr * Z.vcr / (2 * Z.acc); return d <= da ? Math.sqrt(2 * d / Z.acc) : Z.vcr / Z.acc + (d - da) / Z.vcr; }; // from rest to d m on
  ZH2.tu = U; // (for tests)
  W.steps = W.steps || [];
  W.steps.push(() => {
    const t = worksTime(), car = G.car;
    zh2T2kNewRun(U, t, () => { U.met = null; U.rang = false; }); // a restart
    if (G.state === 'run' && !RV.on) {
      const p = car.prog, s = p ? p.s : 0, q = U.log[U.log.length - 1];
      if (!q) { if (p && s >= Z.trig && s < Z.meet && zh2EtaTo(st, s, car.speed(), Z.meet) <= need(U.goal - U.s0) + Z.early) U.log.push([t, U.s0, 0]); } // it sets off
      else if (t > q[0]) {
        const h = t - q[0], v = q[2], nose = q[1];
        if (U.met == null && (s >= Z.meet || nose >= U.goal)) U.met = Math.max(v, Z.vmin); // abreast of you: on at this pace
        let vt = U.met != null ? U.met : clamp((U.goal - nose) / Math.max(0.3, zh2EtaTo(st, s, car.speed(), Z.meet)), Z.vmin, Z.vmax);
        if (nose < U.c1) vt = Math.min(vt, Math.sqrt(Z.vc * Z.vc + 2 * Z.brake * Math.max(0, U.c0 - nose))); // into the junction's curve, and through it at vc
        const d = U.stop - nose; vt = Math.min(vt, stopAt(d, Z.brake)); // to a stop along the platform
        const dec = vt < v ? Math.min(3, Math.max(Z.brake, v * v / (2 * Math.max(0.05, d)))) : 0;
        const v1 = vt < v ? Math.max(vt, v - dec * h) : Math.min(vt, v + Z.acc * h);
        if (v1 > 0 || v > 0) U.log.push([t, q[1] + (v + v1) / 2 * h, v1]);
      }
    }
    // its bell as its nose comes within `ring` m of you, coming on (in a replay too)
    const live = ['run', 'finish', 'replay'].includes(G.state), going = U.log.length > 0 && t >= U.log[0][0];
    if (going && !U.rang) { const [x, , z] = ln.at(sNose(t)), cp = flCarPos(); // the car the camera follows (a replay's too)
      if (cp && Math.hypot(cp.x - x, cp.z - z) < Z.ring) { U.rang = true; if (live && AU.bell) AU.bell(0.6); } }
    if (!going) U.rang = false;
  });
}
/* ---- The ETH main building as modelled in Blender (tools/zh2_eth.py, ZH2_ETH in c9_zurich2_eth.js): swisstopo's LoD2
   shell, the modelled drum, dome and lantern, and 3D facades (rustication, surrounds, pediments, cornices, quoins, the
   rotunda's columns), kits placed on the walls. One mesh in MAT.vc, flat shaded: each kit's vertices are split per face,
   so its normals are the faces'; a placement turns the kit by its yaw and stretches it along (sx) and up (sy). Drawn in
   place of zh2Eth's dressing of Stadt Zürich's model (which stays for when the file isn't built in); the colliders are
   still OSM's ring. ---- */
const ETH_SHADE = { deep: 0.9, few: 4 }; // the ETH model's kits that cast shadows: at least deep m out from the wall, or placed few times or less (the rotunda's)
const zh2DeepKit = (kt, n) => { let z0 = 1e9, z1 = -1e9; for (let j = 2; j < kt.pos.length; j += 3) { z0 = Math.min(z0, kt.pos[j]); z1 = Math.max(z1, kt.pos[j]); } return z1 - z0 >= ETH_SHADE.deep || n <= ETH_SHADE.few; };
function zh2EthModel(c) {
  if (typeof ZH2_ETH === 'undefined') return false;
  if (c.ethModel) return true; c.ethModel = true; // once, whichever of OpenStreetMap's rings named for it comes first
  // Only what throws a shadow worth seeing casts one (ETH_SHADE): the shell, the rotunda's pieces and what stands out a
  // metre from the wall (the main cornice). The flat trim (windows, pediments, courses, quoins, modillions: 0.1-0.4 m deep,
  // 85 % of the triangles) only receives: its shadow was a few texels of the 2048 map, and drawing it into the map cost
  // the shadow pass more than the whole frame beside the building.
  const r = zh2KitMeshes(c, ZH2_ETH, 28, zh2DeepKit, 'eth', null, ZH2ETH_LOOK);
  ZH2.ethTris = r.tris; ZH2.ethMeshes = r.meshes;
  return true;
}
// a model built in Blender as a shell (or shells: D.shells, each with its own cast) and kits placed on it (D.kits, D.put: see
// tools/zh2_eth.py and tools/zh2_central.py): meshes in MAT.vc, flat shaded (every face its own vertices, as exported, so its
// normals are the faces'); a placement turns its kit by its yaw and stretches it along (sx) and up (sy). The placements go into
// meshes of CH m square by where they stand, so the camera's and the sun's frusta skip what they don't see; cast(kit, count)
// says whether a kit's placements cast shadows (a shell casts unless it says cast: 0). Each mesh is marked userData[tag].
// into: { group, mat } puts the meshes in that group, in that material (a building that fades: zh2HbModel)
// the ETH main building's and the Polybahn's valley station's own palettes (tools/zh2_eth.py, zh2_talstation.py) in the detail
// atlas's cells: ashlar, slate, gravel, sheet metal, glass
const ZH2ETH_LOOK = { yaw: 0.07, cells: { '#d8c9ab': ['#d8c9ab', 'ashlar'], '#c9b896': ['#c9b896', 'plaster'], '#b4a68c': ['#b4a68c', 'ashlar'], '#cfc3ab': ['#cfc3ab', 'ashlar'], '#c4baa6': ['#c4baa6', 'plaster'], '#b2a690': ['#b2a690', 'plaster'],
  '#323c45': ['#3d4b58', 'plain'], '#55575a': ['#625a55', 'slate'], '#a29f99': ['#a09a90', 'gravel'], '#b8c7c6': ['#9fb9c0', 'glassr'], '#6f9b87': ['#6f9b87', 'seam'], '#4b4e52': ['#4e4a49', 'slate'], '#4a4542': ['#5b4a42', 'slate'], '#5a8475': ['#5a8475', 'seam'] },
  tops: { '#e8ddc6': ['#a9aaa6', 'plain'], '#ddd2bb': ['#a9aaa6', 'plain'], '#cfc3ab': ['#a9aaa6', 'plain'] } };
const ZH2TAL_LOOK = { yaw: 0, cells: { '#ebe7de': ['#ebe7de', 'plaster'], '#ddd7cb': ['#ddd7cb', 'plaster'], '#c9bba0': ['#c9bba0', 'ashlar'], '#b5a78c': ['#b5a78c', 'plaster'], '#a39579': ['#a39579', 'ashlar'],
  '#565b60': ['#5b5a5c', 'slate'], '#7f8487': ['#868c8f', 'seam'], '#8b8e8e': ['#9a968d', 'gravel'], '#7b8a85': ['#6f9b87', 'seam'], '#8c5b3b': ['#a06a46', 'deck'], '#a7a6a1': ['#a7a6a1', 'conc'] },
  tops: { '#c9bba0': ['#a3a7a6', 'plain'], '#f3f1eb': ['#a3a7a6', 'plain'] } };
// look: the buildings' detail material (zh2BldMat) in place of plain colours: { cells: a palette colour -> its colour and atlas
// cell, tops: the same for its faces that look up (a cornice's top in sheet metal), yaw: which way the flat roofs' run }
function zh2KitMeshes(c, D, CH, cast, tag, into, look) {
  const as = look && ((h, m) => m[h] || [h, 'plain']), pal = look ? zh2Pal([...D.pal.map(h => as(h, look.cells)), ...D.pal.map(h => look.tops[h] || as(h, look.cells))]) : D.pal.map(h => col(h)), NP = D.pal.length;
  const [ox, oy, oz] = D.o;
  const bytes = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const I16 = (s) => new Int16Array(bytes(s).buffer), U16 = (s) => new Uint16Array(bytes(s).buffer);
  // a part: its vertices (metres), index, a colour per vertex (its triangles' palette entry) and flat normals
  const gone = D.gone, out = (x, z) => gone && Math.hypot(x - gone.x, z - gone.z) < gone.r; // a place to leave clear (D.gone: x, z, r)
  const part = (p, q, shell) => {
    let idx = U16(p.i), cl = bytes(p.c); const v = I16(p.v), n = v.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cv = new Uint8Array(n);
    for (let k = 0; k < n * 3; k++) pos[k] = v[k] / q;
    if (shell && gone) { const at = (j) => out(ox + pos[j * 3], oz + pos[j * 3 + 2]), keep = []; for (let t = 0; t < cl.length; t++) if (!(at(idx[t * 3]) && at(idx[t * 3 + 1]) && at(idx[t * 3 + 2]))) keep.push(t);
      const i0 = idx; idx = new Uint16Array(keep.length * 3); keep.forEach((t, k) => { for (let j = 0; j < 3; j++) idx[k * 3 + j] = i0[t * 3 + j]; }); cl = Uint8Array.from(keep, t => cl[t]); }
    for (let t = 0; t < idx.length / 3; t++) {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[d] - pos[a], wy = pos[d + 1] - pos[a + 1], wz = pos[d + 2] - pos[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (const j of [a, b, d]) { nor[j] += nx; nor[j + 1] += ny; nor[j + 2] += nz; cv[j / 3] = cl[t]; }
    }
    for (let k = 0; k < n; k++) { const L = Math.hypot(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]) || 1; nor[k * 3] /= L; nor[k * 3 + 1] /= L; nor[k * 3 + 2] /= L; }
    if (look) for (let k = 0; k < n; k++) if (nor[k * 3 + 1] > 0.9) cv[k] += NP;
    return { pos, nor, cv, idx, n, shell };
  };
  const kits = {}, jobs = new Map(), shells = D.shells || [Object.assign({ cast: 1 }, D.shell)];
  shells.forEach((sh, k) => jobs.set(k ? 'shell' + k : 'shell', { cast: sh.cast !== 0, list: [[part(sh, 100, true), ox, oy, oz, 0, 1, 1]] }));
  for (const k in D.put) { const kt = kits[k] = part(D.kits[k], 1000), a = I16(D.put[k]), cs = !!cast(kt, a.length / 6, k);
    for (let j = 0; j < a.length; j += 6) { const x = ox + a[j] / 100, z = oz + a[j + 2] / 100; if (out(x, z)) continue; const key = (cs ? 's' : '') + Math.floor(x / CH) + ':' + Math.floor(z / CH);
      if (!jobs.has(key)) jobs.set(key, { cast: cs, list: [] }); jobs.get(key).list.push([kits[k], x, oy + a[j + 1] / 100, z, a[j + 3] / 1e4, a[j + 4] / 100, a[j + 5] / 1000]); } }
  let tris = 0;
  for (const [, job] of jobs) {
    const list = job.list; let NV = 0, NI = 0; for (const [k] of list) { NV += k.n; NI += k.idx.length; }
    if (look) { const G = new Zh2Geo(NV, NI), gAt = (x, z) => { const h = ZH2.at(x, z); return h === h ? h : -1e9; };
      for (const [k, x, y, z, yaw, sx, sy] of list) {
        if (!k.shell) { zh2Place(G, k, x, y, z, yaw, sx, sy, 1, 0, null, null, pal, gAt(x, z)); continue; }
        const v0 = G.v, cy = Math.cos(look.yaw || 0), sn = Math.sin(look.yaw || 0); // a shell: along the contour, down the slope
        for (let j = 0; j < k.n; j++) { const a = j * 3, X = x + k.pos[a], Y = y + k.pos[a + 1], Z = z + k.pos[a + 2], nx = k.nor[a], ny = k.nor[a + 1], nz = k.nor[a + 2], q = pal[k.cv[j]], l = Math.hypot(nx, nz);
          if (ny > 0.96) G.vert(X, Y, Z, nx, ny, nz, q, 1, (X * cy - Z * sn) * q.im, (X * sn + Z * cy) * q.im);
          else G.vert(X, Y, Z, nx, ny, nz, q, ny < 0.2 ? zh2Shade(Y, gAt(X, Z)) : 1, (X * nz - Z * nx) / (l || 1) * q.im, -Y / Math.max(0.05, l) * q.im); }
        for (let j = 0; j < k.idx.length; j++) G.I[G.i++] = v0 + k.idx[j]; }
      const m = G.mesh(zh2BldMat()); m.castShadow = job.cast; m.userData[tag] = true; c.W.group.add(m); tris += NI / 3; continue; }
    const P = new Float32Array(NV * 3), N = new Float32Array(NV * 3), C = new Float32Array(NV * 3), IX = new Uint32Array(NI);
    let v0 = 0, i0 = 0;
    for (const [k, x, y, z, yaw, sx, sy] of list) {
      const cy = Math.cos(yaw), sn = Math.sin(yaw), { pos, nor, cv, idx, n } = k;
      for (let j = 0; j < n; j++) {
        const lx = pos[j * 3] * sx, ly = pos[j * 3 + 1] * sy, lz = pos[j * 3 + 2], o = (v0 + j) * 3;
        P[o] = x + lx * cy + lz * sn; P[o + 1] = y + ly; P[o + 2] = z - lx * sn + lz * cy;
        let nx = nor[j * 3] / sx, ny = nor[j * 3 + 1] / sy, nz = nor[j * 3 + 2]; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
        N[o] = nx * cy + nz * sn; N[o + 1] = ny; N[o + 2] = -nx * sn + nz * cy;
        const q = pal[cv[j]]; C[o] = q.r; C[o + 1] = q.g; C[o + 2] = q.b;
      }
      for (let j = 0; j < idx.length; j++) IX[i0 + j] = v0 + idx[j];
      v0 += n; i0 += idx.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(IX, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, into ? into.mat : MAT.vc); m.castShadow = job.cast; m.receiveShadow = true; m.userData[tag] = true; (into ? into.group : c.W.group).add(m); tris += NI / 3;
  }
  return { tris, meshes: jobs.size };
}
// an opening the route drives through a building (a cut: along a to b, hw m either side; tools/zh2_city.py's CUTS):
// inside(x, z, m) with m to spare
function zh2Opening(ax, az, bx, bz, hw) {
  const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  return { ax, az, dx, dz, L, hw, inside: (x, z, m = 0) => { const u = (x - ax) * dx + (z - az) * dz, l = -(x - ax) * dz + (z - az) * dx; return u > -m && u < L + m && Math.abs(l) < hw + m; } };
}
// a footprint's colliders (f2: its ring), just inside its walls, solid from y[0] to y[1]; with openings (cs), its edges in
// pieces of a metre at most, none inside an opening, and the openings' sides walls where they lie inside the footprint
function zh2FootBoxes(c, f2, y, cs) {
  const BL = ZH2.BLD, n = f2.length;
  let area = 0; for (let i = 0; i < n; i++) { const a = f2[i], b = f2[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const inward = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = f2[i], b = f2[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.2) continue;
    if (!cs) { c.addBox((a[0] + b[0]) / 2 - dz / L * inward * BL.thick, (a[1] + b[1]) / 2 + dx / L * inward * BL.thick, BL.thick, L / 2, Math.atan2(dx, dz), 'house', y); continue; }
    // a building with openings: its edges in pieces of a metre at most, none inside an opening
    const m = Math.ceil(L), ux = dx / L, uz = dz / L;
    for (let q = 0; q < m; q++) { const t = (q + 0.5) * L / m, px = a[0] + ux * t - uz * inward * BL.thick, pz = a[1] + uz * t + ux * inward * BL.thick;
      if (!cs.some(C => C.inside(px, pz, 0.3))) c.addBox(px, pz, BL.thick, L / m / 2, Math.atan2(dx, dz), 'house', y); }
  }
  // and the openings' sides where they lie inside the building: walls (outside the opening, in the building's shell)
  for (const C of cs || []) for (const [l0, l1, u0, u1] of [[-C.hw, -C.hw, 0, C.L], [C.hw, C.hw, 0, C.L], [-C.hw, C.hw, 0, 0], [-C.hw, C.hw, C.L, C.L]]) {
    const along = u0 !== u1, len = along ? C.L : 2 * C.hw, m = Math.ceil(len), o = BL.thick;
    for (let q = 0; q < m; q++) { const t = (q + 0.5) / m, u = along ? u0 + (u1 - u0) * t : u0 + (u0 ? o : -o), l = along ? l0 + Math.sign(l0) * o : l0 + (l1 - l0) * t;
      const x = C.ax + C.dx * u - C.dz * l, z = C.az + C.dz * u + C.dx * l;
      if (!zhIn(x, z, f2) || cs.some(D2 => D2 !== C && D2.inside(x, z, 0.3))) continue;
      c.addBox(x, z, along ? o : len / m / 2, along ? len / m / 2 : o, Math.atan2(C.dx, C.dz), 'house', y); }
  }
}
/* ---- The buildings' materials: one detail atlas (canvas-painted, 8 x 5 cells) and one Lambert material for every building
   modelled in Blender (tools/zh2_city.py, and the ETH, the Hauptbahnhof and the Talstation through zh2KitMeshes). A palette
   entry is a colour and a cell ([hex, cell]); the cell is near white and multiplies the colour (tiles, slate, brick, gravel...),
   or drawn in full colours (windows, solar panels, plants) under a white entry. M: the metres one cell covers, repeated over a
   face by the fragment shader (textureGrad, as cityMaterial in c8_city, so the mipmaps hold at its edges); no M: stretched once
   over the kit's own pane (fit). n: so many cells side by side to pick from, by where a kit stands. ---- */
const ZH2DT = { cell: 256, pad: 16, cols: 8, rows: 5, cells: {
  plain: { M: 6.4 }, plaster: { M: 6.4 }, ashlar: { M: 4 }, rustic: { M: 4 }, brick: { M: 3.2 }, biber: { M: 4 }, pan: { M: 4 }, slate: { M: 4 },
  seam: { M: 4.8 }, gravel: { M: 5 }, sedum: { M: 9 }, bitu: { M: 6 }, conc: { M: 6 }, paver: { M: 4 }, deck: { M: 2.8 }, glassr: { M: 4 },
  solar: { M: 3.3 }, slat: { M: 1.6 }, metal: { M: 3 }, louv: { M: 0.8 }, awn: { M: 1.6 }, ridge: { M: 1.6 }, grille: { M: 1 }, leaf: { M: 1.2 },
  pane: { n: 4 }, panem: { n: 4 }, shopw: { n: 3 }, door: {}, gothic: {}, velux: {}, fan: {} },
  // the sky's and the ground's light on the buildings, times this: on faces turned from the sun (they were nearly black, and
  // olive) and on those towards it
  fill: [1.62, 1.56, 1.7], fillSun: 1.14 };
let _zh2Dt = null;
function zh2Detail() {
  if (_zh2Dt) return _zh2Dt;
  const Q = ZH2DT, C = Q.cell, PD = Q.pad, N = C - 2 * PD, R = mulberry32(6181), cv = document.createElement('canvas'); cv.width = Q.cols * C; cv.height = Q.rows * C;
  const A = cv.getContext('2d'), tile = document.createElement('canvas'); tile.width = tile.height = N; const x = tile.getContext('2d', { willReadFrequently: true });
  let S = 1; const g = (v, a = 1) => `rgba(${v},${v},${v},${a})`, rc = (c, X, Y, w, h) => { x.fillStyle = c; x.fillRect(X * S, Y * S, w * S, h * S); }; // metres, from the top left
  const wash = (n, a, r0, r1, M, cols) => { for (let k = 0; k < n; k++) { const r = r0 + R() * (r1 - r0), X = R() * M, Y = R() * M, c = cols ? cols[Math.floor(R() * cols.length)] : R() < 0.5 ? '0,0,0' : '255,255,255'; // soft blotches, wrapped round the cell's edges
    for (const dx of [-M, 0, M]) for (const dy of [-M, 0, M]) { if (X + dx + r < 0 || X + dx - r > M || Y + dy + r < 0 || Y + dy - r > M) continue; const q = x.createRadialGradient((X + dx) * S, (Y + dy) * S, 0, (X + dx) * S, (Y + dy) * S, r * S); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect((X + dx - r) * S, (Y + dy - r) * S, 2 * r * S, 2 * r * S); } } };
  const speck = (n, a, sz) => { for (let k = 0; k < n; k++) { x.fillStyle = g(R() < 0.5 ? 0 : 255, a * R()); x.fillRect(R() * N, R() * N, 1 + R() * sz, 1 + R() * sz); } };
  // courses of tiles: rows h high, w wide, every other row shifted by half; each its own tone; the row's foot in shadow
  const courses = (M, h, w, tone, foot, side, warm = 0) => { const rows = Math.round(M / h), nw = Math.round(M / w);
    for (let j = 0; j < rows; j++) { const off = (j % 2) * w / 2; for (let i = 0; i < nw; i++) { const v = 236 + (R() - 0.5) * 2 * tone, k = (R() - 0.5) * warm, c = `rgb(${v + k},${v},${v - k})`; rc(c, i * w - off, j * h, w, h); if (off && !i) rc(c, M - off, j * h, w, h); }
      if (side) for (let i = 0; i <= nw; i++) rc(g(0, side), i * w - off - w * 0.04, j * h, w * 0.08, h);
      const q = x.createLinearGradient(0, j * h * S, 0, (j + 1) * h * S); q.addColorStop(0, g(0, foot)); q.addColorStop(0.3, g(0, foot * 0.15)); q.addColorStop(0.8, g(255, 0.06)); q.addColorStop(1, g(0, foot * 0.8)); x.fillStyle = q; x.fillRect(0, j * h * S, N, h * S); } };
  const glass = (X, Y, w, h, a, b) => { const q = x.createLinearGradient(X * S, Y * S, (X + w * 0.6) * S, (Y + h) * S); q.addColorStop(0, a); q.addColorStop(0.55, b); q.addColorStop(1, a); x.fillStyle = q; x.fillRect(X * S, Y * S, w * S, h * S); };
  const paint = {
    plain(M) { rc(g(244), 0, 0, M, M); speck(500, 0.03, 3); },
    plaster(M) { rc(g(240), 0, 0, M, M); wash(26, 0.045, 0.5, 1.8, M); speck(1400, 0.05, 2); for (let k = 0; k < 22; k++) { const X = R() * M; rc(g(0, 0.02 + R() * 0.03), X, 0, 0.05 + R() * 0.2, M); } },
    ashlar(M) { for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) rc(g(228 + R() * 24), i + (j % 2) * 0.5, j * 0.5, 1, 0.5); for (let j = 0; j < 8; j++) { const v = 226 + R() * 26; rc(g(v), 3.5 * (j % 2), j * 0.5, 0.5 * (j % 2), 0.5); rc(g(v), 0, j * 0.5, 0.5 * (j % 2), 0.5); rc(g(60, 0.3), 0, j * 0.5, M, 0.03); for (let i = 0; i < 4; i++) rc(g(60, 0.24), i + (j % 2) * 0.5, j * 0.5, 0.03, 0.5); } speck(900, 0.05, 2); },
    rustic(M) { rc(g(236), 0, 0, M, M); for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const X = i + (j % 2) * 0.5, v = 226 + R() * 26; for (const dx of [0, -M]) { rc(g(v), X + dx, j * 0.5, 1, 0.5); rc(g(255, 0.4), X + dx + 0.06, j * 0.5 + 0.06, 0.9, 0.05); rc(g(0, 0.14), X + dx + 0.06, j * 0.5 + 0.42, 0.9, 0.05); rc(g(30, 0.42), X + dx, j * 0.5, 0.06, 0.5); } rc(g(30, 0.42), 0, j * 0.5, M, 0.06); } speck(900, 0.05, 2); },
    brick(M) { rc(g(214), 0, 0, M, M); for (let j = 0; j < 32; j++) for (let i = 0; i < 13; i++) { const v = 214 + R() * 40, k = (R() - 0.4) * 18; rc(`rgb(${v},${v - k},${v - k})`, i * 0.2667 - (j % 2) * 0.1333, j * 0.1 + 0.012, 0.25, 0.086); } wash(12, 0.06, 0.4, 1.2, M); },
    biber(M) { courses(M, 0.25, 0.25, 26, 0.34, 0.12, 20); wash(16, 0.07, 0.4, 1.3, M); wash(6, 0.10, 0.2, 0.6, M, ['70,80,50', '60,50,40']); },
    pan(M) { courses(M, 0.4, 0.25, 22, 0.3, 0, 18); for (let i = 0; i < 16; i++) { const q = x.createLinearGradient(i * 0.25 * S, 0, (i + 1) * 0.25 * S, 0); q.addColorStop(0, g(0, 0.34)); q.addColorStop(0.3, g(0, 0.05)); q.addColorStop(0.55, g(255, 0.3)); q.addColorStop(0.8, g(0, 0.06)); q.addColorStop(1, g(0, 0.34)); x.fillStyle = q; x.fillRect(i * 0.25 * S, 0, 0.25 * S, N); } wash(12, 0.07, 0.4, 1.2, M); },
    slate(M) { courses(M, 0.25, 0.4, 24, 0.3, 0.12, -8); wash(14, 0.07, 0.5, 1.4, M); },
    seam(M) { for (let i = 0; i < 8; i++) { rc(g(226 + R() * 26), i * 0.6, 0, 0.6, M); const c = R() * M; rc(g(0, 0.16), i * 0.6, c, 0.6, 0.03); } wash(12, 0.06, 0.6, 1.6, M); for (let i = 0; i < 8; i++) { rc(g(255, 0.85), i * 0.6, 0, 0.05, M); rc(g(0, 0.3), i * 0.6 + 0.05, 0, 0.06, M); } },
    gravel(M) { rc(g(222), 0, 0, M, M); wash(22, 0.07, 0.4, 1.5, M); for (let k = 0; k < 5200; k++) { const v = 130 + R() * 125; x.fillStyle = `rgba(${v + 6},${v},${v - 8},0.55)`; x.fillRect(R() * N, R() * N, 1 + R() * 2.2, 1 + R() * 2.2); } },
    sedum(M) { rc('rgb(232,232,214)', 0, 0, M, M); wash(70, 0.42, 0.3, 1.3, M, ['190,214,150', '236,190,150', '244,236,170', '170,190,140', '214,160,140']); wash(24, 0.25, 0.2, 0.7, M, ['120,130,90', '255,250,220']); for (let k = 0; k < 3000; k++) { const v = 120 + R() * 135; x.fillStyle = `rgba(${v},${v + 8},${v - 30},0.4)`; x.fillRect(R() * N, R() * N, 1 + R() * 2, 1 + R() * 2); } },
    bitu(M) { for (let i = 0; i < 6; i++) rc(g(230 + R() * 18), i, 0, 1, M); wash(18, 0.06, 0.5, 1.6, M); for (let i = 0; i < 6; i++) { rc(g(0, 0.2), i, 0, 0.04, M); rc(g(0, 0.14), i, R() * M, 1, 0.03); } speck(1500, 0.05, 2); },
    conc(M) { for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) rc(g(232 + R() * 18), i * 3, j * 1.5, 3, 1.5); wash(18, 0.05, 0.4, 1.4, M); for (let j = 0; j < 4; j++) rc(g(0, 0.2), 0, j * 1.5, M, 0.035); for (let i = 0; i < 2; i++) rc(g(0, 0.2), i * 3, 0, 0.035, M); speck(1200, 0.05, 2); },
    paver(M) { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) rc(g(220 + R() * 32), i * 0.5, j * 0.5, 0.5, 0.5); for (let j = 0; j < 8; j++) { rc(g(40, 0.3), 0, j * 0.5, M, 0.03); rc(g(40, 0.3), j * 0.5, 0, 0.03, M); } },
    deck(M) { for (let i = 0; i < 20; i++) { const v = 214 + R() * 38; rc(`rgb(${v},${v - 4},${v - 10})`, 0, i * 0.14, M, 0.14); rc(g(20, 0.45), 0, i * 0.14, M, 0.022); } },
    glassr(M) { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = 150 + R() * 50; glass(i, j * 2, 1, 2, `rgb(${v},${v + 6},${v + 8})`, `rgb(${v + 34},${v + 38},${v + 40})`); } for (let i = 0; i < 4; i++) rc(g(255), i, 0, 0.08, M); for (let j = 0; j < 2; j++) rc(g(255), 0, j * 2, M, 0.08); },
    solar(M) { rc('#1b2536', 0, 0, M, M); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const X = i * 1.1, Y = j * 1.65; glass(X + 0.03, Y + 0.03, 1.04, 1.59, '#1a2438', '#2c3d5c'); x.fillStyle = 'rgba(160,180,210,0.22)'; for (let k = 1; k < 6; k++) x.fillRect((X + k * 0.18) * S, Y * S, 1, 1.65 * S); for (let k = 1; k < 10; k++) x.fillRect(X * S, (Y + k * 0.165) * S, 1.1 * S, 1); rc('#aab3bb', X, Y, 1.1, 0.035); rc('#aab3bb', X, Y, 0.035, 1.65); } },
    slat(M) { for (let i = 0; i < 16; i++) { const v = 214 + R() * 40; rc(`rgb(${v},${v - 8},${v - 14})`, i * 0.1, 0, 0.1, M); rc(g(20, 0.5), i * 0.1, 0, 0.03, M); } },
    metal(M) { for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) rc(g(232 + R() * 18), i * 1.5, j * 0.75, 1.5, 0.75); for (let j = 0; j < 4; j++) { rc(g(0, 0.16), 0, j * 0.75, M, 0.025); rc(g(255, 0.4), 0, j * 0.75 + 0.025, M, 0.02); } for (let i = 0; i < 2; i++) rc(g(0, 0.16), i * 1.5, 0, 0.025, M); },
    louv(M) { rc(g(236), 0, 0, M, M); for (let j = 0; j < 8; j++) { rc(g(255, 0.5), 0, j * 0.1, M, 0.03); rc(g(0, 0.42), 0, j * 0.1 + 0.065, M, 0.035); } },
    awn(M) { rc(g(250), 0, 0, M, M); for (let i = 0; i < 4; i++) rc('rgba(90,70,60,0.28)', i * 0.4, 0, 0.2, M); },
    ridge(M) { rc(g(240), 0, 0, M, M); for (let i = 0; i < 4; i++) { rc(g(222 + R() * 28), i * 0.4, 0, 0.4, M); rc(g(0, 0.4), i * 0.4, 0, 0.05, M); rc(g(255, 0.5), i * 0.4 + 0.05, 0, 0.05, M); } },
    grille(M) { rc(g(240), 0, 0, M, M); for (let j = 0; j < 8; j++) rc(g(0, 0.34), 0.06, j * 0.125 + 0.05, 0.88, 0.05); },
    leaf(M) { rc('#5f8a3c', 0, 0, M, M); for (let k = 0; k < 900; k++) { const v = R(); x.fillStyle = `rgba(${60 + v * 90},${100 + v * 90},${40 + v * 50},0.7)`; x.fillRect(R() * N, R() * N, 3 + R() * 9, 3 + R() * 9); } for (let k = 0; k < 18; k++) { x.fillStyle = ['#e8a9b4', '#f2e6b8', '#d96a5a'][k % 3]; x.fillRect(R() * N, R() * N, 7, 7); } },
    // drawn once over a pane (0..1): an old casement in a white frame, with a crossbar
    pane(M, k) { glass(0, 0, 1, 1, ['#46545f', '#3c4a55', '#52616c', '#414d57'][k], ['#7f939f', '#5f7380', '#93a6b0', '#6d7f8a'][k]);
      if (k === 0) { x.fillStyle = 'rgba(238,232,218,0.75)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(0.42 * S, 0); x.quadraticCurveTo(0.3 * S, 0.5 * S, 0.08 * S, S); x.lineTo(0, S); x.fill(); x.beginPath(); x.moveTo(S, 0); x.lineTo(0.58 * S, 0); x.quadraticCurveTo(0.7 * S, 0.5 * S, 0.92 * S, S); x.lineTo(S, S); x.fill(); }
      if (k === 2) rc('rgba(236,230,216,0.62)', 0, 0, 1, 0.42); if (k === 3) { rc('rgba(228,222,206,0.5)', 0.52, 0.3, 0.4, 0.7); }
      const f = '#efece4'; for (const q of [[0, 0, 1, 0.055], [0, 0.95, 1, 0.05], [0, 0, 0.085, 1], [0.915, 0, 0.085, 1], [0.46, 0, 0.08, 1], [0, 0.29, 1, 0.045]]) rc(f, ...q); rc(g(0, 0.35), 0.085, 0.055, 0.83, 0.03); rc(g(0, 0.22), 0.085, 0.335, 0.83, 0.02); },
    // a modern pane: one bar, a thin metal frame, blinds in some
    panem(M, k) { glass(0, 0, 1, 1, ['#3f5260', '#354652', '#4a6070', '#3a4a56'][k], ['#86a0b0', '#5d7583', '#a2bac6', '#6b8492'][k]); const bl = [0, 0.38, 0, 0.7][k]; if (bl) { rc('rgba(226,226,220,0.85)', 0, 0, 1, bl); for (let j = 0; j < bl; j += 0.045) rc(g(0, 0.16), 0, j, 1, 0.014); }
      for (const q of [[0, 0, 1, 0.035], [0, 0.965, 1, 0.035], [0, 0, 0.035, 1], [0.965, 0, 0.035, 1]]) rc('#c9ced1', ...q); if (k % 2) rc('#c9ced1', 0.5, 0, 0.03, 1); },
    shopw(M, k) { const q = x.createLinearGradient(0, 0, 0, S); q.addColorStop(0, '#5d5346'); q.addColorStop(0.35, ['#8d7a5c', '#6f7d80', '#94806a'][k]); q.addColorStop(1, '#3b3a38'); x.fillStyle = q; x.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) rc('rgba(255,232,180,0.9)', 0.12 + j * 0.22, 0.1, 0.07, 0.035);
      const cs = [['#d8c8a8', '#a8433a', '#3d5f86', '#efe6d4'], ['#e9e4da', '#4f7a55', '#c97a3e', '#8a8f94'], ['#7a5277', '#e2d7c0', '#c65b4a', '#5f7a8a']][k]; for (let j = 0; j < 9; j++) { const w = 0.05 + R() * 0.08, h = 0.12 + R() * 0.32; rc(cs[j % 4], 0.05 + j * 0.1, 0.93 - h, w, h); } rc('rgba(200,220,230,0.20)', 0, 0, 0.36, 1); for (const e of [[0, 0, 1, 0.05], [0, 0.95, 1, 0.05], [0, 0, 0.03, 1], [0.97, 0, 0.03, 1]]) rc('#3a3b3c', ...e); },
    door() { rc('#5a4030', 0, 0, 1, 1); rc('#35424b', 0.12, 0.06, 0.76, 0.17); for (const X of [0.1, 0.54]) { glass(X, 0.29, 0.36, 0.3, '#3a4751', '#74868f'); rc('#6d4f3b', X, 0.64, 0.36, 0.28); rc(g(0, 0.3), X, 0.64, 0.36, 0.02); } rc('#2f231b', 0.488, 0.25, 0.024, 0.75); rc('#c9a75a', 0.53, 0.6, 0.03, 0.05); },
    gothic() { rc('#e2dccd', 0, 0, 1, 1); for (const X of [0.06, 0.53]) { glass(X, 0.3, 0.41, 0.68, '#38434d', '#5e6f7a'); for (let j = 0; j < 40; j++) { x.fillStyle = ['rgba(150,70,60,0.4)', 'rgba(70,100,150,0.45)', 'rgba(190,160,80,0.4)', 'rgba(90,130,100,0.4)'][j % 4]; x.fillRect((X + 0.03 + R() * 0.33) * S, (0.32 + R() * 0.62) * S, 7, 10); } for (let j = 1; j < 9; j++) rc(g(20, 0.5), X, 0.3 + j * 0.075, 0.41, 0.006); } x.fillStyle = '#47535d'; x.beginPath(); x.arc(0.5 * S, 0.17 * S, 0.12 * S, 0, 7); x.fill(); for (const X of [0.265, 0.735]) { x.beginPath(); x.arc(X * S, 0.3 * S, 0.2 * S, Math.PI, 0); x.fill(); } },
    velux() { glass(0, 0, 1, 1, '#5b7486', '#b3c9d6'); for (const q of [[0, 0, 1, 0.06], [0, 0.94, 1, 0.06], [0, 0, 0.08, 1], [0.92, 0, 0.08, 1]]) rc('#4a4f53', ...q); },
    fan() { rc('#d4d8d9', 0, 0, 1, 1); x.fillStyle = '#33383b'; x.beginPath(); x.arc(0.5 * S, 0.5 * S, 0.38 * S, 0, 7); x.fill(); x.fillStyle = '#7f878b'; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0.5 * S, 0.5 * S); x.arc(0.5 * S, 0.5 * S, 0.34 * S, k * 1.047, k * 1.047 + 0.5); x.fill(); } x.fillStyle = '#c9cfd1'; x.beginPath(); x.arc(0.5 * S, 0.5 * S, 0.08 * S, 0, 7); x.fill(); rc(g(0, 0.2), 0, 0, 1, 0.03); rc(g(0, 0.2), 0, 0, 0.03, 1); },
  };
  let i = 0; const at = {};
  for (const [name, o] of Object.entries(Q.cells)) { const first = i; let mean = 0;
    for (let k = 0; k < (o.n || 1); k++, i++) { S = N / (o.M || 1); x.clearRect(0, 0, N, N); paint[name](o.M || 1, k); const X = (i % Q.cols) * C, Y = Math.floor(i / Q.cols) * C;
      if (o.M) { const d = x.getImageData(0, 0, N, N).data; let s = 0; for (let j = 0; j < d.length; j += 16) s += d[j] + d[j + 1] + d[j + 2]; mean = s / (d.length / 16) / 765; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { A.save(); A.beginPath(); A.rect(X, Y, C, C); A.clip(); A.drawImage(tile, X + PD + dx, Y + PD + dy); A.restore(); } }
      else { A.drawImage(tile, X, Y, C, C); A.drawImage(tile, X + PD, Y + PD); } }
    at[name] = { i: first, n: o.n || 1, M: o.M || 0, k: o.M && !['solar', 'leaf'].includes(name) ? 1 / mean : 1 }; } // k: the colour's gain, so a cell's own grey doesn't darken it
  if (i > Q.cols * Q.rows) throw new Error('zh2Detail: too many cells');
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; return (_zh2Dt = { tex, at });
}
let _zh2Bm = null;
function zh2BldMat() {
  if (_zh2Bm) return _zh2Bm;
  const Q = ZH2DT, m = new THREE.MeshLambertMaterial({ map: zh2Detail().tex, vertexColors: true }), W = Q.cols * Q.cell, H = Q.rows * Q.cell, N = Q.cell - 2 * Q.pad, f = (v) => v.toFixed(6);
  const IN = `vec2(${f(N / W)}, ${f(-N / H)})`, gl2 = GFX.r && GFX.r.capabilities.isWebGL2;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float tile;\nvarying vec2 vTile;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vTile = vec2((mod(tile + 0.5, ${Q.cols}.0) - 0.5) * ${f(Q.cell / W)} + ${f(Q.pad / W)}, 1.0 - floor((tile + 0.5) / ${Q.cols}.0) * ${f(Q.cell / H)} - ${f(Q.pad / H)});`);
    // the canvas's rows run down, a cell's v too: v 0 its top
    sh.fragmentShader = 'varying vec2 vTile;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 cuv = vTile + fract(vUv) * ${IN};
      diffuseColor *= ${gl2 ? `textureGrad(map, cuv, dFdx(vUv) * ${IN}, dFdy(vUv) * ${IN})` : 'texture2D(map, cuv)'};`)
      .replace('#include <lightmap_fragment>', `reflectedLight.indirectDiffuse *= mix(vec3(${Q.fill.map(f).join(', ')}), vec3(${f(Q.fillSun)}), smoothstep(0.0, 1.4, vLightFront.g));`);
  };
  m.customProgramCacheKey = () => 'zh2bld' + (gl2 ? 2 : 1) + Q.fill + Q.fillSun;
  return (_zh2Bm = m);
}
// a mesh being filled: positions, normals, colours, texture places and atlas cells per vertex, triangles
class Zh2Geo {
  constructor(nv, ni) { this.P = new Float32Array(nv * 3); this.N = new Int8Array(nv * 4); this.C = new Uint8Array(nv * 4); this.U = new Float32Array(nv * 2); this.T = new Uint8Array(nv * 4); this.I = new Uint32Array(ni); this.v = 0; this.i = 0; }
  // v: a colour (r, g, b 0..1) times k
  vert(x, y, z, nx, ny, nz, q, k, u, w) { const v = this.v++, a = v * 3, b = v * 4; this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.N[b] = nx * 127; this.N[b + 1] = ny * 127; this.N[b + 2] = nz * 127;
    this.C[b] = Math.min(255, q.r * k * 255); this.C[b + 1] = Math.min(255, q.g * k * 255); this.C[b + 2] = Math.min(255, q.b * k * 255); this.C[b + 3] = 255; this.U[v * 2] = u; this.U[v * 2 + 1] = w; this.T[b] = q.cell; return v; }
  mesh(mat) { const g = new THREE.BufferGeometry(), nv = this.v, cut = (a, n) => a.length > n ? a.slice(0, n) : a, tile = new THREE.InterleavedBuffer(cut(this.T, nv * 4), 4);
    g.setAttribute('position', new THREE.BufferAttribute(cut(this.P, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(this.N, nv * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(cut(this.C, nv * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(cut(this.U, nv * 2), 2)); g.setAttribute('tile', new THREE.InterleavedBufferAttribute(tile, 1, 0)); g.setIndex(new THREE.BufferAttribute(cut(this.I, this.i), 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; }
}
// a palette's entries: colour (r, g, b) with the atlas cell, how many to pick from, one over the metres it covers (0: fitted)
const zh2Pal = (pal) => pal.map((p) => { const [h, cell] = Array.isArray(p) ? p : [p, 'plain'], a = zh2Detail().at[cell], c = col(h); return { r: c.r * a.k, g: c.g * a.k, b: c.b * a.k, cell: a.i, n: a.n, im: a.M ? 1 / a.M : 0 }; });
// a wall's foot stands in the street's shade: darker towards the ground, k over h metres
const ZH2AO = { k: 0.76, h: 13 };
const zh2Shade = (y, g) => { if (!(g > -1e8)) return 1; const t = (y - g) / ZH2AO.h; return t >= 1 ? 1 : ZH2AO.k + (1 - ZH2AO.k) * Math.max(0, t); };
// a kit as the tools write it: points (m), triangles, per point its palette entry, flat normal and place in its cell
function zh2Kit(q) {
  const bytes = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const v = new Int16Array(bytes(q.v).buffer), idx = new Uint16Array(bytes(q.i).buffer), cl = bytes(q.c), n = v.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cv = new Uint8Array(n), fit = new Float32Array(n * 2);
  for (let j = 0; j < n * 3; j++) pos[j] = v[j] / 1000;
  for (let t = 0; t < idx.length / 3; t++) { const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[d] - pos[a], wy = pos[d + 1] - pos[a + 1], wz = pos[d + 2] - pos[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const j of [a, b, d]) { nor[j] += nx; nor[j + 1] += ny; nor[j + 2] += nz; cv[j / 3] = cl[t]; } }
  const F = (q.fit || [0, 0, 1000, 1000]).map(w => w / 1000);
  for (let j = 0; j < n; j++) { const L = Math.hypot(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nor[j * 3 + k] /= L;
    // a pane stands (x, y) or lies on a roof (x, z)
    const lies = Math.abs(nor[j * 3 + 1]) > 0.7; fit[j * 2] = (pos[j * 3] - F[0]) / F[2]; fit[j * 2 + 1] = lies ? (pos[j * 3 + 2] - F[1]) / F[3] : 1 - (pos[j * 3 + 1] - F[1]) / F[3]; }
  return { pos, nor, cv, idx, n, fit };
}
// a kit placed into a mesh: turned by yaw, stretched (sx along, sy up, sz out), sheared up by sh a metre inwards
function zh2Place(G, kt, x, y, z, yaw, sx, sy, sz, sh, ca, cb, pal, g) {
  const cy = Math.cos(yaw), sn = Math.sin(yaw), { pos, nor, cv, idx, n, fit } = kt, v0 = G.v, pick = Math.abs(Math.floor(x * 7.3 + y * 3.7 + z * 5.1)), a2 = Math.sqrt(1 + sh * sh);
  for (let j = 0; j < n; j++) {
    const a = j * 3, lx = pos[a] * sx, lz = pos[a + 2] * sz, ly = pos[a + 1] * sy - lz * sh; let nx = nor[a] / sx, ny = nor[a + 1] / sy, nz = (nor[a + 2] + nor[a + 1] * sh * sz / sy) / sz; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const e = cv[j] === 254 ? ca : cv[j] === 255 ? cb : pal[cv[j]], wy = y + ly; let u, w;
    if (!e.im) { u = 0.004 + 0.992 * fit[j * 2]; w = 0.004 + 0.992 * fit[j * 2 + 1]; } // a pane
    else { const ox = Math.abs(nor[a]), oy = Math.abs(nor[a + 1]); if (oy > 0.7) { u = lx * e.im; w = lz * a2 * e.im; } else if (ox > 0.7) { u = lz * e.im; w = -ly * e.im; } else { u = lx * e.im; w = -ly * e.im; } }
    G.vert(x + lx * cy + lz * sn, wy, z - lx * sn + lz * cy, nx * cy + nz * sn, ny, -nx * sn + nz * cy, e, zh2Shade(wy, g), u, w);
    if (e.n > 1) G.T[(G.v - 1) * 4] += pick % e.n;
  }
  for (let j = 0; j < idx.length; j++) G.I[G.i++] = v0 + idx[j];
}
// a roof plane's edges, each with its profile (see tools/zh2_city.py): quads between two points of the profile run along the
// edge, mitred with the edges either side: at a corner a point d into the plane from its own edge is as far from the next one
// if that has the same profile, else on it, or as far out as that one's overhang reaches
function zh2Edges(G, pts, e, N, prof, own, uvOf) {
  const n = pts.length, D = [];
  for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L; D.push({ L, t: [tx, ty, tz], i: [N.y * tz - N.z * ty, N.z * tx - N.x * tz, N.x * ty - N.y * tx] }); }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // how far along its own edge a corner's point moves for d m into the plane: the edge k's at its corner with edge j
  const slide = (k, j, d) => { const A = D[k], B = D[j], s = dot(B.i, A.t); if (Math.abs(s) < 0.2) return 0; const dB = e[j] === e[k] ? d : e[j] ? Math.min(0, prof[e[j] - 1].ext) : 0; return clamp((dB - d * dot(A.i, B.i)) / s, -1.6, 1.6); };
  for (let k = 0; k < n; k++) { if (!e[k]) continue; const Pf = prof[e[k] - 1], a = pts[k], b = pts[(k + 1) % n], A = D[k], pv = (k + n - 1) % n, nx = (k + 1) % n; let w = 0;
    const at = (q, d, h, s) => [q[0] + A.i[0] * d + A.t[0] * s, q[1] + A.i[1] * d + A.t[1] * s + h, q[2] + A.i[2] * d + A.t[2] * s];
    for (const S of Pf.s) { const sa0 = slide(k, pv, S.d0), sa1 = slide(k, pv, S.d1), sb0 = slide(k, nx, S.d0), sb1 = slide(k, nx, S.d1); if (A.L + Math.min(sb0 - sa0, sb1 - sa1) < 0.02) { w += S.w; continue; }
      const A0 = at(a, S.d0, S.h0, sa0), A1 = at(a, S.d1, S.h1, sa1), B0 = at(b, S.d0, S.h0, sb0), B1 = at(b, S.d1, S.h1, sb1);
      // the strip's normal: its way (from the first point to the second) across the edge's
      const px = A.i[0] * (S.d1 - S.d0), py = A.i[1] * (S.d1 - S.d0) + S.h1 - S.h0, pz = A.i[2] * (S.d1 - S.d0); let mx = py * A.t[2] - pz * A.t[1], my = pz * A.t[0] - px * A.t[2], mz = px * A.t[1] - py * A.t[0]; const l = Math.hypot(mx, my, mz) || 1; mx /= l; my /= l; mz /= l;
      const q = S.c < 0 ? own : S.q, v0 = G.v, put = (p, s, u, ww) => { if (S.c < 0) { const uv = uvOf(p); u = uv[0]; ww = uv[1]; } else { u *= q.im; ww *= q.im; } G.vert(p[0], p[1], p[2], mx, my, mz, q, s, u, ww); };
      put(A0, S.a, sa0, w); put(A1, S.b, sa1, w + S.w); put(B1, S.b, A.L + sb1, w + S.w); put(B0, S.a, A.L + sb0, w); w += S.w;
      G.I[G.i++] = v0; G.I[G.i++] = v0 + 1; G.I[G.i++] = v0 + 3; G.I[G.i++] = v0 + 1; G.I[G.i++] = v0 + 2; G.I[G.i++] = v0 + 3; } }
}
/* ---- The buildings, modelled in Blender (tools/zh2_city.py, ZH2_CITY in c9_zurich2_city.js): Stadt Zürich's LoD2 walls and
   roofs, every one along the map; on them the roofs' edges (overhangs with gutters, ridges, parapets, flashing: a profile per
   edge, run along it here, zh2Edges), 3D facades (windows, surrounds, shutters, balconies, cornices, shop fronts) and what
   stands on the roofs (chimneys, roof windows, plant, terraces), kits placed on them. In the shared building material
   (zh2BldMat): each palette entry a colour and a cell of the detail atlas (ZH2DT). Two meshes per 64 m chunk, one casting
   shadows. A kit's colours 254 and 255 are its placement's own (its row's colour: A + 4096 B). Each footprint edge is a
   collider just inside the wall, as zh2Buildings (which holds the footprints of the start and the ETH ML, ZH2_BLD); the
   footprints go into ZH2.bldFoot, so OpenStreetMap's buildings there are left out (zh2InModel). ---- */
function zh2CityModel(c) {
  if (typeof ZH2_CITY === 'undefined') return;
  const D = ZH2_CITY, BL = ZH2.BLD, pal = zh2Pal(D.pal), foot = ZH2.bldFoot || (ZH2.bldFoot = []), mat0 = zh2BldMat(), V3 = THREE.Vector3;
  const bytes = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return u; };
  const I16 = (s) => new Int16Array(bytes(s).buffer);
  // the profiles: strips (m), their colour, how far out the profile reaches
  const prof = D.prof.map(a => { const s = []; let ext = 0; for (let k = 0; k < a.length; k += 7) { const [d0, h0, d1, h1, ci, sa, sb] = a.slice(k, k + 7); s.push({ d0: d0 / 100, h0: h0 / 100, d1: d1 / 100, h1: h1 / 100, c: ci, q: pal[ci], a: sa / 100, b: sb / 100, w: Math.hypot(d1 - d0, h1 - h0) / 100 }); ext = Math.min(ext, d0 / 100, d1 / 100); } return { s, ext }; });
  // the driveable openings off the route (D.cut: the Lindenhofstrasse passage, the Hauptbahnhof's entrance and hall): per
  // building (its place in foot), each a box along a to b, hw either side. The Hauptbahnhof is zh2HbModel's when it is built
  // in (its cuts are these, read from tools/zh2_city.py): this one's colliders and chunk are left out, its floor stays
  const hb = typeof ZH2_HB !== 'undefined' && ZH2_HB.cut || [], isHb = (ax, az) => hb.some(q => Math.abs(q[0] - ax) < 0.05 && Math.abs(q[1] - az) < 0.05), skip = new Set();
  const cuts = new Map(); for (const [k, ax, az, bx, bz, hw] of D.cut || []) { (cuts.get(k) || cuts.set(k, []).get(k)).push(zh2Opening(ax, az, bx, bz, hw)); if (isHb(ax, az)) skip.add(k); }
  // Set the projecting bay on Zähringerstrasse back behind the footway.
  // Apply the same displacement to the building, its trim and collision hull.
  const setback = (x, z) => x < 32 || x > 44 || z < -216 || z > -185 ? x :
    x + 1.65 * smoothstep(32, 34, x) * (1 - smoothstep(38, 44, x)) *
      smoothstep(-216, -206, z) * (1 - smoothstep(-194, -185, z));
  // the footprints: colliders just inside the walls, from under the ground to just under the top
  const gones = [], GONE = 1.2;
  { const f = I16(D.foot); let p = 0, fk = 0;
    while (p < f.length) {
      const x0 = f[p], z0 = f[p + 1], base = f[p + 2] / 10, top = f[p + 3] / 10, n = f[p + 4]; p += 5; const f2 = [];
      for (let k = 0; k < n; k++) { const z = z0 + f[p + 1] / 10; f2.push([setback(x0 + f[p] / 10, z), z]); p += 2; }
      const xs = f2.map(q => q[0]), zs = f2.map(q => q[1]); foot.push({ f: f2, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
      const k = fk++, cs = cuts.get(k), gone = ZH2RB.gone.some(([gx, gz]) => zhIn(gx, gz, f2));
      if (cs) (ZH2.cutFoot || (ZH2.cutFoot = [])).push(f2); // its floor is paved (zh2City): seen while it fades
      if (gone) { gones.push({ f: f2, x0: Math.min(...xs) - GONE, x1: Math.max(...xs) + GONE, z0: Math.min(...zs) - GONE, z1: Math.max(...zs) + GONE }); continue; } // taken out (ZH2RB.gone): no walls, nothing drawn; its footprint stays in bldFoot
      if (!skip.has(k)) zh2FootBoxes(c, f2, [base - 1, top - BL.clear], cs);
    } }
  // what is drawn within GONE m of a footprint taken out (its walls, roofs, eaves, windows) is left out
  const goneAt = (x, z) => gones.some(g => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && (zhIn(x, z, g.f) || g.f.some((a, i) => zh2SegD(x, z, a, g.f[(i + 1) % g.f.length]) < GONE)));
  ZH2.gone = gones.map(g => g.f);
  const kits = {}; for (const k in D.kits) kits[k] = zh2Kit(D.kits[k]);
  const flat = new Set(D.flat || []), gAt = (x, z) => { const h = ZH2.at(x, z); return h === h ? h : -1e9; }, one = (v) => v < 0 ? -v / 100 : v / 1000; // a stretch: 1/1000, or 1/100 below 0
  let tris = 0, meshes = 0;
  for (const ch of D.ch) {
    if (ch.fade && ch.fade.some(q => isHb(q[0], q[1]))) continue; // the Hauptbahnhof: zh2HbModel's
    if (ch.own && typeof ZH2_TAL !== 'undefined' && ch.own === ZH2_TAL.city) continue; // the Polybahn's valley station: zh2Talstation's (its footprint stays above)
    const [ox, oy, oz] = ch.o, near = Math.abs(ox - 38) < 90 && Math.abs(oz + 200) < 90, sx_ = near ? setback : (x) => x; let list = [];
    // the placements: rows of nine (a run's eleven), each written less the row before
    const rows = (d, w) => { const a = d.slice(); for (let j = w; j < a.length; j++) a[j] += a[j - w]; return a; };
    const add = (k, a, j, x, y, z) => { if (gones.length && goneAt(x, z)) return; list.push([kits[k], x, y, z, a[j + 3] / 1e4, one(a[j + 4]), one(a[j + 5]), one(a[j + 6]), a[j + 7] / 1000, a[j + 8], flat.has(k)]); };
    for (const k in ch.put || {}) { const a = rows(ch.put[k], 9); for (let j = 0; j < a.length; j += 9) add(k, a, j, ox + a[j] / 100, oy + a[j + 1] / 100, oz + a[j + 2] / 100); }
    for (const k in ch.run || {}) { const a = rows(ch.run[k], 11);
      for (let j = 0; j < a.length; j += 11) { const yaw = a[j + 3] / 1e4, st = a[j + 9] / 1000, cy = Math.cos(yaw), sn = Math.sin(yaw);
        for (let m = 0; m < a[j + 10]; m++) add(k, a, j, ox + a[j] / 100 + st * m * cy, oy + a[j + 1] / 100, oz + a[j + 2] / 100 - st * m * sn); } }
    // the shells: polygons (p: each new point less the one before; f: 0 the next new point, else how far back from it),
    // triangulated in their planes; e: a profile per edge
    const sp = ch.p || [], sf = ch.f || [], sc = ch.c || [], se = ch.e || [], sb = ch.b || [], pts = [], F = []; let nv = 0, ni = 0;
    for (let j = 0, x = 0, y = 0, z = 0; j < sp.length; j += 3) { x += sp[j]; y += sp[j + 1]; z += sp[j + 2]; const wz = oz + z / 100; pts.push([sx_(ox + x / 100, wz), oy + y / 100, wz]); }
    for (let p = 0, k = 0, nn = 0, ep = 0, bk = 0, left = sb[0]; p < sf.length; k++) { while (left === 0) { bk += 2; left = sb[bk]; } left--; const n = sf[p++], ring = [];
      for (let j = 0; j < n; j++) { const r = sf[p++]; ring.push(r === 0 ? pts[nn++] : pts[nn - r]); }
      let e = null; if (se[ep] === -1) ep++; else { e = se.slice(ep, ep + n); ep += n; }
      if (gones.length && goneAt(ring.reduce((t, q) => t + q[0], 0) / n, ring.reduce((t, q) => t + q[2], 0) / n)) continue;
      const T = zh2Tris([ring]); if (!T) continue; F.push([ring, T, sc[k], e, sb[bk + 1] / 100]); nv += T.tris.length * 3; ni += T.tris.length * 3; if (e) for (const q of e) if (q) { nv += prof[q - 1].s.length * 4; ni += prof[q - 1].s.length * 6; } }
    // a building a car drives through (ch.fade: its openings, [ax, az, bx, bz, hw, top]; the Amtshaus's passage, on the
    // route's old loop): its own material and group, faded while the car is in an opening or within 4 m of it, lower than its
    // top (zh2FadeAt: by where the car is; the route's road samples no longer run through it)
    let fade = null;
    if (ch.fade) { const os = ch.fade.map(q => zh2Opening(q[0], q[1], q[2], q[3], q[4])), mat = mat0.clone(); mat.onBeforeCompile = mat0.onBeforeCompile; mat.customProgramCacheKey = mat0.customProgramCacheKey;
      mat.transparent = true; fade = { mat, group: new THREE.Group(), under: (x, z) => os.some(o => o.inside(x, z, 4)), y: Math.min(...ch.fade.map(q => q[5])) }; }
    // two meshes: the shells with what stands off them (roof edges, cornices, chimneys, balconies...), which cast shadows; and
    // what lies on the walls and roofs (D.flat: windows, bands, shop fronts), which don't
    for (const cast of [true, false]) {
      const part = list.filter(q => q[10] !== cast); let NV = cast ? nv : 0, NI = cast ? ni : 0; for (const [k] of part) { NV += k.n; NI += k.idx.length; }
      if (!NI) continue;
      const G = new Zh2Geo(NV, NI);
      if (cast) for (const [ring, T, ci, e, yaw] of F) { const N = T.N, q = pal[ci], im = q.im || 0.25; let uv, wall = false;
        if (N.y > 0.96) { const cy = Math.cos(yaw) * im, sn = Math.sin(yaw) * im; uv = (p) => [p[0] * cy - p[2] * sn, p[0] * sn + p[2] * cy]; } // a flat roof: along the building
        else { const l = Math.hypot(N.x, N.z) || 1, tx = N.z / l * im, tz = -N.x / l * im, m = 1 / Math.max(0.05, l) * im; wall = N.y < 0.2; uv = (p) => [p[0] * tx + p[2] * tz, -p[1] * m]; } // along the contour, down the slope
        for (const t of T.tris) { const v0 = G.v; for (const p of t) { const [u, w] = uv(p); G.vert(p[0], p[1], p[2], N.x, N.y, N.z, q, wall ? zh2Shade(p[1], gAt(p[0], p[2])) : 1, u, w); } G.I[G.i++] = v0; G.I[G.i++] = v0 + 1; G.I[G.i++] = v0 + 2; }
        if (e) zh2Edges(G, ring, e, N, prof, q, uv); }
      for (const [k, x, y, z, yaw, sx, sy, sz, sh, cc] of part) zh2Place(G, k, sx_(x, z), y, z, yaw, sx, sy, sz, sh, pal[cc & 4095], pal[cc >> 12], pal, gAt(x, z));
      const m = G.mesh(fade ? fade.mat : mat0); m.castShadow = cast; m.userData.city = true; (fade ? fade.group : c.W.group).add(m); tris += G.i / 3; meshes++;
    }
    if (fade) { c.W.group.add(fade.group); zh2FadeAt(c, [fade.mat], fade.under, fade.y); }
  }
  ZH2.cityTris = tris; ZH2.cityMeshes = meshes;
}
/* ---- Zürich HB, the main station, modelled in Blender (tools/zh2_hb.py, ZH2_HB in c9_zurich2_hb.js): swissBUILDINGS3D's
   shell (Wanner's building with the Haupthalle, the platform hall's roofs), 3D facades, the triumphal arch on the
   Bahnhofplatz. It stands in place of Stadt Zürich's model of it (zh2CityModel leaves that out) and is cut open as that
   one is (the same CUTS of tools/zh2_city.py, in D.cut: a, b, hw, top). The main entrance and hall are off the racing
   line. The model fades while the car is in an opening (by position, lower
   than their top), its footprints' colliders (D.foot: rings in dm) leave the openings open and wall their sides, and the
   footprints join ZH2.bldFoot, so OpenStreetMap's outline of it isn't drawn (zh2City). Only what stands a metre out from
   the walls casts a shadow (zh2DeepKit, as the ETH's). ---- */
function zh2HbModel(c) {
  if (typeof ZH2_HB === 'undefined') return;
  const D = ZH2_HB, foot = ZH2.bldFoot || (ZH2.bldFoot = []), cs = (D.cut || []).map(([ax, az, bx, bz, hw]) => zh2Opening(ax, az, bx, bz, hw));
  let into = null;
  if (cs.length) {
    const mat = MAT.vc.clone(); mat.transparent = true; into = { mat, group: new THREE.Group() };
    c.W.group.add(into.group);
    zh2FadeAt(c, [mat], (x, z) => cs.some(o => o.inside(x, z, 4)), Math.min(...D.cut.map(q => q[5])));
  }
  const r = zh2KitMeshes(c, D, 28, zh2DeepKit, 'hb', into);
  const I16 = (s) => { const t = atob(s), u = new Int16Array(t.length >> 1); for (let k = 0; k < u.length; k++) { const v = t.charCodeAt(2 * k) | (t.charCodeAt(2 * k + 1) << 8); u[k] = v > 32767 ? v - 65536 : v; } return u; };
  const y = [D.o[1] - 1, D.o[1] + 40];
  for (const ring of D.foot) {
    const a = I16(ring), f2 = []; for (let k = 0; k < a.length; k += 2) f2.push([a[k] / 10, a[k + 1] / 10]);
    const xs = f2.map(q => q[0]), zs = f2.map(q => q[1]); foot.push({ f: f2, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    zh2FootBoxes(c, f2, y, cs.length ? cs : null);
  }
  const E = zh2Escher();
  if (E) { for (const [rr, top] of ZH2_ESCHER) c.W.colliders.insert(E[0], E[2], rr, { t: 'c', x: E[0], z: E[2], r: rr, kind: 'wall', y0: E[1] - 1, y1: E[1] + top }); if (c.occAdd) c.occAdd(E[0], E[2], 5.6); }
  ZH2.hbTris = r.tris; ZH2.hbMeshes = r.meshes;
}
function zh2City(c, M) {
  const { W, st, R, gy, half } = c, O = ZH2_OSM, T = flTools(c), Z = zhTools(c, T), L = ZH2C.lift;
  const pl = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 10, a[k + 1] / 10]); return p; };
  const ok = (x, z) => Number.isFinite(ZH2.at(x, z)), rd = (x, z) => st.roadDist(x, z); // ok: on the terrain model (gy has a fallback off it)
  /* ---- the paved ground under the car: a 1 m raster over the terrain model (1 asphalt, 2 paving, 3 gravel) ---- */
  const D = ZH2_DEM, gx0 = D.x0, gz0 = D.z0, GW = Math.ceil(D.nx * D.cs), GH = Math.ceil(D.nz * D.cs), surf = new Uint8Array(GW * GH), green = new Uint8Array(GW * GH); // green: lawns and beds OSM maps
  const stamp = (x, z, code) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); if (i >= 0 && j >= 0 && i < GW && j < GH && (surf[j * GW + i] === 0 || code < surf[j * GW + i])) surf[j * GW + i] = code; };
  const surfAt = (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); return i >= 0 && j >= 0 && i < GW && j < GH ? surf[j * GW + i] : 0; };
  const stampSeg = (a, b, w, code) => { const r = w / 2, x0 = Math.floor(Math.min(a[0], b[0]) - r), x1 = Math.ceil(Math.max(a[0], b[0]) + r), z0 = Math.floor(Math.min(a[1], b[1]) - r), z1 = Math.ceil(Math.max(a[1], b[1]) + r);
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) { const px = x + 0.5, pz = z + 0.5; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz) <= r) stamp(px, pz, code); } };
  /* ---- draped layers: triangles on the terrain, one mesh per material ---- */
  const lay = {}, layer = (k, x, z) => { const key = k + ':' + Math.floor(x / ZH2C.chunk) + ':' + Math.floor(z / ZH2C.chunk); return lay[key] || (lay[key] = { k, pos: [], uv: [], col: [] }); };
  // the measured stretches (zh2Survey): OpenStreetMap's layers are cut out of them exactly while svCut holds
  const SVZ = zh2SvZone(); let svCut = !!SVZ; const RBZ = zh2RbZone(); // the survey's stretches (zh2Survey), the hairpin onto Seilergraben (ZH2RB)
  const WZ = zh2WallZone(); // the retaining wall at Central (zh2Wall): its levels' ground is its own (cut), OpenStreetMap's walls along it built quietly (inside)
  const BZ = zh2BrgZone(); // the Bahnhofbrücke (zh2Bridge): its deck's ground is its own (cut)
  const QZ = zh2QuayZone(); // the quays along the Limmat (zh2Quays): the promenades' ground is their own (cut)
  const TZ = zh2TalZone(); // the square before the Polybahn's valley station (zh2Talstation): its paving is its own (cut)
  // Central's tram stop (zh2Central): OpenStreetMap's platforms, canopies, stops and furniture there give way to it
  const CT = zh2CtrFrame();
  // the ETH Link's hall (zh2Link): OpenStreetMap's layers are cut out of its rectangle (its own floor and the terrace's slab are laid there)
  const HK = zh2LinkFrame(), hallU = (q) => HK.u(q[0], q[1]), hallL = (q) => HK.l(q[0], q[1]); let hallCut = true;
  const inHall = (x, z, m = 0) => { const u = HK.u(x, z), l = HK.l(x, z); return u > HK.u0 - m && u < HK.u1 + m && l > HK.l0 - m && l < HK.l1 + m; };
  // the path up to the Polyterrasse and the Polybahn's upper station (zh2PolyUp): their ground is their own (cut while puCut holds)
  const PZ = zh2PuZone(), PT = zh2PuZone(ZH2PU.tip); let puCut = true;
  // the stretches laid whole by their own builders (zh2OwnZones): everything else but the tram's rails is left out of them (while ownCut holds)
  const OWN = zh2OwnZones(), railCol = [col(ZH2C.rail), col(ZH2V.rail)]; let ownCut = true;
  const tri = (k, a, b, d, cl) => {
    let P1 = [[a, b, d]]; if (ownCut && !(cl && railCol.includes(cl))) for (const { cut, only } of OWN) if (!only || only.includes(k)) P1 = P1.flatMap(q => cut.near(q) ? cut.outside(q) : [q]);
    for (const q of P1) for (let n = 1; n + 1 < q.length; n++) triP(k, q[0], q[n], q[n + 1], cl);
  };
  const triP = (k, a, b, d, cl) => {
    if (k === 'side' && PT.near([a, b, d])) { for (const q of PT.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) triH(k, q[0], q[n], q[n + 1], cl); return; } // the survey's sliver of pavement past the corner's kerb line
    if (puCut && PZ.near([a, b, d])) { for (const q of PZ.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) triH(k, q[0], q[n], q[n + 1], cl); return; }
    triH(k, a, b, d, cl);
  };
  const triH = (k, a, b, d, cl) => {
    const us = [hallU(a), hallU(b), hallU(d)], ls = [hallL(a), hallL(b), hallL(d)];
    if (!hallCut || Math.max(...us) <= HK.u0 || Math.min(...us) >= HK.u1 || Math.max(...ls) <= HK.l0 || Math.min(...ls) >= HK.l1) return triS(k, a, b, d, cl);
    let rest = [a, b, d]; const out = [];
    for (const f of [q => HK.u0 - hallU(q), q => hallU(q) - HK.u1, q => HK.l0 - hallL(q), q => hallL(q) - HK.l1]) { // each side's outside, then on with what is inside it
      out.push(clipH(rest, f)); rest = clipH(rest, q => -f(q)); if (rest.length < 3) break; }
    for (const q of out) for (let n = 1; n + 1 < q.length; n++) triS(k, q[0], q[n], q[n + 1], cl);
  };
  const triS = (k, a, b, d, cl) => {
    if (WZ && WZ.near([a, b, d])) { for (const q of WZ.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) triB(k, q[0], q[n], q[n + 1], cl); return; }
    triB(k, a, b, d, cl);
  };
  const triB = (k, a, b, d, cl) => {
    if (BZ && BZ.near([a, b, d])) { for (const q of BZ.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) triQ(k, q[0], q[n], q[n + 1], cl); return; }
    triQ(k, a, b, d, cl);
  };
  const triQ = (k, a, b, d, cl) => {
    if (QZ && QZ.near([a, b, d])) { for (const q of QZ.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) triT(k, q[0], q[n], q[n + 1], cl); return; }
    triT(k, a, b, d, cl);
  };
  const triT = (k, a, b, d, cl) => {
    if (TZ && k !== 'pave' && TZ.near([a, b, d])) {
      const street = clipH([a, b, d], p => -zh2TalKerb(...p));
      const square = clipH([a, b, d], p => zh2TalKerb(...p));
      const pieces = square.length < 3 ? [street] : [street, ...TZ.outside(square)];
      for (const q of pieces) for (let n = 1; n + 1 < q.length; n++) triS1(k, q[0], q[n], q[n + 1], cl);
      return;
    }
    triS1(k, a, b, d, cl);
  };
  const triS1 = (k, a, b, d, cl) => {
    if (svCut && k !== 'plat' && k !== 'platp' && k !== 'platm' && SVZ.near([a, b, d])) { // tram platforms stay over the survey's ground (it maps none: only their kerbs stood there)
      for (const q of SVZ.outside([a, b, d])) for (let n = 1; n + 1 < q.length; n++) tri0(k, q[0], q[n], q[n + 1], cl); return; }
    tri0(k, a, b, d, cl);
  };
  const tri0 = (k, a, b, d, cl) => {
    // Keep the yellow bars distinct from rails drawn through the same cells.
    const lift = k === 'mark' && cl === col(ZH2C.zebra) ? L.mark + 0.012 : L[k];
    const A = layer(k, a[0], a[1]), lf = lift != null ? lift : L.mark, P3 = [a, b, d].map(q => [q[0], gy(q[0], q[1]) + lf, q[1]]);
    if (!ok(a[0], a[1]) || !ok(b[0], b[1]) || !ok(d[0], d[1])) return;
    if ((P3[1][2] - P3[0][2]) * (P3[2][0] - P3[0][0]) - (P3[1][0] - P3[0][0]) * (P3[2][2] - P3[0][2]) < 0) { const t = P3[1]; P3[1] = P3[2]; P3[2] = t; } // facing up
    for (const q of P3) { A.pos.push(q[0], q[1], q[2]); const us = k === 'asphalt' || k === 'side' || k === 'pave' || k === 'plat' || k === 'walk' || k === 'court' ? 6 : k === 'slab' ? 10 : 7; A.uv.push(q[0] / us, q[2] / us); if (cl) A.col.push(cl.r, cl.g, cl.b); }
  };
  /* a convex polygon in plan laid on the ground, flush with it and its edges exact: split in halves along the terrain
     model's 2 m grid until the ground under each piece is one plane (down to one cell, cut along its diagonal as
     terrainAt splits it); city streets mostly lie on even slopes, so most of it goes down in a few large pieces */
  const CSG = D.cs, clipH = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push(a.map((v, k) => v + (b[k] - v) * t)); } } return out; };
  // is the ground over this stretch of the grid (cell corners X0..X1, Z0..Z1) one plane, to within tol?
  const flatOver = (X0, Z0, X1, Z1, tol) => {
    const h00 = gy(X0, Z0), hx = (gy(X1, Z0) - h00) / (X1 - X0), hz = (gy(X0, Z1) - h00) / (Z1 - Z0);
    for (let x = X0; x <= X1; x += CSG) for (let z = Z0; z <= Z1; z += CSG) { const h = gy(x, z); if (!ok(x, z) || !(Math.abs(h - h00 - (x - X0) * hx - (z - Z0) * hz) <= tol)) return false; }
    return true;
  };
  const drape = (k, poly, cl) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of poly) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
    const X0 = Math.floor(x0 / CSG) * CSG, Z0 = Math.floor(z0 / CSG) * CSG, X1 = Math.max(X0 + CSG, Math.ceil(x1 / CSG) * CSG), Z1 = Math.max(Z0 + CSG, Math.ceil(z1 / CSG) * CSG);
    const fan = (h) => { for (let n = 1; n + 1 < h.length; n++) tri(k, h[0], h[n], h[n + 1], cl); };
    // Leave room for the interpolation error of both neighbouring surfaces.
    const tol = k === 'asphalt' || k === 'red' || k === 'mark' || k === 'side' || k === 'grass' ? 0.004 : 0.001;
    if (X1 - X0 <= CSG && Z1 - Z0 <= CSG) { // one cell: whole if it is flat, else cut along its diagonal
      if (flatOver(X0, Z0, X1, Z1, tol)) return fan(poly);
      for (const sg of [1, -1]) fan(clipH(poly, p => sg * ((p[1] - Z0) - (p[0] - X0)))); return;
    }
    if (flatOver(X0, Z0, X1, Z1, tol)) return fan(poly); // the ground under it is one plane: laid whole
    if (X1 - X0 >= Z1 - Z0) { const xm = X0 + Math.floor((X1 - X0) / CSG / 2) * CSG; const a = clipH(poly, p => xm - p[0]), b = clipH(poly, p => p[0] - xm); if (a.length > 2) drape(k, a, cl); if (b.length > 2) drape(k, b, cl); }
    else { const zm = Z0 + Math.floor((Z1 - Z0) / CSG / 2) * CSG; const a = clipH(poly, p => zm - p[1]), b = clipH(poly, p => p[1] - zm); if (a.length > 2) drape(k, a, cl); if (b.length > 2) drape(k, b, cl); }
  };
  // Even narrow paths and lawns must break at the same folds as the terrain.
  // a strip w wide along a -> b (o: its offset to the side)
  const strip = (k, a, b, w, cl, o = 0) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], Ls = Math.hypot(dx, dz); if (Ls < 0.01) return;
    const nx = -dz / Ls, nz = dx / Ls, v0 = o - w / 2, v1 = o + w / 2;
    drape(k, [[a[0] + nx * v0, a[1] + nz * v0], [b[0] + nx * v0, b[1] + nz * v0], [b[0] + nx * v1, b[1] + nz * v1], [a[0] + nx * v1, a[1] + nz * v1]], cl);
  };
  const disc = (k, x, z, r, cl) => { const n = r > 3 ? 16 : r > 1.2 ? 10 : 6, p = []; for (let q = 0; q < n; q++) p.push([x + Math.cos(q / n * TAU) * r, z + Math.sin(q / n * TAU) * r]); drape(k, p, cl); };
  // a street or path: mitred quads along it (they share their edges), round ends (they fill the junctions) and a round
  // join where it bends too sharply to mitre
  const ribbon = (k, p, w, code) => {
    const n = p.length, off = [];
    for (let i = 0; i < n; i++) { // the offset at each point: the mitre of its two pieces, clamped
      const a = p[Math.max(0, i - 1)], b = p[i], c2 = p[Math.min(n - 1, i + 1)], h0 = Math.atan2(b[0] - a[0], b[1] - a[1]), h1 = Math.atan2(c2[0] - b[0], c2[1] - b[1]);
      const ha = i === 0 ? h1 : i === n - 1 ? h0 : h0 + wrapA(h1 - h0) / 2, t = i === 0 || i === n - 1 ? 0 : Math.abs(wrapA(h1 - h0)) / 2, m = Math.min(1 / Math.cos(Math.min(t, 1.0)), 1.8);
      off.push([Math.cos(ha) * m * w / 2, -Math.sin(ha) * m * w / 2, t > 0.5]); }
    for (let i = 0; i + 1 < n; i++) { const a = p[i], b = p[i + 1], oa = off[i], ob = off[i + 1]; drape(k, [[a[0] - oa[0], a[1] - oa[1]], [b[0] - ob[0], b[1] - ob[1]], [b[0] + ob[0], b[1] + ob[1]], [a[0] + oa[0], a[1] + oa[1]]]); if (code) stampSeg(a, b, w, code); }
    for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || off[i][2]) disc(k, p[i][0], p[i][1], w / 2);
  };
  // Triangulate the outline, then split each triangle on the terrain grid.
  const area = (k, outer, holes, code, cl) => {
    let tris = []; try { tris = THREE.ShapeUtils.triangulateShape(outer.map(q => new THREE.Vector2(q[0], q[1])), holes.map(h => h.map(q => new THREE.Vector2(q[0], q[1])))); } catch (e) { tris = []; }
    const all = outer.concat(...holes);
    for (const [a, b, d] of tris) if (all[a] && all[b] && all[d]) drape(k, [all[a], all[b], all[d]], cl);
    const xs = outer.map(q => q[0]), zs = outer.map(q => q[1]);
    for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) if (zhIn(x + 0.5, z + 0.5, outer) && !holes.some(h => zhIn(x + 0.5, z + 0.5, h))) {
      if (code) stamp(x + 0.5, z + 0.5, code); else { const i = x - Math.floor(gx0), j = z - Math.floor(gz0); if (i >= 0 && j >= 0 && i < GW && j < GH) green[j * GW + i] = 1; } }
  };
  const corridor = (x, z, m = 0.6) => rd(x, z) < (zhIn(x, z, ZH2P.gate.poly) ? ZH2P.gate.half : half) + m || inHall(x, z, 0.5); // on the route's own road (or over the ETH Link's hall)
  // a line of pieces (walls, hedges, fences, kerbs of a platform): each piece at most step m long; skips the route's road
  const pieces = (p, step, fn) => { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(Ls / step));
    for (let q = 0; q < n; q++) { const x0 = a[0] + (b[0] - a[0]) * q / n, z0 = a[1] + (b[1] - a[1]) * q / n, x1 = a[0] + (b[0] - a[0]) * (q + 1) / n, z1 = a[1] + (b[1] - a[1]) * (q + 1) / n, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!ok(x0, z0) || !ok(x1, z1) || corridor(mx, mz, 0.8)) continue; fn(mx, mz, Math.atan2(x1 - x0, z1 - z0), Ls / n, Math.min(gy(x0, z0), gy(x1, z1)), Math.max(gy(x0, z0), gy(x1, z1))); } } };

  /* ---- areas first (streets are drawn over them) ---- */
  let sportsSite = null; const lots = [], woods = [], ways = []; // car parks and the parks planted as woods, dressed last (zh2Lots, zh2Woods); every street and path
  const AREA = { parking: ['asphalt', 1], plaza: ['paving', 2], platform: ['plat', 0], park: ['grass', 0], grass: ['grass', 0], flowers: ['grass', 0], pitch: ['grass', 0], site: ['dirt', 3] };
  for (const [kind0, o, ...h] of O.areas) {
    const [kind, sf] = kind0.split(':');
    const outer = pl(o), holes = h.map(pl);
    if (kind === 'bay') { for (let i = 0; i < outer.length; i++) strip('mark', outer[i], outer[(i + 1) % outer.length], 0.12, col(ZH2C.bay)); continue; }
    const sports = kind === 'site' && zhIn(ZH2SF.probe[0], ZH2SF.probe[1], outer); if (sports) { sportsSite = outer; area('grass', outer, holes, 0); // the sports field (zh2Sports)
      // the building site's hoarding and dressing that used to stand here drew on the stage's random numbers (colour jitter) and claimed
      // its ground: both done again, nothing built, so everything placed after it (the start's crowd among it) stays as it was
      const T0 = Object.assign({}, T, { add: (pr, x, y, z, ry, sx, sy, sz, cl, vary) => { if (vary) R.f(); } }), c0 = Object.assign(Object.create(c), { addBox() {}, addCircle() {} });
      pieces(outer.concat([outer[0]]), 2.5, () => R.f()); zh2Site(c0, T0, outer, holes, { ok, corridor, rd, gy }); continue; }
    const ctr = (kind === 'platform' && CT && CT.covers(outer)) || (kind === 'plaza' && CT && CT.square(outer)); // one of Central's platforms: asphalt under its own (zh2Central); a 'plaza' on its square's road: asphalt too; the raster as it was
    const [k, code] = kind === 'plaza' && [ZH2K.probe, ZH2PU.terrace].some(q => zhIn(q[0], q[1], outer)) ? ['slab', 2] : ctr ? ['asphalt', AREA[kind][1]] : kind === 'platform' && zh2Glc(outer) ? ['platp', 0] : zh2Surf(AREA[kind], sf); area(k, outer, holes, code); // the Polyterrasse: grey slabs, as its deck over the hall (zh2Link)
    if (kind === 'parking') lots.push({ outer, holes });
    if (kind === 'park' && ZH2C.wood.at.some(([x, z]) => zhIn(x, z, outer))) woods.push({ outer, holes });
    if (kind === 'platform' && !ctr) pieces(outer.concat([outer[0]]), 3, (x, z, yaw, len, g0, g1) => T.add(P.box, x, g0 - 0.2, z, yaw, 0.22, g1 - g0 + 0.2 + L.plat, len, ZH2C.kerb));
    if (kind === 'flowers') for (let n = 0; n < 40; n++) { const xs = outer.map(q => q[0]), zs = outer.map(q => q[1]), x = R.range(Math.min(...xs), Math.max(...xs)), z = R.range(Math.min(...zs), Math.max(...zs)); if (zhIn(x, z, outer) && ok(x, z) && !corridor(x, z, 1.5) && c.occFree(x, z, 0.9)) { (n % 3 ? Z.shrub : Z.flowers)(x, z); c.occAdd(x, z, 1.1); } }
    if (kind === 'site') { let pc = 0; pieces(outer.concat([outer[0]]), 2.5, (x, z, yaw, len, g0) => { T.add(P.box, x, g0 - 0.3, z, yaw, 0.08, 2.5, len * 1.01, ZH2C.hoard, 0.04); if (rd(x, z) < 60) c.addBox(x, z, 0.1, len / 2, yaw, 'wall');
      if (rd(x, z) < 40 && pc++ % 3 === 0) for (let k = 0; k < 5; k++) T.add(P.cyl8, x, g0 + k * 0.6, z, 0, 0.06, 0.6, 0.06, k % 2 ? '#f2f0ea' : '#c8302a'); }); // red and white poles along the hoarding
      zh2Site(c, T, outer, holes, { ok, corridor, rd, gy }); }
  }
  /* ---- streets, paths, steps, platforms mapped as lines ---- */
  const KIND = { r: ['asphalt', 1], s: ['asphalt', 1], a: ['asphalt', 1], c: ['asphalt', 1], p: ['paving', 2], f: ['paving', 2], t: ['paving', 2], g: ['gravel', 3], P: ['plat', 0] };
  const order = ['g', 'f', 't', 'p', 'P', 'c', 'a', 's', 'r'], cars = [];
  const carSeg = []; for (const [kind0, w10, a] of O.roads) { if (!/^[rsa](:|$)/.test(kind0)) continue; const p = pl(a); for (let i = 0; i + 1 < p.length; i++) if (zh2InBox([p[i], p[i + 1]], ZH2P.box)) carSeg.push([p[i], p[i + 1], w10 / 20 - 0.2]); } // the car roads past Careum and the Platte: pavements crossing them are crossings
  const roads = O.roads.concat(ZH2_STOP.plats.map(([a, b, w]) => ['P', w * 10, [a[0] * 10, a[1] * 10, b[0] * 10, b[1] * 10]]));
  // the Platte's two platforms (zh2PlatFrame): paved from their edge by the track out, a granite kerb all round flush with the top,
  // a white line along the tracks' side; the ground there drives as paving (stamped) and rises under a car (zh2PlatLift)
  const TR = zh2Tracks(O, pl), platF = [];
  // the stop's zone (the platforms, the tracks between them and the lanes behind them), known before the platforms are laid:
  // no scraps of pavement there and no kerb lines of the streets' own, the platforms have theirs
  const stF = roads.filter(([k0, , a]) => k0.split(':')[0] === 'P' && zh2InBox(pl(a), ZH2P.box)).map(([, , a]) => zh2PlatFrame(pl(a), TR)).filter(Boolean);
  const inStop = (x, z, mk, v1) => stF.some(f => { const { k, v } = f.local(x, z); return k > f.ka - mk && k < f.kb + mk && v > -7 && v < f.e1 + v1; });
  const platte = (p) => { const f = zh2PlatFrame(p, TR); if (!f) return false; const { ks, at, e0, e1 } = f, PF = ZH2P.platform, K = ZH2S.kerb, n = ks.length;
    for (let j = 0; j + 1 < n; j++) drape('plat', [at(ks[j], e0), at(ks[j + 1], e0), at(ks[j + 1], e1), at(ks[j], e1)]);
    { const kq = [ks[0] - 2, ...ks, ks[n - 1] + 2]; for (let j = 0; j + 1 < kq.length; j++) drape('asphalt', [at(kq[j], -1.7), at(kq[j + 1], -1.7), at(kq[j + 1], e1 + 0.3), at(kq[j], e1 + 0.3)]); } // asphalt under it, from the middle between the tracks to past its back and 2 m past its ends: no ground shows by its ends
    const mid = ks.map(k => at(k, (e0 + e1) / 2)); for (let j = 0; j + 1 < n; j++) stampSeg(mid[j], mid[j + 1], e1 - e0, 2);
    const kc = col(K.col), kerbP = (a, b) => { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, Ls = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Ls < 0.02 || !ok(a[0], a[1]) || !ok(b[0], b[1])) return;
      const ga = gy(a[0], a[1]), gb = gy(b[0], b[1]); T.add(P.box, mx, (ga + gb) / 2 - 0.2, mz, Math.atan2(b[0] - a[0], b[1] - a[1]), K.w, 0.2 + L.plat - 0.01, Ls + 0.02, K.col, 0, -Math.atan2(gb - ga, Ls));
      strip('platm', a, b, K.w, kc); }; // its face a box pitched with the ground (one even line, no steps), its top laid with the platform
    for (const v of [e0 + K.w / 2, e1 - K.w / 2]) for (let j = 0; j + 1 < n; j++) kerbP(at(ks[j], v), at(ks[j + 1], v)); // along both edges
    for (const k of [ks[0], ks[n - 1]]) { const d = k === ks[0] ? K.w / 2 : -K.w / 2, m = Math.ceil(e1 - e0); for (let q = 0; q < m; q++) kerbP(at(k + d, e0 + (e1 - e0) * q / m), at(k + d, e0 + (e1 - e0) * (q + 1) / m)); } // and across its ends
    const lc = col(PF.line.col); for (let j = 0; j + 1 < n; j++) strip('platm', at(ks[j], e0 + PF.line.in), at(ks[j + 1], e0 + PF.line.in), PF.line.w, lc);
    const q = mid.slice(); q.zh2Plat = 1; ways.push(['P', q, e1 - e0]); f.poly = ks.map(k => at(k, e0)).concat(ks.slice().reverse().map(k => at(k, e1))); platF.push(f); return true; };
  // OSM's footways along the platforms: the platforms are their walks
  const platWalk = (kind, p) => { if (kind !== 'f' || !zh2InBox(p, ZH2P.box)) return false; const W2 = ZH2P.platform.walk, q = zh2Samples(p); return q.length >= W2.min && q.filter(o => zh2TrackAt(TR, o.x, o.z).d < W2.d).length >= W2.share * q.length; };
  for (const kd of order) for (const [kind0, w10, a] of roads) {
    const [kind, sf] = kind0.split(':'); if (kind !== kd) continue;
    let p = pl(a), w = w10 / 10; const [k, code] = kind === 'P' && zh2Glc(p) ? ['platp', 0] : zh2Surf(KIND[kind], sf === 'c' && 'rsa'.includes(kind) ? 'a' : sf || (kind === 'f' ? 'a' : '')); // a pavement OSM gives no surface for: asphalt, as most in Zürich; a street of concrete (Central's bus lane between the platforms, a concrete plate) in the street's asphalt: its slabs read as a pavement
    // The disused construction access now ends at the uninterrupted fence.
    if (kind === 's' && a[0] === 6695 && a[1] === -2949 && a[2] === 6625 && a[3] === -3020) continue;
    if (kind === 'f' && [ZH2S.zebra, ZH2S.junction.zebra].some(zb => zb.every(q => zh2Near(p, q, 0.6)))) continue; // the zebras on the start's hairpin and at the junction are painted on the asphalt (zh2StartDress, zh2Junction)
    if (kind === 'f' && zh2InBox(p, ZH2S.junction.box)) { const M = ZH2S.junction.mouth, runs = [[p[0]]]; // the pavement across Häldeliweg's mouth is left out, the rest drawn in runs
      for (let i = 0; i + 1 < p.length; i++) { if (zhIn((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2, M)) runs.push([p[i + 1]]); else runs[runs.length - 1].push(p[i + 1]); }
      if (runs.length > 1) { for (const r of runs) if (r.length > 1) { ways.push([kind, r, w]); ribbon('side', r, w, code); } continue; } }
    if (platWalk(kind, p)) continue;
    if (kind === 'f' && zh2InBox(p, ZH2P.box) && (() => { const q = zh2Samples(p); return q.filter(o => zhIn(o.x, o.z, ZH2P.court)).length > 0.6 * q.length; })()) continue; // a footway across Careum's forecourt: the slabs run on (zh2PlatteGround)
    if ((kind === 'f' || kind === 'p') && zh2InBox(p, ZH2P.box)) { const runs = [[p[0]]], over = (x, z) => carSeg.some(([a, b, r]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < r; });
      for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
        for (let q = 0; q < n; q++) { const u0 = q / n, u1 = (q + 1) / n, m = [a[0] + (b[0] - a[0]) * (u0 + u1) / 2, a[1] + (b[1] - a[1]) * (u0 + u1) / 2], e = [a[0] + (b[0] - a[0]) * u1, a[1] + (b[1] - a[1]) * u1];
          if (over(m[0], m[1])) { if (runs[runs.length - 1].length) runs.push([]); } else { const r = runs[runs.length - 1]; if (!r.length) r.push([a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0]); r.push(e); } } }
      for (const r of runs) if (r.length > 1) { const L = r.reduce((s2, q, i) => i ? s2 + Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) : 0, 0), m = r[r.length >> 1];
        if (L < 6 && r !== runs[0] && r !== runs[runs.length - 1] || L < 3 && inStop(m[0], m[1], 3, 5)) continue; // a bit of a crossing between two carriageways: no island of its own (the mapped ones are ZH2P.islands; a blob of pavement stood beside each platform's end)
        ways.push([kind, r, w]); ribbon('side', r, w, code); } continue; } // the pavements past Careum and the Platte: raised (the photos), crossings left to the asphalt
    if (kind === 'P' && zh2InBox(p, ZH2P.box) && platte(p)) continue; // the Platte's platforms: along their clean tracks (platte)
    ways.push([kind, p, w]);
    if (kind === 't' && zh2Near(p, ZH2S.stair.b, 0.6)) continue; // the stairs by the statue are built whole (zh2StartDress)
    if (kind === 't' && p.some(q => RBZ(q[0], q[1]) === 1)) continue; // steps down onto the hairpin's old pavement, under its road now (ZH2RB): the ground there is graded
    const lawnPath = (k === 'paving' || k === 'conc') && p.every(q => zhIn(q[0], q[1], ZH2S.lawn.poly)); // the paths across the lawns by the ASVZ: plain grey (photo 2)
    ribbon(k === 'walk' && (zh2InBox(p, ZH2S.box) || zh2InBox(p, ZH2S.junction.box)) ? 'side' : lawnPath ? 'walk' : k, p, w, code); // the start's and the junction's pavements: raised (the photos)
    if (kind === 'r' || kind === 's') cars.push([p, w]);
    if (kind === 't') for (let i = 0; i + 1 < p.length; i++) { const Ls = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let s = 0.35; s < Ls; s += 0.7) { const u = s / Ls, x = p[i][0] + (p[i + 1][0] - p[i][0]) * u, z = p[i][1] + (p[i + 1][1] - p[i][1]) * u; strip('mark', [x, z], [x + (p[i + 1][0] - p[i][0]) / Ls * 0.06, z + (p[i + 1][1] - p[i][1]) / Ls * 0.06], w * 0.95, col('#a39d90')); } } // the steps' nosings
    if (kind === 'P') for (const s of [-1, 1]) pieces(p, 3, (x, z, yaw, len, g0, g1) => { const ox = Math.cos(yaw) * s * w / 2, oz = -Math.sin(yaw) * s * w / 2; T.add(P.box, x + ox, g0 - 0.2, z + oz, yaw, 0.22, g1 - g0 + 0.2 + L.plat, len, ZH2C.kerb); });
  }
  // the route's own road where OSM maps nothing paved (the start in front of the GLC, asphalt there): a strip along it over
  // every run of the route whose width crosses unpaved ground
  const H = { M, T, Z, O, pl, ways, area, drape, strip, clipH, disc, ribbon, stamp, surfAt, ok, gy,
    // a triangle laid at its own heights (x, y, z each), not draped (the wall's lids: zh2Wall), its layer's height over them
    // (cl: a colour per vertex, for the layers drawn in colours: the marks; zh2Bridge)
    lay3: (k, a, b, d, cl) => { const A = layer(k, a[0], a[2]), lf = L[k] != null ? L[k] : L.mark, P3 = [a, b, d];
      if ((P3[1][2] - P3[0][2]) * (P3[2][0] - P3[0][0]) - (P3[1][0] - P3[0][0]) * (P3[2][2] - P3[0][2]) < 0) { P3[1] = d; P3[2] = b; } // facing up
      const us = k === 'asphalt' || k === 'walk' || k === 'pave' ? 6 : 7; for (const q of P3) { A.pos.push(q[0], q[1] + lf, q[2]); A.uv.push(q[0] / us, q[2] / us); if (cl) A.col.push(cl.r, cl.g, cl.b); } },
    clearAt: (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); if (i >= 0 && j >= 0 && i < GW && j < GH) { surf[j * GW + i] = 0; green[j * GW + i] = 0; } },
    setAt: (x, z, code) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); if (i >= 0 && j >= 0 && i < GW && j < GH) surf[j * GW + i] = code; },
    greenSet: (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); if (i >= 0 && j >= 0 && i < GW && j < GH) green[j * GW + i] = 1; },
    greenAt: (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); return i >= 0 && j >= 0 && i < GW && j < GH && green[j * GW + i] === 1;  },
    cut: (v) => { hallCut = v; }, puCut: (v) => { puCut = v; }, svCut: (v) => { svCut = v && !!SVZ; }, own: (fn) => { const sv = svCut, pu = puCut; ownCut = svCut = puCut = false; fn(); ownCut = true; svCut = sv; puCut = pu; }, plats: platF, svz: SVZ };
  const SF = zh2StreetFill(c, H); // the start's street from kerb to kerb, before the forecourts fill what is left
  const PF = zh2Platte(c, H, SF); // and on past Careum and the Platte to Rämistrasse
  zh2Mouths(c, H, 'ground'); // the two side streets by the sports ground: their corners, pavements, island and beds (before the verges pave what is left)
  zh2PlatteGround(c, H, PF); // Careum's forecourt, the unmapped ground beside the pavements there
  zh2Junction(c, H); // the junction on the right curve: its asphalt to the pavements, before the apron
  // the raster as OpenStreetMap left it: the woods and the car parks plant by it, so their planting outside the stretches stays as it was
  const surf0 = surf.slice(), surfAt0 = (x, z) => { const i = Math.floor(x - gx0), j = Math.floor(z - gz0); return i >= 0 && j >= 0 && i < GW && j < GH ? surf0[j * GW + i] : 0; };
  svCut = false; puCut = false; zh2OwnR(c, 6153, () => zh2Survey(c, H, SVZ, 'ground')); svCut = !!SVZ; puCut = true; // the measured stretches (ZH2_SV): their ground (their trees, bushes and walls come last)
  { const hw = ZH2C.apron;
    const bare = (i) => { if (i * DS <= ZH2C.court.s) return false; /* the forecourt there: concrete (below) */ for (let v = -hw; v <= hw; v += 1) { const [x, z] = st.posAt(i, 1, v); if (ok(x, z) && surfAt(x, z) === 0) return true; } return false; };
    let run = []; for (let i = 0; i < c.N; i++) { if (bare(i)) run.push([c.X[i], c.Z[i]]); else { if (run.length > 1) ribbon('asphalt', run, 2 * hw, 1); run = []; } } if (run.length > 1) ribbon('asphalt', run, 2 * hw, 1);
    // and the route's old loop over the Lindenhof (ZH2.loop), as it was paved while the route ran there (the bridge's span: on its deck, zh2Lindenhof)
    const L = ZH2.loop, B = ZH2LB, lbare = (s) => { if (s >= B.a && s <= B.b) return false; const [x0, z0, dx, dz] = L.at(s); for (let v = -hw; v <= hw; v += 1) { const x = x0 - dz * v, z = z0 + dx * v; if (ok(x, z) && surfAt(x, z) === 0) return true; } return false; };
    run = []; for (let s = L.s0 + DS; s < L.s1 - DS; s += DS) { if (lbare(s)) run.push(L.at(s).slice(0, 2)); else { if (run.length > 1) ribbon('asphalt', run, 2 * hw, 1); run = []; } } if (run.length > 1) ribbon('asphalt', run, 2 * hw, 1); }
  // Follow the construction fence and the running track.
  area('pave', [[647.6,-275.8], [662.5,-302], [675.2,-326.4], [676.8,-329.8],
    [677.8,-334], [678,-341.6], [687,-342], [685,-326], [655,-273]], [], 2);
  drape('pave', [[488,-194], [530,-197], [530,-186], [488,-181]]);
  area('side', [[649,-277.6], [662.6,-301.8], [669,-314], [671,-313],
    [669,-307], [666.7,-302], [660,-289.5], [653.5,-278.5], [650,-274]], [], 2);
  // Carry the walk to the walls opposite the gate and along the side street after the tunnel.
  drape('pave', [[684,-454], [706,-451], [703,-435], [682,-439]]);
  drape('pave', [[234,-262], [277,-273], [278,-269], [235,-257]]);
  // Keep the tram approaches paved up to the ends of the mapped tracks.
  drape('asphalt', [[143,-495], [155,-495], [171,-455], [160,-452]]);
  drape('side', [[139,-490], [146,-491], [158,-462], [153,-462]]);
  drape('asphalt', [[-58,-361], [-41,-359], [-49,-332], [-64,-332]]);
  // Join the approaches at Bahnhofquai and Beatenplatz.
  const finishRoad = [], edgeColour = new THREE.Color(ZH2S.mark.white);
  const start = st.finishIdx - Math.round(156 / DS), end = st.finishIdx + Math.round(38 / DS);
  for (let i = start; i <= end; i++) finishRoad.push([st.X[i], st.Z[i]]);
  // Continuous paving under the parallel tram tracks, side streets and the old ramp islands.
  // Keep it beneath the asphalt and stop at the river wall.
  area('pave', [[-240,-452], [-218,-468], [-211,-497], [-165,-493], [-162,-455],
    [-155,-454], [-144,-406], [-160,-345], [-150,-265], [-235,-269], [-252,-344],
    [-212,-350], [-224,-411], [-247,-419]], [], 2);
  // The track fan and the two old one-way ramp mouths are part of the
  // junction. Carry the road out to the kerbs of each connecting street.
  area('asphalt', [[-241,-449], [-200,-450], [-191,-478], [-185,-477], [-192,-452],
    [-160,-442], [-153,-442], [-151,-421], [-179,-421], [-182,-419],
    [-182,-408], [-191,-402], [-208,-402], [-212,-421], [-241,-425]], [], 1);
  area('asphalt', [[-209,-414], [-183,-414], [-171,-345], [-168,-313], [-166,-290],
    [-183,-291], [-189,-321], [-191,-325], [-197,-328], [-198,-350], [-208,-405]], [], 1);
  ribbon('asphalt', finishRoad, 11, 1);
  // The forecourt slopes across the start gate. Drape both timing lines on the actual surface.
  strip('mark', st.posAt(st.startIdx, -1, st.half), st.posAt(st.startIdx, 1, st.half), 0.45, edgeColour);
  const gate = st.P.at.finishGate, finish = (u, v) => st.posAt(st.finishIdx + u / DS, 1, v);
  H.own(() => { for (let v = -gate; v < gate; v += 0.5) for (let row = 0; row < 2; row++) {
    const u = (row - 0.5) * 0.5;
    strip('mark', finish(u, v), finish(u, v + 0.5), 0.5, (v * 2 + row) % 2 ? edgeColour : col('#22262a'));
  } });
  zh2Coop(c, T);
  zh2OwnR(c, 6179, () => zh2Spectators(c, T));
  zh2PuGround(c, H); // the corner of Leonhardstrasse, the path up to the Polyterrasse, the station's surroundings
  zh2Kunst(c, H); // Künstlergasse's long right-hander: its floor paved out to the walls (before the kerbs, so none along it), the walls faced in concrete
  for (const f of ZH2.cutFoot || []) area('slab', f, [], 2); // the floors of the buildings a car can drive through (the Hauptbahnhof's halls), seen while they fade
  // the GLC's forecourt round the start: OSM maps nothing there (the terrain's lawn showed), the reference photos show asphalt.
  // Every unmapped metre within ZH2C.court.d m of the route's first ZH2C.court.s m that no building stands on, and the metres
  // round it: a layer of its own under the streets, pavements and lawns (so it closes the gaps at their edges), its outer
  // edge cut along that distance
  { const C = ZH2C.court, line = []; for (let i = 0; i < c.N && i * DS <= C.s; i++) line.push([c.X[i], c.Z[i]]);
    const xs = line.map(q => q[0]), zs = line.map(q => q[1]), X0 = Math.floor(Math.min(...xs) - C.d - 1), X1 = Math.ceil(Math.max(...xs) + C.d + 1), Z0 = Math.floor(Math.min(...zs) - C.d - 1), Z1 = Math.ceil(Math.max(...zs) + C.d + 1);
    const polys = (ZH2.bldFoot || []).map(b => b.f).concat(O.bld.map(b => pl(b[3]))).filter(f => f.some(q => q[0] > X0 - 60 && q[0] < X1 + 60 && q[1] > Z0 - 60 && q[1] < Z1 + 60));
    const nearest = (x, z) => { let m = 1e9, b = null; for (const q of line) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < m) { m = d; b = q; } } return [m, b]; };
    const side = (x, z) => { const [, q] = nearest(x, z), k = Math.min(line.indexOf(q), line.length - 2), a = line[k], b = line[k + 1]; if (k * DS < C.back) return true; /* behind the start: the forecourt on both sides */ return Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) === C.side; };
    const GWc = X1 - X0, want = new Uint8Array(GWc * (Z1 - Z0));
    for (let z = Z0; z < Z1; z++) for (let x = X0; x < X1; x++) { const px = x + 0.5, pz = z + 0.5, i = Math.floor(px - gx0), j = Math.floor(pz - gz0);
      if (i < 0 || j < 0 || i >= GW || j >= GH || surf[j * GW + i] || green[j * GW + i] || !ok(px, pz) || nearest(px, pz)[0] > C.d || !side(px, pz) || polys.some(f => zhIn(px, pz, f))) continue;
      want[(z - Z0) * GWc + (x - X0)] = 1; }
    for (let z = Z0; z < Z1; z++) for (let x = X0; x < X1; x++) {
      let on = false; for (let dz = -1; dz <= 1 && !on; dz++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx - X0, v = z + dz - Z0; if (u >= 0 && v >= 0 && u < GWc && v < Z1 - Z0 && want[v * GWc + u]) { on = true; break; } }
      if (!on || !ok(x + 0.5, z + 0.5)) continue;
      const [m, q] = nearest(x + 0.5, z + 0.5), nx = (x + 0.5 - q[0]) / (m || 1), nz = (z + 0.5 - q[1]) / (m || 1);
      const cell = clipH([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]], p => C.d - ((p[0] - q[0]) * nx + (p[1] - q[1]) * nz)); // the edge: a line across at d m
      if (cell.length > 2) drape('court', cell);
      if (want[(z - Z0) * GWc + (x - X0)]) stamp(x + 0.5, z + 0.5, 1); } }
  // kerbs: along a street's edge wherever paving lies just beyond it (not across a junction's mouth or a car park's entrance)
  { const kc = col(ZH2C.kerb);
    for (const [p, w] of cars) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Ls < 0.5) continue; const ux = (b[0] - a[0]) / Ls, uz = (b[1] - a[1]) / Ls;
      for (const s of [-1, 1]) for (let q = 0; q < Ls; q += 1) { const q1 = Math.min(Ls, q + 1), m = (q + q1) / 2, ex = a[0] + ux * m - uz * s * (w / 2 + 0.6), ez = a[1] + uz * m + ux * s * (w / 2 + 0.6), ix = a[0] + ux * m - uz * s * (w / 2 - 0.4), iz = a[1] + uz * m + ux * s * (w / 2 - 0.4);
        if (rd(ex, ez) < 16 || zh2OwnIn(ex, ez)) continue; // continuous street kerbs and edge lines own the route
        if (surfAt(ex, ez) === 2 && surfAt(ix, iz) === 1 && !zhIn(a[0] + ux * m - uz * s * w / 2, a[1] + uz * m + ux * s * w / 2, ZH2U.corner.clear) && !zh2MouthClear(a[0] + ux * m - uz * s * w / 2, a[1] + uz * m + ux * s * w / 2) && !inStop(a[0] + ux * m - uz * s * w / 2, a[1] + uz * m + ux * s * w / 2, 1, 1) && !ZH2L.clear.some(([x0, z0, x1, z1]) => ex > x0 && ex < x1 && ez > z0 && ez < z1)) strip('mark', [a[0] + ux * q, a[1] + uz * q], [a[0] + ux * q1, a[1] + uz * q1], 0.25, kc, s * w / 2); } } }
  // tram tracks: two rails a metre apart (Zürich's trams run on metre gauge)
  // (along the clean tracks, zh2Tracks: each rail one line, offset as a whole, so it never breaks at a node)
  { const rc = col(ZH2C.rail); for (const p of TR) for (const sd of [-1, 1]) { const r = zh2Offset(p, sd * ZH2C.railGauge / 2); for (let i = 0; i + 1 < r.length; i++) strip('mark', r[i], r[i + 1], ZH2C.railW, rc); } }
  // marked crossings: yellow bars across the street, half a metre wide and apart, on the asphalt only
  { const zc = col(ZH2C.zebra); for (const a of O.cross) { const [p0, p1] = pl(a), Ls = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / Ls, uz = (p1[1] - p0[1]) / Ls;
    // The Seilergraben crossing straddles the survey boundary. Its complete
    // set of bars is laid in zh2SvPaint, including the half outside the survey.
    if (a[0] === 2331 && a[1] === -110) continue;
    if (zh2OwnIn((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue; // laid whole by its stretch's builder
    if (SVZ && SVZ.inside((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue; // a crossing in the measured stretches is ZH2L's, whole (cut at the stretch's edge, its last bars stood beyond it)
    for (let s = 0.25; s < Ls; s += 1.0) { const x = p0[0] + ux * s, z = p0[1] + uz * s; if (surfAt(x, z) !== 1) continue; strip('mark', [x - uz * 1.6, z + ux * 1.6], [x + uz * 1.6, z - ux * 1.6], 0.5, zc); } } }
  zh2RouteLines(c, H); // the route's lining after the ETH Link: edge lines, a dashed middle
  H.own(() => { zh2LineGaps(c, H); zh2CentralLines(c, H); zh2CoopCross(c, H, 'ground'); }); // Central's kerbs and lines; the crossing by the Coop, the Bahnhofquai, the turn to the finish
  H.own(() => zh2Zaehringer(c, H, 'ground')); // Zähringerstrasse and the plaza by the Polybahn's truss: its ground, kerbs and paint
  // the paved ground drives as tarmac, gravel as gravel; no progress of its own (main), so the route still counts
  st.sideRoadAt = (x, z) => { const s = surfAt(x, z); return s ? { surf: s === 3 ? 1 : 0, gap: false, main: null, street: true } : null; };

  /* ---- buildings: their footprints at their heights, c8_city's facades; a wall collider along every outer edge ---- */
  const parapet = (a, b, nx, nz) => { const Lp = Math.hypot(b[0] - a[0], b[2] - a[2]), x = (a[0] + b[0]) / 2 - nx * 0.15, z = (a[2] + b[2]) / 2 - nz * 0.15; T.add(P.box, x, (a[1] + b[1]) / 2 - 0.1, z, Math.atan2(b[0] - a[0], b[2] - a[2]), 0.35, 0.65, Lp + 0.3, '#d6d2c8'); };
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
  const style = (kind, flatRoof, h, name, r) => {
    const lk = ZH2_LOOKS.find(([re]) => re.test(name)); // a building the reference photos show
    if (lk) { const L = lk[1]; return { wall: L.wall, plinth: L.gf, gf: L.gf, tint: L.tint, roof: flatRoof ? L.roof : L.pitch || 'tile', roofTint: flatRoof ? L.roofTint || '#a9a69e' : L.pitchTint || '#9a5a44', shops: 0 }; }
    if (/Hauptgebäude/.test(name)) return { wall: 'sand', plinth: 'plinth', gf: 'plinth', tint: '#e8dcc6', roof: 'tile', roofTint: '#8a5a48', shops: 0 };
    if (/GLC/.test(name)) return { wall: 'glass', plinth: 'lobby', gf: 'lobby', tint: '#e6e8e8', roof: 'flat', roofTint: '#a9a69e', shops: 0 };
    if (kind === 'shed') { const wl = r() < 0.6 ? 'blank' : 'plank'; return { wall: wl, plinth: wl, gf: wl, tint: pick(r, CITY.plaster), roof: flatRoof ? 'flat' : 'tile', roofTint: pick(r, flatRoof ? CITY.flat : CITY.tile), shops: 0 }; }
    if (kind === 'home') { const wl = pick(r, ['old_a', 'old_a', 'old_b', 'old_b', 'sand', 'post']); return { wall: wl, plinth: 'plinth', gf: 'auto', tint: pick(r, wl === 'sand' ? CITY.sandstone : CITY.plaster), roof: flatRoof ? (r() < 0.2 ? 'green' : 'flat') : 'tile', roofTint: pick(r, flatRoof ? CITY.flat : CITY.tile), shops: 0.3 }; }
    if (!flatRoof) return { wall: pick(r, ['sand', 'old_b']), plinth: 'plinth', gf: 'plinth', tint: pick(r, CITY.sandstone), roof: r() < 0.25 ? 'copper' : 'tile', roofTint: pick(r, CITY.tile), shops: 0 };
    const wl = h > 14 && r() < 0.3 ? 'glass' : pick(r, ['post', 'ribbon', 'post', 'ribbon', 'old_b']), green = r() < 0.15;
    return { wall: wl, plinth: wl === 'glass' || wl === 'ribbon' ? 'lobby' : 'plinth', gf: 'auto', tint: pick(r, wl === 'old_b' ? CITY.plaster : CITY.modern), roof: green ? 'green' : 'flat', roofTint: green ? '#ffffff' : pick(r, CITY.flat), shops: kind === 'yes' ? 0.3 : 0.08 };
  };
  O.bld.forEach((b, n) => {
    const h = b[0] / 10, kind = b[1], roofShape = b[2], name = b[b.length - 1], outer = pl(b[3]), holes = b.slice(4, -1).map(pl);
    if (outer.some(q => !ok(q[0], q[1]))) return;
    if (zh2InModel(outer)) return; // the 3D model has it (zh2Buildings)
    const g = outer.map(q => gy(q[0], q[1]));
    const r = mulberry32(n * 7919 + 13), gMin = Math.min(...g), gMax = Math.max(...g), ob = zhOBB(outer), fill = Math.abs(zhArea(outer)) / ob.A;
    const pitched = /hipped|gabled|pyramidal|half-hip|mansard|gambrel|skillion/.test(roofShape) && fill > 0.78 && !holes.length;
    if (!(ZH2E.name.test(name) && (zh2EthModel(c) || zh2Eth(c, M, T, outer)))) { // the ETH main building: the Blender model (zh2EthModel), else the 3D model's, dressed (zh2Eth)
      const st2 = style(kind, !pitched, h, name, r), y1 = Math.max(gMin + h, gMax + 3);
      let faces;
      if (pitched) { const rise = Math.min(7, Math.min(ob.len, ob.wid) * 0.36), eave = Math.max(y1 - rise, gMax + 2.6); faces = ob.len >= ob.wid ? cityHipRoof(ob.x, ob.z, ob.yaw, ob.len, ob.wid, eave, rise) : cityHipRoof(ob.x, ob.z, ob.yaw + Math.PI / 2, ob.wid, ob.len, eave, rise); }
      else { const ccw = (q) => zhArea(q) > 0 ? q : q.slice().reverse(), cw = (q) => zhArea(q) > 0 ? q.slice().reverse() : q; faces = [[ccw(outer).map(q => [q[0], y1, q[1]]), ...holes.map(hq => cw(hq).map(q => [q[0], y1, q[1]]))]]; }
      if (!zhIn(154, -423, outer)) cityBuilding(M, faces, Object.assign({ base: gMin, rd, R: { f: r }, c: null, parapet }, st2)); // the Polybahn's upper station: zh2PuHouse
    }
    for (let i = 0; i < outer.length; i++) { const a = outer[i], e = outer[(i + 1) % outer.length], dx = e[0] - a[0], dz = e[1] - a[1], Le = Math.hypot(dx, dz); if (Le < 0.3) continue;
      const s = zhArea(outer) > 0 ? 1 : -1, nx = dz / Le * s, nz = -dx / Le * s; c.addBox((a[0] + e[0]) / 2 + nx * 0.3, (a[1] + e[1]) / 2 + nz * 0.3, 0.35, Le / 2, Math.atan2(dx, dz), 'house'); }
    for (let x = ob.x - ob.len; x <= ob.x + ob.len; x += 3) for (let z = ob.z - ob.len; z <= ob.z + ob.len; z += 3) if (zhIn(x, z, outer)) c.occAdd(x, z, 2.2);
  });
  // canopies (building=roof): a thin roof on four posts
  for (const [h10, a] of O.roofs) { const p = pl(a); if (p.some(q => !ok(q[0], q[1])) || CT && CT.roofed(p)) continue; const g = p.map(q => gy(q[0], q[1])); const ob = zhOBB(p), y = Math.min(...g) + h10 / 10;
    T.add(P.box, ob.x, y, ob.z, ob.yaw, ob.wid, 0.22, ob.len, '#d4d6d6'); T.add(P.box, ob.x, y + 0.22, ob.z, ob.yaw, ob.wid * 0.98, 0.04, ob.len * 0.98, '#9ea6aa');
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const [x, z] = T.at(ob.x, ob.z, ob.yaw, u * (ob.len / 2 - 0.4), v * (ob.wid / 2 - 0.4)); if (!ok(x, z) || corridor(x, z, 0.4)) continue; T.add(P.cyl8, x, gy(x, z) - 0.1, z, 0, 0.09, y - gy(x, z) + 0.1, 0.09, '#6a6e70'); c.addCircle(x, z, 0.12, 'pole'); } }

  /* ---- walls, hedges, fences ---- */
  // in a measured stretch: built quietly (zh2Survey has the survey's); on the hairpin onto Seilergraben's road and walls too (ZH2RB)
  const rbQ = (x, z, f) => RBZ(x, z) || PZ.inside(x, z) ? c.quiet(f) : f(), svQ = (x, z, f) => SVZ && SVZ.inside(x, z) || RBZ(x, z) === 1 || PZ.inside(x, z) ? c.quiet(f) : f(); // trees on a wall's deck stand
  const wQ = (x, z, f) => SVZ && SVZ.inside(x, z) || RBZ(x, z) || PZ.inside(x, z) || WZ && WZ.inside(x, z) ? c.quiet(f) : f(); // walls and hedges: on a wall's deck too, and along the wall at Central
  for (const [kind, h10, a] of O.walls) {
    const p = pl(a), hh = h10 / 10;
    if (p.every(q => ZH2.FORE.sd(q[0], q[1]).d < 0.5)) continue; // the wall behind the start: zh2Garden builds it
    if (kind === 'hedge') pieces(p, 2, (x, z, yaw, len, g0) => wQ(x, z, () => { T.add(P.box, x, g0 - 0.1, z, yaw, 0.9, (hh || 1.4) + 0.1, len * 1.05, ZH2C.hedge, 0.12); c.addBox(x, z, 0.45, len / 2, yaw, 'wall'); c.occAdd(x, z, 1); }));
    else if (kind === 'fence' || kind === 'guard_rail') pieces(p, 2.5, (x, z, yaw, len, g0) => rbQ(x, z, () => { const fh = hh || (kind === 'fence' ? 1.3 : 0.8); T.add(P.box, x, g0, z, yaw, 0.04, fh, len, ZH2C.fence); const [px, pz] = T.at(x, z, yaw, -len / 2, 0); T.add(P.cyl5, px, g0 - 0.1, pz, 0, 0.05, fh + 0.15, 0.05, ZH2C.fence); c.addBox(x, z, 0.06, len / 2, yaw, 'wall'); }));
    else pieces(p, 3, (x, z, yaw, len, g0, g1) => wQ(x, z, () => { const top = kind === 'retaining_wall' ? g1 + (hh || 0.7) : g0 + (hh || 1.1); T.add(P.box, x, g0 - 0.4, z, yaw, 0.35, top - g0 + 0.4, len * 1.02, kind === 'retaining_wall' ? ZH2C.retain : ZH2C.wall, 0.04); c.addBox(x, z, 0.2, len / 2, yaw, 'wall'); c.occAdd(x, z, 0.8); }));
  }
  /* ---- trees: every one OSM knows, sized by its height ---- */
  for (let k = 0; k < O.trees.length; k += 3) { const x = O.trees[k] / 10, z = O.trees[k + 1] / 10, h = O.trees[k + 2] / 10 || ZH2C.tree.h; if (!ok(x, z) || corridor(x, z, 1.2)) continue; svQ(x, z, () => c.addTree(x, z, clamp(h / ZH2C.tree.k, ZH2C.tree.min, ZH2C.tree.max), 'tree')); }
  /* ---- street furniture ---- */
  // the tram platforms, for the stops: OSM's areas and its lines, each line the strip it is drawn as (w wide); the Platte's
  // have their own long shelters (zh2PlatteDress)
  const platDist = (x, z, q) => { if (zhIn(x, z, q)) return 0; let m = 1e9; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return m; };
  const plats = O.areas.filter(([k]) => k.split(':')[0] === 'platform').map(([, o]) => ({ q: pl(o) }));
  for (const [kind, p, w] of ways) if (kind === 'P') { const L = [], R = []; for (let i = 0; i < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / Ls * w / 2, nz = (b[0] - a[0]) / Ls * w / 2;
    L.push([p[i][0] + nx, p[i][1] + nz]); R.unshift([p[i][0] - nx, p[i][1] - nz]); } plats.push({ q: L.concat(R) }); }
  for (const pf of plats) { pf.ob = zhOBB(pf.q); pf.glc = zh2Glc(pf.q); pf.ctr = !!CT && CT.covers(pf.q); }
  const onPlat = (x, z) => plats.some(pf => !pf.glc && platDist(x, z, pf.q) < 1.6) || !!CT && CT.on(x, z, 1); // the loose furniture OSM puts on a platform or just beside it (OSM draws many narrower than they are): its stop has its own (zh2Stop)
  const stopY = (sp, pf) => gy(sp.x, sp.z) + (pf ? ZH2C.lift.plat : 0), stopO = (pf) => ({ ticket: !!pf && !pf.glc }); // a stop on a platform stands on it
  const trams = O.tram.map(pl), track = (x, z) => { let m = 1e9, at = null; for (const q of trams) for (let i = 0; i + 1 < q.length; i++) { const a = q[i], b = q[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz); if (d < m) { m = d; at = [px, pz, Math.atan2(dx, dz)]; } } return at && { x: at[0], z: at[1], yaw: at[2], d: m }; };
  const fits = (sp) => { const [u0, u1, v1] = ZH2_STOP.foot; for (const u of [u0, u1]) for (const v of [-v1, v1]) { const [px, pz] = T.at(sp.x, sp.z, sp.yaw, u, v); if (!ok(px, pz) || corridor(px, pz, ZH2_STOP.clear)) return false; }
    const [a, b] = [-v1, v1].map(v => T.at(sp.x, sp.z, sp.yaw, u1, v)).map(([px, pz]) => track(px, pz)); return !a || !b || a.d > ZH2_STOP.track.reach || Math.abs(a.d - b.d) < ZH2_STOP.track.par; }; // and along its tracks, not across them (one at Central stood on the rails)
  const stopOn = (pf, x, z, to) => { for (let k = 0; k <= 2 * ZH2_STOP.slide; k++) { const sp = zh2StopOn(pf.ob, x, z, to, (k % 2 ? 1 : -1) * Math.ceil(k / 2)); if (fits(sp)) return sp; } return null; }; // where it fits, nearest first
  const stopBy = (x, z) => { const t = track(x, z); if (!t || t.d > ZH2_STOP.track.reach) return null; const k = Math.max(t.d, ZH2_STOP.track.off) / (t.d || 1), sp = { x: t.x + (x - t.x) * k, z: t.z + (z - t.z) * k, yaw: Math.atan2(t.x - x, t.z - z) }; return fits(sp) ? sp : null; }; // a shelter on no platform OSM maps: by its tracks, opening towards them
  const platAt = (x, z) => { let best = null, bd = ZH2_STOP.near; for (const pf of plats) { const d = platDist(x, z, pf.q); if (d < bd) { bd = d; best = pf; } } return best; };
  const faceRoad = (x, z) => { const p = st.project(x, z); return p ? T.face(p.i, p.lat > 0 ? 1 : -1) : 0; };
  for (const [kind, x10, z10, dir, h10] of O.pts) {
    const x = x10 / 10, z = z10 / 10; if (!ok(x, z) || corridor(x, z, 0.8)) continue;
    const put = () => {
    if (kind === 'art' && Math.hypot(x - ZH2S.statue[0], z - ZH2S.statue[1]) < 1) return; // Thalmann's sculpture by the GLC: zh2StartDress
    const y = gy(x, z), yaw = dir >= 0 ? (180 - dir) * Math.PI / 180 : faceRoad(x, z);
    if ((kind === 'bench' || kind === 'bin' || kind === 'ticket' || kind === 'post' || kind === 'cabinet') && onPlat(x, z)) { // built quietly, so the random numbers and the ground claimed after it stay as they were
      c.quiet(() => { if (kind === 'bench') Z.bench(x, z, yaw); else if (kind === 'bin') Z.bin(x, z); }); return; }
    if (kind === 'lamp') T.lamp(x, z, 6.5);
    else if (kind === 'bench') Z.bench(x, z, yaw);
    else if (kind === 'bin') Z.bin(x, z);
    else if (kind === 'bikes') Z.rack(x, z, yaw);
    else if (kind === 'fountain') { Z.fountain(x, z, yaw); c.addBox(x, z, 0.5, 1.1, yaw, 'wall'); }
    else if (kind === 'bollard') { T.add(P.cyl8, x, y, z, 0, 0.1, 0.9, 0.1, '#3a3c3f'); c.addCircle(x, z, 0.12, 'pole'); }
    else if (kind === 'post') { T.add(P.box, x, y, z, yaw, 0.45, 1.1, 0.35, ZH2C.post); T.add(P.box, x, y + 1.1, z, yaw, 0.47, 0.06, 0.37, '#3a3c3f'); }
    else if (kind === 'ticket') { T.add(P.box, x, y, z, yaw, 0.6, 1.7, 0.45, ZH2C.ticket); T.add(P.box, x, y + 1.0, z, yaw, 0.5, 0.35, 0.47, '#d8dde2'); c.addBox(x, z, 0.3, 0.25, yaw, 'wall'); }
    else if (kind === 'art') { // a sculpture (the one by the GLC is Fredi Thalmann's, 10.5 m of white concrete): blocks leaning out from a plinth, as tall as OSM says
      const h = (h10 || 40) / 10, r = mulberry32(x10 * 13 + z10), w = clamp(h * 0.12, 0.4, 1.4); T.add(P.box, x, y - 0.2, z, yaw, w * 3, 0.6, w * 3, '#bdb8ac');
      let px = x, pz = z, py = y + 0.4; for (let k = 0; k < 4; k++) { const sh = h / 4 * (1.1 - k * 0.1), a = r() * TAU, lean = (r() - 0.5) * 0.7;
        T.add(P.box, px, py, pz, a, w * (1.4 - k * 0.25), sh, w * (0.7 + r() * 0.8), ZH2C.art, 0.03, lean, (r() - 0.5) * 0.5); px += Math.sin(a) * Math.sin(lean) * sh * 0.5; pz += Math.cos(a) * Math.sin(lean) * sh * 0.5; py += sh * 0.92; }
      T.add(P.box, px, py - 0.4, pz, r() * TAU, w * 3.2, 0.35, w * 0.5, ZH2C.art, 0.03, 0.3, 0); c.addCircle(x, z, w * 1.6, 'wall'); c.occAdd(x, z, w * 2); }
    else if (kind === 'cabinet') { T.add(P.box, x, y, z, yaw, 0.9, 1.3, 0.4, '#9a9e9c'); c.addBox(x, z, 0.45, 0.2, yaw, 'wall'); }
    else if (kind === 'shelter' && ZH2P.shelters.some(([a, b]) => Math.hypot(x - (a[0] + b[0]) / 2, z - (a[1] + b[1]) / 2) < 4)) return; // the Platte's long shelters: zh2PlatteDress
    else if (kind === 'shelter') { const pf = platAt(x, z), t = track(x, z), sp = pf ? stopOn(pf, x, z, t && t.d < ZH2_STOP.seen ? [t.x, t.z] : null) : stopBy(x, z); if (sp) zh2Stop(T, c, sp.x, stopY(sp, pf), sp.z, sp.yaw, stopO(pf)); } // a tram stop lined up with its platform (zh2Stop)
    }; rbQ(x, z, put);
  }
  // every platform with no shelter in OSM gets a stop too: in its middle, opening towards its tracks
  { const shel = O.pts.filter(([k]) => k === 'shelter').map(([, x10, z10]) => [x10 / 10, z10 / 10]), roofs = O.roofs.map(([, r]) => pl(r)); // roofs: canopies (Central's platforms have theirs)
    for (const pf of plats) {
      if (zh2InBox(pf.q, ZH2P.box) || shel.some(([x, z]) => platDist(x, z, pf.q) < ZH2_STOP.seen) || roofs.some(r => r.some(([x, z]) => platDist(x, z, pf.q) < ZH2_STOP.roof))) continue;
      const t = track(pf.ob.x, pf.ob.z); if (!t) continue; const sp = stopOn(pf, pf.ob.x, pf.ob.z, [t.x, t.z]);
      if (sp && c.occFree(sp.x, sp.z, 2.5)) (pf.ctr ? c.quiet : (f) => f())(() => zh2Stop(T, c, sp.x, stopY(sp, pf), sp.z, sp.yaw, stopO(pf))); } // Central's platforms: built quietly (zh2Central has their furniture)
    for (const [x, z] of ZH2_STOP.extra) { const pf = platAt(x, z), t = track(x, z), sp = pf && t ? stopOn(pf, x, z, [t.x, t.z]) : stopBy(x, z); if (sp && c.occFree(sp.x, sp.z, 2.5)) zh2Stop(T, c, sp.x, stopY(sp, pf && t ? pf : null), sp.z, sp.yaw, stopO(pf && t ? pf : null)); } }
  zh2StartDress(c, H, SF); // the start: kerbs, the road's markings, the statue's island and stairs, the terrace's planters
  zh2Garden(c, H); // behind the start: the wall, the garden over it, the path's railing, the planting
  zh2Lawn(c, H); zh2JunctionDress(c, H); // by the ASVZ: lawns, the bush, the strip by the car park; the junction's kerbs, markings, wedge and trees
  zh2OwnR(c, 6151, () => { zh2PlatteGreen(c, H); zh2PlatteDress(c, H, PF); });
  zh2Mouths(c, H, 'dress'); // and their kerbs and planting (on their own random numbers, ZH2M.seed)
  zh2OwnR(c, 6157, () => zh2PlatteWorks(c, H, PF)); // the carriageway on the route's right past the platforms: closed, the site's machines in it // past Careum and the Platte: kerbs, markings, the red bike lane, the Zone 30 gate, the island, the shelters
  zh2OwnR(c, 6153, () => zh2CareumDress(c, H));
  zh2OwnR(c, 6158, () => zh2StartFlexity(c, H)); // the Flexity coming down the start's hairpin on its outer track as you take it
  zh2OwnR(c, 6161, () => zh2TramUzh(c, H)); // a Tram 2000 up Rämistrasse through the UZH junction, setting off as you come
  zh2OwnR(c, 6165, () => zh2TramsTannen(c, H)); // two trams at the Tannenstrasse corner: line 9 (a Flexity) pulling into the stop straight on, line 10 turning out of it and stopping dead as you drift past
  zh2OwnR(c, 6170, () => zh2TramTannenUp(c, H)); // the Flexity (line 6 to the Zoo) coming up Tannenstrasse towards you, on your left, as you come out of the corner by the ML
  zh2OwnR(c, 6156, () => zh2Polybahn(c, H)); // the Polybahn: its truss over Seilergraben, the track up the hill, the portals, the cars
  zh2OwnR(c, 6155, () => zh2Link(c, H)); // the ETH Link under the Polyterrasse: the bus station, its slab, the cut before it // Careum's forecourt: its bed, trees, benches, bicycles; the corner lawn's trees, the side street's
  if (sportsSite) zh2OwnR(c, 6152, () => zh2Sports(c, H, sportsSite, SVZ)); // the sports field by the junction (photos 22-23)
  /* ---- last, once everything else has claimed its ground: the car parks' cars and the parks planted as woods ---- */
  // (in a measured stretch a car park's cars and planting are built quietly, as OpenStreetMap's trees)
  const cQ = Object.assign(Object.create(c), { addTree: (x, z, ...a) => svQ(x, z, () => c.addTree(x, z, ...a)), addBox: (x, z, ...a) => svQ(x, z, () => c.addBox(x, z, ...a)), addCircle: (x, z, ...a) => svQ(x, z, () => c.addCircle(x, z, ...a)) });
  const TQ = Object.assign({}, T, { add: (pr, x, y, z, ...a) => svQ(x, z, () => T.add(pr, x, y, z, ...a)) });
  const lotGreen = zh2Lots(cQ, TQ, lots, ways, { ok, corridor, strip, disc, gy, surfAt: surfAt0 });
  zh2Woods(Object.assign(Object.create(c), { addTree: (x, z, s, k) => svQ(x, z, () => c.addTree(x, z, s, k)) }), woods, { ok, rd, surfAt: surfAt0 }); // the measured stretches have the inventory's trees
  lotGreen(); // the USZ car park's islands and the belt round it (ZH2C.lotGreen)
  { const g0 = H.gy; H.gy = (x, z) => { const d = zh2PuBank(x, z); return d !== null && d > 0.15 && d < ZH2PU.bank.back ? ZH2PU.bank.top : g0(x, z); }; // what stands behind the wall along Tannenstrasse stands on the bank there
    zh2OwnR(c, 6154, () => zh2Survey(c, H, SVZ, 'objects')); H.gy = g0; } // the measured stretches' walls, bushes and trees: last, so the ground they claim moves nothing outside
  zh2OwnR(c, ZH2X.seed, () => zh2Exit(c, H)); // out of the Polyterrasse's cut: kerbs, raised pavements, beds and street trees (before the lawns' trees, which keep off them)
  zh2OwnR(c, ZH2C.polyGreen.seed, () => zh2PolyGreen(c, H, corridor)); // after the Polyterrasse: trees, bushes and shrubs on its lawns (after everything else, so nothing moves)
  zh2OwnR(c, ZH2RB.green.seed, () => zh2RbGreen(c, H, corridor, RBZ)); // round the hairpin onto Seilergraben: the beds, the walls' tops, the lawns, the house's garden, the parked cars
  zh2OwnR(c, ZH2PU.seed, () => zh2PolyUp(c, H)); // the path up to the Polyterrasse: the cut's walls and hedges, the Polybahn's upper station and its steps, bicycles, beds, people
  zh2OwnR(c, ZH2SG.seed, () => zh2SgWall(c, H)); // Seilergraben's east side: the wall up to Hirschengraben, the pavement at its foot, the steps
  zh2OwnR(c, ZH2SIG.seed, () => zh2Signals(c, H)); // Seilergraben's traffic lights: the Rechberg, the steps, the Mühlegasse junction
  zh2OwnR(c, ZH2SGD.seed, () => zh2SgDress(c, H)); // and its parked cars, people waiting and walking, bins
  svCut = false; // Central's kerb and station forecourt cross the survey limits.
  const ctrLift = CT && zh2Central(c, H, CT, L.asphalt); // Central's stop: last, once everything else has read the raster (it draws no random numbers)
  svCut = !!SVZ;
  if (CT && typeof ZH2_FLEXITY !== 'undefined') zh2CentralTrams(c, H, TR);
  if (WZ) zh2Wall(c, H); // the retaining wall on Central's east side: its lids, faces, stair and plants (on its own random numbers)
  if (BZ) zh2Bridge(c, H); // the Bahnhofbrücke: its deck's road, pavements and markings, slab, piers, parapets, railings, lamps; people on it (on random numbers of its own)
  if (QZ) zh2Quays(c, H); // the quays along the Limmat by the bridge: the walls, copings, railings, the promenades, lamps, benches; people on them (on random numbers of their own)
  if (TZ) zh2Talstation(c, H); // the Polybahn's valley station at Central and the square before it (on random numbers of their own)
  zh2OwnR(c, ZH2ZS.seed, () => zh2Zaehringer(c, H, 'dress')); // Zähringerstrasse's trees, bicycles, cafes, lamps on wires, people; the plaza's furniture
  zh2OwnR(c, ZH2CX.seed, () => zh2CoopCross(c, H, 'dress')); // the Coop's crossing: taxis, parked cars, bicycles, terraces, people
  zh2OwnR(c, ZH2CN.seed, () => zh2CtrNorth(c, H)); // Central's north side: Neumühlequai's parked cars, the hotel's café terrace, people, bins (last, so nothing moves)
  // the layers' meshes (one per layer and chunk), each with its own polygon offset (last: the car parks' bays are marks too)
  { const mats = {}, mat = (k) => mats[k] || (mats[k] = (() => { const m = k === 'asphalt' || k === 'ctr' ? zh2AsphaltMat() : k === 'walk' || k === 'qwalk' ? zh2AsphaltMat(ZH2C.walk) : k === 'conc' || k === 'stair' ? zh2ConcMat() : k === 'slab' ? zh2ConcMat(ZH2P.slab) : k === 'court' || k === 'side' || k === 'pave' || k === 'plat' ? zh2AsphaltMat(ZH2S.col[k === 'pave' || k === 'plat' ? 'side' : k]) : k === 'bed' ? zhGroundMat('gravel') : k === 'plant' ? zh2PlantMat() : k === 'lawn' ? zh2LawnMat() : k === 'mark' || k === 'red' || k === 'turf' || k === 'platm' ? new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true }) : zhGroundMat(k === 'platp' ? 'paving' : k === 'dirt' ? 'gravel' : k); if (k === 'dirt') m.color.set(ZH2C.dirt); if (k === 'bed') m.color.set(ZH2S.col.bed); m.polygonOffset = true; m.polygonOffsetFactor = -ZH2C.offset[k]; m.polygonOffsetUnits = -2 * ZH2C.offset[k]; return m; })());
    for (const A of Object.values(lay)) { if (!A.pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
      if (A.k === 'mark' || A.k === 'red' || A.k === 'turf' || A.k === 'platm') g.setAttribute('color', new THREE.Float32BufferAttribute(A.col, 3)); else g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
      // The non-indexed paving triangles have separate vertices even along
      // a shared edge. Sample the grade there so lighting crosses it smoothly.
      if (['side', 'walk', 'pave', 'asphalt', 'grass', 'lawn', 'paving', 'conc', 'gravel'].includes(A.k)) {
        const normal = new Float32Array(A.pos.length);
        for (let i = 0; i < A.pos.length; i += 3) {
          const x = A.pos[i], z = A.pos[i + 2];
          const dx = gy(x - 1, z) - gy(x + 1, z), dz = gy(x, z - 1) - gy(x, z + 1);
          const inv = 1 / Math.sqrt(4 + dx * dx + dz * dz);
          normal[i] = dx * inv; normal[i + 1] = 2 * inv; normal[i + 2] = dz * inv;
        }
        g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      } else g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat(A.k)); m.name = 'zh2:' + A.k; m.receiveShadow = true; W.group.add(m); } // named by its layer, for probing
  }
  const lift = zh2PlatLift(platF, L.plat - L.asphalt);
  // Keep the platform ramps outside the driving corridor, including an angled wheelbase
  // cutting the hairpin. Beyond the verge the islands retain their full height.
  return (x, z) => {
    const h = Math.max(lift ? lift(x, z) : 0, ctrLift ? ctrLift(x, z) : 0);
    return h && h * smoothstep(6, 10, st.project(x, z).dist);
  };
}
// the platforms' height under a car (LANDMARKS.zurich2 adds it to st.heightAt once the world is built): up over the street's
// by U inside each, easing to nothing over ZH2P.platform.ramp m outside its edge; a raster per platform (S m), read bilinear
function zh2PlatLift(frames, U) {
  if (!frames.length) return null; const S = 0.25, Rm = ZH2P.platform.ramp, grids = [];
  for (const f of frames) { const pts = f.ks.map(k => f.at(k, f.e0)).concat(f.ks.map(k => f.at(k, f.e1))), xs = pts.map(q => q[0]), zs = pts.map(q => q[1]), m = Rm + 1;
    const x0 = Math.min(...xs) - m, z0 = Math.min(...zs) - m, nx = Math.ceil((Math.max(...xs) + m - x0) / S) + 1, nz = Math.ceil((Math.max(...zs) + m - z0) / S) + 1, h = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const { k, v } = f.local(x0 + i * S, z0 + j * S), out = Math.max(f.e0 - v, v - f.e1, f.ka - k, k - f.kb);
      h[j * nx + i] = out <= 0 ? U : out >= Rm ? 0 : U * (1 - out / Rm); }
    grids.push({ x0, z0, nx, nz, h, x1: x0 + (nx - 1) * S, z1: z0 + (nz - 1) * S }); }
  return zh2GridLift(grids, S);
}
// the height over the street a list of rasters gives (S m apart, each { x0, z0, nx, nz, h, x1, z1 }): the highest, read bilinear
function zh2GridLift(grids, S) {
  return (x, z) => { let best = 0; for (const g of grids) { if (x <= g.x0 || z <= g.z0 || x >= g.x1 || z >= g.z1) continue;
    const u = (x - g.x0) / S, w = (z - g.z0) / S, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, H = g.h, n = g.nx;
    const y = (H[j * n + i] * (1 - a) + H[j * n + i + 1] * a) * (1 - b) + (H[(j + 1) * n + i] * (1 - a) + H[(j + 1) * n + i + 1] * a) * b; if (y > best) best = y; }
    return best; };
}
/* ---- Central's tram stop (ZH2_CTR, built in Blender by tools/zh2_central.py from the city's survey and 3D model): six
   platforms and the islands round them, the three curved canopies on their columns with screens, poster boxes, benches,
   departure boards and ticket machines along them, the two glass shelters, bins and stop signs. zh2CtrFrame reads its
   outlines (zh2City leaves out what OpenStreetMap has there: its platforms' kerbs, its canopies, its stops, the furniture
   on them, all built quietly so nothing else moves); zh2Central builds the meshes, the colliders, paves the platforms for
   the car (after everything else has read the raster) and returns their height over the street (the ramp as the Platte's) ---- */
// every 1 m cell whose middle is inside the rings (even-odd: holes are rings too), row by row: fn(x, z) at its middle
function zh2Scan(rings, fn) {
  let z0 = 1e9, z1 = -1e9; for (const r of rings) for (const q of r) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  for (let z = Math.floor(z0) + 0.5; z < z1; z++) { const xs = [];
    for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((u, v) => u - v); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5) + 0.5; x <= xs[k + 1]; x++) fn(x, z); }
}
// a car climbs onto one of Central's platforms or islands from out m outside its kerb to in m inside it, on an S-curve: driven
// straight across at 54 km/h the Platte's ramp (0.3 m, straight) threw it 0.55-0.72 m up, this 0.09-0.17 m; S: the raster's step
// gone: the little traffic island on the racing line round the valley station (its place, and how far round it to clear):
// its kerb, its stone and what stands on it are left out
const ZH2CT = { out: 1.2, in: 2.0, S: 0.25, gone: { x: 14.8, z: -407.9, r: 1.8 } };
/* ---- the retaining wall on Central's east side (ZH2_WALL, tools/zh2_wall.py in Blender, from Stadt Zürich's survey and
   swissALTI3D): from the old rubble wall in the north round the corner pier, the tall ashlar wall under the gardens of Auf der
   Mauer, its two tiers with the planted ledge between, the public stair up along the lower one to the landing with the arched
   room under it, and on along Seilergraben past the Polybahn. The terrain model's 2 m grid can't hold a wall (it was a slope
   of rock-coloured triangles, and zh2Walls' boxes stepped along it): its points round the wall are lowered to the street (ZH2,
   ZH2_WALL.low), the levels behind are lids at their own heights (zh2WallLid: the ground there, so what stands on them stands
   on them), OpenStreetMap's ground layers give way to the lids (cut) and its walls along the wall are built quietly (zone) ---- */
function zh2WallI16(s) { const t = atob(s), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k); return new Int16Array(u.buffer); }
// triangles in plan (Int16 x, z in cm from o, three corners each) in 2 m cells, turned anticlockwise in x, z
function zh2WallTris(s, o) {
  const v = typeof s === 'string' ? zh2WallI16(s) : s, T = [], C = 2, cells = new Map();
  for (let j = 0; j < v.length; j += 6) { const p = [0, 2, 4].map(q => [o[0] + v[j + q] / 100, o[2] + v[j + q + 1] / 100]); if ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0) p.reverse();
    const t = { p, b: [Math.min(p[0][0], p[1][0], p[2][0]), Math.min(p[0][1], p[1][1], p[2][1]), Math.max(p[0][0], p[1][0], p[2][0]), Math.max(p[0][1], p[1][1], p[2][1])] }; T.push(t);
    for (let i = Math.floor(t.b[0] / C); i <= Math.floor(t.b[2] / C); i++) for (let k = Math.floor(t.b[1] / C); k <= Math.floor(t.b[3] / C); k++) { const key = i + ':' + k; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(t); } }
  const box = [Math.min(...T.map(t => t.b[0])), Math.min(...T.map(t => t.b[1])), Math.max(...T.map(t => t.b[2])), Math.max(...T.map(t => t.b[3]))];
  const side = (t, k) => { const a = t.p[k], b = t.p[(k + 1) % 3]; return (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); }; // > 0: inside
  const near = (b) => { const out = new Set(); for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i++) for (let k = Math.floor(b[1] / C); k <= Math.floor(b[3] / C); k++) for (const t of cells.get(i + ':' + k) || []) out.add(t); return out; };
  return { T, box, side, near, has: (x, z) => x > box[0] && x < box[2] && z > box[1] && z < box[3] && [...near([x, z, x, z])].some(t => [0, 1, 2].every(k => side(t, k)([x, z]) >= 0)) };
}
function zh2WallZone() {
  if (ZH2.wz !== undefined) return ZH2.wz;
  return (ZH2.wz = typeof ZH2_WALL === 'undefined' ? null : zh2ZoneOf(ZH2_WALL));
}
// the Bahnhofbrücke (zh2Bridge): OpenStreetMap's layers give way to its deck and the quays' ends it changed (cut), zh2Walls'
// steps of the grid there go (zone)
function zh2BrgZone() {
  if (ZH2.bz !== undefined) return ZH2.bz;
  return (ZH2.bz = typeof ZH2_BRG === 'undefined' ? null : zh2ZoneOf(ZH2_BRG));
}
// the quays along the Limmat (zh2Quays): OpenStreetMap's layers give way to the promenades (cut), zh2Walls' steps there go (zone)
function zh2QuayZone() {
  if (ZH2.qz !== undefined) return ZH2.qz;
  return (ZH2.qz = typeof ZH2_QUAY === 'undefined' ? null : zh2ZoneOf(ZH2_QUAY));
}
function zh2TalZone() {
  if (ZH2.tz !== undefined) return ZH2.tz;
  return (ZH2.tz = typeof ZH2_TAL === 'undefined' ? null : zh2ZoneOf(ZH2_TAL));
}
// a model's zone (the grid's triangles it changed) and cut (where OpenStreetMap's layers give way): D.zone, D.cut, from D.o
function zh2ZoneOf(D) {
  const Z = zh2WallTris(D.zone, D.o), K = zh2WallTris(D.cut, D.o);
  const clip = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  const bb = (P) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const q of P) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; } return [x0, z0, x1, z1]; };
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  return {
    inside: Z.has, // where the grid was changed
    near: (P) => over(bb(P), K.box),
    // what of a convex polygon lies off the lids (each cut triangle's outside, then on with what is inside it)
    outside: (P) => { let pieces = [P];
      for (const t of K.near(bb(P))) { const next = [];
        for (const q of pieces) { if (!over(bb(q), t.b)) { next.push(q); continue; } let rem = q;
          for (let k = 0; k < 3 && rem.length > 2; k++) { const f = K.side(t, k), o = clip(rem, p => -f(p)); if (o.length > 2) next.push(o); rem = clip(rem, f); } }
        pieces = next; if (!pieces.length) break; }
      return pieces; },
  };
}
// the lids for c_world's terrainAt (gen.dem.lid): (x, z, y) -> the higher of y and the lid's height there (y where there is none)
function zh2WallLid() {
  if (typeof ZH2_WALL === 'undefined') return null;
  const D = ZH2_WALL, [ox, oy, oz] = D.o, F = [];
  for (const k in D.lid) { const v = zh2WallI16(D.lid[k]); for (let j = 0; j < v.length; j++) F.push((j % 3 === 0 ? ox : j % 3 === 1 ? oy : oz) + v[j] / 100); }
  return zh2LidOf(F);
}
// Neumühlequai: carry the promenade's grade across the short dips in the survey
// on the outside of Central. The collision lid and the paving use the same vertices.
function zh2QuayHeight(x, y, z) {
  if (x < -76 || x > -59 || z < -400 || z > -364) return y;
  const edge = -66.5 + (z + 375) * 0.25 - x;
  const blend = smoothstep(-400, -391, z) * (1 - smoothstep(-375, -364, z))
    * smoothstep(-4, -1, edge) * (1 - smoothstep(1, 4, edge));
  return lerp(y, 2.39 - (z + 375) * 0.026 + edge * 0.025, blend);
}
// a model's lid (D.lid: base64 Int16 x, y, z in cm from D.o, three corners a triangle): the Bahnhofbrücke's deck (ZH2_BRG), the
// ground behind the quays' walls (ZH2_QUAY)
function zh2LidData(D) {
  if (!D) return null;
  const [ox, oy, oz] = D.o, v = zh2WallI16(D.lid), F = new Array(v.length);
  for (let j = 0; j < v.length; j++) F[j] = (j % 3 === 0 ? ox : j % 3 === 1 ? oy : oz) + v[j] / 100;
  if (typeof ZH2_QUAY !== 'undefined' && D === ZH2_QUAY)
    for (let j = 0; j < F.length; j += 3) F[j + 1] = zh2QuayHeight(F[j], F[j + 1], F[j + 2]);
  return zh2LidOf(F, true);
}
// every lid (gen.dem.lid): the higher of y and each lid's height there
function zh2Lids() {
  const L = [zh2WallLid(), zh2LidData(typeof ZH2_BRG !== 'undefined' && ZH2_BRG), zh2LidData(typeof ZH2_QUAY !== 'undefined' && ZH2_QUAY)].filter(Boolean);
  return L.length ? (x, z, y) => { for (const f of L) y = f(x, z, y); return y; } : null;
}
// triangles (F: x, y, z of each corner, three corners each) as a lid: (x, z, y) -> the higher of y and its height there
function zh2LidOf(F, seal = false) {
  const C = 2;
  // each triangle as its plane over (x, z) and its three edges' lines, in 2 m cells
  const n = F.length / 9, PL = new Float64Array(n * 12); let X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9;
  for (let t = 0; t < n; t++) { const o = t * 9, x = [F[o], F[o + 3], F[o + 6]], y = [F[o + 1], F[o + 4], F[o + 7]], z = [F[o + 2], F[o + 5], F[o + 8]];
    X0 = Math.min(X0, ...x); X1 = Math.max(X1, ...x); Z0 = Math.min(Z0, ...z); Z1 = Math.max(Z1, ...z);
    const d = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2]); if (Math.abs(d) < 1e-9) continue;
    // barycentrics: l0 = a0 x + b0 z + c0, l1 = a1 x + b1 z + c1, l2 = 1 - l0 - l1; the height as y = A x + B z + Cc
    const a0 = (z[1] - z[2]) / d, b0 = (x[2] - x[1]) / d, c0 = -(a0 * x[2] + b0 * z[2]), a1 = (z[2] - z[0]) / d, b1 = (x[0] - x[2]) / d, c1 = -(a1 * x[2] + b1 * z[2]);
    const q = t * 12; PL[q] = a0; PL[q + 1] = b0; PL[q + 2] = c0; PL[q + 3] = a1; PL[q + 4] = b1; PL[q + 5] = c1;
    PL[q + 6] = a0 * (y[0] - y[2]) + a1 * (y[1] - y[2]); PL[q + 7] = b0 * (y[0] - y[2]) + b1 * (y[1] - y[2]); PL[q + 8] = c0 * (y[0] - y[2]) + c1 * (y[1] - y[2]) + y[2];
    PL[q + 9] = Math.min(...x); PL[q + 10] = Math.max(...x); PL[q + 11] = 1; }
  const NX = Math.ceil((X1 - X0) / C) + 1, NZ = Math.ceil((Z1 - Z0) / C) + 1, cells = new Array(NX * NZ);
  for (let t = 0; t < n; t++) { const o = t * 9; if (!PL[t * 12 + 11]) continue;
    const i0 = Math.floor((Math.min(F[o], F[o + 3], F[o + 6]) - X0) / C), i1 = Math.floor((Math.max(F[o], F[o + 3], F[o + 6]) - X0) / C), j0 = Math.floor((Math.min(F[o + 2], F[o + 5], F[o + 8]) - Z0) / C), j1 = Math.floor((Math.max(F[o + 2], F[o + 5], F[o + 8]) - Z0) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (cells[j * NX + i] || (cells[j * NX + i] = [])).push(t * 12); }
  const E = -1e-6;
  const lid = (x, z, y) => {
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return y;
    const list = cells[Math.floor((z - Z0) / C) * NX + Math.floor((x - X0) / C)]; if (!list) return y;
    for (const q of list) { const l0 = PL[q] * x + PL[q + 1] * z + PL[q + 2]; if (l0 < E) continue; const l1 = PL[q + 3] * x + PL[q + 4] * z + PL[q + 5]; if (l1 < E || l0 + l1 > 1 - E) continue;
      const h = PL[q + 6] * x + PL[q + 7] * z + PL[q + 8]; return h > y ? h : y; }
    return y;
  };
  if (!seal) return lid;
  // The deck and quay tiles are rounded to centimetres. At a T-junction their
  // edges can miss by a few mm. Only bridge a gap if both sides are supported.
  const across = (x, z, dx, dz) => {
    const a = lid(x - dx, z - dz, -Infinity), b = lid(x + dx, z + dz, -Infinity);
    return Math.abs(a - b) < 0.05 ? (a + b) / 2 : -Infinity;
  };
  return (x, z, y) => {
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return y;
    const h = lid(x, z, -Infinity);
    if (h !== -Infinity) return Math.max(y, h);
    return Math.max(y, across(x, z, 0.015, 0), across(x, z, 0, 0.015));
  };
}
// the wall itself: its faces, copings, stones and ivy, the stair, the arch, doors and posters (zh2KitMeshes: shells only; the
// stones and the ivy cast no shadow), the lids laid in OpenStreetMap's ground layers (by the survey's ground cover), its
// colliders, and the plants on the ledge, in the planter and along the garden (own random numbers, 6165 and 6166)
function zh2Wall(c, H) {
  const D = ZH2_WALL, [ox, oy, oz] = D.o;
  zh2KitMeshes(c, D, 32, () => false, 'wall');
  for (const k in D.lid) { const v = zh2WallI16(D.lid[k]), P3 = (j) => [ox + v[j] / 100, oy + v[j + 1] / 100, oz + v[j + 2] / 100];
    for (let j = 0; j < v.length; j += 9) H.lay3(k, P3(j), P3(j + 3), P3(j + 6)); }
  // the street in front of it, the survey's (OpenStreetMap maps only the carriageway): under every other layer, paved under a car
  for (const k in D.front) { const v = zh2WallI16(D.front[k]), P3 = (j) => [ox + v[j] / 100, oy + v[j + 1] / 100, oz + v[j + 2] / 100], code = k === 'walk' ? 2 : 1;
    for (let j = 0; j < v.length; j += 9) { const a = P3(j), b = P3(j + 3), d = P3(j + 6); zh2Lay3Out(H, k, a, b, d);
      zh2Scan([[[a[0], a[2]], [b[0], b[2]], [d[0], d[2]]]], (x, z) => H.stamp(x, z, code)); } }
  // the lit room behind the arch: its door and window glow whatever the sun does
  { const v = zh2WallI16(D.glow.v), t = atob(D.glow.i), u = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k);
    const pos = new Float32Array(v.length); for (let k = 0; k < v.length; k++) pos[k] = (k % 3 === 0 ? ox : k % 3 === 1 ? oy : oz) + v[k] / 100;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(u.buffer), 1)); g.computeBoundingSphere();
    c.W.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: D.glow.col }))); }
  for (const [x, z, hx, hz, yaw, y0, y1] of D.box) c.addBox(x / 100, z / 100, hx / 100, hz / 100, yaw / 1e4, 'wall', [y0 / 100, y1 / 100]);
  for (const [x, z, r, y0, y1] of D.circ) c.addBox(x / 100, z / 100, r / 100, r / 100, 0, 'pole', [y0 / 100, y1 / 100]);
  zh2OwnR(c, 6165, () => { const PL = zh2Plants(c, H.T, mulberry32(6166));
    for (const [x, y, z, k, s] of D.plants) (k === 2 ? PL.bush : k === 1 ? PL.shrub : PL.tuft)(x / 100, y / 100, z / 100, s / 100); });
}
/* ---- the Bahnhofbrücke over the Limmat (ZH2_BRG, tools/zh2_bridge.py in Blender, from OpenStreetMap's outline and tracks,
   SWISSIMAGE's kerbs, railings, markings and lamps and the terrain model's deck): the terrain model had the river raised to a
   deck there (BRIDGES in tools/zh2_terrain.js); its points under the span are lowered to the river bed (ZH2_BRG.low, in ZH2),
   the deck is a lid at the road's height (zh2LidData in zh2Lids), and the Limmat runs on under it (one more of LIMMAT's
   polygons). OpenStreetMap's layers give way to the deck (zh2BrgZone's cut) ---- */
const ZH2BR = { seed: 6171, walk: 0.55 }; // people on the pavements: their own random numbers (seed and seed + 1), the share of the spots with someone on them
function zh2Bridge(c, H) {
  const D = ZH2_BRG, [ox, oy, oz] = D.o, cast = new Set(D.cast), I16 = zh2WallI16, P3 = (v, j) => [ox + v[j] / 100, oy + v[j + 1] / 100, oz + v[j + 2] / 100];
  zh2KitMeshes(c, D, 32, (kt, n, k) => cast.has(k), 'bridge'); // the slab, fascia, piers, abutments, kerbstones, parapets, lamps; the railings' posts and bars
  // the road and the pavements, in the streets' own layers (asphalt, walk) at the deck's heights; paved for the car
  for (const k in D.lay) { const v = I16(D.lay[k]), code = k === 'walk' ? 2 : 1;
    for (let j = 0; j < v.length; j += 9) { const a = P3(v, j), b = P3(v, j + 3), d = P3(v, j + 6); H.lay3(k, a, b, d);
      zh2Scan([[[a[0], a[2]], [b[0], b[2]], [d[0], d[2]]]], (x, z) => H.stamp(x, z, code)); } }
  // the markings, the tram rails and the expansion joints, in the mark layer
  { const pal = D.mark.pal.map(h => col(h)), v = I16(D.mark.v), t = atob(D.mark.c);
    for (let j = 0, n = 0; j < v.length; j += 9, n++) H.lay3('mark', P3(v, j), P3(v, j + 3), P3(v, j + 6), pal[t.charCodeAt(n)]); }
  for (const [x, z, hx, hz, yaw, y0, y1] of D.box) c.addBox(x / 100, z / 100, hx / 100, hz / 100, yaw / 1e4, 'wall', [y0 / 100, y1 / 100]); // the parapets and railings, the lamps
  zh2OwnR(c, ZH2BR.seed, () => { const r = mulberry32(ZH2BR.seed + 1);
    for (const [x, y, z, fx, fz] of D.spots) if (r() < ZH2BR.walk) zh2Person(H.T, r, x / 100 + (r() - 0.5) * 0.4, y / 100, z / 100, Math.atan2(fx, fz) + (r() - 0.5) * 0.3); });
}
/* ---- the quays along the Limmat by the Bahnhofbrücke (ZH2_QUAY, tools/zh2_quay.py in Blender, the walls' lines from
   OpenStreetMap's bank of the river): Central's quays north and south of the bridge and the Bahnhofquai north of it; sandstone
   walls from under the water to a coping and the bridge's railing, the promenades paved to the streets' kerbs, lamps, benches,
   bins, bollards. The grid's points in front of each wall and just behind it are lowered to the river bed (in ZH2), the ground
   behind is a lid at the old heights (zh2Lids), the water reaches the walls (more of LIMMAT's polygons) ---- */
/* ---- the Limmat's water (2026-12-13): c_world's sheet (one flat, flat-shaded Phong material) read as blue plastic with a big white
   glint. Here it is the river's deep green, rippled by a sum of waves the current carries downstream (north, ZH2WT.flow m/s), each
   fading out where a pixel spans too much of it (so nothing shimmers far off), its colour drifting slowly in patches, the sky
   reflected at grazing angles (Schlick's fresnel), and the sun as glints on the ripples instead of one blot. Looks only (the
   water's polygons, its height and the crash are as before); W.seaMat is this material (g_game tints its emissive by the fog) ---- */
const ZH2WT = { color: '#123532', spec: '#63787a', shine: 140, flow: 0.8, sky: 0.8,
  // the waves: direction (x, z; the river runs to -z), wavelength m, amplitude m
  waves: [[0.2, -1, 7.0, 0.05], [-0.5, -0.8, 4.3, 0.03], [0.7, -0.6, 3.1, 0.022], [-0.9, -0.3, 2.1, 0.014], [0.3, 0.95, 1.6, 0.009], [0.95, -0.2, 1.1, 0.006],
    [-0.4, -0.9, 0.75, 0.004], [0.6, 0.7, 0.5, 0.0025]] };
function zh2Water(c) {
  const W = c.W, old = W.seaMat; if (!old) return;
  const m = new THREE.MeshPhongMaterial({ color: ZH2WT.color, specular: ZH2WT.spec, shininess: ZH2WT.shine });
  m.extensions = { derivatives: true };
  const U = { uTime: { value: 0 }, uSky: { value: new THREE.Color() }, uFlow: { value: ZH2WT.flow } }, f = (v) => v.toFixed(5);
  const waves = ZH2WT.waves.map(([dx, dz, L, a], i) => { const n = Math.hypot(dx, dz), k = 2 * Math.PI / L, w = Math.sqrt(9.81 * k) * 0.6;
    return `g += zwW(q, vec2(${f(dx / n)}, ${f(dz / n)}), ${f(k)}, ${f(w)}, ${f(a)}, ${f(i * 1.7)}, fw);`; }).join('\n    ');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform vec3 uSky; uniform float uFlow; varying vec3 vWPos;
vec2 zwW(vec2 q, vec2 d, float k, float w, float a, float ph, float fw) {
  float s = a * clamp(1.6 - fw * k * 0.5, 0.0, 1.0), x = dot(d, q) * k + w * uTime + ph;
  return s * k * cos(x) * d;
}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec2 p = vWPos.xz, q = p + vec2(0.0, uFlow * uTime), g = vec2(0.0);
  float fw = max(length(fwidth(p)), 1e-4);
  ${waves}
  vec3 nW = normalize(vec3(-g.x, 1.0, -g.y));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  float drift = sin(p.x * 0.11 + sin(q.y * 0.045) * 2.0) * sin(q.y * 0.07 + p.x * 0.03);
  diffuseColor.rgb *= 0.9 + 0.12 * drift;`).replace('#include <envmap_fragment>', `#include <envmap_fragment>
  { vec3 Vw = normalize(cameraPosition - vWPos); float c0 = 1.0 - clamp(dot(Vw, nW), 0.0, 1.0), fr = 0.02 + 0.98 * c0 * c0 * c0 * c0 * c0;
    outgoingLight = mix(outgoingLight, uSky, clamp(fr * ${f(ZH2WT.sky)} + 0.03, 0.0, 0.9)); }`);
  };
  m.customProgramCacheKey = () => 'zh2water';
  W.group.traverse(o => { if (o.isMesh && o.material === old) o.material = m; });
  W.seaMat = m; old.dispose();
  let t = 0; (W.steps || (W.steps = [])).push((dt) => { t += dt || 0; U.uTime.value = t; if (GFX.scene.fog) U.uSky.value.copy(GFX.scene.fog.color); });
  U.uSky.value.set('#cfd8dc');
}
const ZH2QY = { seed: 6173, walk: 0.5 }; // people walking the promenades: their own random numbers (seed and seed + 1), the share of the spots with someone
function zh2Quays(c, H) {
  const D = ZH2_QUAY, [ox, oy, oz] = D.o, cast = new Set(D.cast), I16 = zh2WallI16, P3 = (v, j) => {
    const x = ox + v[j] / 100, z = oz + v[j + 2] / 100;
    return [x, zh2QuayHeight(x, oy + v[j + 1] / 100, z), z];
  };
  zh2KitMeshes(c, D, 32, (kt, n, k) => cast.has(k), 'quay'); // the walls, copings, railings, ladders, posts, lamps; the stones, bars, benches, bins and bollards (kits)
  // the promenades (walk) and paving under everything else behind the walls (qwalk, under OpenStreetMap's layers), at the lid's heights; paved for the car
  for (const k in D.lay) { const v = I16(D.lay[k]), code = k === 'walk' ? 2 : 1;
    for (let j = 0; j < v.length; j += 9) { const a = P3(v, j), b = P3(v, j + 3), d = P3(v, j + 6); H.lay3(k, a, b, d);
      if (code) zh2Scan([[[a[0], a[2]], [b[0], b[2]], [d[0], d[2]]]], (x, z) => H.stamp(x, z, code)); } }
  for (const [x, z, hx, hz, yaw, y0, y1] of D.box) c.addBox(x / 100, z / 100, hx / 100, hz / 100, yaw / 1e4, 'wall', [y0 / 100, y1 / 100]); // the railings, lamps, bollards
  zh2OwnR(c, ZH2QY.seed, () => { const r = mulberry32(ZH2QY.seed + 1);
    for (const [x, y, z, fx, fz] of D.spots) if (r() < ZH2QY.walk) zh2Person(H.T, r, x / 100, y / 100, z / 100, Math.atan2(fx, fz) + (r() - 0.5) * 0.3); });
}
/* ---- the Polybahn's valley station at Central and the square before it (ZH2_TAL, tools/zh2_talstation.py, 2026-12-13): the
   house of 1888 (the city model's building 7803, left out of zh2CityModel's chunks; its footprint stays the collider) with its
   rusticated arches, windows, cornice, dormers, the advertising panels and the stair tower's fins on the north front; the
   square paved from its west front to the street's kerb (OpenStreetMap's layers give way, TZ), grates, a ring bench, bicycle
   stands, bins; people on it on random numbers of their own. The POLYBAHN sign over its way in is zh2Polybahn's ---- */
// Positive towards the Polybahn. Both meshes end on this kerb, including
// the part of the crossing inside the original station survey.
function zh2TalKerb(x, z) { return x + 18.8 + 0.36 * (z + 397); }
const ZH2TL = { seed: 6175, walk: 0.6 };
function zh2Talstation(c, H) {
  const D = ZH2_TAL, [ox, oy, oz] = D.o, cast = new Set(D.cast), I16 = zh2WallI16, P3 = (v, j) => [ox + v[j] / 100, oy + v[j + 1] / 100, oz + v[j + 2] / 100];
  zh2KitMeshes(c, D, 32, (kt, n, k) => cast.has(k), 'talstation', null, ZH2TAL_LOOK); // the house's shell; its arches, windows, mouldings, dormers, fins; the square's furniture (kits)
  const v = I16(D.lay);
  for (let j = 0; j < v.length; j += 9) {
    const square = H.clipH([P3(v, j), P3(v, j + 3), P3(v, j + 6)], q => zh2TalKerb(q[0], q[2]));
    if (square.length < 3) continue;
    for (let i = 2; i < square.length; i++) H.lay3('pave', square[0], square[i - 1], square[i]);
    zh2Scan([square.map(q => [q[0], q[2]])], (x, z) => H.stamp(x, z, 2));
  }
  for (const [x, z, hx, hz, yaw, y0, y1] of D.box) c.addBox(x / 100, z / 100, hx / 100, hz / 100, yaw / 1e4, 'wall', [y0 / 100, y1 / 100]); // the bicycle stands
  for (const [x, z, r] of D.circ) c.addCircle(x / 100, z / 100, r / 100, 'pole'); // the ring bench, the bins
  zh2OwnR(c, ZH2TL.seed, () => { const r = mulberry32(ZH2TL.seed + 1);
    for (const [x, y, z, fx, fz] of D.spots) if (r() < ZH2TL.walk) zh2Person(H.T, r, x / 100, y / 100, z / 100, Math.atan2(fx, fz) + (r() - 0.5) * 0.4); });
}
function zh2CtrFrame() {
  if (typeof ZH2_CTR === 'undefined') return null;
  const cm = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 100, a[k + 1] / 100]); return p; };
  const box = (q) => { const xs = q.map(p => p[0]), zs = q.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
  const plats = ZH2_CTR.plat.map(p => { const q = cm(p.ring); return Object.assign({ q, top: p.top }, box(q)); }).filter(p => Math.hypot((p.x0 + p.x1) / 2 - ZH2CT.gone.x, (p.z0 + p.z1) / 2 - ZH2CT.gone.z) > ZH2CT.gone.r), roofs = ZH2_CTR.roofs.map(cm).map(q => Object.assign({ q }, box(q)));
  const edge = (x, z, q) => { let m = 1e9; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return m; };
  const on = (x, z, m = 0) => plats.some(p => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m && (zhIn(x, z, p.q) || m > 0 && edge(x, z, p.q) < m));
  const pave = ZH2_CTR.pave.map(([o, ...h]) => Object.assign({ q: cm(o), h: h.map(cm) }, box(cm(o))));
  const paved = (x, z) => pave.some(p => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && zhIn(x, z, p.q) && !p.h.some(q => zhIn(x, z, q)));
  return { plats, roofs, edge, on, paved,
    square: (poly) => { const n = poly.length, x = poly.reduce((a, q) => a + q[0], 0) / n, z = poly.reduce((a, q) => a + q[1], 0) / n; return paved(x, z) || on(x, z, 0.5); }, // its middle on the square's road, an island or a platform
    covers: (poly) => poly.filter(([x, z]) => on(x, z, 1.5)).length >= 0.6 * poly.length, // most of it on one of Central's platforms
    roofed: (poly) => poly.some(([x, z]) => roofs.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && zhIn(x, z, r.q))) || poly.filter(([x, z]) => on(x, z, 0.5)).length > 0.8 * poly.length };
}
function zh2Central(c, H, CT, U0) {
  const D = ZH2_CTR, cast = new Set(D.cast), cm = (a) => { const p = []; for (let k = 0; k + 1 < a.length; k += 2) p.push([a[k] / 100, a[k + 1] / 100]); return p; };
  zh2KitMeshes(c, Object.assign({}, D, { gone: ZH2CT.gone }), 32, (kt, n, k) => cast.has(k), 'central');
  // the square's road surface, the survey's: asphalt under every other layer (between the tracks the terrain's lawn showed), driven as tarmac
  for (const [o, ...h] of D.pave) { const outer = cm(o), holes = h.map(cm), all = outer.concat(...holes); let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(outer.map(q => new THREE.Vector2(q[0], q[1])), holes.map(r => r.map(q => new THREE.Vector2(q[0], q[1])))); } catch (e) { tris = []; }
    for (const [a, b, d] of tris) if (all[a] && all[b] && all[d]) H.drape('ctr', [all[a], all[b], all[d]]);
    zh2Scan([outer, ...holes], (x, z) => H.stamp(x, z, 1)); } // (area() stamps cell by cell, a second on this outline)
  // The racing hairpin crosses the seam between the stop and the façades.
  // Carry the footway under the asphalt to close the slivers of lawn there.
  const at = (s, l) => c.st.posAt(s / DS, 1, l);
  const verge = s => at(s, 16 * smoothstep(2058, 2076, s) * (1 - smoothstep(2162, 2180, s)));
  for (let s = 2058; s < 2180; s++) {
    H.drape('pave', [at(s, 0), at(s + 1, 0), verge(s + 1), verge(s)]);
    H.drape('asphalt', [at(s, -4), at(s + 1, -4), at(s + 1, 5.75), at(s, 5.75)]);
  }
  // Carry the same paving to the hotel and the end of the tram island.
  H.drape('pave', [[-23, -405], [14, -411], [23, -390], [-22, -389]]);
  H.drape('asphalt', [[-32, -402], [-22, -404], [-25, -393], [-34, -393]]);
  H.drape('asphalt', [[-14,-419], [6,-423], [10,-411], [-15,-411]]);
  H.drape('pave', [[-43,-385], [-20,-376], [-25,-343], [-47,-351]]);
  H.drape('asphalt', [[-41,-365], [-34,-366], [-39,-350], [-46,-354]]);
  // people waiting: now and then on a bench, and along the platforms looking out for their tram (on their own random numbers)
  const r = mulberry32(6162);
  for (const [x, y, z, fx, fz] of D.seats) if (r() < 0.3) zh2Person(H.T, r, x / 100, y / 100, z / 100, Math.atan2(fx, fz), true);
  for (const [x, y, z, fx, fz] of D.spots) if (r() < 0.4) zh2Person(H.T, r, x / 100 + (r() - 0.5) * 0.6, y / 100, z / 100 + (r() - 0.5) * 0.6, Math.atan2(fx, fz) + (r() - 0.5) * 0.9 + (r() < 0.2 ? Math.PI / 2 : 0));
  for (const [x, z, hx, hz, yaw, y0, y1] of D.box) c.addBox(x / 100, z / 100, hx / 100, hz / 100, yaw / 1e4, 'wall', [y0 / 100, y1 / 100]);
  for (const [x, z, r] of D.circ) c.addCircle(x / 100, z / 100, r / 100, 'pole');
  // paved under a car, and up by its top over the street's asphalt (U0): a climb from ZH2CT.out m outside its edge to ZH2CT.in m
  // inside (a raster per platform, S m)
  const S = ZH2CT.S, Ro = ZH2CT.out, Ri = ZH2CT.in, grids = [], ease = (t) => t * t * (3 - 2 * t); // no kink at either end of the climb (a kink throws the car)
  for (const p of CT.plats) {
    const U = p.top - U0, m = Ro + 0.5, x0 = p.x0 - m, z0 = p.z0 - m, nx = Math.ceil((p.x1 + m - x0) / S) + 1, nz = Math.ceil((p.z1 + m - z0) / S) + 1, h = new Float32Array(nx * nz), ins = new Uint8Array(nx * nz), q = p.q;
    for (let j = 0; j < nz; j++) { const z = z0 + j * S, xs = []; // inside: a row's crossings, filled between pairs
      for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((u, v) => u - v); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / S)); i < nx && x0 + i * S <= xs[k + 1]; i++) { h[j * nx + i] = U; ins[j * nx + i] = 1; } }
    for (let e = 0; e < q.length; e++) { const a = q[e], b = q[(e + 1) % q.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, M = Math.max(Ro, Ri); // the climb across each edge
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - M - x0) / S)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + M - x0) / S)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - M - z0) / S)), j1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + M - z0) / S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * S, z = z0 + j * S, k = j * nx + i; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
        if (ins[k]) { if (d < Ri) h[k] = Math.min(h[k], U * ease((Ro + d) / (Ro + Ri))); } else if (d < Ro) h[k] = Math.max(h[k], U * ease((Ro - d) / (Ro + Ri))); } }
    grids.push({ x0, z0, nx, nz, h, x1: x0 + (nx - 1) * S, z1: z0 + (nz - 1) * S });
    zh2Scan([q], (x, z) => H.stamp(x, z, 2));
  }
  return zh2GridLift(grids, S);
}

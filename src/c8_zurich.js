/* ============================================================
   Rämistrasse: Zürich's own streets (LANDMARKS.zurich). The buildings are the city's own 3D model (c8_zurich_3d.js,
   made by tools/zurich_3d.js from Stadt Zürich's LoD2 buildings: real roofs, walls rebuilt under them) wherever it
   reaches, and OpenStreetMap's footprints (c8_zurich_data.js, tools/zurich_osm.js) beyond it, all dressed with the painted
   facades of c8_city.js. From Central up the line of the Polybahn at the ETH main building, a hard right below it and
   along its front, down Leonhardstrasse, through the university under its tower, then all of Rämistrasse with its
   trams (SETPIECES.zhTrams: they run on a timetable, both ways, and touching one is a crash) past the Kantonsschule, the
   Kunsthaus and the Pfauen at Heimplatz, down to Bellevue with the opera on Sechseläutenplatz, and onto the Quaibrücke,
   where a span is missing: a jump over the Limmat into the finish (SETPIECES.zhBridge). Between the buildings: wide
   pavements, café terraces, street furniture, and gardens, trees and hedges wherever nothing is built. It is autumn: the
   trees are turning (the biome's colours, a_core), and their leaves lie on the lawns (painted into the ground textures),
   under every tree, along the kerbs and across the road and pavements (zhLeaves). Runtime: zhStep (tram bells, the
   co-driver's tram calls).
   ============================================================ */
// where things are, in metres along the stage; the tram line runs along Rämistrasse between tram[0] and tram[1].
// hg: the ETH main building's centre and yaw: on its real line, its front along the road below the hard right, 5 m further
// back from it than it was (its real place is another 7 m back, where the top-down camera would lose the dome)
const ZH = { hg: { x: 167.3, z: -1066.0, ry: 0.2985 }, polybahn: { a: [-75, -1150, 0.5], b: [52, -1070, 42] }, apex: 216, dome: 242, conn: 474, join: 624, kanti: 906, heim: 1104, bell: 1592, br0: 1682, br1: 1796, lip: 1722, gap: 22, tram: [645, 1585],
  water: { y: -2.6, bed: 4, poly: [[-191, -347], [-180, -308], [-151, -203], [-115, -87], [-112, -65], [-118, -44], [-121, -11], [-101, -1], [-88, 27], [-56, 118], [-43, 158], [-26, 194], [-60, 280],
    [-440, 280], [-427, 119], [-357, 95], [-313, 87], [-281, 67], [-246, 51], [-248, 36], [-239, 23], [-245, -12], [-264, -21], [-270, -82], [-266, -241], [-261, -310], [-262, -360]] },
  // the forecourt band beside the pavement (paved out to this distance from the road's centre); café terraces at most
  // this many, this far apart (metres along the road)
  court: 12, cafes: 11, cafeGap: 55, park: [-30, 62, 6, 80], lead: 24, // park: the start's sides, a park of trees (u along the road from its first sample, v out to either side: [u0, u1, v0, v1]); lead: how far the road runs on behind the stage's first sample (c_world)
  // a park smaller than this (m²) stays a park beside the road; bigger ones get street fronts before them
  pocket: 2500 };
// the landmarks built by hand (their real footprints' buildings are left out); [x0, z0, x1, z1] boxes
const ZHL = { opera: { x: -24, z: -27, w: 42, d: 28, yaw: 0.28 }, kol: { x: 250, z: -846 }, clear: [[-52, -52, 6, 6], [218, -860, 290, -836]] };
const ZHC = { stone: '#d6c4a0', stone2: '#c9b48e', plinth: '#b4a284', domeRoof: '#7a5a48', copper: '#6f9a86', win: '#3d4650', shop: '#56636e', pave: '#d2cbbd', pave2: '#c8c1b2', kerb: '#9a958a', asph: '#66676a', rail: '#8f9295', green: '#8fae6e', green2: '#83a463', blue: '#1f5aa6', white: '#f2f2ee', red: '#d8282a',
  skin: ['#e0bfa0', '#c99b78', '#a87757', '#f0d2b8', '#8a5a3c'], cloth: ['#2f4a6f', '#f1ede4', '#3a3836', '#c8382c', '#6f6a62', '#d8c8a8', '#1f5aa6', '#3d6b52', '#e3b23c', '#8a4a6a'],
  umbrella: ['#f2ead8', '#c8382c', '#2f4a3a', '#e8e2d4', '#1f3f6f', '#d8b04a'], flowers: ['#c8382c', '#b8487a', '#f2f2ee', '#e3b23c', '#8a4ab0', '#e8742c'], // autumn: chrysanthemums, asters, heather
  leaves: ['#c47b44', '#d2a04c', '#aa5b37', '#b98840', '#d8b04a', '#9a4a2e', '#8d6b3b', '#c8582c'] }; // fallen leaves

/* ---------- the Blender models (tools/zurich_models.py writes them to c8_zurich_models.js) ---------- */
// As on Dakar Dunes (dkMute and dkPut in c7_desert): every prop was refined in Blender. The old builders still run,
// muted, so they draw the stage's random numbers, place their colliders and claim their ground exactly as before and
// nothing on the map moves; what they would have drawn is caught, and a model goes in its place, in their colours.
const ZHML = { raw: ZHM_RAW, got: {} };
const zhPut = (b, name, m, slots, tint = 1) => dkPut(b, name, m, slots, tint, ZHML);
const zhScale = (m) => { const e = m.elements; return [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])]; };
// each captured primitive by the first rule that takes it, [proto, test(its scale), model, slots(q)]: the model in its
// matrix (made to its size), coloured by slots (by default its own colour as '@c'); model null drops it, true keeps
// the primitive. One no rule takes is kept too, and counted (zhMap.miss: none, on the stage as built)
function zhMap(c, caps, rules, tint = 0, lift = false) {
  for (const q of caps) {
    const sc = zhScale(q.m), r = rules.find(r => r[0] === q.proto && (!r[1] || r[1](sc, q))), e = q.m.elements, b = c.getB(e[12], e[14]);
    if (!r || r[2] === true) { if (!r) zhMap.miss++; b.add(q.proto, q.m, q.c); continue; }
    if (r[2]) zhPut(b, r[2], lift ? zhOn(c, q.m) : q.m, r[3] ? r[3](q) : { c: q.c }, tint ? dkShade(e[12], e[14], tint) : 1);
  }
}
// The pavements and forecourts are paved above the ground the old builders stood things on (the setts at the road's
// level + 0.14 or the ground + 0.1, the pavement + 0.16), so a bench, a bicycle, a café's chairs were sunk 0.1-0.2 m
// into them: zhOn puts a model's matrix up onto that surface (a copy; nothing else moves). Off the forecourt (lawns,
// gardens) it stays on the ground
function zhLift(c, x, z) {
  const st = c.st; if (st.roadDist(x, z) > ZH.court + 0.5) return 0; const p = st.project(x, z); if (!p) return 0;
  const g = c.gy(x, z); return clamp(Math.max(st.Y[clamp(p.i, 0, st.N - 1)] + 0.15, g + 0.1) - g, 0, 0.4);
}
function zhOn(c, m) { const o = m.clone(), e = o.elements; e[13] += zhLift(c, e[12], e[14]); return o; }
zhMap.miss = 0;
const zhNear = (a, b) => Math.abs(a - b) < 0.011;
// a tree from c_world's builders: the trunk, the crowns (an icosahedron each), a conifer's tiers or a cypress's flame
function zhTree(c, caps) {
  const cones = caps.filter(q => q.proto === P.cone6).length;
  zhMap(c, caps, [[P.cyl5, null, 'trunk', () => null], [P.cone6, null, cones === 1 ? 'cypress' : 'pineTier'],
    [P.ico, null, null]], 0.05);
  for (const q of caps) if (q.proto === P.ico) { const e = q.m.elements; zhPut(c.getB(e[12], e[14]), dkVar(e[12], e[14], 2) ? 'crownA' : 'crownB', q.m, { c: q.c }, dkShade(e[12], e[14], 0.06)); }
}

// a ground surface's material: 'paving' (stone slabs with joints), 'cobble' (small setts), 'grass' or 'gravel'
const _zhMat = {};
function zhGroundMat(kind) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), R = mulberry32(kind.length * 7 + 3);
  if (kind === 'grass') { x.fillStyle = '#9aa466'; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 900; k++) { x.fillStyle = R() < 0.5 ? 'rgba(70,90,40,0.18)' : 'rgba(220,205,140,0.16)'; x.fillRect(R() * 256, R() * 256, 2 + R() * 5, 2 + R() * 5); } }
  else if (kind === 'gravel') { x.fillStyle = '#d4c8ae'; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 3000; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '90,80,60' : '255,250,235'},${0.1 + R() * 0.15})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 2, 1 + R() * 2); } }
  else if (kind === 'asphalt') { // the side streets: the main road's grey, its aggregate, patches and a few sealed cracks
    x.fillStyle = '#626366'; x.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '40,41,44' : '120,121,124'},0.06)`; const px = R() * 256, py = R() * 256, r2 = 20 + R() * 50; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.ellipse(px + ox, py + oy, r2, r2 * (0.5 + R() * 0.5), R() * 3, 0, Math.PI * 2); x.fill(); } }
    for (let k = 0; k < 2600; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '30,30,32' : '170,170,168'},${0.12 + R() * 0.18})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 1.5, 1 + R() * 1.5); }
    x.strokeStyle = 'rgba(35,35,38,0.35)'; x.lineWidth = 1.2; for (let k = 0; k < 3; k++) { let px = R() * 256, py = R() * 256; x.beginPath(); x.moveTo(px, py); for (let q = 0; q < 6; q++) { px += (R() - 0.5) * 40; py += (R() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } }
  else if (kind === 'cobble') { x.fillStyle = '#b9b3a8'; x.fillRect(0, 0, 256, 256); for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) { const o = r % 2 ? 8 : 0, g = 150 + Math.floor(R() * 50); x.fillStyle = `rgb(${g + 18},${g + 12},${g})`; x.fillRect(k * 16 + o + 1, r * 16 + 1, 14, 14); } }
  else { x.fillStyle = '#d4ccbb'; x.fillRect(0, 0, 256, 256); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { const o = r % 2 ? 32 : 0; x.fillStyle = `rgba(${R() < 0.5 ? '255,250,240' : '120,110,95'},${0.04 + R() * 0.07})`; x.fillRect(k * 64 + o, r * 64, 64, 64); }
    x.fillStyle = '#ada390'; for (let r = 0; r <= 4; r++) x.fillRect(0, r * 64 - 1, 256, 2); for (let r = 0; r < 4; r++) for (let k = 0; k <= 4; k++) x.fillRect(k * 64 + (r % 2 ? 32 : 0) - 1, r * 64, 2, 64); }
  // fallen leaves: thick on the lawns, a few blown onto the paving and the setts (drawn wrapping round the edges, so the tile has no seam)
  const nLeaf = { grass: 320, gravel: 50, cobble: 36, asphalt: 22 }[kind] || 44;
  for (let k = 0; k < nLeaf; k++) { const lx = R() * 256, ly = R() * 256, a = R() * Math.PI, l = 3 + R() * 3, w = l * (0.45 + R() * 0.2); x.fillStyle = ZHC.leaves[Math.floor(R() * ZHC.leaves.length)];
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.ellipse(lx + ox, ly + oy, l, w, a, 0, Math.PI * 2); x.fill(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); // drawn over the ground it lies on
}
// a triangle into a ground surface's mesh (pave's accumulators, by kind: its texture, world-mapped), turned to face up
function zhFlat(acc, kind, a, b, c) {
  const A = acc[kind] || (acc[kind] = { pos: [], uv: [] }), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  for (const q of up >= 0 ? [a, b, c] : [a, c, b]) { A.pos.push(q[0], q[1], q[2]); A.uv.push(q[0] / 7, q[2] / 7); }
}
/* The side streets (ZH_DATA.L, OpenStreetMap's ways), drawn: each way one ribbon of the asphalt texture, mitred at its
   bends (they were 4 m pieces that overlapped at every bend and left slivers of lawn between them), a kerb and a
   pavement either side, and its mouth flush with Rämistrasse's pavement (it stopped short of it, cut square). The
   tram tracks of the lines that cross (ZH_DATA.T) only where they run in a street, dark steel in the asphalt. Looks
   only: the ground the streets claim is claimed as before (claim in LANDMARKS.zurich), so nothing else moves */
const ZHS = { step: 3, kerb: 0.3, walk: 1.6, kerbCol: '#a8a49a', railCol: '#4e5053', rail: 0.09 };
function zhStreets(c, o) {
  const { st, gy, getB } = c, { D, rd, half, paveAcc, HGP, pbDist, inPark, wet } = o, cut = half + 2.7, skip = o.skip || (() => false);
  // a grid of the ways' segments, to ask whether a point lies in a street (other than one's own)
  const G2 = new Map(), C = 24, key = (i, j) => i * 100003 + j, segs = [];
  D.L.forEach(([w, l], id) => { for (let k = 0; k + 1 < l.length; k++) { if (skip((l[k][0] + l[k + 1][0]) / 2, (l[k][1] + l[k + 1][1]) / 2)) continue; const s2 = [l[k], l[k + 1], w / 2, id]; segs.push(s2);
    const x0 = Math.min(l[k][0], l[k + 1][0]) - w, x1 = Math.max(l[k][0], l[k + 1][0]) + w, z0 = Math.min(l[k][1], l[k + 1][1]) - w, z1 = Math.max(l[k][1], l[k + 1][1]) + w;
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const kk = key(i, j); (G2.get(kk) || G2.set(kk, []).get(kk)).push(s2); } } });
  const inStreet = (x, z, skip, m) => { for (const [a, b, hw, id] of G2.get(key(Math.floor(x / C), Math.floor(z / C))) || []) { if (id === skip) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L2, 0, 1); if (Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < hw + m) return true; } return false; };
  // the street's height: on the ground, or over the setts where it crosses Rämistrasse's forecourt
  const sy = (x, z) => gy(x, z) + Math.max(0.04, zhLift(c, x, z) + 0.02);
  // from p towards q (a point off the route's pavement), the last point still off it
  const edge = (p, q) => { if (rd(q[0], q[1]) >= cut) return q; let lo = 0, hi = 1; if (rd(p[0], p[1]) < cut) return null;
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; rd(p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m) >= cut ? lo = m : hi = m; } return [p[0] + (q[0] - p[0]) * lo, p[1] + (q[1] - p[1]) * lo]; };
  const kerbC = col(ZHS.kerbCol), railC = col(ZHS.railCol);
  const quad = (kind, a, b, c2, d) => { zhFlat(paveAcc, kind, a, b, c2); zhFlat(paveAcc, kind, a, c2, d); };
  const cquad = (a, b, c2, d, cc) => { const B = getB(a[0], a[2]), up = (b[2] - a[2]) * (c2[0] - a[0]) - (b[0] - a[0]) * (c2[2] - a[2]); up >= 0 ? zhQuad(B, a, b, c2, d, cc) : zhQuad(B, a, d, c2, b, cc); };
  // a polyline resampled every ZHS.step m, with its mitred normals (n, scaled for the bend's angle)
  const dense = (l) => { const P = [l[0]]; for (let k = 0; k + 1 < l.length; k++) { const a = l[k], b = l[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue; const n = Math.max(1, Math.ceil(L / ZHS.step)); for (let q = 1; q <= n; q++) P.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); } return P; };
  const normals = (P) => P.map((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[i], d = P[Math.min(i + 1, P.length - 1)];
    const u1 = norm2(b[0] - a[0], b[1] - a[1]) || norm2(d[0] - b[0], d[1] - b[1]), u2 = norm2(d[0] - b[0], d[1] - b[1]) || u1, t = norm2(u1[0] + u2[0], u1[1] + u2[1]) || u1, k = 1 / Math.max(0.5, t[0] * u1[0] + t[1] * u1[1]); return [-t[1] * k, t[0] * k]; });
  const norm2 = (x, z) => { const l = Math.hypot(x, z); return l > 1e-6 ? [x / l, z / l] : null; };
  D.L.forEach(([w, l], id) => {
    const P = dense(l); if (P.length < 2) return; const Nn = normals(P), hw = w / 2;
    // each vertex's two edge points, pulled back off Rämistrasse's pavement (so a mouth ends flush with it)
    const E = P.map((p, i) => [-1, 1].map(sd => edge(p, [p[0] + Nn[i][0] * hw * sd, p[1] + Nn[i][1] * hw * sd])));
    const ok = (i) => E[i][0] && E[i][1], own = (i, s2) => E[i][s2] && Math.hypot(E[i][s2][0] - P[i][0], E[i][s2][1] - P[i][1]) > hw * Math.hypot(Nn[i][0], Nn[i][1]) - 0.01; // not pulled back
    for (let i = 0; i + 1 < P.length; i++) {
      if (!ok(i) && !ok(i + 1) || skip((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)) continue; // a street not drawn (the start's park)
      // the asphalt: where only one end is off the pavement, the edge points of the other run along the pavement's back edge
      const pt = (i2, s2) => { const e = E[i2][s2] || edge(E[i2 === i ? i + 1 : i][s2] || P[i2 === i ? i + 1 : i], [P[i2][0] + Nn[i2][0] * hw * (s2 ? 1 : -1), P[i2][1] + Nn[i2][1] * hw * (s2 ? 1 : -1)]); return e; };
      const a = pt(i, 0), b = pt(i, 1), c2 = pt(i + 1, 1), d = pt(i + 1, 0); if (!a || !b || !c2 || !d) continue;
      const y = (q) => [q[0], sy(q[0], q[1]), q[1]];
      quad('asphalt', y(a), y(b), y(c2), y(d));
      // a kerb and a pavement each side, where they aren't in another street, on Rämistrasse's pavement or in the water
      for (const [s2, sd] of [[0, -1], [1, 1]]) {
        if (!own(i, s2) || !own(i + 1, s2)) continue; // a kerb only along the street's own edge, never along a mouth's
        const e0 = E[i][s2], e1 = E[i + 1][s2], o = (q, i2, m) => [q[0] + Nn[i2][0] * m * sd, q[1] + Nn[i2][1] * m * sd];
        const k0 = o(e0, i, ZHS.kerb), k1 = o(e1, i + 1, ZHS.kerb), mx = (k0[0] + k1[0]) / 2, mz = (k0[1] + k1[1]) / 2;
        if (inStreet(mx, mz, id, -0.05) || rd(mx, mz) < cut + 0.3 || wet(mx, mz)) continue;
        const ky = (q) => [q[0], sy(q[0], q[1]) + 0.07, q[1]];
        cquad(ky(e0), ky(e1), ky(k1), ky(k0), kerbC);
        cquad(y(e0), y(e1), ky(e1), ky(e0), kerbC); // the kerb's face
        const w0 = o(k0, i, ZHS.walk), w1 = o(k1, i + 1, ZHS.walk), wx = (w0[0] + w1[0]) / 2, wz = (w0[1] + w1[1]) / 2;
        if (inStreet(wx, wz, id, -0.05) || rd(wx, wz) < cut || wet(wx, wz) || zhIn(wx, wz, HGP) || pbDist(wx, wz) < 3 || inPark(wx, wz)) continue;
        quad('paving', ky(k0), ky(k1), ky(w1), ky(w0));
      }
    }
  });
  // the tram tracks where lines cross the route: two rails each, only where they run in a street
  for (const line of D.T) for (const off of [-0.72, 0.72]) {
    const P = dense(line); if (P.length < 2) continue; const Nn = normals(P).map(n => { const l = Math.hypot(n[0], n[1]) || 1; return [n[0] / l, n[1] / l]; });
    const R2 = P.map((p, i) => [p[0] + Nn[i][0] * off, p[1] + Nn[i][1] * off]);
    for (let i = 0; i + 1 < R2.length; i++) {
      const a = R2[i], b = R2[i + 1], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (!inStreet(mx, mz, -1, -0.4) || rd(mx, mz) < half + 1) continue;
      const h = ZHS.rail / 2, y = (q, s3) => [q[0] + Nn[i][0] * h * s3, sy(q[0], q[1]) + 0.012, q[1] + Nn[i][1] * h * s3];
      cquad(y(a, -1), y(b, -1), y(b, 1), y(a, 1), railC);
    }
  }
}
// raw triangles into a scenery batch: tri(batch, a, b, c, colour), each point [x, y, z]
function zhTri(B, a, b, c, cl) { B.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let k = 0; k < 3; k++) B.c.push(cl.r, cl.g, cl.b); }
function zhQuad(B, a, b, c, d, cl) { zhTri(B, a, b, c, cl); zhTri(B, a, c, d, cl); }
const zhArea = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const zhIn = (x, z, pl) => { let c = false; for (let k = 0, m = pl.length - 1; k < pl.length; m = k++) { const [xa, za] = pl[k], [xb, zb] = pl[m]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
// the tightest box round a footprint (its yaw, size and centre), tried along each edge
function zhOBB(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), s = Math.sin(yaw), c = Math.cos(yaw);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of p) { const u = q[0] * s + q[1] * c, v = q[0] * c - q[1] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; best = { A, yaw, len: u1 - u0, wid: v1 - v0, x: um * s + vm * c, z: um * c - vm * s }; }
  }
  return best;
}
// a building's look from what it is: Stadt Zürich's kind, how tall, how much of its roof is flat; R its own random
function zhStyle(art, hMax, flat, R) {
  const pick = (a) => a[Math.floor(R() * a.length)];
  if (/BB07|EO13|EO08|EO03/.test(art) && hMax < 7.5) return { wall: R() < 0.6 ? 'blank' : 'plank', gf: null, tint: pick(CITY.plaster), roof: flat > 0.5 ? 'flat' : 'tile', roofTint: pick(flat > 0.5 ? CITY.flat : CITY.tile), shops: 0 };
  const shops = /BB04|BB06/.test(art) ? 0.9 : art === 'BB01' ? 0.6 : 0.2;
  if (flat > 0.6) { const wall = hMax > 14 && R() < 0.35 ? 'glass' : pick(['post', 'ribbon', 'post', 'ribbon', 'old_b']); const green = R() < 0.15;
    return { wall, plinth: wall === 'glass' || wall === 'ribbon' ? 'lobby' : 'plinth', gf: 'auto', tint: pick(wall === 'old_b' ? CITY.plaster : CITY.modern), roof: green ? 'green' : 'flat', roofTint: green ? '#ffffff' : pick(CITY.flat), shops }; }
  if (art === 'BB00') { const cu = R() < 0.25; return { wall: 'sand', plinth: 'plinth', gf: 'auto', tint: pick(CITY.sandstone), roof: cu ? 'copper' : 'tile', roofTint: pick(cu ? CITY.copper : CITY.tile), shops }; }
  const wall = pick(['old_a', 'old_a', 'old_b', 'old_b', 'sand', 'post']);
  return { wall, plinth: 'plinth', gf: 'auto', tint: pick(wall === 'sand' ? CITY.sandstone : CITY.plaster), roof: 'tile', roofTint: pick(CITY.tile), shops };
}

LANDMARKS.zurich = (c) => {
  const { st, R, N, H, half, gy, getB, W } = c, T = flTools(c), Y = st.Y, D = ZH_DATA, M = new CityMesh();
  const sI = (s) => clamp(Math.round(s / DS), 0, N - 1), cl = (h) => col(h), rd = (x, z) => st.roadDist(x, z);
  const blocked = (x, z) => ZHL.clear.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  const gyMin = (p) => Math.min(...p.map(q => gy(q[0], q[1])));
  // autumn: every tree planted here drops its leaves round its foot (zhLeaves; put back at the end)
  const LF = zhLeaves(c, T), addTree0 = c.addTree; c.addTree = (x, z, s, kind) => { zhTree(c, dkMute(() => addTree0(x, z, s, kind))); LF.tree(x, z, s); };
  // its street lamps: a pole and a lantern (the Blender models)
  const lamp0 = T.lamp; T.lamp = (x, z, h, y) => zhMap(c, dkMute(() => lamp0(x, z, h, y)), [[P.cyl5, null, 'lampPole', () => null], [P.box, null, 'lampHead', () => null]]);
  /* one paved (or grass) surface over the cells where inside(x, z) holds: a grid following the ground at every vertex,
     one texture per kind, all of a kind in one mesh (paveFlush), so a square reads as a square and never flickers */
  const paveAcc = {};
  const pave = (inside, x0, z0, x1, z1, kind, lift = 0.1, cell = 2, reach = 0) => {
    const A = paveAcc[kind] || (paveAcc[kind] = { pos: [], uv: [] }), pos = A.pos, uv = A.uv, v = (x, z) => { pos.push(x, gy(x, z) + lift, z); uv.push(x / 7, z / 7); };
    // a cell's corners decide which of its triangles go in, so an edge runs diagonally across a cell instead of in steps
    const ok = (x, z) => inside(x, z) && rd(x, z) >= half + 2.8, occ = []; // claimed after the loop: inside() may ask occFree
    for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
      if (reach && rd(x + cell / 2, z + cell / 2) > reach + cell) continue; // a band along the road: skip the cells far from it
      const x2 = x + cell, z2 = z + cell, a = ok(x, z), b = ok(x, z2), cc = ok(x2, z2), d = ok(x2, z);
      if (!(a || b || cc || d)) continue;
      const An = (a && b && cc) + (a && cc && d), Bn = (a && b && d) + (b && cc && d);
      if (An >= Bn) { if (a && b && cc) { v(x, z); v(x, z2); v(x2, z2); } if (a && cc && d) { v(x, z); v(x2, z2); v(x2, z); } }
      else { if (a && b && d) { v(x, z); v(x, z2); v(x2, z); } if (b && cc && d) { v(x, z2); v(x2, z2); v(x2, z); } }
      if (An || Bn) occ.push(x + cell / 2, z + cell / 2);
    }
    for (let i = 0; i < occ.length; i += 2) c.occAdd(occ[i], occ[i + 1], cell * 0.6);
  };
  const paveFlush = () => { for (const [kind, A] of Object.entries(paveAcc)) { if (!A.pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, zhGroundMat(kind)); m.receiveShadow = true; W.group.add(m); } };
  // the Polybahn: a straight, steep line from its station at Central up to the Polyterrasse, over the road on a truss
  const PB = ZH.polybahn, pbAt = (t) => [lerp(PB.a[0], PB.b[0], t), lerp(PB.a[1], PB.b[1], t), lerp(PB.a[2], PB.b[2], t)];
  const pbDist = (x, z) => { const dx = PB.b[0] - PB.a[0], dz = PB.b[1] - PB.a[1], L2 = dx * dx + dz * dz, t = clamp(((x - PB.a[0]) * dx + (z - PB.a[1]) * dz) / L2, 0, 1); return Math.hypot(x - PB.a[0] - t * dx, z - PB.a[1] - t * dz); };
  // the ETH main building's frame: u across it (its front at -u), v along it
  const hg = ZH.hg, ex = [Math.cos(hg.ry), -Math.sin(hg.ry)], ez = [Math.sin(hg.ry), Math.cos(hg.ry)];
  const hgW = (u, v) => [hg.x + u * ex[0] + v * ez[0], hg.z + u * ex[1] + v * ez[1]], hgL = (x, z) => [(x - hg.x) * ex[0] + (z - hg.z) * ex[1], (x - hg.x) * ez[0] + (z - hg.z) * ez[1]];
  const HGP = [[-ETH.W / 2 - 4, -ETH.L / 2 - 3], [ETH.W / 2 + 3, -ETH.L / 2 - 3], [ETH.W / 2 + 3, ETH.L / 2 + 3], [-ETH.W / 2 - 4, ETH.L / 2 + 3]].map(([u, v]) => hgW(u, v));
  // its forecourt (paved, people, flags) and the park on the hillside south of it (kept green: no houses)
  const inCourt = (x, z) => { const [u, v] = hgL(x, z); return u > -ETH.W / 2 - 34 && u < -ETH.W / 2 + 1 && Math.abs(v) < ETH.L / 2 + 6; };
  const inPark = (x, z) => { const [u, v] = hgL(x, z); return u > -ETH.W / 2 - 30 && u < ETH.W / 2 + 30 && v > ETH.L / 2 + 3 && v < ETH.L / 2 + 70; };
  const fronts = []; // shop and café fronts facing the road: awnings, café terraces
  // a flat roof's coping along its outer edge (a, b: [x, y, z]), just inside the wall
  const parapet = (a, b, nx, nz) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), x = (a[0] + b[0]) / 2 - nx * 0.15, z = (a[2] + b[2]) / 2 - nz * 0.15; T.add(P.box, x, (a[1] + b[1]) / 2 - 0.1, z, Math.atan2(b[0] - a[0], b[2] - a[2]), 0.35, 0.65, L + 0.3, '#d6d2c8'); };

  /* ---- the ETH main building (buildETH in c8_eth): on its real line, its front (the rotunda, the dome) along the road
     below the hard right, behind a paved forecourt; its wings are walls for a car that leaves the road. No camera turn:
     the follow camera keeps its distance ---- */
  {
    const e = buildETH(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => hgW(a * ETH.W / 2, b * ETH.L / 2));
    e.group.position.set(hg.x, Math.min(...corners.map(q => gy(q[0], q[1]))) - 0.3, hg.z); e.group.rotation.y = hg.ry; W.group.add(e.group);
    for (const b of e.colliders) { const [x, z] = hgW(b.x, b.z); c.addBox(x, z, b.hx, b.hz, hg.ry, 'house'); }
    for (let u = -ETH.W / 2 - 4; u <= ETH.W / 2; u += 4) for (let v = -ETH.L / 2; v <= ETH.L / 2; v += 4) c.occAdd(...hgW(u, v), 2.9);
    ZH.domeAt = hgW(-ETH.W / 2 + ETH.recess, 0);
  }
  /* ---- the Polyterrasse: paved terraces either side of the road, a balustrade over the city, lamps, flags, people ---- */
  {
    const p = D.MM, xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    pave((x, z) => zhIn(x, z, p) && !zhIn(x, z, HGP) && pbDist(x, z) > 3, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), 'paving', 0.12);
    { const q = [[-ETH.W / 2 - 40, -ETH.L / 2 - 8], [-ETH.W / 2 + 2, ETH.L / 2 + 8]], cs = [hgW(q[0][0], q[0][1]), hgW(q[1][0], q[0][1]), hgW(q[1][0], q[1][1]), hgW(q[0][0], q[1][1])];
      pave((x, z) => inCourt(x, z) && pbDist(x, z) > 3, Math.min(...cs.map(a => a[0])), Math.min(...cs.map(a => a[1])), Math.max(...cs.map(a => a[0])), Math.max(...cs.map(a => a[1])), 'paving', 0.12); }
    zhMap(c, dkMute(() => { for (let i = sI(ZH.apex + 8); i < sI(ZH.dome + 50); i++) { if (i % 9 === 0) continue; const [x, z] = st.posAt(i, 1, half + 3); T.add(P.box, x, gy(x, z), z, H[i], 0.4, 1.0, DS * 1.02, '#ece6d8'); if (i % 4 === 0) T.add(P.box, x, gy(x, z), z, H[i], 0.55, 1.25, 0.55, '#e2d8c4'); } }), [[P.box, (q) => q[0] < 0.5, 'balustrade', () => null], [P.box, null, 'pillar', () => null]]);
    for (let q = 0; q < 5; q++) { const k = sI(ZH.apex + 10 + q * 12), [x, z] = st.posAt(k, 1, half + 5); T.lamp(x, z, 5); }
    c.crowd(sI(ZH.dome), 1, half + 4, half + 14, 16, 16);
    // flags: the Swiss and Zürich's on the terrace and before the dome
    const flag = (x, z, kind) => zhMap(c, dkMute(() => flag0(x, z, kind)), [[P.cyl5, null, 'flagpole', () => null], [P.box, (q) => zhNear(q[1], 1.8) && zhNear(q[0], 1.8), kind === 'ch' ? 'flagCH' : 'flagZH', () => null], [P.box, null, null]]);
    const flag0 = (x, z, kind) => { const y = gy(x, z); T.add(P.cyl5, x, y, z, 0, 0.07, 9, 0.07, '#d8d8d4'); if (kind === 'ch') { T.add(P.box, x + 0.9, y + 7.4, z, 0, 1.8, 1.8, 0.04, ZHC.red); T.add(P.box, x + 0.9, y + 8.1, z + 0.03, 0, 1.1, 0.35, 0.03, '#ffffff'); T.add(P.box, x + 0.9, y + 7.75, z + 0.03, 0, 0.35, 1.1, 0.03, '#ffffff'); } else { T.add(P.box, x + 0.9, y + 7.4, z, 0, 1.8, 1.8, 0.04, '#ffffff'); T.add(P.box, x + 0.9, y + 7.4, z + 0.03, 0, 1.8, 0.9, 0.03, '#1f6fc0', 0, 0, 0.78); } c.occAdd(x, z, 0.8); };
    for (const [s, kd] of [[ZH.dome - 6, 'ch'], [ZH.dome + 6, 'zh']]) { const [x, z] = st.posAt(sI(s), 1, half + 8); flag(x, z, kd); }
    for (const [v, kd] of [[-14, 'ch'], [14, 'zh'], [-30, 'zh'], [30, 'ch']]) { const [x, z] = hgW(-ETH.W / 2 - 9, v); if (rd(x, z) > half + 4) flag(x, z, kd); }
    ZH.flag = flag;
    // lamps and benches round the forecourt; people crossing it
    for (let v = -ETH.L / 2; v <= ETH.L / 2; v += 15) { const [x, z] = hgW(-ETH.W / 2 - 8, v); if (c.occFree(x, z, 0.6) && rd(x, z) > half + 3) T.lamp(x, z, 5); }
    for (let k = 0; k < 26; k++) { const [x, z] = hgW(R.range(-ETH.W / 2 - 30, -ETH.W / 2 - 4), R.range(-ETH.L / 2, ETH.L / 2)), p = st.project(x, z), d = rd(x, z); if (p && d > half + 3) c.crowd(p.i, p.lat > 0 ? 1 : -1, d - 0.5, d + 0.5, 1, 1); }
  }
  /* ---- the Polybahn: its viaduct of steel trusses on piers from Central up to the Polyterrasse, over the road; the
     stations at both ends (the red car runs on it: SETPIECES.zhTrams) ---- */
  {
    const L = Math.hypot(PB.b[0] - PB.a[0], PB.b[1] - PB.a[1]), yaw = Math.atan2(PB.b[0] - PB.a[0], PB.b[1] - PB.a[1]), n = Math.ceil(L / 2.5), steel = '#7d8486', slope = (PB.b[2] - PB.a[2]) / L;
    const side = (t, v) => { const [x, z, y] = pbAt(t); return [x + Math.cos(yaw) * v, z - Math.sin(yaw) * v, y]; };
    zhMap(c, dkMute(() => { for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, [x0, z0, y0] = pbAt(t0), [x1, z1, y1] = pbAt(t1), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = (y0 + y1) / 2, g = gy(mx, mz), seg = L / n;
      // the deck, its rails, the trusses either side (chords, posts, diagonals) where it stands clear of the ground
      T.add(P.box, mx, my - 0.5, mz, yaw, 3.0, 0.4, seg * 1.02, '#5f6466', 0, -Math.atan(slope));
      for (const v of [-0.6, 0.6]) { const [rx, rz] = side((t0 + t1) / 2, v); T.add(P.box, rx, my - 0.1, rz, yaw, 0.09, 0.1, seg * 1.02, ZHC.rail, 0, -Math.atan(slope)); }
      if (my - g > 1.6) for (const v of [-1.55, 1.55]) {
        const [sx, sz] = side((t0 + t1) / 2, v); T.add(P.box, sx, my + 1.2, sz, yaw, 0.12, 0.12, seg * 1.02, steel, 0, -Math.atan(slope)); T.add(P.box, sx, my - 0.45, sz, yaw, 0.14, 0.18, seg * 1.02, steel, 0, -Math.atan(slope));
        const [px, pz] = side(t0, v); T.add(P.box, px, y0 - 0.4, pz, yaw, 0.1, 1.7, 0.1, steel); T.add(P.box, sx, my - 0.35, sz, yaw, 0.08, 1.9, 0.08, steel, 0, (k % 2 ? 1 : -1) * 0.95 - Math.atan(slope));
      }
      // piers to the ground, never on the road
      if (k % 4 === 0 && my - g > 2 && rd(mx, mz) > half + 3) { T.add(P.box, mx, g - 0.3, mz, yaw, 2.2, my - 0.6 - g + 0.3, 1.0, '#8a8d8f'); c.addBox(mx, mz, 1.1, 0.5, yaw, 'wall'); }
      if (my - g < 1.6) c.addBox(mx, mz, 1.6, seg / 2, yaw, 'wall');
      c.occAdd(mx, mz, 2.6);
    } }), [[P.box, (q) => zhNear(q[0], 3.0), 'pbDeck', () => null], [P.box, (q) => zhNear(q[0], 0.09), true], [P.box, (q) => q[2] > 1, 'girder', () => null],
      [P.box, (q) => q[0] < 0.11, 'post', () => null], [P.box, (q) => zhNear(q[0], 2.2), 'pbPier', () => null]]);
    // the stations: a small hall at Central, a pavilion on the terrace, both with the red name board
    zhMap(c, dkMute(() => { for (const [t, top] of [[0, false], [1, true]]) {
      const [x, z, y] = pbAt(t), u = top ? 4 : -4, [hx, hz] = [x + Math.sin(yaw) * u, z + Math.cos(yaw) * u], hy = top ? y - 0.6 : gy(hx, hz) - 0.3;
      T.add(P.box, hx, hy, hz, yaw, 7, 4.2, 8, '#e8e2d4'); getB(hx, hz).add(P.roof, mkMat(hx, hy + 4.2, hz, yaw, 8, 1.6, 9), cl('#5f6466'), 0, R.f);
      if (top) T.add(P.box, hx, gy(hx, hz) - 0.3, hz, yaw, 6, hy - gy(hx, hz) + 0.3, 7, '#c9c2b4');
      T.sign(hx + Math.cos(yaw) * 3.6, hz - Math.sin(yaw) * 3.6, yaw + Math.PI / 2, 4, 0.8, 'POLYBAHN', { bg: '#d8282a', fg: '#ffffff', y: hy, lift: 4.6, posts: false, weight: 600 });
      c.addBox(hx, hz, 3.6, 4.2, yaw, 'house'); c.occAdd(hx, hz, 6);
    } }), [[P.box, (q) => zhNear(q[0], 7), 'pbStation', () => null], [P.roof, null, 'pbRoof', () => null], [P.box, null, true]]);
  }
  /* ---- the opera on Sechseläutenplatz at Bellevue (buildOpera in c8_eth), its front to the square and the road ---- */
  {
    const o = ZHL.opera, at = (u, v) => [o.x + Math.sin(o.yaw) * u + Math.cos(o.yaw) * v, o.z + Math.cos(o.yaw) * u - Math.sin(o.yaw) * v], g = gy(o.x, o.z);
    const op = buildOpera(o.w, o.d); op.group.position.set(o.x, g - 0.2, o.z); op.group.rotation.y = o.yaw - Math.PI / 2; W.group.add(op.group);
    const fu = -o.d / 2 - 0.2, ry = o.yaw - Math.PI / 2;
    for (const b of op.colliders) c.addBox(o.x + b.x * Math.cos(ry) + b.z * Math.sin(ry), o.z - b.x * Math.sin(ry) + b.z * Math.cos(ry), b.hx, b.hz, ry, 'house');
    for (let u = -o.d / 2 - 6; u <= o.d / 2; u += 4) for (let v = -o.w / 2; v <= o.w / 2; v += 4) c.occAdd(...at(u, v), 2.9);
    { const [x, z] = at(fu - 7, o.w * 0.36); T.sign(x, z, o.yaw, 7, 1.0, 'OPERNHAUS', { bg: '#f7f2e8', fg: '#4a3a2a', lift: 1.6, weight: 500 }); }
    // the square between it and the road, people on it
    { const sy = Math.sin(o.yaw), cy = Math.cos(o.yaw), inSq = (x, z) => { const u = (x - o.x) * sy + (z - o.z) * cy, v = (x - o.x) * cy - (z - o.z) * sy; return u > -o.d / 2 - 30 && u < -o.d / 2 - 0.5 && Math.abs(v) < o.w / 2 + 10; };
      pave(inSq, o.x - 70, o.z - 70, o.x + 70, o.z + 70, 'paving', 0.12); }
    c.crowd(sI(ZH.bell - 30), -1, half + 3, half + 12, 14, 18);
  }
  /* ---- the university: its tower over the lane through it ---- */
  const house = (corners, h, st2, o = {}) => { // a block on a footprint: a hip roof over a compact one, else flat
    const p = corners, ob = zhOBB(p), fill = Math.abs(zhArea(p)) / ob.A, base = o.base != null ? o.base : gyMin(p), y1 = base + h;
    const faces = st2.roof !== 'flat' && st2.roof !== 'green' && fill > 0.78 ? (ob.len >= ob.wid ? cityHipRoof(ob.x, ob.z, ob.yaw, ob.len, ob.wid, y1, Math.min(7, ob.wid * 0.36)) : cityHipRoof(ob.x, ob.z, ob.yaw + Math.PI / 2, ob.wid, ob.len, y1, Math.min(7, ob.len * 0.36)))
      : [[(zhArea(p) > 0 ? p : p.slice().reverse()).map(q => [q[0], y1, q[1]])]];
    fronts.push(...cityBuilding(M, faces, Object.assign({ base, rd, R, c, parapet }, st2)));
    for (let gx = ob.x - ob.len; gx <= ob.x + ob.len; gx += 3) for (let gz = ob.z - ob.len; gz <= ob.z + ob.len; gz += 3) if (zhIn(gx, gz, p)) c.occAdd(gx, gz, 2.2);
    for (const q of p) c.occAdd(q[0], q[1], 1.2);
    return { base, y1, ob };
  };
  {
    const { x, z } = ZHL.kol, g = gy(x, z);
    house([[x - 30, z - 10], [x + 32, z - 10], [x + 32, z + 8], [x - 30, z + 8]], 17, { wall: 'sand', plinth: 'plinth', gf: 'plinth', tint: '#e8dcc6', roof: 'tile', roofTint: '#8a4e3c', shops: 0 });
    zhMap(c, dkMute(() => { T.add(P.box, x + 2, g - 0.5, z - 2, 0.1, 12, 58, 12, '#d6c8aa'); for (let f = 0; f < 12; f++) for (const u of [-3, 0, 3]) T.add(P.box, x + 2 + u, g + 18 + f * 3.3, z - 2 + 6.05, 0.1, 1.0, 1.6, 0.05, ZHC.win);
    T.add(P.box, x + 2, g + 57.5, z - 2, 0.1, 13, 1.2, 13, '#e2d4b4'); T.add(P.cone7c, x + 2, g + 58.7, z - 2, 0.9, 9.6, 7, 9.6, ZHC.copper); }), [[P.box, (q) => zhNear(q[1], 58), 'uniTower', () => null], [P.box, null, null], [P.cone7c, null, null]]); c.addBox(x + 2, z - 2, 6, 6, 0.1, 'house');
    const k = sI(ZH.conn + 90), [sx, sz] = st.posAt(k, 1, half + 3); T.sign(sx, sz, T.face(k, 1), 5, 0.9, 'UNIVERSITÄT ZÜRICH', { bg: '#1f3f6f', fg: '#ffffff', lift: 2.4, weight: 600 });
  }
  /* ---- tram stops: shelters at Kunsthaus, the Kantonsschule and Bellevue, the blue VBZ sign ---- */
  for (const [s, name] of [[ZH.heim - 40, 'Kunsthaus'], [ZH.kanti + 30, 'Kantonsschule'], [ZH.bell - 70, 'Bellevue']]) for (const side of [1, -1]) {
    const k = sI(s + side * 6), [x, z] = st.posAt(k, side, half + 2.0), yaw = T.face(k, side), y = gy(x, z);
    dkMute(() => { T.add(P.box, x, y + 2.5, z, yaw, 7, 0.15, 1.8, '#d8dcdc'); for (const v of [-3.2, 3.2]) { const [px, pz] = T.at(x, z, yaw, -0.6, v); T.add(P.cyl5, px, y, pz, 0, 0.07, 2.5, 0.07, '#5a5c60'); }
    { const [bx, bz] = T.at(x, z, yaw, -0.85, 0); T.add(P.box, bx, y + 0.3, bz, yaw, 6.4, 1.9, 0.06, '#9fc4d0'); } }); zhPut(getB(x, z), 'shelter', zhOn(c, mkMat(x, y, z, yaw)));
    if (side > 0) { const [sx, sz] = T.at(x, z, yaw, 0.5, 4.2); T.sign(sx, sz, yaw, 1.6, 0.5, name, { bg: ZHC.blue, fg: '#ffffff', lift: 2.6 }); }
    { const [mx, mz] = T.at(x, z, yaw, -0.3, -4.6); zhMap(c, dkMute(() => { T.add(P.box, mx, y, mz, yaw, 0.5, 1.6, 0.35, ZHC.blue); T.add(P.box, mx, y + 1.0, mz + 0.0, yaw, 0.52, 0.4, 0.36, '#e8eef2'); }), [[P.box, (q) => zhNear(q[1], 1.6), 'ticketMachine', () => null], [P.box, null, null]], 0, true); } // the ticket machine
    c.crowd(k, side, half + 1.2, half + 2.6, 4, 4);
    c.occAdd(x, z, 3.6);
  }

  /* ---- the city from Stadt Zürich's 3D model: real roofs (hips, gables, dormers, towers), walls down to the ground
     from their edges; never on the road, the ETH's place, the Polybahn or a hand-built landmark ---- */
  const Z3 = ZH_3D;
  for (const [ak, id, x0, z0, V, F] of Z3.B) {
    const n = V.length / 3, px = (i) => x0 + V[i * 3] / 10, pz = (i) => z0 + V[i * 3 + 2] / 10;
    let cx = 0, cz = 0, hMax = 0; for (let i = 0; i < n; i++) { cx += px(i); cz += pz(i); hMax = Math.max(hMax, V[i * 3 + 1] / 10); } cx /= n; cz /= n;
    if (blocked(cx, cz)) continue;
    let bad = false; for (let i = 0; i < n && !bad; i++) { const x = px(i), z = pz(i); if (rd(x, z) < half + 2.4 || zhIn(x, z, HGP) || pbDist(x, z) < 5 || inCourt(x, z)) bad = true; }
    if (bad) continue;
    // the ground: the lowest under it, unless that would bury its uphill side (the game's slopes aren't the city's)
    let gLo = 1e9, gHi = -1e9; for (let i = 0; i < n; i++) { const g = gy(px(i), pz(i)); gLo = Math.min(gLo, g); gHi = Math.max(gHi, g); }
    const rings = F.map(f => (Array.isArray(f[0]) ? f : [f])), eaveMin = Math.min(...rings.map(r => Math.min(...r[0].map(i => V[i * 3 + 1] / 10))));
    const base = Math.max(gLo, gHi - Math.max(2.5, eaveMin * 0.45));
    // flat share of the roof (by plan area)
    let aF = 0, aA = 0; for (const r of rings) { const o = r[0], p2 = o.map(i => [px(i), pz(i)]), a = Math.abs(zhArea(p2)); let hy = 0; for (const i of o) hy = Math.max(hy, Math.abs(V[i * 3 + 1] - V[o[0] * 3 + 1])); aA += a; if (hy < 4) aF += a; }
    const Rb = mulberry32(id % 2147483647), sty = zhStyle(Z3.ARTS[ak], hMax, aA ? aF / aA : 1, Rb);
    const faces = rings.map(r => r.map(ring => ring.map(i => [px(i), base + V[i * 3 + 1] / 10, pz(i)])));
    fronts.push(...cityBuilding(M, faces, Object.assign({ base, rd, R: { f: Rb }, c, parapet }, sty)));
    // keep the scenery out of it
    for (const r of rings) { const p2 = r[0].map(i => [px(i), pz(i)]), xs = p2.map(q => q[0]), zs = p2.map(q => q[1]);
      for (let gx = Math.min(...xs); gx <= Math.max(...xs); gx += 2.5) for (let gz = Math.min(...zs); gz <= Math.max(...zs); gz += 2.5) if (zhIn(gx, gz, p2)) c.occAdd(gx, gz, 1.9);
      for (const q of p2) c.occAdd(q[0], q[1], 1.0); }
  }
  /* ---- beyond the model (Heimplatz down to Bellevue and the Quai): OpenStreetMap's footprints, a hip roof over a compact
     one, flat over the rest; Bellevue's tram shelter; a church tower; the Pfauen's and the Kunsthaus's names ---- */
  const cover = Z3.COVER;
  const heightOf = (lv, h, kind) => h > 0 ? h : lv > 0 ? lv * 3.3 + 1 : ({ church: 16, university: 17, school: 14, apartments: 15, residentia: 14, commercial: 15, office: 16, retail: 6, kiosk: 3.5, service: 4, transporta: 5, shed: 3, parking: 9, museum: 15, civic: 14, dormitory: 14, detached: 10, house: 11, religious: 14 })[kind] || 13;
  for (const [lv, h, shape, kind, name, p] of D.B) {
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
    if (/Pfauen|Kunsthaus Erw/.test(name)) {
      const k = st.nearestIdx(cx, cz, 2), side = st.project(cx, cz) && st.project(cx, cz).lat > 0 ? 1 : -1, [sx, sz] = st.posAt(k, side, half + 3.2);
      T.sign(sx, sz, T.face(k, side), /Pfauen/.test(name) ? 6.5 : 5.5, 1.0, /Pfauen/.test(name) ? 'SCHAUSPIELHAUS' : 'KUNSTHAUS', { bg: /Pfauen/.test(name) ? '#8a2a2a' : '#1f1f1f', fg: '#f6f2e8', lift: 3.2, weight: 600 });
    }
    if (zhIn(cx, cz, cover) || !c.occFree(cx, cz, 1)) continue; // Stadt Zürich's model has it
    if (blocked(cx, cz) || p.some(q => rd(q[0], q[1]) < half + 2.4 || zhIn(q[0], q[1], HGP) || pbDist(q[0], q[1]) < 5)) continue; // a hand-built landmark's place, or it would stand on the road
    if (kind === 'roof') { // a canopy (Bellevue's tram shelter): a thin roof on posts
      const y = gyMin(p) + 3.6, tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []), B = getB(cx, cz), rc = cl('#e8e6e0');
      for (const [i, j, k] of tri) { zhTri(B, [p[i][0], y, p[i][1]], [p[j][0], y, p[j][1]], [p[k][0], y, p[k][1]], rc); zhTri(B, [p[i][0], y + 0.25, p[i][1]], [p[k][0], y + 0.25, p[k][1]], [p[j][0], y + 0.25, p[j][1]], rc); }
      for (const q of p) if (R.chance(0.5)) { T.add(P.cyl5, q[0], gy(q[0], q[1]), q[1], 0, 0.12, 3.6, 0.12, '#5a5c60'); c.addCircle(q[0], q[1], 0.2, 'pole'); }
      continue;
    }
    const ht = heightOf(lv, h, kind), flat = shape === 'flat' || /office|retail|commercial|parking|industrial|sports/.test(kind) && shape !== 'hipped' && shape !== 'gabled';
    const Rb = mulberry32(Math.round(cx * 31 + cz * 17) >>> 0), sty = zhStyle(/church|university|civic|museum|school/.test(kind) ? 'BB00' : /retail|commercial/.test(kind) ? 'BB04' : 'BB01', ht, flat ? 1 : 0, Rb);
    if (/Rämi|Bellev/.test(name)) sty.shops = 0.9;
    if (/church|religious/.test(kind)) Object.assign(sty, { wall: 'blank', plinth: 'blank', gf: 'blank', tint: '#ece6da', roofTint: '#6f6a66' });
    const r = house(p, ht, sty);
    if (r && /church/.test(kind) && Math.abs(zhArea(p)) > 300) { const q = p[0], gx = gy(q[0], q[1]); zhMap(c, dkMute(() => { T.add(P.box, q[0], gx, q[1], r.ob.yaw, 6, ht + 14, 6, '#e6e0d4'); T.add(P.cone7c, q[0], gx + ht + 14, q[1], r.ob.yaw, 4.4, 9, 4.4, '#5f7f70'); }), [[P.box, null, 'churchTower', () => null], [P.cone7c, null, 'spire']]); c.addBox(q[0], q[1], 3, 3, r.ob.yaw, 'house'); }
  }

  /* ---- street fronts all along the route: wherever the city leaves a gap at the back of the pavement, houses wall to
     wall a few metres behind it (shop and café ground floors, shallower where a real building stands behind), so it
     reads as a city street; never across a side street's mouth, on the ETH's forecourt, the Polyterrasse, the
     Polybahn or a pocket park; the Kantonsschule's frontage stays half green ---- */
  const infill = (corners, near, h) => { const Rb = mulberry32(Math.round(corners[0][0] * 13 + corners[0][1] * 7) >>> 0), sty = zhStyle('BB01', 15, Rb() < 0.15 ? 1 : 0, Rb); if (!near) sty.shops = 0; house(corners, h || R.range(12, 18), sty); };
  // side streets: OpenStreetMap's street segments, less the route's own street (segments near it and running along it)
  const seg = D.L.flatMap(([w, l]) => l.slice(1).map((q, k) => [l[k], q, w / 2])).filter(([a, b]) => {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, k = st.nearestIdx(mx, mz, 2); if (k < 0 || rd(mx, mz) > ZH.court + 6) return true;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs(((b[0] - a[0]) * Math.sin(H[k]) + (b[1] - a[1]) * Math.cos(H[k])) / L) < 0.8; });
  const onStreet = (x, z, m = 0.5) => seg.some(([a, b, hw]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L2, 0, 1); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < hw + m; });
  const pockets = D.K.filter(pk => Math.abs(zhArea(pk)) < ZH.pocket), inPocket = (x, z) => pockets.some(pk => zhIn(x, z, pk));
  for (const side of [1, -1]) for (let m = 6; m < ZH.br0 - 20;) {
    if (Math.abs(m - ZH.apex) < 24) { m += 2; continue; } // the hard right below the ETH stays open
    const w = R.range(9, 15), i = (m + w / 2) / DS, set = R.range(1.2, 3.2), yaw = T.face(i, side); let placed = false;
    for (const d of [R.range(12, 15), 9.5, 7, 5.5]) {
      const lat = half + 2.7 + set + d / 2, [cx, cz] = st.posAt(i, side, lat), Q = [[-d / 2, -w / 2], [-d / 2, w / 2], [d / 2, w / 2], [d / 2, -w / 2]], corners = Q.map(([u, v]) => T.at(cx, cz, yaw, u, v));
      const probe = corners.concat([[cx, cz]], [[-d / 2, 0], [d / 2, 0], [0, -w / 2], [0, w / 2]].map(([u, v]) => T.at(cx, cz, yaw, u, v)));
      if (probe.some(([x, z]) => !c.occFree(x, z, 1.2) || rd(x, z) < half + 3.6 || T.wet(x, z) || zhIn(x, z, HGP) || inCourt(x, z) || zhIn(x, z, D.MM) || pbDist(x, z) < 3.5 || inPocket(x, z) || onStreet(x, z, 0.8))) continue;
      if (Math.abs(m - ZH.kanti) < 45 && R.chance(0.5)) break;
      infill(corners, true, R.range(12, 17)); placed = true; break;
    }
    m += placed ? w + R.range(0.2, 1.0) : 2;
  }
  /* ---- side streets (parked cars along them), parks, tram tracks at the junctions ---- */
  // the start's sides (Central's square and the streets round it, Hanno 2026-12-11: too many roads there, and on the
  // right one cut off from the road) are a park of trees: their streets are not drawn, and the park is planted at the end
  const [sx0, sz0] = st.posAt(0, 1, 0), sdx = Math.sin(H[0]), sdz = Math.cos(H[0]);
  const atStart = (x, z) => { const u = (x - sx0) * sdx + (z - sz0) * sdz, v = Math.abs((x - sx0) * sdz - (z - sz0) * sdx), q = ZH.park; return u > q[0] && u < q[1] && v > q[2] && v < q[3]; };
  const freed = new Set(), fkey = (x, z) => Math.round(x * 1000) + ',' + Math.round(z * 1000); // the ground its streets claimed (claimed still, as before: the park may use it)
  // the ground a street claims, piece by piece as it always has (so everything placed after it stands where it did);
  // the street itself is drawn by zhStreets
  const claim = (line, w, skipNear) => { for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue; const n = Math.max(1, Math.ceil(L / 4));
    for (let k = 0; k < n; k++) { const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n;
      if (skipNear && rd((x0 + x1) / 2, (z0 + z1) / 2) < half + skipNear) continue;
      if (w > 2) { c.occAdd((x0 + x1) / 2, (z0 + z1) / 2, w / 2); if (atStart((x0 + x1) / 2, (z0 + z1) / 2)) freed.add(fkey((x0 + x1) / 2, (z0 + z1) / 2)); } } } };
  zhStreets(c, { D, rd, half, paveAcc, HGP, pbDist, inPark, wet: T.wet, skip: atStart });
  for (const [w, line] of D.L) {
    claim(line, w, 1.2);
    // cars parked along both kerbs, a bicycle or a scooter between them
    for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let u = 3; u < L - 3; u += R.range(5.2, 7.5)) for (const sd of [1, -1]) { const x = a[0] + (b[0] - a[0]) * u / L + Math.cos(yaw) * sd * (w / 2 + 1.1), z = a[1] + (b[1] - a[1]) * u / L - Math.sin(yaw) * sd * (w / 2 + 1.1);
        if (rd(x, z) < half + 9 || !c.occFree(x, z, 2.2) || T.wet(x, z) || R.chance(0.25)) continue; R.chance(0.85) ? T.car(x, z, yaw + (R.chance(0.5) ? Math.PI : 0)) : zhBike(T, c, x, z, yaw + Math.PI / 2); } }
  }
  for (const pk of D.K) {
    const xs = pk.map(q => q[0]), zs = pk.map(q => q[1]), ok = (x, z) => zhIn(x, z, pk) && c.occFree(x, z, 1.2) && !zhIn(x, z, HGP) && pbDist(x, z) > 3;
    const trees = []; for (let x = Math.min(...xs); x < Math.max(...xs); x += 7) for (let z = Math.min(...zs); z < Math.max(...zs); z += 7) { const tx = x + R.range(0, 7), tz = z + R.range(0, 7); if (ok(tx, tz) && rd(tx, tz) > half + 4 && R.chance(0.45)) trees.push([tx, tz]); }
    pave(ok, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), 'grass', 0.1, 3);
    for (const [tx, tz] of trees) c.addTree(tx, tz, R.range(0.9, 1.4), 'tree');
  }

  /* ---- along the route: pavements and kerbs, crossings ---- */
  for (let i = 2; i < N - 2; i++) {
    if (st.gaps.some(g => i >= g.a - 1 && i < g.b + 1)) continue;
    for (const side of [1, -1]) {
      const [ax, az] = st.posAt(i, side, half + 0.15), [bx, bz] = st.posAt(i + 1, side, half + 0.15), [cx2, cz2] = st.posAt(i + 1, side, half + 2.7), [dx2, dz2] = st.posAt(i, side, half + 2.7), ya = Y[i] + 0.16, yb = Y[i + 1] + 0.16, B = getB(ax, az);
      const P1 = [ax, ya, az], P2 = [bx, yb, bz], P3 = [cx2, yb, cz2], P4 = [dx2, ya, dz2];
      zhFlat(paveAcc, 'paving', P1, P2, P3); zhFlat(paveAcc, 'paving', P1, P3, P4); // the paving's own slabs, one surface with the squares'
      const K1 = [ax, Y[i] + 0.03, az], K2 = [bx, Y[i + 1] + 0.03, bz]; if (side > 0) zhQuad(B, K1, K2, P2, P1, cl(ZHC.kerb)); else zhQuad(B, K1, P1, P2, K2, cl(ZHC.kerb));
      c.occAdd((ax + cx2) / 2, (az + cz2) / 2, 1.4);
    }
  }
  // zebra crossings where streets meet the route
  for (const s of [60, ZH.apex + 30, ZH.conn - 10, ZH.join + 10, ZH.kanti, ZH.heim - 20, ZH.heim + 30, 1360, ZH.bell - 40]) {
    const k = sI(s); for (let v = -half + 0.5; v < half; v += 1.0) { const [x, z] = st.posAt(k, 1, v); T.add(P.box, x, st.heightAt(x, z, k) + 0.005, z, H[k], 0.5, 0.02, 3.2, '#f2f2ee'); } // on the road's crown
  }

  /* ---- the tram line along Rämistrasse: rails in the road, the overhead line on poles ---- */
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i++) for (const lane of [1.6, -1.6]) for (const o of [-0.72, 0.72]) {
    const [ax, az] = st.posAt(i, 1, lane + o), [bx, bz] = st.posAt(i + 1, 1, lane + o); T.add(P.box, (ax + bx) / 2, (Y[i] + Y[i + 1]) / 2 + 0.05, (az + bz) / 2, H[i], 0.1, 0.04, DS * 1.03, ZHC.rail);
  }
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i += 16) {
    const y = Y[i], [mx, mz] = st.posAt(i, 1, 0);
    for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 1.2); dkMute(() => T.add(P.cyl5, x, gy(x, z) - 0.2, z, 0, 0.13, 8, 0.13, '#5a5c60')); zhPut(getB(x, z), 'tramPole', mkMat(x, gy(x, z) - 0.2, z, Math.atan2(mx - x, mz - z), 0.13, 8, 0.13)); c.addCircle(x, z, 0.2, 'pole'); c.occAdd(x, z, 0.6); } // its bracket to the road
    T.add(P.box, mx, y + 7.2, mz, H[i] + Math.PI / 2, 0.03, 0.03, 2 * half + 2.4, '#3a3836'); zhMap(c, dkMute(() => T.add(P.box, mx, y + 6.9, mz, H[i], 0.5, 0.25, 0.5, '#e8e4d8')), [[P.box, null, 'spanLamp', () => null]]); // span wire, a lamp on it
  }
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i += 2) for (const lane of [1.6, -1.6]) { const [ax, az] = st.posAt(i, 1, lane), [bx, bz] = st.posAt(i + 2, 1, lane); T.add(P.box, (ax + bx) / 2, (Y[i] + Y[i + 2]) / 2 + 6.8, (az + bz) / 2, H[i], 0.03, 0.03, DS * 2.05, '#3a3836'); }
  // street lamps off the tram line; spectators along the pavements
  for (let i = sI(30); i < sI(ZH.join); i += 14) { const side = (i / 14) % 2 ? 1 : -1, [x, z] = st.posAt(i, side, half + 2.2); if (c.occFree(x, z, 0.6)) T.lamp(x, z, 6.5); }
  for (let i = sI(20); i < sI(ZH.br0); i += 9) if (R.chance(0.85)) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 0.8, half + 2.4, R.int(2, 5), 6); // people out on the pavements

  /* ---- houses all the way round: wherever the city, the squares and the parks left an empty block within sight of the
     road, houses lined up along the street, their fronts to it (the hillside below the ETH stays a park) ---- */
  for (let i = sI(10); i < N - 4; i += 4) for (const side of [1, -1]) for (let d = half + 9; d < 72; d += 15) {
    const w = R.range(10, 16), dp = R.range(10, 14), [x, z] = st.posAt(i + R.range(-1, 1), side, d + dp / 2), yaw = T.face(i, side) + R.range(-0.05, 0.05);
    const corners = [[-dp / 2, -w / 2], [-dp / 2, w / 2], [dp / 2, w / 2], [dp / 2, -w / 2]].map(([u, v]) => T.at(x, z, yaw, u, v));
    if (corners.concat([[x, z]]).some(([px, pz]) => !c.occFree(px, pz, 1.4) || rd(px, pz) < half + 3 || T.wet(px, pz) || zhIn(px, pz, HGP) || pbDist(px, pz) < 4 || inPark(px, pz) || inCourt(px, pz))) continue;
    infill(corners, d < half + 12);
  }

  /* ---- the shop fronts: awnings over some; café terraces (tables, umbrellas, people at them) on the widest ---- */
  const Zt = zhTools(c, T), cafes = [];
  fronts.sort((a, b) => (b.kind === 'cafe') - (a.kind === 'cafe'));
  for (const f of fronts) {
    const L = f.L, mx = (f.a[0] + f.b[0]) / 2, mz = (f.a[1] + f.b[1]) / 2, k = st.nearestIdx(mx, mz, 2); if (k < 0) continue;
    // room in front of it: out to the kerb
    let room = 0; while (room < 9 && rd(mx + f.nx * (room + 0.5), mz + f.nz * (room + 0.5)) > half + 1.4) room += 0.5;
    const cafe = cafes.length < ZH.cafes && room >= 3.2 && L >= 7 && (f.kind === 'cafe' || R.chance(0.35)) && cafes.every(q => Math.abs(q - k) * DS > ZH.cafeGap);
    if (cafe || R.chance(0.6)) Zt.awning(f, cafe ? '#2f4a3a' : null);
    if (cafe) { cafes.push(k); Zt.terrace(f, Math.min(room - 0.6, 6)); }
    else if (room > 1.8 && R.chance(0.35)) { const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1]; for (let q = 0, n = R.int(2, 4); q < n; q++) { const u = R.range(0.15, 0.85), x = f.a[0] + dx * u + f.nx * 0.7, z = f.a[1] + dz * u + f.nz * 0.7; if (c.occFree(x, z, 0.4)) zhBike(T, c, x, z, Math.atan2(dx, dz) + R.range(-0.2, 0.2)); } } // bicycles against the shop front
  }

  /* ---- street furniture along the pavements: street trees in grates, benches, bins, bike racks, advertising columns,
     Zürich's drinking fountains, flower tubs ---- */
  for (let i = sI(12); i < N - 6; i += 3) for (const side of [1, -1]) {
    if (st.gaps.some(g => i >= g.a - 8 && i < g.b + 8)) continue;
    const r = R.f(), [x, z] = st.posAt(i + R.range(-0.5, 0.5), side, half + R.range(3.6, 5.2)), yaw = T.face(i, side);
    if (T.wet(x, z) || !c.occFree(x, z, 1.1)) continue;
    if (r < 0.16) Zt.streetTree(x, z);
    else if (r < 0.24) Zt.bench(x, z, yaw);
    else if (r < 0.3) Zt.bin(x, z);
    else if (r < 0.35) Zt.rack(x, z, yaw);
    else if (r < 0.37) Zt.column(x, z);
    else if (r < 0.39) Zt.fountain(x, z, yaw);
    else if (r < 0.45) Zt.tub(x, z);
    else if (r < 0.49) Zt.bollards(x, z, yaw);
  }
  // bicycles racked at the Polyterrasse and the university
  for (const [s, side] of [[ZH.dome + 30, 1], [ZH.conn + 60, -1], [ZH.join - 30, 1]]) { const k = sI(s); for (let q = 0; q < 14; q++) { const [x, z] = st.posAt(k + q * 0.4, side, half + 3.4); zhBike(T, c, x, z, H[k] + Math.PI / 2); } }

  /* ---- the forecourts: setts from the pavement back to the fronts (out to ZH.court from the road's centre, less on
     the inside of a tight bend), not across a side street's mouth, the water or the park ---- */
  {
    const A = paveAcc.cobble || (paveAcc.cobble = { pos: [], uv: [] });
    const d0 = half + 2.6, out = (i, side) => { let d = ZH.court; for (;;) { const [x, z] = st.posAt(i, side, d); if (rd(x, z) > d - 0.8 || d < d0 + 0.6) return d; d -= 0.5; } };
    const v = (x, y, z) => { A.pos.push(x, y, z); A.uv.push(x / 7, z / 7); };
    for (const side of [1, -1]) { let dPrev = out(2, side);
      for (let i = 2; i < N - 3; i++) {
        const dNext = out(i + 1, side), d1 = dPrev; dPrev = dNext;
        if (st.gaps.some(g => i >= g.a - 1 && i < g.b + 1) || d1 < d0 + 0.6 || dNext < d0 + 0.6) continue;
        const [ax, az] = st.posAt(i, side, d0), [bx, bz] = st.posAt(i + 1, side, d0), [cx2, cz2] = st.posAt(i + 1, side, dNext), [ex2, ez2] = st.posAt(i, side, d1), mx = (ax + cx2) / 2, mz = (az + cz2) / 2;
        if (T.wet(ex2, ez2) || T.wet(cx2, cz2) || inPark(mx, mz) || pbDist(mx, mz) < 2.5) continue;
        const mouth = onStreet(mx, mz); // a side street's mouth: setts under it (it covers them), no ground claimed, as before
        const [ax3, az3] = st.posAt(i, side, half + 2.7), [bx3, bz3] = st.posAt(i + 1, side, half + 2.7); // from the pavement's back edge, not under it
        const P1 = [ax3, Math.max(Y[i] + 0.14, gy(ax3, az3) + 0.1), az3], P2 = [bx3, Math.max(Y[i + 1] + 0.14, gy(bx3, bz3) + 0.1), bz3], P3 = [cx2, gy(cx2, cz2) + 0.1, cz2], P4 = [ex2, gy(ex2, ez2) + 0.1, ez2];
        for (const q of side > 0 ? [P1, P2, P3, P1, P3, P4] : [P1, P4, P3, P1, P3, P2]) v(...q);
        if (!mouth) c.occAdd(mx, mz, (d1 - d0) / 2 + 0.3);
      } }
  }

  /* ---- behind the start the road runs on ZH.lead m before the stage's first sample (c_world draws it on), and now so do
     its pavement, kerb and setts, from sample 2 where theirs begin (they stopped there, cut square). Looks only:
     nothing claimed ---- */
  {
    const [x0, z0] = st.posAt(0, 1, 0), dx = Math.sin(H[0]), dz = Math.cos(H[0]), at = (u, side, d) => [x0 + dx * u + dz * side * d, z0 + dz * u - dx * side * d];
    const yAt = (u) => u <= 0 ? Y[0] : Y[0] + (Y[2] - Y[0]) * u / (2 * DS);
    for (let u = -ZH.lead; u < 2 * DS - 1e-6; u += DS) for (const side of [1, -1]) {
      const u1 = Math.min(u + DS, 2 * DS), ya = yAt(u) + 0.16, yb = yAt(u1) + 0.16, pt = (uu, d, y) => { const [x, z] = at(uu, side, d); return [x, y, z]; };
      const P1 = pt(u, half + 0.15, ya), P2 = pt(u1, half + 0.15, yb), P3 = pt(u1, half + 2.7, yb), P4 = pt(u, half + 2.7, ya);
      zhFlat(paveAcc, 'paving', P1, P2, P3); zhFlat(paveAcc, 'paving', P1, P3, P4);
      const K1 = pt(u, half + 0.15, yAt(u) + 0.03), K2 = pt(u1, half + 0.15, yAt(u1) + 0.03), B = getB(K1[0], K1[2]);
      if (side > 0) zhQuad(B, K1, K2, P2, P1, cl(ZHC.kerb)); else zhQuad(B, K1, P1, P2, K2, cl(ZHC.kerb));
      const S = (uu, d) => { const [x, z] = at(uu, side, d); return [x, Math.max(yAt(uu) + 0.14, gy(x, z) + 0.1), z]; }, dd = ZH.court - 0.5, [mx, mz] = at((u + u1) / 2, side, dd);
      if (T.wet(mx, mz) || pbDist(mx, mz) < 2.5) continue;
      const Q1 = S(u, half + 2.7), Q2 = S(u1, half + 2.7), Q3 = S(u1, dd), Q4 = S(u, dd); zhFlat(paveAcc, 'cobble', Q1, Q2, Q3); zhFlat(paveAcc, 'cobble', Q1, Q3, Q4);
    }
  }

  /* ---- and every gap: gardens. Lawns (the ground), trees, hedges, shrubs, flower beds, a bench, a tree house of a shed
     here and there; nothing left bare within sight of the road ---- */
  jpFill(c, T, 70, 3.0, (x, z, w, d) => {
    if (w) return; const r = R.f();
    if (r < 0.34) c.addTree(x, z, R.range(0.9, 1.45), 'tree');
    else if (r < 0.4) c.addTree(x, z, R.range(0.8, 1.1), 'cypress');
    else if (r < 0.48) Zt.shrub(x, z);
    else if (r < 0.54) { zhMap(c, dkMute(() => T.add(P.box, x, gy(x, z), z, R.f() * 3, R.range(1.5, 3.5), R.range(0.8, 1.3), 0.8, R.pick(['#5f7f48', '#567a44', '#8a4a2e', '#9a7a3a']), 0.08)), [[P.box, null, 'hedge']], 0.06); c.occAdd(x, z, 1.4); } // a hedge: yew and box stay green, beech turns copper and brown
    else if (r < 0.6) Zt.flowers(x, z);
    else if (r < 0.62 && d > half + 10) Zt.bench(x, z, R.f() * TAU);
    else if (r < 0.64 && d > half + 14) { zhMap(c, dkMute(() => { T.add(P.box, x, gy(x, z) - 0.1, z, R.f() * 3, 2.2, 2.2, 2.6, '#b89a72', 0.05); T.add(P.roof, x, gy(x, z) + 2.1, z, R.f() * 3, 2.6, 0.9, 3.0, '#7f5e52'); }), [[P.box, null, 'shed'], [P.roof, null, null]], 0.05); c.occAdd(x, z, 2); } // a garden shed
    else c.occAdd(x, z, 1.3);
  });

  /* ---- out: the buildings in a few meshes of one material, the paving and the lawns; the leaves in the street ---- */
  for (const m of M.meshes()) W.group.add(m);
  paveFlush();
  // the start's park: trees close together where Central's streets were, on their own random numbers (R's methods
  // swapped, as the hairpin copses do), so nothing else on the map moves; its ground is free where only those
  // streets claimed it
  {
    const keep = { ...R }, PR = rngTools(mulberry32(7717)), q = ZH.park, out = [];
    const free = (x, z, r) => { for (const o of W.occ.query(x, z, r + 3, out)) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz < (o.r + r) * (o.r + r) && !freed.has(fkey(o.x, o.z))) return false; } return true; };
    Object.assign(R, PR);
    try {
      for (const side of [1, -1]) for (let u = q[0] + 3; u < q[1]; u += 4.2) for (let v = ZH.court; v < q[3]; v += 4.2) {
        const uu = u + PR.range(-1.5, 1.5), vv = side * (v + PR.range(-1.5, 1.5)), x = sx0 + sdx * uu + sdz * vv, z = sz0 + sdz * uu - sdx * vv;
        if (PR.chance(0.1) || !atStart(x, z) || rd(x, z) < ZH.court || T.wet(x, z) || pbDist(x, z) < 6 || zhIn(x, z, HGP) || !free(x, z, 1.7)) continue;
        if (PR.chance(0.14)) c.addTree(x, z, PR.range(0.9, 1.2), 'cypress'); else c.addTree(x, z, PR.range(1.0, 1.55), 'tree');
      }
    } finally { Object.assign(R, keep); }
  }
  LF.street(); c.addTree = addTree0;
};

// a bicycle: two wheels and a frame in one colour
function zhBike(T, c, x, z, yaw) { const k = dkMute(() => zhBike0(T, c, x, z, yaw)); zhPut(c.getB(x, z), 'bike', zhOn(c, mkMat(x, c.gy(x, z), z, yaw)), { frame: k[2].c }); }
function zhBike0(T, c, x, z, yaw) { const y = c.gy(x, z); for (const u of [-0.55, 0.55]) { const [wx, wz] = T.at(x, z, yaw, u, 0); T.add(P.cyl8, wx, y + 0.34, wz, yaw + Math.PI / 2, 0.34, 0.04, 0.34, '#2a2a2a', 0, 0, Math.PI / 2); } T.add(P.box, x, y + 0.55, z, yaw, 0.05, 0.05, 1.0, c.R.pick(['#c8382c', '#2f4a6f', '#3a3836', '#e8e2d6', '#3d6b52'])); c.occAdd(x, z, 0.8); }
/* fallen leaves: small flat leaves in the scenery batches, on their own random numbers so the rest of the map stays where
   it was. tree(x, z, s): a litter round a tree's foot (off the road and pavements, out of the water); street(): leaves
   along both kerbs, where the wind piles them, fewer across the road, where the traffic blows them off, and over the
   pavements */
const ZHLF = { tree: 16, road: 6, gutter: 0.7, walk: 4, len: [0.3, 0.5] };
function zhLeaves(c, T) {
  const { st, N, half, gy, getB } = c, Y = st.Y, R = mulberry32(9011), rr = (a, b) => a + (b - a) * R();
  const proto = zhLeaves.g || (zhLeaves.g = prepProto(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0.3, 0, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 0, -0.5, -0.3, 0, 0], 3))));
  const leaf = (x, y, z) => { const l = rr(ZHLF.len[0], ZHLF.len[1]); getB(x, z).add(proto, mkMat(x, y, z, R() * 6.283, l, 1, l, rr(-0.15, 0.15), rr(-0.15, 0.15)), col(ZHC.leaves[Math.floor(R() * ZHC.leaves.length)]), 0.12, R); };
  return {
    tree(x, z, s) {
      for (let k = 0; k < ZHLF.tree; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * 2.6 * s, lx = x + Math.cos(a) * r, lz = z + Math.sin(a) * r;
        if (st.roadDist(lx, lz) < half + 2.9 || T.wet(lx, lz)) continue; leaf(lx, gy(lx, lz) + 0.13, lz); }
    },
    street() {
      for (let i = 2; i < N - 2; i++) {
        if (st.gaps.some(g => i >= g.a - 1 && i < g.b + 1)) continue;
        for (let k = 0; k < ZHLF.road; k++) { const u = i + R(), side = R() < 0.5 ? 1 : -1, v = R() < ZHLF.gutter ? half - 0.1 - Math.pow(R(), 2) * 1.6 : R() * half, [x, z] = st.posAt(u, side, v); leaf(x, st.heightAt(x, z, i) + 0.04, z); }
        for (const side of [1, -1]) for (let k = 0; k < ZHLF.walk; k++) { const u = R(), [x, z] = st.posAt(i + u, side, rr(half + 0.35, half + 2.6)); leaf(x, Y[i] + (Y[i + 1] - Y[i]) * u + 0.19, z); }
      }
    },
  };
}
// the props a Zürich street is made of; T is flTools(c)
function zhTools(c, T) {
  const { R, gy } = c, add = T.add, at = T.at, Z = {};
  // someone sitting on a chair facing yaw: legs forward, a body, a head
  Z.sitter = (x, y, z, yaw) => { const cl = R.pick(ZHC.cloth), [lx, lz] = at(x, z, yaw, 0.22, 0); add(P.box, lx, y + 0.42, lz, yaw, 0.34, 0.14, 0.42, R.pick(['#2f3a4a', '#3a3836', '#5a4a3a', '#6f6a62'])); add(P.box, x, y + 0.45, z, yaw, 0.4, 0.55, 0.24, cl, 0.06); add(P.ico, x, y + 1.15, z, R.f() * 3, 0.13, 0.15, 0.13, R.pick(ZHC.skin)); };
  // a café terrace in front of a shop front f (its wall, outward normal), depth metres deep: tables with chairs, umbrellas,
  // people at most of them, planters at its ends, a menu board
  Z.terrace = (f, depth) => {
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, yawOut = Math.atan2(f.nx, f.nz), rows = depth > 4.6 ? 2 : 1, umb = R.pick(ZHC.umbrella);
    for (let u = 1.6; u < L - 1.2; u += 2.6) for (let r = 0; r < rows; r++) {
      const off = 1.5 + r * 2.4, x = f.a[0] + ux * u + f.nx * off, z = f.a[1] + uz * u + f.nz * off, y = gy(x, z);
      add(P.cyl8, x, y, z, 0, 0.05, 0.72, 0.05, '#3a3836'); add(P.cyl8, x, y + 0.72, z, 0, 0.42, 0.04, 0.42, R.pick(['#e8e2d4', '#3a3836', '#9a7a58']));
      for (const s of [-1, 1]) { const cx2 = x + ux * s * 0.7, cz2 = z + uz * s * 0.7, cy = gy(cx2, cz2), yaw = Math.atan2(-ux * s, -uz * s);
        add(P.box, cx2, cy + 0.42, cz2, yaw, 0.4, 0.05, 0.4, '#5a4a3a'); const [bx, bz] = at(cx2, cz2, yaw, -0.2, 0); add(P.box, bx, cy + 0.42, bz, yaw, 0.4, 0.45, 0.04, '#5a4a3a');
        if (R.chance(0.7)) Z.sitter(cx2, cy, cz2, yaw); }
      if ((Math.round(u / 2.6) + r) % 2 === 0) { add(P.cyl5, x, y, z, 0, 0.04, 2.5, 0.04, '#d8d8d4'); add(P.cone6, x, y + 2.05, z, R.f(), 1.45, 0.55, 1.45, umb); }
      c.occAdd(x, z, 1.3);
    }
    for (const u of [0.4, L - 0.4]) { const x = f.a[0] + ux * u + f.nx * 2, z = f.a[1] + uz * u + f.nz * 2, y = gy(x, z); add(P.box, x, y, z, Math.atan2(ux, uz), 0.5, 0.5, Math.min(depth, 3.5), '#8a7a6a'); add(P.box, x, y + 0.5, z, Math.atan2(ux, uz), 0.45, 0.5, Math.min(depth, 3.5) - 0.1, '#5f8a4a', 0.08); }
    { const x = f.a[0] + ux * (L - 1) + f.nx * (depth + 0.2), z = f.a[1] + uz * (L - 1) + f.nz * (depth + 0.2), y = gy(x, z); add(P.box, x, y, z, yawOut, 0.6, 1.0, 0.08, '#2a2826', 0, -0.15); }
  };
  // an awning over a shop front: a sloped sheet in stripes, out from the wall
  Z.awning = (f, colr) => {
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ac = colr || R.pick(['#2f4a6f', '#8a3b3b', '#3d6b52', '#e8e2d6', '#c98f3c', '#6a2a2a']), n = Math.max(1, Math.round(L / 1.2));
    for (let k = 0; k < n; k++) { const u = (k + 0.5) * L / n, x = f.a[0] + ux * u + f.nx * 0.85, z = f.a[1] + uz * u + f.nz * 0.85; add(P.box, x, f.base + 2.75, z, Math.atan2(f.nx, f.nz), L / n, 0.05, 1.6, k % 2 ? ac : '#f2ede2', 0, 0.38); } // each stripe L / n along the wall, 1.6 m out from it (the two were swapped: 1.6 m wide stripes 1.2 m apart overlapped in one plane and flickered)
  };
  Z.streetTree = (x, z) => { const y = gy(x, z); add(P.box, x, y + 0.02, z, 0, 1.4, 0.04, 1.4, '#4a4c4f'); c.addTree(x, z, R.range(0.9, 1.2), 'tree'); };
  Z.bench = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y + 0.42, z, yaw, 0.45, 0.06, 1.8, '#7a5a42'); const [bx, bz] = at(x, z, yaw, -0.22, 0); add(P.box, bx, y + 0.45, bz, yaw, 0.05, 0.45, 1.8, '#7a5a42'); for (const v of [-0.75, 0.75]) { const [lx, lz] = at(x, z, yaw, 0, v); add(P.box, lx, y, lz, yaw, 0.4, 0.42, 0.06, '#3a3c3f'); } if (R.chance(0.35)) Z.sitter(x, y, z, yaw); c.occAdd(x, z, 1.2); };
  Z.bin = (x, z) => { const y = gy(x, z); add(P.cyl8, x, y, z, 0, 0.25, 0.9, 0.25, '#4a5a4e'); add(P.cyl8, x, y + 0.9, z, 0, 0.27, 0.06, 0.27, '#3a3c3f'); c.occAdd(x, z, 0.5); };
  Z.rack = (x, z, yaw) => { for (let k = -2; k <= 2; k++) { const [bx, bz] = at(x, z, yaw + Math.PI / 2, 0, k * 0.7); if (R.chance(0.7)) zhBike(T, c, bx, bz, yaw); } c.occAdd(x, z, 1.8); };
  Z.column = (x, z) => { const y = gy(x, z); add(P.cyl8, x, y, z, 0, 0.6, 3.0, 0.6, '#e8e2d4'); for (let k = 0; k < 3; k++) add(P.cyl8, x, y + 0.5 + k * 0.85, z, R.f() * 3, 0.62, 0.7, 0.62, R.pick(['#c8382c', '#2f6fb0', '#e3b23c', '#3d8a62', '#f2f2ee', '#8a4a6a'])); add(P.cone7c, x, y + 3.0, z, 0, 0.75, 0.45, 0.75, '#3f5a54'); c.addCircle(x, z, 0.6, 'pole'); c.occAdd(x, z, 1.1); };
  // a Zürich drinking fountain: a stone trough, a column with its spout, water in the trough
  Z.fountain = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y - 0.1, z, yaw, 1.0, 0.75, 2.2, '#b8b2a6'); add(P.box, x, y + 0.6, z, yaw, 0.8, 0.04, 2.0, '#6f9aae'); const [cx2, cz2] = at(x, z, yaw, -0.6, 0); add(P.cyl8, cx2, y, cz2, 0, 0.18, 1.8, 0.18, '#a9a39a'); add(P.ico, cx2, y + 1.9, cz2, 0, 0.22, 0.22, 0.22, '#a9a39a'); T.solid(x, z, yaw, 1.0, 2.2, 'rock'); c.occAdd(x, z, 1.5); };
  Z.tub = (x, z) => { const y = gy(x, z); add(P.cyl8, x, y, z, 0, 0.5, 0.55, 0.5, '#9a958a'); add(P.ico, x, y + 0.75, z, R.f() * 3, 0.55, 0.45, 0.55, '#6f7a44', 0.08); for (let k = 0; k < 4; k++) add(P.ico, x + R.range(-0.35, 0.35), y + 0.9, z + R.range(-0.35, 0.35), 0, 0.14, 0.12, 0.14, R.pick(ZHC.flowers)); c.occAdd(x, z, 0.8); };
  Z.bollards = (x, z, yaw) => { for (let k = -1; k <= 1; k++) { const [bx, bz] = at(x, z, yaw + Math.PI / 2, 0, k * 1.3); add(P.cyl8, bx, gy(bx, bz), bz, 0, 0.1, 0.8, 0.1, '#3a3c3f'); } c.occAdd(x, z, 1.6); };
  Z.shrub = (x, z) => { const y = gy(x, z); for (let k = 0; k < 3; k++) add(P.ico, x + R.range(-0.6, 0.6), y + 0.35, z + R.range(-0.6, 0.6), R.f() * 3, R.range(0.6, 1.1), R.range(0.5, 0.8), R.range(0.6, 1.1), R.pick(['#a0703f', '#c47b44', '#8d7d45', '#7a8a4a']), 0.08); c.occAdd(x, z, 1.4); };
  Z.flowers = (x, z) => { const y = gy(x, z); add(P.box, x, y - 0.1, z, R.f() * 3, R.range(1.4, 2.4), 0.25, R.range(0.8, 1.4), '#6a5a48'); for (let k = 0; k < 7; k++) add(P.ico, x + R.range(-0.8, 0.8), y + 0.25, z + R.range(-0.5, 0.5), 0, 0.2, 0.18, 0.2, R.pick(ZHC.flowers)); c.occAdd(x, z, 1.3); };
  zhModelled(c, T, Z); return Z;
}
// zhTools' props as the Blender models: each old builder runs muted, and the model goes in its place
function zhModelled(c, T, Z) {
  const { R, gy, getB } = c, old = { ...Z }, put = (name, m, slots, t) => { const e = m.elements; zhPut(getB(e[12], e[14]), name, zhOn(c, m), slots, t); }; // up on the paving
  Z.sitter = (x, y, z, yaw) => { const k = dkMute(() => old.sitter(x, y, z, yaw)); put('sitter', mkMat(x, y, z, yaw), { legs: k[0].c, cloth: k[1].c, skin: k[2].c }); };
  Z.terrace = (f, depth) => { // the tables (a leg, its top), chairs (a seat, its back), parasols (a pole, its canopy), planters, the menu board
    const k = dkMute(() => old.terrace(f, depth)), hex = (q) => q.c.getHexString();
    for (let i = 0; i < k.length; i++) {
      const q = k[i], sc = zhScale(q.m);
      if (q.proto === P.cyl8) { put('cafeTable', q.m, { top: k[i + 1].c }); i++; }
      else if (q.proto === P.cyl5) { put('parasol', q.m, { c: k[i + 1].c }); i++; }
      else if (q.proto === P.box && zhNear(sc[1], 0.05)) { put('chair', q.m, { c: q.c }); i++; }
      else if (q.proto === P.box && hex(q) === '8a7a6a') { put('planter', q.m, { g: k[i + 1].c }, dkShade(q.m.elements[12], q.m.elements[14], 0.05)); i++; }
      else if (q.proto === P.box && zhNear(sc[1], 1.0)) put('menuBoard', q.m);
      else { zhMap.miss++; getB(q.m.elements[12], q.m.elements[14]).add(q.proto, q.m, q.c); }
    }
  };
  Z.awning = (f, colr) => zhMap(c, dkMute(() => old.awning(f, colr)), [[P.box, null, 'awning']]);
  Z.streetTree = (x, z) => { zhMap(c, dkMute(() => T.add(P.box, x, gy(x, z) + 0.02, z, 0, 1.4, 0.04, 1.4, '#4a4c4f')), [[P.box, null, 'grate', () => null]], 0, true); c.addTree(x, z, R.range(0.9, 1.2), 'tree'); };
  Z.bench = (x, z, yaw) => { dkMute(() => old.bench(x, z, yaw)); put('bench', mkMat(x, gy(x, z), z, yaw)); }; // the old one had its seat turned across: the model's runs along the back
  Z.bin = (x, z) => { const k = dkMute(() => old.bin(x, z)); put('bin', k[0].m); };
  Z.column = (x, z) => { const k = dkMute(() => old.column(x, z)); put('litfass', k[0].m, { p0: k[1].c, p1: k[2].c, p2: k[3].c }); };
  Z.fountain = (x, z, yaw) => { dkMute(() => old.fountain(x, z, yaw)); put('brunnen', mkMat(x, gy(x, z) - 0.1, z, yaw)); };
  Z.tub = (x, z) => { const k = dkMute(() => old.tub(x, z)); put('tub', k[0].m, { b: k[1].c, f0: k[2].c, f1: k[3].c, f2: k[4].c, f3: k[5].c }); };
  Z.bollards = (x, z, yaw) => zhMap(c, dkMute(() => old.bollards(x, z, yaw)), [[P.cyl8, null, 'bollard', () => null]], 0, true);
  Z.shrub = (x, z) => zhMap(c, dkMute(() => old.shrub(x, z)), [[P.ico, null, 'bush']], 0.06);
  Z.flowers = (x, z) => zhMap(c, dkMute(() => old.flowers(x, z)), [[P.box, null, 'bed', () => null], [P.ico, null, 'bloom']]);
}

/* ---------- the Quaibrücke: deck, railings, lamps and flags, piers in the Limmat; the missing span ---------- */
SETPIECES.zhBridge = (c) => {
  const { st, R, half, gy } = c, T = flTools(c), Y = st.Y, H = st.H, g = st.gaps[0], wy = ZH.water.y;
  const i0 = Math.round(ZH.br0 / DS), i1 = Math.round(ZH.br1 / DS), inGap = (i) => g && i >= g.a - 1 && i < g.b + 1;
  for (let i = i0; i < i1; i++) {
    if (inGap(i)) continue;
    const [x, z] = st.posAt(i + 0.5, 1, 0), y = (Y[i] + Y[i + 1]) / 2; zhMap(c, dkMute(() => T.add(P.box, x, y - 1.25, z, H[i], 2 * half + 6, 1.2, DS * 1.04, '#6f7472')), [[P.box, null, 'qbDeck', () => null]]);
    for (const side of [1, -1]) { const [rx, rz] = st.posAt(i + 0.5, side, half + 2.9); zhPut(c.getB(rx, rz), 'qbRail', mkMat(rx, y + 0.1, rz, H[i] + (side > 0 ? 0 : Math.PI), 0.18, 1.05, DS * 1.04)); dkMute(() => T.add(P.box, rx, y + 0.1, rz, H[i], 0.18, 1.05, DS * 1.04, '#3f5a54')); c.addBox(rx, rz, 0.2, DS / 2 + 0.1, H[i], 'wall', [y - 1, y + 1.4]); }
  }
  // the broken ends of the deck: torn steel, a warning board each side
  for (const k of g ? [g.a - 1, g.b + 1] : []) { const [x, z] = st.posAt(k, 1, 0); for (let q = 0; q < 6; q++) zhMap(c, dkMute(() => T.add(P.box, x + R.range(-half, half) * Math.cos(H[k]), Y[k] - 1.4, z - R.range(-half, half) * Math.sin(H[k]), H[k] + R.range(-0.4, 0.4), 0.3, 1.2, R.range(1, 2.4), '#5a5e5c', 0, R.range(-0.6, 0.6))), [[P.box, null, 'tornBeam', () => null]]); }
  for (const d of [70, 35]) for (const sv of [1, -1]) { const k = Math.round(g.a - d / DS), [x, z] = st.posAt(k, sv, half + 1.6); T.sign(x, z, H[k], 2, 1, d === 35 ? 'SPRUNG · JUMP' : 'BRÜCKE GESPERRT', { bg: '#e3b23c', lift: 0.9, y: Y[k] }); }
  // lamps with globes and flags along it, piers in the water
  for (let i = i0 + 2; i < i1; i += 10) { if (inGap(i)) continue; for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 2.9); dkMute(() => { T.add(P.cyl5, x, Y[i], z, 0, 0.1, 5.5, 0.1, '#3f5a54'); T.add(P.ico, x, Y[i] + 5.6, z, 0, 0.35, 0.35, 0.35, '#f6eccc'); }); zhPut(c.getB(x, z), 'qbLamp', mkMat(x, Y[i], z, H[i] + Math.PI / 2, 0.1, 5.5, 0.1)); /* its arms along the railing */ if ((i / 10) % 2 < 1 && ZH.flag) ZH.flag(x + Math.cos(H[i]) * side * 0.4, z - Math.sin(H[i]) * side * 0.4, side > 0 ? 'ch' : 'zh'); } }
  for (let i = i0 + 8; i < i1 - 4; i += 12) { if (inGap(i) || inGap(i + 2) || inGap(i - 2)) continue; const [x, z] = st.posAt(i, 1, 0); zhMap(c, dkMute(() => T.add(P.box, x, wy - ZH.water.bed, z, H[i], 2 * half + 4, Y[i] - 1.8 - (wy - ZH.water.bed), 3.2, '#a9a59c')), [[P.box, null, 'qbPier', () => null]]); }
  // swans and a boat on the water either side; the crowd at both ends
  for (let q = 0; q < 10; q++) { const [x, z] = st.posAt(Math.round(R.range(i0, i1)), R.chance(0.5) ? 1 : -1, half + R.range(12, 40)); if (T.wet(x, z)) { const y = wy; zhMap(c, dkMute(() => { T.add(P.ico, x, y - 0.1, z, R.f() * 3, 0.5, 0.35, 0.8, '#f6f4ee'); T.add(P.cyl5, x, y + 0.2, z + 0.4, 0, 0.07, 0.6, 0.07, '#f6f4ee', 0, 0.3); }), [[P.ico, null, 'swan', () => null], [P.cyl5, null, null]]); } }
  c.crowd(i0 - 6, 1, half + 1, half + 4, 10, 10); c.crowd(i1 + 6, -1, half + 1, half + 4, 12, 12);
};

/* ---------- the trams: articulated, on a timetable both ways along Rämistrasse; the Polybahn up from Central ---------- */
// the timetable. A tram's lane is ±ZH_TRAM.lane (the rails'); dir +1 runs down the hill with the car (on its right),
// -1 comes up it (on its left). Each meets a driver who takes ZH_TRAM.pace seconds for the stage (its own number, so the medals can change) at its metre mark: an oncoming one passes them there,
// one going their way has its tail just ahead of them, to be overtaken. All the oncoming ones come first, all those to
// overtake after Heimplatz: so every two trams pass each other well before even a driver 40% faster than the test
// driver gets there (tools/tram_test.js, tramPlan), and nobody ever meets two trams side by side, whatever their pace.
const ZH_TRAM = { pace: 58, v: 11, lane: 1.6, L: 7.4, n: 4, lead: 18, lines: [[-1, 700], [-1, 810], [-1, 920], [-1, 1030], [1, 1290], [1, 1400], [1, 1510]] };
// one section of a Zürich tram, the Blender model (tools/zurich_models.py: a blue skirt, white body, windows between white
// pillars, doors each side, roof gear); cab: the tapered nose, a raked windscreen in a white frame, the route display,
// headlights. In its own frame: 2.4 wide, along z from -3.5 (the bellows) to the nose
function zhTramSection(cab) { const b = new Batch(); zhPut(b, cab ? 'tramCab' : 'tramMid', new THREE.Matrix4()); return b.geometry(); }
SETPIECES.zhTrams = (c) => {
  const { st, W } = c, vAvg = (st.finishIdx - st.startIdx) * DS / ZH_TRAM.pace, pace = (s) => (s - st.startIdx * DS) / vAvg;
  W.movers = W.movers || []; W.zhTrams = [];
  const gCab = zhTramSection(true), gMid = zhTramSection(false), { v, L, n } = ZH_TRAM;
  for (const [dir, sMeet] of ZH_TRAM.lines) {
    const tm = pace(sMeet), sAt = (t) => dir > 0 ? sMeet + ZH_TRAM.lead + v * (t - tm) : sMeet - v * (t - tm), lane = dir > 0 ? -ZH_TRAM.lane : ZH_TRAM.lane;
    const tram = { dir, lane, sAt, rang: false, called: false }; W.zhTrams.push(tram);
    for (let k = 0; k < n; k++) {
      const cab = k === 0 || k === n - 1, mesh = new THREE.Mesh(cab ? gCab : gMid, MAT.vc); mesh.castShadow = true; mesh.visible = false; W.group.add(mesh);
      const back = k * L, flip = (k === n - 1) ? Math.PI : 0;
      W.movers.push({ mesh, box: { hx: 1.25, hy: 1.5, hz: 3.6 }, msg: 'Hit by a tram', pose(t) {
        const s = sAt(t) - dir * (back + L / 2); if (s < ZH.tram[0] || s > ZH.tram[1]) return null;
        const i = s / DS, [x, z] = st.posAt(i, 1, lane), ii = clamp(Math.round(i), 0, st.N - 1);
        return { x, y: st.Y[ii] + 0.05, z, ry: st.H[ii] + (dir > 0 ? 0 : Math.PI) + flip };
      } });
    }
  }
  // the Polybahn's red car: up and down its line all day, 30 s each way, a stop at each end. Its floors step up so the
  // car stays level on the slope; its name along the roof
  {
    const PB = ZH.polybahn, L = Math.hypot(PB.b[0] - PB.a[0], PB.b[1] - PB.a[1]), slope = (PB.b[2] - PB.a[2]) / L, yaw = Math.atan2(PB.b[0] - PB.a[0], PB.b[1] - PB.a[1]);
    const b = new Batch(); zhPut(b, 'pbCar', new THREE.Matrix4()); // the Blender model: three compartments stepped up the slope
    const mesh = new THREE.Mesh(b.geometry(), MAT.vc); mesh.castShadow = true; W.group.add(mesh);
    { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 512, 64); x.fillStyle = '#1f1f1f'; x.font = '600 44px Jost, Futura, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLYBAHN', 256, 34);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv) })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.set(0, 3 * slope * 0 + 2.75, 0); mesh.add(m); }
    W.movers.push({ mesh, pose(t) {
      const cyc = t % 76, u = cyc < 30 ? cyc / 30 : cyc < 38 ? 1 : cyc < 68 ? 1 - (cyc - 38) / 30 : 0, e = u * u * (3 - 2 * u), q = 0.04 + 0.92 * e;
      return { x: lerp(PB.a[0], PB.b[0], q), y: lerp(PB.a[2], PB.b[2], q) + 0.4, z: lerp(PB.a[1], PB.b[1], q), ry: yaw };
    } });
  }
};
// tram bells: an oncoming tram rings as it closes on the car. And the co-driver calls each tram ("Tram left", "Tram
// right") as the car comes within note range (the lead the pace notes use) of where it will meet it: predicted from the
// timetable and the car's speed now. Called once a run, again after a respawn if it is still ahead
function zhStep() {
  const W = G.W; if (!W || !W.zhTrams || !['run', 'countdown', 'finish', 'crash', 'replay'].includes(G.state)) return;
  const t = worksTime(), car = flCarPos(), p = G.st.project(car.x, car.z, G.state === 'replay' ? -1 : G.car.hint); if (!p) return;
  for (const tr of W.zhTrams) { const d = tr.sAt(t) - p.s; if (!tr.rang && d > 0 && d < (tr.dir < 0 ? 70 : 25)) { tr.rang = true; if (AU.bell) AU.bell(0.6); } if (t < 0.5) tr.rang = false; }
  if (G.state !== 'run') return;
  if (t < (W.zhT || 0) || W.zhRec !== G.pen.rec) { W.zhRec = G.pen.rec; for (const tr of W.zhTrams) tr.called = false; } // a new run, a respawn
  W.zhT = t;
  const v = Math.max(G.car.speed(), 8), lead = clamp(v * 2.6 + 38, 48, 140), { v: vt, L, n } = ZH_TRAM, len = L * n - 0.4;
  for (const tr of W.zhTrams) {
    if (tr.called) continue;
    const f = tr.sAt(t); let sMeet;
    if (f < p.s) { tr.called = true; continue; } // behind the car already
    if (tr.dir < 0) sMeet = p.s + v * (f - p.s) / (v + vt); // oncoming: where the noses meet
    else { const tail = f - len; if (tail > p.s && v < vt + 1) continue; sMeet = tail > p.s ? p.s + v * (tail - p.s) / (v - vt) : p.s; } // going our way: where the car reaches its tail
    if (sMeet < ZH.tram[0] + 15 || sMeet > ZH.tram[1] - 15 || sMeet - p.s > lead) continue; // not at the line's ends, where trams come and go
    tr.called = true;
    callNote({ kind: 'tram', dir: tr.lane > 0 ? 'L' : 'R', s: sMeet, len, i0: Math.round(sMeet / DS), mods: [tr.dir < 0 ? 'oncoming' : 'ahead'] });
  }
}

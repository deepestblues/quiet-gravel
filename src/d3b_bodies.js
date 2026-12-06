/* ============================================================
   Lofted car bodies (shape.build names one, every car has one). buildCarFor makes the materials and
   calls buildLofted. +z is the nose, +x the car's left, metres. BODIES[name](k) puts the car together with bodyKit's
   tools; whatever bends in a crash (lofts, the cabin) stays a mesh of its own, every other piece is merged per material
   and end of the car (bodyKit.flush), so a car is about 30 meshes and still loses its pieces one by one.
   ============================================================ */
const numberTex = new Map(); // a door number's texture, made once (cars come and go)
function bodyKit(m) {
  const { body, std } = m;
  const M = { body: m.mBody, roof: m.mBody, stripe: m.mStripe, dark: m.mDark, glass: m.mGlass, head: m.mHead, tail: m.mTail, tyre: m.mWheel, hub: m.mHub,
    chrome: std('#d6dadd', { roughness: 0.28, metalness: 0.45 }), fog: std('#f1c34a'), tan: std('#b98d5a', { roughness: 0.9 }), orange: std('#e0782c') };
  const loose = []; // pieces to merge: { geo (placed), mat }
  const keep = (g, mat, parent = body) => { const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const add = (g, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const t = g.index ? g.toNonIndexed() : g; if (rx || rz) t.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); t.translate(x, y, z); loose.push({ geo: t, mat }); };
  const box = (w, h, d, mat, x, y, z, rx = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, rz);
  const cylz = (r, d, mat, x, y, z, n = 12) => { const g = new THREE.CylinderGeometry(r, r, d, n); g.rotateX(Math.PI / 2); add(g, mat, x, y, z); };
  const tris = (pos, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const o = keep(g, M[mat]); o.userData.deform = true; return o; };
  // a loft along z, sections from the tail to the nose: [z, [[half width, y], ...]] from the sill up; mirrored, capped
  const loft = (secs, mat) => {
    const pos = [], rings = secs.map(([z, p]) => [...p.map(q => [q[0], q[1], z]), ...p.slice().reverse().map(q => [-q[0], q[1], z])]), K = rings[0].length;
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let s = 0; s < rings.length - 1; s++) for (let k = 0; k < K; k++) { const a = rings[s][k], b = rings[s][(k + 1) % K], c = rings[s + 1][(k + 1) % K], d = rings[s + 1][k]; tri(a, b, c); tri(a, c, d); }
    const A = rings[0], B = rings[rings.length - 1];
    for (let k = 1; k < K - 1; k++) { tri(A[0], A[k + 1], A[k]); tri(B[0], B[k], B[k + 1]); }
    return tris(pos, mat);
  };
  // a body section: half width w, underside yb, deck yt; k how high the waist is, s and d the shoulder's and deck's share of w, c the deck's crown
  const sec = (z, w, yb, yt, o) => [z, [[w * 0.93, yb], [w, yb + (yt - yb) * o.k], [w * o.s, yb + (yt - yb) * 0.8], [w * o.d, yt - 0.01], [w * 0.4, yt + o.c]]];
  // the cabin: glass from the belt (y0) to the roof (y1), zf0/zf1 the screen's foot and top, zr1/zr0 the rear glass's top
  // and foot, wb/wt the half widths; a roof panel on it, pillars at the corners and at pillars (shares of its length)
  const cabin = ({ zf0, zf1, zr1, zr0, y0, y1, wb, wt, pillars = [], cp = 0.1 }) => {
    const A = [[wb, y0, zf0], [-wb, y0, zf0], [wt, y1, zf1], [-wt, y1, zf1], [wt, y1, zr1], [-wt, y1, zr1], [wb, y0, zr0], [-wb, y0, zr0]], q = (a, b, c, d) => [...A[a], ...A[b], ...A[c], ...A[a], ...A[c], ...A[d]];
    tris([...q(0, 2, 3, 1), ...q(4, 6, 7, 5), ...q(0, 6, 4, 2), ...q(1, 3, 5, 7)], 'glass');
    const r = (z, e, t) => [z, [[wt + e, y1 - 0.03], [wt + e, y1 + t], [wt * 0.82, y1 + t + 0.05]]];
    loft([r(zr1 - 0.04, 0.02, 0.03), r((zr1 + zf1) / 2, 0.03, 0.05), r(zf1 + 0.04, 0.02, 0.03)], 'roof');
    const strut = (a, b, th) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), g = new THREE.BoxGeometry(th, va.distanceTo(vb) + 0.04, th).toNonIndexed(), mid = va.clone().add(vb).multiplyScalar(0.5);
      g.applyMatrix4(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize()), new THREE.Vector3(1, 1, 1))); loose.push({ geo: g, mat: 'roof' }); };
    for (const s of [1, -1]) { strut([s * wb, y0, zf0], [s * wt, y1, zf1], 0.07); strut([s * wb, y0, zr0], [s * wt, y1, zr1], cp);
      for (const t of pillars) strut([s * wb, y0, lerp(zf0, zr0, t)], [s * wt, y1, lerp(zf1, zr1, t)], 0.075); }
  };
  const wheels = [], pivots = [];
  // a pair of wheels; arch: the half width its dark arch disc sits at (0: none)
  const wheel = (x, z, r, w, front, arch, cap = 'dark') => { for (const s of [1, -1]) {
    const pv = new THREE.Group(); pv.position.set(s * x, r, z); body.add(pv); const spin = new THREE.Group(); pv.add(spin);
    for (const [rr, ww, n, mat] of [[r, w, 14, 'tyre'], [r * 0.56, w + 0.02, 8, 'hub'], [r * 0.2, w + 0.05, 6, cap]]) { const g = new THREE.CylinderGeometry(rr, rr, ww, n); g.rotateZ(Math.PI / 2); keep(g, M[mat], spin); }
    wheels.push(spin); if (front) pivots.push(pv);
    if (arch) { const g = new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 18, 1, false, -0.35, Math.PI + 0.7); g.rotateZ(Math.PI / 2); add(g, 'dark', s * arch, r + 0.04, z); }
  } };
  // a flared arch: half a ring, w wide, its middle at half width x
  const flare = (x, y, z, r0, r1, w, mat) => { const sh = new THREE.Shape(); sh.absarc(0, 0, r1, 0, Math.PI, false); sh.absarc(0, 0, r0, Math.PI, 0, true);
    for (const s of [1, -1]) { const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); add(g, mat, s * x, y, z); } };
  const flaps = (x, r, z) => { for (const s of [1, -1]) box(0.3, 0.28, 0.04, 'dark', s * x, r - 0.02, z - r - 0.1); };
  const mirrors = (x, y, z, mat = 'dark') => { for (const s of [1, -1]) { box(0.12, 0.03, 0.03, 'dark', s * (x - 0.04), y - 0.03, z); box(0.15, 0.1, 0.08, mat, s * (x + 0.05), y, z); } };
  // the number on the doors (a paint job's own lettering takes its place)
  const num = (txt, x, y, z, w, h) => { if (m.C.decal) return;
    if (!numberTex.has(txt)) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * h / w); const g = cv.getContext('2d'); g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 256, cv.height); g.fillStyle = '#23211f'; g.font = `700 ${cv.height * 0.8}px Jost, Futura, "Helvetica Neue", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, cv.height * 0.54); const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; numberTex.set(txt, t); }
    const mat = new THREE.MeshStandardMaterial({ map: numberTex.get(txt), roughness: 0.6, flatShading: true });
    for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(w, h); g.rotateY(s * Math.PI / 2); keep(g, mat).position.set(s * x, y, z); } };
  // the loose pieces: one mesh per material and end of the car, its origin in its middle (a crash throws it from there)
  const flush = () => {
    const by = new Map(), c = new THREE.Vector3();
    for (const p of loose) { p.geo.computeBoundingBox(); p.geo.boundingBox.getCenter(c); const id = p.mat + (c.z > 0.9 ? 'f' : c.z < -0.9 ? 'r' : 'm') + (c.y > 1.2 ? 't' : ''); if (!by.has(id)) by.set(id, []); by.get(id).push(p); }
    for (const ps of by.values()) {
      const pos = []; for (const p of ps) { pos.push(...p.geo.attributes.position.array); p.geo.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingBox(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, -c.z); g.computeVertexNormals();
      keep(g, M[ps[0].mat]).position.copy(c);
    }
  };
  // a flat piece from its half plan [[x, z], ...] (from the middle of one edge round to the middle of the other), h thick, its middle at y
  const plate = (pts, y, h, mat = 'body', bev = 0.018) => { const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); pts.slice().reverse().forEach(p => sh.lineTo(-p[0], p[1])); const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.rotateX(Math.PI / 2); add(g, mat, 0, y + h / 2, 0); };
  // a scoop: a box that falls away to the back, its mouth dark; a pair of round lamps set in dark rings, d deep
  const scoop = (w, l, h, z, y, mat = 'body') => { const g = new THREE.BoxGeometry(w, h, l), q = g.attributes.position; for (let i = 0; i < q.count; i++) { if (q.getZ(i) < 0 && q.getY(i) > 0) q.setY(i, -h * 0.3); if (q.getY(i) > 0) q.setX(i, q.getX(i) * 0.86); } add(g, mat, 0, y, z); box(w * 0.74, h * 0.55, 0.03, 'dark', 0, y, z + l / 2); };
  const spot = (x, y, z, r, mat = 'fog', d = 0.12, ring = 'dark') => { for (const s of [1, -1]) { cylz(r * 1.17, d, ring, s * x, y, z - d / 2, 16); cylz(r, 0.03, mat, s * x, y, z + 0.012, 16); } };
  // placed pieces as one mesh of a parent's own (a wheel's)
  const merged = (gs, mat, parent) => { const pos = []; for (const g of gs) { pos.push(...g.attributes.position.array); g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return keep(g, M[mat], parent); };
  return { box, cylz, add, loft, tris, sec, cabin, wheel, flare, flaps, mirrors, num, merged, flush, plate, scoop, spot, wheels, pivots, body };
}
// bodyKit's tools for a body given by its sections [z, half width, underside, deck] from tail to nose and its shape o (sec):
// stripes that lie on it and bend with it, spoked wheels with arches, lamps, wings
function coach(k, S, o) {
  const { box, add, cylz, tris, wheels, pivots, body } = k;
  const at = (z) => { let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(j => lerp(a[j], b[j], t)); };
  const deckY = (z, x) => { const [w, , yt] = at(z), ax = Math.abs(x), a = 0.4 * w; return ax <= a ? yt + o.c : yt + o.c - (o.c + 0.01) * Math.min(1, (ax - a) / (o.d * w - a)); };
  const sideX = (z, f) => { const [w] = at(z); return f <= o.k ? w * (0.93 + 0.07 * f / o.k) : f <= 0.8 ? w * (1 - (1 - o.s) * (f - o.k) / (0.8 - o.k)) : w * (o.s - (o.s - o.d) * (f - 0.8) / 0.2); };
  const zs = (a, b) => [a, ...S.map(q => q[0]).filter(z => z > a + 0.01 && z < b - 0.01), b];
  const rib = {}; // stripes: one mesh per material (sew), which bends in a crash as the body under it does
  const ribbon = (A, B, mat, flip) => { const p = rib[mat] || (rib[mat] = []), tri = (a, b, c) => flip ? p.push(...a, ...c, ...b) : p.push(...a, ...b, ...c); for (let i = 0; i < A.length - 1; i++) { tri(A[i], B[i + 1], B[i]); tri(A[i], A[i + 1], B[i + 1]); } };
  // on the deck from z a to b, between x0 and x1 (x0 < x1); pair: mirrored; band: on both sides, between two shares of the body's height
  const deck = (a, b, x0, x1, mat = 'stripe') => { const Z = zs(a, b); ribbon(Z.map(z => [x0, deckY(z, x0) + 0.012, z]), Z.map(z => [x1, deckY(z, x1) + 0.012, z]), mat); };
  const pair = (a, b, x0, x1, mat) => { deck(a, b, x0, x1, mat); deck(a, b, -x1, -x0, mat); };
  const band = (a, b, f0, f1, g0 = f0, g1 = f1, mat = 'stripe') => { const Z = zs(a, b), P = (s, z, f) => { const [, yb, yt] = at(z); return [s * (sideX(z, f) + 0.012), yb + (yt - yb) * f, z]; }, t = (z) => (z - a) / (b - a);
    for (const s of [1, -1]) ribbon(Z.map(z => P(s, z, lerp(f0, g0, t(z)))), Z.map(z => P(s, z, lerp(f1, g1, t(z)))), mat, s > 0); };
  const sew = () => { for (const m in rib) tris(rib[m], m).castShadow = false; };
  const both = (f) => { f(1); f(-1); };
  // a pair of wheels: n spokes sw wide, rf the rim's share of r; arch: where its dark arch disc sits (0: none); flare: [width, outer half width, material], boxy: a square one
  const spoked = (x, z, r, w, front, { n = 5, sw = 0.26, rf = 0.64, arch = at(z)[0] - 0.022, flare, boxy } = {}) => both(s => {
    const pv = new THREE.Group(); pv.position.set(s * x, r, z); body.add(pv); const spin = new THREE.Group(); pv.add(spin); wheels.push(spin); if (front) pivots.push(pv);
    const R = r * rf, cyl = (rr, ww, m) => { const g = new THREE.CylinderGeometry(rr, rr, ww, m); g.rotateZ(Math.PI / 2); return g.toNonIndexed(); };
    const hub = [cyl(R, w + 0.01, 14), cyl(R * 0.22, w + 0.05, 8)];
    for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(0.03, R * 0.84, R * sw).toNonIndexed(); g.translate(s * (w / 2 + 0.004), R * 0.44, 0); g.rotateX(i / n * TAU); hub.push(g); }
    k.merged([cyl(r, w, 16)], 'tyre', spin); k.merged(hub, 'hub', spin); k.merged([cyl(R * 0.86, w + 0.016, 14)], 'dark', spin);
    if (arch) { const g = new THREE.CylinderGeometry(r * 1.17, r * 1.17, 0.05, 20); g.rotateZ(Math.PI / 2); add(g, 'dark', s * arch, r + 0.03, z); }
    if (flare) { const [fw, fx, mat = 'body'] = flare, sh = new THREE.Shape(), r0 = r * 1.14, r1 = r * 1.32;
      if (boxy) [[r1 * 1.12, -r * 0.35], [r1 * 0.86, r1 * 0.98], [-r1 * 0.86, r1 * 0.98], [-r1 * 1.12, -r * 0.35], [-r0, -r * 0.35], [-r0 * 0.75, r0 * 0.9], [r0 * 0.75, r0 * 0.9], [r0, -r * 0.35]].forEach((p, i) => i ? sh.lineTo(...p) : sh.moveTo(...p));
      else { sh.absarc(0, 0, r1, 0, Math.PI, false); sh.absarc(0, 0, r0, Math.PI, 0, true); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: fw, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -fw / 2); g.rotateY(Math.PI / 2); add(g, mat, s * (fx - fw / 2), r + 0.02, z); }
  });
  const lamp = (x, y, z, r) => both(s => { cylz(r * 1.16, 0.1, 'chrome', s * x, y, z); cylz(r, 0.03, 'head', s * x, y, z + 0.05); });
  const row = (xs, y, z, r) => xs.forEach(x => { cylz(r * 1.15, 0.14, 'dark', x, y, z); cylz(r, 0.03, 'fog', x, y, z + 0.075); });
  const wing = (z, y, w, ch, { mat = 'body', rx = 0.12, two, ends, em = 'dark', post, px = w * 0.36 } = {}) => { box(w, 0.05, ch, mat, 0, y, z, rx); if (two) box(w, 0.045, ch * 0.5, mat, 0, y - two, z + 0.05, 0.1);
    both(s => { if (ends) box(0.035, ends, ch * 1.15, em, s * w / 2, y - ends * 0.2, z); if (post) box(0.05, post, ch * 0.55, 'dark', s * px, y - 0.04 - post / 2, z + 0.02); }); };
  const pipes = (xs, y, z, r, l = 0.25) => xs.forEach(x => cylz(r, l, 'chrome', x, y, z, 8));
  const heads = (x, y, z, w, h) => both(s => box(w, h, 0.06, 'head', s * x, y, z));
  const tails = (x, y, z, w, h) => both(s => box(w, h, 0.05, 'tail', s * x, y, z));
  k.loft(S.map(q => k.sec(...q, o)), 'body');
  return { deck, pair, band, sew, both, spoked, lamp, row, wing, pipes, heads, tails };
}
// a body with smooth curves: w, t and b give its half width, deck and underside along z as points [z, value], f its fenders'
// swellings { z, l, dw, dy } (half length, how much wider and higher), o its shape (sec; sh the shoulder's height, hood [z0, z1, h]
// a raised bonnet). Returns tools like coach's that follow it, and cab: a shelled cabin with its glass set in
function curve(P) {
  const n = P.length, d = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  const m = P.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); // never overshoots its points
  return z => { if (z <= P[0][0]) return P[0][1]; if (z >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (z > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (z - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
function smooth(k, { w, t, b, f = [], o }) {
  const { box, add, cylz, tris, wheels, pivots, body, plate } = k, fw = curve(w), ft = curve(t), fb = curve(b), z0 = w[0][0], z1 = w[w.length - 1][0];
  o = Object.assign({ k: 0.46, sh: 0.78, s: 0.985, d: 0.86, c: 0.04, tuck: 0.9 }, o);
  const bump = (z, key) => f.reduce((a, q) => { const u = Math.abs(z - q.z) / q.l; return a + (u < 1 ? q[key] * (1 - u * u) * (1 - u * u) : 0); }, 0);
  const ring = (z) => { const W = fw(z), yt = ft(z), yb = fb(z), h = yt - yb, g = bump(z, 'dw'), q = bump(z, 'dy'); let hb = 0; if (o.hood && z > o.hood[0] && z < o.hood[1]) { const u = (z - o.hood[0]) / (o.hood[1] - o.hood[0]); hb = o.hood[2] * Math.min(1, u * 5, (1 - u) * 5); }
    return [[W * o.tuck + g * 0.6, yb], [W + g, yb + h * o.k], [W * o.s + g, yb + h * o.sh], [W * o.d + g * 0.7, yt + q], [W * 0.5, yt + o.c * 0.7 + q * 0.15], [W * 0.26, yt + o.c + hb]]; };
  const Z = [z0, z0 + 0.05, z1 - 0.05, z1, ...f.map(q => q.z)]; for (let z = z0 + 0.15; z < z1 - 0.1; z += 0.2) Z.push(z);
  if (o.hood) { const [a, e] = o.hood, l = (e - a) * 0.2; Z.push(a, a + l, e - l, e); }
  const S = [...new Set(Z.map(z => +z.toFixed(3)))].sort((a, e) => a - e), R = S.map(ring);
  for (const e of [0, S.length - 1]) R[e] = R[e].map(([x, y]) => [x - 0.03, y - (y > 0.5 ? 0.025 : -0.015)]); // the ends drawn in a little, for a rounded edge
  k.loft(S.map((z, i) => [z, R[i]]), 'body');
  const at = (z) => { let i = 0; while (i < S.length - 2 && z > S[i + 1]) i++; const u = clamp((z - S[i]) / (S[i + 1] - S[i]), 0, 1); return R[i].map((p, j) => [lerp(p[0], R[i + 1][j][0], u), lerp(p[1], R[i + 1][j][1], u)]); };
  const deckY = (z, x) => { const r = at(z), T = [r[3], r[4], r[5], [0, r[5][1]]]; x = Math.abs(x); for (let i = 0; i < 3; i++) if (x >= T[i + 1][0]) return lerp(T[i + 1][1], T[i][1], clamp((x - T[i + 1][0]) / (T[i][0] - T[i + 1][0] || 1), 0, 1)); return T[3][1]; };
  const side = (z, q) => { const r = at(z), i = Math.min(2, Math.floor(q)); return [lerp(r[i][0], r[i + 1][0], q - i), lerp(r[i][1], r[i + 1][1], q - i)]; };
  const sx = (z) => { const r = at(z); return Math.max(r[1][0], r[2][0]); };
  const zs = (a, e) => [a, ...S.filter(z => z > a + 0.01 && z < e - 0.01), e];
  // triangles into an array, facing away from the point (0, 0.5, zc)
  const face = (p, A, B, C, zc) => { const u = B.map((v, i) => v - A[i]), v = C.map((q, i) => q - A[i]), m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3 - 0.5, (A[2] + B[2] + C[2]) / 3 - zc];
    const d = (u[1] * v[2] - u[2] * v[1]) * m[0] + (u[2] * v[0] - u[0] * v[2]) * m[1] + (u[0] * v[1] - u[1] * v[0]) * m[2]; d >= 0 ? p.push(...A, ...B, ...C) : p.push(...A, ...C, ...B); };
  const quad = (p, A, B, C, D, zc) => { face(p, A, B, C, zc); face(p, A, C, D, zc); };
  const rib = {}, grid = (G, mat) => { const p = rib[mat] || (rib[mat] = []); for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[i].length - 1; j++) quad(p, G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], G[i][j][2]); };
  // stripes as coach's; a band lies between two places round the section (0 sill, 1 waist, 2 shoulder, 3 deck's edge)
  const deck = (a, e, x0, x1, mat = 'stripe') => { for (let i = 0, n = 4; i < n; i++) grid(zs(a, e).map(z => [0, 1].map(j => { const x = lerp(x0, x1, (i + j) / n); return [x, deckY(z, x) + 0.016, z]; })), mat); };
  const pair = (a, e, x0, x1, mat) => { deck(a, e, x0, x1, mat); deck(a, e, -x1, -x0, mat); };
  const band = (a, e, q0, q1, mat = 'stripe') => { const Q = [q0, ...[1, 2].filter(q => q > q0 && q < q1), q1]; for (const v of [1, -1]) grid(zs(a, e).map(z => Q.map(q => { const p = side(z, q); return [v * (p[0] + 0.012), p[1] + 0.004, z]; })), mat); };
  const seam = (z) => band(z - 0.008, z + 0.008, 0.3, 2.9, 'dark');
  const sew = () => { for (const m in rib) tris(rib[m], m).castShadow = false; };
  const both = (fn) => { fn(1); fn(-1); };
  // a pair of wheels, as coach's spoked, set to the body's side: lip wide and lipR times its radius the arch's edge
  const spoked = (z, r, ww, front, { n = 5, sw = 0.26, rf = 0.66, lip = 0.14, lipR = 1.25 } = {}) => { const X = sx(z) + 0.02; both(s => {
    const pv = new THREE.Group(); pv.position.set(s * (X - ww / 2), r, z); body.add(pv); const spin = new THREE.Group(); pv.add(spin); wheels.push(spin); if (front) pivots.push(pv);
    const Rf = r * rf, cyl = (rr, l, m) => { const g = new THREE.CylinderGeometry(rr, rr, l, m); g.rotateZ(Math.PI / 2); return g.toNonIndexed(); }, hub = [cyl(Rf, ww + 0.012, 16), cyl(Rf * 0.24, ww + 0.06, 8)];
    for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(0.035, Rf * 0.84, Rf * sw).toNonIndexed(); g.translate(s * (ww / 2 + 0.006), Rf * 0.44, 0); g.rotateX(i / n * TAU); hub.push(g); }
    k.merged([cyl(r, ww - 0.05, 18), cyl(r * 0.94, ww, 18)], 'tyre', spin); k.merged(hub, 'hub', spin); k.merged([cyl(Rf * 0.87, ww + 0.018, 16)], 'dark', spin);
    const arch = new THREE.CylinderGeometry(r * 1.16, r * 1.16, 0.1, 22); arch.rotateZ(Math.PI / 2); add(arch, 'dark', s * (X - 0.07), r + 0.03, z);
    const sh = new THREE.Shape(); sh.absarc(0, 0, r * lipR, -0.25, Math.PI + 0.25, false); sh.absarc(0, 0, r * 1.13, Math.PI + 0.25, -0.25, true);
    const g = new THREE.ExtrudeGeometry(sh, { depth: lip, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, -lip / 2); g.rotateY(Math.PI / 2); add(g, 'body', s * (X - lip / 2), r + 0.03, z); }); };
  // a bumper: its middle at z, hw half wide, h high, d deep, swept back by sweep at its ends
  const bumper = (z, y, hw, h, d, sweep, mat = 'body') => { const e = Math.sign(z); plate([[0, z], [hw * 0.6, z - e * sweep * 0.15], [hw, z - e * sweep], [hw, z - e * (sweep + d + 0.18)], [hw - 0.06, z - e * (sweep + d + 0.18)], [0, z - e * d]], y, h, mat); };
  // the cabin: as bodyKit's, but a body-coloured shell with the glass on it (win: the side windows as shares of its length, at
  // the belt and at the roof; fm, rm the frames' widths; fv, rv, wv the panes' shares of the height), a crowned roof
  const cab = ({ zf0, zf1, zr1, zr0, y0, y0r = y0, y1, y1r = y1, wb, wt, wbr = wb, wtr = wt, crown = 0.06, fm = 0.07, rm = 0.08, win, fv = [0.06, 0.92], rv = [0.12, 0.9], wv = [0.1, 0.88] }) => {
    const mix = (a, e, u) => a.map((v, i) => lerp(v, e[i], u)), zc = (zf1 + zr1) / 2, C = (s) => ({ a: [s * wb, y0, zf0], b: [s * wt, y1, zf1], c: [s * wtr, y1r, zr1], d: [s * wbr, y0r, zr0] }), A = C(1), B = C(-1), foot = (X) => [mix(X.a, X.b, -0.16), X.b, X.c, mix(X.d, X.c, -0.16)], P = foot(A), Q = foot(B), shell = [], roof = [], glass = [];
    quad(shell, ...P, zc); quad(shell, ...Q, zc); quad(shell, P[0], Q[0], Q[1], P[1], zc); quad(shell, P[3], P[2], Q[2], Q[3], zc);
    const xs = [-1, -0.6, 0, 0.6, 1], G = [0, 1, 2, 3, 4].map(i => { const u = i / 4, hw = lerp(wt, wtr, u), y = lerp(y1, y1r, u), cr = crown * (0.45 + 0.55 * Math.sin(Math.PI * u)); return xs.map(x => [x * hw, y + cr * (1 - Math.pow(Math.abs(x), 2.2)), lerp(zf1, zr1, u)]); });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) quad(roof, G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], zc);
    for (const i of [0, 4]) for (let j = 0; j < 4; j++) { const y = i ? y1r : y1, [p, q] = [G[i][j], G[i][j + 1]], zo = p[2] + (i ? 1 : -1); quad(roof, p, q, [q[0], y - 0.001, q[2]], [p[0], y - 0.001, p[2]], zo); }
    const pane = (E) => { const u = new THREE.Vector3(...E[1]).sub(new THREE.Vector3(...E[0])), v = new THREE.Vector3(...E[2]).sub(new THREE.Vector3(...E[0])), n = u.cross(v).normalize(), m = mix(E[0], E[2], 0.5); if (n.x * m[0] + n.y * (m[1] - 0.5) + n.z * (m[2] - zc) < 0) n.negate(); quad(glass, ...E.map(p => [p[0] + n.x * 0.012, p[1] + n.y * 0.012, p[2] + n.z * 0.012]), zc); };
    const end = (l0, l1, r0, r1, m, v) => { const e = (u, h) => mix(mix(l0, l1, h), mix(r0, r1, h), u); pane([e(m, v[0]), e(1 - m, v[0]), e(1 - m, v[1]), e(m, v[1])]); };
    end(A.a, A.b, B.a, B.b, fm, fv); end(A.d, A.c, B.d, B.c, rm, rv);
    for (const X of [A, B]) for (const [u0, u1, U0 = u0, U1 = u1] of win) { const e = (u, h) => mix(mix(X.a, X.d, u), mix(X.b, X.c, u), h); pane([e(u0, wv[0]), e(u1, wv[0]), e(U1, wv[1]), e(U0, wv[1])]); }
    tris(shell.concat(roof), 'roof'); tris(glass, 'glass').castShadow = false;
  };
  return { deckY, sx, deck, pair, band, seam, sew, both, spoked, bumper, cab };
}
const BODIES = {
  // an 80s touring-car wide body: box arches, a deep air dam, a hoop wing (the Cuneo)
  boxer(k) {
    const { box, cabin, flaps, mirrors, num } = k, { deck, band, sew, both, spoked, row, wing, pipes, heads, tails } = coach(k, [[-2.2, 0.84, 0.38, 0.92], [-2.05, 0.88, 0.3, 0.98], [-1.2, 0.89, 0.26, 0.98], [0.7, 0.88, 0.26, 0.94], [2.05, 0.84, 0.28, 0.84], [2.2, 0.8, 0.32, 0.8]], { k: 0.5, d: 0.94, s: 0.985, c: 0.015 });
    for (const z of [1.38, -1.35]) spoked(0.84, z, 0.35, 0.32, z > 0, { n: 10, sw: 0.1, arch: 0.9, boxy: true, flare: [0.22, 1.02] });
    box(1.9, 0.24, 0.3, 'body', 0, 0.28, 2.18); box(1.2, 0.1, 0.04, 'dark', 0, 0.3, 2.34); heads(0.6, 0.66, 2.2, 0.36, 0.16); box(0.7, 0.16, 0.05, 'dark', 0, 0.66, 2.2); box(0.03, 0.14, 0.06, 'chrome', 0, 0.66, 2.22);
    wing(-2.05, 1.26, 1.66, 0.36, { post: 0.34, px: 0.66, ends: 0.14, em: 'body' }); tails(0.58, 0.74, -2.2, 0.46, 0.16); both(s => box(0.12, 0.12, 1.7, 'body', s * 0.92, 0.28, 0)); box(1.8, 0.2, 0.16, 'body', 0, 0.36, -2.2);
    band(-2.1, 2.1, 0.5, 0.58); band(-2.1, 2.1, 0.62, 0.66); deck(0.8, 2.1, -0.3, 0.3); sew(); box(0.7, 0.07, 0.5, 'body', 0, 0.955, 1.1, 0.07); row([-0.42, -0.14, 0.14, 0.42], 0.66, 2.3, 0.11); box(1.1, 0.05, 0.16, 'dark', 0, 0.53, 2.25); pipes([0.5, 0.62], 0.28, -2.28, 0.05);
    num('1', 0.905, 0.62, 0, 0.56, 0.44); mirrors(0.84, 1.04, 0.55, 'body'); flaps(0.88, 0.35, -1.4);
    cabin({ zf0: 0.72, zf1: 0.15, zr1: -1.0, zr0: -1.55, y0: 0.95, y1: 1.4, wb: 0.8, wt: 0.66, pillars: [0.46], cp: 0.1 });
  },
  // a Group B longtail: its four spots in a cowl faired into the nose (it grows out of the bonnet, its face runs down into the nose's), huge hips, a big rear wing, a roof snorkel (the Seiza)
  longtail(k) {
    const { box, cabin, flaps, mirrors, num, cylz } = k, { pair, band, sew, both, spoked, wing, pipes, heads } = coach(k, [[-2.15, 0.88, 0.4, 0.9], [-2.0, 0.96, 0.3, 0.96], [-1.2, 1.0, 0.24, 0.98], [-0.4, 0.86, 0.22, 0.82], [0.5, 0.85, 0.22, 0.8], [1.2, 0.92, 0.22, 0.74], [1.75, 0.86, 0.24, 0.6], [1.95, 0.8, 0.26, 0.52]], { k: 0.45, d: 0.86, s: 0.97, c: 0.03 });
    spoked(0.82, 1.22, 0.31, 0.26, true, { n: 8, sw: 0.16, flare: [0.2, 0.96] }); spoked(0.86, -1.22, 0.34, 0.34, false, { n: 8, sw: 0.16, flare: [0.24, 1.02] });
    wing(-1.95, 1.34, 1.86, 0.42, { post: 0.4, px: 0.72, ends: 0.3, two: 0.14 }); box(0.4, 0.16, 0.8, 'body', 0, 1.3, -0.45); box(0.34, 0.1, 0.04, 'dark', 0, 1.31, -0.04); k.loft([[1.2, 0.34, 0.58, 0.69], [1.45, 0.55, 0.52, 0.74], [1.75, 0.66, 0.45, 0.775], [1.92, 0.665, 0.41, 0.765], [1.975, 0.63, 0.42, 0.745]].map(q => k.sec(...q, { k: 0.42, d: 0.8, s: 0.96, c: 0.03 })), 'body'); for (const x of [0.42, 0.14]) k.spot(x, 0.62, 1.975, 0.092, 'fog', 0.07); heads(0.72, 0.36, 1.952, 0.13, 0.09);
    band(-2.0, 1.9, 0, 0.25); band(-2.0, 1.9, 0.55, 0.62); pair(0.7, 1.55, 0.14, 0.26); sew(); both(s => { for (const x of [0.7, 0.44]) cylz(0.1, 0.06, 'tail', s * x, 0.7, -2.18); box(0.6, 0.28, 0.06, 'dark', s * 0.52, 0.7, -2.14); }); box(0.6, 0.2, 0.06, 'dark', 0, 0.5, -2.14); pipes([-0.12, 0.12], 0.5, -2.2, 0.06);
    num('5', 0.92, 0.56, 0.05, 0.5, 0.42); mirrors(0.84, 0.92, 0.5); flaps(0.9, 0.34, -1.3);
    cabin({ zf0: 0.68, zf1: 0.12, zr1: -0.7, zr0: -1.3, y0: 0.8, y1: 1.18, wb: 0.78, wt: 0.6, pillars: [0.55], cp: 0.1 });
  },
  // a crisp little 70s box hatch: striped bonnet, square lamps, a roof lip (the Piuma)
  scatola(k) {
    const { box, cabin, flaps, mirrors, num } = k, { deck, band, sew, spoked, row, heads, tails } = coach(k, [[-1.65, 0.74, 0.36, 0.86], [-1.52, 0.78, 0.28, 0.92], [0.5, 0.79, 0.24, 0.9], [1.5, 0.76, 0.26, 0.82], [1.65, 0.72, 0.3, 0.78]], { k: 0.5, d: 0.93, s: 0.985, c: 0.015 });
    for (const z of [1.02, -1.02]) spoked(0.72, z, 0.29, 0.25, z > 0, { n: 8, sw: 0.18, flare: [0.2, 0.87, 'dark'] });
    deck(0.75, 1.6, -0.6, -0.3); deck(0.75, 1.6, -0.3, 0.3); deck(0.75, 1.6, 0.3, 0.6); band(-1.5, 1.5, 0.3, 0.42); band(-1.5, 1.5, 0.46, 0.5); sew();
    heads(0.5, 0.62, 1.65, 0.3, 0.18); box(0.66, 0.18, 0.05, 'dark', 0, 0.62, 1.65); row([-0.36, -0.12, 0.12, 0.36], 0.74, 1.74, 0.1); box(0.94, 0.05, 0.14, 'dark', 0, 0.63, 1.7); box(1.6, 0.14, 0.14, 'dark', 0, 0.38, 1.68); box(1.56, 0.14, 0.14, 'dark', 0, 0.4, -1.68); box(1.3, 0.05, 0.28, 'stripe', 0, 1.42, -1.1, -0.2); tails(0.6, 0.66, -1.65, 0.26, 0.2); box(1.4, 0.1, 0.24, 'dark', 0, 0.26, 1.62);
    num('6', 0.8, 0.6, -0.05, 0.46, 0.4); mirrors(0.76, 1.0, 0.5); flaps(0.74, 0.29, -1.05);
    cabin({ zf0: 0.72, zf1: 0.25, zr1: -1.0, zr0: -1.55, y0: 0.9, y1: 1.36, wb: 0.72, wt: 0.6, pillars: [0.46], cp: 0.1 });
  },
  // a late-60s muscle car, a fastback: long striped bonnet with a shaker scoop, chrome bumpers, triple tail lamps, a ducktail (the Taurus)
  pony(k) {
    const { box, cylz, flaps, mirrors, num, plate, scoop, spot } = k, { deckY, sx, deck, pair, band, seam, sew, both, spoked, bumper, cab } = smooth(k, {
      w: [[-2.3, 0.86], [-1.9, 0.91], [-0.3, 0.9], [1.4, 0.91], [2.1, 0.88], [2.32, 0.84]], t: [[-2.3, 0.94], [-1.9, 0.95], [-0.8, 0.94], [0.8, 0.93], [1.8, 0.88], [2.32, 0.82]], b: [[-2.3, 0.44], [-1.8, 0.3], [1.6, 0.28], [2.32, 0.42]],
      f: [{ z: -1.35, l: 0.8, dw: 0.07, dy: 0.05 }, { z: 1.4, l: 0.6, dw: 0.05, dy: 0.02 }], o: { d: 0.88, c: 0.03, hood: [0.95, 2.2, 0.035] } });
    spoked(1.4, 0.35, 0.27, true, { sw: 0.3 }); spoked(-1.35, 0.36, 0.34, false, { sw: 0.3 });
    cab({ zf0: 0.53, zf1: -0.09, zr1: -0.87, zr0: -1.95, y0: 0.93, y0r: 0.95, y1: 1.36, y1r: 1.35, wb: 0.79, wt: 0.6, wbr: 0.74, wtr: 0.58, crown: 0.05, win: [[0.06, 0.36, 0.12, 0.6], [0.4, 0.5, 0.68, 0.86]], rv: [0.3, 0.95], rm: 0.12 });
    box(1.5, 0.3, 0.05, 'dark', 0, 0.64, 2.3); spot(0.62, 0.65, 2.36, 0.13, 'head', 0.1, 'chrome'); box(0.2, 0.13, 0.02, 'chrome', 0, 0.64, 2.335); bumper(2.42, 0.46, 0.9, 0.08, 0.08, 0.14, 'chrome'); plate([[0, 2.36], [0.6, 2.34], [0.84, 2.2], [0.84, 2.0], [0, 2.0]], 0.3, 0.06, 'dark');
    spot(0.3, 0.63, 2.52, 0.12, 'fog', 0.22); scoop(0.46, 0.6, 0.15, 1.25, deckY(1.25, 0) + 0.05, 'dark'); box(0.44, 0.12, 0.56, 'dark', 0, deckY(1.25, 0) - 0.03, 1.25, 0.06); pair(0.82, 2.3, 0.12, 0.3); pair(-2.28, -1.97, 0.12, 0.3); band(-1.95, 1.9, 0.05, 0.2); band(-1.95, 1.9, 0.28, 0.34); seam(0.62); seam(-0.5); sew();
    both(s => { box(0.05, 0.16, 0.34, 'dark', s * 0.93, 0.78, -0.82); for (const x of [0.28, 0.44, 0.6]) box(0.11, 0.2, 0.05, 'tail', s * x, 0.74, -2.32); for (const x of [0.43, 0.55]) { cylz(0.05, 0.25, 'chrome', s * x, 0.42, -2.3, 10); cylz(0.037, 0.01, 'dark', s * x, 0.42, -2.427, 10); } });
    plate([[0, -2.12], [0.84, -2.1], [0.82, -2.42], [0, -2.44]], 1.03, 0.04); box(1.5, 0.06, 0.2, 'body', 0, 0.99, -2.22); box(1.5, 0.26, 0.05, 'dark', 0, 0.74, -2.29); cylz(0.07, 0.04, 'chrome', 0, 0.74, -2.32); bumper(-2.42, 0.5, 0.9, 0.08, 0.08, 0.12, 'chrome');
    num('8', sx(0.05) + 0.018, 0.6, 0.05, 0.5, 0.36); mirrors(0.78, 1.03, 0.33, 'body'); flaps(0.9, 0.36, -1.4);
  },
  // a 90s turbo saloon: bonnet scoop, a pod of four spots over slim headlamps, a mesh mouth, a tall boot wing (the Meridian)
  saloon(k) {
    const { box, add, cabin, flaps, mirrors, num, plate, scoop, spot } = k, { deck, pair, band, sew, both, spoked, wing, pipes, tails } = coach(k, [[-2.2, 0.78, 0.36, 0.9], [-2.05, 0.85, 0.28, 0.98], [-1.2, 0.88, 0.24, 0.98], [0.2, 0.86, 0.22, 0.92], [1.2, 0.87, 0.22, 0.87], [1.8, 0.84, 0.23, 0.8], [2.08, 0.77, 0.26, 0.7], [2.15, 0.74, 0.28, 0.64]], { k: 0.45, d: 0.84, s: 0.96, c: 0.04 });
    for (const z of [1.35, -1.3]) spoked(0.8, z, 0.33, 0.25, z > 0, { flare: [0.13, 0.93] });
    scoop(0.62, 0.46, 0.14, 1.1, 0.95); wing(-2.0, 1.42, 1.5, 0.34, { post: 0.5, px: 0.55, ends: 0.16, em: 'body' }); tails(0.56, 0.74, -2.18, 0.4, 0.15); box(0.36, 0.1, 0.34, 'dark', 0, 1.46, 0); pipes([0.5], 0.4, -2.24, 0.08);
    const pod = new THREE.BoxGeometry(1.06, 0.24, 0.42), q = pod.attributes.position; for (let i = 0; i < q.count; i++) { if (q.getZ(i) < 0 && q.getY(i) > 0) q.setY(i, -0.02); if (q.getY(i) > 0) q.setX(i, q.getX(i) * 0.94); }
    add(pod, 'body', 0, 0.76, 2.04); box(0.98, 0.19, 0.03, 'dark', 0, 0.77, 2.25); spot(0.12, 0.77, 2.3, 0.1, 'fog', 0.06); spot(0.36, 0.77, 2.3, 0.1, 'fog', 0.06);
    both(s => { box(0.26, 0.11, 0.05, 'dark', s * 0.6, 0.585, 2.15); box(0.21, 0.07, 0.04, 'head', s * 0.6, 0.585, 2.17); box(0.05, 0.05, 0.12, 'stripe', s * 0.58, 0.31, 2.3); }); box(0.86, 0.11, 0.05, 'dark', 0, 0.585, 2.145);
    plate([[0, 2.27], [0.58, 2.25], [0.84, 2.06], [0.87, 1.78], [0, 1.78]], 0.38, 0.18); box(0.9, 0.12, 0.05, 'dark', 0, 0.38, 2.275); for (let i = -4; i <= 4; i++) box(0.012, 0.11, 0.02, 'chrome', i * 0.1, 0.38, 2.3); plate([[0, 2.36], [0.55, 2.33], [0.88, 2.1], [0.88, 1.8], [0, 1.8]], 0.24, 0.035, 'dark');
    band(-2.05, 0.2, 0.1, 0.5, 0.1, 0.16); band(-2.05, 1.2, 0.02, 0.08); deck(1.4, 1.84, -0.28, 0.28); pair(1.4, 1.84, 0.28, 0.5); sew();
    num('4', 0.895, 0.6, 0.02, 0.48, 0.42); mirrors(0.8, 1.02, 0.55, 'body'); flaps(0.82, 0.33, -1.4);
    cabin({ zf0: 0.85, zf1: 0.25, zr1: -0.95, zr0: -1.55, y0: 0.92, y1: 1.38, wb: 0.78, wt: 0.6, pillars: [0.36, 0.68], cp: 0.12 });
  },
  // a late-90s open-wheel racer: high needle nose, sculpted sidepods, airbox, front and rear wings (the Vortex)
  v10(k) {
    const { box, add, loft, sec, num } = k, o = { k: 0.45, d: 0.72, s: 0.92, c: 0.03 }, p = { k: 0.42, d: 0.86, s: 0.97, c: 0.03 };
    const { band, sew, both, spoked, wing, heads } = coach(k, [[-2.0, 0.16, 0.2, 0.46], [-1.4, 0.3, 0.12, 0.62], [-0.6, 0.42, 0.1, 0.66], [0.2, 0.4, 0.1, 0.6], [1.0, 0.27, 0.16, 0.54], [1.8, 0.17, 0.28, 0.48], [2.3, 0.08, 0.34, 0.42]], o);
    loft([sec(-1.5, 0.4, 0.1, 0.3, p), sec(-0.8, 0.76, 0.1, 0.5, p), sec(0.1, 0.8, 0.12, 0.52, p), sec(0.22, 0.72, 0.16, 0.46, p)], 'body'); both(s => box(0.3, 0.26, 0.04, 'dark', s * 0.58, 0.34, 0.24));
    loft([sec(-1.7, 0.08, 0.4, 0.5, p), sec(-1.0, 0.16, 0.5, 0.78, p), sec(-0.35, 0.18, 0.55, 0.98, p), sec(-0.28, 0.15, 0.6, 0.94, p)], 'body'); box(0.22, 0.2, 0.04, 'dark', 0, 0.84, -0.25);
    box(0.46, 0.06, 0.62, 'dark', 0, 0.62, 0.2); add(new THREE.IcosahedronGeometry(0.17, 1), 'stripe', 0, 0.74, 0.08); box(0.26, 0.07, 0.05, 'glass', 0, 0.75, 0.23);
    spoked(0.8, 1.6, 0.33, 0.32, true, { n: 6, sw: 0.14, arch: 0 }); spoked(0.8, -1.45, 0.34, 0.42, false, { n: 6, sw: 0.14, arch: 0 });
    for (const [x, z] of [[0.66, 1.6], [0.62, -1.45]]) both(s => { for (const d of [0.14, -0.14]) box(x - 0.2, 0.03, 0.05, 'dark', s * (x + 0.2) / 2, 0.36, z + d); });
    wing(2.2, 0.14, 1.84, 0.36, { ends: 0.24, em: 'stripe' }); box(1.7, 0.03, 0.18, 'stripe', 0, 0.22, 2.05, 0.2); box(0.06, 0.2, 0.2, 'body', 0, 0.26, 2.15); wing(-1.95, 0.94, 1.1, 0.34, { ends: 0.46, em: 'stripe', two: 0.12, rx: 0.2 }); box(0.06, 0.5, 0.2, 'dark', 0, 0.66, -1.92);
    band(-0.6, 1.0, 0.7, 0.8); sew(); box(0.14, 0.1, 0.05, 'tail', 0, 0.36, -2.04); heads(0.1, 0.46, 2.0, 0.07, 0.04); num('1', 0.815, 0.34, -0.35, 0.4, 0.22);
  },
  // a Japanese street racer: long chin splitter, box arches, oil cooler, a huge wing and pipes into the sky (the Kaze; its
  // nitro's flames come out of them, NX.pipes)
  kaido(k) {
    const { box, add, cabin, mirrors, num } = k, { pair, band, sew, both, spoked, lamp, wing, tails } = coach(k, [[-2.1, 0.8, 0.36, 0.86], [-1.95, 0.84, 0.28, 0.92], [-1.2, 0.86, 0.22, 0.92], [0.6, 0.84, 0.2, 0.86], [1.7, 0.82, 0.22, 0.78], [2.1, 0.78, 0.24, 0.7]], { k: 0.5, d: 0.92, s: 0.98, c: 0.02 });
    for (const z of [1.38, -1.28]) spoked(0.84, z, 0.31, 0.34, z > 0, { sw: 0.4, rf: 0.72, boxy: true, flare: [0.28, 1.06, 'stripe'] });
    box(2.0, 0.05, 0.75, 'stripe', 0, 0.16, 2.35); box(1.9, 0.24, 0.2, 'body', 0, 0.3, 2.12); box(0.5, 0.18, 0.12, 'chrome', 0, 0.34, 2.28);
    both(s => { box(0.03, 0.3, 0.5, 'stripe', s, 0.3, 2.3); box(0.28, 0.14, 1.78, 'stripe', s * 0.9, 0.24, 0.05); box(0.03, 0.18, 0.03, 'dark', s * 0.62, 0.86, 1.25); const g = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8); g.rotateX(Math.PI / 2); add(g, 'chrome', s * 0.3, 0.92, -2.42, 0.55); });
    lamp(0.6, 0.58, 2.12, 0.11); lamp(0.36, 0.58, 2.12, 0.11); box(1.4, 0.16, 0.05, 'dark', 0, 0.58, 2.1); wing(-1.9, 1.24, 1.8, 0.5, { post: 0.38, px: 0.6, ends: 0.34, em: 'stripe', mat: 'stripe', rx: 0.18 }); tails(0.59, 0.7, -2.1, 0.36, 0.14);
    pair(0.6, 2.0, 0.1, 0.5); band(-1.95, 2.0, 0.3, 0.5, 0.6, 0.9); sew(); num('7', 0.865, 0.56, -0.05, 0.46, 0.38); mirrors(0.62, 0.94, 1.25);
    cabin({ zf0: 0.55, zf1: 0.02, zr1: -0.85, zr0: -1.6, y0: 0.88, y1: 1.26, wb: 0.76, wt: 0.6, pillars: [0.5], cp: 0.11 });
  },
  // a Scandinavian estate: long roof with a rack and a spare wheel on it, four lamps on the bumper
  fjord({ box, cylz, add, loft, sec, cabin, wheel, flaps, mirrors, num }) {
    const o = { k: 0.5, d: 0.93, s: 0.985, c: 0.015 };
    loft([sec(-2.36, 0.84, 0.36, 0.9, o), sec(-2.2, 0.87, 0.28, 0.94, o), sec(0.7, 0.88, 0.26, 0.94, o), sec(2.1, 0.85, 0.28, 0.87, o), sec(2.3, 0.82, 0.34, 0.84, o)], 'body');
    cabin({ zf0: 0.78, zf1: 0.3, zr1: -2.02, zr0: -2.26, y0: 0.94, y1: 1.42, wb: 0.8, wt: 0.68, pillars: [0.3, 0.64] });
    wheel(0.77, 1.42, 0.33, 0.24, 1, 0.845); wheel(0.77, -1.32, 0.33, 0.24, 0, 0.852);
    for (const s of [1, -1]) {
      box(0.02, 0.13, 4.1, 'stripe', s * 0.885, 0.66, -0.1); box(0.36, 0.2, 0.05, 'head', s * 0.56, 0.66, 2.31); box(0.1, 0.18, 0.06, 'orange', s * 0.79, 0.66, 2.29);
      box(0.16, 0.46, 0.05, 'tail', s * 0.72, 0.66, -2.36); box(0.04, 0.06, 1.9, 'dark', s * 0.6, 1.54, -0.9);
    }
    box(0.6, 0.2, 0.05, 'dark', 0, 0.66, 2.31); box(0.04, 0.3, 0.02, 'chrome', 0, 0.66, 2.34, 0, 0.9);
    box(1.82, 0.17, 0.2, 'dark', 0, 0.42, 2.36); box(1.82, 0.17, 0.2, 'dark', 0, 0.44, -2.42);
    for (const z of [-0.1, -0.7, -1.3, -1.75]) box(1.24, 0.05, 0.06, 'dark', 0, 1.57, z);
    add(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14), 'tyre', 0, 1.68, -1.2); add(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 8), 'hub', 0, 1.68, -1.2);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) { cylz(0.13, 0.12, 'dark', x, 0.86, 2.42); cylz(0.11, 0.02, 'fog', x, 0.86, 2.49); } box(1.3, 0.05, 0.05, 'dark', 0, 0.72, 2.42);
    box(0.5, 0.02, 1.25, 'stripe', 0, 0.935, 1.45, 0.045); num('45', 0.905, 0.62, -0.02, 0.66, 0.5); flaps(0.78, 0.33, -1.35); mirrors(0.86, 1.02, 0.6);
  },
  // a 70s desert pick-up: big wheels under flared arches, a roll hoop with four lamps, a spare and boxes in the bed
  mesa({ box, cylz, add, loft, sec, cabin, wheel, flare, flaps, mirrors, num }) {
    const o = { k: 0.5, d: 0.93, s: 0.985, c: 0.02 };
    loft([sec(-0.45, 0.9, 0.42, 1.06, o), sec(0.9, 0.9, 0.42, 1.08, o), sec(1.9, 0.88, 0.46, 1.04, o), sec(2.15, 0.84, 0.5, 0.98, o)], 'body');
    box(1.6, 0.26, 2.0, 'dark', 0, 0.56, -1.35);
    for (const s of [1, -1]) {
      box(0.1, 0.56, 1.95, 'body', s * 0.85, 0.82, -1.4); box(0.12, 0.05, 1.95, 'dark', s * 0.85, 1.12, -1.4);
      box(0.02, 0.16, 3.9, 'stripe', s * 0.905, 0.94, 0); box(0.02, 0.05, 3.9, 'orange', s * 0.905, 0.84, 0);
      cylz(0.13, 0.06, 'head', s * 0.62, 0.8, 2.17); box(0.12, 0.28, 0.05, 'tail', s * 0.84, 0.84, -2.39);
      box(0.08, 0.95, 0.08, 'dark', s * 0.68, 1.3, -0.68); box(0.07, 1.25, 0.07, 'dark', s * 0.68, 1.28, -1.08, 0.82);
    }
    flare(0.86, 0.5, 1.35, 0.5, 0.56, 0.34, 'stripe'); flare(0.86, 0.5, -1.45, 0.5, 0.56, 0.34, 'stripe');
    box(1.7, 0.46, 0.08, 'body', 0, 0.82, -2.36); box(0.9, 0.22, 0.05, 'dark', 0, 0.8, 2.15);
    cabin({ zf0: 0.82, zf1: 0.42, zr1: -0.38, zr0: -0.46, y0: 1.06, y1: 1.58, wb: 0.8, wt: 0.68 });
    box(1.44, 0.08, 0.08, 'dark', 0, 1.78, -0.68); for (const x of [-0.5, -0.17, 0.17, 0.5]) { cylz(0.12, 0.1, 'dark', x, 1.9, -0.66); cylz(0.1, 0.02, 'fog', x, 1.9, -0.6); }
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), 'tyre', 0, 0.95, -1.75, 0.5); add(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 8), 'hub', 0, 0.95, -1.75, 0.5);
    box(0.4, 0.32, 0.4, 'stripe', 0.45, 0.85, -1.0); box(0.4, 0.28, 0.4, 'tan', -0.4, 0.83, -1.0);
    for (const x of [-0.42, 0.42]) box(0.07, 0.6, 0.07, 'dark', x, 0.76, 2.3);
    box(1.5, 0.09, 0.09, 'dark', 0, 0.6, 2.28); box(0.95, 0.07, 0.07, 'dark', 0, 1.05, 2.3); box(1.0, 0.05, 0.5, 'chrome', 0, 0.42, 2.12, -0.5);
    box(0.5, 0.02, 1.2, 'stripe', 0, 1.095, 1.45, 0.04);
    wheel(0.83, 1.35, 0.44, 0.32, 1, 0, 'orange'); wheel(0.83, -1.45, 0.44, 0.32, 0, 0, 'orange');
    num('66', 0.925, 0.82, 0.2, 0.58, 0.44); flaps(0.9, 0.44, -1.45); mirrors(0.86, 1.2, 0.62);
  },
};
// a car whose body leans on its wheels (phys.lift: the share of the roll that lifts the inside wheels): every wheel sits on the
// ground under it, within its travel, the inside ones a little off it in a corner, and the body stays clear of the road
// (shape.clear: its lowest corners). Worked out from the root's pose whenever its matrices are, so it holds for your car,
// ghosts, replays and other players alike; looks only
const LEAN = { up: 0.3, down: 0.2, gap: 0.07, camber: 0.5 }; // a wheel's travel (m), the room kept under the body, how upright a wheel stays
function leanWheels(cm, share) {
  const root = cm.root, body = cm.body, S = cm.shape, pv = cm.wheels.map(w => w.parent), base = pv.map(p => p.position.clone()), t = Math.abs(base[0].x), zf = Math.max(...base.map(b => b.z)), zr = Math.min(...base.map(b => b.z)), H = [0, 0, 0, 0]; let hint;
  pv.forEach(p => { p.rotation.order = 'ZYX'; }); // the lean outside the steering
  const pose = () => {
    const st = G.st, rx = root.rotation.x, rz = root.rotation.z; let w = 0, r = 0, p = 0, up = 0;
    if (root.parent === GFX.scene && st && root.visible) {
      const X = root.position.x, Z = root.position.z, sn = Math.sin(root.rotation.y), cs = Math.cos(root.rotation.y), q = st.project(X, Z, hint); hint = q ? q.i : undefined;
      let l = 0, e = 0, a = 0, d = 0;
      for (let i = 0; i < 4; i++) { const b = base[i]; H[i] = st.heightAt(X + b.x * cs + b.z * sn, Z - b.x * sn + b.z * cs, hint) - root.position.y; if (b.x > 0) l += H[i] / 2; else e += H[i] / 2; if (b.z > 0) a += H[i] / 2; else d += H[i] / 2; }
      r = wrapA(rz - Math.atan2(l - e, 2 * t)); p = wrapA(rx + Math.atan2(a - d, zf - zr)); // against the ground
      w = clamp((0.75 - Math.abs(r)) / 0.3, 0, 1) * clamp((0.75 - Math.abs(p)) / 0.3, 0, 1) * clamp(1 - (-(l + e) / 2 - 0.15) / 0.5, 0, 1); // none rolling over or high in the air
      up = w * Math.max(0, S.W / 2 * Math.abs(Math.sin(r)) + S.L / 2 * Math.abs(Math.sin(p)) - body.position.y - ((S.clear || 0.3) - LEAN.gap));
    }
    const y0 = body.position.y; body.position.y = y0 + up;
    const cz = Math.cos(rz), sz = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx);
    for (let i = 0; i < pv.length; i++) {
      if (pv[i].parent !== body || cm.dmg.k > 0) continue; // a crash has them
      const b = base[i]; let y = b.y;
      if (w > 0) { const lift = b.x * r > 0 ? 2 * t * share * Math.abs(Math.sin(r)) : 0; y = lerp(b.y, clamp(((H[i] + b.y + lift + sx * b.z) / cx - b.x * sz) / cz - body.position.y, b.y - LEAN.down, b.y + LEAN.up), w); }
      pv[i].position.set(b.x, y, b.z); pv[i].rotation.z = -r * w * LEAN.camber;
    }
    return y0;
  };
  const upd = root.updateMatrixWorld; root.updateMatrixWorld = function (force) { const y0 = pose(); upd.call(root, force); body.position.y = y0; };
}
function buildLofted(key, S, C, m) {
  const { root, body, mBody, mDark, mHead, mTail, mGlass, std } = m, k = bodyKit(Object.assign({ C }, m));
  BODIES[S.build](k); k.flush();
  const put = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); };
  // paint job extras, where the body has room for them (the F1 has none; shape.deck: the bonnet's height, middle and slope, shape.door: the half width)
  if (C.decal && S.deck) {
    const dw = 1.1, dh = 0.2, mat = new THREE.MeshStandardMaterial({ map: skinDecalTex(C.decal, dw, dh), roughness: 0.5, flatShading: true });
    for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(dw, dh); g.rotateY(s * Math.PI / 2); put(g, mat, s * S.door, S.bodyY + 0.1, 0.1); }
    const g = new THREE.PlaneGeometry(1.1, 0.31); g.rotateX(-Math.PI / 2 + S.deck[2]); g.rotateY(Math.PI); put(g, mat, 0, S.deck[0], S.deck[1]);
  }
  if (C.lightbar && S.roof) {
    put(new THREE.BoxGeometry(1.1, 0.08, 0.28), mDark, 0, S.roof[0], S.roof[1]);
    for (const [x, c] of [[-0.28, '#e8352c'], [0.28, '#2f6fe0']]) put(new THREE.BoxGeometry(0.4, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 }), x, S.roof[0] + 0.09, S.roof[1]);
  }
  const cm = { root, body, wheels: k.wheels, pivots: k.pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  if (CARS[key].phys && CARS[key].phys.lift) leanWheels(cm, CARS[key].phys.lift);
  return cm;
}

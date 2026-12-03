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
    if (arch) { const g = new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 18); g.rotateZ(Math.PI / 2); add(g, 'dark', s * arch, r + 0.04, z); }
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
  // placed pieces as one mesh of a parent's own (a wheel's)
  const merged = (gs, mat, parent) => { const pos = []; for (const g of gs) { pos.push(...g.attributes.position.array); g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return keep(g, M[mat], parent); };
  return { box, cylz, add, loft, tris, sec, cabin, wheel, flare, flaps, mirrors, num, numTxt: m.num, merged, flush, wheels, pivots, body };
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
  // a Group B longtail: a lamp pod on the nose, huge hips, a big rear wing, a roof snorkel (the Taurus and the Seiza)
  longtail(k) {
    const { box, cabin, flaps, mirrors, num, cylz } = k, { pair, band, sew, both, spoked, row, wing, pipes, heads } = coach(k, [[-2.15, 0.88, 0.4, 0.9], [-2.0, 0.96, 0.3, 0.96], [-1.2, 1.0, 0.24, 0.98], [-0.4, 0.86, 0.22, 0.82], [0.5, 0.85, 0.22, 0.8], [1.2, 0.92, 0.22, 0.74], [1.75, 0.86, 0.24, 0.6], [1.95, 0.8, 0.26, 0.52]], { k: 0.45, d: 0.86, s: 0.97, c: 0.03 });
    spoked(0.82, 1.22, 0.31, 0.26, true, { n: 8, sw: 0.16, flare: [0.2, 0.96] }); spoked(0.86, -1.22, 0.34, 0.34, false, { n: 8, sw: 0.16, flare: [0.24, 1.02] });
    wing(-1.95, 1.34, 1.86, 0.42, { post: 0.4, px: 0.72, ends: 0.3, two: 0.14 }); box(0.4, 0.16, 0.8, 'body', 0, 1.3, -0.45); box(0.34, 0.1, 0.04, 'dark', 0, 1.31, -0.04); box(1.4, 0.2, 0.3, 'body', 0, 0.74, 1.72); row([-0.5, -0.17, 0.17, 0.5], 0.74, 1.84, 0.13); heads(0.62, 0.43, 1.95, 0.22, 0.1);
    band(-2.0, 1.9, 0, 0.25); band(-2.0, 1.9, 0.55, 0.62); pair(0.7, 1.55, 0.14, 0.26); sew(); both(s => { for (const x of [0.7, 0.44]) cylz(0.1, 0.06, 'tail', s * x, 0.7, -2.18); box(0.6, 0.28, 0.06, 'dark', s * 0.52, 0.7, -2.14); }); box(0.6, 0.2, 0.06, 'dark', 0, 0.5, -2.14); pipes([-0.12, 0.12], 0.5, -2.2, 0.06);
    num(k.numTxt || '8', 0.92, 0.56, 0.05, 0.5, 0.42); mirrors(0.84, 0.92, 0.5); flaps(0.9, 0.34, -1.3);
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
  // a 90s turbo saloon: bonnet scoop, fog lamps, a tall boot wing (the Meridian)
  saloon(k) {
    const { box, cylz, cabin, flaps, mirrors, num } = k, { deck, band, sew, both, spoked, row, wing, pipes, heads, tails } = coach(k, [[-2.2, 0.78, 0.36, 0.9], [-2.05, 0.85, 0.28, 0.98], [-1.2, 0.88, 0.24, 0.98], [0.2, 0.86, 0.22, 0.92], [1.2, 0.87, 0.22, 0.86], [1.9, 0.8, 0.24, 0.74], [2.12, 0.7, 0.28, 0.64]], { k: 0.45, d: 0.84, s: 0.96, c: 0.04 });
    for (const z of [1.35, -1.3]) spoked(0.8, z, 0.33, 0.25, z > 0, { flare: [0.13, 0.93] });
    box(0.62, 0.13, 0.5, 'body', 0, 0.94, 1.15, 0.1); box(0.52, 0.08, 0.04, 'dark', 0, 0.96, 1.42); wing(-2.0, 1.42, 1.5, 0.34, { post: 0.5, px: 0.55, ends: 0.16, em: 'body' }); heads(0.45, 0.53, 2.11, 0.34, 0.13); box(0.5, 0.12, 0.05, 'dark', 0, 0.53, 2.12);
    both(s => { cylz(0.14, 0.06, 'dark', s * 0.52, 0.4, 2.14); cylz(0.12, 0.04, 'fog', s * 0.52, 0.4, 2.18); }); box(0.6, 0.12, 0.05, 'dark', 0, 0.36, 2.14); row([-0.36, -0.12, 0.12, 0.36], 0.74, 2.2, 0.1); box(0.94, 0.05, 0.18, 'dark', 0, 0.62, 2.16); tails(0.56, 0.74, -2.18, 0.4, 0.15);
    band(-2.05, 0.2, 0.1, 0.5, 0.1, 0.16); band(-2.05, 1.9, 0.02, 0.08); deck(1.45, 2.0, -0.5, -0.28); deck(1.45, 2.0, -0.28, 0.28); deck(1.45, 2.0, 0.28, 0.5); sew(); box(0.36, 0.1, 0.34, 'dark', 0, 1.46, 0); pipes([0.5], 0.4, -2.24, 0.08);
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
// a car that rolls on its wheels (phys.lift: the share of the body's roll the wheels take): the outside wheels stay on the
// ground and the inside ones nearly lift, while the body rolls the whole way. Worked out from the root's pose whenever its
// matrices are, so it holds for your car, ghosts, replays and other players alike; looks only
function leanWheels(cm, share) {
  const root = cm.root, pv = cm.wheels.map(w => w.parent), base = pv.map(p => p.position.clone()), t = Math.abs(base[0].x); let hint;
  pv.forEach(p => { p.rotation.order = 'ZYX'; }); // the roll outside the steering
  const pose = () => {
    let r = 0;
    if (root.parent === GFX.scene && G.st && root.visible) {
      const st = G.st, x = root.position.x, z = root.position.z, c = Math.cos(root.rotation.y) * t, s = -Math.sin(root.rotation.y) * t;
      const q = st.project(x, z, hint); hint = q ? q.i : undefined;
      const a = st.heightAt(x + c, z + s, hint), b = st.heightAt(x - c, z - s, hint), rel = wrapA(root.rotation.z - clamp(Math.atan2(a - b, 2 * t), -0.6, 0.6));
      r = rel * clamp((0.7 - Math.abs(rel)) / 0.3, 0, 1) * clamp(1 - (root.position.y - (a + b) / 2 - 0.1) / 0.4, 0, 1); // none in the air or rolling over
    }
    const f = -r * (1 - share), cs = Math.cos(f), sn = Math.sin(f), up = t * Math.sin(Math.abs(r) * share);
    for (let i = 0; i < pv.length; i++) {
      if (pv[i].parent !== cm.body || cm.dmg.k > 0) continue; // a crash has them
      const b = base[i], y = b.y + up; pv[i].position.set(b.x * cs - y * sn, b.x * sn + y * cs, b.z); pv[i].rotation.z = f;
    }
  };
  const upd = root.updateMatrixWorld; root.updateMatrixWorld = function (force) { pose(); upd.call(root, force); };
}
function buildLofted(key, S, C, m) {
  const { root, body, mBody, mDark, mHead, mTail, mGlass, std } = m, k = bodyKit(Object.assign({ C, num: S.num }, m));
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

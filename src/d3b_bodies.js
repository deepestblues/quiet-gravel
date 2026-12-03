/* ============================================================
   Lofted car bodies (shape.build names one): the Fjord estate and the Mesa pick-up. buildCarFor makes the materials and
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
  const mirrors = (x, y, z) => { for (const s of [1, -1]) { box(0.12, 0.03, 0.03, 'dark', s * (x - 0.04), y - 0.03, z); box(0.15, 0.1, 0.08, 'dark', s * (x + 0.05), y, z); } };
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
  return { box, cylz, add, loft, sec, cabin, wheel, flare, flaps, mirrors, num, flush, wheels, pivots };
}
const BODIES = {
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
function buildLofted(key, S, C, m) {
  const { root, body, mBody, mDark, mHead, mTail, mGlass, std } = m, k = bodyKit(Object.assign({ C }, m));
  BODIES[S.build](k); k.flush();
  const put = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); };
  // paint job extras, where the body has room for them (shape.deck: the bonnet's height, middle and slope, shape.door: the half width)
  if (C.decal) {
    const dw = 1.1, dh = 0.2, mat = new THREE.MeshStandardMaterial({ map: skinDecalTex(C.decal, dw, dh), roughness: 0.5, flatShading: true });
    for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(dw, dh); g.rotateY(s * Math.PI / 2); put(g, mat, s * S.door, S.bodyY + 0.1, 0.1); }
    const g = new THREE.PlaneGeometry(1.1, 0.31); g.rotateX(-Math.PI / 2 + S.deck[2]); g.rotateY(Math.PI); put(g, mat, 0, S.deck[0], S.deck[1]);
  }
  if (C.lightbar) {
    put(new THREE.BoxGeometry(1.1, 0.08, 0.28), mDark, 0, S.roof[0], S.roof[1]);
    for (const [x, c] of [[-0.28, '#e8352c'], [0.28, '#2f6fe0']]) put(new THREE.BoxGeometry(0.4, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 }), x, S.roof[0] + 0.09, S.roof[1]);
  }
  const cm = { root, body, wheels: k.wheels, pivots: k.pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  return cm;
}

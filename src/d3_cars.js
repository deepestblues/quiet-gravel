/* ============================================================
   Cars: three rally cars and three 4x4s, each a homage to a famous real car
   (fictional names). Shape drives the low-poly mesh; phys overrides CARP; handling picks a preset.
   ============================================================ */
const CARP_BASE = Object.assign({}, CARP);
const CARS = {
  vierling: {
    mode: 'rally', name: 'Vierling S1', homage: 'boxy 80s turbo coupé, four-wheel drive', handling: 'carry',
    feel: 'Planted and stable: momentum follows the nose.',
    colors: { body: '#ece7dc', stripe: '#c2452d', hub: '#bdb7aa' },
    shape: { L: 4.2, W: 1.84, bodyH: 0.56, bodyY: 0.64, noseLen: 0.5, noseDrop: 0.1, flares: true,
      cab: { w: 1.62, h: 0.6, l: 2.2, z: -0.25, tx: 0.9, tz: 0.8, shift: -0.12 }, wheel: { r: 0.34, w: 0.28, x: 0.86, zf: 1.32, zr: -1.3 },
      spoiler: 'lip', pod: true },
    phys: { m: 1290, I: 1800, tq: 1.08, grip: 1.0 },
  },
  cuneo: {
    mode: 'rally', name: 'Cuneo HF', homage: 'wedge-shaped 70s mid-engine', handling: 'drift',
    feel: 'Light and twitchy: the handbrake breaks it loose, steering sets the angle.',
    colors: { body: '#3d6b52', stripe: '#efe6d2', hub: '#d8d2c4' },
    shape: { L: 3.75, W: 1.88, bodyH: 0.5, bodyY: 0.6, noseLen: 1.7, noseDrop: 0.3, flares: true,
      cab: { w: 1.62, h: 0.56, l: 1.75, z: 0.05, tx: 0.78, tz: 0.6, shift: 0.05 }, wheel: { r: 0.34, w: 0.3, x: 0.88, zf: 1.15, zr: -1.18 },
      spoiler: 'roof', pod: true },
    phys: { m: 1000, I: 1350, a: 1.3, b: 1.0, tq: 0.95, grip: 1.0 },
  },
  seiza: {
    mode: 'rally', name: 'Seiza 555', homage: 'blue-and-gold 90s saloon', handling: 'drift_v9',
    feel: 'Balanced: the handbrake breaks it loose, steering sets the angle, and countersteer eases it straight.',
    colors: { body: '#24427c', stripe: '#d9b54a', hub: '#d9b54a' },
    shape: { L: 4.35, W: 1.78, bodyH: 0.55, bodyY: 0.62, noseLen: 0.6, noseDrop: 0.15,
      cab: { w: 1.58, h: 0.62, l: 2.3, z: -0.35, tx: 0.82, tz: 0.7, shift: -0.1 }, wheel: { r: 0.34, w: 0.27, x: 0.85, zf: 1.35, zr: -1.32 },
      spoiler: 'wing', pod: false, scoop: true },
    phys: { m: 1230, I: 1750, tq: 1.0, grip: 1.0 },
  },
  warden: {
    mode: 'offroad', name: 'Warden 110', homage: 'classic boxy British 4×4', handling: 'carry',
    feel: 'Climbs anything, wades deep, rolls like a boat.',
    colors: { body: '#55644a', stripe: '#e6dccb', hub: '#c9c4b8' },
    shape: { L: 4.4, W: 1.86, bodyH: 0.82, bodyY: 1.02, noseLen: 0.3, noseDrop: 0.04,
      cab: { w: 1.74, h: 0.86, l: 2.6, z: -0.45, tx: 0.97, tz: 0.94, shift: -0.02 }, wheel: { r: 0.46, w: 0.32, x: 0.86, zf: 1.42, zr: -1.38 },
      snorkel: true, spareBonnet: true, rack: true, round: true, bullbar: true },
    phys: { m: 1900, I: 2600, hcg: 0.78, tq: 1.2, final: 6.8, grip: 1.04, looseGrip: 1.18, wade: 0.35 },
  },
  ridgeback: {
    mode: 'offroad', name: 'Ridgeback 70', homage: 'long-wheelbase Japanese land cruiser', handling: 'drift_v9',
    feel: 'Torquey and steady; slides wide and holds it.',
    colors: { body: '#cdb98f', stripe: '#7a4a2e', hub: '#e7e1d4' },
    shape: { L: 4.7, W: 1.92, bodyH: 0.78, bodyY: 0.98, noseLen: 0.5, noseDrop: 0.08, flares: true,
      cab: { w: 1.76, h: 0.82, l: 2.8, z: -0.5, tx: 0.95, tz: 0.9, shift: -0.05 }, wheel: { r: 0.45, w: 0.32, x: 0.88, zf: 1.5, zr: -1.45 },
      rack: true, spareRear: true },
    phys: { m: 2050, I: 2900, hcg: 0.75, tq: 1.3, final: 6.3, grip: 1.06, looseGrip: 1.2, wade: 0.4 },
  },
  ranger: {
    mode: 'offroad', name: 'Ranger CJ', homage: 'short open-top American jeep', handling: 'drift',
    feel: 'Short and nimble: bouncy, quick to rotate, easy to throw around.',
    colors: { body: '#9c3a2c', stripe: '#e8dcc4', hub: '#d8d2c4' },
    shape: { L: 3.6, W: 1.72, bodyH: 0.66, bodyY: 0.92, noseLen: 0.9, noseDrop: 0.06,
      open: true, cab: { w: 1.6, h: 0.5, l: 1.7, z: -0.45, tx: 1, tz: 1, shift: 0 }, wheel: { r: 0.43, w: 0.3, x: 0.82, zf: 1.15, zr: -1.05 },
      round: true, spareRear: true },
    phys: { m: 1450, I: 1700, hcg: 0.7, tq: 1.02, final: 6.1, grip: 1.0, looseGrip: 1.14, wade: 0.5 },
  },
};
const CARS_BY_MODE = { rally: ['vierling', 'cuneo', 'seiza'], offroad: ['warden', 'ridgeback', 'ranger'] };

function applyCarPhysics(key) {
  const spec = CARS[key]; Object.assign(CARP, CARP_BASE, { tq: 1, grip: 1, looseGrip: 1, wade: 1 }, spec.phys);
  setHandling(spec.handling);
}

function buildCarFor(key, colorsOverride) {
  const spec = CARS[key], S = spec.shape, C = Object.assign({}, spec.colors, colorsOverride || {});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const mBody = std(C.body, { roughness: 0.45 }), mStripe = std(C.stripe, { roughness: 0.5 });
  const mDark = std('#2b2c2d', { roughness: 0.8 }), mGlass = std('#36424b', { roughness: 0.25, metalness: 0.2 });
  const mHead = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0.0, roughness: 0.3 });
  const mTail = new THREE.MeshStandardMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0.0, roughness: 0.4 });
  const mWheel = std('#2a2928', { roughness: 0.9 }), mHub = std(C.hub || '#bdb7aa', { roughness: 0.5 });
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const L = S.L, W = S.W, hz = L / 2, top = S.bodyY + S.bodyH / 2;
  // lower body, nose sloped down over noseLen (a wedge when long)
  const lower = new THREE.BoxGeometry(W, S.bodyH, L, 4, 2, 8);
  { const p = lower.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if (y > 0 && z > hz - S.noseLen) p.setY(i, y - S.noseDrop * (z - (hz - S.noseLen)) / S.noseLen); if (y > 0 && z < -hz + 0.2) p.setY(i, y - 0.05); } lower.computeVertexNormals(); }
  add(lower, mBody, 0, S.bodyY, 0).userData.deform = true;
  // cabin
  const cb = S.cab, cabY = top + cb.h / 2 - 0.02;
  if (!S.open) {
    const cab = new THREE.BoxGeometry(cb.w, cb.h, cb.l, 3, 2, 4);
    { const p = cab.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * cb.tx); p.setZ(i, p.getZ(i) * cb.tz + cb.shift); } cab.computeVertexNormals(); }
    add(cab, mGlass, 0, cabY, cb.z).userData.deform = true;
    add(new THREE.BoxGeometry(cb.w * cb.tx * 0.96, 0.07, cb.l * cb.tz * 0.94, 3, 1, 3), mBody, 0, cabY + cb.h / 2 + 0.02, cb.z + cb.shift).userData.deform = true;
    add(new THREE.BoxGeometry(0.42, 0.02, cb.l * cb.tz * 0.8), mStripe, 0, cabY + cb.h / 2 + 0.065, cb.z + cb.shift);
  } else {
    // open top: seats, windscreen frame, roll bar
    for (const x of [-0.38, 0.38]) add(new THREE.BoxGeometry(0.5, 0.5, 0.5), mDark, x, top + 0.2, cb.z);
    add(new THREE.BoxGeometry(cb.w, 0.5, 0.06), mGlass, 0, top + 0.25, cb.z + cb.l / 2 + 0.3).userData.deform = true;
    for (const x of [-0.72, 0.72]) add(new THREE.BoxGeometry(0.08, 0.95, 0.08), mDark, x, top + 0.47, cb.z - 0.4);
    add(new THREE.BoxGeometry(1.52, 0.08, 0.08), mDark, 0, top + 0.94, cb.z - 0.4);
  }
  // stripes: bonnet and a side band
  add(new THREE.BoxGeometry(0.42, 0.02, Math.min(1.2, S.noseLen + 0.8)), mStripe, 0, top + 0.01 - S.noseDrop * 0.4, hz - Math.min(1.2, S.noseLen + 0.8) / 2 - 0.15);
  add(new THREE.BoxGeometry(W + 0.02, 0.14, L * 0.5), mStripe, 0, S.bodyY + 0.02, -0.1);
  // wheel-arch flares
  if (S.flares) for (const [x, z] of [[1, S.wheel.zf], [-1, S.wheel.zf], [1, S.wheel.zr], [-1, S.wheel.zr]]) add(new THREE.BoxGeometry(0.18, 0.3, S.wheel.r * 2.6), mBody, x * (W / 2 + 0.04), S.bodyY + 0.06, z);
  // spoilers
  if (S.spoiler === 'lip') add(new THREE.BoxGeometry(W * 0.92, 0.06, 0.32), mBody, 0, top + 0.08, -hz + 0.2);
  if (S.spoiler === 'roof') add(new THREE.BoxGeometry(W * 0.86, 0.06, 0.36), mBody, 0, cabY + cb.h / 2 + 0.1, cb.z + cb.shift - cb.l * cb.tz / 2 - 0.05);
  if (S.spoiler === 'wing') { add(new THREE.BoxGeometry(W * 0.95, 0.07, 0.42), mBody, 0, top + 0.5, -hz + 0.25); for (const x of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.07, 0.46, 0.2), mDark, x, top + 0.25, -hz + 0.25); }
  if (S.scoop) add(new THREE.BoxGeometry(0.5, 0.1, 0.45), mDark, 0, top + 0.04 - S.noseDrop * 0.3, hz - 0.9);
  // lights
  const fz = hz + 0.01, ly = S.bodyY + S.bodyH * 0.18 - (S.noseDrop > 0.2 ? 0.05 : 0);
  if (S.round) for (const x of [-0.6, 0.6]) { const g = new THREE.CylinderGeometry(0.15, 0.15, 0.06, 8); g.rotateX(Math.PI / 2); add(g, mHead, x, ly + 0.05, fz); }
  else for (const x of [-0.62, 0.62]) add(new THREE.BoxGeometry(0.34, 0.13, 0.05), mHead, x, ly, fz);
  for (const x of [-0.66, 0.66]) add(new THREE.BoxGeometry(0.3, 0.13, 0.05), mTail, x, S.bodyY + S.bodyH * 0.25, -hz - 0.01);
  if (S.pod) { add(new THREE.BoxGeometry(1.3, 0.2, 0.18), mDark, 0, top + 0.08 - S.noseDrop, hz - 0.1); for (const x of [-0.48, -0.16, 0.16, 0.48]) add(new THREE.BoxGeometry(0.22, 0.14, 0.04), mHead, x, top + 0.08 - S.noseDrop, hz); }
  // bumpers & flaps
  add(new THREE.BoxGeometry(W + 0.06, 0.18, 0.2), mDark, 0, S.bodyY - S.bodyH / 2 + 0.08, hz + 0.02);
  add(new THREE.BoxGeometry(W + 0.06, 0.18, 0.2), mDark, 0, S.bodyY - S.bodyH / 2 + 0.08, -hz - 0.02);
  for (const x of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.34, 0.3, 0.04), mDark, x, S.wheel.r - 0.04, S.wheel.zr - S.wheel.r - 0.06);
  // 4x4 kit
  if (S.bullbar) { for (const x of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.08, 0.55, 0.08), mDark, x, S.bodyY, hz + 0.18); add(new THREE.BoxGeometry(1.2, 0.08, 0.08), mDark, 0, S.bodyY + 0.25, hz + 0.18); }
  if (S.snorkel) { add(new THREE.BoxGeometry(0.12, 1.0, 0.12), mDark, -W / 2 - 0.02, top + 0.35, hz - 1.15); add(new THREE.BoxGeometry(0.14, 0.12, 0.26), mDark, -W / 2 - 0.02, top + 0.86, hz - 1.08); }
  if (S.rack) { const ry = S.open ? top + 1.0 : cabY + cb.h / 2 + 0.14; add(new THREE.BoxGeometry(cb.w * 0.95, 0.05, cb.l * 0.85), mDark, 0, ry, cb.z); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(cb.w * 0.6, 0.18, 0.5), std(['#6b5a48', '#55644a', '#4a4845'][k]), (k - 1) * 0.1, ry + 0.12, cb.z - 0.6 + k * 0.6); }
  const spare = (x, y, z, rx) => { const g = new THREE.CylinderGeometry(S.wheel.r * 0.95, S.wheel.r * 0.95, 0.26, 10); g.rotateX(rx); add(g, mWheel, x, y, z); };
  if (S.spareBonnet) spare(0, top + 0.12, hz - 0.75, 0);
  if (S.spareRear) spare(0, S.bodyY + 0.05, -hz - 0.16, Math.PI / 2);
  // wheels
  const wg = new THREE.CylinderGeometry(S.wheel.r, S.wheel.r, S.wheel.w, 10); wg.rotateZ(Math.PI / 2);
  const hg = new THREE.CylinderGeometry(S.wheel.r * 0.5, S.wheel.r * 0.5, S.wheel.w + 0.01, 6); hg.rotateZ(Math.PI / 2);
  const wheels = [], pivots = [];
  for (const [x, z, front] of [[S.wheel.x, S.wheel.zf, 1], [-S.wheel.x, S.wheel.zf, 1], [S.wheel.x, S.wheel.zr, 0], [-S.wheel.x, S.wheel.zr, 0]]) {
    const pv = new THREE.Group(); pv.position.set(x, S.wheel.r, z); body.add(pv);
    const spin = new THREE.Group(); pv.add(spin);
    add(wg, mWheel, 0, 0, 0, spin); add(hg, mHub, 0, 0, 0, spin);
    wheels.push(spin); if (front) pivots.push(pv);
  }
  const cm = { root, body, wheels, pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  return cm;
}

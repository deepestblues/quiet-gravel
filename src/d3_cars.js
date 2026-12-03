/* ============================================================
   Cars: the rally cars, each a homage to a famous real car
   (fictional names). Shape drives the low-poly mesh; phys overrides CARP; handling picks a preset.
   ============================================================ */
const CARP_BASE = Object.assign({}, CARP);
/* Stats drive the physics. hp sets the torque scale (the shared torque curve peaks at HP_PEAK), mass sets m and,
   with iK, the yaw inertia; grip multiplies tyre friction (gripF / gripR shift it between the axles: below 1 at the
   front understeers); brake is the pedal force in kN; top is the gearing's top speed in 6th at the redline (drag may
   stop the car short of it); handling picks a HANDLING preset. Optional: fd front torque share, aero downforce in
   N/(m/s)^2, cd drag factor, a/b axle distances, hcg, looseGrip on gravel/snow/mud/off-road, lean (how much further the body rolls and pitches; looks only). */
const HP_PEAK = (() => { let b = 0; for (let r = 1000; r <= 7800; r += 10) b = Math.max(b, torqueAt(r) * r * TAU / 60); return b / 745.7; })();
// top speed the gearing gives for a final drive (so the two original cars keep their exact ratios)
const gearTop = (final) => 7800 * TAU * CARP_BASE.rw / (60 * CARP_BASE.gears[5] * final) * 3.6;
const CARS = {
  cuneo: {
    mode: 'rally', name: 'Cuneo HF', homage: 'wedge-shaped 70s mid-engine', handling: 'drift', role: 'Baseline',
    feel: 'Light and twitchy: the handbrake breaks it loose, steering sets the angle.',
    colors: { body: '#3d6b52', stripe: '#efe6d2', hub: '#d8d2c4' },
    shape: { L: 3.75, W: 1.88, bodyH: 0.5, bodyY: 0.6, noseLen: 1.7, noseDrop: 0.3, flares: true,
      cab: { w: 1.62, h: 0.56, l: 1.75, z: 0.05, tx: 0.78, tz: 0.6, shift: 0.05 }, wheel: { r: 0.34, w: 0.3, x: 0.88, zf: 1.15, zr: -1.18 },
      spoiler: 'roof', pod: true },
    stats: { hp: 0.95 * HP_PEAK, mass: 1000, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // exactly version 29's Cuneo (tq 0.95, final 5.6)
    phys: { I: 1350, a: 1.3, b: 1.0, final: 5.6 },
  },
  seiza: {
    mode: 'rally', name: 'Fjord 245', homage: 'Scandinavian brick estate', handling: 'drift_v9', role: 'Balanced', // the Seiza 555 until 2026-12-03 (the key stays: saved times and picks use it)
    feel: 'Balanced: the handbrake breaks it loose, steering sets the angle, and countersteer eases it straight.',
    colors: { body: '#2c5d86', stripe: '#f0b93a', hub: '#e9e6dd' },
    shape: { build: 'fjord', L: 4.7, W: 1.78, bodyH: 0.6, bodyY: 0.62, deck: [0.965, 1.5, 0.045], door: 0.91, roof: [1.56, 0.1], wheel: { r: 0.33, w: 0.24, x: 0.77, zf: 1.42, zr: -1.32 } },
    stats: { hp: HP_PEAK, mass: 1230, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // version 29's Seiza
    phys: { I: 1750, final: 5.6 },
  },
  taurus: {
    mode: 'rally', name: 'Taurus V8', homage: 'heavy V8 rally-raid coupé', handling: 'drift_v9', role: 'Heavy',
    feel: 'Huge pull and a high top speed, but it pushes wide in corners and needs braking early.',
    colors: { body: '#7d2f2a', stripe: '#e9dfc9', hub: '#bdb7aa' },
    shape: { L: 4.55, W: 1.96, bodyH: 0.6, bodyY: 0.66, noseLen: 0.8, noseDrop: 0.12, flares: true,
      cab: { w: 1.7, h: 0.58, l: 2.2, z: -0.45, tx: 0.84, tz: 0.72, shift: -0.12 }, wheel: { r: 0.36, w: 0.32, x: 0.9, zf: 1.45, zr: -1.42 },
      spoiler: 'wing', pod: true, scoop: true },
    stats: { hp: 440, mass: 1480, grip: 1.0, brake: 14.5, top: 230 },
    phys: { iK: 1.55, a: 1.12, b: 1.4, hcg: 0.56, gripF: 0.88, gripR: 1.04 },
  },
  piuma: {
    mode: 'rally', name: 'Piuma 600', homage: 'tiny 70s Italian hot hatch', handling: 'drift', role: 'Light',
    feel: 'Feather-light and darty, with brakes that bite hard. Short on power: carry your speed.',
    colors: { body: '#e3b23c', stripe: '#2a2824', hub: '#efe6d2' },
    shape: { L: 3.35, W: 1.7, bodyH: 0.5, bodyY: 0.58, noseLen: 0.55, noseDrop: 0.1, flares: true,
      cab: { w: 1.5, h: 0.6, l: 1.75, z: -0.25, tx: 0.86, tz: 0.78, shift: -0.05 }, wheel: { r: 0.31, w: 0.26, x: 0.8, zf: 1.08, zr: -1.06 },
      spoiler: 'lip', pod: true },
    stats: { hp: 178, mass: 780, grip: 1.035, brake: 15.5, top: 180 },
    phys: { iK: 1.22, a: 1.05, b: 1.0, hcg: 0.48 },
  },
  meridian: {
    mode: 'rally', name: 'Meridian R4', homage: '90s Japanese turbo four-wheel-drive hatch', handling: 'drift', role: 'All-rounder',
    feel: 'No weak spot: decent pull, decent brakes, and a slide that’s easy to hold.',
    colors: { body: '#24427c', stripe: '#d9b54a', hub: '#d9b54a' },
    shape: { L: 4.15, W: 1.8, bodyH: 0.54, bodyY: 0.62, noseLen: 0.7, noseDrop: 0.14, flares: true,
      cab: { w: 1.6, h: 0.62, l: 2.15, z: -0.3, tx: 0.84, tz: 0.72, shift: -0.08 }, wheel: { r: 0.34, w: 0.28, x: 0.86, zf: 1.3, zr: -1.28 },
      spoiler: 'wing', pod: true },
    stats: { hp: 278, mass: 1160, grip: 1.0, brake: 15.5, top: 202 },
    phys: { iK: 1.38, a: 1.2, b: 1.25 },
  },
  mesa: {
    mode: 'rally', name: 'Mesa 66', homage: '70s desert pick-up', handling: 'soft', role: 'Soft', noRival: true,
    feel: 'Soft and forgiving: it leans a long way, slides on a flick without the handbrake, and catches itself.',
    colors: { body: '#e6dfcd', stripe: '#d0562c', hub: '#c8c4b8' },
    shape: { build: 'mesa', L: 4.6, W: 1.86, bodyH: 0.6, bodyY: 0.78, deck: [1.13, 1.45, 0.04], door: 0.93, roof: [1.7, 0.05], wheel: { r: 0.44, w: 0.32, x: 0.83, zf: 1.35, zr: -1.45 } },
    stats: { hp: Math.round(HP_PEAK * 0.92), mass: 1060, grip: 1.0, brake: 15, top: gearTop(5.9) }, // the lab's Kaze GT as it was before its retuning (PR 169)
    phys: { I: 1480, final: 5.9, lean: 2.4 },
  },
  vortex: {
    mode: 'rally', name: 'Vortex F1', homage: 'V10-era open-wheel single seater', handling: 'grip', role: 'Circuit', noRival: true,
    feel: 'Glued to tarmac by downforce and enormous brakes. It will not hold a drift, and slicks hate gravel.',
    colors: { body: '#c8382c', stripe: '#f1ece2', hub: '#2a2928' },
    shape: { L: 4.7, W: 1.8, bodyH: 0.34, bodyY: 0.42, noseLen: 1.6, noseDrop: 0.1, f1: true,
      cab: { w: 0.7, h: 0.3, l: 1.0, z: -0.1, tx: 1, tz: 1, shift: 0 }, wheel: { r: 0.34, w: 0.38, x: 0.82, zf: 1.55, zr: -1.45 } },
    stats: { hp: 760, mass: 640, grip: 1.42, brake: 30, top: 330 },
    phys: { iK: 1.5, a: 1.75, b: 1.25, hcg: 0.3, fd: 0, aero: 2.4, cd: 1.15, looseGrip: 0.62, gripF: 0.96, gripR: 1.12, tc: 0.88 },
  },
};
const CARS_BY_MODE = { rally: ['cuneo', 'seiza', 'taurus', 'piuma', 'meridian', 'mesa', 'vortex'] };
const RIVAL_MODELS = CARS_BY_MODE.rally.filter(k => !CARS[k].noRival);
// stats -> physics. Cuneo and Seiza come out exactly as version 29 had them.
function carPhysFromStats(spec) {
  const S = spec.stats, P = spec.phys || {};
  const final = 7800 * TAU * CARP_BASE.rw / (60 * CARP_BASE.gears[5] * (S.top / 3.6));
  return Object.assign({ tq: S.hp / HP_PEAK, m: S.mass, I: P.I || S.mass * (P.iK || 1.4), grip: S.grip, brakeF: S.brake * 1000, final }, P);
}
function applyCarPhysics(key) {
  const spec = CARS[key]; for (const k in CARP) delete CARP[k]; // nothing only the last car had stays (the F1's traction control)
  Object.assign(CARP, CARP_BASE, { tq: 1, grip: 1, looseGrip: 1, wade: 1, gripF: 1, gripR: 1, fd: 0.42, aero: 0, cd: 1, brakeF: 15500 }, carPhysFromStats(spec));
  setHandling(spec.handling);
}

/* Paint jobs: any car can wear any of these once it is unlocked (g9_campaign: gold on a stage unlocks one, gold on
   every stage unlocks Solid Gold). body/stripe/hub colours; metal/rough for the paint; decal: lettering on the doors
   and the bonnet (or a chequer); lightbar: a police light bar on the roof; shine: polished metal that reflects the sky
   (skinShineEnv) with glints twinkling over the body (skinShine). 'factory' is the car's own colours. Paints that
   looked too alike from the top-down camera were taken out (Alpine like ETH, Sisu like Chequered, Bivouac like
   Edelweiss, Sakura like Miami). */
// the paint jobs: the factory colours, one for each stage with a look of its own (won with its gold, SKIN_FOR_GOLD in
// g9_campaign) and Solid Gold for gold everywhere. A saved paint that is no longer here falls back to the factory's
const SKINS = {
  factory: { name: 'Factory' },
  police: { name: 'Police', body: '#16181c', stripe: '#f4f4f0', hub: '#d8d8d8', decal: { text: 'POLICE', fg: '#16181c', bg: '#f4f4f0' }, lightbar: true },
  rust: { name: 'Rust', body: '#8c4a2f', stripe: '#3a2a22', hub: '#3a2a22', rough: 0.9 },
  dockyard: { name: 'Dockyard', body: '#e3b23c', stripe: '#1f1f1f', hub: '#1f1f1f' },
  neon: { name: 'Neon', body: '#15171b', stripe: '#7dff5a', hub: '#7dff5a' },
  chequered: { name: 'Chequered', body: '#f4f4f0', stripe: '#16181c', hub: '#16181c', decal: { checks: true, fg: '#16181c', bg: '#f4f4f0' } },
  eth: { name: 'ETH', body: '#215caf', stripe: '#f4f4f0', hub: '#f4f4f0', decal: { text: 'ETH zürich', fg: '#ffffff', bg: '#215caf', eth: true } },
  ranger: { name: 'Ranger', body: '#3f5a3a', stripe: '#c8b183', hub: '#c8b183', decal: { text: 'PARK RANGER', fg: '#f1ede4', bg: '#3f5a3a' } },
  miami: { name: 'Miami', body: '#f2a0c0', stripe: '#2fb0b0', hub: '#2fb0b0' },
  riviera: { name: 'Riviera', body: '#8fbfdc', stripe: '#e8742c', hub: '#e8742c' }, // light blue with an orange stripe, after the old endurance racers
  flightdeck: { name: 'Flight Deck', body: '#4a535c', stripe: '#e3b23c', hub: '#e3b23c', rough: 0.7 },
  aurora: { name: 'Aurora', body: '#163a4a', stripe: '#6fe3b8', hub: '#9fd8f0' },
  edelweiss: { name: 'Edelweiss', body: '#f4f3ee', stripe: '#c8202d', hub: '#c8202d' },
  gold: { name: 'Solid Gold', body: '#ffc845', stripe: '#e0a632', hub: '#fbe39a', metal: 1, rough: 0.3, shine: true },
};
// a decal's canvas: lettering (ETH: a bold ETH and a light zürich) or a chequer
function skinDecalTex(d, w, h) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.max(64, Math.round(512 * h / w)); const x = cv.getContext('2d');
  x.fillStyle = d.bg; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = d.fg;
  if (d.checks) { const q = cv.height / 2; for (let i = 0; i * q < cv.width; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(i * q, j * q, q, q); }
  else if (d.eth) { x.textBaseline = 'middle'; x.font = `700 ${cv.height * 0.7}px Jost, Futura, "Helvetica Neue", sans-serif`; const a = x.measureText('ETH ').width; x.font = `300 ${cv.height * 0.62}px Jost, Futura, "Helvetica Neue", sans-serif`; const b = x.measureText('zürich').width, s = (cv.width - a - b) / 2;
    x.font = `700 ${cv.height * 0.7}px Jost, Futura, "Helvetica Neue", sans-serif`; x.fillText('ETH', s, cv.height * 0.54); x.font = `300 ${cv.height * 0.62}px Jost, Futura, "Helvetica Neue", sans-serif`; x.fillText('zürich', s + a, cv.height * 0.56); }
  else { let fs = cv.height * 0.72; x.font = `600 ${fs}px Jost, Futura, "Helvetica Neue", sans-serif`; while (x.measureText(d.text).width > cv.width * 0.92) { fs -= 4; x.font = `600 ${fs}px Jost, Futura, "Helvetica Neue", sans-serif`; } x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.text, cv.width / 2, cv.height * 0.54); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
}
// polished paint: the sky it reflects, a cube of gradients made once (a warm white sky, a bright band at the horizon,
// sandy ground; a blue sky turned the gold olive), so metal doesn't go black where no light falls on it
const SHINE = { glints: 6, size: 0.55, cycle: 1.6, envDay: 1.35, envNight: 0.3 };
function skinShineEnv() {
  if (skinShineEnv.t) return skinShineEnv.t;
  const face = (top, mid, bot, band) => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, top); g.addColorStop(0.46, mid); if (band) g.addColorStop(0.5, band); g.addColorStop(0.54, bot); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return cv; };
  const flat = c => face(c, c, c);
  const side = face('#fffaf0', '#ffffff', '#a08458', '#fff6dc');
  const t = new THREE.CubeTexture([side, side, flat('#fff8ea'), flat('#8a7350'), side, side]); t.needsUpdate = true; // +x -x +y -y +z -z
  return (skinShineEnv.t = t);
}
// the glints: a few soft stars that flare on the body and fade, each at a new spot every cycle; the reflection
// follows the light (dim at night) so the gold doesn't glow in the dark
function skinShine(cm, C) {
  if (!C.shine) return cm;
  const S = cm.shape, mats = []; cm.root.traverse(o => { if (o.isMesh && o.material && o.material.envMap) mats.push(o.material); });
  const L = S.L || 4, W = S.W || 1.8, y = (S.bodyY || 0.5) + (S.bodyH || 0.5) / 2 + 0.12, mat = new THREE.SpriteMaterial({ map: GFX.glowTex, color: '#fff3c8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let k = 0; k < SHINE.glints; k++) {
    const g = new THREE.Sprite(mat), ph = k / SHINE.glints; let cyc = -1; g.scale.setScalar(0.001); cm.body.add(g);
    g.onBeforeRender = () => {
      const t = performance.now() / 1000 / SHINE.cycle + ph, c = Math.floor(t), u = t - c;
      if (c !== cyc) { cyc = c; g.position.set((Math.random() - 0.5) * W * 0.8, y + Math.random() * 0.35, (Math.random() - 0.5) * L * 0.8); }
      g.scale.setScalar(SHINE.size * Math.pow(Math.sin(Math.PI * u), 6) + 0.001);
      if (k === 0 && typeof GFX !== 'undefined' && GFX.sun) { const day = clamp((GFX.sun.intensity + GFX.hemi.intensity) / 2, 0, 1), e = lerp(SHINE.envNight, SHINE.envDay, day); for (const m of mats) m.envMapIntensity = e; mat.opacity = 0.35 + 0.65 * day; }
    };
  }
  return cm;
}
function buildCarFor(key, colorsOverride) {
  const spec = CARS[key], S = spec.shape, C = Object.assign({}, spec.colors, colorsOverride || {});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const env = C.shine ? { envMap: skinShineEnv(), envMapIntensity: SHINE.envDay } : {};
  const mBody = std(C.body, Object.assign({ roughness: C.rough != null ? C.rough : 0.45, metalness: C.metal || 0.05 }, env)), mStripe = std(C.stripe, Object.assign({ roughness: C.shine ? C.rough : 0.5, metalness: C.metal ? C.metal * 0.8 : 0.05 }, env));
  const mDark = std('#2b2c2d', { roughness: 0.8 }), mGlass = std('#36424b', { roughness: 0.25, metalness: 0.2 });
  const mHead = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0.0, roughness: 0.3 });
  const mTail = new THREE.MeshStandardMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0.0, roughness: 0.4 });
  const mWheel = std('#2a2928', { roughness: 0.9 }), mHub = std(C.hub || '#bdb7aa', Object.assign({ roughness: 0.5 }, C.shine ? Object.assign({ metalness: 1, roughness: C.rough }, env) : {}));
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  if (S.f1) return skinShine(buildF1(key, S, C, { root, body, std, mBody, mStripe, mDark, mGlass, mHead, mTail, mWheel, mHub, add }), C);
  if (S.build) return skinShine(buildLofted(key, S, C, { root, body, std, mBody, mStripe, mDark, mGlass, mHead, mTail, mWheel, mHub }), C); // d3b_bodies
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
  // paint job extras: lettering on both doors and the bonnet, a light bar on the roof
  if (C.decal) {
    const dw = Math.min(1.7, L * 0.42), dh = 0.3, mat = new THREE.MeshStandardMaterial({ map: skinDecalTex(C.decal, dw, dh), roughness: 0.5, flatShading: true });
    for (const sv of [1, -1]) { const g = new THREE.PlaneGeometry(dw, dh); g.rotateY(sv * Math.PI / 2); add(g, mat, sv * (W / 2 + 0.013), S.bodyY + 0.2, -0.1); }
    const bw = Math.min(W * 0.62, 1.1), bh = bw * 0.28, g = new THREE.PlaneGeometry(bw, bh); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);
    add(g, mat, 0, top + 0.03 - S.noseDrop * 0.45, hz - Math.min(1.2, S.noseLen + 0.8) / 2 - 0.15);
  }
  if (C.lightbar && !S.open) {
    const ry = cabY + cb.h / 2 + 0.06, rz = cb.z + cb.shift;
    add(new THREE.BoxGeometry(cb.w * cb.tx * 0.8, 0.08, 0.28), mDark, 0, ry, rz);
    for (const [x, c] of [[-0.24, '#e8352c'], [0.24, '#2f6fe0']]) add(new THREE.BoxGeometry(0.4, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 }), x, ry + 0.09, rz);
  }
  if (S.extra) S.extra({ add, body, mBody, mStripe, mDark, mGlass, mHead, mTail, mHub, std, S, W, L, hz, top, cabY, cb, ly, fz }); // a car's own details (the lab's)
  const cm = { root, body, wheels, pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  return skinShine(cm, C);
}

/* open-wheel single seater: needle nose, front and rear wings, sidepods, airbox, exposed wheels */
function buildF1(key, S, C, k) {
  const { root, body, mBody, mStripe, mDark, mGlass, mHead, mTail, mWheel, mHub, add } = k, hz = S.L / 2, y0 = S.bodyY;
  const taper = (w, h, l, front, back) => { const g = new THREE.BoxGeometry(w, h, l, 2, 2, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) / l + 0.5); const s = lerp(back, front, t); p.setX(i, p.getX(i) * s); if (p.getY(i) > 0) p.setY(i, p.getY(i) * lerp(1, 0.55, Math.max(0, t - 0.4) / 0.6)); } g.computeVertexNormals(); return g; };
  add(taper(0.78, S.bodyH, 2.6, 0.32, 1), mBody, 0, y0, 0.75).userData.deform = true;           // tub and nose
  add(taper(0.7, 0.3, 1.4, 0.9, 0.5), mBody, 0, y0 + 0.05, -1.25).userData.deform = true;       // engine and gearbox, narrowing to the back
  for (const x of [-0.56, 0.56]) add(taper(0.42, 0.34, 1.5, 0.7, 1), mBody, x, y0 - 0.02, -0.35).userData.deform = true; // sidepods
  add(new THREE.BoxGeometry(0.42, 0.42, 1.2), mBody, 0, y0 + 0.36, -0.85).userData.deform = true;  // airbox and engine cover
  add(new THREE.BoxGeometry(0.22, 0.22, 0.32), mDark, 0, y0 + 0.5, -0.3);                         // intake
  add(new THREE.BoxGeometry(0.46, 0.06, 0.62), mDark, 0, y0 + 0.2, 0.25);                         // cockpit rim
  const helm = new THREE.IcosahedronGeometry(0.17, 1); add(helm, mStripe, 0, y0 + 0.34, 0.12);
  add(new THREE.BoxGeometry(0.26, 0.06, 0.04), mGlass, 0, y0 + 0.36, 0.28);                       // visor
  add(new THREE.BoxGeometry(0.06, 0.02, 1.6), mStripe, 0, y0 + S.bodyH / 2 + 0.01, 1.1);           // nose stripe
  // front wing with endplates
  add(new THREE.BoxGeometry(1.86, 0.05, 0.42), mBody, 0, 0.16, hz - 0.15);
  add(new THREE.BoxGeometry(1.7, 0.04, 0.2), mStripe, 0, 0.24, hz - 0.3);
  for (const x of [-0.93, 0.93]) add(new THREE.BoxGeometry(0.03, 0.2, 0.46), mDark, x, 0.22, hz - 0.15);
  // rear wing on two pylons
  add(new THREE.BoxGeometry(1.0, 0.06, 0.36), mBody, 0, 1.0, -hz + 0.2);
  add(new THREE.BoxGeometry(1.0, 0.04, 0.22), mStripe, 0, 0.86, -hz + 0.28);
  for (const x of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.03, 0.5, 0.48), mDark, x, 0.86, -hz + 0.22);
  add(new THREE.BoxGeometry(0.08, 0.5, 0.12), mDark, 0, 0.68, -hz + 0.3);
  // rain light and a pair of tiny headlamps so night stages still work
  add(new THREE.BoxGeometry(0.16, 0.1, 0.04), mTail, 0, 0.36, -hz - 0.02);
  for (const x of [-0.12, 0.12]) add(new THREE.BoxGeometry(0.08, 0.05, 0.03), mHead, x, y0 + 0.06, hz - 0.35);
  // exposed wheels, fat at the back
  const wheels = [], pivots = [];
  for (const [x, z, front] of [[S.wheel.x, S.wheel.zf, 1], [-S.wheel.x, S.wheel.zf, 1], [S.wheel.x + 0.03, S.wheel.zr, 0], [-S.wheel.x - 0.03, S.wheel.zr, 0]]) {
    const w = front ? S.wheel.w : S.wheel.w * 1.3, r = front ? S.wheel.r : S.wheel.r * 1.06;
    const wg = new THREE.CylinderGeometry(r, r, w, 12); wg.rotateZ(Math.PI / 2);
    const hg = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.01, 8); hg.rotateZ(Math.PI / 2);
    const pv = new THREE.Group(); pv.position.set(x, r, z); body.add(pv);
    const spin = new THREE.Group(); pv.add(spin); add(wg, mWheel, 0, 0, 0, spin); add(hg, mHub, 0, 0, 0, spin);
    wheels.push(spin); if (front) pivots.push(pv);
    add(new THREE.BoxGeometry(Math.abs(x) - 0.3, 0.03, 0.06), mDark, Math.sign(x) * (Math.abs(x) + 0.3) / 2, r + 0.02, z); // wishbone
  }
  const cm = { root, body, wheels, pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  return cm;
}

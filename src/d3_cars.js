/* ============================================================
   Cars: the rally cars, each a homage to a famous real car
   (fictional names). Shape drives the low-poly mesh; phys overrides CARP; handling picks a preset.
   ============================================================ */
const CARP_BASE = Object.assign({}, CARP);
/* Stats drive the physics. hp sets the torque scale (the shared torque curve peaks at HP_PEAK), mass sets m and,
   with iK, the yaw inertia; grip multiplies tyre friction (gripF / gripR shift it between the axles: below 1 at the
   front understeers); brake is the pedal force in kN; top is the gearing's top speed in 6th at the redline (drag may
   stop the car short of it); handling picks a HANDLING preset. Optional: fd front torque share, aero downforce in
   N/(m/s)^2, cd drag factor, a/b axle distances, hcg, looseGrip on gravel/snow/mud/off-road. */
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
      spoiler: 'roof', pod: true, livery: 'bands' },
    stats: { hp: 0.95 * HP_PEAK, mass: 1000, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // exactly version 29's Cuneo (tq 0.95, final 5.6)
    phys: { I: 1350, a: 1.3, b: 1.0, final: 5.6 },
  },
  seiza: {
    mode: 'rally', name: 'Seiza 555', homage: 'blue-and-gold 90s saloon', handling: 'drift_v9', role: 'Balanced',
    feel: 'Balanced: the handbrake breaks it loose, steering sets the angle, and countersteer eases it straight.',
    colors: { body: '#24427c', stripe: '#d9b54a', hub: '#d9b54a' },
    shape: { L: 4.35, W: 1.78, bodyH: 0.55, bodyY: 0.62, noseLen: 0.6, noseDrop: 0.15,
      cab: { w: 1.58, h: 0.62, l: 2.3, z: -0.35, tx: 0.82, tz: 0.7, shift: -0.1 }, wheel: { r: 0.34, w: 0.27, x: 0.85, zf: 1.35, zr: -1.32 },
      spoiler: 'wing', pod: false, scoop: true, livery: 'swoosh' },
    stats: { hp: HP_PEAK, mass: 1230, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // version 29's Seiza
    phys: { I: 1750, final: 5.6 },
  },
  taurus: {
    mode: 'rally', name: 'Taurus V8', homage: 'heavy V8 rally-raid coupé', handling: 'drift_v9', role: 'Heavy',
    feel: 'Huge pull and a high top speed, but it pushes wide in corners and needs braking early.',
    colors: { body: '#7d2f2a', stripe: '#e9dfc9', hub: '#bdb7aa' },
    shape: { L: 4.55, W: 1.96, bodyH: 0.6, bodyY: 0.66, noseLen: 0.8, noseDrop: 0.12, flares: true,
      cab: { w: 1.7, h: 0.58, l: 2.2, z: -0.45, tx: 0.84, tz: 0.72, shift: -0.12 }, wheel: { r: 0.36, w: 0.32, x: 0.9, zf: 1.45, zr: -1.42 },
      spoiler: 'wing', pod: true, scoop: true, livery: 'wide', twoTone: true },
    stats: { hp: 440, mass: 1480, grip: 1.0, brake: 14.5, top: 230 },
    phys: { iK: 1.55, a: 1.12, b: 1.4, hcg: 0.56, gripF: 0.88, gripR: 1.04 },
  },
  piuma: {
    mode: 'rally', name: 'Piuma 600', homage: 'tiny 70s Italian hot hatch', handling: 'drift', role: 'Light',
    feel: 'Feather-light and darty, with brakes that bite hard. Short on power: carry your speed.',
    colors: { body: '#e3b23c', stripe: '#2a2824', hub: '#efe6d2' },
    shape: { L: 3.35, W: 1.7, bodyH: 0.5, bodyY: 0.58, noseLen: 0.55, noseDrop: 0.1, flares: true,
      cab: { w: 1.5, h: 0.6, l: 1.75, z: -0.25, tx: 0.86, tz: 0.78, shift: -0.05 }, wheel: { r: 0.31, w: 0.26, x: 0.8, zf: 1.08, zr: -1.06 },
      spoiler: 'lip', pod: true, round: true, livery: 'check' },
    stats: { hp: 178, mass: 780, grip: 1.035, brake: 15.5, top: 180 },
    phys: { iK: 1.22, a: 1.05, b: 1.0, hcg: 0.48 },
  },
  meridian: {
    mode: 'rally', name: 'Meridian R4', homage: '90s Japanese turbo four-wheel-drive hatch', handling: 'drift', role: 'All-rounder',
    feel: 'No weak spot: decent pull, decent brakes, and a slide that’s easy to hold.',
    colors: { body: '#e8e4da', stripe: '#2f5f8a', hub: '#c9c4b8' },
    shape: { L: 4.15, W: 1.8, bodyH: 0.54, bodyY: 0.62, noseLen: 0.7, noseDrop: 0.14, flares: true,
      cab: { w: 1.6, h: 0.62, l: 2.15, z: -0.3, tx: 0.84, tz: 0.72, shift: -0.08 }, wheel: { r: 0.34, w: 0.28, x: 0.86, zf: 1.3, zr: -1.28 },
      spoiler: 'wing', pod: true, quad: true, twoTone: true, livery: 'slashes' },
    stats: { hp: 278, mass: 1160, grip: 1.0, brake: 15.5, top: 202 },
    phys: { iK: 1.38, a: 1.2, b: 1.25 },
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
const CARS_BY_MODE = { rally: ['cuneo', 'seiza', 'taurus', 'piuma', 'meridian', 'vortex'] };
const RIVAL_MODELS = CARS_BY_MODE.rally.filter(k => !CARS[k].noRival);
// stats -> physics. Cuneo and Seiza come out exactly as version 29 had them.
function carPhysFromStats(spec) {
  const S = spec.stats, P = spec.phys || {};
  const final = 7800 * TAU * CARP_BASE.rw / (60 * CARP_BASE.gears[5] * (S.top / 3.6));
  return Object.assign({ tq: S.hp / HP_PEAK, m: S.mass, I: P.I || S.mass * (P.iK || 1.4), grip: S.grip, brakeF: S.brake * 1000, final }, P);
}
function applyCarPhysics(key) {
  const spec = CARS[key]; Object.assign(CARP, CARP_BASE, { tq: 1, grip: 1, looseGrip: 1, wade: 1, gripF: 1, gripR: 1, fd: 0.42, aero: 0, cd: 1, brakeF: 15500 }, carPhysFromStats(spec));
  setHandling(spec.handling);
}

/* Paint jobs: any car can wear any of these once it is unlocked (g9_campaign: gold on a stage unlocks one, gold on
   every stage unlocks Solid Gold). body/stripe/hub colours; metal/rough for the paint; decal: lettering on the doors
   and the bonnet (or a chequer); lightbar: a police light bar on the roof. 'factory' is the car's own colours. */
const SKINS = {
  factory: { name: 'Factory' },
  pearl: { name: 'Pearl', body: '#f1ede4', stripe: '#2a2824', hub: '#2a2824' },
  bordeaux: { name: 'Bordeaux', body: '#5e1f2c', stripe: '#d4b25a', hub: '#d4b25a' },
  riviera: { name: 'Riviera', body: '#8fbfdc', stripe: '#e8742c', hub: '#e8742c' },
  papaya: { name: 'Papaya', body: '#f08a24', stripe: '#1f2a33', hub: '#1f2a33' },
  midnight: { name: 'Midnight', body: '#1a1c21', stripe: '#c9a24f', hub: '#c9a24f', rough: 0.3 },
  dune: { name: 'Dune', body: '#c8b183', stripe: '#6f6a45', hub: '#6f6a45', rough: 0.8 },
  police: { name: 'Police', body: '#16181c', stripe: '#f4f4f0', hub: '#d8d8d8', decal: { text: 'POLICE', fg: '#16181c', bg: '#f4f4f0' }, lightbar: true },
  forest: { name: 'Racing Green', body: '#1f4a35', stripe: '#efe6d2', hub: '#efe6d2' },
  rust: { name: 'Rust', body: '#8c4a2f', stripe: '#3a2a22', hub: '#3a2a22', rough: 0.9 },
  sisu: { name: 'Sisu', body: '#f4f4f0', stripe: '#1d4fa0', hub: '#1d4fa0' },
  dockyard: { name: 'Dockyard', body: '#e3b23c', stripe: '#1f1f1f', hub: '#1f1f1f' },
  taxi: { name: 'Taxi', body: '#f2c230', stripe: '#1f1f1f', hub: '#1f1f1f', decal: { text: 'TAXI', fg: '#1f1f1f', bg: '#f2c230' } },
  arctic: { name: 'Arctic', body: '#eef4f7', stripe: '#7fb3d0', hub: '#7fb3d0' },
  neon: { name: 'Neon', body: '#15171b', stripe: '#7dff5a', hub: '#7dff5a' },
  alpine: { name: 'Alpine', body: '#1d4fa0', stripe: '#f4f4f0', hub: '#d8382c' },
  chequered: { name: 'Chequered', body: '#f4f4f0', stripe: '#16181c', hub: '#16181c', decal: { checks: true, fg: '#16181c', bg: '#f4f4f0' } },
  eth: { name: 'ETH', body: '#215caf', stripe: '#f4f4f0', hub: '#f4f4f0', decal: { text: 'ETH zürich', fg: '#ffffff', bg: '#215caf', eth: true } },
  ranger: { name: 'Ranger', body: '#3f5a3a', stripe: '#c8b183', hub: '#c8b183', decal: { text: 'PARK RANGER', fg: '#f1ede4', bg: '#3f5a3a' } },
  miami: { name: 'Miami', body: '#f2a0c0', stripe: '#2fb0b0', hub: '#2fb0b0' },
  flightdeck: { name: 'Flight Deck', body: '#4a535c', stripe: '#e3b23c', hub: '#e3b23c', rough: 0.7 },
  sakura: { name: 'Sakura', body: '#f4cfd9', stripe: '#d4462a', hub: '#2a2624' },
  tram: { name: 'Tram', body: '#f2f2ee', stripe: '#1f5aa6', hub: '#1f5aa6' },
  bivouac: { name: 'Bivouac', body: '#f1ede4', stripe: '#e8742c', hub: '#1f2a33' },
  aurora: { name: 'Aurora', body: '#163a4a', stripe: '#6fe3b8', hub: '#9fd8f0' },
  edelweiss: { name: 'Edelweiss', body: '#f4f3ee', stripe: '#c8202d', hub: '#c8202d' },
  gold: { name: 'Solid Gold', body: '#f0c64e', stripe: '#d8a93a', hub: '#fbe39a', metal: 0.35, rough: 0.28 },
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
// several geometries into one (positions and normals; each made non-indexed first)
function mergeGeo(list) {
  const pos = [], nor = [];
  for (let g of list) { if (!g) continue; if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}
// a car's own livery on its flanks, drawn in the stripe colour on a clear canvas (u runs nose to tail, v bottom to top)
const _livery = new Map();
function carLiveryTex(style, color) {
  const key = style + color; if (_livery.has(key)) return _livery.get(key);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = color;
  const band = (y0, y1) => x.fillRect(0, 64 - y1 * 64, 512, (y1 - y0) * 64);
  if (style === 'bands') { band(0.18, 0.34); band(0.44, 0.52); }                                                     // twin pinstripes the length of the car
  else if (style === 'swoosh') { x.beginPath(); x.moveTo(512, 40); x.bezierCurveTo(330, 44, 200, 8, 0, 6); x.lineTo(0, 24); x.bezierCurveTo(200, 26, 330, 56, 512, 56); x.fill(); } // rising to the tail
  else if (style === 'slashes') { for (let k = 0; k < 5; k++) { const u = 300 + k * 30; x.beginPath(); x.moveTo(u, 64); x.lineTo(u + 16, 64); x.lineTo(u + 40, 0); x.lineTo(u + 24, 0); x.fill(); } band(0.0, 0.14); } // stripes slanting over the rear quarter
  else if (style === 'wide') { band(0.25, 0.6); x.fillRect(0, 64 - 0.72 * 64, 512, 4); }
  else if (style === 'check') { for (let k = 0; k < 64; k++) for (let r = 0; r < 2; r++) if ((k + r) % 2) x.fillRect(k * 8, 64 - (r + 1) * 8 - 16, 8, 8); band(0.0, 0.08); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; _livery.set(key, t); return t;
}
function buildCarFor(key, colorsOverride) {
  const spec = CARS[key], S = spec.shape, C = Object.assign({}, spec.colors, colorsOverride || {});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const mBody = std(C.body, { roughness: C.rough != null ? C.rough : 0.45, metalness: C.metal || 0.05 }), mStripe = std(C.stripe, { roughness: 0.5, metalness: C.metal ? C.metal * 0.8 : 0.05 });
  const mDark = std('#2b2c2d', { roughness: 0.8 }), mGlass = std('#36424b', { roughness: 0.25, metalness: 0.2 });
  const mHead = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0.0, roughness: 0.3 });
  const mTail = new THREE.MeshStandardMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0.0, roughness: 0.4 });
  const mWheel = std('#2a2928', { roughness: 0.9 }), mHub = std(C.hub || '#bdb7aa', { roughness: 0.5 });
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  if (S.f1) return buildF1(key, S, C, { root, body, std, mBody, mStripe, mDark, mGlass, mHead, mTail, mWheel, mHub, add });
  const L = S.L, W = S.W, hz = L / 2, top = S.bodyY + S.bodyH / 2, wr = S.wheel;
  // shapes are built as triangle lists [x, y, z, ...] per material slot, then made into one mesh each (fewer draw calls,
  // and a crash deforms glass and pillars together). Every closed shape faces its triangles outward from its centre
  const geoOf = (lists, centre) => {
    const g = new THREE.BufferGeometry(), pos = []; let start = 0;
    lists.forEach((tri, slot) => {
      for (let t = 0; t < tri.length; t += 9) {
        let a = tri.slice(t, t + 9);
        if (centre) {
          const cx = (a[0] + a[3] + a[6]) / 3, cy = (a[1] + a[4] + a[7]) / 3, cz = (a[2] + a[5] + a[8]) / 3;
          const ux = a[3] - a[0], uy = a[4] - a[1], uz = a[5] - a[2], vx = a[6] - a[0], vy = a[7] - a[1], vz = a[8] - a[2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, c = centre(cx, cy, cz);
          if (nx * (cx - c[0]) + ny * (cy - c[1]) + nz * (cz - c[2]) < 0) a = [a[0], a[1], a[2], a[6], a[7], a[8], a[3], a[4], a[5]];
        }
        pos.push(...a);
      }
      const n = tri.length / 3 - 0; if (n) g.addGroup(start, n, slot); start += n;
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  };
  const quad = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  // a loft through rings of equal size, capped at both ends; slotOf(k) picks the material of the band from ring point k
  const loft = (rings, slotOf, nSlots) => {
    const lists = Array.from({ length: nSlots }, () => []), m = rings[0].length;
    for (let s = 0; s + 1 < rings.length; s++) for (let k = 0; k < m; k++) quad(lists[slotOf(k)], rings[s][k], rings[s][(k + 1) % m], rings[s + 1][(k + 1) % m], rings[s + 1][k]);
    for (const r of [rings[0], rings[rings.length - 1]]) for (let k = 1; k + 1 < m; k++) lists[slotOf(-1)].push(...r[0], ...r[k], ...r[k + 1]);
    return lists;
  };
  // a box with chamfered edges, w across x, h, d along z, centred at (x, y, z)
  const bevelBox = (w, h, d, b, x = 0, y = 0, z = 0) => {
    const ring = (xx, inset) => { const hh = h / 2 - inset, dd = d / 2 - inset, bb = Math.max(0.001, b - inset); return [[xx, -hh + bb, -dd], [xx, -hh, -dd + bb], [xx, -hh, dd - bb], [xx, -hh + bb, dd], [xx, hh - bb, dd], [xx, hh, dd - bb], [xx, hh, -dd + bb], [xx, hh - bb, -dd]].map(([px, py, pz]) => [px + x, py + y, pz + z]); };
    const L1 = loft([ring(-w / 2, b * 0.6), ring(-w / 2 + b, 0), ring(w / 2 - b, 0), ring(w / 2, b * 0.6)], () => 0, 1);
    return geoOf(L1, () => [x, y, z]);
  };
  // ---- the hull: rings along the car, chamfered shoulders, a nose that drops over noseLen, rounded ends, a sill band
  const yb = S.bodyY - S.bodyH / 2, ytt = yb + 0.1 + (S.twoTone ? 0.16 : 0.04), ch = 0.13;
  const topAt = (z) => top - S.noseDrop * clamp((z - (hz - S.noseLen)) / S.noseLen, 0, 1) - (z < -hz + 0.35 ? 0.05 * (1 - (z + hz) / 0.35) : 0);
  const shAt = (z) => Math.min(topAt(z) - 0.09, S.bodyY + S.bodyH * 0.2);
  const hullRing = (z, inset, drop) => {
    // where the nose gets thin, the sill, the two-tone line and the shoulder squeeze up so the ring never folds over
    const w = W / 2 - inset, t = topAt(z) - drop, H = t - yb, c = Math.min(ch, w * 0.2), y1 = yb + Math.min(0.1, H * 0.22), y2 = Math.max(y1 + 0.005, Math.min(ytt, yb + H * 0.45)), y3 = Math.max(y2 + 0.005, Math.min(shAt(z), t - Math.min(0.09, H * 0.2)));
    return [[-(w - 0.06), yb + 0.02, z], [-w, y1, z], [-w, y2, z], [-w, y3, z], [-(w - c), t, z], [w - c, t, z], [w, y3, z], [w, y2, z], [w, y1, z], [w - 0.06, yb + 0.02, z]];
  };
  const zs = [-hz, -hz + 0.12]; for (let k = 1; k < 12; k++) zs.push(-hz + 0.12 + (L - 0.3) * k / 12); zs.push(hz - 0.18, hz);
  const rings = zs.map((z, n) => hullRing(z, n === 0 ? 0.08 : n === zs.length - 1 ? 0.1 : 0, n === 0 ? 0.04 : n === zs.length - 1 ? 0.07 : 0));
  // slots: 0 body, 1 sill (two-tone: the stripe colour, else dark)
  const hullG = geoOf(loft(rings, (k) => (k === 0 || k === 1 || k === 7 || k === 8 || k === 9) ? 1 : 0, 2), (x, y, z) => [0, S.bodyY, clamp(z, -hz + 0.6, hz - 0.6)]);
  const mSill = S.twoTone ? mStripe : mDark;
  add(hullG, [mBody, mSill], 0, 0, 0).userData.deform = true;
  // ---- the cabin: body-coloured pillars and roof, glass set into each side, a B pillar, a stripe down the roof
  const cb = S.cab, yc0 = top - 0.03, yc1 = top + cb.h - 0.02;
  if (!S.open) {
    const zb0 = cb.z - cb.l / 2, zb1 = cb.z + cb.l / 2, zt0 = cb.z + cb.shift - cb.l * cb.tz / 2, zt1 = cb.z + cb.shift + cb.l * cb.tz / 2, wb = cb.w / 2, wt = cb.w * cb.tx / 2;
    const BLF = [-wb, Math.min(yc0, topAt(zb1) - 0.03), zb1], BRF = [wb, BLF[1], zb1], BLR = [-wb, yc0, zb0], BRR = [wb, yc0, zb0];
    const TLF = [-wt, yc1, zt1], TRF = [wt, yc1, zt1], TLR = [-wt, yc1, zt0], TRR = [wt, yc1, zt0];
    const lists = [[], [], []], bl = (P, Q, R, Sx, u, v) => { const a = P.map((p, i) => lerp(p, Q[i], u)), b = Sx.map((p, i) => lerp(p, R[i], u)); return a.map((p, i) => lerp(p, b[i], v)); };
    // a face P00 P10 P11 P01 with a pane inset by margins (u0, u1 across, v0, v1 up): frame in body colour, pane glass
    const inset = (P, Q, R, Sx, u0, u1, v0, v1) => {
      const c = [bl(P, Q, R, Sx, u0, v0), bl(P, Q, R, Sx, 1 - u1, v0), bl(P, Q, R, Sx, 1 - u1, 1 - v1), bl(P, Q, R, Sx, u0, 1 - v1)];
      quad(lists[0], P, Q, c[1], c[0]); quad(lists[0], Q, R, c[2], c[1]); quad(lists[0], R, Sx, c[3], c[2]); quad(lists[0], Sx, P, c[0], c[3]); quad(lists[1], c[0], c[1], c[2], c[3]);
    };
    const mid = (A, B, u) => A.map((a, i) => lerp(a, B[i], u)), bp = 0.56;
    inset(BLF, BRF, TRF, TLF, 0.07, 0.07, 0.06, 0.08);                                   // windscreen
    inset(BRR, BLR, TLR, TRR, 0.1, 0.1, 0.1, 0.1);                                       // rear window
    for (const [B0, B1, T1, T0] of [[BLR, BLF, TLF, TLR], [BRF, BRR, TRR, TRF]]) {      // the sides, split at the B pillar
      const flip = B0 === BRF, bm = mid(B0, B1, flip ? 1 - bp : bp), tm = mid(T0, T1, flip ? 1 - bp : bp);
      inset(B0, bm, tm, T0, flip ? 0.06 : 0.2, 0.05, 0.12, 0.1); inset(bm, B1, T1, tm, 0.05, flip ? 0.2 : 0.06, 0.12, 0.1);
    }
    // the roof, with a stripe down its middle
    const r0 = mid(TLR, TRR, 0.38), r1 = mid(TLR, TRR, 0.62), f0 = mid(TLF, TRF, 0.38), f1 = mid(TLF, TRF, 0.62);
    quad(lists[0], TLR, r0, f0, TLF); quad(lists[2], r0, r1, f1, f0); quad(lists[0], r1, TRR, TRF, f1);
    const cc = [0, (yc0 + yc1) / 2, cb.z];
    add(geoOf(lists, () => cc), [mBody, mGlass, mStripe], 0, 0, 0).userData.deform = true;
    // mirrors on the A pillars
    const mir = []; for (const sv of [-1, 1]) mir.push(bevelBox(0.16, 0.11, 0.18, 0.03, sv * (wb + 0.1), yc0 + 0.12, zb1 - 0.12));
    add(mergeGeo(mir), mBody, 0, 0, 0);
  } else {
    // open top: seats, windscreen frame, roll bar
    for (const x of [-0.38, 0.38]) add(new THREE.BoxGeometry(0.5, 0.5, 0.5), mDark, x, top + 0.2, cb.z);
    add(new THREE.BoxGeometry(cb.w, 0.5, 0.06), mGlass, 0, top + 0.25, cb.z + cb.l / 2 + 0.3).userData.deform = true;
    for (const x of [-0.72, 0.72]) add(new THREE.BoxGeometry(0.08, 0.95, 0.08), mDark, x, top + 0.47, cb.z - 0.4);
    add(new THREE.BoxGeometry(1.52, 0.08, 0.08), mDark, 0, top + 0.94, cb.z - 0.4);
  }
  const cabY = top + cb.h / 2 - 0.02;
  // ---- livery: the car's own stripes, painted on both flanks and down the bonnet (canvas, follows the side's shape)
  {
    const z0 = -hz + 0.2, z1 = hz - 0.25, ylo = ytt + 0.01, yhi = S.bodyY + S.bodyH * 0.2, Hm = yhi - ylo, n = 14, tex = carLiveryTex(S.livery || 'bands', C.stripe);
    const pos = [], uv = [];
    for (const sv of [1, -1]) for (let k = 0; k < n; k++) {
      const za = lerp(z0, z1, k / n), zc = lerp(z0, z1, (k + 1) / n), ya = Math.min(yhi, shAt(za) - 0.01), yc = Math.min(yhi, shAt(zc) - 0.01), x = sv * (W / 2 + 0.006);
      const ua = 1 - k / n, uc = 1 - (k + 1) / n, A = [x, ylo, za], B = [x, ylo, zc], Cc = [x, yc, zc], D = [x, ya, za];
      const tris = sv > 0 ? [A, Cc, B, A, D, Cc] : [A, B, Cc, A, Cc, D];
      for (const v of tris) { pos.push(...v); uv.push(v === A || v === D ? ua : uc, (v[1] - ylo) / Hm); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    add(g, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, flatShading: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }), 0, 0, 0).userData.deform = true;
    // bonnet stripe, laid on the bonnet's own slope
    const bz0 = Math.max(cb.z + cb.l / 2 + 0.05, hz - Math.min(1.3, S.noseLen + 0.9)), bz1 = hz - 0.2, bl2 = [];
    for (let k = 0; k < 6; k++) { const za = lerp(bz0, bz1, k / 6), zc = lerp(bz0, bz1, (k + 1) / 6); quad(bl2, [-0.21, topAt(za) + 0.008, za], [0.21, topAt(za) + 0.008, za], [0.21, topAt(zc) + 0.008, zc], [-0.21, topAt(zc) + 0.008, zc]); }
    if (bz1 > bz0) add(geoOf([bl2], () => [0, -5, 0]), mStripe, 0, 0, 0).userData.deform = true;
  }
  // ---- wheel arches: flared bands over each wheel, dark inside
  {
    const fl = [], inner = [], R0 = wr.r + 0.07, R1 = wr.r + (S.flares ? 0.2 : 0.13), xo = Math.max(W / 2 + (S.flares ? 0.08 : 0.03), wr.x + wr.w / 2 + 0.03), xi = W / 2 - 0.16, n = 7;
    for (const [sv, zc] of [[1, wr.zf], [-1, wr.zf], [1, wr.zr], [-1, wr.zr]]) {
      const P = (a, r, x) => [sv * x, wr.r + Math.sin(a) * r, zc + Math.cos(a) * r];
      for (let k = 0; k < n; k++) {
        const a = Math.PI * k / n, b = Math.PI * (k + 1) / n;
        quad(fl, P(a, R1, xi), P(b, R1, xi), P(b, R1, xo), P(a, R1, xo));        // the top of the flare
        quad(fl, P(a, R0, xo), P(b, R0, xo), P(b, R1, xo), P(a, R1, xo));        // its outer face
        quad(inner, P(a, R0, xi), P(b, R0, xi), P(b, R0, xo), P(a, R0, xo));     // the dark well under it
      }
    }
    add(geoOf([fl], (x, y, z) => [Math.sign(x) * (W / 2 - 0.3), wr.r, Math.abs(z - wr.zf) < Math.abs(z - wr.zr) ? wr.zf : wr.zr]), mBody, 0, 0, 0).userData.deform = true;
    add(geoOf([inner], (x, y, z) => [Math.sign(x) * (W / 2 + 0.4), wr.r + 1, Math.abs(z - wr.zf) < Math.abs(z - wr.zr) ? wr.zf : wr.zr]), mDark, 0, 0, 0);
  }
  // ---- spoilers, scoop, bumpers, grille, mudflaps
  if (S.spoiler === 'lip') add(bevelBox(W * 0.9, 0.07, 0.34, 0.03, 0, topAt(-hz + 0.2) + 0.06, -hz + 0.2), mBody, 0, 0, 0);
  if (S.spoiler === 'roof') add(bevelBox(W * 0.84, 0.07, 0.38, 0.03, 0, yc1 + 0.08, cb.z + cb.shift - cb.l * cb.tz / 2 - 0.08), mBody, 0, 0, 0);
  if (S.spoiler === 'wing') {
    const wy = top + 0.5, wz = -hz + 0.25;
    add(mergeGeo([bevelBox(W * 0.96, 0.07, 0.44, 0.03, 0, wy, wz), bevelBox(0.05, 0.22, 0.5, 0.02, -W * 0.48, wy + 0.04, wz), bevelBox(0.05, 0.22, 0.5, 0.02, W * 0.48, wy + 0.04, wz)]), mBody, 0, 0, 0);
    add(mergeGeo([-0.58, 0.58].map(x => bevelBox(0.06, 0.48, 0.18, 0.02, x, top + 0.25, wz))), mDark, 0, 0, 0);
  }
  if (S.scoop) add(bevelBox(0.52, 0.1, 0.46, 0.04, 0, topAt(hz - 0.9) + 0.04, hz - 0.9), mDark, 0, 0, 0);
  add(bevelBox(W + 0.08, 0.22, 0.26, 0.07, 0, yb + 0.11, hz + 0.02), S.twoTone ? mStripe : mDark, 0, 0, 0);   // bumpers
  add(bevelBox(W + 0.08, 0.22, 0.24, 0.07, 0, yb + 0.11, -hz - 0.02), S.twoTone ? mStripe : mDark, 0, 0, 0);
  const fy = yb + 0.22 + Math.max(0, (topAt(hz - 0.05) - yb - 0.4) * 0.4); // the front face's middle height
  add(bevelBox(Math.min(0.8, W * 0.42), Math.max(0.08, Math.min(0.14, topAt(hz) - yb - 0.26)), 0.04, 0.015, 0, fy, hz + 0.01), mDark, 0, 0, 0); // grille
  add(mergeGeo([-0.82, 0.82].flatMap(x => [bevelBox(0.36, 0.32, 0.04, 0.02, x, wr.r - 0.04, wr.zr - wr.r - 0.08), bevelBox(0.3, 0.26, 0.04, 0.02, x * 0.98, wr.r - 0.06, wr.zf - wr.r - 0.08)])), mDark, 0, 0, 0);
  // ---- lights: round or square headlamps, two big spot lamps on the bumper for a rally car, tail lamps
  const fz = hz + 0.01, ly = fy + 0.01, heads = [], rims = []; // just proud of the front face
  const disc = (r, x, y, z, d = 0.06) => { const g = new THREE.CylinderGeometry(r, r, d, 12); g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
  if (S.round) for (const x of [-0.62, 0.62]) { heads.push(disc(0.13, x, ly, fz + 0.02)); rims.push(disc(0.16, x, ly, fz - 0.01, 0.05)); }
  else if (S.quad) for (const x of [-0.72, -0.46, 0.46, 0.72]) { heads.push(disc(0.1, x, ly, fz + 0.02)); rims.push(disc(0.12, x, ly, fz - 0.01, 0.05)); }
  else for (const x of [-0.62, 0.62]) heads.push(bevelBox(0.36, 0.13, 0.05, 0.02, x, ly, fz + 0.01));
  if (S.pod && S.noseLen > 1.2) { rims.push(bevelBox(1.3, 0.22, 0.16, 0.05, 0, topAt(hz - 0.15) + 0.1, hz - 0.15)); for (const x of [-0.45, -0.15, 0.15, 0.45]) heads.push(disc(0.09, x, topAt(hz - 0.15) + 0.1, hz - 0.06, 0.04)); } // a light pod on the nose
  else if (S.pod) for (const x of [-0.45, 0.45]) { heads.push(disc(0.14, x, yb + 0.12, hz + 0.2, 0.05)); rims.push(disc(0.17, x, yb + 0.12, hz + 0.15, 0.1)); } // spot lamps on the bumper
  add(mergeGeo(heads), mHead, 0, 0, 0); if (rims.length) add(mergeGeo(rims), mDark, 0, 0, 0);
  add(mergeGeo([-0.62, 0.62].map(x => bevelBox(0.34, 0.13, 0.05, 0.02, x, S.bodyY + S.bodyH * 0.22, -hz - 0.03))), mTail, 0, 0, 0);
  add(disc(0.05, 0.55, yb + 0.06, -hz - 0.12, 0.2), mDark, 0, 0, 0); // exhaust
  // 4x4 kit
  if (S.bullbar) { for (const x of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.08, 0.55, 0.08), mDark, x, S.bodyY, hz + 0.18); add(new THREE.BoxGeometry(1.2, 0.08, 0.08), mDark, 0, S.bodyY + 0.25, hz + 0.18); }
  if (S.snorkel) { add(new THREE.BoxGeometry(0.12, 1.0, 0.12), mDark, -W / 2 - 0.02, top + 0.35, hz - 1.15); add(new THREE.BoxGeometry(0.14, 0.12, 0.26), mDark, -W / 2 - 0.02, top + 0.86, hz - 1.08); }
  if (S.rack) { const ry = S.open ? top + 1.0 : cabY + cb.h / 2 + 0.14; add(new THREE.BoxGeometry(cb.w * 0.95, 0.05, cb.l * 0.85), mDark, 0, ry, cb.z); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(cb.w * 0.6, 0.18, 0.5), std(['#6b5a48', '#55644a', '#4a4845'][k]), (k - 1) * 0.1, ry + 0.12, cb.z - 0.6 + k * 0.6); }
  const spare = (x, y, z, rx) => { const g = new THREE.CylinderGeometry(wr.r * 0.95, wr.r * 0.95, 0.26, 10); g.rotateX(rx); add(g, mWheel, x, y, z); };
  if (S.spareBonnet) spare(0, top + 0.12, hz - 0.75, 0);
  if (S.spareRear) spare(0, S.bodyY + 0.05, -hz - 0.16, Math.PI / 2);
  // ---- wheels: a tyre with a dark centre, a spoked rim in the hub colour
  const tyre = (() => { const g = new THREE.CylinderGeometry(wr.r, wr.r, wr.w, 16); g.rotateZ(Math.PI / 2); const c = new THREE.CylinderGeometry(wr.r * 0.2, wr.r * 0.2, wr.w + 0.03, 8); c.rotateZ(Math.PI / 2); return mergeGeo([g, c]); })();
  const rim = (() => { const parts = []; const d = new THREE.CylinderGeometry(wr.r * 0.66, wr.r * 0.66, wr.w + 0.012, 14); d.rotateZ(Math.PI / 2); parts.push(d);
    // spokes stand proud of the rim's face on both sides
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, g = new THREE.BoxGeometry(wr.w + 0.03, wr.r * 0.12, wr.r * 0.56); g.translate(0, 0, wr.r * 0.3); g.rotateX(a); parts.push(g); } return mergeGeo(parts); })();
  const wheels = [], pivots = [];
  for (const [x, z, front] of [[wr.x, wr.zf, 1], [-wr.x, wr.zf, 1], [wr.x, wr.zr, 0], [-wr.x, wr.zr, 0]]) {
    const pv = new THREE.Group(); pv.position.set(x, wr.r, z); body.add(pv);
    const spin = new THREE.Group(); pv.add(spin);
    add(tyre, mWheel, 0, 0, 0, spin); add(rim, mHub, 0, 0, 0, spin);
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
  const cm = { root, body, wheels, pivots, mHead, mTail, mGlass, key, shape: S };
  DAMAGE.prepare(cm);
  return cm;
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

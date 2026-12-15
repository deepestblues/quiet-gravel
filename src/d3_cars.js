/* ============================================================
   Cars: the rally cars, each a homage to a famous real car
   (fictional names). Shape drives the low-poly mesh; phys overrides CARP; handling picks a preset.
   ============================================================ */
const CARP_BASE = Object.assign({}, CARP);
/* Stats drive the physics. hp sets the torque scale (the shared torque curve peaks at HP_PEAK), mass sets m and,
   with iK, the yaw inertia; grip multiplies tyre friction (gripF / gripR shift it between the axles: below 1 at the
   front understeers); brake is the pedal force in kN; top is the gearing's top speed in 6th at the redline (drag may
   stop the car short of it); handling picks a HANDLING preset. Optional: fd front torque share, aero downforce in
   N/(m/s)^2, cd drag factor, a/b axle distances, hcg, looseGrip on gravel/snow/mud/off-road, lean (how much further the body rolls and, unless leanP says otherwise,
   pitches), leanP, leanRate (how fast it follows), lift (the share of the roll that lifts the inside wheels,
   leanWheels); the last four are looks only. */
const HP_PEAK = (() => { let b = 0; for (let r = 1000; r <= 7800; r += 10) b = Math.max(b, torqueAt(r) * r * TAU / 60); return b / 745.7; })();
// top speed the gearing gives for a final drive (so the two original cars keep their exact ratios)
const gearTop = (final) => 7800 * TAU * CARP_BASE.rw / (60 * CARP_BASE.gears[5] * final) * 3.6;
const CARS = {
  cuneo: {
    mode: 'rally', name: 'Cuneo HF', homage: '80s wide-body touring car', handling: 'drift', role: 'Baseline',
    feel: 'Light, agile and precise. It goes exactly where you point it.',
    colors: { body: '#3d6b52', stripe: '#efe6d2', hub: '#d8d2c4' },
    shape: { build: 'boxer', L: 4.45, W: 1.9, bodyH: 0.6, bodyY: 0.62, deck: [.915, 1.62, .080], door: .906, decalY: .561, roof: [1.5, -0.42], wheel: { r: 0.35, w: 0.32, x: 0.84, zf: 1.38, zr: -1.35 } },
    stats: { hp: 0.95 * HP_PEAK, mass: 1000, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // exactly version 29's Cuneo (tq 0.95, final 5.6)
    phys: { I: 1350, a: 1.3, b: 1.0, final: 5.6 },
  },
  seiza: {
    mode: 'rally', name: 'Seiza 555', homage: '90s Japanese rally legend, as a longtail', handling: 'drift_v9', role: 'Balanced', // called Fjord 245 for a day (2026-12-03); physics never changed
    feel: 'Planted and predictable. Throw it in on the handbrake and it holds whatever angle you give it.',
    colors: { body: '#8d949b', stripe: '#b8322c', hub: '#d8d2c4' },
    shape: { build: 'longtail', L: 4.2, W: 1.96, bodyH: 0.6, bodyY: 0.58, deck: [.799, .98, -.0855], door: .884, decalY: .632, decalZ: .05, roof: [1.405, -0.45],
      wheel: { r: .33, w: .30, zf: 1.22, zr: -1.22, front: { x: .82, r: .31, w: .26 }, rear: { x: .86, r: .34, w: .34 } } },
    stats: { hp: 279, mass: 1230, grip: 1.0, brake: 15.5, top: gearTop(5.6) }, // version 29's Seiza, with 279 hp for its 267 (Hanno, 2026-12-08: 0-100 3% behind the Meridian's, not 7%)
    phys: { I: 1750, final: 5.6 },
  },
  taurus: {
    mode: 'rally', name: 'Taurus V8', homage: 'late-60s V8 muscle car', handling: 'drift_v9', role: 'Heavy',
    feel: 'Huge pull and a high top speed, but it pushes wide in corners and needs braking early.',
    colors: { body: '#7d2f2a', stripe: '#e9dfc9', hub: '#bdb7aa' },
    shape: { build: 'pony', L: 4.8, W: 1.96, bodyH: 0.6, bodyY: 0.6, deck: [.906, 1.87, .092], door: .916, decalY: .591, roof: [1.455, -0.48], wheel: { r: 0.36, w: 0.3, x: 0.83, zf: 1.4, zr: -1.35 } },
    stats: { hp: 411, mass: 1480, grip: 1.0, brake: 14.5, top: 230 },
    phys: { iK: 1.55, a: 1.12, b: 1.4, hcg: 0.56, gripF: 0.88, gripR: 1.04 }, // hp 440 until 2026-12-06: 0-100 now 5% slower (3.37 s)
  },
  piuma: {
    mode: 'rally', name: 'Piuma 600', homage: 'tiny 70s Italian hot hatch', handling: 'drift', role: 'Light',
    feel: 'Feather-light and darty, with brakes that bite hard. Short on power, so carry your speed.',
    colors: { body: '#e3b23c', stripe: '#2a2824', hub: '#efe6d2' },
    shape: { build: 'scatola', L: 3.4, W: 1.7, bodyH: 0.55, bodyY: 0.58, deck: [.877, 1.15, .087], door: .802, decalY: .554, decalW: 1.06, decalZ: 0, roof: [1.46, -0.35], wheel: { r: 0.29, w: 0.25, x: 0.72, zf: 1.02, zr: -1.02 } },
    stats: { hp: 178, mass: 780, grip: 1.035, brake: 15.5, top: 180 },
    phys: { iK: 1.22, a: 1.05, b: 1.0, hcg: 0.48 },
  },
  meridian: {
    mode: 'rally', name: 'Meridian R4', homage: '90s Japanese turbo four-wheel-drive saloon', handling: 'drift', role: 'All-rounder',
    feel: 'A turbo saloon with no bad habits: good pull, good brakes, an easy slide. The car to learn on.',
    colors: { body: '#24427c', stripe: '#d9b54a', hub: '#d9b54a' },
    shape: { build: 'saloon', L: 4.4, W: 1.8, bodyH: 0.6, bodyY: 0.6, deck: [0.888, 1.55, 0.114], door: 0.887, decalY: 0.56, roof: [1.466, -0.42], wheel: { r: 0.33, w: 0.25, x: 0.8, zf: 1.35, zr: -1.3 } },
    stats: { hp: 278, mass: 1160, grip: 1.0, brake: 15.5, top: 202 },
    phys: { iK: 1.38, a: 1.2, b: 1.25 },
  },
  fjord: {
    mode: 'rally', name: 'Fjord 245', homage: 'Scandinavian brick estate', handling: 'drift', role: 'Estate', noRival: true,
    feel: 'Boxy, tall and heavy. Lots of body roll, plenty of grip once it has leaned over.',
    colors: { body: '#d8662c', stripe: '#26262a', hub: '#d8d2c4' },
    shape: { build: 'fjord', clear: 0.22, L: 4.7, W: 1.78, bodyH: 0.6, bodyY: 0.62, deck: [0.94, 1.5, 0.048], door: 0.891, decalY: 0.56, roof: [1.56, 0.1], wheel: { r: 0.33, w: 0.24, x: 0.77, zf: 1.42, zr: -1.32 } },
    stats: { hp: 274, mass: 1340, grip: 1.0, brake: 15, top: 180 }, // 284 hp until 2026-12-09 (Hanno: 0-100 3% slower, 4.42 s for 4.28)
    phys: { iK: 1.4, a: 1.25, b: 1.15, hcg: 0.64, lean: 2.3, leanP: 1.1, leanRate: 5.5, lift: 0.22 },
  },
  mesa: {
    mode: 'rally', name: 'Mesa 66', homage: '70s desert pick-up', handling: 'drift', role: 'Soft', noRival: true,
    feel: 'Tall, soft and laid-back. It leans right over and grips once it has settled. Eats crests for breakfast.',
    colors: { body: '#e6dfcd', stripe: '#d0562c', hub: '#c8c4b8' },
    shape: { build: 'mesa', L: 4.6, W: 1.86, bodyH: 0.6, bodyY: 0.78, deck: [1.094, 1.45, .043], door: .93, decalY: .685, roof: [1.7, 0.05], wheel: { r: 0.44, w: 0.32, x: 0.83, zf: 1.35, zr: -1.45 } },
    stats: { hp: 244, mass: 1060, grip: 1.0, brake: 15, top: gearTop(5.9) }, // 245 (the Kaze's 0.92 of HP_PEAK) until 2026-12-09: on the Fjord's handling, 0-100 3% slower than before it (4.14 s for 4.02, Hanno)
    // the Fjord's handling and chassis (2026-12-09, Hanno; before, the lab's Kaze GT before its retuning on HANDLING.soft),
    // its own engine, gearing and mass; it leans further (looks only)
    phys: { iK: 1.4, a: 1.25, b: 1.15, hcg: 0.64, final: 5.9, lean: 2.9, leanP: 1.3, leanRate: 4.2, lift: 0.26 },
  },
};
const CARS_BY_MODE = { rally: ['meridian', 'cuneo', 'seiza', 'taurus', 'piuma', 'fjord', 'mesa'] };
const RIVAL_MODELS = CARS_BY_MODE.rally.filter(k => !CARS[k].noRival);
// stats -> physics. Cuneo and Seiza come out exactly as version 29 had them.
function carPhysFromStats(spec) {
  const S = spec.stats, P = spec.phys || {};
  const final = 7800 * TAU * CARP_BASE.rw / (60 * CARP_BASE.gears[5] * (S.top / 3.6));
  return Object.assign({ tq: S.hp / HP_PEAK, m: S.mass, I: P.I || S.mass * (P.iK || 1.4), grip: S.grip, brakeF: S.brake * 1000, final }, P);
}
function applyCarPhysics(key) {
  const spec = CARS[key]; for (const k in CARP) delete CARP[k]; // nothing only the last car had stays (a car's own traction control)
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
// the finish (looks only): paint and stripes under a clear coat, darker and glossier glass, glossy lamps (their emissive
// stays 0: the night code turns it up), the rims a little glossier. A paint job's own rough/metal/shine stay; a matte
// one (rough over matte) gets no clear coat
const FINISH = { paint: 0.35, stripe: 0.4, coat: 1, coatRough: 0.06, matte: 0.6, glass: '#2e3940', glassRough: 0.06, lampRough: 0.12, hubRough: 0.35, disc: '#8c8b87', dish: 0.62 };
function buildCarFor(key, colorsOverride) {
  const spec = CARS[key], S = spec.shape, C = Object.assign({}, spec.colors, colorsOverride || {});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const F = FINISH, coat = C.rough != null && C.rough > F.matte ? 0 : F.coat, clear = (c, o) => new THREE.MeshPhysicalMaterial(Object.assign({ color: c, flatShading: true, metalness: 0.05, clearcoat: coat, clearcoatRoughness: F.coatRough }, o));
  const env = C.shine ? { envMap: skinShineEnv(), envMapIntensity: SHINE.envDay } : {};
  const mBody = clear(C.body, Object.assign({ roughness: C.rough != null ? C.rough : F.paint, metalness: C.metal || 0.05 }, env)), mStripe = clear(C.stripe, Object.assign({ roughness: C.shine ? C.rough : F.stripe, metalness: C.metal ? C.metal * 0.8 : 0.05 }, env));
  const mDark = std('#2b2c2d', { roughness: 0.8 }), mGlass = new THREE.MeshPhysicalMaterial({ color: F.glass, flatShading: true, roughness: F.glassRough, metalness: 0.2, clearcoat: F.coat, clearcoatRoughness: F.coatRough });
  const mHead = new THREE.MeshPhysicalMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0.0, roughness: F.lampRough, clearcoat: F.coat, clearcoatRoughness: F.coatRough });
  const mTail = new THREE.MeshPhysicalMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0.0, roughness: F.lampRough, clearcoat: F.coat, clearcoatRoughness: F.coatRough });
  const mWheel = std('#2a2928', { roughness: 0.9 }), mHub = std(C.hub || '#bdb7aa', Object.assign({ roughness: F.hubRough }, C.shine ? Object.assign({ metalness: 1, roughness: C.rough }, env) : {}));
  return skinShine(buildLofted(key, S, C, { root, body, std, mBody, mStripe, mDark, mGlass, mHead, mTail, mWheel, mHub }), C); // d3b_bodies
}

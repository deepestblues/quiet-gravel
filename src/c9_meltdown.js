/* ============================================================
   Meltdown: an obstacle course for online races only (Hanno, 2026-12-11: "a wipeout type of map, like a Fall Guys
   mission ... more industrial ... lava, or spikes: you get incinerated"). A foundry on a lake of lava: 3.2 km of steel
   causeway and ten obstacles in a row, every one of them run by the race's clock (worksTime), so every screen in the
   room has the ball, the arm and the hatch in the same place at the same moment:
     balls    wrecking balls swinging across the causeway        doors    two walls of doors: some burst, some are steel
     sweep    a round platform with a sweeper bar turning           flames   vents in the road that erupt in turn
     hammer   a jump with a hammer swinging through its flight     press    hydraulic presses slamming down in a wave
     bumpers  a pinball field between two strips of spikes          plates   hatches that open in a wave down the road
     discs    two turntables turning opposite ways, a jump between them    fan     a jump through a turning fan
   Everything big that swings obliterates the car at a touch (mdSmash: the balls, the sweeper, the hammers, the fan). The
   bumpers, posts and steel doors shove it (mdKnock), and the lava beside the causeway does the rest; hit faster than
   MD.hard, they crash it too. The presses, flames and spikes crash it (movers: g4_extras).
   Falling off is into the lava: the drawn map's water (gen.at.water, lava: true), with fire for the splash ('Incinerated').
   A fall on a platform, the hatches or a jump puts the car back at that obstacle's start (mdBack, from safeSpot).
   Its floors (the round platform, the turntables, the hatches, the arenas) are ground the stage's heightAt doesn't have:
   mdFloor wraps it (as TRAFFIC.ground does for its ramps) and st.sideRoadAt makes them road (grip, progress, no cuts).
   The rhythm: the balls and presses are phased so that a car at MD.pace (76 km/h) meets one opening after another; the
   floor under each one shows amber, then red, before it comes down. A crash costs about 1.2 s: no replay, the car rolls
   back in short of the obstacle with a run-up (mdCrashOver, mdRoll). A steel door turns red once someone has hit it.
   The causeway's kerbs are solid (gen.at.walks), and beside it the foundry stands in the lava, two rows either side.
   Every prop is a Blender model (c9_meltdown_models, tools/meltdown_models.py); a missing one draws as a grey box.
   Only in online races: the stage is in no campaign, board, daily or random pool (mpOnly in g0_stages).
   ============================================================ */

// its region: a foundry's slag and steel under a smoky sky, the lava's glow from below (not offered for random stages)
BIOMES.foundry = {
  darkUi: true, // light text over the dark lake, whatever the hour
  key: 'foundry', name: 'Foundry', desc: 'Steel causeways over a lake of lava', noRandom: true,
  ground: ['#6f6761', '#766d66', '#69625c', '#7b726a', '#726a63'],
  slope: '#3a3431', shoulder: '#5d5650',
  surf: { tarmac: '#7d7a78', gravel: '#6a625a', mud: '#5a4a3e', snow: '#d0d3d3' },
  tree: ['#6b6a52', '#5f5f4a'], cypress: ['#4f5544'], trunk: '#6a6460',
  bush: ['#5f5c4a', '#69654f'],
  rock: ['#3e3a37', '#2f2c2a'], wall: ['#7a746c', '#6d675f'],
  house: ['#8a8278', '#7a7268', '#958d80', '#6f6a62'], roof: ['#3e4245', '#4a4d4f', '#6a3a2a'], door: '#2f3438',
  fence: '#3c3a38', hay: '#b88a4a', cone: '#e07a3c', tuft: '#6a6650', snowcap: '#ffffff',
  spect: ['#e07a3c', '#f2c230', '#e8e4da', '#2f5f8a', '#c8382c', '#2a2824', '#3d6b52'],
  car: { body: '#f2c230', stripe: '#2a2824' },
  dust: '#7a7068', precip: 'rain', treeKind: 'decid',
  sky: { day: '#c9b8a4', golden: '#e08a4e', night: '#1a1214' },
  light: { day: { sun: 1.0, hemi: 0.8, bounce: '#b0582a', bounceK: 0.75, sat: 1.1, con: 1.1 }, golden: { exp: 1.24, sun: 1.15, hemi: 1.35, sat: 1.06, con: 0.97, bounce: '#c8743c', bounceK: 0.9, hemiSky: '#d9c9bd', skyMix: 0.6 }, night: { hemi: 1.4, exp: 1.25, bounce: '#ff6a20' } },
  zones: [['field', 1]], village: 0,
  surfaces: [['tarmac', 1]], relief: 1,
  off: { name: 'off', mu: 0.74, B: 6.0, C: 1.34, roll: 150, loose: 1 },
  palette: ['#4a4440', '#ff6a1a', '#4c4b4c', '#f2c230'],
};

// the course as a walk: ['S', m] straight, ['L' | 'R', radius, degrees] a bend, ['M', name] where a section starts.
// Every obstacle stands on a straight, laid out in metres from its mark (MD)
const MD_ROUTE = [ // (Hanno, 2026-12-11: bends between everything, no straight much over 100-250 m, nothing to drive straight through)
  ['S', 110],
  ['M', 'balls'], ['S', 30], ['L', 55, 45], ['S', 25], ['R', 55, 90], ['S', 25], ['L', 55, 45], ['S', 40],
  ['R', 40, 60], ['S', 30], ['L', 40, 60], ['S', 30],
  ['M', 'sweep'], ['S', 116],
  ['L', 40, 90], ['S', 30], ['R', 35, 70], ['S', 40],
  ['M', 'hammer'], ['S', 150],
  ['R', 50, 70], ['S', 25],
  ['M', 'flames'], ['L', 50, 50], ['S', 15], ['R', 50, 100], ['S', 15], ['L', 50, 50], ['S', 25],
  ['M', 'doors'], ['S', 150],
  ['L', 45, 90], ['S', 30], ['R', 45, 60], ['S', 30],
  ['M', 'press'], ['S', 40], ['R', 70, 40], ['S', 30], ['L', 70, 40], ['S', 40],
  ['R', 40, 90], ['S', 35],
  ['M', 'bumpers'], ['S', 170],
  ['L', 50, 60], ['S', 20], ['R', 50, 60], ['S', 30],
  ['M', 'plates'], ['S', 160],
  ['R', 45, 90], ['S', 30], ['L', 40, 60], ['S', 30],
  ['M', 'discs'], ['S', 120],
  ['L', 45, 90], ['S', 40], ['R', 40, 70], ['S', 40],
  ['M', 'fan'], ['S', 130],
  ['M', 'home'], ['L', 60, 30], ['S', 100],
];
// the walk into control points (x east, z south; heading 0 north, a right bend turns it clockwise), the marks, the length,
// and the dry ground: the start and finish plazas, and islands off the causeway for the foundry's buildings
const MD_R = (() => {
  let x = 0, z = 0, h = 0, s = 0; const path = [[0, 0, 0]], at = {}, seg = [];
  const put = () => path.push([+x.toFixed(2), +z.toFixed(2), 0]);
  for (const r of MD_ROUTE) {
    if (r[0] === 'M') { at[r[1]] = s; continue; }
    if (r[0] === 'S') { const n = Math.max(1, Math.round(r[1] / 20)); seg.push({ s0: s, s1: s + r[1], x, z, h }); for (let k = 0; k < n; k++) { x += Math.sin(h) * r[1] / n; z -= Math.cos(h) * r[1] / n; put(); } s += r[1]; continue; }
    const [, rad, deg] = r, sg = r[0] === 'R' ? 1 : -1, a = deg * Math.PI / 180, n = Math.max(3, Math.ceil(rad * a / 8)), da = sg * a / n, ch = 2 * rad * Math.sin(a / n / 2);
    for (let k = 0; k < n; k++) { x += Math.sin(h + da / 2) * ch; z -= Math.cos(h + da / 2) * ch; h += da; put(); }
    s += rad * a;
  }
  // islands for the buildings: every ~85 m, either side, clear of the causeway; dropped where they would sit on the road
  const near = (px, pz, r) => { for (let k = 0; k < path.length - 1; k++) { const [ax, az] = path[k], [bx, bz] = path[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1); if (Math.hypot(px - ax - dx * t, pz - az - dz * t) < r) return true; } return false; };
  // the obstacles with floors wider than the causeway (MD's round platform, arenas and turntables) keep the islands further off,
  // so a car thrown off one lands in the lava, never on an island's bank
  const wide = [['sweep', -30, 110], ['doors', 0, 155], ['bumpers', 0, 175], ['discs', -25, 140]], wideAt = (s) => wide.some(([nm, a, b]) => s > at[nm] + a && s < at[nm] + b);
  const dry = [];
  for (const g of seg) for (let u = 30; u < g.s1 - g.s0 - 20; u += 85) for (const side of [1, -1]) {
    const lat = side * (34 + ((u * 7) % 9)), r = 15 + ((u * 3) % 5); // left of a heading h is (-cos h, -sin h)
    const px = g.x + Math.sin(g.h) * u - Math.cos(g.h) * lat, pz = g.z - Math.cos(g.h) * u - Math.sin(g.h) * lat;
    if (!near(px, pz, r + 9) && !(wideAt(g.s0 + u) && near(px, pz, r + 34))) dry.push([+px.toFixed(1), +pz.toFixed(1), r]);
  }
  // the course from the start's quay to the finish's, but for the stretches cut: [s0, s1] pieces
  const dryRuns = (cut) => { const out = []; let a = 100; for (const g of cut.slice().sort((p, q) => p.s - q.s)) { out.push([a, g.s]); a = g.s + g.len; } out.push([a, s - 14]); return out.map(([p, q]) => [Math.ceil(p / 2) * 2, Math.floor(q / 2) * 2]); };
  return { path, at, len: s, dry, dryRuns, near };
})();
// each obstacle, in metres from its section's mark (u along, v across: + to the left) and seconds
const MD = {
  half: 5,                      // the causeway's half-width
  kerb: 1.1,                    // its striped kerbs' width, level with it and solid
  lift: 0.05,                   // the floors' tops: level with the road's surface (its heightAt is 0.05 over its centre line)
  show: 0.14,                   // and where they are drawn: over the road ribbon (which the depth offset pulls forward)
  lava: -2.4, bed: 3.2,         // the lava's surface below the road, and how deep the ground under it lies
  // the rhythm: a car holding this speed (m/s, 76 km/h) that got past the first ball, press or hatch in time meets the rest
  // of them open too (each one's phase is its distance at this pace); off the pace it has to look and time each one
  pace: 21,
  balls: { u: [22, 68, 112, 150, 195, 245], L: 13.6, piv: 16, r: 2.3, T: 3.6, A: 0.95 },
  sweep: { u: 38, R: 26, hub: 2.6, arm: 25.5, w: 0.6, top: 1.5, n: 2, om: 0.5 },
  hammer: { kick: 60, gap: 18, air: { u: 69, L: 15, piv: 17.6, T: 3.2, A: 0.9, ph: 0 }, ground: [{ u: 110, L: 12, piv: 13.9, T: 3.2, A: 0.95, ph: 0 }, { u: 134, L: 12, piv: 13.9, T: 3.2, A: 0.95, ph: 1.28 }], r: 1.6, len: 4.4 },
  flames: { u: [16, 40, 64, 88, 112, 136, 160, 184, 208], v: [0, 2.6, -2.6, 0, -2.8, 2.8, 0, 2.4, -2.4], T: 3.2, on: [0.66, 0.84], warn: 0.3, r: 1.3 },
  doors: { u0: 15, u1: 140, half: 16, walls: [55, 105], n: 6, w: 4.4, post: 0.8, h: 3.6, burst: [3, 2] },
  press: { u: [22, 62, 100, 140, 182], T: 4.0, hx: 6.4, hz: 2.6, hy: 1.1, top: 7.5, col: 7.6, warn: 0.25 },
  bumpers: { u0: 10, u1: 165, half: 17, r: 1.4, kick: 12, rows: [[28, [-10, 10]], [45, [-14, -5, 5, 14]], [65, [-10, 0, 10]], [85, [-14, -5, 5, 14]], [105, [-10, 0, 10]], [125, [-14, -5, 5, 14]], [145, [-9, 0, 9]]] },
  plates: { u0: 16, u1: 146, n: 8, hw: 5.2, T: 5, step: 0.8, open: 1.6, ramp: 0.25, warn: 1.1 },
  discs: { a: { u: 25, r: 19.5, om: 0.32 }, kick: 58, gap: 10, b: { u: 88, r: 19.5, om: -0.32, posts: 3, pr: 11, prad: 0.9 } },
  fan: { kick: 50, gap: 18, u: 59, hub: 7.5, len: 10.2, root: 1.3, w: 1.1, th: 0.35, om: 1.3, n: 3 },
  hard: 21,                     // a knock closing faster than this (m/s, 76 km/h) is a crash; slower, it shoves
  // after a crash: back on the course this long after the hit (s; no replay: a race waits for nobody), rolling at this speed
  // (m/s) for a run-up; a spot's own obstacle can't touch the car within near m of it for TUNE.respawnSafe s
  back: { t: 1.5, roll: 12, near: 12 },
  len: { balls: 293, sweep: 116, hammer: 150, flames: 230, doors: 150, press: 208, bumpers: 170, plates: 160, discs: 120, fan: 130 },
};
MD.at = MD_R.at;
// each obstacle's name (painted on the road before it, on the co-driver's card; its call is the voice clip md_<key>), its
// colour, and its card's picture (48 x 48, strokes in the card's ink)
const MD_SEC = {
  balls: { name: 'Wrecking balls', col: '#e8432e', svg: '<path d="M8 6 L40 6 M24 6 L34 26"/><circle cx="36" cy="32" r="8" fill="currentColor"/>' },
  sweep: { name: 'Sweeper', col: '#22a7a0', svg: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="4" fill="currentColor"/><path d="M9 33 L39 15" stroke-width="5"/>' },
  hammer: { name: 'Hammers', col: '#f2b51e', svg: '<path d="M8 6 L40 6 M24 6 L16 28"/><rect x="5" y="27" width="20" height="12" rx="2" fill="currentColor"/>' },
  flames: { name: 'Flame vents', col: '#ff7a1a', svg: '<path d="M24 5 C27 15 37 20 37 31 A13 13 0 0 1 11 31 C11 24 16 22 17 15 C21 18 22 21 22 24 C25 19 25 12 24 5 Z" fill="currentColor" stroke="none"/>' },
  doors: { name: 'Doors', col: '#8a5cf0', svg: '<path d="M4 42 L44 42 M7 42 L7 8 L20 8 L20 42 M28 42 L28 8 L41 8 L41 42 M31 20 L38 30 M38 20 L31 30"/>' },
  press: { name: 'Presses', col: '#3f8fe0', svg: '<path d="M24 4 L24 16 M6 43 L42 43 M12 34 L12 39 M24 34 L24 39 M36 34 L36 39"/><rect x="8" y="16" width="32" height="13" rx="2" fill="currentColor"/>' },
  bumpers: { name: 'Bumpers', col: '#f0509a', svg: '<circle cx="13" cy="14" r="6" fill="currentColor"/><circle cx="35" cy="14" r="6" fill="currentColor"/><circle cx="24" cy="34" r="6" fill="currentColor"/>' },
  plates: { name: 'Trapdoors', col: '#6cc24a', svg: '<path d="M9 4 L9 44 M39 4 L39 44 M9 14 L39 14 M9 34 L39 34"/><path d="M13 18 L19 18 L19 30 L13 30 Z M29 18 L35 18 L35 30 L29 30 Z" fill="currentColor"/>' },
  discs: { name: 'Turntables', col: '#e85a86', svg: '<circle cx="24" cy="24" r="10"/><path d="M7 24 A17 17 0 0 1 36 12 M41 24 A17 17 0 0 1 12 36"/><path d="M38 6 L38 15 L29 14 Z M10 42 L10 33 L19 34 Z" fill="currentColor" stroke="none"/>' },
  fan: { name: 'Fan', col: '#39b6d8', svg: '<circle cx="24" cy="24" r="19"/><path d="M24 24 L24 7 M24 24 L39 33 M24 24 L9 33" stroke-width="6"/>' },
};
const mdIcon = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${MD_SEC[k].svg}</g></svg>`;
// the stage's own gen: a drawn map with its kickers, gaps and the lava (g0_stages takes it as it is)
const MD_GEN = (() => {
  const A = MD_R.at, end = MD_R.len;
  const gaps = [
    { s: A.hammer + MD.hammer.kick, len: MD.hammer.gap },
    { s: A.plates + MD.plates.u0, len: MD.plates.u1 - MD.plates.u0 },
    { s: A.discs + MD.discs.kick, len: MD.discs.gap },
    { s: A.fan + MD.fan.kick, len: MD.fan.gap },
  ].map(g => ({ s: Math.round(g.s / 2) * 2, len: Math.round(g.len / 2) * 2 })); // kicks and gaps on whole 2 m samples
  return {
    landmarks: 'meltdown', ownGates: true, half: MD.half, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 160, cell: 4, startIdx: 40, groupB: false,
    path: MD_R.path,
    at: {
      surf: [[0, 'tarmac']],
      kick: [{ s: gaps[0].s, h: 1.6, L: 24 }, { s: gaps[2].s, h: 1.2, L: 12 }, { s: gaps[3].s, h: 2.0, L: 26 }],
      // the fan's landing: from 1.6 m up at the far side easing down to the road, so a fast car lands on a slope
      lift: [{ s0: gaps[3].s + gaps[3].len, s1: gaps[3].s + gaps[3].len + 44, h: 1.6, rin: 0, rout: 44 }],
      gap: gaps,
      // the striped kerbs are as solid as they look (a car on one used to drop through it to the ground below)
      walks: MD_R.dryRuns([...gaps, { s: A.sweep + MD.sweep.u - MD.sweep.R + 6, len: 2 * MD.sweep.R - 12 }]).map(([s0, s1]) => ({ s0, s1, w: MD.kerb })),
      // lava beyond the causeway's edge from the start plaza to the finish plaza, under every gap; dry islands for the buildings
      water: { y: MD.lava, bed: MD.bed, color: '#ff5a14', spec: '#ffb070', sheet: true, lava: true, msg: 'Incinerated',
        bands: [{ s0: 120, s1: end - 30, d: 3 }], open: [[120, end - 30]], // (all of it a bridge: no ground beside or under it, which showed as dark shards along the kerbs)
         dry: MD_R.dry },
      noPeople: [[140, end - 90]],
    },
  };
})();

/* ---------- models ---------- */
const MELTL = { raw: typeof MDM_RAW !== 'undefined' ? MDM_RAW : {}, got: {} };
const _mdGrey = new THREE.Color('#7a7672');
// a model into batch b through matrix m (or a grey box of size fb [sx, sy, sz] where the model is missing)
function mdPut(b, name, m, fb, tint = 1) {
  if (MELTL.raw[name]) { dkPut(b, name, m, null, tint, MELTL); return; }
  if (fb) b.add(P.box, m.clone().multiply(new THREE.Matrix4().makeScale(fb[0], fb[1], fb[2])), _mdGrey);
}
// a model as a mesh of its own (what moves), its origin the model's
function mdMesh(name, fb) { const b = new Batch(); mdPut(b, name, new THREE.Matrix4(), fb); const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.receiveShadow = true; return m; }

/* ---------- the lava ---------- */
// the crust: a tileable picture of plates (cells of a jittered grid on a torus). Red: how near a crack is (1 on it), green: each
// plate's own shade (flat, as everything low-poly here), blue: slow noise, which says where the lake runs hot
function mdLavaTex() {
  const N = 512, C = 8, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N), S = N / C;
  const h = (a, b, k) => { const v = Math.sin(((a % C + C) % C) * 127.1 + ((b % C + C) % C) * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const px = [], py = [], sh = []; for (let b = 0; b < C; b++) for (let a = 0; a < C; a++) { px.push(0.12 + 0.76 * h(a, b, 1)); py.push(0.12 + 0.76 * h(a, b, 2)); sh.push(h(a, b, 3)); }
  const vn = (x, y, p, sd) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, q = (a, b) => h((a % p + p) % p, (b % p + p) % p, sd), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return lerp(lerp(q(xi, yi), q(xi + 1, yi), sx), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), sx), sy); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / S, v = y / S, cx = Math.floor(u), cy = Math.floor(v); let d1 = 9, d2 = 9, id = 0;
    for (let b = cy - 1; b <= cy + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) { const k = ((b + C) % C) * C + (a + C) % C, d = Math.hypot(a + px[k] - u, b + py[k] - v); if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d; }
    const o = (y * N + x) * 4; im.data[o] = 255 * clamp(1 - (d2 - d1) / 0.55, 0, 1); im.data[o + 1] = 255 * sh[id]; im.data[o + 2] = 255 * (0.65 * vn(x / N * 4, y / N * 4, 4, 5) + 0.35 * vn(x / N * 8, y / N * 8, 8, 6)); im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// the lake: dark plates of crust drifting on the melt, the cracks between them glowing, wider where it runs hot. Dark on the
// whole, so the course and the cars stand out against it (Hanno's first drive: the old one was as loud as the road was dim).
// MeshBasicMaterial with its map step replaced, so the scene's fog (and the replay's) still works on it
const MD_LAVA = { uT: { value: 0 } };
function mdLavaMat(tex) {
  const m = new THREE.MeshBasicMaterial({ map: tex });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = MD_LAVA.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLp;').replace('#include <project_vertex>', '#include <project_vertex>\nvLp = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLp;\nuniform float uT;').replace('#include <map_fragment>', `
      vec2 w = vec2(sin(vLp.y * 0.05 + uT * 0.16), cos(vLp.x * 0.045 - uT * 0.13)) * 1.4;
      vec3 a = texture2D(map, (vLp + w) / 58.0 + uT * vec2(0.0022, 0.0013)).rgb;
      float heat = smoothstep(0.38, 0.72, texture2D(map, vLp / 330.0 - uT * 0.0006).b + 0.05 * sin(uT * 0.7 + vLp.x * 0.03));
      // a finer set of plates breaks the big ones up here and there, and a slow noise closes some cracks and opens others
      vec3 a2 = texture2D(map, (vLp.yx * vec2(1.0, -1.0) + w * 0.6) / 25.0 - uT * vec2(0.0015, 0.003)).rgb;
      float open = smoothstep(0.3, 0.68, texture2D(map, vLp / 92.0 + 0.37 + uT * 0.0011).b), fine = smoothstep(0.55, 0.7, texture2D(map, vLp / 140.0 + 0.71).b);
      float r = max(a.r * mix(0.8, 1.0, open), a2.r * 0.93 * fine);
      float g = smoothstep(mix(0.93, 0.4, heat * open), mix(1.0, 0.86, heat * open), r), halo = r * r * r;
      vec3 crust = mix(vec3(0.13, 0.085, 0.085), vec3(0.25, 0.16, 0.145), mix(a.g, a2.g, 0.4 * fine)) + vec3(0.5, 0.085, 0.01) * halo * mix(0.25, 0.9, max(heat, open * 0.6));
      diffuseColor.rgb = mix(crust, mix(vec3(0.92, 0.22, 0.03), vec3(1.0, 0.72, 0.24), smoothstep(0.35, 1.0, g) * mix(0.55, 1.0, heat)), g);`);
  };
  return m;
}

/* ---------- the build ---------- */
// a section's frame: its mark's point on the road, forward f and left l, and the road's height there
function mdFrame(st, name) { return mdFrameS(st, MD.at[name]); }
// the frame at s metres along the road (a ball or a press on a bend: its own stretch's heading)
function mdFrameS(st, s0) {
  const i = Math.round(s0 / DS), h = st.H[i];
  return { i, s: s0, x: st.X[i], z: st.Z[i], y: st.Y[i], h, fx: Math.sin(h), fz: Math.cos(h), lx: Math.cos(h), lz: -Math.sin(h),
    p(u, v = 0) { return [this.x + this.fx * u + this.lx * v, this.z + this.fz * u + this.lz * v]; },
    loc(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.fx + dz * this.fz, dx * this.lx + dz * this.lz]; } };
}
LANDMARKS.meltdown = (c) => {
  mdHooks();
  const { W, st, getB, addBox, addCircle, occAdd } = c, half = MD.half, Y0 = st.Y[0];
  const F = {}; for (const k of Object.keys(MD.at)) F[k] = mdFrame(st, k);
  const M = W.md = { F, posts: [], balls: [], arms: null, hammers: [], doors: [], bumpers: [], plates: [], discs: [], fan: null, flames: [], press: [], hits: new Map(), seed: -1 };
  const put = (name, x, y, z, yaw, fb, s = 1) => mdPut(getB(x, z), name, mkMat(x, y, z, yaw, s, s, s), fb);
  const glow = (x, y, z, yaw, sx, sy, sz, hex) => getB(x, z, true).add(P.box, mkMat(x, y, z, yaw, sx, sy, sz), col(hex));
  // the lava's surface: the water sheet with the lava's own material, flowing slowly
  const lm = mdLavaMat(MELTL.lava || (MELTL.lava = mdLavaTex()));
  W.group.traverse(o => { if (o.isMesh && o.material === W.seaMat) o.material = lm; });
  st.gaps.forEach((g, k) => { g.back = true; g.hatch = k === 1; }); // a fall at a jump or the hatches: back to its run-up, never past it (gapSafeIdx)
  const floors = M.floors = [];  // ground of its own: { kind, f (frame), u0, u1, hw } rectangles, { kind 'disc', x, z, r } circles
  // the causeway: its sides down into the lava, a hazard stripe along each edge (not where a floor covers the road)
  const onAnyFloor = (i) => { const s = i * DS; return [['sweep', MD.sweep.u - MD.sweep.R, MD.sweep.u + MD.sweep.R], ['doors', MD.doors.u0, MD.doors.u1], ['bumpers', MD.bumpers.u0, MD.bumpers.u1], ['discs', MD.discs.a.u - MD.discs.a.r, MD.discs.a.u + MD.discs.a.r], ['discs', MD.discs.b.u - MD.discs.b.r, MD.discs.b.u + MD.discs.b.r]].some(([nm, a, b]) => s > MD.at[nm] + a - 1 && s < MD.at[nm] + b + 1); };
  { const dry = (i) => i * DS < 118 || i * DS > MD_R.len - 32, off = (i) => i < 2 || i > st.N - 3 || dry(i) || st.gaps.some(g => i >= g.a && i < g.b) || onAnyFloor(i);
    const run = (f) => { let a = -1; for (let i = 2; i < st.N - 2; i++) { const o = off(i) || off(i + 1); if (!o && a < 0) a = i; if (o && a >= 0) { f(a, i); a = -1; } } };
    const gp = [], gc = [], hot = [1, 0.34, 0.06];
    // a band of glow on the lava from (x0, z0)-(x1, z1) out to (X0, Z0)-(X1, Z1), hot inside, nothing outside
    const band = (x0, z0, x1, z1, X0, Z0, X1, Z1) => { const y = MD.lava + 0.1, k = 0.62; for (const [x, z, h] of [[x0, z0, k], [X0, Z0, 0], [X1, Z1, 0], [x0, z0, k], [X1, Z1, 0], [x1, z1, k]]) { gp.push(x, y, z); gc.push(hot[0] * h, hot[1] * h, hot[2] * h); } };
    run((a, b) => { for (const sd of [1, -1]) {
      for (let i = a; i < b; i += 16) { const e = Math.min(b, i + 16); iwStrip(getB(...st.posAt((i + e) >> 1, sd, half)), st, i, e, sd, half + 0.12, half + 1.0, (k) => st.Y[k] - 0.4, () => MD.lava - 1, '#77706a'); }
      for (let i = a; i < b; i += 2) { const e = Math.min(b, i + 2); iwStrip(getB(...st.posAt(i, sd, half)), st, i, e, sd, half, half + 1.1, (k) => st.Y[k] + 0.07, (k) => st.Y[k] - 0.42, (i >> 1) % 2 ? '#f4c430' : '#2b2a2e'); }
      for (let i = a; i < b; i++) band(...st.posAt(i, sd, half + 1), ...st.posAt(i + 1, sd, half + 1), ...st.posAt(i, sd, half + 5), ...st.posAt(i + 1, sd, half + 5));
    } });
    for (const [nm, u, r] of [['sweep', MD.sweep.u, MD.sweep.R], ['discs', MD.discs.a.u, MD.discs.a.r], ['discs', MD.discs.b.u, MD.discs.b.r]]) { const [x, z] = F[nm].p(u); for (let k = 0; k < 48; k++) { const a = k / 48 * TAU, b = (k + 1) / 48 * TAU, q = (r2, h) => [x + Math.sin(h) * r2, z + Math.cos(h) * r2]; band(...q(r - 0.3, a), ...q(r - 0.3, b), ...q(r + 5, a), ...q(r + 5, b)); } }
    for (const [nm, D] of [['doors', MD.doors], ['bumpers', MD.bumpers]]) { const f = F[nm], c4 = (m) => [[D.u0 - m, -D.half - m], [D.u1 + m, -D.half - m], [D.u1 + m, D.half + m], [D.u0 - m, D.half + m]].map(q => f.p(...q)), I = c4(-0.3), O = c4(5); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; band(...I[k], ...I[n], ...O[k], ...O[n]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.renderOrder = 1; W.group.add(m);
  }
  /* --- the wrecking balls: a gantry over the causeway for each, its ball on a chain swinging across --- */
  { const B = MD.balls;
    B.u.forEach((u, k) => {
      const f = mdFrameS(st, MD.at.balls + u); u = 0; const [x, z] = f.p(0), y = f.y + B.piv; put('md_gantry', x, f.y, z, f.h, [20, 1, 1.4]);
      for (const sd of [1, -1]) { const [px, pz] = f.p(u, sd * 10.5); addBox(px, pz, 0.9, 0.9, f.h, 'gantry'); occAdd(px, pz, 2); }
      const g = new THREE.Group(), m = mdMesh('md_ball', [2 * B.r, 2 * B.r, 2 * B.r]); g.add(m); g.position.set(x, y, z); W.group.add(g);
      M.balls.push({ g, x, y, z, k, f, u, om: TAU / B.T, A: B.A, ph: Math.PI / 2 + k * Math.PI - TAU / B.T * (B.u[k] - B.u[0]) / MD.pace, L: B.L, r: B.r }); // (out to one side, then the other)
    }); }
  /* --- the sweeper: a round steel platform, a hub, four padded arms --- */
  { const S = MD.sweep, f = F.sweep, [x, z] = f.p(S.u), y = f.y + MD.lift;
    put('md_platform', x, f.y + MD.show, z, f.h, [2 * S.R, 0.4, 2 * S.R]); // (its hub shoves, mdCheck: no crash)
    const m = mdMesh('md_sweeper', [2 * S.arm, S.top, 2 * S.w]); m.position.set(x, y, z); W.group.add(m);
    M.arms = { m, x, y, z, ...S }; floors.push({ kind: 'disc', x, z, r: S.R, y, i: f.i + S.u / DS }); }
  /* --- the hammer: one swinging through the jump's flight, two across its landing --- */
  { const Hm = MD.hammer, f = F.hammer;
    for (const q of [Hm.air, ...Hm.ground]) {
      const [x, z] = f.p(q.u), y = f.y + q.piv; put(q === Hm.air ? 'md_hframe_l' : 'md_hframe', x, f.y, z, f.h, [22, 1, 1.4]);
      const g = new THREE.Group(), m = mdMesh(q === Hm.air ? 'md_hammer_l' : 'md_hammer', [Hm.r * 2, q.L, Hm.len]); g.add(m); g.position.set(x, y, z); W.group.add(g);
      M.hammers.push({ g, x, y, z, f, L: q.L, om: TAU / q.T, A: q.A, ph: q.ph, r: Hm.r, len: Hm.len });
    } }
  /* --- the flame vents --- */
  { const Fl = MD.flames, f0 = F.flames;
    // the flame: seven tongues of uneven height licking up round a yellow heart (drawn solid: additive, it was lost on the
    // pale road; one smooth cone looked like a traffic cone)
    const fGeo = (() => { const P_ = [], C_ = [], n = 5, pr = [[0.75, 0], [1.05, 0.16], [0.8, 0.42], [0.42, 0.72], [0, 1]];
      const tongue = (x, z, r, h, lx, lz, c0, c1) => { const v = (q, m) => { const an = m / n * TAU, [w, u] = pr[q], b = u * u; P_.push(x + lx * b + Math.cos(an) * w * r, u * h, z + lz * b + Math.sin(an) * w * r); for (let e = 0; e < 3; e++) C_.push(c0[e] + (c1[e] - c0[e]) * u); };
        for (let a = 0; a < pr.length - 1; a++) for (let m = 0; m < n; m++) { v(a, m); v(a + 1, m); v(a + 1, m + 1); v(a, m); v(a + 1, m + 1); v(a, m + 1); } };
      const Y = [1, 0.9, 0.5], O = [1, 0.5, 0.06], D = [0.95, 0.16, 0.02];
      tongue(0, 0, 0.75, 5.6, 0.3, -0.2, Y, [1, 0.72, 0.15]);
      [[0, 1, 7.4], [1.1, 0.8, 4.6], [2.0, 1.05, 6.2], [2.9, 0.75, 3.8], [3.9, 1, 6.8], [4.8, 0.8, 4.2], [5.6, 0.9, 5.4]].forEach(([a, r, h]) => tongue(Math.cos(a) * 0.85, Math.sin(a) * 0.85, r * 0.62, h, Math.cos(a + 0.9) * 0.9, Math.sin(a + 0.9) * 0.9, O, D));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C_, 3)); return g; })();
    Fl.u.forEach((u, k) => {
      const i = Math.round((f0.s + u) / DS), [x, z] = st.posAt(i, 1, Fl.v[k]), y = st.Y[i], h = st.H[i];
      put('md_vent', x, y + 0.02, z, h, [2.6, 0.08, 2.6]);
      const fm = new THREE.Mesh(fGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      W.group.add(fm); const o = { x, y, z, h, ph: (k * 0.29) % 1, mesh: fm };
      M.flames.push(o);
      W.movers = W.movers || [];
      W.movers.push({ mesh: fm, msg: 'Incinerated', mat: 'fire', box: { hx: Fl.r, hy: 2.5, hz: Fl.r }, pose: (t) => mdFlameOn(o, t) ? { x, y, z, ry: h } : null });
    }); }
  /* --- the doors: two walls across a wide floor, posts and a lintel, six doors each --- */
  { const D = MD.doors, f = F.doors;
    floors.push({ kind: 'rect', f, u0: D.u0, u1: D.u1, hw: D.half, y: f.y + MD.lift });
    { const [x, z] = f.p((D.u0 + D.u1) / 2); put('md_arena_doors', x, f.y + MD.show, z, f.h, [2 * D.half, 0.3, D.u1 - D.u0]); }
    D.walls.forEach((u, w) => {
      const [x, z] = f.p(u); put('md_doorwall', x, f.y + MD.lift, z, f.h, [2 * D.half, 4.4, 0.8]);
      for (let k = 0; k <= D.n; k++) M.posts.push({ f, u, v: -D.half + D.post / 2 + k * (D.w + D.post), k: w * 10 + k }); // the posts shove (mdDoorsHit), no crash
      for (let k = 0; k < D.n; k++) {
        const v = -D.half + D.post + D.w / 2 + k * (D.w + D.post), [dx, dz] = f.p(u, v), m = mdMesh('md_door', [D.w, D.h, 0.4]);
        m.position.set(dx, f.y + MD.lift, dz); m.rotation.y = f.h; W.group.add(m);
        M.doors.push({ m, w, k, u, v, x: dx, z: dz, y: f.y + MD.lift, f, burst: false, gone: false, t: 0, vel: null, wob: 0 });
      }
    }); }
  /* --- the presses: a frame over the causeway, a head that slams down (a mover: touching it is a crash) --- */
  { const Pr = MD.press;
    Pr.u.forEach((u, k) => {
      const f = mdFrameS(st, MD.at.press + u); u = 0; const [x, z] = f.p(0), fr = mdMesh('md_pframe', [2 * Pr.col + 2, 1, 2 * Pr.hz + 1]); fr.position.set(x, f.y, z); fr.rotation.y = f.h; W.group.add(fr);
      for (const sd of [1, -1]) { const [px, pz] = f.p(u, sd * Pr.col); addBox(px, pz, 0.8, Pr.hz + 0.4, f.h, 'press'); }
      const m = mdMesh('md_phead', [2 * Pr.hx, 2 * Pr.hy, 2 * Pr.hz]); W.group.add(m);
      // a press fades while the car is under it (the camera above would lose the car): its own see-through material
      const mat = MAT.vc.clone(); mat.transparent = true; fr.material = m.material = mat;
      const o = { x, z, y: f.y, u, f, ph: 0.28 - (Pr.u[k] - Pr.u[0]) / (MD.pace * Pr.T), m, mat, k: 1, slam: -1 }; M.press.push(o);
      W.movers.push({ mesh: m, msg: 'Crushed', mat: 'metal', box: { hx: Pr.hx, hy: Pr.hy, hz: Pr.hz }, pose: (t) => ({ x, y: f.y + mdPressY(o, t), z, ry: f.h }) });
    }); }
  /* --- the bumpers: a wide floor, rows of bumpers, spikes along both edges (movers: a crash) --- */
  { const Bm = MD.bumpers, f = F.bumpers, L = Bm.u1 - Bm.u0;
    floors.push({ kind: 'rect', f, u0: Bm.u0, u1: Bm.u1, hw: Bm.half, y: f.y + MD.lift });
    { const [x, z] = f.p((Bm.u0 + Bm.u1) / 2); put('md_arena_bump', x, f.y + MD.show, z, f.h, [2 * Bm.half, 0.3, L]); }
    for (const [u, vs] of Bm.rows) for (const v of vs) { const [x, z] = f.p(u, v); put('md_bumper', x, f.y + MD.lift, z, f.h, [2 * Bm.r, 1.2, 2 * Bm.r]); M.bumpers.push({ x, z, y: f.y, r: Bm.r, flash: 0 }); }
    for (const sd of [1, -1]) {
      for (let u = Bm.u0 + 2; u < Bm.u1; u += 4) { const [x, z] = f.p(u, sd * (Bm.half - 0.5)); put('md_spikes', x, f.y + MD.lift, z, f.h + (sd > 0 ? 0 : Math.PI), [1, 1, 4]); }
      const [x, z] = f.p((Bm.u0 + Bm.u1) / 2, sd * (Bm.half - 0.5)), o = new THREE.Object3D(); W.group.add(o);
      W.movers.push({ mesh: o, msg: 'Impaled', mat: 'metal', box: { hx: 0.5, hy: 0.6, hz: L / 2 }, pose: () => ({ x, y: f.y, z, ry: f.h }) });
    }
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(Bm.r * 1.25, Bm.r * 1.25, 1.4, 16, 1, true).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    W.group.add(fl); M.bumpFlash = fl; }
  /* --- the hatches: two halves each, sliding apart into the housings beside the road --- */
  { const Pl = MD.plates, f = F.plates, L = (Pl.u1 - Pl.u0) / Pl.n;
    for (let k = 0; k < Pl.n; k++) {
      const u = Pl.u0 + (k + 0.5) * L, halves = [];
      for (const sd of [1, -1]) { const m = mdMesh('md_hatch', [Pl.hw, 0.4, L - 0.2]); m.rotation.y = f.h + (sd > 0 ? 0 : Math.PI); W.group.add(m); halves.push({ m, sd }); }
      M.plates.push({ k, u, L, halves, f, ph: k * Pl.step });
    }
    for (const sd of [1, -1]) {
      for (let u = Pl.u0 - 2; u < Pl.u1 + 2; u += 10) { const [x, z] = f.p(u + 5, sd * (Pl.hw + 2.6)); put('md_housing', x, f.y, z, f.h + (sd > 0 ? 0 : Math.PI), [5, 1, 10]); }
      const [x, z] = f.p((Pl.u0 + Pl.u1) / 2, sd * (Pl.hw + 2.6)); addBox(x, z, 2.6, (Pl.u1 - Pl.u0) / 2 + 3, f.h, 'housing');
    }
    floors.push({ kind: 'plates', f, u0: Pl.u0, u1: Pl.u1, hw: Pl.hw, y: f.y + MD.lift }); }
  /* --- the turntables, posts on the second; the jump from the deck between them --- */
  { const Dd = MD.discs, f = F.discs;
    for (const q of [Dd.a, Dd.b]) {
      const [x, z] = f.p(q.u), y = f.y + MD.lift, m = mdMesh(q === Dd.b ? 'md_disc_posts' : 'md_disc', [2 * q.r, 0.4, 2 * q.r]); m.position.set(x, f.y + MD.show, z); W.group.add(m);
      const d = { m, x, z, y, r: q.r, om: q.om, posts: q.posts || 0, pr: q.pr, prad: q.prad }; M.discs.push(d);
      floors.push({ kind: 'disc', x, z, r: q.r, y, i: f.i + q.u / DS, disc: d });
    } }
  /* --- the fan: a ring frame across the last jump, three blades turning in it --- */
  { const Fn = MD.fan, f = F.fan, [x, z] = f.p(Fn.u), y = f.y + Fn.hub;
    put('md_fanring', x, y, z, f.h, [24, 24, 1]);
    for (const sd of [1, -1]) { const [px, pz] = f.p(Fn.u, sd * 11.4); addBox(px, pz, 0.8, 0.8, f.h, 'ring'); }
    const m = mdMesh('md_fan', [2 * Fn.len, 2 * Fn.len, Fn.th]); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = f.h; W.group.add(m);
    M.fan = { m, x, y, z, f, ...Fn }; }
  /* --- the start and the finish: gates over the road, stands on the plazas --- */
  { const s0 = st.startIdx, sf = st.finishIdx;
    for (const [i, nm] of [[s0, 'md_gate'], [sf, 'md_gate']]) { const [x, z] = st.posAt(i, 1, 0); put(nm, x, st.Y[i], z, st.H[i], [16, 9, 1.5]); for (const sd of [1, -1]) { const [px, pz] = st.posAt(i, sd, half + 2.4); addBox(px, pz, 1, 1, st.H[i], 'gate'); } }
    for (const [a, b] of [[4, 56], [sf - 26, sf + 36]]) for (let i = a; i < b; i += 7) for (const sd of [1, -1]) {
      const [x, z] = st.posAt(i, sd, half + 13); put('md_stand', x, st.Y[i], z, st.H[i] + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), [12, 5, 6]); occAdd(x, z, 7.5);
      const [cx, cz] = st.posAt(i, sd, half + 6.5); addBox(cx, cz, 0.3, DS * 3.5, st.H[i], 'fence');
      c.crowd(i, sd, half + 4, half + 7, 3, 7);
    }
  }
  /* --- the foundry round the course: buildings on the islands, slag in the lava, pipes and gantries over the road --- */
  { const kinds = ['md_furnace', 'md_tower', 'md_tanks', 'md_hall', 'md_ladle', 'md_stack'], sz = { md_furnace: [14, 26, 14], md_tower: [12, 30, 12], md_tanks: [16, 12, 10], md_hall: [22, 14, 16], md_ladle: [10, 10, 10], md_stack: [6, 40, 6] };
    MD_R.dry.forEach(([x, z, r], k) => { const nm = kinds[k % kinds.length], y = st.terrainAt(x, z), yaw = (k * 1.7) % TAU; put(nm, x, y, z, yaw, sz[nm]); occAdd(x, z, r); });
    // beside the course, standing in the lava: two rows either side as long as there is room (clear of every stretch of the
    // road, the obstacles' floors and legs, the islands and each other), so the camera's strip is never bare lake. The near
    // row is low (pipe racks, catwalks, floats, a launder); the far one has the reefs and cranes too
    const rnd = (() => { let a = 4711; return () => (a = (a * 48271) % 2147483647) / 2147483647; })(), busy = [];
    const leg = (o, v) => { const [x, z] = o.f.p(o.f.loc(o.x, o.z)[0], v); busy.push([x, z, 2.4]); };
    for (const o of [...M.balls, ...M.hammers, M.fan]) for (const v of [11, -11]) leg(o, v); for (const o of M.press) for (const v of [8, -8]) leg(o, v);
    // name, half its width across, half its length along the road
    const near = [['md_rack', 1.8, 8.3], ['md_basalt', 4.6, 5.4], ['md_catwalk', 1.5, 8.2], ['md_barge', 4.4, 7.2], ['md_channel', 1.8, 9.4], ['md_slag', 2, 2], ['md_ingots', 3.7, 5.7], ['md_rack', 1.8, 8.3], ['md_reels', 3.7, 5.2], ['md_pillar', 1.2, 1.2]];
    const far = [['md_basalt', 4.6, 5.4], ['md_slag', 2, 2], ['md_crane', 3.4, 3.8], ['md_slag', 2, 2], ['md_basalt', 4.6, 5.4], ['md_reels', 3.7, 5.2], ['md_slag', 2, 2], ['md_pillar', 1.2, 1.2]];
    const fits = (x, z, h, hx, hz) => { const r = Math.hypot(hx, hz), c = Math.cos(h), sn = Math.sin(h);
      if (busy.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + Math.min(r, hx + 3)) ** 2) || MD_R.dry.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + hx + 3) ** 2)) return false;
      for (const a of [-1, 0, 1]) for (const b of [-1, -0.33, 0.33, 1]) { const px = x + c * a * hx + sn * b * hz, pz = z - sn * a * hx + c * b * hz; if (MD_R.near(px, pz, half + MD.kerb + 1.6) || floors.some(fl => mdOnFloor(fl, px, pz, fl.kind === 'plates' ? 7.5 : 2.5))) return false; }
      return true; };
    for (const [row, lat0, vary, gap] of [[near, half + MD.kerb + 2.4, 3.5, 5], [far, 21, 7, 9]]) for (const sd of [1, -1]) { let n = Math.floor(rnd() * row.length);
      for (let s = 124; s < MD_R.len - 36;) { const [nm, hx, hz] = row[n % row.length], i = (s + hz) / DS, h0 = st.H[Math.round(i)], lat = lat0 + hx + rnd() * vary, [x, z] = st.posAt(i, sd, lat), away = nm === 'md_crane', yaw = away ? h0 + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) + (rnd() - 0.5) : h0 + (hz > 6 ? 0 : (rnd() - 0.5) * 0.7);
        if (!fits(x, z, h0, hx, hz)) { s += 5; if (rnd() < 0.3) n++; continue; }
        put(nm, x, MD.lava, z, yaw, [2 * hx, 3, 2 * hz], nm === 'md_slag' || nm === 'md_basalt' ? 0.8 + rnd() * 0.5 : 1); busy.push([x, z, Math.max(hx, hz * 0.8)]); n++; s += 2 * hz + gap * (0.6 + rnd()); } }
    // the plazas end in a quay: a concrete lip over the lake, a hazard line along it
    for (const s of [118.4, MD_R.len - 28.4]) { const f = mdFrameS(st, s); for (const sd of [1, -1]) { const [x, z] = f.p(0, sd * (half + MD.kerb + 30)), b = getB(x, z); b.add(P.box, mkMat(x, f.y - 2.4, z, f.h, 60, 5, 4.4), col('#8a857c'));
      for (let k = 0; k < 30; k++) { const [hx, hz] = f.p(s < 200 ? 1.8 : -1.8, sd * (half + MD.kerb + 1 + k * 2)); b.add(P.box, mkMat(hx, f.y + 0.13, hz, f.h, 2, 0.06, 0.7), col(k % 2 ? '#f4c430' : '#2b2a2e')); } } }
  }
  // the pace notes call a jump at every gap: not at the hatches, where the road is only open now and then
  { const P_ = MD_GEN.at.gap[1], a = P_.s / DS - 12, b = (P_.s + P_.len) / DS; st.notes = st.notes.filter(n => !(n.kind === 'jump' && n.i0 >= a && n.i0 <= b)); }
  mdPads(W, M); mdNames(W, st);
  // the co-driver's card and call for each obstacle, among the corners
  for (const k of Object.keys(MD_SEC)) st.notes.push({ kind: 'md', sec: k, label: MD_SEC[k].name, s: MD.at[k] + (k === 'sweep' ? 10 : 0), i0: Math.round(MD.at[k] / DS), len: 14, mods: [] });
  st.notes.sort((a, b) => a.s - b.s);
  mdGround(st, M);
};
/* the floor lights: the ground under everything that comes down, swings across or opens is lit by when it will: amber while
   it is about to, red while it is there (one language for all of them). One instanced mesh, additive, a colour per light */
function mdPads(W, M) {
  const L = M.pads = [], add = (f, u, v, hx, hz, y, level) => { const [x, z] = f.p(u, v); L.push({ x, y, z, h: f.h, hx, hz, level }); }, half = MD.half - 0.2;
  // a pendulum over the road: red while its head is over it, amber as it swings in
  const pend = (o) => (t) => { const x = Math.abs(o.L * Math.sin(mdPend(o, t))), inw = mdPend(o, t) * mdPendV(o, t) < 0, r = half + o.r; return x < r ? 2 : inw && x < r + 5 ? 1 - (x - r) / 5 : 0; };
  for (const b of M.balls) add(b.f, 0, 0, half, b.r + 0.5, b.f.y + 0.1, pend(b));
  for (const h of M.hammers.slice(1)) { const [u] = h.f.loc(h.x, h.z); add(h.f, u, 0, half, h.len / 2 + 0.4, h.f.y + 0.1, pend(h)); }
  for (const o of M.flames) L.push({ x: o.x, y: o.y + 0.1, z: o.z, h: o.h, hx: 1.9, hz: 1.9, level: (t) => mdFlameOn(o, t) ? 2 : mdFlameWarn(o, t) });
  for (const o of M.press) add(o.f, 0, 0, half, MD.press.hz + 0.2, o.y + 0.1, (t) => { const p = ((t / MD.press.T + o.ph) % 1 + 1) % 1, w = MD.press.warn; return p > 0.6 && p < 0.84 ? 2 : p > 0.6 - w && p <= 0.6 ? (p - 0.6 + w) / w : 0; });
  for (const o of M.plates) add(o.f, o.u, 0, MD.plates.hw - 0.3, o.L / 2 - 0.4, o.f.y + MD.lift + 0.24, (t) => { const Pl = MD.plates, p = (((t - o.k * Pl.step) % Pl.T) + Pl.T) % Pl.T, a = Pl.T - Pl.open; return p > a - Pl.warn && p < a ? (p - a + Pl.warn) / Pl.warn : 0; });
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#6a6a6a'; g.fillRect(5, 5, 118, 118); g.strokeStyle = '#a8a8a8'; g.lineWidth = 13; for (let k = -128; k < 256; k += 32) { g.beginPath(); g.moveTo(k, 128); g.lineTo(k + 128, 0); g.stroke(); }
  g.lineWidth = 7; g.strokeStyle = '#fff'; g.strokeRect(8, 8, 112, 112); g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeRect(2, 2, 124, 124);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  // a light's colour over the steel, how bright it is as its alpha (added to the grey road, red read as pink)
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'float lk = max(vColor.r, max(vColor.g, vColor.b)); diffuseColor = vec4(vColor / max(lk, 0.001), diffuseColor.r * lk);'); };
  const im = M.padMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, L.length); im.frustumCulled = false; im.renderOrder = 2;
  L.forEach((q, k) => { im.setMatrixAt(k, mkMat(q.x, q.y, q.z, q.h, q.hx, 1, q.hz)); im.setColorAt(k, _mdF.setRGB(0, 0, 0)); }); W.group.add(im);
}
function mdPadsStep(M, t) {
  const im = M.padMesh; M.pads.forEach((q, k) => {
    const v = q.level(t); // 0: only the outline of where it will be; 0..1 amber, blinking faster as it comes; 2 red
    if (v >= 2) _mdF.setRGB(1, 0.09, 0.04); else if (v > 0) { const b = 0.45 + 0.55 * (Math.sin(v * v * 26) > -0.2 ? 1 : 0.25); _mdF.setRGB(b * (0.4 + 0.6 * v), 0.62 * b * (0.4 + 0.6 * v), 0.05); } else _mdF.setRGB(0.2, 0.17, 0.13);
    im.setColorAt(k, _mdF);
  }); im.instanceColor.needsUpdate = true;
}
// each obstacle's name painted across the road before it, in its colour, read from behind (no sign over the road: it hid the car)
function mdNames(W, st) {
  const ks = Object.keys(MD_SEC), n = ks.length, cv = document.createElement('canvas'), w = 1024, h = 200; cv.width = w; cv.height = 2048; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const P_ = [], U_ = [], len = 5;
  ks.forEach((k, j) => {
    const y = j * h, S = MD_SEC[k]; g.save(); g.beginPath(); g.rect(0, y, w, h); g.clip(); g.fillStyle = S.col;
    for (let q = -1; q < 9; q++) { g.beginPath(); g.moveTo(q * 128, y + 192); g.lineTo(q * 128 + 32, y + 168); g.lineTo(q * 128 + 96, y + 168); g.lineTo(q * 128 + 64, y + 192); g.fill(); }
    g.fillStyle = '#f6f1e6'; const tx = S.name.toUpperCase(); let px = 160; do { g.font = `700 ${px}px Jost, Futura, "Helvetica Neue", sans-serif`; px -= 4; } while (g.measureText(tx).width > 950); g.fillText(tx, w / 2, y + 88); g.restore();
    const f = mdFrameS(st, MD.at[k] - (k === 'balls' ? 6 : 12)), hw = MD.half - 0.4, q = (u, v) => { const [x, z] = f.p(u, v); return [x, f.y + 0.09, z]; }, v0 = 1 - (y + h) / 2048, v1 = 1 - y / 2048;
    for (const [u, v, a, b] of [[-len / 2, hw, 0, v0], [-len / 2, -hw, 1, v0], [len / 2, -hw, 1, v1], [-len / 2, hw, 0, v0], [len / 2, -hw, 1, v1], [len / 2, hw, 0, v1]]) { P_.push(...q(u, v)); U_.push(a, b); }
  });
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(U_, 2)); ge.computeVertexNormals();
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; const m = new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); m.receiveShadow = true; m.renderOrder = 1; W.group.add(m);
}
// is s (metres along the road) on one of the obstacles?
function mdInObstacle(s) { for (const [nm, L] of Object.entries(MD.len)) if (s > MD.at[nm] - 15 && s < MD.at[nm] + L + 10) return true; return false; }
// is (x, z) on floor fl (within m metres beyond its edge)?
function mdOnFloor(fl, x, z, m = 0) {
  if (fl.kind === 'disc') return (x - fl.x) ** 2 + (z - fl.z) ** 2 < (fl.r + m) ** 2;
  const [u, v] = fl.f.loc(x, z); return u > fl.u0 - m && u < fl.u1 + m && Math.abs(v) < fl.hw + m;
}
// the floors as ground: the stage's heightAt takes the highest of the road and any floor under (x, z) that is there now
// (the hatches open and close); st.sideRoadAt makes them road for the tyres, the progress and the corner-cut check
function mdGround(st, M) {
  if (st._mdBase) return; const base = st._mdBase = st.heightAt, side0 = st.sideRoadAt, tarmac = SURF_IDX.indexOf('tarmac');
  const at = (x, z) => { for (const fl of M.floors) if (mdOnFloor(fl, x, z)) { if (fl.kind !== 'plates') return fl; const [u, v] = fl.f.loc(x, z); if (!mdPlateOpenAt(M, u, v)) return fl; } return null; };
  st.heightAt = (x, z, hint) => { const h = base(x, z, hint), fl = at(x, z); return fl && fl.y > h ? fl.y : h; };
  st.sideRoadAt = (x, z, margin = 0.25) => {
    const q = side0 ? side0(x, z, margin) : null; if (q) return q;
    const fl = at(x, z); if (!fl) return null;
    const main = fl.kind === 'disc' ? Math.round((st.project(x, z) || { i: fl.i }).i) : Math.round(fl.f.i + fl.f.loc(x, z)[0] / DS);
    return { floor: true, lat: 0, y: fl.y, main, surf: tarmac, gap: false, o: { half: 1e9 } };
  };
  // back after a crash at sample idx: { i, lat }, a run-up before the one thing that got you (the jumps, the sweeper, the
  // hatches and the turntables from their start), never with the car's nose against it
  st.mdBack = (idx) => {
    const s = idx * DS, spot = (u, lat = 0) => ({ i: Math.round(u / DS), lat }), A = MD.at, on = (nm, a, b) => s >= A[nm] + a && s < A[nm] + b, next = (nm, us, m) => us.find(u => u > s - A[nm] - m);
    if (on('balls', -10, MD.len.balls)) { const u = next('balls', MD.balls.u, 6); if (u != null) return spot(A.balls + u - 26); }
    if (on('sweep', -14, 70)) return spot(A.sweep - 14);
    if (on('hammer', -20, MD.len.hammer)) return spot(A.hammer + (s < A.hammer + 84 ? -20 : s < A.hammer + 114 ? 92 : 115));
    if (on('flames', 0, MD.len.flames)) { const k = MD.flames.u.findIndex(u => u > s - A.flames - 2); if (k >= 0) { const v = MD.flames.v[k]; return spot(A.flames + MD.flames.u[k] - 15, v ? -Math.sign(v) * 2 : 2.4); } }
    if (on('doors', 0, MD.doors.walls[1] + 6)) return spot(A.doors + (s < A.doors + MD.doors.walls[0] - 3 ? MD.doors.walls[0] - 28 : MD.doors.walls[1] - 28), (MD.doors.w + MD.doors.post) / 2); // (in front of a door: a post stands on the centre line)
    if (on('press', -10, MD.len.press)) { const u = next('press', MD.press.u, 4); if (u != null) return spot(A.press + u - 22); }
    if (on('bumpers', -10, MD.bumpers.u1)) { const r = MD.bumpers.rows.find(([u]) => u > s - A.bumpers - 2); if (r) return spot(A.bumpers + r[0] - 13, r[1].includes(0) ? 5 : 0); }
    if (on('plates', -14, MD.plates.u1 + 4)) return spot(A.plates - 14);
    if (on('discs', -22, 115)) return spot(A.discs - 22);
    if (on('fan', -34, MD.fan.kick + MD.fan.gap + 6)) return spot(A.fan - 34);
    return { i: idx, lat: 0 };
  };
}
// a crash here is over MD.back.t s after the hit (g_game's crash step: no replay), and the car comes back rolling
const mdParty = () => !!(G.st && G.st.def && G.st.def.mpOnly);
// came down below the course: the lava, whatever ground lies under its edge there (true if so)
function mdOffLand() { const c = G.car; if (!mdParty() || !c.prog || c.y > c.prog.y - 0.4 || !G.st.water) return false; c.lastHit = null; crash(Math.max(14, c.speed() + 8), { sink: G.st.water.y }); showMsg(G.st.water.msg, 2.5); return true; }
const mdCrashOver = () => mdParty() && G.car.tumble && G.car.tumble.t > MD.back.t;
function mdRoll(c) { if (!mdParty()) return; c.vx = Math.sin(c.yaw) * MD.back.roll; c.vz = Math.cos(c.yaw) * MD.back.roll; const M = G.W && G.W.md; if (M) { M.spawn = [c.x, c.z]; M.hits.clear(); } }

/* ---------- the obstacles' motion (all on the race's clock) ---------- */
const mdPend = (o, t) => o.A * Math.sin(o.om * t + o.ph);
const mdPendV = (o, t) => o.A * o.om * Math.cos(o.om * t + o.ph);
function mdFlameOn(o, t) { const p = ((t / MD.flames.T + o.ph) % 1 + 1) % 1; return p > MD.flames.on[0] && p < MD.flames.on[1]; }
// how near a vent is to erupting, 0..1 (over the last MD.flames.warn of its round)
function mdFlameWarn(o, t) { const p = ((t / MD.flames.T + o.ph) % 1 + 1) % 1, w = MD.flames.warn; return p > MD.flames.on[0] - w && p <= MD.flames.on[0] ? (p - MD.flames.on[0] + w) / w : 0; }
// a press head's bottom over the road: up, a slam, a moment down, up again
function mdPressY(o, t) {
  const Pr = MD.press, p = ((t / Pr.T + o.ph) % 1 + 1) % 1;
  if (p < 0.6) return Pr.top;
  if (p < 0.66) { const u = (p - 0.6) / 0.06; return Pr.top * (1 - u * u); }
  if (p < 0.8) return 0;
  const u = (p - 0.8) / 0.2; return Pr.top * (0.5 - 0.5 * Math.cos(Math.PI * u));
}
// how far open hatch k is at t (0 shut, 1 open): a wave of openings runs down the hatches
function mdPlateOpen(k, t) {
  const Pl = MD.plates, p = (((t - k * Pl.step) % Pl.T) + Pl.T) % Pl.T, a = Pl.T - Pl.open;
  if (p < a) return 0; const q = p - a; return q < Pl.ramp ? q / Pl.ramp : q > Pl.open - Pl.ramp ? (Pl.open - q) / Pl.ramp : 1;
}
function mdPlateOpenAt(M, u, v) {
  const Pl = MD.plates; if (u < Pl.u0 || u > Pl.u1) return false;
  const k = Math.min(Pl.n - 1, Math.floor((u - Pl.u0) / ((Pl.u1 - Pl.u0) / Pl.n))), t = mdClock();
  return Math.abs(v) < mdPlateOpen(k, t) * Pl.hw;
}
// the clock everything runs on: the race's (worksTime) while driving or replaying, the page's in the menus
function mdClock() { return clockLive() || (G.state === 'replay' && G.rp) ? worksTime() : G.time; }

/* ---------- each frame: pose what moves ---------- */
function mdStep(dt) {
  const M = G.W && G.W.md; if (!M) return;
  const t = mdClock();
  for (const b of M.balls) b.g.rotation.set(0, b.f.h, mdPend(b, t), 'YXZ');
  { const A = M.arms; A.m.rotation.y = -A.om * t; }
  for (const h of M.hammers) h.g.rotation.set(0, h.f.h, mdPend(h, t), 'YXZ');
  for (const d of M.discs) d.m.rotation.y = -d.om * t;
  { const Fn = M.fan; Fn.m.rotation.z = Fn.om * t; }
  for (const p of M.plates) { const o = mdPlateOpen(p.k, t); for (const hv of p.halves) { const [x, z] = p.f.p(p.u, hv.sd * (MD.plates.hw / 2 + o * MD.plates.hw)); hv.m.position.set(x, p.f.y + MD.lift, z); } }
  // flames: a flicker while they burn, smoke and sparks while they warn
  for (const o of M.flames) {
    const on = mdFlameOn(o, t), warn = mdFlameWarn(o, t);
    if (on) { o.mesh.scale.set(1 + Math.sin(G.time * 37 + o.x) * 0.1, 0.92 + Math.sin(G.time * 23 + o.z) * 0.16, 1 + Math.cos(G.time * 31) * 0.1); o.mesh.material.opacity = 0.88 + Math.sin(G.time * 41) * 0.1; }
    if ((on || warn) && Math.random() < dt * (on ? 40 : 26 * warn) && Math.hypot(o.x - G.camT.x, o.z - G.camT.z) < 90) mdFire(o.x, o.y + (on ? 1 + Math.random() * 4 : 0.3), o.z, on ? 1 : 0.4);
  }
  // presses: see-through while one stands between the camera and the car (from just before the car is under it until it is
  // well past: the frame is 13 m high and the camera behind and above)
  { const q = G.carMesh.root.position; for (const o of M.press) { const [du, dv] = o.f.loc(q.x, q.z), k = du > -5 && du < 19 && Math.abs(dv) < 20 ? 0.16 : 1; o.k = damp(o.k, k, 9, dt); o.mat.opacity = o.k; o.mat.depthWrite = o.k > 0.95; } }
  mdPadsStep(M, t); mdSounds(M, t);
  // doors that burst fly off and fall into the lava; a steel one shakes when hit
  for (const d of M.doors) {
    if (d.burst && !d.gone) { d.t += dt; d.vel.y -= 14 * dt; d.m.position.x += d.vel.x * dt; d.m.position.y += d.vel.y * dt; d.m.position.z += d.vel.z * dt; d.m.rotation.x += d.vel.rx * dt; d.m.rotation.z += d.vel.rz * dt; if (d.t > 3) { d.gone = true; d.m.visible = false; } }
    else if (d.wob > 0) { d.wob = Math.max(0, d.wob - dt * 2.5); d.m.rotation.set(Math.sin(G.time * 40) * 0.05 * d.wob, d.f.h, 0); }
  }
  { const fl = M.bumpFlash, b = M.bumpHit; if (b && b.flash > 0) { b.flash = Math.max(0, b.flash - dt * 3); fl.position.set(b.x, b.y, b.z); fl.material.opacity = b.flash; fl.scale.setScalar(1 + (1 - b.flash) * 0.4); } else fl.material.opacity = 0; }
  // the lava flows and throws up embers round the camera
  MD_LAVA.uT.value = G.time;
  if (Math.random() < dt * 9) { const a = Math.random() * TAU, r = 12 + Math.random() * 40, x = G.camT.x + Math.cos(a) * r, z = G.camT.z + Math.sin(a) * r, Wt = G.st.water; if (underWater(Wt, G.st.terrainAt(x, z), 0.3, x, z)) mdFire(x, MD.lava + 0.2, z, 0.3); }
  // the doors' layout for this race (the race's id, so everyone's walls are the same), new on each start
  if (G.state === 'countdown') { if (!M.inCd) { M.inCd = true; M.runs = (M.runs || 0) + 1; mdDoorsReset(M); } } else M.inCd = false;
  if (M.seed < 0) mdDoorsReset(M);
  if (G.state === 'run') mdPeerDoors();
}
/* the course's sounds, each by its distance from the car: a whoosh as a ball or hammer crosses the road, a vent's roar, the
   hatches' clank as they part, a press's slam, and the lake's low rumble under it all */
const MD_SND = { ball: 48, flame: 42, plate: 40, press: 70, bed: 0.05 };
function mdSounds(M, t) {
  if (!clockLive()) return; const dist = (x, z) => Math.hypot(x - G.camT.x, z - G.camT.z), edge = (o, k, n) => { const was = o[k]; o[k] = n; return was != null && was !== n; };
  mdRumble(MD_SND.bed);
  for (const L of [M.balls, M.hammers]) for (const o of L) if (edge(o, 'sSide', mdPend(o, t) > 0)) { const d = dist(o.x, o.z); if (d < MD_SND.ball) AU.whoosh(2.4 * (1 - d / MD_SND.ball), 0.75); }
  for (const o of M.flames) { const on = mdFlameOn(o, t); if (edge(o, 'sOn', on) && on) { const d = dist(o.x, o.z); if (d < MD_SND.flame) mdRoar(1 - d / MD_SND.flame); } }
  for (const o of M.plates) { const on = mdPlateOpen(o.k, t) > 0; if (edge(o, 'sOn', on)) { const [x, z] = o.f.p(o.u), d = dist(x, z); if (d < MD_SND.plate) mdClank((on ? 1 : 0.7) * (1 - d / MD_SND.plate)); } }
  for (const o of M.press) if (edge(o, 'sOn', mdPressY(o, t) < 0.05) && o.sOn) { const d = dist(o.x, o.z); if (d < MD_SND.press) { AU.cannon(clamp(1 - d / MD_SND.press, 0.1, 0.7)); mdClank(0.8 * (1 - d / MD_SND.press)); if (d < 25) G.shake = Math.max(G.shake, 0.22); } }
}
// a vent's burst: filtered noise that opens and dies with the flame
function mdRoar(k) {
  if (!AU.ready || k < 0.03) return; const c = AU.ctx, t = c.currentTime, n = AU.noise(), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.08); lp.frequency.exponentialRampToValueAtTime(260, t + 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42 * k, t + 0.05); g.gain.setTargetAtTime(0.0001, t + 0.45, 0.09); n.connect(lp); lp.connect(g); g.connect(AU.sfx); n.start(t, Math.random()); n.stop(t + 1);
}
// heavy plate on plate: a few inharmonic partials over a knock
function mdClank(k) {
  if (!AU.ready || k < 0.03) return; const c = AU.ctx, t = c.currentTime;
  for (const [f, v, d] of [[176, 0.16, 0.3], [431, 0.08, 0.22], [713, 0.05, 0.16], [1190, 0.03, 0.1]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f * (0.96 + Math.random() * 0.08); AU.env1(g, t, 0.002, v * k, d); o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + d + 0.1); }
  AU.thump(2.5 * k);
}
// a bumper: a springy boing
function mdBoing(k) {
  if (!AU.ready) return; const c = AU.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(410, t + 0.07); o.frequency.exponentialRampToValueAtTime(230, t + 0.4);
  l.frequency.value = 27; lg.gain.value = 34; l.connect(lg); lg.connect(o.frequency); AU.env1(g, t, 0.003, 0.3 * k, 0.38); o.connect(g); g.connect(AU.sfx); o.start(t); l.start(t); o.stop(t + 0.5); l.stop(t + 0.5);
}
// the lake's rumble: held up frame by frame, it dies away by itself when nobody asks for it (the menu, a pause, another stage)
function mdRumble(v) {
  if (!AU.ready) return; const c = AU.ctx, t = c.currentTime;
  if (!AU.lava) { const n = AU.noise(true), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 130; g.gain.value = 0; n.connect(lp); lp.connect(g); g.connect(AU.sfx); n.start(t); AU.lava = g.gain; AU.lavaT = 0; }
  if (t - AU.lavaT < 0.1) return; AU.lavaT = t; AU.lava.cancelScheduledValues(t); AU.lava.setTargetAtTime(v * 6, t, 0.3); AU.lava.setTargetAtTime(0, t + 0.35, 0.25);
}
// fire and smoke rising from (x, y, z), k its size
const _mdF = new THREE.Color(), _mdS = new THREE.Color('#3a3230');
function mdFire(x, y, z, k) {
  _mdF.setHSL(0.04 + Math.random() * 0.08, 1, 0.5 + Math.random() * 0.2);
  emitDust(x + (Math.random() - 0.5) * k, y, z + (Math.random() - 0.5) * k, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 4 * k, (Math.random() - 0.5) * 1.5, 0.5 * k + 0.2, 1.6 * k + 0.4, 0.6 + Math.random() * 0.5, 0.9, _mdF, -2);
  if (Math.random() < 0.3) emitDust(x, y + 1, z, (Math.random() - 0.5), 1.5 + Math.random() * 2, (Math.random() - 0.5), 1 * k + 0.4, 4 * k + 1, 1.6, 0.35, _mdS, -0.6);
}
// which doors burst in each wall: from the race's id (online) or the stage's seed and the run (alone)
function mdDoorsReset(M) {
  const seed = (typeof MP !== 'undefined' && MP.race && MP.race.id) || (G.st.def.seed * 31 + (M.runs || 0)); M.seed = seed;
  let a = seed % 2147483647 || 7; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647;
  MD.doors.walls.forEach((u, w) => {
    const ds = M.doors.filter(d => d.w === w), pick = new Set(); while (pick.size < MD.doors.burst[w]) pick.add(Math.floor(rnd() * ds.length));
    ds.forEach((d, n) => { d.soft = pick.has(n); d.burst = d.gone = d.known = false; d.m.material = MAT.vc; d.t = 0; d.wob = 0; d.m.visible = true; d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(0, d.f.h, 0); });
  });
}

/* ---------- each physics step: the knocks, the turntables carrying the car, the doors ---------- */
// the car as three spheres along its length (as Car.collide's circles), 0.6 m up, 1 m round
const _mdPts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
function mdCarPts(c) { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); [1.35, 0, -1.35].forEach((o, k) => { const p = _mdPts[k]; p[0] = c.x + sn * o; p[1] = c.y + 0.6; p[2] = c.z + cs * o; }); return _mdPts; } // (no garbage a step)
/* a shove: n (unit, 3D) away from what hit it, the thing's own speed along n (vs), pen how far in. The car's speed along n
   becomes at least vs plus kick, it hops (up), spins a little, and is put outside. One knock per thing per 0.35 s.
   Closing faster than MD.hard (the car into it, or it into the car) it is a crash instead (Hanno: fast enough should
   just crash you). Returns true if it crashed */
function mdKnock(c, key, n, vs, pen, kick, up) {
  const M = G.W.md, t = G.time, last = M.hits.get(key);
  const L = Math.hypot(n[0], n[2]) || 1, nx = n[0] / L, nz = n[2] / L, vn = c.vx * nx + c.vz * nz, want = Math.max(0, vs) + kick;
  if (vs - vn > MD.hard) { mdSmash(c, n, Math.max(vs, 4), 'Wrecked'); return true; }
  c.x += n[0] * pen; c.z += n[2] * pen;
  if (vn < want) { c.vx += (want - vn) * nx; c.vz += (want - vn) * nz; }
  if (n[1] < -0.5) c.vy = Math.min(c.vy, vs * n[1]); // swatted down (the fan's blade going down)
  else if (up > 0) { c.vy = Math.max(c.vy, up); c.grounded = false; }
  if (last != null && t - last < 0.35) return;
  M.hits.set(key, t);
  c.w += (Math.random() - 0.5) * 3 + (nx * Math.cos(c.yaw) - nz * Math.sin(c.yaw)) * 2;
  const k = clamp((want - vn) / 18, 0.2, 1); if (key[0] === 'u') mdBoing(0.6 + 0.4 * k); else AU.bump && AU.bump(8 + 14 * k, 'metal'); G.shake = Math.max(G.shake, 0.3 * k + 0.1);
  return false;
}
// obliterated (the wrecking balls, the sweeper, the hammers, the fan; and any hit closing faster than MD.hard): the car is
// thrown along n at the thing's own speed and more, and crashes: dents, flying parts, the crash's replay, back at the
// obstacle's start (mdBack)
function mdSmash(c, n, vs, msg) {
  const L = Math.hypot(n[0], n[2]) || 1, k = Math.max(8, vs) + 6;
  c.vx = c.vx * 0.4 + n[0] / L * k; c.vz = c.vz * 0.4 + n[2] / L * k; c.vy = Math.max(c.vy, 5 + Math.max(0, n[1]) * k * 0.5);
  c.lastHit = null; crash(clamp(18 + vs * 1.2, 22, 40), { kind: 'metal' }); showMsg(msg, 2.5); G.shake = 1;
}
function mdCheck() {
  const W = G.W, M = W && W.md, c = G.car; if (!M || G.state !== 'run' || c.tumble) return;
  // the protection after a respawn (G.safeT) holds only near where the car came back: driving on with it, a car went
  // straight through the fan
  if (G.safeT > (M.safe0 || 0) + 0.01) M.spawn = [c.x, c.z]; M.safe0 = G.safeT;
  const t = worksTime(), prot = G.safeT > 0 && M.spawn && Math.hypot(c.x - M.spawn[0], c.z - M.spawn[1]) < MD.back.near;
  // the turntables drag a car on them round with them: its place turns with the disc, not its heading or its speed (an
  // arcade turntable: crossing one through its middle pushes you one way, then the other). Turning the car with it
  // (frame and all, as on a real one) made a straight run across at speed all but impossible
  for (const d of M.discs) if (c.grounded && (c.x - d.x) ** 2 + (c.z - d.z) ** 2 < d.r * d.r && c.y < d.y + 0.4) {
    // the disc turns by om t round +y; seen from above (x east, z south) its mesh's rotation.y is -om t, which turns x towards z
    const a = d.om * DT, cs = Math.cos(a), sn = Math.sin(a), dx = c.x - d.x, dz = c.z - d.z; c.x = d.x + dx * cs - dz * sn; c.z = d.z + dx * sn + dz * cs;
  }
  if (prot) return;
  const h = mdTouch(M, c, t);
  if (h) {
    if (h.b) { h.b.flash = 1; M.bumpHit = h.b; }
    if (h.smash) return mdSmash(c, h.n, h.vs, h.smash);
    if (mdKnock(c, h.key, h.n, h.vs, h.pen, h.kick, h.up)) return;
  }
  // the doors: one that bursts flies off as the car goes through; a steel one stops it
  mdDoorsHit(M, c, mdCarPts(c));
}
/* what the car at c (x, y, z, yaw) touches at clock t, or null: { key, n (away from it), vs (its own speed along n), pen, then
   smash (its message: the car is obliterated) or kick and up (a shove; b: the bumper) }. Nothing here moves anything, so the
   test driver looks ahead with it too (tools/meltdown_test.js) */
function mdTouch(M, c, t) {
  const pts = mdCarPts(c), near = (o, r) => (c.x - o.x) ** 2 + (c.z - o.z) ** 2 < r * r, v = c.speed ? c.speed() : 20;
  // a segment (a to b, radius r, velocity w; a ball: both ends the same) against the car's spheres
  const capsule = (ax, ay, az, ex, ey, ez, r, wx, wy, wz, key, smash) => { const L2 = ex * ex + ey * ey + ez * ez || 1;
    for (const p of pts) { const s = clamp(((p[0] - ax) * ex + (p[1] - ay) * ey + (p[2] - az) * ez) / L2, 0, 1), dx = p[0] - ax - ex * s, dy = p[1] - ay - ey * s, dz = p[2] - az - ez * s, d = Math.hypot(dx, dy, dz);
      if (d < r + 1) { const n = d > 1e-4 ? [dx / d, dy / d, dz / d] : [1, 0, 0]; return { key, n, vs: wx * n[0] + wy * n[1] + wz * n[2], pen: r + 1 - d, smash }; } }
    return null; };
  // the wrecking balls and the hammers: L sin(th) across, the pivot less L cos(th) up; a hammer's head lies along the road
  for (const [o, nm] of [[M.balls, 'Wrecking ball'], [M.hammers, 'Hammered']]) for (let k = 0; k < o.length; k++) { const b = o[k]; if (!near(b, 18)) continue;
    const th = mdPend(b, t), w = mdPendV(b, t), sx = Math.sin(th), cy = Math.cos(th), f = b.f, y = b.y - b.L * cy, hl = (b.len || 0) / 2; if (y - b.r > c.y + 1.6) continue;
    const vl = b.L * w * cy, q = capsule(b.x + f.lx * b.L * sx - f.fx * hl, y, b.z + f.lz * b.L * sx - f.fz * hl, f.fx * hl * 2, 0, f.fz * hl * 2, b.r, f.lx * vl, b.L * w * sx, f.lz * vl, nm + k, nm); if (q) return q; }
  // the sweeper's arms (round the hub, low over the platform), and its hub
  { const A = M.arms; if (c.y < A.y + A.top && near(A, A.arm + 3)) {
    for (let j = 0; j < A.n; j++) { const ph = A.om * t + j * TAU / A.n, dx = Math.cos(ph), dz = Math.sin(ph), px = -dz, pz = dx; // arm along (dx, dz), turning towards (px, pz)
      for (const p of pts) { const rx = p[0] - A.x, rz = p[2] - A.z, a = rx * dx + rz * dz, b = rx * px + rz * pz; if (a > A.hub && a < A.arm && Math.abs(b) < A.w + 1) { const sg = Math.sign(b) || 1; return { key: 'arm', n: [px * sg, 0, pz * sg], vs: A.om * a, smash: 'Swept away' }; } } }
    for (const p of pts) { const ex = p[0] - A.x, ez = p[2] - A.z, e = Math.hypot(ex, ez) || 1; if (e < A.hub + 1) return { key: 'hub', n: [ex / e, 0, ez / e], vs: 0, pen: A.hub + 1 - e, kick: Math.max(3, v * 0.35), up: 0.8 }; } } }
  // the turntables' posts, turning with the second one
  for (const d of M.discs) if (d.posts && near(d, d.r + 3)) for (let j = 0; j < d.posts; j++) { const ph = d.om * t + j * TAU / d.posts, x = d.x + Math.cos(ph) * d.pr, z = d.z + Math.sin(ph) * d.pr;
    for (const p of pts) { const dx = p[0] - x, dz = p[2] - z, dd = Math.hypot(dx, dz) || 1; if (dd < d.prad + 1 && p[1] < d.y + 2.5) return { key: 'p' + j, n: [dx / dd, 0, dz / dd], vs: d.om * d.pr * (-Math.sin(ph) * dx / dd + Math.cos(ph) * dz / dd), pen: d.prad + 1 - dd, kick: 4, up: 1.2 }; } }
  // the bumpers: thrown off hard, as from a pinball bumper
  for (let k = 0; k < M.bumpers.length; k++) { const b = M.bumpers[k]; if (!near(b, 4)) continue;
    for (const p of pts) { const dx = p[0] - b.x, dz = p[2] - b.z, dd = Math.hypot(dx, dz) || 1; if (dd < b.r + 1 && p[1] < b.y + 1.6) return { key: 'u' + k, n: [dx / dd, 0, dz / dd], vs: 0, pen: b.r + 1 - dd, kick: MD.bumpers.kick, up: 1.6, b }; } }
  // the fan: three blades turning across the last jump, and its hub
  { const Fn = M.fan, f = Fn.f; if (near(Fn, 14)) for (const p of pts) { const qx = p[0] - Fn.x, qz = p[2] - Fn.z, qy = p[1] - Fn.y; if (Math.abs(qx * f.fx + qz * f.fz) > Fn.th + 1) continue;
    const lat = qx * f.lx + qz * f.lz; if (lat * lat + qy * qy < 7.3) return { key: 'fan', n: [f.lx * (Math.sign(lat) || 1), 0, f.lz * (Math.sign(lat) || 1)], vs: 4, smash: 'Shredded' };
    for (let j = 0; j < Fn.n; j++) { const al = Fn.om * t + j * TAU / Fn.n, dl = Math.cos(al), du = Math.sin(al), a = lat * dl + qy * du, b = -lat * du + qy * dl; // the blade along l cos + up sin (the mesh turns +x, which is l, towards +y)
      if (a > Fn.root && a < Fn.len && Math.abs(b) < Fn.w + 1) { const sg = Math.sign(b) || 1, nl = -du * sg; return { key: 'fan', n: [f.lx * nl, dl * sg, f.lz * nl], vs: Fn.om * a, smash: 'Shredded' }; } } } }
  return null;
}
// the doors against my car (which bounces off a steel one) and everyone else's (whose doors burst on my screen too)
function mdDoorsHit(M, c, pts) {
  const D = MD.doors;
  for (const q of M.posts) { const [u, v] = q.f.loc(c.x, c.z); if (Math.abs(u - q.u) > 3.5 || Math.abs(v - q.v) > 2.5) continue;
    for (const p of pts) { const [pu, pv] = q.f.loc(p[0], p[2]), du = pu - q.u, dv = pv - q.v, ou = 0.5 + 1 - Math.abs(du), ov = D.post / 2 + 1 - Math.abs(dv); if (ou <= 0 || ov <= 0) continue;
      const n = ou < ov ? [q.f.fx * (Math.sign(du) || -1), 0, q.f.fz * (Math.sign(du) || -1)] : [q.f.lx * (Math.sign(dv) || 1), 0, q.f.lz * (Math.sign(dv) || 1)];
      if (mdKnock(c, 'q' + q.k, n, 0, Math.min(ou, ov), Math.max(2.5, c.speed() * 0.3), 0)) return; break; } }
  for (const d of M.doors) {
    if (d.burst) continue;
    const [u, v] = d.f.loc(c.x, c.z); if (Math.abs(u - d.u) > 3.5 || Math.abs(v - d.v) > D.w / 2 + 2) continue;
    for (const p of pts) {
      const [pu, pv] = d.f.loc(p[0], p[2]), du = pu - d.u, dv = pv - d.v;
      if (Math.abs(dv) > D.w / 2 + 0.6 || Math.abs(du) > 0.2 + 1) continue;
      if (d.soft) { mdBurst(d, c.vx, c.vz); c.vx *= 0.9; c.vz *= 0.9; break; }
      const sg = Math.sign(du) || -1; d.wob = 1; if (!d.known) { d.known = true; d.m.material = M.steelMat || (M.steelMat = Object.assign(MAT.vc.clone(), { color: new THREE.Color(1.5, 0.42, 0.36) })); } /* red from now on: you know it is steel */ if (mdKnock(c, 'd' + d.w + d.k, [d.f.fx * sg, 0, d.f.fz * sg], 0, 1.2 - Math.abs(du), Math.max(2, -(c.vx * d.f.fx + c.vz * d.f.fz) * sg * 0.3), 0)) return; break;
    }
  }
}
function mdBurst(d, vx, vz) {
  d.burst = true; d.t = 0; d.vel = { x: vx * 0.9 + (Math.random() - 0.5) * 4, y: 4 + Math.random() * 3, z: vz * 0.9 + (Math.random() - 0.5) * 4, rx: (Math.random() - 0.5) * 8, rz: (Math.random() - 0.5) * 8 };
  const dist = Math.hypot(d.x - G.camT.x, d.z - G.camT.z); if (dist < 80) { AU.knock && AU.knock('fence'); AU.thump && AU.thump(clamp(1.2 - dist / 60, 0.2, 1)); }
}
// everyone else's cars burst doors on my screen as they drive through them (where their games draw them)
function mdPeerDoors() {
  const M = G.W && G.W.md; if (!M || typeof MP === 'undefined' || !MP.remote || !MP.race) return;
  for (const R of MP.remote.values()) { const o = R.cm && R.cm.root; if (!o || !o.visible) continue;
    for (const d of M.doors) { if (d.burst || !d.soft) continue; const [u, v] = d.f.loc(o.position.x, o.position.z); if (Math.abs(u - d.u) < 2.2 && Math.abs(v - d.v) < MD.doors.w / 2 + 0.5) mdBurst(d, Math.sin(o.rotation.y) * 20, Math.cos(o.rotation.y) * 20); } }
}

/* ---------- into the lava: fire, not a splash (wrapped once, at the first build: AU comes later in the page) ---------- */
function mdHooks() { if (mdHooks.done) return; mdHooks.done = true;
  const sp = splash; splash = function (x, y, z, vx, vz, n, power) { if (!(G.st && G.st.water && G.st.water.lava)) return sp.apply(this, arguments); for (let k = 0; k < n; k++) mdFire(x + (Math.random() - 0.5) * 2, y + 0.2, z + (Math.random() - 0.5) * 2, 0.8 * power); };
  const as = AU.splash; AU.splash = function (k) { if (!(G.st && G.st.water && G.st.water.lava)) return as.apply(this, arguments); this.whoosh && this.whoosh(k * 1.2, 0.9); this.thump && this.thump(k); };
}

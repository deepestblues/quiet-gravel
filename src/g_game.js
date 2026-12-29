/* ============================================================
   Game: flow, input, HUD, pace notes, replay, photo mode, loop
   ============================================================ */
const $ = (id) => document.getElementById(id);
const G = {
  state: 'boot', opts: { biome: 'sierra', tod: 1, weather: 'clear', seed: 0, race: 'solo' },
  st: null, W: null, car: new Car(), carMesh: null, input: {}, time: 0, last: 0, acc: 0,
  runTime: 0, pen: { knocks: 0, knockS: 0, rec: 0, recS: 0 }, progIdx: 0, noteIdx: 0, cards: [],
  camYaw: 0, camT: new THREE.Vector3(), shake: 0, rec: null, rp: null, photo: null, cd: 0, msgT: 0,
  stuckT: 0, prev: { x: 0, y: 0, z: 0, yaw: 0 }, stepN: 0, fps: 60, frames: 0, fpsT: 0, todCur: 1,
};
window.__QG = G; // exposed for testing
// menu selections (persisted): stage, a car per mode, setting overrides
G.sel = { stageId: STAGES[0].id, cars: { rally: CARS_BY_MODE.rally[0] }, skins: {}, set: { tod: 'sig', weather: 'sig' }, race: 'solo', ghost: true, tab: 'rally', randBiome: 'sierra' };
const saveSel = () => store.set('qg:sel', G.sel);

const REC_F = 12, REC_N = 60 * 7;
function newRec() { return { buf: new Float32Array(REC_N * REC_F), head: 0, count: 0 }; }
function randomSeed() { return 10000 + Math.floor(Math.random() * 89999); }

/* ---------- preferences & best times (per viewer, optional) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, // false: not saved (storage full)
};
// saves of stages that never come back filled localStorage until every save failed: at boot the daily stages' older than
// two days go (as ACCT.stageOk counts them), and of the random stages ("<biome>:<seed>") only the RANDOM_KEEP with the
// newest ghosts stay (a ghost's `at`; none: oldest). Campaign, catalogue stages, paints, settings and accounts aren't touched
const RANDOM_KEEP = 30;
try {
  const old = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), rnd = {};
  for (const k of Object.keys(localStorage)) {
    const m = /^qg:(?:lab:)?(best|last|ghost):(daily-(\d{8})|[a-z0-9_]+:\d+)(?::(?:splits|medal|off))?$/.exec(k); if (!m) continue;
    if (m[3]) { if (m[3] < old) localStorage.removeItem(k); continue; }
    const r = rnd[m[2]] || (rnd[m[2]] = { keys: [], at: 0 }); r.keys.push(k);
    if (m[1] === 'ghost' && !/:(splits|medal|off)$/.test(k)) { const g = store.get(k, null); r.at = Math.max(r.at, (g && +g.at) || 0); }
  }
  Object.values(rnd).sort((a, b) => b.at - a.at).slice(RANDOM_KEEP).forEach(r => r.keys.forEach(k => localStorage.removeItem(k)));
} catch (e) { }
// the campaign started everyone from scratch: every saved best time, last time, split and ghost goes, once
if (store.get('qg:campaign', 0) < 1) {
  try { for (const k of Object.keys(localStorage)) if (/^qg:(best|last|ghost):/.test(k)) localStorage.removeItem(k); } catch (e) { }
  store.set('qg:campaign', 1);
}
// when a stage's layout changes, its old times no longer count: bump its version here and its records are cleared once
const LOOP_SKIP = (lp) => lp.r > 18 ? 15 : 10; // seconds for not driving round a loop: a large one, a small one (the Cuneo takes about 10 and 6 round Harbour Gymkhana's)
/* a loop counts as driven once the car has touched an invisible, very wide gate at the far side of its bend (lp.gate, G.loopSeen) */
function loopsCheck() {
  const st = G.st, c = G.car;
  st.loops.forEach((lp, n) => {
    if (G.loopSeen[n] < 0) return; // already counted
    if (!G.loopSeen[n] && carTouches(c, ...lp.gate, 2)) G.loopSeen[n] = 1;
    if (G.progIdx < lp.b + 4) return;
    if (!G.loopSeen[n]) { const t = LOOP_SKIP(lp); G.pen.cuts++; G.pen.cutS += t; penPop('Missed the loop', t); AU.beep(330, 0.25, 0.1); }
    G.loopSeen[n] = -1;
  });
}
const RECORD_VERSIONS = { 'blind-crests': 4, 'pedal-to-the-metal': 2, 'harbour-gymkhana': 3, 'carrier-run': 8, 'dakar-dunes': 4, 'alpine-lift': 5, 'sakura-pass': 3, 'everglades': 4, 'mud-valley': 2, 'snowbound': 2, 'autumn-ford': 2, 'coastal-tarmac': 2, 'col-du-ciel': 2, 'raemistrasse': 2 }; // the six at 2 (2026-12-07): scenery now stands on their leaders' lines (the hairpin copses of 2026-12-04, older shifts on Col du Ciel and Rämistrasse), so their old runs and ghosts drove through it; blind crests: its corner brows moved onto the straights before the corners (4: two of them closer to the corner); harbour: the container jump changed its layout; carrier run: its shortcuts and the crane's moving containers went (3: cut to 3.5 km, the scrapyard and the long hill loop gone; 4: a shorter hangar with a tighter S, a gap behind the hill kicker; 5: the hangar's switchback and apron; 6: its jets 21 m apart, one floor to drive on; 7: a crest on the gravel climb in place of the hidden kicker; 8: a straight run through the hangar, its jets parked along the walls); dakar: S-bends added to the piste (3: cut to 2.5 km, the plain gone; 4: the two crests in lefts moved past their corners, 2026-12-09); alpine lift: a bigger ski-flying hill (3: cut to 2.5 km; 4: a proper S-bend, a new slalom corner and airfield; 5: the valley town back, the first slalom again); sakura pass: a longer straight after the torii jump (3: 36 m more of it, the double left round the lake and the rest of the stage moved north, a run-off outside that corner); everglades: the esses after the jump (3: the jump's lip on a whole sample; 4: redrawn as a levee road of straights and bends, slower on its gravel, a braking zone into a plain left after the jump, new airboats)
for (const [id, v] of Object.entries(RECORD_VERSIONS)) {
  const was = store.get('qg:ver:' + id, 1); if (was >= v) continue;
  // you had a time on the layout that went: the best-time card and the leaderboard say the map changed (mapChanged)
  if (['qg:best:', 'qg:last:'].some(k => localStorage.getItem(k + id) != null) || store.get('qg:camp:' + id + (was > 1 ? '@' + was : ''), null) != null) store.set('qg:mapchg:' + id, v);
  try { for (const k of ['qg:best:', 'qg:last:', 'qg:ghost:']) { localStorage.removeItem(k + id); localStorage.removeItem(k + id + ':splits'); localStorage.removeItem(k + id + ':medal'); } } catch (e) { }
  store.set('qg:ver:' + id, v);
}
// a stage whose layout changed since you set a time on it, and you have none on the new one yet: "Map changed · times
// reset" on the best-time card (updateTitleBest) and the leaderboard (g8_board)
function mapChanged(id) { return !!id && !!RECORD_VERSIONS[id] && store.get('qg:mapchg:' + id, 0) === RECORD_VERSIONS[id] && store.get('qg:best:' + id, null) == null; }
// campaign times got a key per layout (CAMP.key) on 2026-12-04; before, one key kept a time from an older layout, and its
// medal (Alpine Lift's 1.65 km version gave gold on the 2.4 km one). Once per stage: a time that can be from this layout
// (no faster than your best here, which the layout change cleared) moves to this layout's key; else your medal-counting
// best here does. The old key stays: it keeps the stage beaten
for (const [id, v] of Object.entries(RECORD_VERSIONS)) {
  if (store.get('qg:campv:' + id, 0) >= v) continue;
  const nk = 'qg:camp:' + id + '@' + v, lt = store.get('qg:camp:' + id, null), pb = store.get('qg:best:' + id, null), mb = medalBest('qg:best:' + id);
  if (store.get(nk, null) == null && lt != null) { if (pb != null && lt >= pb - 0.005) store.set(nk, lt); else if (mb != null && pb != null) store.set(nk, mb); }
  store.set('qg:campv:' + id, v);
}
// Alpine Lift was version 6 for an hour on 2026-12-04 (the new ski jump), then 5 again: the jump barely changes the
// times, so the old bests, ghosts and board stay. A campaign time set in that hour joins this layout's, if it is faster
{ const t6 = store.get('qg:camp:alpine-lift@6', null), t5 = store.get('qg:camp:alpine-lift@5', null); if (t6 != null && (t5 == null || t6 < t5)) store.set('qg:camp:alpine-lift@5', t6); }
// the highway's distances from before its shoulders went (you could pass all the traffic along the barrier): wiped once
if (store.get('qg:ver:highway', 1) < 2) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('qg:traffic:best:') || k === 'qg:traffic:last') localStorage.removeItem(k); } catch (e) { }
  store.set('qg:ver:highway', 2);
}
// and those from before the five traffic levels, each with its own leaderboard (2026-12-05): a best was kept per
// direction and time whatever the traffic, so it can't be told which level it belongs to: wiped once
if (store.get('qg:ver:highway', 1) < 3) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('qg:traffic:best:')) localStorage.removeItem(k); } catch (e) { }
  store.set('qg:ver:highway', 3);
}
const labPre = () => (typeof LAB !== 'undefined' && LAB.active() ? 'lab:' : ''); // the lab keeps its own records (gl_lab)
const bestKey = () => `qg:${labPre()}best:${G.stageKey}`;
const lastKey = () => `qg:${labPre()}last:${G.stageKey}`;

/* ---------- downloads capability (PNG export) ---------- */
let DL = null;
try { if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { DL = d; }).catch(() => { }); } catch (e) { }

/* ---------- stage lifecycle ---------- */
function stageDef() { return G.sel.stageId === 'random' ? null : STAGE_BY_ID[G.sel.stageId]; }
const todOf = (set, def) => set.tod === 'sig' ? (def ? def.tod : 1) : set.tod;
// build the selected stage (a catalogue stage, or a random one from seed)
// what a stage is (its road, the options it runs with), before its world is built
function planStage(seed) {
  const def = stageDef();
  if (def && def.traffic) TRAFFIC.sync(def); // the highway's length follows the time limit (g9t_traffic)
  if (def) { G.opts.biome = def.biome; seed = def.seed; } else G.opts.biome = G.sel.randBiome;
  G.opts.mode = def ? def.mode : 'rally';
  const host = typeof MP !== 'undefined' ? MP.hostEnv() : null, S = host || G.sel.set; // an online race has its host's weather and hour (g7_multi)
  G.envHost = !!host;
  G.opts.tod = todOf(S, def);
  G.opts.weather = weatherOf(S.weather, def);
  G.opts.race = def && (def.traffic || def.tutorial) ? 'solo' : G.sel.race; // no rivals on the highway: the traffic is the opposition
  G.opts.seed = seed;
  let stg = null;
  for (let k = 0; k < 5 && !stg; k++) { try { stg = generateStage(seed, G.opts.biome, def ? def.gen : {}); } catch (e) { console.error(e); stg = null; } if (!stg) seed = seed % 99999 + 1; }
  if (!stg) { console.warn('stage generation failed', G.sel.stageId); showMsg('Could not build that stage · try another seed', 2.5); return; }
  if (!def) { G.opts.seed = stg.seed; seed = stg.seed; }
  stg.def = def;
  G.stageKey = def ? def.id : `${G.opts.biome}:${seed}`;
  $('seedIn').value = String(seed);
  return stg;
}
// a stage picked on the title: its details at once, no loading screen. On the campaign's map, which hides the stage, its world is
// built only when it is driven (startStage, behind the loading screen); where the stage shows behind the list (Multiplayer, the
// lab) it fades out, is built once the picking has stopped for a moment, and fades in. Until then G.pend is its road and G.st, G.W
// are still the last one built; anything that builds (newStage) clears it
function pickStage(id, seed) {
  G.sel.stageId = id; saveSel();
  const p = planStage(seed); if (p) G.pend = p.def && G.st.def === p.def ? null : p;
  renderTitle(); if (WMAP.on) { WMAP.focus(id); return; }
  const c = $('gl'), back = () => { c.style.opacity = ''; }; clearTimeout(pickStage.t); if (!G.pend) return back();
  c.style.transition = 'opacity .22s'; c.style.opacity = 0;
  pickStage.t = setTimeout(() => { if (G.pend && G.state === 'title' && !WIPE.busy && !WMAP.on) { newStage(G.opts.seed); c.style.opacity = 0; renderTitle(); } WIPE.soon().then(() => { if (!G.pend || WMAP.on || G.state !== 'title') back(); }); }, 280);
}
const shownSt = () => G.pend || G.st; // the stage the title shows
// Enter (or a pad's start) on the title: the visible start button's action; in a room that is the race for everyone (MP.soloOff)
function titleStart() { if (typeof MP !== 'undefined' && MP.soloOff && MP.soloOff() && $('mpStart')) { if (!$('mpStart').disabled) $('mpStart').click(); } else startStage(); }
function startStage() {
  if (WIPE.busy) return;
  { const d = G.pend ? G.pend.def : stageDef(); if (d && d.mpOnly && !(typeof MP !== 'undefined' && MP.race)) { popup('Meltdown is for online races: join a room or the public room'); return; } } // online races only (g7_multi starts it)
  if (G.pend) withLoader(() => newStage(G.opts.seed), G.pend.def ? G.pend.def.name : 'Random stage', startCountdown); else startCountdown();
}
function newStage(seed) {
  $('gl').style.opacity = ''; // a pick's fade (pickStage)
  const t0 = performance.now(), stg = planStage(seed); if (!stg) return;
  const def = stg.def; seed = def ? def.seed : stg.seed; G.pend = null;
  if (G.W) { GFX.scene.remove(G.W.group); G.W.dispose(); }
  G.st = stg;
  G.W = buildWorld(G.st, G.opts.weather);
  GFX.scene.add(G.W.group);
  G.genMs = performance.now() - t0;
  setCar(G.sel.cars[G.opts.mode], true);
  applyEnv();
  buildCheckpoints();
  rivalsBuild();
  ghostLoad();
  rockfallClear();
  resetRun();
  precompile();
  updateTitleBest();
  $('hudStage').textContent = def ? def.name : `${G.st.biome.name} · ${seed}`;
  if (TRAFFIC.active()) { TRAFFIC.builtFor = TRAFFIC.cfg().time; TRAFFIC.prepare((Math.random() * 1e9) >>> 0); } // the title's traffic (g9t_traffic)
  LAB.run('stage'); // an experiment's own part of building a stage (gl_lab)
}
// a stage takes a moment to build (the highway about half a second): withLoader sweeps a sheet over the screen with the
// name of what is loading and a car driving (WIPE, #wipe in shell.html; its motion is transforms the compositor runs, so it keeps moving while the
// page is busy), runs fn behind it, then after, and sweeps it off. Calls queue up in order under the one sheet; keys do nothing under it
const WIPE = {
  n: 0, up: false, busy: false, q: Promise.resolve(), an: [],
  soon() { return new Promise(res => { const go = () => res(); requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 160); }); },
  wait: (ms) => new Promise(r => setTimeout(r, ms)),
  still: () => matchMedia('(prefers-reduced-motion:reduce)').matches,
  async cover(name) {
    const W = $('wipe'); if (name) W.querySelector('h3').textContent = name;
    if (this.up) return; this.up = true; this.k = (this.k || 0) + 1; W.classList.add('on'); AU.whoosh && AU.whoosh(0.6, 0.5); this.t = performance.now();
    const [a, b] = W.querySelectorAll('i'), w = W.querySelector('.wipet'), X = (v) => `translateX(${v}%) skewX(-8deg)`, d = this.still() ? 1 : 340;
    for (const q of this.an) q.cancel();
    const go = (e, delay) => e.animate([{ transform: X(-130) }, { transform: X(0) }], { duration: d, delay: d > 1 ? delay : 0, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both' });
    this.an = [go(a, 0), go(b, 70), w.animate([{ opacity: 0, transform: 'translateY(-50%) translateX(-40px)' }, { opacity: 1, transform: 'translateY(-50%)' }], { duration: 220, delay: d > 1 ? 230 : 0, easing: 'ease-out', fill: 'both' })];
    await this.wait(d > 1 ? 480 : 40);
  },
  async off() {
    const W = $('wipe'), k = this.k, [a, b] = W.querySelectorAll('i'), w = W.querySelector('.wipet'), X = (v) => `translateX(${v}%) skewX(-8deg)`, d = this.still() ? 1 : 360;
    this.up = this.busy = false; W.style.pointerEvents = 'none'; AU.whoosh && AU.whoosh(0.45, 0.5);
    const go = (e, delay) => e.animate([{ transform: X(0) }, { transform: X(130) }], { duration: d, delay: d > 1 ? delay : 0, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both' });
    this.an.push(w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: d > 1 ? 140 : 1, fill: 'both' }), go(b, 40), go(a, 110));
    await this.wait(d > 1 ? 520 : 20); if (this.k !== k || this.up) return;
    W.classList.remove('on'); W.style.pointerEvents = ''; for (const q of this.an) q.cancel(); this.an = [];
  },
};
function withLoader(fn, name, after) {
  WIPE.n++; WIPE.busy = true;
  const nm = name || (WIPE.n > 1 ? '' : (STAGE_BY_ID[G.sel.stageId] || {}).name || 'Loading'), run = (f) => { try { f && f(); } catch (e) { console.error(e); } };
  return withLoader.q = WIPE.q = WIPE.q.then(async () => {
    await WIPE.cover(nm); run(fn); await WIPE.soon(); if (!WIPE.still()) await WIPE.wait(Math.max(0, 760 - (performance.now() - WIPE.t))); // long enough to read
    run(after); if (--WIPE.n === 0) WIPE.off();
  });
}
window.addEventListener('keydown', (e) => { if (WIPE.busy && !e.metaKey && !e.ctrlKey) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
// swap the player's car (mesh, physics and handling); quiet = called from newStage
function setCar(key, quiet) {
  if (!CARS[key] || !CAMP.carUnlocked(key)) key = CARS_BY_MODE[G.opts.mode][0];
  G.carKey = key; applyCarPhysics(key);
  if (G.carMesh) { DAMAGE.restore(G.carMesh); GFX.scene.remove(G.carMesh.root); G.carMesh.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); }
  const plate = G.st && G.st.def && G.st.def.plate; // the map's own number plate (PLATE in d3b_bodies)
  G.carMesh = buildCarFor(key, plate ? Object.assign({}, CAMP.colorsOf(key), { plate }) : CAMP.colorsOf(key));
  addCarLights(G.carMesh);
  GFX.scene.add(G.carMesh.root);
  if (!quiet) { applyEnv(); rivalsBuild(); resetRun(); }
}
// compile every material's shader now, while the stage loads, not the first time it comes into view mid-race (the
// rock gallery, a ford, the puddles, a crossing's barrier: each cost a visible stutter). three.js compiles what is in
// the scene, hidden objects included, for the lights as they are now, so it follows any change of light (applyEnv)
function precompile() { if (GFX.r && GFX.r.compile && G.W) GFX.r.compile(GFX.scene, GFX.cam); }
function applyEnv(tod = G.opts.tod) {
  G.todCur = tod;
  const B = G.st.biome, wet = G.opts.weather !== 'clear';
  applyLighting(B, tod, G.opts.weather, G.st.def && G.st.def.light); // the shared light, as this map's profile has it (e_render)
  setWeatherFx(G.opts.weather, tod);
  MAT.road.color.setScalar(G.opts.weather === 'rain' ? 0.9 : 1);
  MAT.road.emissive.copy(col(B.surf.gravel)).multiplyScalar(0.035 * GFX.nightF);
  MAT.road.roughness = G.opts.weather === 'rain' ? 0.42 : 0.95; MAT.road.metalness = G.opts.weather === 'rain' ? 0.12 : 0;
  MAT.skid.color.set(B.key === 'taiga' ? '#5d6a73' : '#000000'); MAT.skid.opacity = B.key === 'taiga' ? 0.3 : 0.2;
  { const k = (G.W && G.W.skid) || { factor: 2, units: 4 }; MAT.skid.polygonOffsetFactor = -k.factor; MAT.skid.polygonOffsetUnits = -k.units; if (k.opacity) MAT.skid.opacity = k.opacity; GFX.skidP.lift = k.lift || 0.04; } // a map whose road is laid in layers of its own needs its marks over them (the Zürich city map, ZH2.SKID)
  AU.setEnv({ biome: B.key, tod, weather: G.opts.weather });
  // puddles and rivers mirror the sky; the glint is strongest with a low sun
  if (G.W && G.W.puddleMat) { G.W.puddleMat.color.copy(GFX.scene.fog.color).multiplyScalar(0.66); G.W.puddleMat.emissive.copy(GFX.scene.fog.color).multiplyScalar(0.16 * (1 - 0.6 * GFX.nightF)); }
  if (G.W && G.W.waterMat) G.W.waterMat.emissive.copy(GFX.scene.fog.color).multiplyScalar(0.18 * (1 - 0.6 * GFX.nightF));
  if (G.W && G.W.fordMat) G.W.fordMat.emissive.copy(GFX.scene.fog.color).multiplyScalar(0.14 * (1 - 0.6 * GFX.nightF)); // a ford's water: some of the sky
  if (G.W && G.W.seaMat) G.W.seaMat.emissive.copy(GFX.scene.fog.color).multiplyScalar(0.14 * (1 - 0.6 * GFX.nightF));
  // headlight spotlights only exist after dark: in daylight they cost every pixel a light evaluation for nothing
  if (G.carMesh) { const nf = GFX.nightF; G.carMesh.lights.forEach(l => { l.intensity = nf * 3.4; l.visible = nf > 0.02; }); }
  if (WMAP.on) WMAP.look(); // on the campaign's map its own light and no weather: a car picked in the garage (setCar) came through here and put the stage's snow and light over the map
  precompile(); // the lights changed: their shaders now, not mid-race
}
function addCarLights(cm) {
  cm.lights = [];
  const S = cm.shape || { L: 4.1, bodyY: 0.62 }, hz = S.L / 2, ly = S.bodyY + 0.05;
  for (const x of [-0.62, 0.62]) {
    const s = new THREE.SpotLight(0xfff0d2, 0, 62, 0.42, 0.7, 0.9);
    s.position.set(x, ly + 0.2, hz - 0.05); s.target.position.set(x * 3.5, -2.6, 22);
    cm.root.add(s); cm.root.add(s.target); cm.lights.push(s);
  }
  const spr = (c, x, y, z, sz) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: GFX.glowTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); m.position.set(x, y, z); m.scale.set(sz, sz, sz); cm.root.add(m); return m; };
  cm.headGlow = [spr(0xffe9c0, -0.62, ly, hz + 0.1, 0.8), spr(0xffe9c0, 0.62, ly, hz + 0.1, 0.8), spr(0xffe9c0, 0, ly + 0.25, hz, 0.6)];
  cm.tailGlow = [spr(0xff4a30, -0.66, S.bodyY + 0.15, -hz - 0.1, 1.0), spr(0xff4a30, 0.66, S.bodyY + 0.15, -hz - 0.1, 1.0)];
}
// where placeCarAt puts the car for a given road sample, lat metres off the centre line (the crane needs it before the car is moved)
function roadSpot(idx, lat = 0) { const st = G.st, i = clamp(gapSafeIdx(st, Math.round(idx)), 2, st.N - 3), [x, z] = st.posAt(i, 1, lat); iceRefreeze(i * DS); return { i, lat, x, y: st.heightAt(x, z, i), z, yaw: st.H[i] }; }
function placeCarAt(idx, lat = 0) {
  const st = G.st; idx = clamp(gapSafeIdx(st, Math.round(idx)), 2, st.N - 3);
  iceRefreeze(idx * DS); // thin ice: whole again ahead of the break (c6_ice)
  const c = G.car, [x, z] = st.posAt(idx, 1, lat);
  c.reset(x, st.Y[idx] + 0.1, z, st.H[idx]);
  c.hint = idx; c.lastGy = st.heightAt(c.x, c.z, idx); c.y = c.lastGy;
  G.prev = { x: c.x, y: c.y, z: c.z, yaw: c.yaw };
  G.cut = null; G.goalI = null; // put down somewhere: no trip off the road or crossing of the line runs on from before (cutStep, goalStep)
  breakSkid();
}
/* Where the driving input came from (REAL): the keyboard's, pad's and touch handlers keep their own copy of what they
   set, out of reach of the page's globals, and a run in which G.input differs from it (a script writing G.input,
   untrusted key or pointer events, a pad faked by replacing navigator.getGamepads) doesn't count: no medal, best time,
   ghost or leaderboard time (medalWatch in g4_extras, G.inputOff). Tools that drive by G.input (tools/autodrive.js)
   still drive; their runs just don't count. A speed bump, not proof: the page's code is public and can be changed. */
const REAL = (() => {
  let v = {}, bad = false;
  const F = ['left', 'right', 'up', 'down', 'hb', 'steerAbs', 'thrAbs', 'brkAbs'];
  const native = (f) => { try { return typeof f === 'function' && /\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(f)); } catch (e) { return false; } };
  return {
    key(k, on, trusted) { if (!trusted) bad = true; else v = Object.assign({}, v, { [k]: on }); },
    set(o, trusted) { if (!trusted) bad = true; v = Object.assign({}, o); },
    clear() { v = {}; },
    pad() { return native(navigator.getGamepads); },
    begin() { bad = false; v = Object.assign({}, G.input); }, // a new run (resetRun): what is held now is yours
    off(inp) { if (bad) return true; for (const f of F) if ((inp[f] || 0) !== (v[f] || 0)) return true; return false; },
  };
})();
function resetRun() {
  RV.reset(); // a new run: the last one's replay goes (g9r_replay)
  G.medalOff = ''; G.inputOff = false; REAL.begin();
  CRANE.clear(); flightReset(); iceReset(); G.flown = false; G.goal = false; G.goalI = null; G.goalNag = null; G.sj = null; G.jumpDist = null; G.camFlash = G.camSnap = false; G.camPhoto = null;
  if (G.carMesh) DAMAGE.restore(G.carMesh);
  G.cpNext = 0; G.splits = []; G.splitT = 0; ghostRecStart(); G.lastPuddle = null; G.wasInRiver = false; if ($('split')) $('split').classList.remove('on');
  if (G.W) for (const sp of G.W.spect) sp.heard = false;
  if (RIV.list.length) rivalsReset();
  placeCarAt(G.st.startIdx - 3);
  if (G.opts.race === 'rivals') placePlayerOnGrid();
  if (heliStartOf(G.st)) heliHang(G.car, G.st, HELI_ORDER[0]); // under the middle helicopter (online: g7_multi gridPlace)
  G.trainHorns = null; if (G.W && G.W.train) for (const tr of G.W.train.trains) { tr.due = null; tr.bellT = null; } G.yardHorns = new Set(); G.tunK = 0; G.earK = 0; GFX.dark = 1;
  G.lap = 0; G.lapStart = 0; G.lapValid = true; G.lastLap = null; G.bestLap = G.st.loop ? medalBest(bestKey()) : null;
  G.runTime = 0; G.safeT = 0; G.pen = { knocks: 0, knockS: 0, rec: 0, recS: 0, cuts: 0, cutS: 0 }; G.progIdx = (heliStartOf(G.st) ? G.car.hint : G.st.startIdx) - 3; G.loopSeen = []; G.noteIdx = 0; // a helicopter start drops you down the road: progress from there, or the drop reads as a corner cut. (The calls start again from the first: once lost at the end of this comment, every run after a longer one had no calls until it got past where that one ended.)
  clearCards(); G.rec = newRec(); G.acc = 0; G.stuckT = 0; G.offT = 0; G.wrongT = 0; G.wrongOn = false;
  if (G.W) G.W.resetDynamic();
  G.camYaw = G.car.yaw; G.camT.set(G.car.x, G.car.y, G.car.z); G.camLook = 0;
  resetFx();
  TUT.reset(); // the tutorial's lessons come again (g9x_tutorial)
  $('hudPen').textContent = ''; $('penPop').classList.remove('on');
}
// sound only plays while the page is seen, the game isn't paused and, on a computer, the window has the focus
// (a phone's browser drops the focus without the player going anywhere)
const PHONE = window.matchMedia('(pointer: coarse)').matches;
// sound only plays while the page is in front and the game isn't paused; AU.unlock (every key and click) asks this too
function soundHeld() { return G.state === 'paused' || document.hidden || (!PHONE && !document.hasFocus()); }
AU.hold = soundHeld;
function soundSync() {
  if (!AU.ctx) return;
  if (soundHeld()) AU.ctx.suspend();
  else if (AU.ctx.state !== 'running') AU.ctx.resume().catch(() => { });
}
function setState(s) {
  if (s !== 'results' && typeof RES !== 'undefined') RES.stop(); // the results screen's show and its previews
  G.state = s;
  if (WMAP.on && s !== 'title') WMAP.leave(); else if (s === 'title') WMAP.sync();
  soundSync(); musicFor(s);
  $('title').hidden = s !== 'title';
  $('hud').classList.toggle('on', ['countdown', 'run', 'finish', 'crash'].includes(s));
  $('replayUi').classList.toggle('on', s === 'replay' && !RV.on);
  $('rv').hidden = !(s === 'replay' && RV.on); // the full replay's bar (g9r_replay)
  $('photoUi').classList.toggle('on', s === 'photo');
  $('results').hidden = s !== 'results' || TUT.active(); // the tutorial has its own card
  $('pause').hidden = s !== 'paused';
  if (s === 'paused') $('pRestart').hidden = typeof MP !== 'undefined' && !MP.canRestart(); // none in an online race (g7_multi)
  if (s !== 'photo') $('photoUi').classList.remove('bare');
  const drive = ['countdown', 'run', 'finish', 'crash'].includes(s);
  $('touch').classList.toggle('on', drive);
  if (!drive) TOUCH.clear();
  document.body.classList.toggle('playing', drive || ['replay', 'paused'].includes(s));
  if (drive) TOUCH.orient(); // started upright on a phone: paused behind the rotate screen until it turns
}
function startCountdown() {
  if (TRAFFIC.active() && TRAFFIC.builtFor !== TRAFFIC.cfg().time) newStage(); // the road was built for another time limit
  resetRun();
  if (TRAFFIC.active()) TRAFFIC.prepare(typeof MP !== 'undefined' && MP.race && MP.race.tr ? MP.race.tr.seed : (Math.random() * 1e9) >>> 0); // a new run's traffic; online, the race's
  if (TRAFFIC.active()) TRAFFIC.place(); // in a lane of your own
  setState('countdown'); G.cd = 3.0; G.cdShown = 4;
  if (TRAFFIC.active() && !(typeof MP !== 'undefined' && MP.race)) { G.cd = 0; G.cdShown = 0; setState('run'); } // the highway alone: no 3-2-1, you just drive off (online keeps the shared start)
  if (TUT.active()) { G.cd = 0; G.cdShown = 0; setState('run'); } // the tutorial: no 3-2-1, its first prompt is up at once
  G.flyV = flyingStart(G.st) ? flySpeed(G.st) : 0; if (G.flyV) flyPose(G.car, G.st);
  $('gl').focus();
}
// a run from s metres along the road, no 3-2-1: the lab's shortcut to a place on a map (LAB.spot). It never counts
function startAt(s) {
  G.rp = null; GFX.bars = 0; startCountdown();
  const st = G.st, i = clamp(Math.round(s / DS), st.startIdx, st.finishIdx - 10), c = G.car;
  placeCarAt(i); G.progIdx = c.hint; while (G.cps && G.cpNext < G.cps.length && G.cps[G.cpNext] <= i) G.cpNext++;
  while (G.noteIdx < st.notes.length && st.notes[G.noteIdx].s < i * DS) G.noteIdx++;
  G.camYaw = c.yaw; G.camT.set(c.x, c.y, c.z); G.medalOff = SPOT_OFF;
  G.flyV = 0; G.cd = 0; G.cdShown = 0; setState('run');
}
/* A flying start on a circuit (Quiet Park), alone: through the 3-2-1 the car rolls up to the line on its own at up to
   FLY_V m/s (less if a bend before the line asks for it, FLY_G g), crossing it at GO, so the first lap already counts
   from speed. Online races keep their standing grid start */
const FLY_V = 30, FLY_G = 0.8;
/* A circuit in the campaign is one lap (alone): over the line, the run ends with the results as on any stage, its time
   the lap's. Elsewhere (the Multiplayer tab alone, the lab) the laps run on; an online race has MP_LAPS (g7_multi) */
function campLap() { const st = G.st; return !!(st && st.loop && st.def && G.sel.tab === 'campaign' && !(typeof MP !== 'undefined' && MP.race)); }
function lapsOf() { const n = typeof MP !== 'undefined' ? MP.lapsOf() : 0; return n || (campLap() ? 1 : 0); }
function flyingStart(st) { return !!st.loop && !(typeof MP !== 'undefined' && MP.race) && G.opts.race !== 'rivals'; }
function flyIdx(st, u) { const N1 = st.N - 1; return ((u % N1) + N1) % N1; }
function flySpeed(st) {
  let v = FLY_V;
  for (let k = 0; k <= FLY_V * 3 / DS + 10; k++) { const kap = Math.abs(st.K[flyIdx(st, st.startIdx - k)]) || 1e-5; v = Math.min(v, Math.sqrt(FLY_G * GRAV / kap)); }
  return Math.max(8, v);
}
function flyPose(c, st) {
  const v = G.flyV, u = flyIdx(st, st.startIdx - v * Math.max(0, G.cd) / DS);
  const [x, z] = st.posAt(u, 1, 0), [x2, z2] = st.posAt(flyIdx(st, u + 0.5), 1, 0), yaw = Math.atan2(x2 - x, z2 - z);
  c.hint = Math.round(u) % (st.N - 1); c.x = x; c.z = z; c.y = c.lastGy = st.heightAt(x, z, c.hint); c.yaw = yaw;
  c.vx = Math.sin(yaw) * v; c.vz = Math.cos(yaw) * v; c.vy = 0; c.w = 0; c.grounded = true;
  // the road under it: the physics doesn't step until GO, so the tyres' sound and dust read the surface from here (it was
  // the car's first 'gravel', and the run-up to the line crunched like sand)
  c.onRoad = true; c.lat = 0; c.surface = SURF_IDX[st.surf[c.hint]] || 'tarmac';
  let g = 0; while (g < CARP.gears.length - 1 && v / CARP.rw * CARP.gears[g] * CARP.final * 60 / TAU > TUNE.v.upRpm) g++; // the gear it would be in
  c.gear = g + 1; c.rpm = v / CARP.rw * CARP.gears[g] * CARP.final * 60 / TAU;
}
function toTitle() { AU.ready && AU.voice && (AU.voiceBusy = 0); clearCards(); resetRun(); setState('title'); GFX.post.strength = 0.9; updateTitleBest(); if (typeof MP !== 'undefined') MP.restoreEnv(); }

// what the tyres sound like: the car's surface, but on a drawn map's concrete beside the road (a walk, a quay apron, a
// roof: st.pads) it rolls on concrete, not the off-road ground the physics calls it (on the Carrier Run jetty's walk a
// wide line made a gravel crunch). Sound only: the physics still treats it as off the road
const _tsq = [];
function tyreSurface(c) {
  const st = G.st; if (c.surface !== 'off' || !st || !st.padHash || !c.grounded) return c.surface;
  for (const pd of st.padHash.query(c.x, c.z, 0, _tsq)) {
    const dx = c.x - pd.x, dz = c.z - pd.z;
    if (Math.abs(c.y - pd.y) < 0.6 && Math.abs(dx * pd.c - dz * pd.s) <= pd.hx && Math.abs(dx * pd.s + dz * pd.c) <= pd.hz) return 'tarmac';
  }
  return c.surface;
}
/* ---------- events from physics ---------- */
const EV = {
  shift(d) { AU.shift(d > 0); G.shiftFlash = 0.14; RV.sound('shift', d); },
  land(imp, air) {
    if (imp > 2.2) { AU.thump(imp); RV.sound('thump', imp); }
    if (imp > 3 && G.state !== 'replay') { G.shake = Math.max(G.shake, imp * 0.03); burst(10, 1.3); }
    if (imp > TUNE.v.crashImpact && G.state === 'run' && !TUT.safe()) { if (mdOffLand()) return; crash(imp, { kind: 'ground' }); } // (off Meltdown's course: into the lava, not onto the bank under it)
  },
  impact(v, kind) {
    if (G.state !== 'run' && G.state !== 'finish') return;
    if (v > TUNE.v.wallCrash && G.state === 'run' && !TUT.safe()) { crash(v, { kind }); return; }
    if (v > 2.5) { AU.bump(v, kind); RV.sound('bump', [v, kind]); G.shake = Math.max(G.shake, v * 0.04); }
  },
  knock(k) {
    if (G.state !== 'run' && G.state !== 'finish' && G.state !== 'crash') return;
    // no time penalty: hitting hay, cones or fences only costs the speed the car loses
    G.pen.knocks++; RV.knock(k);
    AU.knock(k.kind); RV.sound('knock', k.kind);
  },
};
function crash(imp, o) {
  const c = G.car, h = c.lastHit && performance.now() - c.lastHit.t < 200 ? c.lastHit : null;
  // damage: impact direction in car space (+z nose, +x left) and a severity from impact and speed
  let dx = 0, dz = 1, vx = c.vx, vz = c.vz;
  if (h) { const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw); dx = -(h.nx * cy - h.nz * sy); dz = -(h.nx * sy + h.nz * cy); vx = h.vx; vz = h.vz; }
  CRANE.clear();
  setState('crash');
  if (o && o.sink != null) c.startSink(o.sink, imp); else c.startTumble(imp);
  const dmg = { dx, dz, sev: DAMAGE.severity(imp, Math.hypot(vx, vz)), roll: Math.sign(c.tumble.rollV) || 1, seed: (Math.random() * 1e6) | 0, vx, vz };
  const wet = o && o.sink != null; // into water: the car goes down whole with a splash, no dents and no parts (mat 'water' tells the replay and the other players)
  G.crash = { idx: G.progIdx, x: c.x, z: c.z, imp, dmg, rt: G.recTotal || 0, mat: wet ? 'water' : impactMat(o && o.kind) }; // mat: what it hit, for the sound (f_audio)
  RV.crash('me', dmg, imp, G.crash.mat);
  if (wet) { splash(c.x, o.sink, c.z, c.vx, c.vz, 34, 1.7); AU.splash && AU.splash(1); }
  else { AU.crash(imp, dmg.sev, G.crash.mat); DAMAGE.apply(G.carMesh, dmg, 1); DAMAGE.shatter(G.carMesh, dmg, { x: vx, z: vz }, GFX.scene); }
  G.shake = wet ? 0.35 : 0.8;
  clearCards();
  showMsg('');
}

/* ---------- replay ---------- */
function record() {
  const c = G.car, R_ = G.rec, o = R_.head * REC_F, b = R_.buf;
  const roll = c.tumble ? c.roll : c.gRoll + c.visRoll, pitch = c.tumble ? c.pitch : c.gPitch + c.visPitch;
  b[o] = c.x; b[o + 1] = c.y; b[o + 2] = c.z; b[o + 3] = c.yaw; b[o + 4] = roll; b[o + 5] = pitch;
  b[o + 6] = c.delta || 0; b[o + 7] = c.wheelAng; b[o + 8] = c.susp; b[o + 9] = c.speed(); b[o + 10] = c.brake; b[o + 11] = G.revs || c.rpm; // the revs you heard (AU.revs)
  R_.head = (R_.head + 1) % REC_N; R_.count = Math.min(REC_N, R_.count + 1); G.recTotal = (G.recTotal || 0) + 1;
  RV.step(); // the full replay's recording (g9r_replay)
}
function startReplay() {
  G.rpOwnEnd = G.runTime + (G.car.tumble ? G.car.tumble.t : 0); G.rpEndTime = worldNow(); // the clocks at the last replay frame (set pieces replay on them: ownTime, worksTime in g4_extras; online the second is the race's)
  const R_ = G.rec, n = Math.min(R_.count, 60 * 5.5 | 0);
  const frames = new Float32Array(n * REC_F);
  for (let i = 0; i < n; i++) {
    const src = ((R_.head - n + i) % REC_N + REC_N) % REC_N;
    frames.set(R_.buf.subarray(src * REC_F, src * REC_F + REC_F), i * REC_F);
  }
  const st = G.st, ci = clamp(G.progIdx, 0, st.N - 1);
  // trackside camera: pick the candidate spot with the clearest line of sight to the crash
  const pathPts = []; for (let k = 0; k < 6; k++) { const fi = Math.floor(n * 0.45 * k / 5); pathPts.push([frames[fi * REC_F], frames[fi * REC_F + 1] + 0.8, frames[fi * REC_F + 2]]); }
  const mid = pathPts[3]; const pm = st.project(mid[0], mid[2]); const ciTrack = pm ? pm.i : ci;
  const cx = G.crash ? G.crash.x : G.car.x, cz = G.crash ? G.crash.z : G.car.z;
  let best = null, bestScore = -1e9;
  for (const side of [1, -1]) for (const along of [-10, 0, 10, 20]) for (const off of [8, 13]) {
    const [px, pz] = st.posAt(clamp(ciTrack + along / DS, 0, st.N - 1), side, st.half + off);
    const py = st.terrainAt(px, pz) + 1.8;
    let score = -Math.abs(Math.hypot(px - cx, pz - cz) - 16) * 0.3;
    for (let k = 0; k <= 10; k++) {
      const qx = lerp(px, cx, k / 10), qz = lerp(pz, cz, k / 10);
      const near = G.W.colliders.query(qx, qz, 3, []);
      for (const c of near) if (c.t === 'c' && Math.hypot(c.x - qx, c.z - qz) < c.r + 1.5) score -= 4; else if (c.t === 'b') score -= 2;
      for (const sp of G.W.spect) if (Math.abs(sp.x - qx) < 2.5 && Math.abs(sp.z - qz) < 2.5) score -= 6;
      if (st.terrainAt(qx, qz) > lerp(py, st.heightAt(cx, cz) + 0.8, k / 10)) score -= 5;
    }
    score -= losBlocked(px, py, pz, cx, st.heightAt(cx, cz) + 0.8, cz) * 3;
    for (const q of pathPts) { score -= losBlocked(px, py, pz, q[0], q[1], q[2]) * 3; const dd = Math.hypot(q[0] - px, q[2] - pz); if (dd > 35) score -= (dd - 35) * 0.4; if (dd < 6) score -= 30; }
    if (score > bestScore) { bestScore = score; best = new THREE.Vector3(px, py, pz); }
  }
  // the car starts the replay whole and breaks at the impact frame
  DAMAGE.restore(G.carMesh);
  const crashF = G.crash && G.crash.dmg ? n - ((G.recTotal || 0) - G.crash.rt) : null;
  G.rp = { f: 0, n, frames, t: 0, track: best, a0: Math.random() * TAU, crashF, dmgK: 0, rate: 1 };
  // people knocked down within the replay's window stand up again where they were hit and go over on the same frame
  G.rp.knocks = []; { const W = G.W, f0 = (G.recTotal || 0) - n;
    // (someone thrown again lies where they were until then)
    if (W && W.knockLog) { const seen = new Set(); for (const k of W.knockLog) if (k.rt >= f0) { if (!seen.has(k.i)) { seen.add(k.i); knockPose(W.spect[k.i], k, k.again); } G.rp.knocks.push({ f: k.rt - f0, k }); } if (G.rp.knocks.length) W.updateSpectMatrices(); } }
  setState('replay');
}
function frameAt(f) {
  const rp = G.rp, i = clamp(Math.floor(f), 0, rp.n - 1), j = Math.min(rp.n - 1, i + 1), u = f - Math.floor(f), b = rp.frames;
  const o = [];
  for (let k = 0; k < REC_F; k++) { const a = b[i * REC_F + k], c = b[j * REC_F + k]; o.push(k === 3 ? a + wrapA(c - a) * u : lerp(a, c, u)); }
  return o;
}
function endReplay() {
  if (RV.on) return RV.close(true);
  RV.repair('me');
  DAMAGE.restore(G.carMesh);
  const sp = safeSpot(clamp(G.crash ? G.crash.idx - 4 : G.progIdx - 4, G.st.startIdx, G.st.N - 5), worldNow()), ci = sp.i; // clear of the movers (g4_extras; online on the race's clock, which ran on through the replay)
  placeCarAt(ci, sp.lat); G.safeT = sp.prot; mdRoll(G.car); // (Meltdown: rolling)
  TRAFFIC.respawn(TR.BACK); // on the highway: TR.BACK m back, in a clear lane, rolling; no time off (g9t_traffic)
  const party = !!(G.st.def && G.st.def.mpOnly); // Meltdown: falling off is the price, no +5 s on top
  G.pen.rec++; if (!TRAFFIC.active() && !party) G.pen.recS += 5;
  G.rp = null; GFX.bars = 0; G.rec = newRec();
  G.camYaw = G.car.yaw; G.camT.set(G.car.x, G.car.y, G.car.z);
  setState('run');
  showMsg(TRAFFIC.active() ? `Back on the road · ${TR.BACK} m back` : party ? 'Back on the course' : 'Back on the road · +5 s', 2.2);
  // re-call the next notes from here
  G.noteIdx = 0; while (G.noteIdx < G.st.notes.length && G.st.notes[G.noteIdx].s < ci * DS) G.noteIdx++;
}

/* ---------- pace notes UI ---------- */
function arrowSVG(dir, sev, hairpin, loop) {
  if (loop) { // up, three quarters of a circle, and out across the way it came in
    const t = dir === 'L' ? '' : ' transform="translate(48 0) scale(-1 1)"';
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><g${t}><path d="M28 45 L28 18 A 10 10 0 1 0 18 28 L36 28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><polygon points="43,28 36,23.8 36,32.2" fill="currentColor"/></g></svg>`;
  }
  const ang = hairpin ? Math.PI : [2.25, 1.8, 1.38, 1.02, 0.72, 0.44][sev - 1];
  const r = hairpin ? 7.5 : [8.5, 10.5, 12.5, 15.5, 19.5, 26][sev - 1];
  const y0 = hairpin ? 27 : 29;
  const mx = (x) => (dir === 'L' ? x : 48 - x);
  const cx = 24 - r, cy = y0;
  const ex = cx + r * Math.cos(ang), ey = cy - r * Math.sin(ang);
  const dx = -Math.sin(ang), dy = -Math.cos(ang);
  const tipx = ex + dx * 6, tipy = ey + dy * 6, px = -dy, py = dx;
  const sweep = dir === 'L' ? 0 : 1;
  const path = `M${mx(24)} 45 L${mx(24)} ${y0} A ${r} ${r} 0 0 ${sweep} ${mx(ex).toFixed(2)} ${ey.toFixed(2)}`;
  const head = `${mx(tipx).toFixed(2)},${tipy.toFixed(2)} ${mx(ex + px * 4.2).toFixed(2)},${(ey + py * 4.2).toFixed(2)} ${mx(ex - px * 4.2).toFixed(2)},${(ey - py * 4.2).toFixed(2)}`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><polygon points="${head}" fill="currentColor"/></svg>`;
}
function iconSVG(n) {
  if (n.kind === 'md') return mdIcon(n.sec);
  if (n.kind === 'corner') return arrowSVG(n.dir, n.sev, n.hairpin, n.loop);
  if (n.kind === 'crest') return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 36 Q24 10 43 36" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M5 41 L43 41" stroke="currentColor" stroke-width="1.2" opacity=".45"/></svg>`;
  if (n.kind === 'tram') { // a tram seen from above in its lane, its windscreen at the end that leads: towards you if it is oncoming
    const x = n.dir === 'L' ? 11 : 27, on = n.mods.includes('oncoming'), wy = on ? 34 : 8;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 4 L5 44 M43 4 L43 44" stroke="currentColor" stroke-width="1.2" opacity=".45"/><path d="M24 4 L24 44" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 4" opacity=".45"/><rect x="${x}" y="6" width="10" height="36" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="${x + 2}" y="${wy}" width="6" height="6" rx="1.5" fill="currentColor"/><path d="M${x} 18 L${x + 10} 18 M${x} 30 L${x + 10} 30" stroke="currentColor" stroke-width="1.2"/></svg>`;
  }
  if (n.kind === 'jump') return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 38 L16 38 Q22 36 24 30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M26 26 Q34 12 44 26" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/><path d="M30 40 L44 40" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  let sq = ''; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) sq += `<rect x="${12 + c * 7}" y="${10 + r * 7}" width="7" height="7" fill="currentColor"/>`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="12" y="10" width="28" height="21" fill="none" stroke="currentColor" stroke-width="1.2"/>${sq}<path d="M12 10 L12 42" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}
function noteCard(n) {
  const el = document.createElement('div'); el.className = 'note';
  let label, word = false;
  if (n.kind === 'md') { label = n.label; word = true; } // Meltdown's obstacles (c9_meltdown)
  else if (n.kind === 'corner') { if (n.loop) { label = n.dir === 'L' ? 'Loop L' : 'Loop R'; word = true; } else if (n.hairpin) { label = n.dir === 'L' ? 'Hairpin L' : 'Hairpin R'; word = true; } else label = `${n.sev}`; }
  else { label = n.kind === 'crest' ? 'Crest' : n.kind === 'jump' ? 'Jump' : n.kind === 'tram' ? 'Tram' : 'Finish'; word = true; }
  const mods = n.mods.map(m => `<span class="${m === "don't cut" ? 'warn' : ''}">${m}</span>`);
  if (n.link) mods.push(`<span>${n.link}</span>`);
  if (n.kind === 'tram') mods.unshift(`<span>${n.dir === 'L' ? 'left' : 'right'}</span>`);
  if (n.kind === 'corner' && !n.hairpin && !n.loop) mods.unshift(`<span>${n.dir === 'L' ? 'left' : 'right'}</span>`);
  el.innerHTML = `${iconSVG(n)}<div><div class="nsev${word ? ' word' : ''}">${label}</div><div class="nmods">${mods.join('')}</div></div>`;
  return el;
}
function callNote(n) {
  const el = noteCard(n); $('notes').appendChild(el);
  G.cards.push({ n, el, t: G.time });
  while (G.cards.length > 3) dropCard(G.cards[0]);
  AU.callNote(n);
}
function dropCard(c) { const i = G.cards.indexOf(c); if (i >= 0) G.cards.splice(i, 1); c.el.classList.add('out'); setTimeout(() => c.el.remove(), 450); }
function clearCards() { G.cards.forEach(c => c.el.remove()); G.cards = []; $('notes').innerHTML = ''; }
function updateNotes() {
  const c = G.car, st = G.st; if (!c.prog) return;
  const s = st.loop ? (G.progIdx - Math.max(0, G.lap) * (st.N - 1)) * DS - 4 : Math.max(c.prog.s, G.progIdx * DS - 4), sp = c.speed();
  const lead = clamp(sp * 2.6 + 38, 48, 140);
  while (G.noteIdx < st.notes.length && st.notes[G.noteIdx].s <= s + lead) { callNote(st.notes[G.noteIdx]); G.noteIdx++; }
  for (const cd of G.cards.slice()) if (s > cd.n.s + cd.n.len + 4 || G.time - cd.t > 14) dropCard(cd);
}

/* ---------- HUD ---------- */
const fmtTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
function showMsg(t, dur = 0) { const el = $('msg'); el.textContent = t; el.classList.toggle('on', !!t); G.msgT = dur; }
// a time penalty in the middle of the screen: "Corner cut · +5 s", a quarter of the screen's height above where the car is drawn
// (no lower than the middle of the screen if the car can't be placed, no higher than the HUD's top line)
function penPop(why, s) {
  const el = $('penPop'), h = innerHeight; let y = h / 2;
  if (G.car && GFX.cam) { const v = new THREE.Vector3(G.car.x, G.car.y, G.car.z).project(GFX.cam); if (v.z < 1) y = (1 - v.y) / 2 * h; }
  el.textContent = `${why} · +${s} s`; el.style.top = Math.max(96, y - h / 4) + 'px';
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); // restart the animation if two land close together
}
function popup(t) { const el = document.createElement('div'); el.className = 'popup'; el.textContent = t; $('popups').appendChild(el); setTimeout(() => el.remove(), 1700); }
const ORD = ['R', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const setText = (id, t) => { const e = $(id); if (e._t !== t) { e._t = t; e.textContent = t; } }; // DOM writes only on change
function updateHud(dt) {
  const c = G.car, st = G.st;
  if (st.loop) {
    setText('hudTime', fmtTime(G.runTime - G.lapStart));
    const nl = lapsOf(); // an online race on a circuit, or the campaign's one lap: a fixed number of laps
    setText('hudPen', `Lap ${nl ? Math.min(G.lap + 1, nl) + '/' + nl : G.lap + 1}${G.lapValid ? '' : ' · invalid'}${G.bestLap != null ? ` · best ${fmtTime(G.bestLap)}` : ''}${G.lastLap != null ? ` · last ${fmtTime(G.lastLap)}` : ''}`);
  } else {
    setText('hudTime', fmtTime(G.runTime));
    const ps = penTotal(); setText('hudPen', ps ? `+${ps} s penalty` : '');
  }
  setText('hudSpeed', String(Math.round(c.speed() * 3.6)));
  const surfName = c.surface === 'off' ? 'off road' : c.surface;
  setText('hudGear', `${c.reverse ? 'R' : ORD[c.gear]} · ${surfName}${G.opts.weather === 'rain' && c.surface !== 'off' ? ', wet' : ''}`);
  const span = st.loop ? st.N - 1 : st.finishIdx - st.startIdx, pr = clamp((G.progIdx - st.startIdx - (st.loop ? G.lap * span : 0)) / span, 0, 1);
  const w = (pr * 100).toFixed(1) + '%'; if ($('hudProg')._w !== w) { $('hudProg')._w = w; $('hudProg').style.width = w; }
  setText('hudDist', st.loop ? `${Math.round((1 - pr) * span * DS)} m to the line` : `${Math.max(0, Math.round((st.finishIdx - G.progIdx) * DS))} m`);
  if (TRAFFIC.active()) TRAFFIC.hud(); // the clock counts down, the distance counts up (g9t_traffic)
  if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) showMsg(''); }
  const ww = !!G.wrongOn && G.state === 'run'; if ($('wrongWay')._on !== ww) { $('wrongWay')._on = ww; $('wrongWay').classList.toggle('on', ww); }
  if (RIV.list.length) { const sd = rivalsStandings(); setText('hudPos', `P${sd.findIndex(e => e.me) + 1} / ${sd.length}`); } else setText('hudPos', '');
}

// the title's best-time tile: your best (big, with the medal it earns), your last, the ghost; or an empty tile
function updateTitleBest() {
  const tut = !!(stageDef() || {}).tutorial; $('titleBest').hidden = tut; if (tut) return; // the tutorial keeps no times (g9x_tutorial)
  if (TRAFFIC.active()) return TRAFFIC.renderBest(); // the highway's score is a distance (g9t_traffic)
  // two bests: your personal best (every run, any settings) and the campaign's (runs on the default settings since the
  // last campaign reset: the one that earns medals and unlocks, CAMP.best); the card's colour is the campaign medal
  const b = medalBest(bestKey()), l = lastShown(lastKey()), S = shownSt(), lap = S && S.loop, el = $('titleBest'), mt = medalTimes();
  const id = S && S.def && S.def.id, inCamp = !!id && typeof CAMPAIGN !== 'undefined' && CAMPAIGN.includes(id);
  const cb = inCamp ? CAMP.best(id) : null, cmd = cb != null && mt ? medalFor(cb, mt) : null; // this layout's (CAMP.key)
  const pmd = mt ? medalFor(b, mt) : null;
  const md = inCamp ? cmd : pmd, kick = lap ? 'Best lap' : 'Your best';
  const none = b == null && cb == null && !cmd; el.className = 'best' + (none ? ' none' : inCamp ? ' split' : '') + (md ? ' ' + md : ''); // nothing yet: one line, never the two columns
  if (none) { el.innerHTML = `<span class="kicker">${kick}</span><span class="bt">${mapChanged(id) ? 'Map changed · times reset' : `No ${lap ? 'lap' : 'time'} yet`}</span>`; return; }
  const col = (label, t, m) => `<span class="bc"><span class="bk">${label}</span><span class="bt mono${t == null ? ' nt' : ''}">${m ? `<i class="mdot ${m}"></i>` : ''}${t == null ? '—' : fmtTime(t)}</span></span>`;
  const tail = `<span class="bl">${l != null ? 'last ' + fmtTime(l) : ''}${!lap && stageGhosts(S) && myGhost() ? (l != null ? ' · ' : '') + 'ghost saved' : ''}</span>`;
  el.innerHTML = inCamp ? `<span class="kicker">${kick}</span>${col('Personal', b, pmd)}${col('Campaign', cb, cmd)}${tail}`
    : `<span class="kicker">${kick}</span><span class="bt mono">${pmd ? `<i class="mdot ${pmd}"></i>` : ''}${fmtTime(b)}</span>${tail}`;
}

/* ---------- checkpoints: splits against your ghost's run on this seed ---------- */
function buildCheckpoints() {
  if (G.cpGroup) { GFX.scene.remove(G.cpGroup); G.cpGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const st = G.st, a = st.startIdx, b = st.finishIdx;
  if (st.loop || (st.def && (st.def.traffic || st.def.tutorial))) { G.cps = []; G.cpGroup = null; return; } // a circuit times whole laps instead; the highway has no splits
  G.cps = [0.25, 0.5, 0.75].map(f => { const i = Math.round(a + (b - a) * f), lp = st.loops.find(l => i > l.a - 12 && i < l.b + 14); return lp ? lp.b + 16 : i; }); // never at a loop's crossing
  const g = G.cpGroup = new THREE.Group();
  const mPole = G.cpPoleMat || (G.cpPoleMat = new THREE.MeshStandardMaterial({ color: '#3b3a37', flatShading: true, roughness: 0.8 }));
  const mBan = G.cpBanMat || (G.cpBanMat = new THREE.MeshStandardMaterial({ color: '#efe6d2', flatShading: true, roughness: 0.7 }));
  const mBand = G.cpBandMat || (G.cpBandMat = new THREE.MeshStandardMaterial({ color: '#b5653f', flatShading: true, roughness: 0.7 }));
  for (const i of G.cps) {
    const h = st.H[i], w = st.half * 2 + 1.4, y0 = st.Y[i];
    const grp = new THREE.Group(); grp.position.set(st.X[i], y0, st.Z[i]); grp.rotation.y = h;
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), mPole); p.position.set(sd * w / 2, 1.7, 0); p.castShadow = true; grp.add(p); }
    const ban = new THREE.Mesh(new THREE.BoxGeometry(w, 0.46, 0.06), mBan); ban.position.y = 3.15; ban.castShadow = true; grp.add(ban);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.47, 0.07), mBand); band.position.y = 3.15; grp.add(band);
    g.add(grp);
  }
  GFX.scene.add(g);
}
function checkpoint(i) {
  const t = G.runTime + penTotal();
  G.splits[i] = t;
  const best = myGhost() && store.get(bestKey() + ':splits', null), ref = best && best[i] != null ? best[i] : null;
  const el = $('split'); el.innerHTML = '';
  const k = document.createElement('span'); k.className = 'kicker'; k.textContent = `Split ${i + 1} / ${G.cps.length}`;
  const tm = document.createElement('span'); tm.className = 'mono t'; tm.textContent = fmtTime(t);
  el.append(k, tm);
  if (ref != null) { const d = t - ref, dl = document.createElement('span'); dl.className = 'mono d ' + (d <= 0 ? 'good' : 'bad'); dl.textContent = (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2); el.append(dl); }
  if (RIV.list.length) { const sd = rivalsStandings(), ps = document.createElement('span'); ps.className = 'mono p'; ps.textContent = `P${sd.findIndex(e => e.me) + 1}`; el.append(ps); }
  el.classList.add('on'); G.splitT = 3.2;
  AU.beep(ref == null ? 880 : t <= ref ? 1175 : 587, 0.18, 0.09);
}

/* ---------- crowd: a roar that follows the car, and a cheer the first time you pass each group ----------
   Excitement rises with speed, builds over the last 160 m before a jump (more for a big jump or the canyon) and peaks
   while the car is in the air. The sound bed follows how many spectators are close, weighted by distance. */
function crowdMood(dt, c = G.car) { // c: the car, or the full replay's (RV.crowdCar)
  const W = G.W; if (!W || !G.st) return; const prog = c === G.car ? G.progIdx : c.hint;
  let build = 0;
  for (const f of G.st.feats) {
    if (f.type !== 'jump' && f.type !== 'canyon') continue;
    const d = (f.i0 - prog) * DS;
    if (d > -10 && d < 160) build = Math.max(build, (1 - Math.max(0, d) / 160) * (f.type === 'canyon' || f.js > 1 ? 1 : 0.75));
  }
  const air = !c.grounded && !c.tumble && c.airT > 0.12 ? clamp(0.6 + c.airT, 0, 1) : 0, sp = c.speed();
  const target = clamp(sp / 38, 0, 1) * 0.35 + build * 0.55 + air;
  W.excite = damp(W.excite || 0, clamp(target, 0, 1), target > (W.excite || 0) ? 4 : 1.2, dt);
  if ((G.crowdN = (G.crowdN || 0) + 1) % 4 === 0) { // proximity: spectators within 70 m, closer ones count more
    let n = 0, sx = 0; const ry = -Math.cos(c.yaw), rz = Math.sin(c.yaw);
    for (const s of W.spect) { const dx = s.x - c.x, dz = s.z - c.z, d2 = dx * dx + dz * dz; if (d2 > 4900) continue; const w = (1 - Math.sqrt(d2) / 70) ** 2; n += w; sx += w * (dx * ry + dz * rz); }
    G.crowdNear = n; G.crowdPan = n ? clamp(sx / n / 15, -1, 1) : 0;
  }
  const near = clamp((G.crowdNear || 0) / 14, 0, 1);
  AU.crowdLevel(near * (0.3 + 0.7 * W.excite), G.crowdPan || 0);
  // the recorded crowd: a voice per group, faded by how close it is (the take-off swells it through W.excite)
  if (G.crowdN % 4 === 0 && crowdVoicesStep(c)) return;
  // the synthesised crowd (the recording not decoded): the moment of take-off gets a big cheer of its own
  if (air && !G.wasAirCheer && near > 0.15 && build > 0.3) { G.wasAirCheer = true; AU.cheer(clamp(0.5 + near * 0.5, 0.5, 1), G.crowdPan || 0); }
  if (c.grounded) G.wasAirCheer = false;
}
// the groups of spectators (once per stage): everyone within 25 m of a group's first member joins it
function crowdGroups(W) {
  if (W.crowdGroups) return W.crowdGroups;
  const gs = []; for (const s of W.spect) { let g = gs.find(g => (g.x - s.hx) ** 2 + (g.z - s.hz) ** 2 < 625); if (!g) gs.push(g = { id: gs.length, x: s.hx, z: s.hz, n: 0 }); g.n++; }
  return (W.crowdGroups = gs);
}
// the nearest few groups within CROWD_HEAR m are heard: louder and brighter the closer, more people louder, the
// crowd's excitement (speed, a jump coming, the car in the air) lifting all of them
const CROWD_HEAR = 190, CROWD_VOICES = 3;
function crowdVoicesStep(c = G.car) {
  const W = G.W, ry = -Math.cos(c.yaw), rz = Math.sin(c.yaw), ex = W.excite || 0, out = [];
  for (const g of crowdGroups(W)) {
    const dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz); if (d > CROWD_HEAR) continue;
    const p = clamp(1 - (d - 12) / (CROWD_HEAR - 12), 0, 1); // 1 passing them, 0.5 about 100 m off (a murmur), 0 out of earshot
    out.push({ id: g.id, k: p * p * clamp(0.35 + g.n / 25, 0.35, 1) * (0.62 + 0.38 * ex), b: p * p * (0.55 + 0.45 * ex), pan: (dx * ry + dz * rz) / (d + 8) });
  }
  out.sort((a, b) => b.k - a.k); out.length = Math.min(out.length, CROWD_VOICES);
  return AU.crowdVoices(out);
}
function crowdCheck() {
  if (AU.crowdBuf) return; // the recording plays as voices (crowdVoicesStep)
  const c = G.car, sp = c.speed(); if (sp < 6 || !G.W) return;
  for (const s of G.W.spect) {
    if (s.heard) continue;
    const dx = s.x - c.x, dz = s.z - c.z; if (dx * dx + dz * dz > 26 * 26) continue;
    let n = 0; for (const o of G.W.spect) if (!o.heard && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 26 * 26) { o.heard = true; n++; }
    if (G.time - (G.lastCheer || -9) < 3) break; // a crowd every few seconds, not a wall of noise
    G.lastCheer = G.time;
    const right = dx * -Math.cos(c.yaw) + dz * Math.sin(c.yaw);
    const excite = clamp(sp / 30, 0, 1) * 0.6 + (Math.abs(c.beta) > 0.3 ? 0.3 : 0) + (c.grounded ? 0 : 0.3) + (G.W.excite || 0) * 0.4;
    const close = clamp(1 - Math.sqrt(dx * dx + dz * dz) / 26, 0.3, 1); // louder the closer you pass
    AU.cheer(clamp((0.15 + n / 30 + excite * 0.45) * close, 0.12, 1), clamp(right / 12, -1, 1));
    break;
  }
}

/* ---------- music: rotate per stage, or pin a style ---------- */
const MUSIC_MODES = ['rotate'].concat(MUSIC_STYLES.map(m => m.key), ['off']);
function musicIdx() { const m = G.musicMode || 'rotate'; const i = MUSIC_STYLES.findIndex(x => x.key === m); return i >= 0 ? i : (G.musicN || 0) % MUSIC_STYLES.length; }
// the menu has one piece for the whole visit to the page, whatever stage is looked at; driving a stage starts the next
// style, kept through restarts (jazz, piano, ambient, around again)
function musicFor(s) {
  if (s !== 'title' && s !== 'countdown') return;
  const key = s === 'title' ? 'menu' : G.stageKey; if (key === G.musicKey) return;
  if (G.musicMenu == null) { G.musicMenu = G.musicLast = Math.floor(Math.random() * MUSIC_STYLES.length); G.menuSeed = randomSeed(); }
  if (s === 'title') G.musicN = G.musicMenu; else G.musicN = ++G.musicLast;
  G.musicKey = key; G.musicSeed = s === 'title' ? G.menuSeed : G.opts.seed;
  AU.setStyle(musicIdx(), G.musicSeed); syncAudioLabels();
}
function cycleMusic() {
  const i = MUSIC_MODES.indexOf(G.musicMode || 'rotate'); G.musicMode = MUSIC_MODES[(i + 1) % MUSIC_MODES.length];
  store.set('qg:musicMode', G.musicMode);
  AU.setMusic(G.musicMode !== 'off'); store.set('qg:music', AU.musicOn);
  if (G.musicMode !== 'off') AU.setStyle(musicIdx(), G.musicSeed);
  syncAudioLabels();
}
/* ---------- results ---------- */
function finish() {
  setState('finish'); G.finishT = 1.6;
  AU.beep(990, 0.5, 0.14);
}
function showResults() {
  if (typeof MP !== 'undefined' && MP.roomRes) MP.roomRes(); // a race in a room: its standings instead of medals (g7_multi)
  if (TUT.active()) return TUT.results(); // no times (g9x_tutorial)
  if (TRAFFIC.active()) return TRAFFIC.results(); // the highway's results: the distance (g9t_traffic)
  const total = G.runTime + penTotal();
  const noMedal = medalWatch(); // a run on changed settings or weather doesn't count (g4_extras)
  // best: the best run that counted (a plain best from one that didn't is kept, never shown)
  const lapRace = !!G.st.loop && !campLap(); // an online race's laps on a circuit: its total is no lap time, so nothing is kept (the laps were, in lapDone); the campaign's one lap is a run like any other
  const key = bestKey(), raw = store.get(key, null), prev = medalBest(key), isBest = !lapRace && !noMedal && (prev == null || total < prev), last = lapRace ? null : store.get(lastKey(), null);
  // the ghost and its splits follow your best run since the last campaign reset (g4_extras)
  const gPrev = ghostTime(), newGhost = !lapRace && !noMedal && (gPrev == null || total < gPrev) && ghostSave(G.carKey, total);
  const prevMed = prev; if (!noMedal && !lapRace) medalNote(key, total);
  if (isBest && (raw == null || total < raw)) store.set(key, total);
  if (newGhost) store.set(key + ':splits', G.splits);
  if (!lapRace) lastSet(lastKey(), total, noMedal);
  // deltas to your best (before this run) and your last run, green when faster
  const dBox = $('resDelta'); dBox.innerHTML = '';
  const dl = (label, ref) => {
    const t = document.createElement('div'), k = document.createElement('span'), v = document.createElement('span');
    t.className = 'tile'; k.className = 'kicker'; k.textContent = label; v.className = 'mono';
    if (ref == null) v.textContent = '—'; else { const d = total - ref; t.classList.add(d <= 0 ? 'good' : 'bad'); v.textContent = `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} s`; }
    t.append(k, v); dBox.append(t);
  };
  dl('vs best', prev); dl('vs last', last);
  // medals: silver left, gold in the middle, bronze right; the ones you reached are in colour
  $('resNoMedal').hidden = !noMedal; $('resNoMedal').textContent = noMedal ? medalMsg(noMedal) + ([INPUT_OFF, LAP_OFF, SPOT_OFF].includes(noMedal) ? '.' : ' from the default.') : '';
  const m = medalTimes(), mBox = $('resMedals'); mBox.innerHTML = ''; mBox.hidden = !m;
  if (m) {
    const prevMedal = medalFor(prevMed, m), rank = { gold: 0, silver: 1, bronze: 2 };
    for (const [key, idx] of [['silver', 1], ['gold', 0], ['bronze', 2]]) {
      const got = !noMedal && total <= m[idx], fresh = got && !(prevMedal && rank[prevMedal] <= idx);
      const el = document.createElement('div'); el.className = `medal ${key} ${got ? 'got' : 'miss'}${fresh ? ' earned' : ''}`;
      el.innerHTML = '<i class="msh"></i>' + medalSVG(key, { name: G.st.def ? G.st.def.name : G.st.biome.name }); // the stage's name round its rim // its shadow on the card: it lands on it (g9u_unlock)
      const nm = document.createElement('b'), tm = document.createElement('span'); nm.textContent = key; tm.className = 'mono'; tm.textContent = fmtTime(m[idx]);
      el.append(nm, tm); mBox.append(el);
    }
  }
  // race standings
  if (RIV.list.length) {
    rivalsProjectTimes();
    const sd = rivalsStandings(), box = $('resRace'); box.innerHTML = ''; box.hidden = false;
    sd.forEach((e, i) => { const a = document.createElement('span'); a.textContent = `${i + 1} · ${e.name}${e.r && e.r.projected ? ' (still running)' : ''}`; if (e.me) a.className = 'me'; const b = document.createElement('span'); b.className = 'mono' + (e.me ? ' me' : ''); b.textContent = fmtTime(e.time); box.append(a, b); });
  } else $('resRace').hidden = true;
  $('resTitle').textContent = G.pen.rec === 0 && G.pen.cuts === 0 ? 'Clean run' : G.pen.rec ? 'Survived it' : 'Stage complete';
  $('resKicker').textContent = G.st.def ? `${G.st.def.name} · ${CARS[G.carKey].name}` : `${G.st.biome.name} · seed ${G.opts.seed} · ${CARS[G.carKey].name}`;
  $('resRows').innerHTML = `<span>${G.st.loop ? 'Lap time' : 'Driving time'}</span><span class="mono">${fmtTime(G.runTime)}</span>`
    + `<span>Recoveries · ${G.pen.rec}</span><span class="mono">+${G.pen.recS.toFixed(1)} s</span>`
    + (G.pen.cuts ? `<span>Corner cuts · ${G.pen.cuts}</span><span class="mono">+${G.pen.cutS.toFixed(1)} s</span>` : '');
  $('resTotal').textContent = fmtTime(total);
  $('resBest').innerHTML = '<span class="bt">' + (isBest ? `Best: ${fmtTime(total)}<span class="nb">new best</span>` : prev == null ? 'No best yet' : 'Best: ' + fmtTime(prev)) + '</span>'; // one line with the share button (g8c_challenge) beside it; no 'ghost saved' (Hanno: not needed, and it pushed the button under)
  // the campaign (its tab only): what this run unlocked, and Next only when the next stage is open; the Daily tab has no next stage (Retry)
  const camp = !lapRace && G.sel.tab === 'campaign' && G.sel.stageId !== 'random' && G.st.def, rec = camp ? CAMP.record(G.st.def.id, total) : { lines: [], items: [] };
  const nx = camp ? CAMP.next(G.st.def.id) : null;
  $('resNext').hidden = G.sel.tab === 'daily' || (!!camp && !(nx && CAMP.unlocked(nx)));
  if (camp && !rec.why && !CAMP.beaten(G.st.def.id)) { const u = document.createElement('div'); u.className = 'unlock need'; u.textContent = `Bronze is ${fmtTime(MEDALS[G.st.def.id][2])}: beat it to unlock the next stage`; $('resBest').appendChild(u); }
  if (newGhost) ghostLoad();
  speedCamCard(); // Alpine Lift's speeding fine (c4_alpine)
  setState('results');
  RES.play(rec.items || []); // the medals thump in, then the lines, then what it unlocked (g9u_unlock)
  LAB.run('results'); // experiments (gl_lab)
  setTimeout(() => { $('resNext').focus({ preventScroll: true }); const cd = $('results').querySelector('.card'); if (cd) cd.scrollTop = 0; }, 50); // no scroll: the medals at the top are about to land; a card taller than a phone's screen opens at its top
}

/* ---------- photo mode ---------- */
const GRADES = {
  Natural: { sat: 0.92, con: 1.02, tint: [1, 1, 1], lift: [0, 0, 0], vig: 0.32, grain: 0.025 },
  'Warm print': { sat: 0.88, con: 0.98, tint: [1.08, 1.0, 0.84], lift: [0.05, 0.035, 0.01], vig: 0.48, grain: 0.05 },
  'Cold morning': { sat: 0.75, con: 1.0, tint: [0.86, 0.97, 1.14], lift: [0, 0.012, 0.05], vig: 0.3, grain: 0.025 },
  Faded: { sat: 0.7, con: 0.86, tint: [1.0, 0.99, 0.96], lift: [0.06, 0.055, 0.05], vig: 0.22, grain: 0.04 },
  Silver: { sat: 0.0, con: 1.12, tint: [1, 1, 1], lift: [0.01, 0.01, 0.01], vig: 0.45, grain: 0.05 },
};
function enterPhoto() {
  if (!['run', 'countdown', 'finish', 'title', 'paused'].includes(G.state)) return; // paused: from the pause card (touch); Exit goes back to it
  G.photo = { from: G.state, target: new THREE.Vector3(G.car.x, G.car.y + 0.8, G.car.z), yaw: G.camYaw + 0.6, pitch: 0.42, dist: 16, tod: G.todCur, grade: 'Natural', post: Object.assign({}, GFX.post), keys: {} };
  GFX.post.strength = 1.6; GFX.post.width = 0.1; G.photo.post2 = GFX.post;
  $('pfBlur').value = GFX.post.strength; $('pfFocus').value = 0.5; $('pfWidth').value = GFX.post.width; $('pfTod').value = G.todCur;
  GFX.post.focus = 0.5; $('pfBlurV').textContent = GFX.post.strength.toFixed(2);
  renderGrades(); $('photoUi').classList.remove('free'); // the drone's readout (g9f_freecam)
  setState('photo');
}
function exitPhoto() {
  const p = G.photo; if (!p) return;
  Object.assign(GFX.post, p.post); GFX.grade = Object.assign({}, GRADES.Natural);
  if (Math.abs(G.todCur - G.opts.tod) > 1e-3) applyEnv(G.opts.tod);
  G.photo = null; setState(p.from === 'title' ? 'title' : p.from);
  $('shot').hidden = true;
}
function renderGrades() {
  const box = $('pfGrades'); box.innerHTML = '';
  for (const name of Object.keys(GRADES)) {
    const b = document.createElement('button'); b.className = 'choice'; b.textContent = name; b.setAttribute('aria-pressed', String(G.photo && G.photo.grade === name));
    b.onclick = () => { G.photo.grade = name; GFX.grade = Object.assign({}, GRADES[name]); renderGrades(); };
    box.appendChild(b);
  }
}
function dataURLtoBlob(u) { const [h, d] = u.split(','); const bin = atob(d); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: 'image/png' }); }
async function savePNG() {
  updatePhotoCam(0); renderFrame(G.time);
  const url = $('gl').toDataURL('image/png');
  const name = `quiet-gravel-${G.st.biome.key}-${G.opts.seed}.png`;
  const blob = dataURLtoBlob(url);
  G.lastShot = { name, bytes: blob.size };
  if (DL) {
    try { await DL.save({ filename: name, data: blob }); popupPhoto('Saved ' + name); return; }
    catch (e) { if (e && e.code === 'declined') { popupPhoto('Not saved'); return; } }
  }
  // fallback: direct download where the page is allowed to, plus a preview to save by hand
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); } catch (e) { }
  const sh = $('shot'); sh.innerHTML = ''; sh.hidden = false;
  const fig = document.createElement('figure'), img = document.createElement('img'), cap = document.createElement('figcaption');
  img.src = url; img.alt = 'Captured frame';
  const t = document.createElement('span'); t.textContent = `${name} · if no download started, right-click the image to save it`;
  const close = document.createElement('button'); close.className = 'linkbtn'; close.textContent = 'Close'; close.onclick = () => { sh.hidden = true; };
  cap.append(t, close); fig.append(img, cap); sh.appendChild(fig);
}
function popupPhoto(t) { const el = document.createElement('div'); el.className = 'popup'; el.style.position = 'absolute'; el.style.right = '28px'; el.style.bottom = '28px'; el.textContent = t; $('photoUi').appendChild(el); setTimeout(() => el.remove(), 1700); }
function updatePhotoCam(dt) {
  if (G.photo.free) { FREECAM.cam(dt); return; } // the drone (g9f_freecam)
  const p = G.photo, k = p.keys, sp = 12 * dt;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  if (k.KeyW || k.ArrowUp) { p.target.x += fx * sp; p.target.z += fz * sp; }
  if (k.KeyS || k.ArrowDown) { p.target.x -= fx * sp; p.target.z -= fz * sp; }
  if (k.KeyA || k.ArrowLeft) { p.target.x += fz * sp; p.target.z -= fx * sp; }
  if (k.KeyD || k.ArrowRight) { p.target.x -= fz * sp; p.target.z += fx * sp; }
  if (k.KeyQ) p.target.y -= sp * 0.6; if (k.KeyE) p.target.y += sp * 0.6;
  const dx = p.target.x - G.car.x, dz = p.target.z - G.car.z, d = Math.hypot(dx, dz);
  if (d > 60) { p.target.x = G.car.x + dx / d * 60; p.target.z = G.car.z + dz / d * 60; }
  const gmin = G.st.terrainAt(p.target.x, p.target.z) + 0.2; if (p.target.y < gmin) p.target.y = gmin;
  const cam = GFX.cam, cp = Math.cos(p.pitch);
  cam.position.set(p.target.x - fx * cp * p.dist, p.target.y + Math.sin(p.pitch) * p.dist, p.target.z - fz * cp * p.dist);
  const g = G.st.terrainAt(cam.position.x, cam.position.z) + 0.4; if (cam.position.y < g) cam.position.y = g;
  cam.fov = 30; cam.updateProjectionMatrix(); cam.lookAt(p.target);
}

/* ---------- cameras ---------- */
const _v = new THREE.Vector3();
function updateGameCam(dt, pose) {
  if (flightCam()) return; // carried by helicopter: three shots (c4_alpine)
  const c = G.car, sp = c.speed();
  const vf = c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
  let dy = sp > 3 && vf > -1 ? Math.atan2(c.vx, c.vz) : pose.yaw;
  if (vf < -1) dy = pose.yaw;
  const TV = TUNE.v;
  G.camYaw += wrapA(dy - G.camYaw) * (1 - Math.exp(-dt * TV.camYawSmooth));
  const lead = clamp(sp * TV.camLead, 0, TV.camLeadMax);
  const hx = sp > 1 ? c.vx / sp : Math.sin(pose.yaw), hz = sp > 1 ? c.vz / sp : Math.cos(pose.yaw);
  _v.set(pose.x + hx * lead, pose.y + TV.camLift, pose.z + hz * lead);
  // a landmark a stage wants seen (st.camLooks: { s0, s1, x, y, z, k, dist, pitch }): over that stretch of road the
  // camera aims part way at it, pulls back and drops lower, easing in and out over 30 m
  let lw = 0, look = null; const pr = c.prog;
  if (G.st.camLooks && pr) for (const L of G.st.camLooks) { const w = smoothstep(L.s0, L.s0 + 30, pr.s) * (1 - smoothstep(L.s1 - 30, L.s1, pr.s)); if (w > lw) { lw = w; look = L; } }
  G.camLook = damp(G.camLook || 0, lw, 1.6, dt); if (look) G.camLookL = look; const lk = G.camLookL, lkw = lk ? G.camLook * lk.k : 0;
  if (lkw > 0.001) _v.set(lerp(_v.x, lk.x, lkw), lerp(_v.y, lk.y, lkw), lerp(_v.z, lk.z, lkw));
  G.camT.x = damp(G.camT.x, _v.x, TV.camSmooth, dt); G.camT.z = damp(G.camT.z, _v.z, TV.camSmooth, dt); G.camT.y = damp(G.camT.y, _v.y, TV.camSmoothY, dt);
  const dist = TV.camDist + clamp(sp, 0, 45) * TV.camZoom + (lk ? G.camLook * lk.dist : 0), pitch = TV.camPitch + (lk ? G.camLook * lk.pitch : 0);
  G.camDist = damp(G.camDist || dist, dist, TV.camDistSmooth, dt);
  const cam = GFX.cam, cp = Math.cos(pitch) * G.camDist;
  cam.position.set(G.camT.x - Math.sin(G.camYaw) * cp, G.camT.y + Math.sin(pitch) * G.camDist, G.camT.z - Math.cos(G.camYaw) * cp);
  if (G.shake > 0) { const sk = G.shake * TV.shakeMul; cam.position.x += (Math.random() - 0.5) * sk; cam.position.y += (Math.random() - 0.5) * sk; G.shake = Math.max(0, G.shake - dt * 2.5); }
  if (cam.fov !== TV.fov && GFX.dust) GFX.dust.material.uniforms.uScale.value = (GFX.H || 600) / (2 * Math.tan(THREE.MathUtils.degToRad(TV.fov) / 2));
  cam.fov = TV.fov; cam.updateProjectionMatrix();
  cam.lookAt(G.camT);
}
function updateTitleCam(dt) {
  const st = G.st, i = Math.min(st.N - 1, st.startIdx + 2);
  G.orbit = (G.orbit || 0) + dt * 0.05;
  const tx = st.X[i], tz = st.Z[i], ty = st.Y[i];
  const cam = GFX.cam, R = 92;
  cam.position.set(tx + Math.sin(G.orbit) * R * 0.62, ty + 60, tz + Math.cos(G.orbit) * R * 0.62);
  cam.fov = 30; cam.updateProjectionMatrix(); cam.lookAt(tx, ty, tz);
  G.camT.set(tx, ty, tz);
}
const COL_H = { tree: 7.5, house: 6.5, rock: 1.6, wall: 1.1, pole: 7.5, logs: 1.6 };
function losBlocked(ax, ay, az, bx, by, bz) {
  let hits = 0;
  for (let k = 1; k < 12; k++) {
    const t = k / 12, qx = lerp(ax, bx, t), qy = lerp(ay, by, t), qz = lerp(az, bz, t);
    for (const c of G.W.colliders.query(qx, qz, 4, [])) {
      const h = (COL_H[c.kind] || 2) + G.st.terrainAt(c.x, c.z);
      if (qy > h) continue;
      if (c.t === 'c') { if (Math.hypot(c.x - qx, c.z - qz) < (c.kind === 'tree' ? 2.4 : c.r + 0.4)) hits++; }
      else { const dx = qx - c.x, dz = qz - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx + 0.3 && Math.abs(lz) < c.hz + 0.3) hits++; }
    }
    if (qy < G.st.terrainAt(qx, qz)) hits++;
  }
  return hits;
}
function orbitPos(shot, a, p, u) { return shot === 1 ? [p.x + Math.sin(a) * 8.5, p.y + 1.6, p.z + Math.cos(a) * 8.5] : [p.x + Math.sin(a) * 12, p.y + 14 - (u - 0.78) * 12, p.z + Math.cos(a) * 12]; }
function updateReplayCam(dt, fr) {
  const rp = G.rp, cam = GFX.cam, u = rp.f / Math.max(1, rp.n - 1);
  const p = _v.set(fr[0], fr[1] + 0.7, fr[2]);
  let shot = u < 0.45 ? 0 : u < 0.78 ? 1 : 2;
  if (shot !== 0 && rp.pickedFor !== shot) {
    // choose the orbit start angle whose sweep keeps the clearest view of the car
    rp.pickedFor = shot; let best = 0, bestH = 1e9;
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; let h = 0; for (let s = 0; s < 4; s++) { const [x, y, z] = orbitPos(shot, a + (shot === 1 ? 1 : -1) * s * 0.5, p, u); h += losBlocked(x, y, z, p.x, p.y, p.z); } if (h < bestH) { bestH = h; best = a; } }
    rp.aShot = best; rp.tShot = rp.t;
  }
  if (shot === 0) { cam.position.copy(rp.track); cam.fov = 24; }
  else { const a = rp.aShot + (shot === 1 ? 1 : -1) * (rp.t - rp.tShot) * (shot === 1 ? 0.4 : 0.2); const [x, y, z] = orbitPos(shot, a, p, u); cam.position.set(x, y, z); cam.fov = shot === 1 ? 34 : 30; }
  const g = G.st.terrainAt(cam.position.x, cam.position.z) + 0.6; if (cam.position.y < g) cam.position.y = g;
  cam.updateProjectionMatrix(); cam.lookAt(p);
  rp.shot = shot;
  return shot;
}

/* ---------- visuals per frame ---------- */
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
function poseCar(pose) {
  const cm = G.carMesh;
  cm.root.visible = !(G.safeT > 0 && G.state === 'run' && (G.time * 8) % 1 < 0.3); // blinks while movers can't touch it (safeSpot)
  cm.root.position.set(pose.x, pose.y - TUT.sink, pose.z); // TUT.sink: in the tutorial's mud
  _e.set(pose.pitch, pose.yaw, pose.roll, 'YXZ'); cm.root.rotation.copy(_e);
  cm.body.position.y = pose.susp * 0.6;
  cm.pivots.forEach(pv => { pv.rotation.y = pose.steer; });
  cm.wheels.forEach(w => { w.rotation.x = pose.wheel; });
  const nf = GFX.nightF;
  cm.mHead.emissiveIntensity = nf * 1.4;
  cm.mTail.emissiveIntensity = nf * 0.9 + pose.brake * 1.2;
  cm.headGlow.forEach((s, i) => { s.material.opacity = nf * (i === 2 ? 0.35 : 0.8); });
  cm.tailGlow.forEach(s => { s.material.opacity = nf * 0.7 + pose.brake * (0.35 + nf * 0.5); });
  cm.lights.forEach(l => { l.intensity = nf * 3.4; l.visible = nf > 0.02; });
  // blob shadow
  const g = G.st.heightAt(pose.x, pose.z, RV.on ? pose.hint : G.car.hint);
  const hgt = Math.max(0, pose.y - g);
  GFX.blob.position.set(pose.x, g + 0.05, pose.z);
  GFX.blob.rotation.y = pose.yaw;
  const shrink = 1 - Math.min(hgt, 4) * 0.09;
  GFX.blob.scale.set(2.8 * shrink, 1, 5.0 * shrink);
  GFX.blob.material.opacity = clamp(0.55 + hgt * 0.22, 0.45, 1) * (1 - nf * 0.4);
}
const _dc = new THREE.Color();
function emitCarFx(dt) {
  const c = G.car, sp = c.speed(); if (!c.grounded || c.tumble) { breakSkid(); return; }
  const B = G.st.biome, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  const slip = Math.abs(c.slipR || 0) + Math.abs(c.beta || 0) * 0.4 + (c.spin ? 0.35 : 0) + (c.hb && sp > 3 ? 0.3 : 0);
  const surf = c.surface, loose = surf !== 'tarmac';
  let rate = 0, color = B.dust, grav = 0, alpha = 0.3, s1 = 4.2;
  const wet = G.opts.weather === 'rain';
  if (loose && sp > 3) { rate = sp * 1.0 + slip * 55; if (surf === 'snow') { color = '#f3f6f7'; s1 = 3.4; alpha = 0.24; } else if (surf === 'mud') { color = '#6f5a45'; grav = 7; alpha = 0.5; s1 = 1.4; rate *= 0.6; } else if (surf === 'off') { color = B.key === 'taiga' ? '#f3f6f7' : B.key === 'vale' ? '#6f6648' : B.dust; } if (wet && surf !== 'mud') { alpha *= 0.45; } }
  else if (!loose && slip > 0.28 && sp > 4) { rate = slip * 40; color = '#d9d6d0'; alpha = 0.22; s1 = 3.6; }
  const nf = GFX.nightF;
  _dc.copy(col(color)).multiplyScalar(lerp(1, 0.25, nf));
  G.dustAcc = (G.dustAcc || 0) + rate * TUNE.v.dustMul * dt;
  while (G.dustAcc >= 1) {
    G.dustAcc -= 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const wx = c.x - sn * 1.5 - cs * 0.85 * side, wz = c.z - cs * 1.5 + sn * 0.85 * side;
    if (grav) emitDust(wx, c.y + 0.25, wz, -c.vx * 0.2 + (Math.random() - 0.5) * 2, 2 + Math.random() * 2.5, -c.vz * 0.2 + (Math.random() - 0.5) * 2, 0.35, s1, 0.7, alpha, _dc, grav);
    else emitDust(wx, c.y + 0.3, wz, -c.vx * 0.12 + (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.9, -c.vz * 0.12 + (Math.random() - 0.5) * 1.4, 0.9, s1, 1.6 + Math.random() * 1.2, alpha, _dc, 0);
  }
  // skid marks from the rear wheels
  if (skidding(c, sp)) skidPair(c.x, c.z, c.yaw, c.hint);
  else breakSkid();
}
// a car leaves skid marks now (the replay records it for its own: RV.sample)
function skidding(c, sp) { return (Math.abs(c.slipR || 0) > 0.15 || (c.hb && sp > 3) || c.spin) && sp > 2; }
// the two rear wheels' marks of a car at x, z, yaw; Lw: where its marks ended (addSkid)
function skidPair(x, z, yaw, hint, Lw) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  for (const side of [1, -1]) { const wx = x - sn * 1.3 - cs * 0.86 * side, wz = z - cs * 1.3 + sn * 0.86 * side; addSkid(side > 0 ? 0 : 1, wx, G.st.heightAt(wx, wz, hint), wz, Lw); }
}
function burst(n, sp) {
  const c = G.car, B = G.st.biome;
  _dc.copy(col(c.surface === 'snow' || B.key === 'taiga' ? '#f3f6f7' : B.dust)).multiplyScalar(lerp(1, 0.25, GFX.nightF));
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU; emitDust(c.x + Math.cos(a) * 1.2, c.y + 0.2, c.z + Math.sin(a) * 2, Math.cos(a) * sp * 3, 0.8, Math.sin(a) * sp * 3, 1.2, 5, 1.8, 0.35, _dc); }
}

/* ---------- main loop ---------- */
function physicsStep() {
  G.labBoost = 0; G.labSurf = null; G.labLean = 0; LAB.run('step'); // experiments, before the car moves; they set these afresh each step (gl_lab)
  const c = G.car, st = G.st;
  if (G.state === 'run' && G.stepN % 30 === 0) medalWatch(); // on changed settings or weather the run doesn't count (g4_extras)
  TRAFFIC.step(); // the traffic's clock (g9t_traffic)
  G.prev.x = c.x; G.prev.y = c.y; G.prev.z = c.z; G.prev.yaw = c.yaw;
  if (G.lift && G.state === 'run') { CRANE.step(); G.stepN++; if (G.stepN % 2 === 0) record(); return; }
  if (G.fly && G.state === 'run') { G.runTime += DT; ghostRecStep(); rivalsStep(); if (!flightCarry(c, G.fly)) { G.progIdx = c.hint; G.fly = null; } G.stepN++; if (G.stepN % 2 === 0) record(); return; } // carried by helicopter (c4_alpine)
  if (G.state === 'crash') {
    if (c.stepTumble(DT, st, EV) || mdCrashOver()) { if (G.stepN % 2 === 0) record(); if (mdParty()) endReplay(); else startReplay(); return; } // Meltdown: no replay, straight back on the course (c9_meltdown)
  } else {
    const live = G.state === 'run';
    const inp = live || G.state === 'countdown' ? TUT.active() && live ? TUT.assist(G.input) : G.input : {};
    if (live && !G.inputOff && REAL.off(G.input)) G.inputOff = true; // input from anywhere but your keyboard, pad or screen: the run doesn't count (REAL)
    if (G.state === 'countdown' && G.flyV) flyPose(c, st); // a flying start: rolling up to the line until GO
    else if (!(G.state === 'countdown' && heliStartOf(st))) c.step(DT, inp, st, G.W, { weather: G.opts.weather, frozen: G.state === 'countdown', autoBrake: G.state === 'finish', vmax: skiGate(c, st), boost: G.labBoost, surf: G.labSurf, lean: G.labLean }, EV); // a helicopter start: hanging still until GO
    LAB.run('after'); // experiments, once the car has moved (gl_lab)
    if (G.W.nets && (live || G.state === 'finish')) netCatch(c, G.W.nets, DT); // Alpine Lift's safety nets (c4_alpine)
    if (live) {
      if (TUT.active()) { TUT.hpLead(); TUT.bog(); } // the tutorial's mud (g9x_tutorial)
      G.runTime += DT; if (G.safeT > 0) G.safeT -= DT; // just back on the road: movers can't touch the car yet (safeSpot)
      const p = c.prog;
      // on a drawn map's shortcut, progress runs along the main line between its two ends: no corner-cut penalty
      const side = st.sideRoadAt && !st.loop ? st.sideRoadAt(c.x, c.z, 3) : null;
      if (!st.loop) goalStep(p);
      const pi = p && !st.loop && !G.goal ? Math.min(p.i, st.finishIdx - 1) : p ? p.i : 0; // no progress past the line until you have driven through it
      if (st.loop) lapStep(p);
      else if (side && side.main != null) { G.progIdx = Math.max(G.progIdx, side.main); cutStep(side.main, true, null); } // (a city map's streets are road too, but no shortcut: main null)
      else {
        if (p) cutStep(pi, Math.abs(p.lat) < roadHalf(st, p.i) + 3, p);
        if (p && pi >= G.progIdx - 30 && (pi <= G.progIdx + 8 || Math.abs(p.lat) < st.half + 3)) G.progIdx = Math.max(G.progIdx, pi);
      }
      if (G.goal && G.cut && G.cut.off) cutStep(st.finishIdx, true, p); // the line counts out to +8 m, a cut closes at +3: one still open at the line is judged here
      if (st.loops.length) loopsCheck();
      if (st.flyIdx >= 0 && !G.fly && !G.flown) { G.fly = flightCheck(c); if (G.fly) G.flown = true; } // into a helicopter's cage
      skiJumpMeasure(c); // a ski jump's distance (c4_alpine)
      while (G.cps && G.cpNext < G.cps.length && G.progIdx >= G.cps[G.cpNext]) { checkpoint(G.cpNext); G.cpNext++; }
      rivalsStep(); if (RIV.list.length) carsCollide();
      cliffCheck(); canyonCheck(); trainCheck(); worksCheck(); ghostRecStep(); if (G.state === 'run') waterStep(DT);
      wrongWayStep(p);
      if (G.state === 'run') TRAFFIC.live(); // the highway: the traffic, the time limit (g9t_traffic)
      if (G.goal) G.progIdx = Math.max(G.progIdx, st.finishIdx);
      if (!st.loop && G.goal) finish();
      // off course / stuck
      const lat = side ? 0 : p ? Math.abs(p.lat) : 99;
      if (lat > 24) { G.offT += DT; if (G.offT > 0.5 && G.msgT <= 0) showMsg(G.touchUI ? 'Off course · tap Reset' : 'Off course · press T for the road', 0.6); offCourse(st, c, p, lat); }
      else G.offT = 0;
      if (c.speed() < 1.2 && (G.input.up || G.input.down || !c.onRoad)) { G.stuckT += DT; if (G.stuckT > 3 && G.msgT <= 0) showMsg(G.touchUI ? 'Stuck? Tap Reset' : 'Stuck? Press T for the road', 0.6); } else G.stuckT = 0;
    }
    LEAP.step(c); // the jump counter (g4_extras)
  }
  G.stepN++;
  if (G.stepN % 2 === 0) record();
}
/* ---------- wrong way: driving back along the road shows a banner ----------
   On the road (or near it), faster than WRONG.v m/s, with the velocity more than about 110° off the road's direction
   for WRONG.on s, #wrongWay shows; it goes once the car has run the right way for a moment (G.wrongT back to 0). Below
   WRONG.v nothing changes, so a car stopped facing back keeps it until it turns. Not on the highway (its oncoming lanes
   are the road), in the tutorial, or while a helicopter or the crane carries the car. Looks only: nothing on the clock. */
const WRONG = { v: 5, cos: -0.35, on: 0.8 };
function wrongWayStep(p) {
  const c = G.car, st = G.st, sp = c.speed();
  if (!p || TRAFFIC.active() || TUT.active() || G.fly || G.lift || Math.abs(p.lat) > roadHalf(st, p.i) + 12) { G.wrongT = 0; G.wrongOn = false; return; }
  if (sp < WRONG.v) return;
  const i = clamp(Math.round(p.i), 0, st.N - 2); if (i === st.flyIdx) return;
  const dx = st.X[i + 1] - st.X[i], dz = st.Z[i + 1] - st.Z[i], d = Math.hypot(dx, dz) || 1;
  const bad = (c.vx * dx + c.vz * dz) / (sp * d) < WRONG.cos;
  G.wrongT = bad ? Math.min(G.wrongT + DT, WRONG.on + 0.4) : Math.max(G.wrongT - 3 * DT, 0); // gone about 0.4 s after turning round
  G.wrongOn = G.wrongOn ? G.wrongT > 0 : G.wrongT > WRONG.on;
}
/* ---------- the finish: only through the line, forwards ----------
   The road runs on past the line, so arriving on it from the side or from behind would otherwise count. G.goal is set
   only when the car crosses finishIdx going forwards in one small step, within the line's width: the road's half-width
   + 8 m, or a drawn map's gate (gen.at.finishGate, half its width, in the middle of a wide finish). Past the line any
   other way, the car is told to drive back through it. */
function roadHalf(st, i) { return st.edge ? st.edge(Math.round(i)) : st.half; } // the drivable half-width at sample i
function goalStep(p) {
  const st = G.st, f = st.finishIdx;
  if (!p || G.goal) return;
  const gate = st.P.at && st.P.at.finishGate, w = gate || roadHalf(st, f) + 8;
  if (G.goalI != null && G.goalI < f && p.i >= f && p.i - G.goalI < 12 && Math.abs(p.lat) < w) G.goal = true;
  else if (p.i >= f && Math.abs(p.lat) < roadHalf(st, p.i) + 8 && G.runTime - (G.goalNag || -9) > 4) { // past it but never through it
    G.goalNag = G.runTime; showMsg(gate ? 'Missed the finish · drive back through the gate' : 'Missed the finish · drive back through the line', 3); AU.beep(330, 0.25, 0.1);
  }
  G.goalI = p.i;
}
/* ---------- corner cuts: the inside line, and what a trip off the road skipped ----------
   Every trip off the road (more than 3 m beyond its edge) is followed from where the car left the road to where it comes
   back on it, and it is a corner cut if either:
   - it crossed the inside line: on the inside of a bend (the road turning towards the car by more than CORNER.turn over
     CORNER.win samples either side), CORNER.line metres beyond the road's edge; or
   - it skipped road: the car's path off the road is more than CORNER.tol metres shorter than the shortest line from where
     it left to where it came back that stays within CORNER.line of the road on both sides (cutFair, a taut string). That
     catches a cut the inside line can't see: off the outside of a hairpin and across to the road after the next one
     (Hairpin Ladder, 2026-12-05: four of those saved 92-129 m each and cost nothing).
   Hugging the inside short of the line, running wide, or off the road beside a straight cost nothing: none of them is
   shorter than that fair line. A cut costs a flat CORNER.pen seconds; one that saved more than CORNER.big metres of road
   is a shortcut and costs CORNER.bigPen (Hanno, 2026-12-08: a small accidental cut 5 s, cutting the road plainly not
   worth it; a price worked out from the metres saved came to 2 s for some cuts, and missed what skipping hairpins saves:
   no braking). Measured on every stage: hugging every bend 5.5 m past the edge saves at most 5 m a cut, 8 m past it at
   most 14 m; straight across a hairpin from 20 m before it to 20 m after saves 19-44 m.
   Off course: more than CORNER.far metres from the edge of any stretch of road (roadGap), the crane lifts the car back
   to where it left the road, on the clock (offCourse). Olive Terraces' leader drove 830 m of the stage cross-country, up
   to 62 m from any road; no other leader's run ever went further than 17 m.
   On a circuit a cut makes the lap invalid instead. Fixed numbers, not settings: they count on the clock. */
const CORNER = { line: 5, turn: 0.26, win: 8, tol: 8, pen: 5, big: 15, bigPen: 30, far: 30 };
function cutIdx(st, u) { const N1 = st.N - 1; return st.loop ? ((u % N1) + N1) % N1 : clamp(u, 0, st.N - 1); }
// how tight the road is round sample i, 0..1 (the misfires, AU.popStep): how far it turns from TIGHT.back samples behind
// to TIGHT.ahead ahead (so lifting off for a hairpin counts), nothing under a0 degrees, a hairpin from a1
const TIGHT = { back: 8, ahead: 20, a0: 45, a1: 120 };
function roadTight(st, i) {
  if (!st || !st.H || !(i >= 0)) return 0;
  let t = 0;
  for (let u = i - TIGHT.back; u < i + TIGHT.ahead; u++) { const a = cutIdx(st, u), b = cutIdx(st, u + 1); if (b === a + 1 && a !== st.flyIdx) t += wrapA(st.H[b] - st.H[a]); }
  return clamp((Math.abs(t) * 180 / Math.PI - TIGHT.a0) / (TIGHT.a1 - TIGHT.a0), 0, 1);
}
// how far the road turns towards side s (+1 / -1, the sign of lat) around sample i
function cutTurn(st, i, s) {
  let t = 0;
  for (let u = i - CORNER.win; u < i + CORNER.win; u++) { const a = cutIdx(st, u), b = cutIdx(st, u + 1); if (b === a + 1 && a !== st.flyIdx) t += wrapA(st.H[b] - st.H[a]); }
  return s * t;
}
// the shortest line from sample a (lateral la) to sample b (lb) within the road's edge + CORNER.line either side
function cutFair(st, a, b, la, lb) {
  const n = b - a; if (n < 1) return 0;
  const I = [], W = [], l = new Float64Array(n + 1);
  for (let j = 0; j <= n; j++) { I.push(cutIdx(st, a + j)); W.push(roadHalf(st, I[j]) + CORNER.line); }
  l[0] = clamp(la, -W[0], W[0]); l[n] = clamp(lb, -W[n], W[n]);
  for (let j = 1; j < n; j++) l[j] = l[0] + (l[n] - l[0]) * j / n;
  const px = (j) => st.X[I[j]] + Math.cos(st.H[I[j]]) * l[j], pz = (j) => st.Z[I[j]] - Math.sin(st.H[I[j]]) * l[j];
  for (let it = 0; it < 300; it++) for (let j = 1; j < n; j++) { // each point onto the straight line between its neighbours, held inside the lines
    const i = I[j], mx = (px(j - 1) + px(j + 1)) / 2, mz = (pz(j - 1) + pz(j + 1)) / 2;
    l[j] = clamp((mx - st.X[i]) * Math.cos(st.H[i]) - (mz - st.Z[i]) * Math.sin(st.H[i]), -W[j], W[j]);
  }
  let L = 0; for (let j = 0; j < n; j++) L += Math.hypot(px(j + 1) - px(j), pz(j + 1) - pz(j));
  return L;
}
// called every live step with the car's place along the road (unwrapped on a circuit), whether it is on the road, and
// its projection onto the road (null on a shortcut)
// how far (m) a point is from the edge of the nearest stretch of road, anywhere on the stage
function roadGap(st, x, z) { let d = 1e9; for (let i = 0; i < st.N; i++) { const e = Math.hypot(st.X[i] - x, st.Z[i] - z) - roadHalf(st, i); if (e < d) d = e; } return d; }
// off course (CORNER.far from every road): the crane takes the car back to where it left the road; the clock runs on
function offCourse(st, c, p, lat) {
  if (G.lift || G.fly || (p && lat - roadHalf(st, p.i) <= CORNER.far) || roadGap(st, c.x, c.z) <= CORNER.far) return; // (the stretch it is on is near: no need to look at every other)
  resetToRoad(G.cut ? G.cut.i : null); showMsg('Off course · back to where you left the road', 2.5); AU.beep(330, 0.25, 0.1);
}
function cutStep(i, on, p) {
  const st = G.st, c = G.car;
  if (G.fly || G.lift) { G.cut = null; return; } // carried: a helicopter or the crane
  if (!on) {
    if (!G.cut) return; // never on the road since the last reset: nothing to measure from
    const k = G.cut; k.path += Math.hypot(c.x - k.x, c.z - k.z); k.x = c.x; k.z = c.z; k.off = true;
    if (p && !k.over && Math.abs(p.lat) - roadHalf(st, p.i) > CORNER.line && cutTurn(st, p.i, Math.sign(p.lat)) > CORNER.turn) k.over = true;
    return;
  }
  const k = G.cut, lat = p ? p.lat : 0;
  if (k && k.off && i - k.i > 1) {
    const path = k.path + Math.hypot(c.x - k.x, c.z - k.z), saved = Math.max(0, cutFair(st, k.i, i, k.lat, lat) - path);
    const loopSkip = st.loops.some((lp, n) => k.i < lp.b + 4 && i > lp.t0 && !G.loopSeen[n]); // loopsCheck's to punish
    if ((k.over || saved > CORNER.tol) && !loopSkip) {
      if (st.loop) { if (G.lapValid) { G.lapValid = false; popup('Lap invalid · corner cut'); AU.beep(330, 0.25, 0.1); } }
      else {
        const t = saved > CORNER.big ? CORNER.bigPen : CORNER.pen;
        G.pen.cuts++; G.pen.cutS += t; penPop(saved > CORNER.big ? 'Shortcut' : 'Corner cut', t); AU.beep(330, 0.25, 0.1);
      }
    }
  }
  G.cut = { i, lat, x: c.x, z: c.z, path: 0, off: false, over: false };
}
/* ---------- circuit laps: progress runs on past the end of the loop (G.progIdx counts whole laps of N-1 samples) ---------- */
function lapStep(p) {
  const st = G.st, N1 = st.N - 1;
  if (p) {
    let u = p.i + Math.floor(G.progIdx / N1) * N1;
    if (u < G.progIdx - N1 / 2) u += N1; else if (u > G.progIdx + N1 / 2) u -= N1;
    cutStep(u, Math.abs(p.lat) < roadHalf(st, p.i) + 3, p);
    if (Math.abs(p.lat) < st.half + 8 && u >= G.progIdx - 30) G.progIdx = Math.max(G.progIdx, u);
  }
  if (G.progIdx >= st.startIdx + (G.lap + 1) * N1) lapDone();
}
function lapDone() {
  if (campLap()) { // the campaign's one lap: the run ends here and showResults keeps its time like any stage's (a cut lap doesn't count)
    if (G.state !== 'run') return;
    G.lap++; if (!G.lapValid) G.medalOff = LAP_OFF; return finish();
  }
  const t = G.runTime - G.lapStart, first = G.lap === 0, off = medalWatch();
  G.lap++; G.lapStart = G.runTime; G.noteIdx = 0;
  G.lastLap = G.lapValid ? t : null; lastSet(lastKey(), t, off || !G.lapValid);
  if (G.lapValid && G.st.def) { const rec = CAMP.record(G.st.def.id, t); if (!off) medalNote(bestKey(), t); if (off) setTimeout(() => popup(medalMsg(off)), 1800); rec.lines.forEach((u, k) => setTimeout(() => popup(u), 1800 + k * 1700)); }
  if (G.lapValid && !off && (G.bestLap == null || t < G.bestLap)) {
    G.bestLap = t; { const raw = store.get(bestKey(), null); if (raw == null || t < raw) store.set(bestKey(), t); }
    popup(`Best lap · ${fmtTime(t)}`); AU.beep(1175, 0.2, 0.1);
  } else popup(G.lapValid ? `Lap · ${fmtTime(t)}${G.bestLap != null ? ` (+${(t - G.bestLap).toFixed(2)})` : ''}` : `Lap · ${fmtTime(t)} · not counted`);
  G.lapValid = true; G.medalOff = '';
  if (typeof MP !== 'undefined' && MP.lapsOf() && G.lap >= MP.lapsOf() && G.state === 'run') finish(); // an online race on a circuit ends after its laps, as a stage at its line (g7_multi)
}
function resetToRoad(at) {
  if (G.state !== 'run' || G.lift || G.fly) return; // not while a helicopter carries you
  TUT.unstick(); CRANE.start(at); // g4_extras: a crane lifts the car back onto the road (CRANE_T seconds on the clock); at: that road sample (off course)
}
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && Array.from(pads).find(p => p && p.connected);
  if (!gp) { if (G.padOn) { G.padOn = false; G.padLive = false; G.input = {}; REAL.clear(); } return; }
  const ax = gp.axes[0] || 0, rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0;
  const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const dz = TUNE.v.padDead, active = Math.abs(ax) > dz || rt > 0.05 || lt > 0.05 || btn(0) || btn(1) || btn(2) || btn(3) || btn(9);
  // the pad drives only while it gives input; let go, it releases what it held once and the keyboard has the car again
  if (!active && !G.padLive) return;
  G.padOn = true; G.padLive = active; // padOn: a pad is in use (the tutorial names its buttons)
  const st = Math.abs(ax) > dz ? -Math.sign(ax) * (Math.abs(ax) - dz) / (1 - dz) : 0;
  G.input = active ? { steerAbs: st, up: rt > 0.05, thrAbs: rt, down: lt > 0.05, brkAbs: lt, hb: btn(0) || btn(2) } : {}; REAL.set(G.input, REAL.pad());
  const edge = (i, f) => { const was = G.padPrev && G.padPrev[i]; if (btn(i) && !was) f(); };
  edge(3, () => { if (G.state === 'run') resetToRoad(); });
  edge(9, () => { if (G.state === 'title') { if (TUT.touring || TUT.choosing) TUT.ok(); else titleStart(); } else if (G.state === 'results') nextStage(); else if (G.state === 'replay') endReplay(); });
  edge(0, () => TUT.ok()); // the first choice, the tour, or a lesson that is only to read (g9x_tutorial)
  edge(1, () => { if (G.state === 'replay') endReplay(); });
  G.padPrev = gp.buttons.map(b => b.pressed);
}
/* ---------- auto resolution: below 50 fps for a while, render fewer pixels; back up once 60 holds ----------
   The GPU cost is almost all per-pixel, so this is the lever that works. Never above the Resolution limit setting.
   A frame rate held down by the browser (Chrome's Energy Saver holds 30 fps, as does a low power mode) doesn't rise with
   fewer pixels: if PR_STEPS drops haven't raised it by PR_GAIN, the resolution goes back up and stays, for as long as the
   rate stays about there (G.prCap). */
const PR_STEPS = 3, PR_GAIN = 1.1;
// once per page load: the frame rate is held down, and what usually does it (nothing a page can read says so itself)
function powerHint(fps) {
  if (G.powerHinted || TUT.active()) return; G.powerHinted = true; // never over the tutorial's cards: on the next stage
  const el = $('powerHint'); el.querySelector('b').textContent = `Held at ${Math.round(fps)} fps`;
  el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 8000);
}
function autoResolution() {
  const lim = TUNE.v.pixelRatio, now = G.time;
  if (!TUNE.v.autoRes) { G.prProbe = null; G.prCap = 0; if (GFX.autoPR) { GFX.autoPR = 0; resizeRenderer(); } return; }
  if (!['run', 'countdown', 'finish', 'replay'].includes(G.state)) return; // the replay too: the leader's, opened from the title, never had a drive to set it
  // what is drawn: the limit can be above the screen's own pixels, and a drop up there changes nothing
  const top = Math.min(lim, window.devicePixelRatio || 1), cur = Math.min(GFX.autoPR || top, top);
  if (G.prCap && (G.fps > G.prCap * 1.15 || G.fps < G.prCap * 0.85)) G.prCap = 0; // the rate moved: not that cap any more
  if (G.prCap) powerHint(G.prCap);
  if (G.fps < 50) { G.lowT = (G.lowT || 0) + 0.5; G.highT = 0; } else if (G.fps > 58.5) { G.highT = (G.highT || 0) + 0.5; G.lowT = 0; G.prProbe = null; } else { G.lowT = 0; G.highT = 0; }
  if (G.lowT >= 1.5 && !G.prCap) {
    G.lowT = 0;
    const p = G.prProbe || (G.prProbe = { pr: cur, fps: G.fps, n: 0 });
    if (p.n >= PR_STEPS || cur <= 0.8) {
      if (p.n && G.fps < p.fps * PR_GAIN) { G.prCap = G.fps; G.prProbe = null; GFX.autoPR = p.pr; resizeRenderer(); powerHint(G.fps); return; }
      G.prProbe = { pr: cur, fps: G.fps, n: 0 }; // it helped: go on from here
    }
    if (cur > 0.8) { G.prProbe.n++; GFX.autoPR = Math.max(0.8, cur - 0.15); G.prDropAt = now; resizeRenderer(); }
  } else if (G.highT >= 6 && cur < top - 0.01 && now - (G.prDropAt || -99) > 20) { GFX.autoPR = Math.min(top, cur + 0.1); G.highT = 0; resizeRenderer(); }
}
function loop(now) {
  requestAnimationFrame(loop);
  pollPad();
  let dt = (now - G.last) / 1000; if (!(dt > 0)) dt = 1 / 60; dt = Math.min(dt, 0.1); G.last = now; G.time += dt * TUT.k; // TUT.k: slow motion in the tutorial's lessons (g9x_tutorial)
 
  G.frames++; G.fpsT += dt; if (G.fpsT > 0.5) { G.fps = G.frames / G.fpsT; G.frames = 0; G.fpsT = 0; if (TUNE.v.showFps) $('fps').textContent = `${Math.round(G.fps)} fps${GFX.autoPR && GFX.autoPR < TUNE.v.pixelRatio - 0.01 ? ' · ' + GFX.autoPR.toFixed(1) + '×' : ''}`; autoResolution(); }
  if (!G.st) return;
  LAB.run('frame', dt); // experiments, each frame (gl_lab)
  if (G.state === 'title') SCARD.frame(now); // the picked stage's card plays
  if (window.innerWidth !== G.lastW || window.innerHeight !== G.lastH) { G.lastW = window.innerWidth; G.lastH = window.innerHeight; if (G.lastW > 0 && G.lastH > 0) resizeRenderer(); }
  if (!(G.lastW > 0 && G.lastH > 0)) return;
  if (G.touchUI && G.lastH > G.lastW * 1.05 && G.lastW <= 700 && (G.state === 'run' || G.state === 'countdown')) { G.pausedFrom = G.state; setState('paused'); } // a phone held upright (the rotate screen shows); a tablet in portrait drives
  const s = G.state;
  let pose;
  if (['run', 'countdown', 'crash', 'finish'].includes(s)) {
    G.acc += dt * TUT.k; let n = 0;
    while (G.acc >= DT && n < 14) { physicsStep(); G.acc -= DT; n++; if (G.state === 'replay') break; }
    if (n >= 14) G.acc = 0;
  }
  const c = G.car;
  if (G.state === 'replay' && RV.on) { pose = RV.play(dt); GFX.bars = 0; } // the full replay (g9r_replay)
  else if (G.state === 'replay') {
    const rp = G.rp; const u = rp.f / Math.max(1, rp.n - 1);
    const rate = u < 0.45 ? 0.8 : u < 0.78 ? 0.62 : 0.45; rp.rate = rate;
    rp.f += dt * 60 * rate; rp.t += dt;
    const fr = frameAt(Math.min(rp.f, rp.n - 1));
    pose = { x: fr[0], y: fr[1], z: fr[2], yaw: fr[3], roll: fr[4], pitch: fr[5], steer: fr[6], wheel: fr[7], susp: fr[8], brake: fr[10] };
    updateReplayCam(dt, fr);
    GFX.bars = damp(GFX.bars, 0.13, 5, dt);
    GFX.post.strength = damp(GFX.post.strength, 2.3, 3, dt); GFX.post.width = damp(GFX.post.width, 0.07, 3, dt);
    if (rp.f >= rp.n - 1) endReplay();
  } else {
    const a = clamp(G.acc / DT, 0, 1);
    const ix = lerp(G.prev.x, c.x, a), iy = lerp(G.prev.y, c.y, a), iz = lerp(G.prev.z, c.z, a), iyaw = G.prev.yaw + wrapA(c.yaw - G.prev.yaw) * a;
    const roll = c.tumble ? c.roll : c.gRoll + c.visRoll, pitch = c.tumble ? c.pitch : c.gPitch + c.visPitch;
    pose = { x: ix, y: iy, z: iz, yaw: iyaw, roll, pitch, steer: c.delta || 0, wheel: c.wheelAng, susp: c.susp, brake: c.brake };
    GFX.bars = damp(GFX.bars, 0, 6, dt);
    if (s !== 'photo') { GFX.post.strength = damp(GFX.post.strength, (s === 'title' ? 0.6 : 1.0) * TUNE.v.tiltShift, 2, dt); GFX.post.width = damp(GFX.post.width, s === 'run' ? 0.15 + clamp(c.speed() / 35, 0, 1) * 0.08 : 0.15, 2, dt); }
  }
  const wdt = RV.dtR = RV.on ? dt * RV.rate : dt * TUT.k; // the world's time step: the replay's speed, none while it stands
  poseCar(pose); CRANE.pose();
  rivalsPose(clamp(G.acc / DT, 0, 1)); if (RV.on) RV.others(dt);
  if (s !== 'paused') TRAFFIC.frame(dt); // the highway's traffic (g9t_traffic)
  ghostPose();
  if (G.W && s !== 'paused') { if (G.W.waterUpdate) G.W.waterUpdate(G.time); if (G.W.rippleUpdate) G.W.rippleUpdate(dt, G.camT.x, G.camT.z); }
  if (s !== 'paused' && s !== 'photo') rockfallStep(s === 'replay' && G.rp ? dt * G.rp.rate : dt);
  if (s !== 'paused') setpieceStep(s === 'replay' && G.rp ? dt * G.rp.rate : dt);
  if (s === 'run' || s === 'finish') { crowdCheck(); crowdMood(dt); } else if (RV.on && RV.rate && RV.fpose) crowdMood(RV.dtR, RV.crowdCar()); /* the full replay: round the car being watched */ else { if (AU.ready && AU.crowdLvl) AU.crowdLevel(0, 0); if (AU.voices && AU.voices.size) AU.crowdVoices([]); }
  if (G.splitT > 0) { G.splitT -= dt; if (G.splitT <= 0) $('split').classList.remove('on'); }
  // crash damage: break the car at the replay's impact frame, then let the debris fly in replay time
  if (G.state === 'replay' && G.rp && G.rp.crashF != null && G.rp.f >= G.rp.crashF && G.crash) {
    const rp = G.rp, dm = G.crash.dmg;
    if (rp.dmgK === 0) { G.carMesh.root.updateMatrixWorld(true); DAMAGE.shatter(G.carMesh, dm, { x: dm.vx, z: dm.vz }, GFX.scene); AU.crash(G.crash.imp, dm.sev, G.crash.mat); }
    if (rp.dmgK < 1) { rp.dmgK = Math.min(1, rp.dmgK + dt * rp.rate / 0.09); DAMAGE.apply(G.carMesh, dm, rp.dmgK); }
  }
  if (G.state === 'replay' || G.state === 'crash') DAMAGE.update(G.carMesh, dt * (G.state === 'replay' && G.rp ? G.rp.rate : 1), G.st);
  // on the title screen, shift the projection so the diorama sits beside the menu panel
  // (the 3D map: in the part of the screen its panel leaves free, WMAP.offset; beside it, or above it on a phone held upright)
  const iw = window.innerWidth, ih = window.innerHeight, off = s !== 'title' ? [0, 0] : WMAP.on ? WMAP.offset(iw, ih) : [iw > 760 ? Math.round(Math.min(960, iw * 0.66) / 2) : 0, 0];
  const offKey = off[0] || off[1] ? off.join() + ',' + iw + ',' + ih : '';
  if (offKey !== (G.viewOff || '')) { G.viewOff = offKey; if (offKey) GFX.cam.setViewOffset(iw, ih, -off[0], off[1], iw, ih); else GFX.cam.clearViewOffset(); }
  if (s === 'title') { if (WMAP.on) WMAP.update(dt); else updateTitleCam(dt); } // the campaign's world map, or the stage
  else if (s === 'photo') updatePhotoCam(dt);
  else if (RV.on) RV.cam(dt);
  else if (s !== 'replay' && s !== 'results' && s !== 'paused') { updateGameCam(dt, pose); LAB.run('camera', dt); } // an experiment may move the camera after it (gl_lab)
  else if (s === 'results' || s === 'paused') updateGameCam(dt * 0.3, pose);
  // tilt-shift focus tracks the car on screen
  if (s !== 'photo') {
    // sharp band sits on the car, sliding toward the look-ahead point as speed rises so the road ahead stays readable
    { const q = RV.on ? RV.fpose : pose; _v.set(q.x, q.y + 0.8, q.z); } _v.project(GFX.cam); let fy = _v.y * 0.5 + 0.5;
    if (s === 'run' || s === 'finish') { _v.copy(G.camT).project(GFX.cam); fy = lerp(fy, _v.y * 0.5 + 0.5, clamp(c.speed() / 30, 0, 1) * 0.55); }
    GFX.post.focus = damp(GFX.post.focus, WMAP.on && s === 'title' ? 0.5 : clamp(fy, 0.2, 0.8), 6, dt);
  }
  if (s === 'countdown') {
    G.cd -= dt; const k = Math.ceil(G.cd);
    if (k !== G.cdShown && k >= 0) { G.cdShown = k; const el = $('countdown'); el.textContent = k > 0 ? String(k) : 'Go'; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); AU.beep(k > 0 ? 660 : 990, k > 0 ? 0.16 : 0.4); }
    if (G.cd <= 0) setState('run');
  }
  if (s === 'finish') { G.finishT -= dt; if (G.finishT <= 0) showResults(); }
  if (['run', 'countdown', 'finish'].includes(s)) { updateNotes(); updateHud(dt); }
  LEAP.frame(dt); // the jump counter (g4_extras)
  if (s !== 'photo' && s !== 'paused') {
    if (['run', 'finish', 'crash', 'countdown'].includes(s)) emitCarFx(dt * TUT.k);
    updateDust(wdt);
    worldKnockUpdate(G.W, wdt);
    if (s === 'replay' && G.rp && G.rp.knocks) for (const q of G.rp.knocks) if (!q.done && G.rp.f >= q.f) { q.done = true; const sp = G.W.spect[q.k.i]; knockPose(sp, q.k, !!sp.down); knockStart(G.W, sp, q.k.m, q.k.i); if (!G.W.downIdx.includes(q.k.i)) G.W.downIdx.push(q.k.i); } // the run's knock-downs, on cue
    worldSpectUpdate(G.W, wdt, RV.on ? pose : s === 'replay' ? { x: pose.x, z: pose.z, vx: 0, vz: 0 } : c, G.time, false, s === 'replay');
  }
  { const cd = s === 'photo' ? GFX.cam.position.distanceTo(G.photo.target) : GFX.cam.position.distanceTo(G.camT); const sk = GFX.storm || 0; GFX.scene.fog.near = Math.max(1, cd + lerp(GFX.fogN * TUNE.v.fogMul - 30, -35, sk)); GFX.scene.fog.far = cd + lerp(GFX.fogF * TUNE.v.fogMul - 30, 40, sk); /* a sandstorm (c7_desert) closes the fog in round the car */ const fr = GFX.scene.fog.far + 15; if (Math.abs(GFX.cam.far - fr) > 1) { GFX.cam.far = fr; GFX.cam.updateProjectionMatrix(); } }
  updateWeather(s === 'photo' || s === 'paused' ? 0 : dt, G.camT);
  updateSun(FREECAM.sunAt()); // the car's camera target, or where the drone looks (g9f_freecam)
  // audio
  const live = ['run', 'countdown', 'finish', 'crash'].includes(s);
  // the gas you hold: the car's throttle is 0 in the air (its pedals act only on the ground), so the revs, misfires and
  // engine sound read the pedal itself there (Hanno: pops in the air on the gas)
  const gasIn = s === 'run' && G.input && G.input.up && !G.input.down ? (G.input.thrAbs != null ? G.input.thrAbs : 1) : 0, thrHeard = G.thrHeard = c.grounded ? c.throttle : gasIn; // (G.thrHeard: the full replay records it)
  G.revs = AU.revs(c, dt, live && s !== 'crash' && s !== 'countdown', thrHeard);
  const pp = RV.on ? 0 : AU.popStep(dt, G.revs, thrHeard, ['run', 'countdown', 'finish'].includes(s) && !flightCarried(), Math.max(roadTight(G.st, c.hint), AU.jumpQ(c, dt, live && s === 'run')), G.carKey); // (in the full replay the replay makes them: RV.sounds)
  if (pp > 0) RV.sound('flame', pp); for (let i = 0; i < AU.pops.length; i += 2) RV.sound('pop', [AU.pops[i], AU.pops[i + 1]]); AU.pops.length = 0; // the full replay keeps them
  popStep(RV.on ? RV.dtR : dt, RV.on ? RV.flame : pp, RV.on && RV.lead ? RV.lead.mesh : G.carMesh); // misfires and flames on the limiter (f_audio, g4_extras); in the full replay the run's
  // in the full replay the car being watched is heard as it was recorded (RV.heard); the crash's own replay is slow motion, the revs low and nothing else
  const fq = RV.on ? RV.heard() : null;
  AU.update(fq || { car: G.carKey, rpm: s === 'replay' ? (G.rp ? frameAt(G.rp.f)[11] * 0.8 : 1000) : G.revs, throttle: live ? thrHeard : 0, speed: s === 'replay' ? 0 : c.speed(), surface: tyreSurface(c), grounded: c.grounded, slip: Math.abs(c.slipR || 0) + (c.hb ? 0.25 : 0), active: (live && !flightCarried()) || s === 'replay', shift: c.shiftT > 0, stage: s !== 'title' }); // stage: its weather is heard (the title hides it)
  AU.heli(heliLevel()); // helicopters near (c4_alpine)
  jetFrame(); // Carrier Run's jets: their afterburners and their sound (g4_extras)
  if (typeof MP !== 'undefined' && MP.r) MP.frame(dt); // online races (g7_multi.js, optional)
  TUT.frame(dt); // the tutorial's lessons (g9x_tutorial)
  RV.frame(); // the full replay: recording an online race, its button (g9r_replay)
  if (G.camSnap) speedCamShoot(); // the speed camera's picture (c4_alpine)
  if (RV.on) RVL.lit();
  renderFrame(G.time);
  RVL.unlit();
}

/* ---------- input ---------- */
function firstGesture() { if (!GFX.r) return; AU.init(); AU.setMuted(AU.muted); if (!PHONE && !document.hasFocus()) soundSync(); } // (the intro's end calls this too, whoever has the focus by then)
window.addEventListener('pointerdown', (e) => { firstGesture(); if (e.pointerType === 'touch') setTouchUI(true); }, { passive: true });
window.addEventListener('pointerup', firstGesture, { passive: true });
window.addEventListener('touchend', firstGesture, { passive: true });
window.addEventListener('keydown', (e) => {
  firstGesture();
  if (settingsKey(e)) return;
  if (e.code === 'KeyL' && e.ctrlKey && !e.metaKey && G.state === 'title') { e.preventDefault(); LAB.unlock(); return; } // the Lab tab, until the next reload (gl_lab)
  if (LAB.spot(e)) return; // Ctrl+1 in the lab: a run from a place on the map
  if (carselKey(e)) return;
  const inField = e.target && ((e.target.tagName === 'INPUT' && e.target.type !== 'range') || e.target.tagName === 'TEXTAREA');
  if (!inField && G.touchUI && !e.repeat) setTouchUI(false);
  if (inField) { if (e.code === 'Enter' && e.target.id === 'seedIn') { const v = parseInt($('seedIn').value, 10); if (v > 0 && v < 1e7) { if (v !== G.opts.seed) newStage(v); } else $('seedIn').value = String(G.opts.seed); e.target.blur(); } return; }
  const s = G.state;
  if (RV.on) { RV.key(e); return; } // the full replay's keys (g9r_replay)
  if (FREECAM.key(e)) return; // F: the drone, a free camera on the test site (g9f_freecam)
  if (s === 'photo') {
    G.photo.keys[e.code] = true;
    if (e.code === 'KeyP' || e.code === 'Escape') exitPhoto();
    if (e.code === 'KeyH') $('photoUi').classList.toggle('bare');
    if (KEYMAP[e.code] || e.code === 'KeyQ' || e.code === 'KeyE') e.preventDefault();
    return;
  }
  if (KEYMAP[e.code]) { G.input[KEYMAP[e.code]] = true; REAL.key(KEYMAP[e.code], true, e.isTrusted); e.preventDefault(); }
  if (s === 'replay' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { endReplay(); e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'KeyK' && LAB.active() && !KEYMAP[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { toggleDock(); return; } // the Lab tab only: physics docked on the left, driving on (g5_settings)
  if (e.code === 'KeyO') { toggleSettings(); return; }
  if (e.code === 'KeyC' && s === 'title') { openCarSel(); return; }
  if (!$('settings').hidden && e.code === 'Escape') { closeSettings(); e.preventDefault(); return; }
  if (e.code === 'KeyG' && stageGhosts()) { setOwnGhost(!ownGhostOn()); showMsg(ownGhostOn() ? 'Ghost on' : 'Ghost off', 1.2); }
  // R restarts the stage from the line, T puts you back on the road
  if (TUNE.isKey('restart', e.code) && ['run', 'countdown', 'finish', 'crash', 'replay'].includes(s)) { if (MP.again()) return; G.rp = null; GFX.bars = 0; startCountdown(); return; }
  if (e.code === 'KeyF' && TRAFFIC.active()) { TRAFFIC.flash(); return; } // the highway: flash your headlights, the cars ahead move over (g9t_traffic)
  if (TUNE.isKey('reset', e.code) && s === 'run') resetToRoad();
  else if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey) enterPhoto(); // Ctrl/Cmd+P stays the browser's print
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'Escape') { if (['run', 'countdown'].includes(s)) { G.pausedFrom = s; setState('paused'); } else if (s === 'paused') setState(G.pausedFrom); }
  else if (e.code === 'Enter') { if (s === 'title') titleStart(); else if (s === 'results') { if (TUT.active()) { $(document.activeElement === $('tdRv') ? 'tdRv' : 'tdMenu').click(); e.preventDefault(); } else nextStage(); } else if (s === 'paused') setState(G.pausedFrom); }
});
window.addEventListener('keyup', (e) => { FREECAM.keyup(e); if (KEYMAP[e.code]) { G.input[KEYMAP[e.code]] = false; REAL.key(KEYMAP[e.code], false, e.isTrusted); } if (G.photo) G.photo.keys[e.code] = false; });
window.addEventListener('blur', () => { TOUCH.clear(); G.input = {}; REAL.clear(); if (G.state === 'run' || G.state === 'countdown') { G.pausedFrom = G.state; setState('paused'); } soundSync(); });
window.addEventListener('focus', soundSync);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (G.state === 'run' || G.state === 'countdown')) { G.pausedFrom = G.state; setState('paused'); }
  soundSync();
});
// photo-mode orbit
{
  // one pointer orbits; two touch pointers pinch to zoom and drag to move the target
  const cv = $('gl'); const pts = new Map(); let tap = null;
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  let pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    if (RV.on) return;
    if (G.state === 'replay') { if (!G.rp || G.rp.t > 0.6) endReplay(); return; }
    if (G.state !== 'photo') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    tap = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    pinch = pts.size === 2 ? two() : null;
  });
  cv.addEventListener('pointermove', (e) => {
    const q = pts.get(e.pointerId); if (!q || !G.photo) return;
    const p = G.photo, dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
    if (pts.size === 1 && p.free) FREECAM.look(dx, dy); // the drone looks round (g9f_freecam)
    else if (pts.size === 1) { p.yaw -= dx * 0.006; p.pitch = clamp(p.pitch + dy * 0.004, 0.03, 1.45); }
    else if (pts.size === 2 && pinch) {
      const n = two(); p.dist = clamp(p.dist * pinch.d / Math.max(20, n.d), 3, 90);
      const k = p.dist * 0.0022, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), mx = n.mx - pinch.mx, my = n.my - pinch.my;
      p.target.x += fz * mx * k + fx * my * k; p.target.z += -fx * mx * k + fz * my * k;
      pinch = n;
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId); pinch = pts.size === 2 ? two() : null;
    if (tap && pts.size === 0 && performance.now() - tap.t < 350 && G.state === 'photo') $('photoUi').classList.remove('bare');
    if (pts.size === 0) tap = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (!G.photo) return; e.preventDefault(); if (G.photo.free) { FREECAM.wheel(e.deltaY); return; } G.photo.dist = clamp(G.photo.dist * Math.exp(e.deltaY * 0.0012), 3, 90); }, { passive: false });
}
/* ---------- touch controls ----------
   Left thumb: a floating steering pad (where the thumb lands is centre; sideways drag is analogue steer).
   Right thumb: gas, brake and handbrake pads; the thumb can slide between them, and pressing low on gas or brake
   gives part throttle or part brake. Everything feeds the same analogue inputs the gamepad uses. */
function setTouchUI(on) {
  if (!!G.touchUI === !!on) return;
  G.touchUI = !!on; document.body.classList.toggle('touch', G.touchUI);
  if (!on) { TOUCH.clear(); G.input = {}; REAL.clear(); }
  TOUCH.layout();
}
// No double-tap zoom, and a way back if the page zooms anyway (PR 207 wasn't enough: iOS Safari still zoomed on a quick double tap,
// it ignores user-scalable=no and doesn't always honour touch-action). A second tap within NOZOOM.T ms and NOZOOM.D px of the first
// has its touchend cancelled, which is what stops the zoom; its click (and dblclick, the garage's) is sent by hand, so a quick second
// press of a button still counts. Text fields are left alone (a tap there places the caret). If the page is zoomed all the same
// (a pinch iOS let through, focusing a small text field, the accessibility setting that forces zoom), it is put back to 1 once the
// fingers are off and no text field has the focus, by setting the viewport meta again: Safari re-applies it and zooms back out.
const NOZOOM = {
  T: 350, D: 40, last: null, start: null,
  text(el) { return el && el.closest && el.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]),textarea,select,[contenteditable=true]'); },
  init() {
    document.addEventListener('touchstart', (e) => { const t = e.touches[0]; this.start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true, capture: true });
    document.addEventListener('touchend', (e) => this.end(e), { passive: false, capture: true });
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.check());
    document.addEventListener('focusout', () => setTimeout(() => this.check(), 50));
  },
  end(e) {
    const t = e.changedTouches[0], now = performance.now();
    // only a tap counts: one finger, lifted where it went down
    if (e.touches.length || e.changedTouches.length !== 1 || !this.start || Math.hypot(t.clientX - this.start.x, t.clientY - this.start.y) > 10) { this.last = null; this.check(); return; }
    const l = this.last, el = e.target;
    if (l && now - l.t < this.T && Math.hypot(t.clientX - l.x, t.clientY - l.y) < this.D && e.cancelable && !this.text(el)) {
      e.preventDefault(); this.last = null;
      if (el && el.dispatchEvent && !el.closest('#touch')) { // the driving pads work on pointer events, not clicks
        const o = { bubbles: true, cancelable: true, view: window, clientX: t.clientX, clientY: t.clientY, screenX: t.screenX, screenY: t.screenY };
        if (el.dispatchEvent(new MouseEvent('click', o))) el.dispatchEvent(new MouseEvent('dblclick', o));
      }
      return;
    }
    this.last = { t: now, x: t.clientX, y: t.clientY };
    this.check();
  },
  // zoomed in? back to 1 once the fingers are off and no text field is being typed in
  check() {
    clearTimeout(this.tm);
    this.tm = setTimeout(() => {
      const vv = window.visualViewport;
      if (!vv || vv.scale < 1.01 || this.text(document.activeElement)) return;
      const m = document.querySelector('meta[name=viewport]'); if (!m) return; // the artifact: claude.ai's frame owns the viewport
      const c = m.getAttribute('content');
      m.setAttribute('content', c + ',minimum-scale=1'); // a real change, so it is applied again (the same values would be a no-op)
      requestAnimationFrame(() => requestAnimationFrame(() => m.setAttribute('content', c)));
    }, 250);
  },
};
const TOUCH_KNOB = 33; // px the steering knob moves at full lock (inside the 104 px ring)
const TOUCH = {
  ptrs: new Map(), aptrs: new Map(), R: 58, // aptrs: thumbs on the left/right buttons (touchSteer 'arrows')
  init() {
    const el = this.el = $('touch');
    this.pads = { gas: $('tGas'), brake: $('tBrake'), hb: $('tHb') }; // hb: a small one by Gas (slide onto it from Gas); on the stick, pulling it down is one too
    this.ring = $('tSteer'); this.knob = $('tKnob'); this.cap = $('tSteerCap'); this.arr = { left: $('tLeft'), right: $('tRight') };
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, (e) => this.up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // no browser zoom anywhere, menus included: a pinch or double tap zoomed the page by accident and there was no getting out of it.
    // The viewport meta (maximum-scale, user-scalable) and touch-action in shell.html do it elsewhere; iOS Safari ignores both for a pinch, so stop it here
    for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable && e.scale !== 1) e.preventDefault(); }, { passive: false });
    NOZOOM.init();
    window.addEventListener('resize', () => { this.layout(); this.orient(); });
    // after a rotation some phones report the old size on the first resize: lay out again once it has settled
    window.addEventListener('orientationchange', () => setTimeout(() => { resizeRenderer(); WMAP.sync(); csResize(); this.layout(); this.orient(); }, 300));
    this.layout(); this.mode();
  },
  // joystick or two buttons (TUNE touchSteer); switching lets go of the steering, also mid-stage
  mode() {
    if (!this.el) return;
    const a = TUNE.v.touchSteer === 'arrows'; if (a === this.isArrows) return;
    this.isArrows = a; this.el.classList.toggle('arrows', a); this.clear();
  },
  // how far a thumb is from a control's box (px, 0 on it): a near miss still counts, the nearest one wins
  off(el, x, y) { const r = el.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); },
  // the arrow under (or nearest to) a thumb on the left: sliding across switches without lifting
  arrowAt(x, y) {
    let best = null, bd = 70;
    for (const k in this.arr) { const d = this.off(this.arr[k], x, y); if (d < bd) { bd = d; best = k; } }
    return best;
  },
  // a phone turned upright mid-stage shows the "turn your phone sideways" screen: the clock stops while it does
  orient() { if (G.touchUI && ['run', 'countdown'].includes(G.state) && getComputedStyle($('rotate')).display !== 'none') { G.pausedFrom = G.state; setState('paused'); } },
  home() { if (window.innerWidth > 700 && window.innerHeight > 520) return { x: Math.max(48, (this.safeL || 0) + 32) + 92, y: window.innerHeight - Math.max(72, (this.safeB || 0) + 52) - 92 }; // a tablet (shell.html's query): further out of the corner
    const L = Math.max(22, this.safeL || 0); return { x: L + 76, y: window.innerHeight - Math.max(22, this.safeB || 0) - 76 }; },
  layout() {
    if (!this.probe) { this.probe = document.createElement('div'); this.probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.appendChild(this.probe); }
    const cs = getComputedStyle(this.probe);
    this.safeL = parseFloat(cs.paddingLeft) || 0; this.safeB = parseFloat(cs.paddingBottom) || 0;
    if (this.steerId == null) this.placeRing(this.home().x, this.home().y, 0);
  },
  placeRing(x, y, k) {
    this.ring.style.transform = `translate(${x}px,${y}px)`; this.knob.style.transform = `translateX(${k * TOUCH_KNOB}px)`;
    this.cap.style.left = x + 'px'; this.cap.style.top = y + 'px';
  },
  padAt(x, y) {
    let best = null, bd = 40;
    for (const k in this.pads) { const d = this.off(this.pads[k], x, y); if (d < bd) { const r = this.pads[k].getBoundingClientRect(); bd = d; best = { k, depth: clamp((y - r.top - r.height / 2) / (r.height / 2), -1, 1) }; } }
    return best;
  },
  down(e) { this.trusted = e.isTrusted; // (REAL: a script's pointer events don't drive a run that counts)
    if (!G.touchUI) return;
    e.preventDefault();
    const fl = $('tFlash'), fr = fl.offsetParent ? fl.getBoundingClientRect() : null; // the highway's Flash pad: a tap, nothing to hold (g9t_traffic)
    if (fr && e.clientX >= fr.left - 6 && e.clientX <= fr.right + 6 && e.clientY >= fr.top - 6 && e.clientY <= fr.bottom + 6) { TRAFFIC.flash(); fl.classList.add('on'); setTimeout(() => fl.classList.remove('on'), 160); return; }
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { }
    const left = e.clientX < window.innerWidth * 0.42;
    if (left && this.isArrows) { this.aptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); }
    else if (left && this.steerId == null) {
      this.steerId = e.pointerId; this.ox = e.clientX; this.oy = e.clientY; this.steer = 0; this.sy = 0;
      this.ring.classList.remove('idle'); this.cap.style.opacity = 0;
      this.placeRing(this.ox, this.oy, 0);
    } else if (!left) { const h = this.padAt(e.clientX, e.clientY); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, from: h && h.k }); } // from: the pad it came down on
    this.apply();
  },
  move(e) { this.trusted = e.isTrusted; // (REAL: a script's pointer events don't drive a run that counts)
    if (e.pointerId === this.steerId) {
      this.sy = e.clientY - this.oy; // how far the thumb is pulled down (the handbrake on the stick)
      let dx = e.clientX - this.ox; const lim = this.R * 1.5;
      if (Math.abs(dx) > lim) { this.ox = e.clientX - Math.sign(dx) * lim; dx = Math.sign(dx) * lim; } // the pad follows a thumb that overshoots
      const raw = clamp(dx / this.R, -1, 1);
      this.steer = -Math.sign(raw) * Math.pow(Math.abs(raw), TUNE.v.touchCurve); // finer near centre
      this.placeRing(this.ox, this.oy, raw);
    } else if (this.ptrs.has(e.pointerId)) { const q = this.ptrs.get(e.pointerId); q.x = e.clientX; q.y = e.clientY; }
    else if (this.aptrs.has(e.pointerId)) this.aptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    else return;
    this.apply();
  },
  up(e) { this.trusted = e.isTrusted; // (REAL: a script's pointer events don't drive a run that counts)
    if (e.pointerId === this.steerId) { this.steerId = null; this.steer = 0; this.ring.classList.add('idle'); this.cap.style.opacity = ''; const h = this.home(); this.placeRing(h.x, h.y, 0); }
    else if (!this.ptrs.delete(e.pointerId) && !this.aptrs.delete(e.pointerId)) return;
    this.apply();
  },
  clear() {
    if (this.steerId == null && !this.ptrs.size && !this.aptrs.size) return;
    this.steerId = null; this.steer = 0; this.sy = 0; this.ptrs.clear(); this.aptrs.clear();
    for (const k in this.arr || {}) this.arr[k].classList.remove('on');
    if (this.ring) { this.ring.classList.add('idle'); this.cap.style.opacity = ''; const h = this.home(); this.placeRing(h.x, h.y, 0); }
    for (const k in this.pads || {}) this.pads[k].classList.remove('on');
    if (G.touchUI) { G.input = {}; REAL.clear(); }
  },
  apply() {
    let gas = 0, brk = 0, hb = false;
    for (const p of this.ptrs.values()) {
      let hit = this.padAt(p.x, p.y); const g = this.pads.gas.getBoundingClientRect();
      // a thumb off Gas to the left is braking, however far or high it ends up
      if ((p.from === 'gas' || p.from === 'brake') && (!hit || hit.k !== 'hb') && p.x < g.left - 7 && p.y > g.top - 24) hit = hit && hit.k === 'brake' ? hit : { k: 'brake', depth: 0 };
      const k = hit && hit.k; if (k === 'brake') p.from = 'brake'; else if (k === 'gas' && p.from === 'brake') p.from = 'gas'; // from Brake it keeps nothing of the gas it came from
      // one thumb for gas and handbrake: a thumb that came down on Gas (or Handbrake) keeps it while it slides onto the
      // other, so sliding from Gas onto Handbrake holds both, and back is gas alone. Brake is never kept, and sliding
      // onto it lets go of the gas
      const keep = TUNE.v.touchSlide && k !== 'brake' ? p.from : null;
      if (k === 'gas') { const low = clamp((hit.depth - 0.2) / 0.8, 0, 1); gas = Math.max(gas, 1 - low * 0.5); } // the lower edge of a pad is the gentle end
      else if (k === 'brake') { const low = clamp((hit.depth - 0.2) / 0.8, 0, 1); brk = Math.max(brk, 1 - low * 0.55); }
      else if (k === 'hb') hb = true;
      if (keep === 'gas' && k !== 'gas') gas = 1; else if (keep === 'hb') hb = true;
    }
    this.pads.gas.classList.toggle('on', gas > 0); this.pads.brake.classList.toggle('on', brk > 0); this.pads.hb.classList.toggle('on', hb);
    if (this.isArrows) { // the buttons go through the keyboard's steering (its build-up and return); both held: straight on
      const on = { left: false, right: false };
      for (const p of this.aptrs.values()) { const k = this.arrowAt(p.x, p.y); if (k) on[k] = true; }
      for (const k of ['left', 'right']) this.arr[k].classList.toggle('on', on[k]);
      const both = on.left && on.right;
      G.input = { left: on.left && !both, right: on.right && !both, up: gas > 0, thrAbs: gas, down: brk > 0, brkAbs: brk, hb }; REAL.set(G.input, this.trusted !== false);
      return;
    }
    // the handbrake on the stick: pull the steering thumb down past touchHbPull; the knob follows it down
    const shb = this.steerId != null && (this.sy || 0) > TUNE.v.touchHbPull;
    if (this.steerId != null) { const ky = clamp(this.sy || 0, 0, TUNE.v.touchHbPull + 8); this.knob.style.transform = `translate(${-Math.sign(this.steer) * Math.pow(Math.abs(this.steer), 1 / TUNE.v.touchCurve) * TOUCH_KNOB}px,${ky}px)`; this.knob.classList.toggle('hb', shb); }
    G.input = { steerAbs: this.steer || 0, up: gas > 0, thrAbs: gas, down: brk > 0, brkAbs: brk, hb: hb || shb }; REAL.set(G.input, this.trusted !== false);
  },
};
function toggleMute() { AU.setMuted(!AU.muted); store.set('qg:muted', AU.muted); syncAudioLabels(); }
/* the keys, bottom right of the title screen: built from the current bindings, so a rebound key shows as it is */
function renderKeyHints() {
  const box = $('titleKeys'); if (!box) return;
  const k = (a) => (TUNE.binds[a] || [])[0], nm = (c) => c ? keyName(c).replace('↑ ', '') : '–';
  const rows = [['Enter', 'Start'], ['↑ ↓ ← →', 'Menus'], ['C', 'Garage'], ['O', 'Settings'],
    [['up', 'left', 'down', 'right'].map(a => nm(k(a))).join(' '), 'Drive'], [nm(k('hb')), 'Handbrake'], [nm(k('reset')), 'Back on the road'], [nm(k('restart')), 'Restart'], ...(G.sel && G.sel.tab === 'traffic' ? [['F', 'Flash lights']] : []),
    ...(stageGhosts() ? [['G', 'Ghost']] : []), ['P', 'Photo'], ['M', AU.muted ? 'Muted' : 'Sound'], ['Esc', 'Pause']];
  const key = JSON.stringify(rows); if (box._k === key) return; box._k = key;
  box.textContent = '';
  for (const [kk, label] of rows) { const b = document.createElement('b'); b.textContent = kk; const t = document.createElement('span'); t.textContent = label; box.append(b, t); }
}
function syncAudioLabels() { if (!$('settings').hidden) renderSettings(); $('hudMusic').textContent = AU.musicOn ? '♪ ' + AU.styleName() : ''; $('hudSnd').textContent = AU.muted ? 'Muted' : 'Sound'; renderKeyHints(); }
function nextStage() {
  if (WIPE.busy) return;
  if (TUT.active()) return G.state === 'results' ? TUT.menu() : TUT.leave();
  const t = G.sel.tab, id = G.sel.stageId;
  if (t === 'traffic') { if (!MP.again()) startCountdown(); return; } // the highway again, with new traffic
  if (MP.next()) return; // an online race: the host starts the next stage for the whole room (g7_multi)
  let nx = null; // the stage to build; none: run this one again (the next is locked)
  if (id === 'random') nx = id;
  else if (t === 'daily') nx = null; // the day's one stage: again
  else if (t !== 'multi' && t !== 'lab') { nx = CAMP.next(id); if (nx && !CAMP.unlocked(nx)) nx = null; }
  else nx = CAMPAIGN[(CAMPAIGN.indexOf(id) + 1) % CAMPAIGN.length];
  if (!nx) return startCountdown();
  const build = () => { G.sel.stageId = nx; saveSel(); newStage(nx === 'random' ? randomSeed() : undefined); };
  withLoader(build, nx === 'random' ? 'New stage' : STAGE_BY_ID[nx].name, startCountdown);
}

/* ---------- title UI ---------- */
function choiceGroup(boxId, items, current, onPick) {
  const box = $(boxId); if (!box) return; box.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button'); b.className = 'choice'; b.setAttribute('aria-pressed', String(it.v === current));
    if (it.sw) { const sw = document.createElement('span'); sw.className = 'sw'; for (const c of it.sw) { const i = document.createElement('i'); i.style.background = c; sw.appendChild(i); } b.appendChild(sw); }
    const t = document.createElement('span'); t.textContent = it.label; if (it.sub) { const sm = document.createElement('small'); sm.textContent = it.sub; t.appendChild(sm); } b.appendChild(t);
    b.onclick = () => onPick(it.v);
    box.appendChild(b);
  }
}
// the medals: a disc of gold, silver or bronze, lit from the top left, with the stage's name running round its rim
// (mono capitals, repeated with dots between to close the ring) and, in a ring in the middle, the rank's number (gold 1,
// silver 2, bronze 3), hung from a V of ribbon: a blue strap and a red one in front, each with a darker band. One drawing
// for every medal in the game: the results screen, the medal dots (.mdot.gold etc., the same SVG as a CSS background,
// without a name), the world map's badges (g9w_worldmap) and the phone's flat map (g9_campaign), the last two with the
// season's ribbon (and the stage's number while the stage isn't won).
// viewBox 0 0 48 62: the straps from the top down to y 30, the disc's centre at (24, 41), radius 19.
const MEDAL_METAL = { // light, mid, dark, the inner ring's line, the ink (number and name)
  gold: ['#fbe07a', '#f2c537', '#dca321', '#c48d18', '#5a4012'],
  silver: ['#f7f8f9', '#dfe2e6', '#b4bac2', '#959ca6', '#3d434a'],
  bronze: ['#ecac78', '#d68e53', '#b96f37', '#9a5824', '#4a2810'],
};
const MEDAL_RIB = ['#2f6fdc', '#e2433b']; // the left strap, the right one
let medalN = 0; // every drawing gets its own ids
const medalEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// o: label (default the rank's number), name (the stage's name round the rim; none on the small dots), metal (a palette
// like MEDAL_METAL's), rib ([left, right]), lock (a padlock instead of the number), cls, attrs (extra attributes on the
// <svg>: x, y, width, height to nest it in another SVG)
function medalSVG(key, o = {}) {
  const M = o.metal || MEDAL_METAL[key], R = o.rib || MEDAL_RIB, id = 'qgm' + (++medalN);
  const label = o.label != null ? String(o.label) : String({ gold: 1, silver: 2, bronze: 3 }[key]), fs = label.length > 1 ? 11.5 : 15, by = (41 + fs * 0.36).toFixed(1);
  const dark = (c) => `<polygon points="${c}" fill="#000" fill-opacity=".2"/>`;
  // the name round the rim: a mono face is 0.6 em a character, so the letter spacing that closes the ring is exact
  let rim = '';
  if (o.name) {
    const rr = 16.2, C = 2 * Math.PI * rr, tfs = 3.1, unit = String(o.name).toUpperCase() + ' · ';
    const n = Math.max(1, Math.round(C / (unit.length * (tfs * 0.6 + 0.7)))), txt = unit.repeat(n), ls = C / txt.length - tfs * 0.6;
    rim = `<path id="${id}p" d="M${24 - rr} 41a${rr} ${rr} 0 1 1 ${2 * rr} 0a${rr} ${rr} 0 1 1 ${-2 * rr} 0" fill="none"/>`
      + `<text fill="${M[4]}" fill-opacity=".85" font-family="'DM Mono',ui-monospace,'SF Mono',Menlo,Consolas,monospace" font-size="${tfs}" letter-spacing="${ls.toFixed(3)}" dominant-baseline="central"><textPath href="#${id}p">${medalEsc(txt)}</textPath></text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 48 62"${o.cls ? ` class="${o.cls}"` : ''}${o.attrs ? ' ' + o.attrs : ''} aria-hidden="true"><defs>`
    + `<linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${M[0]}"/><stop offset=".5" stop-color="${M[1]}"/><stop offset="1" stop-color="${M[2]}"/></linearGradient>`
    + `<linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${M[1]}"/><stop offset="1" stop-color="${M[2]}" stop-opacity=".55"/></linearGradient></defs>`
    // the ribbon: the blue strap (its outer band darker), then the red one in front (its outer band darker)
    + `<polygon points="5,0 18,0 30,30 17,30" fill="${R[0]}"/>` + dark('5,0 10,0 22,30 17,30')
    + `<polygon points="30,0 43,0 31,30 18,30" fill="${R[1]}"/>` + dark('38,0 43,0 31,30 26,30')
    // the disc: a faint edge, the face lit from the top left, the inner ring
    + `<circle cx="24" cy="41" r="19.4" fill="${M[3]}" fill-opacity=".45"/><circle cx="24" cy="41" r="19" fill="url(#${id}r)"/>`
    + `<circle cx="24" cy="41" r="13" fill="url(#${id}f)" stroke="${M[3]}" stroke-width=".9"/>` + rim
    + (o.lock ? `<g fill="none" stroke="${M[4]}" stroke-width="2.2"><path d="M19.5 39v-3.2a4.5 4.5 0 0 1 9 0V39"/></g><rect x="17" y="38.5" width="14" height="9.5" rx="2" fill="${M[4]}"/>`
      : `<text x="24" y="${by}" fill="${M[4]}" font-family="Jost,Futura,'Helvetica Neue',Arial,sans-serif" font-weight="700" font-size="${fs}" text-anchor="middle">${medalEsc(label)}</text>`)
    + '</svg>';
}
// the small medals (.mdot.gold, .silver, .bronze: the title's medal times and best-time card, the stage list, the
// leaderboard's top three) are the same drawing, as a CSS background
{ const st = document.createElement('style'); st.textContent = Object.keys(MEDAL_METAL).map(k => `.mdot.${k}{background-image:url("data:image/svg+xml,${encodeURIComponent(medalSVG(k))}")}`).join('\n'); (document.head || document.documentElement).appendChild(st); }
// The Multiplayer tab's stages as cards, two wide: each its sneak peek (peekDraw in g9u_unlock) with more sky on top for the
// card's shape (TOP), the number in a tag, and the name, medal and best time on a frosted strip over the picture. A still of
// each is drawn once per page (at 1x: a card is under 240 px wide); the picked card plays, and so does one under the mouse.
const SCARD = { TOP: 33, cv: new Map(), t0: 0,
  canvas(id) { let c = SCARD.cv.get(id); if (!c) { c = document.createElement('canvas'); peekDraw(c.getContext('2d'), id, 2, { s: 1, top: SCARD.TOP }); SCARD.cv.set(id, c); } return c; },
  // the Multiplayer tab's grid shows whole rows only (as many as fit), so its edge never cuts a card, and a line marks
  // where it ends; it scrolls a row at a time
  // the grid shows whole rows down to the column's foot: as many as fit, each a little taller or shorter (at most a
  // fifth) so they fill it exactly; the pictures are cropped, not stretched (object-fit)
  fit() {
    const box = $('stageList'); if (!box) return;
    box.style.maxHeight = ''; box.style.removeProperty('--rowh'); box.classList.remove('fit');
    if (!box.classList.contains('sgrid') || !box.offsetParent || !box.firstElementChild || getComputedStyle(box).overflowY !== 'auto' || box.scrollHeight <= box.clientHeight + 1) return;
    const cs = getComputedStyle(box), gap = parseFloat(cs.rowGap) || 10, pt = parseFloat(cs.paddingTop) || 0, ch = box.firstElementChild.offsetHeight;
    const room = box.clientHeight - pt; // .fit drops the bottom padding, where a scrolling box would show the next row
    let rows = Math.max(1, Math.round((room + gap) / (ch + gap))), h = (room + gap) / rows - gap;
    if (h < ch * 0.8 && rows > 1) { rows--; h = (room + gap) / rows - gap; }
    h = Math.min(h, ch * 1.2); if (h < 24) return;
    box.style.setProperty('--rowh', h + 'px'); box.style.maxHeight = (rows * (h + gap) - gap) + 'px'; box.classList.add('fit'); // (the content box)
  },
  // wide screens: the tabs beside the title, giving the list their row; the campaign's narrow panel keeps them in the list
  tabs() {
    const t = document.querySelector('#title .tabs'), head = document.querySelector('#title .thead'), list = document.querySelector('#title .tlist'); if (!t || !head || !list) return;
    const up = matchMedia('(min-width: 901px) and (min-height: 521px)').matches && G.sel.tab !== 'campaign';
    if (up && t.parentNode !== head) head.insertBefore(t, $('tcorner')); else if (!up && t.parentNode !== list) list.insertBefore(t, list.firstChild);
    head.classList.toggle('withtabs', up);
  },
  frame(now) { const box = $('stageList'); if (!box.classList.contains('sgrid') || !box.offsetParent) return; // from the game's loop, on the title
    if (!SCARD.t0) SCARD.t0 = now;
    for (const b of box.children) if (b.dataset.id && (b.getAttribute('aria-pressed') === 'true' || b.matches(':hover') || b.classList.contains('party'))) peekDraw(SCARD.canvas(b.dataset.id).getContext('2d'), b.dataset.id, 2 + (now - SCARD.t0) / 1000, { s: 1, top: SCARD.TOP });
  },
};
addEventListener('resize', () => { clearTimeout(SCARD.fitTm); SCARD.fitTm = setTimeout(() => { SCARD.tabs(); SCARD.fit(); }, 120); });
function fmtShort(t) { return t == null ? '' : fmtTime(t).replace(/\.\d+$/, m => m.slice(0, 2)); }
function mpOnlyBtn() { const d = stageDef(), only = !!(d && d.mpOnly) && !(typeof MP !== 'undefined' && MP.r); $('startBtn').disabled = only; if (only) $('startBtn').textContent = 'Join a room to race'; }
function renderTitle() {
  renderKeyHints();
  const tab = G.sel.tab;
  const camp = tab === 'campaign', daily = tab === 'daily', traffic = tab === 'traffic';
  $('tabCamp').setAttribute('aria-selected', String(camp)); $('tabMulti').setAttribute('aria-selected', String(tab === 'multi')); $('tabDaily').setAttribute('aria-selected', String(daily)); $('tabTraffic').setAttribute('aria-selected', String(traffic));
  const cs = CAMP.counts();
  $('campSum').innerHTML = camp ? `<span class="cbar"><i style="width:${(100 * cs.done / cs.n).toFixed(1)}%"></i><b style="width:${(100 * cs.gold / cs.n).toFixed(1)}%"></b></span><span><strong>${cs.done}</strong> of ${cs.n} beaten · <strong class="g">${cs.gold}</strong> gold</span>`
    : daily ? 'One stage a day, the same for everyone' : traffic ? 'A highway full of traffic: how far can you get?' : tab === 'lab' ? 'Experiments: nothing here counts for the campaign or the leaderboards' : '';
  $('campSum').style.display = tab === 'multi' ? 'none' : ''; // the Multiplayer tab: the room cards say it
  LAB.render(); // the Lab tab and its switches (gl_lab)
  // today's stage (g9d_daily), or (multiplayer) the plain list of every stage
  const box = $('stageList'); box.innerHTML = ''; box.classList.toggle('sgrid', !camp && !daily && !traffic);
  if (daily) DAILY.renderList(box);
  else if (traffic) TRAFFIC.renderList(box);
  else if (!camp) { // the campaign's is the 3D map (g9w_worldmap)
  // the stages for online races only (Meltdown) first in the Multiplayer tab, a card across the whole row with a border that glows and turns
  const party = tab === 'multi' ? MP_ONLY.map(id => STAGE_BY_ID[id]) : [];
  const rows = party.concat(CAMPAIGN.map(id => STAGE_BY_ID[id]), [{ id: 'random', name: 'Random stage', mode: 'rally' }], tab === 'lab' ? LAB.stages() : []);
  rows.forEach((d, n) => {
    const b = document.createElement('button'); b.className = 'scard' + (d.mpOnly ? ' party' : ''); b.dataset.id = d.id; b.setAttribute('aria-pressed', String(G.sel.stageId === d.id));
    if (!d.mpOnly) n -= party.length; // the numbers are the rally stages'
    const best = d.id === 'random' ? null : medalBest('qg:best:' + d.id), md = d.id === 'random' ? null : medalFor(best, MEDALS[d.id]);
    const pk = document.createElement('span'); pk.className = 'pk'; pk.append(SCARD.canvas(d.id));
    const nn = document.createElement('span'); nn.className = 'n'; nn.textContent = d.mpOnly ? 'Party · online only' : d.id === 'random' ? '··' : d.lab ? 'LB' : String(n + 1).padStart(2, '0');
    const cap = document.createElement('span'); cap.className = 'cap';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = d.name;
    const dot = document.createElement('i'); dot.className = 'mdot' + (md ? ' ' + md : ''); if (!best) dot.hidden = true;
    const bt = document.createElement('span'); bt.className = 'bt'; bt.textContent = d.mpOnly ? `2–${d.maxPlayers || MP_ROOM_MAX} players` : best ? fmtShort(best) : '';
    cap.append(nm, dot, bt); b.append(pk, nn, cap);
    b.onclick = () => { if (G.sel.stageId !== d.id) pickStage(d.id, d.id === 'random' ? randomSeed() : undefined); };
    box.appendChild(b);
  });
  }
  // detail
  const def = stageDef(), B = BIOMES[G.opts.biome], hour = ['Day', 'Golden hour', 'Night'][Math.round(G.opts.tod)], wx = G.opts.weather === 'clear' ? 'clear' : G.opts.weather === 'snow' ? 'snowfall' : 'rain';
  $('sdMeta').textContent = `${def ? ({ circuit: 'Circuit · flying laps · ', city: 'City · ' }[def.kind] || 'Rally · ') : ''}${def && def.kind === 'circuit' ? '' : B.name + ' · '}${hour.toLowerCase()} · ${wx} · ${(shownSt().len / 1000).toFixed(1)} km`;
  $('sdName').textContent = def ? def.name : 'Random stage'; $('startBtn').textContent = def && def.traffic ? 'Play' : 'Start stage';
  if (def && def.traffic) $('sdMeta').textContent = `Highway · six lanes · ${hour.toLowerCase()} · ${wx} · ${(G.st.len / 1000).toFixed(1)} km`;
  $('sdBlurb').textContent = def ? def.blurb : 'A fresh stage from a seed. Pick a region, type a seed or shuffle.';
  $('sdRandom').hidden = !!def;
  if (!def) choiceGroup('optBiome', Object.values(BIOMES).filter(Bb => !Bb.noRandom).map(Bb => ({ v: Bb.key, label: Bb.name, sw: Bb.palette })), G.sel.randBiome, (v) => { if (v === G.sel.randBiome) return; G.sel.randBiome = v; saveSel(); pickStage('random', G.opts.seed); });
  const m = medalTimes(), mb = $('sdMedals'); mb.innerHTML = '';
  if (m) { const best = G.sel.tab !== 'multi' && G.sel.tab !== 'lab' && stageDef() ? CAMP.best(stageDef().id) : medalBest(bestKey()); ['gold', 'silver', 'bronze'].forEach((k, i) => { const sp = document.createElement('span'); if (best != null && best <= m[i]) sp.className = 'got'; const d = document.createElement('i'); d.className = 'mdot ' + k + (best != null && best <= m[i] ? '' : ' off'); sp.classList.add(k); sp.append(d, document.createTextNode(fmtShort(m[i]))); mb.append(sp); }); }
  updateTitleBest(); medalBanner();
  // what this stage opens in the campaign: the next stage and a car with bronze, a paint with gold; won ones lit
  { const rb = $('sdRewards'); rb.innerHTML = ''; const id = def && CAMPAIGN.includes(def.id) ? def.id : null, med = id ? CAMP.medal(id) : null;
    const rw = !id || G.sel.tab !== 'campaign' ? [] : [
      ...(() => { const nx = CAMP.next(id); return nx ? [{ ic: 'flag', t: nx === 'random' ? 'Random stages' : STAGE_BY_ID[nx].name, need: 'bronze', won: !!med }] : []; })(),
      ...Object.keys(CAR_UNLOCKS).filter(k => CAR_UNLOCKS[k] === id).map(k => ({ ic: 'car', t: CARS[k].name, need: 'bronze', won: !!med })),
      ...(SKIN_FOR_GOLD[id] ? [{ ic: 'paint', t: SKINS[SKIN_FOR_GOLD[id]].name + ' paint', need: 'gold', won: med === 'gold', sw: SKINS[SKIN_FOR_GOLD[id]] }] : []),
    ];
    if (rw.length) { const k = document.createElement('span'); k.className = 'kicker'; k.textContent = 'Unlocks'; rb.append(k); }
    for (const r of rw) { const c = document.createElement('span'); c.className = 'rchip ' + r.need + (r.won ? ' won' : ''); c.title = r.won ? 'Won' : `Win ${r.need} here` + (r.ic === 'paint' ? ' · campaign only' : '');
      const ic = r.ic === 'paint' ? `<i class="psw" style="background:linear-gradient(135deg,${r.sw.body} 55%,${r.sw.stripe} 55%)"></i>` : r.ic === 'car' ? '<svg viewBox="0 0 24 24"><path d="M4 15l2-5h12l2 5v4h-2v-2H6v2H4z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M6 21V4h11l-2 4 2 4H8v9z" fill="currentColor"/></svg>';
      c.innerHTML = `${ic}<span>${r.t}</span><small>${r.won ? '✓' : r.need + (r.ic === 'paint' ? ' · campaign only' : '')}</small>`; rb.append(c); }
    rb.hidden = !rw.length; }
  // cars for this mode
  const mode = G.opts.mode;
  const ck = CARS[G.carKey]; $('carName').textContent = ck.name; $('carRole').textContent = ck.role;
  const pc = Object.assign({}, ck.colors, CAMP.colorsOf(G.carKey)), skn = CAMP.skinOf(G.carKey);
  const sw = $('carSw'); sw.innerHTML = ''; for (const c of [pc.body, pc.stripe]) { const i = document.createElement('i'); i.style.background = c; sw.appendChild(i); }
  if (skn !== 'factory') $('carRole').textContent = ck.role + ' · ' + SKINS[skn].name;
  if (typeof MP !== 'undefined' && MP.renderUI) MP.renderUI(); // online races live in their own tab
  // a stage for online races only (Meltdown, mpOnly): out of a room its button says how to race it (startStage won't)
  mpOnlyBtn();
  SCARD.tabs(); SCARD.fit();
  WMAP.sync(); // wide screens: the campaign as a 3D world map (g9w_worldmap)
}
function wireUI() {
  $('startBtn').onclick = () => { firstGesture(); startStage(); };
  $('seedDice').onclick = () => pickStage('random', randomSeed());
  $('seedIn').addEventListener('change', () => { const v = parseInt($('seedIn').value, 10); if (v > 0 && v < 1e7) { if (v !== G.opts.seed) { newStage(v); renderTitle(); } } else $('seedIn').value = String(G.opts.seed); });
  const setTab = (t) => { if (G.sel.tab !== t) withLoader(() => setTab1(t), { campaign: 'Campaign', multi: 'Multiplayer', daily: 'Daily', traffic: 'Traffic', lab: 'Lab' }[t]); }; // most tab switches build a stage
  const setTab1 = (t) => {
    if (G.sel.tab === t) return; const was = G.sel.tab, tut = G.sel.stageId === 'tutorial' || (t !== 'lab' && LAB.isStage(G.sel.stageId)); G.sel.tab = t; LAB.sync(); if (tut) G.sel.stageId = CAMPAIGN[0]; /* only in the campaign (a Lab map only in the Lab tab) */ setCar(G.sel.cars.rally, true);
    // the Daily tab drives today's stage (g9d_daily); leaving it goes back to the stage you were on
    // so does the Traffic tab with the highway (g9t_traffic)
    const own = (x) => x === 'daily' || x === 'traffic', ownStage = (x) => DAILY.is(x) || x === 'highway';
    if (own(t)) { if (!ownStage(G.sel.stageId)) G.sel.back = G.sel.stageId; G.sel.stageId = t === 'daily' ? DAILY.def().id : TRAFFIC.def().id; saveSel(); newStage(); }
    else if (own(was)) { G.sel.stageId = STAGE_BY_ID[G.sel.back] && !ownStage(G.sel.back) ? G.sel.back : STAGES[0].id; saveSel(); CAMP.ensure(); newStage(); }
    else { saveSel(); if (CAMP.ensure() || tut || G.pend || (G.W && (G.W.gbMode || 0) !== gbWanted())) newStage(G.opts.seed); else { applyEnv(); rivalsBuild(); resetRun(); } }
    renderTitle();
  };
  $('tabCamp').onclick = () => setTab('campaign'); $('tabMulti').onclick = () => setTab('multi'); $('tabDaily').onclick = () => setTab('daily'); $('tabTraffic').onclick = () => setTab('traffic'); $('tabLab').onclick = () => setTab('lab');
  $('setBtn').onclick = () => openSettings(); $('pSet').onclick = () => openSettings(); wireSettings(); wireCarSel();
  FS.wire();
  $('newStageBtn').onclick = () => { nextStage(); $('newStageBtn').blur(); };
  $('menuBtn').onclick = () => { toTitle(); };
  $('resNext').onclick = () => nextStage();
  RV.wire();
  $('resRetry').onclick = () => { if (!MP.again()) startCountdown(); };
  $('resMenu').onclick = () => toTitle();
  $('pResume').onclick = () => setState(G.pausedFrom || 'run');
  $('pRestart').onclick = () => { if (!MP.again()) startCountdown(); };
  $('pMenu').onclick = () => toTitle();
  $('tReset').onclick = () => resetToRoad();
  $('tPause').onclick = () => { if (['run', 'countdown'].includes(G.state)) { G.pausedFrom = G.state; setState('paused'); } };
  $('tPhoto').onclick = () => enterPhoto();
  // touch: Photo and New stage live in the pause card (the HUD keeps only Reset and Pause); the rotate screen can leave
  $('pPhoto').onclick = () => enterPhoto();
  $('rotMenu').onclick = () => toTitle();
  $('pfBlur').oninput = (e) => { GFX.post.strength = +e.target.value; $('pfBlurV').textContent = GFX.post.strength.toFixed(2); };
  $('pfFocus').oninput = (e) => { GFX.post.focus = +e.target.value; };
  $('pfWidth').oninput = (e) => { GFX.post.width = +e.target.value; };
  $('pfTod').oninput = (e) => { applyEnv(+e.target.value); };
  $('pfSave').onclick = () => savePNG();
  $('pfHide').onclick = () => $('photoUi').classList.add('bare');
  $('pfExit').onclick = () => exitPhoto();
  window.addEventListener('resize', () => { resizeRenderer(); WMAP.sync(); });
}

/* ---------- boot ---------- */
function hasWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
async function boot() {
  // no WebGL (LibreWolf's default, a blocked GPU): say so and how to turn it on, instead of a half-drawn title that throws on every click
  if (!hasWebGL()) { document.body.classList.add('nogl'); return; }
  initProtos(); initMaterials(); try { initRenderer($('gl')); } catch (e) { console.error(e); document.body.classList.add('nogl'); return; } initFx(); TUNE.init(); resizeRenderer();
  try { await Promise.race([document.fonts.load('300 40px Jost'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  const sv = store.get('qg:sel', null);
  if (sv) { Object.assign(G.sel, sv, { cars: Object.assign({}, G.sel.cars, sv.cars), set: Object.assign({}, G.sel.set, sv.set), skins: Object.assign({}, sv.skins) }); }
  if (G.sel.tab === 'daily' || DAILY.is(G.sel.stageId)) { G.sel.tab = 'daily'; G.sel.stageId = DAILY.def().id; } // a saved daily stage is yesterday's: today's instead
  if (G.sel.tab === 'traffic' || G.sel.stageId === 'highway') { G.sel.tab = 'traffic'; G.sel.stageId = TRAFFIC.def().id; }
  if (G.sel.stageId === 'tutorial' || LAB.isStage(G.sel.stageId)) G.sel.stageId = CAMPAIGN[0]; // an opening starts on the campaign (the Lab is locked at every load)
  if (TUT.isNew()) { G.sel.tab = 'campaign'; G.sel.stageId = 'tutorial'; } // the very first one with the tutorial (g9x_tutorial)
  if (G.sel.stageId !== 'random' && !STAGE_BY_ID[G.sel.stageId]) G.sel.stageId = STAGES[0].id;
  if (G.sel.tab !== 'multi' && G.sel.tab !== 'daily' && G.sel.tab !== 'traffic' && !(G.sel.tab === 'lab' && LAB.url)) G.sel.tab = 'campaign'; delete G.sel.cars.offroad;
  CAMP.ensure();
  if (!BIOMES[G.sel.randBiome] || BIOMES[G.sel.randBiome].noRandom) G.sel.randBiome = 'sierra';
  AU.muted = !!store.get('qg:muted', false); AU.musicOn = store.get('qg:music', true);
  G.musicMode = store.get('qg:musicMode', AU.musicOn ? 'rotate' : 'off'); if (!MUSIC_MODES.includes(G.musicMode)) G.musicMode = 'rotate'; AU.musicOn = G.musicMode !== 'off';
  G.opts.seed = randomSeed();
  wireUI(); TOUCH.init();
  if (window.matchMedia && matchMedia('(pointer:coarse)').matches) setTouchUI(true);
  newStage(G.opts.seed);
  renderTitle(); syncAudioLabels();
  setState('title'); TUT.opening();
  if (typeof MP !== 'undefined') MP.init(); // online races (g7_multi.js, optional)
  if (typeof LB !== 'undefined') LB.init(); // leaderboards on the hosted website (g8_board.js, optional)
  requestAnimationFrame((t) => { G.last = t; loop(t); });
}
// full screen, from the title's corner and the pause card: the Fullscreen API on the whole page. Only where the browser allows it
// for a page (not iPhone Safari, which only takes videos full screen: there the home-screen web app is full screen; not inside a
// frame that doesn't allow it, the artifact), so the buttons are hidden elsewhere (html.fsok)
const FS = {
  ok: () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
  on: () => !!(document.fullscreenElement || document.webkitFullscreenElement),
  toggle() {
    const d = document.documentElement, r = this.on() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' });
    if (r && r.catch) r.catch(() => {});
  },
  sync() { const on = this.on(), b = $('fsBtn'); b.setAttribute('aria-label', b.title = on ? 'Exit full screen' : 'Full screen'); b.classList.toggle('on', on); const pf = $('pFull'); pf.setAttribute('aria-label', pf.title = on ? 'Exit full screen' : 'Full screen'); pf.classList.toggle('on', on); }, // (the pause card's is the same icon, so its buttons fit on one line)
  wire() {
    const ok = this.ok(); document.documentElement.classList.toggle('fsok', ok); $('fsBtn').hidden = $('pFull').hidden = !ok; if (!ok) return;
    $('fsBtn').onclick = $('pFull').onclick = () => this.toggle();
    for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => this.sync());
    this.sync();
  },
};

boot();


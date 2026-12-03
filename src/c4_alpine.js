/* ============================================================
   Alpine set pieces and their runtime: the helicopter drop start (gen.at.heliStart). Builders hook into SETPIECES;
   alpineStep runs from setpieceStep (g4_extras), every frame.
   ============================================================ */

// a tandem-rotor transport helicopter (two rotors, front and back): the body along +z, its root at the belly's middle.
// Returns { root, rotors, cable, hook }: the cable hangs from the belly (scale.y is its length), the hook at its end.
function alpHeli(body) {
  const b = new Batch(), bc = col(body || '#5e6b4e'), dk = col('#2f3329'), gl = col('#2f3a44');
  b.add(P.box, mkMat(0, 0, 0, 0, 2.7, 2.8, 13), bc); // the fuselage
  b.add(P.box, mkMat(0, 0.7, 6.8, 0, 2.3, 1.9, 1.4), bc); b.add(P.box, mkMat(0, 1.5, 7.2, 0, 2.0, 0.6, 0.6), gl); // the nose, its windows
  b.add(P.box, mkMat(0, 2.8, 5.4, 0, 1.0, 0.9, 1.6), bc); // the front rotor head
  b.add(P.box, mkMat(0, 2.6, -5.6, 0, 1.4, 2.6, 2.4), bc); // the tall rear pylon
  for (const sx of [-1.55, 1.55]) b.add(P.box, mkMat(sx, 0.9, -1, 0, 0.5, 0.9, 6), dk); // the side fuel pods
  for (const [sx, sz] of [[-1.1, 4.5], [1.1, 4.5], [-1.2, -4], [1.2, -4]]) b.add(P.box, mkMat(sx, -0.6, sz, 0, 0.25, 0.6, 0.25), dk); // the legs
  const root = new THREE.Group(), body3 = new THREE.Mesh(b.geometry(), MAT.vc); body3.castShadow = true; root.add(body3);
  const rotors = [];
  for (const [ry, rz] of [[3.75, 5.4], [5.0, -5.6]]) {
    const rb = new Batch(); for (let k = 0; k < 3; k++) rb.add(P.box, mkMat(0, 0, 0, k * Math.PI * 2 / 3, 0.5, 0.08, 11.5), dk);
    rb.add(P.box, mkMat(0, -0.1, 0, 0, 0.7, 0.3, 0.7), dk);
    const r = new THREE.Mesh(rb.geometry(), MAT.vc); r.position.set(0, ry, rz); root.add(r); rotors.push(r);
  }
  const cb = new Batch(); cb.add(P.box, mkMat(0, -1, 0, 0, 0.08, 1, 0.08), dk); // a cable one metre long, hanging down
  const cable = new THREE.Mesh(cb.geometry(), MAT.vc); root.add(cable);
  const hb = new Batch(); hb.add(P.box, mkMat(0, 0, 0, 0, 1.6, 0.25, 0.9), dk); hb.add(P.box, mkMat(0, -0.5, 0, 0, 0.12, 0.6, 0.12), dk);
  const hook = new THREE.Mesh(hb.geometry(), MAT.vc); root.add(hook);
  return { root, rotors, cable, hook };
}

/* ---------- the helicopter drop start ----------
   gen.at.heliStart: { s, gap, hang }. Five helicopters hover side by side across the (widened) road s metres along it,
   gap metres apart; each car hangs on a cable hang metres above the ground until GO, then drops. You take the middle
   one; rivals and other players the rest, the middle ones first. Afterwards the helicopters climb away. */
const HELI_START = { gap: 11, hang: 2.8, cable: 4.2, carTop: 1.6, climb: 3.5, ahead: 2.2, spread: 1.4, gone: 9 };
const HELI_ORDER = [2, 1, 3, 0, 4]; // which slot the n-th car takes
function heliStartOf(st) { return st && st.P && st.P.at && st.P.at.heliStart; }
function heliSlot(st, k) {
  const HS = heliStartOf(st), i = Math.round(HS.s / DS), lat = (k - 2) * (HS.gap || HELI_START.gap), [x, z] = st.posAt(i, 1, lat);
  return { i, x, z, yaw: st.H[i], ground: st.heightAt(x, z, i), y: st.heightAt(x, z, i) + (HS.hang || HELI_START.hang) };
}
// hang car c under the helicopter of slot k
function heliHang(c, st, k) {
  const q = heliSlot(st, k);
  c.reset(q.x, q.y, q.z, q.yaw); c.hint = q.i; c.lastGy = q.ground; c.y = q.y;
}
SETPIECES.heliStart = (c) => {
  const { st, W } = c, HS = heliStartOf(st); if (!HS) return;
  W.heliStart = { helis: [0, 1, 2, 3, 4].map(k => { const h = alpHeli(), q = heliSlot(st, k); W.group.add(h.root); return Object.assign(h, { q, side: k < 2 ? 1 : k > 2 ? -1 : 0 }); }) };
};
SETPIECES.heliStart.reserve = (c) => {
  const { st, occAdd } = c, HS = heliStartOf(st); if (!HS) return;
  for (let k = 0; k < 5; k++) { const q = heliSlot(st, k); occAdd(q.x, q.z, 7); }
};
// every frame: hovering in the countdown with the cars on their cables; from GO the cables let go and the helicopters
// climb away ahead, the outer ones fanning out
function heliStartStep(dt) {
  const HSW = G.W && G.W.heliStart; if (!HSW) return;
  const t = G.state === 'countdown' ? -G.cd : worksTime(), K = HELI_START;
  for (const h of HSW.helis) {
    const q = h.q, fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), lx = Math.cos(q.yaw), lz = -Math.sin(q.yaw);
    const base = q.y + K.carTop + K.cable, u = Math.max(0, t);
    h.root.visible = u < K.gone;
    if (!h.root.visible) continue;
    const d = K.ahead * u * u, sp = h.side * K.spread * u * u, bob = u > 0 ? 0 : 0.25 * Math.sin(G.time * 1.3 + q.x);
    h.root.position.set(q.x + fx * d + lx * sp, base + K.climb * u * u + bob, q.z + fz * d + lz * sp);
    h.root.rotation.set(-Math.min(0.25, u * 0.12), q.yaw, -h.side * Math.min(0.3, u * 0.1), 'YXZ');
    for (const r of h.rotors) r.rotation.y += dt * 24;
    const len = u > 0 ? Math.max(0.3, K.cable * (1 - u * 1.5)) : K.cable; // the cable reels in after the drop
    h.cable.scale.y = len; h.hook.position.y = -len;
  }
}

/* ---------- the helicopter transport ----------
   A drawn map in two pieces (gen.path, gen.path2) with gen.at.flight: { lanes, gap, cage, T, via: [[x, z, y], ...] }.
   The first piece ends at a pickup: `lanes` cages side by side across the (widened) road, gap metres apart, cage
   metres before its end, each under a hovering helicopter. Drive into one and its helicopter lifts it, flies the via
   points (over the road you have driven) and sets it down at the same place across the start of the second piece,
   T seconds later on the clock (the same for everyone). The camera takes three shots meanwhile and cuts between them:
   lifting off, chasing it along the first v * (land - lift) * T metres of the via points, setting down at the top. */
const FLIGHT = { T: 10, v: 90, lanes: 5, gap: 7, cage: 12, drop: 8, lift: 0.2, land: 0.8, alt: 24, cable: 5, cageH: 2.6, away: 6 };
function flightOf(st) { return st && st.flyIdx >= 0 && st.P.at && st.P.at.flight; }
function flightLat(F, lane) { return (lane - ((F.lanes || FLIGHT.lanes) - 1) / 2) * (F.gap || FLIGHT.gap); }
function cageSpot(st, lane) { const F = flightOf(st), i = st.flyIdx - Math.round((F.cage || FLIGHT.cage) / DS), [x, z] = st.posAt(i, 1, flightLat(F, lane)); return { i, x, z, yaw: st.H[i], y: st.heightAt(x, z, i) }; }
// set down dropGap metres apart (default: as the cages): on a narrow track (a ski jump's inrun) close to its middle, or a
// car set down at the side slid off down the slope before it could get across
function dropSpot(st, lane) { const F = flightOf(st), i = st.flyIdx + 1 + Math.round((F.drop || FLIGHT.drop) / DS), [x, z] = st.posAt(i, 1, flightLat(F.dropGap ? Object.assign({}, F, { gap: F.dropGap }) : F, lane)); return { i, x, z, yaw: st.H[i], y: st.heightAt(x, z, i) }; }
// where the cage of a lane is t seconds into its flight: straight up, along the start of the via points, straight down
function flightPose(st, lane, t) {
  const F = flightOf(st), T = F.T || FLIGHT.T, a = cageSpot(st, lane), b = dropSpot(st, lane), u = clamp(t / T, 0, 1), A = FLIGHT.alt;
  if (u <= FLIGHT.lift) return { x: a.x, y: a.y + A * smoothstep(0, FLIGHT.lift, u), z: a.z, yaw: a.yaw, dir: a.yaw };
  if (u >= FLIGHT.land) return { x: b.x, y: b.y + A * smoothstep(1, FLIGHT.land, u), z: b.z, yaw: b.yaw, dir: b.yaw };
  const pts = [[a.x, a.y + A, a.z]].concat((F.via || []).map(p => [p[0], p[2], p[1]])).concat([[b.x, b.y + A, b.z]]);
  const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]));
  const d = Math.min(cum[cum.length - 1], (u - FLIGHT.lift) * T * (F.v || FLIGHT.v)); // the rest is cut
  let k = 1; while (k < pts.length - 1 && cum[k] < d) k++;
  const f = (d - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]), p = pts[k - 1], q = pts[k], dir = Math.atan2(q[0] - p[0], q[2] - p[2]);
  const turn = Math.min(smoothstep(FLIGHT.lift, FLIGHT.lift + 0.08, u), smoothstep(FLIGHT.land, FLIGHT.land - 0.08, u)); // swing round to the road's heading at either end
  const yaw = u < 0.5 ? a.yaw + wrapA(dir - a.yaw) * turn : b.yaw + wrapA(dir - b.yaw) * turn;
  return { x: lerp(p[0], q[0], f), y: lerp(p[1], q[1], f), z: lerp(p[2], q[2], f), yaw, dir };
}
// the cages and their helicopters, waiting over the pickup
SETPIECES.flight = (c) => {
  const { st, W } = c, F = flightOf(st); if (!F) return;
  const cb = new Batch(), fr = col('#c9a227'), mesh = col('#3a3d40');
  for (const [x, z] of [[-1.5, -2.9], [1.5, -2.9], [-1.5, 2.9], [1.5, 2.9]]) cb.add(P.box, mkMat(x, 0, z, 0, 0.18, FLIGHT.cageH, 0.18), fr); // corner posts
  cb.add(P.box, mkMat(0, -0.05, 0, 0, 3.2, 0.2, 6), mesh); cb.add(P.box, mkMat(0, FLIGHT.cageH - 0.12, 0, 0, 3.3, 0.16, 6.1), fr); // floor, roof frame
  for (const x of [-1.6, 1.6]) for (const y of [0.9, 1.8]) cb.add(P.box, mkMat(x, y, 0, 0, 0.06, 0.06, 5.8), mesh); // side rails
  const geo = cb.geometry();
  W.flight = { pairs: [] };
  for (let lane = 0; lane < (F.lanes || FLIGHT.lanes); lane++) {
    const h = alpHeli('#8a2a22'), cage = new THREE.Mesh(geo, MAT.vc); cage.castShadow = true;
    W.group.add(h.root); W.group.add(cage);
    W.flight.pairs.push(Object.assign(h, { cage, lane, t0: null }));
  }
};
SETPIECES.flight.reserve = (c) => {
  const { st, occAdd } = c, F = flightOf(st); if (!F) return;
  for (let lane = 0; lane < (F.lanes || FLIGHT.lanes); lane++) for (const q of [cageSpot(st, lane), dropSpot(st, lane)]) occAdd(q.x, q.z, 6);
};
function flightReset() { const W = G.W; if (W && W.flight) for (const p of W.flight.pairs) p.t0 = null; G.fly = null; G.flyT0 = null; }
// the free lane nearest a lateral position
function flightLane(lat) {
  const F = flightOf(G.st), pairs = G.W.flight.pairs; let best = null, bd = 1e9;
  for (const p of pairs) { const d = Math.abs(flightLat(F, p.lane) - lat) + (p.t0 != null ? 1000 : 0); if (d < bd) { bd = d; best = p; } }
  return best;
}
// a car reaching the pickup takes a cage (the player: G.fly; a rival: r.fly)
function flightCheck(c) {
  const st = G.st, F = flightOf(st); if (!F || !c.prog || !G.W.flight) return null;
  const i0 = st.flyIdx - Math.round((F.cage || FLIGHT.cage) / DS) - 1;
  if (c.prog.i < i0 || c.prog.i > st.flyIdx) return null;
  const pair = flightLane(c.prog.lat); pair.t0 = G.runTime;
  if (c === G.car) G.flyT0 = G.runTime;
  return { pair, lane: pair.lane, t0: G.runTime };
}
// one step of a carried car: in its cage on the clock; set down at the end. Returns true while it is still flying
function flightCarry(c, fly) {
  const st = G.st, F = flightOf(st), T = F.T || FLIGHT.T, t = G.runTime - fly.t0;
  if (t < T) { const q = flightPose(st, fly.lane, t); c.x = q.x; c.y = q.y + 0.25; c.z = q.z; c.yaw = q.yaw; c.vx = c.vz = c.vy = 0; c.w = 0; c.lastGy = c.y; return true; }
  const b = dropSpot(st, fly.lane); c.reset(b.x, b.y, b.z, b.yaw); c.hint = b.i; c.lastGy = b.y; c.y = b.y;
  return false;
}
// is your car in the air under its helicopter (a replay's clock too)? Its engine is off
function flightCarried() { const F = flightOf(G.st), t = F && G.flyT0 != null ? worksTime() - G.flyT0 : -1; return t >= 0 && t < (F.T || FLIGHT.T); }
// how loud the helicopters are: the nearest one to what the camera looks at (0..1); the start's, the pickup's, yours
function heliLevel() {
  const W = G.W; if (!W || !(W.flight || W.heliStart) || !['countdown', 'run', 'finish', 'crash', 'replay'].includes(G.state)) return 0;
  let d = 1e9; for (const h of (W.flight ? W.flight.pairs : []).concat(W.heliStart ? W.heliStart.helis : [])) if (h.root.visible) d = Math.min(d, h.root.position.distanceTo(G.camT));
  return smoothstep(HELI_HEAR.far, HELI_HEAR.near, d) ** 2;
}
const HELI_HEAR = { near: 10, far: 130 }; // m
// every frame: the waiting helicopters hover over their cages; one carrying a cage flies its path; after setting it
// down it climbs away and is gone
function flightStep(dt) {
  const W = G.W, st = G.st; if (!W || !W.flight) return;
  const t = G.state === 'countdown' ? 0 : worksTime(), F = flightOf(st), T = F.T || FLIGHT.T, K = FLIGHT;
  for (const p of W.flight.pairs) {
    const u = p.t0 == null || t < p.t0 ? -1 : t - p.t0;
    let q, cable = K.cable, gone = 0;
    if (u < 0) { const a = cageSpot(st, p.lane); q = { x: a.x, y: a.y, z: a.z, yaw: a.yaw }; }
    else if (u < T) q = flightPose(st, p.lane, u);
    else { const b = dropSpot(st, p.lane); q = { x: b.x, y: b.y, z: b.z, yaw: b.yaw }; gone = u - T; }
    p.cage.position.set(q.x, q.y, q.z); p.cage.rotation.y = q.yaw;
    const up = gone * gone * 3, fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
    p.root.visible = gone < K.away;
    p.root.position.set(q.x + fx * gone * gone * 2, q.y + K.cageH + cable + up + (u < 0 ? 0.25 * Math.sin(G.time * 1.2 + p.lane) : 0), q.z + fz * gone * gone * 2);
    p.root.rotation.set(gone ? -0.2 : 0, q.yaw, 0, 'YXZ');
    p.cable.scale.y = gone ? Math.max(0.3, cable - gone * 4) : cable; p.hook.position.y = -p.cable.scale.y;
    for (const r of p.rotors) r.rotation.y += dt * 24;
  }
}
// the camera while you fly: lifting off seen from the pickup, then chasing the helicopter over the road you have
// driven, then from beside the drop as it sets you down. Returns false when you are not flying
function flightCam() {
  if (!G.fly || G.state !== 'run') return false;
  const st = G.st, F = flightOf(st), T = F.T || FLIGHT.T, t = G.runTime - G.fly.t0, u = t / T, q = flightPose(st, G.fly.lane, t), cam = GFX.cam;
  if (u < FLIGHT.lift) { const a = cageSpot(st, G.fly.lane), [x, z] = st.posAt(a.i - 14, 1, 24); cam.position.set(x, a.y + 6, z); cam.fov = 40; }
  else if (u < FLIGHT.land) { const fx = Math.sin(q.dir), fz = Math.cos(q.dir); cam.position.set(q.x - fx * 40 + fz * 12, q.y + 16, q.z - fz * 40 - fx * 12); cam.fov = 48; cam.updateProjectionMatrix(); cam.lookAt(q.x + fx * 30, q.y - 14, q.z + fz * 30); G.camT.set(G.car.x, G.car.y, G.car.z); return true; }
  else { const b = dropSpot(st, G.fly.lane), [x, z] = st.posAt(b.i + 12, -1, 20); cam.position.set(x, b.y + 5, z); cam.fov = 40; }
  cam.updateProjectionMatrix(); cam.lookAt(q.x, q.y + 1.5, q.z); G.camT.set(G.car.x, G.car.y, G.car.z); G.camYaw = G.car.yaw; G.camDist = null;
  return true;
}

/* ---------- music near a spot (gen.at.music: [{ x, z, r }]) ----------
   An alpine polka (accordion, oom-pah bass) that plays at a place, louder the closer you are, silent beyond r metres.
   Scheduled a little ahead on the audio clock, only while you are in range. */
const FOLK = { bpm: 132, gain: 0.55, r: 170 };
// eight bars of 2/4 in F: [beat, midi note, beats]; the chords per bar as [root, third, fifth] (midi)
const FOLK_TUNE = [[0, 72], [0.5, 69], [1, 65], [1.5, 69], [2, 70], [2.5, 67], [3, 64], [3.5, 67], [4, 69], [4.5, 72], [5, 77], [5.5, 72], [6, 76], [7, 74, 1],
  [8, 72], [8.5, 69], [9, 65], [9.5, 69], [10, 70], [10.5, 74], [11, 72], [11.5, 70], [12, 69], [12.5, 67], [13, 64], [13.5, 67], [14, 65, 2]];
const FOLK_BARS = [[53, 57, 60], [48, 52, 55], [53, 57, 60], [48, 52, 58], [53, 57, 60], [46, 50, 53], [48, 52, 55], [53, 57, 60]];
function folkNote(out, t, m, dur, kind) {
  const c = AU.ctx, f = AU.mtof(m), g = c.createGain();
  if (kind === 'acc') { // the accordion: two reeds a little apart, a nasal band, a gentle swell
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.8; bp.connect(g);
    for (const [type, dt] of [['sawtooth', -9], ['square', 9]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = dt; const og = c.createGain(); og.gain.value = 0.16; o.connect(og); og.connect(bp); o.start(t); o.stop(t + dur + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.03); g.gain.setValueAtTime(0.5, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  } else { // the bass (oom) and the chord stabs (pah)
    const o = c.createOscillator(); o.type = kind === 'bass' ? 'triangle' : 'square'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'bass' ? 0.5 : 0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  g.connect(out);
}
function folkStep() {
  const st = G.st, spots = st && st.P.at && st.P.at.music; if (!spots || !AU.ready || !AU.ctx) return;
  const live = ['countdown', 'run', 'finish', 'crash', 'replay'].includes(G.state), pos = G.state === 'replay' && G.carMesh ? G.carMesh.root.position : G.car;
  let k = 0; if (live) for (const s of spots) k = Math.max(k, clamp(1 - Math.hypot(pos.x - s.x, pos.z - s.z) / (s.r || FOLK.r), 0, 1));
  const A = AU.folk || (AU.folk = { out: AU.ctx.createGain(), t: null, beat: 0 }), now = AU.ctx.currentTime;
  if (!A.wired) { A.out.gain.value = 0; A.out.connect(AU.amb); A.wired = true; }
  A.out.gain.setTargetAtTime(k * k * FOLK.gain, now, 0.25);
  if (k <= 0) { A.t = null; return; }
  if (A.t == null || A.t < now) { A.t = now + 0.05; A.beat = 0; }
  const half = 30 / FOLK.bpm; // an eighth note
  while (A.t < now + 0.3) {
    const b = A.beat, bar = FOLK_BARS[Math.floor(b / 2) % FOLK_BARS.length], inBar = b % 2;
    for (const [nb, m, len] of FOLK_TUNE) if (nb === b) folkNote(A.out, A.t, m, (len || 0.5) * half * 2 * 0.92, 'acc');
    if (inBar === 0) folkNote(A.out, A.t, bar[0] - 12, half * 0.9, 'bass');
    else if (inBar === 1) folkNote(A.out, A.t, bar[2] - 12, half * 0.9, 'bass');
    else for (const m of bar) folkNote(A.out, A.t, m + 12, half * 0.5, 'pah');
    A.beat = (b + 0.5) % 16; A.t += half;
  }
}

/* ---------- a ski jump's distance (gen.at.skiJump: { lip, board: [x, z, yaw], inrun, vmax, k, hs }, the board facing yaw) ----
   From the lip (metres along the road) to where the car first touches down again, measured along the road. The last
   jump shows on a big screen beside the finish, with everyone's in an online race. */
const SKIJUMP = { minAir: 0.4 };
SETPIECES.skiJump = (c) => {
  const { st, W, gy } = c, SJ = st.P.at.skiJump; if (!SJ || !SJ.board) return;
  const [x, z, yaw] = SJ.board, y = gy(x, z), { box } = lmTools(c);
  for (const s of [-6.5, 6.5]) box(x + Math.cos(yaw) * s, y - 0.3, z - Math.sin(yaw) * s, yaw, 0.6, 12, 0.6, '#3a3d40'); // the legs
  box(x, y + 6, z, yaw, 14.2, 7.4, 0.5, '#202326');
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const tex = new THREE.CanvasTexture(cv), mesh = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 6.7), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.position.set(x + Math.sin(yaw) * 0.27, y + 9.7, z + Math.cos(yaw) * 0.27); mesh.rotation.y = yaw; W.group.add(mesh); // facing yaw
  W.skiBoard = { cv, tex, key: null };
  skiBoardDraw(W.skiBoard, []);
};
function skiBoardDraw(B, rows) {
  const key = JSON.stringify(rows); if (key === B.key) return; B.key = key;
  const g = B.cv.getContext('2d'); g.fillStyle = '#0d1a2b'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffd23f'; g.font = 'bold 34px Arial'; g.fillText('JUMP DISTANCE', 24, 48);
  g.font = 'bold 30px Arial';
  if (!rows.length) { g.fillStyle = '#9fb3c8'; g.fillText('waiting for the first jump', 24, 130); }
  rows.slice(0, 5).forEach((r, k) => { g.fillStyle = r.me ? '#ffffff' : '#9fd3ff'; g.fillText(String(r.name).slice(0, 14), 24, 96 + k * 34); g.textAlign = 'right'; g.fillText(r.d.toFixed(1) + ' m', 488, 96 + k * 34); g.textAlign = 'left'; });
  B.tex.needsUpdate = true;
}
// a ski jump's start gate: on the inrun (inrun metres before the lip) no car goes faster than vmax m/s, so a faster car
// than the hill is built for still lands on it. 0 (no limit) everywhere else
function skiGate(c, st) {
  const SJ = st.P.at && st.P.at.skiJump, p = c.prog;
  return SJ && SJ.vmax && p && p.s > SJ.lip - (SJ.inrun || 0) && p.s <= SJ.lip ? SJ.vmax : 0;
}
// every physics step of a live run: off the lip, and where the car first touches down again
function skiJumpMeasure(c) {
  const st = G.st, SJ = st.P.at && st.P.at.skiJump, p = c.prog; if (!SJ || !p) return;
  if (!G.sj && p.s >= SJ.lip - 1 && p.s < SJ.lip + 12 && c.airT > 0.05) G.sj = { s: SJ.lip };
  else if (G.sj && c.airT === 0) { const d = p.s - G.sj.s; G.sj = null; if (d > 2) { G.jumpDist = d; popup(`${d.toFixed(1)} m jump`); } }
}
// every frame: the board shows the last jump, and everyone's in an online race
function skiJumpStep() {
  const st = G.st, SJ = st && st.P.at && st.P.at.skiJump; if (!SJ) return;
  if (G.W && G.W.skiBoard) {
    const rows = [];
    if (G.jumpDist != null) rows.push({ name: (typeof MP !== 'undefined' && MP.nick) || 'You', d: G.jumpDist, me: true });
    if (typeof MP !== 'undefined' && MP.r && MP.race) for (const q of MP.r.peers()) if (!q.sameTab && q.presence && typeof q.presence.jd === 'number' && q.presence.race && q.presence.race.id === MP.race.id) rows.push({ name: String(q.presence.nick || 'Driver').slice(0, 18), d: q.presence.jd });
    rows.sort((a, b) => b.d - a.d); skiBoardDraw(G.W.skiBoard, rows);
  }
}
function alpineStep(dt) { heliStartStep(dt); flightStep(dt); folkStep(); skiJumpStep(); speedCamStep(); }

/* ============================================================
   Alpine Lift (gen.landmarks 'alpine'): the props of an alpine stage, the dense fill along the road (LANDMARKS.alpine)
   and its set pieces. Where things are comes from gen.at.marks (metres along the road).
   ============================================================ */
const AL = { wood: '#7a5236', wood2: '#5c3d28', plaster: '#efe9dd', stone: '#9a9590', snow: '#f4f6f6', red: '#c8202d', orange: '#ef7424', blue: '#2a5aa8',
  dark: '#2a2b2d', steel: '#8f969b', glass: '#9fb8c8', ice: '#d6e6ee', green: '#3f6b3f', shutter: ['#3f6b4f', '#a8322c', '#2f4f6f', '#5c3d28'], jacket: ['#c8202d', '#2a5aa8', '#e8b42a', '#2f8a5a', '#e8742a', '#7a3a8a', '#f2f2f2'] };
const alMark = (st, k) => Math.round(st.P.at.marks[k] / DS);
/* ---------- the road's own look (gen.at.roadStyle 'alpine', the ribbon in c_world) ----------
   The snow is a groomed piste: blue-white, in the groomer's passes (bands `pass` metres wide out from the middle, a
   shade lighter and darker in turn, a thin ridge between them) and a soft ridge where the last pass ends at each edge,
   the cars' tracks a little darker down the middle. Tarmac keeps its colour, with slush at its margins and snow, not
   gravel, on the shoulders (on runway 1, the runway's tarmac). The lips of the jumps are packed snow. Only the first
   piece of the road, and never the ice (the lake, c6_ice) */
const AL_ROAD = { piste: '#dde4e9', snowEdge: '#c9d3da', bank: '#e9eef0', slush: '#bcc4c8', face: '#cbd4da', ridge: 0.3, pass: 4.4, rw: 0.09, passK: 0.018, ridgeK: 0.05, passMin: 6 };
ROAD_STYLES.alpine = {
  on: (st, i) => i < st.flyIdx - 2 && !st.surf.slice(Math.max(0, i - 5), i + 6).some(s => SURF_IDX[s] === 'ice'),
  // the groomer's passes: boundaries at fixed distances from the middle, each a thin ridge between two flat bands; only
  // on snow at least `passMin` wide (a narrow run is one pass, tarmac none), so the ribbon stays light
  offs: (st, i, hw) => {
    const K = AL_ROAD, a = hw - K.ridge, right = [0.9, 1.9], snow = hw >= K.passMin && st.surf.slice(Math.max(0, i - 4), i + 5).some(s => SURF_IDX[s] === 'snow');
    if (snow) for (let b = K.pass / 2; b < a - 0.8; b += K.pass) right.push(b - K.rw, b, b + K.rw);
    right.push(a, hw, hw + 1.7);
    return right.slice().reverse().map(d => -d).concat(right);
  },
  paint: (st, i, d, hw, base, ground, out) => {
    const K = AL_ROAD, ad = Math.abs(d), a = hw - K.ridge;
    let wSnow = 0; for (let k = -4; k <= 4; k++) wSnow += SURF_IDX[st.surf[clamp(i + k, 0, st.N - 1)]] === 'snow' ? 1 / 9 : 0;
    const sn = col(K.piste).clone().multiplyScalar(1 + fbm(i * 0.07, d * 0.02, st.seed * 3 + 8, 2) * 0.035), ta = base.clone();
    const k = Math.floor((ad + K.pass / 2 - 1e-3) / K.pass), onRidge = Math.abs(ad - (k - 0.5) * K.pass) < 1e-3 && k > 0; // which pass; on a boundary
    if (i * DS >= st.P.at.marks.runway) { if (ad > hw + 0.01) ta.copy(col(AIRFIELD.grey)); else if (ad < 1.95) ta.multiplyScalar(0.94); return out.copy(ta); } // on runway 1: its own tarmac to the sides
    if (ad > hw + 0.01) { sn.lerp(col(K.bank), 0.85); ta.copy(col(K.bank)).multiplyScalar(0.97); } // the shoulder: snow
    else if (ad > a + 0.01) { sn.copy(col(K.snowEdge)); ta.lerp(col(K.bank), 0.72); } // the edge: the groomer's last ridge, the plough's snow
    else if (ad < 1.95) { sn.multiplyScalar(0.965); ta.multiplyScalar(0.9); } // the cars' tracks down the middle
    else if (onRidge) sn.multiplyScalar(1 - K.ridgeK);
    else { sn.multiplyScalar(1 + (k % 2 ? K.passK : -K.passK * 0.4)); if (ad > a - 0.05) ta.lerp(col(K.slush), 0.55); } // slush at the tarmac's margin
    return out.copy(ta).lerp(sn, wSnow);
  },
  face: () => col(AL_ROAD.face),
};
function alTools(c) {
  const T = flTools(c), { st, R, gy, getB } = c, add = T.add, at = T.at, A = { T };
  // a pitched roof (P.roof: the ridge along yaw) under snow: the boards of the roof (`under`) show as a rim along the
  // eaves and the gable ends, the snow lies on top a little in from them with a snow guard across each slope, and
  // o.chimney puts a stone chimney with a snow cap on one slope. Only the boards draw on R (as the plain snowy roof
  // did), so nothing placed after a roof moves
  A.roof = (x, y, z, yaw, W, pitch, D, under, o = {}) => {
    getB(x, z).add(P.roof, mkMat(x, y, z, yaw, W, pitch, D), col(under || AL.wood2), 0.02, R.f);
    const e = o.eave || Math.min(0.45, W * 0.05), e2 = o.verge || Math.min(0.4, D * 0.035), W2 = W - 2 * e, lift = 0.08 + pitch * 2 * e / W;
    add(P.roof, x, y + lift, z, yaw, W2, pitch * W2 / W, D - 2 * e2, AL.snow);
    if (W > 5) for (const s of [-1, 1]) { const v = s * W2 * 0.34, [gx, gz] = at(x, z, yaw, 0, v); add(P.box, gx, y + lift + pitch * (W2 - 2 * Math.abs(v)) / W - 0.02, gz, yaw, 0.1, 0.2, D - 2 * e2 - 0.8, AL.wood2); } // the snow guards
    if (o.chimney) { // on one slope (which, by its place), toward the back
      const hs = hash2(Math.round(x * 7), Math.round(z * 7), 91), v = (hs < 0.5 ? -1 : 1) * W * 0.2, [cx, cz] = at(x, z, yaw, -D * 0.22, v), ry = y + pitch * (1 - 2 * Math.abs(v) / W);
      add(P.box, cx, ry - 0.4, cz, yaw, 0.75, 1.55, 0.75, AL.stone); add(P.box, cx, ry + 1.15, cz, yaw, 0.95, 0.16, 0.95, AL.snow);
    }
  };
  // a chalet facing yaw (+u toward the road): a stone base, plaster below and timber above, a wide snowy roof over
  // timber eaves with a chimney, framed windows with painted shutters, a balcony with a railing and red flower boxes
  A.chalet = (x, z, yaw, w, d, h, o = {}) => {
    const g0 = T.ground(x, z, yaw, w + 2, d + 2) - 0.3, P2 = (u, v) => at(x, z, yaw, u, v);
    add(P.box, x, g0, z, yaw, w, 1.3, d, AL.stone, 0.04);
    add(P.box, x, g0 + 1.3, z, yaw, w, h * 0.45, d, o.wall || R.pick([AL.plaster, '#e8dfcc', '#f1e9d8']), 0.03);
    add(P.box, x, g0 + 1.3 + h * 0.45, z, yaw, w, h * 0.55 - 1.3, d, R.pick([AL.wood, AL.wood2, '#8a5d3a']), 0.04);
    A.roof(x, g0 + h, z, yaw, w * 1.32, o.pitch || h * 0.32, d * 1.3, AL.wood2, { chimney: true });
    const sh = AL.shutter[Math.floor(hash2(Math.round(x), Math.round(z), 17) * AL.shutter.length)]; // one colour of shutters per house
    for (const v of [-w / 3, 0, w / 3]) for (const y of [g0 + 2.1, g0 + h * 0.62]) {
      const [px, pz] = P2(d / 2 + 0.04, v); add(P.box, px, y, pz, yaw, 0.9, 1.0, 0.06, AL.glass);
      { const [fx, fz] = P2(d / 2 + 0.02, v); add(P.box, fx, y - 0.1, fz, yaw, 1.12, 1.2, 0.05, AL.wood2); } // the frame
      for (const s of [-0.68, 0.68]) { const [qx, qz] = P2(d / 2 + 0.05, v + s); add(P.box, qx, y - 0.05, qz, yaw, 0.36, 1.1, 0.05, sh); }
    }
    const [bx, bz] = P2(d / 2 + 0.6, 0); add(P.box, bx, g0 + h * 0.5, bz, yaw, w * 0.9, 0.15, 1.2, AL.wood2); // the balcony
    { const [fx, fz] = P2(d / 2 + 1.08, 0); add(P.box, fx, g0 + h * 0.5 + 0.75, fz, yaw, w * 0.9, 0.3, 0.3, AL.red, 0.05); add(P.box, fx, g0 + h * 0.5 + 0.6, fz, yaw, w * 0.9 + 0.04, 0.16, 0.34, AL.green); } // flower boxes, their leaves
    { const [rx, rz] = P2(d / 2 + 1.15, 0); add(P.box, rx, g0 + h * 0.5 + 0.15, rz, yaw, w * 0.9, 0.45, 0.08, AL.wood); for (const s of [-1, 1]) { const [ex, ez] = P2(d / 2 + 0.6, s * w * 0.45); add(P.box, ex, g0 + h * 0.5 + 0.15, ez, yaw, 0.08, 0.6, 1.2, AL.wood); } } // the railing
    T.solid(x, z, yaw, w + 0.4, d + 1.4); c.occAdd(x, z, Math.hypot(w, d) / 2 + 1.5);
  };
  A.church = (x, z, yaw) => {
    const g0 = T.ground(x, z, yaw, 10, 18) - 0.3; add(P.box, x, g0, z, yaw, 9, 7, 16, AL.plaster, 0.02);
    A.roof(x, g0 + 7, z, yaw, 11, 3.6, 17, '#5f5a55');
    for (const v of [-4.52, 4.52]) for (let u = -5; u <= 3; u += 4) { const [px, pz] = at(x, z, yaw, u, v); add(P.box, px, g0 + 2.4, pz, yaw + Math.PI / 2, 1.0, 2.6, 0.06, AL.glass); } // tall windows down both sides
    const [tx, tz] = at(x, z, yaw, 9, 0); add(P.box, tx, g0, tz, yaw, 4, 17, 4, AL.plaster); add(P.dodec, tx, g0 + 18.5, tz, 0, 2.3, 2.6, 2.3, '#4f6f5a'); add(P.cone5, tx, g0 + 20.3, tz, 0, 0.9, 3, 0.9, '#4f6f5a'); add(P.cyl5, tx, g0 + 23, tz, 0, 0.06, 1.6, 0.06, '#c9a227');
    T.solid(x, z, yaw, 10, 22); c.occAdd(x, z, 13);
  };
  // a person: a jacket, dark trousers, a hat; on skis if `ski`
  A.person = (x, z, yaw, ski) => {
    const y = gy(x, z), cl = R.pick(AL.jacket); add(P.box, x, y, z, yaw, 0.38, 0.85, 0.3, '#2b2c30'); add(P.box, x, y + 0.85, z, yaw, 0.5, 0.75, 0.34, cl); add(P.box, x, y + 1.6, z, yaw, 0.26, 0.28, 0.26, '#e8c9a8'); add(P.box, x, y + 1.86, z, yaw, 0.3, 0.14, 0.3, R.pick(AL.jacket));
    if (ski) for (const v of [-0.14, 0.14]) { const [sx, sz] = at(x, z, yaw, 0, v); add(P.box, sx, y + 0.02, sz, yaw, 0.09, 0.04, 1.8, R.pick(['#c8202d', '#222', '#2a5aa8'])); }
  };
  // an orange safety net between two points: posts every 3 m and the net panels
  A.net = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
    for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), z = lerp(z0, z1, k / n), y = gy(x, z); add(P.box, x, y - 0.2, z, 0, 0.08, 1.9, 0.08, AL.dark); if (k < n) { const xm = lerp(x0, x1, (k + 0.5) / n), zm = lerp(z0, z1, (k + 0.5) / n); add(P.box, xm, gy(xm, zm) + 0.3, zm, yaw, 0.04, 1.3, L / n, AL.orange, 0.05); } }
  };
  A.flag = (x, z, cl) => { const y = gy(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.05, 6.5, 0.05, '#d8dadb'); add(P.box, x + 0.55, y + 5.2, z, 0, 1.1, 1.1, 0.04, cl || R.pick(AL.jacket)); };
  A.gate = (x, z, yaw, cl) => { const y = gy(x, z); for (const v of [-0.6, 0.6]) { const [px, pz] = at(x, z, yaw, 0, v); add(P.cyl5, px, y - 0.1, pz, 0, 0.04, 1.9, 0.04, cl); } add(P.box, x, y + 0.9, z, yaw, 1.2, 0.8, 0.04, cl); };
  A.rock = (x, z, s) => { const y = gy(x, z); add(P.dodec, x, y - 0.4 * s, z, R.f() * 6, s * R.range(0.9, 1.4), s * R.range(0.6, 1), s * R.range(0.9, 1.4), R.pick(c.B.rock), 0.05); add(P.ico, x, y + 0.35 * s, z, R.f() * 6, s * 0.8, s * 0.25, s * 0.8, AL.snow); c.occAdd(x, z, s * 1.4); };
  A.drift = (x, z, s) => add(P.ico, x, gy(x, z) - 0.3 * s, z, R.f() * 6, s * 1.6, s * 0.55, s * 1.1, AL.snow, 0.02);
  A.lamp = (x, z) => T.lamp(x, z, 5.5);
  A.bench = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y + 0.45, z, yaw, 1.6, 0.08, 0.45, AL.wood); add(P.box, x, y, z, yaw, 1.4, 0.45, 0.3, AL.dark); };
  A.sled = (x, z, yaw) => { const y = gy(x, z); add(P.box, x, y + 0.2, z, yaw, 0.6, 0.12, 1.3, AL.red); };
  A.hut = (x, z, yaw, cl) => { const g0 = T.ground(x, z, yaw, 2.6, 2.6) - 0.1; add(P.box, x, g0, z, yaw, 2.2, 2.0, 2.2, cl || R.pick(['#c8202d', '#2a5aa8', '#e8b42a', '#2f8a5a'])); A.roof(x, g0 + 2, z, yaw, 2.6, 0.8, 2.6, AL.wood2); c.occAdd(x, z, 2.2); };
  A.woodpile = (x, z, yaw) => { const y = gy(x, z); for (let k = 0; k < 6; k++) add(P.cyl8, x + (k % 3 - 1) * 0.42, y + 0.2 + Math.floor(k / 3) * 0.4, z, yaw, 0.2, 1.6, 0.2, AL.wood, 0.1, Math.PI / 2); };
  return A;
}

/* ---------- the dense fill: what stands beside each stretch of the road ---------- */
LANDMARKS.alpine = (c) => {
  const { st, R } = c, A = alTools(c), T = A.T, m = (k) => alMark(st, k), L1 = st.flyIdx, F0 = L1 + 1;
  const edge = (i) => (st.edge ? st.edge(Math.round(clamp(i, 0, st.N - 1))) : st.half);
  const forest = (x, z, d) => { if (d > 7 && R.chance(0.62)) c.addTree(x, z, R.range(0.85, 1.35), 'pine'); else if (R.chance(0.12)) A.rock(x, z, R.range(0.8, 1.6)); else if (R.chance(0.25)) A.drift(x, z, R.range(0.8, 1.6)); };
  const fill = (a, b, reach, step, pick) => {
    for (let i = Math.max(2, a); i < Math.min(st.N - 2, b); i += step / DS) for (const side of [1, -1]) for (let d = edge(i) + 2.4; d < reach + edge(i); d += step) {
      const [x, z] = st.posAt(i + R.range(-0.4, 0.4) * step / DS, side, d + R.range(-0.45, 0.45) * step);
      if (!c.roadOK(x, z, 1.8) || !c.occFree(x, z, 0.9)) continue;
      pick(x, z, d - edge(i), i, side);
    }
  };
  // houses face the road, a row each side every `gap` metres, set back `back`
  const street = (a, b, gap, back) => { for (let i = a; i < b; i += gap / DS) for (const side of [1, -1]) {
    if (R.chance(0.12)) continue; const d = edge(i) + back + R.range(0, 4), [x, z] = st.posAt(i, side, d);
    if (!c.roadOK(x, z, back - 1) || !c.occFree(x, z, 6)) continue;
    A.chalet(x, z, T.face(i, side), R.range(8, 11), R.range(8, 10), R.range(7, 9.5));
    if (R.chance(0.5)) { const [lx, lz] = st.posAt(i + 3, side, edge(i) + 2.4); if (c.occFree(lx, lz, 0.5)) A.lamp(lx, lz); }
  } };
  // the top: the start's snowfield with flags, then forest down to the alm
  fill(2, m('alm') - 30, 42, 4.5, (x, z, d) => { if (d < 9 && R.chance(0.1)) A.flag(x, z); else forest(x, z, d); });
  // the alm and the black run: open slopes, nets along the run, pines behind
  fill(m('alm') - 30, m('blackEnd') + 20, 45, 4, (x, z, d, i, side) => { if (d < 4 && R.chance(0.08)) A.person(x, z, T.face(i, side), true); else if (d > 9) forest(x, z, d); });
  // the gondola and the drop: forest
  fill(m('blackEnd') + 20, m('village') - 10, 45, 4, (x, z, d) => forest(x, z, d));
  // the village: chalets both sides, a church, lamps, people, sleds and woodpiles; forest behind
  street(m('village'), m('villageEnd'), 17, 9);
  { const i = Math.round((m('village') + m('villageEnd')) / 2), [x, z] = st.posAt(i, 1, edge(i) + 16); if (c.occFree(x, z, 12)) A.church(x, z, T.face(i, 1)); }
  fill(m('village'), m('villageEnd'), 40, 3.5, (x, z, d, i, side) => { const r = R.f(); if (d < 4) { if (r < 0.2) A.person(x, z, T.face(i, side) + R.range(-1, 1)); else if (r < 0.26) A.bench(x, z, T.face(i, side)); else if (r < 0.3) A.sled(x, z, R.f() * 6); } else if (r < 0.1) A.woodpile(x, z, T.face(i, side)); else if (d > 22) forest(x, z, d); else if (r < 0.3) A.drift(x, z, 1); });
  // down to the railway: forest; the ski race slope: spectators behind its nets
  fill(m('villageEnd'), m('slope'), 45, 4, (x, z, d) => forest(x, z, d));
  fill(m('slope'), m('cam'), 42, 4, (x, z, d, i, side) => { if (d < 7 && d > 3 && R.chance(0.3)) A.person(x, z, T.face(i, side)); else if (d > 10) forest(x, z, d); });
  // the airfield: open snow, a few people
  fill(m('cam'), m('runway'), 40, 4, (x, z, d) => { if (d > 8) forest(x, z, d); });
  fill(m('runway'), L1 - 4, 46, 5, (x, z, d) => { if (d < 16) return; const r = R.f(); if (r < 0.12) A.drift(x, z, R.range(0.8, 1.5)); else if (r < 0.16) A.person(x, z, R.f() * 6); });
  // the finale: spectators packed along the ski jump's outrun
  const sj = st.P.at.skiJump ? Math.round((st.P.at.skiJump.lip - 35) / DS) : F0 + Math.round(120 / DS); // from just above the lip
  fill(sj, st.N - 2, 30, 3, (x, z, d, i, side) => { if (d < 8 && d > 2 && R.chance(0.55)) A.person(x, z, T.face(i, side) + R.range(-0.5, 0.5)); else if (d > 14) forest(x, z, d); });
  fill(F0, sj, 40, 4.5, (x, z, d) => { if (d > 8) forest(x, z, d); });
};

/* ---------- Alpine Lift's set pieces ---------- */
const gapNear = (st, k) => st.gaps.find(g => !g.fly && Math.abs(g.a * DS - st.P.at.marks[k]) < 6);
// the alm in the gully under the first jump: a hut with a terrace, tables, umbrellas and its guests (the music plays here)
SETPIECES.alm = (c) => {
  const { st, R } = c, A = alTools(c), T = A.T, g = gapNear(st, 'alm'); if (!g) return;
  const m = (g.a + g.b) / 2, [x, z] = st.posAt(m, 1, -14), yaw = st.H[Math.round(m)] + Math.PI / 2, y = c.gy(x, z) - 0.2;
  T.add(P.box, x, y, z, yaw, 9, 1.2, 7, AL.stone); T.add(P.box, x, y + 1.2, z, yaw, 9, 2.2, 7, AL.wood, 0.04);
  A.roof(x, y + 3.4, z, yaw, 11.5, 1.6, 9, AL.wood2, { chimney: true });
  for (const v of [-2.5, 2.5]) { const [wx, wz] = T.at(x, z, yaw, 3.55, v); T.add(P.box, wx, y + 1.7, wz, yaw, 1, 1, 0.06, AL.glass); }
  const [dx, dz] = T.at(x, z, yaw, 7.5, 0); T.add(P.box, dx, y + 0.4, dz, yaw, 9, 0.25, 8, AL.wood2); // the terrace
  for (let k = 0; k < 4; k++) { const [tx, tz] = T.at(dx, dz, yaw, (k % 2 - 0.5) * 3.6, (k < 2 ? -1 : 1) * 2.4); T.table(tx, tz, yaw); T.umbrella(tx, tz, R.pick([AL.red, '#f2f2f2', AL.blue])); for (const s of [-1, 1]) { const [px, pz] = T.at(tx, tz, yaw, s * 1.1, 0); A.person(px, pz, yaw + (s > 0 ? Math.PI : 0)); } }
  c.addBox(x, z, 4.5, 3.5, yaw, 'house', [y - 1, y + 4.5]); c.occAdd(x, z, 9);
};
// the black run: a black-diamond warning sign each side at its top, "steep" boards, orange nets along both edges
SETPIECES.blackRun = (c) => {
  const { st } = c, A = alTools(c), T = A.T, a = alMark(st, 'alm') + 30, b = alMark(st, 'blackEnd');
  for (const side of [1, -1]) {
    { // the black diamond, drawn as a shape (a glyph came out small and soft on its board)
      const [x, z] = st.posAt(a, side, st.edge(a) + 3), yaw = T.face(a, side), y = c.gy(x, z) + 1.2, [dx, dz] = T.at(x, z, yaw, 0.08, 0);
      T.add(P.boxC, x, y + 1.2, z, yaw, 2.4, 2.4, 0.12, '#f1ede4'); T.add(P.boxC, dx, y + 1.2, dz, yaw, 1.3, 1.3, 0.04, '#141414', 0, 0, Math.PI / 4);
      for (const v of [-0.9, 0.9]) { const [px, pz] = T.at(x, z, yaw, 0, v); T.add(P.box, px, c.gy(px, pz) - 0.3, pz, yaw, 0.16, y - c.gy(px, pz) + 0.3, 0.16, FL.dark); }
      c.occAdd(x, z, 1.7);
    }
    const [x2, z2] = st.posAt(a + 8, side, st.edge(a + 8) + 3); T.sign(x2, z2, T.face(a + 8, side), 3.6, 1.4, 'ACHTUNG\nSTEIL', { bg: '#f2c11d', fg: '#111', lift: 1.0, weight: 700 });
    for (let i = a + 14; i < b; i += 6) { const [x0, z0] = st.posAt(i, side, st.edge(i) + 1.6), [x1, z1] = st.posAt(i + 6, side, st.edge(i + 6) + 1.6); A.net(x0, z0, x1, z1); }
  }
};
// the gondola: a cable along the gully under the second jump, a tower each side well clear of the road, cabins going
// both ways below the jumpers (scenery only)
SETPIECES.gondola = (c) => {
  const { st, W } = c, A = alTools(c), T = A.T, g = gapNear(st, 'gond'); if (!g) return;
  const m = (g.a + g.b) / 2, i = Math.round(m), h = st.H[i], lx = Math.cos(h), lz = -Math.sin(h), [cx, cz] = st.posAt(m, 1, 0);
  const floor = c.gy(cx, cz), cy = floor + 4.2, S = 130; // the cable sags to 4.2 m above the gully floor at the road
  const tower = (s) => { const x = cx + lx * s, z = cz + lz * s, y = c.gy(x, z); T.add(P.box, x, y - 0.3, z, h, 1.2, cy + 6 - y, 1.2, AL.steel); T.add(P.box, x, cy + 5.5, z, h, 1.4, 0.6, 6, AL.steel); c.addBox(x, z, 0.8, 0.8, h, 'pole'); c.occAdd(x, z, 3); return [x, cy + 5.8, z]; };
  const p0 = tower(-S), p1 = tower(S);
  for (const side of [-1.9, 1.9]) { const ox = Math.sin(h) * side, oz = Math.cos(h) * side, mid = [cx + ox, cy, cz + oz];
    for (const [a, b] of [[p0, mid], [mid, p1]]) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), pit = Math.atan2(b[1] - a[1], L); T.add(P.box, (a[0] + ox * (a === mid ? 0 : 1) + b[0] + ox * (b === mid ? 0 : 1)) / 2, (a[1] + b[1]) / 2, (a[2] + oz * (a === mid ? 0 : 1) + b[2] + oz * (b === mid ? 0 : 1)) / 2, yaw, 0.06, 0.06, Math.hypot(L, b[1] - a[1]), AL.dark, 0, -pit); } }
  const cab = new Batch(); cab.add(P.box, mkMat(0, -2.6, 0, 0, 1.9, 2.0, 1.9), col(AL.red)); cab.add(P.box, mkMat(0, -1.7, 0, 0, 1.95, 0.7, 1.95), col(AL.glass)); cab.add(P.box, mkMat(0, -0.6, 0, 0, 0.1, 0.6, 0.1), col(AL.dark));
  const geo = cab.geometry(); W.movers = W.movers || [];
  const yAt = (s) => { const u = Math.abs(s) / S; return cy + (p0[1] - cy) * u * u; }; // the cable's sag
  for (let n = 0; n < 6; n++) for (const dir of [1, -1]) {
    const mesh = new THREE.Mesh(geo, MAT.vc); mesh.castShadow = true; W.group.add(mesh);
    const side = dir * 1.9, off = n / 6;
    W.movers.push({ mesh, pose: (t) => { const s = ((((t * 5 / (2 * S)) * dir + off) % 1 + 1) % 1) * 2 * S - S; return { x: cx + lx * s + Math.sin(h) * side, y: yAt(s), z: cz + lz * s + Math.cos(h) * side, ry: h }; } });
  }
};
// the mountain railway (scenery only: it never touches a car): out of a tunnel's portal just before the third jump's
// cut, through the cut under the jumpers and away to the south. A red train runs it, through the cut as a silver-pace
// driver flies over
const RAIL_IN = [[-230, 150], [-180, 110], [-110, 85], [-50, 80]], RAIL_OUT = [[30, 335], [52, 420], [40, 520], [0, 600]]; // [x, z] before and after the cut
SETPIECES.railway = (c) => {
  const { st, W, R } = c, A = alTools(c), T = A.T, g = gapNear(st, 'train'); if (!g) return;
  const [jx, jz] = st.posAt((g.a + g.b) / 2, 1, 0), floor = c.gy(jx, jz) + 0.2;
  // through the cut along its axis (square to the road), 85 m each way, from its north end to its south end
  const hc = st.H[Math.round((g.a + g.b) / 2)], ax = Math.cos(hc), az = -Math.sin(hc), sg = az < 0 ? 1 : -1;
  const pts = RAIL_IN.map(p => p.slice()).concat([[jx + sg * ax * 85, jz + sg * az * 85], [jx, jz], [jx - sg * ax * 85, jz - sg * az * 85]], RAIL_OUT.map(p => p.slice()));
  const dense = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); for (let q = 0; q < n; q++) dense.push([lerp(a[0], b[0], q / n), lerp(a[1], b[1], q / n)]); } dense.push(pts[pts.length - 1]);
  const kb = dense.findIndex(p => Math.hypot(p[0] - jx, p[1] - jz) < 4);
  // where it crosses the pass road: high enough to clear it
  let kv = -1, kd = 1e9; for (let k = 0; k < kb - 20; k++) { const d = st.roadDist(dense[k][0], dense[k][1]); if (d < kd) { kd = d; kv = k; } } if (kd > 6) kv = -1;
  const iv = kv >= 0 ? st.nearestIdx(dense[kv][0], dense[kv][1], 3) : -1, over = iv >= 0 ? st.Y[iv] + 8.5 : 0;
  let ys = dense.map(([x, z]) => c.gy(x, z));
  for (let pass = 0; pass < 8; pass++) ys = ys.map((y, k) => (ys[Math.max(0, k - 2)] + ys[Math.max(0, k - 1)] + y + ys[Math.min(ys.length - 1, k + 1)] + ys[Math.min(ys.length - 1, k + 2)]) / 5);
  const cutD = (k) => Math.hypot(dense[k][0] - jx, dense[k][1] - jz); // the cut runs straight across the road, ~100 m each way
  for (let k = 0; k < ys.length; k++) { ys[k] = lerp(c.gy(dense[k][0], dense[k][1]) + 0.2, ys[k], smoothstep(80, 110, cutD(k))); if (kv >= 0) { const dv = Math.abs(k - kv); ys[k] = lerp(over, ys[k], smoothstep(4, 22, dv)); } }
  const cum = [0]; for (let k = 1; k < dense.length; k++) cum.push(cum[k - 1] + Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1]));
  // the tunnel the train comes out of: a rocky hill over the line from 60 to 150 m before the cut, its portal facing the cut
  const tun = (k) => k < kb && cutD(k) > 60 && cutD(k) < 150;
  const inTunnel = (k) => tun(k) || (c.gy(dense[k][0], dense[k][1]) > ys[k] + 3.5 && cutD(k) > 20);
  let kp = kb; while (kp > 1 && cutD(kp - 1) <= 60) kp--;
  for (let k = 0; k < kb; k++) if (tun(k) && k % 3 === 0) { const [x, z] = dense[k]; c.getB(x, z).add(P.dodec, mkMat(x, ys[k] - 2, z, k, 13, 9 + 3 * Math.sin(k), 11), col(R.pick(c.B.rock)), 0.05, R.f); c.getB(x, z).add(P.ico, mkMat(x, ys[k] + 5.5 + 3 * Math.sin(k), z, k, 9, 2.5, 8), col(AL.snow)); c.occAdd(x, z, 10); }
  for (let k = 0; k < dense.length - 1; k++) {
    const [x, z] = dense[k], [x2, z2] = dense[k + 1], yaw = Math.atan2(x2 - x, z2 - z), L = Math.hypot(x2 - x, z2 - z), y = ys[k], gd = c.gy(x, z), rd = st.roadDist(x, z);
    if (inTunnel(k)) continue;
    if (rd < 9 && cutD(k) > 12 && (kv < 0 || Math.abs(k - kv) > 4)) continue; // only across the road over the viaduct or in the cut
    T.add(P.box, x, y - 0.1, z, yaw, 2.6, 0.3, L + 0.2, '#8a8580'); for (const v of [-0.72, 0.72]) { const [rx, rz] = T.at(x, z, yaw, 0, v); T.add(P.box, rx, y + 0.2, rz, yaw, 0.08, 0.12, L + 0.1, '#5a5d60'); }
    if (gd < y - 2.2) { // a stone viaduct: a deck with a parapet, a pier every other span (never on the road)
      T.add(P.box, x, y - 1.4, z, yaw, 3.8, 1.3, L + 0.3, '#b3aa9c', 0.03);
      for (const v of [-1.85, 1.85]) { const [px, pz] = T.at(x, z, yaw, 0, v); T.add(P.box, px, y - 0.1, pz, yaw, 0.25, 0.7, L + 0.3, '#a59c90'); }
      if (k % 2 === 0 && rd > st.half + 2.5) { T.add(P.box, x, gd - 1, z, yaw, 3.4, y - 1.4 - gd + 1, 2.4, '#a59c90', 0.04); c.addBox(x, z, 1.7, 1.2, yaw, 'wall', [gd - 1, y]); }
    }
  }
  // the tunnel portals: a stone face round a dark mouth, the hillside over it
  for (const k of [kp, ...(() => { for (let q = kp - 2; q > 0; q--) if (!inTunnel(q)) return [q + 1]; return []; })()]) {
    const [px, pz] = dense[k], k2 = Math.min(dense.length - 1, k + 1), pyaw = Math.atan2(dense[k2][0] - px, dense[k2][1] - pz) + (k < kp ? Math.PI : 0), py = ys[k];
    T.add(P.box, px, py - 0.5, pz, pyaw, 7, 7, 1.6, '#8f8a84', 0.04); { const [ix, iz] = T.at(px, pz, pyaw, 0.85, 0); T.add(P.box, ix, py - 0.2, iz, pyaw, 3.8, 4.8, 0.2, '#1c1d1f'); }
    c.occAdd(px, pz, 6);
  }
  // the train: a red engine and two coaches at 14 m/s, the engine through the cut a second before a silver-pace driver
  // flies over it; hidden in the tunnel
  W.movers = W.movers || [];
  const tb = new Batch(); tb.add(P.box, mkMat(0, 0.5, 0, 0, 2.6, 2.6, 11), col(AL.red)); tb.add(P.box, mkMat(0, 1.6, 0, 0, 2.65, 0.8, 10), col(AL.glass)); tb.add(P.box, mkMat(0, 3.1, 0, 0, 2.2, 0.2, 10.5), col('#d8d4cc')); tb.add(P.box, mkMat(0, 0, 0, 0, 2.2, 0.5, 10), col(AL.dark));
  const tg = tb.geometry(), V = 14, due = () => paceTime(st.P.at.marks.train + 9) - (cum[kb] + 14) / V;
  for (let n = 0; n < 3; n++) {
    const mesh = new THREE.Mesh(tg, MAT.vc); mesh.castShadow = true; W.group.add(mesh);
    W.movers.push({ mesh, pose: (t) => { const s = (t - due()) * V - n * 11.8; if (s < 0 || s > cum[cum.length - 1] - 6) return null; let k = 1; while (k < cum.length - 1 && cum[k] < s) k++; if (inTunnel(k)) return null; const f = (s - cum[k - 1]) / (cum[k] - cum[k - 1]), a = dense[k - 1], b = dense[k]; return { x: lerp(a[0], b[0], f), y: lerp(ys[k - 1], ys[k], f), z: lerp(a[1], b[1], f), ry: Math.atan2(b[0] - a[0], b[1] - a[1]) }; } });
  }
};
// the ski race slope: gates down both edges in turn, orange nets, a start hut, a timing board at its foot
SETPIECES.skiRace = (c) => {
  const { st } = c, A = alTools(c), T = A.T, a = alMark(st, 'slope'), b = alMark(st, 'cam');
  for (const side of [1, -1]) for (let i = a + 4; i < b - 4; i += 6) { const [x0, z0] = st.posAt(i, side, st.edge(i) + 1.4), [x1, z1] = st.posAt(i + 6, side, st.edge(i + 6) + 1.4); A.net(x0, z0, x1, z1); }
  let k = 0; for (let i = a + 10; i < b - 10; i += 13, k++) { const side = k % 2 ? 1 : -1, [x, z] = st.posAt(i, side, st.edge(i) - 1.2); A.gate(x, z, st.H[i], k % 2 ? AL.red : AL.blue); }
  { const [x, z] = st.posAt(a + 2, 1, st.edge(a) + 6); A.hut(x, z, T.face(a, 1), AL.red); }
  { const [x, z] = st.posAt(b - 6, -1, st.edge(b - 6) + 6); T.sign(x, z, T.face(b - 6, -1), 6, 2, 'ZIEL · 1:42.37', { bg: '#1d1f22', fg: '#f2c11d', lift: 2.6, weight: 700 }); }
};
// the speed camera at the foot of the ski slope: a grey box on a post that flashes as you pass and shows your speed,
// on its housing (a lens in a ring, the flash) and on a speed display below it that faces the oncoming cars: dashes
// until you pass, then your speed in LED digits, red over the limit
// the limit and the fine (Swiss francs, rounded to `step`): `base` from the first km/h over, and it climbs with the square
// of what is over; snap: how far before the gantry (m) it takes its picture; the gantry's clear height and the display
const SPEEDCAM = { limit: 40, base: 40, sq: 0.6, step: 10, snap: 10, up: 5.2, w: 3.6, h: 1.8, px: 512, tilt: 0.75, fov: 34, pw: 480, ph: 320 };
const speedFine = (kmh) => kmh <= SPEEDCAM.limit ? 0 : Math.round((SPEEDCAM.base + SPEEDCAM.sq * (kmh - SPEEDCAM.limit) ** 2) / SPEEDCAM.step) * SPEEDCAM.step;
// the speed camera hangs from a gantry over the middle of the road: the camera and, beside it, a display that shows your speed
SETPIECES.speedCam = (c) => {
  const { st, W } = c, T = alTools(c).T, K = SPEEDCAM, i = alMark(st, 'cam'), y = st.Y[i], yaw = st.H[i] + Math.PI, hw = st.edge(i) + 1.1;
  for (const side of [1, -1]) {
    const [px, pz] = st.posAt(i, side, hw), py = c.gy(px, pz);
    T.add(P.box, px, py - 0.4, pz, yaw, 0.28, y + K.up + 0.4 - py, 0.28, AL.steel); c.addBox(px, pz, 0.3, 0.3, yaw, 'pole');
  }
  const [x, z] = st.posAt(i, 1, 0); T.add(P.box, x, y + K.up, z, yaw, hw * 2 + 0.28, 0.3, 0.3, AL.steel);
  const box = (f, r, dy, w, h, d, col) => { const [bx, bz] = T.at(x, z, yaw, f, r); T.add(P.box, bx, y + K.up + dy, bz, yaw, w, h, d, col); };
  box(0.2, 0, -0.35, 2.2, 1.5, 1.1, '#e8862e'); box(0.2, 0, 1.15, 2.35, 0.1, 1.3, '#e8862e'); // the camera and its hood, orange to be seen from above
  box(0.76, 0.3, -0.05, 0.6, 0.6, 0.06, '#3a3d40'); box(0.79, 0.3, 0.04, 0.42, 0.42, 0.06, '#1c1d1f'); box(0.76, -0.36, -0.1, 0.3, 0.75, 0.06, '#f4f6f6'); // the lens in its ring, the flash
  // the display beside it, tipped up towards the following camera
  const side = 3.3, [dx, dz] = T.at(x, z, yaw, 0.35, side), nx = Math.sin(yaw), nz = Math.cos(yaw);
  box(0.1, side, 0.1, K.w + 0.14, 0.9, 0.2, '#26282a');
  const cv = document.createElement('canvas'); cv.width = K.px; cv.height = Math.round(K.px * K.h / K.w);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(K.w, K.h), new THREE.MeshLambertMaterial({ map: tex })); // the signs' material: no new shader
  mesh.position.set(dx + nx * 0.12, y + K.up + 0.85, dz + nz * 0.12); mesh.rotation.set(-K.tilt, yaw, 0, 'YXZ'); W.group.add(mesh);
  W.speedCam = { i, eye: [x + nx * 0.9, y + K.up + 0.2, z + nz * 0.9], disp: { cv, tex, key: null } };
  speedCamDraw(W.speedCam.disp, null);
};
// the display: kmh, or dashes (null). Redrawn only when it changes
function speedCamDraw(D, kmh) {
  const key = String(kmh); if (key === D.key) return; D.key = key;
  const g = D.cv.getContext('2d'), w = D.cv.width, h = D.cv.height, fast = kmh != null && kmh > SPEEDCAM.limit;
  g.fillStyle = '#101112'; g.fillRect(0, 0, w, h);
  g.fillStyle = kmh == null ? '#4a514a' : fast ? '#ff5a3c' : '#86ff6a'; g.textBaseline = 'middle';
  g.textAlign = 'right'; g.font = `bold ${Math.round(h * 0.62)}px Arial, sans-serif`; g.fillText(kmh == null ? '- -' : String(kmh), w * 0.7, h * 0.4);
  g.textAlign = 'left'; g.font = `bold ${Math.round(h * 0.17)}px Arial, sans-serif`; g.fillText('km/h', w * 0.73, h * 0.52);
  g.textAlign = 'center'; g.font = `bold ${Math.round(h * 0.2)}px Arial, sans-serif`; g.fillText(kmh == null ? '' : fast ? 'LANGSAM!' : 'DANKE', w / 2, h * 0.84);
  g.fillStyle = 'rgba(16,17,18,0.55)'; const s = Math.max(4, Math.round(w / 128)); // the LEDs' grid
  for (let p = 0; p < w; p += s) g.fillRect(p, 0, 1, h); for (let p = 0; p < h; p += s) g.fillRect(0, p, w, 1);
  D.tex.needsUpdate = true;
}
function speedCamStep() {
  const W = G.W, c = G.car; if (!W || !W.speedCam) return;
  if (W.speedCam.disp) speedCamDraw(W.speedCam.disp, G.camFlash ? G.camKmh : null);
  if (G.state !== 'run' || !c.prog) return;
  const at = W.speedCam.i - Math.round(SPEEDCAM.snap / DS);
  if (!G.camFlash && c.prog.i >= at && c.prog.i < at + 6) {
    G.camFlash = true; G.camKmh = Math.round(c.speed() * 3.6); G.camSnap = true; popup(`📸 ${G.camKmh} km/h`); AU.shutter();
    let f = document.getElementById('camFlash'); if (!f) { f = document.createElement('div'); f.id = 'camFlash'; f.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .45s;z-index:5'; document.body.appendChild(f); }
    f.style.transition = 'none'; f.style.opacity = '0.75'; requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = '0'; });
  }
}
// its picture: one frame from the camera on the gantry, without the tilt-shift blur, just before the game's own frame is
// drawn (frame, g_game); the middle of the canvas is kept, whatever the screen's shape
function speedCamShoot() {
  G.camSnap = false; const sc = G.W && G.W.speedCam; if (!sc || !G.carMesh) return;
  const K = SPEEDCAM, gl = $('gl'), W = gl.width, H = gl.height, w = Math.min(W, H * K.pw / K.ph), h = w * K.ph / K.pw, p = G.carMesh.root.position;
  const cam = new THREE.PerspectiveCamera(Math.atan(Math.tan(K.fov * Math.PI / 360) * H / h) * 360 / Math.PI, W / H, 0.5, GFX.cam.far);
  cam.position.set(sc.eye[0], sc.eye[1], sc.eye[2]); cam.lookAt(p.x, p.y + 0.5, p.z); cam.updateMatrixWorld();
  const was = GFX.cam, blur = GFX.post.strength; GFX.cam = cam; GFX.post.strength = 0;
  try { renderFrame(G.time); } finally { GFX.cam = was; GFX.post.strength = blur; }
  const cv = document.createElement('canvas'); cv.width = K.pw; cv.height = K.ph;
  cv.getContext('2d').drawImage(gl, (W - w) / 2, (H - h) / 2, w, h, 0, 0, K.pw, K.ph);
  G.camPhoto = cv;
}
// the fine on the results screen: the picture, your speed, the limit and what it costs. Top right; where there is no room beside the card, in it
function speedCamCard() {
  const old = document.getElementById('resCam'); if (old) old.remove();
  if (!G.camPhoto) return;
  const f = document.createElement('figure'), fine = speedFine(G.camKmh); f.id = 'resCam';
  const cap = document.createElement('figcaption');
  cap.innerHTML = `<span>Speed</span><b class="mono">${G.camKmh} km/h</b><span>Allowed</span><b class="mono">${SPEEDCAM.limit} km/h</b><span>Fine</span><b class="mono chf">CHF ${String(fine).replace(/\B(?=(\d{3})+$)/g, '’')}</b>`;
  f.append(G.camPhoto, cap);
  const wide = window.matchMedia('(min-width:780px)').matches;
  f.className = wide ? 'side' : 'in';
  if (wide) $('results').append(f); else $('results').querySelector('.cardbtns').before(f);
}
// the airfield on the snow below the slope (gen.at.flats levels its ground): the road runs on runway 1 (markings, edge lights), runway 2 crosses it; hangars, a tower and
// a windsock; two helicopter pads where helicopters land and take off, and propeller planes that land on runway 2 as
// you drive (scenery only)
// runway paint: runway 1's slab (half-width, the road's half-width inside it), its edge lines and threshold bars (|lat|
// ranges), how many samples the bars run at each end; runway 2's bars
const AIRFIELD = { L2: 300, touch: 60, glide: 0.19, inner: 4, half: 17, edge: [15.4, 15.9], keys: [[6.6, 7.9], [8.8, 10.1], [11, 12.3], [13.2, 14.5]], thr: 15, keys2: [[1, 2.4], [3.4, 4.8], [5.8, 7.2], [8.2, 9.6], [10.6, 12]], grey: '#6b6e72', white: '#eef0f0' };
SETPIECES.airfield = (c) => {
  const { st, W, R } = c, A = alTools(c), T = A.T, a = alMark(st, 'runway'), b = st.flyIdx - Math.round(110 / DS);
  // runway 1: one smooth slab along the road (a box every few metres left steps along its edges), its edge lines and
  // the threshold bars at both ends painted in; the road covers its middle
  { const K = AIRFIELD, cut = []; for (const r of K.keys.concat([K.edge])) cut.push(r[0], r[1]);
    const offs = [K.inner]; for (const d of cut) offs.push(d - 0.03, d + 0.03); offs.push(K.half, K.half + 0.25);
    const cols = offs.slice().reverse().map(d => -d).concat(offs), grey = col(K.grey), white = col(K.white), cc = new THREE.Color();
    const paint = (i, d) => { const ad = Math.abs(d), thr = i < a + K.thr || i >= b - K.thr; return (ad >= K.edge[0] && ad <= K.edge[1]) || (thr && K.keys.some(r => ad >= r[0] && ad <= r[1])) ? white : grey; };
    const vert = (i, d) => { const [x, z] = st.posAt(i, 1, d), y = st.Y[i] - (Math.abs(d) > K.half + 0.1 ? 0.4 : 0.02), g = paint(i, d), j = 1 + (hash2(i, Math.round(d), 5) - 0.5) * 0.04; return [x, y, z, cc.copy(g).multiplyScalar(g === white ? 1 : j).clone()]; };
    for (let i = a; i < b; i++) { const ra = cols.map(d => vert(i, d)), rb = cols.map(d => vert(i + 1, d)), bt = c.getB(ra[0][0], ra[0][2]);
      for (let o = 0; o < cols.length - 1; o++) for (const t of [[ra[o], ra[o + 1], rb[o + 1]], [ra[o], rb[o + 1], rb[o]]]) {
        const up = (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) < 0, q = up ? t : [t[0], t[2], t[1]]; // wound to face up
        for (const v of q) { bt.p.push(v[0], v[1], v[2]); bt.c.push(v[3].r, v[3].g, v[3].b); } } } }
  for (let i = a; i < b; i += 3) { const [x, z] = st.posAt(i, 1, 0); if (i % 9 === 0) T.add(P.box, x, st.Y[i] + 0.06, z, st.H[i], 0.4, 0.02, 3, '#f2f2f2'); for (const s of [1, -1]) if (i % 12 === 0) { const [lx, lz] = st.posAt(i, s, 16.5); T.add(P.cyl5, lx, st.Y[i] - 0.1, lz, 0, 0.12, 0.45, 0.12, '#f2c11d'); } }
  // runway 2: across the lake, crossing runway 1 at its middle
  const im = Math.round((a + b) / 2), [mx, mz] = st.posAt(im, 1, 0), h2 = st.H[im] + 0.75, L2 = AIRFIELD.L2;
  for (let s = -L2 / 2; s < L2 / 2; s += 12) { const x = mx + Math.sin(h2) * s, z = mz + Math.cos(h2) * s; if (st.roadDist(x, z) < 18) continue; T.add(P.box, x, 0.02, z, h2, 30, 0.28, 12.4, '#74777b'); if ((s / 12 | 0) % 2 === 0) T.add(P.box, x, 0.32, z, h2, 0.4, 0.02, 4, '#f2f2f2'); }
  for (let s = -L2 / 2; s < L2 / 2; s += 12) { // its edge lines, and the threshold bars at both ends
    const x = mx + Math.sin(h2) * s, z = mz + Math.cos(h2) * s; if (st.roadDist(x, z) < 18) continue;
    const bars = [[13.4, 13.9]].concat(Math.abs(s) > L2 / 2 - 30 ? AIRFIELD.keys2 : []);
    for (const r of bars) for (const sg of [-1, 1]) { const [px, pz] = T.at(x, z, h2, 0, sg * (r[0] + r[1]) / 2); T.add(P.box, px, 0.3, pz, h2, r[1] - r[0], 0.02, 12.4, AIRFIELD.white); }
  }
  // hangars, the tower, a windsock, beside runway 1 on its left
  for (const [k, w] of [[0.25, 26], [0.55, 30]]) { const i = Math.round(lerp(a, b, k)), [x, z] = st.posAt(i, 1, 46), yaw = T.face(i, 1); T.add(P.box, x, -0.2, z, yaw, w, 9, 22, '#8d949a', 0.03); A.roof(x, 8.8, z, yaw, w * 1.04, 3, 23, '#6b7075'); T.add(P.box, ...T.at(x, z, yaw, 11.1, 0).flatMap((p, q) => q ? [-0.1, p] : [p]), yaw, w * 0.7, 7, 0.1, '#3a3d40'); T.solid(x, z, yaw, w, 22); c.occAdd(x, z, 18);
    for (let k = 1; k < 6; k++) { const [px, pz] = T.at(x, z, yaw, 11.17, (k / 6 - 0.5) * w * 0.7); T.add(P.box, px, -0.1, pz, yaw, 0.14, 7, 0.06, '#5a5e62'); } // the door's leaves
    { const [px, pz] = T.at(x, z, yaw, 11.04, 0); T.add(P.box, px, 7.4, pz, yaw, w * 0.86, 0.9, 0.06, AL.glass); } // a band of windows over it
  }
  { const i = Math.round(lerp(a, b, 0.8)), [x, z] = st.posAt(i, 1, 40); T.add(P.box, x, -0.2, z, 0, 5, 14, 5, AL.plaster); T.add(P.box, x, 13.8, z, 0, 6.4, 3, 6.4, AL.glass); T.add(P.box, x, 16.8, z, 0, 7, 0.5, 7, AL.dark); T.solid(x, z, 0, 5, 5); c.occAdd(x, z, 6); }
  { const i = Math.round(lerp(a, b, 0.1)), [x, z] = st.posAt(i, -1, 24); T.add(P.cyl5, x, -0.2, z, 0, 0.08, 6, 0.08, AL.steel); T.add(P.cone5, x + 1.4, 5.2, z, 0, 0.5, 2.8, 0.5, AL.orange, 0, 0, Math.PI / 2); }
  W.movers = W.movers || [];
  // two helicopter pads on the right of runway 1, a helicopter on each, landing and taking off in turn
  for (const k of [0.3, 0.62]) {
    const i = Math.round(lerp(a, b, k)), [x, z] = st.posAt(i, -1, 40), yaw = st.H[i];
    T.add(P.cyl8, x, 0.02, z, 0, 9, 0.3, 9, '#5c6064'); T.add(P.box, x, 0.33, z, yaw, 0.8, 0.02, 5, '#f2f2f2'); T.add(P.box, x, 0.33, z, yaw, 4, 0.02, 0.8, '#f2f2f2');
    const hl = alHeliSmall(c), ph = k * 9;
    W.movers.push({ mesh: hl.root, pose: (t) => { const u = ((t + ph) % 18 + 18) % 18, up = u < 6 ? 0 : u < 9 ? smoothstep(6, 9, u) : u < 15 ? 1 : 1 - smoothstep(15, 18, u); for (const r of hl.rotors) r.rotation.y = t * 30; return { x, y: 0.35 + up * 38, z, ry: yaw + up * 0.6 }; } });
  }
  // propeller planes landing on runway 2, one every 11 s, the second offset
  for (let n = 0; n < 2; n++) {
    const pl = alPlane(c), ox = Math.sin(h2), oz = Math.cos(h2);
    W.movers.push({ mesh: pl, pose: (t) => { const u = ((t - n * 11) % 22 + 22) % 22; if (u > 14) return null; const s = -L2 / 2 - 260 + u * 42 - Math.max(0, u - 7) ** 2 * 1.4, y = Math.max(0.35, (-s - AIRFIELD.touch) * AIRFIELD.glide); return { x: mx + ox * s, y, z: mz + oz * s, ry: h2, rx: y > 0.4 ? -0.08 : 0 }; } });
  }
};
// a small helicopter (one rotor) and a high-wing propeller plane, their own meshes (they move)
function alHeliSmall(c) {
  const b = new Batch(); b.add(P.box, mkMat(0, 0.6, 0, 0, 1.8, 1.8, 4), col(AL.red)); b.add(P.box, mkMat(0, 1.2, 1.4, 0, 1.6, 0.9, 1.4), col(AL.glass)); b.add(P.box, mkMat(0, 1.3, -4, 0, 0.3, 0.4, 4.5), col(AL.red)); b.add(P.box, mkMat(0, 0, 0, 0, 2, 0.1, 3), col(AL.dark));
  const root = new THREE.Group(), m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; root.add(m);
  const rb = new Batch(); for (let k = 0; k < 2; k++) rb.add(P.box, mkMat(0, 0, 0, k * Math.PI / 2, 0.3, 0.06, 9.5), col(AL.dark));
  const r = new THREE.Mesh(rb.geometry(), MAT.vc); r.position.y = 2.5; root.add(r); c.W.group.add(root); return { root, rotors: [r] };
}
function alPlane(c) {
  const b = new Batch(), w = col('#f2f2f2'), r = col(AL.red); b.add(P.box, mkMat(0, 0.9, 0, 0, 1.4, 1.5, 9), w); b.add(P.box, mkMat(0, 2.3, 0.6, 0, 12, 0.15, 1.8), r); b.add(P.box, mkMat(0, 1.5, -4.2, 0, 3.6, 0.12, 1), r); b.add(P.box, mkMat(0, 1.6, -4.2, 0, 0.12, 1.6, 1.2), r);
  b.add(P.box, mkMat(0, 1.2, 4.6, 0, 0.12, 1.8, 0.08), col(AL.dark)); b.add(P.box, mkMat(0, 1.6, 2, 0, 1.3, 0.6, 1.6), col(AL.glass)); for (const v of [-1.3, 1.3]) b.add(P.box, mkMat(v, 0, 0.8, 0, 0.2, 0.9, 0.5), col(AL.dark));
  const m = new THREE.Mesh(b.geometry(), MAT.vc); m.castShadow = true; m.rotation.order = 'YXZ'; c.W.group.add(m); return m;
}
// the ski-flying hill: the judges' tower beside the landing hill, distance lines across it every 10 m up to the hill
// size (gen.at.skiJump.hs; the K-point, .k, red), rails along the whole inrun, flags along the landing hill and outrun
const SKIMARK = { off: 2.2, up: 1.1, w: 3.4, h: 1.7, lean: 0.7 }; // a distance board (m, rad leaned back)
SETPIECES.skiHill = (c) => {
  const { st } = c, A = alTools(c), T = A.T, SJ = st.P.at.skiJump, lip = Math.round(SJ.lip / DS), K = SJ.k || 100;
  // a line across the hill every 10 m from the lip (red at the K-point), its distance on a board at either end, leaned
  // back so it reads from above; the boards are one mesh off one painted sheet
  const hs = SJ.hs || 150, n = Math.floor(hs / 10), cols = 8, rows = Math.ceil(n / cols), cv = document.createElement('canvas'), pos = [], uv = [], idx = [];
  cv.width = cols * 128; cv.height = rows * 64; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 46px Arial';
  for (let k = 0; k < n; k++) {
    const d = (k + 1) * 10, i = lip + Math.round(d / DS); if (i >= st.N - 2) break;
    const red = d === K, cx = k % cols, cy = Math.floor(k / cols), [x, z] = st.posAt(i, 1, 0), rx = Math.atan2(st.Y[i - 1] - st.Y[i + 1], 2 * DS), h = st.H[i];
    g.fillStyle = red ? AL.red : '#f7f9fa'; g.fillRect(cx * 128, cy * 64, 128, 64); g.fillStyle = red ? '#ffffff' : '#16324f'; g.fillText(String(d), cx * 128 + 64, cy * 64 + 34);
    T.add(P.box, x, st.Y[i] + 0.08, z, h, 2 * st.edge(i), 0.06, red ? 0.7 : 0.4, red ? AL.red : AL.blue, 0, rx);
    for (const sd of [1, -1]) {
      const [bx, bz] = st.posAt(i, sd, st.edge(i) + SKIMARK.off), by = Math.max(c.gy(bx, bz), st.Y[i]) + SKIMARK.up, fx = Math.sin(h), fz = Math.cos(h), b0 = pos.length / 3;
      T.add(P.box, bx, by - SKIMARK.up - 0.4, bz, h, 0.16, SKIMARK.up + 0.4, 0.16, AL.dark); c.occAdd(bx, bz, 2);
      // its face looks back up the hill and to the sky: the car comes at it with the board's right on its left (-left vector)
      for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { // a: across (left of the road is +), b: up the board
        const ux = Math.cos(h) * -a * SKIMARK.w / 2, uz = -Math.sin(h) * -a * SKIMARK.w / 2, up = b * SKIMARK.h;
        pos.push(bx + ux + fx * up * Math.sin(SKIMARK.lean), by + up * Math.cos(SKIMARK.lean), bz + uz + fz * up * Math.sin(SKIMARK.lean));
        uv.push((cx + (a + 1) / 2) / cols, 1 - (cy + 1 - b) / rows);
      }
      idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  }
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    c.W.group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide }))); }
  { const i = lip + Math.round(K / 2 / DS), [x, z] = st.posAt(i, 1, st.edge(i) + 14), y = c.gy(x, z); T.add(P.box, x, y - 0.3, z, 0, 4, 16, 4, AL.plaster); T.add(P.box, x, y + 15, z, T.face(i, 1), 5, 3, 5, AL.glass); T.add(P.box, x, y + 18, z, 0, 5.6, 0.5, 5.6, AL.dark); T.solid(x, z, 0, 4, 4); c.occAdd(x, z, 5); }
  for (let i = lip - Math.round((SJ.inrun || 80) / DS); i < lip; i += 6) for (const s of [1, -1]) { const [x, z] = st.posAt(i, s, st.edge(i) + 1), rx = Math.atan2(st.Y[i - 3] - st.Y[Math.min(i + 3, lip)], (Math.min(i + 3, lip) - i + 3) * DS); T.add(P.box, x, st.Y[i] - 0.6, z, st.H[i], 0.3, 1.4, DS * 6.1, AL.wood, 0, rx); } // the inrun's rails, pitched with it
};

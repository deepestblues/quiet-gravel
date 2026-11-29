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
function dropSpot(st, lane) { const F = flightOf(st), i = st.flyIdx + 1 + Math.round((F.drop || FLIGHT.drop) / DS), [x, z] = st.posAt(i, 1, flightLat(F, lane)); return { i, x, z, yaw: st.H[i], y: st.heightAt(x, z, i) }; }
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
function flightReset() { const W = G.W; if (W && W.flight) for (const p of W.flight.pairs) p.t0 = null; G.fly = null; }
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
  return { pair, lane: pair.lane, t0: G.runTime };
}
// one step of a carried car: in its cage on the clock; set down at the end. Returns true while it is still flying
function flightCarry(c, fly) {
  const st = G.st, F = flightOf(st), T = F.T || FLIGHT.T, t = G.runTime - fly.t0;
  if (t < T) { const q = flightPose(st, fly.lane, t); c.x = q.x; c.y = q.y + 0.25; c.z = q.z; c.yaw = q.yaw; c.vx = c.vz = c.vy = 0; c.w = 0; c.lastGy = c.y; return true; }
  const b = dropSpot(st, fly.lane); c.reset(b.x, b.y, b.z, b.yaw); c.hint = b.i; c.lastGy = b.y; c.y = b.y;
  return false;
}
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

/* ---------- a ski jump's distance (gen.at.skiJump: { lip, board: [x, z, yaw] }, the board facing yaw) ----------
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
    if (typeof MP !== 'undefined' && MP.r && MP.race) for (const q of MP.r.peers()) if (!q.sameTab && q.presence && typeof q.presence.jd === 'number' && q.presence.race && q.presence.race.id === MP.race.id) rows.push({ name: q.presence.nick || 'Driver', d: q.presence.jd });
    rows.sort((a, b) => b.d - a.d); skiBoardDraw(G.W.skiBoard, rows);
  }
}
function alpineStep(dt) { heliStartStep(dt); flightStep(dt); folkStep(); skiJumpStep(); }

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
const HELI_UP = 5; // m: in a V, the left ones hang on longer cables, so their rotors pass over the right ones'
const heliAlone = () => !RIV.list.length && !(typeof MP !== 'undefined' && MP.race); // alone there is one helicopter at the start and one at the pickup
const HELI_ORDER = [2, 1, 3, 0, 4]; // which slot the n-th car takes
function heliStartOf(st) { return st && st.P && st.P.at && st.P.at.heliStart; }
// where slot k is (row: in a V on a road of normal width, the middle one in front)
function heliSlot(st, k) {
  const HS = heliStartOf(st), row = Math.abs(k - 2), i = Math.round((HS.s - row * (HS.row || 0)) / DS), lat = HS.row ? Math.sign(k - 2) * HS.lat : (k - 2) * (HS.gap || HELI_START.gap), [x, z] = st.posAt(i, 1, lat);
  return { i, x, z, yaw: st.H[i], ground: st.heightAt(x, z, i), y: st.heightAt(x, z, i) + (HS.hang || HELI_START.hang) };
}
// hang car c under the helicopter of slot k
function heliHang(c, st, k) {
  const q = heliSlot(st, k);
  c.reset(q.x, q.y, q.z, q.yaw); c.hint = q.i; c.lastGy = q.ground; c.y = q.y;
  if (c === G.car && G.pen) G.progIdx = q.i - 3; // your progress starts where you are dropped (online: a grid slot further back)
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
  const t = G.state === 'countdown' ? -G.cd : ownTime(), K = HELI_START; // your own start (a restart in an online race too)
  const alone = heliAlone(), V = heliStartOf(G.st).row;
  HSW.helis.forEach((h, k) => {
    const q = h.q, long = K.cable + (V && k < 2 ? HELI_UP : 0), fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), lx = Math.cos(q.yaw), lz = -Math.sin(q.yaw);
    const base = q.y + K.carTop + long, u = Math.max(0, t);
    h.root.visible = u < K.gone && (!alone || k === HELI_ORDER[0]);
    if (!h.root.visible) return;
    const d = K.ahead * u * u, sp = h.side * K.spread * u * u, bob = u > 0 ? 0 : 0.25 * Math.sin(G.time * 1.3 + q.x);
    h.root.position.set(q.x + fx * d + lx * sp, base + K.climb * u * u + bob, q.z + fz * d + lz * sp);
    h.root.rotation.set(-Math.min(0.25, u * 0.12), q.yaw, -h.side * Math.min(0.3, u * 0.1), 'YXZ');
    for (const r of h.rotors) r.rotation.y += dt * 24;
    const len = u > 0 ? Math.max(0.3, long * (1 - u * 1.5)) : long; // the cable reels in after the drop
    h.cable.scale.y = len; h.hook.position.y = -len;
  });
}

/* ---------- the helicopter transport ----------
   A drawn map in two pieces (gen.path, gen.path2) with gen.at.flight: { lanes, gap, cage, T }. The first piece ends at
   a pickup: `lanes` cages side by side across the road, gap metres apart, cage metres before its end, each under a
   hovering helicopter (alone: only the middle one). Drive into one and its helicopter lifts it straight up and flies
   off ahead; T seconds later on the clock (the same for everyone) the car stands at the same place across the start of
   the second piece. One shot meanwhile, from the ground ahead of the pickup, looking up as it comes over: everything
   stays near the pickup, so nothing in the background changes; the cut to the top is under a short white fade. */
// the flight in two shots: the pickup (the first `part` of T: lifted, then off ahead and up), then the top (coming down
// from `top.up` m, `top.back` m short of the drop spot, set down at `set` of T, then the helicopter climbs away: `go`,
// m/s² up and ahead); each shot's camera on the ground (cam, cam2: ahead, lat to the right, up, fov)
const FLIGHT = { T: 10, lanes: 5, gap: 7, cage: 12, drop: 8, lift: 0.45, alt: 13, climb: 16, ahead: 62, cable: 5, cageH: 2.6, away: 6, part: 0.5, set: 0.7, top: { up: 24, back: 34 }, go: [2.4, 2.2], cam: { ahead: 34, lat: 15, up: 2.2, fov: 52 }, cam2: { ahead: -30, lat: -18, up: 3, fov: 54 }, fade: 0.3 };
function flightOf(st) { return st && st.flyIdx >= 0 && st.P.at && st.P.at.flight; }
function flightLat(F, lane) { return (lane - ((F.lanes || FLIGHT.lanes) - 1) / 2) * (F.gap || FLIGHT.gap); }
function cageSpot(st, lane) { const F = flightOf(st), i = st.flyIdx - Math.round((F.cage || FLIGHT.cage) / DS), [x, z] = st.posAt(i, 1, flightLat(F, lane)); return { i, x, z, yaw: st.H[i], y: st.heightAt(x, z, i) }; }
// set down dropGap metres apart (default: as the cages): on a narrow track (a ski jump's inrun) close to its middle, or a
// car set down at the side slid off down the slope before it could get across
function dropSpot(st, lane) { const F = flightOf(st), i = st.flyIdx + 1 + Math.round((F.drop || FLIGHT.drop) / DS), [x, z] = st.posAt(i, 1, flightLat(F.dropGap ? Object.assign({}, F, { gap: F.dropGap }) : F, lane)); return { i, x, z, yaw: st.H[i], y: st.heightAt(x, z, i) }; }
// where the cage of a lane is t seconds into its flight: straight up, then off ahead along the road's heading, climbing
function flightPose(st, lane, t) {
  const F = flightOf(st), K = FLIGHT, T = F.T || K.T, t1 = T * K.part;
  if (t >= t1) { // the top: in over the drop spot, down onto it, and there
    const b = dropSpot(st, lane), v = clamp((t - t1) / (T * K.set - t1), 0, 1), e = 1 - (1 - v) * (1 - v), r = K.top.back * (1 - e);
    return { x: b.x - Math.sin(b.yaw) * r, y: b.y + K.top.up * (1 - e) * (1 - e), z: b.z - Math.cos(b.yaw) * r, yaw: b.yaw, dip: 0.2 * (1 - v) };
  }
  const a = cageSpot(st, lane), u = clamp(t / t1, 0, 1), w = clamp((u - K.lift * 0.7) / (1 - K.lift * 0.7), 0, 1), d = K.ahead * w * w;
  return { x: a.x + Math.sin(a.yaw) * d, y: a.y + K.alt * smoothstep(0, K.lift, u) + K.climb * w * w, z: a.z + Math.cos(a.yaw) * d, yaw: a.yaw, dip: 0.22 * smoothstep(0, 0.3, w) };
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
  const F = flightOf(G.st), pairs = G.W.flight.pairs; if (heliAlone()) return pairs[((F.lanes || FLIGHT.lanes) - 1) / 2];
  let best = null, bd = 1e9;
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
function flightCarried() { const F = flightOf(G.st), t = F && G.flyT0 != null ? ownTime() - G.flyT0 : -1; return t >= 0 && t < (F.T || FLIGHT.T); }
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
  const t = G.state === 'countdown' ? 0 : ownTime(), F = flightOf(st), T = F.T || FLIGHT.T, K = FLIGHT, alone = heliAlone(), mid = ((F.lanes || K.lanes) - 1) / 2;
  for (const p of W.flight.pairs) {
    const u = p.t0 == null || t < p.t0 ? -1 : t - p.t0;
    let q, cable = K.cable, gone = 0;
    const spare = u < 0 && alone && p.lane !== mid; p.cage.visible = !spare && u < T + K.away;
    if (u < 0) { const a = cageSpot(st, p.lane); q = { x: a.x, y: a.y, z: a.z, yaw: a.yaw }; }
    else if (u < T * K.set) q = flightPose(st, p.lane, u);
    else { const b = dropSpot(st, p.lane); q = { x: b.x, y: b.y, z: b.z, yaw: b.yaw }; gone = u - T * K.set; }
    p.cage.position.set(q.x, q.y, q.z); p.cage.rotation.y = q.yaw;
    // set down, it lets go, reels its cable in and climbs away ahead, nose down
    const up = K.go[0] * gone * gone, cbl = cable + (u < T * K.set && p.lane % 2 ? HELI_UP : 0), fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), ah = K.go[1] * gone * gone;
    p.root.visible = !spare && gone < K.away;
    p.root.position.set(q.x + fx * ah, q.y + K.cageH + cbl + up + (u < 0 ? 0.25 * Math.sin(G.time * 1.2 + p.lane) : 0), q.z + fz * ah);
    p.root.rotation.set(gone ? -0.25 * smoothstep(0, 1, gone) : q.dip || 0, q.yaw, 0, 'YXZ');
    p.cable.scale.y = gone ? Math.max(0.3, cbl - gone * 3) : cbl; p.hook.position.y = -p.cable.scale.y;
    for (const r of p.rotors) r.rotation.y += dt * 24;
  }
}
// the camera while you fly, two shots from the ground: beside the road ahead of the pickup, looking up at the helicopter
// as it lifts you and comes over; then up the hill behind the drop spot as it brings you down, sets you down and climbs
// away. A white fade covers each cut (to the top, and back to the car). Returns false when you are not flying
function flightCam() {
  if (!G.fly || G.state !== 'run') return false;
  const st = G.st, F = flightOf(st), K = FLIGHT, T = F.T || K.T, t = G.runTime - G.fly.t0, q = flightPose(st, G.fly.lane, t), top = t >= T * K.part, cam = GFX.cam;
  const a = top ? dropSpot(st, G.fly.lane) : cageSpot(st, G.fly.lane), C = top ? K.cam2 : K.cam;
  const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), x = a.x + fx * C.ahead + fz * C.lat, z = a.z + fz * C.ahead - fx * C.lat, gy = st.heightAt(x, z, a.i);
  cam.position.set(x, Math.max(gy, a.y) + C.up, z); cam.fov = C.fov; cam.updateProjectionMatrix();
  if (top) { const h = G.fly.pair && G.fly.pair.root.position, k = h ? 0.8 * smoothstep(T * K.set - 0.3, T - 0.6, t) : 0; cam.lookAt(lerp(q.x, h ? h.x : q.x, k), lerp(q.y + 4, h ? h.y : q.y, k), lerp(q.z, h ? h.z : q.z, k)); }
  else cam.lookAt(q.x, q.y + 4.5, q.z);
  G.camT.set(G.car.x, G.car.y, G.car.z); G.camYaw = G.car.yaw; G.camDist = null;
  const cut = top ? T : T * K.part, n = top ? 2 : 1;
  if (t > cut - K.fade && (G.fly.faded || 0) < n) { G.fly.faded = n; flightFade(K.fade); }
  return true;
}
function flightFade(s) {
  let f = document.getElementById('flyFade'); if (!f) { f = document.createElement('div'); f.id = 'flyFade'; f.style.cssText = 'position:absolute;inset:0;background:#eef2f5;opacity:0;pointer-events:none;z-index:4'; document.body.appendChild(f); }
  f.style.transition = `opacity ${s}s`; f.style.opacity = '1'; setTimeout(() => { f.style.transition = `opacity ${s * 2}s`; f.style.opacity = '0'; }, s * 1000 + 120);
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

/* ---------- a ski jump's distance (gen.at.skiJump: { lip, board: [x, z, yaw], inrun, vmax, hs }, the board facing yaw) ----
   From the lip (metres along the road) to where the car first touches down again, measured along the road. The last
   jump shows on a big screen beside the finish, with everyone's in an online race. */
// tilt: how fast a flying car turns to its landing (1/s); hill: how much of that is the hill's slope below it, the rest
// its own flight path
const SKIJUMP = { minAir: 0.4, tilt: 5, hill: 0.7 };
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
// in the air off the lip a car turns nose-down with its flight and the hill below, so it meets the hill at the hill's
// own angle (looks only: gPitch is the body's pitch, the physics never reads it). Every car that flies: yours, rivals
function skiTilt(c, st) {
  const SJ = st.P.at && st.P.at.skiJump, p = c.prog; if (!SJ || !p || c.grounded || c.tumble || p.s < SJ.lip - 1 || p.i >= st.N - 2) return;
  const vh = Math.hypot(c.vx, c.vz); if (vh < 3) return;
  const fly = c.vy / vh, hill = (st.Y[p.i + 1] - st.Y[Math.max(p.i - 1, Math.round(SJ.lip / DS) + 2)]) / (2 * DS);
  c.gPitch = damp(c.gPitch, -Math.atan(lerp(fly, hill, SKIJUMP.hill)), SKIJUMP.tilt, DT);
}
// every physics step of a live run: off the lip, and where the car first touches down again
function skiJumpMeasure(c) {
  const st = G.st, SJ = st.P.at && st.P.at.skiJump, p = c.prog; if (!SJ || !p) return;
  skiTilt(c, st);
  if (!G.sj && p.s >= SJ.lip - 1 && p.s < SJ.lip + 12 && c.airT > 0.05) G.sj = { s: SJ.lip };
  else if (G.sj && c.airT === 0) { const d = p.s - G.sj.s; G.sj = null; if (d > 2) G.jumpDist = d; } // shown by the jump counter (LEAP in g4_extras)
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
/* the orange safety nets along the black run and the ski race slope catch a car (Hanno: you drove straight through them):
   each panel (W.nets, from A.net) gives up to `give` m, braking the speed into it at a0 + a1 * depth m/s² and the speed
   along it by `drag` a second while touching; past `give` it holds. Never a crash. A car that went round a net's end and
   is far behind it (over r + give) isn't caught. Called every physics step from physicsStep (g_game) */
const NET = { r: 1.0, give: 1.2, a0: 22, a1: 80, drag: 0.8, lo: 1.5, hi: 2.4 };
function netCatch(c, nets, dt) {
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  for (const n of nets) {
    if (Math.abs(c.x - n.mx) > n.ext + 3 || Math.abs(c.z - n.mz) > n.ext + 3 || c.y < n.y - NET.lo || c.y > n.y + NET.hi) continue;
    let pen = 0;
    for (const off of [1.35, 0, -1.35]) {
      const px = c.x + sn * off, pz = c.z + cs * off, dx = n.bx - n.ax, dz = n.bz - n.az, L2 = dx * dx + dz * dz;
      const t = clamp(((px - n.ax) * dx + (pz - n.az) * dz) / L2, 0, 1); if ((t <= 0 || t >= 1) && Math.hypot(px - (n.ax + dx * t), pz - (n.az + dz * t)) > NET.r) continue;
      const sd = (px - n.ax) * n.nx + (pz - n.az) * n.nz; // > 0 on the road's side
      if (sd < NET.r && sd > -NET.give - NET.r) pen = Math.max(pen, NET.r - sd);
    }
    if (pen <= 0) continue;
    const vn = c.vx * n.nx + c.vz * n.nz; // < 0: into the net
    if (vn < 0) { const dv = Math.min(-vn, (NET.a0 + NET.a1 * pen) * dt); c.vx += n.nx * dv; c.vz += n.nz * dv; }
    if (pen > NET.give) { const back = pen - NET.give; c.x += n.nx * back; c.z += n.nz * back; const v2 = c.vx * n.nx + c.vz * n.nz; if (v2 < 0) { c.vx -= n.nx * v2; c.vz -= n.nz * v2; } }
    const tx = -n.nz, tz = n.nx, vt = c.vx * tx + c.vz * tz, d = vt * Math.min(1, NET.drag * dt); c.vx -= tx * d; c.vz -= tz * d;
    if (performance.now() - n.t > 600 && vn < -2) { AU.knock('fence'); } n.t = performance.now();
  }
}
function alpineStep(dt) { heliStartStep(dt); flightStep(dt); folkStep(); skiJumpStep(); speedCamStep(); railStep(dt); }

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
  A.net = (x0, z0, x1, z1, rx, rz) => { // (rx, rz): a point on the road it guards, so it catches cars from that side (netCatch)
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
    for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), z = lerp(z0, z1, k / n), y = gy(x, z); add(P.box, x, y - 0.2, z, 0, 0.08, 1.9, 0.08, AL.dark); if (k < n) { const xm = lerp(x0, x1, (k + 0.5) / n), zm = lerp(z0, z1, (k + 0.5) / n); add(P.box, xm, gy(xm, zm) + 0.3, zm, yaw, 0.04, 1.3, L / n, AL.orange, 0.05); } }
    if (rx != null) { let nx = z1 - z0, nz = -(x1 - x0); const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L; if ((rx - x0) * nx + (rz - z0) * nz < 0) { nx = -nx; nz = -nz; } (c.W.nets || (c.W.nets = [])).push({ ax: x0, az: z0, bx: x1, bz: z1, nx, nz, mx: (x0 + x1) / 2, mz: (z0 + z1) / 2, ext: Math.hypot(x1 - x0, z1 - z0) / 2, y: gy((x0 + x1) / 2, (z0 + z1) / 2), t: 0 }); }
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
  fill(m('slope'), m('straight'), 42, 4, (x, z, d, i, side) => { if (d < 7 && d > 3 && R.chance(0.3)) A.person(x, z, T.face(i, side)); else if (d > 10) forest(x, z, d); });
  // the valley town: chalets both sides, a church, people, parked cars, benches; forest behind and on the way in
  fill(m('straight'), m('town'), 45, 4, (x, z, d) => forest(x, z, d));
  street(m('town'), m('townEnd'), 15, 8);
  { const i = Math.round((m('town') + m('townEnd')) / 2), [x, z] = st.posAt(i, -1, edge(i) + 15); if (c.occFree(x, z, 12)) A.church(x, z, T.face(i, -1)); }
  fill(m('town'), m('townEnd'), 38, 3.5, (x, z, d, i, side) => { const r = R.f(); if (d < 4) { if (r < 0.22) A.person(x, z, T.face(i, side) + R.range(-1, 1)); else if (r < 0.3) T.car(x, z, T.face(i, side) + Math.PI / 2, R.pick(['#a8493c', '#2f4a52', '#e8e2d6', '#3a3a3a'])); else if (r < 0.34) A.bench(x, z, T.face(i, side)); } else if (d > 20) forest(x, z, d); });
  fill(m('townEnd'), m('air'), 45, 4, (x, z, d) => forest(x, z, d));
  // the straight past the airfield: its apron on the left, forest on the right
  fill(m('air'), L1 + 14, 46, 4.5, (x, z, d, i, side) => { const r = R.f(); if (side < 0) { if (d > 7) forest(x, z, d); else if (r < 0.08) A.person(x, z, T.face(i, side)); } else if (d < 9 ? r < 0.1 : r < 0.12) A.drift(x, z, R.range(0.7, 1.3)); else if (r < 0.2 && d > 5) A.person(x, z, R.f() * 6); });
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
  almFestival(c);
};
// the après-ski festival in the gully left of the road, across from the alm: a stage with a band under a truss of
// coloured lights and an APRÈS-SKI banner, speaker stacks, the crowd between it and the road, an umbrella bar with high
// tables, string lights over it all. Where it stands, along the road (u) and to its left (v), from the middle of the gap
const ALM_FEST = { stage: [2, 25], crowd: [-14, 16, 8.5, 19], bar: [22, 19], umb: 4.4, lights: ['#ff3b6b', '#ffd23a', '#3be0ff', '#7cff5a', '#ff7a1a', '#c86bff'] };
const almFestAt = (st) => { const g = gapNear(st, 'alm'); if (!g) return null; const m = (g.a + g.b) / 2, [cx, cz] = st.posAt(m, 1, 0); return { m, cx, cz, h: st.H[Math.round(m)] }; };
SETPIECES.alm.reserve = (c) => {
  const f = almFestAt(c.st); if (!f) return; const K = ALM_FEST, at = (u, v) => [f.cx + Math.sin(f.h) * u + Math.cos(f.h) * v, f.cz + Math.cos(f.h) * u - Math.sin(f.h) * v];
  for (const [u, v, r] of [[K.stage[0], K.stage[1], 10], [0, 14, 12], [K.bar[0], K.bar[1], 10], [14, 14, 7], [-12, 12, 6]]) { const [x, z] = at(u, v); c.occAdd(x, z, r); }
};
function almFestival(c) {
  const { st, R } = c, A = alTools(c), T = A.T, K = ALM_FEST, f = almFestAt(st); if (!f) return;
  const h = f.h, at = (u, v) => T.at(f.cx, f.cz, h, u, v), face = h - Math.PI / 2; // the stage faces the road (to its right)
  const man = (x, y, z, yaw, arms) => { const cl = R.pick(AL.jacket); T.add(P.box, x, y, z, yaw, 0.38, 0.85, 0.3, '#2b2c30'); T.add(P.box, x, y + 0.85, z, yaw, 0.5, 0.75, 0.34, cl); T.add(P.box, x, y + 1.6, z, yaw, 0.26, 0.28, 0.26, '#e8c9a8'); T.add(P.box, x, y + 1.86, z, yaw, 0.3, 0.14, 0.3, R.pick(AL.jacket));
    if (arms) for (const v of [-0.3, 0.3]) { const [ax, az] = T.at(x, z, yaw, 0, v); T.add(P.box, ax, y + 1.45, az, yaw, 0.12, 0.7, 0.12, cl, 0, 0, v > 0 ? -0.35 : 0.35); } };
  // the stage: a platform levelled on the slope, its back wall, a truss on four posts, lights, the banner
  const [sx, sz] = at(K.stage[0], K.stage[1]), W = 13, D = 7, g0 = T.ground(sx, sz, face, W, D) - 0.6;
  let top = -1e9; for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const [px, pz] = T.at(sx, sz, face, u * D / 2, v * W / 2); top = Math.max(top, c.gy(px, pz)); } top += 1.1;
  T.add(P.box, sx, g0, sz, face, W, top - g0, D, '#3a3d40'); T.add(P.box, sx, top - 0.05, sz, face, W - 0.2, 0.1, D - 0.2, AL.wood2);
  { const [bx, bz] = T.at(sx, sz, face, -D / 2 + 0.2, 0); T.add(P.box, bx, top, bz, face, W, 5.2, 0.3, '#16181a'); }
  for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const [px, pz] = T.at(sx, sz, face, u * (D / 2 - 0.2), v * (W / 2 - 0.2)); T.add(P.box, px, top, pz, face, 0.3, 6, 0.3, '#b8bcc0'); }
  for (const u of [-1, 1]) { const [px, pz] = T.at(sx, sz, face, u * (D / 2 - 0.2), 0); T.add(P.box, px, top + 5.8, pz, face, W, 0.35, 0.35, '#b8bcc0'); }
  for (const v of [-1, 1]) { const [px, pz] = T.at(sx, sz, face, 0, v * (W / 2 - 0.2)); T.add(P.box, px, top + 5.8, pz, face, 0.35, 0.35, D, '#b8bcc0'); }
  for (let k = 0; k < 8; k++) for (const u of [-1, 1]) { const [px, pz] = T.at(sx, sz, face, u * (D / 2 - 0.2), (k / 7 - 0.5) * (W - 1.5)); T.add(P.box, px, top + 5.35, pz, face, 0.45, 0.45, 0.45, K.lights[(k + (u > 0 ? 3 : 0)) % K.lights.length]); }
  { const [bx, bz] = T.at(sx, sz, face, D / 2 - 0.1, 0); T.sign(bx, bz, face, 10, 1.9, 'APRÈS-SKI', { y: top + 6.1, lift: 0, bg: '#c8202d', fg: '#ffffff', weight: 700, posts: false }); }
  for (const v of [-1, 1]) { const [px, pz] = T.at(sx, sz, face, D / 2 + 0.6, v * (W / 2 + 0.9)); const y = c.gy(px, pz) - 0.2; T.add(P.box, px, y, pz, face, 1.4, 3.4, 1.2, '#1c1d1f'); for (const k of [0.8, 1.9, 3]) { const [qx, qz] = T.at(px, pz, face, 0.61, 0); T.add(P.cyl8, qx, y + k - 0.3, qz, face, 0.42, 0.05, 0.42, '#4a4d50', 0, Math.PI / 2); } }
  // the band: a singer at the front, guitar and bass, a drummer at the back
  for (const [u, v, arms] of [[1.8, 0, true], [0.8, -3.6, false], [0.8, 3.6, false], [-1.8, 0, false]]) { const [px, pz] = T.at(sx, sz, face, u, v); man(px, top, pz, face, arms); }
  { const [px, pz] = T.at(sx, sz, face, -1.8, 0); for (const v of [-0.9, 0.9]) { const [dx, dz] = T.at(px, pz, face, 0.8, v); T.add(P.cyl8, dx, top, dz, 0, 0.45, 0.6, 0.45, '#e8e2d6'); } }
  c.addBox(sx, sz, D / 2 + 0.4, W / 2 + 1.6, face, 'house'); // stage and speakers in one
  // the crowd between the stage and the road, facing it; some with their arms up
  const [u0, u1, v0, v1] = K.crowd;
  for (let u = u0; u <= u1; u += 1.6) for (let v = v0; v <= v1; v += 1.5) {
    if (R.chance(0.3)) continue; const [x, z] = at(u + R.range(-0.6, 0.6), v + R.range(-0.5, 0.5));
    if (!c.roadOK(x, z, 1.5)) continue; man(x, c.gy(x, z), z, h + Math.PI / 2 + R.range(-0.5, 0.5), R.chance(0.35));
  }
  // the umbrella bar: a round counter under a big red umbrella, high tables round it, people at them
  { const [bx, bz] = at(K.bar[0], K.bar[1]), y = c.gy(bx, bz) - 0.3;
    T.add(P.cyl8, bx, y, bz, 0, 2.2, 1.4, 2.2, AL.wood); T.add(P.cyl8, bx, y + 1.4, bz, 0, 2.4, 0.12, 2.4, AL.wood2); T.add(P.cyl8, bx, y, bz, 0, 0.9, 2.4, 0.9, '#efe9dd');
    T.add(P.cyl5, bx, y, bz, 0, 0.14, 5.4, 0.14, '#d8d2c2'); T.add(P.cone7c, bx, y + 4.2, bz, 0, K.umb, 1.5, K.umb, AL.red);
    T.sign(bx, bz, h + Math.PI / 2, 3.6, 0.8, 'SCHIRMBAR', { y: y + 3.4, lift: 0, bg: '#f4f6f6', fg: '#c8202d', weight: 700, posts: false });
    c.addCircle(bx, bz, 2.4, 'house');
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, [px, pz] = [bx + Math.sin(a) * 3, bz + Math.cos(a) * 3]; man(px, c.gy(px, pz), pz, a + Math.PI, R.chance(0.3)); }
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3, tx = bx + Math.sin(a) * 6.2, tz = bz + Math.cos(a) * 6.2, ty = c.gy(tx, tz); T.add(P.cyl5, tx, ty, tz, 0, 0.08, 1.1, 0.08, AL.dark); T.add(P.cyl8, tx, ty + 1.1, tz, 0, 0.5, 0.06, 0.5, AL.wood);
      for (const d of [-1, 1]) { const b = a + d * 0.22, px = bx + Math.sin(b) * 7.1, pz = bz + Math.cos(b) * 7.1; man(px, c.gy(px, pz), pz, b + Math.PI, false); } }
  }
  // string lights from the stage's front posts out to two poles by the road and to the bar
  const [ax, az] = at(-15, 8), [bx2, bz2] = at(16, 8), [rx, rz] = at(K.bar[0], K.bar[1]);
  for (const [x, z] of [[ax, az], [bx2, bz2]]) T.add(P.cyl5, x, c.gy(x, z) - 0.2, z, 0, 0.09, 6.2, 0.09, AL.dark);
  const [f1x, f1z] = T.at(sx, sz, face, D / 2 - 0.2, -(W / 2 - 0.2)), [f2x, f2z] = T.at(sx, sz, face, D / 2 - 0.2, W / 2 - 0.2);
  const string = (x0, y0, z0, x1, y1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.4); for (let k = 1; k < n; k++) { const t = k / n; T.add(P.box, lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(t * Math.PI) * 1.2, lerp(z0, z1, t), 0, 0.22, 0.26, 0.22, K.lights[k % K.lights.length]); } };
  const ya = c.gy(ax, az) + 5.9, yb = c.gy(bx2, bz2) + 5.9;
  // which front post is nearer which pole
  const near = Math.hypot(f1x - ax, f1z - az) < Math.hypot(f2x - ax, f2z - az);
  string(near ? f1x : f2x, top + 5.8, near ? f1z : f2z, ax, ya, az); string(near ? f2x : f1x, top + 5.8, near ? f2z : f1z, bx2, yb, bz2);
  string(ax, ya, az, rx, c.gy(rx, rz) + 4.4, rz); string(ax, ya, az, bx2, yb, bz2);
}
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
    for (let i = a + 14; i < b; i += 6) { const [x0, z0] = st.posAt(i, side, st.edge(i) + 1.6), [x1, z1] = st.posAt(i + 6, side, st.edge(i + 6) + 1.6), [rx, rz] = st.posAt(i + 3, side, 0); A.net(x0, z0, x1, z1, rx, rz); }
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
// the mountain railway (scenery only: it never touches a car): out of a tunnel's portal before the third jump's cut,
// through the cut under the jumpers and away to the south. A steam train runs it and is always under you when you jump:
// it waits in the tunnel and leaves it timed to your own approach (railStep), so the cut is at its middle as you fly over.
// Online the race has one train, timed to the first car that comes for it (railFollow)
const RAIL_IN = [[-230, 150], [-180, 110], [-110, 85], [-50, 80]], RAIL_OUT = [[30, 335], [52, 420], [40, 520], [0, 600]]; // [x, z] before and after the cut
// V: the train's speed (m/s); eta: how many seconds before you reach the cut it is timed (it is still in the tunnel);
// drift: once out, how fast (s/s) its timing may still follow you; reach: from how far (m) it listens to you;
// cars: [length, bogie from each end]; gap between them; steam: puffs a second, their colour
const RAIL = { V: 14, eta: 9, drift: 0.55, reach: 420, cars: [[11.5, 2.6], [6, 1.5], [12, 2.2], [12, 2.2]], gap: 0.9, steam: 30, steamCol: '#7d7f83' };
SETPIECES.railway = (c) => {
  const { st, W, R } = c, A = alTools(c), T = A.T, g = gapNear(st, 'train'); if (!g) return;
  const [jx, jz] = st.posAt((g.a + g.b) / 2, 1, 0);
  // through the cut along its axis (square to the road), 85 m each way, from its north end to its south end
  const hc = st.H[Math.round((g.a + g.b) / 2)], ax = Math.cos(hc), az = -Math.sin(hc), sg = az < 0 ? 1 : -1;
  const pts = RAIL_IN.map(p => p.slice()).concat([[jx + sg * ax * 85, jz + sg * az * 85], [jx + sg * ax * 40, jz + sg * az * 40], [jx, jz], [jx - sg * ax * 40, jz - sg * az * 40], [jx - sg * ax * 85, jz - sg * az * 85]], RAIL_OUT.map(p => p.slice()));
  // a smooth line through them (Catmull-Rom), about every 3 m
  const dense = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)], n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3);
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, cr = (a0, a1, a2, a3) => 0.5 * (2 * a1 + (a2 - a0) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (3 * a1 - a0 - 3 * a2 + a3) * t3); dense.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]); }
  }
  dense.push(pts[pts.length - 1]);
  let kb = 0; for (let k = 1; k < dense.length; k++) if (Math.hypot(dense[k][0] - jx, dense[k][1] - jz) < Math.hypot(dense[kb][0] - jx, dense[kb][1] - jz)) kb = k;
  // where it crosses the pass road: high enough to clear it
  let kv = -1, kd = 1e9; for (let k = 0; k < kb - 40; k++) { const d = st.roadDist(dense[k][0], dense[k][1]); if (d < kd) { kd = d; kv = k; } } if (kd > 6) kv = -1;
  const iv = kv >= 0 ? st.nearestIdx(dense[kv][0], dense[kv][1], 3) : -1, over = iv >= 0 ? st.Y[iv] + 8.5 : 0;
  const gd = dense.map(([x, z]) => c.gy(x, z)), cutD = (k) => Math.hypot(dense[k][0] - jx, dense[k][1] - jz); // the cut runs straight across the road, ~100 m each way
  const smooth = (ys, n) => { for (let pass = 0; pass < n; pass++) ys = ys.map((y, k) => (ys[Math.max(0, k - 2)] + ys[Math.max(0, k - 1)] + y + ys[Math.min(ys.length - 1, k + 1)] + ys[Math.min(ys.length - 1, k + 2)]) / 5); return ys; };
  // the tunnel the train waits in: a rocky hill over the line from 60 to 150 m before the cut, its portal facing the cut
  const tun = (k) => k < kb && cutD(k) > 60 && cutD(k) < 150;
  // the bed: the ground smoothed, never under it (outside the tunnel), level with the cut's floor in the cut, high over the road on the viaduct
  const fix = (ys) => ys.map((y, k) => { let v = tun(k) ? y : Math.max(y, gd[k] + 0.15); v = lerp(gd[k] + 0.2, v, smoothstep(80, 110, cutD(k))); if (kv >= 0) v = lerp(over, v, smoothstep(8, 40, Math.abs(k - kv))); return v; });
  let ys = fix(smooth(gd.slice(), 10)); for (let r = 0; r < 3; r++) ys = fix(smooth(ys, 3));
  const cum = [0]; for (let k = 1; k < dense.length; k++) cum.push(cum[k - 1] + Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1]));
  let kp = kb; while (kp > 1 && cutD(kp - 1) <= 60) kp--;
  for (let k = 0; k < kb; k++) if (tun(k) && k % 6 === 0) { const [x, z] = dense[k]; c.getB(x, z).add(P.dodec, mkMat(x, ys[k] - 2, z, k, 13, 9 + 3 * Math.sin(k), 11), col(R.pick(c.B.rock)), 0.05, R.f); c.getB(x, z).add(P.ico, mkMat(x, ys[k] + 5.5 + 3 * Math.sin(k), z, k, 9, 2.5, 8), col(AL.snow)); c.occAdd(x, z, 10); }
  // the track: each piece pitched from one point to the next, so it runs on without steps
  for (let k = 0; k < dense.length - 1; k++) {
    const [x, z] = dense[k], [x2, z2] = dense[k + 1], yaw = Math.atan2(x2 - x, z2 - z), L = Math.hypot(x2 - x, z2 - z), mx = (x + x2) / 2, mz = (z + z2) / 2, my = (ys[k] + ys[k + 1]) / 2, rx = -Math.atan2(ys[k + 1] - ys[k], L), rd = st.roadDist(mx, mz), gm = Math.min(gd[k], gd[k + 1]);
    if (tun(k)) continue;
    if (rd < 9 && cutD(k) > 12 && (kv < 0 || Math.abs(k - kv) > 8)) continue; // only across the road over the viaduct or in the cut
    T.add(P.box, mx, my - 0.15, mz, yaw, 2.6, 0.3, L + 0.15, '#8a8580', 0, rx);
    for (const v of [-0.72, 0.72]) { const [rx2, rz2] = T.at(mx, mz, yaw, 0, v); T.add(P.box, rx2, my + 0.15, rz2, yaw, 0.08, 0.12, L + 0.1, '#5a5d60', 0, rx); }
    if (k % 2 === 0) T.add(P.box, mx, my + 0.08, mz, yaw, 2.2, 0.08, 0.3, '#6a5540', 0, rx); // a sleeper
    if (gm < my - 2.2) { // a stone viaduct: a deck with a parapet, a pier every fourth piece (never on the road)
      T.add(P.box, mx, my - 1.45, mz, yaw, 3.8, 1.3, L + 0.3, '#b3aa9c', 0.03, rx);
      for (const v of [-1.85, 1.85]) { const [px, pz] = T.at(mx, mz, yaw, 0, v); T.add(P.box, px, my - 0.15, pz, yaw, 0.25, 0.7, L + 0.3, '#a59c90', 0, rx); }
      if (k % 4 === 0 && rd > st.half + 2.5) { T.add(P.box, mx, gm - 1, mz, yaw, 3.4, my - 1.45 - gm + 1, 2.4, '#a59c90', 0.04); c.addBox(mx, mz, 1.7, 1.2, yaw, 'wall', [gm - 1, my]); }
    }
  }
  // the tunnel portals: a stone face round a dark mouth, the hillside over it
  for (const k of [kp, ...(() => { for (let q = kp - 2; q > 0; q--) if (!tun(q)) return [q + 1]; return []; })()]) {
    const [px, pz] = dense[k], k2 = Math.min(dense.length - 1, k + 1), pyaw = Math.atan2(dense[k2][0] - px, dense[k2][1] - pz) + (k < kp ? Math.PI : 0), py = ys[k];
    T.add(P.box, px, py - 0.5, pz, pyaw, 7, 7, 1.6, '#8f8a84', 0.04); { const [ix, iz] = T.at(px, pz, pyaw, 0.85, 0); T.add(P.box, ix, py - 0.2, iz, pyaw, 3.8, 4.8, 0.2, '#1c1d1f'); }
    c.occAdd(px, pz, 6);
  }
  // a point on the line s metres from its start: [x, y, z, k], or null off its ends
  const at = (s) => { if (s < 0 || s > cum[cum.length - 1]) return null; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const f = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]); return [lerp(dense[lo][0], dense[hi][0], f), lerp(ys[lo], ys[hi], f), lerp(dense[lo][1], dense[hi][1], f), lo]; };
  // the train: a black steam engine, its tender and two red coaches. Each sits on its two bogies on the line, so it
  // follows the bends and the slopes and they stay coupled; a car in the tunnel is hidden
  W.movers = W.movers || [];
  const K = RAIL, rail = W.rail = { sCut: cum[kb], sPortal: cum[kp], sEnd: cum[cum.length - 1], log: [], due: null, engine: null, mine: null, at };
  const geo = [railEngineGeo(), railTenderGeo(), railCoachGeo(), railCoachGeo()];
  let off = 0;
  K.cars.forEach(([len, bog], n) => {
    const mesh = new THREE.Mesh(geo[n], MAT.vc); mesh.castShadow = true; mesh.rotation.order = 'YXZ'; W.group.add(mesh); if (!n) rail.engine = mesh;
    const o = off; off += len + K.gap;
    W.movers.push({ mesh, pose: (t) => {
      const due = railDue(rail, t); if (due == null) return null;
      const sf = rail.sCut + K.V * (t - due) - o - bog, a = at(sf), b = at(sf - (len - 2 * bog)); if (!a || !b || tun(a[3]) || tun(b[3])) return null;
      const dx = a[0] - b[0], dz = a[2] - b[2], h = Math.hypot(dx, dz);
      return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + 0.32, z: (a[2] + b[2]) / 2, ry: Math.atan2(dx, dz), rx: -Math.atan2(a[1] - b[1], h) };
    } });
  });
  rail.len = off - K.gap;
};
// when the engine's front is at the cut, at time t of the run (from the log railStep keeps, so replays see the same)
function railDue(rail, t) { const L = rail.log; if (!L.length || t < L[0][0]) return null; let lo = 0, hi = L.length - 1; if (t >= L[hi][0]) return L[hi][1]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m][0] <= t) lo = m; else hi = m; } return L[lo][1]; }
// the whole train has left the line (its far end) at time t, for a due: the next car to come for it brings it again
function railGone(rail, due, t) { return rail.sCut + RAIL.V * (t - due) > rail.sEnd + rail.len; }
/* Online the race has one train, the same on every screen: timed to the first car that comes for it, this screen's or
   another's (before, each screen timed its own train to its own car, so two players saw two different trains). The one
   it is timed to sends its timing in presence (railOut: `rw`, [when it took the train, its due], on the race's clock);
   everyone else follows that (railFollow). Two taking it at once: the earlier take wins, then the lower peer id, the
   same way on every screen. Once the whole train has left the line, the next car to come for it takes it afresh. */
function railOut() { const r = G.W && G.W.rail, m = r && r.mine; return m && raceTime() != null ? [m.t0, +m.due.toFixed(2)] : null; }
// online, every frame: whose train it is now. True if it is this screen's to time (its own take, or nobody's yet);
// false while it follows another's take
function railFollow(rail, t) {
  if (rail.mine && railGone(rail, rail.mine.due, t)) rail.mine = null;
  let best = null;
  for (const q of MP.r ? MP.r.peers() : []) {
    const ps = q.presence || {}, w = ps.rw;
    if (q.sameTab || !ps.race || ps.race.id !== MP.race.id || !Array.isArray(w) || w.length !== 2 || !w.every(v => typeof v === 'number' && isFinite(v)) || railGone(rail, w[1], t)) continue;
    if (!best || w[0] < best.t0 || (w[0] === best.t0 && q.peer < best.peer)) best = { t0: w[0], due: w[1], peer: q.peer };
  }
  const m = rail.mine; if (!best || (m && (m.t0 < best.t0 || (m.t0 === best.t0 && String(MP.myId()) < best.peer)))) return true;
  rail.mine = null;
  const cur = rail.log.length ? rail.log[rail.log.length - 1][1] : null;
  if (cur == null || Math.abs(best.due - cur) > 0.002) rail.log.push([t, best.due]);
  return false;
}
// every frame of a run: time the train to your approach (online: unless it is someone else's), and the engine's steam
function railStep(dt) {
  const W = G.W, rail = W && W.rail, st = G.st; if (!rail) return;
  const online = raceTime() != null, t = worldNow();
  const free = !online || RV.on || railFollow(rail, t); // (followed through my crash's replay too: the race goes on)
  if (G.state === 'run' && !RV.on && free) {
    const c = G.car, p = c.prog, g = gapNear(st, 'train'), K = RAIL;
    if (rail.log.length && t < rail.log[rail.log.length - 1][0] - 0.5) rail.log = []; // a new run
    if (p && g && p.i < (g.a + g.b) / 2 && !G.fly) {
      const d = ((g.a + g.b) / 2 - p.i) * DS, eta = d / Math.max(c.speed(), 6);
      if (d < K.reach && eta < K.eta) {
        const want = t + eta - rail.len / 2 / K.V, cur = rail.log.length ? rail.log[rail.log.length - 1][1] : null;
        const fresh = cur == null || railGone(rail, cur, t); // (a train that has left the line waits in its tunnel again)
        const out = !fresh && rail.sCut + K.V * (t - cur) > rail.sPortal; // the engine has left the tunnel: it can only ease its pace
        const due = !out ? want : cur + clamp(want - cur, -K.drift * dt, K.drift * dt);
        if (fresh || Math.abs(due - cur) > 0.002) rail.log.push([t, due]);
        if (online) rail.mine = { t0: rail.mine && !fresh ? rail.mine.t0 : Math.round(t * 100) / 100, due }; // mine: the others follow it
      }
    }
  }
  // steam from the chimney while the engine is out, grey puffs rising and drifting back
  const e = rail.engine; if (!e || !e.visible || !['run', 'finish', 'crash', 'replay'].includes(G.state)) return;
  rail.acc = (rail.acc || 0) + dt * RAIL.steam; const cc = rail.col || (rail.col = new THREE.Color(RAIL.steamCol)), fx = Math.sin(e.rotation.y), fz = Math.cos(e.rotation.y);
  while (rail.acc >= 1) { rail.acc -= 1; const x = e.position.x + fx * 4.3, z = e.position.z + fz * 4.3, y = e.position.y + 4.1; emitDust(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, -fx * RAIL.V * 0.35 + (Math.random() - 0.5), 3 + Math.random() * 1.5, -fz * RAIL.V * 0.35 + (Math.random() - 0.5), 1.6, 7.5, 3, 0.8, cc, -0.5); }
}
// the engine: black boiler, smokebox and chimney, a brass dome, red wheels and buffer beam, a cab at the back (local: +z ahead, 0 on the rails)
function railEngineGeo() {
  const b = new Batch(), blk = col('#1f2022'), red = col('#a8231f'), brass = col('#c9a227'), dark = col('#3a3b3d');
  b.add(P.box, mkMat(0, 0.45, 0.3, 0, 2.3, 0.5, 11.2), blk); // the frame
  for (const x of [-1.05, 1.05]) { for (const z of [-0.4, 1.4, 3.2]) b.add(P.cyl8, mkMat(x, 0.75, z, 0, 0.75, 0.22, 0.75, 0, Math.PI / 2), red); b.add(P.cyl8, mkMat(x, 0.45, 5.0, 0, 0.45, 0.2, 0.45, 0, Math.PI / 2), red); b.add(P.box, mkMat(x * 1.08, 0.7, 1.4, 0, 0.08, 0.14, 3.8), dark); } // drivers, the leading wheels, coupling rods
  b.add(P.cyl8, mkMat(0, 1.95, -1.6, 0, 0.95, 6.3, 0.95, Math.PI / 2, 0), blk); // the boiler
  b.add(P.cyl8, mkMat(0, 1.95, 4.7, 0, 1.0, 1.1, 1.0, Math.PI / 2, 0), dark); // the smokebox
  b.add(P.cyl8, mkMat(0, 2.7, 4.9, 0, 0.32, 1.1, 0.32), blk); b.add(P.cyl8, mkMat(0, 3.75, 4.9, 0, 0.45, 0.3, 0.45), blk); // the chimney, flared
  b.add(P.cyl8, mkMat(0, 2.75, 2.3, 0, 0.42, 0.55, 0.42), brass); b.add(P.cyl8, mkMat(0, 2.75, 0.3, 0, 0.3, 0.4, 0.3), brass); // the domes
  b.add(P.box, mkMat(0, 0.5, 5.75, 0, 2.6, 0.7, 0.3), red); for (const x of [-0.85, 0.85]) b.add(P.cyl8, mkMat(x, 0.85, 5.9, 0, 0.18, 0.35, 0.18, Math.PI / 2, 0), dark); // buffer beam, buffers
  b.add(P.box, mkMat(0, 0.7, -3.7, 0, 2.6, 2.4, 2.8), red); b.add(P.box, mkMat(0, 3.1, -3.7, 0, 2.9, 0.18, 3.2), blk); // the cab and its roof
  for (const x of [-1.31, 1.31]) b.add(P.box, mkMat(x, 1.9, -3.4, 0, 0.04, 0.8, 1.2), col(AL.glass));
  return b.geometry();
}
function railTenderGeo() {
  const b = new Batch(), blk = col('#1f2022'), red = col('#a8231f');
  b.add(P.box, mkMat(0, 0.4, 0, 0, 2.2, 0.45, 5.8), blk); for (const x of [-1.05, 1.05]) for (const z of [-1.5, 1.5]) b.add(P.cyl8, mkMat(x, 0.5, z, 0, 0.5, 0.2, 0.5, 0, Math.PI / 2), red);
  b.add(P.box, mkMat(0, 0.85, 0, 0, 2.5, 1.6, 5.6), blk); b.add(P.box, mkMat(0, 2.45, -0.4, 0, 2.2, 0.5, 4.2), col('#2b2826')); // the tender, its coal
  return b.geometry();
}
function railCoachGeo() {
  const b = new Batch(); b.add(P.box, mkMat(0, 0.25, 0, 0, 2.2, 0.5, 11.4), col(AL.dark)); b.add(P.box, mkMat(0, 0.75, 0, 0, 2.6, 2.1, 12), col(AL.red));
  b.add(P.box, mkMat(0, 1.75, 0, 0, 2.65, 0.75, 10.6), col(AL.glass)); b.add(P.box, mkMat(0, 2.85, 0, 0, 2.3, 0.3, 12.1), col('#d8d4cc'));
  return b.geometry();
}
// the ski race slope: gates down both edges in turn, orange nets, a start hut, a timing board at its foot
SETPIECES.skiRace = (c) => {
  const { st } = c, A = alTools(c), T = A.T, a = alMark(st, 'slope'), b = alMark(st, 'straight');
  for (const side of [1, -1]) for (let i = a + 4; i < b - 4; i += 6) { const [x0, z0] = st.posAt(i, side, st.edge(i) + 1.4), [x1, z1] = st.posAt(i + 6, side, st.edge(i + 6) + 1.4), [rx, rz] = st.posAt(i + 3, side, 0); A.net(x0, z0, x1, z1, rx, rz); }
  let k = 0; for (let i = a + 10; i < b - 10; i += 13, k++) { const side = k % 2 ? 1 : -1, [x, z] = st.posAt(i, side, st.edge(i) - 1.2); A.gate(x, z, st.H[i], k % 2 ? AL.red : AL.blue); }
  { const [x, z] = st.posAt(a + 2, 1, st.edge(a) + 6); A.hut(x, z, T.face(a, 1), AL.red); }
  { const [x, z] = st.posAt(b - 6, -1, st.edge(b - 6) + 6); T.sign(x, z, T.face(b - 6, -1), 6, 2, 'ZIEL · 1:42.37', { bg: '#1d1f22', fg: '#f2c11d', lift: 2.6, weight: 700 }); }
};
// the speed camera on the straight past the airfield: a grey box on a post at the right of the road, its lens turned back
// up the road, that flashes as you pass; across the road on the left a speed display that faces the oncoming cars:
// dashes until you pass, then your speed in LED digits, red over the limit
// the limit and the fine (Swiss francs, rounded to `step`): `base` from the first km/h over, and it climbs with the square
// of what is over; snap: how far before the camera (m) it takes its picture; off: how far beside the road the posts
// stand (m); up: the camera's height, dispUp the display's; blur: the picture's shutter (s), in `taps` frames
const SPEEDCAM = { warn: 76, limit: 40, base: 40, sq: 0.6, step: 10, snap: 12, off: 2.4, up: 3.1, dispUp: 3.2, w: 3.6, h: 1.8, px: 512, tilt: 0.75, fov: 34, pw: 960, ph: 640, blur: 0.05, taps: 8 };
const speedFine = (kmh) => kmh <= SPEEDCAM.limit ? 0 : Math.round((SPEEDCAM.base + SPEEDCAM.sq * (kmh - SPEEDCAM.limit) ** 2) / SPEEDCAM.step) * SPEEDCAM.step;
const chf = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '’'); // Swiss thousands: 4’300
SETPIECES.speedCam = (c) => {
  const { st, W } = c, T = alTools(c).T, K = SPEEDCAM, i = alMark(st, 'cam'), back = st.H[i] + Math.PI;
  // the camera on the right, turned to look at the road where it takes its picture
  const [px, pz] = st.posAt(i, -1, st.edge(i) + K.off), py = c.gy(px, pz), [tx, tz] = st.posAt(i - Math.round(K.snap / DS), 1, 0), yaw = Math.atan2(tx - px, tz - pz);
  T.add(P.box, px, py - 0.4, pz, 0, 0.26, K.up + 0.1, 0.26, AL.steel); c.addBox(px, pz, 0.3, 0.3, 0, 'pole'); c.occAdd(px, pz, 2);
  const box = (f, r, dy, w, h, d, cl) => { const [bx, bz] = T.at(px, pz, yaw, f, r); T.add(P.box, bx, py + K.up + dy, bz, yaw, w, h, d, cl); };
  box(0, 0, -0.35, 0.9, 0.9, 1.4, '#e8862e'); box(-0.05, 0, 0.55, 1.05, 0.08, 1.6, '#e8862e'); // the camera and its hood, orange to be seen from above
  box(0.71, 0.18, -0.02, 0.42, 0.42, 0.06, '#3a3d40'); box(0.74, 0.18, 0.02, 0.28, 0.28, 0.06, '#1c1d1f'); box(0.71, -0.24, -0.1, 0.22, 0.5, 0.06, '#f4f6f6'); // the lens in its ring, the flash
  // the display on the left, on two legs, tipped up towards the following camera
  const [dx, dz] = st.posAt(i, 1, st.edge(i) + K.off + 0.6), dy = c.gy(dx, dz), nx = Math.sin(back), nz = Math.cos(back);
  for (const v of [-1, 1]) { const [lx, lz] = T.at(dx, dz, back, -0.1, v * (K.w / 2 - 0.3)); T.add(P.box, lx, dy - 0.4, lz, back, 0.16, K.dispUp + 0.4, 0.16, AL.steel); }
  c.addBox(dx, dz, K.w / 2, 0.3, back, 'pole'); c.occAdd(dx, dz, K.w / 2 + 1);
  T.add(P.box, dx, dy + K.dispUp - 0.1, dz, back, K.w + 0.14, K.h + 0.2, 0.18, '#26282a', 0, -K.tilt);
  const cv = document.createElement('canvas'); cv.width = K.px; cv.height = Math.round(K.px * K.h / K.w);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(K.w, K.h), new THREE.MeshLambertMaterial({ map: tex })); // the signs' material: no new shader
  const lift = K.h / 2 * Math.cos(K.tilt), lean = K.h / 2 * Math.sin(K.tilt);
  mesh.position.set(dx + nx * (0.11 - lean), dy + K.dispUp - 0.1 + lift + 0.1, dz + nz * (0.11 - lean)); mesh.rotation.set(-K.tilt, back, 0, 'YXZ'); W.group.add(mesh);
  { const j = i - Math.round(K.warn / DS), [sx, sz] = st.posAt(j, 1, st.edge(j) + 5.4); T.sign(sx, sz, st.H[j] + Math.PI - 0.15, 8.4, 4.2, 'CAREFUL!\nSPEED CAMERA\nAHEAD', { bg: '#cf2018', fg: '#ffffff', lift: 1.4, weight: 700 }); c.occAdd(sx, sz, 4); } // the warning, on the left
  const [ex, ez] = T.at(px, pz, yaw, 0.8, 0.18);
  W.speedCam = { i, eye: [ex, py + K.up + 0.05, ez], disp: { cv, tex, key: null } };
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
// its picture: from the camera by the road, without the tilt-shift blur, just before the game's own frame is drawn
// (frame, g_game); the middle of the canvas is kept, whatever the screen's shape. The car is blurred by its motion:
// `taps` frames with the car stepped back along its velocity over the shutter time, averaged; the rest stays sharp
function speedCamShoot() {
  G.camSnap = false; const sc = G.W && G.W.speedCam; if (!sc || !G.carMesh) return;
  const K = SPEEDCAM, gl = $('gl'), W = gl.width, H = gl.height, w = Math.min(W, H * K.pw / K.ph), h = w * K.ph / K.pw, p = G.carMesh.root.position, c = G.car;
  const cam = new THREE.PerspectiveCamera(Math.atan(Math.tan(K.fov * Math.PI / 360) * H / h) * 360 / Math.PI, W / H, 0.5, GFX.cam.far);
  cam.position.set(sc.eye[0], sc.eye[1], sc.eye[2]); cam.lookAt(p.x, p.y + 0.5, p.z); cam.updateMatrixWorld();
  const cv = document.createElement('canvas'); cv.width = K.pw; cv.height = K.ph; const g = cv.getContext('2d');
  const was = GFX.cam, blur = GFX.post.strength, x0 = p.x, y0 = p.y, z0 = p.z; GFX.cam = cam; GFX.post.strength = 0;
  try {
    for (let k = 0; k < K.taps; k++) {
      const t = K.blur * k / (K.taps - 1); p.set(x0 - c.vx * t, y0 - (c.vy || 0) * t, z0 - c.vz * t);
      renderFrame(G.time); g.globalAlpha = 1 / (k + 1); g.drawImage(gl, (W - w) / 2, (H - h) / 2, w, h, 0, 0, K.pw, K.ph);
    }
  } finally { p.set(x0, y0, z0); GFX.cam = was; GFX.post.strength = blur; }
  g.globalAlpha = 1; G.camPhoto = cv;
}
// the fine on the results screen: the picture, your speed, the limit and what it costs. Top right; where there is no room beside the card, in it.
// Over the limit it has a Share button (speedCamShare)
function speedCamCard() {
  for (const id of ['resCam', 'resCamFrame']) { const old = document.getElementById(id); if (old) old.remove(); }
  G.camShare = null; if (!G.camPhoto) return;
  const f = document.createElement('figure'), fine = speedFine(G.camKmh); f.id = 'resCam';
  const cap = document.createElement('figcaption');
  cap.innerHTML = `<span>Speed</span><b class="mono">${G.camKmh} km/h</b><span>Allowed</span><b class="mono">${SPEEDCAM.limit} km/h</b><span>Fine</span><b class="mono chf">CHF ${chf(fine)}</b>`;
  if (fine > 0 && speedCamShareable()) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'camshare'; b.id = 'resCamShare'; b.disabled = true;
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5v8.5M4.6 4.9 8 1.5l3.4 3.4M3 8.5v5h10v-5"/></svg><span>Share</span>';
    b.onclick = (e) => { speedCamShare(b); if (e.detail) b.blur(); };
    const note = document.createElement('small'); note.className = 'camnote'; note.id = 'resCamNote'; note.setAttribute('role', 'status');
    cap.append(b, note); speedCamPrepare(b);
  }
  f.append(G.camPhoto, cap);
  const wide = window.matchMedia('(min-width:780px)').matches;
  f.className = wide ? 'side' : 'in';
  if (wide) { const o = document.createElement('div'); o.id = 'resCamFrame'; f.style.zIndex = 3; $('results').append(o, f); } else $('results').querySelector('.cardbtns').before(f);
}

/* ---------- sharing the fine ----------
   The Share button posts a ticket, not the bare picture: the photo on a slip of paper with the stage, the speed, the limit
   and the fine, and the game's name and address (speedCamTicket, 1080 x 1350, the shape phone feeds show whole). It is
   drawn and turned into a file as soon as the card is up (speedCamPrepare), so a press shares at once: a phone's
   browser only lets a page share straight from a press, and drawing it then could take long enough to lose that. Phones
   (and browsers that share files): the system's share sheet, the text and the link with the picture. Elsewhere: the
   picture is saved (the downloads capability in the artifact, as photos are) and the text copied. The link is the
   site's short link /fine (server: any unknown short path, counted as where new players came from), so the stats page
   shows how many come from shared fines; the artifact links to the website. Nothing is sent anywhere by the game. */
const CAMSHARE = { w: 1080, h: 1350, code: 'fine' };
// files can be shared here, or at least saved (a link that downloads, or the artifact's downloads capability)
function speedCamShareable() { return !!(window.Blob && window.File && HTMLCanvasElement.prototype.toBlob); }
function speedCamLink() { return (typeof LB !== 'undefined' && LB.on ? location.origin : 'https://quietgravel.com') + '/' + CAMSHARE.code; }
function speedCamText(fine, kmh, stage) { return `Fined CHF ${chf(fine)} on ${stage} in Quiet Gravel: ${kmh} km/h in a ${SPEEDCAM.limit} zone. Can you beat that? 🚓`; }
async function speedCamPrepare(btn) {
  const kmh = G.camKmh, fine = speedFine(kmh), stage = (G.st && G.st.def && G.st.def.name) || 'Alpine Lift', photo = G.camPhoto;
  try {
    if (document.fonts && document.fonts.load) await Promise.race([Promise.all(['200 40px Jost', '300 40px Jost', '400 40px Jost', '300 40px "DM Mono"', '400 40px "DM Mono"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]);
  } catch (e) { }
  if (G.camPhoto !== photo) return; // a new run took another picture meanwhile
  const cv = speedCamTicket(photo, { kmh, fine, stage, site: speedCamLink().replace(/^https?:\/\//, '').replace(/\/.*$/, '') });
  const blob = await new Promise(r => { try { cv.toBlob(r, 'image/jpeg', 0.9); } catch (e) { r(null); } });
  if (!blob || G.camPhoto !== photo) return;
  const name = `quiet-gravel-fine-${kmh}kmh.jpg`;
  G.camShare = { file: new File([blob], name, { type: 'image/jpeg' }), blob, name, text: speedCamText(fine, kmh, stage), url: speedCamLink() };
  btn.disabled = false;
}
function speedCamNote(t) { const n = document.getElementById('resCamNote'); if (n) n.textContent = t; }
async function speedCamShare(btn) {
  const S = G.camShare; if (!S) return;
  const msg = S.text + ' ' + S.url;
  // the share sheet: the link goes in the text (with a picture, many apps drop a separate url)
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [S.file] })) {
    try { await navigator.share({ files: [S.file], text: msg }); speedCamNote(''); return; }
    catch (e) { if (e && e.name === 'AbortError') return; } // closed without sharing: nothing to say
  }
  // no share sheet here (most desktops, the artifact's frame): save the picture and copy the text
  let saved = false;
  if (typeof DL !== 'undefined' && DL) { try { await DL.save({ filename: S.name, data: S.blob }); saved = true; } catch (e) { if (e && e.code === 'declined') { speedCamNote('Not saved'); return; } } }
  if (!saved) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(S.blob); a.download = S.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); saved = true; } catch (e) { } }
  const copied = await copyText(msg);
  speedCamNote(saved && copied ? 'Picture saved, text copied: paste it with the picture.' : saved ? 'Picture saved.' : copied ? 'Text copied.' : msg);
}
// the ticket: a slip of paper, a little turned, on a dark ground. o: { kmh, fine, stage, site }
function speedCamTicket(photo, o) {
  const K = CAMSHARE, cv = document.createElement('canvas'); cv.width = K.w; cv.height = K.h;
  const g = cv.getContext('2d'), sans = 'Jost, Futura, "Helvetica Neue", Arial, sans-serif', mono = '"DM Mono", ui-monospace, Menlo, monospace';
  const ink = '#23211d', ink2 = '#7d766a', red = '#c2281c', orange = '#e07a3c', paper = '#fbfaf6';
  const bg = g.createRadialGradient(K.w / 2, K.h * 0.42, 80, K.w / 2, K.h / 2, K.h * 0.75); bg.addColorStop(0, '#3a352e'); bg.addColorStop(1, '#16140f');
  g.fillStyle = bg; g.fillRect(0, 0, K.w, K.h);
  g.save(); g.translate(K.w / 2, K.h / 2); g.rotate(-0.022);
  const pw = 920, ph = 1224, x0 = -pw / 2, y0 = -ph / 2;
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 50; g.shadowOffsetY = 18; g.fillStyle = paper; g.fillRect(x0, y0, pw, ph);
  g.shadowColor = 'transparent';
  // the picture, with a hairline round it and the camera's imprint in its corner
  const pad = 30, iw = pw - pad * 2, ih = Math.round(iw * photo.height / photo.width), ix = x0 + pad, iy = y0 + pad;
  g.drawImage(photo, ix, iy, iw, ih); g.strokeStyle = 'rgba(35,33,29,.25)'; g.lineWidth = 2; g.strokeRect(ix, iy, iw, ih);
  g.font = `400 22px ${mono}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const stamp = `${o.kmh} KM/H · ${SPEEDCAM.limit}`; const sw = g.measureText(stamp).width;
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(ix + 18, iy + ih - 54, sw + 28, 36); g.fillStyle = '#ffb36a'; g.fillText(stamp, ix + 32, iy + ih - 28);
  // what it is, where, how fast
  let y = iy + ih + 66; const L = ix, R = ix + iw;
  g.fillStyle = ink2; g.font = `400 22px ${mono}`; g.fillText('SPEEDING FINE  ·  ORDNUNGSBUSSE', L, y);
  y += 70; g.fillStyle = ink; g.font = `300 60px ${sans}`; g.fillText(o.stage, L, y);
  const row = (label, val, yy) => { g.textAlign = 'left'; g.fillStyle = ink2; g.font = `300 32px ${sans}`; g.fillText(label, L, yy); g.textAlign = 'right'; g.fillStyle = ink; g.font = `300 36px ${mono}`; g.fillText(val, R, yy); g.textAlign = 'left'; };
  const hair = (yy) => { g.fillStyle = 'rgba(35,33,29,.16)'; g.fillRect(L, yy, iw, 2); };
  y += 40; hair(y); y += 56; row('Speed', `${o.kmh} km/h`, y); y += 26; hair(y); y += 56; row('Allowed', `${SPEEDCAM.limit} km/h`, y); y += 26; hair(y);
  y += 84; g.fillStyle = ink2; g.font = `300 32px ${sans}`; g.fillText('Fine', L, y);
  g.textAlign = 'right'; g.fillStyle = red; g.font = `400 84px ${mono}`; g.fillText(`CHF ${chf(o.fine)}`, R, y + 6); g.textAlign = 'left';
  // the game: its name with the intro's orange line, and where to play
  const fy = y0 + ph - 54; g.fillStyle = orange; g.fillRect(L, fy - 56, 110, 3);
  g.fillStyle = ink; g.font = `300 40px ${sans}`; g.fillText('Quiet Gravel', L, fy);
  g.textAlign = 'right'; g.fillStyle = ink2; g.font = `300 28px ${mono}`; g.fillText(o.site, R, fy); g.textAlign = 'left';
  g.restore();
  return cv;
}
// the airfield beside the straight below the slope (gen.at.flats levels its apron), all of it on the left of the road:
// hangars, a tower, a windsock, parked planes, two pads where small helicopters land and take off. Propeller planes fly
// low over the road, across it and away, never down on it (scenery only)
const AIRFIELD = { off: 47, planes: 2, every: 8, v: 44, reach: 330, low: 12, rise: 0.0016, at: [0.22, 0.62], turn: [1.15, 1.95] };
SETPIECES.airfield = (c) => {
  const { st, W } = c, A = alTools(c), T = A.T, K = AIRFIELD, a = alMark(st, 'air') + 6, b = st.flyIdx;
  for (const [k, w] of [[0.28, 26], [0.6, 30]]) { const i = Math.round(lerp(a, b, k)), [x, z] = st.posAt(i, 1, K.off), yaw = T.face(i, 1), y = c.gy(x, z) - 0.2; T.add(P.box, x, y, z, yaw, w, 9, 22, '#8d949a', 0.03); A.roof(x, y + 9, z, yaw, w * 1.04, 3, 23, '#6b7075'); { const [px, pz] = T.at(x, z, yaw, 11.1, 0); T.add(P.box, px, y + 0.1, pz, yaw, w * 0.7, 7, 0.1, '#3a3d40'); } T.solid(x, z, yaw, w, 22); c.occAdd(x, z, 18);
    for (let q = 1; q < 6; q++) { const [px, pz] = T.at(x, z, yaw, 11.17, (q / 6 - 0.5) * w * 0.7); T.add(P.box, px, y + 0.1, pz, yaw, 0.14, 7, 0.06, '#5a5e62'); } // the door's leaves
    { const [px, pz] = T.at(x, z, yaw, 11.04, 0); T.add(P.box, px, y + 7.6, pz, yaw, w * 0.86, 0.9, 0.06, AL.glass); } // a band of windows over it
  }
  { const i = Math.round(lerp(a, b, 0.86)), [x, z] = st.posAt(i, 1, 30), y = c.gy(x, z) - 0.2; T.add(P.box, x, y, z, 0, 5, 14, 5, AL.plaster); T.add(P.box, x, y + 14, z, 0, 6.4, 3, 6.4, AL.glass); T.add(P.box, x, y + 17, z, 0, 7, 0.5, 7, AL.dark); T.solid(x, z, 0, 5, 5); c.occAdd(x, z, 6); }
  { const i = Math.round(lerp(a, b, 0.95)), [x, z] = st.posAt(i, 1, 16), y = c.gy(x, z); T.add(P.cyl5, x, y - 0.2, z, 0, 0.08, 6, 0.08, AL.steel); T.add(P.cone5, x + 1.4, y + 5.2, z, 0, 0.5, 2.8, 0.5, AL.orange, 0, 0, Math.PI / 2); }
  // parked planes on the apron, nose to the road
  for (const k of [0.25, 0.44, 0.72]) { const i = Math.round(lerp(a, b, k)), [x, z] = st.posAt(i, 1, 22), pl = alPlane(c); pl.position.set(x, c.gy(x, z) + 0.45, z); pl.rotation.y = T.face(i, 1) + 0.25; T.solid(x, z, T.face(i, 1) + 0.25, 3, 9); c.occAdd(x, z, 8); }
  W.movers = W.movers || [];
  // two helicopter pads, a helicopter on each, landing and taking off in turn
  for (const k of [0.34, 0.52]) {
    const i = Math.round(lerp(a, b, k)), [x, z] = st.posAt(i, 1, 22), yaw = st.H[i], y = c.gy(x, z);
    T.add(P.cyl8, x, y - 0.1, z, 0, 7, 0.3, 7, '#5c6064'); T.add(P.box, x, y + 0.21, z, yaw, 0.8, 0.02, 5, '#f2f2f2'); T.add(P.box, x, y + 0.21, z, yaw, 4, 0.02, 0.8, '#f2f2f2'); c.occAdd(x, z, 7);
    const hl = alHeliSmall(c), ph = k * 18;
    W.movers.push({ mesh: hl.root, pose: (t) => { const u = ((t + ph) % 18 + 18) % 18, up = u < 6 ? 0 : u < 9 ? smoothstep(6, 9, u) : u < 15 ? 1 : 1 - smoothstep(15, 18, u); for (const r of hl.rotors) r.rotation.y = t * 30; return { x, y: y + 0.25 + up * 38, z, ry: yaw + up * 0.6 }; } });
  }
  // the planes: each crosses the road at its place, lowest over it, from the right to the left
  for (let n = 0; n < K.planes; n++) {
    const i = Math.round(lerp(a, b, K.at[n])), [x, z] = st.posAt(i, 1, 0), h = st.H[i] + K.turn[n], ox = Math.sin(h), oz = Math.cos(h), pl = alPlane(c), y0 = st.Y[i] + K.low, T0 = K.every * K.planes;
    W.movers.push({ mesh: pl, pose: (t) => { const u = (((t - n * K.every) % T0) + T0) % T0, s = u * K.v - K.reach; return s > K.reach ? null : { x: x + ox * s, y: y0 + K.rise * s * s * 0.4, z: z + oz * s, ry: h, rx: -0.0012 * s }; } });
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
// size (gen.at.skiJump.hs), rails along the whole inrun
const SKIMARK = { off: 2.2, up: 1.1, w: 3.4, h: 1.7, lean: 0.7 }; // a distance board (m, rad leaned back)
SETPIECES.skiHill = (c) => {
  const { st } = c, A = alTools(c), T = A.T, SJ = st.P.at.skiJump, lip = Math.round(SJ.lip / DS), K = SJ.k || 100;
  // a line across the hill every 10 m from the lip its distance on a board at either end, leaned
  // back so it reads from above; the boards are one mesh off one painted sheet
  const hs = SJ.hs || 150, n = Math.floor(hs / 10), cols = 8, rows = Math.ceil(n / cols), cv = document.createElement('canvas'), pos = [], uv = [], idx = [];
  cv.width = cols * 128; cv.height = rows * 64; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 46px Arial';
  for (let k = 0; k < n; k++) {
    const d = (k + 1) * 10, i = lip + Math.round(d / DS); if (i >= st.N - 2) break;
    const cx = k % cols, cy = Math.floor(k / cols), [x, z] = st.posAt(i, 1, 0), rx = Math.atan2(st.Y[i - 1] - st.Y[i + 1], 2 * DS), h = st.H[i];
    g.fillStyle = '#f7f9fa'; g.fillRect(cx * 128, cy * 64, 128, 64); g.fillStyle = '#16324f'; g.fillText(String(d), cx * 128 + 64, cy * 64 + 34);
    T.add(P.box, x, st.Y[i] + 0.08, z, h, 2 * st.edge(i), 0.06, 0.4, AL.blue, 0, rx);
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

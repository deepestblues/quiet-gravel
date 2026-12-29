/* ============================================================
   In-run extras: your own best-run ghost, water and puddles,
   cosmetic rockfall, and falling off a cliff.
   ============================================================ */
const penTotal = () => G.pen.recS + G.pen.cutS;

/* ---------- ghost: your best run on this stage since the last campaign reset, recorded at 20 Hz ----------
   The ghost keeps its own time (g.time) and its splits (qg:best:<id>:splits, the in-run split reference), apart from
   your plain best time (qg:best:<id>, every run ever). Reset campaign deletes the ghosts and splits of the campaign's
   stages but keeps the best times, so the first finished run after it saves a ghost even if it is slower than that
   best; after that a run replaces the ghost only when it beats the ghost's time. A ghost saved before ghosts carried
   a time was the best run, so its time is the best time.
   Only a run that counts saves a ghost (medalWhy). One saved before 2026-12-02 from a run that didn't is faster than the
   best that counted (medalBest): it stays stored but isn't raced, shown, synced or used for splits (ghostOk), and the
   next run that counts replaces it. */
const GHOST_HZ = 20, GH_F = 6;
function ghostKey() { return 'qg:' + labPre() + 'ghost:' + G.stageKey; }
function ghostRecStart() { G.ghostRec = []; G.ghostRecT = 0; }
function ghostRecStep() {
  if (!G.ghostRec || (G.st.loop && !campLap())) return; // a circuit's laps loop: only the campaign's one lap (a run like any stage's) is recorded
  G.ghostRecT += DT;
  if (G.ghostRecT * GHOST_HZ < G.ghostRec.length / GH_F) return;
  const c = G.car; G.ghostRec.push(c.x, c.y, c.z, c.yaw, c.gRoll + c.visRoll, c.gPitch + c.visPitch);
}
// store quantised: positions to 1/sc m (5 cm, coarser on a stage that reaches further than Int16 allows from its start),
// angles to a thousandth of a radian ({ car, ox, oz, sc, d }: d is base64 Int16; a ghost without sc is at 5 cm)
function ghostEncode(a, carKey) {
  if (!a || a.length < GH_F * 10) return null;
  const ox = a[0], oz = a[2], q = new Int16Array(a.length);
  let ext = 1; for (let i = 0; i < a.length; i += GH_F) ext = Math.max(ext, Math.abs(a[i] - ox), Math.abs(a[i + 1]), Math.abs(a[i + 2] - oz));
  const sc = Math.min(20, Math.floor(32000 / ext));
  for (let i = 0; i < a.length; i += GH_F) {
    q[i] = Math.round((a[i] - ox) * sc); q[i + 1] = Math.round(a[i + 1] * sc); q[i + 2] = Math.round((a[i + 2] - oz) * sc);
    q[i + 3] = Math.round(wrapA(a[i + 3]) * 1000); q[i + 4] = Math.round(a[i + 4] * 1000); q[i + 5] = Math.round(a[i + 5] * 1000);
  }
  let bin = ''; const u8 = new Uint8Array(q.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { car: carKey, ox, oz, sc, d: btoa(bin) };
}
function ghostTimeOf(g, bk) { return !g ? null : g.time != null ? +g.time : store.get(bk, null); }
function ghostOk(g, bk) { const t = ghostTimeOf(g, bk), m = medalBest(bk); return t != null && m != null && t >= m - 0.005; }
function myGhost() { const g = store.get(ghostKey(), null); return ghostOk(g, bestKey()) ? g : null; }
function ghostTime() { return ghostTimeOf(myGhost(), bestKey()); }
// save this run as the ghost; false when there is nothing to save or it couldn't be stored (`at`: when, for the boot's pruning in g_game)
function ghostSave(carKey, time) { const g = ghostEncode(G.ghostRec, carKey); if (!g) return false; g.time = time; g.at = Date.now(); return store.set(ghostKey(), g) !== false; }
// Reset campaign: no ghost (or its splits) on any campaign stage until you drive it again
function ghostsResetCampaign() {
  try { for (const id of CAMPAIGN) { localStorage.removeItem('qg:ghost:' + id); localStorage.removeItem('qg:best:' + id + ':splits'); } } catch (e) { }
  if (G.st) ghostLoad();
}
// a stored ghost back to poses, and a hologram car to show it (the leader's ghost in g8_board uses these too)
function ghostDecode(g) {
  const bin = atob(g.d), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const q = new Int16Array(u8.buffer, 0, u8.length >> 1), f = new Float32Array(q.length - q.length % GH_F), sc = g.sc || 20;
  for (let i = 0; i < f.length; i += GH_F) { f[i] = q[i] / sc + g.ox; f[i + 1] = q[i + 1] / sc; f[i + 2] = q[i + 2] / sc + g.oz; f[i + 3] = q[i + 3] / 1000; f[i + 4] = q[i + 4] / 1000; f[i + 5] = q[i + 5] / 1000; }
  return { f, n: f.length / GH_F };
}
function ghostCar(carKey, mat) {
  const cm = buildCarFor(carKey);
  cm.root.traverse(o => { if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
  GFX.scene.add(cm.root); return cm;
}
// A stage can hide the hologram while keeping the player's best run and split comparisons.
function stageGhosts(st = shownSt()) { return !(st && st.def && st.def.noGhost); }
function ghostLoad() {
  ghostClear();
  if (!stageGhosts(G.st)) return;
  const g = myGhost(); if (!g || !CARS[g.car]) return;
  try {
    // a blue hologram: one glowing, see-through material for the whole car
    const holo = G.holoMat || (G.holoMat = new THREE.MeshStandardMaterial({ color: '#7cc8ff', emissive: '#2f9bff', emissiveIntensity: 0.9, roughness: 0.4, metalness: 0, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false }));
    G.ghost = Object.assign({ cm: ghostCar(g.car, holo) }, ghostDecode(g));
  } catch (e) { G.ghost = null; }
}
function ghostClear() {
  if (!G.ghost) return;
  GFX.scene.remove(G.ghost.cm.root);
  G.ghost.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); // the hologram material is shared and kept
  G.ghost = null;
}
// pose a ghost { cm, f, n } at the run clock; fade its material when it sits on top of you, with a faint flicker
/* which ghosts show. In the Multiplayer tab and online races both start off and have their own switches (G.sel.mpGhost,
   LGHOST.mp), so turning them on there doesn't touch the others'. The leader's ghost is off on every page load; switched
   on, it is on for every stage until it is switched off or the page is reloaded (LGHOST is never saved). Switching it
   on hides your own ghost (hide), switching it off brings yours back as it was; yours can still be switched on beside it */
const LGHOST = { on: false, mp: false, hide: { on: false, mp: false } };
function ghostMp() { return G.sel.tab === 'multi' || (typeof MP !== 'undefined' && !!MP.race); }
const ghostTab = () => (ghostMp() ? 'mp' : 'on');
function ownGhostOn() { return stageGhosts() && !LGHOST.hide[ghostTab()] && (ghostMp() ? G.sel.mpGhost === true : !!G.sel.ghost); }
function setOwnGhost(v) {
  if (leaderGhostOn()) { LGHOST.hide[ghostTab()] = !v; if (!v) return; } // off beside the leader's: only hidden, so it comes back
  if (ghostMp()) G.sel.mpGhost = !!v; else G.sel.ghost = !!v; saveSel();
}
function leaderGhostOn() { return LGHOST[ghostTab()]; }
function setLeaderGhost(v) { LGHOST[ghostTab()] = LGHOST.hide[ghostTab()] = !!v; }
function ghostPoseOne(g, mat, show) {
  if (G.st && G.st.loop && (G.state === 'countdown' || !campLap())) show = false; // a circuit: only its one campaign lap, from GO (the flying start rolls up to the line)
  g.cm.root.visible = show; if (!show) return;
  const t = G.state === 'countdown' ? 0 : G.runTime, fi = Math.min(g.n - 1, t * GHOST_HZ), i = Math.floor(fi), j = Math.min(g.n - 1, i + 1), u = fi - i, f = g.f;
  const a = i * GH_F, b = j * GH_F;
  g.cm.root.position.set(lerp(f[a], f[b], u), lerp(f[a + 1], f[b + 1], u), lerp(f[a + 2], f[b + 2], u));
  _e.set(lerp(f[a + 5], f[b + 5], u), f[a + 3] + wrapA(f[b + 3] - f[a + 3]) * u, lerp(f[a + 4], f[b + 4], u), 'YXZ'); g.cm.root.rotation.copy(_e);
  const d = Math.hypot(g.cm.root.position.x - G.car.x, g.cm.root.position.z - G.car.z), flick = 0.92 + 0.08 * Math.sin(G.time * 31) * Math.sin(G.time * 7.3);
  mat.opacity = clamp((d - 1.5) / 6, 0.14, 0.42) * flick; mat.emissiveIntensity = 0.7 + 0.5 * GFX.nightF;
}
function ghostPose() {
  const g = G.ghost; if (!g) return;
  ghostPoseOne(g, G.holoMat, ownGhostOn() && ['countdown', 'run', 'finish', 'crash', 'paused'].includes(G.state));
}

// does any part of the car (its collision shape: 4.6 m long, 1.9 m wide) touch the line from a to b?
function carTouches(c, ax, az, bx, bz, margin) {
  const dx = bx - ax, dz = bz - az, dd = dx * dx + dz * dz, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  for (let o = -1.35; o < 1.4; o += 0.675) {
    const x = c.x + sn * o, z = c.z + cs * o, t = clamp(((x - ax) * dx + (z - az) * dz) / dd, 0, 1);
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 0.95 + margin) return true;
  }
  return false;
}
/* ---------- water: river fords and rain puddles ---------- */
const _wc = new THREE.Color('#dfe8ec');
function splash(x, y, z, vx, vz, n, power) {
  _wc.set('#dfe8ec').multiplyScalar(lerp(1, 0.35, GFX.nightF));
  for (let k = 0; k < n; k++) emitDust(x + (Math.random() - 0.5) * 1.6, y + 0.15, z + (Math.random() - 0.5) * 1.6,
    vx * 0.3 + (Math.random() - 0.5) * 3 * power, 1.5 + Math.random() * 3.5 * power, vz * 0.3 + (Math.random() - 0.5) * 3 * power, 0.35, 1.3, 0.8, 0.55, _wc, 9);
}
function waterStep(dt) {
  const c = G.car, st = G.st, sp = c.speed(); if (!st) return;
  let inRiver = false;
  for (const rv of st.rivers) {
    const t = st.riverT(rv, c.x, c.z);
    if (t > rv.tlo && t < rv.thi && Math.abs(st.riverAlong(rv, c.x, c.z)) < rv.w / 2 && c.y < st.riverY(rv, t) + 0.3) { inRiver = true; break; }
  }
  if (inRiver) {
    const k = 1.25 * (CARP.wade || 1);
    c.vx *= 1 - k * dt; c.vz *= 1 - k * dt;
    if (sp > 2) { G.waterAcc = (G.waterAcc || 0) + sp * dt * 1.4; while (G.waterAcc > 1) { G.waterAcc -= 1; splash(c.x, c.y, c.z, c.vx, c.vz, 2, clamp(sp / 12, 0.4, 1.4)); } }
    if (!G.wasInRiver && sp > 3) AU.splash(clamp(sp / 14, 0.4, 1));
  }
  G.wasInRiver = inRiver;
  // puddles: a burst of spray on the way in, a touch of drag
  if (st.puddleHash && sp > 3) {
    const near = st.puddleHash.query(c.x, c.z, 1.5, []);
    let inside = null; for (const pd of near) if ((pd.x - c.x) ** 2 + (pd.z - c.z) ** 2 < pd.r * pd.r) { inside = pd; break; }
    if (inside) { c.vx *= 1 - 0.3 * dt; c.vz *= 1 - 0.3 * dt; }
    if (inside && inside !== G.lastPuddle) { splash(c.x, c.y, c.z, c.vx, c.vz, Math.round(6 + sp * 0.5), clamp(sp / 18, 0.4, 1.2)); AU.splash(clamp(sp / 25, 0.2, 0.7)); }
    G.lastPuddle = inside;
  }
}

/* ---------- cosmetic rockfall: boulders tumble down the slopes, never touching a car ---------- */
function rockfallStep(dt) {
  const st = G.st; if (!st.P || !st.P.rockfall) return;
  G.rocks = G.rocks || [];
  if (G.state === 'run') {
    G.rockT = (G.rockT == null ? 3 : G.rockT) - dt;
    if (G.rockT <= 0) {
      G.rockT = 4 + Math.random() * 6;
      const n = 1 + Math.floor(Math.random() * 3), i = G.progIdx + 18 + Math.random() * 20, side = Math.random() < 0.5 ? 1 : -1;
      for (let k = 0; k < n; k++) {
        const [x, z] = st.posAt(i + k * 2, side, st.half + 22 + Math.random() * 20), y = st.terrainAt(x, z) + 4 + Math.random() * 4;
        const [rx, rz] = st.posAt(i + k * 2, side, 0), dx = rx - x, dz = rz - z, L = Math.hypot(dx, dz) || 1;
        const s = 0.5 + Math.random() * 0.9, m = new THREE.Mesh(G.rockGeo || (G.rockGeo = new THREE.DodecahedronGeometry(1, 0)), G.rockMat || (G.rockMat = new THREE.MeshStandardMaterial({ color: '#8a8278', flatShading: true, roughness: 0.9 })));
        m.scale.setScalar(s); m.position.set(x, y, z); m.castShadow = true; GFX.scene.add(m);
        G.rocks.push({ m, vx: dx / L * (3 + Math.random() * 4), vy: 0, vz: dz / L * (3 + Math.random() * 4), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6), t: 0, s });
      }
      AU.rumble();
    }
  }
  for (let k = G.rocks.length - 1; k >= 0; k--) {
    const r = G.rocks[k], p = r.m.position; r.t += dt;
    r.vy -= GRAV * dt; p.x += r.vx * dt; p.y += r.vy * dt; p.z += r.vz * dt;
    const g = st.terrainAt(p.x, p.z) + r.s * 0.7;
    if (p.y < g) {
      p.y = g; if (r.vy < -2) { r.vy = -r.vy * 0.35; _dc.copy(col(G.st.biome.dust)).multiplyScalar(lerp(1, 0.3, GFX.nightF)); for (let q = 0; q < 4; q++) emitDust(p.x, p.y, p.z, (Math.random() - 0.5) * 3, 1 + Math.random(), (Math.random() - 0.5) * 3, 1, 4, 1.4, 0.35, _dc, 0); } else r.vy = 0;
      // roll on, picking up speed downhill
      const gx = st.terrainAt(p.x + 0.5, p.z) - st.terrainAt(p.x - 0.5, p.z), gz = st.terrainAt(p.x, p.z + 0.5) - st.terrainAt(p.x, p.z - 0.5);
      r.vx = (r.vx - gx * 6 * dt) * (1 - 0.6 * dt); r.vz = (r.vz - gz * 6 * dt) * (1 - 0.6 * dt);
    }
    r.m.rotation.x += r.w.x * dt; r.m.rotation.y += r.w.y * dt; r.m.rotation.z += r.w.z * dt;
    if (r.t > 9 || Math.hypot(p.x - G.car.x, p.z - G.car.z) > 160) { GFX.scene.remove(r.m); G.rocks.splice(k, 1); }
  }
}
function rockfallClear() { if (G.rocks) for (const r of G.rocks) GFX.scene.remove(r.m); G.rocks = []; G.rockT = 3; }

// the water under (x, z), if any: a drawn map's sea or lake ({ y }), or a river ({ y } at that spot); null over dry ground
function wetUnder(x, z) {
  const st = G.st, S = st.sea || st.water;
  if (S && underWater(S, st.terrainAt(x, z), 0.3, x, z)) return S;
  for (const rv of st.rivers || []) { const t = st.riverT(rv, x, z); if (t > rv.tlo && t < rv.thi && Math.abs(st.riverAlong(rv, x, z)) < rv.w / 2) return { y: st.riverY(rv, t) }; }
  return null;
}
// a fall that ends in water sinks with a splash when it reaches the surface (worksCheck does a drawn map's own water)
function fallInto(c, Wt) { if (c.y > Wt.y + 0.3) return; c.lastHit = null; crash(Math.max(14, c.speed() + 8), { sink: Wt.y }); showMsg('Into the water', 2.5); }

/* ---------- cliffs: going over the edge is a crash ---------- */
function cliffCheck() {
  const c = G.car, st = G.st; if (!st.P || !st.P.cliff || !c.prog || c.onRoad) return;
  { const Wt = wetUnder(c.x, c.z); if (Wt) { if (Wt !== (st.sea || st.water)) fallInto(c, Wt); return; } } // over the sea: in when it gets there
  if (c.y < c.prog.y - 3.2 && Math.abs(c.prog.lat) > st.half + 1) crash(Math.max(16, c.speed() + 10), { kind: 'ground' });
}

/* ---------- canyon gaps ---------- */
// short of the far side: the car drops into the canyon, crashes, and the marshals put it back on the landing side
const inGap = (st, i) => st.gaps && st.gaps.find(g => i >= g.a && i < g.b);
const gapSafeIdx = (st, idx) => { for (const g of st.gaps || []) if (idx > g.a - 22 && idx < g.b + 6) return (g.fly || g.back) && idx <= g.a ? g.a - 25 : g.b + 10; return idx; }; // never across a flight; a gap marked back (Meltdown's) is tried again from its run-up
function canyonCheck() {
  const c = G.car, st = G.st; if (!st.gaps || !st.gaps.length || !c.prog || G.state !== 'run') return;
  if (!inGap(st, c.prog.i)) return;
  const Wt = wetUnder(c.x, c.z); if (Wt) { if (Wt !== (st.sea || st.water)) fallInto(c, Wt); return; } // a river or the sea below: down into it, not a crash halfway
  if (c.y < c.prog.y - 3.5) crash(Math.max(16, c.speed() + 10), { kind: 'ground' });
}

/* ---------- medals ---------- */
function medalTimes() { const d = shownSt() && shownSt().def; return d && MEDALS[d.id] ? MEDALS[d.id] : null; }
/* Times count only on the default settings of everything that could be an advantage (TUNE_STRICT: game, controls, camera, car,
   physics) and in the stage's own weather; the hour, graphics, sound and keys are free. A run that doesn't count sets no best
   time, ghost, medal, campaign progress, traffic distance or leaderboard time. medalWhy: what is off ('' when a run counts),
   medalWatch: kept through the run or lap (G.medalOff), so putting it back before the finish doesn't help. Before this, the
   plain best time counted every run: where one of those beat the best run that counted, medalBest is the latter (key + ':medal', 0 = none).
   Every time is kept; the menus and results show only medalBest, never a plain best from a run that didn't count. */
function medalWhy(wx = G.opts.weather) {
  const def = stageDef(), out = tuneOff(TUNE.v);
  if (def && wx !== weatherOf('sig', def)) out.unshift('Weather');
  if (out.length > 4) out.splice(3, out.length, `${out.length - 3} more`);
  return out.length > 1 ? out.slice(0, -1).join(', ') + ' and ' + out[out.length - 1] : out[0] || '';
}
function weatherOf(w, def) { const x = w === 'sig' ? (def ? def.weather : 'clear') : w; return x === 'clear' ? 'clear' : BIOMES[def ? def.biome : G.opts.biome].precip; }
function medalWatch() { const w = G.inputOff ? INPUT_OFF : medalWhy(); if (w) G.medalOff = w; return G.medalOff; }
const INPUT_OFF = 'input'; // the driving input came from somewhere else than your keyboard, pad or screen (REAL in g_game)
const LAP_OFF = 'lap'; // a circuit's lap with a corner cut in it (the campaign's one lap, campLap in g_game)
const SPOT_OFF = 'spot'; // a run started part of the way along (the lab's Ctrl+1, startAt in g_game)
const medalMsg = (w) => w === SPOT_OFF ? 'Time not counted: the run started part of the way along' : w === INPUT_OFF ? 'Time not counted: the car was driven by something other than your keyboard, pad or screen' : w === LAP_OFF ? 'Time not counted: the lap was invalid (a corner cut)' : `Time not counted: ${w} changed`;
function medalBest(key) { const v = store.get(key + ':medal', null); return v == null ? store.get(key, null) : v || null; }
// your last run: kept whatever it was, shown in the menu only if it counted (key + ':off' marks one that didn't)
function lastSet(key, t, off) { store.set(key, t); try { if (off) store.set(key + ':off', 1); else localStorage.removeItem(key + ':off'); } catch (e) { } }
function lastShown(key) { return store.get(key + ':off', null) ? null : store.get(key, null); }
// a run that counted, where the plain best is from one that didn't
function medalNote(key, t) { const own = store.get(key + ':medal', null); if (own != null && (!own || t < own)) store.set(key + ':medal', t); }
// what is off now, stated in the settings and under the title's medals (the weather as set, not yet driven)
function medalBanner() {
  const def = stageDef(), host = typeof MP !== 'undefined' ? MP.hostEnv() : null, w = medalWhy(weatherOf((host || G.sel.set).weather, def));
  const say = w ? `Your times don’t count: ${w} changed from the default.` : '', e = $('sdNoMedal'), s = $('setMedal');
  if (e) { e.hidden = !say || !!(def && def.tutorial); e.textContent = say; }
  // in the settings always stated: what is off, or the rule
  if (s) { s.hidden = !say && ['account', 'audio', 'graphics', 'lab'].includes(SET.tab); s.classList.toggle('rule', !say); s.textContent = say || 'Times count only on the default game, controls, camera, car and physics settings. Graphics, sound and keys are free to change.'; }
}
function medalFor(t, m) { if (!m || t == null) return null; return t <= m[0] ? 'gold' : t <= m[1] ? 'silver' : t <= m[2] ? 'bronze' : null; }

/* ---------- set pieces at run time: the gallery's gloom and echo, the train's timetable ---------- */
const TRAIN_V = 24; // m/s along the line
// when a train's nose reaches its crossing (road sample i): TUNE.v.trainLead seconds after an even gold-medal pace would
// get there. At the default (0) a driver on gold pace is through by a fraction of a second; at silver pace you wait for it
function trainDue(i) {
  const st = G.st, m = MEDALS[st.def && st.def.id], vAvg = m ? (st.finishIdx - st.startIdx) * DS / m[0] : 33;
  return (i - st.startIdx) * DS / vAvg + TUNE.v.trainLead;
}
// a train's nose and tail, metres along the line, at run time t (each train runs towards +s and meets its crossing, tr.at,
// when it is due)
function trainSpan(T, tr, t) {
  if (tr.due == null) tr.due = trainDue(tr.i);
  const front = tr.at + TRAIN_V * (t - tr.due); return { front, back: front - T.n * (T.CL + 1) };
}
function trainPose(t) {
  const T = G.W.train; if (!T) return null;
  const out = [];
  for (const tr of T.trains) {
    const p = trainSpan(T, tr, t), show = p.front > -T.RL - 60 && p.back < T.RL + 60;
    tr.group.visible = show;
    if (show) for (let k = 0; k < T.n; k++) {
      const s = p.front - T.CL / 2 - k * (T.CL + 1), cg = tr.cars[k], sc = clamp(s, -T.RL, T.RL), h = T.CL * 0.4;
      // each coach on the rails under it, tilted with them, so they stay coupled over a rise or a dip
      const yF = T.railY(clamp(s + h, -T.RL, T.RL)), yB = T.railY(clamp(s - h, -T.RL, T.RL));
      cg.position.set(T.ox + T.Dx * s, (yF + yB) / 2 + 0.2, T.oz + T.Dz * s); cg.rotation.set(-Math.atan2(yF - yB, 2 * h), T.ang, 0);
    }
    out.push(p);
  }
  return out;
}
function setpieceStep(dt) {
  const W = G.W, c = G.car, st = G.st; if (!W || !st) return;
  const live = ['run', 'countdown', 'finish', 'crash'].includes(G.state);
  // the gallery: darker and echoing inside; the roof fades so the camera above can still see the car
  if (W.tunnel) {
    const T = W.tunnel, fp = RV.on ? RV.fpos : G.carMesh && G.carMesh.root.position, i = G.state === 'replay' && G.rp ? (st.project(fp.x, fp.z, RV.on ? RV.fhint : undefined) || { i: -1 }).i : c.hint;
    const inside = i > T.a && i < T.b && (G.state === 'replay' || Math.abs(c.lat) < st.half + 3) ? 1 : 0;
    const near = i > T.a - 18 && i < T.b + 6 ? 1 : 0;
    G.tunK = damp(G.tunK || 0, inside, inside ? 5 : 3, dt);
    G.roofK = damp(G.roofK || 0, near, 4, dt); W.tunnelRoof.material.opacity = 1 - 0.82 * G.roofK;
    W.tunnelRoof.material.depthWrite = G.roofK < 0.05;
    GFX.dark = 1 - 0.32 * G.tunK;
    AU.setEcho && AU.setEcho(G.tunK);
  } else {
    GFX.dark = 1;
    // a hangar the road runs through (Carrier Run's, W.hall): the gallery's echo and gloom (its roof fades as a deck's)
    const Hl = W.hall, fp = RV.on ? RV.fpos : G.carMesh && G.carMesh.root.position;
    const i = !Hl ? -1 : G.state === 'replay' && G.rp ? (st.project(fp.x, fp.z, RV.on ? RV.fhint : undefined) || { i: -1 }).i : c.hint;
    const onRd = Hl && (G.state === 'replay' || Math.abs(c.lat) < (st.edge ? st.edge(i) : st.half) + 3);
    const Hs = Hl ? [].concat(Hl) : []; // one hall, or a list of them (the Zürich map: the ETH Link's and the Bahnhofquai underpass)
    const inside = (onRd && Hs.some(h => i > h.a && i < h.b)) || (RV.on && RV.under) ? 1 : 0, ear = onRd && Hs.some(h => i > h.a - (h.ear || 0) && i < h.b) ? 1 : 0; // ear: the echo starts that many samples before the hall (the ETH Link's)
    if (inside || ear || G.tunK > 0.001 || G.earK > 0.001) { G.tunK = damp(G.tunK || 0, inside, inside ? 5 : 3, dt); G.earK = damp(G.earK || 0, ear, ear ? 5 : 3, dt); AU.setEcho && AU.setEcho(G.earK); GFX.dark = 1 - 0.32 * G.tunK; }
  }
  worksStep(); // Iron Works: the yard's freight trains
  if (W.steps) for (const f of W.steps) f(dt); // a set piece's own state, before its movers are posed (the Zürich map's tram at the UZH)
  moversStep(); layersStep(dt); // drawn maps: timed movers, and decks that fade over the car
  airStep(); // Carrier Run: the jets over the grid and over the car near the carrier
  floridaStep(dt); // Everglades and Florida Keys: gators, airboats, the sea battle (c3_florida)
  zhStep(); // Rämistrasse: tram bells (c8_zurich)
  mdStep(dt); // Meltdown: the obstacles, the doors, the lava (c9_meltdown)
  duneStep(dt); // Dakar Dunes: the sandstorm (c7_desert)
  iceStep(dt); // frozen lakes: cracks spreading as the car comes near, the thin ice breaking up behind it (c1_ice)
  sakuraStep(dt); // cherry petals drifting round the car on Sakura Pass (c5_japan)
  alpineStep(dt); // a helicopter drop start, the helicopter transport, music near a spot, a ski jump's distance (c4_alpine)
  // the trains, one due at each crossing (its barriers, lamps and bell; the horn as its own train nears it)
  if (W.train) {
    const t = (G.state === 'replay' && G.rp) || live ? worksTime() : -999;
    const ps = trainPose(t); if (!ps) return;
    // each crossing's barriers come down for any train near it (a slow driver can meet the second train at the first)
    W.train.trains.forEach((tr, n) => {
      const near = (q) => q.front - tr.at > -TRAIN_V * 8 && q.back - tr.at < 18, down = ps.some(near), blink = down && Math.floor(G.time * 2.4) % 2, f = ps[n].front - tr.at;
      for (const bm of tr.booms) bm.rotation.z = damp(bm.rotation.z, down ? 0 : -1.35, 2.2, dt);
      tr.lamps.forEach((m, k) => m.color.set(down && (k % 2 === (blink ? 0 : 1)) ? '#ff4a30' : '#3a1410'));
      const cx = W.train.ox + W.train.Dx * tr.at, cz = W.train.oz + W.train.Dz * tr.at, dCar = Math.hypot(c.x - cx, c.z - cz);
      if (G.state === 'run') {
        if (down && dCar < 180 && G.time - (tr.bellT || -9) > 0.55) { tr.bellT = G.time; AU.bell && AU.bell(clamp(1 - dCar / 180, 0.1, 1)); }
        const horns = G.trainHorns || (G.trainHorns = new Set());
        if (!horns.has(n) && f > -TRAIN_V * 6) { horns.add(n); AU.horn && AU.horn(clamp(1 - dCar / 400, 0.25, 1)); }
      }
    });
  }
}
// in the physics step: touching a train is a crash
function trainCheck() {
  const T = G.W && G.W.train; if (!T || G.state !== 'run') return;
  const c = G.car, dx = c.x - T.ox, dz = c.z - T.oz, along = dx * T.Dx + dz * T.Dz, perp = dx * Math.cos(T.ang) - dz * Math.sin(T.ang);
  if (Math.abs(perp) >= 2.7) return;
  const t = worldNow(); for (const tr of T.trains) { const p = trainSpan(T, tr, t); if (along < p.front + 1.2 && along > p.back - 1.2) { c.lastHit = null; crash(Math.max(18, c.speed() + TRAIN_V * 0.5), { kind: 'train' }); showMsg('Hit by the train', 2.5); return; } }
}

/* ---------- Iron Works: the yard's freight trains, the pipeline, the harbour ---------- */
// a train's front, metres along its east-west line, at run time t. A through train keeps a timetable that repeats every
// period seconds and is level with a silver-pace driver at meetS (its front lead metres ahead); a shunter rocks to and fro
function yardFront(tr, t) {
  if (tr.shunt) return tr.shunt.x + tr.shunt.amp * Math.sin(tr.shunt.w * t);
  const Yd = G.W.yard, entry = tr.dir > 0 ? Yd.x0 - 30 : Yd.x1 + 30;
  if (tr.t0 == null) {
    const st = G.st, m = MEDALS[st.def && st.def.id], vAvg = m ? (st.finishIdx - st.startIdx) * DS / m[1] : 25, i = sIdx(st, tr.meetS);
    tr.t0 = (i - st.startIdx) * DS / vAvg - ((st.X[i] + tr.dir * tr.lead) - entry) * tr.dir / tr.v;
  }
  const ph = (((t - tr.t0) % tr.period) + tr.period) % tr.period;
  return ph * tr.v < (Yd.x1 - Yd.x0) + 60 + tr.len ? entry + tr.dir * tr.v * ph : null;
}
/* The clocks. worksTime(): the one the set pieces run on (trains, trams, jets, the crossing gator, every mover). Alone it
   is your run's own time, which stands still through a crash and its replay: the world waits for you. In an online race
   it is the race's clock, seconds since the shared GO (raceTime), the same moment on every screen: nobody's crash holds
   anybody's trains, so everyone meets the same train at the same moment. (Before, each screen's world stood still
   through its own crashes, and after one the trains, trams and jets ran seconds apart from everyone else's.)
   ownTime(): your run's own time, for what follows only your own car: the helicopter carrying you, the thin ice breaking
   behind you and its cracks. Alone the two are one. A replay poses each as it was (G.rpEndTime and G.rpOwnEnd: their
   values at the replay's last frame). */
function raceTime() { return typeof MP !== 'undefined' && MP.race && MP.goLocal != null && G.st && G.st.def && G.st.def.id === MP.race.stage ? Math.max(0, (MP.clk() - MP.goLocal) / 1000) : null; }
// the set pieces' clock now, live (out of any replay): where a car is put back, the crane, the checks in the physics step
function worldNow() { const r = raceTime(); return r != null ? r : G.runTime + (G.state === 'crash' && G.car.tumble ? G.car.tumble.t : 0); }
const clockLive = () => ['run', 'countdown', 'finish', 'crash'].includes(G.state);
function worksTime() { return G.state === 'replay' && G.rp ? G.rpEndTime - (G.rp.n - 1 - G.rp.f) / 60 : clockLive() ? worldNow() : 0; }
function ownTime() { const c = G.car; return G.state === 'replay' && G.rp ? G.rpOwnEnd - (G.rp.n - 1 - G.rp.f) / 60 : clockLive() ? G.runTime + (G.state === 'crash' && c.tumble ? c.tumble.t : 0) : 0; }
function worksStep() {
  const W = G.W, Yd = W && W.yard; if (!Yd) return;
  const t = worksTime(), c = G.car;
  for (const tr of Yd.trains) {
    const f = yardFront(tr, t), m = tr.mesh;
    if (f == null) { m.visible = false; continue; }
    const b = f - tr.dir * tr.len; m.visible = Math.max(f, b) > Yd.x0 - 5 && Math.min(f, b) < Yd.x1 + 5;
    m.position.set(f, Yd.y, tr.tz); m.rotation.y = tr.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    // a through train sounds its horn once a run as it draws near
    if (G.state === 'run' && !tr.shunt && m.visible && !G.yardHorns.has(tr)) { const d = Math.hypot(c.x - f, c.z - tr.tz); if (d < 140) { G.yardHorns.add(tr); AU.horn && AU.horn(clamp(1 - d / 300, 0.3, 1)); } }
  }
}
// in the physics step: touching a train or the pipeline, or going into the harbour, is a crash
function worksCheck() {
  const W = G.W, c = G.car, st = G.st; if (!W || G.state !== 'run') return;
  const t = worldNow();
  if (W.yard) for (const tr of W.yard.trains) {
    const f = yardFront(tr, t); if (f == null) continue;
    const b = f - tr.dir * tr.len;
    if (c.x > Math.min(f, b) - 1.2 && c.x < Math.max(f, b) + 1.2 && Math.abs(c.z - tr.tz) < 2.6 && c.y < W.yard.y + 4.3) { c.lastHit = null; crash(Math.max(18, c.speed() + tr.v * 0.5), { kind: 'train' }); showMsg('Hit by a train', 2.5); return; }
  }
  if (W.pipes) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    for (const p of W.pipes) for (const o of [1.6, 0, -1.6]) {
      const dx = c.x + fx * o - p.x, dz = c.z + fz * o - p.z, s = dx * p.dx + dz * p.dz; if (Math.abs(s) > p.L) continue;
      const ex = dx - p.dx * s, ez = dz - p.dz * s, ey = c.y + 0.45 - p.y;
      if (ex * ex + ez * ez + ey * ey < (p.r + 0.5) ** 2) { c.lastHit = null; crash(Math.max(16, c.speed() + 8), { kind: 'pipeline' }); showMsg('Hit the pipeline', 2.5); return; }
    }
  }
  // short of a drawn gap's far side (below its edge as you reach it): you hit the face of the landing, not ride up it
  const p = c.prog;
  if (p && st.P && st.P.at) for (const g of st.gaps) if (!g.hatch && p.i >= g.a && p.i < g.b && g.b * DS - p.s < 3 && c.y < st.Y[g.b] - 1) { const Sw = wetUnder(c.x, c.z); c.lastHit = null; crash(Math.max(16, c.speed() + 10), Sw ? { sink: Sw.y } : { kind: 'ground' }); showMsg('Short of the landing', 2.5); return; } // over water it goes in
  mdCheck(); if (G.state !== 'run') return; // Meltdown: the knocks, the turntables, the doors (c9_meltdown)
  if (W.movers && !(G.safeT > 0)) { const m = moverAt(c.x, c.y, c.z, c.yaw, t); if (m) { c.lastHit = null; crash(Math.max(16, c.speed() + 8), { kind: m.mat || 'metal' }); showMsg(m.msg || 'Crashed', 2.5); return; } }
  // in the water: below its surface over ground that was cut for it (underWater: a lake in polygons only counts inside them)
  const S = st.sea || st.water;
  // (not a car landing over a road gap: its wheels are on the far side while its middle is still over the cut, and the
  // landing dips it below 0.5 m over the water; before, a clean landing over the Everglades cut counted as a fall in)
  const g0 = p && inGap(st, p.i), landing = S && g0 && c.grounded && c.y > S.y - 0.3;
  if (S && !landing && c.y < S.y + 0.5 && underWater(S, st.terrainAt(c.x, c.z), 0.3, c.x, c.z)) {
    c.lastHit = null; crash(Math.max(14, c.speed() + 8), { sink: S.y }); showMsg(S.msg || 'Into the harbour', 2.5); // the car goes down, it doesn't bounce
  }
}

/* ---------- back on the road by crane (T) ----------
   A recovery truck beside the road (a rally service truck with a crane on its back: outriggers down, a turret with
   its counterweight and the operator's cab, a telescopic boom on a ram) hooks the car, lifts it, swings it back over the
   road and sets it down. The clock runs on while it works, so a reset costs CRANE_T seconds. A fixed number, not a
   setting: it is part of the time. The truck uses the land's own vertex-colour material, so its first appearance
   compiles no new shader (no stutter), and each part that moves is one merged mesh (8 draw calls in all). */
const CRANE_T = 5;
// the truck's spot (CRANE.spot): its footprint's points ([x, z], truck-local m; the four feet first), the steepest ground it
// stands on (rise over run), the most it stands below or above the road (m), how far it keeps from the lift's path (m), and
// what each choice costs: per m the ground strays from its plane, per unit of slope, the other side, per m further out,
// per m along, the road
const CRANE_SPOT = { pts: [[2.8, 3.2], [-2.8, 3.2], [2.8, -3.2], [-2.8, -3.2], [1.3, 3.8], [-1.3, 3.8], [1.3, -3.8], [-1.3, -3.8], [1.27, 0], [-1.27, 0], [0, 0]],
  slope: 0.25, drop: 4, clear: 4.5, level: 4, tilt: 1.5, side: 0.3, out: 0.06, along: 0.04, onRoad: 1.2, road: [12, 20] };
const CRANE = {
  mine: null, // my truck; other players' trucks hang off their remote cars (g7_multi)
  // pieces ([geometry, colour]) merged into one mesh of MAT.vc in parent, at (x, y, z)
  part(pieces, parent, x = 0, y = 0, z = 0) {
    const geos = pieces.map(([q, hex]) => { const n = q.index ? q.toNonIndexed() : q; if (n !== q) q.dispose(); return [n, new THREE.Color(hex)]; });
    let n = 0; for (const [q] of geos) n += q.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
    for (const [q, c] of geos) {
      const k = q.attributes.position.count; P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3);
      for (let i = o; i < o + k; i++) { C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; }
      o += k; q.dispose();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, MAT.vc); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  },
  // a new truck, hidden, not yet in the scene
  build() {
    const g = new THREE.Group(), O = '#e07a2e', O2 = '#e99a54', W = '#efe6d2', D = '#33322f', G = '#5b7e9c', T = '#1f1f1f', S = '#8b8a84', R = '#c8382c';
    const B = (w, h, l, hex, x, y, z) => [new THREE.BoxGeometry(w, h, l).translate(x, y, z), hex];
    const wheel = (x, y, z) => [new THREE.CylinderGeometry(0.56, 0.56, 0.48, 12).rotateZ(Math.PI / 2).translate(x, y, z), T];
    // the truck: chassis, white stripe, sills, six wheels, the cab (windscreen, side windows) and its beacon, four outriggers with feet
    const chassis = [B(2.5, 0.9, 7.6, O, 0, 1.15, 0), B(2.56, 0.18, 7.0, W, 0, 1.3, 0), B(2.6, 0.3, 7.2, D, 0, 0.62, 0),
      B(2.5, 1.55, 1.9, O, 0, 2.3, 2.95), B(2.3, 0.7, 0.06, G, 0, 2.55, 3.91), B(2.52, 0.55, 1.2, G, 0, 2.6, 3.05), B(2.5, 0.12, 1.9, W, 0, 1.62, 2.95),
      B(0.5, 0.18, 0.25, '#7a4a10', 0, 3.16, 2.95)];
    for (const z of [-2.5, -1.1, 2.4]) for (const sx of [-1, 1]) chassis.push(wheel(sx * 1.27, 0.56, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) chassis.push(B(1.7, 0.3, 0.36, O, sx * 2.1, 1.0, sz * 3.2), B(0.36, 1.0, 0.36, D, sx * 2.8, 0.5, sz * 3.2), B(0.9, 0.12, 0.9, S, sx * 2.8, 0.06, sz * 3.2));
    this.part(chassis, g);
    const beacon = this.part([B(0.54, 0.2, 0.29, '#ffb020', 0, 0, 0)], g, 0, 3.16, 2.95); // lit, flashing over the dark one
    // the turret: slewing ring, body, the operator's cab, the counterweight striped red and white
    const turret = new THREE.Group(); turret.position.set(0, 1.6, -1.6); g.add(turret);
    const tur = [B(2.3, 0.5, 2.3, D, 0, 0.25, 0), B(2.0, 1.1, 2.8, O, 0, 1.05, -0.2), B(0.8, 1.0, 1.4, O, -1.35, 1.0, 0.7), B(0.82, 0.5, 1.0, G, -1.35, 1.2, 0.85), B(2.2, 1.0, 1.0, D, 0, 1.0, -1.95)];
    for (let i = 0; i < 5; i++) tur.push(B(0.44, 0.9, 0.04, i % 2 ? W : R, -0.88 + i * 0.44, 1.0, -2.46));
    this.part(tur, turret);
    // the boom: four telescopic sections along +z, unit length in all, scaled per frame; its head stays a cube at the end
    const boom = new THREE.Group(); boom.position.set(0, 1.55, 0.7); turret.add(boom);
    this.part([0, 1, 2, 3].map(i => B(0.78 - 0.13 * i, 0.78 - 0.13 * i, 0.27, i % 2 ? O2 : O, 0, 0, 0.135 + i / 4)), boom);
    const head = this.part([B(0.6, 0.6, 0.6, D, 0, 0, 0)], boom, 0, 0, 1);
    const ram = this.part([B(0.32, 0.32, 1, '#5d5c58', 0, 0, 0)], g); // the boom's hydraulic ram, placed per frame
    const cable = new THREE.Group(); g.add(cable); this.part([B(0.06, 1, 0.06, '#222', 0, -0.5, 0)], cable);
    const hook = this.part([B(0.55, 0.6, 0.4, O, 0, 0, 0), B(0.6, 0.12, 0.45, D, 0, -0.36, 0)], g);
    g.visible = false; return { g, turret, boom, head, ram, cable, hook, beacon };
  },
  start(at) {
    const st = G.st, c = G.car;
    let idx;
    if (at != null) { idx = clamp(Math.round(at), st.loop ? 3 : st.startIdx - 3, st.N - 5); if (!st.loop) G.progIdx = Math.min(G.progIdx, idx); } // off course: back where the car left the road (offCourse in g_game); progress crept on beside it
    else if (st.loop) idx = clamp(c.hint >= 0 ? c.hint : st.startIdx, 3, st.N - 4);
    else { idx = clamp(c.hint >= 0 ? c.hint : G.progIdx, Math.max(st.startIdx - 3, G.progIdx - 10), st.N - 5); idx = Math.min(idx, G.progIdx + 2); }
    const sp = safeSpot(idx, worldNow() + CRANE_T), to = roadSpot(sp.i, sp.lat), from = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, roll: c.tumble ? c.roll : c.gRoll + c.visRoll, pitch: c.tumble ? c.pitch : c.gPitch + c.visPitch };
    const base = this.spot(from, to);
    if (!this.mine) this.mine = this.build();
    this.place(this.mine, base);
    G.lift = { t: 0, idx: to.i, lat: sp.lat, prot: sp.prot, from, to, top: Math.max(from.y, to.y) + 5.5, down: false, base };
    G.stuckT = 0; G.offT = 0; showMsg('');
    if (AU.beep) AU.beep(520, 0.12, 0.06);
  },
  /* Where the truck stands: on solid ground beside the lift's path, tilted to it like a real one on its outriggers
     (CRANE.fit). Tried first where the old crane stood (8 m to the side ahead of the path's middle, or beside the road
     for a car stuck on it), then further out, along the path, the other side, and last on the road itself CRANE_SPOT.road m
     either way from where the car is set down. Each spot is scored by how far the ground under its feet, wheels and
     middle strays from the plane its feet stand on (st.heightAt: ground, road, pads) and how steep that plane is, and
     refused if any of those points is in water or a collider (a wall, a house, a tree), if it is under the hanging car,
     steeper than CRANE_SPOT.slope, or more than CRANE_SPOT.drop below or above the road. */
  spot(from, to) {
    const st = G.st, K = CRANE_SPOT, Fx = Math.sin(to.yaw), Fz = Math.cos(to.yaw), dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
    let px = Math.cos(to.yaw), pz = -Math.sin(to.yaw), ax = Fx, az = Fz, reach = st.half + 6;
    if (d > 3) { px = -dz / d; pz = dx / d; ax = dx / d; az = dz / d; reach = 8; if (px * Fx + pz * Fz < 0) { px = -px; pz = -pz; } }
    const mx = (from.x + to.x) / 2, mz = (from.z + to.z) / 2, cands = [];
    for (const sd of [1, -1]) for (const r of [0, 3, -2, 6, 10]) for (const a of [0, 4, -4, 8, -8]) {
      if (reach + r < 5) continue;
      cands.push({ x: mx + sd * px * (reach + r) + ax * a, z: mz + sd * pz * (reach + r) + az * a, ry: Math.atan2(sd * px, sd * pz), pen: (sd < 0 ? K.side : 0) + K.out * Math.abs(r) + K.along * Math.abs(a) });
    }
    for (const m of K.road) for (const k of [1, -1]) { const i = clamp(gapSafeIdx(st, to.i + k * Math.round(m / DS)), 2, st.N - 3), [x, z] = st.posAt(i, 1, 0); cands.push({ x, z, ry: st.H[i], pen: K.onRoad + K.along * m, road: true }); }
    const seg = (x, z) => { const L = Math.max(1e-6, d * d), u = clamp(((x - from.x) * dx + (z - from.z) * dz) / L, 0, 1); return Math.hypot(x - from.x - dx * u, z - from.z - dz * u); };
    let best = null, road = null;
    for (const c of cands) {
      if (seg(c.x, c.z) < K.clear) continue;
      const f = this.fit(c.x, c.z, c.ry, true), cost = f && f.res * K.level + f.slope * K.tilt + c.pen;
      if (f && f.slope <= K.slope && Math.abs(f.y - to.y) <= K.drop && (!best || cost < best.cost)) best = { cost, x: c.x, y: f.y, z: c.z, ry: c.ry };
      if (c.road) { const g = this.fit(c.x, c.z, c.ry), rc = g.res * K.level + g.slope * K.tilt + c.pen; if (!road || rc < road.cost) road = { cost: rc, x: c.x, y: g.y, z: c.z, ry: c.ry }; }
    }
    // nowhere passed (a frozen lake, which is water under its ice; a city street; a bridge; a ski slope): the road,
    // which is always solid
    const b = best || road; return { x: b.x, y: b.y, z: b.z, ry: b.ry };
  },
  /* The plane the truck's four feet stand on at (x, z) facing ry: its height at the middle (y), its tilts (rx, rz, for
     the group's rotation), how steep it is (slope, rise over run) and the most the ground under any point of the
     footprint strays from it (res, m). check: null if a point is in water or a collider */
  fit(x, z, ry, check) {
    const st = G.st, cs = Math.cos(ry), sn = Math.sin(ry), pts = CRANE_SPOT.pts, h = [];
    for (const [lx, lz] of pts) {
      const wx = x + lx * cs + lz * sn, wz = z - lx * sn + lz * cs, y = st.heightAt(wx, wz);
      if (check && (!(y === y) || wetUnder(wx, wz) || (G.W && spectSolid(G.W, wx, wz, y + 1, 0.6)))) return null;
      h.push(y);
    }
    // the feet are the first four points (front right, front left, back right, back left)
    const y = (h[0] + h[1] + h[2] + h[3]) / 4, gz = (h[0] + h[1] - h[2] - h[3]) / (4 * pts[0][1]), gx = (h[0] - h[1] + h[2] - h[3]) / (4 * pts[0][0]);
    let res = 0; for (let k = 0; k < pts.length; k++) res = Math.max(res, Math.abs(h[k] - (y + gx * pts[k][0] + gz * pts[k][1])));
    return { y, rx: -Math.atan(gz), rz: Math.atan(gx), slope: Math.hypot(gx, gz), res };
  },
  // one physics step while the crane works: the car follows the hook, the clock runs on
  step() {
    const L = G.lift, c = G.car, f = L.from, o = L.to; L.t += DT;
    const t = L.t, ez = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
    let x = f.x, z = f.z, y = f.y, yaw = f.yaw, lev = 0;
    if (t < 0.9) { /* the hook comes down */ }
    else if (t < 1.7) { const u = ez((t - 0.9) / 0.8); y = lerp(f.y, L.top, u); lev = u; }
    else if (t < 3.7) { const u = ez((t - 1.7) / 2.0); x = lerp(f.x, o.x, u); z = lerp(f.z, o.z, u); y = L.top + Math.sin(u * Math.PI) * 1.2; yaw = f.yaw + wrapA(o.yaw - f.yaw) * u; lev = 1; }
    else { const u = ez((t - 3.7) / 0.7); x = o.x; z = o.z; y = lerp(L.top, o.y, u); yaw = o.yaw; lev = 1; if (u >= 1 && !L.down) { L.down = true; if (AU.thump) AU.thump(2.5); } }
    const sway = t > 1.7 && t < 4.4 ? Math.sin(t * 3.1) * 0.06 * Math.sin(clamp((t - 1.7) / 2.7, 0, 1) * Math.PI) : 0;
    Object.assign(c, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, w: 0, throttle: 0, brake: 0, tumble: null, visRoll: 0, visPitch: 0, gRoll: lerp(f.roll, 0, lev) + sway, gPitch: lerp(f.pitch, 0, lev) });
    c.rpm = Math.max(CARP.idle, c.rpm - 4000 * DT);
    G.runTime += DT; ghostRecStep(); rivalsStep(); // the ghost record and the rivals keep time with the clock
    if (t >= CRANE_T) {
      this.clear(); placeCarAt(L.idx, L.lat); G.safeT = L.prot; TRAFFIC.respawn(); G.rec = newRec();
      G.camYaw = G.car.yaw; showMsg('Back on the road', 1.2);
    }
  },
  // per frame: the truck slews its boom over the car and lowers the hook onto it
  // the truck at base b, tilted to the ground under its feet (worked out again only when b moves: every screen and the
  // replay get the same tilt from the same stage, so it needs no place in the replay's record or in presence)
  place(C, b) {
    if (C.g.parent !== GFX.scene) GFX.scene.add(C.g);
    const key = b.x + ',' + b.z + ',' + b.ry; if (C.at !== key) { C.at = key; const f = this.fit(b.x, b.z, b.ry); C.rx = clamp(f.rx, -0.8, 0.8); C.rz = clamp(f.rz, -0.8, 0.8); }
    C.g.position.set(b.x, b.y, b.z); C.g.rotation.set(C.rx, b.ry, C.rz, 'YXZ'); C.g.visible = true;
  },
  pose() { if (G.lift && this.mine) this.draw(this.mine, G.lift.t, G.lift.top, G.carMesh.root); },
  /* Where the hook takes the car (into a, world): the middle of its roof, wherever the car is turned. The roof's height
     over the car's origin is found once per car model, by a ray down through its middle (a tall Mesa, a low Piuma) */
  anchor(car, a) {
    car.updateMatrixWorld(true);
    let h = car.userData.roof;
    if (h == null) {
      const meshes = []; car.traverse(o => { if (o.isMesh && o.visible && !(o.material && o.material.transparent)) meshes.push(o); });
      const from = car.localToWorld(_ca.set(0, 10, 0)), dir = car.localToWorld(_cb.set(0, 0, 0)).sub(from).normalize();
      const hit = new THREE.Raycaster(from, dir, 0, 10).intersectObjects(meshes, false)[0];
      h = car.userData.roof = hit ? 10 - hit.distance : 1.5;
    }
    return car.localToWorld(a.set(0, h, 0));
  },
  // truck C, t seconds into its lift (top: the lift height), the car's mesh (its root, posed for this frame)
  draw(C, t, top0, car) {
    const g = C.g, top = top0 + 8, an = this.anchor(car, _cn), roofY = an.y + CRANE_HOOK;
    const hookY = t < 0.9 ? lerp(top - 1, roofY, clamp(t / 0.9, 0, 1)) : t > 4.4 ? lerp(roofY, top - 1, clamp((t - 4.4) / 0.6, 0, 1)) : roofY;
    const pose = an;
    const pop = t < 0.35 ? t / 0.35 : t > CRANE_T - 0.3 ? (CRANE_T - t) / 0.3 : 1; g.scale.setScalar(Math.max(0.01, 1 - (1 - pop) ** 2 * 0.9));
    g.updateMatrixWorld(true);
    // turret faces the point above the car; the boom reaches up to it
    _cr.set(pose.x, top, pose.z); const local = g.worldToLocal(_cr.clone());
    C.turret.rotation.y = Math.atan2(local.x - C.turret.position.x, local.z - C.turret.position.z);
    C.turret.updateMatrixWorld(true);
    const bp = C.boom.getWorldPosition(_cb); const len = bp.distanceTo(_cr);
    C.boom.lookAt(_cr); C.boom.scale.set(1, 1, len / g.scale.x);
    C.head.scale.set(1, 1, 1 / C.boom.scale.z);
    // the ram: from low on the turret's front to a third of the way up the boom
    C.turret.localToWorld(_ca.set(0, 1.0, 1.2)); _cb.lerp(_cr, 0.32);
    C.ram.position.copy(g.worldToLocal(_cm.copy(_ca).lerp(_cb, 0.5))); C.ram.scale.z = _ca.distanceTo(_cb) / g.scale.x; C.ram.lookAt(_cb);
    C.beacon.visible = Math.floor(t * 6) % 2 === 1;
    // the cable hangs plumb from the boom's head into the hook's eye, in the world's frame: the truck tilts to the ground
    // under it, and a cable hung along its own axis missed the hook by up to 2 m on a slope
    const tip = g.worldToLocal(_cr.clone()), eye = g.worldToLocal(_ca.set(pose.x, hookY + CRANE_EYE, pose.z)).sub(tip), cl = Math.max(0.1, eye.length());
    C.cable.position.copy(tip); C.cable.quaternion.setFromUnitVectors(_cd.set(0, -1, 0), eye.divideScalar(cl)); C.cable.scale.y = cl;
    C.hook.position.copy(g.worldToLocal(_cr.set(pose.x, hookY, pose.z))); C.hook.quaternion.copy(g.quaternion).invert().multiply(_cq.setFromAxisAngle(_cd.set(0, 1, 0), g.rotation.y)); // the hook hangs level too, turned as the truck
  },
  clear() { G.lift = null; if (this.mine) this.mine.g.visible = false; },
  drop(C) { GFX.scene.remove(C.g); C.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
};
const _cr = new THREE.Vector3(), _cb = new THREE.Vector3(), _ca = new THREE.Vector3(), _cm = new THREE.Vector3(), _cn = new THREE.Vector3(), _cd = new THREE.Vector3(), _cq = new THREE.Quaternion();
// the hook's middle over the point it takes the car by (its lower bar's underside on the roof), and its eye over its middle
const CRANE_HOOK = 0.42, CRANE_EYE = 0.2;

/* ---------- drawn maps: timed movers, and decks that fade over the car ---------- */
// when a silver-pace driver reaches s metres along the stage: set pieces time their movers against it
function paceTime(s) { const st = G.st, m = MEDALS[st.def && st.def.id], vAvg = m ? (st.finishIdx - st.startIdx) * DS / m[1] : 25; return (s / DS - st.startIdx) * DS / vAvg; }
// moving obstacles a set piece adds (W.movers): { mesh, pose(t) -> { x, y, z, ry, rx (pitch, optional) } or null (away), box: { hx, hy, hz }
// half sizes around the pose (y is the box's bottom), msg }. Posed by the run clock, replays too; touching one is a
// crash (worksCheck)
function moversStep() {
  const W = G.W; if (!W || !W.movers) return;
  const t = worksTime();
  for (const m of W.movers) { const q = m.pose(t); m.mesh.visible = !!q; if (q) { m.mesh.position.set(q.x, q.y, q.z); m.mesh.rotation.y = q.ry || 0; if (q.rx != null) m.mesh.rotation.x = q.rx; } }
}
// the mover a car at (x, y, z) facing yaw touches at clock t, or null: the car is three points along its length, each
// with its half-width round it
function moverAt(x, y, z, yaw, t) {
  const W = G.W; if (!W || !W.movers) return null;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const m of W.movers) {
    if (!m.box) continue; // scenery that moves (an airboat on the marsh) never touches the road
    const q = m.pose(t); if (!q) continue;
    const cs = Math.cos(q.ry || 0), sn = Math.sin(q.ry || 0);
    for (const o of [1.6, 0, -1.6]) {
      const dx = x + fx * o - q.x, dz = z + fz * o - q.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (!(y + 1.3 > q.y && y < q.y + 2 * m.box.hy)) continue;
      if (!m.boxes) { if (Math.abs(lx) < m.box.hx + 0.9 && Math.abs(lz) < m.box.hz + 0.9) return m; continue; }
      for (const [bx, bz, hx, hz] of m.boxes) if (Math.abs(Math.abs(lx) - bx) < hx + 0.9 && Math.abs(lz - bz) < hz + 0.9) return m; // its shape (a jet: JET_BOX, mirrored: |lx|), not the box round it
    }
  }
  return null;
}
/* Back on the road after a crash or the crane: a spot where no mover will touch the car standing there for
   TUNE.v.respawnClear seconds from clock t: on the centre line at idx if it is clear, else beside it (a lane clear of the
   trams), else a little further back. Whichever it is, for the first TUNE.v.respawnSafe seconds back on the road no mover
   can touch the car, which blinks meanwhile: time to see what is coming. Not the trains (Coastal Tarmac's, Iron Works'):
   they never come to the road behind the crossing, and crashing on purpose must not let a car through one.
   Returns { i, lat, safe (false: no spot was clear), prot (the protection's seconds; none on a map without movers) } */
function safeSpot(idx, t) {
  const st = G.st, W = G.W; let lat0 = 0; if (st.mdBack) { const b = st.mdBack(idx); idx = b.i; lat0 = b.lat; } /* Meltdown: back to the run-up of the obstacle that got you (c9_meltdown) */ idx = clamp(gapSafeIdx(st, Math.round(idx)), 2, st.N - 3);
  if (!W || !W.movers || !W.movers.some(m => m.box)) return { i: idx, lat: 0, safe: true, prot: 0 };
  const prot = TUNE.v.respawnSafe;
  const clearFor = TUNE.v.respawnClear, free = (i, lat) => {
    const [x, z] = st.posAt(i, 1, lat), yaw = st.H[i], y = st.heightAt(x, z, i), fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const o of [1.6, 0, -1.6]) for (const c of W.colliders.query(x + fx * o, z + fz * o, 3, [])) { // nothing solid where the car would stand
      if (c.y0 != null && (y + 1.3 < c.y0 || y > c.y1)) continue;
      const px = x + fx * o - c.x, pz = z + fz * o - c.z;
      if (c.t === 'c' ? Math.hypot(px, pz) < c.r + 1.1 : Math.abs(px * c.c - pz * c.s) < c.hx + 1.1 && Math.abs(px * c.s + pz * c.c) < c.hz + 1.1) return false;
    }
    for (let u = 0; u <= clearFor + 1e-6; u += 0.1) if (moverAt(x, y, z, yaw, t + u)) return false;
    return true;
  };
  for (let back = 0; back <= 16; back += 2) {
    const i = clamp(gapSafeIdx(st, idx - back), 2, st.N - 3), w = (st.edge ? st.edge(i) : st.half) - 1.3;
    for (const lat of [lat0, -w, w]) if (free(i, lat)) return { i, lat, safe: true, prot };
  }
  return { i: idx, lat: lat0, safe: false, prot };
}
/* ---------- Carrier Run: jets in the air (W.air, built by SETPIECES.carrier) ----------
   A pair flies over you startAt s after GO, straight and level along the road from behind (its sound starts at GO), the
   lead startSide m right of the road's middle and the wingman as far left, so your car shows between them. Within near m of the
   carrier a pair passes over the car every `every` s: planned lead s before, over the road lag m behind where the car
   will be then (the camera looks down from behind), in one of AIR.pats (an angle to the road: from behind, head on,
   across either way, diagonals; picked by the pass's number, so a replay sees the same), passH m up (passHigh within
   clear m of a building or a container stack, higher still near the carrier's island); none whose road point is within
   bowSkip m of the bow's lip (the jump off it, where your own jet takes off beside you), none over the car park
   (you or the pass within its radius + parkSkip m), and none from turnSkip[0] m before the bend before the jetty to
   turnSkip[1] m past the jetty's lip. Level flight, the wingman 16 m back and 12 m out. The one banked turn (AIR.turn)
   is the bend's own: a pair over you as you dive into the right-hand bend before the jetty (the carrier's `bank`, metres
   along the road), planned when you are lead s from it at your speed, so at any pace it is over you there and gone
   before the landing jet comes in beside the jetty (Hanno, 2026-12-07: the banked pair used to come by the clock, and
   at a fast pace it crossed the jetty jump with the landing jet below it: too hectic). Scenery only (they never touch anything). Each pass, launch and landing is one sound (A.snd,
   played by jetSounds); a catapult's thud plays as a launch goes within hear m of the car. Your own jet on the port catapult
   is launched and steered here (ownJetStep) so that it lifts off as you jump off the bow. */
// the turn (AIR.turn: a, its angle to the road where it is over you, bank: left +1, right -1) flies a curve of radius
// bankR rolled bankRoll; the passes by the clock are straight (pats, every 5th: 5 and 6 share no factor, so all six come round)
const AIR = { startAt: JET_MIX.peak, startH: 16, startSide: 6, late: 0.3, near: 450, every: 9, lead: JET_MIX.peak + 0.1, bowSkip: [-60, 140], turnSkip: [200, 100], parkSkip: 30, lag: 15, passH: 10, passHigh: 20, clear: 90, passV: 60, hear: 320, bankR: 140, bankRoll: 0.52,
  turn: { a: 0.5, bank: 1 }, pats: [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI - 0.7, 0.7], stride: 5 }, _airQ = [];
// a pass: where the car will be lead s from now (lag m short of it), at angle `ang` to the road, h m up (or higher)
// (at: a road sample of its own instead, the turn's)
function airPlan(A, pos, rp, ang, h, guard, at) {
  const st = G.st, c = G.car, i = rp ? (st.project(pos.x, pos.z) || { i: 0 }).i : c.hint, sp = rp ? 25 : Math.max(c.speed(), 12);
  const j = at != null ? at : clamp(Math.round(i + (sp * AIR.lead - AIR.lag) / DS), 0, st.N - 2), [x, z] = st.posAt(j, 1, 0);
  const ry = st.H[j] + ang, I = A.island, fx = Math.sin(ry), fz = Math.cos(ry); let y = st.Y[j] + h;
  if (guard) { // higher over buildings and stacks near the line, and over the island's tower and mast
    for (let d = -AIR.clear; d <= AIR.clear; d += 6) { const q = G.W.colliders.query(x + fx * d, z + fz * d, 8, _airQ); if (q.some(o => o.kind === 'house' || o.kind === 'container')) { y = st.Y[j] + AIR.passHigh; break; } }
    for (let d = -200; d <= 200; d += 4) if (Math.abs(x + fx * d - I.x) < I.hx && Math.abs(z + fz * d - I.z) < I.hz) { y = Math.max(y, I.top); break; }
  }
  return { x, z, y, ry, yr: st.Y[j], j };
}
function airStep() {
  const A = G.W && G.W.air; if (!A) return;
  const st = G.st, c = G.car, rp = G.state === 'replay' && G.rp, pos = rp ? flCarPos() : c, CR = A.CR;
  const t = G.state === 'countdown' ? -G.cd : worksTime();
  // the clock went back: a restart, a crash's replay or the full replay (it stops the sound). The passes planned in this
  // run (A.plans by window, A.sev the start's) are kept for a replay, so it shows the same jets where they were, and only
  // a restart plans afresh: before, a replay planned them again from wherever the replay's car was, and online, where the
  // race's clock runs on through your crash's replay, the pass you had seen jumped or vanished when the replay began
  if (t < A.lastT - 0.5) { if (!rp) { A.plans = new Map(); A.sev = null; A.turn = null; } A.ev = null; A.heard.clear(); jetSoundsReset(A); }
  const plans = A.plans || (A.plans = new Map());
  A.lastT = t; A.t = t;
  const snd = A.snd || (A.snd = new Map()), want = (key, tc, m, gain) => { const e = snd.get(key); if (e) { e.tc = tc; e.m = m; } else snd.set(key, { tc, m, gain }); };
  for (const m of A.jets) m.visible = false;
  if (!rp && !['countdown', 'run', 'finish', 'crash'].includes(G.state)) return;
  const roar = (key, x, z) => { if (rp || A.heard.has(key)) return; A.heard.add(key); const d = Math.hypot(x - pos.x, z - pos.z); if (d < AIR.hear && AU.catapult) AU.catapult(clamp(1.1 - d / AIR.hear, 0.15, 1)); };
  ownJetStep(t); landStep(t);
  const put = (m, x, y, z, ry, roll = 0) => { m.visible = true; m.position.set(x, y, z); m.rotation.set(0, ry, roll); };
  const fly = (e, t0, a, b) => { // the pair, overhead at t0: straight and level, or (e.bank) a banked turn through that point
    const u = t - t0; if (u <= -AIR.lead || u >= 4) return;
    for (const n of [0, 1]) {
      const d = AIR.passV * u - n * 16, side = n * 12;
      if (!e.bank) { const fx = Math.sin(e.ry), fz = Math.cos(e.ry); put(A.jets[n ? b : a], e.x + fx * d + fz * side, e.y, e.z + fz * d - fx * side, e.ry); continue; }
      const k = e.bank / AIR.bankR, h = e.ry + k * d; // heading along the arc (h grows: a left turn), the wingman outside it
      const x = e.x + (Math.cos(e.ry) - Math.cos(h)) / k + Math.cos(h) * side * e.bank, z = e.z + (Math.sin(h) - Math.sin(e.ry)) / k - Math.sin(h) * side * e.bank;
      put(A.jets[n ? b : a], x, e.y + n * 1.5, z, h, -e.bank * AIR.bankRoll);
    }
  };
  // as you go: a pair over you, straight and level along the road from behind (the banked turns come later, by the carrier)
  if (!A.sev && t >= AIR.startAt - AIR.lead) { // (AIR.startSide m to the right of the road's middle: the wingman flies 12 m to the lead's left, so your car shows between them)
    if (t > AIR.startAt - AIR.lead + AIR.late) A.sev = { none: true }; // too late for it (online: you joined after GO): none, not a pair appearing overhead
    else { const e = airPlan(A, pos, rp, 0, AIR.startH, false), fx = Math.sin(e.ry), fz = Math.cos(e.ry); A.sev = Object.assign(e, { x: e.x - fz * AIR.startSide, z: e.z + fx * AIR.startSide, bank: 0 }); }
  }
  if (A.sev && !A.sev.none) { fly(A.sev, AIR.startAt, 0, 1); want('S', AIR.startAt, A.jets[0], 1); }
  // the banked turn over the bend before the jetty: planned once a run, as you come within lead s of it (lag m past its
  // point, as the passes); none if you are already closer than that (put back after a crash, online a late start)
  if (!A.turn && CR.bank != null && (rp || G.state === 'run')) {
    const i = rp ? (st.project(pos.x, pos.z) || { i: 0 }).i : c.hint, sp = rp ? 25 : Math.max(c.speed(), 12), d = CR.bank + AIR.lag - i * DS, eta = d / sp;
    if (eta < AIR.lead - AIR.late) A.turn = { none: true };
    else if (eta <= AIR.lead) A.turn = Object.assign({ t0: t + eta, bank: AIR.turn.bank }, airPlan(A, pos, rp, AIR.turn.a, AIR.passH, true, Math.round(CR.bank / DS)));
  }
  if (A.turn && !A.turn.none) { fly(A.turn, A.turn.t0, 4, 5); want('T', A.turn.t0, A.jets[4], A.turn.y - A.turn.yr > AIR.passH + 2 ? 0.75 : 1); }
  // near the carrier: a pass over the car, planned at the start of each `every` s
  const k = Math.floor(t / AIR.every);
  if (!A.ev || A.ev.k !== k) A.ev = plans.get(k) || null;
  if (!A.ev) {
    A.ev = { k, none: true };
    const n = AIR.pats.length, pa = AIR.pats[((k * AIR.stride) % n + n) % n]; // (k is negative in the countdown)
    // (only from its window's first moments: online the race's clock runs on through a pause, a crash's replay or a late
    // start, and a pass planned later than that would appear in the air near you)
    if (t > AIR.startAt + 4 && t - k * AIR.every <= AIR.late && Math.hypot(pos.x - (CR.x0 + CR.x1) / 2, pos.z - CR.z) < AIR.near) {
      const e = airPlan(A, pos, rp, pa, AIR.passH, true), s = e.j * DS, ds = s - CR.s1, CP = st.P.at.carpark;
      const park = CP && Math.min(Math.hypot(e.x - CP.x, e.z - CP.z), Math.hypot(pos.x - CP.x, pos.z - CP.z)) < CP.r + AIR.parkSkip;
      const turn = CR.bank != null && s > CR.bank - AIR.turnSkip[0] && s < CR.s0 + AIR.turnSkip[1];
      if ((ds < AIR.bowSkip[0] || ds > AIR.bowSkip[1]) && !park && !turn) A.ev = Object.assign({ k, bank: 0 }, e); // none as you fly off the bow (your own jet takes off beside you there), none over the car park (Hanno: too much), none round the turn's and the jetty's (the turn has it to itself, then the landing)
    }
    plans.set(k, A.ev);
  }
  if (!A.ev.none) { fly(A.ev, A.ev.k * AIR.every + AIR.lead, 2, 3); want('P' + A.ev.k, A.ev.k * AIR.every + AIR.lead, A.jets[2], A.ev.y - A.ev.yr > AIR.passH + 2 ? 0.75 : 1); }
  // the deck: the catapult's thud for each launch
  for (const m of G.W.movers || []) if (m.line) {
    const L = m.line;
    if (L.own) { // yours: overhead (beside you) as it passes the bow, D0 m on at the catapult's acceleration
      const r = L.own.at(t); if (r && t - r.t0 < 1.5) roar('own:' + r.t0.toFixed(2), L.own.xs, L.z);
      if (r && t - r.t0 < CR_AIR.tGone) want('O' + r.t0.toFixed(2), r.t0 + Math.sqrt(2 * (L.own.xs - L.own.x0) / CR_AIR.acc), m.mesh, 0);
      continue;
    }
    const K = CR_AIR, P = K.per, t0 = L.t0(t), cyc = Math.floor((t - t0) / P), ph = t - t0 - cyc * P;
    if (ph < 1.5) roar('launch' + L.z + ':' + cyc, CR.x1 - K.stop, L.z);
    want('L' + cyc, t0 + cyc * P + K.sndLaunch, m.mesh, 0); // a launch: loudest as it nears the bow
    if (ph > K.tDown - K.tApp) want('D' + cyc, t0 + cyc * P + K.tDown, m.mesh, 0); // a landing: as it hits the wires
  }
}
/* The landing on the starboard line, timed to you (CR_AIR.land): while you come up the jetty its touchdown is set to
   `after` s after you will leave the lip, at your speed now, nearest the timetable it keeps (its t0 moved by whole
   periods), and kept in line.sync for the replay; it stops changing once the jet would show (its glide path's start)
   or you are past `to` m short of the lip. Once a run */
function landStep(t) {
  const W = G.W, m = W && W.movers && W.movers.find(q => q.line && q.line.lands); if (!m || G.state !== 'run' || RV.on) return;
  const L = m.line, K = CR_AIR, LD = K.land, st = G.st, c = G.car, p = c.prog, CR = W.air.CR, i0 = sIdx(st, CR.s0);
  const last = L.sync[L.sync.length - 1]; if (last && t < last.at - 0.5) L.sync = []; // a new run: the clock went back
  if (L.done && L.done !== L.sync) L.done = null;
  if (!p || L.done || p.i < i0 - LD.from / DS || p.i > i0) return;
  const cur = L.t0(t), ph = (((t - cur) % K.per) + K.per) % K.per, near = p.i > i0 - LD.to / DS;
  if (L.sync.length && (near || (ph >= K.tDown - K.tApp - 0.3 && ph < K.tDown + 6))) { L.done = L.sync; return; } // it shows now: keep it
  const want = t + (i0 - p.i) * DS / Math.max(c.speed(), 8) + LD.after - K.tDown; // its t0 for that touchdown
  const t0 = want + Math.round((cur - want) / K.per) * K.per;
  if (last && last.mine) last.t0 = t0; else L.sync.push({ at: t, t0, mine: true });
}
/* Your jet (the carrier's port line, SETPIECES.carrier): parked on its catapult as you come aboard. Once you are
   CR_AIR.own.on m past the stern lip it launches when, at the catapult's acceleration, it would pass the bow own.lag s
   after you; then every frame its speed is steered (its acceleration between own.lo and own.hi times the catapult's)
   so it still does as your speed changes, and it lifts off beside you as you fly off the bow. Each frame of its run
   joins line.own.runs, which the replay reads. A car still aboard once the next jet is up (put back on the deck
   after a crash) gets a run of its own */
function ownJetStep(t) {
  const W = G.W, m = W && W.movers && W.movers.find(q => q.line && q.line.own); if (!m || G.state !== 'run' || RV.on) return;
  const L = m.line.own, K = CR_AIR, O = K.own, CR = W.air.CR, st = G.st, c = G.car, p = c.prog;
  const last = L.runs[L.runs.length - 1]; if (last && t < last.s[last.s.length - 1][0] - 0.5) L.runs = []; // a new run
  // when you reach the bow: on at your speed and how fast it has been growing (you speed up across the deck)
  const i0 = sIdx(st, CR.s0 + O.on), i1 = sIdx(st, CR.s1); let eta = null;
  if (p && p.i >= i0 && p.i < i1 && (c.grounded || p.i >= i0 + 4)) {
    const v = Math.max(c.speed(), 6), d = (i1 - p.i) * DS, sv = L.sv;
    if (!sv || t < sv.t || t > sv.t + 0.5) { L.sv = { t, v }; L.acc = 0; } // (sampled every 0.1 s: a frame is too short to tell)
    else if (t >= sv.t + 0.1) { L.acc = damp(L.acc, clamp((v - sv.v) / (t - sv.t), -3, 8), 3, t - sv.t); L.sv = { t, v }; }
    eta = L.acc > 0.05 ? (Math.sqrt(v * v + 2 * L.acc * d) - v) / L.acc : d / v;
  }
  const r = ownRun(L, t), D0 = L.xs - L.x0;
  if (!r || t - r.t0 >= ownReady()) { // parked: go once a run at the catapult's acceleration would pass the bow on time
    if (eta != null && eta + O.lag <= Math.sqrt(2 * D0 / K.acc)) L.runs.push({ t0: t, s: [[t, L.xs, 0]] });
    return;
  }
  const S = r.s, [t1, x1, v1] = S[S.length - 1], u = t - t1; if (x1 <= L.x0 || u <= 0) return; // past the bow it flies on by itself
  let v = v1 + K.acc * u;
  if (eta != null) { const T = eta + O.lag, D = x1 - L.x0; v = clamp(T > 0.05 ? D / T - 0.5 * K.acc * T : 1e9, v1 + O.lo * K.acc * u, v1 + O.hi * K.acc * u); }
  S.push([t, x1 - (v1 + v) / 2 * u, v]);
}
/* The jets, every frame (from the loop): each one's afterburner, lit from its moves (jetFlames), and their sound
   (jetSounds). A sound is the recording (sfx/jet.mp3) played once, start to end, per pass, launch or landing (A.snd:
   key -> { tc, m, gain }, from airStep): started JET_MIX.peak s before tc (when the jet is overhead, or passes you), so
   its own swell and fade are the approach and the going away. A pass over you plays at the gain it was planned with;
   one on the deck by how near its jet is (JET_SND: full within r0 m, gone by far m). Its side follows its jet */
const JET_SND = { r0: 45, far: 520, ex: 0.8, late: 0.3, ab0: 30, smooth: 6 }; // late: a sound still starts up to this long after it was due, else never (one started late began in the middle of its roar) // ab0: a passing jet's afterburner from this speed (m/s), smooth: how fast a jet's measured velocity follows its moves (1/s)
function jetFrame() { jetFlames(); jetSounds(); }
/* misfire flames (AU.popStep): each pop lights a flame at the car's exhaust mouths and a glow on the road, gone in POPF.life s. The
   mouths per body (shape.build; car frame: +x left, +z nose; [x, y, z], up: the pipes' tilt, the Kaze's point at the
   sky): the drawn pipes' ends, and under the rear bumper where a body shows none. Built with the car, drawn at no size
   when out, so the first pop compiles no shader. Looks only. */
const POP_PIPES = {
  boxer: { at: [[0.5, 0.28, -2.4], [0.62, 0.28, -2.4]] },
  longtail: { at: [[-0.12, 0.5, -2.32], [0.12, 0.5, -2.32]] },
  pony: { at: [[0.49, 0.42, -2.43], [-0.49, 0.42, -2.43]] },
  saloon: { at: [[0.5, 0.4, -2.36]] },
  scatola: { at: [[0.45, 0.3, -1.72]] },
  fjord: { at: [[0.5, 0.3, -2.52]] },
  mesa: { at: [[0.55, 0.45, -2.42]] },
  kaido: { at: [[0.3, 1.32, -3.07], [-0.3, 1.32, -3.07]], up: 0.55 },
};
// a pop (POPF): the tongue shoots out of the pipe and pulls back, leaving a ball of burning gas that swells and rolls off
// behind; life: s from the bang to gone, len: the tongue's reach (m, by the pop's strength), w: the quad's width as a
// share of its length, glow: the orange light on the road under the pipe (m across, strength)
const POPF = { life: 0.24, len: [0.8, 1.8], w: 0.8, glow: [2.6, 1.6] };
let _popMat = null;
function popMats() {
  if (_popMat) return _popMat;
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
  // the flame: a quad along the pipe's axis (-z), turned about it to face the camera, drawn by a shader (sin-free noise)
  const flame = new THREE.ShaderMaterial(Object.assign({
    uniforms: { uAge: { value: 1 }, uLen: { value: 0.001 }, uW: { value: 0.001 }, uK: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `uniform float uLen, uW; varying vec2 vUv;
void main() {
  vUv = uv; vec3 o = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, ax = normalize((modelMatrix * vec4(0., 0., -1., 0.)).xyz);
  vec3 sd = cross(ax, normalize(cameraPosition - o)); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(1., 0., 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(o + ax * (uv.y * uLen) + sd * ((uv.x - .5) * uW), 1.);
}`,
    fragmentShader: `uniform float uAge, uLen, uW, uK, uSeed, uTime; varying vec2 vUv;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { return .55 * n(p) + .3 * n(p * 2.03 + 7.1) + .15 * n(p * 4.01 + 3.7); }
void main() {
  float a = uAge, y = vUv.y, xm = (vUv.x - .5) * uW, t = uTime * 14. + uSeed * 17.;
  // the tongue: full reach at the bang, back to the pipe by the middle of its life; narrow at the pipe, fat, a point
  float L = mix(1., .2, smoothstep(0., .55, a)), yt = y / L;
  float prof = mix(.3, 1., smoothstep(0., .2, yt)) * pow(max(0., 1. - yt), .55);
  float wob = (fbm(vec2(y * 5. - t, uSeed)) - .5) * .14 * uLen * yt;
  float tng = (1. - abs(xm + wob) / max(prof * .17 * uLen, 1e-4)) * (1. - smoothstep(.35, .7, a));
  // the ball it leaves behind, rolling back and swelling, only on the harder pops
  float pr = (.09 + .17 * a) * uLen; vec2 q = vec2(xm, (y - .22 - .36 * a) * uLen) / pr;
  float ball = 1. - length(q + (vec2(fbm(q * 1.7 + t * .25), fbm(q * 1.7 - t * .25 + 4.)) - .5) * .8);
  ball *= smoothstep(.08, .3, a) * (1. - smoothstep(.5, 1., a)) * smoothstep(.3, .7, uK);
  // ragged licks at the edges, and it thins out as it dies
  float d = max(tng, ball * .85) * (.45 + 1.1 * fbm(vec2(xm * 12. / uLen, y * 8. - t * 1.6) + uSeed)) - a * .3 - y * .15;
  if (d <= 0.) discard;
  // heat: hottest at the pipe and inside, cooling along it and with age: deep red, orange, yellow, white
  float T = clamp(d * (1.35 - 1.15 * y) * (1. - .5 * a) * (.7 + .3 * uK), 0., 1.);
  vec3 c = mix(vec3(.5, .04, 0.), vec3(1., .3, .03), smoothstep(.04, .3, T));
  c = mix(c, vec3(1., .74, .22), smoothstep(.3, .6, T)); c = mix(c, vec3(1., .96, .85), smoothstep(.68, .95, T));
  c = mix(c, vec3(.3, .55, 1.), (1. - smoothstep(0., .1, y)) * (1. - a) * smoothstep(0., .4, tng) * .75); // blue where the gas lights
  gl_FragColor = vec4(c * 1.5, smoothstep(0., .22, d) * (1. - smoothstep(.75, 1., a)));
}`,
  }, add));
  // the glow on the road: a flat round patch of orange light under and behind the pipes
  const glow = new THREE.ShaderMaterial(Object.assign({
    uniforms: { uI: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uI; varying vec2 vUv; void main() { float r = length(vUv - .5) * 2.; if (r >= 1.) discard; float k = (1. - r) * (1. - r); gl_FragColor = vec4(vec3(1., .45, .12) * k * uI, 1.); }',
  }, add));
  glow.blending = THREE.CustomBlending; glow.blendSrc = THREE.OneFactor; glow.blendDst = THREE.OneFactor;
  return (_popMat = { flame, glow });
}
function popFlames(cm) {
  if (!cm || !cm.body) return null; if (cm.popFl) return cm.popFl;
  const P = POP_PIPES[cm.shape && cm.shape.build]; if (!P) return (cm.popFl = []);
  const M = popMats(), quad = new THREE.PlaneGeometry(1, 1), fl = [];
  for (const [x, y, z] of P.at) { // one flame each (its own uniforms; the same shader), drawn always so the first pop compiles nothing
    const f = new THREE.Mesh(quad, M.flame.clone()); f.position.set(x, y, z); f.rotation.x = P.up || 0; f.renderOrder = 2; f.frustumCulled = false;
    cm.body.add(f); fl.push(f);
  }
  const gx = P.at.reduce((s, p) => s + p[0], 0) / P.at.length, gz = P.at.reduce((s, p) => s + p[2], 0) / P.at.length;
  const g = new THREE.Mesh(quad, M.glow.clone()); g.rotation.x = -Math.PI / 2; g.position.set(gx, 0.12, gz - 0.5); g.scale.setScalar(0.001);
  g.renderOrder = 1; g.frustumCulled = false; cm.body.add(g); fl.glow = g;
  return (cm.popFl = fl);
}
function popStep(dt, p, cm = G.carMesh) { // cm: the car the flames are on (the leader's, watching their ghost: RV.watch)
  const fl = popFlames(cm); if (!fl || !fl.length) return;
  if (p > 0) { cm.popK = p; cm.popA = 0; cm.popL = lerp(POPF.len[0], POPF.len[1], p); for (const f of fl) { f.userData.l = 0.85 + Math.random() * 0.3; f.userData.s = Math.random() * 10; } }
  cm.popA = Math.min(1, (cm.popA == null ? 1 : cm.popA) + dt / POPF.life);
  const on = cm.popA < 1, now = performance.now() / 1000;
  for (const f of fl) {
    const u = f.material.uniforms, L = on ? cm.popL * f.userData.l : 0.001;
    u.uAge.value = cm.popA; u.uLen.value = L; u.uW.value = L * POPF.w; u.uK.value = cm.popK || 0; u.uSeed.value = f.userData.s || 0; u.uTime.value = now;
  }
  const k = on ? (cm.popK || 0) * (1 - cm.popA) ** 1.5 : 0;
  fl.glow.scale.setScalar(on ? POPF.glow[0] * (0.8 + 0.4 * (cm.popK || 0)) : 0.001); fl.glow.material.uniforms.uI.value = k * POPF.glow[1];
}
function jetFlames() {
  const W = G.W, A = W && W.air;
  if (!A || !['countdown', 'run', 'finish', 'crash', 'replay'].includes(G.state) || (RV.on && !RV.rate)) return;
  const now = G.time, meshes = A.jets.concat((W.movers || []).filter(m => m.jet).map(m => m.mesh)), air = new Set(A.jets);
  for (const m of meshes) {
    const p = m.position, u = m.userData, q = u.jp;
    if (!m.visible) { u.jp = null; u.ab = 0; continue; }
    // its velocity from its moves, smoothed (frame to frame it jitters, and the flame follows it)
    let vx = q ? q.vx : 0, vy = q ? q.vy : 0, vz = q ? q.vz : 0, acc = q ? q.acc : 0;
    const dt = q ? clamp(now - q.t, 0, 0.1) : 0;
    if (q && now > q.t + 1e-4) {
      const k = 1 / (now - q.t), rx_ = (p.x - q.x) * k, ry_ = (p.y - q.y) * k, rz_ = (p.z - q.z) * k;
      if (rx_ * rx_ + ry_ * ry_ + rz_ * rz_ < 400 * 400) { // (a jump in place is no speed)
        const w = 1 - Math.exp(-JET_SND.smooth * dt), sp0 = Math.hypot(vx, vy, vz);
        vx += (rx_ - vx) * w; vy += (ry_ - vy) * w; vz += (rz_ - vz) * w; acc += ((Math.hypot(vx, vy, vz) - sp0) / dt - acc) * w;
      }
    }
    u.jp = { x: p.x, y: p.y, z: p.z, t: now, vx, vy, vz, acc };
    // the afterburner: a jet in the air (a pass) burns it at speed, one on the deck while the catapult throws it (or
    // yours, steered to take off with you); landing, rolling out and taxiing it is off
    const sp0 = Math.hypot(vx, vy, vz), want = air.has(m) ? clamp((sp0 - JET_SND.ab0) / 20, 0, 1) : clamp((acc - 4) / 10, 0, 1);
    u.ab = dt > 0 ? damp(u.ab || 0, want, want > (u.ab || 0) ? 14 : 4, dt) : u.ab || 0;
    if (u.flames) { const on = u.ab > 0.03; for (const fl of u.flames) { fl.visible = on; if (on) { const f = 0.85 + 0.15 * Math.random(), w = (0.8 + 0.2 * u.ab * f) * fl.userData.k; fl.scale.set(w, w, JET_FLAME.len * u.ab * f); } } } // a flame per nozzle, sized to it
  }
}
// what is playing (shots: key -> AU.jetPlay handle) and what has been started, for one world (A); a new stage, a
// restart or a replay's clock going back stops it all
const _jet = { A: null, shots: new Map(), fired: new Set() };
function jetSoundsReset(A) { for (const v of _jet.shots.values()) AU.jetStop(v); _jet.shots.clear(); _jet.fired.clear(); _jet.A = A || null; if (A) A.snd = new Map(); }
function jetSounds() {
  if (AU.jetLoad) AU.jetLoad(); // (decoded once sound is on, on any stage, so the first pass never waits for it)
  const A = G.W && G.W.air;
  if (A !== _jet.A) { const snd = A && A.snd; jetSoundsReset(A); if (A && snd) A.snd = snd; }
  if (!A || !A.snd) return;
  const S = _jet.shots, F = _jet.fired, K = JET_SND, peak = JET_MIX.peak;
  if (!['countdown', 'run', 'finish', 'crash', 'replay', 'paused'].includes(G.state) || (RV.on && !RV.rate)) { for (const v of S.values()) AU.jetStop(v); S.clear(); return; }
  const t = A.t, L = G.camT, rx = -Math.cos(G.camYaw), rz = Math.sin(G.camYaw);
  const hear = (e) => { // its loudness and side, from where its jet is (the last place it was seen, once gone)
    const m = e.m; if (m && m.visible) e.p = { x: m.position.x, y: m.position.y, z: m.position.z };
    if (!e.p) return { g: e.gain || 0, pan: 0 };
    const dx = L.x - e.p.x, dy = L.y - e.p.y, dz = L.z - e.p.z, d = Math.hypot(dx, dy, dz);
    const g = e.gain || Math.pow(K.r0 / Math.max(d, K.r0), K.ex) * (1 - smoothstep(K.far * 0.7, K.far, d));
    return { g, pan: clamp(-(dx * rx + dz * rz) / Math.max(d, 20), -0.85, 0.85) };
  };
  for (const [key, e] of A.snd) {
    if (F.has(key) || t < e.tc - peak) continue;
    if (t > e.tc - peak + K.late) { F.add(key); continue; } // missed its start: never begun halfway (it burst in at full roar)
    const h = hear(e); // (started even while too far to hear, so it swells as you come near instead of bursting in)
    const v = AU.jetPlay(t - (e.tc - peak), h.g, h.pan, RV.on ? RV.rate : 1); if (!v) continue;
    F.add(key); S.set(key, v);
  }
  for (const [key, v] of S) {
    if (v.done) { S.delete(key); A.snd.delete(key); continue; }
    const e = A.snd.get(key), h = e && hear(e); if (h) AU.jetSteer(v, h.g, h.pan);
  }
}
// a deck (the road over another stretch of itself, W.decks) fades while the car is on the road beneath it, so the
// camera above still sees the car
const DECK_FADE_MIN = 6; // samples: a shorter deck never fades
const HALL_SEE = 0.06; // a hall's roof while you are inside: nearly gone (its roof is wide, and at 0.2 it hid the car in the gloom)
function layersStep(dt) {
  const W = G.W, st = G.st; if (!W || !W.decks || !W.decks.length) return;
  const c = G.car, rp = G.state === 'replay' && G.rp, pos = rp ? flCarPos() : c;
  const i = rp ? (st.project(pos.x, pos.z, RV.on ? RV.fhint : c.hint) || { i: -1 }).i : c.hint;
  for (const d of W.decks) {
    if (!d.hall && d.b - d.a < DECK_FADE_MIN) continue; // a jump's lip or landing over the road: too short to hide the car, and fading it as you passed under the gap flickered
    if (!d.hall && st.P.at && st.P.at.solidDecks && st.P.at.solidDecks.some(s => Math.abs(d.a * DS - s) < 6)) continue; // a deck the stage keeps solid (gen.at.solidDecks: its first metre)
    if (d.ymin == null) { d.ymin = 1e9; for (let k = d.a; k <= d.b; k++) d.ymin = Math.min(d.ymin, st.Y[k]); }
    const under = i >= d.u0 - 4 && i <= d.u1 + 4 && pos.y < d.ymin - 2.5 && !(d.hall && RV.on && RV.under); // (a replay camera inside the hall: its roof stays, RVF's `solid` shots)
    d.k = damp(d.k, under ? (d.hall ? HALL_SEE : 0.2) : 1, under ? 6 : 3, dt);
    for (const m of d.mats) { m.opacity = d.k; m.depthWrite = d.k > 0.97; }
  }
}

/* ---------- the jump counter ----------
   At the lower right (#leap in shell.html): while your car is in the air the metres run up, with a soft climbing pluck
   every LEAP.tick m (AU.leapTick), and its flight is drawn as an arc; when it lands, the distance to a tenth of a metre
   stays for LEAP.hold s with a pop, a ring and a chord (AU.leapLand). The distance is the straight line over the ground
   from where the wheels left it to where they touched down; off Alpine Lift's ski jump it is the hill's own, along the
   road from the lip (skiJumpMeasure), so it agrees with the board. Hops shorter than LEAP.air s or LEAP.min m don't
   show. A jump that ends in a crash, in the water, on the crane or in the helicopter's cage has no distance: the counter
   just goes. Your own car on a live run only (not in replays); it reads the physics and changes nothing in it. */
const LEAP = {
  air: 0.3, min: 5, tick: 4, gap: 0.07, hold: 2, far: 4,
  fly: false, on: false, t: 0, d: 0, u: 0, n: 0, x: 0, z: 0, px: 0, pz: 0, sj: false, lastT: 0,
  // every physics step, once the car has moved and everything that can end its jump has been checked
  step(c) {
    if (G.state !== 'run' && G.state !== 'finish') return this.stop();
    const put = Math.hypot(c.x - this.px, c.z - this.pz) > this.far; // not flown: put there
    if (c.grounded) { if (this.fly && put) this.stop(); else if (this.fly) { this.d = Math.max(this.d, Math.hypot(c.x - this.x, c.z - this.z)); this.land(); } return; }
    if (!this.fly || put) { this.stop(); this.fly = true; this.x = c.x; this.z = c.z; this.d = this.u = this.n = this.lastT = 0; this.sj = false; } // off the ground (or put somewhere else in the air)
    this.px = c.x; this.pz = c.z;
    if (G.sj) this.sj = true;
    this.d = Math.max(this.d, G.sj && c.prog ? c.prog.s - G.sj.s : Math.hypot(c.x - this.x, c.z - this.z));
    if (!this.on && c.airT >= this.air && this.d >= this.min) { this.on = true; this.t = 0; const el = $('leap'); el.classList.remove('land'); el.classList.add('on'); }
    const n = Math.floor(this.d / this.tick);
    if (this.on && n > this.n && c.airT - this.lastT >= this.gap) { this.n = n; this.lastT = c.airT; AU.leapTick(n); }
    // how far through its flight the car is: the time it has flown over that and the time it still needs to fall to the ground below
    const g = TUNE.v.gravity, h = Math.max(0, c.y - c.lastGy), left = (c.vy + Math.sqrt(c.vy * c.vy + 2 * g * h)) / g;
    this.u = Math.max(this.u, Math.min(0.97, c.airT / (c.airT + left + 0.001)));
  },
  land() {
    this.fly = false; if (!this.on) return;
    if (this.sj && G.jumpDist != null) this.d = G.jumpDist;
    this.on = false; this.u = 1; this.t = this.hold; this.draw(this.d.toFixed(1));
    $('leap').classList.add('land'); AU.leapLand(this.d);
  },
  stop() { if (this.on || this.t > 0) $('leap').classList.remove('on'); this.fly = this.on = false; this.t = 0; },
  // the arc so far (the part of its curve up to u) and the number
  draw(txt) {
    const u = this.u, x = 4 + 52 * u, y = 18 - 60 * u * (1 - u);
    $('leapT').setAttribute('d', `M4 18Q${(4 + 26 * u).toFixed(1)} ${(18 - 30 * u).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`);
    $('leapD').setAttribute('cx', x.toFixed(1)); $('leapD').setAttribute('cy', y.toFixed(1)); setText('leapN', txt);
  },
  // every frame
  frame(dt) {
    if (G.state === 'paused') return;
    if ((G.state !== 'run' && G.state !== 'finish') || G.lift || G.fly) return this.stop();
    if (this.on) this.draw(String(Math.floor(this.d)));
    else if (this.t > 0 && (this.t -= dt) <= 0) $('leap').classList.remove('on');
  },
};

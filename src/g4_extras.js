/* ============================================================
   In-run extras: your own best-run ghost, gymkhana gates, water and puddles,
   cosmetic rockfall, and falling off a cliff.
   ============================================================ */
const penTotal = () => G.pen.recS + G.pen.cutS + (G.pen.gateS || 0);

/* ---------- ghost: your best run on this stage, recorded at 20 Hz ---------- */
const GHOST_HZ = 20, GH_F = 6;
function ghostKey() { return 'qg:ghost:' + G.stageKey; }
function ghostRecStart() { G.ghostRec = []; G.ghostRecT = 0; }
function ghostRecStep() {
  if (!G.ghostRec || G.st.loop) return;
  G.ghostRecT += DT;
  if (G.ghostRecT * GHOST_HZ < G.ghostRec.length / GH_F) return;
  const c = G.car; G.ghostRec.push(c.x, c.y, c.z, c.yaw, c.gRoll + c.visRoll, c.gPitch + c.visPitch);
}
// store quantised: positions to 5 cm, angles to a thousandth of a radian
function ghostSave(carKey) {
  const a = G.ghostRec; if (!a || a.length < GH_F * 10) return;
  const ox = a[0], oz = a[2], q = new Int16Array(a.length);
  for (let i = 0; i < a.length; i += GH_F) {
    q[i] = Math.round((a[i] - ox) * 20); q[i + 1] = Math.round(a[i + 1] * 20); q[i + 2] = Math.round((a[i + 2] - oz) * 20);
    q[i + 3] = Math.round(wrapA(a[i + 3]) * 1000); q[i + 4] = Math.round(a[i + 4] * 1000); q[i + 5] = Math.round(a[i + 5] * 1000);
  }
  let bin = ''; const u8 = new Uint8Array(q.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  store.set(ghostKey(), { car: carKey, ox, oz, d: btoa(bin) });
}
function ghostLoad() {
  ghostClear();
  if (G.st && G.st.loop) return; // no ghost on a circuit: laps loop
  const g = store.get(ghostKey(), null); if (!g || !CARS[g.car]) return;
  try {
    const bin = atob(g.d), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const q = new Int16Array(u8.buffer), f = new Float32Array(q.length);
    for (let i = 0; i < q.length; i += GH_F) { f[i] = q[i] / 20 + g.ox; f[i + 1] = q[i + 1] / 20; f[i + 2] = q[i + 2] / 20 + g.oz; f[i + 3] = q[i + 3] / 1000; f[i + 4] = q[i + 4] / 1000; f[i + 5] = q[i + 5] / 1000; }
    const cm = buildCarFor(g.car);
    // a blue hologram: one glowing, see-through material for the whole car
    const holo = G.holoMat || (G.holoMat = new THREE.MeshStandardMaterial({ color: '#7cc8ff', emissive: '#2f9bff', emissiveIntensity: 0.9, roughness: 0.4, metalness: 0, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false }));
    cm.root.traverse(o => { if (o.isMesh) { o.material.dispose(); o.material = holo; o.castShadow = false; o.receiveShadow = false; } });
    GFX.scene.add(cm.root);
    G.ghost = { cm, f, n: q.length / GH_F };
  } catch (e) { G.ghost = null; }
}
function ghostClear() {
  if (!G.ghost) return;
  GFX.scene.remove(G.ghost.cm.root);
  G.ghost.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); // the hologram material is shared and kept
  G.ghost = null;
}
function ghostPose() {
  const g = G.ghost; if (!g) return;
  const show = G.sel.ghost && ['countdown', 'run', 'finish', 'crash', 'paused'].includes(G.state);
  g.cm.root.visible = show; if (!show) return;
  const t = G.state === 'countdown' ? 0 : G.runTime, fi = Math.min(g.n - 1, t * GHOST_HZ), i = Math.floor(fi), j = Math.min(g.n - 1, i + 1), u = fi - i, f = g.f;
  const a = i * GH_F, b = j * GH_F;
  g.cm.root.position.set(lerp(f[a], f[b], u), lerp(f[a + 1], f[b + 1], u), lerp(f[a + 2], f[b + 2], u));
  _e.set(lerp(f[a + 5], f[b + 5], u), f[a + 3] + wrapA(f[b + 3] - f[a + 3]) * u, lerp(f[a + 4], f[b + 4], u), 'YXZ'); g.cm.root.rotation.copy(_e);
  // fade it out when it sits on top of you
  // fade when it sits on top of you, with a faint hologram flicker
  const d = Math.hypot(g.cm.root.position.x - G.car.x, g.cm.root.position.z - G.car.z), flick = 0.92 + 0.08 * Math.sin(G.time * 31) * Math.sin(G.time * 7.3);
  G.holoMat.opacity = clamp((d - 1.5) / 6, 0.14, 0.42) * flick; G.holoMat.emissiveIntensity = 0.7 + 0.5 * GFX.nightF;
}

/* ---------- gymkhana gates ---------- */
function gatesCheck() {
  const st = G.st; if (!st.gates.length) return;
  while (G.gateNext < st.gates.length && G.progIdx >= st.gates[G.gateNext].i) {
    const gt = st.gates[G.gateNext], p = G.car.prog;
    if (p && Math.abs(p.lat - gt.lat) <= gt.w / 2 + 0.35) AU.beep(1320, 0.07, 0.06);
    else { G.pen.gates = (G.pen.gates || 0) + 1; G.pen.gateS = (G.pen.gateS || 0) + 3; popup('+3 s · missed gate'); AU.beep(300, 0.25, 0.1); }
    G.gateNext++;
  }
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

/* ---------- cliffs: going over the edge is a crash ---------- */
function cliffCheck() {
  const c = G.car, st = G.st; if (!st.P || !st.P.cliff || !c.prog || c.onRoad) return;
  if (c.y < c.prog.y - 3.2 && Math.abs(c.prog.lat) > st.half + 1) crash(Math.max(16, c.speed() + 10));
}

/* ---------- canyon gaps ---------- */
// short of the far side: the car drops into the canyon, crashes, and the marshals put it back on the landing side
const inGap = (st, i) => st.gaps && st.gaps.find(g => i >= g.a && i < g.b);
const gapSafeIdx = (st, idx) => { for (const g of st.gaps || []) if (idx > g.a - 22 && idx < g.b + 6) return g.b + 10; return idx; };
function canyonCheck() {
  const c = G.car, st = G.st; if (!st.gaps || !st.gaps.length || !c.prog || G.state !== 'run') return;
  if (inGap(st, c.prog.i) && c.y < c.prog.y - 3.5) crash(Math.max(16, c.speed() + 10));
}

/* ---------- medals ---------- */
function medalTimes() { const d = G.st && G.st.def; return d && MEDALS[d.id] ? MEDALS[d.id] : null; }
function medalFor(t, m) { if (!m || t == null) return null; return t <= m[0] ? 'gold' : t <= m[1] ? 'silver' : t <= m[2] ? 'bronze' : null; }

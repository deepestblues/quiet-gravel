/* ============================================================
   Trail mode: free roaming on an open map, finding six flags.
   Its own fixed-step loop, chase camera, HUD (flags, compass, tilt gauge), winch, ruts and effects.
   ============================================================ */
const TRUCK_SPECS = {
  warden: { m: 2300, hcg: 1.04, Tmax: 10000, vmax: 7.2 },
  ridgeback: { m: 2500, hcg: 1.0, Tmax: 11200, vmax: 7.6 },
  ranger: { m: 1750, hcg: 0.95, Tmax: 8200, vmax: 8.4, steerMax: 0.68 },
};
const TRAIL_SCALE = 1.3;
const T = { on: false };

function trailDef(id) { return TRAIL_BY_ID[id || G.sel.stageId] || null; }
function trailLoad(def) {
  trailUnload();
  if (G.W) { GFX.scene.remove(G.W.group); G.W.dispose(); G.W = null; }
  rivalsClear(); ghostClear(); rockfallClear();
  if (G.cpGroup) { GFX.scene.remove(G.cpGroup); G.cpGroup = null; }
  const S = G.sel.set, B = BIOMES[def.biome];
  G.opts.biome = def.biome; G.opts.mode = 'offroad';
  G.opts.tod = S.tod === 'sig' ? def.tod : S.tod;
  const wx = S.weather === 'sig' ? def.weather : S.weather; G.opts.weather = wx === 'clear' ? 'clear' : B.precip;
  const map = buildTrailMap(def);
  GFX.scene.add(map.group);
  T.on = true; T.map = map; T.def = def;
  // the rest of the game reads G.st for the biome and ground height; give it what it needs
  G.st = { biome: map.B, def: null, trail: def, len: 0, terrainAt: map.terrainAt, heightAt: (x, z) => map.h(x, z), N: 1, notes: [], gates: [], rivers: [], logs: [], P: {} };
  G.stageKey = 'trail:' + def.id;
  G.mode = 'trail';
  document.body.classList.add('trail');
  trailSetTruck(G.sel.cars.offroad);
  // ruts: a ring buffer of flat quads
  const N = 3600, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 18), 3));
  T.ruts = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#2a1f16', transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  T.ruts.frustumCulled = false; T.rutN = N; T.rutNext = 0; T.rutLast = [null, null, null, null]; GFX.scene.add(T.ruts);
  // winch cable
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  T.cable = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#2a2824' })); T.cable.visible = false; GFX.scene.add(T.cable);
  T.found = new Set(store.get('qg:flags:' + def.id, []));
  map.flags.forEach((f, i) => { if (T.found.has(i)) trailFlagDone(i, true); });
  trailApplyEnv();
  AU.setStyle(musicIdx(), def.seed); if (typeof syncAudioLabels === 'function') syncAudioLabels();
  trailReset();
  $('hudStage').textContent = def.name;
  updateTitleBest();
}
function trailUnload() {
  if (!T.on) return;
  GFX.scene.remove(T.map.group); T.map.dispose();
  if (T.ruts) { GFX.scene.remove(T.ruts); T.ruts.geometry.dispose(); }
  if (T.cable) GFX.scene.remove(T.cable);
  if (T.cm) { GFX.scene.remove(T.cm.root); T.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); T.cm = null; }
  if (T.whine) { try { T.whine.o.stop(); } catch (e) { } T.whine = null; }
  T.on = false; G.mode = 'rally'; document.body.classList.remove('trail');
  if (G.carMesh) G.carMesh.root.visible = true;
}
function trailSetTruck(key) {
  if (!CARS[key] || CARS[key].mode !== 'offroad') key = 'warden';
  G.carKey = key; const S = CARS[key].shape, sc = TRAIL_SCALE;
  const spec = Object.assign({ R: S.wheel.r * sc, track: S.wheel.x * 2 * sc, wbF: S.wheel.zf * sc, wbR: S.wheel.zr * sc, L: S.L * sc, W: S.W * sc, H: (S.bodyH + S.cab.h) * sc * 0.9 }, TRUCK_SPECS[key]);
  const old = T.truck; T.truck = new Truck(spec);
  if (old) { T.truck.pos = old.pos.slice(); T.truck.q = old.q.slice(); }
  if (T.cm) { GFX.scene.remove(T.cm.root); T.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  T.cm = buildCarFor(key); T.cm.root.scale.setScalar(sc); GFX.scene.add(T.cm.root);
  addCarLights(T.cm);
  if (G.carMesh) G.carMesh.root.visible = false;
}
function trailReset() {
  const sp = T.map.spawn;
  T.truck.reset([sp.x, T.map.h(sp.x, sp.z) + T.truck.P.hcg + 0.4, sp.z], sp.yaw);
  T.prev = { pos: T.truck.pos.slice(), q: T.truck.q.slice() };
  T.cam = T.cam || { off: 0, pitch: 0.4, dist: 34 };
  T.camYaw = sp.yaw; T.acc = 0; T.time = 0; T.sessionFound = 0; T.winch = null; T.cable.visible = false;
  G.camT.set(sp.x, T.map.h(sp.x, sp.z), sp.z);
}
function trailStart() { trailReset(); setState('run'); $('gl').focus(); }
function trailApplyEnv(tod = G.opts.tod) {
  G.todCur = tod;
  applyLighting(T.map.B, tod, G.opts.weather); setWeatherFx(G.opts.weather, tod);
  AU.setEnv({ biome: T.map.def.biome, tod, weather: G.opts.weather });
  if (T.cm) T.cm.lights.forEach(l => { l.intensity = GFX.nightF * 3.4; });
  if (T.map.waterMat) T.map.waterMat.emissive.copy(GFX.scene.fog.color).multiplyScalar(0.18);
}
const TRAIL_WORLD = { h: (x, z) => T.map.h(x, z), n: (x, z) => T.map.n(x, z), surf: (x, z) => T.map.surf(x, z), water: (x, z) => T.map.water(x, z), trees: (x, z, r) => T.map.treesNear(x, z, r) };

/* ---------- per frame ---------- */
function trailFrame(dt) {
  const s = G.state, tr = T.truck;
  if (s === 'run') {
    T.acc += dt; let n = 0;
    while (T.acc >= DT && n < 12) {
      T.prev = { pos: tr.pos.slice(), q: tr.q.slice() };
      tr.step(DT, G.input, TRAIL_WORLD); trailAfterStep(); T.acc -= DT; n++;
    }
    if (n >= 12) T.acc = 0;
    T.time += dt;
  }
  // pose the truck between physics steps
  const a = clamp(T.acc / DT, 0, 1), pos = [lerp(T.prev.pos[0], tr.pos[0], a), lerp(T.prev.pos[1], tr.pos[1], a), lerp(T.prev.pos[2], tr.pos[2], a)];
  const cm = T.cm, sc = TRAIL_SCALE, P = tr.P;
  const qv = new THREE.Quaternion(tr.q[1], tr.q[2], tr.q[3], tr.q[0]);
  cm.root.quaternion.copy(qv);
  const off = new THREE.Vector3(0, -P.hcg, 0).applyQuaternion(qv);
  cm.root.position.set(pos[0] + off.x, pos[1] + off.y, pos[2] + off.z);
  // wheels ride on their own suspension
  tr.wheels.forEach((wh, i) => { const pv = cm.wheels[i].parent; pv.position.y = (wh.local[1] + P.hcg) / sc; cm.wheels[i].rotation.x = wh.ang; if (wh.front) pv.rotation.y = tr.steer; });
  cm.body.position.y = 0;
  cm.mHead.emissiveIntensity = GFX.nightF * 1.4; cm.mTail.emissiveIntensity = GFX.nightF * 0.9 + tr.brk * 1.2;
  cm.headGlow.forEach((sp, i) => { sp.material.opacity = GFX.nightF * (i === 2 ? 0.35 : 0.8); });
  cm.tailGlow.forEach(sp => { sp.material.opacity = GFX.nightF * 0.7 + tr.brk * 0.5; });
  // mirror into G.car so photo mode, dust and the HUD keep working
  G.car.x = pos[0]; G.car.y = pos[1] - P.hcg; G.car.z = pos[2]; const fw = tr.fwd(); G.car.yaw = Math.atan2(fw[0], fw[2]);
  // camera
  if (s === 'photo') updatePhotoCam(dt);
  else {
    const yaw = Math.atan2(fw[0], fw[2]);
    G.camYaw = T.camYaw;
    // on the title screen, slide the view so the truck sits beside the menu
    const wantOff = s === 'title' && window.innerWidth > 760 ? Math.round(Math.min(900, window.innerWidth * 0.66) / 2) : 0;
    if (wantOff !== (G.viewOff || 0)) { G.viewOff = wantOff; if (wantOff) GFX.cam.setViewOffset(window.innerWidth, window.innerHeight, -wantOff, 0, window.innerWidth, window.innerHeight); else GFX.cam.clearViewOffset(); }
    if (s === 'run' && tr.speed() > 1.2 && !T.dragging) T.camYaw = T.camYaw + wrapA(yaw - T.camYaw) * Math.min(1, dt * 1.4);
    const cy = T.camYaw + T.cam.off, cp = T.cam.pitch, d = T.cam.dist;
    G.camT.lerp(new THREE.Vector3(pos[0], pos[1] - P.hcg + 1.0, pos[2]), Math.min(1, dt * 6));
    const cam = GFX.cam, cx = G.camT.x - Math.sin(cy) * Math.cos(cp) * d, cz = G.camT.z - Math.cos(cy) * Math.cos(cp) * d;
    cam.position.set(cx, Math.max(G.camT.y + Math.sin(cp) * d, T.map.h(cx, cz) + 3), cz);
    cam.fov = 30; cam.updateProjectionMatrix(); cam.lookAt(G.camT);
    _v.set(pos[0], pos[1], pos[2]).project(cam); GFX.post.focus = damp(GFX.post.focus, clamp(_v.y * 0.5 + 0.5, 0.2, 0.8), 6, dt);
    GFX.post.strength = damp(GFX.post.strength, s === 'run' ? 0.75 : 0.6, 2, dt); GFX.post.width = damp(GFX.post.width, 0.2, 2, dt);
  }
  { const cd = s === 'photo' ? GFX.cam.position.distanceTo(G.photo.target) : GFX.cam.position.distanceTo(G.camT); GFX.scene.fog.near = Math.max(1, cd + GFX.fogN - 30); GFX.scene.fog.far = cd + GFX.fogF - 30; const fr = GFX.scene.fog.far + 15; if (Math.abs(GFX.cam.far - fr) > 1) { GFX.cam.far = fr; GFX.cam.updateProjectionMatrix(); } }
  // water ripples and flags
  if (T.map.waterGeo) { const g = T.map.waterGeo, arr = g.g.attributes.position.array; for (let k = 0; k < arr.length; k += 3) arr[k + 1] = g.base[k + 1] + Math.sin(g.base[k] * 0.5 + G.time * 1.8) * Math.sin(g.base[k + 2] * 0.45 - G.time * 1.2) * 0.06; g.g.attributes.position.needsUpdate = true; }
  T.map.flagMeshes.forEach((fm, i) => { const arr = fm.cloth.geometry.attributes.position.array, b = fm.base; for (let k = 0; k < arr.length; k += 3) { const u = b[k] / 1.6; arr[k + 2] = Math.sin(G.time * 5 + b[k] * 3 + i) * 0.18 * u; arr[k + 1] = b[k + 1] - u * 0.08 * Math.sin(G.time * 3 + i); } fm.cloth.geometry.attributes.position.needsUpdate = true; });
  // winch cable
  if (tr.winch) { const hook = new THREE.Vector3(0, -P.hcg + 0.9, P.L / 2).applyQuaternion(qv).add(new THREE.Vector3(...pos)), arr = T.cable.geometry.attributes.position.array; arr.set([hook.x, hook.y, hook.z, ...tr.winch.at]); T.cable.geometry.attributes.position.needsUpdate = true; T.cable.visible = true; }
  else T.cable.visible = false;
  if (s !== 'paused' && s !== 'photo') { updateDust(dt); }
  updateWeather(s === 'photo' || s === 'paused' ? 0 : dt, G.camT);
  updateSun(G.camT);
  // sound: a low, lazy engine; surfaces mapped to the rally set
  const sn = T.map.surfName(pos[0], pos[2]), audSurf = sn === 'mud' || sn === 'deep' ? 'mud' : sn === 'rock' || sn === 'slick' ? 'tarmac' : sn === 'grass' ? 'off' : 'gravel';
  const rpm = 850 + clamp(tr.omAvg * P.R / P.vmax, 0, 1.3) * 3000 + tr.thr * 500;
  AU.update({ rpm, throttle: s === 'run' ? tr.thr * 0.8 : 0, speed: s === 'run' ? tr.speed() : 0, surface: audSurf, grounded: tr.wheels.some(w => w.contact), slip: clamp(tr.slipAvg / 3, 0, 1), active: s === 'run', shift: false });
  trailHud(dt);
  renderFrame(G.time);
}
// after each physics step: flags, ruts, spray, thumps, bounds
function trailAfterStep() {
  const tr = T.truck, map = T.map, P = tr.P;
  // flags
  map.flags.forEach((f, i) => { if (!T.found.has(i) && Math.hypot(tr.pos[0] - f.x, tr.pos[2] - f.z) < 5.5) trailCollect(i); });
  // keep inside the map
  for (const k of [0, 2]) { if (tr.pos[k] > TSIZE - 12) tr.v[k] -= (tr.pos[k] - (TSIZE - 12)) * 0.5; if (tr.pos[k] < -TSIZE + 12) tr.v[k] += (-TSIZE + 12 - tr.pos[k]) * 0.5; }
  if (tr.pos[1] < -40) trailReset();
  T.step = (T.step || 0) + 1;
  // per wheel: ruts on soft ground, spray when spinning, dust when dry
  tr.wheels.forEach((wh, i) => {
    if (!wh.contact || !wh.cp) { T.rutLast[i] = null; return; }
    const sn = map.surfName(wh.cp[0], wh.cp[2]), soft = sn === 'mud' || sn === 'deep' || sn === 'sand' || sn === 'grass' || sn === 'dirt';
    if (soft && T.step % 4 === 0) trailRut(i, wh.cp, sn);
    const spin = Math.abs(wh.slip);
    if (T.step % 3 === 0) {
      if ((sn === 'mud' || sn === 'deep') && spin > 1.2) { _dc.set('#5a4532').multiplyScalar(lerp(1, 0.35, GFX.nightF)); for (let q = 0; q < 2; q++) emitDust(wh.cp[0], wh.cp[1] + 0.3, wh.cp[2], -tr.fwd()[0] * spin * 0.6 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, -tr.fwd()[2] * spin * 0.6 + (Math.random() - 0.5) * 2, 0.3, 1.0, 0.9, 0.6, _dc, 9); }
      else if ((sn === 'sand' || sn === 'dirt' || sn === 'gravel') && (tr.speed() > 3.5 || spin > 1.2) && i >= 2 && Math.random() < 0.45) { _dc.copy(col(map.B.dust || '#d9c8a5')).multiplyScalar(lerp(1, 0.3, GFX.nightF)); emitDust(wh.cp[0], wh.cp[1] + 0.3, wh.cp[2], (Math.random() - 0.5) * 1.5, 0.6 + Math.random(), (Math.random() - 0.5) * 1.5, 0.9, 4, 1.6, 0.25, _dc, 0); }
    }
    // a thump when a wheel hits its bump stop
    if (wh.c > P.travel && wh.cPrev <= P.travel) AU.thump(2.5 + Math.min(3, tr.v[1] < 0 ? -tr.v[1] : 1));
  });
  if (tr.inWater > 0.15 && tr.speed() > 1.5 && T.step % 4 === 0) splash(tr.pos[0], tr.pos[1] - P.hcg + tr.inWater, tr.pos[2], tr.v[0], tr.v[2], 3, clamp(tr.speed() / 6, 0.4, 1.2));
  if (tr.bodyHit > 2.5 && (T.lastBump || 0) < G.time - 0.3) { AU.bump(tr.bodyHit * 1.5); T.lastBump = G.time; }
  if (tr.treeHit > 1.5) { AU.bump(tr.treeHit * 2); tr.treeHit = 0; }
  if (tr.winch && tr.winch.done) trailWinch(false);
}
function trailRut(i, p, sn) {
  const last = T.rutLast[i]; if (!last) { T.rutLast[i] = p.slice(); return; }
  const dx = p[0] - last[0], dz = p[2] - last[2], L = Math.hypot(dx, dz); if (L < 0.5) return; if (L > 3) { T.rutLast[i] = p.slice(); return; }
  const w = (sn === 'mud' || sn === 'deep' ? 0.3 : 0.22), nx = -dz / L * w, nz = dx / L * w, y0 = last[1] + 0.035, y1 = p[1] + 0.035;
  const arr = T.ruts.geometry.attributes.position.array, o = T.rutNext * 18;
  arr.set([last[0] + nx, y0, last[2] + nz, last[0] - nx, y0, last[2] - nz, p[0] - nx, y1, p[2] - nz, last[0] + nx, y0, last[2] + nz, p[0] - nx, y1, p[2] - nz, p[0] + nx, y1, p[2] + nz], o);
  T.ruts.geometry.attributes.position.needsUpdate = true; T.rutNext = (T.rutNext + 1) % T.rutN; T.rutLast[i] = p.slice();
}
function trailCollect(i) {
  T.found.add(i); store.set('qg:flags:' + T.def.id, [...T.found]); T.sessionFound++;
  const f = T.map.flags[i]; trailFlagDone(i);
  popup(`Flag ${T.found.size} / ${T.map.flags.length} · ${f.name}`); AU.beep(1175, 0.2, 0.12); setTimeout(() => AU.beep(1568, 0.3, 0.1), 140);
  if (T.found.size === T.map.flags.length && T.sessionFound === T.map.flags.length) {
    const key = 'qg:flagsbest:' + T.def.id, best = store.get(key, null); if (best == null || T.time < best) store.set(key, T.time);
    showMsg(`All flags · ${fmtTime(T.time)}${best == null || T.time < best ? ' · best' : ''}`, 4);
  } else if (T.found.size === T.map.flags.length) showMsg('All flags found', 3);
}
function trailFlagDone(i, quiet) { const fm = T.map.flagMeshes[i]; if (!fm) return; fm.cloth.material.color.set('#d9b25a'); fm.cloth.material.emissive.set('#d9b25a'); fm.cloth.material.emissiveIntensity = 0.3; }
// winch: hook onto the nearest tree, rock or flagpole ahead
function trailWinch(on) {
  const tr = T.truck;
  if (!on) { tr.winch = null; if (T.whine) { try { T.whine.g.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.05); T.whine.o.stop(AU.ctx.currentTime + 0.2); } catch (e) { } T.whine = null; } return; }
  const fw = tr.fwd(), cands = [];
  for (const t of T.map.treesNear(tr.pos[0], tr.pos[2], 32)) cands.push([t.x, T.map.terrainAt(t.x, t.z) + 0.8, t.z]);
  T.map.obsHash.query(tr.pos[0], tr.pos[2], 32, []).forEach(() => { });
  for (const o of T.map.obs) if (o.t === 'rock' && o.r > 0.7 && Math.hypot(o.x - tr.pos[0], o.z - tr.pos[2]) < 32) cands.push([o.x, o.y0 + o.r * 0.7, o.z]);
  let best = null, bs = -1e9;
  for (const c of cands) { const dx = c[0] - tr.pos[0], dz = c[2] - tr.pos[2], d = Math.hypot(dx, dz); if (d < 4) continue; const ahead = (dx * fw[0] + dz * fw[2]) / d; const sc = ahead * 2 - d / 30; if (ahead > 0.2 && sc > bs) { bs = sc; best = c; } }
  if (!best) { showMsg('Nothing to winch to ahead', 1.4); return; }
  tr.winch = { at: best, F: 18000 };
  if (AU.ready) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 95; g.gain.value = 0; g.gain.setTargetAtTime(0.04, c.currentTime, 0.1); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; o.connect(lp); lp.connect(g); g.connect(AU.sfx); o.start(); T.whine = { o, g }; }
}

/* ---------- HUD: flags, compass, tilt gauge ---------- */
function trailHud(dt) {
  const tr = T.truck, tl = tr.tilt(), map = T.map;
  $('hudSpeed').textContent = String(Math.round(tr.speed() * 3.6));
  $('hudGear').textContent = (T.map.surfName(tr.pos[0], tr.pos[2]) || '') + (tr.winch ? ' · winching' : tr.slipAvg > 1.5 ? ' · wheelspin' : '');
  $('hudTime').textContent = fmtTime(T.time);
  $('tFlags').textContent = `${T.found.size} / ${map.flags.length}`;
  // nearest flag still to find, relative to where the camera looks
  let best = null, bd = 1e9; map.flags.forEach((f, i) => { if (T.found.has(i)) return; const d = Math.hypot(f.x - tr.pos[0], f.z - tr.pos[2]); if (d < bd) { bd = d; best = f; } });
  const cmp = $('tCompass');
  if (best) { const camYaw = Math.atan2(G.camT.x - GFX.cam.position.x, G.camT.z - GFX.cam.position.z), ang = Math.atan2(best.x - tr.pos[0], best.z - tr.pos[2]) - camYaw; cmp.style.transform = `rotate(${-ang}rad)`; $('tFlagName').textContent = `${best.name} · ${Math.round(bd)} m`; cmp.parentElement.hidden = false; }
  else { cmp.parentElement.hidden = true; }
  // tilt gauge: side view for pitch, rear view for roll, red near tipping
  $('tPitchIcon').style.transform = `rotate(${-tl.pitch}deg)`; $('tRollIcon').style.transform = `rotate(${tl.roll}deg)`;
  $('tPitch').textContent = `${Math.round(Math.abs(tl.pitch))}°`; $('tRoll').textContent = `${Math.round(Math.abs(tl.roll))}°`;
  $('tTilt').classList.toggle('warn', Math.abs(tl.roll) > 30 || Math.abs(tl.pitch) > 34);
  if (tl.upY < 0.35 && G.state === 'run') { if (!T.overT) T.overT = 0; T.overT += dt; if (T.overT > 1.2 && G.msgT <= 0) showMsg(G.touchUI ? 'On its side · tap Reset' : 'On its side · press T to recover', 0.6); } else T.overT = 0;
  if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) showMsg(''); }
}
function trailKey(e) {
  if (G.mode !== 'trail') return false;
  // R restarts from the map's start, T puts the truck back on its wheels where it is
  if (e.code === 'KeyR' && (G.state === 'run' || G.state === 'paused')) { trailWinch(false); trailStart(); return true; }
  if (e.code === 'KeyT' && G.state === 'run') { T.truck.recover(TRAIL_WORLD); T.prev = { pos: T.truck.pos.slice(), q: T.truck.q.slice() }; trailWinch(false); return true; }
  if (e.code === 'KeyE' && G.state === 'run') { trailWinch(!T.truck.winch); return true; }
  if (e.code === 'KeyC') { const ds = [22, 36, 54]; T.cam.dist = ds[(ds.indexOf(T.cam.dist) + 1) % ds.length] || 36; return true; }
  return false;
}

/* ---------- look around: drag to orbit, wheel to zoom ---------- */
{
  const cv = document.getElementById('gl'); let drag = null;
  cv.addEventListener('pointerdown', (e) => { if (G.mode !== 'trail' || G.state !== 'run' || e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY }; T.dragging = true; });
  window.addEventListener('pointermove', (e) => { if (!drag) return; T.cam.off -= (e.clientX - drag.x) * 0.006; T.cam.pitch = clamp(T.cam.pitch + (e.clientY - drag.y) * 0.004, 0.18, 1.3); drag = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointerup', () => { drag = null; T.dragging = false; });
  cv.addEventListener('wheel', (e) => { if (G.mode !== 'trail' || G.state === 'photo') return; e.preventDefault(); T.cam.dist = clamp(T.cam.dist * Math.exp(e.deltaY * 0.001), 12, 60); }, { passive: false });
}

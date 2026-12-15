/* ============================================================
   Garage: the car-select screen. A turntable render of the car (its own small renderer), the list of cars,
   and stat bars from the car's measured numbers (measureCar, with the current settings).
   ============================================================ */
const CS = { r: null, scene: null, cam: null, cm: null, key: null, raf: 0, last: 0, meas: null, measFor: '' };
function csMeasureAll() {
  // re-measure only when a physics or car setting changed
  const sig = JSON.stringify(TUNE_DEFS.filter(d => d.tab === 'physics' || d.tab === 'car').map(d => TUNE.v[d.id])) + CARS_BY_MODE.rally.filter(k => CARS[k].lab && CAMP.carUnlocked(k)).join(); // and which lab cars are out
  if (CS.meas && CS.measFor === sig) return CS.meas;
  const m = {}; for (const k of CARS_BY_MODE.rally) if (!CARS[k].lab || CAMP.carUnlocked(k)) m[k] = measureCar(k);
  CS.meas = m; CS.measFor = sig; return m;
}
// a turntable on its own canvas: renderer, scene with its lights and the disc, camera. The garage has one, so does
// the results screen's unlock preview (g9u_unlock)
function makeTurntable(cv) {
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.5, 80);
  scene.add(new THREE.HemisphereLight(0xf2ece0, 0x9c8a6a, 0.6));
  const sun = new THREE.DirectionalLight(0xfff1dc, 0.8); sun.position.set(5, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 30; sun.shadow.bias = -0.00045; sun.shadow.normalBias = .009; sun.shadow.radius = 4;
  scene.add(sun);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 0.12, 48), new THREE.MeshStandardMaterial({ color: '#cfc5b1', roughness: 1, flatShading: true }));
  disc.position.y = -0.06; disc.receiveShadow = true; scene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.32, 0.025, 4, 64), new THREE.MeshStandardMaterial({ color: '#2a2824', roughness: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  return { r, scene, cam };
}
// Softboxes for the garage. Bake the reflections once per turntable
// renderer. On the road the cars use the same sun and sky as the stage.
const ttStudios = new WeakMap();
function ttStudio(renderer) {
  if (ttStudios.has(renderer)) return ttStudios.get(renderer);
  const scene = new THREE.Scene(), plane = new THREE.PlaneGeometry(1, 1);
  const panel = (x,y,z,w,h,power) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(power*.98,power,power*1.04) });
    const card = new THREE.Mesh(plane, mat);
    card.position.set(x,y,z); card.lookAt(0,0,0); card.scale.set(w,h,1); scene.add(card);
  };
  panel(-3,5,-1, 2,8, 3.4); panel(1,5,4, 8,.72, 4.6);
  panel(5,2,0, 8,.57, 3); panel(-4,1,3, 7,.67, 1.7);
  panel(0,1,-5, 6,1.5, 1.6); panel(0,-3,0, 18,18,.065);
  const gen = new THREE.PMREMGenerator(renderer), env = gen.fromScene(scene).texture;
  gen.dispose(); plane.dispose(); scene.children.forEach(o => o.material.dispose());
  ttStudios.set(renderer,env);
  return env;
}
function ttFinish(cm, renderer) {
  if (!cm.shape || !RACE_NUMBERS[cm.shape.build]) return cm;
  cm.root.traverse(o => {
    if (!o.isMesh || !o.material.vertexColors || o.material.envMap || o.material.roughness > 0.55) return;
    o.material.envMap = ttStudio(renderer);
    o.material.envMapIntensity = o.material === cm.mGlass ? .58 : .37;
  });
  return cm;
}
// a car built for a turntable, and taken apart again
function ttCar(key, colors, renderer) { const cm = ttFinish(buildCarFor(key, colors), renderer); cm.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); return cm; }
function ttDispose(scene, cm) { if (!cm) return; scene.remove(cm.root); cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); }
function csInitRenderer() {
  if (CS.r) return;
  Object.assign(CS, makeTurntable($('csCv')));
}
function csResize() {
  const cv = $('csCv'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  CS.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); CS.r.setSize(w, h, false);
  CS.cam.aspect = w / h; CS.cam.updateProjectionMatrix();
  const d = w / h < 1.1 ? 17 : 14.5; CS.cam.position.set(0, d * 0.42, d); CS.cam.lookAt(0, 0.55, 0);
}
function csShow(key) {
  CS.key = key;
  const rot = CS.cm ? CS.cm.root.rotation.y : 0.6; ttDispose(CS.scene, CS.cm);
  CS.cm = ttFinish(buildCarFor(key, CAMP.colorsOf(key, CS.skin)), CS.r); CS.cm.root.rotation.y = rot; CS.scene.add(CS.cm.root);
  const c = CARS[key], open = CAMP.carUnlocked(key);
  $('csName').textContent = c.name; $('csRole').textContent = c.role + (CS.skin && CS.skin !== 'factory' ? ' · ' + SKINS[CS.skin].name : ''); $('csHomage').textContent = c.homage; $('csFeel').textContent = c.feel;
  for (const b of $('csList').children) { b.setAttribute('aria-selected', String(b.dataset.k === key)); }
  const pOpen = CAMP.skinUnlocked(CS.skin || 'factory'), how = !open ? CAMP.carHow(key) : pOpen ? '' : CAMP.skinHow(CS.skin);
  $('csPick').disabled = !!how; $('csPick').textContent = how ? `Locked · ${how}` : 'Drive this car';
  $('csLock').hidden = !how; $('csLock').setAttribute('aria-label', how ? 'Locked: ' + how : ''); // a padlock over the turning car: it can be looked at, not driven
  csBars(); csSkins();
}
// the paint jobs, in the order the campaign hands them out: every one can be looked at on the turntable, the locked ones under a padlock with how to earn them
function csSkins() {
  let box = $('csSkins'); if (!box) { box = el('div', 'csskins'); box.id = 'csSkins'; $('csNote').parentNode.insertBefore(box, $('csNote')); }
  box.innerHTML = ''; const k = CS.key, cur = CS.skin || CAMP.skinOf(k);
  const head = el('div', 'kicker', 'Paint'); const nm = el('span', 'csskn', ` · ${SKINS[cur].name}`); head.append(nm); box.append(head);
  const row = el('div', 'csskrow'); box.append(row);
  for (const sk of CAMP.skinOrder()) {
    const s = Object.assign({}, CARS[k].colors, SKINS[sk]), open = CAMP.skinUnlocked(sk), b = el('button', 'csskin' + (sk === cur ? ' on' : '') + (open ? '' : ' locked'));
    b.title = open ? SKINS[sk].name : `${SKINS[sk].name} · ${CAMP.skinHow(sk)}`; b.setAttribute('aria-label', b.title);
    b.style.background = `linear-gradient(135deg, ${s.body} 0 58%, ${s.stripe} 58% 100%)`;
    b.onmouseenter = () => { nm.textContent = ` · ${b.title}`; }; b.onmouseleave = () => { if (!G.touchUI) nm.textContent = ` · ${SKINS[CS.skin || cur].name}`; }; // on touch a tap's hint (how to unlock it) stays until the next tap
    b.onclick = () => { CS.skin = sk; csShow(k); };
    row.append(b);
  }
}
function csBars() {
  const M = csMeasureAll(), keys = CARS_BY_MODE.rally.filter(q => !CARS[q].lab), // a lab car is measured against the game's own cars
    k = CS.key, c = CARS[k], m = M[k], base = M.cuneo;
  const grip = (x) => (x.latG + x.latT) / 2, mx = (f) => Math.max(...keys.map(q => f(q)));
  const rows = [
    ['Power', `${Math.round(c.stats.hp)} hp`, c.stats.hp / mx(q => CARS[q].stats.hp), CARS.cuneo.stats.hp / mx(q => CARS[q].stats.hp)],
    ['Weight', `${c.stats.mass} kg`, c.stats.mass / mx(q => CARS[q].stats.mass), CARS.cuneo.stats.mass / mx(q => CARS[q].stats.mass)],
    ['Top speed', `${Math.round(m.top)} km/h`, m.top / mx(q => M[q].top), base.top / mx(q => M[q].top)],
    ['0–100', `${m.acc.toFixed(1)} s`, Math.min(...keys.map(q => M[q].acc)) / m.acc, Math.min(...keys.map(q => M[q].acc)) / base.acc],
    ['Grip', `${grip(m).toFixed(2)} g` + (m.latG < 0.3 ? ' · none on gravel' : ''), grip(m) / mx(q => grip(M[q])), grip(base) / mx(q => grip(M[q]))],
    ['Brakes', `${c.stats.brake} kN · 100–0 ${Math.round(m.brakeT)} m`, Math.min(...keys.map(q => M[q].brakeT)) / m.brakeT, Math.min(...keys.map(q => M[q].brakeT)) / base.brakeT],
    ['Handling', `${HANDLING[c.handling].name.split(',')[0]} · turn-in ${m.turnIn.toFixed(1)}°`, m.turnIn / mx(q => M[q].turnIn), base.turnIn / mx(q => M[q].turnIn)],
  ];
  const box = $('csBars'); box.innerHTML = '';
  for (const [label, val, f, fb] of rows) {
    const r = el('div', 'bar'); r.append(el('span', 'bl', label), el('span', 'bv', val));
    const t = el('div', 'bt'), i = document.createElement('i'), u = document.createElement('u');
    i.style.width = (clamp(f, 0.02, 1) * 100).toFixed(1) + '%'; u.style.left = (clamp(fb, 0, 1) * 100).toFixed(1) + '%';
    t.append(i); if (k !== 'cuneo') t.append(u); r.append(t); box.append(r);
  }
}
function csLoop(now) {
  if ($('carsel').hidden) { CS.raf = 0; return; }
  CS.raf = requestAnimationFrame(csLoop);
  const dt = Math.min(0.05, (now - (CS.last || now)) / 1000); CS.last = now;
  if (CS.cm) { CS.cm.root.rotation.y += dt * 0.5; CS.cm.wheels.forEach(w => { w.rotation.x += dt * 0.6; }); }
  const cv = $('csCv'); if (cv.width !== Math.round(cv.clientWidth * CS.r.getPixelRatio())) csResize();
  CS.r.render(CS.scene, CS.cam);
}
function openCarSel() {
  if (G.state !== 'title') return;
  csInitRenderer();
  const list = $('csList'); list.innerHTML = '';
  for (const k of CAMP.carOrder()) {
    const c = CARS[k], open = CAMP.carUnlocked(k), b = el('button', 'csrow' + (k === G.carKey ? ' cur' : '') + (open ? '' : ' locked')); b.dataset.k = k; b.setAttribute('role', 'option');
    const sw = el('span', 'sw'); for (const col of [c.colors.body, c.colors.stripe]) { const i = document.createElement('i'); i.style.background = open ? col : '#cfcac0'; sw.appendChild(i); }
    b.append(sw, el('b', null, c.name), el('small', null, open ? c.role : CAMP.carHow(k)));
    b.onclick = () => { CS.skin = CAMP.skinOf(k); csShow(k); }; b.ondblclick = () => csPick();
    list.appendChild(b);
  }
  $('carsel').hidden = false;
  CS.skin = CAMP.skinOf(G.carKey); csResize(); csShow(G.carKey);
  if (!CS.raf) { CS.last = 0; CS.raf = requestAnimationFrame(csLoop); }
  setTimeout(() => $('csPick').focus(), 30);
}
function closeCarSel() { $('carsel').hidden = true; renderTitle(); }
function csPick() { if (!CAMP.carUnlocked(CS.key) || !CAMP.skinUnlocked(CS.skin || 'factory')) return; G.sel.cars.rally = CS.key; G.sel.skins[CS.key] = CS.skin || 'factory'; saveSel(); setCar(CS.key); closeCarSel(); }
function csStep(d) { const ks = CAMP.carOrder(), i = ks.indexOf(CS.key), k = ks[(i + d + ks.length) % ks.length]; CS.skin = CAMP.skinOf(k); csShow(k); }
// keys while the garage is open; returns true when it used the key
function carselKey(e) {
  if ($('carsel').hidden) return false;
  if (e.code === 'Escape') closeCarSel();
  else if (e.code === 'Enter') csPick();
  else if (e.code === 'ArrowDown' || e.code === 'ArrowRight' || e.code === 'KeyS' || e.code === 'KeyD') csStep(1);
  else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'KeyW' || e.code === 'KeyA') csStep(-1);
  else return true;
  e.preventDefault(); return true;
}
function wireCarSel() {
  $('carBtn').onclick = openCarSel; $('csBack').onclick = closeCarSel; $('csPick').onclick = csPick;
  window.addEventListener('resize', () => { if (!$('carsel').hidden) csResize(); });
}

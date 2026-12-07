/* ============================================================
   The campaign as a little 3D world (every screen): a sea with an island per season, Summer to Florida, the stages
   on stone pedestals along a dotted road, a medal over each (medalSVG's drawing on its blue and red ribbon, the stage's number in the middle and its name round the rim; the disc gold, silver or bronze once won, white enamel until then; grey with a padlock while locked).
   It is built once into the game's own scene, far from any stage (WM_O), and on the title screen the camera looks
   at it instead of the stage, so it gets the same light and tilt-shift. Drag, scroll or the arrow keys move along
   it; a badge picks its stage. On a phone the panel with the
   stage's details is on the left half (landscape) or a sheet at the bottom (upright), and a finger drags the map.
   ============================================================ */
const WM_O = new THREE.Vector3(60000, 0, 0);
// a stage's medal before it is won (white enamel, the number in the season's colour) and while it is locked (grey stone), in MEDAL_METAL's order: light, mid, dark, the inner ring's line, the ink
const WM_ENAMEL = ['#ffffff', '#f7f3ea', '#d6cfbf', '#8f887a'], WM_LOCKED = ['#c4bfb4', '#a7a296', '#837d71', '#5e594f', '#ffffff'];
const WM_SEASON = {
  summer: { shield: '#e0982f', ground: ['#e2c98c', '#d8bd7a', '#d2c386', '#cbb06e'], beach: '#efe0b8', ped: '#d8c49a' },
  autumn: { shield: '#c8582c', ground: ['#8f7a45', '#a0703f', '#7d7348', '#9a6538'], beach: '#c9b58a', ped: '#b58a5a' },
  winter: { shield: '#2f86cf', ground: ['#f2f5f6', '#e9eef1', '#f7f8f8', '#e3eaee'], beach: '#d6e6ee', ped: '#dff2fb' },
  spring: { shield: '#4f9f52', ground: ['#9fc06e', '#93b765', '#a9c77a', '#8fae60'], beach: '#e3dbb0', ped: '#cfe3b0' },
  florida: { shield: '#159ca3', ground: ['#b8c77f', '#c7cd8c', '#a9bd75', '#d6cf9a'], beach: '#f0e3c0', ped: '#efe1bd' },
  desert: { shield: '#c98f3c', ground: ['#e2b77a', '#d9ab6c', '#e8c38a', '#d4a364'], beach: '#f0d8a8', ped: '#f0dcbc' },
  random: { shield: '#7a6a9e', ground: ['#b9b2a2', '#aea796'], beach: '#d8d1c2', ped: '#c9c2b2' },
};
const WMAP = {
  on: false, built: false, nodes: [], D: new THREE.Vector3(), T: new THREE.Vector3(), drag: null,
  want() { return G.state === 'title' && G.sel.tab === 'campaign'; },
  sync() { const w = this.want(); if (w && !this.on) this.enter(); else if (!w && this.on) this.leave(); else if (this.on) this.badges(); },
  /* ---------- the world ---------- */
  tutGone: () => CAMP.beaten(CAMPAIGN[0]), // the tutorial is done with: it stays in the settings (TUT.setting)
  layout() {
    const nodes = []; let x = 0, num = 0;
    nodes.push({ id: 'tutorial', season: SEASONS[0].key, n: 'T', x: -34, z: 20 * Math.sin(-1.25) }); // the stage before stage 1 (g9x_tutorial): not in CAMPAIGN; off the map once stage 1 is won (tutGone)
    SEASONS.forEach((S, si) => {
      const n = S.stages.length;
      S.stages.forEach((id, k) => nodes.push({ id, season: S.key, n: ++num, x: x + k * 34, z: 20 * Math.sin(k * 1.25 + si * 1.7) }));
      x += (n - 1) * 34 + 78;
    });
    nodes.push({ id: 'random', season: 'random', n: 0, x: x - 10, z: 0 });
    return nodes;
  },
  build() {
    const nodes = this.nodes = this.layout(), g = this.group = new THREE.Group(); g.position.copy(WM_O);
    const R = rngTools(mulberry32(2026)), b = new Batch(), bT = new Batch(); let into = b; // bT: the tutorial's stop and its road, which go
    const add = (proto, x, y, z, ry, sx, sy, sz, cl, vary, rx, rz) => into.add(proto, mkMat(x, y, z, ry, sx, sy, sz, rx || 0, rz || 0), col(cl), vary || 0, R.f);
    // which season's land a point is, and how high: the land hugs the road through each season's stops
    const segD = (px, pz, a, c) => { const dx = c.x - a.x, dz = c.z - a.z, L2 = dx * dx + dz * dz || 1, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / L2, 0, 1); return Math.hypot(px - a.x - t * dx, pz - a.z - t * dz); };
    const groups = {}; for (const n of nodes) (groups[n.season] = groups[n.season] || []).push(n);
    const land = (px, pz, gone) => { // gone: without the tutorial's stop, which only shapes the land west of CUT
      let best = null, bh = -9;
      for (const k in groups) {
        const ns = gone && k === SEASONS[0].key ? groups[k].slice(1) : groups[k]; let d = 1e9; for (let i = 0; i < ns.length; i++) d = Math.min(d, i ? segD(px, pz, ns[i - 1], ns[i]) : Math.hypot(px - ns[0].x, pz - ns[0].z));
        const r = (k === 'random' ? 18 : 34) + fbm(px / 40, pz / 40, 7, 2) * 12, h = (r - d) / 9;
        if (h > bh) { bh = h; best = k; }
      }
      return { k: best, h: bh > 0 ? Math.min(1, bh) * (2.2 + Math.max(0, fbm(px / 55, pz / 55, 3, 3)) * 7) + (bh > 1 ? 0 : 0) - 0.6 : -2.5 + bh * 0.4 };
    };
    this.land = land;
    // terrain: one flat-shaded sheet over the whole map, coloured by season and height; the sea is a faceted plane
    const x0 = nodes[0].x - 70, x1 = nodes[nodes.length - 1].x + 70, z0 = -80, z1 = 80, CS = 4, nx = Math.ceil((x1 - x0) / CS), nz = Math.ceil((z1 - z0) / CS);
    // in two pieces at CUT: the western one twice, with the tutorial's land and without it
    const iCut = Math.round((48 - x0) / CS), c0 = new THREE.Color();
    const sheet = (i0, i1, gone) => {
    const H = [], K = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const L = i < i0 || i > i1 ? { h: 0, k: '' } : land(x0 + i * CS, z0 + j * CS, gone); H.push(L.h); K.push(L.k); }
    const pos = [], cols = [];
    const vc = (i, j) => { const id = j * (nx + 1) + i, h = H[id], S = WM_SEASON[K[id]] || WM_SEASON.random; if (h < 0.35) c0.copy(col(S.beach)); else { const p = S.ground, f = (fbm((x0 + i * CS) / 30, (z0 + j * CS) / 30, 11, 2) * 0.5 + 0.5) * (p.length - 1); c0.copy(col(p[Math.floor(f)])).lerp(col(p[Math.min(p.length - 1, Math.floor(f) + 1)]), f % 1); } return [x0 + i * CS, h, z0 + j * CS, c0.r, c0.g, c0.b]; };
    for (let j = 0; j < nz; j++) for (let i = i0; i < i1; i++) {
      const a = vc(i, j), bq = vc(i + 1, j), c = vc(i + 1, j + 1), d = vc(i, j + 1);
      if (Math.max(a[1], bq[1], c[1], d[1]) < -0.2) continue;
      for (const v of [a, c, bq, a, d, c]) { pos.push(v[0], v[1], v[2]); cols.push(v[3], v[4], v[5]); }
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, MAT.vc); terrain.receiveShadow = true; g.add(terrain); return terrain;
    };
    sheet(iCut, nx); this.landT = sheet(0, iCut); this.landN = sheet(0, iCut, true);
    const sg = new THREE.PlaneGeometry(x1 - x0 + 900, 700, 70, 30); sg.rotateX(-Math.PI / 2); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, (hash2(i, 7, 3) - 0.5) * 0.5); } sg.computeVertexNormals();
    const sea = new THREE.Mesh(sg, new THREE.MeshPhongMaterial({ color: '#3f6f9e', specular: '#7fa8c8', shininess: 30, flatShading: true })); sea.position.set((x0 + x1) / 2, -0.4, 0); sea.receiveShadow = true; g.add(sea);
    const hAt = (x, z) => land(x, z).h;
    // the dotted road from stop to stop, over land and sea alike
    const P2 = nodes.map(n => [n.x, n.z]), dots = [];
    for (let k = 0; k < P2.length - 1; k++) {
      const p0 = P2[Math.max(0, k - 1)], p1 = P2[k], p2 = P2[k + 1], p3 = P2[Math.min(P2.length - 1, k + 2)];
      for (let t = 0; t < 1; t += 0.02) {
        const cr = (a, b2, c2, d2) => 0.5 * ((2 * b2) + (-a + c2) * t + (2 * a - 5 * b2 + 4 * c2 - d2) * t * t + (-a + 3 * b2 - 3 * c2 + d2) * t * t * t);
        const x = cr(p0[0], p1[0], p2[0], p3[0]), z = cr(p0[1], p1[1], p2[1], p3[1]);
        if (dots.length && Math.hypot(x - dots[dots.length - 1][0], z - dots[dots.length - 1][1]) < 3.4) continue;
        if (nodes.some(n => Math.hypot(n.x - x, n.z - z) < 6.5)) continue;
        dots.push([x, z, k]);
      }
    }
    for (const [x, z, k] of dots) { into = k ? b : bT; add(P.cyl8, x, Math.max(hAt(x, z), -0.25) + 0.05, z, 0, 0.6, 0.18, 0.6, '#f6f4ee'); }
    this.dots = dots;
    // pedestals: a block of the season's stone under each stop, a small flag on it
    for (const n of nodes) {
      const S = WM_SEASON[n.season], y = Math.max(hAt(n.x, n.z), -0.3); into = n.id === 'tutorial' ? bT : b;
      add(P.cyl8, n.x, y - 1, n.z, 0.3, 4.6, 2.4, 4.6, S.ped, 0.04); add(P.cyl8, n.x, y + 1.35, n.z, 0.1, 4.0, 0.25, 4.0, S.ped, 0.02);
      n.y = y + 1.6;
    }
    into = b;
    // what grows and stands on each island; nothing on the road or the pedestals
    const free = (x, z, r) => !nodes.some(n => Math.hypot(n.x - x, n.z - z) < r + 6) && !dots.some(d => Math.hypot(d[0] - x, d[1] - z) < r + 1.5);
    const tree = (x, z, s, cl) => { const y = hAt(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.3 * s, 2 * s, 0.3 * s, '#7a6a55'); add(P.ico, x, y + 2.6 * s, z, R.f() * 3, 1.7 * s, 1.5 * s, 1.7 * s, cl, 0.08); };
    const pine = (x, z, s, snow) => { const y = hAt(x, z); add(P.cyl5, x, y - 0.2, z, 0, 0.25 * s, 1 * s, 0.25 * s, '#6a5a4a'); add(P.cone6, x, y + 0.6 * s, z, R.f(), 1.6 * s, 3.4 * s, 1.6 * s, R.pick(['#3f5f55', '#4c675d']), 0.05); if (snow) add(P.cone6, x, y + 2.6 * s, z, R.f(), 0.8 * s, 1.5 * s, 0.8 * s, '#ffffff'); };
    const palm = (x, z, s) => { const y = hAt(x, z), lean = R.range(-0.3, 0.3); add(P.cyl5, x, y - 0.2, z, 0, 0.22 * s, 4.4 * s, 0.22 * s, '#a08a6e', 0, lean); const tx = x - Math.sin(lean) * 4.3 * s, ty = y + 4.1 * s; for (let f = 0; f < 6; f++) { const a = f / 6 * TAU; add(P.box, tx + Math.sin(a) * 1.1 * s, ty, z + Math.cos(a) * 1.1 * s, a, 0.6 * s, 0.1, 2.4 * s, '#5f9a5a', 0.08, 0.35); } };
    const house = (x, z, w, d, wall, roof) => { const y = hAt(x, z) - 0.2, ry = R.f() * TAU; add(P.box, x, y, z, ry, w, 2.6, d, wall, 0.03); into.add(P.roof, mkMat(x, y + 2.6, z, ry, w * 1.1, 1.6, d * 1.1), col(roof)); };
    for (let q = 0; q < 2600; q++) {
      const x = R.range(x0 + 10, x1 - 10), z = R.range(z0 + 6, z1 - 6), L = land(x, z); if (L.h < 0.6 || !free(x, z, 1.5)) { if (L.h < -1 && L.h > -2.4 && L.k === 'winter' && R.chance(0.08)) add(P.cyl8, x, -0.35, z, R.f() * 3, R.range(1.5, 4), 0.3, R.range(1.5, 4), '#eef6fa'); continue; }
      into = L.k === SEASONS[0].key && x < 48 && L.h - land(x, z, true).h > 0.1 ? bT : b; // on the tutorial's land: goes with it
      const r = R.f();
      if (L.k === 'summer') { if (r < 0.45) tree(x, z, R.range(0.6, 0.9), R.pick(['#8a956a', '#97a07a', '#7c885e'])); else if (r < 0.62) { const y = hAt(x, z); add(P.cone6, x, y, z, 0, 0.5, 4, 0.5, '#5f6c4e'); } else if (r < 0.66) house(x, z, 4, 3.5, '#f1eadb', '#bd8062'); else if (r < 0.8) add(P.box, x, hAt(x, z), z, 0.2, 0.4, 0.5, 5, '#6f7a45'); }
      else if (L.k === 'autumn') { if (r < 0.6) tree(x, z, R.range(0.6, 1), R.pick(['#c47b44', '#d2a04c', '#aa5b37', '#b98840'])); else if (r < 0.65) house(x, z, 4.5, 3.5, '#a6574a', '#5f5b58'); else if (r < 0.75) add(P.hay, x, hAt(x, z), z, R.f() * 3, 1, 1, 1, '#cfb070'); }
      else if (L.k === 'winter') { if (r < 0.62) pine(x, z, R.range(0.7, 1.1), true); else if (r < 0.66) house(x, z, 4, 3.5, '#a6574a', '#f2f4f4'); }
      else if (L.k === 'spring') { if (r < 0.35) tree(x, z, R.range(0.6, 0.9), R.pick(['#f2b8c8', '#f6d0dc', '#fff2f6'])); else if (r < 0.65) tree(x, z, R.range(0.6, 0.9), R.pick(['#7fa65e', '#8fb36a'])); }
      else if (L.k === 'desert') { if (r < 0.08) palm(x, z, R.range(0.7, 1)); else if (r < 0.2) { const y = hAt(x, z); add(P.ico, x, y - 0.4, z, R.f() * 3, R.range(2, 4), R.range(0.8, 1.6), R.range(3, 6), R.pick(['#e8c38a', '#d9ab6c']), 0.04); } else if (r < 0.23) house(x, z, 3.5, 3.5, '#d8b484', '#c9a070'); }
      else if (L.k === 'florida') { if (r < 0.45) palm(x, z, R.range(0.7, 1)); else if (r < 0.55) house(x, z, 3.5, 3.5, R.pick(['#f0a98c', '#8fd3c6', '#f3d36b']), '#f4f1ea'); }
    }
    into = b;
    // a landmark at a few stops: the racetrack, the works chimney, a ship
    const at = (id) => nodes.find(n => n.id === id);
    { const n = at('quiet-park'); if (n) for (let a = 0; a < TAU; a += TAU / 40) { const x = n.x + Math.cos(a) * 13, z = n.z + 16 + Math.sin(a) * 7; add(P.box, x, hAt(x, z) + 0.05, z, -a, 1.4, 0.12, 2.4, '#55575a'); } }
    { const n = at('iron-works'); if (n) { const x = n.x + 9, z = n.z - 14, y = hAt(x, z); add(P.cyl8, x, y, z, 0, 1.1, 14, 1.1, '#8c5a44'); add(P.box, x - 5, y, z + 2, 0.2, 7, 4, 9, '#b9ae98'); } }
    { const n = at('everglades'); if (n) for (let k = 0; k < 3; k++) { const x = n.x - 12 + k * 4, z = n.z + 22; add(P.box, x, -0.35, z, 1.2 + k, 0.8, 0.35, 3, '#4a5233'); } }
    for (const n of nodes.filter(q => q.season === 'florida')) { const x = n.x, z = n.z - 40; add(P.box, x, -1.4, z, Math.PI / 2, 4, 3.2, 26, '#8e979c'); add(P.box, x, 1.8, z, Math.PI / 2, 2.6, 3, 6, '#8e979c'); }
    const props = new THREE.Mesh(b.geometry(), MAT.vc); props.castShadow = true; props.receiveShadow = true; g.add(props);
    this.tutMesh = new THREE.Mesh(bT.geometry(), MAT.vc); this.tutMesh.castShadow = this.tutMesh.receiveShadow = true; g.add(this.tutMesh);
    g.visible = false; GFX.scene.add(g); this.built = true;
    // the badges: one HTML shield per stop, positioned each frame
    const box = document.createElement('div'); box.id = 'wmBadges'; box.hidden = true; $('ui').appendChild(box); this.box = box;
    for (const n of nodes) {
      const e = document.createElement('button'); e.className = 'wbadge'; e.dataset.id = n.id; n.el = e;
      e.onclick = (ev) => { ev.stopPropagation(); if (this.moved) return; this.pick(n.id); };
      box.appendChild(e);
    }
    // move along the map: drag, wheel, arrow keys
    const cv = $('gl'), grab = (e) => { this.moved = false; if (!this.on || !e.isPrimary) return; this.drag = { x: e.clientX, y: e.clientY, dx: this.D.x, dz: this.D.z }; };
    cv.addEventListener('pointerdown', grab); box.addEventListener('pointerdown', grab); // a drag can start on a badge too: the badges cover much of a phone's map
    window.addEventListener('pointermove', (e) => { if (!this.on || !this.drag || !e.isPrimary) return; if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 8) this.moved = true; const k = this.mpp(); this.D.x = this.drag.dx - (e.clientX - this.drag.x) * k; this.D.z = this.drag.dz - (e.clientY - this.drag.y) * k * 1.3; this.clampD(); });
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, (e) => { if (e.isPrimary) this.drag = null; });
    cv.addEventListener('wheel', (e) => { if (!this.on) return; this.D.x += (e.deltaX + e.deltaY) * this.mpp() * 0.8; this.clampD(); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.on || !$('carsel').hidden || !$('settings').hidden || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
      const ids = nodes.map(n => n.id).filter(id => CAMP.unlocked(id) && !(id === 'tutorial' && this.tutGone())), i = ids.indexOf(G.sel.stageId), j = clamp(i + (e.code === 'ArrowRight' ? 1 : -1), 0, ids.length - 1);
      if (ids[j] && ids[j] !== G.sel.stageId) this.pick(ids[j]); e.preventDefault(); e.stopPropagation();
    }, true);
  },
  small(w, h) { return w <= 900 || h <= 520; },
  upright(w, h) { return w <= 760 && h > 520; },
  // how far the map's middle sits right of and above the screen's (px), so it is in the middle of what the panel leaves free
  offset(w, h) {
    if (this.upright(w, h)) { const a = $('title').querySelector('.tlist').getBoundingClientRect().bottom, b = $('title').querySelector('.tdetail').getBoundingClientRect().top; return [0, Math.round((h - a - b) / 2)]; }
    return [Math.round((this.small(w, h) ? w * 0.46 : clamp(w * 0.4, 410, 500)) / 2), 0];
  },
  mpp() { return (2 * Math.tan(THREE.MathUtils.degToRad(GFX.cam.fov / 2)) * this.dist) / Math.max(1, window.innerHeight); }, // metres per pixel at the focus
  clampD() { this.D.x = clamp(this.D.x, this.nodes[this.tutGone() ? 1 : 0].x - 30, this.nodes[this.nodes.length - 1].x + 30); this.D.z = clamp(this.D.z, -40, 40); },
  focus(id) { const n = this.nodes.find(q => q.id === id); if (n) { const sm = this.small(window.innerWidth, window.innerHeight); this.D.set(n.x + (sm ? 8 : 18), 0, n.z * (sm ? 1 : 0.6)); this.clampD(); } },
  pick(id) {
    if (!CAMP.unlocked(id)) { const i = CAMPAIGN.indexOf(id), prev = i > 0 ? STAGE_BY_ID[CAMPAIGN[i - 1]].name : null; CAMP.note(id === 'random' ? 'Beat every stage to open the random stage.' : `Locked: get bronze on ${prev} first.`); this.flash(id); return; }
    if (G.sel.stageId === id) return; pickStage(id, id === 'random' ? randomSeed() : undefined);
  },
  flash(id) { const n = this.nodes.find(q => q.id === id); if (!n) return; n.el.classList.remove('shake'); void n.el.offsetWidth; n.el.classList.add('shake'); },
  /* ---------- in and out ---------- */
  look() { const tod = G.sel.set.tod === 'sig' ? 0.25 : G.sel.set.tod; applyLighting(Object.assign({}, BIOMES.sierra, { light: null }), tod, 'clear'); /* the shared keys alone, not Sierra's stage light; at the hour picked in Settings, else between day and golden */ setWeatherFx('clear', tod); this.stFor = G.st; this.todFor = G.sel.set.tod; },
  enter() {
    if (!this.built) this.build();
    this.on = true; this.group.visible = true; this.box.hidden = false; document.body.classList.add('wmap');
    this.focus(G.sel.stageId); this.T.copy(this.D); this.look(); this.badges();
    if (G.sel.stageId === 'tutorial' && this.tutGone()) setTimeout(() => { if (this.on && G.sel.stageId === 'tutorial' && !WIPE.busy) pickStage(CAMPAIGN[0]); }, 0); // back from the tutorial, which isn't on the map
  },
  leave() {
    this.on = false; this.group.visible = false; this.box.hidden = true; document.body.classList.remove('wmap');
    if (G.W) G.W.group.visible = true; if (G.carMesh) G.carMesh.root.visible = true; if (GFX.blob) GFX.blob.visible = true;
    applyEnv();
  },
  // medals: medalSVG's medal (g_game) on its blue and red ribbon, the stage's name round the rim and the stage's number in
  // the middle. The disc is gold, silver or bronze once you have that medal on the stage, white enamel with the number in
  // the season's colour until then, grey with a padlock while locked; the next stop bounces
  badges() {
    const cur = CAMP.current(); this.tutMesh.visible = this.landT.visible = !(this.landN.visible = this.tutGone());
    for (const n of this.nodes) {
      const open = CAMP.unlocked(n.id), md = n.id === 'random' ? null : CAMP.medal(n.id), S = WM_SEASON[n.season];
      const name = n.id === 'random' ? 'Random stage' : STAGE_BY_ID[n.id].name, sel = G.sel.stageId === n.id;
      const key = [open, md, sel, n.id === cur].join(); if (n.key === key) continue; n.key = key;
      n.el.className = 'wbadge' + (open ? '' : ' locked') + (sel ? ' sel' : '') + (n.id === cur && open && !md ? ' cur' : '') + (md ? ' won' : '');
      n.el.setAttribute('aria-label', `${name}${open ? (md ? ', ' + md : '') : ', locked'}`);
      n.el.innerHTML = medalSVG(md || 'gold', { metal: md ? null : open ? WM_ENAMEL.concat(S.shield) : WM_LOCKED, label: n.id === 'random' ? '?' : n.n, name, lock: !open, cls: 'wsh' })
        + `<span class="wname">${name}${md ? ' · ' + md : ''}</span>`;
    }
  },
  // each frame on the title screen: the camera glides to its target, the world stays hidden, the badges follow
  update(dt) {
    if (G.W && G.W.group.visible) G.W.group.visible = false; if (G.carMesh) G.carMesh.root.visible = false; if (GFX.blob) GFX.blob.visible = false;
    if (this.stFor !== G.st || this.todFor !== G.sel.set.tod) this.look(); // a new stage, or the hour changed in Settings: at once
    this.T.x = damp(this.T.x, this.D.x, 4, dt); this.T.z = damp(this.T.z, this.D.z, 4, dt);
    const cam = GFX.cam, tx = WM_O.x + this.T.x, tz = WM_O.z + this.T.z, zk = this.small(window.innerWidth, window.innerHeight) ? clamp(window.innerHeight / 480, 0.7, 1) : 1; this.dist = 300 * zk; // a phone on its side: closer, or the medals overlap
    cam.fov = 30; cam.position.set(tx, 225 * zk, tz + 198 * zk); cam.updateProjectionMatrix(); cam.lookAt(tx, 0, tz);
    G.camT.set(tx, 0, tz);
    cam.updateMatrixWorld(); const W2 = window.innerWidth, H2 = window.innerHeight, v = _wmv;
    for (const n of this.nodes) {
      v.set(WM_O.x + n.x, n.y + 6, WM_O.z + n.z).project(cam);
      const show = !(n.id === 'tutorial' && !this.tutMesh.visible) && v.z < 1 && v.x > -1.2 && v.x < 1.2 && v.y > -1.2 && v.y < 1.2; n.el.hidden = !show;
      if (show) n.el.style.transform = `translate(${((v.x + 1) / 2 * W2).toFixed(1)}px,${((1 - v.y) / 2 * H2).toFixed(1)}px) translate(-50%,-100%)`;
    }
  },
};
const _wmv = new THREE.Vector3();

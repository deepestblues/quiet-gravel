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
  plaque: { ground: ['#e2c98c', '#d8bd7a', '#d2c386', '#cbb06e'], beach: '#efe0b8' }, // summer's: it stands on the summer island
};
/* The gold plaque (WMAP.plaque): on the summer island just below the first stage, an upright sandstone stone
   on a pedestal like the stages', all in the Solid Gold paint's gold, round a wooden board where everyone who has the
   paint has a gold tag riveted on, the name engraved in black (server/src/plaque.js; your own too once you have it), in
   a grid that fills up as they are won. The arrow keys reach it from the first stage as if it were one more stop, a click on it goes there too, and
   there the camera comes round in front of it and reads it straight on (dist m away, look rad above its face). Its own bit of land (groups.plaque) keeps it on the
   island once the tutorial's stop goes */
const WM_PLQ = { x: 0, z: 21, W: 8, H: 5.6, lean: 0.06, frame: 0.32, frameD: 0.28, zoom: 0.125, dist: 25, look: 0.1, every: 300e3, grids: [[5, 9], [6, 11], [7, 13], [8, 15], [10, 19], [12, 23]] };
const WMAP = {
  on: false, built: false, nodes: [], D: new THREE.Vector3(), T: new THREE.Vector3(), drag: null, at: null, zoom: 1, pl: { names: [], t: -1e12, me: null, busy: false },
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
    groups.plaque = [{ x: WM_PLQ.x, z: WM_PLQ.z }];
    const land = (px, pz, gone) => { // gone: without the tutorial's stop, which only shapes the land west of CUT
      let best = null, bh = -9;
      for (const k in groups) {
        const ns = gone && k === SEASONS[0].key ? groups[k].slice(1) : groups[k]; let d = 1e9; for (let i = 0; i < ns.length; i++) d = Math.min(d, i ? segD(px, pz, ns[i - 1], ns[i]) : Math.hypot(px - ns[0].x, pz - ns[0].z));
        const r = (k === 'random' ? 18 : k === 'plaque' ? 13 : 34) + fbm(px / 40, pz / 40, 7, 2) * 12, h = (r - d) / 9;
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
      const x = R.range(x0 + 10, x1 - 10), z = R.range(z0 + 6, z1 - 6), L = land(x, z); if (L.h < 0.6 || !free(x, z, 1.5) || Math.hypot(x - WM_PLQ.x, (z - WM_PLQ.z) * 1.2) < 9) { if (L.h < -1 && L.h > -2.4 && L.k === 'winter' && R.chance(0.08)) add(P.cyl8, x, -0.35, z, R.f() * 3, R.range(1.5, 4), 0.3, R.range(1.5, 4), '#eef6fa'); continue; }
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
    this.plaqueBuild(g, b, hAt);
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
    const cv = $('gl'), grab = (e) => { this.moved = false; if (!this.on || !e.isPrimary) return; this.drag = { x: e.clientX, y: e.clientY, dx: this.D.x, dz: this.D.z, k: this.mpp() }; }; // k: the scale it started at (leaving the plaque zooms out under the finger)
    cv.addEventListener('pointerdown', grab); box.addEventListener('pointerdown', grab); // a drag can start on a badge too: the badges cover much of a phone's map
    window.addEventListener('pointermove', (e) => { if (!this.on || !this.drag || !e.isPrimary) return; if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 8) this.moved = true; const k = this.drag.k; this.D.x = this.drag.dx - (e.clientX - this.drag.x) * k; this.D.z = this.drag.dz - (e.clientY - this.drag.y) * k * 1.3; this.clampD(); });
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, (e) => { if (e.isPrimary) this.drag = null; });
    cv.addEventListener('click', (e) => { if (this.on && !this.moved && this.plaqueHit(e)) this.pick('plaque'); });
    cv.addEventListener('pointermove', (e) => { if (!this.on || this.drag || e.pointerType !== 'mouse') return; const h = this.plaqueHit(e); if (h !== this.hover) { this.hover = h; cv.style.cursor = h ? 'pointer' : ''; } });
    cv.addEventListener('wheel', (e) => { if (!this.on) return; this.D.x += (e.deltaX + e.deltaY) * this.mpp() * 0.8; this.clampD(); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.on || !$('carsel').hidden || !$('settings').hidden || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
      if (e.code === 'Escape' && this.at === 'plaque') { this.focus(G.sel.stageId); e.preventDefault(); e.stopPropagation(); return; } // back to the map
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
      const ids = nodes.map(n => n.id).filter(id => CAMP.unlocked(id) && !(id === 'tutorial' && this.tutGone())); ids.splice(ids.indexOf(CAMPAIGN[0]), 0, 'plaque'); // the plaque is one more stop, right before the first stage
      const i = ids.indexOf(this.at === 'plaque' ? 'plaque' : G.sel.stageId), j = clamp(i + (e.code === 'ArrowRight' ? 1 : -1), 0, ids.length - 1);
      if (ids[j] && j !== i) this.pick(ids[j]); e.preventDefault(); e.stopPropagation();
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
  clampD() { this.D.x = clamp(this.D.x, Math.min(WM_PLQ.x, this.nodes[this.tutGone() ? 1 : 0].x - 30), this.nodes[this.nodes.length - 1].x + 30); this.D.z = clamp(this.D.z, -40, 40); },
  focus(id) { if (id === 'plaque') { this.at = 'plaque'; this.D.copy(this.plaqueD()); return; } this.at = null; const n = this.nodes.find(q => q.id === id); if (n) { const sm = this.small(window.innerWidth, window.innerHeight); this.D.set(n.x + (sm ? 8 : 18), 0, n.z * (sm ? 1 : 0.6)); this.clampD(); } },
  pick(id) {
    if (id === 'plaque') { this.focus('plaque'); this.plaqueSync(); return; }
    if (this.at && G.sel.stageId === id) { this.focus(id); return; } // back from the plaque to the stage already picked
    if (!CAMP.unlocked(id)) { const i = CAMPAIGN.indexOf(id), prev = i > 0 ? STAGE_BY_ID[CAMPAIGN[i - 1]].name : null; CAMP.note(id === 'random' ? 'Beat every stage to open the random stage.' : `Locked: get bronze on ${prev} first.`); this.flash(id); return; }
    if (G.sel.stageId === id) return; pickStage(id, id === 'random' ? randomSeed() : undefined);
  },
  flash(id) { const n = this.nodes.find(q => q.id === id); if (!n) return; n.el.classList.remove('shake'); void n.el.offsetWidth; n.el.classList.add('shake'); },
  /* ---------- in and out ---------- */
  look() { const tod = G.sel.set.tod === 'sig' ? 0.25 : G.sel.set.tod; applyLighting(Object.assign({}, BIOMES.sierra, { light: null }), tod, 'clear'); /* the shared keys alone, not Sierra's stage light; at the hour picked in Settings, else between day and golden */ setWeatherFx('clear', tod); this.stFor = G.st; this.todFor = G.sel.set.tod; },
  enter() {
    if (!this.built) this.build();
    this.on = true; this.group.visible = true; this.box.hidden = false; document.body.classList.add('wmap');
    this.focus(G.sel.stageId); this.T.copy(this.D); this.zoom = 1; this.look(); this.badges();
    if (G.sel.stageId === 'tutorial' && this.tutGone()) setTimeout(() => { if (this.on && G.sel.stageId === 'tutorial' && !WIPE.busy) pickStage(CAMPAIGN[0]); }, 0); // back from the tutorial, which isn't on the map
  },
  leave() {
    this.on = false; this.group.visible = false; this.box.hidden = true; document.body.classList.remove('wmap', 'wplq'); this.at = null;
    if (G.W) G.W.group.visible = true; if (G.carMesh) G.carMesh.root.visible = true; if (GFX.blob) GFX.blob.visible = true;
    applyEnv();
  },
  // medals: medalSVG's medal (g_game) on its blue and red ribbon, the stage's name round the rim and the stage's number in
  // the middle. The disc is gold, silver or bronze once you have that medal on the stage, white enamel with the number in
  // the season's colour until then, grey with a padlock while locked; the next stop bounces
  badges() {
    this.plaqueSync();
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
    if (this.at === 'plaque' && Math.hypot(this.D.x - this.plaqueD().x, this.D.z - this.plaqueD().z) > 12) this.at = null; // dragged or scrolled away from it
    document.body.classList.toggle('wplq', this.at === 'plaque'); // the stage's leaderboard steps aside while you read it
    this.T.x = damp(this.T.x, this.D.x, 4, dt); this.T.z = damp(this.T.z, this.D.z, 4, dt); this.zoom = damp(this.zoom, this.at === 'plaque' ? WM_PLQ.zoom : 1, 3.5, dt);
    const cam = GFX.cam, tx = WM_O.x + this.T.x, tz = WM_O.z + this.T.z, zk = (this.small(window.innerWidth, window.innerHeight) ? clamp(window.innerHeight / 480, 0.7, 1) : 1) * this.zoom; this.dist = 300 * zk; // a phone on its side: closer, or the medals overlap
    cam.fov = 30; cam.position.set(tx, 225 * zk, tz + 198 * zk); _wml.set(tx, 0, tz);
    // at the plaque the camera swings round in front of the board and looks at it straight on (pf: 0 on the map, 1 there)
    this.pf = damp(this.pf || 0, this.at === 'plaque' ? 1 : 0, 3, dt);
    if (this.pf > 0.001 && this.plq) {
      const e = this.pf * this.pf * (3 - 2 * this.pf), m = this.plq.mid, a = WM_PLQ.lean + WM_PLQ.look, d = WM_PLQ.dist * zk / this.zoom;
      _wmp.set(WM_O.x + m.x, m.y, WM_O.z + m.z); cam.position.lerp(_wmv.set(_wmp.x, _wmp.y + Math.sin(a) * d, _wmp.z + Math.cos(a) * d), e); _wml.lerp(_wmp, e);
      this.dist = this.dist + (d - this.dist) * e;
    }
    cam.updateProjectionMatrix(); cam.lookAt(_wml);
    G.camT.copy(_wml);
    cam.updateMatrixWorld(); const W2 = window.innerWidth, H2 = window.innerHeight, v = _wmv;
    for (const n of this.nodes) {
      v.set(WM_O.x + n.x, n.y + 6, WM_O.z + n.z).project(cam);
      const show = !(n.id === 'tutorial' && !this.tutMesh.visible) && v.z < 1 && v.x > -1.2 && v.x < 1.2 && v.y > -1.2 && v.y < 1.2; n.el.hidden = !show;
      if (show) n.el.style.transform = `translate(${((v.x + 1) / 2 * W2).toFixed(1)}px,${((1 - v.y) / 2 * H2).toFixed(1)}px) translate(-50%,-100%)`;
    }
  },
  /* ---------- the gold plaque ---------- */
  // where the camera looks for it: the ground point behind the plate's middle along the line of sight, so the plate is in the middle
  plaqueD() { const c = this.plq ? this.plq.mid : { x: WM_PLQ.x, y: 6, z: WM_PLQ.z }; return _wmd.set(c.x, 0, c.z - c.y * 198 / 225); },
  plaqueBuild(g, b, hAt) {
    const R = rngTools(mulberry32(77)), X = WM_PLQ.x, Z = WM_PLQ.z, y0 = Math.max(hAt(X, Z), 0.3), add = (proto, x, y, z, ry, sx, sy, sz, cl, vary, rx) => b.add(proto, mkMat(x, y, z, ry, sx, sy, sz, rx || 0, 0), col(cl), vary || 0, R.f);
    const W = WM_PLQ.W, H = WM_PLQ.H, L = WM_PLQ.lean;
    // a pedestal like the stages' own (the summer stone), three cypresses behind it, and on it the stone: sandstone like
    // the pedestals, upright (lean: a touch back), its face the board
    const S = WM_SEASON.summer; add(P.cyl8, X, y0 - 1, Z, 0.3, 6.2, 2.2, 4.4, S.ped, 0.04); add(P.cyl8, X, y0 + 1.1, Z, 0.1, 5.6, 0.25, 3.9, S.ped, 0.02);
    const top = y0 + 1.35;
    for (const [dx, dz, hh] of [[-5.4, -3.2, 4.6], [5.6, -2.8, 4.1], [-7.2, 0.6, 3.4]]) { const x = X + dx, z = Z + dz, y = Math.max(hAt(x, z), y0 - 1); add(P.cyl5, x, y - 0.2, z, 0, 0.16, 0.8, 0.16, '#6a5a4a'); add(P.cone6, x, y + 0.45, z, R.f(), 0.8, hh, 0.8, R.pick(['#3d5a46', '#46624d', '#365240']), 0.05); }
    const sw = W + 1, sh = H + 1, sd = 0.9, bz = Z - 0.6;
    add(P.box, X, top, bz, 0, sw + 0.8, 0.45, sd + 0.9, '#cbb48a', 0.02);
    const up = new THREE.Vector3(0, Math.cos(L), -Math.sin(L)), nrm = new THREE.Vector3(0, Math.sin(L), Math.cos(L));
    const mid = new THREE.Vector3(X, top + 0.45, bz).addScaledVector(up, sh / 2).addScaledVector(nrm, sd / 2);
    // the gold: the Solid Gold paint's own (d3_cars: its colour, metal and finish), the slab, its frame and the board alike;
    // no glints of their own: it shines only where the sun and the sky catch it
    const gold = SKINS.gold, env = this.plaqueEnv(), mGold = new THREE.MeshStandardMaterial({ color: gold.body, metalness: 1, roughness: gold.rough, envMap: env, envMapIntensity: SHINE.envDay, flatShading: true });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), mGold); slab.position.set(X, top + 0.45, bz).addScaledVector(up, sh / 2); slab.rotation.x = -L; slab.castShadow = true; g.add(slab);
    // a raised frame round the board: four bars standing proud of it, so its edges catch the light and throw a shadow on it
    const fr = WM_PLQ.frame, fd = WM_PLQ.frameD, bar = (w, h, du, dv) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, fd), mGold); m.position.copy(mid).addScaledVector(up, dv).addScaledVector(nrm, fd / 2); m.position.x += du; m.rotation.x = -L; m.castShadow = true; g.add(m); };
    bar(W + 2 * fr, fr, 0, (H + fr) / 2); bar(W + 2 * fr, fr, 0, -(H + fr) / 2); bar(fr, H, -(W + fr) / 2, 0); bar(fr, H, (W + fr) / 2, 0);
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.round(2048 * H / W);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; const mr = document.createElement('canvas'); mr.width = cv.width; mr.height = cv.height; const mrTex = new THREE.CanvasTexture(mr);
    // the board: wood and gold tags, drawn by plaqueDraw into its colours and its finish (the tags the paint's metal, the wood not)
    const mat = new THREE.MeshStandardMaterial({ map: tex, metalness: 1, roughness: 1, metalnessMap: mrTex, roughnessMap: mrTex, envMap: env, envMapIntensity: SHINE.envDay });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); plate.position.copy(mid).addScaledVector(nrm, 0.12); plate.rotation.x = -L; plate.receiveShadow = true; g.add(plate);
    // the paint's sky follows the light, as on the car (skinShine): dim at night
    plate.onBeforeRender = () => { if (GFX.sun) { const day = clamp((GFX.sun.intensity + GFX.hemi.intensity) / 2, 0, 1); mat.envMapIntensity = mGold.envMapIntensity = lerp(SHINE.envNight, SHINE.envDay, day); } };
    this.plq = { cv, tex, mr, mrTex, plate, mid: mid.clone() };
    this.plaqueDraw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.plaqueDraw()); // Jost may come after the first drawing
  },
  // the paint's polished sky (skinShineEnv) with a light, warm ground: a car seen from above reflects the bright top of
  // it, but a board you face reflects the ground's half, and in the paint's own sky that half is dark brown (the gold came
  // out a dull mustard)
  plaqueEnv() {
    const face = (top, mid, bot) => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, top); g.addColorStop(0.5, mid); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return cv; };
    const side = face('#fffaf0', '#ffffff', '#efdcb4'), t = new THREE.CubeTexture([side, side, face('#fff8ea', '#fff8ea', '#fff8ea'), face('#e6d0a2', '#e6d0a2', '#e6d0a2'), side, side]); t.needsUpdate = true; return t;
  },
  // is the pointer over the plaque?
  plaqueHit(e) {
    if (!this.plq) return false; const r = $('gl').getBoundingClientRect(); _wmr.setFromCamera(_wmv.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1, 0), GFX.cam);
    const c = this.plq.mid, o = _wmv.set(WM_O.x + c.x, c.y, WM_O.z + c.z); return _wmr.ray.distanceSqToPoint(o) < (WM_PLQ.W * 0.75) ** 2;
  },
  // the names: the server's list, in the order they were won (every few minutes, on the website), and yours once you have the paint
  plaqueSync() {
    if (!this.plq) return;
    const me = CAMP.paints().has('gold') ? (typeof LB !== 'undefined' ? LB.name() : String(store.get('qg:nick', '') || 'You')) : null;
    if (me !== this.pl.me) { this.pl.me = me; this.plaqueDraw(); }
    if (typeof LB === 'undefined' || !LB.on || this.pl.busy || Date.now() - this.pl.t < WM_PLQ.every) return;
    this.pl.busy = true; this.pl.t = Date.now();
    fetch('/api/plaque').then(r => r.ok ? r.json() : null).then(j => { if (j && Array.isArray(j.names)) { this.pl.names = j.names.filter(n => typeof n === 'string').map(n => n.slice(0, 24)); this.plaqueDraw(); } }).catch(() => { }).finally(() => { this.pl.busy = false; });
  },
  // the board, like a donors' board: dark wood, the title in gold letters, and a grid of gold name tags riveted onto it,
  // the names engraved in black, filling up a tag at a time in the order they were won (WM_PLQ.grids: more columns and
  // rows as it fills); where there is no tag yet, bare wood. Two canvases: the colours (cv) and the finish (mr: green is
  // roughness, blue metalness, three's channels), so the gold is the paint's metal and the wood isn't
  plaqueDraw() {
    const p = this.plq; if (!p) return; const c = p.cv.getContext('2d'), m = p.mr.getContext('2d'), W = p.cv.width, H = p.cv.height;
    const key = (n) => n.toLowerCase().replace(/\s+/g, ''), seen = new Set(), names = [];
    for (const n of this.pl.names.concat(this.pl.me ? [this.pl.me] : [])) if (n && !seen.has(key(n))) { seen.add(key(n)); names.push(n); }
    const WOOD = 'rgb(0,215,0)', METAL = `rgb(0,${Math.round(SKINS.gold.rough * 255)},255)`, INK = '#140d03';
    // walnut: a dark base, grain running across in long wavering streaks, a few knots; the same every time (its own numbers)
    let sd = 1234567; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    c.fillStyle = '#3a2416'; c.fillRect(0, 0, W, H); m.fillStyle = WOOD; m.fillRect(0, 0, W, H);
    for (let k = 0; k < 260; k++) {
      const y0 = rnd() * H, amp = 4 + rnd() * 18, f = 0.002 + rnd() * 0.004, ph = rnd() * 6.3, lw = 1 + rnd() * 5, dark = rnd() < 0.6;
      c.strokeStyle = dark ? `rgba(20,10,4,${0.15 + rnd() * 0.3})` : `rgba(120,78,44,${0.1 + rnd() * 0.25})`; c.lineWidth = lw; c.beginPath();
      for (let x = 0; x <= W; x += 16) { const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph * 2) * amp * 0.3; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    }
    for (let k = 0; k < 3; k++) { const x = rnd() * W, y = rnd() * H, r = 10 + rnd() * 16; for (let q = 4; q > 0; q--) { c.strokeStyle = `rgba(22,12,5,${0.25 + 0.1 * q})`; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r * q * 0.9, r * q * 0.35, 0, 0, 6.3); c.stroke(); } }
    const F = 'Jost, Futura, "Helvetica Neue", sans-serif', goldG = (y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#fff0b8'); g.addColorStop(0.5, SKINS.gold.body); g.addColorStop(1, '#d8992a'); return g; };
    const ls = (v) => { if ('letterSpacing' in c) { c.letterSpacing = v; m.letterSpacing = v; } };
    // gold letters, raised: a shadow on the wood under them, metal in the finish
    const letters = (t, x, y, font, y0, y1) => { for (const k of [c, m]) { k.font = font; k.textAlign = 'center'; k.textBaseline = 'alphabetic'; } c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(t, x + 3, y + 5); c.fillStyle = goldG(y0, y1); c.fillText(t, x, y); m.fillStyle = METAL; m.fillText(t, x, y); };
    ls('16px'); letters('SOLID GOLD', W / 2, 170, `600 124px ${F}`, 70, 175);
    ls('6px'); letters('GOLD ON EVERY STAGE OF THE CAMPAIGN', W / 2, 240, `500 44px ${F}`, 200, 245); ls('0px');
    for (const k of [c, m]) { k.fillStyle = k === c ? goldG(268, 276) : METAL; k.fillRect(W / 2 - 400, 268, 800, 7); }
    const [cols, rows] = WM_PLQ.grids.find(([a, b]) => a * b >= names.length) || WM_PLQ.grids[WM_PLQ.grids.length - 1];
    const gx0 = 70, gx1 = W - 70, gy0 = 305, gy1 = H - 60, cw = (gx1 - gx0) / cols, ch = (gy1 - gy0) / rows, pad = Math.max(6, Math.min(cw, ch) * 0.07);
    names.slice(0, cols * rows).forEach((n, i) => {
      const x = gx0 + (i % cols) * cw + pad, y = gy0 + Math.floor(i / cols) * ch + pad, w = cw - 2 * pad, h = ch - 2 * pad, cx = x + w / 2, cy = y + h / 2;
      // the tag: its shadow on the wood, the paint's gold, a lighter top edge and a darker bottom one
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 4, y + 6, w, h);
      c.fillStyle = goldG(y, y + h); c.fillRect(x, y, w, h); m.fillStyle = METAL; m.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,250,225,.6)'; c.fillRect(x, y, w, 3); c.fillStyle = 'rgba(110,70,8,.55)'; c.fillRect(x, y + h - 3, w, 3);
      // a rivet at each end: a domed head, lit on top
      const rv = Math.max(4, h * 0.09), rx = Math.min(w * 0.06, h * 0.32);
      for (const px of [x + rx, x + w - rx]) { const g = c.createRadialGradient(px - rv * 0.35, cy - rv * 0.4, rv * 0.1, px, cy, rv); g.addColorStop(0, '#fff6d0'); g.addColorStop(0.5, '#c99a3a'); g.addColorStop(1, '#5a3a0c'); c.fillStyle = g; c.beginPath(); c.arc(px, cy, rv, 0, 6.3); c.fill(); }
      // the name, engraved: as large as fits between the rivets; a long one that would come out small breaks at the space nearest its middle
      const room = w - 4 * rx - 8, f0 = Math.round(h * 0.52), fit = (t, f) => { c.font = `600 ${f}px ${F}`; while (f > 8 && Math.max(...t.map(l => c.measureText(l).width)) > room) { f -= 2; c.font = `600 ${f}px ${F}`; } return f; };
      let lsn = [n], fs = fit(lsn, f0);
      const sp = [...n.matchAll(/ /g)].map(q => q.index).sort((a, b) => Math.abs(a - n.length / 2) - Math.abs(b - n.length / 2))[0];
      if (fs < f0 * 0.7 && sp > 0) { lsn = [n.slice(0, sp), n.slice(sp + 1)]; fs = fit(lsn, Math.round(h * 0.38)); }
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      lsn.forEach((l, k) => { const ty = cy + fs * 0.36 + (k - (lsn.length - 1) / 2) * fs * 1.02; c.fillStyle = 'rgba(255,248,220,.7)'; c.fillText(l, cx, ty + 2); c.fillStyle = INK; c.fillText(l, cx, ty); });
    });
    p.tex.needsUpdate = true; p.mrTex.needsUpdate = true;
  },
};
const _wmv = new THREE.Vector3(), _wmd = new THREE.Vector3(), _wml = new THREE.Vector3(), _wmp = new THREE.Vector3(), _wmr = new THREE.Raycaster();

/* ============================================================
   Lab mode "testpad": Test pad.
   A flat test ground, 6 km square, to drive anywhere on: no road to keep to, no "Off course", no crane back, no finish,
   no rivals, nothing to hit. The surface under the car is the one you pick, everywhere (G.labSurf):
     Shift+1 tarmac · Shift+2 gravel · Shift+3 snow · Shift+4 mud · Shift+5 ice · Shift+6 sand · Shift+0 the next one
   The ground takes the surface's colour, with a grid of 10 m squares (thicker lines every 50 m) to judge speed and
   slides by. Switching the mode on takes you to the pad (its own stage, "testpad"); off, back to the stage before.
   How it works: the stage is a short straight drawn map; once it is built (the stage hook) the world's scenery is
   hidden, its colliders cleared, and the stage's height and road lookup replaced: the ground is y = 0 everywhere and
   the car always counts as on the road's centre line, so the off-course and finish checks never fire.
   ============================================================ */
const TESTPAD_MODE = {
  SURF: ['tarmac', 'gravel', 'snow', 'mud', 'ice', 'sand'],
  COL: { tarmac: '#5f6166', gravel: '#b39a74', snow: '#eef1f3', mud: '#6f5539', ice: '#bcd8e6', sand: '#dcc28a' },
  SIZE: 6000, CELL: 50, // metres: the pad, and one texture tile (5 x 5 squares of 10 m)
  cur: 1, prevStage: null, mat: null, el: null,
  def() {
    if (STAGE_BY_ID.testpad) return STAGE_BY_ID.testpad;
    return (STAGE_BY_ID.testpad = {
      id: 'testpad', name: 'Test pad', mode: 'rally', biome: 'vale', seed: 4242, tod: 0, weather: 'clear', noBoard: true,
      blurb: 'Flat ground in every direction. Shift+1 to 6 picks the surface: tarmac, gravel, snow, mud, ice, sand.',
      gen: { half: 6, surfaces: [['tarmac', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, rivers: 0, logs: 0, relief: 0.01, runout: 40, groupB: false, path: [[0, 0, 0], [0, -200, 0], [0, -400, 0]] },
    });
  },
  here() { return !!(G.st && G.st.def && G.st.def.id === 'testpad'); },
  on() { return LAB.on('testpad') && this.here(); },
  // a tile of the grid: white (the material's colour tints it), faint grain, lines every 10 m, a stronger one every 50 m
  texture() {
    const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n);
    for (let k = 0; k < 2600; k++) { const v = 225 + Math.floor(Math.random() * 30); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * n, Math.random() * n, 2, 2); }
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let k = 1; k < 5; k++) { const p = Math.round(k * n / 5); g.fillRect(p - 1, 0, 2, n); g.fillRect(0, p - 1, n, 2); }
    g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(0, 0, 4, n); g.fillRect(0, 0, n, 4);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(this.SIZE / this.CELL, this.SIZE / this.CELL);
    t.anisotropy = GFX.r && GFX.r.capabilities ? GFX.r.capabilities.getMaxAnisotropy() : 1;
    return t;
  },
  // the stage was built: hide its world, lay the pad, make the ground flat and the road everywhere
  build() {
    const st = G.st, W = G.W;
    W.group.children.forEach(o => { o.visible = false; });
    W.colliders = new Hash2(8); W.knHash = new Hash2(8);
    const geo = new THREE.PlaneGeometry(this.SIZE, this.SIZE); geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshLambertMaterial({ map: this.texture(), color: this.COL[this.SURF[this.cur]] });
    const pad = new THREE.Mesh(geo, this.mat); pad.receiveShadow = true;
    const s0 = st.posAt(st.startIdx, 0, 0); pad.position.set(s0[0], 0, s0[1]);
    W.group.add(pad);
    // a start box: two white lines across, so you can find your way back
    const lm = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const dz of [-3, 9]) { const g = new THREE.PlaneGeometry(10, 0.5); g.rotateX(-Math.PI / 2); const l = new THREE.Mesh(g, lm); l.position.set(s0[0], 0.02, s0[1] + dz); W.group.add(l); }
    st.heightAt = () => 0;
    const i0 = st.startIdx + 3, p0 = st.project(s0[0], s0[1] - 6, null) || { heading: 0 }, head = p0.heading;
    st.project = (px, pz, hint, out) => { const o = out || {}; o.i = i0; o.t = 0; o.lat = 0; o.dist = 0; o.y = 0; o.s = i0 * DS; o.heading = head; return o; };
    st.finishIdx = 1e9;
    rivalsClear();
  },
  pick(k) {
    this.cur = (k + this.SURF.length) % this.SURF.length;
    if (this.mat) this.mat.color.set(this.COL[this.SURF[this.cur]]);
    showMsg('Surface · ' + this.SURF[this.cur], 1);
  },
  key(e) {
    if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !TESTPAD_MODE.on()) return;
    const m = /^Digit([0-6])$/.exec(e.code); if (!m) return;
    e.preventDefault(); e.stopPropagation();
    const d = +m[1]; TESTPAD_MODE.pick(d === 0 ? TESTPAD_MODE.cur + 1 : d - 1);
  },
  ui() {
    if (this.el) return this.el;
    const css = document.createElement('style'); css.textContent = 'body.lab.qgpad #hud .progress{visibility:hidden}'; document.head.appendChild(css);
    const el = document.createElement('div');
    el.style.cssText = 'margin-top:8px;font:300 12px var(--f-mono);color:var(--ink-2);letter-spacing:.04em';
    const bl = document.querySelector('#hud .hud-bl'); if (bl) bl.appendChild(el);
    return (this.el = el);
  },
};
window.addEventListener('keydown', TESTPAD_MODE.key, true);

LAB.add({
  id: 'testpad', name: 'Test pad', desc: 'Flat ground to drive anywhere on. Shift+1 to 6 picks the surface (tarmac, gravel, snow, mud, ice, sand).',
  hooks: {
    stage() { if (TESTPAD_MODE.here()) TESTPAD_MODE.build(); },
    step() { if (!TESTPAD_MODE.here()) return; G.labSurf = TESTPAD_MODE.cur; if (RIV.list.length) rivalsClear(); }, // rivals come back with a new car (setCar)
    frame() {
      const M = TESTPAD_MODE, el = M.ui(), on = M.here();
      el.style.display = on ? '' : 'none';
      if (on) el.textContent = M.SURF[M.cur] + ' · shift+1-6';
      document.body.classList.toggle('qgpad', on); // no finish here, so no distance bar (the rule needs body.lab: off outside the Lab tab)
    },
  },
  toggle(on) {
    const M = TESTPAD_MODE;
    if (on) { M.def(); if (G.sel.stageId !== 'testpad') M.prevStage = G.sel.stageId; G.sel.stageId = 'testpad'; }
    else { if (M.el) M.el.style.display = 'none'; document.body.classList.remove('qgpad'); if (G.sel.stageId === 'testpad') G.sel.stageId = M.prevStage && STAGE_BY_ID[M.prevStage] ? M.prevStage : STAGES[0].id; }
  },
});

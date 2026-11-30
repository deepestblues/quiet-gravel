/* ============================================================
   Leaderboards (website only): the best time per driver and car on each stage, kept by the server (server/).
   Self-contained: it switches itself on only when the page is served by the Quiet Gravel server, and hooks in by
   wrapping showResults, lapDone and renderTitle. To remove it: delete this file and its entry in build.sh.
   A run counts only with the default Physics and Car settings (a 3x engine would win otherwise); a finished stage
   sends its total, a circuit sends each new personal-best lap. Times are as honest as the players: this is for friends.
   The leader's ghost: a finished run faster than the board's best also sends its ghost (/api/ghost), and you can race
   the fastest run's ghost, a gold hologram with the leader's name over it (the Leader's ghost switch in the panel).
   ============================================================ */
const LB_ENABLED = true;
const LB = {
  on: false, cache: new Map(), car: 'all', panel: null,
  async init() {
    if (!LB_ENABLED || !/^https?:$/.test(location.protocol) || (window.claude && window.claude.use)) return;
    try { const r = await fetch('/api/health', { cache: 'no-store' }); const j = r.ok ? await r.json() : null; this.on = !!(j && j.ok); } catch (e) { }
    if (!this.on) return;
    this.buildUI();
    // hook in without touching g_game.js
    const sr = showResults, ld = lapDone, rt = renderTitle, ns = newStage, gp = ghostPose;
    newStage = function () { const r = ns.apply(this, arguments); LB.loadGhost(); return r; };
    ghostPose = function () { const r = gp.apply(this, arguments); LB.poseGhost(); return r; };
    showResults = function () { const r = sr.apply(this, arguments); LB.finished(G.runTime + penTotal()); return r; };
    lapDone = function () { const before = G.bestLap, valid = G.lapValid, r = ld.apply(this, arguments); if (valid && G.bestLap != null && G.bestLap !== before) LB.finished(G.bestLap); return r; };
    renderTitle = function () { const r = rt.apply(this, arguments); LB.render(); return r; };
    this.render();
  },
  stageKey(id) { return id + '@' + ((typeof RECORD_VERSIONS !== 'undefined' && RECORD_VERSIONS[id]) || 1); },
  ranked() { return TUNE_DEFS.every(d => (d.tab !== 'physics' && d.tab !== 'car') || TUNE.v[d.id] === d.def); },
  name() { return String((typeof MP !== 'undefined' && MP.nick) || store.get('qg:nick', '') || 'Driver').slice(0, 18); },
  async finished(time) {
    const def = G.st && G.st.def; if (!def || !(time > 10)) return;
    if (!this.ranked()) { this.note('Not sent to the leaderboard: your Physics or Car settings differ from the defaults.'); return; }
    const t = Math.round(time * 100) / 100, key = this.stageKey(def.id), rec = !G.st.loop && ghostEncode(G.ghostRec, G.carKey);
    let top = null; try { const rows = await this.rows(def.id); top = rows.length ? +rows[0].time : null; } catch (e) { }
    try {
      const r = await fetch('/api/lb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stage: key, car: G.carKey, name: this.name(), time: t }) });
      if (r.ok) {
        this.cache.delete(key); this.note(`On the leaderboard as ${this.name()}.`); this.render();
        // the fastest run on the board: its ghost becomes the one everyone races
        if (rec && (top == null || t < top)) {
          const g = await fetch('/api/ghost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ stage: key, name: this.name(), time: t }, rec)) });
          const j = g.ok ? await g.json() : null; if (j && j.kept) { this.note(`Fastest on ${def.name}: your ghost is the one to beat.`); this.lg = null; }
        }
      }
      else this.note(r.status === 429 ? 'Leaderboard: too many times sent; try again in a minute.' : 'The leaderboard didn’t accept that time.');
    } catch (e) { this.note('The leaderboard can’t be reached right now.'); }
  },
  async rows(id) {
    const key = this.stageKey(id), c = this.cache.get(key);
    if (c && performance.now() - c.t < 20000) return c.rows;
    const r = await fetch('/api/lb?stage=' + encodeURIComponent(key), { cache: 'no-store' }); if (!r.ok) throw new Error('lb ' + r.status);
    const j = await r.json(), rows = Array.isArray(j.rows) ? j.rows : [];
    this.cache.set(key, { t: performance.now(), rows }); return rows;
  },
  buildUI() {
    const css = document.createElement('style');
    css.textContent = `#lbPanel{display:flex;flex-direction:column;gap:10px}
#lbPanel.wide{position:fixed;top:calc(max(18px,env(safe-area-inset-top,0px)) + 54px);right:max(22px,env(safe-area-inset-right,0px));width:min(460px,33vw);max-height:calc(100% - 340px);overflow-y:auto;box-sizing:border-box;z-index:3;
  background:var(--paper);border:1px solid var(--hair);padding:18px 22px 16px;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);pointer-events:auto}
#lbPanel h3{font-weight:200;font-size:32px;margin:0;line-height:1.05}
.lbrows{display:grid;grid-template-columns:2em minmax(0,1fr) auto auto;gap:8px 14px;align-items:center;font-size:14px;color:var(--ink-2)}
.lbrows .t{font-family:var(--f-mono);color:var(--ink);text-align:right}.lbrows .n{font-family:var(--f-mono);font-size:11px;color:var(--ink-3);text-align:center}
.lbrows .c{font-size:11px;color:var(--ink-3)}.lbrows .me{color:var(--accent)}
.lbrows .top{font-size:18px;color:var(--ink)}.lbrows .top.t{font-size:18px}
.lbrows .mdot{width:16px;height:16px;justify-self:center}
.lbrows .sep{grid-column:1/-1;border-top:1px solid var(--hair);margin:2px 0}
.lbfilter{display:flex;gap:4px 16px;flex-wrap:wrap}.lbfilter .choice{font-size:12.5px;padding:2px 0}
.lbmine{font-size:12px;color:var(--ink-2)}
.lbnote{font-size:12px;color:var(--accent);min-height:1em}
.lbghost{align-self:flex-start;font-size:12.5px;padding:2px 0;text-align:left}
@media (max-width:1180px){#lbPanel.wide{display:none}}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.id = 'lbPanel';
    box.innerHTML = '<div><div class="kicker">Leaderboard</div><h3 id="lbStage"></h3></div><div class="lbfilter" id="lbFilter"></div><div class="lbrows" id="lbRows"></div><div class="lbmine" id="lbMine"></div><button class="choice lbghost" id="lbGhost"></button><div class="lbnote" id="lbNote"></div>';
    box.querySelector('#lbGhost').onclick = () => { G.sel.leaderGhost = G.sel.leaderGhost === false; saveSel(); this.loadGhost(); this.ghostLabel(); };
    this.panel = box; this.place();
    window.addEventListener('resize', () => this.place());
  },
  // wide screens: a panel in the empty top-right corner of the title screen; narrow ones: inline under the stage details
  place() {
    const box = this.panel, wide = window.innerWidth > 1180;
    box.classList.toggle('wide', wide);
    const host = wide ? $('title') : $('titleBest').parentNode;
    if (box.parentNode !== host) { if (wide) host.appendChild(box); else host.insertBefore(box, $('titleBest').nextSibling); }
  },
  // the leader's ghost: fetched once per stage key, a gold hologram posed on the run clock like your own ghost
  wantGhost() { return this.on && G.sel.leaderGhost !== false && G.st && G.st.def && !G.st.loop; },
  clearGhost() { const lg = this.lg; if (lg && lg.g) { GFX.scene.remove(lg.g.cm.root); lg.g.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (lg.label) { GFX.scene.remove(lg.label); lg.label.material.map.dispose(); lg.label.material.dispose(); } } this.lg = null; },
  async loadGhost() {
    if (!this.wantGhost()) { this.clearGhost(); this.ghostLabel(); return; }
    const key = this.stageKey(G.st.def.id); if (this.lg && this.lg.key === key) return;
    this.clearGhost(); this.lg = { key }; this.ghostLabel();
    let j = null; try { const r = await fetch('/api/ghost?stage=' + encodeURIComponent(key), { cache: 'no-store' }); j = r.ok ? await r.json() : null; } catch (e) { }
    if (!this.lg || this.lg.key !== key || !j || j.none || !CARS[j.car]) { this.ghostLabel(); return; }
    try {
      const mat = this.goldMat || (this.goldMat = new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffae2e', emissiveIntensity: 0.9, roughness: 0.4, metalness: 0, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false }));
      const g = Object.assign({ cm: ghostCar(j.car, mat) }, ghostDecode(j));
      // the leader's name floating over the car
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const cx = cv.getContext('2d'); cx.font = '500 46px Jost, Futura, "Helvetica Neue", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillStyle = 'rgba(31,26,16,0.55)'; const txt = `${j.name} · ${fmtTime(+j.time)}`, w = Math.min(500, cx.measureText(txt).width + 40); cx.fillRect(256 - w / 2, 14, w, 68); cx.fillStyle = '#ffd98a'; cx.fillText(txt, 256, 50);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false })); label.scale.set(8, 1.5, 1); GFX.scene.add(label);
      Object.assign(this.lg, { g, mat, label, name: j.name, time: +j.time });
    } catch (e) { this.lg = { key }; }
    this.ghostLabel();
  },
  poseGhost() {
    const lg = this.lg; if (!lg || !lg.g) return;
    const show = this.wantGhost() && !(typeof MP !== 'undefined' && MP.race) && ['countdown', 'run', 'finish', 'crash', 'paused'].includes(G.state);
    ghostPoseOne(lg.g, lg.mat, show); lg.label.visible = show;
    if (show) { const p = lg.g.cm.root.position; lg.label.position.set(p.x, p.y + 3.2, p.z); }
  },
  ghostLabel() {
    const b = $('lbGhost'); if (!b) return; const lg = this.lg, on = G.sel.leaderGhost !== false;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = !on ? 'Leader’s ghost: off' : lg && lg.g ? `Leader’s ghost: racing ${lg.name} · ${fmtTime(lg.time)}` : 'Leader’s ghost: on (none on this stage yet)';
  },
  note(t) { const e = $('lbNote'); if (e) e.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { if ($('lbNote')) $('lbNote').textContent = ''; }, 6000); popup(t.length < 40 ? t : 'Leaderboard updated'); },
  async render() {
    const box = this.panel; if (!box) return;
    const def = stageDef(); box.hidden = !def; if (!def) return;
    $('lbStage').textContent = def.name; this.loadGhost(); this.ghostLabel();
    const fl = $('lbFilter'); fl.textContent = '';
    const mineOnly = this.car !== 'all';
    for (const [v, label] of [['all', 'All cars'], ['mine', CARS[G.carKey] ? CARS[G.carKey].name : G.carKey]]) {
      const b = document.createElement('button'); b.className = 'choice'; b.textContent = label; b.setAttribute('aria-pressed', String(v === 'all' ? !mineOnly : mineOnly));
      b.onclick = () => { this.car = v; this.render(); }; fl.appendChild(b);
    }
    const out = $('lbRows'), want = def.id;
    let rows; try { rows = await this.rows(def.id); } catch (e) { out.textContent = 'The leaderboard can’t be reached right now.'; $('lbMine').textContent = ''; return; }
    if (stageDef() !== def || want !== def.id) return; // the player moved on while it loaded
    out.textContent = '';
    const list = mineOnly ? rows.filter(r => r.car === G.carKey) : rows, me = this.name();
    if (!list.length) { const d = document.createElement('div'); d.style.gridColumn = '1/-1'; d.textContent = 'No times yet. Finish this stage to be the first.'; out.appendChild(d); $('lbMine').textContent = ''; return; }
    const cell = (txt, cls) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = txt; out.appendChild(s); };
    list.slice(0, 12).forEach((r, i) => {
      const top = i < 3 ? ' top' : '', mine = r.name === me ? ' me' : '';
      if (i < 3) { const d = document.createElement('i'); d.className = 'mdot ' + ['gold', 'silver', 'bronze'][i]; d.title = ['1st', '2nd', '3rd'][i]; out.appendChild(d); } else cell(String(i + 1), 'n');
      cell(String(r.name), (top + mine).trim()); cell(CARS[r.car] ? CARS[r.car].name : String(r.car), 'c'); cell(fmtTime(+r.time), 't' + top);
      if (i === 2 && list.length > 3) { const sep = document.createElement('div'); sep.className = 'sep'; out.appendChild(sep); }
    });
    const myIdx = list.findIndex(r => r.name === me);
    $('lbMine').textContent = myIdx >= 0 ? `You (${me}): ${myIdx + 1}${['st', 'nd', 'rd'][myIdx] || 'th'} of ${list.length} · ${fmtTime(+list[myIdx].time)}` : `Finish this stage to get on the board as ${me}.`;
  },
};

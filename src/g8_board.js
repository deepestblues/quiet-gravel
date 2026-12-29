/* ============================================================
   Leaderboards (website only): the best time per device on each stage, kept by the server (server/). A device is a
   random id made once and kept in local storage (qg:device; Reset campaign never clears it), sent with every time, so
   one player shows once whatever car or name they drove with; the server marks your own row (me) and never sends ids.
   Self-contained: it switches itself on only when the page is served by the Quiet Gravel server, and hooks in by
   wrapping showResults, lapDone and renderTitle. To remove it: delete this file and its entry in build.sh.
   Only runs that count are sent (medalWhy in g4_extras: a 3x engine would win otherwise); a finished stage
   sends its total, a circuit sends each new personal-best lap. Times are as honest as the players: this is for friends.
   The leader's ghost: a finished run faster than the board's best also sends its ghost (/api/ghost), and you can race
   the fastest run's ghost, a gold hologram with the leader's name over it (the Leader's ghost switch in the panel).
   Watching the leader: a play button beside the fastest time (when its ghost is that run's) plays their ghost in the
   full replay (LB.watch, RV.watch in g9r_replay), from the title, then back to it.
   The highway (the Traffic tab, `board` on its def) has a board per setting (direction, time, traffic level,
   TRAFFIC.boardKey); its score is the distance, the further the better, and it has no ghosts (LB.of).
   ============================================================ */
const LB_ENABLED = true;
const LB = {
  on: false, cache: new Map(), ghosts: new Map(), car: 'all', panel: null, TOP: 10, SEE: 5, // TOP: how many are listed (SEE of them in view, scroll for the rest), and your own row below them
  // the site that linked here (its host only, never the page), for where new players come from (server/src/stats.js)
  ref() { try { const h = new URL(document.referrer).host; return h && h !== location.host ? { 'x-qg-ref': h } : {}; } catch (e) { return {}; } },
  async init() {
    if (!LB_ENABLED || !/^https?:$/.test(location.protocol) || (window.claude && window.claude.use)) return;
    try { const r = await fetch('/api/health', { cache: 'no-store', headers: ACCT.counted() ? Object.assign({ 'x-qg-dev': this.dev() }, this.ref()) : {} }); /* not in the player count (Settings, Account): no device, no referrer (g8a_account) */ const j = r.ok ? await r.json() : null; this.on = !!(j && j.ok); } catch (e) { }
    if (!this.on) return;
    this.buildUI();
    // hook in without touching g_game.js
    const sr = showResults, ld = lapDone, rt = renderTitle, ns = newStage, gp = ghostPose;
    newStage = function () { const r = ns.apply(this, arguments); LB.loadGhost(); return r; };
    ghostPose = function () { const r = gp.apply(this, arguments); LB.poseGhost(); return r; };
    const sc = startCountdown; startCountdown = function () { const r = sc.apply(this, arguments); if (G.st && G.st.def && G.st.def.id === CAMPAIGN[0] && !(typeof MP !== 'undefined' && MP.race)) LB.step('start1'); return r; };
    showResults = function () { const r = sr.apply(this, arguments); LB.ran(); LB.finished(G.st && G.st.def && G.st.def.board ? TRAFFIC.finalDist() : G.runTime + penTotal(), medalWatch()); return r; };
    lapDone = function () { const before = G.bestLap, valid = G.lapValid, off = medalWatch(), r = ld.apply(this, arguments); if (valid && G.bestLap != null && G.bestLap !== before) LB.finished(G.bestLap, off); return r; };
    renderTitle = function () { const r = rt.apply(this, arguments); LB.render(); return r; };
    if (typeof CH !== 'undefined') CH.init(); // "Beat my ghost" links (g8c_challenge)
    this.held(); // a held run from the stats page, to watch
    this.render(); this.flush(); // steps a new player reached before the site was known
  },
  /* how far a new player gets (server/src/stats.js STEPS, the stats page): each step is reported once per device, as a
     plain tally for the day (no device id, name or anything else). Only a device new since the counter (no qg:device when
     steps() first looks: qg:steps then holds what is due and what was sent) and in the player count. A step before the
     site is known waits in the list; flush() sends it then. Steps: tut0, tut, skip (g9x_tutorial), name (g8a_account),
     room (g7_multi), start1, fin1, mpfin, solo (the hooks in init) */
  steps() { let d = store.get('qg:steps', null); if (!d && !store.get('qg:device', null)) { d = { due: [], sent: [] }; store.set('qg:steps', d); } return d && Array.isArray(d.due) && Array.isArray(d.sent) ? d : null; },
  step(s) { const d = this.steps(); if (!d || d.sent.includes(s) || d.due.includes(s)) return; d.due.push(s); store.set('qg:steps', d); this.flush(); },
  flush() {
    const d = this.steps(); if (!this.on || !d || !d.due.length) return;
    const due = d.due.splice(0); if (ACCT.counted()) for (const s of due) { d.sent.push(s); fetch('/api/step', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ s }) }).catch(() => { }); }
    store.set('qg:steps', d); // out of the player count: dropped, never sent
  },
  // a run finished: an online race, stage 1 alone, or any other run alone (another stage, the daily, Traffic); never the tutorial or the lab
  ran() { const id = G.st && G.st.def && G.st.def.id; if (!id || id === 'tutorial' || G.sel.tab === 'lab') return; this.step(typeof MP !== 'undefined' && MP.race ? 'mpfin' : id === CAMPAIGN[0] ? 'fin1' : 'solo'); },
  stageKey(id) { return id + '@' + ((typeof RECORD_VERSIONS !== 'undefined' && RECORD_VERSIONS[id]) || 1); },
  // a stage's board: its key, what it is called, and how its score reads. far: a distance (the highway: the further the
  // better, one board per setting, no ghosts); else a time. Null: no board (the tutorial, a highway race from an older game)
  of(def) {
    if (!def || def.noBoard) return null;
    if (def.board) { const key = TRAFFIC.boardKey(); return key && { key, sub: TRAFFIC.boardName(), far: true, fmt: (m) => TRAFFIC.fmtKm(m) }; }
    return { key: this.stageKey(def.id), sub: '', far: false, fmt: fmtTime };
  },
  // this browser's device id: 32 random hex digits, made on the first time sent
  dev() {
    if (this._dev) return this._dev;
    this.steps(); // before a new device gets its id: it is one whose steps count
    let d = store.get('qg:device', null);
    if (typeof d !== 'string' || !/^[0-9a-f]{32}$/.test(d)) { const a = new Uint8Array(16); crypto.getRandomValues(a); d = Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); store.set('qg:device', d); }
    return (this._dev = d);
  },
  // the server gave this device another name (its old one isn't allowed): taken over once, then the player may pick their own
  renamed(n) { if (!n || store.get('qg:renamed', null) === n || typeof MP === 'undefined' || !$("mpNick")) return; store.set('qg:renamed', n); MP.setNick(String(n).slice(0, 18)); },
  name() { return String((typeof MP !== 'undefined' && MP.nick) || store.get('qg:nick', '') || 'Driver').slice(0, 18); },
  // time: the run's time, or on the highway its distance (m). off: what was changed on that run ('' = nothing): only
  // runs that can win a medal are sent (medalWatch, g4_extras)
  async finished(time, off) {
    const def = G.st && G.st.def, b = this.of(def); if (!b || !(time > 10) || G.sel.tab === 'lab') return; // the lab never posts (gl_lab)
    if (off) { this.note(`Not sent to the leaderboard: ${off === LAP_OFF ? "the lap was invalid (a corner cut)" : off + " changed from the default"}.`); return; }
    const t = Math.round(time * 100) / 100, key = b.key, rec = !b.far && (!G.st.loop || campLap()) && ghostEncode(G.ghostRec, G.carKey);
    try {
      const r = await fetch('/api/lb', { method: 'POST', headers: { 'content-type': 'application/json', 'x-qg-dev': this.dev() }, body: JSON.stringify({ stage: key, car: G.carKey, name: this.name(), time: t, dev: this.dev() }) });
      if (r.ok) {
        for (const k of [...this.cache.keys()]) if (k.startsWith(key + '|')) this.cache.delete(k);
        const a = await r.json(); // the board as it is now comes with the answer, all cars and this car: not read again (server: rowsOf)
        if (a.board) this.keep(key + '|', a.board); if (a.carBoard) this.keep(key + '|' + G.carKey, a.carBoard);
        this.note(a.kept ? `On the leaderboard as ${this.name()}.` : 'Your best with this car stays on the leaderboard.'); this.render();
        // the fastest run on the board: its ghost becomes the one everyone races
        if (rec && a.lead) {
          const g = await fetch('/api/ghost', { method: 'POST', headers: { 'content-type': 'application/json', 'x-qg-dev': this.dev() }, body: JSON.stringify(Object.assign({ stage: key, name: this.name(), time: t, dev: this.dev(), skin: CAMP.skinOf(G.carKey) }, rec)) }); // skin: the paint, for watching the leader (RV.watch)
          const j = g.ok ? await g.json() : null; if (j && j.kept) { this.note(`Fastest on ${def.name}: your ghost is the one to beat.`); this.lg = null; this.ghosts.delete(key); }
        }
      }
      else this.note(r.status === 429 ? 'Leaderboard: too many times sent; try again in a minute.' : 'The leaderboard didn’t accept that time.');
    } catch (e) { this.note('The leaderboard can’t be reached right now.'); }
  },
  // a board (key: LB.of), all cars or one (car: its key); your device goes in a header so the server can mark your row
  async rows(key, car) {
    const ck = key + '|' + (car || ''), c = this.cache.get(ck);
    if (c && performance.now() - c.t < 20000) return c.rows; // rows.you: your place on the whole board, if you have one
    const r = await fetch('/api/lb?stage=' + encodeURIComponent(key) + (car ? '&car=' + encodeURIComponent(car) : ''), { cache: 'no-store', headers: { 'x-qg-dev': this.dev() } }); if (!r.ok) throw new Error('lb ' + r.status);
    const j = await r.json(); this.renamed(j.rename); return this.keep(ck, j);
  },
  // a board the server sent (rows, total, you) into the cache under ck ('<key>|<car or nothing>')
  keep(ck, j) {
    const rows = Array.isArray(j.rows) ? j.rows : []; rows.you = j.you || null; rows.total = j.total || rows.length;
    this.cache.set(ck, { t: performance.now(), rows }); return rows;
  },
  // a new username without an account: your rows on the boards and the ghosts you left take it
  async rename(name) {
    if (!this.on || ACCT.user) return;
    try { const r = await fetch('/api/lb/name', { method: 'POST', headers: { 'content-type': 'application/json', 'x-qg-dev': this.dev() }, body: JSON.stringify({ name, dev: this.dev() }) }); if (r.ok) { this.cache.clear(); this.lg = null; this.render(); } } catch (e) { } // the next run tells the server anyway
  },
  // your row: the server marks your device's; a time from before devices (old) is yours if it has your name
  mine(r) { const n = (s) => String(s).trim().toLowerCase(); return !!r.me || (!!r.old && n(r.name) === n(this.name())); },
  buildUI() {
    const css = document.createElement('style');
    css.textContent = `#lbPanel{display:flex;flex-direction:column;gap:10px}
#lbPanel.wide{position:fixed;top:calc(max(18px,env(safe-area-inset-top,0px)) + 54px);right:max(22px,env(safe-area-inset-right,0px));width:min(460px,33vw);max-height:calc(100% - 340px);overflow-y:auto;box-sizing:border-box;z-index:3;
  background:var(--paper);border:1px solid var(--hair);padding:18px 22px 16px;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);pointer-events:auto}
#lbPanel h3{font-weight:200;font-size:32px;margin:0;line-height:1.05}
.lbrows{display:grid;grid-template-columns:2em minmax(0,1fr) auto auto;gap:8px 14px;align-items:center;font-size:14px;color:var(--ink-2)}
.lbscroll{flex:none;overflow-y:auto;scrollbar-width:thin}
#lbPanel.wide .lbscroll{overscroll-behavior:contain}
.lbscroll.more{padding-right:10px;-webkit-mask-image:linear-gradient(#000 calc(100% - 16px),transparent);mask-image:linear-gradient(#000 calc(100% - 16px),transparent)}
.lbscroll.more.end{-webkit-mask-image:none;mask-image:none}
.lbrows:empty{display:none}
.lbrows .t{font-family:var(--f-mono);color:var(--ink);text-align:right}.lbrows .n{font-family:var(--f-mono);font-size:11px;color:var(--ink-3);text-align:center}
.lbrows .c{font-size:11px;color:var(--ink-3)}.lbrows .me{color:var(--accent)}
.lbrows .top{font-size:18px;color:var(--ink)}.lbrows .top.t{font-size:18px}
.lbrows .mdot{width:18px;height:23px;justify-self:center}
.lbrows .sep{grid-column:1/-1;border-top:1px solid var(--hair);margin:2px 0}
.lbfilter{display:flex;gap:4px 16px;flex-wrap:wrap}.lbfilter .choice{font-size:12.5px;padding:2px 0}
.lbmine{font-size:12px;color:var(--ink-2)}
.lbrows .nm{display:flex;align-items:center;gap:6px;min-width:0}.lbrows .nm>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lbplay{flex:none;position:relative;display:grid;place-items:center;width:14px;height:14px;padding:0;border:0;background:none;color:var(--ink);cursor:pointer}
.lbplay:hover,.lbplay:focus-visible{color:var(--accent)}.lbplay svg{width:9px;height:9px;fill:currentColor}
.lbplay::after{content:'';position:absolute;inset:-12px}.unw>.lbplay{margin-left:6px}
.lbnote{font-size:12px;color:var(--accent);min-height:1em}
/* the leader's ghost: a switch at the panel's top, above the times. Narrow screens: the panel is a section of its own at the end of the stage details */
#lbPanel.sect{flex:none;box-sizing:border-box;margin-top:14px;padding:16px 16px 12px;background:var(--paper);border:1px solid var(--hair);gap:12px}
#lbPanel.sect h3{font-size:24px;margin-top:2px}
#lbPanel .lbghost{order:-1;align-self:stretch;display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:44px;font-size:14px;text-align:left;color:var(--ink);border:0;border-bottom:1px solid var(--hair);padding:0}
#lbPanel .lbhead{order:-2}
#lbPanel .lbghost::after{content:'';flex:none;width:40px;height:22px;border-radius:11px;background:radial-gradient(circle at 11px 11px,#fff 8px,transparent 8.5px) var(--ink-3);transition:none}
#lbPanel .lbghost[aria-pressed=true]::after{background:radial-gradient(circle at 29px 11px,#fff 8px,transparent 8.5px) var(--accent)}
#lbPanel.sect .lbfilter .choice{min-height:44px}
#lbPanel.sect .lbnote:empty{display:none}
#lbPanel[hidden]{display:none}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.id = 'lbPanel';
    box.innerHTML = '<div class="lbhead"><div class="kicker" id="lbKick">Leaderboard</div><h3 id="lbStage"></h3></div><div class="lbfilter" id="lbFilter"></div><div class="lbscroll" id="lbScroll"><div class="lbrows" id="lbRows"></div></div><div class="lbrows" id="lbYou"></div><div class="lbmine" id="lbMine"></div><button class="choice lbghost" id="lbGhost"></button><div class="lbnote" id="lbNote"></div>';
    box.querySelector('#lbGhost').onclick = () => { setLeaderGhost(!leaderGhostOn()); this.loadGhost(); this.ghostLabel(); };
    const sc = box.querySelector('#lbScroll'); sc.onscroll = () => this.fit();
    new ResizeObserver(() => this.fit()).observe(box.querySelector('#lbRows')); // shown again, or another width
    this.panel = box; this.place();
    window.addEventListener('resize', () => this.place());
  },
  // the list is as tall as its first SEE rows (measured: medals make the top three taller); its end fades while there is more
  fit() {
    const sc = $('lbScroll'), out = $('lbRows'); if (!sc || !out.offsetHeight) return;
    const ts = out.querySelectorAll('.t'), more = ts.length > this.SEE;
    sc.classList.toggle('more', more);
    const h = more ? Math.round((ts[this.SEE - 1].getBoundingClientRect().bottom + ts[this.SEE].getBoundingClientRect().top) / 2 - out.getBoundingClientRect().top) + 12 + 'px' : '';
    if (sc.style.height !== h) sc.style.height = h;
    sc.classList.toggle('end', !more || sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2);
  },
  // wide screens: a panel in the empty top-right corner of the title screen; narrow ones: a section after everything else in the stage details
  place() {
    const box = this.panel, wide = window.innerWidth > 1180;
    box.classList.toggle('wide', wide); box.classList.toggle('sect', !wide);
    const host = wide ? $('title') : $('titleBest').parentNode;
    if (box.parentNode !== host) { host.appendChild(box); }
  },
  // the leader's ghost: fetched once per stage key, a gold hologram posed on the run clock like your own ghost
  wantGhost() { return this.on && G.st && G.st.def && !G.st.def.noBoard && !G.st.def.board && (!G.st.loop || campLap()) && leaderGhostOn(); }, // off until switched on (g4_extras)
  clearGhost() { const lg = this.lg; if (lg && lg.g) { GFX.scene.remove(lg.g.cm.root); lg.g.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (lg.label) { GFX.scene.remove(lg.label); lg.label.material.map.dispose(); lg.label.material.dispose(); } } this.lg = null; },
  async loadGhost() {
    if (!this.wantGhost()) { this.clearGhost(); this.ghostLabel(); return; }
    const key = this.stageKey(G.st.def.id); if (this.lg && this.lg.key === key) return;
    this.clearGhost(); this.lg = { key }; this.ghostLabel();
    const j = await this.ghostOf(key);
    if (!this.lg || this.lg.key !== key || !j || j.none || !MP.real(CARS, j.car)) { this.ghostLabel(); return; }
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
  // a board's leader's ghost ({ car, name, time, ox, oz, sc, d }, or { none }), fetched once a minute at most; null when unreachable
  ghostOf(key) {
    const c = this.ghosts.get(key); if (c && performance.now() - c.t < 60000) return c.p;
    const p = fetch('/api/ghost?stage=' + encodeURIComponent(key), { cache: 'no-store', headers: { 'x-qg-dev': this.dev() } }).then(r => r.ok ? r.json() : null).catch(() => null);
    p.then(j => { if (!j) this.ghosts.delete(key); }); this.ghosts.set(key, { t: performance.now(), p }); return p;
  },
  // the play button beside the leader: their run in the full replay, on this stage (built first if the title hasn't yet)
  watch(j) {
    const def = stageDef(); if (!def || WIPE.busy || G.state !== 'title') return;
    withLoader(() => { if (G.pend || !G.st || G.st.def !== def) newStage(G.opts.seed); if (!RV.watch(j, String(j.name))) this.note('That run can’t be shown.'); }, String(j.name));
  },
  /* a held time's run (server/src/held.js): the stats page's "ghost" link opens the site at /#held=<id>.<stats key> in a
     new tab, and that run plays in the full replay as the leader's does (watch), in the Multiplayer tab (every stage is
     open there; a daily stage in the Daily tab, only on its own day). The key stays after the # (never sent in an
     address) and is taken off the address at once; the ghost comes from /api/stats/held with it */
  held() {
    const m = /^#held=(\d+)\.([A-Za-z0-9%_.~-]+)$/.exec(location.hash); if (!m) return;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { }
    (async () => {
      let j = null; try { const r = await fetch('/api/stats/held?ghost=' + m[1] + '&key=' + m[2], { cache: 'no-store' }); j = r.ok ? await r.json() : null; } catch (e) { }
      const id = j && String(j.stage || '').split('@')[0], daily = /^daily-\d{8}$/.test(id || ''), def = !id ? null : daily ? (DAILY.def().id === id ? STAGE_BY_ID[id] : null) : STAGE_BY_ID[id];
      if (!def || !j.d) { popup(daily ? 'That held run was on another day’s daily stage.' : 'That held run can’t be shown.'); return; }
      const tab = daily ? 'daily' : 'multi', t = setInterval(() => {
        if (!NOTE.free() || NOTE.shown || WIPE.busy) return; // after the intro and anything else on the title
        if (G.sel.tab !== tab) { $(daily ? 'tabDaily' : 'tabMulti').click(); return; }
        clearInterval(t); if (G.sel.stageId !== id) { G.sel.stageId = id; saveSel(); } this.watch(j);
      }, 400);
    })();
  },
  poseGhost() {
    const lg = this.lg; if (!lg || !lg.g) return;
    const show = this.wantGhost() && !(typeof MP !== 'undefined' && MP.race) && ['countdown', 'run', 'finish', 'crash', 'paused'].includes(G.state);
    ghostPoseOne(lg.g, lg.mat, show); lg.label.visible = show;
    if (show) { const p = lg.g.cm.root.position; lg.label.position.set(p.x, p.y + 3.2, p.z); }
  },
  ghostLabel() {
    const b = $('lbGhost'); if (!b) return; const lg = this.lg, on = leaderGhostOn();
    b.setAttribute('aria-pressed', String(on));
    b.textContent = !on ? (ghostMp() ? 'Leader’s ghost: off online' : 'Leader’s ghost: off') : lg && lg.g ? `Leader’s ghost: racing ${lg.name} · ${fmtTime(lg.time)}` : 'Leader’s ghost: on (none on this stage yet)';
  },
  // the leader's row gets a play button once its ghost is known to be that very run (same car and time)
  async playBtn(cellEl, key, r, at) {
    const j = await this.ghostOf(key);
    if (!j || j.none || this.shown !== at || !cellEl.isConnected || j.car !== r.car || Math.abs(+j.time - +r.time) > 0.006 || !MP.real(CARS, j.car)) return;
    if (!cellEl.classList.contains('unw')) { // a name with a university pill (UNI.tag) is already a name span and the pill: keep them, the button goes after
      const name = cellEl.textContent; cellEl.textContent = ''; cellEl.classList.add('nm');
      const sp = document.createElement('span'); sp.textContent = name; cellEl.appendChild(sp);
    }
    const btn = document.createElement('button'); btn.className = 'lbplay'; btn.title = `Watch ${j.name}’s run`; btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13l11-6.5z"/></svg>'; btn.onclick = (e) => { this.watch(j); if (e.detail) btn.blur(); };
    cellEl.appendChild(btn);
  },
  note(t) { const e = $('lbNote'); if (e) e.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { if ($('lbNote')) $('lbNote').textContent = ''; }, 6000); popup(t); },
  async render() {
    const box = this.panel; if (!box) return;
    const def = stageDef(), b = this.of(def); box.hidden = !b; if (box.hidden) return;
    $('lbStage').textContent = def.name; $('lbKick').textContent = 'Leaderboard' + (b.sub ? ' · ' + b.sub : '');
    $('lbGhost').style.display = b.far ? 'none' : ''; this.loadGhost(); this.ghostLabel();
    const fl = $('lbFilter'); fl.textContent = '';
    const mineOnly = this.car !== 'all';
    for (const [v, label] of [['all', 'All cars'], ['mine', CARS[G.carKey] ? CARS[G.carKey].name : G.carKey]]) {
      const b = document.createElement('button'); b.className = 'choice'; b.textContent = label; b.setAttribute('aria-pressed', String(v === 'all' ? !mineOnly : mineOnly));
      b.onclick = () => { this.car = v; this.render(); }; fl.appendChild(b);
    }
    const out = $('lbRows'), you$ = $('lbYou'), at = b.key + '|' + (mineOnly ? G.carKey : '');
    let rows; try { rows = await this.rows(b.key, mineOnly ? G.carKey : null); } catch (e) { out.textContent = 'The leaderboard can’t be reached right now.'; you$.textContent = ''; this.fit(); $('lbMine').textContent = ''; return; }
    const now = this.of(stageDef()); if (stageDef() !== def || !now || now.key !== b.key || (this.car !== 'all') !== mineOnly) return; // the player moved on (or to another setting) while it loaded
    const back = this.shown === at ? $('lbScroll').scrollTop : 0; this.shown = at; // another board starts at its top
    out.textContent = ''; you$.textContent = '';
    const list = rows, me = this.name();
    if (!list.length) { const d = document.createElement('div'); d.style.gridColumn = '1/-1'; d.textContent = b.far ? 'No distances with these settings yet. Drive to be the first.' : mapChanged(def.id) ? 'Map changed · times reset. Finish this stage to be the first on the new layout.' : 'No times yet. Finish this stage to be the first.'; out.appendChild(d); this.fit(); $('lbMine').textContent = ''; return; }
    const cell = (txt, cls, out = $('lbRows')) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = txt; out.appendChild(s); return s; };
    list.slice(0, this.TOP).forEach((r, i) => {
      const top = i < 3 ? ' top' : '', mine = this.mine(r) ? ' me' : '';
      if (i < 3) { const d = document.createElement('i'); d.className = 'mdot ' + ['gold', 'silver', 'bronze'][i]; d.title = ['1st', '2nd', '3rd'][i]; out.appendChild(d); } else cell(String(i + 1), 'n');
      const nm = cell(String(r.name), (top + mine).trim()); UNI.tag(nm, r.u); if (i === 0 && !b.far) this.playBtn(nm, b.key, r, at); cell(CARS[r.car] ? CARS[r.car].name : String(r.car), 'c'); cell(b.fmt(+r.time), 't' + top); // UNI.tag: the player's university (g8u_uni)
      if (i === 2 && list.length > 3) { const sep = document.createElement('div'); sep.className = 'sep'; out.appendChild(sep); }
    });
    this.fit(); $('lbScroll').scrollTop = back; this.fit();
    // not among them: your place, time and what is missing to the last one shown
    if (list.you && !ACCT.user && list.you.name !== me && !this.told) { this.told = true; this.rename(me); } // a name changed before the server was told
    const myIdx = list.findIndex(r => this.mine(r)), you = myIdx >= 0 ? { rank: myIdx + 1, car: list[myIdx].car, time: list[myIdx].time, name: list[myIdx].name, u: list[myIdx].u } : list.you;
    if (you && you.rank > this.TOP) {
      const sep = document.createElement('div'); sep.className = 'sep'; you$.appendChild(sep);
      cell(String(you.rank), 'n me', you$); UNI.tag(cell(String(you.name), 'me', you$), you.u); const last = list[this.TOP - 1].time; // a tie doesn't get in
      cell(b.far ? `${Math.max(1, Math.ceil(last - you.time))} m to top ${this.TOP}` : `${Math.max(0.01, you.time - last).toFixed(2)} s to top ${this.TOP}`, 'c', you$); cell(b.fmt(+you.time), 't', you$);
    }
    const ord = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); // 11th, 21st, 22nd
    $('lbMine').textContent = you ? `You (${you.name}): ${ord(you.rank)} of ${list.total} · ${b.fmt(+you.time)}` : b.far ? `Drive with these settings to get on the board as ${me}.` : mapChanged(def.id) ? `Map changed · times reset. Finish this stage to get on the board as ${me}.` : `Finish this stage to get on the board as ${me}.`;
  },
};

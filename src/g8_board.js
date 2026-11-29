/* ============================================================
   Leaderboards (website only): the best time per driver and car on each stage, kept by the server (server/).
   Self-contained: it switches itself on only when the page is served by the Quiet Gravel server, and hooks in by
   wrapping showResults, lapDone and renderTitle. To remove it: delete this file and its entry in build.sh.
   A run counts only with the default Physics and Car settings (a 3x engine would win otherwise); a finished stage
   sends its total, a circuit sends each new personal-best lap. Times are as honest as the players: this is for friends.
   ============================================================ */
const LB_ENABLED = true;
const LB = {
  on: false, cache: new Map(), car: 'all',
  async init() {
    if (!LB_ENABLED || !/^https?:$/.test(location.protocol) || (window.claude && window.claude.use)) return;
    try { const r = await fetch('/api/health', { cache: 'no-store' }); const j = r.ok ? await r.json() : null; this.on = !!(j && j.ok); } catch (e) { }
    if (!this.on) return;
    this.buildUI();
    // hook in without touching g_game.js
    const sr = showResults, ld = lapDone, rt = renderTitle;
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
    try {
      const r = await fetch('/api/lb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stage: this.stageKey(def.id), car: G.carKey, name: this.name(), time: Math.round(time * 100) / 100 }) });
      if (r.ok) { this.cache.delete(this.stageKey(def.id)); this.note(`On the leaderboard as ${this.name()}.`); this.render(); }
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
    css.textContent = `.lbbox{display:flex;flex-direction:column;gap:4px}
.lbrows{display:grid;grid-template-columns:1.6em minmax(0,1fr) auto auto;gap:2px 12px;font-size:12.5px;color:var(--ink-2);align-items:baseline}
.lbrows .t{font-family:var(--f-mono);color:var(--ink)}.lbrows .n{font-family:var(--f-mono);font-size:11px;color:var(--ink-3)}
.lbrows .c{font-size:11px;color:var(--ink-3)}.lbrows .me{color:var(--accent)}
.lbfilter{display:flex;gap:4px 14px;flex-wrap:wrap}.lbfilter .choice{font-size:12px;padding:2px 0}
.lbnote{font-size:12px;color:var(--accent);min-height:1em}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.className = 'lbbox'; box.id = 'lbBox';
    box.innerHTML = '<div class="kicker">Leaderboard</div><div class="lbfilter" id="lbFilter"></div><div class="lbrows" id="lbRows"></div><div class="lbnote" id="lbNote"></div>';
    const anchor = $('titleBest'); anchor.parentNode.insertBefore(box, anchor.nextSibling);
  },
  note(t) { const e = $('lbNote'); if (e) e.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { if ($('lbNote')) $('lbNote').textContent = ''; }, 6000); popup(t.length < 40 ? t : 'Leaderboard updated'); },
  async render() {
    const box = $('lbBox'); if (!box) return;
    const def = stageDef(); box.hidden = !def; if (!def) return;
    const fl = $('lbFilter'); fl.textContent = '';
    for (const [v, label] of [['all', 'All cars'], [G.carKey, CARS[G.carKey] ? CARS[G.carKey].name : G.carKey]]) {
      const b = document.createElement('button'); b.className = 'choice'; b.textContent = label; b.setAttribute('aria-pressed', String(this.car === v || (v !== 'all' && this.car !== 'all')));
      b.onclick = () => { this.car = v; this.render(); }; fl.appendChild(b);
    }
    const out = $('lbRows'), want = def.id; out.textContent = '';
    let rows; try { rows = await this.rows(def.id); } catch (e) { out.textContent = 'The leaderboard can’t be reached right now.'; return; }
    if (stageDef() !== def || want !== def.id) return; // the player moved on while it loaded
    const list = this.car === 'all' ? rows : rows.filter(r => r.car === G.carKey);
    if (!list.length) { const d = document.createElement('div'); d.style.gridColumn = '1/-1'; d.textContent = 'No times yet. Finish this stage to be the first.'; out.appendChild(d); return; }
    const mine = this.name();
    list.slice(0, 10).forEach((r, i) => {
      const me = r.name === mine, cells = [[String(i + 1), 'n'], [String(r.name), me ? 'me' : ''], [CARS[r.car] ? CARS[r.car].name : String(r.car), 'c'], [fmtTime(+r.time), 't']];
      for (const [txt, cls] of cells) { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = txt; out.appendChild(s); }
    });
  },
};

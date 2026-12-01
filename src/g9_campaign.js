/* ============================================================
   The campaign: every stage in a fixed order through the seasons (SEASONS in g0_stages), shown as a map seen from
   above. Bronze on a stage unlocks the next; the random stage opens once all of them are beaten. Progress is simply
   your best time against the medal times, so it lives in the same per-stage best times as before.
   ============================================================ */
// rewards: a paint job for gold on twelve stages (one paint each, no two alike), a car for bronze on a season finale (and the F1 for the racetrack),
// Solid Gold for gold everywhere
const SKIN_FOR_GOLD = {
  'pedal-to-the-metal': 'police', 'coastal-tarmac': 'riviera', 'harbour-gymkhana': 'dockyard', 'night-pines': 'neon',
  'quiet-park': 'chequered', 'iron-works': 'rust', 'raemistrasse': 'eth', 'carrier-run': 'flightdeck', 'everglades': 'ranger', 'florida-keys': 'miami',
  'frozen-lake': 'aurora', 'alpine-lift': 'edelweiss',
};
const CAR_UNLOCKS = { piuma: 'super-special', seiza: 'pedal-to-the-metal', meridian: 'marathon', taurus: 'col-du-ciel', vortex: 'quiet-park' };
const CAMP = {
  // campaign progress keeps its own best time per stage, set only by runs on the default Physics and Car settings
  // (a 3x engine would make every gold easy). Your plain best time (qg:best) still counts every run
  best(id) { return store.get('qg:camp:' + id, null); },
  medal(id) { return medalFor(this.best(id), MEDALS[id]); },
  ranked() { return TUNE_DEFS.every(d => (d.tab !== 'physics' && d.tab !== 'car') || TUNE.v[d.id] === d.def); },
  // a finished campaign run (or a circuit's lap): returns the lines it unlocked, or why it didn't count
  record(id, t) {
    if (G.sel.tab === 'multi' || G.sel.tab === 'lab' || !MEDALS[id] || CAMPAIGN.indexOf(id) < 0) return { lines: [], counted: false };
    if (!this.ranked()) return { lines: [], counted: false, why: 'Not counted for the campaign: your Physics or Car settings differ from the defaults.' };
    const prev = this.best(id), items = this.afterRun(id, prev, t);
    if (prev == null || t < prev) store.set('qg:camp:' + id, t);
    this.paints(); // a gold just won: its paint is yours for good
    return { lines: items.map(u => u.text), items, counted: true };
  },
  beaten(id) { return !!this.medal(id); },
  unlocked(id) {
    if (id === 'random') return CAMPAIGN.every(s => this.beaten(s));
    const i = CAMPAIGN.indexOf(id); return i <= 0 || this.beaten(CAMPAIGN[i - 1]);
  },
  // the stage to play next: the first one without a medal (or the last one when everything is done)
  current() { return CAMPAIGN.find(s => !this.beaten(s)) || CAMPAIGN[CAMPAIGN.length - 1]; },
  next(id) { const i = CAMPAIGN.indexOf(id); return i >= 0 && i < CAMPAIGN.length - 1 ? CAMPAIGN[i + 1] : CAMPAIGN.every(s => this.beaten(s)) ? 'random' : null; },
  counts() { let done = 0, gold = 0; for (const s of CAMPAIGN) { const m = this.medal(s); if (m) done++; if (m === 'gold') gold++; } return { done, gold, n: CAMPAIGN.length }; },
  // online races ignore the campaign: every car and paint is open in the Multiplayer tab
  carUnlocked(k) { if (CARS[k] && CARS[k].lab) return typeof LAB !== 'undefined' && LAB.on(CARS[k].lab); return G.sel.tab === 'multi' || G.sel.tab === 'lab' || G.sel.tab === 'traffic' || !CAR_UNLOCKS[k] || this.beaten(CAR_UNLOCKS[k]); },
  allGold() { return CAMPAIGN.every(s => this.medal(s) === 'gold'); },
  skinStage(sk) { return Object.keys(SKIN_FOR_GOLD).find(id => SKIN_FOR_GOLD[id] === sk); },
  // paints you have won (qg:paints): a paint is yours for good once you take its stage's gold in the campaign (Solid Gold:
  // gold everywhere). Reset campaign never takes one away, and the Multiplayer tab opens none: there you drive what you
  // have won. Golds you hold right now are folded in whenever the list is read (that also brings in golds from before it)
  paints() {
    const own = store.get('qg:paints', []), set = new Set(Array.isArray(own) ? own : []), n = set.size;
    for (const id of Object.keys(SKIN_FOR_GOLD)) if (this.medal(id) === 'gold') set.add(SKIN_FOR_GOLD[id]);
    if (this.allGold()) set.add('gold');
    if (set.size !== n) store.set('qg:paints', [...set]);
    return set;
  },
  skinUnlocked(sk) { return sk === 'factory' || this.paints().has(sk); },
  skinHow(sk) { return sk === 'gold' ? 'Gold on every campaign stage' : `Gold on ${STAGE_BY_ID[this.skinStage(sk)].name} in the campaign`; },
  carHow(k) { return `Bronze on ${STAGE_BY_ID[CAR_UNLOCKS[k]].name}`; },
  // the garage lists cars and paints in the order the campaign hands them out: the Cuneo (the car you start with) and
  // the factory paint first, then by the stage that unlocks each (CAMPAIGN order), Solid Gold last
  stageAt(id) { const i = CAMPAIGN.indexOf(id); return i < 0 ? CAMPAIGN.length : i; },
  carOrder() { const at = (k) => CAR_UNLOCKS[k] ? this.stageAt(CAR_UNLOCKS[k]) : -1; return CARS_BY_MODE.rally.filter(k => this.carUnlocked(k) || !CARS[k].lab).sort((a, b) => at(a) - at(b)); }, // a lab car only while its experiment is on
  skinOrder() { const at = (sk) => sk === 'factory' ? -1 : sk === 'gold' ? CAMPAIGN.length + 1 : this.stageAt(this.skinStage(sk)); return Object.keys(SKINS).sort((a, b) => at(a) - at(b)); },
  // the paint on a car: what you picked for it, if it is unlocked
  skinOf(k) { const sk = (G.sel.skins || {})[k] || 'factory'; return SKINS[sk] && this.skinUnlocked(sk) ? sk : 'factory'; },
  colorsOf(k, sk) { const s = SKINS[sk || this.skinOf(k)] || {}, o = {}; for (const f of ['body', 'stripe', 'hub', 'metal', 'rough', 'decal', 'lightbar', 'shine']) if (s[f] != null) o[f] = s[f]; return o; },
  // what a stage gives you (title detail)
  rewardsOf(id) { const r = []; const car = Object.keys(CAR_UNLOCKS).find(k => CAR_UNLOCKS[k] === id); if (car) r.push(`Bronze: the ${CARS[car].name}`); if (SKIN_FOR_GOLD[id]) r.push(`Gold: ${SKINS[SKIN_FOR_GOLD[id]].name} paint`); return r; },
  seasonOf(id) { return SEASONS.find(s => s.stages.includes(id)); },
  // in the campaign tab a locked stage can't be selected: fall back to the one you're on
  ensure() { if (G.sel.tab === 'campaign' && !this.unlocked(G.sel.stageId)) { G.sel.stageId = this.current(); saveSel(); return true; } return false; },

  /* ---------- the map ---------- */
  // node positions down a winding road, a band of country per season behind it
  layout() {
    if (this.L) return this.L;
    const W = 320, nodes = [], bands = []; let y = 58, i = 0;
    SEASONS.forEach((S, si) => {
      const y0 = y - 40;
      for (const id of S.stages) { nodes.push({ id, x: 160 + 92 * Math.sin(i * 1.02 + 0.5), y, season: S.key, n: i + 1 }); y += 64; i++; }
      bands.push({ S, y0, y1: y - 64 + 40 }); y += 34;
    });
    nodes.push({ id: 'random', x: 160 + 92 * Math.sin(i * 1.02 + 0.5), y, season: 'random', n: 0 });
    bands.push({ S: { key: 'random', name: 'Anywhere' }, y0: y - 40, y1: y + 46 });
    return (this.L = { W, H: y + 60, nodes, bands });
  },
  svg() {
    const { W, H, nodes, bands } = this.layout(), rnd = rngTools(mulberry32(911));
    const COL = { summer: '#ead8ac', autumn: '#d8c39a', winter: '#eef1f2', spring: '#d3e3b2', florida: '#9fd6d2', random: '#e7e2d6' };
    const near = (x, y, r) => nodes.some(n => (n.x - x) ** 2 + (n.y - y) ** 2 < r * r) || nodes.some((n, k) => k && segDist(x, y, nodes[k - 1], n) < r * 0.55);
    const segDist = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a.x - t * dx, y - a.y - t * dy); };
    let s = `<svg class="cmapsvg" viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Campaign map">`;
    // the country: a band per season with wavy edges, then what grows there
    for (const b of bands) {
      const k = b.S.key, wav = (y, ph) => { let d = ''; for (let x = 0; x <= W; x += 20) d += `L${x},${(y + Math.sin(x / 37 + ph) * 6).toFixed(1)}`; return d; };
      let d = `M0,${b.y0}` + wav(b.y0, b.y0) + `L${W},${b.y1}`; for (let x = W; x >= 0; x -= 20) d += `L${x},${(b.y1 + Math.sin(x / 41 + b.y1) * 6).toFixed(1)}`; d += 'Z';
      s += `<path d="${d}" fill="${COL[k]}"/>`;
      for (let q = 0; q < 46; q++) {
        const x = 8 + rnd.f() * (W - 16), y = b.y0 + 12 + rnd.f() * (b.y1 - b.y0 - 24); if (near(x, y, 26)) continue;
        const r = 3 + rnd.f() * 4;
        if (k === 'summer') s += rnd.chance(0.25) ? `<ellipse cx="${x}" cy="${y}" rx="${r * 3}" ry="${r * 1.2}" fill="#dcc591"/>` : rnd.chance(0.3) ? `<ellipse cx="${x}" cy="${y}" rx="${r * 0.45}" ry="${r * 1.5}" fill="#6f7a55"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="${rnd.pick(['#9aa070', '#8a956a', '#a3a67e'])}"/>`;
        else if (k === 'autumn') s += rnd.chance(0.15) ? `<ellipse cx="${x}" cy="${y}" rx="${r * 2}" ry="${r * 0.8}" fill="#9fb0b0"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="${rnd.pick(['#c47b44', '#d2a04c', '#aa5b37', '#8d6b3b'])}"/>`;
        else if (k === 'winter') s += rnd.chance(0.75) ? `<path d="M${x},${y - r * 1.8}L${x + r},${y + r}L${x - r},${y + r}Z" fill="${rnd.pick(['#4c675d', '#557064'])}"/><path d="M${x},${y - r * 1.8}L${x + r * 0.4},${y - r * 0.6}L${x - r * 0.4},${y - r * 0.6}Z" fill="#fff"/>` : `<ellipse cx="${x}" cy="${y}" rx="${r * 2.5}" ry="${r}" fill="#dde4e8"/>`;
        else if (k === 'spring') s += rnd.chance(0.45) ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${rnd.pick(['#f2b8c8', '#f6d0dc', '#ffffff'])}"/>` : `<circle cx="${x}" cy="${y}" r="${r * 0.9}" fill="${rnd.pick(['#8fb36a', '#7fa65e', '#a3c47c'])}"/>`;
        else if (k === 'florida') s += rnd.chance(0.5) ? `<ellipse cx="${x}" cy="${y}" rx="${r * 2.4}" ry="${r * 1.3}" fill="#efe1bd"/>` + (rnd.chance(0.7) ? `<g stroke="#4f8a50" stroke-width="1.6" stroke-linecap="round">${[0, 1.3, 2.6, 3.9, 5.2].map(a => `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * r * 1.4).toFixed(1)}" y2="${(y + Math.sin(a) * r * 1.4).toFixed(1)}"/>`).join('')}</g>` : '') : `<path d="M${x - r},${y}q${r / 2},-3 ${r},0t${r},0" stroke="#7fc0bc" fill="none"/>`;
        else s += `<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="#d8d2c4"/>`;
      }
      s += `<text x="${k === 'random' ? 12 : 12}" y="${b.y0 + 26}" class="cseason">${b.S.name}</text>`;
    }
    // the road: drawn solid as far as you've got, dashed beyond
    const reach = nodes.reduce((m, n, k) => this.unlocked(n.id) ? k : m, 0);
    const pathD = (a, b) => { let d = `M${nodes[a].x},${nodes[a].y}`; for (let k = a + 1; k <= b; k++) { const p = nodes[k - 1], n = nodes[k], my = (p.y + n.y) / 2; d += `C${p.x},${my} ${n.x},${my} ${n.x},${n.y}`; } return d; };
    s += `<path d="${pathD(0, nodes.length - 1)}" fill="none" stroke="#2a2824" stroke-opacity=".35" stroke-width="2" stroke-dasharray="3 5"/>`;
    if (reach > 0) s += `<path d="${pathD(0, reach)}" fill="none" stroke="#2a2824" stroke-width="2.6"/>`;
    // the stops
    const cur = this.current();
    for (const n of nodes) {
      const open = this.unlocked(n.id), md = n.id === 'random' ? null : this.medal(n.id), sel = G.sel.stageId === n.id, name = n.id === 'random' ? 'Random stage' : STAGE_BY_ID[n.id].name;
      const fill = open ? '#f6f2e8' : '#cfcac0';
      const left = n.x > 160, tx = left ? n.x - 20 : n.x + 20;
      s += `<g class="cnode${open ? '' : ' locked'}${sel ? ' sel' : ''}" data-id="${n.id}" tabindex="0" role="button" aria-label="${name}${open ? (md ? ', ' + md : '') : ', locked'}">`;
      { const tw = name.length * 6.4 + 6, x0 = left ? tx - tw : n.x - 22, x1 = left ? n.x + 22 : tx + tw; s += `<rect x="${x0.toFixed(1)}" y="${n.y - 24}" width="${(x1 - x0).toFixed(1)}" height="48" fill="#000" fill-opacity="0"/>`; } // the whole pin and its name: a 44 px target even where the map is drawn a little smaller
      if (n.id === cur && open && !md) s += `<circle class="cpulse" cx="${n.x}" cy="${n.y}" r="15" fill="none" stroke="#e07a3c" stroke-width="2"/>`;
      if (sel) s += `<circle cx="${n.x}" cy="${n.y}" r="18.5" fill="none" stroke="#2a2824" stroke-width="2"/>`;
      // a won stage: its medal (medalSVG, as on the world map: the stage's number, its name round the rim, the blue and red ribbon), the disc where the pin was
      if (md) { const k = 0.76; s += medalSVG(md, { label: n.n, name: STAGE_BY_ID[n.id] ? STAGE_BY_ID[n.id].name : '', attrs: `x="${(n.x - 24 * k).toFixed(1)}" y="${(n.y - 41 * k).toFixed(1)}" width="${(48 * k).toFixed(1)}" height="${(62 * k).toFixed(1)}"` }); }
      else {
        s += `<circle cx="${n.x}" cy="${n.y}" r="13" fill="${fill}" stroke="${open ? '#2a2824' : '#9a958a'}" stroke-width="1.4"/>`;
        if (!open) s += `<g fill="none" stroke="#6f6b63" stroke-width="1.6"><path d="M${n.x - 3.4},${n.y - 1}v-2.4a3.4,3.4 0 0 1 6.8,0v2.4"/><rect x="${n.x - 5}" y="${n.y - 1}" width="10" height="7.5" rx="1.2" fill="#6f6b63" stroke="none"/></g>`;
        else s += `<text x="${n.x}" y="${n.y + 3.6}" class="cnum">${n.id === 'random' ? '?' : n.n}</text>`;
      }
      s += `<text x="${tx}" y="${n.y + 4}" class="clabel${open ? '' : ' off'}" text-anchor="${left ? 'end' : 'start'}">${name}</text></g>`;
    }
    return s + '</svg>';
  },
  renderMap(box) {
    box.classList.add('cmap'); box.innerHTML = this.svg();
    box.querySelectorAll('.cnode').forEach(g => {
      const id = g.dataset.id, pick = () => {
        if (!this.unlocked(id)) { const i = CAMPAIGN.indexOf(id), prev = i > 0 ? STAGE_BY_ID[CAMPAIGN[i - 1]].name : null; this.note(id === 'random' ? 'Beat every stage to open the random stage.' : `Locked: get bronze on ${prev} first.`); return; }
        if (G.sel.stageId === id) return; withLoader(() => { G.sel.stageId = id; saveSel(); newStage(id === 'random' ? randomSeed() : undefined); renderTitle(); });
      };
      g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); pick(); } });
    });
    // keep the selected stop in view
    const sel = box.querySelector('.cnode.sel'); if (sel && !this.scrolled) { this.scrolled = true; requestAnimationFrame(() => { const n = this.layout().nodes.find(q => q.id === G.sel.stageId); if (n) box.scrollTop = Math.max(0, n.y / this.layout().H * box.scrollHeight - box.clientHeight / 2); }); }
  },
  note(t) { const e = $('campNote'); if (!e) return; e.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { e.textContent = ''; }, 4000); },
  // after a finish: everything this run opened up (results screen): [{ kind: stage | random | car | paint, key, text }].
  // Call before the new best is stored
  afterRun(id, prevBest, total) {
    if (!MEDALS[id] || CAMPAIGN.indexOf(id) < 0) return [];
    const m = MEDALS[id], was = medalFor(prevBest, m), now = medalFor(Math.min(total, prevBest == null ? 1e9 : prevBest), m), out = [];
    if (!was && now) {
      const nx = this.next(id); if (nx) out.push(nx === 'random' ? { kind: 'random', key: 'random', text: 'Every stage beaten: the random stage is open' } : { kind: 'stage', key: nx, text: `Unlocked: ${STAGE_BY_ID[nx].name}` });
      const car = Object.keys(CAR_UNLOCKS).find(k => CAR_UNLOCKS[k] === id); if (car) out.push({ kind: 'car', key: car, text: `New car: the ${CARS[car].name}` });
    }
    if (now === 'gold' && was !== 'gold') {
      // a paint you already own (won before a campaign reset) isn't new
      const own = this.paints();
      if (SKIN_FOR_GOLD[id] && !own.has(SKIN_FOR_GOLD[id])) out.push({ kind: 'paint', key: SKIN_FOR_GOLD[id], text: `New paint: ${SKINS[SKIN_FOR_GOLD[id]].name}` });
      if (!own.has('gold') && CAMPAIGN.every(s => s === id || this.medal(s) === 'gold')) out.push({ kind: 'paint', key: 'gold', text: 'Gold everywhere: Solid Gold paint' });
    }
    return out;
  },
};

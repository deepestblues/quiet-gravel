/* ============================================================
   The campaign: every stage in a fixed order through the seasons (SEASONS in g0_stages), shown as a map seen from
   above. Bronze on a stage unlocks the next; the random stage opens once all of them are beaten. Progress is simply
   your best time against the medal times, so it lives in the same per-stage best times as before.
   ============================================================ */
// rewards: a paint job for gold on twelve stages (one paint each, no two alike), a car for bronze on a season finale,
// Solid Gold for gold everywhere
const SKIN_FOR_GOLD = {
  'pedal-to-the-metal': 'police', 'coastal-tarmac': 'riviera', 'harbour-gymkhana': 'dockyard', 'night-pines': 'neon',
  'quiet-park': 'chequered', 'iron-works': 'rust', 'raemistrasse': 'eth', 'carrier-run': 'flightdeck', 'everglades': 'ranger',
  'frozen-lake': 'aurora', 'alpine-lift': 'edelweiss',
};
const CAR_UNLOCKS = { piuma: 'super-special', cuneo: 'pedal-to-the-metal', seiza: 'marathon', taurus: 'col-du-ciel', fjord: 'alpine-lift', mesa: 'everglades' };
const CAMP = {
  // campaign progress keeps its own best time per stage, set only by runs that count (medalWhy in g4_extras)
  // (a 3x engine would make every gold easy). 
  // its key: one per layout (RECORD_VERSIONS), so a time from before a stage changed never sets its medal
  key(id) { const v = (typeof RECORD_VERSIONS !== 'undefined' && RECORD_VERSIONS[id]) || 1; return 'qg:camp:' + id + (v > 1 ? '@' + v : ''); },
  best(id) { return store.get(this.key(id), null); },
  // your best on the stage's older layouts: it keeps the stage beaten (what it opened stays open), never its medal
  older(id) { const v = (typeof RECORD_VERSIONS !== 'undefined' && RECORD_VERSIONS[id]) || 1; let t = null; for (let k = 1; k < v; k++) { const x = store.get('qg:camp:' + id + (k > 1 ? '@' + k : ''), null); if (x != null && (t == null || x < t)) t = x; } return t; },
  medal(id) { return medalFor(this.best(id), MEDALS[id]); },
  // a finished campaign run (or a circuit's lap): returns the lines it unlocked, or why it didn't count. Only the Campaign
  // tab counts: a gold anywhere else (Multiplayer, Daily, Traffic, Lab, an online race) never sets a medal, so never a paint
  record(id, t) {
    if (G.sel.tab !== 'campaign' || !MEDALS[id] || CAMPAIGN.indexOf(id) < 0) return { lines: [], counted: false };
    const why = medalWatch(); if (why) return { lines: [], counted: false, why: medalMsg(why) };
    const prev = this.best(id), items = this.afterRun(id, prev, t);
    if (prev == null || t < prev) store.set(this.key(id), t);
    this.paints(); // a gold just won: its paint is yours for good
    return { lines: items.map(u => u.text), items, counted: true };
  },
  // beaten: a medal on this layout, or a time on an older one that beats this layout's bronze, or (a stage whose layout
  // changed so much that no time from before can, Carrier Run's cut from 5.1 to 3.5 km) any time on an older layout
  // once a stage after it is beaten: you got past it then. Before, such a stage counted as not beaten again, the map's
  // next stop bounced on it, though the stages after it had medals
  beaten(id) { return this.done(id) || (this.older(id) != null && CAMPAIGN.slice(CAMPAIGN.indexOf(id) + 1).some(s => this.done(s))); },
  done(id) { return !!this.medal(id) || !!medalFor(this.older(id), MEDALS[id]) || this.bronzeWas(id); },
  // beaten under the bronze before it was tightened (BRONZE_WAS, 2026-12-09): what it opened stays open
  bronzeWas(id) { const b = BRONZE_WAS[id], t = [this.best(id), this.older(id)].filter(x => x != null); return b != null && t.some(x => x <= b); },
  unlocked(id) {
    if (id === 'random') return CAMPAIGN.every(s => this.beaten(s));
    const i = CAMPAIGN.indexOf(id); return i <= 0 || this.beaten(CAMPAIGN[i - 1]) || this.beaten(id); // a stage you have beaten stays open when the order changes
  },
  // the stage to play next: the first one without a medal (or the last one when everything is done)
  current() { return CAMPAIGN.find(s => !this.beaten(s)) || CAMPAIGN[CAMPAIGN.length - 1]; },
  next(id) { if (id === 'tutorial') return CAMPAIGN[0]; const i = CAMPAIGN.indexOf(id); return i >= 0 && i < CAMPAIGN.length - 1 ? CAMPAIGN[i + 1] : CAMPAIGN.every(s => this.beaten(s)) ? 'random' : null; },
  counts() { let done = 0, gold = 0; for (const s of CAMPAIGN) { const m = this.medal(s); if (this.beaten(s)) done++; if (m === 'gold') gold++; } return { done, gold, n: CAMPAIGN.length }; },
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
  // a paint is won only by a gold in the campaign tab (record: never the Multiplayer, Daily, Traffic or Lab tab), and says so
  skinHow(sk) { return sk === 'gold' ? 'Gold on every stage · campaign only' : this.retired(sk) ? 'No longer won' : `Gold on ${STAGE_BY_ID[this.skinStage(sk)].name} · campaign only`; },
  carHow(k) { return `Bronze on ${STAGE_BY_ID[CAR_UNLOCKS[k]].name}`; },
  // the garage lists cars and paints in the order the campaign hands them out: the Meridian (the car you start with) and
  // the factory paint first, then by the stage that unlocks each (CAMPAIGN order), Solid Gold last
  stageAt(id) { const i = CAMPAIGN.indexOf(id); return i < 0 ? CAMPAIGN.length : i; },
  carOrder() { const at = (k) => CAR_UNLOCKS[k] ? this.stageAt(CAR_UNLOCKS[k]) : -1; return CARS_BY_MODE.rally.filter(k => this.carUnlocked(k) || !CARS[k].lab).sort((a, b) => at(a) - at(b)); }, // a lab car only while its experiment is on
  // a paint whose stage is gone (Miami, with Florida Keys) stays with those who won it and is hidden from everyone else
  retired(sk) { return sk !== 'factory' && sk !== 'gold' && !this.skinStage(sk); },
  skinOrder() { const at = (sk) => sk === 'factory' ? -1 : sk === 'gold' ? CAMPAIGN.length + 1 : this.stageAt(this.skinStage(sk)); return Object.keys(SKINS).filter(sk => !this.retired(sk) || this.skinUnlocked(sk)).sort((a, b) => at(a) - at(b)); },
  // the paint on a car: what you picked for it, if it is unlocked
  skinOf(k) { const sk = (G.sel.skins || {})[k] || 'factory'; return SKINS[sk] && this.skinUnlocked(sk) ? sk : 'factory'; },
  colorsOf(k, sk) { const s = SKINS[sk || this.skinOf(k)] || {}, o = {}; for (const f of ['body', 'stripe', 'hub', 'metal', 'rough', 'decal', 'lightbar', 'shine']) if (s[f] != null) o[f] = s[f]; return o; },
  // what a stage gives you (title detail)
  rewardsOf(id) { const r = []; const car = Object.keys(CAR_UNLOCKS).find(k => CAR_UNLOCKS[k] === id); if (car) r.push(`Bronze: the ${CARS[car].name}`); if (SKIN_FOR_GOLD[id]) r.push(`Gold: ${SKINS[SKIN_FOR_GOLD[id]].name} paint`); return r; },
  seasonOf(id) { return SEASONS.find(s => s.stages.includes(id)); },
  // in the campaign tab a locked stage can't be selected: fall back to the one you're on
  ensure() { if (G.sel.tab === 'campaign' && !this.unlocked(G.sel.stageId)) { G.sel.stageId = this.current(); saveSel(); return true; } return false; },

  note(t) { const e = $('campNote'); if (!e) return; e.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { e.textContent = ''; }, 4000); },
  // after a finish: everything this run opened up (results screen): [{ kind: stage | random | car | paint, key, text }].
  // Call before the new best is stored
  afterRun(id, prevBest, total) {
    if (!MEDALS[id] || CAMPAIGN.indexOf(id) < 0) return [];
    const m = MEDALS[id], was = medalFor(prevBest, m), now = medalFor(Math.min(total, prevBest == null ? 1e9 : prevBest), m), out = [];
    if (!was && now && !this.beaten(id)) { // beaten on an older layout: what it opened is open already
      const nx = this.next(id); if (nx) out.push(nx === 'random' ? { kind: 'random', key: 'random', text: 'Every stage beaten: the random stage is open' } : { kind: 'stage', key: nx, text: `Unlocked: ${STAGE_BY_ID[nx].name}` });
      const car = Object.keys(CAR_UNLOCKS).find(k => CAR_UNLOCKS[k] === id); if (car) out.push({ kind: 'car', key: car, text: `New car: the ${CARS[car].name}` });
    }
    if (now === 'gold' && was !== 'gold') {
      // a paint you already own (won before a campaign reset) isn't new
      const own = this.paints();
      if (SKIN_FOR_GOLD[id] && !own.has(SKIN_FOR_GOLD[id])) out.push({ kind: 'paint', key: SKIN_FOR_GOLD[id], text: `New paint: ${SKINS[SKIN_FOR_GOLD[id]].name}` });
      if (!own.has('gold') && CAMPAIGN.every(s => s === id || this.medal(s) === 'gold')) out.push({ kind: 'paint', key: 'gold', text: 'Gold everywhere: Solid Gold paint' });
    }
    const map = u => u.kind === 'stage' || u.kind === 'random'; // new cars and paints are shown first, then the stage it opened (Hanno)
    return [...out.filter(u => !map(u)), ...out.filter(map)];
  },
};

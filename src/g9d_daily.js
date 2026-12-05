/* ============================================================
   The daily stage: one generated stage a day (UTC), the same for everyone. Its id is daily-YYYYMMDD, so your best
   time, your ghost and the website's leaderboard (g8_board, key daily-YYYYMMDD@1) all start fresh each day. Its
   seed, region, time of day and weather come from a hash of the date. Lives in the Daily tab on the title
   (renderTitle in g_game calls DAILY.renderList); it isn't part of the campaign and has no medals.
   ============================================================ */
const DAILY = {
  BIOMES: ['sierra', 'taiga', 'vale', 'sakura', 'desert'],
  MONTHS: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  date(d = new Date()) { return d.toISOString().slice(0, 10); }, // the UTC day
  id(d) { return 'daily-' + this.date(d).replace(/-/g, ''); },
  hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }, // FNV-1a, then mixed so neighbouring dates differ in every bit
  is(id) { return /^daily-\d{8}$/.test(id || ''); },
  // today's stage (or another day's), registered in STAGE_BY_ID so the game treats it like any catalogue stage
  def(d) {
    const id = this.id(d); if (STAGE_BY_ID[id]) return STAGE_BY_ID[id];
    const h = this.hash(id), day = this.date(d), biome = this.BIOMES[h % this.BIOMES.length], label = `${+day.slice(8)} ${this.MONTHS[+day.slice(5, 7) - 1]}`;
    const def = { id, name: 'Daily · ' + label, mode: 'rally', biome, seed: 1 + ((h >>> 4) % 99998), tod: [0, 0, 1, 1, 2][(h >>> 9) % 5], weather: (h >>> 13) % 4 === 0 && biome !== 'desert' ? 'rain' : 'clear', daily: true,
      blurb: 'Today’s stage: the same for everyone, a new one every day at midnight UTC. Its leaderboard starts fresh with it.', gen: {} };
    STAGE_BY_ID[id] = def; return def;
  },
  // how long until the next one
  left() { const n = new Date(), m = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - n.getTime(), hh = Math.floor(m / 3600000), mm = Math.floor(m / 60000) % 60; return hh ? `${hh} h ${mm} min` : `${mm} min`; },
  // the Daily tab: a card for today's stage; a new day while the title is open swaps the stage
  renderList(box) {
    const def = this.def();
    if (G.sel.stageId !== def.id) { G.sel.stageId = def.id; saveSel(); newStage(); }
    const B = BIOMES[def.biome], card = document.createElement('div'); card.className = 'dailyCard';
    const best = medalBest('qg:best:' + def.id), y = new Date(Date.now() - 86400000);
    card.innerHTML = `<div class="kicker">Today</div><h3></h3><p class="dm"></p><p class="dl"></p><p class="dy"></p>`;
    card.querySelector('h3').textContent = def.name.replace('Daily · ', '');
    card.querySelector('.dm').textContent = `${B.name} · ${['day', 'golden hour', 'night'][def.tod]} · ${def.weather === 'clear' ? 'clear' : B.precip === 'snow' ? 'snowfall' : 'rain'}`;
    card.querySelector('.dl').textContent = (best != null ? `Your best today ${fmtShort(best)} · ` : '') + `next stage in ${this.left()}`;
    box.appendChild(card);
    // yesterday's winner, when the leaderboard is there
    if (typeof LB !== 'undefined' && LB.on) LB.rows(LB.stageKey(this.def(y).id)).then(rows => { const r = rows && rows[0], e = card.querySelector('.dy'); if (r && e) e.textContent = `Yesterday’s fastest: ${r.name} · ${fmtShort(r.time)} · ${CARS[r.car] ? CARS[r.car].name : r.car}`; }).catch(() => { });
  },
};
DAILY.def(); // today's is in STAGE_BY_ID before the saved selection is checked
{ const css = document.createElement('style'); css.textContent = `.dailyCard{display:flex;flex-direction:column;gap:6px;padding:14px 2px}.dailyCard h3{font-weight:200;font-size:30px;margin:0;line-height:1.1}.dailyCard p{margin:0;font-size:13px;color:var(--ink-2)}.dailyCard .dy{color:var(--ink-3)}`; document.head.appendChild(css); }

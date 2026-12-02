/* ============================================================
   For a brand new player: the menu tour, then the Tutorial stage (the T in front of stage 1 on the campaign map).
   - The tour (TUT.begin): a pointer and a card go round the menu, stop by stop (TUT.STOPS: the tab a stop is on and what it
     points at; a stop whose target isn't there, such as the leaderboard off the website, is left out). It starts once,
     after the first username (due, from ACCT.submit), or on the next opening if it was cut short or the player came by an
     invite link (boot, from MP.init): qg:tut is 'due' until it is finished or skipped, then 'done'. Players from before it
     have neither and never see it by themselves. It is there again under the Tutorial stage's details (Menu tour).
   - The driving lessons (TUT.LESSONS): on the Tutorial stage the game slows almost to a stop (TUT.k, the factor on the
     game's own time in loop) at each lesson until the player does what it says, then comes back up. Reading takes as long as
     it takes: nothing moves meanwhile. Each lesson comes once a run. Skip leaves for stage 1.
   The stage has no medals, times, ghost, rivals, splits or leaderboard, and isn't in CAMPAIGN: nothing of it is saved.
   ============================================================ */
// the stage: a turtle's path. The lessons find its corners in st.notes (a left, a tight right, a left hairpin, a fast right)
const TUT_PATH = (() => {
  const p = [[0, 40, 0]]; let x = 0, z = 40, h = 0; // h: heading, 0 north (-z), positive to the right (east)
  const put = () => p.push([+x.toFixed(2), +z.toFixed(2), 0]);
  const go = (L) => { const n = Math.max(1, Math.round(L / 30)); for (let k = 0; k < n; k++) { x += Math.sin(h) * L / n; z -= Math.cos(h) * L / n; put(); } };
  const turn = (R, deg) => { const a = deg * Math.PI / 180, n = Math.max(3, Math.round(Math.abs(a) * R / 7)), s = 2 * R * Math.sin(Math.abs(a) / n / 2); for (let k = 0; k < n; k++) { h += a / n / 2; x += Math.sin(h) * s; z -= Math.cos(h) * s; h += a / n / 2; put(); } };
  go(150); turn(42, -55); go(80); turn(22, 90); go(105); turn(12, -165); go(75); turn(70, 35); go(50);
  return p;
})();
STAGE_BY_ID.tutorial = { id: 'tutorial', name: 'Tutorial', mode: 'rally', biome: 'sierra', seed: 1212, tod: 0, weather: 'clear', tutorial: true, noBoard: true,
  blurb: 'Half a kilometre to learn the controls. The game slows down at each corner and shows you what to do.',
  gen: { path: TUT_PATH, setpieces: ['tutorial'], half: 4.6, surfaces: [['gravel', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 0.6, crowd: 0.5, groupB: false, runout: 90, pad: 110 } };
// what stands along it: red and white arrow boards round the outside of each corner, then olive groves, vines, cypresses, hay and
// farmhouses over every free spot the camera sees. Nothing solid within 9 m of the road: a first drive runs wide
SETPIECES.tutorial = (c) => {
  const { st, R, half, gy } = c, T = flTools(c);
  for (const n of st.notes) if (n.kind === 'corner') for (let i = n.i0 + 3; i < n.i1; i += n.hairpin ? 3 : 5) {
    const sd = n.dir === 'L' ? -1 : 1, [x, z] = st.posAt(i, sd, half + 3.4); if (!c.roadOK(x, z, 1.5)) continue;
    const yaw = st.H[i], y = gy(x, z); T.add(P.box, x, y, z, yaw, 0.12, 1.0, 0.12, '#6a5a4a'); for (let k = -1; k <= 1; k++) { const [px, pz] = T.at(x, z, yaw, k * 0.55, 0); T.add(P.box, px, y + 0.8, pz, yaw, 0.1, 0.8, 0.55, k ? '#c8452f' : '#f4efe4'); } c.occAdd(x, z, 1);
  }
  jpFill(c, T, 52, 4.2, (x, z, w, d) => {
    const r = R.f(), zone = fbm(x / 45, z / 45, 5, 2), far = d > half + 9; c.occAdd(x, z, 1.2);
    if (far && r < 0.035 && T.free(x, z, 5, 4)) { const yaw = R.f() * 3, y = T.ground(x, z, yaw, 6, 5) - 0.2; T.add(P.box, x, y, z, yaw, 6, 3.2, 5, R.pick(st.biome.house), 0.04); T.add(P.roof, x, y + 3.2, z, yaw, 6.6, 1.7, 5.6, R.pick(st.biome.roof), 0.04); c.addBox(x, z, 3, 2.5, yaw, 'house'); c.occAdd(x, z, 5); }
    else if (zone > 0.12) { if (r < 0.75) { T.add(P.box, x, gy(x, z) - 0.1, z, 0.35, 0.5, 1.0, 3.4, R.pick(['#7c8a4c', '#8a9656', '#6f7d45']), 0.08); } else if (far && r < 0.9) c.addTree(x, z, R.range(0.8, 1.1), 'olive'); } // vines in rows
    else if (far && r < 0.5) c.addTree(x, z, R.range(0.8, 1.25), 'olive');
    else if (far && r < 0.6) c.addTree(x, z, R.range(0.8, 1.1), 'cypress');
    else if (r < 0.66) c.addKnock('hay', x, z, R.f() * 3);
    else if (r < 0.9) T.add(P.ico, x, gy(x, z) + 0.2, z, R.f() * 3, R.range(0.6, 1.1), R.range(0.5, 0.8), R.range(0.6, 1.1), R.pick(st.biome.bush), 0.08);
    else T.add(P.ico, x, gy(x, z), z, R.f() * 3, R.range(0.4, 0.9), R.range(0.3, 0.6), R.range(0.4, 0.9), R.pick(st.biome.rock), 0.06);
  });
};
const TUT_K = { hold: 0.03, slow: 0.5, min: 0.9, damp: 7 }; // how slow while it waits for you, and while you do it; s a lesson stays up at least; how fast it changes
const TUT = {
  k: 1, cur: null, seen: new Set(), touring: false,
  active() { return !!(G.st && G.st.def && G.st.def.tutorial); },
  invited() { return new URLSearchParams(location.search).has('room'); },
  due() { store.set('qg:tut', 'due'); this.boot(); },
  boot() {
    if (store.get('qg:tut', null) !== 'due' || this.invited() || ACCT.asking) return;
    const H = document.documentElement; if (!H.classList.contains('intro')) return this.begin();
    const mo = new MutationObserver(() => { if (H.classList.contains('intro')) return; mo.disconnect(); this.begin(); }); mo.observe(H, { attributes: true, attributeFilter: ['class'] });
  },

  /* ---------- the menu tour ---------- */
  STOPS: [
    { head: () => `Welcome, ${MP.nick || 'driver'}`, text: 'New here? Take a one-minute tour of the menu, then learn to drive on a short stage.', next: 'Show me around' },
    { tab: 'campaign', at: () => $('tabCamp'), head: 'Campaign', text: 'The main game: 25 stages through six seasons, one after the other.', fill: t => t.replace('25', CAMPAIGN.length).replace('six', ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][SEASONS.length]) },
    { tab: 'campaign', at: () => WMAP.on && WMAP.nodes.find(n => n.id === CAMPAIGN[0]).el, focus: CAMPAIGN[0], head: 'The stages', text: 'Each medal is a stage. Win bronze on one and the next opens. Pick a medal to see its stage.' },
    { tab: 'campaign', at: () => WMAP.on && WMAP.nodes.find(n => n.id === SEASONS[2].stages[0]).el, focus: SEASONS[2].stages[0], head: 'The map', text: 'Drag the map to look ahead. Autumn, winter, spring, Florida and the desert are still locked: a padlock means a stage isn’t open yet.' },
    { tab: 'campaign', stage: CAMPAIGN[0], focus: CAMPAIGN[0], at: () => $('sdMedals'), head: 'Medal times', text: 'Finish within these times to win gold, silver or bronze.' },
    { tab: 'campaign', stage: CAMPAIGN[0], at: () => $('sdRewards'), head: 'Rewards', text: 'What a medal here unlocks: the next stage, and on some stages a new car or a paint job.' },
    { tab: 'campaign', at: () => $('titleBest'), head: 'Your best time', text: 'Your fastest run is kept here. It comes back as a ghost car to race against.' },
    { tab: 'campaign', at: () => $('lbPanel'), head: 'Leaderboard', text: 'Everyone’s fastest times on this stage. The switch lets you race the leader’s ghost.' },
    { tab: 'campaign', at: () => $('carBtn'), head: 'Garage', text: 'Your car. Open the garage to compare cars and change the paint.' },
    { tab: 'multi', at: () => $('tabMulti'), head: 'Multiplayer', text: 'Race your friends online. Every stage and car is open here.' },
    { tab: 'multi', at: () => $('mpBox'), head: 'Your room', text: 'Join a room and send your friends the invite link. One of you picks a stage and starts the race for everyone.' },
    { tab: 'daily', at: () => $('tabDaily'), head: 'Daily', text: 'A new stage every day, the same for everyone, with a leaderboard of its own.' },
    { tab: 'traffic', at: () => $('tabTraffic'), head: 'Traffic', text: 'A highway full of cars. Get as far as you can before the time runs out.' },
    { tab: 'traffic', at: () => $('stageList').firstElementChild, head: 'Traffic options', text: 'Choose how dense the traffic is, whether some of it comes towards you, and how long you drive. Car transporters have their ramp down: use it to jump.' },
    { tab: 'campaign', at: () => $('setBtn'), head: 'Settings', text: 'Controls, sound, graphics and your account. Add a password there to keep your progress on other devices.' },
    { tab: 'campaign', focus: 'tutorial', at: () => WMAP.on && WMAP.nodes.find(n => n.id === 'tutorial').el, head: 'Now drive', text: 'The T is the Tutorial: a short stage that shows you the controls. You can come back to it any time.', next: 'Drive the tutorial' },
  ],
  build() {
    if (this.el) return;
    const css = document.createElement('style'); css.textContent = `
#tut{position:fixed;inset:0;z-index:30;pointer-events:auto;overflow:hidden;touch-action:none}#tut[hidden],#tutCoach[hidden],#tutDone[hidden],.best[hidden]{display:none}
#tut.dim{background:rgba(20,18,14,.5)}
.tutring{position:absolute;left:0;top:0;border:2px solid var(--accent);border-radius:6px;box-shadow:0 0 0 200vmax rgba(20,18,14,.5);transition:transform .45s cubic-bezier(.3,.8,.3,1),width .45s cubic-bezier(.3,.8,.3,1),height .45s cubic-bezier(.3,.8,.3,1)}
.tutptr{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;transition:transform .45s cubic-bezier(.3,.8,.3,1)}
.tutptr svg{position:absolute;left:-54px;top:-22px;width:54px;height:44px;color:var(--accent);filter:drop-shadow(0 3px 5px rgba(0,0,0,.35));animation:tutbob .8s ease-in-out infinite alternate}
@keyframes tutbob{from{transform:translateX(-12px)}to{transform:translateX(-2px)}}
.tutcard{position:absolute;left:0;top:0;width:min(330px,calc(100vw - 24px));box-sizing:border-box;background:var(--paper-solid);color:var(--ink);border:1px solid var(--hair);padding:20px 22px 16px;box-shadow:0 18px 50px rgba(20,18,14,.35);transition:transform .45s cubic-bezier(.3,.8,.3,1)}
.tutcard h3{font-weight:200;font-size:28px;line-height:1.1;margin:4px 0 8px}.tutcard p{margin:0 0 14px;font-size:14.5px;line-height:1.45;color:var(--ink-2)}
.tutrow{display:flex;align-items:center;gap:16px}.tutrow .primary{padding:11px 18px;white-space:nowrap}.tutrow .sk{margin-left:auto}
body.touch .tutrow button{min-height:44px}
#tutCoach{position:absolute;left:50%;bottom:max(58px,calc(env(safe-area-inset-bottom,0px) + 46px));transform:translateX(-50%);z-index:31;width:min(440px,calc(100vw - 32px));box-sizing:border-box;pointer-events:auto;background:var(--paper-solid);color:var(--ink);border:1px solid var(--hair);border-top:3px solid var(--accent);padding:14px 20px 12px;box-shadow:0 14px 44px rgba(20,18,14,.35);display:flex;flex-direction:column;gap:8px}
#tutCoach h3{font-weight:300;font-size:22px;line-height:1.15;margin:0}#tutCoach p{margin:0;font-size:14.5px;line-height:1.4;color:var(--ink-2)}
.tutkeys{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px}.tutkeys b{font-family:var(--f-mono);font-weight:500;font-size:15px;min-width:22px;text-align:center;padding:5px 10px;border:1.5px solid var(--ink);border-bottom-width:4px;border-radius:6px;animation:tutkey 1s ease-in-out infinite}
@keyframes tutkey{50%{background:var(--accent);border-color:var(--accent);color:#fff;transform:translateY(2px)}}
body.touch #tutCoach{left:max(26px,env(safe-area-inset-left,0px));transform:none;top:84px;bottom:auto;width:min(300px,33vw);padding:10px 14px 4px;gap:5px}body.touch #tutCoach h3{font-size:18px}body.touch #tutCoach p{font-size:13px;line-height:1.3}body.touch #tutCoach button{min-height:40px}body.touch #tutCoach .tutrow{gap:8px;flex-wrap:wrap}body.touch .tutkeys b{font-size:12px;padding:3px 7px}body.touch .tutkeys{gap:5px}
.tsil.tutp,#tSteer.tutp{color:var(--accent)!important;opacity:1!important;filter:drop-shadow(0 0 10px var(--accent));animation:tutpad .7s ease-in-out infinite alternate}
@keyframes tutpad{to{filter:drop-shadow(0 0 22px var(--accent)) brightness(1.3)}}
#tutDone{z-index:7}
@media (prefers-reduced-motion:reduce){.tutptr svg,.tutkeys b,.tutp{animation:none!important}}
@media (max-height:430px){.tutcard{padding:12px 16px 8px}.tutcard h3{font-size:22px;margin:2px 0 4px}.tutcard p{font-size:13px;margin-bottom:6px}}`;
    document.head.appendChild(css);
    const mk = (id, html) => { const e = document.createElement('div'); e.id = id; e.hidden = true; e.innerHTML = html; $('ui').appendChild(e); return e; };
    this.el = mk('tut', `<div class="tutring"></div><div class="tutptr"><svg viewBox="0 0 54 44" aria-hidden="true"><path d="M2 14H26V2L52 22 26 42V30H2Z" fill="currentColor" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg></div>
<div class="tutcard" role="dialog" aria-modal="true" aria-labelledby="tutH" aria-describedby="tutP"><div class="kicker" id="tutN"></div><h3 id="tutH"></h3><p id="tutP"></p><div class="tutrow"><button class="primary" id="tutNext"></button><button class="linkbtn" id="tutBack">Back</button><button class="linkbtn sk" id="tutSkip">Skip</button></div></div>`);
    this.ring = this.el.querySelector('.tutring'); this.ptr = this.el.querySelector('.tutptr'); this.card = this.el.querySelector('.tutcard');
    $('tutNext').onclick = () => this.go(this.at + 1, 1); $('tutBack').onclick = () => this.go(this.at - 1, -1); $('tutSkip').onclick = () => this.end();
    this.coach = mk('tutCoach', '<h3 id="tcH" aria-live="polite"></h3><p id="tcP"></p><div class="tutrow"><div class="tutkeys" id="tcK"></div><button class="primary" id="tcOk">Continue</button><button class="linkbtn sk" id="tcSkip">Skip tutorial</button></div>');
    $('tcOk').onclick = () => this.ok(); $('tcSkip').onclick = () => this.leave();
    this.done = mk('tutDone', '<div class="card" role="dialog" aria-labelledby="tdH"><div class="kicker">Tutorial complete</div><h2 id="tdH">You’re ready</h2><p>That’s all you need. The co-driver calls every corner from here on.</p><div class="cardbtns"><button class="primary" id="tdGo"></button><button class="linkbtn" id="tdAgain">Again</button><button class="linkbtn" id="tdMenu">Menu</button></div></div>');
    this.done.className = 'overlay'; $('tdGo').onclick = () => nextStage(); $('tdAgain').onclick = () => startCountdown(); $('tdMenu').onclick = () => this.leave();
    const b = document.createElement('button'); b.className = 'linkbtn'; b.id = 'tutTour'; b.textContent = 'Menu tour'; b.hidden = true; b.onclick = () => this.begin(1); $('startBtn').parentNode.appendChild(b);
    // none of the game's keys during the tour: Enter or → next, ← back, Esc skips; during a lesson that only tells you something, Enter carries on
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, (e) => {
      if (this.touring && !document.documentElement.classList.contains('intro')) {
        e.stopImmediatePropagation(); if (e.type !== 'keydown' || e.metaKey || e.ctrlKey || e.altKey) return;
        const own = e.target && e.target.closest && e.target.closest('#tut button');
        if (e.code === 'Escape') this.end(); else if (e.code === 'ArrowRight') this.go(this.at + 1, 1); else if (e.code === 'ArrowLeft') this.go(this.at - 1, -1);
        else if ((e.code === 'Enter' || e.code === 'Space') && !own && !e.repeat) this.go(this.at + 1, 1); else if (e.code !== 'Tab') return; else { const bs = [...this.card.querySelectorAll('button')].filter(q => !q.hidden), i = bs.indexOf(document.activeElement); bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus(); }
        if (!own || !/Enter|Space/.test(e.code)) e.preventDefault();
      } else if (e.type === 'keydown' && !e.repeat && e.code === 'Enter' && this.cur && this.cur.info && G.state === 'run') { this.ok(); e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  },
  begin(at = 0) {
    if (this.touring || G.state !== 'title') return;
    this.build(); if ($('settings') && !$('settings').hidden) closeSettings();
    this.touring = true; this.at = -1; this.el.hidden = false; $('title').inert = true;
    if (this.at0 = at) this.again = true;
    this.go(at, 1); const f = () => { if (!this.touring) return; if (G.state !== 'title') return this.close(); this.place(); requestAnimationFrame(f); }; f();
  },
  // a stop (and, going that way, past the ones that have nothing to point at)
  go(i, dir) {
    if (this.busy) return;
    const s = this.STOPS[i]; if (i >= this.STOPS.length) return this.drive(); if (!s || (this.again && i < 1)) return;
    let tries = 0;
    const show = () => {
      this.busy = false; if (!this.touring) return;
      if (s.focus && WMAP.on) WMAP.focus(s.focus);
      const t = s.at && s.at(); if (s.focus && WMAP.on && t && !this.vis(t) && tries++ < 12) { this.busy = true; setTimeout(show, 120); return; } // the map glides there first
      if (s.at && !(t && this.vis(t))) return this.go(i + dir, dir);
      this.at = i; this.target = t || null; if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const n = this.STOPS.length - 1;
      $('tutN').textContent = i ? `${i} / ${n}` : 'Quiet Gravel'; $('tutH').textContent = typeof s.head === 'function' ? s.head() : s.head; $('tutP').textContent = s.fill ? s.fill(s.text) : s.text;
      $('tutNext').textContent = s.next || 'Next'; $('tutBack').hidden = i < 2; $('tutSkip').textContent = 'Skip';
      this.place(); $('tutNext').focus({ preventScroll: true });
    };
    const tab = { campaign: 'tabCamp', multi: 'tabMulti', daily: 'tabDaily', traffic: 'tabTraffic' }[s.tab], turn = s.tab && G.sel.tab !== s.tab, pick = s.stage && G.sel.stageId !== s.stage;
    if (!turn && !pick) return show();
    this.busy = true; if (turn) $(tab).onclick(); // the tab's own switch, behind the loader
    withLoader(() => { if (s.stage && G.sel.stageId !== s.stage && G.state === 'title') { G.sel.stageId = s.stage; saveSel(); newStage(); renderTitle(); } setTimeout(show, 60); });
  },
  vis(t) { const r = t.getBoundingClientRect(); return !t.hidden && t.offsetParent !== null || r.width > 4 && r.height > 4; },
  // the ring round the target, the card beside it where there is room, the pointer between them; every frame, since the map and the panel move
  place() {
    const W = innerWidth, H = innerHeight, c = this.card, cw = c.offsetWidth, ch = c.offsetHeight, t = this.target, m = 12;
    let r = t && t.getBoundingClientRect(); if (r && !(r.width > 0)) r = null;
    this.el.classList.toggle('dim', !r); this.ring.hidden = this.ptr.hidden = !r; this.ring.style.display = this.ptr.style.display = r ? '' : 'none';
    if (!r) { c.style.transform = `translate(${Math.round((W - cw) / 2)}px,${Math.round((H - ch) / 2)}px)`; return; }
    const p = 6, L = Math.max(2, r.left - p), T = Math.max(2, r.top - p), R = Math.min(W - 2, r.right + p), B = Math.min(H - 2, r.bottom + p), gap = 74, mx = (L + R) / 2, my = (T + B) / 2;
    const put = (x, y) => [clamp(x, m, W - cw - m), clamp(y, m, H - ch - m)];
    let x, y, a, px, py; // a: the way the arrow points
    if (R + gap + cw + m <= W) { [x, y] = put(R + gap, my - ch / 2); a = 180; px = R + 4; py = my; }
    else if (L - gap - cw - m >= 0) { [x, y] = put(L - gap - cw, my - ch / 2); a = 0; px = L - 4; py = my; }
    else if (B + gap + ch + m <= H) { [x, y] = put(mx - cw / 2, B + gap); a = -90; px = mx; py = B + 4; }
    else if (T - gap - ch - m >= 0) { [x, y] = put(mx - cw / 2, T - gap - ch); a = 90; px = mx; py = T - 4; }
    else { // a big target on a small screen: the card over the half it covers least, the arrow inside its edge
      const up = T > H - B, side = Math.max(L, W - R) > cw + m; [x, y] = side ? put(L > W - R ? 0 : W, my - ch / 2) : put(mx - cw / 2, up ? 0 : H);
      a = up ? 90 : -90; px = clamp(mx, 30, W - 30); py = up ? Math.max(T, y + ch + 58) : Math.min(B, y - 58); if (side) { a = L > W - R ? 0 : 180; px = L > W - R ? Math.max(L, x + cw + 58) : Math.min(R, x - 58); py = my; } }
    this.ring.style.width = R - L + 'px'; this.ring.style.height = B - T + 'px'; this.ring.style.transform = `translate(${L}px,${T}px)`;
    c.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; this.ptr.style.transform = `translate(${px}px,${py}px) rotate(${a}deg)`;
  },
  close() { this.touring = this.again = this.busy = false; this.target = null; this.el.hidden = true; $('title').inert = false; },
  // skipped (or over): nothing of it comes back by itself
  end() { if (this.busy) return; store.set('qg:tut', 'done'); this.close(); if (G.sel.tab !== 'campaign') $('tabCamp').onclick(); else if (WMAP.on) WMAP.focus(G.sel.stageId); },
  drive() { this.close(); withLoader(() => { G.sel.tab = 'campaign'; G.sel.stageId = 'tutorial'; saveSel(); newStage(); renderTitle(); startCountdown(); }); },

  /* ---------- the driving lessons ---------- */
  // s: where it comes (m along the road, from the corners in st.notes); key: what to press (both of a list at once);
  // info: only to read; end: where the slower time ends
  lessons() {
    const c = G.st.notes.filter(n => n.kind === 'corner'), hp = c.find(n => n.hairpin), q = c.filter(n => n !== hp), [c1, c2] = q; // c1 a left, c2 a tight right
    const lr = (n) => n.dir === 'L' ? 'left' : 'right', out = (n) => n.s + n.len;
    return [
      { id: 'gas', s: 0, key: ['up'], end: 0, head: 'Go', text: 'Hold it down to drive.' },
      { id: 'notes', s: c1.s - 62, info: true, at: () => $('notes').firstElementChild, head: 'The co-driver', text: 'These cards call what comes next. The number is how tight the corner is: 1 is very slow, 6 nearly flat out.' },
      { id: 'steer', s: c1.s - 8, key: [lr(c1)], end: out(c1), head: `Steer ${lr(c1)}`, text: 'Turn in as the corner starts. An easy one: stay on the gas.' },
      { id: 'brake', s: c2.s - 36, key: ['down'], end: c2.s, head: 'Brake', text: 'A tight corner. Slow down before it, while the car is still straight.' },
      { id: 'turn', s: c2.s - 2, key: [lr(c2)], end: out(c2), head: `Now turn ${lr(c2)}`, text: 'Let go of the brake, steer, and get back on the gas on the way out.' },
      { id: 'hpbrake', s: hp.s - 42, key: ['down'], end: hp.s - 12, head: 'A hairpin', text: 'The tightest corner there is. Brake hard.' },
      { id: 'hb', s: hp.s - 4, key: [lr(hp), 'hb'], end: out(hp), head: 'Handbrake', text: `Steer ${lr(hp)} and pull the handbrake for a moment. The back swings round; then let go and accelerate out.` },
      { id: 'reset', s: out(hp) + 30, info: true, key0: ['reset', 'restart'], head: 'If it goes wrong', text: 'Stuck or off the road? A crane puts you back; it costs a few seconds.' },
      { id: 'end', s: out(hp) + 60, toast: 'Flat out to the finish' },
    ];
  },
  reset() { this.k = 1; this.cur = null; this.seen.clear(); this.list = this.active() ? this.lessons() : null; this.hide(); },
  hide() { if (!this.el) return; this.coach.hidden = true; this.pads([]); if (!this.touring) { this.el.hidden = true; this.el.style.pointerEvents = ''; this.card.hidden = false; this.card.style.display = ''; } },
  pads(list) { const m = { up: 'tGas', down: 'tBrake', hb: 'tHb', left: TUNE.v.touchSteer === 'arrows' ? 'tLeft' : 'tSteer', right: TUNE.v.touchSteer === 'arrows' ? 'tRight' : 'tSteer', reset: 'tReset' }, on = G.touchUI ? list.map(k => m[k]) : []; for (const id of new Set(Object.values(m))) $(id).classList.toggle('tutp', on.includes(id)); },
  label(a) {
    if (G.padOn) return { up: 'RT', down: 'LT', left: 'Stick left', right: 'Stick right', hb: 'A', reset: 'Y' }[a];
    if (G.touchUI) return { up: 'Gas', down: 'Brake', left: 'Steer left', right: 'Steer right', hb: 'Handbrake', reset: 'Reset' }[a];
    const ks = TUNE.binds[a] || []; return ks.length ? keyName(ks[0]).replace('↑ ', '') : '–';
  },
  pressed(a) { const i = G.input; return a === 'left' ? !!i.left || i.steerAbs > 0.25 : a === 'right' ? !!i.right || i.steerAbs < -0.25 : !!i[a]; },
  show(l) {
    this.build(); this.cur = l; this.t = 0; this.did = false;
    $('tcH').textContent = l.head; $('tcP').textContent = l.text; $('tcOk').hidden = !l.info; $('tcOk').style.display = l.info ? '' : 'none';
    const K = $('tcK'); K.innerHTML = '';
    const add = (a, txt) => { const n = this.label(a); if (!n) return; const b = document.createElement('b'); b.textContent = n; K.append(b); if (txt) { const s = document.createElement('span'); s.textContent = txt; K.append(s); } };
    if (l.key0) { add('reset', 'Back on the road'); if (!G.touchUI) add('restart', 'Restart'); } else (l.key || []).forEach((a, i) => { if (i) { const s = document.createElement('span'); s.textContent = '+'; K.append(s); } add(a); });
    K.style.display = K.children.length ? '' : 'none'; this.coach.hidden = false; this.pads(l.key || l.key0 || []);
    AU.beep(740, 0.12, 0.07);
    if (l.at) { this.el.hidden = false; this.el.style.pointerEvents = 'none'; this.card.style.display = 'none'; }
  },
  ok() { if (this.cur && this.t > 0.3) this.did = true; },
  // each frame: the next lesson once the car gets there; its time held until it is done
  frame(dt) {
    const s = G.state;
    if (this.el && !this.done.hidden && s !== 'results') this.done.hidden = true;
    if (!this.active() || !this.list) { this.k = 1; return; }
    if (s !== 'run') { this.k = 1; if (this.cur) { if (s === 'paused' || s === 'photo') { this.coach.hidden = true; this.el.hidden = true; } else { this.cur = null; this.hide(); } } return; }
    const at = G.progIdx * DS; let want = this.slowTo > at ? TUT_K.slow : 1;
    if (!this.cur) { const l = this.list.find(q => !this.seen.has(q.id) && at >= q.s); if (l) { this.seen.add(l.id); if (l.toast) showMsg(l.toast, 2.5); else if (!G.lift) this.show(l); } }
    const l = this.cur;
    if (l) {
      this.t += dt; if (this.coach.hidden) { this.coach.hidden = false; if (l.at) this.el.hidden = false; }
      if (l.at) { this.target = l.at(); this.ptrAt(); }
      if (!l.info && this.t > TUT_K.min && l.key.every(a => this.pressed(a))) this.did = true;
      want = TUT_K.hold;
      if (this.did) { this.cur = null; this.slowTo = l.end || 0; this.hide(); want = l.end ? TUT_K.slow : 1; }
    }
    this.k += (want - this.k) * (1 - Math.exp(-dt * TUT_K.damp)); if (Math.abs(this.k - want) < 0.005) this.k = want;
  },
  // the pointer alone (a lesson about something on the screen)
  ptrAt() {
    const r = this.target && this.target.getBoundingClientRect(); this.ring.style.display = this.ptr.style.display = r ? '' : 'none'; if (!r) return;
    const left = r.left + r.width / 2 > innerWidth / 2; this.ring.style.width = r.width + 12 + 'px'; this.ring.style.height = r.height + 12 + 'px'; this.ring.style.transform = `translate(${r.left - 6}px,${r.top - 6}px)`;
    const under = r.width > innerWidth * 0.5 || Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.1;
    this.ptr.style.transform = under ? `translate(${r.left + r.width / 2}px,${r.bottom + 10}px) rotate(-90deg)` : `translate(${left ? r.left - 10 : r.right + 10}px,${r.top + r.height / 2}px) rotate(${left ? 0 : 180}deg)`;
  },
  // over the line (showResults): no times, on to stage 1
  results() {
    this.build(); store.set('qg:tut', 'done'); setState('results'); $('results').hidden = true; this.done.hidden = false;
    $('tdGo').textContent = `Start ${STAGE_BY_ID[CAMPAIGN[0]].name}`; setTimeout(() => $('tdGo').focus({ preventScroll: true }), 50);
  },
  leave() { store.set('qg:tut', 'done'); withLoader(() => { G.sel.stageId = CAMPAIGN[0]; saveSel(); toTitle(); newStage(); renderTitle(); }); },
  title() { const b = $('tutTour'); if (!b && this.active()) this.build(); if ($('tutTour')) $('tutTour').hidden = !this.active(); },
};

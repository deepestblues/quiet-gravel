/* ============================================================
   For a brand new player. The very first opening goes from the intro straight into the Tutorial stage (isNew, opening: built
   behind the intro, no 3-2-1). Back in the menu, however they get there (land): the username (ACCT), then the menu tour is
   offered (choose). qg:tut: 'first' until then, 'due' until the tour is taken or skipped, 'done' after; with nothing on the
   device yet it isn't set. An invite link (?room=) puts the tutorial off to the next opening.
   - The tour (TUT.begin, TUT.STOPS): a ring, a pointer and a card go round the menu on one eased clock, and the player does it
     themselves: the part pointed at takes presses (a hole in .tutblk), nothing else does. Opening a window hides it until it is
     closed. A change of tab happens behind a wipe (TUT.wipe). It and the tutorial are in the settings too (TUT.setting).
   - The driving lessons (TUT.lessons): the game slows almost to a stop (TUT.k, the factor on the game's own time in loop) at
     each until the player does what it says, and comes back at once. Each comes once a run. Skip leaves for stage 1.
   - Hidden help (TUT.assist, in physicsStep): through the corners the car is steered and slowed towards the line, so doing
     only what the prompts say never crashes; in there no impact is a crash (TUT.safe).
   - The mud (TUT.bog, st.bog): a bog across the road after the hairpin always stops the car, and the crane gets it out.
   The stage has no medals, times, ghost, rivals, splits or leaderboard, and isn't in CAMPAIGN: nothing of it is saved.
   ============================================================ */
// the stage: a turtle's path. The lessons find its corners in st.notes (a left, a tight right, a left hairpin, a fast right)
const TUT_PATH = (() => {
  const p = [[0, 40, 0]]; let x = 0, z = 40, h = 0; // h: heading, 0 north (-z), positive to the right (east)
  const put = () => p.push([+x.toFixed(2), +z.toFixed(2), 0]);
  const go = (L) => { const n = Math.max(1, Math.round(L / 30)); for (let k = 0; k < n; k++) { x += Math.sin(h) * L / n; z -= Math.cos(h) * L / n; put(); } };
  const turn = (R, deg) => { const a = deg * Math.PI / 180, n = Math.max(3, Math.round(Math.abs(a) * R / 7)), s = 2 * R * Math.sin(Math.abs(a) / n / 2); for (let k = 0; k < n; k++) { h += a / n / 2; x += Math.sin(h) * s; z -= Math.cos(h) * s; h += a / n / 2; put(); } };
  go(150); turn(42, -55); go(80); turn(22, 90); go(105); turn(12, -165); go(120); turn(70, 35); go(50);
  return p;
})();
STAGE_BY_ID.tutorial = { id: 'tutorial', name: 'Tutorial', mode: 'rally', biome: 'sierra', seed: 1212, tod: 0, weather: 'clear', tutorial: true, noBoard: true,
  blurb: 'Half a kilometre to learn the controls. The game slows down at each corner and shows you what to do.',
  gen: { path: TUT_PATH, setpieces: ['tutorial'], half: 4.6, surfaces: [['gravel', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 0.6, crowd: 0.5, groupB: false, runout: 90, pad: 110 } };
// what stands along it: red and white arrow boards round the outside of each corner, then olive groves, vines, cypresses, hay and
// farmhouses over every free spot the camera sees. Nothing solid within 9 m of the road: a first drive runs wide
SETPIECES.tutorial = (c) => {
  tutBog(c); const { st, R, half, gy } = c, T = flTools(c);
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
const TUT_K = { hold: 0.03, down: 7, up: 14, held: 0.5, info: 6 }; // how slow while it waits for you; how fast it gets there and back; a key held from before counts after this long (s); a lesson that is only to read goes by itself after this long (s)
// the assist: hidden help through the corners, so that doing what the prompts say never ends in a crash. w: how much of the
// steering is its own; v: the corner's speed (m/s); a: the braking it plans with (m/s²); slow: it keeps you at least at this
// share of its speed on the brakes, so braking never stops the car short of the next prompt
// steering: the road's own curve (over ±8 m, lead·speed m ahead: the car takes that long to turn in), as steering by the car's
// gain (steering per 1/m by speed, kv: [m/s, gain], measured on the gravel: it understeers more the faster it goes), plus a gentle pull back to the line (kl per m
// off it, kh per radian travelling across it); sm: how fast its steering follows (1/s). Feedback alone hunted: the nose rocked
// in and out round an even bend
const TUT_A = { lead: 0.45, kv: [[0, 5], [10, 5.3], [15, 6], [20, 7.6], [25, 10.4], [30, 16.3]], kl: 0.006, kh: 0.15, sm: 10, cap: 1.15, capAdd: 0.05, a: 5.5, slow: 0.8, out: 40, c1: { w: 0.85, v: 15 }, c2: { w: 0.9, v: 10.5 }, hp: { w: 1, v: 10.5 }, rest: { w: 0.45, v: 24 } };
// the hairpin, as a perfect one: brakes from its prompt (m before it) to ve, then the car is led round: the way it travels follows the
// road (kv, kl: how hard, how much for being off the middle), its nose points beta further in (up by u0, held to u1, gone by u2, of the bend's length), at v
const TUT_HP = { brake: 32, a: 9, ve: 13.5, pull: 4, gas: 0.42, out: 0.8, beta: 0.72, u0: 0.28, u1: 0.5, u2: 1.12, kv: 9, kl: 0.09, kw: 7, hb: 0.22, v: 11.5, vmin: 10 };
const TUT_BOG = { at: 48, len: 16, lat: 22, drag: 3.6, sink: 0.42, wait: 1.1, past: 9 }; // the mud, m after the hairpin; how far off the road it still holds you; how hard; how deep; s stuck before the prompt; m past it the crane sets you down
// the mud across the road, in hard-edged facets like the rest of the world: damp ground, the mud on it, two churned ruts, puddles
// with a pale rim of light, clods and splashes round its edge; then a few reeds. One mesh: its layers are drawn in order over
// the ground (depthWrite off), so they can't flicker against each other
function tutBog(c) {
  const { st, R } = c, hp = st.notes.find(n => n.kind === 'corner' && n.hairpin); if (!hp) return;
  const s0 = hp.s + hp.len + TUT_BOG.at, i0 = Math.round(s0 / DS), n = TUT_BOG.len, W = 9, LIFT = 0.1, pos = [], cols = [], C = new THREE.Color(), C2 = new THREE.Color();
  st.bog = { s0, s1: s0 + TUT_BOG.len };
  let hs = 0; const rnd = () => hash2(++hs, 31, 977); // its own random numbers: the scenery's don't move
  // a point u m along the road from the mud's middle, v m to its side, h above the ground
  const at = (u, v, h = 0) => {
    const i = i0 + (u + n / 2) / DS, a = Math.floor(i), f = i - a, x = lerp(st.X[a], st.X[a + 1], f) + Math.cos(st.H[a]) * v, z = lerp(st.Z[a], st.Z[a + 1], f) - Math.sin(st.H[a]) * v;
    return [x, Math.max(Math.abs(v) < c.half + 1 ? lerp(st.Y[a], st.Y[a + 1], f) : -1e9, c.gy(x, z)) + LIFT + h, z];
  };
  // a triangle of points [u, v, h], wound to face up, its colour between two by t
  const tri = (a, b, d, c1, c2, t) => {
    let p = at(...a), q = at(...b), r = at(...d);
    if ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) < 0) [q, r] = [r, q];
    C.set(c1).lerp(C2.set(c2), t); for (const w of [p, q, r]) { pos.push(...w); cols.push(C.r, C.g, C.b); }
  };
  // an uneven blob; returns a test for points inside it (by a share of its outline)
  const blob = (cu, cv, ru, rv, m, wob, c1, c2) => {
    const ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3], rim = [];
    for (let j = 0; j < m; j++) { const t = j / m * Math.PI * 2; rim.push(1 + wob * (0.5 * Math.sin(2 * t + ph[0]) + 0.45 * Math.sin(3 * t + ph[1]) + 0.4 * Math.sin(5 * t + ph[2]) + (rnd() - 0.5) * 0.7)); }
    const pt = (j) => { const t = j / m * Math.PI * 2, e = rim[j % m]; return [cu + Math.cos(t) * ru * e, cv + Math.sin(t) * rv * e]; }, tint = rnd();
    for (let j = 0; j < m; j++) tri([cu, cv], pt(j), pt(j + 1), c1, c2, tint);
    return (u, v, k) => { const x = (u - cu) / ru, y = (v - cv) / rv, t = (Math.atan2(y, x) / (Math.PI * 2) + 1) % 1 * m, j = Math.floor(t); return Math.hypot(x, y) < k * Math.min(rim[j % m], rim[(j + 1) % m]); };
  };
  blob(0, 0, n / 2 + 2.9, W + 0.9, 38, 0.2, '#9a7f5a', '#9a7f5a'); // damp ground
  hs = 900; const inside = blob(0, 0, n / 2 + 1.3, W - 0.6, 34, 0.2, '#533d2a', '#533d2a'); // the mud, then its lumps: facets on a jittered grid
  const GS = 1.15, gp = (a, b) => [(a + (hash2(a, b, 5) - 0.5) * 0.8) * GS, (b + (hash2(a, b, 6) - 0.5) * 0.8) * GS, hash2(a, b, 7) * 0.24];
  for (let a = -10; a < 10; a++) for (let b = -9; b < 9; b++) {
    const A = gp(a, b), B = gp(a + 1, b), D = gp(a + 1, b + 1), E = gp(a, b + 1), dry = clamp(fbm(a / 4, b / 4, 41, 2) + 0.35, 0, 1);
    for (const q of [[A, B, D], [A, D, E]]) if (q.every(w => inside(w[0], w[1], 0.94))) tri(...q, '#46331f', '#69503a', clamp(dry * 0.7 + rnd() * 0.3, 0, 1));
  }
  // the ruts: where everyone before you dug in, with a ridge of thrown-up mud along each side
  for (const sd of [-1, 1]) for (let u = -6.4; u < 6.2; u += 0.8) {
    const w = (q) => sd * 0.95 + Math.sin(q * 0.9 + sd) * 0.14, a = w(u), b = w(u + 0.8), hw = (q) => 0.34 + 0.07 * Math.sin(q * 2.3 + sd * 2), ha = hw(u), hb = hw(u + 0.8);
    tri([u, a - ha], [u + 0.8, b - hb], [u + 0.8, b + hb], '#33251a', '#3b2b1e', rnd()); tri([u, a - ha], [u + 0.8, b + hb], [u, a + ha], '#33251a', '#3b2b1e', rnd());
    for (const e of [-1, 1]) { const o = 0.3 + rnd() * 0.15; tri([u, a + e * ha], [u + 0.8, b + e * hb], [u + 0.4, (a + b) / 2 + e * (ha + o), 0.1 + rnd() * 0.12], '#6d5239', '#7a5d41', rnd()); }
  }
  // puddles: a wet dark edge, the brown water, a glint of sky
  for (const [u, v, a, b] of [[-3.2, 3.4, 2.5, 1.0], [-1.6, 4.3, 1.2, 0.8], [3.8, -4.0, 2.7, 1.1], [5.2, -3.2, 1.1, 0.8], [-4.8, -3.2, 1.3, 0.7], [4.6, 3.0, 1.0, 0.5]]) {
    blob(u, v, a + 0.25, b + 0.25, 17, 0.24, '#35271a', '#35271a'); blob(u, v, a, b, 17, 0.24, '#655848', '#6b5e4d');
    blob(u - a * 0.15, v + b * 0.2, a * 0.5, b * 0.2, 9, 0.3, '#8d8576', '#8d8576');
  }
  // clods on it and round its edge, and splashes of it further out
  const clod = (u, v, r, col) => { const t0 = rnd() * 6, h = r * (0.6 + rnd() * 0.4), q = []; for (let j = 0; j < 5; j++) { const t = t0 + j * 1.257, e = r * (0.8 + rnd() * 0.4); q.push([u + Math.cos(t) * e, v + Math.sin(t) * e, 0]); } for (let j = 0; j < 5; j++) tri(q[j], q[(j + 1) % 5], [u, v, h], col, '#6b5038', rnd() * 0.5); };
  for (let k = 0; k < 70; k++) { const t = rnd() * 6.283, f = k < 24 ? 0.35 + rnd() * 0.5 : 0.93 + rnd() * 0.2; clod(Math.cos(t) * (n / 2 + 1.6) * f, Math.sin(t) * W * f, 0.12 + rnd() * 0.24, '#4f3a27'); }
  for (let k = 0; k < 26; k++) { const t = rnd() * 6.283, f = 1.12 + rnd() * 0.22, r = 0.15 + rnd() * 0.4; blob(Math.cos(t) * (n / 2 + 1.6) * f, Math.sin(t) * W * f, r * 1.3, r, 7, 0.3, '#5a432e', '#4a3625'); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); mesh.renderOrder = 1; mesh.receiveShadow = true; c.W.group.add(mesh); // after the ground it lies on
  const T = flTools(c);
  for (let k = 0; k < 34; k++) { const sd = k % 2 ? 1 : -1, i = i0 + Math.floor(R.f() * (n / 2)), [x, z] = st.posAt(i, sd, R.range(c.half + 1.5, W + 1.5)); for (let q = 0; q < 3; q++) T.add(P.box, x + q * 0.25, c.gy(x, z), z + (q % 2) * 0.3, R.f() * 3, 0.07, R.range(0.7, 1.3), 0.07, R.pick(['#8a8a4e', '#75793f', '#a39a5c'])); }
}
const TUT = {
  k: 1, cur: null, seen: new Set(), touring: false, choosing: false, sink: 0,
  active() { return !!(G.st && G.st.def && G.st.def.tutorial); },
  invited() { return new URLSearchParams(location.search).has('room') || !!(typeof CH !== 'undefined' && CH.id); }, // a room's invite, or a "Beat my ghost" link (g8c_challenge)
  // the very first opening: nothing of this player's on the device yet, or the tutorial cut short ('first')
  isNew() { const t = store.get('qg:tut', null); return !this.invited() && (t === 'first' || t == null && !store.get('qg:nick', '') && !store.get('qg:acct', null)); },
  // it goes from the intro straight onto the road (boot in g_game has built the stage behind it)
  opening() {
    if (!this.isNew()) return; this.first = 1; store.set('qg:tut', 'first'); LB.step('tut0'); // how far new players get (g8_board)
    const H = document.documentElement, go = () => { this.build(); this.first = 2; startCountdown(); }; if (!H.classList.contains('intro')) return go();
    const mo = new MutationObserver(() => { if (H.classList.contains('intro')) return; mo.disconnect(); go(); }); mo.observe(H, { attributes: true, attributeFilter: ['class'] });
  },
  // back in the menu for the first time, the tutorial driven or skipped: the username, then the menu tour is offered
  land() {
    this.first = 0; store.set('qg:tut', 'due'); if (G.sel.stageId === 'tutorial') pickStage(CAMPAIGN[0]);
    if (!this.ready) return; // MP.init, when it gets there
    if (this.noName) ACCT.opening(true); this.boot();
  },
  due() { store.set('qg:tut', this.invited() ? 'first' : 'due'); this.boot(); }, // by an invite link: the tutorial on the next opening
  boot() {
    if (this.first || store.get('qg:tut', null) !== 'due' || this.invited() || ACCT.asking || UNI.asking) return;
    const H = document.documentElement; if (!H.classList.contains('intro')) return this.choose();
    const mo = new MutationObserver(() => { if (H.classList.contains('intro')) return; mo.disconnect(); this.choose(); }); mo.observe(H, { attributes: true, attributeFilter: ['class'] });
  },

  /* ---------- sounds ---------- */
  // bowl: a new prompt, and nothing else (Hanno's call: no sound on a click or a key): a singing bowl, struck softly. Its partials are a bowl's
  // (not a chord's), each a pair a little apart so it beats slowly, the high ones gone first; every prompt is the next note of a pentatonic
  snd: {
    n: 0,
    bowl() {
      if (!AU.ready) return; const c = AU.ctx, t = c.currentTime, f0 = [174.6, 196, 220, 196, 261.6, 220][this.n++ % 6], lp = c.createBiquadFilter(), out = c.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(420, t + 2.2); out.gain.value = 0.8; lp.connect(out); out.connect(AU.sfx);
      for (const [r, v, d] of [[1, 0.1, 4.5], [2.71, 0.035, 2.6], [5.1, 0.009, 1.1]]) for (const q of [-0.5, 0.5]) {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f0 * r + q * (0.7 + r * 0.25); AU.env1(g, t, 0.07, v, d); o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.2);
      }
    },
    splat() { if (!AU.ready) return; AU.thump(5); AU.splash(0.7); },
  },

  /* ---------- the offer of the menu tour ---------- */
  // one card after the username: the menu tour, or skip it
  choose() {
    if (this.choosing || this.touring || G.state !== 'title') return;
    this.build(); this.choosing = true; $('tsH').textContent = `${this.fin ? 'Well done' : 'Welcome'}, ${MP.nick || 'driver'}!`;
    this.start.hidden = false; $('title').inert = true; this.snd.bowl(); setTimeout(() => $('tsTour').focus({ preventScroll: true }), 60);
  },
  chosen(f) { if (!this.choosing) return; this.choosing = false; this.start.hidden = true; $('title').inert = false; f(); },

  /* ---------- the menu tour ---------- */
  // at: what it points at; tab, stage, focus: where the menu has to be for it; go: 'press' (wait for the player to press it), 'use' (they can
  // use it), 'drag' (the map), 'open' (they open a window and come back); do: what the player does, in a word
  STOPS: [
    { tab: 'campaign', go: 'press', focus: CAMPAIGN[0], at: () => WMAP.on && WMAP.nodes.find(n => n.id === CAMPAIGN[0]).el, head: 'The stages', text: 'Each medal on the map is a stage. Win bronze on one and the next one opens.', do: 'Press the medal' },
    { tab: 'campaign', stage: CAMPAIGN[0], go: 'drag', at: () => WMAP.on && 'map', head: 'The map', text: '25 stages through six seasons. A padlock means a stage isn’t open yet.', fill: t => t.replace('25', CAMPAIGN.length).replace('six', ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][SEASONS.length]), do: 'Hold the map and drag it left' },
    { tab: 'campaign', stage: CAMPAIGN[0], focus: CAMPAIGN[0], at: () => $('sdMedals'), head: 'Medals', text: 'Beat these times to win gold, silver or bronze. Medals open new stages, cars and paint jobs.' },
    { tab: 'campaign', stage: CAMPAIGN[0], at: () => $('lbPanel'), head: 'Leaderboard', text: 'Everyone’s fastest times on this stage. The switch lets you race the leader’s ghost.' },
    { tab: 'campaign', go: 'open', at: () => $('carBtn'), open: () => !$('carsel').hidden, head: 'Garage', text: 'Your car and its paint.', do: 'Open the garage', out: () => $('csBack'), there: 'Look round. Press Back when you’re done.' },
    { tab: 'campaign', go: 'press', at: () => $('tabMulti'), head: 'Multiplayer', text: 'Race your friends online.', do: 'Press Multiplayer' },
    { tab: 'multi', at: () => $('mpNick').parentNode, head: 'Your name', text: 'This is how the others see you. It is your username, so it’s changed in Settings, under Account.' },
    { tab: 'multi', at: () => $('mpCode').parentNode, head: 'The room', text: 'To play together, everyone enters the same word here. It can be anything: say “pizza”, and whoever types pizza is in your room.' },
    { tab: 'multi', at: () => $('mpJoin').parentNode, head: 'Join it', text: 'Then each of you presses Join room. Or copy the invite link: it opens the game straight in your room.' },
    { tab: 'multi', at: () => { const l = $('stageList'); return l.offsetHeight < innerHeight * 0.7 ? l : l.firstElementChild; }, head: 'Every stage', text: 'All the maps are unlocked here, whatever you’ve won. Once you’re in a room, pick one and start the race for everyone.' },
    { tab: 'multi', at: () => $('carBtn'), head: 'Every car', text: 'All the cars are unlocked here too. Only paint jobs still have to be won in the campaign.' },
    { tab: 'multi', go: 'press', at: () => $('tabDaily'), head: 'Daily', text: 'A new stage every day, the same for everyone.', do: 'Press Daily' },
    { tab: 'daily', go: 'press', at: () => $('tabTraffic'), head: 'Traffic', text: 'A highway full of cars: get as far as you can before the time runs out.', do: 'Press Traffic' },
    { tab: 'traffic', go: 'use', at: () => $('stageList').firstElementChild, head: 'Your traffic', text: 'How dense it is, whether some of it comes towards you, and for how long.', do: 'Try the options' },
    { tab: 'campaign', go: 'open', at: () => $('setBtn'), open: () => !$('settings').hidden, head: 'Settings', text: 'Controls, sound, graphics and your account.', do: 'Open the settings', out: () => $('setClose'), there: 'Look round. Close it when you’re done.' },
  ],
  build() {
    if (this.el) return;
    const css = document.createElement('style'); css.textContent = `
#tut{position:fixed;inset:0;z-index:30;pointer-events:none;overflow:hidden;opacity:0;transition:opacity .3s}#tut.on{opacity:1}#tut.away{opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s .25s}
#tut[hidden],#tutCoach[hidden],#tutDone[hidden],#tutStart[hidden],#tutWell[hidden],.best[hidden]{display:none}
.tutblk{position:absolute;inset:0;pointer-events:auto;touch-action:none}#tut.away .tutblk,#tut.back .tutblk,#tut.back .tutcard,#tut.back .tutdrag,#tut.lesson .tutblk,#tut.lesson .tutcard{display:none}
.tutring{position:absolute;left:0;top:0;border-radius:8px;box-shadow:0 0 0 200vmax rgba(20,18,14,.55);will-change:transform,width,height}
.tutring:after{content:"";position:absolute;inset:0;border-radius:8px;border:3px solid var(--accent);transition:opacity .3s}#tut.calm{z-index:32}#tut.back .tutring,#tut.calm .tutring{box-shadow:none}
.tutring.do:after{animation:tutring 1.1s ease-in-out infinite}@keyframes tutring{50%{box-shadow:0 0 0 7px rgba(224,122,60,.3)}}
.tutptr{position:absolute;left:0;top:0;width:0;height:0;transition:opacity .25s;will-change:transform}.tutptr.off{opacity:0}
.tutptr svg{position:absolute;left:-66px;top:-25px;width:64px;height:50px;color:var(--accent);filter:blur(.5px) drop-shadow(0 2px 8px rgba(0,0,0,.35));animation:tutbob .7s ease-in-out infinite alternate}
@keyframes tutbob{from{transform:translateX(-13px)}to{transform:translateX(-2px)}}
.tutdrag{position:absolute;left:0;top:0;opacity:0;transition:opacity .3s}.tutdrag.on{opacity:1}.tutdrag svg{position:absolute;left:-40px;top:-26px;width:84px;height:84px;fill:#fbf8f1;filter:drop-shadow(0 4px 8px rgba(0,0,0,.45));animation:tutdrag 2.2s cubic-bezier(.45,0,.2,1) infinite}.tutdrag circle{fill:var(--accent);opacity:.75}.tutdrag i{position:absolute;left:-90px;top:-5px;width:180px;height:11px;border-radius:9px;background:linear-gradient(90deg,var(--accent),transparent);transform-origin:100% 50%;animation:tuttrail 2.2s cubic-bezier(.45,0,.2,1) infinite}
@keyframes tutdrag{0%{transform:translateX(90px) scale(1.15);opacity:0}14%{transform:translateX(90px) scale(1.15);opacity:1}24%{transform:translateX(90px) scale(1)}72%{transform:translateX(-90px) scale(1);opacity:1}82%{transform:translateX(-90px) scale(1.15);opacity:1}94%,100%{transform:translateX(-90px) scale(1.15);opacity:0}}@keyframes tuttrail{0%,24%{transform:scaleX(0);opacity:.7}72%{transform:scaleX(1);opacity:.7}90%,100%{transform:scaleX(1);opacity:0}}
.tutcard,.tutbig{background:var(--paper-solid);color:var(--ink);border:1px solid var(--hair);box-shadow:0 18px 50px rgba(20,18,14,.4)}
.tutcard{outline:none;position:absolute;left:0;top:0;width:min(340px,calc(100vw - 24px));box-sizing:border-box;pointer-events:auto;overflow:hidden;transition:height .35s cubic-bezier(.4,0,.2,1);will-change:transform}
.tutin{padding:20px 22px 16px}.tutbody{transition:opacity .14s}.tutbody.sw{opacity:0}
.tutcard h3,.tutbig h3{font-weight:600;font-size:27px;line-height:1.1;margin:4px 0 8px}.tutcard p,.tutbig p{margin:0 0 14px;font-size:16px;font-weight:500;line-height:1.4;color:var(--ink)}.tutcard .kicker,.tutbig .kicker{font-weight:600;color:var(--ink-2)}
.tutdo{display:inline-flex;align-items:center;gap:8px;margin:0 0 14px;padding:7px 13px;border-radius:99px;background:var(--accent);color:#fff;font-weight:600;font-size:15px;transition:background .3s}.tutdo:before{content:"";width:8px;height:8px;border-radius:50%;background:#fff;animation:tutdot .8s ease-in-out infinite alternate}@keyframes tutdot{to{opacity:.25}}
.tutdo.done{background:#4d8a50}.tutdo.done:before{animation:none;content:"✓";width:auto;height:auto;background:none}.tutdo[hidden]{display:none}
.tutrow{display:flex;align-items:center;gap:16px}.tutrow .primary{padding:11px 18px;white-space:nowrap;font-weight:600}.tutrow .linkbtn{white-space:nowrap}.tutrow .linkbtn,.tutbig .linkbtn{font-weight:600}.tutrow .sk{margin-left:auto}.tutrow .primary.low{border-color:transparent;padding-left:0;padding-right:0;color:var(--ink-2)}
body.touch .tutrow button{min-height:44px}
#tutThere{position:fixed;left:50%;top:max(14px,env(safe-area-inset-top,0px));z-index:31;transform:translate(-50%,-70px);padding:11px 20px;border-radius:99px;background:var(--ink);color:var(--paper-solid);font-weight:600;font-size:15px;pointer-events:none;white-space:nowrap;max-width:94vw;opacity:0;transition:transform .45s cubic-bezier(.2,.9,.3,1),opacity .3s}#tutThere.on{transform:translate(-50%,0);opacity:1}
#tutStart,#tutWell{position:fixed;inset:0;z-index:30;pointer-events:auto;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(20,18,14,.55);animation:tutfade .35s both}@keyframes tutfade{from{opacity:0}}
.tutbig{width:min(420px,100%);box-sizing:border-box;padding:28px 28px 20px;animation:tutup .5s cubic-bezier(.2,.9,.3,1) both;max-height:100%;overflow:auto}@keyframes tutup{from{transform:translateY(34px);opacity:0}}
.tutbig h3{font-size:34px;margin-bottom:6px}.tutopt{display:flex;flex-direction:column;gap:10px;margin-top:4px}.tutopt button{text-align:left;padding:14px 18px;border:2px solid var(--ink);font:600 18px/1.2 var(--f-sans);color:var(--ink);letter-spacing:0;transition:background .18s,color .18s,border-color .18s,transform .18s}.tutopt button small{display:block;font-weight:500;font-size:14px;margin-top:3px;opacity:.8}
.tutopt button:hover,.tutopt button:focus-visible{transform:translateX(4px)}.tutopt .go{background:var(--accent);border-color:var(--accent);color:#fff;padding:18px;font-size:21px}.tutopt .go small{opacity:.95}.tutopt .sk{border-color:transparent;padding:8px 18px;font-size:15px;color:var(--ink-2)}
#tutCoach{position:absolute;left:50%;bottom:max(58px,calc(env(safe-area-inset-bottom,0px) + 46px));z-index:31;width:min(460px,calc(100vw - 32px));box-sizing:border-box;pointer-events:none;background:var(--paper-solid);color:var(--ink);border:1px solid var(--hair);border-top:4px solid var(--accent);padding:14px 20px 12px;box-shadow:0 14px 44px rgba(20,18,14,.4);display:flex;flex-direction:column;gap:8px;opacity:0;transform:translate(-50%,36px) scale(.97);transition:opacity .22s,transform .42s cubic-bezier(.2,.95,.3,1.15)}#tutCoach.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}#tutCoach.good{border-top-color:#4d8a50}
#tutCoach h3{font-weight:600;font-size:25px;line-height:1.1;margin:0}#tutCoach p{margin:0;font-size:16px;font-weight:500;line-height:1.35;color:var(--ink)}#tcSkip{pointer-events:inherit}.tcg{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;align-items:center;font-size:15px;font-weight:500;line-height:1.3;border-top:1px solid var(--hair);padding-top:9px}.tcg[hidden]{display:none}.tcg .k{display:flex;align-items:center;justify-content:center;gap:8px;min-width:88px;white-space:nowrap}.tcg svg{width:32px;height:32px;flex:none}.tcg b.nsev{font-weight:300}.tcg b{font-weight:700}.tcg small{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:500}.tcg .more{grid-column:1/-1;font-size:13.5px;color:var(--ink-2)}#tutCoach:not(.on) button{pointer-events:none}
.tutkeys{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px;font-weight:600}.tutkeys b{font-family:var(--f-sans);font-weight:600;font-size:20px;min-width:28px;text-align:center;padding:6px 12px;border:2px solid var(--ink);border-bottom-width:5px;border-radius:8px;animation:tutkey .9s ease-in-out infinite;transition:background .12s,border-color .12s,color .12s}.tutkeys b.dn{animation:none;background:#4d8a50;border-color:#4d8a50;color:#fff;transform:translateY(2px)}
@keyframes tutkey{50%{background:var(--accent);border-color:var(--accent);color:#fff;transform:translateY(3px)}}
body.touch #tutCoach{left:max(26px,env(safe-area-inset-left,0px));transform:translate(-40px,0);top:84px;bottom:auto;width:min(240px,31vw);padding:5px 11px 1px;gap:2px;border-top-width:3px;box-shadow:0 8px 24px rgba(20,18,14,.3)}body.touch #tutCoach.on{transform:none}body.touch #tutCoach h3{font-size:15px}body.touch #tutCoach p{font-size:12.5px;line-height:1.3}body.touch #tutCoach.wide{width:min(340px,44vw)}body.touch .tcg{font-size:11.5px;line-height:1.15;gap:1px 8px;padding-top:3px}body.touch .tcg .k{min-width:48px;gap:3px}body.touch .tcg svg{width:20px;height:20px}body.touch .tcg .nsev{font-size:16px}body.touch .tcg small{font-size:8.5px;letter-spacing:.08em}body.touch .tcg .more{display:none}body.touch #tutCoach button{min-height:28px;font-size:11px;padding-top:0;padding-bottom:0}body.touch #tutCoach .tutrow{gap:8px;flex-wrap:wrap;justify-content:flex-end}body.touch #tcK{display:none!important}
.tsil.tutp,#tSteer.tutp{color:#ff6a00!important;opacity:1!important;z-index:1}.tsil.tutp svg{opacity:1!important;filter:none!important;position:relative}.tsil.tutp .stud{fill:#ffd2ab!important}.tsil.tutp path.stud{fill:none!important;stroke:#ffd2ab!important}
.tsil.tutp:before,#tSteer.tutp:after{content:"";position:absolute;inset:-10px;border-radius:22px;border:4px solid #ff6a00;background:rgba(255,140,40,.35);box-shadow:0 0 26px 8px rgba(255,120,20,.85);animation:tutpad .6s ease-in-out infinite alternate;pointer-events:none}#tSteer.tutp:after{border-radius:50%}
#tReset.tutp{background:#ff6a00!important;border-color:#ff6a00!important;color:#fff!important;box-shadow:0 0 26px 8px rgba(255,120,20,.85)}
@keyframes tutpad{from{opacity:.55;transform:scale(.96)}to{opacity:1;transform:scale(1.06)}}
#tutSlide{position:fixed;left:0;top:0;z-index:30;pointer-events:none;width:0;height:0}#tutSlide[hidden],#tdJoy[hidden]{display:none}
#tutSlide i{position:absolute;left:0;top:-7px;width:var(--len);height:14px;border-radius:9px;background:linear-gradient(90deg,rgba(255,255,255,.35),#fff);box-shadow:0 0 0 2px rgba(22,19,15,.65);transform-origin:0 50%;transform:rotate(var(--ang))}
#tutSlide i:after{content:"";position:absolute;right:-9px;top:-7px;border:14px solid transparent;border-left:20px solid #fff;border-right:0;filter:drop-shadow(0 0 2px rgba(22,19,15,.8))}
#tutSlide svg{position:absolute;left:-29px;top:-18px;width:64px;height:64px;fill:#fbf8f1;filter:drop-shadow(0 3px 6px rgba(0,0,0,.55));animation:tutslide 1.6s cubic-bezier(.45,0,.2,1) infinite}#tutSlide circle{fill:#ff6a00}
@keyframes tutslide{0%{transform:none;opacity:0}12%,25%{transform:none;opacity:1}65%,88%{transform:translate(var(--dx),var(--dy));opacity:1}100%{transform:translate(var(--dx),var(--dy));opacity:0}}
#tutDone{z-index:7}#tutDone .card{animation:tutup .5s cubic-bezier(.2,.9,.3,1) both}#tutDone h2{font-weight:600}#tutDone p{font-weight:500;color:var(--ink)}
@media (prefers-reduced-motion:reduce){.tsil.tutp:before,#tSteer.tutp:after,.tutptr svg,.tutkeys b,.tutp,.tutring.do:after,.tutdrag *,.tutbig,#tutStart{animation:none!important}}
@media (max-height:430px){.tutin{padding:12px 16px 8px}.tutcard h3{font-size:21px;margin:2px 0 4px}.tutcard p{font-size:14px;margin-bottom:6px}.tutdo{margin-bottom:6px;padding:4px 11px}.tutbig{padding:14px 20px 10px;width:min(560px,100%)}.tutbig h3{font-size:24px}.tutbig p{font-size:14px;margin-bottom:6px}.tutopt{gap:6px}.tutopt button{padding:8px 14px}.tutopt .go{padding:11px 14px}}`;
    document.head.appendChild(css);
    const mk = (id, html) => { const e = document.createElement('div'); e.id = id; e.hidden = true; e.innerHTML = html; $('ui').appendChild(e); return e; };
    this.el = mk('tut', `<div class="tutblk"></div><div class="tutring"></div><div class="tutptr"><svg viewBox="0 0 64 50" aria-hidden="true"><defs><linearGradient id="tutG" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="50" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".55" stop-color="currentColor" stop-opacity=".95"/></linearGradient></defs><path d="M4 25H36" stroke="url(#tutG)" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M32 10 52 25 32 40" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></div>
<div class="tutdrag"><i></i><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11.5" cy="7.5" r="4.6"/><path d="M18.84 15.87l-4.54-2.26c-.17-.07-.35-.11-.54-.11H13v-6c0-.83-.67-1.5-1.5-1.5S10 6.67 10 7.5v10.74l-3.43-.72c-.08-.01-.15-.03-.24-.03-.31 0-.59.13-.79.33l-.79.8 4.94 4.94c.27.27.65.44 1.06.44h6.79c.75 0 1.33-.55 1.44-1.28l.75-5.27c.01-.07.02-.14.02-.2 0-.62-.38-1.16-.91-1.38z"/></svg></div>
<div class="tutcard" tabindex="-1" role="dialog" aria-labelledby="tutH" aria-describedby="tutP"><div class="tutin"><div class="tutbody"><div class="kicker" id="tutN"></div><h3 id="tutH"></h3><p id="tutP"></p><div class="tutdo" id="tutDo"></div></div><div class="tutrow"><button class="primary" id="tutNext"></button><button class="linkbtn" id="tutBack">Back</button><button class="linkbtn sk" id="tutSkip">Skip tour</button></div></div></div>`);
    const q = (s) => this.el.querySelector(s); this.ring = q('.tutring'); this.ptr = q('.tutptr'); this.card = q('.tutcard'); this.blk = q('.tutblk'); this.drag = q('.tutdrag'); this.body = q('.tutbody');
    $('tutNext').onclick = () => this.go(this.at + 1, 1); $('tutBack').onclick = () => this.go(this.at - 1, -1); $('tutSkip').onclick = () => this.end();
    this.there = document.createElement('div'); this.there.id = 'tutThere'; $('ui').appendChild(this.there);
    this.slide = mk('tutSlide', '<i></i>' + this.drag.querySelector('svg').outerHTML);
    this.start = mk('tutStart', `<div class="tutbig" role="dialog" aria-modal="true" aria-labelledby="tsH"><div class="kicker">Quiet Gravel</div><h3 id="tsH"></h3><p>Want a quick look round the menu? It’s in Settings, next to your account, if you need it later.</p><div class="tutopt"><button class="go" id="tsTour">Take the menu tour<small>Recommended</small></button><button id="tsSkip">Skip</button></div></div>`);
    $('tsTour').onclick = () => this.chosen(() => this.begin()); $('tsSkip').onclick = () => this.chosen(() => this.end());
    this.coach = mk('tutCoach', '<h3 id="tcH" aria-live="polite"></h3><p id="tcP"></p><div class="tcg" id="tcG" hidden></div><div class="tutrow"><div class="tutkeys" id="tcK"></div><button class="primary" id="tcOk">Continue</button><button class="linkbtn sk" id="tcSkip">Skip tutorial</button></div>');
    $('tcOk').onclick = () => this.ok(); $('tcSkip').onclick = () => this.leave();
    this.done = mk('tutDone', '<div class="card" role="dialog" aria-labelledby="tdH"><div class="kicker">Tutorial complete</div><h2 id="tdH">Well done</h2><p>Watch your replay if you want, or go back to the main menu.</p><p id="tdJoy">Prefer a joystick? Switch from the arrows in <b>Settings → Controls</b>.</p><div class="cardbtns"><button class="primary" id="tdMenu">Main menu</button><button class="linkbtn" id="tdRv"><svg class="plico" viewBox="0 0 24 20" aria-hidden="true"><circle cx="5.5" cy="4.5" r="4"/><circle cx="14" cy="4.5" r="4"/><rect x="1" y="9.5" width="16.5" height="10" rx="1.6"/><path d="M18.5 13.2 24 10.2V18.8L18.5 15.8Z"/></svg>Replay</button></div></div>');
    this.done.className = 'overlay'; $('tdRv').onclick = () => { if (RV.can() === 'go') withLoader(() => RV.open(), 'Replay'); }; $('tdMenu').onclick = () => this.menu();
    this.well = mk('tutWell', '<div class="tutbig" role="dialog" aria-modal="true" aria-labelledby="twH"><div class="kicker">Quiet Gravel</div><h3 id="twH"></h3><p id="twP"></p><p id="twP2"></p><div class="tutopt"><button class="go" id="twGo">Enjoy the game</button></div></div>');
    $('twGo').onclick = () => { this.well.hidden = true; $('title').inert = false; this.el.classList.remove('on', 'lesson', 'calm'); this.el.hidden = true; };
    // none of the game's keys during the tour or the first choice (a window the tour had opened takes its own): Enter or → next, ← back, Esc skips.
    // During a lesson that is only to read, Enter carries on
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, (e) => {
      const H = document.documentElement.classList.contains('intro'), well = this.well && !this.well.hidden, tour = this.touring && !this.visiting, on = !H && (tour || this.choosing || well);
      if (on) {
        e.stopImmediatePropagation(); if (k !== 'keydown' || e.metaKey || e.ctrlKey || e.altKey) return;
        const own = e.target && e.target.closest && e.target.closest('#tut button,#tutStart button,#tutWell button'), bs = () => [...(tour ? this.card : this.start).querySelectorAll('button')].filter(q => !q.hidden), step = (d) => { const l = bs(), i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); };
        if (well) { if (/Enter|Space|Escape/.test(e.code) && !e.repeat) $('twGo').click(); if (!e.metaKey) e.preventDefault(); return; }
        if (e.code === 'Tab') step(e.shiftKey ? -1 : 1);
        else if (!tour) { if (e.code === 'ArrowDown' || e.code === 'ArrowRight') step(1); else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') step(-1); else if (e.code === 'Escape') $('tsSkip').click(); else if (e.code === 'Enter' && !own && !e.repeat) $('tsTour').click(); else if (!own) return; }
        else if (e.code === 'Escape') this.end(); else if (e.code === 'ArrowRight') this.go(this.at + 1, 1); else if (e.code === 'ArrowLeft') this.go(this.at - 1, -1);
        else if ((e.code === 'Enter' || e.code === 'Space') && !own && !e.repeat) this.go(this.at + 1, 1); else if (!own) return;
        if (!own || !/Enter|Space/.test(e.code)) e.preventDefault();
      } else if (k === 'keydown' && !e.repeat && e.code === 'Enter' && this.cur && this.cur.info && G.state === 'run') { this.ok(); e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    // a press on what the stop points at; nothing else of the menu takes one
    window.addEventListener('click', (e) => {
      if (!this.touring || this.visiting || e.target.closest('#tut,#wipe') || document.documentElement.classList.contains('intro')) return;
      const s = this.STOPS[this.at], t = s && s.go && s.at(), inside = t && t.contains && t.contains(e.target), stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
      if (!inside || this.busy) return stop();
      if (s.go === 'press') { stop(); this.mark(); this.busy = true; setTimeout(() => { this.busy = false; this.go(this.at + 1, 1); }, 260); }
      else if (s.go === 'use') { this.mark(); }
    }, true);
  },
  // behind the loading screen (withLoader), after whatever f queued there too
  wipe(name, f, after) { if (WIPE.busy) return; this.build(); withLoader(() => { f(); withLoader(null, '', after); }, name); },
  get wiping() { return WIPE.busy; },
  begin() {
    if (this.touring || G.state !== 'title') return;
    this.build(); if ($('settings') && !$('settings').hidden) closeSettings();
    this.touring = true; this.at = -1; this.busy = this.visiting = false; this.was = null; this.el.hidden = false; this.ring.style.display = this.ptr.style.display = ''; this.el.classList.remove('lesson', 'away', 'back', 'calm'); this.body.classList.remove('sw'); requestAnimationFrame(() => this.el.classList.add('on'));
    this.last = performance.now(); this.go(0, 1);
    const f = (now) => { if (!this.touring) return; if (G.state !== 'title') return this.close(); const dt = Math.min(0.12, Math.max(0, (now - this.last) / 1000)); this.last = now; this.watch(); if (!this.visiting) this.place(dt); requestAnimationFrame(f); }; requestAnimationFrame(f);
  },
  // a stop (and, going that way, past the ones that have nothing to point at)
  go(i, dir) {
    if (this.busy || this.wiping) return;
    const s = this.STOPS[i]; if (i >= this.STOPS.length) { this.end(); return this.thanks(); } if (!s) return;
    let tries = 0;
    const show = () => {
      this.busy = false; if (!this.touring) return;
      if (s.focus && WMAP.on) WMAP.focus(s.focus);
      const t = s.at && s.at(); if (s.focus && WMAP.on && t && t !== 'map' && !this.vis(t) && tries++ < 20) { this.busy = true; setTimeout(show, 100); return; } // the map glides there first
      if (!t || t !== 'map' && !this.vis(t)) return this.go(i + dir, dir);
      const first = this.at < 0; this.at = i; this.ok1 = false; if (t.scrollIntoView) t.scrollIntoView({ block: 'center', inline: 'nearest' });
      this.from = this.was; this.u = first ? 1 : 0; this.map0 = { x: WMAP.D.x, z: WMAP.D.z }; $('title').inert = !s.go;
      const fill = () => {
        $('tutN').textContent = `${i + 1} / ${this.STOPS.length}`; $('tutH').textContent = s.head; $('tutP').textContent = s.fill ? s.fill(s.text) : s.text; const D = $('tutDo'); D.hidden = !s.do; D.textContent = s.do || ''; D.classList.remove('done');
        const N = $('tutNext'); N.textContent = s.next || (s.go ? 'Not now' : 'Next'); N.classList.toggle('low', !!s.go); $('tutBack').hidden = i < 1;
        this.body.classList.remove('sw');
        (s.go ? this.card : $('tutNext')).focus({ preventScroll: true }); this.snd.bowl();
      };
      this.ring.classList.toggle('do', !!s.go); if (first) fill(); else { this.body.classList.add('sw'); clearTimeout(this.ft); this.ft = setTimeout(() => this.touring && fill(), 150); }
    };
    const tabs = { campaign: 'tabCamp', multi: 'tabMulti', daily: 'tabDaily', traffic: 'tabTraffic' }, turn = s.tab && G.sel.tab !== s.tab, pick = s.stage && G.sel.stageId !== s.stage;
    if (!turn) { if (pick) pickStage(s.stage); return show(); }
    this.busy = true; this.el.classList.remove('on');
    // another tab: behind the wipe
    this.wipe($(tabs[s.tab]).textContent, () => {
      $(tabs[s.tab]).onclick();
      if (s.stage) withLoader(() => { if (G.sel.stageId !== s.stage && G.state === 'title') pickStage(s.stage); });
    }, () => { if (!this.touring) return; if (WMAP.on) { WMAP.focus(s.focus || G.sel.stageId); WMAP.T.copy(WMAP.D); } this.was = null; setTimeout(() => { if (!this.touring) return; this.el.classList.add('on'); show(); this.u = 1; }, 420); });
  },
  // each frame of the tour: has the player done it
  watch() {
    const s = this.STOPS[this.at]; if (!s || this.busy) return;
    if (s.go === 'drag' && !this.ok1 && Math.hypot(WMAP.D.x - this.map0.x, WMAP.D.z - this.map0.z) > 30) { this.mark(); }
    if (s.go === 'open') {
      const o = s.open(); if (o && !this.visiting) { this.visiting = performance.now(); this.el.classList.add('back'); this.there.textContent = s.there; this.there.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => this.there.classList.remove('on'), 5000); }
      else if (o) { if (performance.now() - this.visiting < 5000) this.ptrAt(s.out()); else this.el.classList.add('away'); } // the way out, pointed at for a moment
      else if (this.visiting) { this.visiting = false; this.there.classList.remove('on'); this.el.classList.remove('away', 'back'); this.ring.style.display = this.ptr.style.display = ''; this.mark(); this.go(this.at + 1, 1); }
    }
  },
  // done: the chip turns green and Next is the thing to press
  mark() { this.ok1 = true; const s = this.STOPS[this.at]; $('tutDo').classList.add('done'); if (s.go === 'drag' || s.go === 'use') { const N = $('tutNext'); N.textContent = 'Next'; N.classList.remove('low'); } this.ring.classList.remove('do'); },
  vis(t) { const r = t.getBoundingClientRect(); return !t.hidden && t.offsetParent !== null || r.width > 4 && r.height > 4; },
  // what a stop points at, on the screen; the map is the part its panel leaves free
  rect(t) {
    if (t !== 'map') { const r = t && t.getBoundingClientRect(); return r && r.width > 0 ? r : null; }
    const W = innerWidth, H = innerHeight, q = (s) => $('title').querySelector(s).getBoundingClientRect(), m = 14;
    if (WMAP.upright(W, H)) { const a = q('.tlist').bottom + m, b = q('.tdetail').top - m; return { left: m, top: a, right: W - m, bottom: b, width: W - 2 * m, height: b - a }; }
    const a = WMAP.offset(W, H)[0] * 2 + m; return { left: a, top: m, right: W - m, bottom: H - m, width: W - m - a, height: H - 2 * m };
  },
  // the ring round the target, the card beside it where there is room, the pointer between them. Going to a new stop all three move on one
  // eased clock, from where they are to where they belong; every frame, since the map and the panel move too
  place(dt) {
    const s = this.STOPS[this.at]; if (!s) return;
    const W = innerWidth, H = innerHeight, c = this.card, cw = c.offsetWidth, ch = c.firstChild.offsetHeight + 2, m = 12, t = s.at && s.at(), r = this.rect(t), map = t === 'map';
    if (ch !== this.ch) c.style.height = (this.ch = ch) + 'px'; // glides to what is in it
    let g;
    if (!r) { if (!this.was) return; g = this.was; } else {
      const p = 6, L = Math.max(2, r.left - p), T = Math.max(2, r.top - p), R = Math.min(W - 2, r.right + p), B = Math.min(H - 2, r.bottom + p), gap = map ? 20 : 78, mx = (L + R) / 2, my = (T + B) / 2;
      const put = (x, y) => [clamp(x, m, W - cw - m), clamp(y, m, H - ch - m)];
      let x, y, a, px, py; // a: the way the arrow points
      if (R + gap + cw + m <= W) { [x, y] = put(R + gap, my - ch / 2); a = 180; px = R + 4; py = my; }
      else if (L - gap - cw - m >= 0) { [x, y] = put(L - gap - cw, my - ch / 2); a = 0; px = L - 4; py = my; }
      else if (B + gap + ch + m <= H) { [x, y] = put(mx - cw / 2, B + gap); a = -90; px = mx; py = B + 4; }
      else if (T - gap - ch - m >= 0) { [x, y] = put(mx - cw / 2, T - gap - ch); a = 90; px = mx; py = T - 4; }
      else { // a big target on a small screen: the card over the half it covers least, the arrow inside its edge
        const up = T > H - B, side = Math.max(L, W - R) > cw + m; [x, y] = side ? put(L > W - R ? 0 : W, my - ch / 2) : put(mx - cw / 2, up ? 0 : H);
        a = up ? 90 : -90; px = clamp(mx, 30, W - 30); py = up ? Math.max(T, y + ch + 58) : Math.min(B, y - 58); if (side) { a = L > W - R ? 0 : 180; px = L > W - R ? Math.max(L, x + cw + 58) : Math.min(R, x - 58); py = my; } }
      g = { L, T, R, B, x, y, a, px, py };
    }
    this.u = Math.min(1, (this.u == null ? 1 : this.u) + dt / 0.55);
    let v = g; const f = this.from;
    if (f && this.u < 1) { const u = this.u, e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2, l = (k) => f[k] + (g[k] - f[k]) * e, da = ((g.a - f.a) % 360 + 540) % 360 - 180; v = {}; for (const k in g) v[k] = k === 'a' ? f.a + da * e : l(k); }
    this.was = v; const px = (n) => n.toFixed(1) + 'px';
    this.ring.style.width = px(v.R - v.L); this.ring.style.height = px(v.B - v.T); this.ring.style.transform = `translate(${px(v.L)},${px(v.T)})`;
    c.style.transform = `translate(${px(v.x)},${px(v.y)})`; this.ptr.style.transform = `translate(${px(v.px)},${px(v.py)}) rotate(${v.a.toFixed(1)}deg)`;
    this.ptr.classList.toggle('off', map); this.drag.classList.toggle('on', map && !this.ok1 && !WMAP.drag && this.u >= 1); // the hand: in the middle of the map the leaderboard leaves free, its whole way clear of it (a press on it drags nothing)
    const lb = $('lbPanel'), lr = map && lb && lb.classList.contains('wide') && lb.getBoundingClientRect(), free = lr && lr.width ? Math.min(v.R, lr.left) : v.R;
    this.drag.style.transform = `translate(${px(lr && lr.width ? Math.min((v.L + free) / 2, free - 150) : (v.L + v.R) / 2)},${px((v.T + v.B) / 2)})`;
    // only a stop the player does something at lets presses through, in its ring
    const hole = s.go && !this.busy && this.u > 0.5 ? `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${px(g.L)} ${px(g.T)},${px(g.R)} ${px(g.T)},${px(g.R)} ${px(g.B)},${px(g.L)} ${px(g.B)},${px(g.L)} ${px(g.T)})` : 'none'; if (hole !== this.hole) { this.hole = hole; this.blk.style.clipPath = hole; }
  },
  close() { this.touring = this.busy = this.visiting = false; clearTimeout(this.ft); this.el.classList.remove('on', 'away', 'back'); this.el.hidden = true; this.there.classList.remove('on'); $('title').inert = false; },
  // the tour taken to its end: one last card in the middle
  thanks() {
    if (this.touring || G.state !== 'title') return;
    this.say(`Thank you for playing, ${MP.nick || 'driver'}!`, ['We hope you enjoy Quiet Gravel. Take it slow, look around and enjoy the road.', 'The tour and the tutorial are in Settings, next to your account, whenever you want them.']);
  },
  // a card in the middle with one button (#tutWell)
  say(head, ps) {
    $('twH').textContent = head; $('twP').textContent = ps[0]; $('twP2').textContent = ps[1]; this.well.hidden = false; $('title').inert = true; this.snd.bowl(); setTimeout(() => $('twGo').focus({ preventScroll: true }), 60);
  },
  // skipped (or over): nothing of it comes back by itself
  end() {
    if (this.busy && this.touring || this.wiping) return; store.set('qg:tut', 'done'); if (this.touring) this.close();
    if (G.sel.tab !== 'campaign') return $('tabCamp').onclick();
    if (WMAP.on) WMAP.focus(G.sel.stageId);
  },
  drive() {
    if (this.touring) { this.el.classList.remove('on'); this.close(); }
    this.wipe('Tutorial', () => { G.sel.tab = 'campaign'; G.sel.stageId = 'tutorial'; saveSel(); if (!this.active() || G.pend) newStage(); renderTitle(); }, () => startCountdown());
  },

  /* ---------- the driving lessons ---------- */
  // s: where it comes (m along the road, from the corners in st.notes); key: what to press (all of a list at once);
  // info: only to read (wait: how long it stays, s); parts: the note whose card it takes apart; hold: how slow the game runs meanwhile; stuck: it comes when the car is stuck in the mud
  lessons() {
    const c = G.st.notes.filter(n => n.kind === 'corner'), hp = c.find(n => n.hairpin), q = c.filter(n => n !== hp), [c1, c2] = q; // c1 a left, c2 a tight right
    const lr = (n) => n.dir === 'L' ? 'left' : 'right', out = (n) => n.s + n.len;
    this.zones = [[c1, TUT_A.c1, 62, TUT_A.out], [c2, TUT_A.c2, 60, hp.s - TUT_HP.brake - out(c2)], [hp, TUT_A.hp, TUT_HP.brake, TUT_BOG.at]].map(([n, A, pre, post]) => ({ s0: n.s - pre, s: n.s, s1: out(n) + post, end: out(n), A, hp: n === hp, long: post > TUT_A.out, sg: n.dir === 'L' ? 1 : -1 }));
    for (const n of q.slice(2)) this.zones.push({ s0: n.s - 30, s: n.s, s1: out(n) + TUT_A.out, end: out(n), A: TUT_A.rest }); // held on till the car is straight: at +20 m it was let go still turning, and ran off the road after
    return [
      { id: 'gas', s: 0, key: ['up'], hold: 1, head: 'Go', text: 'Hold it down to drive.' },
      { id: 'notes', s: c1.s - 66, info: true, at: () => $('notes').firstElementChild, head: 'The co-driver', text: 'These cards call what comes next.', parts: c1, wait: 20 },
      { id: 'steer', s: c1.s - 10, key: ['up', lr(c1)], head: `Steer ${lr(c1)}`, text: 'An easy one: stay on the gas and steer. Let go as the road straightens.' },
      { id: 'brake', s: c2.s - 38, key: ['down'], head: 'Brake', text: 'A tight corner. Off the gas, and brake while the car is still straight.', slide: ['up', 'down'], touch: 'A tight corner. Slide your thumb from Gas to Brake while the car is still straight.' },
      { id: 'turn', s: c2.s - 5, key: ['up', lr(c2)], head: `Now turn ${lr(c2)}`, text: 'Off the brake: steer in, and gas to pull it through.' },
      { id: 'hpbrake', s: hp.s - TUT_HP.brake, key: ['down'], head: 'Hairpin: brake!', text: 'The tightest corner there is. Brake late and hard, in a straight line.' },
      { id: 'hb', s: hp.s - TUT_HP.pull, key: ['up', lr(hp), 'hb'], head: 'Throw it in', text: `Gas, ${lr(hp)} and handbrake together: the back swings round.`, slide: ['up', 'hb'], touch: `Steer ${lr(hp)}. Keep your thumb down on Gas and slide it up onto the handbrake: it holds both.` },
      { id: 'hpgas', s: hp.s + hp.len * TUT_HP.gas, key: ['up', lr(hp)], off: ['hb'], head: 'Handbrake off', text: `Let go of the handbrake. Stay on the gas and keep steering ${lr(hp)}: hold the slide.`, slide: ['hb', 'up'], touch: `Slide your thumb back down to Gas. Keep steering ${lr(hp)}: hold the slide.` },
      { id: 'hpout', s: hp.s + hp.len * TUT_HP.out, key: ['up', lr(hp) === 'left' ? 'right' : 'left'], head: 'Catch it', text: `Steer ${lr(hp) === 'left' ? 'right' : 'left'} to straighten the car, then flat out.` },
      { id: 'crane', stuck: true, key: ['reset'], at: () => G.touchUI ? $('tReset') : null, below: true, hold: 1, head: 'Stuck!', text: 'Call the crane: it lifts you back onto the road. On a stage that costs five seconds.' },
      { id: 'end', s: out(hp) + TUT_BOG.at + TUT_BOG.len + 2, toast: 'Flat out to the finish' },
    ];
  },
  reset() { this.k = 1; this.cur = null; this.seen.clear(); this.list = this.active() ? this.lessons() : null; this.bogT = 0; this.freed = false; this.sink = 0; this.hide(); },
  hide() { if (!this.el) return; this.coach.classList.remove('on'); clearTimeout(this.ct); this.ct = setTimeout(() => { if (!this.cur) this.coach.hidden = true; }, 260); this.pads([]); this.slideOn(null); if (!this.touring) { this.el.classList.remove('on', 'lesson'); this.el.hidden = true; } },
  pads(list) { const m = { up: 'tGas', down: 'tBrake', hb: 'tHb', left: TUNE.v.touchSteer === 'arrows' ? 'tLeft' : 'tSteer', right: TUNE.v.touchSteer === 'arrows' ? 'tRight' : 'tSteer', reset: 'tReset' }, on = G.touchUI ? list.map(k => m[k]) : []; for (const id of new Set(Object.values(m))) $(id).classList.toggle('tutp', on.includes(id)); },
  label(a) {
    if (G.padOn) return { up: 'RT', down: 'LT', left: 'Stick left', right: 'Stick right', hb: 'A', reset: 'Y' }[a];
    if (G.touchUI) return { up: 'Gas', down: 'Brake', left: 'Steer left', right: 'Steer right', hb: 'Handbrake', reset: 'Reset' }[a];
    const ks = TUNE.binds[a] || []; return ks.length ? keyName(ks[0]).replace('↑ ', '') : '–';
  },
  pressed(a) { const i = G.input; return a === 'reset' ? !!G.lift : a === 'left' ? !!i.left || i.steerAbs > 0.25 : a === 'right' ? !!i.right || i.steerAbs < -0.25 : !!i[a]; },
  show(l) {
    this.build(); this.cur = l; this.t = this.held = 0; this.did = false; this.was1 = {}; clearTimeout(this.ct);
    $('tcH').textContent = l.head; const sl = l.slide && G.touchUI && !G.padOn && TUNE.v.touchSlide; $('tcP').textContent = sl ? l.touch : l.text; this.slideOn(this.sl = sl ? l.slide : null); $('tcOk').hidden = !l.info; $('tcOk').style.display = l.info ? '' : 'none';
    const G$ = $('tcG'); G$.hidden = !l.parts; this.coach.classList.toggle('wide', !!l.parts); G$.innerHTML = l.parts ? this.parts(l.parts) : '';
    const K = $('tcK'); K.innerHTML = '';
    (l.key || []).forEach((a, i) => { if (i) { const s = document.createElement('span'); s.textContent = '+'; K.append(s); } const b = document.createElement('b'); b.textContent = this.label(a); b.dataset.k = a; K.append(b); this.was1[a] = this.pressed(a); });
    K.style.display = K.children.length && !sl ? '' : 'none'; // a slide is shown on the pads themselves
    this.coach.classList.remove('good'); this.coach.hidden = false; this.put(); void this.coach.offsetWidth; this.coach.classList.add('on'); this.pads(l.key || []);
    this.snd.bowl();
    if (l.at) { this.el.hidden = false; this.el.classList.add('lesson', 'on'); this.ring.classList.remove('do'); this.drag.classList.remove('on'); this.ptr.classList.remove('off'); }
  },
  // a pace note card taken apart: each piece as it is on the card, and what it says
  parts(n) {
    const row = (k, t) => `<span class="k">${k}</span><span>${t}</span>`, w = (m) => `<small>${m}</small>`, W = { long: 'A long corner.', tightens: 'It gets tighter towards its end.', opens: 'It gets wider towards its end.', "don't cut": 'There is a rock on the inside.' };
    const side = n.dir === 'L' ? 'left' : 'right', sm = G.touchUI; // a phone: shorter, so the card stays clear of the steering
    return row(iconSVG(n) + w(side), sm ? `It turns <b>${side}</b>.` : `The road turns <b>${side}</b>. The sharper, the more the arrow bends.`) + row(`<b class="nsev">${n.sev}</b>`, sm ? 'How tight: <b>1</b> slowest, <b>6</b> nearly flat.' : 'How tight it is: <b>1</b> very slow, <b>6</b> nearly flat out.')
      + n.mods.map(m => row(w(m), W[m] || '')).join('')
      + (n.link ? row(w(n.link), n.link === 'into' ? (sm ? 'Next call straight after.' : 'The next call comes straight after it.') : sm ? 'Metres to the <b>next call</b>.' : `Metres of road after this corner until the <b>next call</b>.`) : '')
      + `<span class="more">Others say more: ${['long', 'tightens', 'opens', "don't cut"].filter(m => !n.mods.includes(m)).map(w).join(', ')}, or ${w('into')}: straight into the next.</span>`;
  },
  // on a phone the card goes small under the Reset and Pause buttons, clear of the steering and the pedals (they glow, so no key chips)
  put() { const c = this.coach; if (!G.touchUI) { c.style.top = c.style.left = ''; return; } const r = $('tReset').getBoundingClientRect(); c.style.top = r.bottom + 8 + 'px'; c.style.left = this.cur.below ? r.left + r.width / 2 + 44 + 'px' : ''; }, // below: beside the pointer under Reset
  // a thumb sliding from one pad to the other
  slideOn(l) {
    const S = this.slide; if (!S) return; S.hidden = !l; if (!l) return;
    const id = { up: 'tGas', down: 'tBrake', hb: 'tHb' }, m = (k) => { const r = $(id[k]).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = m(l[0]), [u, v] = m(l[1]);
    S.style.transform = `translate(${x}px,${y}px)`; for (const [k, q] of [['--dx', u - x + 'px'], ['--dy', v - y + 'px'], ['--len', Math.hypot(u - x, v - y) + 'px'], ['--ang', Math.atan2(v - y, u - x) + 'rad']]) S.style.setProperty(k, q);
  },
  ok() { if (this.well && !this.well.hidden) return $('twGo').click(); if (this.choosing) return $('tsTour').click(); if (this.touring && !this.visiting) return this.go(this.at + 1, 1); if (this.cur && this.cur.info && this.t > 0.3) this.did = true; },
  // each frame: the next lesson once the car gets there; the game's time held until the player does it, and back at once when they do
  frame(dt) {
    const s = G.state; if (this.first === 2 && s === 'title' && !this.wiping) this.land();
    if (this.el && !this.done.hidden && s !== 'results') { this.done.hidden = true; this.hide(); this.el.classList.remove('calm'); }
    if (this.active() && s === 'results') return this.doneFrame();
    if (!this.active() || !this.list) { this.k = 1; this.sink = 0; return; }
    const deep = this.bogT > 0 && !G.lift ? Math.min(1, this.bogT / 1.2) * TUT_BOG.sink : 0; if (s === 'run') this.sink += (deep - this.sink) * (1 - Math.exp(-dt * 3));
    if (s !== 'run') { this.k = 1; if (this.cur) { if (s === 'paused' || s === 'photo') { this.coach.hidden = this.el.hidden = this.slide.hidden = true; } else { this.cur = null; this.hide(); } } return; }
    const at = G.progIdx * DS; let want = 1;
    if (!this.cur && !this.wiping) { const l = this.list.find(q => !this.seen.has(q.id) && (q.stuck ? this.bogT > TUT_BOG.wait : at >= q.s)); if (l && !G.lift) { this.seen.add(l.id); if (l.toast) showMsg(l.toast, 2.5); else this.show(l); } }
    const l = this.cur;
    if (l) {
      this.t += dt; if (this.coach.hidden) { this.coach.hidden = false; this.coach.classList.add('on'); if (l.at) this.el.hidden = false; this.slideOn(this.sl); this.put(); }
      if (l.at) this.ptrAt(l.at(), l.below);
      if (l.info) { if (this.t > (l.wait || TUT_K.info)) this.did = true; }
      else {
        let all = true, fresh = false; for (const a of l.key) { const p = this.pressed(a); if (!p) all = false; else if (!this.was1[a]) fresh = true; if (p !== this.lit(a)) { this.lit(a, p); } }
        this.held = all ? this.held + dt : 0; if (all && l.off && l.off.some(a => this.pressed(a))) all = false; // a key to let go of
        if (all && (fresh || l.off || this.held > TUT_K.held) && this.t > (l.off ? 0.35 : 0)) this.did = true;
        for (const a of l.key) if (!this.pressed(a)) this.was1[a] = false; // let go and pressed again counts as new
      }
      want = l.hold == null ? TUT_K.hold : l.hold;
      if (this.did) { this.cur = null; if (l.key) { this.coach.classList.add('good'); } this.hide(); want = 1; }
    }
    this.k += (want - this.k) * (1 - Math.exp(-dt * (want > this.k ? TUT_K.up : TUT_K.down))); if (Math.abs(this.k - want) < 0.005) this.k = want;
  },
  lit(a, v) { const b = $('tcK').querySelector(`[data-k="${a}"]`); if (!b) return v; if (v == null) return b.classList.contains('dn'); b.classList.toggle('dn', v); },
  // the pointer alone (a lesson about something on the screen)
  ptrAt(t, below) {
    const r = t && t.getBoundingClientRect(); this.ring.style.display = this.ptr.style.display = r && r.width ? '' : 'none'; if (!r) return;
    const left = r.left + r.width / 2 > innerWidth / 2; this.ring.style.width = r.width + 12 + 'px'; this.ring.style.height = r.height + 12 + 'px'; this.ring.style.transform = `translate(${r.left - 6}px,${r.top - 6}px)`;
    if (below) { this.ptr.style.transform = `translate(${r.left + r.width / 2}px,${r.bottom + 10}px) rotate(-90deg)`; return; }
    const under = r.width > innerWidth * 0.5 || Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.1;
    this.ptr.style.transform = under ? `translate(${r.left + r.width / 2}px,${r.bottom + 10}px) rotate(-90deg)` : `translate(${left ? r.left - 10 : r.right + 10}px,${r.top + r.height / 2}px) rotate(${left ? 0 : 180}deg)`;
  },

  /* ---------- the hidden help, and the mud (physicsStep) ---------- */
  zone() { if (!this.active() || !this.zones) return null; const at = G.progIdx * DS; return this.zones.find(z => at >= z.s0 && at <= z.s1) || null; },
  // the player's controls, helped through a corner: its line blended into the steering, off the gas and on the brakes over the corner's speed,
  // and the handbrake let go once the car has come round
  assist(inp) {
    const z = this.zone(), c = G.car, st = G.st; if (!z || !c.prog) return inp;
    const o = Object.assign({}, inp), sp = c.speed(), at = c.hint * DS, A = TUT_A;
    if (z.hp && at < z.s1 - 14 && this.hpDrive(z, o, at, sp)) return o;
    const Hs = (m) => { const q = clamp(m / DS, 0, st.N - 1.001), i = Math.floor(q); return st.H[i] + wrapA(st.H[i + 1] - st.H[i]) * (q - i); }, s = c.prog.s, sl = s + sp * A.lead;
    const line = wrapA(Hs(sl + 8) - Hs(sl - 8)) / 16 - A.kl * c.lat - A.kh * wrapA((sp > 3 ? Math.atan2(c.vx, c.vz) : c.yaw) - Hs(s)); // the curve to drive (1/m)
    const own = inp.steerAbs != null ? inp.steerAbs : (inp.left ? 1 : 0) - (inp.right ? 1 : 0), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    const fade = 1 - ss(z.s1 - (z.long ? 4 : 14), z.s1, at), w = z.A.w * fade * (0.5 + 0.5 * ss(z.s - 30, z.s - 10, at)); // half its share on the way in, all of it from the turn-in, gone by the zone's end
    if (this.smZ !== z) { this.smZ = z; this.sm = c.steer; } // from where the wheel already is
    // a key held the line's way asks to follow the road, not for full lock: it counts as up to what the line needs (cap), else its share alone
    // (a full lock's 15 % is the whole of an easy bend) turned the car in too hard and the help pulled it back out, and the nose rocked.
    // With no steering key the help steers alone (a corner with no prompt, the fast right, ran wide on its share)
    const kv = A.kv, ki = clamp(kv.findIndex(p => p[0] > sp), 1, kv.length - 1), gain = lerp(kv[ki - 1][1], kv[ki][1], clamp((sp - kv[ki - 1][0]) / (kv[ki][0] - kv[ki - 1][0]), 0, 1.5));
    const tgt = clamp(line * gain, -1, 1), mine = !own ? tgt * fade : own * tgt > 0 ? Math.sign(own) * Math.min(Math.abs(own), Math.abs(tgt) * A.cap + A.capAdd) : own; // no key: it steers alone
    this.sm = damp(this.sm, lerp(mine, tgt, w), A.sm, DT); o.steerAbs = this.sm;
    const v = at < z.s ? Math.sqrt(z.A.v * z.A.v + 2 * A.a * (z.s - at)) : at < z.end ? z.A.v : Math.sqrt(z.A.v * z.A.v + 2 * 7 * (at - z.end));
    if (sp > v) { o.up = false; o.thrAbs = 0; if (sp > v + 1) { o.down = true; o.brkAbs = Math.max(inp.down && inp.brkAbs != null ? inp.brkAbs : inp.down ? 1 : 0, clamp((sp - v - 1) * 0.25, 0, 0.9)); } }
    else if (inp.down && sp < v * A.slow && sp < 14) { o.down = false; if (sp < z.A.v * A.slow) { o.up = true; o.thrAbs = 0.6; } }
    if (inp.hb && !z.hp) o.hb = false;
    return o;
  },
  // the hairpin's pedals: all its own from the brake prompt on until the corner is done
  hpDrive(z, o, at, sp) {
    const H = TUT_HP, u = (at - z.s) / (z.end - z.s); if (u > H.u2) return false; o.down = o.hb = false;
    if (at < z.s - H.pull) { if (this.cur) return o.up = false, true; const v = Math.sqrt(H.ve * H.ve + 2 * H.a * Math.max(0, z.s - H.pull - at)); o.up = sp < v - 2; o.thrAbs = 1; if (sp > v || sp > H.ve + 2) { o.up = false; o.down = true; o.brkAbs = 1; } return o.steerAbs = 0, true; }
    o.hb = u < H.hb && sp > 6; o.up = sp < H.v + 2; o.thrAbs = sp < H.v ? 1 : 0.5; o.steerAbs = (z.sg || 1) * (u < H.out ? 0.8 : -0.4);
    return true;
  },
  // after the car's step: led round the hairpin in a clean slide, whatever the keys do
  hpLead() {
    const z = this.zone(), c = G.car, st = G.st, H = TUT_HP; if (!z || !z.hp || !c.grounded || c.tumble || Math.abs(c.lat) > 14) return;
    const at = c.hint * DS, u = (at - z.s) / (z.end - z.s), sp = c.speed(); if (at < z.s - H.pull || u > H.u2 + 0.25 || sp < 3) return;
    const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, w = 1 - ss(H.u2, H.u2 + 0.25, u);
    const f = (c.x - st.X[c.hint]) * Math.sin(st.H[c.hint]) + (c.z - st.Z[c.hint]) * Math.cos(st.H[c.hint]), i = clamp(c.hint + Math.floor(f / DS), 0, st.N - 2), fr = clamp(f / DS - Math.floor(f / DS), 0, 1);
    const psi = st.H[i] + wrapA(st.H[i + 1] - st.H[i]) * fr - clamp(c.lat * H.kl, -0.5, 0.5), bend = wrapA(st.H[i + 1] - st.H[i]) / DS;
    const va = Math.atan2(c.vx, c.vz), dv = (wrapA(psi - va) * H.kv + bend * sp) * DT * w; // the bend itself, and the rest of the way to the line
    const na = va + dv, ns = sp < H.vmin ? sp + (H.vmin - sp) * DT * 3 * w : sp; c.vx = Math.sin(na) * ns; c.vz = Math.cos(na) * ns;
    const b = z.sg * H.beta * ss(-0.08, H.u0, u) * (1 - ss(H.u1, H.u2, u)); c.w += (clamp(wrapA(na + b - c.yaw) * H.kw + bend * sp, -5, 5) - c.w) * Math.min(1, DT * 22) * w;
  },
  safe() { const z = this.zone(); return !!z; }, // no crash in a helped corner: a bump only (EV, g_game)
  // after the car's step: the mud holds it where it is; its wheels spin and throw mud
  bog() {
    const c = G.car, B = G.st.bog; if (!B || this.freed || G.lift) return; const at = c.hint * DS, inn = at >= B.s0 + 2 && at <= B.s1 + 6 && Math.abs(c.lat) < TUT_BOG.lat;
    if (!inn && !this.bogT) return;
    if (!this.bogT) { this.snd.splat(); G.shake = Math.max(G.shake, 0.3); }
    this.bogT += DT; const d = Math.exp(-DT * TUT_BOG.drag * (1 + this.bogT * 3)); c.vx *= d; c.vz *= d; c.w *= d; G.stuckT = 0;
    if (c.speed() < 0.4) { c.vx = c.vz = 0; c.w = 0; if (G.input.up || G.input.down) c.wheelAng += (G.input.up ? 1 : -1) * DT * 30; }
    if ((G.input.up || c.speed() > 2) && G.stepN % 5 === 0) { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), sd = G.stepN % 10 ? 0.8 : -0.8; _dc.set('#4b3828'); emitDust(c.x - sn * 1.3 - cs * sd, c.y + 0.25, c.z - cs * 1.3 + sn * sd, -sn * 4 + (Math.random() - 0.5) * 3, 2.5 + Math.random() * 3, -cs * 4 + (Math.random() - 0.5) * 3, 0.4, 1.5, 0.8, 0.65, _dc, 8); }
  },
  // the crane (resetToRoad): out of the mud, it sets the car down past it
  unstick() { const B = G.st.bog; if (!this.active() || !B || !(this.bogT > 0) || this.freed) return; this.freed = true; this.bogT = 0; const i = Math.round((B.s1 + TUT_BOG.past) / DS); G.car.hint = i; G.progIdx = Math.max(G.progIdx, i); },

  // over the line (showResults): no times, the replay, and the way back to the menu
  results() { this.build(); this.fin = true; setState('results'); AU.fanfare(); },
  doneFrame() { if (!this.done.hidden) return; LB.step('tut'); $('tdJoy').hidden = !(G.touchUI && TUNE.v.touchSteer === 'arrows'); this.done.hidden = false; this.snd.bowl(); setTimeout(() => $('tdMenu').focus({ preventScroll: true }), 50); },
  // back in the menu after the tutorial
  menu() {
    this.wipe('Menu', () => { this.done.hidden = true; this.hide(); G.sel.tab = 'campaign'; G.sel.stageId = CAMPAIGN[0]; saveSel(); toTitle(); newStage(); renderTitle(); }, () => {
      if (this.first) return; // the username comes next (land)
      this.say(`Well done, ${MP.nick || 'driver'}!`, ['You can drive. Now take it slow, look around and enjoy the road: your first stage is open.', 'If you need it, the menu tour is in Settings, next to your account.']); this.el.hidden = false; this.el.classList.add('lesson', 'on', 'calm'); this.ptrAt($('setBtn'));
    });
  },
  leave() { LB.step('skip'); this.cur = null; this.hide(); this.wipe('Menu', () => { G.sel.stageId = CAMPAIGN[0]; saveSel(); toTitle(); newStage(); renderTitle(); }); },
  // the menu tour's button in the settings (beside the account; in the Game tab where there are no accounts)
  setting(grp) {
    const g = grp('New here?'), l = el('div', 'pline'), off = G.state !== 'title'; l.style.marginBottom = '22px';
    g.appendChild(el('div', 'pnote', off ? 'Go back to the menu first.' : 'A short walk round the menu, or the one-minute driving tutorial again.'));
    const b = (t, f) => { const q = el('button', 'primary', t); q.disabled = off; q.style.margin = '0 10px 10px 0'; q.onclick = () => { closeSettings(); f(); }; l.appendChild(q); };
    b('Take the menu tour', () => this.begin()); b('Drive the tutorial', () => { firstGesture(); this.drive(); }); g.appendChild(l);
  },
};

/* ============================================================
   The results screen's show (RES) and the unlocks' previews (UNL, PEEK).
   RES.play(items): the medals fall in, bronze, silver, gold, each onto its shadow (AU.medalHit: the intro's thud as it
   lands, with a chime for one you have; a ring bursts off one just won), then the total, then each line rises in; then, if the
   run unlocked anything, the unlock panel slides up with a fanfare and shows each unlock in turn: a car spinning once on
   the turntable (a new car in its own colours, a new paint on the car you drive), or a stage's sneak peek, a little
   animated scene of its signature moment (petals off a cherry tree, a jet's fly-by, a helicopter, a tram...). A click on
   the card shows the rest at once. items: CAMP.record's [{ kind: stage | random | car | paint, key, text }]
   ============================================================ */
// FALL: a medal's drop (s, the CSS animation's length); LAND: when it touches its shadow; GAP: from one medal to the next
const RES = { timers: [], on: false, FALL: 0.95, LAND: 0.66, GAP: 0.75 };
RES.at = (ms, fn) => RES.timers.push(setTimeout(fn, ms));
RES.stop = () => { RES.timers.forEach(clearTimeout); RES.timers = []; RES.on = false; UNL.stop(); };
RES.play = (items) => {
  RES.stop(); RES.on = true;
  const card = $('results').querySelector('.card.res'), panel = $('resUnl');
  // only the medals you got fall in; a missed one shows just its time, rising in with the lines
  const medals = ['bronze', 'silver', 'gold'].map(k => $('resMedals').querySelector('.medal.got.' + k)).filter(Boolean);
  const total = card.querySelector('.total'), rows = [...$('resRows').children];
  const lines = [...$('resDelta').children, ...rows.filter((e, k) => k % 2 === 0).map((e, k) => [e, rows[k * 2 + 1]]), $('resBest')].concat($('resRace').hidden ? [] : [$('resRace')]);
  lines.unshift(...$('resMedals').querySelectorAll('.medal.miss'));
  const all = [...medals, total, ...lines.flat(), panel].filter(Boolean);
  all.forEach(e => { e.classList.remove('hit', 'rise'); e.classList.add('pre'); });
  panel.hidden = !items.length; panel.classList.remove('show');
  const jolt = () => { card.classList.remove('jolt'); void card.offsetWidth; card.classList.add('jolt'); };
  const land = (e, cls) => { for (const x of [].concat(e)) if (x) { x.classList.remove('pre'); x.classList.add(cls); } };
  let t = 300;
  // each medal falls onto its shadow (CSS mdrop, RES.FALL s) and lands with the intro's thud; the card jolts as it lands
  for (const m of medals) { const rank = m.classList.contains('gold') ? 0 : m.classList.contains('silver') ? 1 : 2, got = m.classList.contains('got');
    RES.at(t, () => land(m, 'hit')); RES.at(t + RES.LAND * 1000, () => { jolt(); AU.medalHit && AU.medalHit(rank, got); }); t += RES.GAP * 1000; }
  t += (RES.LAND - RES.GAP) * 1000 + 250;
  RES.at(t, () => { land(total, 'hit'); jolt(); AU.lineHit && AU.lineHit(); }); t += 380;
  lines.forEach((e, k) => { RES.at(t, () => { land(e, 'rise'); if (k < 4 && AU.lineHit) AU.lineHit(); }); t += 120; });
  const unlock = () => { panel.classList.remove('pre'); panel.classList.add('show'); AU.fanfare && AU.fanfare(); UNL.start(items); RES.on = false; setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 120); };
  if (items.length) RES.at(t + 250, unlock); else RES.at(t, () => { RES.on = false; });
  // a click shows everything at once
  card.onpointerdown = (e) => { if (!RES.on || e.target.closest('button')) return; RES.timers.forEach(clearTimeout); RES.timers = []; all.forEach(x => { if (x.classList.contains('pre')) { x.classList.remove('pre'); x.classList.add('rise'); } }); if (items.length && !UNL.raf) unlock(); RES.on = false; };
};

/* ---------- the unlock panel: one preview after another ---------- */
const UNL = { tt: null, cm: null, items: [], k: -1, t0: 0, raf: 0, dur: 3 };
UNL.start = (items) => {
  UNL.stop(); UNL.items = items;
  const chips = $('unlChips'); chips.innerHTML = ''; items.forEach(u => { const s = document.createElement('span'); s.textContent = u.text; chips.append(s); });
  UNL.k = -1; UNL.next(); const loop = (now) => { UNL.raf = requestAnimationFrame(loop); UNL.frame(now); }; UNL.raf = requestAnimationFrame(loop);
};
UNL.stop = () => { cancelAnimationFrame(UNL.raf); UNL.raf = 0; if (UNL.tt) ttDispose(UNL.tt.scene, UNL.cm); UNL.cm = null; };
UNL.next = () => {
  const u = UNL.items[UNL.k = (UNL.k + 1) % UNL.items.length]; UNL.t0 = performance.now();
  [...$('unlChips').children].forEach((s, k) => s.classList.toggle('on', k === UNL.k));
  const spin = u.kind === 'car' || u.kind === 'paint';
  $('unlKind').textContent = { car: 'New car', paint: 'New paint', stage: 'New stage', random: 'Random stages' }[u.kind];
  $('unlName').textContent = u.kind === 'car' ? CARS[u.key].name : u.kind === 'paint' ? SKINS[u.key].name : u.kind === 'stage' ? STAGE_BY_ID[u.key].name : 'Any region, any seed';
  $('unlCar').style.opacity = spin ? 1 : 0; $('unlPeek').style.opacity = spin ? 0 : 1;
  if (UNL.tt) ttDispose(UNL.tt.scene, UNL.cm); UNL.cm = null;
  if (spin) {
    if (!UNL.tt) UNL.tt = makeTurntable($('unlCar'));
    const cv = $('unlCar'), w = cv.clientWidth || 400, h = cv.clientHeight || 225, T = UNL.tt;
    T.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); T.r.setSize(w, h, false); T.cam.aspect = w / h; T.cam.updateProjectionMatrix();
    T.cam.position.set(0, 4.4, 11); T.cam.lookAt(0, 0.6, 0);
    const key = u.kind === 'car' ? u.key : G.carKey; UNL.cm = ttCar(key, u.kind === 'paint' ? CAMP.colorsOf(key, u.key) : {}); T.scene.add(UNL.cm.root);
    UNL.cm.root.rotation.y = 0.5; T.r.render(T.scene, T.cam); // at once: never a frame of the last one
    UNL.dur = 3.2;
  } else UNL.dur = 4;
  UNL.u = u;
};
UNL.frame = (now) => {
  const t = (now - UNL.t0) / 1000, u = UNL.u; if (!u || $('results').hidden) return;
  if (UNL.cm) { const e = clamp((t - 0.3) / 2.4, 0, 1); UNL.cm.root.rotation.y = 0.5 + TAU * (e * e * (3 - 2 * e)); UNL.tt.r.render(UNL.tt.scene, UNL.tt.cam); } // once round, easing in and out
  else peekDraw($('unlPeek').getContext('2d'), u.kind === 'random' ? 'random' : u.key, t);
  if (t > UNL.dur) { if (UNL.items.length > 1) UNL.next(); else UNL.t0 = now; }
};

/* ---------- a stage's sneak peek: its sky, ground and road, a backdrop and something moving (PEEK[id]) ---------- */
const PEEK = {
  'sakura-pass': ['sakura', 'petals'], 'carrier-run': ['sea', 'jet'], 'alpine-lift': ['peaks', 'heli'], 'frozen-lake': ['ice', 'cracks'],
  'dakar-dunes': ['dunes', 'sand'], 'everglades': ['marsh', 'airboat'], 'florida-keys': ['sea', 'ships'], 'iron-works': ['works', 'sparks'],
  'raemistrasse': ['city', 'tram'], 'coastal-tarmac': ['coast', 'train'], 'quiet-park': ['circuit', 'flag'], 'harbour-gymkhana': ['harbour', 'jumpcar'],
  'kuusi-jumps': ['forest', 'jumpcar'], 'pedal-to-the-metal': ['canyon', 'jumpcar'], 'col-du-ciel': ['peaks', 'snow'], 'night-pines': ['forest', 'snow'],
  'snowbound': ['forest', 'snow'], 'autumn-ford': ['forest', 'leaves'], 'mud-valley': ['hills', 'rain'], 'marathon': ['hills', 'leaves'], random: ['hills', 'jumpcar'],
};
const ph = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; // a steady random number per particle
function peekDraw(g, id, t) {
  const W = 480, H = 270, HY = 150, def = STAGE_BY_ID[id], B = BIOMES[def ? def.biome : 'sierra'], tod = def ? Math.round(def.tod) : 0;
  const [back, act] = PEEK[id] || ({ taiga: ['forest', 'snow'], vale: ['hills', 'leaves'], sakura: ['sakura', 'petals'], desert: ['dunes', 'sand'] }[B.key] || ['hills', 'jumpcar']);
  const sky = [B.sky.day, B.sky.golden, B.sky.night][tod], night = tod === 2;
  const lin = (y0, y1, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
  const fill = (c) => { g.fillStyle = c; }, rect = (x, y, w, h, c) => { fill(c); g.fillRect(x, y, w, h); };
  const poly = (pts, c) => { fill(c); g.beginPath(); pts.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  const circ = (x, y, r, c) => { fill(c); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const dark = (c, k) => { const q = col(c).clone().multiplyScalar(k); return '#' + q.getHexString(); };
  // sky, sun or moon, hills, ground
  g.fillStyle = lin(0, HY, dark(sky, night ? 1 : 0.86), sky); g.fillRect(0, 0, W, HY);
  circ(380, 52, night ? 14 : 20, night ? '#e8ecf2' : tod === 1 ? '#ffd28a' : '#fff6e2');
  const hill = (amp, base, f, c, ph0) => { const p = [[0, H]]; for (let x = 0; x <= W; x += 12) p.push([x, base - amp * (0.6 + 0.4 * Math.sin(x * f + ph0))]); p.push([W, H]); poly(p, c); };
  const gc = B.ground[0], wet = ['sea', 'coast', 'marsh'].includes(back);
  if (back === 'peaks' || back === 'ice') { for (let k = 0; k < 6; k++) { const x = k * 95 - 20, h = 60 + ph(k, 1) * 40; poly([[x, HY], [x + 55, HY - h], [x + 110, HY]], dark('#7d8a99', night ? 0.5 : 1)); poly([[x + 55 - 14, HY - h + 18], [x + 55, HY - h], [x + 55 + 14, HY - h + 18]], '#f4f7f9'); } }
  else if (back === 'dunes') { hill(18, HY + 4, 0.02, dark(gc, 0.9), 1); hill(12, HY + 14, 0.035, dark(gc, 0.97), 2); }
  else if (!wet) { hill(22, HY, 0.017, dark(gc, night ? 0.35 : 0.72), 0.5); hill(14, HY + 6, 0.03, dark(gc, night ? 0.4 : 0.84), 2.1); }
  g.fillStyle = lin(HY, H, dark(gc, night ? 0.35 : 0.9), dark(gc, night ? 0.5 : 1.05)); g.fillRect(0, HY, W, H - HY);
  if (wet) { rect(0, HY - 2, W, back === 'marsh' ? 40 : 34, dark(back === 'marsh' ? '#5b7a63' : '#3d7f9a', night ? 0.4 : 1)); for (let k = 0; k < 14; k++) { const x = (k * 37 + t * 18) % W, y = HY + 6 + (k % 4) * 7; rect(x, y, 18, 1.5, 'rgba(255,255,255,0.35)'); } }
  if (back === 'ice') { rect(0, HY, W, H - HY, night ? '#40556a' : '#a9c6d3'); }
  // the road, from the bottom of the frame to the horizon
  const road = B.surf[(def && def.gen && def.gen.surfaces ? def.gen.surfaces[0][0] : null) || (B.key === 'taiga' ? 'snow' : 'gravel')] || '#8a8478';
  g.fillStyle = dark(road, night ? 0.45 : 1); g.beginPath(); g.moveTo(150, H); g.quadraticCurveTo(250, 210, 236, HY); g.lineTo(244, HY); g.quadraticCurveTo(270, 210, 330, H); g.fill();
  // the backdrop's things
  const pine = (x, y, s, c) => { poly([[x, y - 30 * s], [x - 9 * s, y], [x + 9 * s, y]], c); rect(x - 1.5 * s, y, 3 * s, 4 * s, '#4a3a2c'); };
  if (back === 'forest' || back === 'ice') for (let k = 0; k < 16; k++) { const x = (k * 61 + 17) % W; if (x > 120 && x < 360 && back === 'ice') continue; pine(x, HY + 6 + (k % 3) * 8, 0.8 + ph(k, 2) * 0.6, dark(B.cypress ? B.cypress[0] : '#2f4a36', night ? 0.5 : 1)); }
  if (back === 'sakura') { rect(392, 120, 9, 80, '#5a4438'); for (let k = 0; k < 9; k++) circ(396 + Math.cos(k * 0.7) * 34 * ph(k, 3), 110 + Math.sin(k * 1.3) * 16, 22 + ph(k, 4) * 10, ['#f4b6c8', '#f7c8d6', '#efa9bf'][k % 3]); }
  if (back === 'sea' && id === 'carrier-run') { poly([[40, HY - 2], [210, HY - 2], [200, HY + 8], [55, HY + 8]], '#5a636c'); rect(150, HY - 16, 14, 14, '#6d767f'); }
  if (back === 'works') for (let k = 0; k < 3; k++) { rect(60 + k * 140, 70, 14, HY - 70, '#8c5a44'); rect(20 + k * 140, HY - 34, 80, 34, '#9d998d'); }
  if (back === 'city') { for (let k = 0; k < 8; k++) { const h = 40 + ph(k, 5) * 40; rect(k * 62, HY - h, 56, h, ['#e8dcc6', '#d9c7a6', '#c9b79a'][k % 3]); poly([[k * 62 - 3, HY - h], [k * 62 + 28, HY - h - 14], [k * 62 + 59, HY - h]], '#a65a3c'); } g.strokeStyle = '#333'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 168); g.lineTo(W, 166); g.stroke(); }
  if (back === 'circuit') { rect(30, HY - 26, 170, 26, '#7a7f86'); for (let k = 0; k < 20; k++) rect(30 + k * 8.5, HY - 22 + (k % 2) * 4, 4, 4, ['#d8382c', '#2f4a6f', '#f6f2e8', '#e3b23c'][k % 4]); }
  if (back === 'harbour') { for (let k = 0; k < 6; k++) rect(20 + k * 30, HY - 14 - (k % 2) * 14, 28, 14, ['#c8382c', '#2f6fb0', '#e3b23c', '#3d6b52'][k % 4]); rect(330, 50, 6, HY - 50, '#e3b23c'); rect(300, 50, 110, 6, '#e3b23c'); }
  if (back === 'coast') { g.strokeStyle = '#4a4440'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 190); g.lineTo(W, 186); g.stroke(); }
  if (back === 'canyon') { poly([[0, 196], [W, 186], [W, 204], [0, 214]], '#3a2c22'); }
  if (back === 'marsh') for (let k = 0; k < 30; k++) { const x = (k * 17) % W, y = HY + 34 + (k % 5) * 6; rect(x, y - 10, 1.5, 10, '#6f7f4a'); }
  // something moving
  const loopT = (p) => (t % p) / p;
  if (act === 'petals' || act === 'leaves' || act === 'snow' || act === 'rain' || act === 'sand') {
    const n = act === 'rain' ? 90 : 60;
    for (let i = 0; i < n; i++) {
      const sp = act === 'snow' ? 18 : act === 'rain' ? 260 : act === 'sand' ? 30 : 34, drift = act === 'sand' ? 220 : act === 'rain' ? -40 : 22;
      const x = ((ph(i, 1) * W + t * drift * (0.6 + ph(i, 2)) + Math.sin(t * 1.7 + i) * (act === 'petals' || act === 'leaves' ? 14 : 4)) % W + W) % W;
      const y = ((ph(i, 3) * H + t * sp * (0.6 + ph(i, 4)) + (act === 'petals' ? 0 : 0)) % H + H) % H;
      if (act === 'petals' && x < 300 && y < 100 && ph(i, 6) > 0.5) continue; // most come off the tree
      g.save(); g.translate(act === 'petals' ? 396 + (x - 396) * (0.5 + y / H) : x, y); g.rotate(t * 2 + i);
      if (act === 'rain') { rect(0, 0, 1, 9, 'rgba(210,225,235,0.55)'); } else if (act === 'snow') circ(0, 0, 1.6 + ph(i, 5), 'rgba(255,255,255,0.9)');
      else if (act === 'sand') rect(0, 0, 16, 1.4, 'rgba(240,210,160,0.5)');
      else { fill(act === 'petals' ? ['#f7c8d6', '#f4b6c8', '#fbd9e3'][i % 3] : ['#d9822b', '#c4562a', '#e3b23c'][i % 3]); g.beginPath(); g.ellipse(0, 0, 4, 2.2, 0, 0, TAU); g.fill(); }
      g.restore();
    }
  }
  if (act === 'jet') { const u = loopT(3.2), x = -80 + u * (W + 160), y = 70 - u * 18; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 160, y + 7); g.lineTo(x - 10, y + 2); g.stroke(); poly([[x + 24, y], [x - 12, y - 4], [x - 22, y - 16], [x - 18, y], [x - 22, y + 14], [x - 12, y + 4]], '#4a535c'); }
  if (act === 'heli') { const u = loopT(4.2), x = -100 + u * (W + 200), y = 78 + Math.sin(t * 2) * 4; rect(x - 30, y - 6, 60, 13, '#3f4a38'); poly([[x + 30, y - 6], [x + 38, y + 1], [x + 30, y + 7]], '#3f4a38'); for (const ox of [-26, 26]) { g.strokeStyle = 'rgba(30,30,30,0.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + ox, y - 10, 30, 2 + Math.abs(Math.sin(t * 40)) * 2, 0, 0, TAU); g.stroke(); } }
  if (act === 'tram') { const u = loopT(4), x = W + 40 - u * (W + 280); rect(x, 150, 200, 26, '#f2f2ee'); rect(x, 164, 200, 6, '#1f5aa6'); for (let k = 0; k < 7; k++) rect(x + 10 + k * 27, 154, 18, 8, '#2c3a44'); g.strokeStyle = '#333'; g.beginPath(); g.moveTo(x + 100, 150); g.lineTo(x + 110, 166 - 26); g.stroke(); }
  if (act === 'train') { const u = loopT(3.5), x = -260 + u * (W + 300); for (let k = 0; k < 3; k++) { rect(x + k * 86, 168, 80, 18, k ? '#8a2a24' : '#a8352c'); for (let w = 0; w < 4; w++) rect(x + k * 86 + 8 + w * 18, 172, 10, 6, '#f2e6c8'); } }
  if (act === 'flag') { const s = 9; for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) { const x = 300 + c * s, y = 60 + r * s + Math.sin(t * 6 - c * 0.7) * (c * 0.9); rect(x, y, s + 0.5, s + 0.5, (r + c) % 2 ? '#16181c' : '#f4f4f0'); } rect(296, 56, 3, 80, '#3a3836'); }
  if (act === 'jumpcar') { const u = loopT(2.6), x = 120 + u * 260, air = Math.max(0, Math.sin(clamp((u - 0.3) / 0.45, 0, 1) * Math.PI)), y = 222 - u * 50 - air * 46; g.save(); g.translate(x, y); g.rotate(-0.15 + air * 0.2 - (u > 0.7 ? 0.1 : 0)); rect(-20, -8, 40, 12, '#d8382c'); rect(-9, -15, 20, 8, '#2c3a44'); circ(-12, 5, 4, '#1a1a1a'); circ(12, 5, 4, '#1a1a1a'); g.restore(); if (air === 0 && u > 0.7) for (let k = 0; k < 6; k++) circ(x - 20 - k * 6, y + 6 - k * 2, 3 + k, 'rgba(210,190,150,0.35)'); }
  if (act === 'airboat') { const u = loopT(3), x = -60 + u * (W + 120), y = HY + 22; rect(x - 22, y - 4, 44, 8, '#e8e2d6'); circ(x - 18, y - 12, 9, 'rgba(60,60,60,0.5)'); for (let k = 0; k < 8; k++) circ(x - 30 - k * 7, y + 2, 2 + k * 0.6, 'rgba(255,255,255,0.4)'); }
  if (act === 'ships') for (let k = 0; k < 3; k++) { const x = 60 + k * 150, y = HY - 6; poly([[x - 40, y], [x + 40, y], [x + 30, y + 8], [x - 30, y + 8]], '#5a6268'); rect(x - 8, y - 14, 16, 14, '#6d767f'); if (loopT(1.7 + k * 0.4) < 0.12) circ(x + 28, y - 6, 8, '#ffd28a'); }
  if (act === 'sparks') { for (let k = 0; k < 3; k++) for (let p = 0; p < 5; p++) { const u = (t * 0.4 + p / 5) % 1; circ(67 + k * 140 + u * 30, 70 - u * 50, 6 + u * 14, `rgba(220,215,205,${0.5 * (1 - u)})`); } for (let i = 0; i < 24; i++) { const u = (t * 1.3 + ph(i, 1)) % 1; circ(240 + Math.cos(i) * u * 60, 200 - Math.sin(ph(i, 2) * 3) * u * 50 + u * u * 40, 1.6, `rgba(255,170,60,${1 - u})`); } }
  if (act === 'cracks') { const u = loopT(3), grow = Math.min(1, u * 1.6); g.strokeStyle = '#1f3642'; g.lineWidth = 1.6; for (let a = 0; a < 6; a++) { let x = 240, y = 215, d = a * 1.05 + 0.3; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 14 * grow; s++) { d += (ph(a, s) - 0.5) * 0.6; x += Math.cos(d) * 9; y += Math.sin(d) * 4; g.lineTo(x, y); } g.stroke(); } }
}

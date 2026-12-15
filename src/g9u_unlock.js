/* ============================================================
   The results screen's show (RES) and the unlocks' previews (UNL, PEEK).
   RES.play(items): the medals fall in, bronze, silver, gold, each onto its shadow (AU.medalHit: the intro's thud as it
   lands, with a chime for one you have; a ring bursts off one just won), then the total, then each line rises in; then, if the
   run unlocked anything, the unlock panel slides up with a fanfare and shows each unlock in turn: a car spinning once on
   the turntable (a new car in its own colours, a new paint on the car you drive), or a stage's sneak peek, a little
   animated scene of its signature moment (petals off a cherry tree, a jet's fly-by, a helicopter, a tram...). A click on
   the card shows the rest at once. items: CAMP.record's [{ kind: stage | random | car | paint, key, text }]
   ============================================================ */
// FALL: a medal's drop (s, the CSS animation's length); LAND: when it touches its shadow; GAP: from one medal to the next; FINE: when the speeding picture's drop (CSS camdrop) touches down; WAIT: how long its outline waits for it
const RES = { timers: [], on: false, FALL: 0.95, LAND: 0.66, GAP: 0.75, FINE: 0.17, WAIT: 1 };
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
  const fine = $('resCam'); // a speeding fine (speedCamCard, c4_alpine)
  const all = [...medals, total, ...lines.flat(), fine, panel].filter(Boolean);
  all.forEach(e => { e.classList.remove('hit', 'rise', 'drop'); e.classList.add('pre'); });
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
  // after the times, the speeding picture's place shows as an outline (RES.WAIT s), then it slaps down into it
  const frame = $('resCamFrame'); if (frame) frame.classList.remove('show');
  if (fine) { t += 200; RES.at(t, () => { if (frame) { frame.style.height = fine.offsetHeight + 'px'; frame.classList.add('show'); } }); t += RES.WAIT * 1000; RES.at(t, () => { land(fine, 'drop'); if (fine.classList.contains('in')) fine.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); RES.at(t + RES.FINE * 1000, () => { if (!$('results').hidden) { AU.photoDrop(); jolt(); } }); t += 550; }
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
    const key = u.kind === 'car' ? u.key : G.carKey; UNL.cm = ttCar(key, u.kind === 'paint' ? CAMP.colorsOf(key, u.key) : {}, T.r); T.scene.add(UNL.cm.root);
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

/* ---------- a stage's sneak peek (peekDraw, PEEK[id]) ----------
   A little painted diorama of what the stage is about, in layers from the sky to the foreground: Hairpin Ladder's hillside of
   stacked hairpins, the floodlit sprint's crowds, Sakura Pass's torii in the lake under cherry trees... No car: the stage is
   the star. Drawn on a 480 x 218 canvas (the panel's 2.2:1, at 2x for sharp edges); what never moves is painted once into
   an offscreen layer (pk.layer) and the rest each frame. PEEK[id](t) draws a stage; unknown ids fall back on their region's.
   peekDraw(ctx, id, t, { top, s }): top adds that much more sky above the frame (the stage cards are taller than 2.2:1: the
   drawing keeps its 0..218 coordinates and the sky, stars, snow and vignette reach up into the band), s the resolution. */
const PEEK = {};
const peekDraw = (() => {
  const W = 480, H = 218;
  let g = null, T = 0, HZ = '#ffffff', cache = null, S = 2, TOP = 0; const caches = new Map(); // a stage's layers, per stage and size: the last few kept
  // ---- colour ----
  const hexes = new Map();
  const rgbOf = (c) => { let v = hexes.get(c); if (!v) { if (hexes.size > 6000) hexes.clear(); const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; hexes.set(c, v); } return v; };
  const ci = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const hex = (r, gg, b) => '#' + ((1 << 24) | (ci(r) << 16) | (ci(gg) << 8) | ci(b)).toString(16).slice(1);
  const mix = (a, b, k) => { const A = rgbOf(a), B = rgbOf(b); return hex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k); };
  const sh = (c, k) => { const A = rgbOf(c); return hex(A[0] * k, A[1] * k, A[2] * k); };
  const hz = (c, k) => mix(c, HZ, k); // far things fade into the haze
  const rgba = (c, a) => { const A = rgbOf(c); return `rgba(${A[0]},${A[1]},${A[2]},${a < 0 ? 0 : a > 1 ? 1 : a})`; };
  const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; // a steady random number
  const wrap = (v, m) => ((v % m) + m) % m;
  // ---- shapes ----
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const path = (pts) => { g.beginPath(); for (let k = 0; k < pts.length; k++) k ? g.lineTo(pts[k][0], pts[k][1]) : g.moveTo(pts[k][0], pts[k][1]); g.closePath(); };
  const P = (pts, c) => { g.fillStyle = c; path(pts); g.fill(); };
  const C = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); g.fill(); };
  const E = (x, y, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a, 0, TAU); g.fill(); };
  const L = (pts, c, w = 1, dash) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; if (dash) g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); if (dash) g.setLineDash([]); };
  const alpha = (a, fn) => { const o = g.globalAlpha; g.globalAlpha = o * a; fn(); g.globalAlpha = o; };
  const add = (fn) => { const o = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; fn(); g.globalCompositeOperation = o; };
  const clip = (pts, fn) => { g.save(); path(pts); g.clip(); fn(); g.restore(); };
  const vg = (y0, y1, cs) => { const q = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, k) => q.addColorStop(k / (cs.length - 1), c)); return q; };
  const glow = (x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(c, a)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  // a cone of light from (x, y) towards angle a, spread s, length l
  const beam = (x, y, a, s, l, c, k) => { const q = g.createRadialGradient(x, y, 0, x, y, l); q.addColorStop(0, rgba(c, k)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.beginPath(); g.moveTo(x, y); g.arc(x, y, l, a - s, a + s); g.closePath(); g.fill(); };
  // ---- landscape ----
  const sky = (cs, y1 = H) => { g.fillStyle = vg(0, y1, cs); g.fillRect(0, -TOP, W, y1 + TOP); }; // above 0 (top), the gradient's first colour
  const sun = (x, y, r, c, k = 0.55) => { glow(x, y, r * 6, c, k * 0.6); glow(x, y, r * 2.2, c, k); C(x, y, r, c); };
  const stars = (n, y1, seed = 1) => { for (let i = 0; i < n; i++) { const a = 0.35 + 0.65 * Math.abs(Math.sin(T * (0.6 + rnd(i, seed + 3)) + i)); C(rnd(i, seed) * W, rnd(i, seed + 1) * (y1 + TOP) - TOP, 0.35 + rnd(i, seed + 2) * 0.6, rgba('#eef2ff', a)); } };
  const cloud = (x, y, s, c, sc = sh(c, 0.9)) => { E(x, y + s * 0.15, s * 1.5, s * 0.35, sc); E(x - s * 0.6, y, s * 0.55, s * 0.4, c); E(x + s * 0.1, y - s * 0.2, s * 0.7, s * 0.55, c); E(x + s * 0.8, y + s * 0.02, s * 0.5, s * 0.36, c); };
  const clouds = (n, y0, y1, s, c, v, seed = 1) => { for (let i = 0; i < n; i++) cloud(wrap(rnd(i, seed) * (W + 160) + T * v * (0.6 + rnd(i, seed + 1) * 0.6), W + 160) - 80, y0 + rnd(i, seed + 2) * (y1 - y0), s * (0.6 + rnd(i, seed + 3) * 0.7), c); };
  // a ridge line: soft noise, cut into facets (lit where it faces the light, from the left)
  const ridgePts = (y, amp, seed, f = 1, step = 14) => { const p = []; for (let x = -step; x <= W + step; x += step) { const n = 0.5 + 0.28 * Math.sin(x * 0.009 * f + seed) + 0.14 * Math.sin(x * 0.023 * f + seed * 2.3) + 0.08 * Math.sin(x * 0.051 * f + seed * 4.1) + (rnd(x, seed) - 0.5) * 0.12; p.push([x, y - amp * n]); } return p; };
  const ridge = (y, amp, seed, c, f = 1, step = 14, facet = 0.09) => {
    const p = ridgePts(y, amp, seed, f, step); P([[-20, H + 2], ...p, [W + 20, H + 2]], c);
    if (facet) for (let k = 0; k < p.length - 1; k++) { const [x0, y0] = p[k], [x1, y1] = p[k + 1], s = (y1 - y0) / (x1 - x0); P([[x0, y0], [x1, y1], [(x0 + x1) / 2 + (rnd(k, seed) - 0.5) * step, Math.max(y0, y1) + step * (0.6 + rnd(k, seed + 1))]], sh(c, 1 + clamp(-s * 0.35, -facet, facet))); }
    return p;
  };
  const ridgeY = (p, x) => { for (let k = 0; k < p.length - 1; k++) if (x <= p[k + 1][0]) { const u = (x - p[k][0]) / (p[k + 1][0] - p[k][0]); return p[k][1] + (p[k + 1][1] - p[k][1]) * u; } return p[p.length - 1][1]; };
  // mountains: [x, height, half-width] each, the lit face left of the summit, snow on top
  const peaks = (base, list, c, snow, lit = 1.08, cap = 0.34) => list.forEach(([x, h, w], i) => {
    const sx = x + (rnd(i, 7) - 0.5) * w * 0.3, top = base - h;
    P([[x - w, base], [sx, top], [x + w, base]], sh(c, 0.84)); P([[x - w, base], [sx, top], [sx + w * 0.12, base]], sh(c, lit));
    if (snow) { const d = h * cap, l = (sx - (x - w)) * cap, r = (x + w - sx) * cap;
      P([[sx, top], [sx - l, top + d], [sx - l * 0.55, top + d * 0.75], [sx - l * 0.2, top + d * 1.05], [sx + r * 0.25, top + d * 0.8], [sx + r * 0.6, top + d * 1.0], [sx + r, top + d]], snow);
      P([[sx, top], [sx + r * 0.25, top + d * 0.8], [sx + r * 0.6, top + d * 1.0], [sx + r, top + d]], sh(snow, 0.88)); }
  });
  // a triangle mesh over a band, each facet shaded a little differently: the low-poly ground
  const facets = (y0, y1, c, seed, cell = 30, amp = 0.05) => {
    const rows = Math.max(1, Math.round((y1 - y0) / (cell * 0.6))), cols = Math.ceil(W / cell) + 2, V = [];
    for (let r = 0; r <= rows; r++) { V.push([]); for (let k = 0; k <= cols; k++) V[r].push([(k - 1) * cell + (rnd(r * 31 + k, seed) - 0.5) * cell * 0.7, y0 + (y1 - y0) * r / rows + (r && r < rows ? (rnd(r * 17 + k, seed + 1) - 0.5) * cell * 0.3 : 0)]); }
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const a = V[r][k], b = V[r][k + 1], d = V[r + 1][k], e = V[r + 1][k + 1];
      P([a, b, e], sh(c, 1 + (rnd(r * 53 + k, seed + 2) - 0.5) * amp * 2)); P([a, e, d], sh(c, 1 + (rnd(r * 59 + k, seed + 3) - 0.5) * amp * 2)); }
  };
  const water = (y0, y1, top, bot) => { g.fillStyle = vg(y0, y1, [top, bot]); g.fillRect(0, y0, W, y1 - y0); };
  // sun on the water: dashes that come and go, drifting slowly
  const glints = (n, y0, y1, seed = 1, c = '#ffffff', x0 = 0, x1 = W) => { for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * Math.pow(rnd(i, seed), 1.4), s = 0.4 + (y - y0) / Math.max(1, y1 - y0), a = Math.max(0, Math.sin(T * (1 + rnd(i, seed + 1)) * 1.6 + i));
    R(x0 + wrap(rnd(i, seed + 2) * (x1 - x0) + T * 4 * s, x1 - x0), y, 3 + 8 * s * rnd(i, 4), 0.6 + s * 0.5, rgba(c, a * 0.6)); } };
  const fog = (y, h, c, a) => { g.fillStyle = vg(y - h, y + h, [rgba(c, 0), rgba(c, a), rgba(c, 0)]); g.fillRect(0, y - h, W, 2 * h); };
  // ---- the road: a centre line [x, y, half-width] through a Catmull-Rom spline, drawn as a ribbon (ky: how flat the ground lies) ----
  const spline = (cp, n = 8) => { const out = []; for (let i = 0; i < cp.length - 1; i++) { const p0 = cp[Math.max(0, i - 1)], p1 = cp[i], p2 = cp[i + 1], p3 = cp[Math.min(cp.length - 1, i + 2)];
    for (let s = 0; s < n; s++) { const u = s / n, u2 = u * u, u3 = u2 * u; out.push(p1.map((_, j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u3))); } }
    out.push(cp[cp.length - 1].slice()); return out; };
  const sides = (pts, k = 1, ky = 0.45) => { const a = [], b = []; pts.forEach((p, i) => { const q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(pts.length - 1, i + 1)], dx = q1[0] - q0[0], dy = q1[1] - q0[1], l = Math.hypot(dx, dy) || 1, w = p[2] * k;
    a.push([p[0] - (dy / l) * w, p[1] + (dx / l) * w * ky]); b.push([p[0] + (dy / l) * w, p[1] - (dx / l) * w * ky]); }); return [a, b]; };
  const ribbon = (pts, c, k = 1, ky = 0.45) => { const [a, b] = sides(pts, k, ky); P(a.concat(b.reverse()), c); };
  const road = (pts, c, edge, o = {}) => { if (edge) ribbon(pts, edge, o.ek || 1.22, o.ky); ribbon(pts, c, 1, o.ky);
    if (o.ruts) { const [a, b] = sides(pts, 0.45, o.ky); L(a, o.ruts, 1); L(b, o.ruts, 1); }
    if (o.dash) L(pts.map((p) => [p[0], p[1]]), o.dash, 1, [6, 7]); };
  const along = (pts, u) => { const f = clamp(u, 0, 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), v = f - i, a = pts[i], b = pts[i + 1]; return a.map((x, j) => x + (b[j] - x) * v); };
  // ---- things ----
  const gem = (x, y, r, c, ry = r) => { const p = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.2; p.push([x + Math.cos(a) * r, y + Math.sin(a) * ry]); }
    P(p, c); P([p[7], p[0], p[1], p[2], p[3]], sh(c, 0.82)); P([p[4], p[5], p[6], [x - r * 0.1, y - ry * 0.1]], mix(c, '#ffffff', 0.12)); };
  const pine = (x, y, h, c, snow) => { R(x - h * 0.035, y - h * 0.14, h * 0.07, h * 0.15, '#4e3e31');
    for (let k = 2; k >= 0; k--) { const yt = y - h + k * h * 0.25, yb = yt + h * 0.42, w = h * (0.16 + 0.085 * k);
      P([[x, yt], [x - w, yb], [x, yb + h * 0.02]], c); P([[x, yt], [x, yb + h * 0.02], [x + w, yb]], sh(c, 0.76));
      if (snow) P([[x, yt], [x - w * 0.62, yt + h * 0.26], [x - w * 0.25, yt + h * 0.2], [x + w * 0.1, yt + h * 0.27], [x + w * 0.55, yt + h * 0.24]], snow); } };
  const tree = (x, y, h, c, trunk = '#5e4c3e') => { P([[x - h * 0.05, y], [x - h * 0.025, y - h * 0.55], [x + h * 0.025, y - h * 0.55], [x + h * 0.05, y]], trunk);
    gem(x - h * 0.17, y - h * 0.6, h * 0.22, sh(c, 0.94)); gem(x + h * 0.17, y - h * 0.58, h * 0.2, sh(c, 0.9)); gem(x, y - h * 0.78, h * 0.26, c); };
  const birch = (x, y, h, c) => { const w = Math.max(1, h * 0.05); R(x - w / 2, y - h * 0.8, w, h * 0.8, '#efece4'); R(x, y - h * 0.8, w / 2, h * 0.8, '#cfcabf');
    for (let k = 0; k < 5; k++) R(x - w / 2, y - h * (0.12 + 0.13 * k + rnd(k, x) * 0.05), w * (0.5 + rnd(k, y) * 0.5), Math.max(0.6, h * 0.018), '#2f2c29');
    gem(x - h * 0.09, y - h * 0.68, h * 0.12, sh(c, 0.92), h * 0.2); gem(x + h * 0.08, y - h * 0.74, h * 0.11, c, h * 0.2); gem(x, y - h * 0.88, h * 0.1, mix(c, '#ffffff', 0.08), h * 0.16); };
  const cypress = (x, y, h, c) => { const w = h * 0.12; P([[x, y - h], [x - w, y - h * 0.5], [x - w * 0.7, y - h * 0.05], [x, y]], c); P([[x, y - h], [x + w, y - h * 0.5], [x + w * 0.7, y - h * 0.05], [x, y]], sh(c, 0.75)); };
  const olive = (x, y, h, c) => { P([[x - h * 0.08, y], [x - h * 0.02, y - h * 0.35], [x - h * 0.1, y - h * 0.5], [x + h * 0.02, y - h * 0.42], [x + h * 0.07, y]], '#6e5a48');
    gem(x - h * 0.2, y - h * 0.55, h * 0.24, sh(c, 0.92), h * 0.16); gem(x + h * 0.2, y - h * 0.56, h * 0.22, sh(c, 0.88), h * 0.15); gem(x, y - h * 0.72, h * 0.28, c, h * 0.2); };
  const palm = (x, y, h, c, trunk = '#9a8466') => { const sw = Math.sin(T * 1.3 + x) * h * 0.03, tx = x + h * 0.18 + sw, ty = y - h;
    L([[x, y], [x + h * 0.04, y - h * 0.5], [tx, ty]], trunk, Math.max(1, h * 0.06));
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.55 + Math.sin(T * 1.7 + k + x) * 0.05, l = h * (0.42 + rnd(k, x) * 0.1), ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l * 0.55 + l * 0.35 * Math.abs(Math.cos(a));
      const mx = tx + Math.cos(a) * l * 0.5, my = ty + Math.sin(a) * l * 0.5 - l * 0.08, nx = -Math.sin(a) * h * 0.05, ny = Math.cos(a) * h * 0.05;
      P([[tx, ty], [mx + nx, my + ny], [ex, ey], [mx - nx, my - ny]], k % 2 ? c : sh(c, 0.82)); }
    C(tx, ty + h * 0.03, h * 0.035, '#6a5a40'); };
  const sakura = (x, y, h, cs = ['#f4b6c8', '#f7c8d6', '#efa9bf', '#fbd9e3']) => { L([[x, y], [x - h * 0.02, y - h * 0.45], [x - h * 0.22, y - h * 0.7]], '#5a4438', Math.max(1, h * 0.06)); L([[x - h * 0.02, y - h * 0.45], [x + h * 0.2, y - h * 0.68]], '#5a4438', Math.max(1, h * 0.045));
    for (let k = 0; k < 11; k++) { const a = rnd(k, x + 3) * TAU, d = rnd(k, x + 4); gem(x + Math.cos(a) * h * 0.32 * d, y - h * 0.72 + Math.sin(a) * h * 0.18 * d, h * (0.13 + rnd(k, x + 5) * 0.08), cs[k % cs.length]); } };
  const bush = (x, y, r, c) => { gem(x - r * 0.5, y - r * 0.5, r * 0.6, sh(c, 0.92)); gem(x + r * 0.4, y - r * 0.5, r * 0.55, sh(c, 0.88)); gem(x, y - r * 0.8, r * 0.7, c); };
  const rock = (x, y, r, c) => { P([[x - r, y], [x - r * 0.7, y - r * 0.6], [x - r * 0.1, y - r * 0.85], [x + r * 0.6, y - r * 0.5], [x + r, y]], c); P([[x - r * 0.1, y - r * 0.85], [x + r * 0.6, y - r * 0.5], [x + r, y], [x + r * 0.1, y]], sh(c, 0.78)); };
  const grass = (x0, x1, y, n, c, h = 6, seed = 1) => { for (let i = 0; i < n; i++) { const x = x0 + rnd(i, seed) * (x1 - x0), hh = h * (0.5 + rnd(i, seed + 1)), s = Math.sin(T * 1.6 + x * 0.05) * hh * 0.15; L([[x, y + rnd(i, seed + 2) * 6], [x + s + (rnd(i, seed + 3) - 0.5) * hh * 0.5, y - hh + rnd(i, seed + 2) * 6]], c, 1); } };
  // a person, feet at (x, y), h tall; wave: how much they jump and wave
  const SKIN = ['#e8c4a4', '#d6a882', '#b9825c', '#f0d2b8'];
  const PAL = ['#c8382c', '#2f6fb0', '#e3b23c', '#3d6b52', '#e8e2d6', '#7a4a8c', '#d9822b', '#2c3a44', '#d95f7a', '#4aa0a8'];
  const person = (x, y, h, c, wave = 0, i = 0, dim = 1) => {
    const b = wave ? Math.max(0, Math.sin(T * (5 + rnd(i, 4) * 3) + i * 1.7)) * wave * h * 0.12 : 0, yy = y - b, sk = sh(SKIN[i % 4], dim);
    R(x - h * 0.11, yy - h * 0.4, h * 0.22, h * 0.4 + b, sh('#3a3a44', dim)); P([[x - h * 0.17, yy - h * 0.38], [x + h * 0.17, yy - h * 0.38], [x + h * 0.14, yy - h * 0.76], [x - h * 0.14, yy - h * 0.76]], sh(c, dim));
    C(x, yy - h * 0.87, h * 0.13, sk);
    if (wave && rnd(i, 9) < 0.55) { const s = rnd(i, 8) < 0.5 ? -1 : 1, sw = Math.sin(T * 9 + i) * h * 0.12; L([[x + s * h * 0.12, yy - h * 0.72], [x + s * h * 0.26 + sw, yy - h * 1.08]], sh(c, dim), Math.max(0.8, h * 0.08)); }
  };
  // a packed row of people from x0 to x1, feet on y
  const crowd = (x0, x1, y, h, seed, o = {}) => { const pal = o.pal || PAL, gap = h * (o.gap || 0.42); let i = 0;
    for (let x = x0 + rnd(seed, 1) * gap; x < x1; x += gap * (0.8 + rnd(i, seed) * 0.5), i++) {
      person(x, y + (rnd(i, seed + 2) - 0.5) * h * 0.1, h * (0.9 + rnd(i, seed + 3) * 0.2), pal[Math.floor(rnd(i, seed + 4) * pal.length)], o.wave || 0, i + seed * 13, o.dim || 1);
      if (o.flags && rnd(i, seed + 5) < o.flags) flag(x + h * 0.15, y - h * 0.9, h * 0.5, o.flagC || pal[i % pal.length], i, o.flagFn); } };
  const flag = (x, y, s, c, i = 0, fn) => { L([[x, y], [x, y - s * 1.6]], '#3a3632', Math.max(0.6, s * 0.08)); const f = (k) => Math.sin(T * 6 + i + k * 2) * s * 0.12;
    const pts = [[x, y - s * 1.6], [x + s * 0.5, y - s * 1.6 + f(0.5)], [x + s, y - s * 1.6 + f(1)], [x + s, y - s * 0.95 + f(1)], [x + s * 0.5, y - s * 0.95 + f(0.5)], [x, y - s * 0.95]];
    P(pts, c); if (fn) fn(x, y - s * 1.6, s, f); };
  // a house, gable end towards us: front w x h, the side going back d
  const house = (x, y, w, h, wall, roof, o = {}) => { const d = o.d ?? w * 0.6, r = o.r ?? w * 0.42, dy = d * 0.42;
    P([[x + w, y], [x + w + d, y - dy], [x + w + d, y - h - dy], [x + w, y - h]], sh(wall, 0.74));
    P([[x, y], [x + w, y], [x + w, y - h], [x + w / 2, y - h - r], [x, y - h]], wall);
    P([[x + w / 2, y - h - r], [x + w / 2 + d, y - h - r - dy], [x + w + d + w * 0.06, y - h - dy + 1], [x + w + w * 0.06, y - h + 1]], roof);
    L([[x - w * 0.06, y - h + 1], [x + w / 2, y - h - r], [x + w + w * 0.06, y - h + 1]], sh(roof, 0.8), Math.max(1, w * 0.06));
    const win = o.win || sh(wall, 0.45), n = Math.max(1, Math.round(w / 11)), fl = Math.max(1, Math.round(h / 11)), cw = w / n, ch = h / fl;
    if (w > 6) for (let k = 0; k < n; k++) for (let f = 0; f < fl; f++) { R(x + k * cw + cw * 0.32, y - h + f * ch + ch * 0.25, cw * 0.36, ch * 0.42, win); if (o.shutters && w > 20) { R(x + k * cw + cw * 0.18, y - h + f * ch + ch * 0.25, cw * 0.12, ch * 0.42, o.shutters); R(x + k * cw + cw * 0.7, y - h + f * ch + ch * 0.25, cw * 0.12, ch * 0.42, o.shutters); } }
    if (o.chimney) R(x + w + d * 0.5, y - h - r - dy * 0.9 - 4, 3, 7, sh(wall, 0.6)); };
  // a box seen from the front-right: front w x h, side d (going up-right), top lit
  const box = (x, y, w, h, d, c, o = {}) => { const dy = d * 0.45;
    P([[x, y - h], [x + d, y - h - dy], [x + w + d, y - h - dy], [x + w, y - h]], o.top || mix(c, '#ffffff', 0.14)); P([[x + w, y], [x + w + d, y - dy], [x + w + d, y - h - dy], [x + w, y - h]], o.side || sh(c, 0.72)); R(x, y - h, w, h, c);
    if (o.ribs) for (let k = 1; k < o.ribs; k++) R(x + (k * w) / o.ribs, y - h, 0.6, h, sh(c, 0.82)); };
  const cyl = (x, y, r, h, c) => { R(x - r, y - h, 2 * r, h, c); R(x, y - h, r, h, sh(c, 0.8)); E(x, y, r, r * 0.3, sh(c, 0.8)); E(x, y - h, r, r * 0.3, mix(c, '#ffffff', 0.18)); };
  const bird = (x, y, s, c = '#2a2824', k = 0) => { const f = Math.sin(T * 8 + k) * s * 0.5; L([[x - s, y - f], [x, y], [x + s, y - f]], c, Math.max(0.7, s * 0.25)); };
  // particles: falling, blowing or drifting over the whole frame
  const fall = (n, o) => { const seed = o.seed || 1;
    for (let i = 0; i < n; i++) { const d = 0.5 + rnd(i, seed + 5) * (o.depth ?? 1), y0 = o.y0 ?? -10 - TOP, span = (o.y1 ?? H + 10) - y0;
      const x = wrap(rnd(i, seed) * (W + 40) + T * (o.vx || 0) * d + (o.sway || 0) * Math.sin(T * 1.3 + i), W + 40) - 20, y = y0 + wrap(rnd(i, seed + 1) * span + T * (o.vy || 0) * d, span);
      o.draw(x, y, d, i); } };
  // light and air over everything: a warm or cold wash, and the vignette
  const finish = (wash, k = 0.12) => { const Hf = H + TOP, cy = Hf * 0.55 - TOP;
    if (wash) { g.fillStyle = vg(-TOP, H, [rgba(wash, k), rgba(wash, 0)]); g.fillRect(0, -TOP, W, Hf); }
    const q = g.createRadialGradient(W / 2, cy, Hf * 0.45, W / 2, cy, W * 0.62); q.addColorStop(0, 'rgba(20,16,12,0)'); q.addColorStop(1, 'rgba(20,16,12,0.32)'); g.fillStyle = q; g.fillRect(0, -TOP, W, Hf); };
  // what never moves, painted once per stage
  const layer = (name, fn) => { let c = cache.get(name);
    if (!c) { c = document.createElement('canvas'); c.width = W * S; c.height = (H + TOP) * S; const keep = g; g = c.getContext('2d'); g.setTransform(S, 0, 0, S, 0, TOP * S); fn(); g = keep; cache.set(name, c); }
    g.drawImage(c, 0, -TOP, W, H + TOP); };
  // where a road running up the frame is at height y: [x, half-width]
  const roadAt = (pts, y) => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if ((y <= a[1] && y >= b[1]) || (y >= a[1] && y <= b[1])) { const u = (y - a[1]) / (b[1] - a[1] || 1); return [a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]; } } return [pts[pts.length - 1][0], pts[pts.length - 1][2]]; };
  // is (x, y) at least d from the road (ground distance: y counts double)?
  const clearOf = (pts, x, y, d) => pts.every((p) => Math.hypot(p[0] - x, (p[1] - y) * 2.1) > p[2] + d);
  const scale = (y, y0 = 90) => clamp(0.25 + ((y - y0) / (H - y0)) * 0.95, 0.15, 1.3); // nearer the bottom, bigger
  const dust = (x, y, r, c, a) => { for (let k = 0; k < 5; k++) C(x + (rnd(k, 1) - 0.5) * r * 1.4, y - rnd(k, 2) * r * 0.6, r * (0.5 + rnd(k, 3) * 0.6), rgba(c, a)); };
  const lamps = (x, y, on, c = '#ff3b2a') => { C(x, y, 1.6, on ? c : '#3a2a28'); if (on) add(() => glow(x, y, 10, c, 0.55)); };

  /* ---- Hairpin Ladder: a dry hillside with the road stacked up it in hairpins, stone walls, olives and cypresses, golden hour ---- */
  const ladder = () => { const cp = [[262, 240, 11]]; let y = 205; const apex = [];
    for (let k = 0; k < 7; k++) { const left = k % 2 === 0, xb = left ? 66 + k * 19 : 414 - k * 19, s = left ? -1 : 1, w = 9.5 - k * 1.05;
      cp.push([xb - s * 12, y + 1, w], [xb + s * 2, y - 1, w], [xb + s * (7 + w * 0.6), y - 5, w], [xb + s * 2, y - 9.5, w], [xb - s * 12, y - 10.5, w]); apex.push([xb + s * (7 + w * 1.5), y - 5, w, s]); y -= 23; }
    cp.push([cp[cp.length - 1][0] + 30, y + 8, 2.5]); return { pts: spline(cp, 5), apex }; };
  PEEK['hairpin-ladder'] = () => { HZ = '#f3cfa6'; const { pts, apex } = ladder();
    const hill = [[-20, H + 2], [-20, 136], [40, 108], [120, 70], [196, 40], [250, 28], [306, 34], [372, 62], [440, 98], [500, 122], [500, H + 2]];
    layer('bg', () => {
      sky(['#e3966c', '#f0c093', '#f8dcb4'], 130); sun(412, 70, 13, '#fff1cf', 0.6); clouds(5, 18, 58, 13, '#f9dcc0', 0, 3);
      ridge(108, 38, 1.3, hz('#9a7a6a', 0.55), 0.8, 18); ridge(122, 30, 4.2, hz('#a98760', 0.35), 1.1, 16);
      clip(hill, () => { R(0, 0, W, H, '#c99a64'); facets(20, H, '#c99a64', 5, 30, 0.08); g.fillStyle = vg(20, H, [rgba('#ffe2b4', 0.28), rgba('#5a3a20', 0.18)]); g.fillRect(0, 0, W, H); });
      L(hill.slice(1, -1), rgba('#fff0d0', 0.5), 1.2);
      // the road and its stone walls
      road(pts, '#e6cba0', '#b98d5e'); const [a, b] = sides(pts, 1.35); L(a, '#9b8c78', 1.4, [2.2, 1]); L(b, '#a89a86', 1.4, [2.2, 1]);
      // olives, cypresses and rocks between the bends, nearer ones bigger
      const items = []; for (let i = 0; i < 260; i++) { const x = rnd(i, 11) * W, y = 34 + rnd(i, 12) * 184, sc = scale(y, 20);
        if (y < ridgeY(hill, x) + 4 || !clearOf(pts, x, y, 7 * sc + 3)) continue; items.push([y, x, sc, i]); }
      items.sort((p, q) => p[0] - q[0]).forEach(([y, x, sc, i]) => { const r = rnd(i, 13);
        if (r < 0.45) olive(x, y, 22 * sc, ['#8a956a', '#7c885e', '#97a07a'][i % 3]); else if (r < 0.62) cypress(x, y, 30 * sc, '#5f6c4e');
        else if (r < 0.82) rock(x, y, 5 * sc, '#a89880'); else bush(x, y, 5 * sc, '#8f8a5c'); });
      // a chevron board on the nearest bend
      R(28, 186, 2, 22, '#5a4a3a'); R(14, 176, 32, 12, '#f2eee4'); for (let k = 0; k < 3; k++) P([[18 + k * 9, 178], [24 + k * 9, 182], [18 + k * 9, 186], [21 + k * 9, 186], [27 + k * 9, 182], [21 + k * 9, 178]], '#c8382c');
      grass(0, W, 212, 90, '#a68a52', 9, 4);
    });
    // spectators on the outside of a few bends
    [1, 2, 4].forEach((k) => { const [x, y, w, s] = apex[k], sc = scale(y, 20); crowd(x + s * 2 - 9 * sc, x + s * 2 + 9 * sc, y + 2, 9 * sc, k + 3, { wave: 0.6 }); });
    // dust climbing the ladder: somebody is on a run
    const u = (T * 0.07) % 1; for (let j = 12; j >= 0; j--) { const p = along(pts, u - j * 0.006); if (u - j * 0.006 < 0) continue; const sc = scale(p[1], 20); dust(p[0], p[1] - 2 * sc, (3 + j * 0.7) * sc, '#f0dcb8', 0.4 * (1 - j / 13)); }
    for (let k = 0; k < 2; k++) bird(300 + Math.cos(T * 0.5 + k * 3) * 50, 44 + Math.sin(T * 0.5 + k * 3) * 10, 3, '#4a3a30', k);
    finish('#ff9a50', 0.12);
  };

  /* ---- Super Special (the floodlit sprint): a short night stage under floodlights, packed with spectators the whole way ---- */
  PEEK['super-special'] = () => { HZ = '#1c2133';
    const pts = spline([[236, 236, 30], [300, 190, 22], [268, 156, 15], [214, 128, 9], [236, 108, 5], [270, 99, 3]], 6);
    const masts = [[52, 98, 20], [428, 100, 26], [330, 96, 40], [150, 97, 44]];
    const rows = []; for (let y = 104; y < 222; y += 3 + (y - 100) * 0.075) rows.push(y);
    const side = (y, h, sd, seed, dim, wave) => { const [cx, hw] = roadAt(pts, y), e = hw * 1.3 + 2, d = h * 7 + 6; if (sd < 0) crowd(cx - e - d, cx - e - h * 0.2, y, h, seed, { dim, wave }); else crowd(cx + e + h * 0.2, cx + e + d, y, h, seed + 50, { dim, wave });
      const bx = cx + sd * e, bc = ['#e8742c', '#f2eee4', '#2f6fb0', '#e3b23c'][(seed >> 1) % 4]; R(sd < 0 ? bx - h * 0.9 : bx, y - h * 0.45, h * 0.9, h * 0.4, sh(bc, dim)); };
    layer('bg', () => {
      sky(['#05070f', '#0d1426', '#1d2438'], 104); ridge(100, 14, 2, '#121722', 1, 20, 0.05);
      R(0, 96, W, H, '#1c2022'); facets(97, H, '#202628', 4, 36, 0.06);
      add(() => { masts.forEach(([x, b]) => glow(x, b + 30, 120, '#ffe8b0', 0.22)); });
      road(pts, '#8a826e', '#4a4438');
      for (let i = 0; i < 70; i++) { const x = rnd(i, 61) * W, y = 100 + rnd(i, 62) * 110, [cx, hw] = roadAt(pts, y), h = 2.5 + (y - 100) * 0.11; if (Math.abs(x - cx) < hw * 1.3 + h * 7 + 14) continue; pine(x, y, h * 4, '#141a1c'); }
      R(0, 96, W, 6, rgba('#1c2022', 0.6));
      rows.forEach((y, r) => { const h = 2.5 + (y - 100) * 0.11; if (h < 7.5) { side(y, h, -1, r * 3 + 1, 0.55, 0); side(y, h, 1, r * 3 + 2, 0.55, 0); } });
      masts.forEach(([x, b, h]) => { const top = b - 74 + h * 0.2; L([[x - 2, b], [x - 0.6, top]], '#3a3e44', 1.2); L([[x + 2, b], [x + 0.6, top]], '#3a3e44', 1.2); for (let y = top + 6; y < b; y += 7) L([[x - 1.6, y], [x + 1.6, y + 5]], '#2e3238', 0.6); });
    });
    stars(40, 70, 2);
    rows.forEach((y, r) => { const h = 2.5 + (y - 100) * 0.11; if (h >= 7.5) { side(y, h, -1, r * 3 + 1, 0.72, 0.9); side(y, h, 1, r * 3 + 2, 0.72, 0.9); } });
    // red flares in the crowd, their smoke drifting up
    [[70, 168], [410, 150], [150, 124]].forEach(([x, y], k) => { const fl = 0.7 + 0.3 * Math.sin(T * 23 + k * 5);
      for (let j = 0; j < 7; j++) { const u = (T * 0.25 + j / 7 + k * 0.3) % 1; C(x + u * 26 + Math.sin(u * 6 + k) * 4, y - 6 - u * 60, 3 + u * 12, rgba('#d08a90', 0.22 * (1 - u))); }
      add(() => { glow(x, y - 4, 34 * fl, '#ff4a2a', 0.5); C(x, y - 5, 1.6, '#fff2e0'); }); });
    // the floodlights: banks of lamps, their beams in the haze
    add(() => masts.forEach(([x, b, h], k) => { const top = b - 74 + h * 0.2, a = Math.atan2(170 - top, 240 - x);
      beam(x, top, a, 0.3, 230, '#fff0c8', 0.13); for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) R(x - 6 + c * 3.2, top - 4 + r * 3, 2.4, 2.2, '#fffbe8'); glow(x, top - 2, 26, '#fff4d0', 0.6); }));
    // camera flashes
    for (let i = 0; i < 26; i++) { const p = wrap(T * 1.4 + rnd(i, 1) * 9, 9); if (p > 0.09) continue; const y = 110 + rnd(i, 2) * 100, [cx, hw] = roadAt(pts, y), x = rnd(i, 3) < 0.5 ? (cx - hw * 1.4) * rnd(i, 4) : cx + hw * 1.4 + (W - cx - hw * 1.4) * rnd(i, 4);
      add(() => { glow(x, y - 8, 14, '#ffffff', 0.9 * (1 - p / 0.09)); }); }
    fall(40, { vx: 6, vy: -3, seed: 9, draw: (x, y, d) => { if (Math.abs(x - 240) < 200) C(x, y, 0.5 * d, rgba('#fff0c8', 0.35)); } });
    finish(null);
  };

  /* ---- Sakura Pass: a torii in the mountain lake, cherry trees in bloom, the pagoda over the water, petals on the wind ---- */
  const torii = (x, base, h, red = '#d24a2e', blk = '#2a2422') => { const w = h * 0.62, p = h * 0.07;
    R(x - w * 0.42 - p / 2, base - h * 0.86, p, h * 0.86, red); R(x + w * 0.42 - p / 2, base - h * 0.86, p, h * 0.86, red); R(x + w * 0.42 - p / 2, base - h * 0.86, p / 2, h * 0.86, sh(red, 0.8));
    R(x - w * 0.55, base - h * 0.72, w * 1.1, h * 0.06, red); R(x - p * 0.3, base - h * 0.86, p * 0.6, h * 0.14, red);
    P([[x - w * 0.72, base - h * 1.02], [x - w * 0.6, base - h * 0.9], [x + w * 0.6, base - h * 0.9], [x + w * 0.72, base - h * 1.02], [x, base - h * 0.95]], blk);
    R(x - w * 0.62, base - h * 0.9, w * 1.24, h * 0.06, red); R(x - w * 0.42 - p, base - h * 0.06, p * 2, h * 0.06, blk); R(x + w * 0.42 - p, base - h * 0.06, p * 2, h * 0.06, blk); };
  const pagoda = (x, base, h, c = '#3a2e2c', red = '#c8452e') => { for (let k = 0; k < 5; k++) { const y = base - k * h * 0.18, w = h * (0.32 - k * 0.04);
    R(x - w * 0.6, y - h * 0.12, w * 1.2, h * 0.12, red); P([[x - w * 1.1, y - h * 0.1], [x - w * 0.7, y - h * 0.18], [x + w * 0.7, y - h * 0.18], [x + w * 1.1, y - h * 0.1]], c); }
    R(x - 0.6, base - h * 1.05, 1.2, h * 0.2, c); };
  const swan = (x, y, s) => { E(x, y, s * 1.2, s * 0.45, '#f6f4ee'); P([[x - s * 1.1, y - s * 0.2], [x + s * 0.7, y - s * 0.5], [x + s * 1.2, y]], '#ffffff'); L([[x + s * 0.8, y - s * 0.2], [x + s * 1.1, y - s * 1.3], [x + s * 1.4, y - s * 1.35]], '#f6f4ee', s * 0.3); C(x + s * 1.6, y - s * 1.32, s * 0.16, '#e8742c'); E(x, y + s * 0.4, s * 1.4, s * 0.12, rgba('#2a4a5a', 0.25)); };
  PEEK['sakura-pass'] = () => { HZ = '#ece6ee';
    const pts = spline([[-20, 214, 9], [120, 196, 9], [260, 186, 8], [380, 178, 7], [500, 166, 6]], 6);
    layer('bg', () => {
      sky(['#a9c3df', '#d9e0ec', '#f3e8ee'], 120); clouds(4, 16, 50, 15, '#ffffff', 0, 6);
      peaks(108, [[150, 78, 100]], hz('#8f9cba', 0.45), '#f6f7fa', 1.08, 0.3); ridge(110, 26, 2.2, hz('#7d90a8', 0.45), 0.9, 16); ridge(120, 22, 5.1, hz('#5f7c62', 0.3), 1.2, 12);
      for (let i = 0; i < 46; i++) { const x = rnd(i, 21) * W, y = 116 + rnd(i, 22) * 8; if (rnd(i, 23) < 0.6) cypress(x, y, 10 + rnd(i, 24) * 6, hz('#3f5a45', 0.3)); else gem(x, y - 4, 4 + rnd(i, 25) * 2, hz('#f4b6c8', 0.25)); }
      pagoda(96, 122, 46); R(0, 122, W, 3, hz('#7f9a72', 0.3));
      water(124, 170, '#a3c2d3', '#7aa4bb');
      // the far shore and the torii, mirrored in the lake
      g.save(); g.beginPath(); g.rect(0, 124, W, 46); g.clip(); g.translate(0, 2 * 124); g.scale(1, -1); alpha(0.22, () => { pagoda(96, 122, 46); ridge(124, 20, 5.1, '#5f7c62', 1.2, 12, 0); }); g.restore();
      g.save(); g.beginPath(); g.rect(0, 150, W, 30); g.clip(); g.translate(0, 300); g.scale(1, -1); alpha(0.35, () => torii(312, 150, 48)); g.restore();
      torii(312, 150, 48); E(312, 150, 34, 2.5, rgba('#ffffff', 0.25));
      // the near shore: grass, the lakeside road, stone lanterns, cherry trees
      P([[-10, 168], [100, 172], [220, 170], [340, 166], [490, 160], [490, H + 2], [-10, H + 2]], '#9fb86a'); clip([[-10, 168], [100, 172], [220, 170], [340, 166], [490, 160], [490, H + 2], [-10, H + 2]], () => facets(158, H, '#9fb86a', 8, 28, 0.06));
      L([[-10, 168], [100, 172], [220, 170], [340, 166], [490, 160]], '#d8cfb0', 2);
      road(pts, '#6e6e74', '#c9bea2', { dash: rgba('#f2f0e8', 0.7) });
      [[60, 178], [170, 176], [300, 172], [420, 168]].forEach(([x, y]) => { R(x - 1.5, y - 8, 3, 8, '#9a968e'); R(x - 3.5, y - 11, 7, 3, '#8a867e'); R(x - 2, y - 13.5, 4, 3, '#f2e2b0'); P([[x - 5, y - 13.5], [x, y - 17], [x + 5, y - 13.5]], '#7a766e'); });
      [[175, 178, 52], [235, 176, 40], [395, 172, 48]].forEach(([x, y, h]) => sakura(x, y, h));
      sakura(28, 236, 120); sakura(462, 232, 104);
    });
    [[(T * 6) % (W + 60) - 30, 140, 3.2], [W - ((T * 4 + 200) % (W + 60)) + 30, 158, 4]].forEach(([x, y, s], k) => { g.save(); if (k) { g.translate(2 * x, 0); g.scale(-1, 1); } swan(x, y, s); g.restore(); });
    glints(40, 126, 168, 3);
    fall(80, { vx: 22, vy: 14, sway: 12, seed: 4, draw: (x, y, d, i) => { g.save(); g.translate(x, y); g.rotate(T * 2 + i); E(0, 0, 2.4 * d, 1.3 * d, ['#f7c8d6', '#f4b6c8', '#fbe0e8'][i % 3]); g.restore(); } });
    finish('#ffd0e0', 0.08);
  };

  /* ---- Kuusi Jumps: fast gravel through the birch woods, crest after crest, a Finnish crowd at the big one ---- */
  const kuusiY = (x) => 176 - 40 * Math.exp(-(((x - 128) / 34) ** 2)) + 8 * Math.exp(-(((x - 214) / 30) ** 2)) - 30 * Math.exp(-(((x - 318) / 28) ** 2)) - 22 * Math.exp(-(((x - 440) / 22) ** 2));
  PEEK['kuusi-jumps'] = () => { HZ = '#e2e6e0';
    const prof = []; for (let x = -10; x <= W + 10; x += 4) prof.push([x, kuusiY(x)]);
    const fin = (x, y, s, f) => { R(x, y + s * 0.25 + f(0.3), s, s * 0.14, '#2f5fa8'); R(x + s * 0.3, y + f(0.3), s * 0.14, s * 0.65, '#2f5fa8'); };
    layer('bg', () => {
      sky(['#95b6cc', '#c9d8de', '#eef0e6'], 120);
      water(100, 108, '#9db7c4', '#b9cbcf'); ridge(102, 10, 3, hz('#3b5244', 0.45), 1.5, 8, 0.05);
      for (let i = 0; i < 70; i++) pine(rnd(i, 31) * W, 104 + rnd(i, 32) * 4, 12 + rnd(i, 33) * 8, hz('#3c5446', 0.42));
      R(0, 108, W, H, hz('#7d8a58', 0.2)); facets(108, H, hz('#7d8a58', 0.2), 3, 30, 0.06);
      for (let i = 0; i < 90; i++) { const x = rnd(i, 34) * W, y = 118 + rnd(i, 35) * 26; birch(x, y, 30 + rnd(i, 36) * 14, hz(['#d2a04c', '#c4b04a', '#a8a848', '#e0b858'][i % 4], 0.25)); }
      // the road along its crests: the gravel top, the bank below
      P([[-10, H + 2], ...prof.map(([x, y]) => [x, y + 5]), [W + 10, H + 2]], '#86905c'); clip([[-10, H + 2], ...prof.map(([x, y]) => [x, y + 5]), [W + 10, H + 2]], () => facets(140, H, '#86905c', 9, 22, 0.08));
      P([...prof.map(([x, y]) => [x, y - 5]), ...prof.slice().reverse().map(([x, y]) => [x, y + 3])], '#cdbd96'); L(prof.map(([x, y]) => [x, y - 5]), '#e4d8b6', 1.4); P([...prof.map(([x, y]) => [x, y + 3]), ...prof.slice().reverse().map(([x, y]) => [x, y + 7])], '#8a7a5a');
      L(prof.map(([x, y]) => [x, y - 0.5]), rgba('#9a8a68', 0.6), 0.7, [3, 4]);
      // jump boards on the lips
      [[78, '#e3b23c'], [272, '#e3b23c']].forEach(([x, c]) => { const y = kuusiY(x) - 4; R(x - 0.7, y - 12, 1.4, 12, '#4a4038'); P([[x - 5, y - 11], [x + 5, y - 11], [x, y - 19]], c); P([[x - 3, y - 12.5], [x + 3, y - 12.5], [x, y - 17]], '#2a2824'); });
      // big birches framing the view, lupines and grass at the front
      birch(18, 240, 230, '#cfa84a'); birch(54, 226, 160, '#b8b04a'); birch(452, 238, 210, '#d9b450'); birch(420, 228, 120, '#a8a848');
      for (let i = 0; i < 40; i++) { const x = rnd(i, 37) * W, y = 202 + rnd(i, 38) * 16; L([[x, y], [x, y - 8 - rnd(i, 39) * 5]], '#5a7040', 1); for (let k = 0; k < 4; k++) E(x, y - 6 - k * 1.8 - rnd(i, 39) * 5, 1.4 - k * 0.2, 1, ['#8a5ab0', '#c070a8', '#e8e2f0'][i % 3]); }
      grass(0, W, 214, 120, '#6f8048', 8, 5);
    });
    clouds(4, 14, 50, 15, '#ffffff', 5, 2);
    for (let x = 96; x < 162; x += 11) crowd(x, x + 11, kuusiY(x + 5) - 7, 11, 3 + x, { wave: 0.9, flags: 0.25, flagC: '#f6f6f2', flagFn: fin, pal: ['#2f5fa8', '#f2f0ea', '#3d6b52', '#e3b23c', '#c8382c'] });
    for (let x = 294; x < 340; x += 11) crowd(x, x + 11, kuusiY(x + 5) - 7, 10, 8 + x, { wave: 0.8, flags: 0.2, flagC: '#f6f6f2', flagFn: fin });
    // dust: somebody just landed off each crest
    [[178, 0], [362, 1.1], [474, 1.9]].forEach(([x, ph0]) => { const u = wrap(T + ph0, 2.6) / 2.6; for (let j = 0; j < 6; j++) { const v = clamp(u * 1.4 - j * 0.04, 0, 1); C(x + j * 7 + v * 22, kuusiY(x + j * 7) - 3 - v * 10 - j, 3 + v * 9 + j, rgba('#e4d6b8', 0.45 * (1 - v))); }
      for (let j = 0; j < 8; j++) { const v = clamp(u * 2 - rnd(j, 5) * 0.3, 0, 1); if (v > 0 && v < 1) C(x + j * 3 + v * 30, kuusiY(x) - 2 - Math.sin(v * Math.PI) * (8 + rnd(j, 6) * 8), 0.9, '#7a6a52'); } });
    finish(null);
  };

  /* ---- Col du Ciel: a rock gallery on a cliff shelf, windows onto the drop, peaks across the valley at golden hour ---- */
  PEEK['col-du-ciel'] = () => { HZ = '#f0d6c0';
    const iy = (x) => 128 - x * 0.02, cliff = [[-10, -5], [236, -5], [262, 46], [284, 100], [300, 124], [306, 150], [290, 190], [284, H + 2], [-10, H + 2]];
    layer('bg', () => {
      sky(['#d6987c', '#eebd9c', '#f8dcc6'], 140); sun(430, 58, 12, '#fff0d4', 0.65);
      peaks(132, [[240, 60, 52], [330, 86, 62], [420, 104, 70], [500, 72, 58]], hz('#8a86a6', 0.35), '#f8efe6', 1.16, 0.38);
      ridge(140, 18, 3, hz('#8a8e9a', 0.4), 1.2, 14);
      R(300, 140, 200, 80, hz('#8fa08a', 0.45)); facets(140, H, hz('#8fa08a', 0.45), 7, 24, 0.05);
      L([[310, 214], [350, 196], [400, 186], [440, 176], [490, 172]], hz('#a8c8d4', 0.2), 2.5);
      for (let i = 0; i < 18; i++) { const x = 380 + rnd(i, 41) * 70, y = 176 + rnd(i, 42) * 14; box(x, y, 3, 2.5, 2, hz(['#f0e6d8', '#e8d8c4'][i % 2], 0.3), { top: hz('#a65a3c', 0.3) }); }
      for (let i = 0; i < 40; i++) pine(330 + rnd(i, 43) * 160, 150 + rnd(i, 44) * 50, 6 + rnd(i, 45) * 5, hz('#4c675d', 0.35));
      // the cliff, its facets, snow lying on its ledges
      clip(cliff, () => { R(0, 0, W, H, '#a89684'); facets(-5, H, '#a89684', 12, 26, 0.12);
        g.fillStyle = vg(0, H, [rgba('#ffd8a8', 0.25), rgba('#3a2a22', 0.25)]); g.fillRect(0, 0, W, H);
        for (let i = 0; i < 26; i++) { const x = rnd(i, 46) * 300 - 10, y = rnd(i, 47) * 214, l = 14 + rnd(i, 48) * 30; L([[x, y], [x + l * 0.3, y + l * 0.5], [x + l * 0.2, y + l]], rgba('#5a4a40', 0.35), 1); }
        for (let i = 0; i < 9; i++) { const y = 8 + i * 24 + rnd(i, 52) * 8; if (Math.abs(y - iy(150) + 12) < 28) continue; L([[-10, y], [80, y + 3], [170, y - 1], [300, y + 4]], rgba('#ffe4c0', 0.18), 2); }
        for (let i = 0; i < 18; i++) { const x = rnd(i, 46) * 270, y = rnd(i, 47) * 210; if (Math.abs(y - iy(x) + 12) < 28) continue; const l = 6 + rnd(i, 48) * 10; P([[x, y], [x + l, y - 1], [x + l * 1.1, y + 1.2], [x + l * 0.2, y + 1.6]], '#ece8e4'); }
        for (let i = 0; i < 14; i++) { const x = rnd(i, 49) * 300, y = rnd(i, 50) * 200; if (Math.abs(y - iy(x) + 12) < 30) continue; pine(x, y, 8 + rnd(i, 51) * 6, '#465e52', '#eef0ee'); } });
      L(cliff.slice(1, 7), rgba('#ffe0b8', 0.7), 1.5);
      // the road shelf, cut into the rock
      P([[-10, iy(-10) - 4], [300, iy(300) - 4], [308, iy(308) + 6], [-10, iy(-10) + 8]], '#8a7a6c');
      P([[-10, iy(-10)], [302, iy(302)], [308, iy(308) + 5], [-10, iy(-10) + 6]], '#7f7a73');
      // the gallery: a roof slab on pillars, five windows onto the valley
      const x0 = 20, x1 = 236; P([[x0 - 6, iy(x0) - 36], [x1 + 6, iy(x1) - 36], [x1 + 6, iy(x1) - 29], [x0 - 6, iy(x0) - 29]], '#c4b4a0'); L([[x0 - 6, iy(x0) - 36], [x1 + 6, iy(x1) - 36]], '#e8d8c0', 1.2);
      for (let k = 0; k < 5; k++) { const a = x0 + 6 + k * 43, b = a + 32, ya = iy(a), yb = iy(b), m = (a + b) / 2, ym = iy(m);
        g.fillStyle = vg(ym - 29, ym + 6, ['#2a2220', '#4a3c34', '#e6c08c']); g.beginPath(); g.moveTo(a, ya + 6); g.lineTo(a, ya - 18); g.quadraticCurveTo(m, ym - 34, b, yb - 18); g.lineTo(b, yb + 6); g.closePath(); g.fill();
        add(() => P([[a + 4, ya + 5], [b - 2, yb + 5], [b - 10, yb - 14], [a, ya - 14]], rgba('#ffcf90', 0.16))); }
      for (let k = 0; k < 6; k++) { const a = x0 - 5 + k * 43, ya = iy(a); R(a, ya - 30, 11, 36, '#b8a894'); R(a + 7, ya - 30, 4, 36, '#9a8a78'); }
      // the open ledge: guardrail with gaps
      for (let x = 244; x < 302; x += 8) { R(x, iy(x) + 1, 1.3, 5, '#d8d4cc'); } [[244, 266], [280, 300]].forEach(([a, b]) => L([[a, iy(a) + 2.5], [b, iy(b) + 2.5]], '#e8e4dc', 1.3));
    });
    clip([[300, 120], [W, 120], [W, H], [290, H]], () => { fog(170, 16, '#f6e2d2', 0.35 + 0.1 * Math.sin(T * 0.6)); alpha(0.5, () => clouds(3, 150, 190, 18, '#f8e8dc', 6, 4)); });
    for (let k = 0; k < 5; k++) bird(380 + Math.cos(T * 0.6 + k * 1.3) * (30 + k * 6), 110 + Math.sin(T * 0.6 + k * 1.3) * 12 + k * 6, 2.5, '#2a2422', k);
    finish('#ff9a60', 0.1);
  };

  /* ---- Coastal Tarmac: tarmac between low walls down to the sea, a level crossing with its train right on time ---- */
  PEEK['coastal-tarmac'] = () => { HZ = '#e8eae4';
    const pts = spline([[236, 240, 34], [246, 196, 20], [262, 152, 12], [290, 140, 8], [360, 134, 5], [500, 130, 3]], 6), ty = (x) => 148 + x * 0.008;
    layer('bg', () => {
      sky(['#86bcdd', '#c6dde8', '#eee8da'], 100); clouds(5, 14, 46, 14, '#ffffff', 0, 5);
      water(90, 130, '#4f93b5', '#7cbbd0');
      // a headland with a lighthouse, a white village on the other
      const hd = [[350, 130], [366, 100], [400, 88], [470, 84], [490, 90], [490, 130]]; P(hd, '#c4a676'); clip(hd, () => facets(84, 130, '#c4a676', 3, 18, 0.06)); P([[352, 104], [400, 90], [470, 86], [490, 92], [490, 98], [400, 96]], '#8a9a62');
      R(436, 64, 7, 24, '#f4f2ec'); R(440, 64, 3, 24, '#d8d4cc'); R(435, 60, 9, 4, '#c8382c'); R(437, 56, 5, 4, '#f6e8b0');
      const hl = [[-10, 130], [-10, 92], [40, 86], [110, 90], [170, 106], [196, 130]]; P(hl, '#bfa074'); clip(hl, () => facets(84, 130, '#bfa074', 4, 18, 0.06)); P([[-10, 96], [40, 88], [110, 92], [150, 100], [60, 100]], '#94a066');
      for (let i = 0; i < 26; i++) { const x = rnd(i, 51) * 160, y = 98 + rnd(i, 52) * 26; house(x, y, 7 + rnd(i, 53) * 5, 6 + rnd(i, 54) * 5, ['#f4f0e6', '#efe4d0', '#f6eee0'][i % 3], '#b8553a'); if (rnd(i, 55) < 0.3) cypress(x - 3, y, 16, '#566348'); }
      R(0, 126, W, H, '#c9ae7e'); facets(126, H, '#c9ae7e', 6, 28, 0.07); P([[-10, 124], [490, 126], [490, 133], [-10, 131]], '#e6d6b0'); L([[-10, 124], [490, 126]], rgba('#ffffff', 0.7), 1.2);
      // the railway along the coast
      P([[-10, ty(-10) - 3], [490, ty(490) - 3], [490, ty(490) + 5], [-10, ty(-10) + 5]], '#a8a090');
      for (let x = -10; x < 490; x += 5) R(x, ty(x) - 2, 2.4, 6, '#6a5a4a');
      // the road between low stone walls
      road(pts, '#7f7a73', '#a8a090', { dash: rgba('#f4f0e6', 0.8) }); const [a, b] = sides(pts, 1.45); const wall = (p) => { const f = p.filter(([x, y]) => Math.abs(y - 150) > 9); L(f.filter(([, y]) => y > 150), '#b8ad9c', 3); L(f.filter(([, y]) => y < 150), '#b8ad9c', 2); }; wall(a); wall(b);
      L([[-10, ty(-10)], [490, ty(490)]], '#5c5c60', 1.3); L([[-10, ty(-10) + 3], [490, ty(490) + 3]], '#5c5c60', 1.3);
      for (let x = 20; x < W; x += 92) { R(x, ty(x) - 32, 1.6, 30, '#5a4a3a'); R(x - 4, ty(x) - 30, 9, 1.2, '#5a4a3a'); }
      for (let x = 20; x < W - 92; x += 92) for (const o of [-3, 4]) { g.strokeStyle = '#3a3634'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x + o, ty(x) - 30); g.quadraticCurveTo(x + 46, ty(x) - 24, x + 92 + o, ty(x + 92) - 30); g.stroke(); }
      for (let i = 0; i < 70; i++) { const x = rnd(i, 56) * W, y = 132 + rnd(i, 57) * 86, sc = scale(y, 110); if (Math.abs(y - ty(x)) < 10 + 6 * sc || !clearOf(pts, x, y, 12 * sc)) continue; const r = rnd(i, 58);
        if (r < 0.4) olive(x, y, 18 * sc, '#8a956a'); else if (r < 0.6) cypress(x, y, 28 * sc, '#566348'); else if (r < 0.8) rock(x, y, 4 * sc, '#b0a08a'); else bush(x, y, 5 * sc, '#7a8a58'); }
      [[150, 214, 10], [360, 206, 12], [70, 190, 7]].forEach(([x, y, r]) => { bush(x, y, r, '#5e7a48'); for (let k = 0; k < 9; k++) C(x + (rnd(k, x) - 0.5) * r * 1.8, y - r * 0.8 + (rnd(k, y) - 0.5) * r, 1.4, '#d8508a'); });
      cypress(420, 214, 70, '#566348'); cypress(440, 212, 56, '#5f6c4e');
      R(196, 186, 2, 22, '#5a5550'); P([[188, 188], [206, 188], [197, 172]], '#c8382c'); P([[191, 186.5], [203, 186.5], [197, 176]], '#f4f0e6'); R(193.5, 181, 7, 3, '#2a2824');
    });
    for (let k = 0; k < 3; k++) { const x = wrap(60 + k * 160 + T * 3, W + 40) - 20; P([[x, 106 + k * 6], [x + 8, 106 + k * 6], [x + 4, 94 + k * 6]], '#f8f8f4'); R(x - 1, 106 + k * 6, 11, 2, '#6a5a4a'); }
    for (let k = 0; k < 4; k++) bird(wrap(k * 120 + T * (10 + k * 2), W + 40) - 20, 60 + k * 8 + Math.sin(T + k) * 4, 3, '#f4f4f0', k);
    // the train, one end to the other every few seconds
    const u = wrap(T, 5.5) / 5.5, tx = -300 + u * (W + 380);
    for (let k = 0; k < 3; k++) { const x = tx + k * 94, y = ty(x) - 2; R(x, y - 20, 90, 18, '#f2eee4'); R(x, y - 8, 90, 4, '#c8382c'); R(x, y - 20, 90, 2, '#8a8a90'); for (let w = 0; w < 6; w++) R(x + 6 + w * 14, y - 16, 9, 6, '#2c3a44'); R(x + 40, y - 16, 6, 14, '#9a9a96');
      if (k === 2) { P([[x + 90, y - 20], [x + 100, y - 14], [x + 101, y - 2], [x + 90, y - 2]], '#f2eee4'); P([[x + 90, y - 19], [x + 98, y - 14], [x + 90, y - 14]], '#2c3a44'); R(x + 90, y - 8, 11, 4, '#c8382c'); }
      R(x + 4, y - 2, 82, 3, '#2a2a2c'); L([[x + 30, y - 20], [x + 38, y - 26], [x + 46, y - 20]], '#3a3a3c', 0.8); }
    // the crossing: lowered booms, lights flashing in turn
    const [cx, hw] = roadAt(pts, 150), on = Math.floor(T * 2.4) % 2;
    [[cx - hw * 1.5, 143, 1], [cx + hw * 1.5, 160, -1]].forEach(([x, y, s]) => { R(x - 0.8, y - 20, 1.6, 20, '#3a3836'); for (let k = 0; k < 6; k++) R(s > 0 ? x + k * 4 : x - (k + 1) * 4, y - 10, 4, 1.8, k % 2 ? '#f4f0e6' : '#c8382c');
      L([[x - 3, y - 26], [x + 3, y - 20]], '#f4f0e6', 1.4); L([[x + 3, y - 26], [x - 3, y - 20]], '#f4f0e6', 1.4); R(x - 4, y - 18, 8, 3, '#222'); lamps(x - 2.4, y - 16.5, on); lamps(x + 2.4, y - 16.5, !on); });
    glints(30, 92, 138, 2);
    finish(null);
  };

  // scatter things over the ground, clear of the roads, far ones first; fn(x, y, sc, i)
  const scatter = (n, y0, y1, seed, avoid, fn, gap = 6) => { const items = [];
    for (let i = 0; i < n; i++) { const x = rnd(i, seed) * (W + 20) - 10, y = y0 + Math.pow(rnd(i, seed + 1), 1.3) * (y1 - y0), sc = scale(y, y0 - 10); if (avoid.some((p) => !clearOf(p, x, y, gap * sc + 2))) continue; items.push([y, x, sc, i]); }
    items.sort((p, q) => p[0] - q[0]).forEach(([y, x, sc, i]) => fn(x, y, sc, i)); };
  const rain = (n, c = '#d8e2ea', a = 0.5, seed = 7) => fall(n, { vx: -50, vy: 340, seed, draw: (x, y, d) => L([[x, y], [x - 1.4 * d, y + 9 * d]], rgba(c, a * d * 0.8), 0.7) });
  const snowfall = (n, seed = 3, vx = 14) => fall(n, { vx, vy: 22, sway: 6, seed, depth: 1.6, draw: (x, y, d) => C(x, y, 0.5 + d * 0.9, rgba('#ffffff', 0.55 + d * 0.2)) });
  const leaves = (n, seed = 5) => fall(n, { vx: 26, vy: 20, sway: 16, seed, draw: (x, y, d, i) => { g.save(); g.translate(x, y); g.rotate(T * 3 + i); E(0, 0, 2.6 * d, 1.3 * d, ['#d9822b', '#c4562a', '#e3b23c', '#b0402a'][i % 4]); g.restore(); } });
  const umbrella = (x, y, h, c, i) => { person(x, y, h, PAL[(i + 3) % PAL.length], 0, i); L([[x + h * 0.1, y - h * 0.7], [x + h * 0.1, y - h * 1.25]], '#3a3632', 0.6); P([[x + h * 0.1 - h * 0.45, y - h * 1.15], [x + h * 0.1, y - h * 1.45], [x + h * 0.1 + h * 0.45, y - h * 1.15]], c); };

  /* ---- Snowbound: packed snow under heavy snowfall, firs loaded with it, marker poles, a cabin with its fire lit ---- */
  PEEK['snowbound'] = () => { HZ = '#e4e9ed';
    const pts = spline([[250, 240, 30], [222, 196, 20], [264, 160, 13], [238, 132, 8], [258, 112, 4], [266, 103, 2]], 6);
    layer('bg', () => {
      sky(['#aebbc6', '#cfd7de', '#e4e8ec'], 110); ridge(102, 30, 2, hz('#8a9aa6', 0.55), 0.8, 18, 0.05);
      R(0, 100, W, H, '#eef1f3'); facets(100, H, '#eef1f3', 2, 30, 0.04);
      for (let j = 0; j < 3; j++) { scatter(90, 100 + j * 16, 118 + j * 26, 30 + j, [pts], (x, y, sc) => pine(x, y, 48 * sc, hz('#4c675d', 0.55 - j * 0.2), '#f4f6f6'), 4); fog(118 + j * 18, 14, '#e6eaee', 0.5); }
      road(pts, '#cdd5da', '#e6eaee', { ruts: '#aab4bc' }); const [a, b] = sides(pts, 1.35); L(a, '#ffffff', 2.6); L(b, '#ffffff', 2.6);
      pts.forEach((p, i) => { if (i % 4 || p[1] < 106) return; const sc = scale(p[1]); for (const q of [a[i], b[i]]) { R(q[0] - 0.5, q[1] - 14 * sc, Math.max(0.8, sc), 14 * sc, '#2a2a2c'); R(q[0] - 0.5, q[1] - 14 * sc, Math.max(0.8, sc), 4 * sc, '#e8742c'); } });
      house(360, 160, 26, 15, '#7a5a40', '#f4f6f6', { d: 18, win: '#ffd27a', chimney: true }); P([[358, 160], [400, 152], [404, 158], [362, 164]], '#ffffff');
      scatter(60, 150, 236, 40, [pts], (x, y, sc) => { if (x > 352 && x < 410 && y < 168) return; pine(x, y, 56 * sc, '#46605a', '#f4f6f6'); }, 10);
      R(0, 206, W, 12, rgba('#ffffff', 0.4));
    });
    for (let j = 0; j < 8; j++) { const u = (T * 0.25 + j / 8) % 1; C(391 + u * 14 + Math.sin(u * 5) * 3, 128 - u * 50, 2 + u * 7, rgba('#c8ccd0', 0.4 * (1 - u))); }
    add(() => glow(372, 148, 14, '#ffc060', 0.25));
    const gust = wrap(T, 4) / 4; alpha(Math.sin(gust * Math.PI) * 0.6, () => fall(30, { vx: 260, vy: 6, seed: 12, y0: 150, y1: 218, draw: (x, y, d) => L([[x, y], [x - 12 * d, y + 1]], rgba('#ffffff', 0.6), 1) }));
    snowfall(220, 3, 18); fall(40, { vx: 30, vy: 60, seed: 8, draw: (x, y, d) => C(x, y, 2.2 * d, rgba('#ffffff', 0.5)) });
    finish(null);
  };

  /* ---- Night Pines: dense pines after dark, the moon, and headlights sweeping round the bend before the car shows ---- */
  PEEK['night-pines'] = () => { HZ = '#1a2438';
    const pts = spline([[236, 240, 30], [266, 200, 20], [232, 160, 12], [196, 134, 7], [160, 120, 4], [140, 115, 2]], 6);
    layer('bg', () => {
      sky(['#050913', '#0c1630', '#1c2a46'], 120); add(() => glow(372, 42, 70, '#9fb4dc', 0.25)); C(372, 42, 9, '#eef0f4'); C(375, 40, 8, '#dfe4ec');
      ridge(114, 24, 2, '#111a2a', 1, 16, 0.05); R(0, 112, W, H, '#1a2330'); facets(112, H, '#1a2330', 4, 30, 0.08);
      for (let i = 0; i < 40; i++) { const x = rnd(i, 71) * W, y = 120 + rnd(i, 72) * 98; P([[x, y], [x + 10, y - 2], [x + 16, y + 1], [x + 4, y + 3]], '#3a4658'); }
      road(pts, '#4a4a4e', '#2a2e38', { ruts: '#3a3a3e' });
      scatter(150, 104, 168, 70, [pts], (x, y, sc) => pine(x, y, 64 * sc, mix('#0e161c', '#16222e', rnd(x, 3)), rgba('#8a9ab0', 0.35)), 9);
    });
    stars(50, 80, 4); alpha(0.5, () => clouds(3, 50, 70, 16, '#3a4660', 3, 9));
    // headlights: round the bend the beams swing from the trees onto the road and the camera
    const sw = Math.sin(T * 0.9), sx = 150 + sw * 8, sy = 118, a = 0.55 + sw * 0.55;
    add(() => { beam(sx, sy, a, 0.38, 320, '#fff0c8', 0.62); beam(sx, sy, a + 0.04, 0.16, 360, '#fffbe8', 0.32); const p = along(pts, 0.55); glow(p[0], p[1], 50, '#fff0c8', 0.12 + 0.1 * Math.max(0, Math.cos(a - 1.1))); for (let k = 0; k < 4; k++) glow(sx + (k - 1.5) * 2.2, sy, 4, '#fff6dc', 0.9); glow(sx, sy, 22, '#fff0c8', 0.3); });
    fall(40, { vx: 4, vy: 6, seed: 5, draw: (x, y, d) => { const dx = x - sx, dy = y - sy, ang = Math.atan2(dy, dx); if (Math.abs(ang - a) < 0.2 && dx * dx + dy * dy < 260 * 260) C(x, y, 0.7 * d, rgba('#fff8e0', 0.6)); } });
    layer('fg', () => scatter(60, 170, 250, 90, [pts], (x, y, sc) => pine(x, y, 80 * sc, '#0a1014', rgba('#8a9ab0', 0.3)), 30));
    const blink = wrap(T, 3.2) < 0.15 ? 0 : 1; if (blink) { C(70, 132, 1, '#ffd84a'); C(73.5, 132, 1, '#ffd84a'); }
    add(() => { C(336, 150, 0.9, rgba('#c8ffd8', 0.8)); C(339, 150, 0.9, rgba('#c8ffd8', 0.8)); });
    finish(null);
  };

  /* ---- Autumn Ford: muddy lanes in the rain, three streams across the road, splashing ---- */
  PEEK['autumn-ford'] = () => { HZ = '#d6bca4';
    const pts = spline([[236, 240, 30], [300, 196, 20], [212, 160, 13], [266, 130, 8], [236, 112, 4], [250, 103, 2]], 6);
    const streams = [[190, 12, 1.2], [146, 7, 2.6], [120, 4, 4.1]].map(([y, w, s]) => { const p = []; for (let x = -20; x <= W + 20; x += 10) p.push([x, y + Math.sin(x * 0.018 + s) * w * 0.9 + (x - 240) * 0.03, w]); return p; });
    layer('bg', () => {
      sky(['#a89486', '#cdb39c', '#e2c8ae'], 110); ridge(104, 28, 3, hz('#7a6a4e', 0.5), 0.9, 16); ridge(112, 18, 6, hz('#8a6a40', 0.35), 1.3, 12);
      R(0, 108, W, H, '#7d8a58'); facets(108, H, '#7d8a58', 5, 30, 0.07);
      road(pts, '#8c7456', '#6a5a40', { ruts: '#6e5a42' });
      streams.forEach((p, k) => { ribbon(p, '#6a5a42', 1.5, 0.8); ribbon(p, '#7f9aa6', 1, 0.8); L(p.map(([x, y]) => [x, y - p[0][2] * 0.25]), rgba('#c8dce2', 0.5), 0.8);
        const [cx, hw] = roadAt(pts, p[0][1]), yy = ridgeY(p, cx); E(cx, yy, hw * 1.3, p[0][2] * 0.75, '#a8bcc0'); for (let j = 0; j < 7; j++) C(cx + (rnd(j, k) - 0.5) * hw * 2.4, yy + (rnd(j, k + 5) - 0.5) * p[0][2], 0.8 + rnd(j, k + 9) * p[0][2] * 0.15, '#8a8278'); });
      const fn = (x, y, sc, i) => { const r = rnd(i, 81); if (r < 0.75) tree(x, y, 44 * sc, ['#c47b44', '#d2a04c', '#aa5b37', '#b98840', '#9c7a3a'][i % 5]); else bush(x, y, 6 * sc, '#8a7a3a'); };
      scatter(220, 104, 230, 80, [pts, ...streams], fn, 5);
      // a stone footbridge over the near stream
      const by = 190 + Math.sin(80 * 0.018 + 1.2) * 11 + (80 - 240) * 0.03; P([[56, by + 4], [62, by - 8], [100, by - 8], [106, by + 4], [96, by + 4], [81, by - 3], [66, by + 4]], '#a09484'); R(60, by - 10, 42, 2, '#8a7e70');
    });
    // water across the fords, and the near one throws a splash now and then
    streams.forEach((p, k) => { const [cx] = roadAt(pts, p[0][1]); for (let j = 0; j < 6; j++) { const u = wrap(T * 0.6 + j / 6, 1); L([[cx - 18 + u * 36 - 4, p[0][1] + (j % 3 - 1) * p[0][2] * 0.4 + (cx - 240) * 0.03], [cx - 18 + u * 36 + 2, p[0][1] + (j % 3 - 1) * p[0][2] * 0.4 + (cx - 240) * 0.03]], rgba('#ffffff', 0.5 * Math.sin(u * Math.PI)), 0.8); } });
    { const [cx] = roadAt(pts, 190), y = 190 + (cx - 240) * 0.03 + Math.sin(cx * 0.018 + 1.2) * 11, u = wrap(T, 2.2) / 2.2;
      if (u < 0.6) for (let i = 0; i < 40; i++) { const v = u / 0.6, sd = rnd(i, 1) < 0.5 ? -1 : 1, vx = (10 + rnd(i, 2) * 40) * sd, vy = 30 + rnd(i, 3) * 40; C(cx + vx * v, y - vy * v + 70 * v * v, 0.8 + rnd(i, 4) * 1.4, rgba('#e8f0f2', 0.8 * (1 - v))); } }
    for (let i = 0; i < 30; i++) { const s = streams[i % 3], p = s[Math.floor(rnd(i, 3) * s.length)], u = wrap(T * 0.8 + rnd(i, 4), 1); g.strokeStyle = rgba('#e8f0f2', 0.5 * (1 - u)); g.lineWidth = 0.6; g.beginPath(); g.ellipse(p[0], p[1], u * 4, u * 1.4, 0, 0, TAU); g.stroke(); }
    rain(120, '#e0e6ea', 0.45); leaves(30);
    finish('#ff9a50', 0.08);
  };

  /* ---- Vineyard Villages: rows of vines over the hills, a village with its bell tower, the square packed under bunting ---- */
  const tower = (x, y, w, h, c, roof) => { box(x, y, w, h, w * 0.5, c); for (let k = 0; k < 2; k++) { const ax = x + w * 0.2 + k * w * 0.36; R(ax, y - h * 0.9, w * 0.22, h * 0.12, '#3a3230'); C(ax + w * 0.11, y - h * 0.9, w * 0.11, '#3a3230'); }
    P([[x - 1, y - h], [x + w * 0.5 + w * 0.25, y - h - w * 0.9], [x + w + w * 0.5 + 1, y - h - w * 0.22], [x + w + 1, y - h]], roof); };
  const bunting = (x0, y0, x1, y1, sag, seed) => { const pts = []; for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag + Math.sin(T * 2 + u * 6) * 0.8]); } L(pts, '#3a3632', 0.5);
    pts.slice(0, -1).forEach(([x, y], k) => { const q = pts[k + 1], f = Math.sin(T * 5 + k + seed) * 1.2; P([[x, y], [(x + q[0]) / 2 + f, y + 6], [q[0], q[1]]], PAL[(k + seed) % 7]); }); };
  PEEK['vineyard-villages'] = () => { HZ = '#f1d0ab';
    const pts = spline([[300, 240, 34], [270, 200, 24], [200, 176, 16], [120, 164, 10], [40, 160, 7], [-20, 158, 5]], 6);
    layer('bg', () => {
      sky(['#e2a27c', '#f0c497', '#f8dcb8'], 110); sun(90, 66, 12, '#fff0cc'); ridge(100, 26, 2, hz('#a0806a', 0.55), 0.8, 18);
      // hills striped with vines
      [[104, 26, 1.5, '#a8a060'], [118, 22, 4.3, '#9a9a58'], [134, 16, 7.1, '#8f9454']].forEach(([y, amp, sd, c], k) => { const p = ridge(y, amp, sd, hz(c, 0.3 - k * 0.1), 1.1, 16, 0.05);
        clip([[-20, H + 2], ...p, [W + 20, H + 2]], () => { for (let r = 0; r < 26; r++) { const off = 4 + r * (2.5 + k * 1.4 + r * 0.25); L(p.map(([x, yy]) => [x, yy + off]), hz('#4e6a34', 0.25 - k * 0.08), 1 + k * 0.3, [1.6 + k, 1.2]); } }); });
      // the village on its hill: houses, the bell tower, cypresses
      for (let i = 0; i < 30; i++) { const x = 300 + rnd(i, 91) * 140, y = 112 + rnd(i, 92) * 22; house(x, y, 8 + rnd(i, 93) * 6, 7 + rnd(i, 94) * 6, ['#ecd9b8', '#e6cfa6', '#f2e4c8'][i % 3], '#b0583a'); }
      tower(360, 116, 9, 44, '#e0c89e', '#a8523a'); [[290, 130], [296, 134], [450, 128]].forEach(([x, y]) => cypress(x, y, 26, '#5a6848'));
      R(0, 150, W, H, '#c4a878'); facets(150, H, '#c4a878', 4, 30, 0.06);
      road(pts, '#7f7a73', '#a8a090', { dash: rgba('#f4f0e6', 0.6) });
      // the square: houses either side, balconies, a plane tree
      house(-14, 216, 70, 70, '#ecd2a8', '#a8523a', { d: 30, win: '#4a3a30', shutters: '#5a7a4a' }); house(400, 214, 60, 64, '#f2e2c4', '#b0583a', { d: 30, win: '#4a3a30', shutters: '#3a6a8a' });
      tree(110, 168, 70, '#8a9a5a', '#a89a80'); R(14, 172, 28, 2, '#5a4a3a'); R(410, 176, 26, 2, '#5a4a3a');
    });
    bunting(40, 150, 420, 160, 14, 0); bunting(30, 176, 430, 176, 18, 3);
    crowd(236, 390, 166, 10, 4, { wave: 0.7 }); crowd(258, 400, 176, 12, 9, { wave: 0.9 }); crowd(100, 214, 204, 14, 6, { wave: 0.9 }); crowd(110, 240, 216, 16, 2, { wave: 0.8 });
    L([[232, 178], [300, 186], [330, 214]], '#c8382c', 0.8, [3, 3]); L([[110, 192], [190, 194], [236, 206], [250, 220]], '#c8382c', 0.8, [3, 3]);
    crowd(16, 40, 172, 9, 11, { wave: 0.7 }); crowd(412, 434, 176, 8, 12, { wave: 0.7 });
    finish('#ff9a50', 0.1);
  };

  /* ---- Mud Valley: heavy mud and standing water, rain, spectators under umbrellas, and the spray from every puddle ---- */
  PEEK['mud-valley'] = () => { HZ = '#b8bdb8';
    const pts = spline([[240, 240, 32], [200, 196, 22], [262, 156, 14], [236, 128, 8], [262, 110, 4], [272, 103, 2]], 6);
    const pud = [[0.24, 0.5, 1.2], [0.42, -0.3, 1.1], [0.6, 0.4, 0.9], [0.8, -0.2, 0.8]].map(([u, o, s]) => { const p = along(pts, u); return [p[0] + o * p[2] * 0.5, p[1], p[2] * s]; });
    layer('bg', () => {
      sky(['#7f8a8e', '#a3abac', '#c3c7c2'], 110); ridge(100, 26, 2, hz('#5e6a58', 0.5), 0.8, 18); clouds(6, 70, 100, 22, '#9aa2a2', 0, 5);
      R(0, 104, W, H, '#6f7c4c'); facets(104, H, '#6f7c4c', 6, 30, 0.07);
      for (let r = 0; r < 6; r++) L(ridgePts(118 + r * r * 3.5, 4, r + 2, 1.5, 24), '#4e5e38', 1.5 + r, [2 + r * 2, 1 + r]);
      road(pts, '#7a6248', '#5e4a36', { ruts: '#5a4430' }); const [a, b] = sides(pts, 0.45); L(a, '#4e3a28', 2); L(b, '#4e3a28', 2);
      pud.forEach(([x, y, w]) => { E(x, y, w * 1.1, w * 0.3, '#5e4a36'); E(x, y, w, w * 0.25, '#9aa4a6'); E(x - w * 0.2, y - w * 0.05, w * 0.4, w * 0.07, '#c4ccce'); });
      for (let x = 10; x < W; x += 34) { const y = 150 + (x % 3) * 4; if (Math.abs(x - roadAt(pts, y)[0]) < 30) continue; R(x, y - 10, 1.6, 10, '#5a4a3a'); } L([[0, 144], [W, 152]], rgba('#3a3632', 0.6), 0.5);
      scatter(60, 108, 140, 101, [pts], (x, y, sc, i) => tree(x, y, 40 * sc, ['#6a7a40', '#7a6a38', '#5a6a38'][i % 3]), 6);
    });
    [[60, 178], [80, 184], [100, 176], [380, 168], [404, 174], [426, 170], [150, 140], [330, 134]].forEach(([x, y], i) => umbrella(x, y, scale(y) * 16, PAL[i % PAL.length], i));
    pud.forEach(([x, y, w], k) => { for (let j = 0; j < 3; j++) { const u = wrap(T * 0.9 + j / 3 + k * 0.3, 1); g.strokeStyle = rgba('#ffffff', 0.5 * (1 - u)); g.lineWidth = 0.6; g.beginPath(); g.ellipse(x + (rnd(j, k) - 0.5) * w, y, u * w * 0.4, u * w * 0.1, 0, 0, TAU); g.stroke(); } });
    // the spray off the near puddle: somebody just went through it
    { const [x, y, w] = pud[0], u = wrap(T, 2.4) / 2.4; if (u < 0.7) { const v = u / 0.7;
      for (let i = 0; i < 70; i++) { const sd = rnd(i, 1) < 0.5 ? -1 : 1, vx = sd * (20 + rnd(i, 2) * 70), vy = 40 + rnd(i, 3) * 60; C(x + vx * v, y - vy * v + 90 * v * v, 1 + rnd(i, 4) * 2.2, rgba(rnd(i, 5) < 0.6 ? '#6a5038' : '#a8a8a0', 0.85 * (1 - v))); } } }
    rain(160, '#dce4ea', 0.5); for (let k = 0; k < 3; k++) bird(wrap(k * 160 + T * 14, W + 40) - 20, 60 + k * 9, 3, '#2a2824', k);
    finish(null);
  };

  /* ---- The Marathon: the longest road, from tarmac through gravel and mud, a village and a jump, all the way to the finish ---- */
  PEEK['marathon'] = () => { HZ = '#e8cfb0';
    const cp = [[240, 240, 30], [330, 204, 22], [200, 178, 15], [100, 160, 11], [210, 146, 8], [360, 134, 6], [300, 122, 4.4], [170, 114, 3.4], [230, 106, 2.4], [300, 101, 1.6], [330, 99, 1.2]], pts = spline(cp, 8);
    layer('bg', () => {
      sky(['#cfa486', '#e8c4a2', '#f4dcc0'], 110); sun(400, 74, 11, '#fff0cc'); ridge(98, 22, 2, hz('#8a7a6a', 0.55), 0.8, 18); ridge(104, 14, 5, hz('#7a7a58', 0.4), 1.2, 14);
      R(0, 100, W, H, '#87905f'); facets(100, H, '#87905f', 7, 26, 0.07);
      const segs = [[0, 0.22, '#76726c', '#a8a090'], [0.2, 0.46, '#a69679', '#7e7058'], [0.44, 0.62, '#8c7456', '#6a5a40'], [0.6, 1, '#a69679', '#7e7058']];
      segs.forEach(([u0, u1, c, e]) => ribbon(pts.slice(Math.floor(u0 * (pts.length - 1)), Math.ceil(u1 * (pts.length - 1)) + 1), e, 1.22)); segs.forEach(([u0, u1, c]) => ribbon(pts.slice(Math.floor(u0 * (pts.length - 1)), Math.ceil(u1 * (pts.length - 1)) + 1), c));
      L(pts.slice(0, Math.ceil(0.22 * pts.length)).map(([x, y]) => [x, y]), rgba('#f4f0e6', 0.7), 1, [5, 6]);
      scatter(260, 104, 230, 110, [pts], (x, y, sc, i) => { if (Math.hypot(x - 110, (y - 152) * 2) < 40) return; const r = rnd(i, 111); if (r < 0.6) tree(x, y, 40 * sc, ['#c47b44', '#d2a04c', '#8a9a5a', '#b98840', '#7a8a4a'][i % 5]); else if (r < 0.75) pine(x, y, 40 * sc, '#4e5e48'); else bush(x, y, 5 * sc, '#6a7a40'); }, 5);
      for (let i = 0; i < 12; i++) { const x = 70 + rnd(i, 112) * 80, y = 146 + rnd(i, 113) * 16; house(x, y, 8 + rnd(i, 114) * 4, 7 + rnd(i, 115) * 4, ['#ece2cc', '#e2d4b8'][i % 2], '#9a5a3a'); }
      tower(124, 152, 6, 26, '#e6dcc6', '#8a4a32');
      const j = along(pts, 0.53); P([[j[0] - 6, j[1] + 2], [j[0] + 6, j[1] + 2], [j[0] + 4, j[1] - 3]], '#a89070');
      const f = pts[pts.length - 1]; R(f[0] - 6, f[1] - 8, 1, 8, '#3a3632'); R(f[0] + 5, f[1] - 8, 1, 8, '#3a3632'); for (let k = 0; k < 6; k++) R(f[0] - 6 + k * 2, f[1] - 9, 2, 2, k % 2 ? '#1a1a1a' : '#f4f4f0');
      [[0.06, 1], [0.3, -1], [0.5, 1]].forEach(([u, s], k) => { const p = along(pts, u), sc = scale(p[1]), x = p[0] + s * p[2] * 1.6; R(x - 1.5 * sc, p[1] - 12 * sc, 3 * sc, 12 * sc, '#f4f0e6'); R(x - 1.5 * sc, p[1] - 12 * sc, 3 * sc, 3 * sc, '#c8382c'); });
    });
    // dust motes running the length of the road, far apart: the field strung out over the whole stage
    for (let k = 0; k < 3; k++) { const u = wrap(T * 0.05 + k / 3, 1); for (let j = 8; j >= 0; j--) { const v = u - j * 0.006; if (v < 0) continue; const p = along(pts, v), sc = scale(p[1]); dust(p[0], p[1] - 2 * sc, (2.5 + j * 0.6) * sc, '#e8d8bc', 0.38 * (1 - j / 9)); } }
    crowd(14, 60, 186, 9, 3, { wave: 0.6 }); crowd(236, 268, 162, 7, 6, { wave: 0.6 });
    clouds(4, 18, 50, 14, '#fae4cc', 4, 3); leaves(16, 9);
    finish('#ff9a50', 0.1);
  };

  /* ---- Blind Crests: rolling gravel, every rise hiding the next corner, dust coming over a brow ---- */
  PEEK['blind-crests'] = () => { HZ = '#f2d4b0';
    const N = 7, base = [102, 110, 120, 134, 152, 176, 206], cx = [250, 236, 268, 222, 284, 218, 250], top = (k, x) => base[k] - (3 + k * 2.2) * (0.6 + 0.4 * Math.sin(x * 0.011 * (1 + k * 0.12) + k * 1.7)) - (k ? 6 + k * 1.5 : 0) * Math.exp(-(((x - cx[k]) / (60 + k * 14)) ** 2));
    const band = (k) => { const p = []; for (let x = -10; x <= W + 10; x += 8) p.push([x, top(k, x)]); return p; };
    const dustAt = (k) => { const u = wrap(T + k, 3) / 3, x = cx[k], y = top(k, x); for (let j = 0; j < 6; j++) C(x + (j - 2.5) * 5 + u * 14, y - 2 - u * 18 * (0.6 + rnd(j, 1)), 5 + u * 14, rgba('#ecdcc0', 0.5 * Math.sin(u * Math.PI))); };
    layer('sky', () => { sky(['#e0a47c', '#efc39c', '#f8dec2'], 110); sun(96, 76, 12, '#fff0cc'); ridge(100, 18, 2, hz('#a0806a', 0.5), 0.8, 18); });
    for (let k = 0; k < N; k++) {
      layer('b' + k, () => { const p = band(k), c = hz(k % 2 ? '#c49c64' : '#b48e5a', 0.55 - k * 0.08); P([[-20, H + 2], ...p, [W + 20, H + 2]], c); clip([[-20, H + 2], ...p, [W + 20, H + 2]], () => { facets(base[k] - 20, H, c, k + 2, 20 + k * 4, 0.06); g.fillStyle = vg(base[k] - 20, base[k] + 40, [rgba('#ffe6c0', 0.25), rgba('#5a3a20', 0.2)]); g.fillRect(0, 0, W, H); });
        L(p, rgba('#fff0d0', 0.6), 1);
        const w = 1.5 + k * k * 0.75 + k, x0 = cx[k], y0 = top(k, x0), x1 = k < N - 1 ? (cx[k + 1] + x0) / 2 : x0, w1 = w * 1.8, y1 = Math.min(H + 4, base[Math.min(N - 1, k + 1)] + 14);
        P([[x0 - w * 1.2, y0], [x0 + w * 1.2, y0], [x1 + w1 * 1.2, y1], [x1 - w1 * 1.2, y1]], '#a88a60'); P([[x0 - w, y0], [x0 + w, y0], [x1 + w1, y1], [x1 - w1, y1]], '#e2cca2');
        for (let i = 0; i < 6 + k * 2; i++) { const x = rnd(i, 120 + k) * W; if (Math.abs(x - x0) < w * 3 + 10) continue; const y = top(k, x) + 2 + rnd(i, 130 + k) * (6 + k * 3), sc = scale(y, 80); if (rnd(i, 140 + k) < 0.5) { cypress(x, y, 30 * sc, '#5f6c4e'); P([[x, y], [x + 30 * sc, y + 2 * sc], [x + 30 * sc, y + 3.5 * sc], [x, y + 1.5 * sc]], rgba('#5a3a20', 0.25)); } else olive(x, y, 18 * sc, '#8a956a'); } });
      if (k === 2 || k === 4) dustAt(k);
    }
    layer('fg', () => { R(400, 176, 2, 26, '#5a4a3a'); P([[389, 178], [413, 178], [401, 158]], '#c8382c'); P([[392, 176], [410, 176], [401, 162]], '#f4f0e6'); P([[394, 173], [401, 167], [408, 173]], '#2a2824'); grass(0, W, 214, 70, '#a68a52', 8, 7); });
    finish('#ff9a50', 0.12);
  };

  /* ---- Pedal to the Metal: flat out to the canyon, a ramp at the lip, the road straight on to the horizon ---- */
  PEEK['pedal-to-the-metal'] = () => { HZ = '#efe0c6';
    const near = spline([[236, 240, 34], [240, 200, 22], [243, 164, 14]], 6), far = spline([[244, 120, 9], [246, 108, 5], [248, 96, 1.2]], 6), rim = (x) => 160 + Math.sin(x * 0.03) * 3 + Math.sin(x * 0.11) * 1.5, frim = (x) => 120 + Math.sin(x * 0.025 + 1) * 2;
    layer('bg', () => {
      sky(['#8fbcd8', '#c4dbe2', '#f0e2c8'], 100);
      [[60, 30, 50], [170, 22, 34], [380, 34, 60], [460, 20, 30]].forEach(([x, h, w], i) => { const c = hz('#b8704a', 0.5); P([[x - w, 98], [x - w * 0.7, 98 - h], [x + w * 0.65, 98 - h], [x + w, 98]], c); P([[x + w * 0.1, 98 - h], [x + w * 0.65, 98 - h], [x + w, 98], [x + w * 0.2, 98]], sh(c, 0.85)); R(x - w * 0.7, 98 - h, w * 1.35, 2, hz('#d89a6a', 0.5)); });
      R(0, 96, W, H, '#d2b080'); facets(96, H, '#d2b080', 4, 30, 0.07);
      // the canyon: the far wall's strata, the river glinting at the bottom
      const fr = [], nr = []; for (let x = -10; x <= W + 10; x += 6) { fr.push([x, frim(x)]); nr.push([x, rim(x)]); }
      P([...fr, ...nr.slice().reverse()], '#6a3a28'); clip([...fr, ...nr.slice().reverse()], () => { for (let k = 0; k < 10; k++) { const y = 120 + k * 3.4; P([...fr.map(([x]) => [x, y + Math.sin(x * 0.05 + k) * 1.2]), ...fr.slice().reverse().map(([x]) => [x, y + 3.4 + Math.sin(x * 0.05 + k) * 1.2])], sh(['#c86a40', '#b85a38', '#d88a58', '#a84a30'][k % 4], 1 - k * 0.04)); }
        g.fillStyle = vg(146, 162, [rgba('#2a1208', 0), rgba('#2a1208', 0.6)]); g.fillRect(0, 140, W, 24); L(nr.map(([x, y]) => [x, y - 3]), '#5a8a9a', 1.6); for (let x = 0; x < W; x += 22) P([[x, frim(x) + 4], [x + 6, frim(x) + 18], [x + 2, frim(x) + 22]], rgba('#3a1a10', 0.3)); });
      L(fr, '#e0b888', 1.2); L(nr, '#8a5a38', 2);
      road(far, '#7f7a73', '#c8b090', { dash: rgba('#f4f0e6', 0.8) }); road(near, '#cbb08a', '#a88a60');
      // the ramp at the lip, its chevrons
      P([[229, 170], [257, 170], [253, 158], [233, 158]], '#d8c4a0'); P([[233, 158], [253, 158], [251, 154], [235, 154]], '#efe2c6'); for (let k = 0; k < 4; k++) R(234 + k * 4.6, 165, 2.3, 3, k % 2 ? '#f4f0e6' : '#c8382c');
      [[206, 172, -1], [278, 172, 1]].forEach(([x, y]) => { R(x, y - 10, 1.4, 10, '#4a4038'); R(x - 6, y - 14, 13, 5, '#f4f0e6'); for (let k = 0; k < 3; k++) P([[x - 5 + k * 4, y - 13.5], [x - 3 + k * 4, y - 11.5], [x - 5 + k * 4, y - 9.5], [x - 4 + k * 4, y - 9.5], [x - 2 + k * 4, y - 11.5], [x - 4 + k * 4, y - 13.5]], '#c8382c'); });
      scatter(90, 150, 236, 150, [near], (x, y, sc, i) => { if (y < rim(x) + 6) return; const r = rnd(i, 151); if (r < 0.4) rock(x, y, 6 * sc, '#c09a70'); else if (r < 0.7) bush(x, y, 5 * sc, '#9a9a5a'); else for (let k = 0; k < 6; k++) P([[x, y], [x + Math.cos(-0.3 - k * 0.5) * 9 * sc, y + Math.sin(-0.3 - k * 0.5) * 9 * sc], [x + 1, y]], '#7a8a5a'); }, 6);
      scatter(40, 100, 126, 160, [far], (x, y, sc) => bush(x, y, 4 * sc, hz('#9a9a5a', 0.3)), 4);
    });
    crowd(150, 210, rim(180) + 4, 10, 3, { wave: 0.9 }); crowd(282, 350, rim(310) + 4, 10, 5, { wave: 0.9 }); crowd(180, 226, frim(200) - 1, 6, 7, { wave: 0.7 }); crowd(266, 320, frim(290) - 1, 6, 9, { wave: 0.7 });
    // gravel and dust: off the lip, onto the landing
    const u = wrap(T, 2.6) / 2.6; for (let i = 0; i < 24; i++) { const v = clamp(u * 1.6 - rnd(i, 1) * 0.5, 0, 1); if (v <= 0 || v >= 1) continue; C(243 + (rnd(i, 2) - 0.5) * 16 + v * 2, 154 - v * 34 - Math.sin(v * Math.PI) * 30 + (rnd(i, 3) - 0.5) * 6, 0.9, '#8a6a48'); }
    if (u > 0.3) { const v = (u - 0.3) / 0.7; dust(246, 118, 6 + v * 16, '#ecdcc0', 0.5 * (1 - v)); } dust(243, 156, 5 + u * 12, '#ecdcc0', 0.4 * (1 - u));
    alpha(0.25, () => { for (let k = 0; k < 4; k++) L(Array.from({ length: 25 }, (_, i) => [i * 20, 100 + k * 3 + Math.sin(i * 1.3 + T * 6 + k) * 0.6]), '#ffffff', 0.6); });
    finish(null);
  };

  /* ---- Harbour Gymkhana: the docks at night, container stacks, cranes and the container ramp over the basin ---- */
  PEEK['harbour-gymkhana'] = () => { HZ = '#1e2433';
    const CC = ['#b8382c', '#2f6fb0', '#d8a23c', '#3d6b52', '#8a4a2c', '#e8e2d6', '#4a7aa0'];
    const lights = [[60, 150], [196, 104], [330, 104], [420, 150], [130, 104]];
    layer('bg', () => {
      sky(['#070b16', '#121a2e', '#3a3040'], 104); add(() => glow(240, 104, 220, '#ff9a50', 0.12));
      for (let i = 0; i < 26; i++) { const x = i * 19 + rnd(i, 1) * 6, h = 10 + rnd(i, 2) * 26; R(x, 104 - h, 16, h, '#141a26'); for (let k = 0; k < 18; k++) if (rnd(i * 31 + k, 3) < 0.35) R(x + 2 + (k % 4) * 3.4, 104 - h + 3 + Math.floor(k / 4) * 4, 1.4, 1.6, '#ffd890'); }
      // gantry cranes over the far quay
      [[90, 1], [300, 1], [400, -1]].forEach(([x, s]) => { L([[x - 10, 112], [x - 6, 54]], '#5a5048', 2); L([[x + 10, 112], [x + 6, 54]], '#5a5048', 2); R(x - 30 * s - (s < 0 ? 0 : 0), 54, 64, 3, '#6a5a4a'); L([[x - 6, 54], [x, 40], [x + 6, 54]], '#5a5048', 1.2); L([[x, 40], [x + s * 34, 55]], '#5a5048', 0.8); R(x - 4, 58, 8, 6, '#3a3434'); });
      R(0, 104, W, 12, '#2a2c30');
      for (let i = 0; i < 24; i++) { const x = rnd(i, 5) * W, l = Math.floor(rnd(i, 6) * 3); box(x, 114 - l * 4, 16, 4, 6, sh(CC[i % 7], 0.55), { ribs: 6 }); }
      water(116, 158, '#141c2a', '#1c2636');
      // the ship along the far side
      P([[330, 118], [470, 118], [464, 128], [336, 128]], '#2a2e36'); box(420, 118, 26, 14, 8, '#3a3e46'); for (let k = 0; k < 6; k++) R(424 + k * 4, 108, 2, 2, '#ffe0a0');
      // the near quay: tarmac, the ramp, stacks
      R(0, 156, W, H, '#33363a'); facets(158, H, '#33363a', 6, 30, 0.08); R(0, 155, W, 3, '#5a5a5c');
      P([[206, 160], [262, 160], [258, 146], [212, 146]], sh('#b8382c', 0.7)); for (let k = 1; k < 10; k++) L([[206 + k * 5.6, 160], [212 + k * 5, 146]], sh('#b8382c', 0.55), 0.6); P([[212, 146], [258, 146], [254, 143], [216, 143]], sh('#b8382c', 0.85));
      P([[218, 124], [252, 124], [250, 118], [220, 118]], sh('#2f6fb0', 0.7));
      [[-10, 0], [60, 1], [400, 2], [440, 3]].forEach(([x, k]) => { for (let l = 0; l < 3; l++) box(x, 200 - l * 18, 50, 18, 18, sh(CC[(k + l) % 7], 0.6), { ribs: 10 }); });
      [[150, 190], [330, 190], [170, 172], [300, 172]].forEach(([x, y], k) => { for (let j = 0; j < 3; j++) E(x, y - j * 2.2, 4, 1.6, j % 2 ? '#e8e8e4' : '#1a1a1a'); });
    });
    // lamp pools and their reflections in the basin
    add(() => lights.forEach(([x, y]) => { glow(x, y + 30, 70, '#ffa040', 0.3); glow(x, y - 30, 16, '#ffd090', 0.9); }));
    lights.forEach(([x, y]) => { R(x - 0.6, y - 30, 1.2, 30, '#4a4a4c'); });
    for (let i = 0; i < 40; i++) { const x = rnd(i, 7) * W, y = 120 + rnd(i, 8) * 34, a = 0.3 + 0.3 * Math.sin(T * 3 + i); R(x + Math.sin(T * 2 + i) * 2, y, 6 + rnd(i, 9) * 10, 0.8, rgba('#ffc070', a)); }
    [[87, 40], [297, 40], [397, 40]].forEach(([x, y], k) => { if (wrap(T + k * 0.4, 1.2) < 0.6) add(() => glow(x + 3, y, 8, '#ff2a1a', 0.9)); });
    finish(null);
  };

  /* ---- Olive Terraces: stone-walled terraces of olive trees, a narrow lane winding between them, goats ---- */
  const goat = (x, y, s, c, i) => { const b = Math.sin(T * 2 + i) * s * 0.1; E(x, y - s * 0.7, s * 0.7, s * 0.35, c); R(x - s * 0.5, y - s * 0.5, s * 0.12, s * 0.5, sh(c, 0.7)); R(x + s * 0.4, y - s * 0.5, s * 0.12, s * 0.5, sh(c, 0.7));
    E(x + s * 0.75, y - s * 0.95 + b, s * 0.22, s * 0.16, c); L([[x + s * 0.7, y - s * 1.05 + b], [x + s * 0.6, y - s * 1.3 + b]], '#5a4a3a', 0.6); };
  PEEK['olive-terraces'] = () => { HZ = '#ece2cc';
    const pts = spline([[250, 240, 22], [170, 204, 14], [300, 174, 10], [210, 150, 7], [280, 132, 5], [240, 118, 3], [260, 110, 2]], 7);
    const terr = (k) => 112 + k * (8 + k * 2.2);
    layer('bg', () => {
      sky(['#a8c8da', '#d4e0e2', '#f0e8d4'], 110); ridge(104, 30, 2, hz('#a09070', 0.5), 0.8, 18); sun(400, 50, 12, '#fffaf0', 0.4);
      R(0, 110, W, H, '#bda874');
      for (let k = 0; k < 9; k++) { const y = terr(k), p = ridgePts(y, 3 + k * 0.5, k + 3, 2, 18), h = 3 + k * 1.5;
        P([[-20, H + 2], ...p, [W + 20, H + 2]], ['#b8a470', '#c2ac78'][k % 2]); P([...p, ...p.slice().reverse().map(([x, yy]) => [x, yy - h])], '#bcae96'); L(p.map(([x, yy]) => [x, yy - h]), '#d8ccb4', 1); L(p.map(([x, yy]) => [x, yy + 1]), rgba('#5a4a30', 0.3), 1.5);
        for (let x = rnd(k, 3) * 6; x < W; x += 3 + k * 0.6) R(x, ridgeY(p, x) - h * (0.3 + rnd(x, k) * 0.5), 2 + k * 0.4, 0.6, rgba('#6a5a48', 0.6));
        for (let x = rnd(k, 4) * 20; x < W; x += 14 + k * 6) { const y2 = ridgeY(p, x) - h - 1; if (!clearOf(pts, x, y2, 4 + k)) continue; olive(x, y2, 10 + k * 3.6, ['#8a956a', '#7c885e', '#97a07a'][(x | 0) % 3]); } }
      road(pts, '#dccaa2', '#a89a84'); const [a, b] = sides(pts, 1.3); L(a, '#a89a84', 1.4, [2, 1]); L(b, '#a89a84', 1.4, [2, 1]);
      house(330, 128, 22, 12, '#eee4d0', '#b0583a', { d: 14, win: '#5a4a3a', chimney: true }); cypress(320, 130, 30, '#5f6c4e'); cypress(366, 126, 26, '#566348');
    });
    [[120, 190, '#f2eee4'], [146, 194, '#6a5040'], [134, 200, '#e8e2d6'], [384, 176, '#f2eee4'], [404, 182, '#3a3230']].forEach(([x, y, c], i) => goat(x + Math.sin(T * 0.4 + i) * 3, y, scale(y) * 9, c, i));
    for (let k = 0; k < 3; k++) { const x = 60 + k * 120 + Math.sin(T * 1.3 + k) * 20, y = 150 + Math.cos(T * 1.7 + k) * 14; const f = Math.abs(Math.sin(T * 14 + k)); P([[x, y], [x - 3, y - 2 * f], [x - 3, y + 1]], '#f2d060'); P([[x, y], [x + 3, y - 2 * f], [x + 3, y + 1]], '#f2d060'); }
    finish(null);
  };

  const smoke = (x, y, n, c, a, sp = 0.25, drift = 30, rise = 60, sz = 10, seed = 0) => { for (let j = 0; j < n; j++) { const u = (T * sp + j / n + seed * 0.37) % 1; C(x + u * drift + Math.sin(u * 5 + j + seed) * 3, y - u * rise, 2 + u * sz, rgba(c, a * (1 - u))); } };
  const jet = (x, y, s, c = '#6a737c', dir = 1) => { g.save(); g.translate(x, y); g.scale(dir, 1);
    P([[s * 1.2, 0], [s * 0.6, -s * 0.12], [-s * 0.9, -s * 0.12], [-s * 1.1, 0.05 * s], [s * 0.6, s * 0.1]], c); P([[-s * 0.2, -s * 0.02], [-s * 0.75, s * 0.34], [-s * 0.95, s * 0.34], [-s * 0.55, -s * 0.02]], sh(c, 0.8));
    P([[-s * 0.6, -s * 0.1], [-s * 0.95, -s * 0.5], [-s * 1.08, -s * 0.5], [-s * 0.95, -s * 0.1]], sh(c, 0.9)); P([[s * 0.55, -s * 0.11], [s * 0.3, -s * 0.24], [s * 0.1, -s * 0.12]], '#2c3a44'); g.restore(); };
  const lattice = (x0, y0, x1, y1, w, c) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7)), dx = (x1 - x0) / n, dy = (y1 - y0) / n; L([[x0 - w, y0], [x1 - w * 0.5, y1]], c, 1); L([[x0 + w, y0], [x1 + w * 0.5, y1]], c, 1); for (let k = 0; k < n; k++) { const f = 1 - (k / n) * 0.5; L([[x0 + dx * k - w * f, y0 + dy * k], [x0 + dx * (k + 1) + w * f * 0.9, y0 + dy * (k + 1)]], c, 0.5); } };

  /* ---- Iron Works: sheds and stacks at golden hour, a ramp onto a roof, a freight train, the foundry's sparks ---- */
  const shed = (x, y, w, h, n, c, glass = '#8aa4b0') => { R(x, y - h, w, h, c); R(x, y - h, w, 2, sh(c, 0.85)); const tw = w / n; for (let k = 0; k < n; k++) { P([[x + k * tw, y - h], [x + k * tw, y - h - tw * 0.55], [x + (k + 1) * tw, y - h]], sh(c, 0.92)); P([[x + k * tw, y - h], [x + k * tw, y - h - tw * 0.55], [x + k * tw + tw * 0.2, y - h - tw * 0.45]], glass); }
    for (let k = 0; k < Math.floor(w / 14); k++) R(x + 4 + k * 14, y - h * 0.7, 8, h * 0.3, sh(c, 0.7)); };
  PEEK['iron-works'] = () => { HZ = '#ecc8a4'; const ty = (x) => 176 + x * 0.012, stacks = [[64, 26], [86, 34], [352, 22]];
    layer('bg', () => {
      sky(['#d48a64', '#eab48a', '#f6d4ae'], 128); sun(410, 82, 15, '#fff0c8', 0.6);
      for (let i = 0; i < 16; i++) { const x = i * 32 + rnd(i, 1) * 10, h = 10 + rnd(i, 2) * 20; R(x, 112 - h, 26, h, hz('#8a7466', 0.55)); }
      [[300, 1], [440, -1]].forEach(([x, s]) => { L([[x - 6, 112], [x - 2, 60]], hz('#5a4a44', 0.5), 1.4); L([[x + 6, 112], [x + 2, 60]], hz('#5a4a44', 0.5), 1.4); L([[x - 30 * s, 62], [x + 40 * s, 62]], hz('#5a4a44', 0.5), 2); });
      R(0, 110, W, H, '#a8a294'); facets(110, H, '#a8a294', 5, 28, 0.07);
      stacks.forEach(([x, y]) => { P([[x - 5, 132], [x - 3.5, y], [x + 3.5, y], [x + 5, 132]], '#8c5a44'); R(x - 3.5, y, 7, 4, '#d8d0c4'); R(x - 3.5, y + 8, 7, 3, '#d8d0c4'); R(x, y, 3.5, 100, rgba('#000000', 0.12)); });
      shed(20, 140, 110, 22, 6, '#9d998d'); [[380, 6], [404, 7], [428, 6], [452, 7]].forEach(([x, r]) => cyl(x, 140, r * 1.6, 42, '#c8c2b4')); L([[372, 98], [470, 98]], '#8a8478', 1.2);
      cyl(320, 142, 16, 16, '#b8b2a4'); cyl(346, 144, 12, 12, '#c4beb0');
      // the works road: up a ramp onto the long roof, across, off its end
      box(150, 168, 120, 34, 30, '#8f8a7e', { top: '#6a6862' }); for (let k = 0; k < 7; k++) R(156 + k * 16, 148, 9, 8, '#5a6a72'); R(208, 148, 24, 20, '#2a2220');
      P([[96, 196], [124, 196], [168, 134], [150, 134]], '#7a7670'); P([[96, 196], [124, 196], [124, 199], [96, 199]], '#5a5650'); L([[110, 196], [159, 134]], rgba('#f4f0e6', 0.8), 1, [4, 4]);
      L([[166, 132], [270, 132], [296, 120]], rgba('#f4f0e6', 0.7), 1, [4, 4]); for (let k = 0; k < 3; k++) R(160 + k * 34, 140, 18, 3, '#e3b23c');
      // the pipeline over its trench
      L([[-10, 156], [60, 154], [300, 158], [490, 152]], '#7a6a5e', 4.5); L([[-10, 155], [60, 153], [300, 157], [490, 151]], '#a89888', 1.2); for (let x = 10; x < W; x += 40) R(x, 156, 2, 8, '#5a4e46');
      P([[-10, ty(-10) - 4], [490, ty(490) - 4], [490, ty(490) + 6], [-10, ty(-10) + 6]], '#8a8478'); for (let x = -10; x < 490; x += 5) R(x, ty(x) - 2, 2.4, 6, '#5a4a3a'); L([[-10, ty(-10)], [490, ty(490)]], '#4a4a4e', 1.2); L([[-10, ty(-10) + 3], [490, ty(490) + 3]], '#4a4a4e', 1.2);
      R(0, 194, W, 30, '#8c867a'); facets(194, H, '#8c867a', 9, 26, 0.08); for (let k = 0; k < 8; k++) box(10 + k * 58 + rnd(k, 3) * 10, 214 - (k % 2) * 4, 20, 3, 14, '#6a6a6e');
    });
    stacks.forEach(([x, y], k) => smoke(x, y - 2, 10, '#c8beb8', 0.45, 0.12, 60, 70, 14, k));
    add(() => { glow(220, 158, 40, '#ff9a40', 0.5); }); R(208, 148, 24, 20, rgba('#ff8a30', 0.35 + 0.15 * Math.sin(T * 9)));
    for (let i = 0; i < 40; i++) { const u = (T * 1.2 + rnd(i, 1)) % 1, a = -Math.PI / 2 + (rnd(i, 2) - 0.5) * 1.6, v = 30 + rnd(i, 3) * 40; add(() => C(220 + Math.cos(a) * v * u, 160 + Math.sin(a) * v * u + 60 * u * u, 0.8, rgba('#ffc060', 1 - u))); }
    if (wrap(T, 1.7) < 0.12) add(() => glow(300, 132, 16, '#d0e8ff', 0.9));
    // the freight train
    const u = wrap(T, 7) / 7, tx = W + 40 - u * (W + 600);
    for (let k = 0; k < 7; k++) { const x = tx + k * 64, y = ty(x) - 3; if (x > W + 70 || x < -70) continue;
      if (!k) { R(x, y - 18, 60, 16, '#e3b23c'); R(x + 2, y - 26, 16, 8, '#e3b23c'); R(x + 4, y - 24, 10, 4, '#2c3a44'); R(x, y - 8, 60, 2, '#2a2a2c'); }
      else if (k % 3 === 1) { E(x + 30, y - 10, 29, 7, '#3a4a5a'); R(x + 2, y - 10, 56, 8, '#3a4a5a'); R(x + 2, y - 8, 56, 2, '#2a3440'); }
      else if (k % 3 === 2) { R(x, y - 19, 60, 17, '#8a4a2c'); for (let r = 1; r < 8; r++) R(x + r * 7.5, y - 19, 0.6, 17, '#6a3a22'); }
      else { box(x + 2, y - 4, 26, 14, 0, '#2f6fb0', { ribs: 6 }); box(x + 31, y - 4, 26, 14, 0, '#c8382c', { ribs: 6 }); R(x, y - 4, 60, 2, '#3a3a3c'); }
      R(x + 6, y - 2, 48, 3, '#1a1a1c'); }
    finish('#ff9a50', 0.1);
  };

  /* ---- Carrier Run: the carrier at sea, a jet off the catapult and over the ski-jump bow, a pair low overhead, the jetty ramp ---- */
  PEEK['carrier-run'] = () => { HZ = '#e4ebee';
    layer('bg', () => {
      sky(['#80b8da', '#bcd8e6', '#e6eeec'], 100); clouds(5, 16, 50, 14, '#ffffff', 0, 4);
      water(96, H, '#3a7aa2', '#5a9cbc'); P([[380, 98], [430, 98], [426, 101], [384, 101]], hz('#6a737c', 0.4)); R(400, 92, 6, 6, hz('#6a737c', 0.4));
      // the carrier: hull, flight deck, island, ski-jump bow, parked jets
      P([[66, 146], [392, 146], [424, 124], [56, 126]], '#5e666e'); P([[66, 146], [392, 146], [400, 140], [62, 138]], '#4a5058'); L([[64, 146], [394, 146]], rgba('#ffffff', 0.6), 1.5);
      P([[52, 126], [424, 126], [440, 114], [88, 112]], '#7e868e'); P([[424, 126], [440, 114], [452, 104], [436, 118]], '#8e969e');
      L([[90, 120], [430, 118]], rgba('#ffffff', 0.8), 0.8, [5, 4]); L([[120, 124], [300, 113]], rgba('#e3b23c', 0.9), 0.8); for (let k = 0; k < 4; k++) L([[150 + k * 10, 124], [158 + k * 10, 113]], rgba('#ffffff', 0.5), 0.5);
      box(300, 114, 20, 24, 9, '#8a929a'); R(302, 96, 16, 3, '#2c3a44'); L([[312, 90], [312, 74]], '#5a6268', 1.2); L([[306, 78], [318, 78]], '#5a6268', 1); R(320, 104, 6, 3, '#4a5258');
      [[96, 120], [120, 121], [144, 122], [250, 116], [274, 117], [356, 120], [380, 121]].forEach(([x, y]) => jet(x, y, 10, '#7a838c'));
      // the shore: a quay, a crane, and the jetty ramp climbing to the deck
      P([[-10, 186], [180, 176], [300, 182], [490, 178], [490, H + 2], [-10, H + 2]], '#a8a294'); facets(176, H, '#a8a294', 6, 26, 0.07); L([[-10, 186], [180, 176], [300, 182], [490, 178]], '#d8d4c8', 2);
      P([[150, 218], [200, 218], [240, 132], [228, 132]], '#8a8478'); P([[200, 218], [204, 218], [242, 132], [240, 132]], '#6a6662'); L([[175, 218], [234, 132]], rgba('#f4f0e6', 0.9), 1, [4, 4]);
      for (let k = 0; k < 5; k++) { const v = k / 5, x = 154 + v * 76, y = 206 - v * 76; R(x + 30 * (1 - v), y + 6, 2.2, 182 - y + 4 * (1 - v), '#5a5650'); }
      L([[40, 186], [60, 110]], '#e3b23c', 3); L([[60, 110], [130, 110]], '#e3b23c', 2.4); L([[60, 110], [40, 120]], '#e3b23c', 1); L([[110, 110], [110, 150]], '#3a3632', 0.6); R(104, 150, 12, 7, '#c8382c');
      [[340, 206], [380, 206], [380, 192], [420, 202]].forEach(([x, y], k) => box(x, y, 30, 12, 12, ['#2f6fb0', '#c8382c', '#3d6b52', '#e3b23c'][k], { ribs: 6 }));
      for (let x = 20; x < 300; x += 28) { E(x, 192 - x * 0.02, 2.2, 1, '#2a2a2c'); R(x - 1.2, 190 - x * 0.02, 2.4, 2, '#2a2a2c'); }
    });
    // a jet off the catapult: steam, the run down the deck, up off the bow
    const u = wrap(T, 4.2) / 4.2;
    if (u < 0.55) { const v = u / 0.55, x = 150 + v * v * 290, y = 122 - v * v * 9 - (x > 424 ? (x - 424) * 0.9 : 0); for (let j = 0; j < 8; j++) { const w = clamp(v * 1.5 - j * 0.08, 0, 1); C(150 + j * 10 * v, 121 - j * 0.5 - w * 6, 2 + w * 6, rgba('#ffffff', 0.5 * (1 - w))); } add(() => glow(x - 8, y, 6, '#ffb060', 0.8)); jet(x, y, 11, '#6a737c'); }
    else { const v = (u - 0.55) / 0.45, x = 440 + v * 260, y = 104 - v * 70; add(() => glow(x - 9, y + 3, 6, '#ffb060', 0.7)); g.save(); g.translate(x, y); g.rotate(-0.25); jet(0, 0, 11, '#6a737c'); g.restore(); }
    // a pair low overhead, contrails behind
    const p = wrap(T + 1.5, 5.5) / 5.5, jx = -120 + p * (W + 260); for (const [ox, oy] of [[0, 0], [-22, 10]]) { L([[jx + ox - 160, 40 + oy], [jx + ox - 14, 40 + oy]], rgba('#ffffff', 0.5), 1.4); jet(jx + ox, 40 + oy, 10, '#5a636c'); }
    for (let k = 0; k < 6; k++) { const y = 147 + (k % 3); R(wrap(70 + k * 60 + T * 8, 330) + 66, y, 12, 1, rgba('#ffffff', 0.6)); }
    glints(40, 100, 170, 5); for (let k = 0; k < 3; k++) bird(wrap(k * 140 + T * 12, W + 40) - 20, 150 + k * 6, 2.6, '#f4f4f0', k);
    finish(null);
  };

  /* ---- Everglades: a swamp at golden hour. Tea-dark water to the horizon, cypress domes, a causeway on a bridge over the airboat channel, a gator basking with its jaws open, another swimming at you ---- */
  const baldCypress = (x, y, h) => { P([[x - h * 0.08, y], [x - h * 0.025, y - h * 0.3], [x - h * 0.02, y - h * 0.8], [x + h * 0.02, y - h * 0.8], [x + h * 0.03, y - h * 0.3], [x + h * 0.09, y]], '#8a7a66');
    for (let k = 0; k < 4; k++) { const yy = y - h * (0.55 + k * 0.12), w = h * (0.3 - k * 0.05); gem(x + (rnd(k, x) - 0.5) * h * 0.1, yy, w, ['#6f7f4c', '#7c8a52', '#66764a'][k % 3], w * 0.4); for (let j = 0; j < 4; j++) L([[x - w * 0.8 + j * w * 0.5, yy + w * 0.2], [x - w * 0.8 + j * w * 0.5 + Math.sin(T + j) * 0.6, yy + w * 0.2 + h * 0.12 * rnd(j, k + x)]], rgba('#b8b8a4', 0.8), 0.8); } };
  const mangrove = (x, y, h) => { // a clump on arching prop roots, standing in the water
    for (let k = 0; k < 8; k++) { const u = (k - 3.5) / 3.5, rx = x + u * h * 0.42; L([[x + u * h * 0.06, y - h * 0.4], [x + u * h * 0.3, y - h * 0.3], [rx, y]], '#5e4c3a', 1.2); E(rx, y + 0.5, 2.4, 0.7, rgba('#f4e6c8', 0.25)); }
    L([[x, y - h * 0.38], [x - h * 0.04, y - h * 0.7]], '#5e4c3a', 2.2);
    for (let k = 0; k < 7; k++) gem(x + (rnd(k, x) - 0.5) * h * 0.8, y - h * 0.72 - rnd(k, x + 1) * h * 0.22, h * (0.16 + rnd(k, x + 2) * 0.08), ['#3c5630', '#4a6638', '#33492b'][k % 3], h * 0.12); };
  const sawgrass = (x, y, w, i) => { // a low island of sawgrass, its stems in the light
    P([[x - w, y], [x - w * 0.7, y - w * 0.09], [x, y - w * 0.12], [x + w * 0.8, y - w * 0.07], [x + w, y]], '#8e8650'); E(x, y + 0.6, w, w * 0.04, rgba('#1a1c14', 0.35));
    for (let k = 0; k < w * 1.6; k++) { const sx = x - w * 0.95 + rnd(k, i) * w * 1.9, sh0 = (2 + rnd(k, i + 1) * 4) * (w / 30); L([[sx, y - w * 0.03], [sx + (rnd(k, i + 2) - 0.4) * 2, y - w * 0.03 - sh0]], ['#c8b46a', '#a69a52', '#d8c47c'][k % 3], 0.6); } };
  const lily = (x, y, r, flower) => { g.fillStyle = '#4e6e34'; g.beginPath(); g.ellipse(x, y, r, r * 0.32, 0, 0.25, TAU - 0.05); g.lineTo(x, y); g.fill(); E(x - r * 0.15, y - r * 0.06, r * 0.6, r * 0.14, rgba('#a8c070', 0.35));
    if (flower) { for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; E(x + Math.cos(a) * r * 0.22, y - r * 0.2 - Math.sin(a) * r * 0.12, r * 0.16, r * 0.08, '#f2b8c8', a); } C(x, y - r * 0.24, r * 0.08, '#f2d060'); } };
  const egret = (x, y, s) => { L([[x, y], [x, y - s * 0.6]], '#2a2824', 0.5); E(x, y - s * 0.8, s * 0.35, s * 0.2, '#f6f6f2'); L([[x + s * 0.25, y - s * 0.85], [x + s * 0.35, y - s * 1.3], [x + s * 0.5, y - s * 1.35]], '#f6f6f2', s * 0.12); L([[x + s * 0.5, y - s * 1.35], [x + s * 0.75, y - s * 1.3]], '#e3b23c', 0.5); };
  const airboat = (x, y, s, dir) => { g.save(); g.translate(x, y); g.scale(dir, 1); for (let j = 0; j < 10; j++) C(-s * 1.2 - j * s * 0.5, -s * 0.1 + rnd(j, 1) * s * 0.2 - j * s * 0.04, s * (0.15 + j * 0.06), rgba('#ffffff', 0.55 - j * 0.05));
    P([[-s, 0], [s * 1.1, 0], [s * 0.9, s * 0.22], [-s * 0.9, s * 0.22]], '#e8e2d6'); R(-s, -s * 0.06, s * 2.1, s * 0.08, '#2f6fb0'); R(-s * 0.1, -s * 0.5, s * 0.2, s * 0.44, '#3a3a3c'); C(-s * 0.05, -s * 0.62, s * 0.1, '#e8c4a4');
    g.strokeStyle = '#3a3a3c'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(-s * 0.75, -s * 0.55, s * 0.12, s * 0.55, 0, 0, TAU); g.stroke(); E(-s * 0.75, -s * 0.55, s * 0.08, s * 0.5, rgba('#5a5a5a', 0.35)); g.restore(); };
  // a gator swimming: only its snout, eyes and the ridge of its back above the water, a V of wake behind (s 1: about 30 wide)
  const gatorSwim = (x, y, s, dir = 1, blink = 0) => { g.save(); g.translate(x, y); g.scale(dir * s, s);
    for (let k = 0; k < 4; k++) { const r = 8 + k * 9 + wrap(T * 5, 9); L([[-r * 1.7, -r * 0.3], [12, 0], [-r * 1.7, r * 0.3]], rgba('#f4e6c8', Math.max(0, 0.34 - k * 0.08)), 0.7); }
    E(-12, 1.6, 30, 3.6, rgba('#141a12', 0.5)); // its body under the water
    for (let k = 0; k < 7; k++) P([[-12 - k * 5, 0], [-10 - k * 5, -1.9 + k * 0.18], [-8 - k * 5, 0]], '#38422c');
    E(-4, -1.4, 8, 2.4, '#44503a'); P([[-2, 0], [0, -3], [22, -2.4], [30, -1.3], [31.5, 0]], '#4c5a3a'); L([[1, -3.1], [22, -2.5], [30, -1.4]], rgba('#e8d8a0', 0.55), 0.5);
    E(28.4, -2, 2.2, 1.5, '#55633f'); C(29, -2.6, 0.45, '#141410');
    E(3, -4, 4, 3, '#4a5638'); E(3.6, -4.8, 2.4, Math.max(0.1, 1.5 * (1 - blink)), '#e8bc36'); R(3.3, -5.7 + 1.5 * blink, 0.6, Math.max(0, 1.8 * (1 - blink)), '#141410');
    L([[-4, 0.3], [31.5, 0.3]], rgba('#f4e6c8', 0.55), 0.6); E(10, 2.4, 20, 1.2, rgba('#141a12', 0.45));
    g.restore(); };
  // a gator basking on a mud bank, side on, jaws opening (open 0..1; s 1: about 90 long)
  const gatorBask = (x, y, s, dir = 1, open = 0) => { g.save(); g.translate(x, y); g.scale(dir * s, s);
    E(-8, 1, 56, 3.2, rgba('#1e1a12', 0.35));
    const tw = Math.sin(T * 0.7) * 2; P([[-14, -7], [-38, -5], [-58, -1 + tw], [-64, 0 + tw * 1.2], [-40, 0.6], [-14, 0]], '#46523a');
    for (let k = 0; k < 9; k++) { const xx = -17 - k * 5, yy = -6.6 + k * 0.62 + tw * (k / 9) * 0.8, hh = 2.6 - k * 0.24; P([[xx - 1.8, yy + 0.4], [xx, yy - hh], [xx + 1.8, yy + 0.4]], '#353f2b'); }
    P([[-17, -7.4], [-4, -10.6], [12, -10.6], [22, -8.6], [25, -2], [10, 0], [-15, 0]], '#4e5a3e');
    P([[-14, -1.8], [10, -1.2], [24, -2.2], [12, 0], [-13, 0]], '#cbbf8c');
    for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { const xx = -13 + k * 5 + r * 1.5, yy = -10 + r * 2.4 + (k === 0 || k === 6 ? 0.8 : 0); P([[xx - 1.5, yy + 1], [xx, yy - 1.2], [xx + 1.5, yy + 1]], '#3a4430'); }
    L([[-15, -7.6], [-4, -10.8], [12, -10.8], [22, -8.8]], rgba('#e8d8a0', 0.45), 0.6);
    for (const [lx, d] of [[-9, 0], [15, 0.6]]) { P([[lx - 2, -3], [lx - 0.5 + d, 2.6], [lx + 4.5 + d, 3.2], [lx + 3.5 + d, 2], [lx + 3, -3]], '#424d36'); for (let k = 0; k < 3; k++) L([[lx + 2 + d + k * 1.2, 2.8], [lx + 3 + d + k * 1.4, 3.6]], '#2a2a22', 0.4); }
    g.save(); g.translate(23, -5.6);
    P([[0, 1.4], [26, 3.6], [28, 4.8], [0, 5.6]], '#52603e'); P([[1, 1.6], [25, 3.6], [1, 3.4]], '#d4847c'); for (let k = 0; k < 7; k++) P([[3 + k * 3.2, 3.1 + k * 0.08], [4 + k * 3.2, 1.9 + k * 0.08], [5 + k * 3.2, 3.2 + k * 0.08]], '#f2ecd8');
    g.rotate(-open * 0.42);
    P([[0, -4.4], [7, -5.2], [22, -2.8], [29.5, -0.4], [27.5, 1.6], [0, 1.6]], '#56623f'); L([[1, -4.6], [7, -5.4], [22, -3], [29.5, -0.6]], rgba('#e8d8a0', 0.5), 0.5);
    P([[1, 1.6], [27.5, 1.6], [26, 0.4], [1, 0.2]], open > 0.05 ? '#d4847c' : '#56623f'); for (let k = 0; k < 8; k++) P([[2.5 + k * 3.1, 1.4], [3.5 + k * 3.1, 2.9], [4.5 + k * 3.1, 1.4]], '#f2ecd8');
    E(27.6, -1.6, 1.9, 1.2, '#5c6a44'); C(28.2, -2, 0.4, '#141410');
    E(4.4, -5.2, 3.4, 2.4, '#4e5a3e'); E(5, -5.8, 1.9, 1.1, '#e8bc36'); R(4.75, -6.7, 0.5, 1.8, '#141410');
    g.restore(); g.restore(); };
  PEEK['everglades'] = () => { HZ = '#efd2a8';
    const pts = spline([[452, 240, 24], [392, 196, 16], [318, 160, 10], [292, 140, 7], [328, 124, 4.4], [300, 112, 2.6], [282, 106, 1.6]], 6);
    const CH = 138, chY = (x) => CH + Math.sin(x * 0.02) * 1.5; // the airboat channel
    const isl = [[60, 118, 22], [170, 114, 14], [410, 116, 18], [120, 132, 26], [420, 140, 34], [40, 152, 30], [215, 156, 30], [360, 182, 40]];
    layer('bg', () => {
      sky(['#c98a64', '#e8b282', '#f6d6a6'], 106); sun(196, 82, 13, '#fff0cc', 0.7); clouds(4, 18, 54, 16, '#f8d6b8', 0, 9);
      // water to the horizon: the sky in it near, tea-dark below, the sun's path
      R(0, 104, W, H, vg(104, H, ['#d8b48a', '#8a7a58', '#4a4632', '#2c2c20']));
      for (let i = 0; i < 40; i++) { const y = 106 + Math.pow(rnd(i, 21), 1.6) * 100, w = 6 + rnd(i, 22) * 20 * scale(y, 100); R(196 - w / 2 + (rnd(i, 23) - 0.5) * 10 * scale(y, 100), y, w, 0.7, rgba('#ffe8b8', 0.55 - (y - 106) / 220)); }
      // cypress domes on the horizon, and their reflections
      for (let i = 0; i < 46; i++) { const x = rnd(i, 1) * (W + 20) - 10, r = 5 + rnd(i, 3) * 10, c = hz(['#35552f', '#3f6236', '#2f4a2a'][i % 3], 0.3); E(x, 104 - r * 0.35, r, r * 0.55, c); E(x - r * 0.25, 104 - r * 0.6, r * 0.5, r * 0.3, rgba('#c8c070', 0.18)); g.globalAlpha = 0.3; E(x, 105 + r * 0.2, r, r * 0.3, '#1e2c1c'); g.globalAlpha = 1; }
      R(0, 103, W, 2, rgba('#3a4a30', 0.5));
      for (let i = 0; i < 10; i++) { const x = rnd(i, 7) * W; baldCypress(x, 104, 16 + rnd(i, 8) * 10); }
      // sawgrass islands, nearer ones bigger
      isl.forEach(([x, y, w], i) => sawgrass(x, y, w, i + 3));
      // the channel: open water, a lighter band
      L(Array.from({ length: 25 }, (_, k) => [k * 20 - 0, chY(k * 20)]), rgba('#d8c09a', 0.22), 5);
      // the causeway on its embankment, its reflection below
      ribbon(pts.map(([x, y, w]) => [x, y + w * 0.4, w]), rgba('#1c2016', 0.45), 1.5);
      road(pts, '#d8cfb2', '#7a6a4e', { ek: 1.35 }); ribbon(pts, rgba('#8a9a52', 0.6), 1.2); ribbon(pts, '#d8cfb2', 1);
      // trees on the islands and the banks
      [[54, 116, 30], [178, 112, 20], [404, 114, 26], [118, 130, 40], [426, 138, 48], [38, 150, 52], [372, 178, 62]].forEach(([x, y, h], i) => (i % 3 === 1 ? mangrove(x, y, h * 0.9) : baldCypress(x, y, h)));
      [[200, 154, 13], [420, 136, 11], [118, 128, 12], [346, 178, 14]].forEach(([x, y, s]) => egret(x, y, s));
      // the near bank: mud, a mangrove, sawgrass; the sign at the road
      P([[-10, 218], [-10, 196], [40, 192], [120, 196], [190, 204], [230, 218]], '#5a4c36'); P([[-10, 198], [40, 193.5], [120, 197.5], [190, 205], [192, 207], [120, 200], [40, 196], [-10, 201]], '#7a6a4c');
      for (let k = 0; k < 60; k++) { const sx = -8 + rnd(k, 51) * 200, sy = 196 + rnd(k, 52) * 6 + sx * 0.04; if (sx > 30 && sx < 170 && sy < 204) continue; L([[sx, sy], [sx + (rnd(k, 53) - 0.4) * 4, sy - 5 - rnd(k, 54) * 8]], ['#c8b46a', '#a69a52', '#8a9a4a'][k % 3], 0.8); }
      mangrove(14, 200, 90);
      R(402, 190, 2, 22, '#5a5550'); g.save(); g.translate(403, 180); g.rotate(Math.PI / 4); R(-8, -8, 16, 16, '#f2c230'); R(-7, -7, 14, 14, '#2a2824'); R(-6, -6, 12, 12, '#f2c230'); g.restore();
      g.save(); g.translate(397, 181); g.scale(0.11, 0.11); gatorBask(0, 0, 1); g.restore();
      [[250, 200, 8, 1], [270, 208, 6, 0], [236, 212, 7, 0], [300, 214, 9, 1], [214, 196, 5, 0]].forEach(([x, y, r, f]) => lily(x, y, r, f));
    });
    // airboats down the channel; the causeway crosses it on a bridge, so they pass under
    [[0, 1, 9], [0.55, -1, 8]].forEach(([o, d, s]) => { const u = wrap(T * 0.18 + o, 1), x = d > 0 ? -60 + u * (W + 120) : W + 60 - u * (W + 120); airboat(x, chY(x) + 1, s, d); });
    const bx = pts.reduce((b, p) => (Math.abs(p[1] - CH) < Math.abs(b[1] - CH) ? p : b), pts[0]);
    const bp = pts.filter((p) => Math.abs(p[1] - bx[1]) < 7); if (bp.length > 1) { ribbon(bp, '#7a6a4e', 1.35); ribbon(bp, '#d8cfb2', 1); const [a, b] = sides(bp, 1.4); L(a, '#e8e2d2', 0.8); L(b, '#e8e2d2', 0.8); for (const p of [bp[0], bp[bp.length - 1]]) R(p[0] - 0.6, p[1], 1.2, 4, '#4a4238'); }
    // the gators: one swimming at you through the lilies, one basking on the bank with its jaws opening
    const sx = 262 + Math.sin(T * 0.25) * 22, sy = 182 + Math.sin(T * 0.4) * 2; gatorSwim(sx, sy, 1.25, Math.cos(T * 0.25) > 0 ? 1 : -1, wrap(T, 4) < 0.15 ? 1 : 0);
    gatorSwim(300, 150, 0.45, -1, 0);
    gatorBask(104, 206, 1.35, 1, Math.max(0, Math.sin(T * 0.9)) ** 0.6);
    glints(26, 160, 216, 31, '#fff2cc', 200, 480);
    for (let k = 0; k < 3; k++) bird(wrap(k * 160 + T * 10, W + 40) - 20, 46 + k * 10, 4, '#3a3632', k);
    finish('#ff9a50', 0.1);
  };

  /* ---- Florida Keys: the long bridge over turquoise water, a fleet either side firing over the road, splashes, palms on the keys ---- */
  const warship = (x, y, s, c, kind) => { P([[x - s * 1.6, y], [x + s * 1.6, y], [x + s * 1.3, y + s * 0.22], [x - s * 1.4, y + s * 0.22]], c); R(x - s * 1.2, y - s * 0.12, s * 2.2, s * 0.12, sh(c, 1.1));
    if (kind === 'jp') { P([[x - s * 0.15, y - s * 0.12], [x - s * 0.1, y - s * 0.9], [x + s * 0.1, y - s * 0.9], [x + s * 0.25, y - s * 0.12]], sh(c, 0.9)); R(x - s * 0.2, y - s * 0.55, s * 0.5, s * 0.08, sh(c, 0.8)); R(x - s * 0.18, y - s * 0.75, s * 0.4, s * 0.06, sh(c, 0.8)); }
    else { L([[x - s * 0.1, y - s * 0.12], [x - s * 0.1, y - s * 0.85]], sh(c, 0.8), s * 0.06); L([[x + s * 0.5, y - s * 0.12], [x + s * 0.5, y - s * 0.7]], sh(c, 0.8), s * 0.06); R(x - s * 0.3, y - s * 0.35, s * 0.6, s * 0.24, sh(c, 0.9)); }
    R(x + s * 0.3, y - s * 0.32, s * 0.2, s * 0.2, sh(c, 0.85)); R(x - s * 0.9, y - s * 0.2, s * 0.36, s * 0.08, sh(c, 0.7)); R(x + s * 0.9, y - s * 0.2, s * 0.36, s * 0.08, sh(c, 0.7)); };
  PEEK['florida-keys'] = () => { HZ = '#dcefef';
    const bx = (u) => -20 + u * 520, by = (u) => 206 - u * 104, fleetL = [[50, 118, 16], [150, 112, 13], [240, 108, 10], [330, 104, 8]], fleetR = [[290, 186, 22], [400, 168, 18], [470, 204, 24], [190, 210, 20]];
    layer('bg', () => {
      sky(['#5eb0dc', '#a8daec', '#e2f4f2'], 100); clouds(6, 14, 56, 14, '#ffffff', 0, 3);
      water(98, H, '#2f86b0', '#3ab4c2'); for (let i = 0; i < 9; i++) E(rnd(i, 1) * W, 120 + rnd(i, 2) * 90, 30 + rnd(i, 3) * 40, 4 + rnd(i, 4) * 6, rgba('#7ad8d0', 0.35));
      [[420, 104, 40], [30, 102, 30]].forEach(([x, y, w], k) => { E(x, y + 2, w * 1.3, 5, rgba('#8ae0d4', 0.6)); E(x, y, w, 3.5, '#e8dcb4'); for (let j = 0; j < 6; j++) palm(x - w * 0.7 + j * w * 0.28, y, 10 + rnd(j, k) * 6, hz('#4f8a50', 0.2)); });
      // the bridge: piers and their shadows, the deck, the road on it
      for (let k = 0; k <= 26; k++) { const u = k / 26, x = bx(u), y = by(u), s = 1.2 - u * 0.8; R(x - 1.5 * s, y, 3 * s, 10 * s, '#c8c4b8'); E(x + 6 * s, y + 10 * s, 6 * s, 1.5 * s, rgba('#1a5a7a', 0.35)); }
      P([[bx(0), by(0) - 10], [bx(1), by(1) - 2], [bx(1), by(1) + 1], [bx(0), by(0) + 4]], '#d8d4c8'); P([[bx(0), by(0)], [bx(1), by(1)], [bx(1), by(1) + 1.5], [bx(0), by(0) + 4]], '#b0aca0');
      P([[bx(0), by(0) - 9], [bx(1), by(1) - 2], [bx(1), by(1) - 1], [bx(0), by(0) - 2]], '#6f6e6b'); L([[bx(0), by(0) - 5.5], [bx(1), by(1) - 1.5]], rgba('#f2d060', 0.9), 0.7, [5, 5]);
      L([[bx(0), by(0) - 13], [bx(1), by(1) - 3]], '#e8e4dc', 1); L([[bx(0), by(0) - 2], [bx(1), by(1) - 0.5]], '#e8e4dc', 1);
      fleetL.forEach(([x, y, s]) => warship(x, y, s, hz('#7a7f86', 0.3), 'jp')); fleetR.forEach(([x, y, s]) => warship(x, y, s, '#6c747c', 'us'));
    });
    // the battle: muzzle flashes, smoke, shells arcing over the bridge, splashes
    const shot = (f, t0, per, sx, sy, ex, ey, hgt) => { const u = wrap(T + t0, per) / per; if (u < 0.1) add(() => glow(sx, sy, 22, '#ffc070', 1 - u / 0.1)); smoke(sx, sy - 2, 5, '#d8d8d4', 0.5, 0.2, 24, 20, 8, t0);
      if (u < 0.55) { const v = u / 0.55; for (let j = 0; j < 5; j++) { const w = Math.max(0, v - j * 0.025); const px = sx + (ex - sx) * w, py = sy + (ey - sy) * w - Math.sin(w * Math.PI) * hgt; C(px, py, 1.5 - j * 0.22, rgba('#fff2c0', 1 - j * 0.2)); if (!j) add(() => glow(px, py, 6, '#ffb060', 0.6)); } }
      else if (u < 0.95) { const v = (u - 0.55) / 0.4, h = Math.sin(Math.min(1, v * 2.5) * Math.PI * 0.5) * 24 * (1 - v * 0.6); E(ex, ey - h / 2, 4 + v * 4, h / 2 + 1, rgba('#ffffff', 0.85 * (1 - v))); E(ex, ey, 6 + v * 8, 1.5, rgba('#ffffff', 0.6 * (1 - v))); } };
    shot(0, 0, 2.6, 66, 108, 380, 196, 80); shot(0, 0.9, 3.1, 160, 104, 450, 214, 70); shot(0, 1.7, 2.8, 300, 170, 90, 132, 90); shot(0, 0.4, 3.4, 410, 154, 180, 124, 100); shot(0, 1.3, 2.4, 248, 101, 300, 200, 60); shot(0, 2.2, 3, 200, 196, 330, 112, 80);
    glints(50, 100, 214, 6);
    for (let k = 0; k < 3; k++) { const x = wrap(k * 30 + T * 16, W + 80) - 40, y = 64 + k * 5 + Math.sin(T + k) * 2; bird(x, y, 4, '#6a5a4a', k); }
    finish(null);
  };

  /* ---- Frozen Lake: the ploughed ice road at golden hour, fishing huts, the rink, cracks running out, thin ice breaking ---- */
  PEEK['frozen-lake'] = () => { HZ = '#ecd9cf';
    const pts = spline([[220, 240, 30], [246, 196, 20], [236, 160, 13], [270, 134, 8], [300, 118, 5], [320, 108, 2.4]], 6);
    const cracks = [[150, 172, 1], [340, 150, 2], [380, 196, 3]];
    layer('bg', () => {
      sky(['#cf9a8a', '#ebbea8', '#f6dcca'], 108); sun(404, 88, 13, '#fff2d8', 0.65);
      ridge(104, 20, 2, hz('#7a7a8a', 0.5), 0.8, 16); for (let i = 0; i < 120; i++) pine(rnd(i, 1) * W, 104 + rnd(i, 2) * 4, 8 + rnd(i, 3) * 6, hz('#46605a', 0.4), hz('#f4f6f6', 0.3));
      R(0, 106, W, H, '#c4d8e0'); facets(106, H, '#c4d8e0', 3, 34, 0.05); add(() => { g.fillStyle = vg(106, H, [rgba('#ffd0a0', 0.35), rgba('#ffd0a0', 0)]); P([[396, 106], [412, 106], [440, H], [370, H]], g.fillStyle); });
      for (let i = 0; i < 30; i++) { const x = rnd(i, 4) * W, y = 110 + rnd(i, 5) * 100, l = 10 + scale(y) * 30; P([[x, y], [x + l, y - l * 0.08], [x + l * 1.1, y - l * 0.02], [x + l * 0.1, y + l * 0.05]], rgba('#ffffff', 0.6)); }
      // islands, the rink with its lights, the pressure ridge
      [[60, 116, 30], [440, 120, 26]].forEach(([x, y, w], k) => { E(x, y, w, 4, '#e8ecee'); for (let j = 0; j < 7; j++) pine(x - w * 0.7 + j * w * 0.22, y + 1, 12 + rnd(j, k) * 6, '#46605a', '#f4f6f6'); });
      P([[150, 120], [196, 120], [204, 116], [158, 116]], '#f4f8fa'); L([[150, 120], [196, 120], [204, 116], [158, 116], [150, 120]], '#c8382c', 0.6); for (const x of [148, 206]) { R(x, 104, 0.8, 14, '#3a3a3c'); }
      for (let x = -10; x < W; x += 7) { const y = 150 + Math.sin(x * 0.04) * 3 - x * 0.03; if (Math.abs(x - roadAt(pts, y)[0]) < 18) continue; P([[x, y], [x + 3, y - 4 - rnd(x, 1) * 3], [x + 7, y]], rnd(x, 2) < 0.5 ? '#e8f2f6' : '#b8d0dc'); }
      // the ice road: polished ice between snowbanks, marker poles
      road(pts, '#a2c2d0', '#f2f4f4', { ek: 1.35 }); const [a, b] = sides(pts, 1.4); L(a, '#ffffff', 2.4); L(b, '#ffffff', 2.4);
      pts.forEach((p, i) => { if (i % 4 || p[1] < 108) return; const sc = scale(p[1]); for (const q of [a[i], b[i]]) { R(q[0] - 0.5, q[1] - 14 * sc, Math.max(0.8, sc), 14 * sc, '#2a2a2c'); R(q[0] - 0.5, q[1] - 14 * sc, Math.max(0.8, sc), 4 * sc, '#c8382c'); } });
      // fishing camps: huts, holes, a pickup
      [[60, 150, '#c8382c'], [84, 156, '#2f6fb0'], [100, 146, '#e3b23c'], [380, 140, '#3d6b52'], [404, 134, '#c8382c']].forEach(([x, y, c]) => { const s = scale(y); box(x, y, 10 * s, 9 * s, 6 * s, c, { top: '#f4f6f6' }); R(x + 3 * s, y - 6 * s, 3 * s, 6 * s, sh(c, 0.6)); E(x + 16 * s, y + 2, 2 * s, 0.8 * s, '#2a3a44'); });
      box(120, 158, 16, 6, 8, '#5a6a7a', { top: '#4a5a6a' }); R(122, 150, 6, 2, '#2c3a44');
    });
    [[60, 150], [100, 146], [404, 134]].forEach(([x, y], k) => smoke(x + 6, y - 12 * scale(y), 6, '#e8e4e0', 0.5, 0.2, 14, 26, 5, k));
    crowd(130, 150, 152, 7, 4, { wave: 0.2 }); crowd(360, 378, 146, 6, 7, { wave: 0.2 });
    // cracks running out from stress points
    cracks.forEach(([x0, y0, sd], c) => { const grow = clamp((wrap(T + sd * 0.7, 4.5)) / 2.6, 0, 1);
      for (let a = 0; a < 5; a++) { let x = x0, y = y0, d = a * 1.25 + sd; const pts2 = [[x, y]]; for (let s = 0; s < 12 * grow; s++) { d += (rnd(a * 13 + s, sd) - 0.5) * 0.7; x += Math.cos(d) * 6; y += Math.sin(d) * 2.4; pts2.push([x, y]); }
        L(pts2.map(([x, y]) => [x, y + 0.6]), rgba('#ffffff', 0.8), 1.2); L(pts2, '#2a4654', 0.8); } });
    // thin ice at the front: shards bobbing in black water
    { const sp = (x, y) => [x + (rnd(x * 7 + y, 1) - 0.5) * 14, y + (y > 196 && y < 226 ? (rnd(x + y * 3, 2) - 0.5) * 6 : 0)], V = []; for (let r = 0; r < 4; r++) { V.push([]); for (let k = 0; k < 20; k++) V[r].push(sp(k * 27 - 14, 194 + r * 10 + Math.sin(k * 0.9) * 2 + (r ? 0 : rnd(k, 9) * 10 - 4))); }
      P([[-20, H + 2], ...V[0].map(([x, y]) => [x, y + 1]), [W + 20, H + 2]], '#1e3440'); for (let r = 0; r < 3; r++) for (let k = 0; k < 19; k++) for (const tri of [[V[r][k], V[r][k + 1], V[r + 1][k + 1]], [V[r][k], V[r + 1][k + 1], V[r + 1][k]]]) { const id = r * 40 + k * 2 + (tri[2] === V[r + 1][k] ? 1 : 0), gone = rnd(id, 5) < 0.1 + r * 0.06; if (gone) continue;
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, sk = 0.92 - rnd(id, 6) * 0.06 - r * 0.03, b = Math.sin(T * 1.4 + id) * (0.4 + r * 0.5); P(tri.map(([x, y]) => [cx + (x - cx) * sk, cy + (y - cy) * sk + b]), mix('#d6e8ee', '#a8c8d6', rnd(id, 7) * 0.6 + r * 0.12)); } }
    fall(30, { vx: 10, vy: 8, seed: 6, draw: (x, y, d) => C(x, y, 0.6 * d, rgba('#ffffff', 0.7)) });
    finish('#ff9a70', 0.08);
  };

  /* ---- Dakar Dunes: sharp-crested dunes, a sandstorm coming, the airliner half buried in the hollow, camels on the ridge ---- */
  const dune = (x, y, w, h, c, k = 0) => { const cx = x + w * 0.15, top = y - h; P([[x - w, y], [x - w * 0.5, y - h * 0.4], [cx, top], [x + w * 0.45, y - h * 0.3], [x + w, y]], sh(c, 1.08)); P([[cx, top], [x + w * 0.45, y - h * 0.3], [x + w, y], [cx + w * 0.1, y]], sh(c, 0.82)); L([[x - w * 0.5, y - h * 0.4], [cx, top], [x + w * 0.45, y - h * 0.3]], rgba('#fff4dc', 0.7), 0.8); };
  const camel = (x, y, s, c = '#8a6a44') => { const b = Math.sin(T * 3 + x) * s * 0.05; E(x, y - s * 0.75 + b, s * 0.55, s * 0.22, c); C(x - s * 0.05, y - s * 0.95 + b, s * 0.22, c); for (const o of [-0.35, -0.15, 0.2, 0.4]) R(x + o * s, y - s * 0.6, s * 0.07, s * 0.6, sh(c, 0.85)); L([[x + s * 0.45, y - s * 0.8 + b], [x + s * 0.7, y - s * 1.2 + b]], c, s * 0.12); E(x + s * 0.78, y - s * 1.22 + b, s * 0.14, s * 0.08, c); };
  PEEK['dakar-dunes'] = () => { HZ = '#f2dfbf';
    const pts = spline([[180, 240, 28], [210, 200, 18], [196, 172, 12], [214, 152, 8]], 6), far = spline([[330, 150, 6], [380, 136, 4], [420, 124, 2.6], [446, 116, 1.8]], 6);
    layer('bg', () => {
      sky(['#9cc0d4', '#d8d6c0', '#f4e2c4'], 108); sun(70, 50, 12, '#fffaf0', 0.5);
      [[40, 108, 60, 14], [160, 108, 70, 18], [300, 108, 80, 12], [430, 108, 70, 16]].forEach(([x, y, w, h]) => dune(x, y, w, h, hz('#dcae70', 0.45)));
      R(0, 106, W, H, '#e2b77a'); facets(106, H, '#e2b77a', 3, 30, 0.05);
      [[90, 140, 110, 30], [430, 150, 100, 36], [300, 124, 90, 18]].forEach(([x, y, w, h]) => dune(x, y, w, h, '#ddb072'));
      for (let i = 0; i < 6; i++) { const x = 400 + i * 12; P([[x, 120], [x + 5, 112], [x + 10, 120]], '#f4f0e6'); } box(390, 122, 12, 5, 5, '#e3b23c'); box(450, 122, 14, 6, 6, '#c8382c');
      // the hollow and the airliner: fuselage nose down in the sand, the tail up, a wing out
      E(270, 160, 80, 16, '#c89a60'); E(270, 158, 70, 12, '#b88a54');
      P([[214, 160], [222, 150], [316, 140], [322, 148], [320, 156], [226, 166]], '#eeeae2'); P([[226, 162], [320, 152], [320, 156], [226, 166]], '#c8c4bc'); for (let k = 0; k < 16; k++) R(232 + k * 5.4, 152 - k * 0.6, 2, 2, '#3a4a5a'); L([[224, 157], [320, 147]], '#c8382c', 1.2);
      P([[306, 143], [316, 141], [334, 112], [326, 112]], '#eeeae2'); P([[316, 141], [322, 146], [338, 114], [334, 112]], '#c8c4bc'); P([[326, 116], [334, 112], [336, 122], [330, 126]], '#2f6fb0');
      P([[262, 152], [300, 150], [250, 176], [232, 176]], '#dedad2'); E(218, 162, 14, 5, '#d8aa6c'); E(244, 178, 20, 4, '#d8aa6c');
      // the piste up to the lip, and on beyond
      road(pts, '#cca478', '#b88e5c', { ruts: '#b0885a' }); P([[200, 152], [228, 152], [226, 146], [204, 146]], '#d8b484'); road(far, '#cca478', '#b88e5c');
      [[120, 196, 58, 24], [470, 210, 90, 30]].forEach(([x, y, w, h]) => dune(x, y, w, h, '#e4ba7c'));
      for (let i = 0; i < 18; i++) { const x = rnd(i, 7) * W, y = 160 + rnd(i, 8) * 56; if (!clearOf(pts, x, y, 10)) continue; const s = scale(y); L([[x, y], [x + 1, y - 6 * s]], '#7a8a4a', 1); L([[x, y], [x - 3 * s, y - 4 * s]], '#7a8a4a', 1); }
    });
    // the sandstorm on the horizon, rolling closer and back
    const st = 0.5 + 0.5 * Math.sin(T * 0.4); clip([[-10, 40], [W + 10, 40], [W + 10, 112], [-10, 112]], () => { for (let i = 0; i < 36; i++) { const x = wrap(rnd(i, 1) * 260 + T * 12, 300) - 60; C(x, 108 - rnd(i, 2) * 34, 14 + rnd(i, 3) * 18, rgba('#c89a68', 0.07 + st * 0.05)); } const q = g.createLinearGradient(0, 0, 300, 0); q.addColorStop(0, rgba('#c89a68', 0.3 + st * 0.15)); q.addColorStop(1, rgba('#c89a68', 0)); g.fillStyle = q; g.fillRect(0, 60, 300, 52); });
    for (let k = 0; k < 4; k++) camel(wrap(150 + k * 14 - T * 3, 220) + 200, 102 - Math.max(0, (k - 1)) * 0.3, 9);
    [[160, 180], [240, 146], [330, 132]].forEach(([x, y], k) => { const s = scale(y); flag(x, y, 7 * s, k % 2 ? '#e8742c' : '#2f6fb0', k); });
    [[90, 110], [430, 114], [300, 106]].forEach(([x, y], k) => fall(10, { vx: 70, vy: 0, seed: 20 + k, y0: y - 6, y1: y + 2, draw: (xx, yy, d) => { if (xx > x - 30 && xx < x + 80) L([[xx, yy], [xx + 8 * d, yy - 0.5]], rgba('#f4dcb0', 0.5), 0.8); } }));
    fall(40, { vx: 120, vy: 4, seed: 9, draw: (x, y, d) => L([[x, y], [x + 10 * d, y]], rgba('#f0d2a0', 0.3), 0.6) });
    alpha(0.2, () => { for (let k = 0; k < 3; k++) L(Array.from({ length: 25 }, (_, i) => [i * 20, 128 + k * 4 + Math.sin(i * 1.3 + T * 5 + k) * 0.7]), '#ffffff', 0.6); });
    finish(null);
  };

  /* ---- Rämistrasse: the ETH's dome over the city, trams both ways under the wires, the Polybahn climbing, a café terrace ---- */
  const tram = (x, y, s, dir) => { g.save(); g.translate(x, y); g.scale(dir, 1); const n = 3, l = s * 5;
    for (let k = 0; k < n; k++) { const x0 = -l * 1.5 + k * (l + s * 0.3); R(x0, -s * 1.7, l, s * 1.5, '#f4f4f0'); R(x0, -s * 0.55, l, s * 0.35, '#1f5aa6'); R(x0, -s * 1.75, l, s * 0.12, '#d8d8d4'); for (let w = 0; w < 5; w++) R(x0 + s * 0.3 + w * l / 5, -s * 1.45, l / 5 - s * 0.5, s * 0.6, '#2c3a44'); R(x0 + l * 0.45, -s * 1.45, s * 0.6, s * 1.2, '#5a6a74'); }
    P([[l * 1.5 + s * 0.6, -s * 1.7], [l * 1.5 + s * 1.3, -s * 1.3], [l * 1.5 + s * 1.3, -s * 0.2], [l * 1.5 + s * 0.6, -s * 0.2]], '#f4f4f0'); P([[l * 1.5 + s * 0.6, -s * 1.65], [l * 1.5 + s * 1.2, -s * 1.3], [l * 1.5 + s * 0.6, -s * 1.1]], '#2c3a44'); R(l * 1.5 + s * 0.6, -s * 0.55, s * 0.7, s * 0.35, '#1f5aa6');
    L([[0, -s * 1.75], [s * 0.6, -s * 2.4], [-s * 0.4, -s * 2.6]], '#3a3a3c', 0.6); R(-l * 1.5, -s * 0.2, l * 3 + s * 1.2, s * 0.2, '#2a2a2c'); g.restore(); };
  PEEK['raemistrasse'] = () => { HZ = '#e5ebee'; const sy = 170, wires = 132;
    layer('bg', () => {
      sky(['#9cc4e0', '#cadeea', '#eef0ee'], 100); clouds(4, 16, 46, 14, '#ffffff', 0, 8);
      peaks(98, [[390, 18, 26], [430, 24, 30], [470, 16, 24]], hz('#9aa4b4', 0.5), '#ffffff', 1.06, 0.5); water(96, 104, hz('#7ab0c8', 0.2), hz('#8abcd0', 0.2));
      ridge(108, 44, 1.4, '#9a9a5a', 0.6, 18); for (let i = 0; i < 40; i++) tree(rnd(i, 1) * W, 80 + rnd(i, 2) * 30, 14 + rnd(i, 3) * 6, hz(['#c47b44', '#d2a04c', '#aa5b37', '#8d8a4a'][i % 4], 0.2));
      // the ETH main building: the long front, the drum, the dome, the lantern
      box(150, 96, 150, 22, 16, '#e8dcc4', { top: '#b8644a', side: '#cfc2a8' }); for (let k = 0; k < 18; k++) { R(156 + k * 8, 82, 3, 5, '#6a6a70'); R(156 + k * 8, 90, 3, 4, '#6a6a70'); } R(150, 94, 150, 2, '#d0c2a8');
      R(210, 74, 30, 22, '#f0e6d0'); for (let k = 0; k < 5; k++) R(212 + k * 6, 76, 2.5, 18, '#d8ccb4'); R(214, 64, 22, 10, '#e8dcc4');
      g.fillStyle = '#7a5e4a'; g.beginPath(); g.ellipse(225, 64, 14, 14, 0, Math.PI, TAU); g.fill(); g.fillStyle = '#9a7a62'; g.beginPath(); g.ellipse(221, 64, 8, 13, 0, Math.PI, 1.5 * Math.PI); g.lineTo(221, 64); g.fill(); R(222, 44, 6, 7, '#e8dcc4'); P([[221, 44], [225, 38], [229, 44]], '#7a5e4a');
      box(340, 100, 12, 34, 8, '#e0d4bc'); P([[339, 66], [346, 54], [361, 63], [353, 66]], '#6a9a84'); R(342, 72, 8, 4, '#5a5a60');
      [[52, 60], [66, 60]].forEach(([x]) => { box(x, 128, 10, 44, 6, '#d8ccb0'); P([[x - 1, 84], [x + 5, 72], [x + 11, 84]], '#5a6a6a'); R(x + 3, 92, 4, 6, '#5a5a60'); });
      // the street's buildings, wall to wall, behind the tram line
      let x = -10; for (let i = 0; x < W; i++) { const w = 28 + rnd(i, 4) * 26, h = 30 + rnd(i, 5) * 26, c = ['#efe2c8', '#e6d4b4', '#d8c4a4', '#f2ead8', '#e8d8c0', '#cfc0a8'][i % 6];
        box(x, 150, w, h, 0, c); P([[x - 1, 150 - h], [x + w * 0.2, 150 - h - 10], [x + w * 0.8, 150 - h - 10], [x + w + 1, 150 - h]], ['#a65a3c', '#9a5034', '#7a6a62'][i % 3]);
        for (let f = 0; f < Math.floor(h / 10) - 1; f++) for (let k = 0; k < Math.floor(w / 9); k++) { R(x + 4 + k * 9, 150 - h + 6 + f * 10, 4, 5, '#6a7a86'); if (i % 2) { R(x + 2.4 + k * 9, 150 - h + 6 + f * 10, 1.4, 5, '#4f7a4a'); R(x + 8.2 + k * 9, 150 - h + 6 + f * 10, 1.4, 5, '#4f7a4a'); } }
        R(x + 2, 140, w - 4, 10, '#4a4a50'); P([[x + 2, 140], [x + w - 2, 140], [x + w, 144], [x, 144]], ['#c8382c', '#2f6fb0', '#3d6b52', '#e3b23c'][i % 4]); x += w; }
      L([[96, 150], [196, 102]], '#5a5e62', 2.4); L([[96, 152], [196, 104]], '#8a8e92', 0.8); for (let k = 0; k < 7; k++) L([[100 + k * 14, 150 - k * 6.7], [104 + k * 14, 146 - k * 6.7]], '#5a5e62', 0.8);
      R(0, 150, W, 6, '#c8c4bc'); R(0, 156, W, 34, '#5d5e61'); facets(156, 190, '#5d5e61', 4, 30, 0.04); for (const y of [162, 166, 178, 182]) L([[0, y], [W, y]], '#8a8a8e', 0.7); R(0, 190, W, 4, '#b8b4ac');
      for (let x = 30; x < W; x += 80) { R(x, wires - 2, 1.4, 58, '#4a4a4e'); } L([[0, wires], [W, wires]], '#3a3a3c', 0.5); L([[0, wires + 4], [W, wires + 4]], '#3a3a3c', 0.5);
      R(0, 194, W, 30, '#b8b2a6'); facets(194, H, '#b8b2a6', 6, 18, 0.05);
      [[20, 200, '#d2a04c'], [440, 202, '#c47b44']].forEach(([x, y, c]) => tree(x, y + 16, 70, c));
    });
    // the Polybahn's red car, up and down
    { const u = 0.5 - 0.5 * Math.cos(T * 0.5), x = 104 + u * 84, y = 148 - u * 40; g.save(); g.translate(x, y); g.rotate(-0.45); R(-7, -7, 14, 7, '#c8302a'); R(-5, -6, 4, 3, '#2c3a44'); R(1, -6, 4, 3, '#2c3a44'); g.restore(); }
    // the trams, both ways
    const a = wrap(T * 70, W + 260) - 130, b = W + 130 - wrap(T * 60 + 300, W + 260); tram(b, 168, 4.4, -1); tram(a, 184, 4.8, 1);
    // the café terrace at the front
    [[110, 210, '#c8382c'], [190, 214, '#f2eee4'], [290, 212, '#2f6fb0'], [370, 214, '#c8382c']].forEach(([x, y, c], k) => { R(x - 0.6, y - 22, 1.2, 22, '#3a3a3c'); P([[x - 18, y - 18], [x, y - 26], [x + 18, y - 18]], c); R(x - 10, y - 8, 20, 2, '#8a6a4a');
      person(x - 13, y + 2, 13, PAL[(k * 3) % PAL.length], 0.1, k * 2); person(x + 13, y + 2, 13, PAL[(k * 3 + 4) % PAL.length], 0.1, k * 2 + 1); });
    for (let k = 0; k < 5; k++) { const x = wrap(k * 97 + T * (k % 2 ? 9 : -7), W + 20) - 10; person(x, 152 + (k % 2) * 2, 7, PAL[(k + 5) % PAL.length], 0, k); }
    for (let k = 0; k < 3; k++) bird(wrap(k * 150 + T * 14, W + 40) - 20, 30 + k * 8, 2.5, '#4a4a4e', k);
    leaves(22, 11);
    finish(null);
  };

  /* ---- Alpine Lift: the ski-flying hill, tandem-rotor helicopters with their cages, the gondola, chalets and skiers ---- */
  const heli = (x, y, s, cage) => { if (cage) { L([[x - s * 0.6, y + s * 0.3], [x - s * 0.5, y + s * 1.6]], '#3a3a3c', 0.5); L([[x + s * 0.6, y + s * 0.3], [x + s * 0.5, y + s * 1.6]], '#3a3a3c', 0.5); g.strokeStyle = '#4a4a4e'; g.lineWidth = 0.7; g.strokeRect(x - s * 0.8, y + s * 1.6, s * 1.6, s * 0.8); for (let k = 1; k < 4; k++) L([[x - s * 0.8 + k * s * 0.4, y + s * 1.6], [x - s * 0.8 + k * s * 0.4, y + s * 2.4]], '#4a4a4e', 0.4); }
    P([[x - s * 1.6, y - s * 0.35], [x + s * 1.4, y - s * 0.35], [x + s * 1.8, y + s * 0.1], [x + s * 1.4, y + s * 0.35], [x - s * 1.5, y + s * 0.35]], '#4a5a3a'); R(x - s * 1.7, y - s * 0.75, s * 0.5, s * 0.45, '#4a5a3a'); R(x + s * 1.1, y - s * 0.55, s * 0.4, s * 0.2, '#4a5a3a');
    P([[x + s * 1.4, y - s * 0.3], [x + s * 1.75, y + s * 0.05], [x + s * 1.4, y + s * 0.05]], '#2c3a44'); for (let k = 0; k < 5; k++) R(x - s + k * s * 0.4, y - s * 0.1, s * 0.2, s * 0.15, '#2c3a44');
    for (const ox of [-1.45, 1.25]) E(x + ox * s, y - s * 0.8, s * 1.4, s * (0.06 + Math.abs(Math.sin(T * 30 + ox)) * 0.08), rgba('#2a2a2a', 0.45)); };
  PEEK['alpine-lift'] = () => { HZ = '#e8eff3';
    const hill = (u) => [430 - u * 230, 54 + u * 132 - Math.sin(u * Math.PI) * 26]; // the ski-flying hill: from the lip down the landing slope
    layer('bg', () => {
      sky(['#5ea2d2', '#a2c8e2', '#e2edf2'], 110);
      peaks(108, [[60, 66, 70], [170, 92, 80], [290, 74, 70], [380, 100, 90], [480, 70, 70]], hz('#8a96aa', 0.25), '#f6f8fa', 1.12, 0.5);
      ridge(122, 26, 3, '#e6ecf0', 1, 16, 0.06); R(0, 118, W, H, '#eef2f4'); facets(118, H, '#eef2f4', 4, 30, 0.05);
      // the ski-flying hill: inrun tower and ramp, the landing hill, the outrun and its crowd
      lattice(450, 140, 444, 30, 4, '#8a6a52'); P([[440, 30], [452, 30], [446, 22]], '#c8382c');
      P([[444, 30], [450, 34], [436, 60], [428, 56]], '#c8d4dc'); L([[446, 32], [432, 58]], '#6a8aa0', 0.8);
      const lh = []; for (let u = 0; u <= 1; u += 0.05) lh.push(hill(u)); P([[440, 70], ...lh, [180, 200], [300, 218], [490, 218], [490, 70]], '#f4f8fa'); L(lh, '#b8cad6', 1.2); for (let k = 2; k < 18; k += 2) { const [x, y] = lh[k]; L([[x - 4, y + 1], [x + 4, y + 3]], k === 12 ? '#c8382c' : '#6a9ac0', 1); }
      for (let k = 0; k < lh.length; k += 2) { const [x, y] = lh[k]; L([[x + 6, y + 2], [x + 6, y + 8]], '#e8742c', 0.6); }
      box(396, 112, 10, 12, 6, '#a07a5a', { top: '#c8d4dc' }); R(398, 104, 6, 3, '#2c3a44');
      // the gondola line, pylons, a village of chalets below
      L([[-10, 150], [250, 58]], '#3a3a3c', 0.6); L([[-10, 154], [250, 62]], '#3a3a3c', 0.6); [[40, 132], [120, 104], [200, 76]].forEach(([x, y]) => { R(x - 1, y, 2, 160 - y + (x - 40) * 0.1, '#6a6e72'); R(x - 4, y, 8, 1.5, '#6a6e72'); });
      for (let i = 0; i < 12; i++) { const x = 10 + rnd(i, 1) * 150, y = 176 + rnd(i, 2) * 30; house(x, y, 12 + rnd(i, 3) * 6, 8 + rnd(i, 4) * 4, '#9a6a44', '#f4f6f6', { d: 9, win: '#ffe0a0' }); }
      scatter(90, 124, 230, 200, [], (x, y, sc) => { if (x > 180 && y < hill(clamp((430 - x) / 230, 0, 1))[1] + 20) return; if (x < 170 && y > 172) return; pine(x, y, 40 * sc, '#46605a', '#f4f6f6'); }, 0);
    });
    // gondola cabins both ways
    for (let k = 0; k < 4; k++) { const u = wrap(T * 0.06 + k / 4, 1), up = k % 2, uu = up ? u : 1 - u, x = -10 + uu * 260, y = (up ? 150 : 154) - uu * 92; L([[x, y], [x, y + 5]], '#3a3a3c', 0.5); R(x - 3, y + 5, 6, 6, '#c8302a'); R(x - 2, y + 6, 4, 2, '#2c3a44'); }
    // a skier down the landing hill, more on the runs
    for (let k = 0; k < 3; k++) { const u = wrap(T * 0.18 + k / 3, 1), [x, y] = hill(u); person(x + 3, y + 3, 4, PAL[k], 0, k); }
    for (let k = 0; k < 6; k++) { const u = wrap(T * 0.1 + k / 6, 1), x = 60 + k * 20 + Math.sin(u * 20) * 6, y = 130 + u * 40; person(x, y, 3.5, PAL[(k + 2) % PAL.length], 0, k); }
    crowd(180, 300, 206, 9, 4, { wave: 0.7, flags: 0.1 });
    // tandem-rotor helicopters, cages slung under
    [[0, 66, 11], [0.45, 40, 8]].forEach(([o, y, s], k) => { const u = wrap(T * 0.07 + o, 1), x = -60 + u * (W + 120); heli(x, y + Math.sin(T * 1.5 + k) * 2, s, true); });
    fall(30, { vx: -6, vy: 4, seed: 4, draw: (x, y, d, i) => { const a = Math.max(0, Math.sin(T * 3 + i)); if (y > 120) C(x, y, 0.6, rgba('#ffffff', a)); } });
    finish(null);
  };

  /* ---- Quiet Park: the grandstand packed, the pits, the start lights, kerbs and gravel round the hairpin ---- */
  PEEK['quiet-park'] = () => { HZ = '#e2e8e8';
    const track = spline([[-20, 146, 9], [200, 146, 9], [360, 148, 10], [430, 170, 14], [400, 204, 20], [260, 214, 24], [120, 226, 28]], 8);
    layer('bg', () => {
      sky(['#88bce0', '#c4dce8', '#e8eeee'], 100); clouds(5, 14, 50, 14, '#ffffff', 0, 2);
      ridge(98, 18, 2, hz('#6a8a5a', 0.4), 0.8, 18); for (let i = 0; i < 60; i++) tree(rnd(i, 1) * W, 96 + rnd(i, 2) * 6, 14 + rnd(i, 3) * 6, hz('#6f8a55', 0.3));
      R(0, 100, W, H, '#8fa266'); facets(100, H, '#8fa266', 4, 30, 0.06);
      // the grandstand, its roof, its crowd in rows
      P([[20, 132], [290, 132], [290, 100], [20, 112]], '#9a9ea4'); for (let r = 0; r < 7; r++) crowd(24, 286, 130 - r * 3, 3.6, r * 7 + 3, { gap: 0.5 });
      P([[14, 96], [296, 82], [300, 86], [16, 100]], '#e8e8e4'); for (let x = 24; x < 290; x += 36) R(x, 96 - (x - 14) * 0.05, 1.2, 36, '#8a8e94');
      // the pits and the tower
      box(310, 140, 150, 16, 10, '#e8e4dc', { top: '#c8c8c4' }); for (let k = 0; k < 10; k++) R(314 + k * 14.5, 129, 11, 10, '#4a4e54'); box(380, 124, 16, 28, 8, '#e8e4dc'); R(380, 98, 16, 5, '#2c3a44');
      // the track: kerbs, gravel trap and tyres round the hairpin, the start line
      ribbon(track, '#cdbd98', 2.2);
      for (let i = 0; i < 160; i++) { const p = along(track, 0.5 + rnd(i, 4) * 0.5), s = scale(p[1]); C(p[0] + (rnd(i, 5) - 0.5) * 60 * s + 30 * s, p[1] + (rnd(i, 6) - 0.2) * 20 * s, 0.7 * s, '#a89a78'); }
      ribbon(track, '#6d6b68'); const [a, b] = sides(track, 1.08); const kerb = (p) => p.forEach((q, i) => { if (i % 2) return; const r = p[i + 1] || q; L([q, r], i % 4 ? '#f4f2ec' : '#d8382c', 2.5); }); kerb(a); kerb(b);
      L(track.slice(0, 20).map(([x, y]) => [x, y]), rgba('#ffffff', 0.5), 0.8, [6, 8]);
      for (let k = 0; k < 8; k++) for (let r = 0; r < 2; r++) R(150 + r * 2.5, 137 + k * 2.4, 2.5, 2.4, (k + r) % 2 ? '#1a1a1a' : '#f4f4f0');
      for (let k = 0; k < 14; k++) { const p = along(track, 0.58 + k * 0.03); const x = p[0] + 46 * scale(p[1]) + 10, y = p[1] + 10 * scale(p[1]); for (let j = 0; j < 2; j++) E(x, y - j * 2.4 * scale(y), 4 * scale(y), 1.6 * scale(y), j % 2 ? '#f4f4f0' : '#1a1a1a'); }
      for (let x = 0; x < 300; x += 30) { R(x, 134, 28, 5, ['#e8742c', '#f4f2ec', '#2f6fb0'][(x / 30) % 3]); }
      L([[150, 118], [150, 136]], '#4a4a4e', 1.2); L([[206, 118], [206, 136]], '#4a4a4e', 1.2); R(148, 112, 60, 7, '#2a2a2c');
    });
    // the start lights: on one by one, then out
    const c = wrap(T, 4.5), on = c < 3 ? Math.floor(c / 0.6) + 1 : 0; for (let k = 0; k < 5; k++) { const x = 156 + k * 11; C(x, 115.5, 2.2, k < on ? '#ff2a1a' : '#4a2420'); if (k < on) add(() => glow(x, 115.5, 9, '#ff3020', 0.6)); }
    for (let k = 0; k < 4; k++) flag(40 + k * 70, 84 - k * 3.5, 6, ['#c8382c', '#2f6fb0', '#e3b23c', '#3d6b52'][k], k);
    flag(108, 150, 9, '#f4f4f0', 3, (x, y, s, f) => { for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) if ((r + q) % 2) R(x + q * s * 0.25, y + r * s * 0.22 + f(q / 4), s * 0.25, s * 0.22, '#1a1a1a'); }); person(104, 160, 12, '#e3b23c', 0, 2);
    crowd(320, 360, 160, 8, 5, { wave: 0.3 }); layer('fg', () => { [[20, 214, 60], [64, 220, 46], [462, 216, 50]].forEach(([x, y, h]) => tree(x, y, h, '#6f8a55')); for (let x = 90; x < 240; x += 26) { R(x, 196, 24, 6, ['#e8742c', '#f4f2ec', '#2f6fb0'][(x / 26 | 0) % 3]); R(x, 202, 24, 1, '#3a3a3c'); } box(104, 196, 14, 12, 8, '#f4f2ec', { top: '#c8382c' }); });
    finish(null);
  };


  /* ---- Meltdown (online races only): a foundry on a lake of lava at dusk, the causeway across it, a wrecking ball
     swinging over it, the sweeper turning on its platform, flames from the vents, embers rising ---- */
  PEEK['meltdown'] = () => { HZ = '#e0703a';
    const road = spline([[262, 250, 26], [250, 200, 18], [232, 150, 11], [222, 118, 6.5], [228, 96, 3.5]], 8), plat = [230, 132, 64, 16];
    layer('bg', () => {
      sky(['#2a1618', '#6a2c22', '#c4552a', '#f08a40'], 96);
      // the works on the far shore: stacks, cooling towers, a blast furnace, lit from below
      const dark = '#3a2420', edge = '#8a3a1e';
      [[30, 40, 8], [62, 58, 6], [410, 52, 7], [452, 34, 9]].forEach(([x, h, w]) => { R(x - w / 2, 96 - h, w, h, dark); R(x - w / 2, 96 - h, w, 3, '#c8382c'); R(x - w / 2, 96 - h + 8, w, 2, '#e8e2d6'); });
      [[110, 26, 16], [360, 30, 18]].forEach(([x, h, w]) => P([[x - w, 96], [x - w * 0.62, 96 - h * 0.55], [x - w * 0.66, 96 - h], [x + w * 0.66, 96 - h], [x + w * 0.62, 96 - h * 0.55], [x + w, 96]], dark));
      P([[150, 96], [154, 60], [160, 50], [170, 50], [176, 60], [180, 96]], dark); R(148, 70, 34, 3, '#5a3a30'); R(190, 78, 40, 18, dark); R(290, 74, 52, 22, dark);
      for (let k = 0; k < 10; k++) R(194 + k * 3.6, 84, 2, 4, '#ffb050'); for (let k = 0; k < 12; k++) R(294 + k * 4, 80, 2.2, 5, '#ffb050');
      R(0, 94, W, 3, edge);
      // the lava: a hot gradient, crust in rafts, glowing seams between them
      g.fillStyle = vg(96, H, ['#ff9a30', '#ff6a1a', '#d8401a']); g.fillRect(0, 96, W, H - 96);
      for (let i = 0; i < 90; i++) { const y = 98 + Math.pow(rnd(i, 3), 0.8) * (H - 96), s = scale(y), x = rnd(i, 4) * W, w = (14 + rnd(i, 5) * 34) * s, h = w * 0.32;
        P([[x - w, y], [x - w * 0.4, y - h], [x + w * 0.5, y - h * 0.8], [x + w, y + h * 0.1], [x + w * 0.2, y + h * 0.7], [x - w * 0.6, y + h * 0.5]], rnd(i, 6) < 0.5 ? '#4a2018' : '#5e2a1c'); }
      // the platform and the causeway: steel with hazard stripes
      E(plat[0], plat[1] + 5, plat[2], plat[3] + 3, '#2a2422'); E(plat[0], plat[1], plat[2], plat[3], '#5a5c60'); E(plat[0], plat[1], plat[2] * 0.82, plat[3] * 0.82, '#6e7276');
      for (let k = 0; k < 24; k++) { const a0 = k / 24 * TAU, a1 = (k + 1) / 24 * TAU; P([[plat[0] + Math.cos(a0) * plat[2], plat[1] + Math.sin(a0) * plat[3]], [plat[0] + Math.cos(a1) * plat[2], plat[1] + Math.sin(a1) * plat[3]], [plat[0] + Math.cos(a1) * plat[2] * 0.9, plat[1] + Math.sin(a1) * plat[3] * 0.9], [plat[0] + Math.cos(a0) * plat[2] * 0.9, plat[1] + Math.sin(a0) * plat[3] * 0.9]], k % 2 ? '#f2c230' : '#26262a'); }
      ribbon(road, '#2a2422', 1.35); ribbon(road, '#f2c230', 1.16); { const [a, b] = sides(road, 1.16); for (const sd of [a, b]) for (let k = 0; k < sd.length - 1; k += 2) L([sd[k], sd[k + 1]], '#26262a', 2.2); } ribbon(road, '#4c4b4e');
      // the gantry over the road, its towers rising out of the lava
      for (const x of [150, 352]) { for (let k = 0; k < 7; k++) { L([[x - 5, 196 - k * 14], [x + 5, 182 - k * 14]], '#f2c230', 1.4); L([[x + 5, 196 - k * 14], [x - 5, 182 - k * 14]], '#c89a20', 1.2); } R(x - 6, 96, 2, 104, '#f2c230'); R(x + 4, 96, 2, 104, '#c89a20'); }
      R(140, 92, 222, 8, '#5a5c60'); for (let k = 0; k < 18; k++) R(142 + k * 12, 92, 6, 3, k % 2 ? '#f2c230' : '#26262a');
    });
    // glowing seams breathing in the lava, and heat over it
    add(() => { for (let i = 0; i < 26; i++) { const y = 104 + rnd(i, 7) * (H - 104), x = wrap(rnd(i, 8) * W + T * 3, W); glow(x, y, (10 + rnd(i, 9) * 20) * scale(y), '#ffd060', 0.18 + 0.14 * Math.sin(T * (1 + rnd(i, 10)) + i)); } });
    // smoke from the stacks
    [[30, 56], [62, 38], [410, 44], [452, 62]].forEach(([x, top], j) => { for (let k = 0; k < 7; k++) { const u = wrap(T * 0.18 + k / 7 + j * 0.13, 1); C(x + u * 50 + Math.sin(T + k) * 3, top - u * 60, 5 + u * 18, rgba('#3a2a2a', 0.42 * (1 - u))); } });
    // the sweeper: four striped arms turning round its hub
    const [px, py, rx, ry] = plat, sa = T * 0.7;
    for (let j = 0; j < 4; j++) { const a = sa + j * Math.PI / 2, ex = px + Math.cos(a) * rx * 0.95, ey = py + Math.sin(a) * ry * 0.95 - 3;
      L([[px, py - 3], [ex, ey]], '#f4f0e6', 3); for (let k = 1; k < 8; k += 2) L([[px + (ex - px) * k / 8, py - 3 + (ey - py + 3) * k / 8], [px + (ex - px) * (k + 1) / 8, py - 3 + (ey - py + 3) * (k + 1) / 8]], '#d0382a', 3.2); C(ex, ey, 2.6, '#d0382a'); }
    cyl(px, py, 7, 8, '#f2c230'); R(px - 7, py - 6, 14, 2, '#26262a');
    // the wrecking ball on its chain, swinging across the road
    const th = Math.sin(T * 1.75) * 0.85, bx = 251 + Math.sin(th) * 74, by = 100 + Math.cos(th) * 74;
    L([[251, 100], [bx, by]], '#8a8e94', 1.6, [2.5, 1.5]); C(bx + 3, by + 4, 13, 'rgba(20,10,8,0.35)'); C(bx, by, 12, '#3a3c3f'); C(bx - 3.5, by - 3.5, 6, '#5e6266');
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + th; P([[bx + Math.cos(a - 0.2) * 11, by + Math.sin(a - 0.2) * 11], [bx + Math.cos(a) * 17, by + Math.sin(a) * 17], [bx + Math.cos(a + 0.2) * 11, by + Math.sin(a + 0.2) * 11]], '#c8ccd0'); }
    R(bx - 12, by - 2, 24, 4, '#f2c230');
    // the flame vents: a burst every so often, in turn
    [[214, 182, 0], [292, 178, 0.33], [240, 224, 0.66]].forEach(([x, y, ph]) => { const u = wrap(T / 2.4 + ph, 1), on = u > 0.55 && u < 0.85, k = on ? Math.sin((u - 0.55) / 0.3 * Math.PI) : 0, s = scale(y);
      E(x, y, 7 * s, 2.4 * s, '#1a1414'); E(x, y, 5 * s, 1.6 * s, on || u > 0.45 ? '#ff7a2a' : '#5a2a1a');
      if (k > 0) { const h = 60 * k * s; add(() => { glow(x, y - h * 0.4, h * 0.7, '#ff8a2a', 0.5); }); P([[x - 7 * s, y], [x - 3 * s + Math.sin(T * 30) * 2, y - h * 0.6], [x + Math.sin(T * 23) * 3, y - h], [x + 4 * s, y - h * 0.55], [x + 7 * s, y]], '#ff9a2a'); P([[x - 4 * s, y], [x + Math.sin(T * 27) * 2, y - h * 0.7], [x + 4 * s, y]], '#ffe080'); } });
    // embers rising
    fall(40, { seed: 9, vy: -16, vx: 4, sway: 6, y0: 60, y1: H, draw: (x, y, d, i) => { add(() => C(x, y, 0.7 + d * 0.7, rgba('#ffc060', 0.5 + 0.5 * Math.sin(T * 5 + i)))); } });
    finish('#ff6a20', 0.16);
  };

  /* ---- Random stages: a panorama of every region rolling past, any one of them could be next ---- */
  PEEK.random = () => { HZ = '#eeeeee'; const SEG = 220, kinds = ['snow', 'desert', 'autumn', 'sakura', 'coast', 'sierra'], tot = SEG * kinds.length;
    let c = cache.get('pano'); if (!c) { c = document.createElement('canvas'); c.width = tot * S; c.height = (H + TOP) * S; const keep = g; g = c.getContext('2d'); g.setTransform(S, 0, 0, S, 0, TOP * S);
      kinds.forEach((k, i) => { g.save(); g.translate(i * SEG, 0); g.beginPath(); g.rect(0, -TOP, SEG + 1, H + TOP); g.clip();
        const L0 = { snow: ['#c6d2dc', '#e8ecef', '#eef1f3', '#4c675d'], desert: ['#a8c8d8', '#f2e0c0', '#e2b77a', '#7f9a44'], autumn: ['#c8a890', '#e8c8a8', '#7d8a58', '#c47b44'], sakura: ['#bcd0e6', '#f2e6ee', '#9fb86a', '#f4b6c8'], coast: ['#8cc4e2', '#dceef2', '#c9ae7e', '#5f9a5a'], sierra: ['#e2a07a', '#f6d6b0', '#c99a64', '#8a956a'] }[k];
        HZ = L0[1]; sky([L0[0], L0[1]], 110); ridge(104, 26, i * 2 + 1, hz(sh(L0[2], 0.8), 0.5), 1, 16); R(0, 104, SEG + 2, H, L0[2]); facets(104, H, L0[2], i + 3, 24, 0.07);
        if (k === 'coast') { water(100, 126, '#4f93b5', '#7cbbd0'); R(0, 124, SEG + 2, 3, '#e6d6b0'); }
        if (k === 'desert') [[50, 150, 70, 26], [180, 170, 70, 30]].forEach(([x, y, w, h]) => dune(x, y, w, h, '#ddb072'));
        if (k === 'snow') peaks(106, [[60, 50, 50], [170, 66, 60]], hz('#8a96aa', 0.3), '#f6f8fa');
        const p = spline([[110, 240, 26], [130, 180, 14], [100, 140, 8], [120, 112, 3]], 6); road(p, k === 'snow' ? '#cdd5da' : k === 'coast' ? '#7f7a73' : '#d8c4a0', sh(L0[2], 0.8));
        scatter(40, 108, 230, 300 + i, [p], (x, y, sc, j) => { if (x > SEG) return; const s = 44 * sc; if (k === 'snow') pine(x, y, s, L0[3], '#f4f6f6'); else if (k === 'desert') (j % 3 ? bush(x, y, 4 * sc, L0[3]) : palm(x, y, s * 0.8, L0[3])); else if (k === 'autumn') tree(x, y, s, ['#c47b44', '#d2a04c', '#aa5b37'][j % 3]); else if (k === 'sakura') sakura(x, y, s); else if (k === 'coast') (j % 2 ? cypress(x, y, s * 0.8, '#566348') : olive(x, y, s * 0.5, '#8a956a')); else olive(x, y, s * 0.5, L0[3]); }, 6);
        g.restore(); });
      g = keep; cache.set('pano', c); }
    const off = wrap(T * 26, tot); for (let k = -1; k <= 1; k++) g.drawImage(c, k * tot - off, -TOP, tot, H + TOP);
    for (let s = 0; s <= kinds.length + 1; s++) { const x = s * SEG - off; if (x < -40 || x > W + 40) continue; const q = g.createLinearGradient(x - 24, 0, x + 24, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, 'rgba(255,255,255,0.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - 24, -TOP, 48, H + TOP); }
    g.fillStyle = 'rgba(42,40,36,0.5)'; g.font = '600 64px Jost, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', W / 2, 64 + Math.sin(T * 2) * 3); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillText('?', W / 2 - 2, 62 + Math.sin(T * 2) * 3);
    finish(null);
  };
  return function peekDraw(ctx, id, t, o = {}) {
    S = o.s || 2; TOP = o.top || 0;
    if (ctx.canvas.width !== W * S || ctx.canvas.height !== (H + TOP) * S) { ctx.canvas.width = W * S; ctx.canvas.height = (H + TOP) * S; }
    const key = id + '|' + S + '|' + TOP; cache = caches.get(key); if (cache) caches.delete(key); else { cache = new Map(); if (caches.size >= 4) caches.delete(caches.keys().next().value); } caches.set(key, cache);
    g = ctx; T = t; HZ = '#ffffff'; g.setTransform(S, 0, 0, S, 0, TOP * S); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const def = STAGE_BY_ID[id], fb = { taiga: 'snowbound', vale: 'autumn-ford', sierra: 'olive-terraces', sakura: 'sakura-pass', desert: 'dakar-dunes', glades: 'everglades', keys: 'florida-keys', industrial: 'iron-works', circuit: 'quiet-park', zurich: 'raemistrasse' };
    (PEEK[id] || PEEK[fb[def && def.biome]] || PEEK.random)();
  };
})();

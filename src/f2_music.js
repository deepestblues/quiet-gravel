/* ============================================================
   Generative music: one style per stage, rotating
   jazz trio (swung ii-V walking bass, ride, comping, vibes)
   chamber (classical progressions, cello, harp Alberti, violin line, strings)
   ambient (the original biome pads)
   Every instrument is synthesised; nothing is sampled.
   ============================================================ */
const MUSIC_STYLES = [
  { key: 'jazz', name: 'Jazz trio' },
  { key: 'classical', name: 'Chamber' },
  { key: 'ambient', name: 'Ambient' },
];
const JZ_VOICING = { m7: [3, 7, 10, 14], '7': [10, 14, 16, 21], maj7: [4, 7, 11, 14], m7b5: [3, 6, 10, 12], m6: [3, 7, 9, 14], '7b9': [10, 13, 16, 19] };
const JZ_TONES = { m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7b5: [0, 3, 6, 10], m6: [0, 3, 7, 9], '7b9': [0, 4, 7, 10] };
const JZ_SCALE = { m7: [0, 2, 3, 5, 7, 9, 10], '7': [0, 2, 4, 5, 7, 9, 10], maj7: [0, 2, 4, 7, 9, 11], m7b5: [0, 1, 3, 5, 6, 8, 10], m6: [0, 2, 3, 5, 7, 9, 11], '7b9': [0, 1, 3, 4, 7, 8, 10] };
// [root offset from key, quality, beats]
const JZ_PROGS = [
  [[2, 'm7', 4], [7, '7', 4], [0, 'maj7', 4], [5, 'maj7', 4], [11, 'm7b5', 4], [4, '7b9', 4], [9, 'm6', 8]],
  [[0, 'maj7', 2], [9, '7', 2], [2, 'm7', 2], [7, '7', 2], [4, 'm7', 2], [9, '7b9', 2], [2, 'm7', 2], [7, '7', 2]],
  [[0, 'm7', 8], [5, 'm7', 8], [0, 'm7', 8], [8, '7', 4], [7, '7b9', 4], [0, 'm6', 8]],
  [[0, 'maj7', 4], [0, 'maj7', 4], [5, '7', 4], [5, '7', 4], [2, 'm7', 4], [7, '7', 4], [0, 'maj7', 4], [7, '7b9', 4]],
];
// classical: scale degrees (0-based) per bar; triads come from the scale (harmonic minor for V)
const CL_PROGS = {
  major: [[0, 5, 3, 4], [0, 4, 5, 2, 3, 0, 3, 4], [5, 1, 4, 0, 3, 6, 2, 5, 1, 4, 0, 0], [0, 3, 1, 4, 0, 5, 1, 4]],
  minor: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 3, 6, 2, 5, 1, 4, 0], [0, 4, 5, 3, 0, 3, 4, 4]],
};
const SCALE_MAJ = [0, 2, 4, 5, 7, 9, 11], SCALE_MIN = [0, 2, 3, 5, 7, 8, 10];

const MUSIC = {
  /* ---------- shared instruments ---------- */
  out(a, t, send) {
    const g = a.ctx.createGain(); g.gain.value = a.mstate && a.mstate.key === 'classical' ? 1.8 : 1; g.connect(a.mus); // chamber sits ~5 dB under the trio otherwise
    if (send > 0) { const s = a.ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(a.verb); }
    return g;
  },
  epiano(a, t, m, v, dur, send = 0.25) { // two-operator FM: bell attack, warm tail
    const c = a.ctx, f = a.mtof(m), o = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain();
    o.frequency.value = f; mod.frequency.value = f; mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.5);
    mod.connect(mg); mg.connect(o.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
    o.connect(g); g.connect(this.out(a, t, send)); o.start(t); mod.start(t); o.stop(t + dur + 0.6); mod.stop(t + dur + 0.6);
  },
  bass(a, t, m, v, dur) { // upright: sine body + soft triangle string, quick bloom then decay
    const c = a.ctx, f = a.mtof(m), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(420, t + 0.25);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(v * 0.45, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [type, k, gv] of [['sine', 1, 1], ['triangle', 1, 0.45], ['sine', 2, 0.18]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f * k; const og = c.createGain(); og.gain.value = gv; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.05); }
    lp.connect(g); g.connect(this.out(a, t, 0.08));
  },
  metal(a, t, v, decay, hp) { // six detuned squares, 808-style, plus noise
    const c = a.ctx, sum = c.createGain(); sum.gain.value = 0.16;
    for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f * 1.7; o.connect(sum); o.start(t); o.stop(t + decay + 0.05); }
    const n = a.noise(false), ng = c.createGain(); ng.gain.value = 0.5; n.connect(ng); ng.connect(sum); n.start(t); n.stop(t + decay + 0.05);
    const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 9000; b.Q.value = 0.6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    sum.connect(h); h.connect(b); b.connect(g); g.connect(this.out(a, t, 0.12));
  },
  brush(a, t, v, len) {
    const c = a.ctx, n = a.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(2200, t); bp.frequency.linearRampToValueAtTime(3600, t + len); bp.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + len * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(bp); bp.connect(g); g.connect(this.out(a, t, 0.1)); n.start(t); n.stop(t + len + 0.05);
  },
  vibes(a, t, m, v, dur) { // sine bar + bright partial, motor tremolo
    const c = a.ctx, f = a.mtof(m), g = c.createGain(), tr = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.1);
    lfo.frequency.value = 5.2; lg.gain.value = 0.22; tr.gain.value = 0.78; lfo.connect(lg); lg.connect(tr.gain);
    for (const [k, gv] of [[1, 1], [4, 0.09], [10, 0.025]]) { const o = c.createOscillator(); o.frequency.value = f * k; const og = c.createGain(); og.gain.value = gv; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 1.2); }
    g.connect(tr); tr.connect(this.out(a, t, 0.35)); lfo.start(t); lfo.stop(t + dur + 1.2);
  },
  bowed(a, t, m, v, dur, opts = {}) { // strings: detuned saws, delayed vibrato, slow bow
    const c = a.ctx, f = a.mtof(m), att = opts.att || 0.18, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = opts.lp || 2200; lp.Q.value = 0.6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + att); g.gain.setValueAtTime(v, t + Math.max(att, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (opts.rel || 0.5));
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.3 + Math.random() * 0.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(opts.vib || 7, t + Math.min(0.5, dur * 0.6)); vib.connect(vg);
    for (const dt of [-6, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; vg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + dur + (opts.rel || 0.5) + 0.1); }
    lp.connect(g); g.connect(this.out(a, t, opts.send != null ? opts.send : 0.55)); vib.start(t); vib.stop(t + dur + 1);
  },
  harp(a, t, m, v, dur = 1.6) { // plucked: bright attack, partials decaying at different rates
    const c = a.ctx, f = a.mtof(m), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.6);
    for (const [k, gv, d] of [[1, 1, dur], [2, 0.35, dur * 0.6], [3, 0.12, dur * 0.35]]) {
      const o = c.createOscillator(); o.type = k === 1 ? 'triangle' : 'sine'; o.frequency.value = f * k;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * gv, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.05);
    }
    lp.connect(this.out(a, t, 0.5));
  },

  /* ---------- style setup ---------- */
  start(a, idx, seed) {
    const R = mulberry32((seed || 1) * 7919 + idx * 101), st = MUSIC_STYLES[idx % MUSIC_STYLES.length];
    const s = { key: st.key, R, step: 0, bar: 0 };
    if (st.key === 'jazz') {
      s.bpm = 92 + Math.floor(R() * 26); s.beat = 60 / s.bpm; s.root = 53 + Math.floor(R() * 7); // F..B
      s.prog = JZ_PROGS[Math.floor(R() * JZ_PROGS.length)];
      s.ci = 0; s.cb = 0; s.bassM = s.root - 12; s.mel = null; s.melM = s.root + 19;
    } else if (st.key === 'classical') {
      s.minor = R() < 0.45; s.bpm = 66 + Math.floor(R() * 16); s.beat = 60 / s.bpm; s.root = 55 + Math.floor(R() * 8); // G..D
      const P = CL_PROGS[s.minor ? 'minor' : 'major']; s.prog = P[Math.floor(R() * P.length)];
      s.melM = s.root + 16; s.phrase = 0; s.texture = 0;
    } else { s.beat = 0; }
    a.mstate = s; a.musicT = Math.max(a.musicT || 0, a.ctx.currentTime + 0.15);
  },
  // returns the length of this step in seconds
  step(a, t) {
    const s = a.mstate; if (!s) return 0.25;
    if (s.key === 'jazz') return this.jazz(a, t, s);
    if (s.key === 'classical') return this.classical(a, t, s);
    return this.ambient(a, t, s);
  },

  /* ---------- jazz: swung eighths ---------- */
  jazz(a, t, s) {
    const R = s.R, off = s.step % 2, beatN = s.step >> 1, beatInBar = beatN % 4;
    const ch = s.prog[s.ci], root = s.root + ch[0], q = ch[1];
    const next = s.prog[(s.ci + 1) % s.prog.length], lastBeatOfChord = s.cb === ch[2] - 1;
    if (off === 0) {
      // walking bass: root on the change, chord tones in between, chromatic approach into the next chord
      let target;
      if (s.cb === 0) target = root;
      else if (lastBeatOfChord) target = s.root + next[0] + (R() < 0.6 ? -1 : 1);
      else { const tones = JZ_TONES[q].concat(JZ_SCALE[q].filter(() => R() < 0.3)); const opts = tones.map(iv => root + iv); target = opts[Math.floor(R() * opts.length)]; }
      let m = target; while (m - s.bassM > 6) m -= 12; while (s.bassM - m > 6) m += 12; m = clamp(m, 31, 50); while (m > 50) m -= 12; while (m < 31) m += 12;
      s.bassM = m; this.bass(a, t, m, 0.16 + (s.cb === 0 ? 0.03 : 0), s.beat * 0.95);
      // ride on every beat, hi-hat foot and brush on 2 and 4
      this.metal(a, t, beatInBar % 2 ? 0.05 : 0.07, 0.55, 6500);
      if (beatInBar % 2) { this.metal(a, t, 0.035, 0.05, 7500); this.brush(a, t - 0.02, 0.025, 0.22); }
      // comping: a Charleston-ish stab on the change, the odd push elsewhere
      if ((s.cb === 0 && R() < 0.55) || (s.cb > 0 && R() < 0.12)) this.comp(a, t, root, q, s);
    } else {
      if (beatInBar % 2) this.metal(a, t, 0.04, 0.4, 6500); // the "da" in ding-da-ding
      if (s.cb === 0 && R() < 0.35) this.comp(a, t, root, q, s);
    }
    // vibes improvise in short phrases, resting between them
    if (!s.mel && off === 0 && beatInBar === 0 && R() < 0.4) s.mel = { left: 5 + Math.floor(R() * 8), dir: R() < 0.5 ? 1 : -1 };
    if (s.mel && R() < (off ? 0.55 : 0.8)) {
      const scale = JZ_SCALE[q].map(iv => root + iv), pool = []; for (let o = -24; o <= 24; o += 12) for (const p of scale) { const mm = p + o; if (mm >= 64 && mm <= 84) pool.push(mm); }
      pool.sort((x, y) => x - y);
      let i = pool.findIndex(p => p >= s.melM); if (i < 0) i = pool.length - 1;
      if (R() < 0.2) s.mel.dir *= -1;
      i = clamp(i + s.mel.dir * (R() < 0.75 ? 1 : 2), 0, pool.length - 1); if (i === 0 || i === pool.length - 1) s.mel.dir *= -1;
      // land strong beats on chord tones
      let mm = pool[i]; if (off === 0) { const ct = JZ_TONES[q].map(iv => root + iv); let best = mm, bd = 99; for (const p of pool) { const pc = ((p - root) % 12 + 12) % 12; if (JZ_TONES[q].includes(pc) && Math.abs(p - mm) < bd) { bd = Math.abs(p - mm); best = p; } } if (ct.length) mm = best; }
      s.melM = mm; this.vibes(a, t, mm, 0.05 + R() * 0.02, s.beat * (off ? 0.4 : 0.7));
      if (--s.mel.left <= 0) s.mel = null;
    }
    // advance
    s.step++;
    if (off === 1) { s.cb++; if (s.cb >= ch[2]) { s.cb = 0; s.ci = (s.ci + 1) % s.prog.length; } }
    return s.beat * (off ? 0.36 : 0.64);
  },
  comp(a, t, root, q, s) {
    const v = JZ_VOICING[q].map(iv => root + iv); let lo = Math.min(...v); while (lo < 52) { for (let k = 0; k < v.length; k++) v[k] += 12; lo += 12; } while (Math.max(...v) > 74) { for (let k = 0; k < v.length; k++) v[k] -= 12; }
    const d = s.beat * (0.4 + s.R() * 0.7);
    v.forEach((m, k) => this.epiano(a, t + k * 0.006, m, 0.028, d));
  },

  /* ---------- classical: straight eighths, one chord per bar ---------- */
  triad(s, deg) {
    const sc = s.minor ? SCALE_MIN : SCALE_MAJ;
    // harmonic minor: the third of V is the raised leading tone
    const pick = (d) => { const o = Math.floor(d / 7); let iv = sc[d % 7] + 12 * o; if (s.minor && d % 7 === 6 && deg === 4) iv += 1; return iv; };
    return [pick(deg), pick(deg + 2), pick(deg + 4)];
  },
  classical(a, t, s) {
    const R = s.R, e = s.step % 8, deg = s.prog[s.bar % s.prog.length], tri = this.triad(s, deg).map(iv => s.root + iv);
    if (e === 0 && s.bar % 8 === 0) s.texture = Math.floor(R() * 3); // 0 harp, 1 strings, 2 both
    const harpOn = s.texture !== 1, strOn = s.texture !== 0;
    // cello: root on the bar, fifth on beat 3
    if (e === 0) { let m = tri[0] - 24; while (m < 36) m += 12; this.bowed(a, t, m, 0.05, s.beat * 2, { lp: 900, vib: 5, att: 0.12, send: 0.4 }); }
    if (e === 4) { let m = tri[0] - 24 + 7; while (m < 36) m += 12; this.bowed(a, t, m, 0.04, s.beat * 2, { lp: 900, vib: 5, att: 0.12, send: 0.4 }); }
    // harp Alberti: low, high, middle, high
    if (harpOn) { let base = tri[0]; while (base < 48) base += 12; while (base > 60) base -= 12; const alb = [0, tri[2] - tri[0], tri[1] - tri[0], tri[2] - tri[0]]; this.harp(a, t, base + alb[e % 4], e % 4 ? 0.038 : 0.05, 1.4); }
    // sustained upper strings
    if (strOn && e === 0) { for (const m0 of tri) { let m = m0; while (m < 60) m += 12; while (m > 74) m -= 12; this.bowed(a, t + R() * 0.03, m, 0.018, s.beat * 4, { att: 0.5, rel: 0.9, lp: 1800, vib: 5 }); } }
    // violin line: chord tone on the beat, steps between, a cadence every fourth bar
    const phraseBar = s.bar % 4, rest = s.bar % 16 >= 12 && s.texture === 0;
    if (!rest && (e % 2 === 0) && !(phraseBar === 3 && e > 2)) {
      const sc = (s.minor ? SCALE_MIN : SCALE_MAJ).map(iv => s.root + iv), pool = [];
      for (let o = -12; o <= 24; o += 12) for (const p of sc) { const mm = p + o; if (mm >= 67 && mm <= 88) pool.push(mm); }
      pool.sort((x, y) => x - y);
      let mm;
      if (e === 0 || e === 4 || phraseBar === 3) { // strong beats: nearest chord tone (cadence lands on the root)
        const tones = phraseBar === 3 ? [tri[0]] : tri; let best = s.melM, bd = 99;
        for (const p of pool) if (tones.some(tt => ((p - tt) % 12 + 12) % 12 === 0) && Math.abs(p - s.melM) < bd) { bd = Math.abs(p - s.melM); best = p; }
        mm = best;
      } else { let i = pool.indexOf(s.melM); if (i < 0) i = pool.findIndex(p => p >= s.melM); i = clamp(i + (R() < 0.5 ? 1 : -1) * (R() < 0.85 ? 1 : 2), 0, pool.length - 1); mm = pool[i]; }
      const long = phraseBar === 3 ? s.beat * 3.6 : e === 0 && R() < 0.3 ? s.beat * 1.9 : s.beat * 0.95;
      const play = phraseBar === 3 ? e === 0 : !(long > s.beat && e % 4 === 2) && R() < 0.9;
      if (play) { s.melM = mm; this.bowed(a, t, mm, 0.035, long, { att: 0.07, rel: 0.35, lp: 3000, vib: 11, send: 0.5 }); }
    }
    s.step++; if (s.step % 8 === 0) s.bar++;
    return s.beat / 2;
  },

  /* ---------- ambient: the original biome pads and plucks ---------- */
  ambient(a, t, s) {
    const M = { sierra: { root: 50, beat: 0.86, prog: [[0, 7, 16, 21], [-2, 5, 14, 17], [5, 12, 16, 21], [0, 7, 14, 19]] },
      taiga: { root: 45, beat: 0.95, prog: [[0, 7, 15, 19], [-4, 3, 12, 15], [3, 10, 14, 19], [-2, 5, 14, 17]] },
      vale: { root: 52, beat: 0.9, prog: [[0, 7, 15, 22], [5, 12, 15, 21], [-2, 5, 14, 17], [0, 10, 15, 19]] } }[a.env.biome] || null;
    if (!M) return 0.4;
    const stp = s.step;
    if (stp % 16 === 0) { if (stp > 0) a.chord = (a.chord + (Math.random() < 0.7 ? 1 : 2)) % M.prog.length; a.pad(t, M.root, M.prog[a.chord], M.beat * 8); }
    const ch = M.prog[a.chord];
    if (Math.random() < 0.5 && stp % 16 > 1) { const pool = ch.map(v => v + 24).concat(ch.slice(1, 3).map(v => v + 36)); a.pluck(t, M.root + pool[(stp * 3 + Math.floor(Math.random() * 2)) % pool.length], 0.035 + Math.random() * 0.03); }
    s.step++;
    return M.beat / 2;
  },
};

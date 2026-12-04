/* ============================================================
   Generative music: one style for the menu, one per stage driven, rotating (musicFor in g_game)
   jazz trio (swung ii-V walking bass, ride, comping, vibes)
   piano (two recordings from Pixabay, sfx/piano.mp3 and sfx/piano2.mp3, played in turn; credits in sfx/CREDITS.md)
   ambient (the original biome pads)
   The trio and the pads are synthesised; the piano is recorded.
   ============================================================ */
const MUSIC_STYLES = [
  { key: 'jazz', name: 'Jazz trio' },
  { key: 'piano', name: 'Piano' },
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

const MUSIC = {
  /* ---------- shared instruments ---------- */
  out(a, t, send) {
    const g = a.ctx.createGain(); g.connect(a.mus);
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

  /* ---------- style setup ---------- */
  start(a, idx, seed) {
    const R = mulberry32((seed || 1) * 7919 + idx * 101), st = MUSIC_STYLES[idx % MUSIC_STYLES.length];
    const s = { key: st.key, R, step: 0, bar: 0 };
    if (st.key === 'jazz') {
      s.bpm = 92 + Math.floor(R() * 26); s.beat = 60 / s.bpm; s.root = 53 + Math.floor(R() * 7); // F..B
      s.prog = JZ_PROGS[Math.floor(R() * JZ_PROGS.length)];
      s.ci = 0; s.cb = 0; s.bassM = s.root - 12; s.mel = null; s.melM = s.root + 19;
    } else { s.beat = 0; }
    this.pianoStop(a); a.mstate = s; a.musicT = Math.max(a.musicT || 0, a.ctx.currentTime + 0.15);
    if (st.key === 'piano') this.piano(a); // after mstate: with the recordings decoded it plays at once, and checks the style
  },
  // returns the length of this step in seconds
  step(a, t) {
    const s = a.mstate; if (!s) return 0.25;
    if (s.key === 'jazz') return this.jazz(a, t, s);
    if (s.key === 'piano') return 0.5; // the recording plays by itself (piano)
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

  /* ---------- piano: the recordings (window.SFX.piano, a list), decoded once, played one after the other while the style
     lasts; each time the style comes round it starts with the next one, so both are heard ---------- */
  PIANO_GAIN: 0.75, // as loud as the jazz trio on the music bus (measured RMS; both tracks are at -20 LUFS)
  piano(a) {
    const SF = window.SFX, c = a.ctx;
    const play = (bufs, k) => {
      if (!a.mstate || a.mstate.key !== 'piano' || a.pianoSrc) return; // another style came first, or already playing
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = bufs[k];
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(this.PIANO_GAIN, c.currentTime + 1.2);
      src.connect(g); g.connect(a.mus); src.start();
      const me = { src, g }; a.pianoSrc = me;
      src.onended = () => { if (a.pianoSrc !== me) return; a.pianoSrc = null; play(bufs, (k + 1) % bufs.length); }; // stopped: pianoStop cleared it first
    };
    const first = () => { const k = (a.pianoNext || 0) % a.pianoBufs.length; a.pianoNext = k + 1; play(a.pianoBufs, k); };
    if (a.pianoBufs) { first(); return; }
    const urls = SF && SF.piano && [].concat(SF.piano);
    if (!urls || !urls.length || a.pianoLoading || !c.decodeAudioData || typeof fetch !== 'function') return;
    a.pianoLoading = true;
    Promise.all(urls.map(u => fetch(u).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no)))))
      .then(bufs => { a.pianoBufs = bufs; first(); }).catch(() => { }).finally(() => { a.pianoLoading = false; });
  },
  pianoStop(a) {
    const p = a.pianoSrc; if (!p) return; a.pianoSrc = null;
    const t = a.ctx.currentTime; p.g.gain.setTargetAtTime(0.0001, t, 0.4); p.src.stop(t + 2);
  },

  /* ---------- ambient: the original biome pads and plucks ---------- */
  ambient(a, t, s) {
    const T = { sierra: { root: 50, beat: 0.86, prog: [[0, 7, 16, 21], [-2, 5, 14, 17], [5, 12, 16, 21], [0, 7, 14, 19]] },
      taiga: { root: 45, beat: 0.95, prog: [[0, 7, 15, 19], [-4, 3, 12, 15], [3, 10, 14, 19], [-2, 5, 14, 17]] },
      vale: { root: 52, beat: 0.9, prog: [[0, 7, 15, 22], [5, 12, 15, 21], [-2, 5, 14, 17], [0, 10, 15, 19]] } }, M = T[G.musicKey === 'menu' ? 'sierra' : a.env.biome] || T.sierra; // the menu keeps to one, and so do the regions without pads of their own
    const stp = s.step;
    if (stp % 16 === 0) { if (stp > 0) a.chord = (a.chord + (Math.random() < 0.7 ? 1 : 2)) % M.prog.length; a.pad(t, M.root, M.prog[a.chord], M.beat * 8); }
    const ch = M.prog[a.chord];
    if (Math.random() < 0.5 && stp % 16 > 1) { const pool = ch.map(v => v + 24).concat(ch.slice(1, 3).map(v => v + 36)); a.pluck(t, M.root + pool[(stp * 3 + Math.floor(Math.random() * 2)) % pool.length], 0.035 + Math.random() * 0.03); }
    s.step++;
    return M.beat / 2;
  },
};

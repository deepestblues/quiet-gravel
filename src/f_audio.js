/* ============================================================
   Procedural audio: engine, surfaces, impacts, co-driver, ambience, music
   ============================================================ */
// sfx/crowd.mp3: where each recorded cheer sits (s), and the steady stretch the crowd bed loops
const CROWD_TAKES = [[0, 9], [9.25, 15.25], [15.5, 29]], CROWD_BED = [17, 28.4];
// impact sounds (AU.material, AU.personHit): metal: the ring's partials (Hz); glassFrom: a house's windows break from
// this severity; bumpFull: the bump speed (m/s) heard as a full-strength hit, bumpMax its cap; person: vFull m/s is a
// full thump, heard to `hear` m from your car, at most one every `gap` s
const IMPACT = { gain: 1.4, metal: [523, 1187, 1931, 2871, 3967], glassFrom: 0.3, bumpFull: 20, bumpMax: 0.45,
  person: { gain: 1.3, vFull: 22, hear: 70, gap: 0.06 } };
// a collider's kind (or a crash's own word for it) to the material it sounds like
const IMPACT_MAT = { house: 'building', wall: 'stone', rock: 'stone', ramp: 'stone', pole: 'metal', container: 'metal',
  rail: 'metal', train: 'metal', tram: 'metal', jet: 'metal', pipeline: 'metal', car: 'metal', tree: 'wood', logs: 'wood',
  hay: 'soft', snow: 'soft', ground: 'ground', building: 'building', metal: 'metal', wood: 'wood', stone: 'stone', glass: 'glass', soft: 'soft' };
const impactMat = (kind) => kind ? IMPACT_MAT[kind] || 'stone' : null;
// the jets (AU.jetPlay): loudness, and where in sfx/jet.mp3 the jet is overhead (s: where it is loudest)
const JET_MIX = { vol: 1.2, peak: 3.7 }; // (the roar sets in 2.4 s in and is loudest from 3.6 to 4.1)
const HELI_SND = { hz: 11.5, vol: 0.55 }; // blade beats a second; loudness
// the airboats (AU.boatVoice): voices at most, loudness (vol, at the reference distance), the mix of engine, the blades' air
// and thump; glBoatSounds in c3_florida sets distance, side, revs and speed
const BOAT_SND = { voices: 5, vol: 0.57, eng: 0.08, air: 1.0, thump: 0.6, blade: [10, 18], decay: 7, rpm0: 1900, rpmV: 95 }; // blade: blade passes a second idling and at 35 m/s; decay: how fast each thump dies; the engine's revs: rpm0 + rpmV per m/s
/* each car's engine voice, heard only (the drive's rpm, gears and redline are the same for every car, so nothing drives
   differently): pitch moves the whole sound, rev stretches the revs above idle, so the top of the rev range (and the
   limiter) sounds higher (rev > 1) or lower (rev < 1) while idle stays where it is. A car not listed sounds as the Cuneo */
const ENGINE_VOICE = {
  cuneo: { pitch: 1, rev: 1 },
  meridian: { pitch: 1.04, rev: 1.04 },
  seiza: { pitch: 1.06, rev: 1.05 },
  piuma: { pitch: 1.1, rev: 1.22 },   // a tiny engine that screams: the redline sounds ~9400 rpm
  taurus: { pitch: 0.84, rev: 0.92 }, // the V8 burbles low
  fjord: { pitch: 0.9, rev: 0.95 },
  mesa: { pitch: 0.78, rev: 0.9 },    // the pick-up: deep and lazy
};
/* each car's misfires (AU.popStep): rate, how often it pops (its gaps divided by it); vol, how loud; air 'anti', an
   anti-lag that bangs near-constantly in the air on the gas (POP.airGap): only the Seiza. Every other car pops in the
   air now and then (POP.airGapN). A car not listed pops as the Cuneo (Hanno, 2026-12-07: the constant air pops too
   much as the default; the Piuma a lot of quieter ones) */
const POP_CAR = {
  piuma: { rate: 1.7, vol: 0.6 },                // the tiny engine: lots of little pops
  seiza: { rate: 1.1, vol: 1.05, air: 'anti' }, // anti-lag: bangs the whole way through a jump on the gas
  taurus: { rate: 0.85, vol: 1.15 },             // the V8: fewer, deeper
  mesa: { rate: 0.6, vol: 0.9 },
};
const REV = { slip: 0.2, beta: 0.2, gas: 0.5, v: 4, hold: 0.15, up: 12, down: 7, near: 150, hz: 13, dip: 600, cut: 0.3 }; // the rev limiter (AU.revs)
// misfires on the limiter (AU.popStep): held on it (within REV.near of the redline, throttle over thr) for t0 s (t0c in a
// hairpin) the exhaust starts to pop, building up to full over ramp s; a pop every gap s (the shorter end at full), dbl of
// them a double bang; lifting off (throttle under lift) after a hard stretch crackles on for over [n0, n1] pops in overT s;
// vol: loudness on the engine's slider. How often goes by how tight the road is round the car (q, roadTight in g_game):
// at full rate in a hairpin (q 1), the gaps 1/mid as long in a corner just tight enough to count (q qMin); below that
// (open road, a sweeper, the top of a long straight) one single pop at most every calm s, and no overrun crackle
// (Hanno, 2026-12-07: a lot only into and through hairpins and tight corners, maybe one on a long straight; then a bit more
// in real hairpins: at q 1 the gaps hp times shorter, dbl2 double bangs, overHp crackles on the overrun). In the air (over
// air s, any jump) on the gas the wheels spin free, the revs hit the limiter (AU.revs) and it pops from take-off: a bang
// every airGapN s (airDblN double), landing or lifting crackling on with overAirN; a car with anti-lag (POP_CAR air 'anti',
// the Seiza) bangs near-constantly, every airGap s (airDbl double), and crackles overAir. It counts as a hairpin until
// airHold s after landing (AU.jumpQ). Each car's rate and loudness: POP_CAR
const POP = { thr: 0.9, t0: 0.6, t0c: 0.25, ramp: 0.5, gap: [0.26, 0.68], dbl: 0.08, dbl2: 0.16, hp: 1.35, lift: 0.3, over: [1, 2], overHp: [2, 3], overT: 0.9, vol: 1.1, qMin: 0.2, mid: 0.35, calm: 9, air: 0.08, airHold: 0.7, airGap: [0.05, 0.13], airDbl: 0.3, overAir: [3, 5], airGapN: [0.22, 0.45], airDblN: 0.08, overAirN: [1, 3] };
const AU = {
  ctx: null, ready: false, muted: false, musicOn: true, musK: 1, // musK: the music's share while something asks for less of it (the full replay, musicLevel)
  pops: [], // every bang played this frame (p, delay, ...): the full replay records them (g_game) and plays them again
  init(offline) {
    if (this.ctx) { this.unlock(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC && !offline) return;
    let c; try { c = this.ctx = offline || new AC(); } catch (e) { return; } // no context (too many open, blocked): no sound, but the key and click handlers behind firstGesture still run
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : TUNE.v.volMaster;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = TUNE.v.volSfx; this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = TUNE.v.volAmb; this.amb.connect(this.master);
    // music runs through a ducking stage so the co-driver always cuts through
    this.duck = c.createGain(); this.duck.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = this.musicOn ? TUNE.v.volMusic * this.musK : 0; this.mus.connect(this.duck);
    this.voice = c.createGain(); this.voice.gain.value = TUNE.v.volVoice;
    // intercom band: a touch of radio, still clear
    const vhp = c.createBiquadFilter(); vhp.type = 'highpass'; vhp.frequency.value = 220;
    const vlp = c.createBiquadFilter(); vlp.type = 'lowpass'; vlp.frequency.value = 4600;
    this.voice.connect(vhp); vhp.connect(vlp); vlp.connect(this.master);
    // noise buffer
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // reverb
    const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = c.createConvolver(); this.verb.buffer = ir;
    const vg = c.createGain(); vg.gain.value = 0.55; this.verb.connect(vg); vg.connect(this.mus);
    this.delay = c.createDelay(1.5); this.delay.delayTime.value = 0.66;
    const fb = c.createGain(); fb.gain.value = 0.33; this.delay.connect(fb); fb.connect(this.delay);
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200; this.delay.connect(dlp); dlp.connect(this.verb); dlp.connect(this.mus);
    this.buildEngine(); this.buildLoops();
    this.ready = true;
    if (!offline) this.unlock();
    this.musicT = c.currentTime + 0.3; this.ambT = c.currentTime + 0.3; this.chord = 0;
    MUSIC.start(this, this.styleIdx || 0, this.styleSeed || 1);
    this.loadVoice();
    if (!offline) setInterval(() => this.schedule(), 90);
  },
  /* music style per stage */
  styleIdx: 0, styleSeed: 1,
  setStyle(idx, seed) { this.styleIdx = idx; this.styleSeed = seed; if (this.ready) MUSIC.start(this, idx, seed); },
  styleName() { return MUSIC_STYLES[this.styleIdx % MUSIC_STYLES.length].name; },
  /* recorded co-driver: decode the embedded clips once */
  loadVoice() {
    if (typeof VOICE_CLIPS === 'undefined') return;
    this.vclips = {};
    for (const k in VOICE_CLIPS) {
      try {
        const bin = atob(VOICE_CLIPS[k]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const p = this.ctx.decodeAudioData(u.buffer, (b) => { this.vclips[k] = b; }, () => { });
        if (p && p.catch) p.catch(() => { });
      } catch (e) { }
    }
  },
  noteTokens(n) {
    const tk = [];
    if (n.kind === 'corner') { tk.push(n.loop ? (n.dir === 'L' ? 'LPL' : 'LPR') : n.hairpin ? (n.dir === 'L' ? 'HPL' : 'HPR') : n.dir + n.sev); for (const m of n.mods) tk.push(m === "don't cut" ? 'dontcut' : m); }
    else if (n.kind === 'tram') tk.push(n.dir === 'L' ? 'TRL' : 'TRR');
    else tk.push(n.kind === 'md' ? 'md_' + n.sec : n.kind); // (Meltdown's obstacles, each by its name)
    if (n.link) tk.push(n.link === 'into' ? 'into' : 'd' + n.link);
    return tk;
  },
  speak(n) {
    if (!this.vclips) return false;
    let tk = this.noteTokens(n);
    if (!tk.every(k => this.vclips[k])) return false;
    const c = this.ctx, now = c.currentTime; let t = Math.max(now + 0.03, this.voiceBusy);
    const backlog = t - now;
    if (backlog > 2.4) return true;                                       // too far behind: the card still shows, the voice skips this one
    if (backlog > 0.9) tk = tk.filter((k, i) => i === 0 || k === 'dontcut' || k === 'into'); // hurry: keep only what matters
    const rate = backlog > 0.5 ? 1.12 : 1.0;
    this.click(t); t += 0.045; const t0 = t;
    for (const k of tk) {
      const b = this.vclips[k], src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = 1.8;
      src.connect(g); g.connect(this.voice); src.start(t); t += b.duration / rate + 0.025;
    }
    this.click(t); this.voiceBusy = t + 0.06;
    this.duck.gain.setTargetAtTime(0.4, t0 - 0.05, 0.04); this.duck.gain.setTargetAtTime(1, t + 0.05, 0.35);
    return true;
  },
  /* Phones (iOS above all) only start sound from inside a tap, mute web audio with the silent switch, and leave the
     context 'interrupted' after a call or an app switch. Called on every tap: resume whatever state it is in, play
     one silent sample (the unlock), and ask for media playback so the silent switch doesn't mute the game. */
  unlock() {
    const c = this.ctx; if (!c || !c.resume) return;
    if (c.state !== 'running' && !(this.hold && this.hold())) c.resume().catch(() => { }); // not while paused or in the background (soundHeld in g_game)
    if (this.unlocked) return; this.unlocked = true;
    try { const b = c.createBuffer(1, 1, 22050), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (e) { }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
    // older iOS has no audioSession: a silent looping <audio> element moves the page onto the media channel instead
    if (!navigator.audioSession && /iP(hone|ad|od)/.test(navigator.userAgent + (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform) ? 'iPad' : ''))) {
      const n = 4000, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer), w = (o, t) => { for (let k = 0; k < t.length; k++) buf[o + k] = t.charCodeAt(k); };
      w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true); buf.fill(128, 44);
      const a = document.createElement('audio'); a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => { }); this.silentEl = a;
    }
  },
  noise(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; },
  buildEngine() {
    const c = this.ctx;
    const o1 = c.createOscillator(); o1.type = 'sawtooth';
    const o2 = c.createOscillator(); o2.type = 'square';
    const o3 = c.createOscillator(); o3.type = 'sawtooth'; o3.detune.value = 9;
    const g1 = c.createGain(); g1.gain.value = 0.5; const g2 = c.createGain(); g2.gain.value = 0.35; const g3 = c.createGain(); g3.gain.value = 0.18;
    o1.connect(g1); o2.connect(g2); o3.connect(g3);
    const sh = c.createWaveShaper(); const curve = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; curve[i] = Math.tanh(x * 2.2); } sh.curve = curve;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5; lp.frequency.value = 500;
    const out = c.createGain(); out.gain.value = 0;
    g1.connect(sh); g2.connect(sh); g3.connect(sh); sh.connect(lp); lp.connect(out); out.connect(this.sfx);
    o1.start(); o2.start(); o3.start();
    this.eng = { o1, o2, o3, lp, out };
  },
  buildLoops() {
    const c = this.ctx;
    const mk = (type, f, q) => { const n = this.noise(); const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(g); n.start(); return { n, fl, g }; };
    this.gravel = mk('bandpass', 1600, 0.6); this.gravel.g.connect(this.sfx);
    this.squeal = mk('bandpass', 1500, 9); this.squeal.g.connect(this.sfx);
    const so = c.createOscillator(); so.type = 'triangle'; so.frequency.value = 980; const sg = c.createGain(); sg.gain.value = 0; so.connect(sg); sg.connect(this.sfx); so.start(); this.sqOsc = { o: so, g: sg };
    this.wind = mk('lowpass', 500, 0.4); this.wind.g.connect(this.amb);
    // crowd bed: a murmur that swells into a roar. Two vowel-ish noise bands, a low rumble, and a wobble so it breathes
    this.crowdA = mk('bandpass', 720, 1.4); this.crowdB = mk('bandpass', 1650, 1.8); this.crowdL = mk('lowpass', 320, 0.5);
    this.crowdOut = c.createGain(); this.crowdOut.gain.value = 0;
    for (const b of [this.crowdA, this.crowdB, this.crowdL]) { b.g.gain.value = b === this.crowdL ? 0.6 : 1; b.g.connect(this.crowdOut); }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.37; lg.gain.value = 260; lfo.connect(lg); lg.connect(this.crowdA.fl.frequency); lfo.start();
    this.crowdOut.connect(this.amb); this.crowdLvl = 0;
    // the real crowd (sfx/crowd.mp3: three cheers back to back, CROWD_TAKES). Once it decodes, the bed loops the steady
    // middle of the long one and cheer() plays a piece of one; until then, or if it fails, the synthesised crowd stands in
    const SF = window.SFX;
    if (SF && SF.crowd && c.decodeAudioData && typeof fetch === 'function') fetch(SF.crowd).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(buf => {
      const s = c.createBufferSource(), lp = c.createBiquadFilter(); s.buffer = buf; s.loop = true; s.loopStart = CROWD_BED[0]; s.loopEnd = CROWD_BED[1];
      lp.type = 'lowpass'; lp.frequency.value = 1200; s.connect(lp); lp.connect(this.crowdOut); s.start(0, CROWD_BED[0]);
      for (const n of [this.crowdA, this.crowdB, this.crowdL]) n.g.disconnect();
      this.crowdBuf = buf; this.crowdBedLp = lp;
    }).catch(() => { });
    // gallery echo: the engine and tyres also feed a short slapback with a darker, longer tail, faded in inside a tunnel
    this.echo = c.createGain(); this.echo.gain.value = 0;
    const ed = c.createDelay(0.5); ed.delayTime.value = 0.085; const efb = c.createGain(); efb.gain.value = 0.42; const elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1900;
    this.echo.connect(ed); ed.connect(elp); elp.connect(efb); efb.connect(ed); elp.connect(this.sfx);
    const ed2 = c.createDelay(0.5); ed2.delayTime.value = 0.21; const eg2 = c.createGain(); eg2.gain.value = 0.5; this.echo.connect(ed2); ed2.connect(eg2); eg2.connect(elp);
    this.rain = mk('highpass', 1400, 0.3); const rlp = c.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 7000; this.rain.g.disconnect(); this.rain.g.connect(rlp); rlp.connect(this.amb);
  },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : TUNE.v.volMaster, this.ctx.currentTime, 0.05); },
  setMusic(on) { this.musicOn = on; if (this.mus) this.mus.gain.setTargetAtTime(on ? TUNE.v.volMusic * this.musK : 0, this.ctx.currentTime, 0.4); },
  musicLevel(k) { if (k === this.musK) return; this.musK = k; if (this.mus) this.mus.gain.setTargetAtTime(this.musicOn ? TUNE.v.volMusic * k : 0, this.ctx.currentTime, 0.6); },
  // settings sliders: push the bus levels live
  applyMix() {
    if (!this.ready) return; const t = this.ctx.currentTime, V = TUNE.v;
    this.master.gain.setTargetAtTime(this.muted ? 0 : V.volMaster, t, 0.05); this.sfx.gain.setTargetAtTime(V.volSfx, t, 0.05);
    this.amb.gain.setTargetAtTime(V.volAmb, t, 0.05); this.mus.gain.setTargetAtTime(this.musicOn ? V.volMusic * this.musK : 0, t, 0.05); this.voice.gain.setTargetAtTime(V.volVoice, t, 0.05);
  },
  env: { biome: 'sierra', tod: 0, weather: 'clear' },
  setEnv(e) { this.env = Object.assign({}, e); },
  /* the rev limiter: drifting on the gas spins the engine up to the redline, where the ignition cuts in and out. Only what
     you hear (and what a replay records): the car's drive doesn't know of it, so nothing drives differently.
     slip/beta: how sideways counts as a drift (rad); up/down: how fast the revs go up and come back (1/s); hz: cuts a
     second; dip: how far each drops the revs; cut: the engine's loudness while cut */
  revs(c, dt, live, thr = c.throttle) { // thr: the gas you hold (the car's own throttle reads 0 in the air: its pedals only act on the ground)
    const air = live && !c.grounded && !c.tumble && c.airT > POP.air && !c.reverse && thr > REV.gas; // a big jump on the gas: the wheels spin free
    const on = air || (live && c.grounded && !c.reverse && thr > REV.gas && Math.hypot(c.vx, c.vz) > REV.v && (Math.abs(c.slipR || 0) > REV.slip || Math.abs(c.beta || 0) > REV.beta));
    if (on) this.revHold = REV.hold; else this.revHold = Math.max(0, (this.revHold || 0) - dt);
    const go = on || (this.revHold > 0 && thr > REV.gas && live);
    this.rev = damp(this.rev || 0, go ? 1 : 0, go ? REV.up : REV.down, dt);
    return lerp(c.rpm, Math.max(c.rpm, TUNE.v.redline), this.rev);
  },
  /* misfires on the limiter: hard on it the ignition cut lets unburnt fuel into a hot exhaust, where it goes off. Sound
     and flames only (popFlames in g4_extras): the car's drive knows nothing of it. Returns this frame's pop (0..1), 0 for none */
  // how much a big jump counts as a hairpin for the misfires (1 in the air on a big jump and airHold s after landing, else 0)
  jumpQ(c, dt, live) {
    this.inAir = live && !c.grounded && !c.tumble && c.airT > POP.air;
    if (this.inAir) this.jumpT = POP.airHold; else this.jumpT = Math.max(0, (this.jumpT || 0) - (c.grounded ? dt : 0));
    return this.jumpT > 0 ? 1 : 0;
  },
  popStep(dt, rpm, thr, live, q = 1, car) {
    const pc = POP_CAR[car] || {}, rate = pc.rate || 1, pv = pc.vol || 1, anti = pc.air === 'anti';
    // in the air on the gas: a near-constant run of bangs from take-off (no build-up); landing or lifting crackles on
    if (live && this.inAir && thr > POP.thr) {
      this.airOn = true; this.limT = 0; this.popT = (this.popT || 0) - dt;
      if (this.popT > 0) return 0;
      const g = anti ? POP.airGap : POP.airGapN; this.popT = lerp(g[0], g[1], Math.random()) / rate;
      const p = 0.6 + Math.random() * 0.4; this.pop(p * pv); if (Math.random() < (anti ? POP.airDbl : POP.airDblN)) this.pop(p * 0.7 * pv, 0.03 + Math.random() * 0.03);
      return p;
    }
    if (this.airOn) { this.airOn = false; if (live) { { const o = anti ? POP.overAir : POP.overAirN; this.overN = Math.round(lerp(o[0], o[1], Math.random())); } this.overEnd = POP.overT; this.popT = Math.min(this.popT || 0, 0.04); this.fastOver = true; } }
    const on = live && rpm > TUNE.v.redline - REV.near && thr > POP.thr, tight = q >= POP.qMin, t0 = lerp(POP.t0, POP.t0c, q);
    this.calmT = Math.max(0, (this.calmT || 0) - dt);
    if (on) this.limT = (this.limT || 0) + dt;
    else {
      if (live && tight && this.limT > t0 + POP.ramp * 0.5 && thr < POP.lift) { const o = q > 0.8 ? POP.overHp : POP.over; this.overN = Math.round(lerp(o[0], o[1], Math.random())); this.overEnd = POP.overT; } // lifted off into a tight corner: crackle on the overrun
      this.limT = 0;
    }
    if (!live) this.overN = 0;
    if (!(this.overN > 0)) this.fastOver = false;
    if (this.overN > 0) this.overEnd -= dt;
    const k = on ? clamp((this.limT - t0) / POP.ramp, 0, 1) : this.overN > 0 && this.overEnd > 0 ? 0.6 : 0;
    this.popT = (this.popT || 0) - dt;
    if (k <= 0 || this.popT > 0) return 0;
    if (!tight && on) { if (this.calmT > 0) return 0; this.calmT = POP.calm / rate; } // open road: one now and then
    this.popT = (!on && this.fastOver ? lerp(POP.airGap[0], POP.airGap[1], Math.random()) * 1.6 // the crackle after the air: quick
      : lerp(POP.gap[1], POP.gap[0], k) * (0.5 + Math.random()) / (tight ? lerp(POP.mid, POP.hp, (q - POP.qMin) / (1 - POP.qMin)) : 1)) / rate;
    if (!on) this.overN--;
    const p = (on ? 0.35 + 0.65 * k : 0.5) * (0.6 + Math.random() * 0.4);
    this.pop(p * pv); if (tight && Math.random() < lerp(POP.dbl, POP.dbl2, q) * k) this.pop(p * 0.7 * pv, 0.03 + Math.random() * 0.03);
    return p;
  },
  // one bang out of the exhaust: a gritty band-passed crack, a low thud under it, a few crackles after
  pop(p, dl = 0) {
    if (!this.ready) return; this.pops.push(p, dl); const c = this.ctx, t = c.currentTime + dl, v = POP.vol * TUNE.v.volEngine * p;
    if (v <= 0) return;
    const bus = c.createGain(); bus.gain.value = v; bus.connect(this.sfx);
    if (!this._popGrit) { const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 127.5 - 1) * 4); this._popGrit = cv; }
    const ws = c.createWaveShaper(); ws.curve = this._popGrit; ws.connect(bus);
    { const n = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(700 + Math.random() * 700, t); bp.frequency.exponentialRampToValueAtTime(260, t + 0.06);
      const g = c.createGain(); this.env1(g, t, 0.0015, 0.9, 0.05 + Math.random() * 0.04); n.connect(bp); bp.connect(g); g.connect(ws); n.start(t, Math.random() * 1.5); n.stop(t + 0.16); }
    { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110 + Math.random() * 40, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.08);
      const g = c.createGain(); this.env1(g, t, 0.002, 0.9, 0.11); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.14); }
    const nc = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < nc; i++) {
      const tt = t + 0.015 + Math.random() * 0.07, n = this.noise(false), hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.Q.value = 1.5; hp.frequency.value = 1800 + Math.random() * 3200;
      const g = c.createGain(); this.env1(g, tt, 0.0008, 0.25 + Math.random() * 0.25, 0.006 + Math.random() * 0.012); n.connect(hp); hp.connect(g); g.connect(bus); n.start(tt, Math.random() * 1.5); n.stop(tt + 0.04);
    }
    setTimeout(() => bus.disconnect(), (dl + 0.4) * 1000);
  },
  /* per-frame update */
  update(s) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, k = 0.04;
    const lim = s.active && s.rpm > TUNE.v.redline - REV.near, off = lim && (t * REV.hz) % 1 > 0.5, rpm = off ? s.rpm - REV.dip : s.rpm, ek = lim ? 0.012 : k;
    const ev = ENGINE_VOICE[s.car] || ENGINE_VOICE.cuneo, idle = 950, heard = idle + (rpm - idle) * ev.rev; // the car's own voice
    const f = heard / 30 * ev.pitch;
    const e = this.eng;
    e.o1.frequency.setTargetAtTime(f, t, ek); e.o2.frequency.setTargetAtTime(f * 0.5, t, ek); e.o3.frequency.setTargetAtTime(f * 2.01, t, ek);
    e.lp.frequency.setTargetAtTime((300 + s.throttle * 1400 + heard * 0.18) * ev.pitch, t, k);
    const eg = s.active ? (0.026 + s.throttle * 0.04) * (off ? REV.cut : s.shift && !lim ? 0.35 : 1) * TUNE.v.volEngine : 0; // engine sits under the co-driver
    e.out.gain.setTargetAtTime(eg, t, lim ? 0.01 : 0.03);
    // surface crunch
    const loose = s.surface === 'gravel' || s.surface === 'snow' || s.surface === 'mud' || s.surface === 'sand' || s.surface === 'off';
    const sp = s.active && s.grounded ? s.speed : 0;
    let gg = 0, gf = 1600;
    if (loose) { gg = clamp(sp / 30, 0, 1) * 0.22 * (0.75 + Math.random() * 0.5) + clamp(s.slip, 0, 1) * 0.18; gf = s.surface === 'snow' ? 850 : s.surface === 'mud' ? 420 : s.surface === 'sand' ? 1250 : s.surface === 'off' ? 1100 : 1700; }
    else gg = clamp(sp / 40, 0, 1) * 0.035;
    this.gravel.g.gain.setTargetAtTime(gg * TUNE.v.volSurface, t, 0.05); this.gravel.fl.frequency.setTargetAtTime(gf * (0.9 + Math.random() * 0.2), t, 0.05);
    // squeal on hard surfaces
    const sq = !loose && s.grounded && s.active ? clamp((s.slip - 0.12) * 2.2, 0, 1) * clamp(sp / 8, 0, 1) : 0;
    this.squeal.g.gain.setTargetAtTime(sq * 0.12 * TUNE.v.volSurface, t, 0.04); this.sqOsc.g.gain.setTargetAtTime(sq * 0.025 * TUNE.v.volSurface, t, 0.04);
    this.sqOsc.o.frequency.setTargetAtTime(880 + s.slip * 300 + Math.sin(t * 23) * 25, t, 0.03);
    // ambience
    // the stage's own weather (rain, a sandstorm) only while the stage is shown: on the title it hides, and the rain of
    // the last stage driven (or watched, the leader's replay) went on over the menu
    const en = this.env, here = this.here = s.stage !== false, storm = here ? GFX.storm || 0 : 0, windAmt = (en.biome === 'taiga' ? 0.16 : 0.08) + storm * 0.5; // a sandstorm howls
    this.wind.g.gain.setTargetAtTime(windAmt * (0.6 + 0.4 * Math.sin(t * 0.13) * Math.sin(t * 0.07 + 1)), t, 0.5);
    this.wind.fl.frequency.setTargetAtTime((en.biome === 'taiga' ? 750 : 450) + storm * 1100, t, 1);
    this.rain.g.gain.setTargetAtTime(here && en.weather === 'rain' ? 0.16 : 0, t, 0.5);
  },
  /* one-shots */
  env1(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  thump(strength) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    const g = c.createGain(); this.env1(g, t, 0.005, clamp(strength * 0.09, 0.05, 0.7), 0.3); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.4);
    const n = this.noise(false); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const ng = c.createGain(); this.env1(ng, t, 0.003, clamp(strength * 0.05, 0.02, 0.4), 0.18);
    n.connect(lp); lp.connect(ng); ng.connect(this.sfx); n.start(t); n.stop(t + 0.3);
  },
  /* crash: body thump, a fast run of crunching metal grains, a bent-panel ring, breaking glass and a scraping tail.
     sev 0..1 scales every layer; a 150 km/h hit is long, dense and loud, a 70 km/h one short and dull. */
  crash(strength, sev, mat) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    sev = sev != null ? sev : clamp(strength / 30, 0.2, 1);
    this.material(mat, sev); // what it hit: metal clangs, wood cracks, a house's windows shatter (IMPACT_MAT)
    const bus = c.createGain(); bus.gain.value = 0.9; bus.connect(this.sfx);
    const grit = c.createWaveShaper(); { const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; cv[i] = Math.tanh(x * 3.2); } grit.curve = cv; }
    const gg = c.createGain(); gg.gain.value = 0.55; grit.connect(gg); gg.connect(bus);
    // 1. the hit: a heavy sine drop and a dull noise slam
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.35);
    const og = c.createGain(); this.env1(og, t, 0.003, 0.5 + 0.35 * sev, 0.45); o.connect(og); og.connect(bus); o.start(t); o.stop(t + 0.6);
    { const n = this.noise(false), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.25);
      const g = c.createGain(); this.env1(g, t, 0.002, 0.7, 0.28 + 0.2 * sev); n.connect(lp); lp.connect(g); g.connect(grit); n.start(t); n.stop(t + 0.6); }
    // 2. crumpling metal: many short band-passed grains, densest right after the hit
    const grains = Math.round(10 + 34 * sev), span = 0.18 + 0.5 * sev;
    for (let k = 0; k < grains; k++) {
      const tt = t + 0.004 + Math.pow(Math.random(), 1.8) * span, n = this.noise(false), bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 380 + Math.random() * 2600; bp.Q.value = 2 + Math.random() * 5;
      const g = c.createGain(); this.env1(g, tt, 0.001, 0.25 + Math.random() * 0.35, 0.02 + Math.random() * 0.07);
      n.connect(bp); bp.connect(g); g.connect(grit); n.start(tt, Math.random() * 1.5); n.stop(tt + 0.12);
    }
    // 3. a bent panel ringing for a moment
    for (const f of [431, 977, 1613, 2459]) {
      const r = c.createOscillator(); r.type = 'triangle'; r.frequency.value = f * (0.93 + Math.random() * 0.14);
      const rg = c.createGain(); this.env1(rg, t + 0.01, 0.003, 0.014 + 0.02 * sev, 0.35 + Math.random() * 0.5); r.connect(rg); rg.connect(bus); r.start(t); r.stop(t + 1.1);
    }
    // 4. glass: a bright burst, then shards tinkling down
    if (sev > 0.25) {
      const n = this.noise(false), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
      const g = c.createGain(); this.env1(g, t + 0.015, 0.002, 0.18 * sev, 0.16); n.connect(hp); hp.connect(g); g.connect(bus); n.start(t); n.stop(t + 0.3);
      const bits = Math.round(8 + 26 * sev);
      for (let k = 0; k < bits; k++) {
        const tt = t + 0.03 + Math.pow(Math.random(), 1.4) * (0.35 + 0.6 * sev), s2 = c.createOscillator(); s2.type = 'sine'; s2.frequency.value = 3200 + Math.random() * 5200;
        const sg = c.createGain(); this.env1(sg, tt, 0.001, 0.01 + Math.random() * 0.02, 0.03 + Math.random() * 0.08); s2.connect(sg); sg.connect(bus); s2.start(tt); s2.stop(tt + 0.15);
      }
    }
    // 5. scraping and rolling as the car tumbles away
    { const n = this.noise(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(900, t); bp.frequency.linearRampToValueAtTime(420, t + 1.4);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + 0.05); g.gain.exponentialRampToValueAtTime(0.12 * sev + 0.03, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7 + 1.1 * sev);
      n.connect(bp); bp.connect(g); g.connect(grit); n.start(t); n.stop(t + 2); }
  },
  /* what the car hit, by its collider's kind (IMPACT_MAT): each material adds its own layer to a crash or a bump.
     metal: a clang with a long inharmonic ring (poles, containers, rails, trains, trams, jets, a pipeline);
     wood: a hollow knock, a sharp crack and splinters (trees, logs); stone: a deep dull thud and rubble trickling
     down (walls, rocks, ramps); building: stone and its windows shattering (houses); glass: a bright burst and shards
     tinkling down; soft: a muffled whump (hay, snow, bushes); ground: a dirt thud and grit (a landing, a gap).
     s 0..1: how hard (a crash's severity, a bump's share of it) */
  material(mat, s) {
    if (!this.ready || !mat) return; const c = this.ctx, t = c.currentTime, A = IMPACT;
    s = clamp(s, 0.05, 1); const bus = c.createGain(); bus.gain.value = A.gain; bus.connect(this.sfx);
    const tone = (type, f0, f1, t0, a, peak, d) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + d); this.env1(g, t0, a, peak, d); o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + a + d + 0.05); };
    const burst = (type, f, q, t0, a, peak, d) => { const n = this.noise(false), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q; this.env1(g, t0, a, peak, d); n.connect(fl); fl.connect(g); g.connect(bus); n.start(t0, Math.random() * 1.5); n.stop(t0 + a + d + 0.05); };
    const grains = (n, span, f0, f1, q, peak, d) => { for (let k = 0; k < n; k++) burst('bandpass', f0 + Math.random() * (f1 - f0), q, t + 0.01 + Math.pow(Math.random(), 1.6) * span, 0.001, peak * (0.4 + Math.random() * 0.6), d * (0.5 + Math.random())); };
    const shards = (n, span, peak) => { for (let k = 0; k < n; k++) { const tt = t + 0.02 + Math.pow(Math.random(), 1.3) * span; tone('sine', 3000 + Math.random() * 5500, 3000 + Math.random() * 5500, tt, 0.001, peak * (0.4 + Math.random() * 0.6), 0.03 + Math.random() * 0.09); } };
    if (mat === 'metal') {
      burst('bandpass', 2600, 1.2, t, 0.001, 0.5 * s, 0.09);
      for (const f of A.metal) { const ff = f * (0.9 + Math.random() * 0.2); tone('triangle', ff, ff * 0.985, t + 0.004, 0.002, (0.05 + 0.09 * s) * (f < 1000 ? 1 : 0.6), 0.5 + 0.9 * s * Math.random() + 0.3); }
      tone('sine', 160, 70, t, 0.002, 0.35 * s, 0.25);
    } else if (mat === 'wood') {
      tone('sine', 210, 120, t, 0.002, 0.45 * s + 0.1, 0.16); burst('highpass', 1800, 0, t, 0.001, 0.45 * s, 0.035);
      burst('bandpass', 650, 3, t + 0.005, 0.002, 0.3 * s, 0.12); grains(Math.round(4 + 10 * s), 0.3 + 0.3 * s, 900, 3200, 4, 0.12 * s + 0.04, 0.03);
    } else if (mat === 'stone' || mat === 'building') {
      tone('sine', 85, 34, t, 0.003, 0.6 * s + 0.1, 0.4); burst('lowpass', 320, 0, t, 0.002, 0.6 * s + 0.1, 0.3);
      grains(Math.round(5 + 18 * s), 0.35 + 0.7 * s, 500, 2200, 2.5, 0.09 * s + 0.03, 0.05); // rubble trickling down
      if (mat === 'building' && s > A.glassFrom) { burst('highpass', 4200, 0, t + 0.02, 0.002, 0.22 * s, 0.18); shards(Math.round(10 + 24 * s), 0.4 + 0.6 * s, 0.03 * s + 0.01); }
    } else if (mat === 'glass') {
      burst('highpass', 3800, 0, t, 0.001, 0.5 * s + 0.12, 0.22); shards(Math.round(14 + 30 * s), 0.5 + 0.7 * s, 0.055 * s + 0.02);
    } else if (mat === 'soft') {
      burst('lowpass', 520, 0, t, 0.01, 0.4 * s + 0.08, 0.3); burst('bandpass', 1600, 0.8, t + 0.02, 0.02, 0.12 * s, 0.35);
    } else if (mat === 'ground') {
      tone('sine', 70, 32, t, 0.003, 0.45 * s + 0.1, 0.32); burst('lowpass', 700, 0, t, 0.003, 0.45 * s + 0.08, 0.25); grains(Math.round(4 + 12 * s), 0.5, 800, 2600, 2, 0.06 * s + 0.02, 0.04);
    }
  },
  /* a person hit by a car: the thump of a body on the bonnet (a soft low thud and a dull dent of sheet metal), louder
     the faster the car, quieter the further from your car (d, metres); a crowd hit at once is one thump, not a roar */
  personHit(v, d = 0) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, P = IMPACT.person;
    const s = clamp(v / P.vFull, 0.15, 1) * clamp(1 - d / P.hear, 0, 1); if (s <= 0.02) return;
    if (this.lastPerson != null && t - this.lastPerson < P.gap) return; this.lastPerson = t;
    const bus = c.createGain(); bus.gain.value = P.gain; bus.connect(this.sfx);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(120 + 40 * s, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18); this.env1(og, t, 0.004, 0.55 * s + 0.1, 0.22); o.connect(og); og.connect(bus); o.start(t); o.stop(t + 0.3);
    const n = this.noise(false), lp = c.createBiquadFilter(), ng = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 420 + 300 * s; this.env1(ng, t, 0.003, 0.5 * s + 0.08, 0.14); n.connect(lp); lp.connect(ng); ng.connect(bus); n.start(t, Math.random()); n.stop(t + 0.25);
    // the bonnet giving under it: a short, damped dent of sheet metal
    const p = c.createOscillator(), pf = c.createBiquadFilter(), pg = c.createGain(); p.type = 'square'; p.frequency.setValueAtTime(260 + Math.random() * 60, t + 0.005); p.frequency.exponentialRampToValueAtTime(170, t + 0.09);
    pf.type = 'lowpass'; pf.frequency.value = 900; this.env1(pg, t + 0.005, 0.002, 0.05 * s + 0.01, 0.09); p.connect(pf); pf.connect(pg); pg.connect(bus); p.start(t); p.stop(t + 0.15);
  },
  /* debris landing: a tyre thuds, metal clanks, glass ticks. Rate-limited so a pile of debris doesn't roar. */
  clatter(v, kind) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    if (t - (this.lastClat || 0) < 0.025) return; this.lastClat = t;
    const a = clamp(v / 8, 0.1, 1);
    if (kind === 'glass') { const o = c.createOscillator(); o.frequency.value = 4000 + Math.random() * 4000; const g = c.createGain(); this.env1(g, t, 0.001, 0.012 * a, 0.05); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.08); return; }
    const n = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'tyre' ? 260 : 900 + Math.random() * 1800; bp.Q.value = kind === 'tyre' ? 1 : 4;
    const g = c.createGain(); this.env1(g, t, 0.001, (kind === 'tyre' ? 0.3 : 0.16) * a, kind === 'tyre' ? 0.12 : 0.06); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t, Math.random()); n.stop(t + 0.2);
    if (kind !== 'tyre') { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 700 + Math.random() * 1500; const og = c.createGain(); this.env1(og, t, 0.001, 0.025 * a, 0.12 + Math.random() * 0.2); o.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.4); }
  },
  /* water: a wet whoosh, brighter for a puddle, heavier for a river */
  splash(k) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const n = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(2400, t); bp.frequency.exponentialRampToValueAtTime(700, t + 0.5); bp.Q.value = 0.8;
    const g = c.createGain(); this.env1(g, t, 0.01, 0.12 + 0.2 * k, 0.35 + 0.4 * k); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t, Math.random()); n.stop(t + 1);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const n2 = this.noise(false), g2 = c.createGain(); this.env1(g2, t, 0.005, 0.15 * k, 0.25); n2.connect(lp); lp.connect(g2); g2.connect(this.sfx); n2.start(t, Math.random()); n2.stop(t + 0.5);
  },
  /* distant rockfall: a low rumble and a few cracks */
  rumble() {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const n = this.noise(false), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    n.connect(lp); lp.connect(g); g.connect(this.amb); n.start(t, Math.random()); n.stop(t + 2.4);
    for (let k = 0; k < 5; k++) { const tt = t + 0.2 + Math.random() * 1.6, m = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500 + Math.random() * 900; bp.Q.value = 3;
      const mg = c.createGain(); this.env1(mg, tt, 0.002, 0.05, 0.08); m.connect(bp); bp.connect(mg); mg.connect(this.amb); m.start(tt, Math.random()); m.stop(tt + 0.15); }
  },
  /* crowd: a swell of voices on vowel formants rising in pitch, a hiss of chatter, claps and the odd whistle.
     k 0..1 = how many people and how excited; pan -1..1 = which side of the road. */
  cheer(k, pan) {
    if (!this.ready) return; if (this.crowdBuf) return this.cheerReal(k, pan);
    const c = this.ctx, t = c.currentTime, dur = 1.3 + 1.2 * k;
    const out = c.createGain(); out.gain.value = (0.7 + 0.9 * k) * TUNE.v.volCrowd;
    let tail = out; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); out.connect(p); tail = p; }
    tail.connect(this.amb); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.connect(out);
    const V = { a: [800, 1200], e: [500, 1900], o: [560, 900], i: [350, 2300] }, vow = 'aaeoi';
    const voices = Math.round(7 + 14 * k);
    for (let v = 0; v < voices; v++) {
      const st = t + Math.random() * 0.25, f0 = 170 + Math.random() * 260, o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, st); o.frequency.linearRampToValueAtTime(f0 * (1.12 + Math.random() * 0.25), st + 0.25 + Math.random() * 0.3); o.frequency.linearRampToValueAtTime(f0 * (0.9 + Math.random() * 0.15), st + dur);
      const F = V[vow[Math.floor(Math.random() * vow.length)]], vg = c.createGain();
      vg.gain.setValueAtTime(0.0001, st); vg.gain.exponentialRampToValueAtTime(0.022, st + 0.12 + Math.random() * 0.2); vg.gain.exponentialRampToValueAtTime(0.0001, st + dur * (0.6 + Math.random() * 0.4));
      for (let q = 0; q < 2; q++) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = F[q] * (0.92 + Math.random() * 0.16); bp.Q.value = q ? 9 : 6; const fg = c.createGain(); fg.gain.value = q ? 0.6 : 1; o.connect(bp); bp.connect(fg); fg.connect(vg); }
      vg.connect(lp); o.start(st); o.stop(st + dur + 0.1);
    }
    { const n = this.noise(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.5;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 + 0.05 * k, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(bp); bp.connect(g); g.connect(lp); n.start(t, Math.random()); n.stop(t + dur + 0.1); }
    const claps = Math.round(6 + 22 * k);
    for (let i = 0; i < claps; i++) {
      const tt = t + 0.1 + Math.random() * dur * 0.8, n = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100 + Math.random() * 1000; bp.Q.value = 1.3;
      const g = c.createGain(); this.env1(g, tt, 0.001, 0.05 + Math.random() * 0.05, 0.025); n.connect(bp); bp.connect(g); g.connect(lp); n.start(tt, Math.random() * 1.5); n.stop(tt + 0.06);
    }
    if (Math.random() < 0.35 + 0.5 * k) {
      const tt = t + 0.15 + Math.random() * 0.4, w = c.createOscillator(); w.frequency.setValueAtTime(2100, tt); w.frequency.linearRampToValueAtTime(3100, tt + 0.18); w.frequency.linearRampToValueAtTime(2500, tt + 0.5);
      const wg = c.createGain(); this.env1(wg, tt, 0.02, 0.025, 0.5); w.connect(wg); wg.connect(lp); w.start(tt); w.stop(tt + 0.6);
    }
  },
  // the recorded crowd: a piece of one of the cheers, longer, louder and brighter the bigger and closer the crowd
  cheerReal(k, pan) {
    const c = this.ctx, t = c.currentTime, [a, b] = CROWD_TAKES[Math.floor(Math.random() * CROWD_TAKES.length)];
    const s = c.createBufferSource(), rate = 0.94 + Math.random() * 0.12, dur = Math.min((b - a - 0.4) / rate, 1.8 + 2.4 * k);
    s.buffer = this.crowdBuf; s.playbackRate.value = rate;
    const off = a + 0.2 + Math.random() * Math.max(0, b - a - 0.4 - dur * rate), peak = (0.45 + 0.85 * k) * TUNE.v.volCrowd;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.1 + 0.25 * (1 - k));
    g.gain.setValueAtTime(peak, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800 + 7000 * k;
    let tail = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p); tail = p; }
    s.connect(lp); lp.connect(g); tail.connect(this.amb); s.start(t, off); s.stop(t + dur + 0.05);
  },
  setEcho(k) {
    if (!this.ready || !this.echo) return;
    if (!this.echoWired && this.eng) { this.eng.out.connect(this.echo); this.gravel.g.connect(this.echo); this.echoWired = true; }
    this.echo.gain.setTargetAtTime(k * 0.9, this.ctx.currentTime, 0.15);
  },
  // level-crossing bell: one ding
  bell(k) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    for (const f of [1320, 1980]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = c.createGain(); this.env1(g, t, 0.002, 0.09 * k * (f > 1500 ? 0.5 : 1), 0.4); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.45); }
  },
  // train horn: a two-note chord, swelling and dying away
  horn(k) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(this.amb);
    for (const f of [311, 370, 466]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * k, t + 0.12); g.gain.setValueAtTime(0.06 * k, t + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); o.connect(g); g.connect(lp); o.start(t); o.stop(t + 2); }
  },
  // a tram's emergency stop (the Zürich map's, c9_zurich2): steel squealing on the rails over a hiss of sand, sliding down a
  // little as it slows, gone as it stops (dur s)
  tramBrake(k, dur) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, end = t + Math.max(0.3, dur), out = c.createGain(); out.connect(this.sfx);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.045 * k, t + 0.08); out.gain.setValueAtTime(0.045 * k, end - 0.25); out.gain.exponentialRampToValueAtTime(0.0001, end + 0.1);
    for (const [f, a] of [[2350, 1], [3120, 0.55], [4480, 0.25]]) {
      const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.93, end); lfo.frequency.value = 6 + f / 1000; lg.gain.value = f * 0.01;
      g.gain.value = a; lfo.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(end + 0.15); lfo.stop(end + 0.15);
    }
    const n = this.noise(false), bp = c.createBiquadFilter(), ng = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 3800; bp.Q.value = 0.8; ng.gain.value = 1.3;
    n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t, Math.random() * 0.5); n.stop(end + 0.15);
  },
  /* the recorded crowd as voices: one for each group of spectators near the car (g_game crowdVoicesStep), its level
     following how close the group is: a muffled murmur from far off (heard before it is seen), the whole roar as you pass,
     fading again behind you. Nothing starts or stops at once: a voice plays pieces of the cheers back to back, each from
     anywhere in the three takes, the next crossfading in before the last one ends. list: [{ id, k: level 0..1, b:
     brightness 0..1, pan }]; a voice not in it fades out and is let go */
  crowdVoices(list) {
    if (!this.ready || !this.crowdBuf) return false;
    const c = this.ctx, t = c.currentTime, V = this.voices = this.voices || new Map(), seen = new Set(), XF = 0.7;
    const seg = (v) => {
      const [a, b] = CROWD_TAKES[Math.floor(Math.random() * CROWD_TAKES.length)], rate = 0.94 + Math.random() * 0.12;
      const len = Math.min(b - a - 0.4, 3 + Math.random() * 3.5), off = a + 0.2 + Math.random() * Math.max(0, b - a - 0.4 - len), dur = len / rate;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.crowdBuf; s.playbackRate.value = rate;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + XF); g.gain.setValueAtTime(1, t + dur - XF); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      s.connect(g); g.connect(v.lp); s.start(t, off); s.stop(t + dur + 0.05); v.next = t + dur - XF; v.srcs.push(s); if (v.srcs.length > 3) v.srcs.shift();
    };
    for (const e of list) {
      let v = V.get(e.id);
      if (!v) { v = { srcs: [], next: 0, out: c.createGain(), lp: c.createBiquadFilter() }; v.out.gain.value = 0.0001; v.lp.type = 'lowpass'; v.lp.connect(v.out);
        if (c.createStereoPanner) { v.pan = c.createStereoPanner(); v.out.connect(v.pan); v.pan.connect(this.amb); } else v.out.connect(this.amb); V.set(e.id, v); }
      seen.add(e.id); v.idle = 0;
      const target = Math.max(0.0001, clamp(e.k, 0, 1) * 0.6 * TUNE.v.volCrowd); // several groups sound together: each a little under the old single cheer
      v.out.gain.setTargetAtTime(target, t, target > v.out.gain.value ? 0.45 : 0.9);
      v.lp.frequency.setTargetAtTime(450 + 8500 * clamp(e.b, 0, 1) ** 1.5, t, 0.4); if (v.pan) v.pan.pan.setTargetAtTime(clamp(e.pan, -0.85, 0.85), t, 0.3);
      if (t >= v.next) seg(v);
    }
    for (const [id, v] of V) if (!seen.has(id)) {
      v.out.gain.setTargetAtTime(0.0001, t, 0.9);
      if ((v.idle = (v.idle || 0) + 1) > 240) { for (const s of v.srcs) try { s.stop(); } catch (e) { } v.out.disconnect(); V.delete(id); } // gone quiet: let it go
      else if (t >= v.next && v.out.gain.value > 0.002) seg(v); // still fading: keep it going
    }
    return true;
  },
  // the crowd bed level, 0..1 (how many people are close and how excited they are); called every frame
  crowdLevel(k, pan) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    k = clamp(k, 0, 1); this.crowdLvl = k;
    this.crowdOut.gain.setTargetAtTime(k * k * 0.55 * TUNE.v.volCrowd, t, k > this.crowdLvlPrev ? 0.12 : 0.45);
    if (this.crowdBedLp) this.crowdBedLp.frequency.setTargetAtTime(900 + k * 5000, t, 0.3); // a murmur far off, the whole roar up close
    this.crowdA.fl.frequency.setTargetAtTime(640 + k * 420, t, 0.3); this.crowdB.fl.frequency.setTargetAtTime(1500 + k * 700, t, 0.3);
    this.crowdLvlPrev = k;
  },
  bump(strength, kind) { if (!this.ready) return; this.thump(strength * 0.6); this.material(impactMat(kind), clamp(strength / IMPACT.bumpFull, 0.05, IMPACT.bumpMax)); },
  // a naval gun: a deep boom with a sharp crack on top, then a long low roll (k 0..1: how close)
  // lake ice cracking: a sharp crack and the descending 'zing' that long cracks sing across frozen lakes (k 0..1: how close)
  iceCrack(k) {
    if (!this.ready || k < 0.05) return; const c = this.ctx, t = c.currentTime, g0 = c.createGain(); g0.gain.value = k * 0.9; g0.connect(this.sfx);
    const n = this.noise(false), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; const ng = c.createGain(); this.env1(ng, t, 0.001, 0.5, 0.08); n.connect(hp); hp.connect(ng); ng.connect(g0); n.start(t, Math.random()); n.stop(t + 0.15);
    const o = c.createOscillator(), f0 = 2400 + Math.random() * 1600; o.type = 'sine'; o.frequency.setValueAtTime(f0, t + 0.01); o.frequency.exponentialRampToValueAtTime(f0 * 0.12, t + 0.45);
    const og = c.createGain(); this.env1(og, t + 0.01, 0.004, 0.16, 0.45); o.connect(og); og.connect(g0); o.start(t); o.stop(t + 0.55);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; const n2 = this.noise(false), g2 = c.createGain(); this.env1(g2, t, 0.003, 0.35, 0.5); n2.connect(lp); lp.connect(g2); g2.connect(g0); n2.start(t, Math.random()); n2.stop(t + 0.6);
  },
  cannon(k) {
    if (!this.ready || k < 0.03) return; const c = this.ctx, t = c.currentTime, g0 = c.createGain(); g0.gain.value = k; g0.connect(this.sfx);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.7);
    const og = c.createGain(); this.env1(og, t, 0.004, 0.55, 0.8); o.connect(og); og.connect(g0); o.start(t); o.stop(t + 0.9);
    const n = this.noise(false), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.4);
    const ng = c.createGain(); this.env1(ng, t, 0.002, 0.5, 1.5); n.connect(lp); lp.connect(ng); ng.connect(g0); n.start(t, Math.random()); n.stop(t + 1.7);
  },
  /* the jets: the recording (window.SFX.jet, sfx/jet.mp3: a real jet coming, passing overhead JET_MIX.peak s in, and
     dying away) played once per pass, as recorded, from start to end (jetSounds in g4_extras times it so the jet is
     overhead as the roar hits). Nothing steers it but its loudness and its side, both slowly: before, a looped piece of
     it was re-pitched and re-mixed every frame under a synthesised crackle, and it cut in and out */
  jetLoad() {
    const c = this.ctx; if (!this.ready || this.jetLoading || !window.SFX || !window.SFX.jet || !c.decodeAudioData || typeof fetch !== 'function') return;
    this.jetLoading = true; fetch(window.SFX.jet).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(buf => { this.jetBuf = buf; }).catch(() => { });
  },
  // a pass, from `off` s into the recording; returns its handle for jetSteer / jetStop (null until it has decoded)
  jetPlay(off, gain, pan, rate = 1) {
    if (!this.ready || !this.jetBuf || off >= this.jetBuf.duration - 0.5) return null;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.jetBuf; s.playbackRate.value = rate;
    g.gain.value = gain * JET_MIX.vol; s.connect(g); let tail = g, p = null;
    if (c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; }
    tail.connect(this.sfx); s.start(t, Math.max(0, off));
    const v = { s, g, p, done: false }; s.onended = () => { v.done = true; try { tail.disconnect(); } catch (e) { } }; return v;
  },
  jetSteer(v, gain, pan) {
    if (!v || v.done) return; const t = this.ctx.currentTime;
    v.g.gain.setTargetAtTime(gain * JET_MIX.vol, t, 0.3); if (v.p) v.p.pan.setTargetAtTime(pan, t, 0.2);
  },
  jetStop(v) {
    if (!v || v.done) return; const t = this.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.12);
    try { v.s.stop(t + 0.6); } catch (e) { } v.done = true;
  },
  // a catapult shot (k 0..1: how close): the shuttle's thud down the deck, a hiss of steam behind it
  catapult(k) {
    if (!this.ready || k < 0.03) return; const c = this.ctx, t = c.currentTime, g0 = c.createGain(); g0.gain.value = k; g0.connect(this.sfx);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const og = c.createGain(); this.env1(og, t, 0.005, 0.7, 0.55); o.connect(og); og.connect(g0); o.start(t); o.stop(t + 0.7);
    const n = this.noise(false), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(900, t); hp.frequency.exponentialRampToValueAtTime(2600, t + 1.6);
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.28, t + 0.25); ng.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    n.connect(hp); hp.connect(ng); ng.connect(g0); n.start(t, Math.random()); n.stop(t + 2.5);
  },
  /* the airboats (Everglades, glBoatSounds in c3_florida): the big slow prop is the character, a "whup-whup" of air:
     each blade pass a soft thump (low-passed noise and a low sine, gated by a sharp-attack, quick-decay envelope at the
     blade rate, BOAT_SND.blade: about 10 Hz idling to 18 at speed), with the V8 kept well back under it (two detuned saws,
     soft-clipped, darkly low-passed; Hanno: the first cut droned). A few voices (BOAT_SND.voices) built once, the first
     time a boat is near: only their loudness, side, revs and blade rate move, always eased, so nothing clicks; once all are
     silent with no boat near they are stopped and dropped (AU.boatsFree), or they ran on in every stage after the Everglades */
  boatVoice() {
    const c = this.ctx, t = c.currentTime, K = BOAT_SND, out = c.createGain(); out.gain.value = 0; let tail = out, pan = null;
    if (c.createStereoPanner) { pan = c.createStereoPanner(); out.connect(pan); tail = pan; } tail.connect(this.sfx);
    // the engine, low and back
    const sh = c.createWaveShaper(); if (!this._boatCurve) { const cv = new Float32Array(512); for (let i = 0; i < 512; i++) cv[i] = Math.tanh((i / 255.5 - 1) * 2.2); this._boatCurve = cv; } sh.curve = this._boatCurve;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.5; const eg = c.createGain(); eg.gain.value = K.eng; sh.connect(lp); lp.connect(eg); eg.connect(out);
    const os = [[1, 0.5], [1.013, 0.35]].map(([m, g]) => { const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; og.gain.value = g; o.connect(og); og.connect(sh); o.start(t); return { o, m }; });
    // the blade passes: a saw at the blade rate shaped into an envelope (a 6 % rise, then a quick decay to near nothing)
    if (!this._bladeCurve) { const n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / (n - 1); cv[i] = u < 0.06 ? Math.sin(u / 0.06 * Math.PI / 2) : Math.exp(-(u - 0.06) * K.decay); } this._bladeCurve = cv; }
    const lfo = c.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = K.blade[0]; const env = c.createWaveShaper(); env.curve = this._bladeCurve; lfo.connect(env); lfo.start(t);
    const chop = c.createGain(); chop.gain.value = 0; env.connect(chop.gain); chop.connect(out);
    const n = this.noise(true), nl = c.createBiquadFilter(), ng = c.createGain(); nl.type = 'lowpass'; nl.frequency.value = 520; nl.Q.value = 0.7; ng.gain.value = K.air; n.connect(nl); nl.connect(ng); ng.connect(chop); n.start(t, Math.random() * 1.5);
    const th = c.createOscillator(), tg = c.createGain(); th.type = 'sine'; th.frequency.value = 62; tg.gain.value = K.thump; th.connect(tg); tg.connect(chop); th.start(t);
    return { out, pan, os, lfo, nl, th, n, lvl: 0, boat: null };
  },
  // stop and drop every boat voice (glBoatSounds, once they are all silent with no boat near): built again when one comes
  boatsFree() {
    for (const v of this.boatVoices || []) { try { for (const o of v.os) o.o.stop(); v.lfo.stop(); v.th.stop(); v.n.stop(); } catch (e) { } v.out.disconnect(); if (v.pan) v.pan.disconnect(); }
    this.boatVoices = null;
  },
  // a voice's loudness (0..1 of BOAT_SND.vol), side (-1..1), the boat's speed (m/s: revs and blade rate) and k, the pitch's
  // scale (the Doppler, a replay's speed)
  boatSet(v, gain, pan, speed = 0, k = 1) {
    const t = this.ctx.currentTime, K = BOAT_SND, f = (K.rpm0 + K.rpmV * speed) / 60 * 2 * k, blade = (K.blade[0] + (K.blade[1] - K.blade[0]) * clamp(speed / 35, 0, 1)) * k; // (an octave under the firing rate: a low burble)
    v.out.gain.setTargetAtTime(gain * K.vol, t, 0.12); if (v.pan) v.pan.pan.setTargetAtTime(pan, t, 0.15);
    for (const o of v.os) o.o.frequency.setTargetAtTime(f * o.m, t, 0.1);
    v.lfo.frequency.setTargetAtTime(blade, t, 0.15); v.nl.frequency.setTargetAtTime(380 + speed * 8, t, 0.2); v.th.frequency.setTargetAtTime(55 + speed * 0.5, t, 0.2);
  },
  // helicopters: the blades' slap (noise and a low thump, chopped at the blade rate) over the turbine's whine (k 0..1: how
  // close). Made the first time one is near, then only its loudness changes
  heli(k) {
    if (!this.ready || (k < 0.01 && !this.chop)) return; const c = this.ctx, t = c.currentTime, K = HELI_SND;
    if (!this.chop) {
      const out = c.createGain(); out.gain.value = 0; out.connect(this.sfx);
      const slap = c.createGain(); slap.gain.value = 0.35; slap.connect(out); // chopped: a saw at the blade rate, so each blade hits and dies away
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = 'sawtooth'; lfo.frequency.value = K.hz; lg.gain.value = -0.35; lfo.connect(lg); lg.connect(slap.gain); lfo.start();
      const n = this.noise(true), lp = c.createBiquadFilter(), ng = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.8; ng.gain.value = 1.1; n.connect(lp); lp.connect(ng); ng.connect(slap); n.start(t, Math.random());
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = 52; og.gain.value = 0.9; o.connect(og); og.connect(slap); o.start();
      const w = this.noise(true), bp = c.createBiquadFilter(), wg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 9; wg.gain.value = 0.22; w.connect(bp); bp.connect(wg); wg.connect(out); w.start(t, Math.random());
      const l2 = c.createOscillator(), l2g = c.createGain(); l2.frequency.value = 0.35; l2g.gain.value = 0.5; l2.connect(l2g); l2g.connect(lfo.frequency); l2.start(); // the rotors drift in and out of step
      this.chop = out;
    }
    this.chop.gain.setTargetAtTime(k * K.vol, t, 0.12);
  },
  // a camera's shutter: the mirror's clack, the second curtain, then the motor winding on
  shutter() {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const hit = (at, f, peak, d) => { const n = this.noise(false), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; this.env1(g, t + at, 0.001, peak, d); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t + at, Math.random()); n.stop(t + at + d + 0.05); };
    hit(0, 1900, 0.9, 0.035); hit(0.012, 4200, 0.6, 0.02); hit(0.085, 2600, 0.8, 0.03); hit(0.1, 900, 0.5, 0.05);
    for (let k = 0; k < 7; k++) hit(0.15 + k * 0.018, 3200, 0.16, 0.012);
  },
  // a photo dropped onto a table: the slap of the card, a low knock, then its edge settling
  photoDrop() {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const hit = (at, type, f, peak, d) => { const n = this.noise(false), bf = c.createBiquadFilter(), g = c.createGain(); bf.type = type; bf.frequency.value = f; this.env1(g, t + at, 0.001, peak, d); n.connect(bf); bf.connect(g); g.connect(this.sfx); n.start(t + at, Math.random()); n.stop(t + at + d + 0.05); };
    hit(0, 'bandpass', 1500, 0.9, 0.06); hit(0, 'lowpass', 320, 0.9, 0.12); hit(0.07, 'bandpass', 2600, 0.3, 0.03); this.thump(3);
  },
  // two cars touching: a crunch of sheet metal, a low thump and a clank, louder for a harder hit (k: closing speed m/s)
  carHit(k) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, s = clamp(k / 12, 0.15, 1);
    const n = this.noise(false), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.25);
    const g = c.createGain(); this.env1(g, t, 0.002, 0.25 * s, 0.22 + 0.15 * s); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t, Math.random()); n.stop(t + 0.5);
    for (const f of [180 + Math.random() * 80, 410 + Math.random() * 160]) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.18);
      const og = c.createGain(); this.env1(og, t + 0.005, 0.002, 0.035 * s, 0.16); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      o.connect(lp); lp.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.3);
    }
    this.thump(2 + 6 * s);
  },
  knock(kind) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const n = this.noise(false); const bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = kind === 'hay' ? 2600 : kind === 'fence' ? 900 : 1800; bp.Q.value = kind === 'hay' ? 0.7 : 3;
    const g = c.createGain(); this.env1(g, t, 0.003, kind === 'hay' ? 0.3 : 0.25, kind === 'hay' ? 0.35 : 0.12); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + 0.5);
    if (kind !== 'hay') { const o = c.createOscillator(); o.type = kind === 'fence' ? 'square' : 'triangle'; o.frequency.setValueAtTime(kind === 'fence' ? 230 : 760, t); o.frequency.exponentialRampToValueAtTime(kind === 'fence' ? 140 : 320, t + 0.1); const og = c.createGain(); this.env1(og, t, 0.002, 0.12, 0.12); o.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.25); }
    else this.thump(2);
  },
  /* the jump counter (LEAP in g4_extras). While the metres run: a small soft pluck each few metres, climbing a pentatonic
     scale (n: how many so far), the climb slowing so a long flight never gets shrill. On landing: a low soft knock and a
     chord that opens upwards, with more notes the further the jump went (d, metres) */
  leapNote(k) { return 523.25 * Math.pow(2, (Math.floor(k / 5) * 12 + [0, 2, 4, 7, 9][k % 5]) / 12); },
  leapTick(n) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, f = this.leapNote(Math.round(12 * (1 - Math.exp(-n / 9))));
    for (const [m, v, d] of [[1, 0.075, 0.11], [2, 0.024, 0.05]]) { const o = c.createOscillator(), g = c.createGain(); o.type = m === 1 ? 'triangle' : 'sine'; o.frequency.value = f * m; this.env1(g, t, 0.003, v, d); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.05); }
  },
  leapLand(d) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.16); this.env1(g, t, 0.004, 0.2, 0.2); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.3);
    [523.25, 783.99, 1046.5, 1318.5, 1568].slice(0, d > 60 ? 5 : d > 25 ? 4 : 3).forEach((f, k) => { // each note starts with its own envelope
      const at = t + 0.02 + k * 0.045, len = d > 60 ? 1.3 : 0.85;
      for (const [m, v, l] of [[1, 0.11, len], [2, 0.03, len * 0.4]]) { const q = c.createOscillator(), h = c.createGain(); q.type = 'sine'; q.frequency.value = f * m; this.env1(h, at, 0.005, v / (1 + k * 0.25), l); q.connect(h); h.connect(this.sfx); q.start(at); q.stop(at + l + 0.05); }
    });
  },
  shift(up) {
    if (!this.ready || !up) return; const c = this.ctx, t = c.currentTime;
    const n = this.noise(false); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 2;
    const g = c.createGain(); this.env1(g, t, 0.002, 0.07, 0.07); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + 0.15);
  },
  // the results screen (g9u_unlock): a medal landing (rank 0 gold, 1 silver, 2 bronze; got: a chime over the thump, or
  // only a dull thud for one you haven't), a line landing, and the fanfare for something unlocked
  bell3(fs, v, t, d = 0.9) { const c = this.ctx; for (const [k, f] of fs.entries()) { const o = c.createOscillator(); o.type = k ? 'sine' : 'triangle'; o.frequency.value = f; const g = c.createGain(); this.env1(g, t + k * 0.035, 0.006, v / (1 + k * 0.4), d); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.3); } },
  /* the intro's thud (src/shell.html): a deep sine falling 95 to 30 Hz, a low-passed knock of noise and a 41 Hz rumble
     under it; k scales it (1 = as loud as in the intro) */
  introThud(k = 1) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8); this.env1(g, t, 0.006, 1.0 * k, 1.6); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.8);
    const n = this.noise(false), lp = c.createBiquadFilter(), ng = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 220; this.env1(ng, t, 0.004, 0.7 * k, 0.55); n.connect(lp); lp.connect(ng); ng.connect(this.sfx); n.start(t); n.stop(t + 0.7);
    const r = c.createOscillator(), rg = c.createGain(); r.frequency.value = 41; this.env1(rg, t + 0.05, 0.2, 0.28 * k, 2.6); r.connect(rg); rg.connect(this.sfx); r.start(t); r.stop(t + 3);
  },
  // something sweeps past (the loading screen, WIPE in g_game)
  whoosh(k = 1, d = 0.5) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, n = this.noise(), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(320, t); bp.frequency.exponentialRampToValueAtTime(1500, t + d * 0.5); bp.frequency.exponentialRampToValueAtTime(260, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * k, t + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + d); n.connect(bp); bp.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + d + 0.05);
  },
  medalHit(rank, got) {
    if (!this.ready) return;
    this.introThud(TUNE.v.medalThud); // as a medal you got lands on its shadow
  },
  lineHit() { if (!this.ready) return; this.thump(1.6); this.click(this.ctx.currentTime); },
  fanfare() { if (!this.ready) return; const t = this.ctx.currentTime; [523.3, 659.3, 784, 1046.5].forEach((f, k) => this.bell3([f, f * 1.5], 0.1, t + k * 0.11, k === 3 ? 1.4 : 0.35)); },
  beep(f, d = 0.18, v = 0.16) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); this.env1(g, t, 0.01, v, d);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.05);
  },
  /* co-driver: formant blips, one syllable per word */
  voiceBusy: 0,
  syl(t, dur, p0, p1, v0, v1, gain = 0.5) {
    const c = this.ctx, V = { a: [730, 1090], e: [530, 1840], i: [300, 2250], o: [570, 840], u: [320, 870] };
    const A = V[v0], Bv = V[v1 || v0];
    const src = c.createOscillator(); src.type = 'sawtooth'; src.frequency.setValueAtTime(p0, t); src.frequency.linearRampToValueAtTime(p1, t + dur);
    const out = c.createGain(); this.env1(out, t, 0.014, gain, dur);
    for (let k = 0; k < 2; k++) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = k ? 11 : 7;
      bp.frequency.setValueAtTime(A[k], t); bp.frequency.linearRampToValueAtTime(Bv[k], t + dur);
      const g = c.createGain(); g.gain.value = k ? 0.6 : 1; src.connect(bp); bp.connect(g); g.connect(out);
    }
    out.connect(this.voice); src.start(t); src.stop(t + dur + 0.05);
  },
  click(t) {
    const c = this.ctx, n = this.noise(false); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.5;
    const g = c.createGain(); this.env1(g, t, 0.002, 0.08, 0.03); n.connect(bp); bp.connect(g); g.connect(this.voice); n.start(t); n.stop(t + 0.06);
  },
  callNote(n) {
    if (!this.ready) return;
    if (this.speak(n)) return;
    const c = this.ctx; let t = Math.max(c.currentTime + 0.02, this.voiceBusy);
    this.click(t); t += 0.05;
    const S = (dur, p0, p1, v0, v1, g) => { this.syl(t, dur, p0, p1, v0, v1, g); t += dur + 0.035; };
    if (n.kind === 'corner') {
      if (n.dir === 'L') S(0.11, 178, 148, 'e'); else S(0.13, 148, 182, 'a', 'i');
      if (n.hairpin) { S(0.1, 190, 170, 'e', 'i'); S(0.09, 160, 140, 'i'); }
      else { const vow = ['u', 'u', 'i', 'o', 'a', 'i'][n.sev - 1]; S(0.12, 132 + n.sev * 11, 126 + n.sev * 11, vow, n.sev === 5 ? 'i' : null); }
      for (const m of n.mods) {
        if (m === 'long') S(0.22, 150, 136, 'o');
        else if (m === 'tightens') { S(0.08, 170, 160, 'a', 'i'); S(0.07, 150, 140, 'e'); }
        else if (m === 'opens') { S(0.09, 140, 150, 'o'); S(0.07, 150, 140, 'e'); }
        else if (m === "don't cut") { S(0.08, 200, 190, 'o', 0, 0.65); S(0.08, 205, 185, 'u', 0, 0.65); }
      }
    } else if (n.kind === 'crest') { this.click(t); t += 0.03; S(0.12, 165, 150, 'e'); }
    else if (n.kind === 'jump') { S(0.08, 150, 175, 'u'); S(0.1, 185, 205, 'u', 'a'); }
    else if (n.kind === 'finish') { S(0.09, 170, 175, 'i'); S(0.13, 180, 150, 'i'); }
    else if (n.kind === 'tram') { S(0.1, 160, 150, 'a'); if (n.dir === 'L') S(0.11, 178, 148, 'e'); else S(0.13, 148, 182, 'a', 'i'); }
    if (n.link === 'into') S(0.07, 160, 150, 'i', 'u');
    else if (n.link) { S(0.07, 150, 145, 'a'); S(0.06, 140, 135, 'i'); }
    this.voiceBusy = t + 0.08;
  },
  /* generative music + ambient one-shots */
  schedule(until) {
    if (!this.ready) return;
    const c = this.ctx, ahead = until != null ? until : c.currentTime + 0.35;
    while (this.ambT < ahead) { if (until == null) this.ambientTick(this.ambT); this.ambT += 0.45; }
    let guard = 0;
    while (this.musicT < ahead && guard++ < 64) this.musicT += Math.max(0.05, MUSIC.step(this, this.musicT));
  },
  mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },
  pad(t, root, chord, dur) {
    const c = this.ctx;
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.06, t + 2.2); out.gain.setValueAtTime(0.06, t + dur - 1); out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 2.5);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(500, t + dur + 2); lp.Q.value = 0.4;
    lp.connect(out); out.connect(this.verb); out.connect(this.mus);
    for (const iv of chord) for (const dt of [-6, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.mtof(root + iv); o.detune.value = dt;
      const g = c.createGain(); g.gain.value = 0.18; o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 3);
    }
    const b = c.createOscillator(); b.type = 'sine'; b.frequency.value = this.mtof(root + chord[0] - 12);
    const bg = c.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.09, t + 1); bg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1);
    b.connect(bg); bg.connect(this.mus); b.start(t); b.stop(t + dur + 1.2);
  },
  pluck(t, m, v) {
    const c = this.ctx, o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = this.mtof(m);
    const g = c.createGain(); this.env1(g, t, 0.006, v, 0.9); o.connect(g); g.connect(this.delay); g.connect(this.mus); o.start(t); o.stop(t + 1.1);
  },
  ambientTick(t) {
    const en = this.env, c = this.ctx;
    const night = en.tod > 1.5, rain = this.here !== false && en.weather === 'rain'; // (here: update)
    if (!night && !rain && en.biome !== 'taiga' && Math.random() < 0.07) {
      // bird: a few quick chirps, panned
      const pan = c.createStereoPanner ? c.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(this.amb); }
      const n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
      for (let k = 0; k < n; k++) {
        const tt = t + k * (0.07 + Math.random() * 0.05), o = c.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(base, tt); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), tt + 0.05);
        const g = c.createGain(); this.env1(g, tt, 0.005, 0.02, 0.06); o.connect(g); g.connect(pan || this.amb); o.start(tt); o.stop(tt + 0.1);
      }
    }
    if (night && en.biome === 'sierra' && Math.random() < 0.25) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 300;
      const g = c.createGain(); g.gain.value = 0; o.connect(g); g.connect(this.amb);
      for (let k = 0; k < 3; k++) { const tt = t + k * 0.05; g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.008, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.035); }
      o.start(t); o.stop(t + 0.2);
    }
    if (night && en.biome === 'taiga' && Math.random() < 0.006) {
      for (let k = 0; k < 2; k++) { const tt = t + k * 0.45; const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(410, tt); o.frequency.linearRampToValueAtTime(370, tt + 0.35); const g = c.createGain(); this.env1(g, tt, 0.06, 0.025, 0.3); o.connect(g); g.connect(this.amb); o.start(tt); o.stop(tt + 0.5); }
    }
    if (rain && Math.random() < 0.3) {
      const n = this.noise(false); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000 + Math.random() * 3000; bp.Q.value = 8;
      const g = c.createGain(); this.env1(g, t + Math.random() * 0.2, 0.002, 0.03, 0.03); n.connect(bp); bp.connect(g); g.connect(this.amb); n.start(t); n.stop(t + 0.4);
    }
  },
};

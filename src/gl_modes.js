/* ============================================================
   The Mode Builder: write a game mode inside the game, try it live, submit it for the game on GitHub.
   Only in the builder's own page (tools/build_modes.sh builds quiet-gravel-modes.html, published as its own artifact);
   build.sh never includes this file, so the game and the website are unchanged by it.

   A mode is a Lab experiment (gl_lab): one file that calls LAB.add({ id, name, desc, hooks, tune, toggle }). The builder
   edits exactly that file's text, so what you run here is what lands in the repo as src/x_<id>.js.
   - The page opens with the lab unlocked, on the Lab tab. The Lab box gets a "Mode Builder" button and your modes.
   - Run: the code is evaluated (new Function, or a script element where the page forbids eval), its LAB.add replaces an
     earlier run of the same id and switches it on. Every hook is wrapped: an error shows in the builder's console and on
     a red strip in the game instead of stopping the loop (after 30 errors that hook is switched off until the next Run).
   - Modes that come with the builder are files in modes/ (tools/build_modes.sh builds them in as window.MB_SEEDS): each
     shows up once in Your modes, to try, change or delete. Every saved mode is loaded on start, so the Lab box lists it.
   - Check: the id's form, a LAB.add with that id, and top-level names that would collide with the game's own globals
     once the file sits in the one big script of the real build (there a duplicate const stops the whole game).
   - Drafts are kept on this device (qg:modes:drafts). Submit writes the mode to the artifact's db, collection `modes`,
     doc <id>: { id, name, desc, code, by, updatedAt, status: 'submitted' } (shown as "Ready for the game"). Nothing is picked up on its own: when the user asks, a Claude session takes it (tools/mode_add.js
     writes src/x_<id>.js and its build.sh line), opens a pull request and writes back status 'pr' and `pr` (its URL);
     'merged' once Hanno merges it. The builder shows that status beside each mode.
   ============================================================ */
const MB = {
  KEY: 'qg:modes:drafts',
  drafts: {}, remote: {}, db: null, uid: null, sync: 'local', cur: null, errs: [], hookErrs: {}, el: null,
  ID_RE: /^[a-z][a-z0-9_]{1,23}$/,

  /* ---------- templates: each a whole mode file ---------- */
  TPL: {
    blank: { name: 'Blank', desc: 'Every hook, nothing in them.', make: (id, name) => `/* ============================================================
   Lab mode "${id}": ${name}.
   Say here what it does and how to play it.
   ============================================================ */
const ${MB.ns(id)} = {
  reset() { },
};

LAB.add({
  id: '${id}', name: '${name}', desc: 'One line for the Lab tab.',
  hooks: {
    stage() { ${MB.ns(id)}.reset(); },   // a stage was built
    step() { },                         // each physics step (1/120 s), before the car moves
    frame(dt) { },                      // each drawn frame
    results() { },                      // the results screen is up
  },
  toggle(on) { if (!on) ${MB.ns(id)}.reset(); },
});
` },
    drift: { name: 'Drift score', desc: 'Points for sliding: angle × speed, a multiplier that grows while you hold it.', make: (id, name) => `/* ============================================================
   Lab mode "${id}": ${name}.
   Slide to score: points per second = slip angle × speed × multiplier. Hold a slide and the multiplier climbs (up to
   ×5); a crash or 1.5 s without sliding banks the points. The score shows under the speed and on the results screen.
   ============================================================ */
const ${MB.ns(id)} = {
  score: 0, chain: 0, mult: 1, idle: 0, el: null,
  reset() { this.score = 0; this.chain = 0; this.mult = 1; this.idle = 0; },
  ui() {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.style.cssText = 'margin-top:8px;font:300 13px var(--f-mono);color:var(--ink)';
    const bl = document.querySelector('#hud .hud-bl'); if (bl) bl.appendChild(el);
    return (this.el = el);
  },
  step() {
    if (G.state !== 'run') return;
    const c = G.car, slip = Math.abs(c.beta), sp = c.speed();
    if (c.grounded && slip > 0.12 && sp > 8) {
      this.idle = 0;
      this.mult = Math.min(5, this.mult + DT * 0.4);
      this.chain += slip * sp * this.mult * DT * 10;
    } else if ((this.idle += DT) > 1.5 && this.chain > 0) {
      this.score += Math.round(this.chain); this.chain = 0; this.mult = 1;
    }
  },
};

LAB.add({
  id: '${id}', name: '${name}', desc: 'Slide to score points; hold the slide for a bigger multiplier.',
  hooks: {
    stage() { ${MB.ns(id)}.reset(); },
    step() { ${MB.ns(id)}.step(); },
    frame() {
      const M = ${MB.ns(id)}, el = M.ui();
      el.style.display = LAB.on('${id}') ? '' : 'none';
      el.textContent = 'Drift ' + M.score + (M.chain > 0 ? '  +' + Math.round(M.chain) + '  ×' + M.mult.toFixed(1) : '');
    },
    results() { const M = ${MB.ns(id)}; M.score += Math.round(M.chain); M.chain = 0; showMsg('Drift score: ' + M.score, 4); },
  },
  toggle(on) { const M = ${MB.ns(id)}; M.reset(); if (M.el) M.el.style.display = on ? '' : 'none'; },
});
` },
    rush: { name: 'Checkpoint rush', desc: 'A clock that runs down; every 250 m of road adds time. Out of time restarts the stage.', make: (id, name) => `/* ============================================================
   Lab mode "${id}": ${name}.
   You start with START seconds. Every GAP metres of road you cover adds BONUS seconds. At zero the run is over and the
   stage starts again. The numbers are sliders in Settings → Lab.
   ============================================================ */
const ${MB.ns(id)} = {
  left: 0, next: 0, el: null, over: 0,
  reset() { this.left = TUNE.v.${id}Start; this.next = G.st ? G.st.startIdx + TUNE.v.${id}Gap / DS : 0; this.over = 0; },
  ui() {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.style.cssText = 'margin-top:6px;font:300 22px var(--f-mono);color:var(--accent)';
    const tr = document.querySelector('#hud .hud-tr'); if (tr) tr.appendChild(el);
    return (this.el = el);
  },
  step() {
    if (G.state === 'countdown') { this.reset(); return; }
    if (G.state !== 'run') return;
    if (G.progIdx >= this.next) {
      this.left += TUNE.v.${id}Bonus; this.next += TUNE.v.${id}Gap / DS;
      showMsg('+' + TUNE.v.${id}Bonus + ' s', 0.8); AU.ready && AU.beep(1320, 0.12, 0.08);
    }
    this.left -= DT;
    if (this.left <= 0) { this.left = 0; showMsg('Out of time', 1.6); startCountdown(); }
  },
};

LAB.add({
  id: '${id}', name: '${name}', desc: 'Beat the clock: every stretch of road buys you a few more seconds.',
  tune: [
    { id: '${id}Start', group: '${name}', label: 'Time at the start', unit: 's', min: 5, max: 60, step: 1, def: 20, dp: 0 },
    { id: '${id}Gap', group: '${name}', label: 'Road per checkpoint', unit: 'm', min: 50, max: 1000, step: 10, def: 250, dp: 0 },
    { id: '${id}Bonus', group: '${name}', label: 'Time per checkpoint', unit: 's', min: 1, max: 30, step: 0.5, def: 7, dp: 1 },
  ],
  hooks: {
    stage() { ${MB.ns(id)}.reset(); },
    step() { ${MB.ns(id)}.step(); },
    frame() {
      const M = ${MB.ns(id)}, el = M.ui();
      el.style.display = LAB.on('${id}') && (G.state === 'run' || G.state === 'countdown') ? '' : 'none';
      el.textContent = M.left.toFixed(1) + ' s';
    },
  },
  toggle(on) { const M = ${MB.ns(id)}; if (M.el && !on) M.el.style.display = 'none'; },
});
` },
    rocket: { name: 'Rocket boost', desc: 'B fires a rocket: a push forward with a cooldown, and a wider view while it burns.', make: (id, name) => `/* ============================================================
   Lab mode "${id}": ${name}.
   B fires the rocket: a forward push for a moment (through G.labBoost, newtons, set afresh each step), then a cooldown.
   ============================================================ */
const ${MB.ns(id)} = {
  burn: 0, cool: 0, req: false, fov: 0,
  reset() { this.burn = 0; this.cool = 0; this.req = false; },
  step() {
    if (G.state !== 'run') { this.reset(); return; }
    if (this.req) { this.req = false; if (this.cool <= 0) { this.burn = 0.8; this.cool = 4; AU.ready && AU.thump(3); } }
    this.cool = Math.max(0, this.cool - DT);
    if (this.burn > 0) {
      this.burn -= DT;
      if (G.car.grounded) G.labBoost = 9 * CARP.m; // m/s² × the car's mass
    }
  },
};
window.addEventListener('keydown', (e) => { if (e.code === 'KeyB' && !e.repeat && LAB.on('${id}') && G.state === 'run') ${MB.ns(id)}.req = true; });

LAB.add({
  id: '${id}', name: '${name}', desc: 'B fires a rocket boost (4 s cooldown).',
  hooks: {
    stage() { ${MB.ns(id)}.reset(); },
    step() { ${MB.ns(id)}.step(); },
    camera(dt) {
      const M = ${MB.ns(id)}, want = M.burn > 0 ? 1 : 0;
      M.fov = damp(M.fov, want, want ? 6 : 2.5, dt);
      if (M.fov > 0.002) { GFX.cam.fov += 12 * M.fov; GFX.cam.updateProjectionMatrix(); }
    },
  },
  toggle() { ${MB.ns(id)}.reset(); },
});
` },
  },
  // a mode's namespace object: "drift_king" → DRIFT_KING_MODE (one global per file, unlikely to collide)
  ns(id) { return id.toUpperCase() + '_MODE'; },

  /* ---------- the API notes beside the editor ---------- */
  API: [
    ['Hooks', 'stage() · step() · frame(dt) · camera(dt) · results(). They run only while your mode is switched on in the Lab tab.'],
    ['G.state', "'title' · 'countdown' · 'run' · 'crash' · 'replay' · 'finish' · 'results' · 'paused'"],
    ['G.car', 'x, z, y (m) · vx, vz (m/s) · yaw (rad) · beta (slip, rad) · w (yaw rate) · grounded · throttle · steer · speed()'],
    ['G.progIdx', 'how far along the road (samples of DS = 2 m); G.st.startIdx, G.st.finishIdx'],
    ['G.runTime', 'seconds since GO'],
    ['G.labBoost', 'extra forward force in N, set it in step() (cleared every step); G.labLean: body lean ×'],
    ['Game calls', "showMsg(text, seconds) · startCountdown() (restart) · crash(impact) · AU.beep(Hz, s, vol) · AU.thump(k)"],
    ['Helpers', 'DT (1/120) · clamp(v, a, b) · damp(a, b, rate, dt) · CARP.m (car mass) · GFX.cam (three.js camera) · THREE'],
    ['Sliders', "tune: [{ id, group, label, unit, min, max, step, def, dp }] shows in Settings → Lab; read TUNE.v.<id>"],
    ['Rules', 'Nothing in the Lab counts for the campaign, leaderboards or online races. Read the game, never change how other cars drive.'],
  ],

  /* ---------- storage ---------- */
  load() {
    try { this.drafts = JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { this.drafts = {}; }
    // modes that come with the builder (modes/*.js, built in as window.MB_SEEDS): each lands in your modes once; deleted, it stays deleted
    let seeded = []; try { seeded = JSON.parse(localStorage.getItem(this.KEY + ':seeded')) || []; } catch (e) { }
    for (const m of window.MB_SEEDS || []) if (!seeded.includes(m.id)) { if (!this.drafts[m.id]) this.drafts[m.id] = { id: m.id, name: m.name, code: m.code, updatedAt: Date.now() }; seeded.push(m.id); }
    try { localStorage.setItem(this.KEY + ':seeded', JSON.stringify(seeded)); } catch (e) { }
    this.save();
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.drafts)); } catch (e) { } },
  initDb() {
    try {
      if (!(window.claude && window.claude.use)) return;
      window.claude.use('user').then(async (u) => { if (u) try { this.uid = await u.id(); } catch (e) { } }).catch(() => { });
      window.claude.use('db').then((db) => {
        if (!db) return;
        this.db = db; this.sync = 'connecting';
        const t = setTimeout(() => { if (this.sync === 'connecting') { this.sync = 'offline'; this.render(); } }, 10000);
        db.collection('modes').onSnapshot((snap) => {
          clearTimeout(t); const r = {};
          for (const d of snap.docs) { const v = d.data(); if (v && typeof v.code === 'string') r[d.id] = v; }
          this.remote = r; this.sync = 'shared'; this.render(); LAB.render();
        }, () => { clearTimeout(t); this.sync = 'offline'; this.render(); });
      }).catch(() => { });
    } catch (e) { }
  },

  /* ---------- checking and running ---------- */
  // top-level declarations of a mode file (good enough for the files this builder makes: names at the start of a line)
  topNames(code) {
    const out = new Set(), re = /^(?:const|let|var|class|function\*?|async\s+function)\s+([A-Za-z_$][\w$]*)/gm;
    let m; while ((m = re.exec(code))) out.add(m[1]);
    return [...out];
  },
  globalTaken(n) { try { return (0, eval)(`typeof ${n}`) !== 'undefined'; } catch (e) { return false; } },
  check(d) {
    const out = [];
    if (!this.ID_RE.test(d.id)) out.push(['err', `The id "${d.id}" must be 2-24 lowercase letters, digits or _, starting with a letter.`]);
    if (!/LAB\.add\s*\(/.test(d.code)) out.push(['err', 'The file never calls LAB.add({...}).']);
    else if (!new RegExp(`id\\s*:\\s*['"\`]${d.id}['"\`]`).test(d.code)) out.push(['err', `LAB.add's id must be '${d.id}' (the file becomes src/x_${d.id}.js).`]);
    const mine = new Set(this.topNames(d.code));
    // names this page itself created by running the mode before are fine; only the game's own globals collide
    for (const n of mine) if (this.globalTaken(n) && !(this.ownNames[n] && this.ownNames[n] === d.id)) out.push(['err', `"${n}" is already a name in the game: in the real build this file would stop the game. Rename it.`]);
    for (const k in this.drafts) if (k !== d.id) for (const n of this.topNames(this.drafts[k].code || '')) if (mine.has(n)) out.push(['warn', `"${n}" is also declared by your mode "${k}".`]);
    try { new Function(d.code); } catch (e) { if (e instanceof SyntaxError) out.push(['err', 'Syntax: ' + e.message]); }
    if (!out.length) out.push(['ok', 'Looks good: the id, LAB.add and the names all check out.']);
    return out;
  },
  ownNames: {}, // name -> mode id, for names a Run here declared in this page's global scope (script-element runs)
  wrap(x) {
    if (!x.hooks) return;
    for (const h of Object.keys(x.hooks)) {
      const f = x.hooks[h]; if (typeof f !== 'function') continue;
      const key = x.id + '.' + h;
      x.hooks[h] = function (a) {
        if ((MB.hookErrs[key] || 0) >= 30) return;
        try { return f.call(this, a); } catch (e) {
          MB.hookErrs[key] = (MB.hookErrs[key] || 0) + 1;
          MB.err(`${key}: ${e && e.message || e}` + (MB.hookErrs[key] >= 30 ? ' (30 errors: this hook is off until the next Run)' : ''));
        }
      };
    }
  },
  exec(d, quiet) {
    const old = LAB.list.findIndex(x => x.id === d.id);
    if (old >= 0) { const o = LAB.list[old]; try { o.toggle && o.toggle(false); } catch (e) { } LAB.list.splice(old, 1); }
    for (const k in this.hookErrs) if (k.startsWith(d.id + '.')) delete this.hookErrs[k];
    const add0 = LAB.add, added = [];
    LAB.add = function (x) { if (x && x.id) { const i = LAB.list.findIndex(y => y.id === x.id); if (i >= 0) LAB.list.splice(i, 1); } MB.wrap(x); added.push(x.id); return add0.call(LAB, x); };
    let ok = false;
    try {
      try { new Function(d.code)(); ok = true; } catch (e) {
        if (e instanceof EvalError || /unsafe-eval|Content Security/i.test(String(e && e.message))) ok = this.execScript(d);
        else throw e;
      }
    } catch (e) { this.err(`Run: ${e && e.message || e}`); ok = false; }
    finally { LAB.add = add0; }
    if (!ok) return false;
    if (!added.includes(d.id)) { this.err(`Run: the code ran but never called LAB.add with id '${d.id}'.`); return false; }
    if (!quiet) LAB.set(d.id, true); // switched on, and the stage is built again with it
    return true;
  },
  // where eval is forbidden: a script element; its top-level names are global here, so a block keeps them apart
  execScript(d) {
    let fail = null; const prev = window.onerror;
    window.onerror = (m) => { fail = m; return true; };
    window.__mbOk = false;
    const s = document.createElement('script');
    s.textContent = `{\n${d.code}\n}\nwindow.__mbOk = true;`;
    document.body.appendChild(s); s.remove();
    window.onerror = prev;
    if (fail) { this.err(`Run: ${fail}`); return false; }
    if (!window.__mbOk) { this.err('Run: this page could not run code (the browser blocked it).'); return false; }
    return true;
  },
  err(m) {
    this.errs.push({ t: new Date().toLocaleTimeString(), m }); if (this.errs.length > 60) this.errs.shift();
    this.renderConsole();
    const s = document.getElementById('mbStrip'); if (s) { s.textContent = '⚠ ' + m; s.classList.add('on'); clearTimeout(this.stripT); this.stripT = setTimeout(() => s.classList.remove('on'), 6000); }
  },

  /* ---------- submitting ---------- */
  async submit(d) {
    const res = this.check(d);
    if (res.some(r => r[0] === 'err')) { this.note('Fix the problems under Check first.', true); this.showCheck(res); return; }
    if (!this.db) { this.note(this.sync === 'offline' ? 'Could not reach the shared store just now. Your draft is saved on this device.' : 'Marking it ready needs the page open on claude.ai while signed in. Your draft is saved on this device.', true); return; }
    try {
      const prev = this.remote[d.id];
      await this.db.collection('modes').doc(d.id).set({ id: d.id, name: d.name, desc: this.descOf(d.code), code: d.code, by: this.uid || null, updatedAt: Date.now(), status: 'submitted', pr: (prev && prev.pr) || null });
      this.note(`"${d.name}" is marked ready. Tell Claude to put it in the game: it becomes src/x_${d.id}.js through a pull request and a merge.`);
    } catch (e) {
      this.note(e && e.code === 'invalid_argument' || e && e.code === 'permission_denied' ? 'This page only lets you read the shared modes (ask the owner for Editor access).' : 'Could not submit just now: ' + (e && e.message || e), true);
    }
  },
  descOf(code) { const m = /desc\s*:\s*'((?:[^'\\]|\\.)*)'/.exec(code) || /desc\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(code); return m ? m[1] : ''; },
  status(id) {
    const r = this.remote[id]; if (!r) return null;
    const d = this.drafts[id], changed = d && d.code !== r.code;
    if (r.status === 'merged') return { k: 'merged', t: changed ? 'In the game · edited since' : 'In the game', pr: r.pr };
    if (r.status === 'pr') return { k: 'pr', t: changed ? 'Pull request open · edited since (submit again to update it)' : 'Pull request open', pr: r.pr };
    if (r.status === 'rejected') return { k: 'rej', t: 'Not taken' + (r.note ? ': ' + r.note : ''), pr: r.pr };
    return { k: 'sub', t: changed ? 'Ready · edited since (click Done again to update it)' : 'Ready for the game' };
  },

  /* ---------- the window ---------- */
  css() {
    const st = document.createElement('style');
    st.textContent = `
#mbWin{position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:rgba(20,18,30,.42);padding:min(3vw,28px)}
#mbWin.on{display:flex}
.mbw{width:min(1240px,100%);height:min(900px,100%);display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr) minmax(0,300px);grid-template-rows:auto minmax(0,1fr) auto;background:var(--paper-solid);color:var(--ink);border:1.5px solid #7a4fd0;border-radius:12px;box-shadow:0 24px 70px rgba(0,0,0,.35);overflow:hidden;font-size:13.5px}
.mbw header{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:12px 16px;border-bottom:1px solid var(--hair)}
.mbw header h2{margin:0;font:600 17px var(--f-sans);letter-spacing:.01em}.mbw header .sp{flex:1}
.mbw header .sync{font:300 11px var(--f-mono);color:var(--ink-3)}
.mbw button{font:inherit;font-size:13px;padding:7px 13px;border-radius:7px;border:1px solid var(--hair);background:transparent;color:var(--ink);cursor:pointer;min-height:34px}
.mbw button:hover{border-color:var(--ink-2)}.mbw button:focus-visible{outline:2px solid #7a4fd0;outline-offset:1px}
.mbw button.go{background:#7a4fd0;border-color:#7a4fd0;color:#fff}.mbw button.go:hover{background:#6840b8}
.mbw button.sub{border-color:#7a4fd0;color:#7a4fd0}
.mbside{border-right:1px solid var(--hair);overflow:auto;padding:12px 10px;display:flex;flex-direction:column;gap:6px}
.mbside h3,.mbapi h3{margin:6px 4px 2px;font:600 11px var(--f-sans);letter-spacing:.08em;color:var(--ink-3)}
.mbitem{display:block;width:100%;text-align:left;padding:7px 9px!important;border-radius:7px;border:1px solid transparent!important}
.mbitem.cur{background:rgba(122,79,208,.1);border-color:rgba(122,79,208,.4)!important}
.mbitem b{display:block;font-weight:600;font-size:13px}.mbitem small{display:block;font-size:11px;color:var(--ink-2);margin-top:1px}
.mbst{display:inline-block;margin-top:3px;font-size:10.5px;padding:1px 7px;border-radius:999px;background:var(--hair);color:var(--ink-2)}
.mbst.sub{background:rgba(217,168,47,.2);color:#8a6510}.mbst.pr{background:rgba(122,79,208,.15);color:#6840b8}.mbst.merged{background:rgba(60,150,90,.18);color:#2f7a48}.mbst.rej{background:rgba(190,70,60,.15);color:#a0382e}
.mbmain{display:flex;flex-direction:column;min-height:0}
.mbmeta{display:flex;gap:10px;padding:10px 12px;border-bottom:1px solid var(--hair);flex-wrap:wrap;align-items:center}
.mbmeta label{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink-2)}
.mbmeta input{font:400 14px var(--f-mono);padding:5px 8px;border:1px solid var(--hair);border-radius:6px;background:transparent;color:var(--ink);width:12em}
.mbmeta input#mbName{width:16em;font-family:var(--f-sans)}
.mbed{flex:1;display:flex;min-height:0;font:400 12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.mbgut{padding:10px 8px 10px 10px;text-align:right;color:var(--ink-3);user-select:none;overflow:hidden;white-space:pre;border-right:1px solid var(--hair);min-width:3.4em}
#mbCode{flex:1;resize:none;border:0;outline:0;padding:10px 12px;background:transparent;color:var(--ink);font:inherit;white-space:pre;overflow:auto;tab-size:2}
.mbcon{height:120px;overflow:auto;border-top:1px solid var(--hair);padding:8px 12px;font:400 11.5px/1.5 ui-monospace,Menlo,Consolas,monospace}
.mbcon .err{color:#b23a2e}.mbcon .warn{color:#8a6510}.mbcon .ok{color:#2f7a48}.mbcon .dim{color:var(--ink-3)}
.mbapi{border-left:1px solid var(--hair);overflow:auto;padding:12px 14px}
.mbapi dl{margin:0}.mbapi dt{font:600 12px var(--f-mono);margin-top:10px;color:#6840b8}.mbapi dd{margin:2px 0 0;font-size:12px;color:var(--ink-2);line-height:1.45}
.mbapi p{font-size:12px;color:var(--ink-2);line-height:1.5;margin:6px 0}
.mbw footer{grid-column:1/-1;display:flex;gap:8px;align-items:center;padding:10px 16px;border-top:1px solid var(--hair);flex-wrap:wrap}
.mbw footer .note{flex:1 1 260px;font-size:12.5px;color:var(--ink-2);min-width:200px}.mbw footer .note.bad{color:#b23a2e}
.mbtpl{display:none;position:absolute;z-index:2;background:var(--paper-solid);border:1px solid var(--hair);border-radius:9px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:6px;width:280px}
.mbtpl.on{display:block}
#mbStrip{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);z-index:65;max-width:min(680px,90vw);padding:8px 14px;border-radius:8px;background:#b23a2e;color:#fff;font:400 12.5px ui-monospace,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mbStrip.on{opacity:1;transform:translate(-50%,0)}
.labbox .mbopen{align-self:flex-start;margin-top:4px;padding:6px 12px;border-radius:7px;border:1px solid #7a4fd0;background:#7a4fd0;color:#fff;font:500 12.5px var(--f-sans);cursor:pointer}
.labbox .mbmine{font-size:11px;color:#6840b8;margin-left:6px}
@media (max-width:900px){.mbw{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto auto}.mbside{border-right:0;border-bottom:1px solid var(--hair);flex-direction:row;overflow-x:auto;max-height:96px}.mbside h3{display:none}.mbitem{min-width:150px}.mbapi{display:none}.mbcon{height:80px}}
@media (prefers-reduced-motion:reduce){#mbStrip{transition:none}}`;
    document.head.appendChild(st);
  },
  build() {
    if (this.el) return;
    this.css();
    const w = document.createElement('div'); w.id = 'mbWin';
    w.innerHTML = `<div class="mbw" role="dialog" aria-label="Mode Builder">
  <header><h2>Mode Builder</h2><span class="sync" id="mbSync"></span><span class="sp"></span>
    <button id="mbNew">New mode</button><button id="mbClose" aria-label="Close">Close (Esc)</button></header>
  <aside class="mbside" id="mbList"></aside>
  <section class="mbmain">
    <div class="mbmeta"><label>Id <input id="mbId" spellcheck="false" autocomplete="off"></label><label>Name <input id="mbName" autocomplete="off"></label><span class="sp" style="flex:1"></span><span class="mbst" id="mbStatus" hidden></span></div>
    <div class="mbed"><div class="mbgut" id="mbGut">1</div><textarea id="mbCode" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea></div>
    <div class="mbcon" id="mbCon"></div>
  </section>
  <aside class="mbapi"><h3>HOW IT WORKS</h3><p>A mode is one file that calls <b>LAB.add</b>. Run it here and drive: it is switched on in the Lab tab. Experiment as long as you like: nothing leaves this page. When it is finished, <b>Done: put it in the game</b> marks it ready; then ask Claude to put it in, and it becomes <code>src/x_&lt;id&gt;.js</code> through a pull request and a merge.</p><h3>WHAT YOUR CODE CAN USE</h3><dl id="mbApi"></dl></aside>
  <footer><button class="go" id="mbRun">Run and drive</button><button id="mbCheck">Check</button><button id="mbCopy">Copy file</button><button id="mbDel">Delete draft</button><span class="note" id="mbNote"></span><button class="sub" id="mbSubmit">Done: put it in the game</button></footer>
  <div class="mbtpl" id="mbTpl"></div>
</div>`;
    document.body.appendChild(w); this.el = w;
    const strip = document.createElement('div'); strip.id = 'mbStrip'; document.body.appendChild(strip);
    const $$ = (id) => document.getElementById(id);
    $$('mbApi').innerHTML = this.API.map(([k, v]) => `<dt>${mbEsc(k)}</dt><dd>${mbEsc(v)}</dd>`).join('');
    // keys typed here never reach the game (driving, O for settings, C for the garage...)
    w.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape') { if ($$('mbTpl').classList.contains('on')) $$('mbTpl').classList.remove('on'); else this.close(); }
      if ((e.ctrlKey || e.metaKey) && e.code === 'Enter') { e.preventDefault(); $$('mbRun').click(); }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); this.store(); this.note('Saved on this device.'); }
    });
    w.addEventListener('keyup', (e) => e.stopPropagation());
    w.addEventListener('pointerdown', (e) => { if (e.target === w) this.close(); });
    const code = $$('mbCode');
    code.addEventListener('input', () => { this.gutter(); this.storeSoon(); });
    code.addEventListener('scroll', () => { $$('mbGut').scrollTop = code.scrollTop; });
    code.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.indent(code, e.shiftKey); }
      else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { // keep the line's indent
        e.preventDefault(); const v = code.value, a = code.selectionStart, ls = v.lastIndexOf('\n', a - 1) + 1, ind = /^[ \t]*/.exec(v.slice(ls))[0];
        const more = /[{[(]\s*$/.test(v.slice(ls, a)) ? '  ' : '';
        this.insert(code, '\n' + ind + more);
      }
    });
    $$('mbId').addEventListener('change', () => this.rename());
    $$('mbName').addEventListener('input', () => { if (this.cur) { this.cur.name = $$('mbName').value.trim() || this.cur.id; this.storeSoon(); this.renderList(); } });
    $$('mbClose').onclick = () => this.close();
    $$('mbNew').onclick = (e) => { e.stopPropagation(); this.tplMenu(); };
    $$('mbRun').onclick = () => {
      this.store(); const d = this.cur; if (!d) return;
      const res = this.check(d); const bad = res.filter(r => r[0] === 'err');
      if (bad.length) { this.showCheck(res); this.note('Not run: fix the problems in the console first.', true); return; }
      this.log('dim', `Run ${d.id}…`);
      if (this.exec(d)) { this.log('ok', `${d.name} is on. Drive any stage from the Lab tab (Esc or the menu brings you back here).`); this.close(); showMsg(`${d.name} is on`, 1.6); }
      else this.note('It did not run: see the console.', true);
    };
    $$('mbCheck').onclick = () => { this.store(); if (this.cur) this.showCheck(this.check(this.cur)); };
    $$('mbCopy').onclick = async () => { this.store(); if (!this.cur) return; const ok = await copyText(this.cur.code); this.note(ok ? `Copied: paste it into src/x_${this.cur.id}.js.` : 'Could not copy here: select the code and copy it yourself.', !ok); };
    $$('mbDel').onclick = () => {
      if (!this.cur) return;
      if (!this.delArm || this.delArm !== this.cur.id) { this.delArm = this.cur.id; this.note('Click Delete draft again to delete it from this device (a copy marked ready stays ready).', true); setTimeout(() => { this.delArm = null; }, 4000); return; }
      delete this.drafts[this.cur.id]; this.save(); this.delArm = null; this.cur = null;
      this.open(Object.keys(this.drafts)[0]); this.note('Draft deleted.');
    };
    $$('mbSubmit').onclick = () => {
      this.store(); if (!this.cur) return;
      if (this.doneArm !== this.cur.id) { this.doneArm = this.cur.id; this.note(`Is "${this.cur.name}" finished? Click Done again to mark it ready for the game.`); setTimeout(() => { this.doneArm = null; }, 5000); return; }
      this.doneArm = null; this.submit(this.cur);
    };
    document.addEventListener('pointerdown', (e) => { const t = $$('mbTpl'); if (t && t.classList.contains('on') && !t.contains(e.target)) t.classList.remove('on'); });
  },
  tplMenu() {
    const t = document.getElementById('mbTpl'), b = document.getElementById('mbNew'), r = b.getBoundingClientRect(), wr = this.el.querySelector('.mbw').getBoundingClientRect();
    t.innerHTML = '<h3 style="margin:4px 6px 6px;font:600 11px var(--f-sans);letter-spacing:.08em;color:var(--ink-3)">START FROM</h3>' + Object.entries(this.TPL).map(([k, v]) => `<button class="mbitem" data-k="${k}"><b>${mbEsc(v.name)}</b><small>${mbEsc(v.desc)}</small></button>`).join('');
    t.style.top = (r.bottom - wr.top + 6) + 'px'; t.style.right = (wr.right - r.right) + 'px';
    t.classList.add('on');
    t.querySelectorAll('button').forEach(btn => btn.onclick = () => { t.classList.remove('on'); this.create(btn.dataset.k); });
  },
  create(k) {
    let n = 1, id; do { id = (k === 'blank' ? 'mode' : k) + (n > 1 ? n : ''); n++; } while (this.drafts[id] || this.remote[id] || LAB.list.some(x => x.id === id));
    const name = k === 'blank' ? 'My mode' : this.TPL[k].name;
    this.drafts[id] = { id, name, code: this.TPL[k].make(id, name), updatedAt: Date.now() }; this.save();
    this.open(id); this.note(`New mode "${name}". Change it, then Run and drive (Ctrl+Enter).`);
  },
  // the id is in the file a few times (LAB.add's id, the namespace, slider ids): renaming replaces them all
  rename() {
    const inp = document.getElementById('mbId'), d = this.cur; if (!d) return;
    const nid = inp.value.trim();
    if (nid === d.id) return;
    if (!this.ID_RE.test(nid)) { this.note('An id is 2-24 lowercase letters, digits or _, starting with a letter.', true); inp.value = d.id; return; }
    if (this.drafts[nid] || this.globalTaken(this.ns(nid))) { this.note(`"${nid}" is taken.`, true); inp.value = d.id; return; }
    const re = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    d.code = d.code.replace(re(this.ns(d.id)), this.ns(nid)).replace(new RegExp(`(['"\`])${d.id}\\1`, 'g'), `$1${nid}$1`).replace(new RegExp(`\\b${d.id}(?=[A-Z])`, 'g'), nid).replace(`Lab mode "${d.id}"`, `Lab mode "${nid}"`);
    delete this.drafts[d.id]; d.id = nid; this.drafts[nid] = d; this.save(); this.open(nid);
  },
  open(id) {
    this.build();
    const d = id && this.drafts[id]; this.cur = d || null;
    const has = !!d;
    for (const k of ['mbId', 'mbName', 'mbCode', 'mbRun', 'mbCheck', 'mbCopy', 'mbDel', 'mbSubmit']) document.getElementById(k).disabled = !has;
    document.getElementById('mbId').value = has ? d.id : '';
    document.getElementById('mbName').value = has ? d.name : '';
    document.getElementById('mbCode').value = has ? d.code : '// Start a mode with "New mode" (top right).';
    this.gutter(); this.renderList(); this.render(); this.renderConsole();
  },
  show(id) {
    this.build(); this.el.classList.add('on');
    if (!this.cur || id) this.open(id || Object.keys(this.drafts).sort((a, b) => this.drafts[b].updatedAt - this.drafts[a].updatedAt)[0]);
    setTimeout(() => { const c = document.getElementById('mbCode'); if (!c.disabled) c.focus(); }, 30);
  },
  close() { if (this.el) { this.store(); this.el.classList.remove('on'); } },
  isOpen() { return !!(this.el && this.el.classList.contains('on')); },
  store() {
    const d = this.cur; if (!d) return; const v = document.getElementById('mbCode').value;
    if (v !== d.code) { d.code = v; d.updatedAt = Date.now(); }
    this.save();
  },
  storeSoon() { clearTimeout(this.saveT); this.saveT = setTimeout(() => { this.store(); this.render(); }, 600); },
  gutter() {
    const c = document.getElementById('mbCode'), n = c.value.split('\n').length; let s = '';
    for (let i = 1; i <= n; i++) s += i + '\n';
    const g = document.getElementById('mbGut'); g.textContent = s; g.scrollTop = c.scrollTop;
  },
  insert(ta, text) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); },
  indent(ta, out) {
    const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    if (a === b && !out) { this.insert(ta, '  '); return; }
    const ls = v.lastIndexOf('\n', a - 1) + 1, block = v.slice(ls, b);
    const nb = out ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
    ta.setRangeText(nb, ls, b, 'select'); ta.dispatchEvent(new Event('input'));
  },
  note(m, bad) { const n = document.getElementById('mbNote'); if (!n) return; n.textContent = m; n.classList.toggle('bad', !!bad); },
  log(k, m) { this.errs.push({ t: new Date().toLocaleTimeString(), m, k }); this.renderConsole(); },
  showCheck(res) { for (const [k, m] of res) this.log(k, m); },
  renderConsole() {
    const c = document.getElementById('mbCon'); if (!c) return;
    if (!this.errs.length) { c.innerHTML = '<span class="dim">Errors from your mode, and the results of Check, show here. Ctrl+Enter runs, Ctrl+S saves.</span>'; return; }
    c.innerHTML = this.errs.map(e => `<div class="${e.k || 'err'}"><span class="dim">${mbEsc(e.t)}</span> ${mbEsc(e.m)}</div>`).join('');
    c.scrollTop = c.scrollHeight;
  },
  renderList() {
    const L = document.getElementById('mbList'); if (!L) return;
    const ids = Object.keys(this.drafts).sort((a, b) => this.drafts[b].updatedAt - this.drafts[a].updatedAt);
    const others = Object.keys(this.remote).filter(id => !this.drafts[id]);
    const item = (id, name, sub, st, cls) => `<button class="mbitem${cls || ''}" data-id="${mbEsc(id)}"><b>${mbEsc(name)}</b><small>${mbEsc(sub)}</small>${st ? `<span class="mbst ${st.k}">${mbEsc(st.t)}</span>` : ''}</button>`;
    L.innerHTML = '<h3>YOUR MODES</h3>' + (ids.length ? ids.map(id => item(id, this.drafts[id].name, 'x_' + id + '.js', this.status(id), this.cur && this.cur.id === id ? ' cur' : '')).join('') : '<p style="margin:4px;font-size:12px;color:var(--ink-2)">None yet: New mode, top right.</p>')
      + (others.length ? '<h3>READY, BY OTHERS</h3>' + others.map(id => item(id, this.remote[id].name || id, 'open a copy to read and run it', this.status(id), ' other')).join('') : '');
    L.querySelectorAll('.mbitem').forEach(b => b.onclick = () => {
      const id = b.dataset.id;
      if (b.classList.contains('other')) { const r = this.remote[id]; this.drafts[id] = { id, name: r.name || id, code: r.code, updatedAt: Date.now() }; this.save(); this.note('A copy is in your modes now. Read it before you run it: it is someone else\'s code.'); }
      this.store(); this.open(id);
    });
  },
  render() {
    const s = document.getElementById('mbSync'); if (!s) return;
    s.textContent = { local: 'drafts on this device', connecting: 'connecting to the shared store…', shared: 'drafts on this device · connected', offline: 'shared store unreachable · drafts on this device' }[this.sync];
    const st = this.cur && this.status(this.cur.id), b = document.getElementById('mbStatus');
    b.hidden = !st; if (st) { b.className = 'mbst ' + st.k; b.textContent = st.t; }
    if (st && st.pr && /^https:\/\/github\.com\//.test(st.pr)) { b.innerHTML = ''; const a = document.createElement('a'); a.href = st.pr; a.target = '_blank'; a.rel = 'noopener'; a.textContent = st.t + ' ↗'; a.style.color = 'inherit'; b.append(a); }
  },
};
const mbEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- into the game: the lab unlocked from the start, a builder button in the Lab box ---------- */
(function () {
  MB.load();
  LAB.url = true; // unlocked here for good (this page is the builder); the game's own page still needs Ctrl+L
  const render0 = LAB.render.bind(LAB);
  LAB.render = function () {
    render0();
    const box = document.getElementById('labBox'); if (!box || box.hidden) return;
    box.querySelectorAll('.labx').forEach((row) => { const x = LAB.list[[...box.querySelectorAll('.labx')].indexOf(row)]; if (x && MB.drafts[x.id]) { const t = document.createElement('span'); t.className = 'mbmine'; t.textContent = 'yours'; row.querySelector('b').append(t); } });
    const p = box.querySelector('.labnone'); if (p) p.textContent = 'No modes yet: build one.';
    const b = document.createElement('button'); b.className = 'mbopen'; b.textContent = 'Mode Builder'; b.onclick = () => MB.show();
    box.append(b);
  };
  const ready = setInterval(() => {
    if (typeof G === 'undefined' || G.state !== 'title' || !document.getElementById('tabLab')) return;
    clearInterval(ready);
    LAB.tuneTab();
    // every mode saved here is loaded again (so the Lab box lists it), switched on or off as you left it
    let again = 0;
    for (const id in MB.drafts) {
      const d = MB.drafts[id]; if (MB.check(d).some(r => r[0] === 'err') || !MB.exec(d, true)) continue;
      const x = LAB.list.find(e => e.id === id);
      if (LAB.state()[id]) { again++; try { x && x.toggle && x.toggle(true); } catch (e) { MB.err(`${id}.toggle: ${e && e.message || e}`); } }
    }
    if (G.sel.tab !== 'lab') document.getElementById('tabLab').click(); // the tab's own switch builds the stage (with the modes)
    else { if (again) newStage(G.sel.stageId === 'random' ? G.opts.seed : undefined); renderTitle(); }
    MB.initDb();
  }, 200);
})();

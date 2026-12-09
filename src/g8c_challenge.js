/* ============================================================
   "Beat my ghost" links (website only; CH). After a run that counts, the results card has Beat my time (at the right of the Best line): the run
   goes to the server once (/api/share/ghost, kept 90 days: server/src/index.js, sweep.js) and comes back as a link,
   quietgravel.com/g/<id>, shared from a phone's share sheet or copied. Whoever opens it gets, once the intro and the
   username prompt are done, a card on the title: who, where, how fast, in what; Race builds that stage behind the
   loading sheet and starts it, with that run as a pink hologram and the sharer's name over it, in place of your own
   ghost. At the finish the card says who won, and Challenge them back sends your run the same way.
   It never opens anything in the campaign: a stage you have open there is raced there (the run counts as any other),
   any other in the Multiplayer tab, where every stage and car is open; a daily stage only on its own day. A layout that
   changed since (its record version, the link's stage key) isn't raced: the ghost would drive through the scenery.
   The challenge lasts while you stay on that stage (Retry keeps it); the menu or another stage ends it.
   Self-contained: switched on by LB.init (g8_board) once the site answers; hooks in by wrapping showResults, newStage,
   ghostPose, ownGhostOn and toTitle. TUT.invited (g9x_tutorial) counts a link as an invite, so a new player isn't sent
   into the tutorial first. To remove it: delete this file, its entry in build.sh, the two lines naming CH, and the server's
   /api/share and /g/ routes.
   ============================================================ */
const CH = {
  // the link this page was opened with (taken off the address at once, so a reload or the invite link doesn't carry it)
  id: (/^\/g\/([A-Za-z0-9]{10})$/.exec(location.pathname) || [])[1] || null,
  got: null, // what the server answered for it: the run, or { gone } / { down }
  j: null, stage: null, on: false, g: null, mat: null, label: null, // the run being raced, its stage, its hologram and name
  rec: null, // this results card's run, ready to share: { key, car, time, sname, cname, g, url }
  t: 0,
  init() {
    if (this.ready) return; this.ready = true;
    const css = document.createElement('style');
    css.textContent = `#chCard{z-index:40;pointer-events:auto;background:rgba(20,18,14,.45)}#chCard[hidden]{display:none}
#chCard .card{background:var(--paper-solid);margin:auto;max-width:440px}#chCard h2{font-size:30px;margin-bottom:12px}
#chCard p{margin:0 0 18px;font-size:15px;line-height:1.5;color:var(--ink-2)}
#chCard .chrun{display:grid;grid-template-columns:auto 1fr;gap:4px 16px;margin:0 0 18px;font-size:14px;color:var(--ink-2)}
#chCard .chrun b{font-family:var(--f-mono);font-weight:400;color:var(--ink);text-align:right}#chCard .chrun b.big{font-size:22px}
#chCard .chdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff6fbf;box-shadow:0 0 8px #ff6fbf;margin-right:8px;vertical-align:1px}
.res .chrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:-12px 0 18px;animation:chin .45s ease 1.6s both}.res .chrow[hidden]{display:none}.res .chrow.late{animation:none}
@keyframes chin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.res .chverdict{flex:1 1 100%;margin:0;font-size:15px;line-height:1.35;color:var(--ink-2)}.res .chverdict b{font-weight:500;color:var(--ink)}.res .chverdict.won b{color:var(--accent)}
.res .bestline .chshare{order:1;margin:-4px 0 -4px auto}.res .bestline>.unlock{order:2}.res .chshare{display:inline-flex;align-items:center;gap:7px;padding:7px 14px 7px 11px;border:1px solid var(--hair);border-radius:999px;background:transparent;color:var(--ink);font:400 12px/1 var(--f-sans);letter-spacing:.08em;text-transform:uppercase;cursor:pointer;position:relative;overflow:hidden;isolation:isolate;transition:border-color .15s,background .15s,color .3s}
.res .chshare:hover{border-color:var(--ink);background:rgba(127,120,108,.08)}.res .chshare:disabled{cursor:progress}.res .chshare:disabled .chico{animation:chbusy .8s ease-in-out infinite}
.res .chshare::before{content:'';position:absolute;inset:-1px;z-index:-1;background:#2f9a5a;clip-path:circle(0 at var(--cx,50%) var(--cy,50%));transition:clip-path .5s cubic-bezier(.2,.7,.2,1)}
.res .chshare.done{color:#fff;border-color:#2f9a5a}.res .chshare.done::before{clip-path:circle(160% at var(--cx,50%) var(--cy,50%))}.res .chshare.pop{animation:chpop .45s cubic-bezier(.3,1.6,.5,1)}
.res .chshare .chico{position:relative;display:inline-block;width:14px;height:14px}.res .chshare .chico svg{position:absolute;inset:0;transition:opacity .2s,transform .25s}
.res .chshare .chtick{opacity:0}.res .chshare .chtick path{stroke-width:2.1;stroke-dasharray:14;stroke-dashoffset:14;transition:stroke-dashoffset .35s ease .2s}
.res .chshare.done .chlinkico{opacity:0;transform:scale(.4) rotate(-40deg)}.res .chshare.done .chtick{opacity:1}.res .chshare.done .chtick path{stroke-dashoffset:0}
@keyframes chpop{40%{transform:scale(1.08)}}@keyframes chbusy{50%{opacity:.3}}
@media (prefers-reduced-motion:reduce){.res .chshare,.res .chshare *,.res .chshare::before{transition:none!important;animation:none!important}}
.res .chshare svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.res .chnote{font-size:12px;color:var(--ink-2)}.res .chnote:empty{display:none}
.res .chlink{flex:1 1 100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--hair);background:transparent;color:var(--ink);font:300 12px/1.2 var(--f-mono)}`;
    document.head.appendChild(css);
    const box = document.createElement('section'); box.id = 'chCard'; box.className = 'overlay'; box.hidden = true;
    box.innerHTML = '<div class="card" role="dialog" aria-modal="true" aria-labelledby="chTitle"><div class="kicker" id="chKick">Challenge</div><h2 id="chTitle"></h2><div class="chrun" id="chRun"></div><p id="chText"></p><div class="cardbtns"><button class="primary" id="chGo"></button><button class="linkbtn" id="chNo">Not now</button></div></div>';
    document.body.appendChild(box);
    // hook in
    const sr = showResults, ns = newStage, gp = ghostPose, og = ownGhostOn, tt = toTitle;
    showResults = function () { const r = sr.apply(this, arguments); CH.results(); return r; };
    newStage = function () { const r = ns.apply(this, arguments); if (CH.on && !(G.st && G.st.def && G.st.def.id === CH.stage)) CH.end(); return r; };
    ghostPose = function () { const r = gp.apply(this, arguments); CH.pose(); return r; };
    ownGhostOn = function () { return !CH.racing() && og.apply(this, arguments); }; // the challenger's ghost in place of yours
    toTitle = function () { CH.end(); return tt.apply(this, arguments); };
    if (this.id) this.load();
  },
  // the shared run: fetched once, then shown on the title as soon as nothing else is up there (the username prompt first)
  async load() {
    let j = null;
    try { const r = await fetch('/api/share/ghost?id=' + this.id, { cache: 'no-store' }); j = r.ok ? await r.json() : r.status === 404 || r.status === 400 ? { gone: true } : { down: true }; } catch (e) { j = { down: true }; }
    this.got = j; this.t = setInterval(() => this.tryShow(), 500);
  },
  tryShow() {
    if (!NOTE.free() || NOTE.shown || !$('notice').hidden) return;
    clearInterval(this.t); this.t = 0; this.card(this.got);
  },
  // what a shared run is now: its stage, or why it can't be raced ('gone', 'down', 'old' day, 'changed' layout, 'none')
  what(j) {
    if (!j || j.down) return { why: 'down' }; if (j.gone || !j.stage) return { why: 'gone' };
    const [id] = String(j.stage).split('@'), daily = /^daily-\d{8}$/.test(id);
    if (daily && id !== DAILY.def().id) return { why: 'old' };
    const def = STAGE_BY_ID[id]; if (!def || !(daily || CAMPAIGN.includes(id)) || !MP.real(CARS, j.car)) return { why: 'none' };
    if (LB.stageKey(id) !== j.stage) return { why: 'changed', def };
    return { def };
  },
  card(j) {
    const w = this.what(j), box = $('chCard'), name = j && j.name ? String(j.name) : 'Someone', run = $('chRun');
    let title, text, go = 'OK', act = () => this.close();
    run.textContent = '';
    if (w.def && !w.why) {
      title = `Beat ${name}’s ghost`; go = 'Race the ghost'; act = () => this.race(j, w.def);
      const row = (k, v, big) => { const s = document.createElement('span'); s.textContent = k; const b = document.createElement('b'); b.textContent = v; if (big) b.className = 'big'; run.append(s, b); };
      row('Stage', w.def.name); row('Time', fmtTime(+j.time), true); row('Car', CARS[j.car].name);
      text = null; // below: with the ghost's colour
    } else if (w.why === 'changed') { title = 'The map has changed'; text = `${w.def.name} has a new layout since ${name} drove it, so their ghost can’t be raced. Try the new one?`; go = 'Drive it'; act = () => this.race(null, w.def); }
    else if (w.why === 'old') { title = 'That was another day'; text = `${name} drove the daily stage of another day. There’s a new one each day: today’s is in the Daily tab.`; }
    else if (w.why === 'down') { title = 'Can’t load the ghost'; text = 'The server can’t be reached right now. Open the link again in a moment.'; }
    else { title = 'This link has expired'; text = 'A shared ghost lasts 90 days. Pick any stage and set a time of your own, then challenge a friend.'; }
    $('chTitle').textContent = title; const tx = $('chText'); tx.textContent = '';
    if (text) tx.textContent = text; else { const dot = document.createElement('span'); dot.className = 'chdot'; tx.append(dot, 'Their run drives beside you as a pink ghost. You drive your own car.'); }
    $('chNo').hidden = go === 'OK';
    $('chGo').textContent = go; $('chGo').onclick = act; $('chNo').onclick = () => this.close();
    box.hidden = false; $('title').inert = true;
    this.keys = this.keys || ((e) => { e.stopImmediatePropagation(); if (e.type !== 'keydown') return; if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); $('chGo').click(); } else if (e.code === 'Escape') { e.preventDefault(); this.close(); } });
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, this.keys, true);
    $('chGo').focus({ preventScroll: true });
  },
  close() { $('chCard').hidden = true; $('title').inert = false; for (const k of ['keydown', 'keyup']) window.removeEventListener(k, this.keys, true); },
  // the stage, built behind the loading sheet in the tab where it is open, then the countdown; j: the run to race (null: just drive it)
  race(j, def) {
    this.close(); if (WIPE.busy || G.state !== 'title') return;
    const id = def.id, tab = def.daily ? 'daily' : G.sel.tab === 'campaign' && CAMP.unlocked(id) ? 'campaign' : 'multi';
    if (G.sel.tab !== tab) $({ campaign: 'tabCamp', multi: 'tabMulti', daily: 'tabDaily' }[tab]).click(); // its own loading sheet: this one queues behind it
    withLoader(() => {
      this.end(); this.stage = id;
      if (G.pend || !G.st || G.st.def !== def) { G.sel.stageId = id; saveSel(); newStage(); }
      if (j) this.arm(j); renderTitle();
    }, def.name, startCountdown);
  },
  arm(j) {
    try {
      const mat = this.mat || (this.mat = new THREE.MeshStandardMaterial({ color: '#ffa6dc', emissive: '#ff3fa6', emissiveIntensity: 0.9, roughness: 0.4, metalness: 0, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false }));
      const g = Object.assign({ cm: ghostCar(j.car, mat) }, ghostDecode(j)); if (g.n < 10) throw new Error('short');
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const cx = cv.getContext('2d'); cx.font = '500 46px Jost, Futura, "Helvetica Neue", sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const txt = `${j.name} · ${fmtTime(+j.time)}`, w = Math.min(500, cx.measureText(txt).width + 40); cx.fillStyle = 'rgba(40,14,30,0.55)'; cx.fillRect(256 - w / 2, 14, w, 68); cx.fillStyle = '#ffc2e6'; cx.fillText(txt, 256, 50);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false })); label.scale.set(8, 1.5, 1); label.visible = false; GFX.scene.add(label);
      Object.assign(this, { j, g, label, on: true });
    } catch (e) { this.end(); popup('That ghost can’t be shown.'); }
  },
  end() {
    if (this.g) { GFX.scene.remove(this.g.cm.root); this.g.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    if (this.label) { GFX.scene.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); }
    this.g = this.label = this.j = null; this.on = false;
  },
  racing() { return this.on && !!this.g && !!G.st && !!G.st.def && G.st.def.id === this.stage && !(typeof MP !== 'undefined' && MP.race); },
  pose() {
    if (!this.g) return;
    const show = this.racing() && ['countdown', 'run', 'finish', 'crash', 'paused'].includes(G.state);
    ghostPoseOne(this.g, this.mat, show); this.label.visible = show;
    if (show) { const p = this.g.cm.root.position; this.label.position.set(p.x, p.y + 3.2, p.z); }
  },

  /* ---------- the results card: who won, and a link to this run ---------- */
  results() {
    for (const id of ['chRow', 'chShare']) { const old = $(id); if (old) old.remove(); } this.rec = null;
    const def = G.st && G.st.def;
    if (!def || def.noBoard || def.board || G.st.loop || G.sel.tab === 'lab' || TUT.active() || (typeof MP !== 'undefined' && MP.race)) return;
    if (!(def.daily || CAMPAIGN.includes(def.id))) return;
    const total = G.runTime + penTotal(), counts = !medalWatch(), racing = this.racing(), row = document.createElement('div');
    row.id = 'chRow'; row.className = 'chrow';
    if (racing) {
      const d = Math.round((total - +this.j.time) * 100) / 100, p = document.createElement('p'), b = document.createElement('b'), name = String(this.j.name);
      p.className = 'chverdict' + (d < 0 ? ' won' : '');
      if (d < 0) { b.textContent = `You beat ${name}`; p.append(b, ` by ${(-d).toFixed(2)} s.`); }
      else if (d === 0) { b.textContent = `Dead heat with ${name}.`; p.append(b); }
      else { b.textContent = `${name} is still faster`; p.append(b, ` by ${d.toFixed(2)} s.`); }
      row.append(p);
    }
    const g = counts ? ghostEncode(G.ghostRec, G.carKey) : null;
    if (g) {
      this.rec = { key: LB.stageKey(def.id), car: G.carKey, time: Math.round(total * 100) / 100, sname: def.name, cname: CARS[G.carKey].name, g, url: null };
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chshare'; btn.id = 'chShare';
      btn.innerHTML = '<span class="chico" aria-hidden="true"><svg class="chlinkico" viewBox="0 0 16 16"><path d="M6.6 9.4 9.4 6.6M7.2 4.6l1.6-1.6a2.6 2.6 0 0 1 3.7 3.7l-1.6 1.6M8.8 11.4l-1.6 1.6a2.6 2.6 0 0 1-3.7-3.7l1.6-1.6"/></svg><svg class="chtick" viewBox="0 0 16 16"><path d="M3.5 8.4 6.6 11.4 12.6 4.8"/></svg></span><span></span>';
      btn.lastChild.textContent = racing && +this.j.time > total ? `Challenge ${String(this.j.name).slice(0, 14)} back` : 'Beat my time';
      btn.title = 'A link to this run: your friend races it as a ghost';
      btn.onclick = (e) => { const b = btn.getBoundingClientRect(); btn.style.setProperty('--cx', e.detail ? `${e.clientX - b.left}px` : '50%'); btn.style.setProperty('--cy', e.detail ? `${e.clientY - b.top}px` : '50%'); this.share(btn); if (e.detail) btn.blur(); }; // the green fills from where it was pressed
      const note = document.createElement('span'); note.className = 'chnote'; note.id = 'chNote'; note.setAttribute('role', 'status');
      $('resBest').prepend(btn); row.append(note); // the button at the right of the Best line, its note just under it (the link itself only if copying fails)
    } else if (racing && !counts) { const n = document.createElement('span'); n.className = 'chnote'; n.textContent = 'Settings changed from the default: this run can’t be shared.'; row.append(n); }
    if (!row.childNodes.length) return;
    row.hidden = !row.textContent; if (row.hidden) row.classList.add('late'); $('resBest').after(row); // shown later only for a press's note
  },
  note(t) { const n = $('chNote'); if (n) n.textContent = t; const r = $('chRow'); if (r) r.hidden = !r.textContent && !r.querySelector('input'); },
  // the link: made on the first press (the run goes to the server once), then shared (a phone's share sheet) or copied
  async share(btn) {
    const R = this.rec; if (!R || btn.disabled) return;
    if (!R.url) {
      btn.disabled = true; this.note('Making your link…');
      let a = null, st = 0;
      try { const r = await fetch('/api/share/ghost', { method: 'POST', headers: { 'content-type': 'application/json', 'x-qg-dev': LB.dev() }, body: JSON.stringify(Object.assign({ stage: R.key, car: R.car, name: LB.name(), time: R.time, dev: LB.dev(), sname: R.sname, cname: R.cname }, R.g)) }); st = r.status; a = r.ok ? await r.json() : null; } catch (e) { }
      btn.disabled = false;
      if (this.rec !== R) return; // another run's card meanwhile
      if (!a || !a.id) { this.note(st === 429 ? 'Too many links today: try again tomorrow.' : st === 507 ? 'No room for more links right now: try again later.' : 'Couldn’t make a link right now.'); return; }
      R.url = location.origin + '/g/' + a.id;
    }
    const text = `I drove ${R.sname} in ${fmtTime(R.time)} in Quiet Gravel. Beat my ghost:`;
    if (navigator.share && window.matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ text, url: R.url }); this.note(''); this.done(btn, 'Sent'); return; }
      catch (e) { if (e && e.name === 'AbortError') { this.note(''); return; } if (e && e.name === 'NotAllowedError') { btn.lastChild.textContent = 'Share link'; this.note(''); return; } } // made too long after the press: the next press shares
    }
    const ok = await copyText(`${text} ${R.url}`);
    if (ok) { this.note(''); this.done(btn, 'Link copied'); return; }
    // copying failed: only then the link itself, to copy by hand (Hanno: copied is enough, no link under the line)
    if (!$('chRow').querySelector('.chlink')) { const inp = document.createElement('input'); inp.className = 'chlink'; inp.readOnly = true; inp.value = R.url; inp.setAttribute('aria-label', 'Link to your run'); inp.onfocus = () => inp.select(); $('chRow').append(inp); }
    this.note('Copy the link below.');
  },
  // shared or copied: the button fills green from where it was pressed, its link icon turns into a tick that draws itself
  done(btn, label) {
    btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('done', 'pop'); btn.lastChild.textContent = label;
  },
};
if (CH.id) try { history.replaceState(history.state, '', '/' + location.search + location.hash); } catch (e) { }

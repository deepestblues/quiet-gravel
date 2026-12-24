/* ============================================================
   The lab (Lab tab): experiments tried out before they join the game.
   A tab of the game’s own website (and the artifact), beside Traffic. It is hidden until Ctrl+L on the title screen
   unlocks it (LAB.unlock), and only until the page is loaded again: nothing about it is saved. In the Lab tab every stage,
   car and paint is open (as in the Multiplayer tab), nothing counts for the campaign, the leaderboards or online races,
   and best times, last runs and ghosts are kept apart (qg:lab:best:..., bestKey/lastKey/ghostKey), so an experiment's
   variants can be compared without touching your real records. A LAB badge sits on the screen while you are in it.

   An experiment is one file, src/x_<id>.js, listed in build.sh after this one. It calls
     LAB.add({ id, name, desc, hooks: { stage(), step(), frame(dt), results() }, toggle(on) })
   and gets a switch in the Lab tab. Its hooks run only while it is switched on and you are in the Lab tab; game code
   that has to change for it asks LAB.on('<id>') at that spot. The game calls the hooks at fixed points: stage (a stage
   was built, newStage), step (each physics step, before the car moves), after (each physics step, once the car has
   moved, collided and landed: an experiment may take over its motion there), frame (each frame), results (the results
   screen is up), camera (after the follow camera has moved). An experiment's `tune` (TUNE_DEFS entries) gets a Lab tab in
   Settings.
   Into the game: make its LAB.on checks unconditional, move its code to where it belongs and drop LAB.add, then one
   pull request for that experiment alone. Thrown away: delete its file and its line in build.sh.
   ============================================================ */
const LAB = {
  url: false, // unlocked: Ctrl+L on the title screen, until the next reload (never saved)
  list: [],
  state() { return this._s || (this._s = store.get('qg:lab:on', {})); },
  active() { return this.url && !!G.sel && G.sel.tab === 'lab'; },
  // maps being built that show only in the Lab tab (LAB_STAGES, e.g. c9_zurich2): listed after the campaign's there;
  // anywhere else such a stage is swapped for the campaign's first (setTab1 and the boot in g_game)
  stages() { return typeof LAB_STAGES !== 'undefined' ? LAB_STAGES : []; },
  isStage(id) { return this.stages().some(d => d.id === id); },
  add(x) { this.list.push(x); if (x.tune) this.tune(x.tune); },
  // an experiment's settings: a Lab tab in Settings (only once the lab is unlocked), their values saved like any other
  tune(defs) {
    for (const d of defs) { d.tab = 'lab'; TUNE_DEFS.push(d); TUNE_BY_ID[d.id] = d; if (TUNE.v[d.id] == null) TUNE.v[d.id] = d.def; }
    this.tuneTab();
  },
  tuneTab() { if (this.url && this.list.some(x => x.tune) && !TUNE_TABS.some(t => t.key === 'lab')) TUNE_TABS.splice(TUNE_TABS.length - 1, 0, { key: 'lab', name: 'Lab' }); },
  // Ctrl+L on the title screen: the Lab tab shows (and opens) until the page is loaded again
  unlock() {
    if (this.url) return;
    this.url = true; this.tuneTab();
    renderTitle(); const t = $('tabLab'); if (t) t.click(); // the tab's own switch (setTab) builds the stage for it
    showMsg('Lab unlocked until you reload', 1.6);
  },
  // Physics and Car settings changed in the Lab tab (K, Settings, a preset, Reset all) are the lab's only: going into the tab
  // keeps your own, leaving it any way puts them back, and a reload in it comes up with them (TUNE.saved). A preset keeps
  // the lab's numbers. Called on every tab switch and by render
  own: null,
  sync() {
    if (this.active()) { if (!this.own) { this.own = {}; for (const id of MP.physIds()) this.own[id] = TUNE.v[id]; } return; }
    if (!this.own) return;
    const o = this.own; this.own = null; for (const id in o) TUNE.set(id, o[id], true); TUNE.save(); medalBanner();
  },
  // Ctrl+1 in the Lab tab (any time but in an online race): a run that starts part of the way along, at once, to try one place
  // without driving there. A map lists its places in its def's `spots` ([{ key, s }], a key's code and metres along the
  // road); from any other stage the first of the lab's maps with a place on that key is built first. The run doesn't count
  // (SPOT_OFF); R starts from the line again
  spot(e) {
    if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^Digit\d$/.test(e.code) || !this.active()) return false;
    const at = (d) => d && d.spots && d.spots.find(q => q.key === e.code), cur = shownSt().def, def = at(cur) ? cur : this.stages().find(at); if (!def) return false;
    e.preventDefault(); // some browsers go to their first tab on it
    if (e.repeat || WIPE.busy || MP.race || !$('settings').hidden || !['title', 'countdown', 'run', 'finish', 'crash', 'replay', 'results', 'paused'].includes(G.state)) return true;
    const go = () => startAt(at(def).s);
    if (def === G.st.def && !G.pend) go();
    else withLoader(() => { G.sel.stageId = def.id; saveSel(); newStage(); }, def.name, go);
    return true;
  },
  on(id) { return this.active() && !!this.state()[id]; },
  set(id, v) {
    const s = this.state(); s[id] = !!v; store.set('qg:lab:on', s);
    const x = this.list.find(e => e.id === id); if (x && x.toggle) x.toggle(!!v);
    setCar(G.sel.cars.rally, true); // a lab car comes and goes with its experiment
    if (G.state === 'title') { newStage(G.sel.stageId === 'random' ? G.opts.seed : undefined); renderTitle(); } // build it again with or without
  },
  run(name, a) { if (!this.active()) return; for (const x of this.list) if (this.state()[x.id] && x.hooks && x.hooks[name]) x.hooks[name](a); },
  // the title: the tab only with the lab on; in it, a switch for each experiment
  render() {
    this.sync();
    if (SET.panel && !this.active()) closeSettings(); // K's and J's panels are the Lab tab's
    const tab = $('tabLab'); if (tab) { tab.hidden = !this.url; tab.setAttribute('aria-selected', String(G.sel.tab === 'lab')); }
    document.body.classList.toggle('lab', this.active());
    const box = $('labBox'); if (!box) return; box.hidden = !this.active(); if (box.hidden) return;
    box.innerHTML = '';
    if (!this.list.length) { const p = document.createElement('p'); p.className = 'labnone'; p.textContent = 'No experiments yet.'; box.append(p); return; }
    for (const x of this.list) {
      const row = document.createElement('label'); row.className = 'labx';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!this.state()[x.id]; cb.onchange = () => this.set(x.id, cb.checked);
      const t = document.createElement('span'); t.innerHTML = `<b></b><small></small>`; t.querySelector('b').textContent = x.name; t.querySelector('small').textContent = x.desc || '';
      row.append(cb, t); box.append(row);
    }
  },
};
if (typeof STAGE_BY_ID !== 'undefined') for (const d of LAB.stages()) STAGE_BY_ID[d.id] = d; // the Lab tab's maps can be built like any stage

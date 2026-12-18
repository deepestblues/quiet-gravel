/* ============================================================
   Settings panel: tabs of sliders over TUNE, key bindings, and named presets.
   Presets live in localStorage; when the page's shared database is available they are also kept in the
   `presets` collection, so everyone who can open (and write to) the artifact shares one list live.
   ============================================================ */
const PRESET_FMT = 'quiet-gravel/preset@1';
const SET = {
  tab: 'account', open: false, db: null, user: null, canWrite: null, sync: 'local', remote: {}, writing: {},
  local: {}, cur: null, msg: '', confirmReset: 0, confirmCamp: 0, waitKey: null,
};
const presetSlug = (name) => String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'preset';
// the merged list: local, then the shared copy; the newest edit of each id wins
function presetList() {
  const out = {};
  const take = (id, p, where) => { if (!p || !p.values) return; if (!out[id] || (p.updatedAt || 0) >= (out[id].updatedAt || 0)) out[id] = Object.assign({}, p, { id, where, name: typeof p.name === 'string' && p.name ? p.name : String(id) }); }; // a shared preset with no name, or not a text one, shows its id
  for (const id in SET.local) take(id, SET.local[id], 'local');
  for (const id in SET.remote) take(id, SET.remote[id], 'shared');
  for (const id in SET.local) if (SET.local[id] && SET.local[id].deleted && (SET.local[id].updatedAt || 0) >= ((SET.remote[id] && SET.remote[id].updatedAt) || 0)) delete out[id];
  return Object.values(out).sort((a, b) => a.name.localeCompare(b.name));
}
// two-click confirmation: arm(key), and armed(key) is true for 4 s
const arm = (key) => { SET.arm = { key, until: performance.now() + 4000 }; renderSettings(); setTimeout(renderSettings, 4050); };
const armed = (key) => !!(SET.arm && SET.arm.key === key && SET.arm.until > performance.now());
function presetsSaveLocal() { store.set('qg:presets', SET.local); }
// write one preset (or a deletion marker) locally and to the shared store
async function presetWrite(id, body) {
  body = Object.assign({}, body, { updatedAt: Date.now() });
  SET.local[id] = body; presetsSaveLocal(); renderSettings();
  if (!SET.db || SET.canWrite === false) return;
  if (SET.writing[id]) { SET.writing[id].next = body; return; } // one write at a time per document
  SET.writing[id] = {};
  let cur = body;
  while (cur) {
    try {
      const ref = SET.db.collection('presets').doc(id);
      if (cur.deleted) await ref.delete(); else await ref.set({ name: cur.name, values: cur.values, binds: cur.binds, updatedAt: cur.updatedAt, by: SET.uid || null });
      SET.sync = 'shared';
    } catch (e) {
      if (e && e.code === 'invalid_argument') { SET.canWrite = false; SET.msg = 'This page only lets you read the shared presets; yours are kept on this device.'; }
      else if (e && e.code === 'quota_exceeded') SET.msg = 'The shared preset store is full. Delete a preset to make room.';
      else SET.msg = 'Could not reach the shared presets just now; saved on this device.';
      renderSettings();
    }
    cur = SET.writing[id].next; SET.writing[id].next = null;
  }
  delete SET.writing[id];
}
function presetsInit() {
  SET.local = store.get('qg:presets', {}) || {};
  SET.cur = store.get('qg:presetCur', null);
  try {
    if (!(window.claude && window.claude.use)) return;
    window.claude.use('user').then(async (u) => { SET.user = u; if (!u) return; try { SET.uid = await u.id(); const w = await u.can('data.write'); if (w === false) SET.canWrite = false; else if (w === true) SET.canWrite = true; } catch (e) { } renderSettings(); }).catch(() => { });
    window.claude.use('db').then((db) => {
      if (!db) return; SET.db = db; SET.sync = 'connecting';
      const t = setTimeout(() => { if (SET.sync === 'connecting') { SET.sync = 'offline'; renderSettings(); } }, 10000);
      db.collection('presets').onSnapshot((snap) => {
        const r = {};
        for (const d of snap.docs) { const v = d.data(); if (v && v.values) r[d.id] = v; }
        SET.remote = r;
        if (!snap.metadata.fromCache) { clearTimeout(t); SET.sync = 'shared'; }
        // a newer local edit that never reached the store (offline at the time) goes up now
        if (!snap.metadata.fromCache && SET.canWrite !== false) for (const id in SET.local) { const L = SET.local[id], R = r[id]; if (L && !SET.writing[id] && (L.updatedAt || 0) > ((R && R.updatedAt) || 0) && !(L.deleted && !R)) presetWrite(id, L); }
        renderSettings();
      }, (e) => { clearTimeout(t); SET.sync = 'offline'; SET.db = null; renderSettings(); });
    }).catch(() => { });
  } catch (e) { }
}
function presetLoad(p) { const was = rebuildKey(); TUNE.load(p); afterLoad(was); SET.cur = p.id; store.set('qg:presetCur', p.id); showMsg(`Preset · ${p.name}`, 1.2); renderSettings(); }
function presetExportText(p) { return JSON.stringify({ format: PRESET_FMT, name: p.name, values: p.values, binds: p.binds }, null, 1); }
async function copyText(t, ta) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { }
  if (ta) { ta.value = t; ta.focus(); ta.select(); try { return document.execCommand('copy'); } catch (e) { } }
  return false;
}

/* ---------- panel ---------- */
const fmtTune = (d, v) => {
  if (d.kind === 'toggle') return v ? 'On' : 'Off';
  if (d.kind === 'choice') { const o = d.opts.find(o => o[0] === v); return o ? o[1] : String(v); }
  return (v * (d.disp || 1)).toFixed(d.dp != null ? d.dp : 2) + (d.unit ? ' ' + d.unit : '');
};
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function tuneRow(d) {
  const row = el('div', 'trow' + (d.kind ? ' tg' : ''));
  const lab = el('div', 'tl', d.label); if (d.note) lab.appendChild(el('small', null, d.note));
  const val = el('div', 'tv'), rst = el('button', 'rst', '↺'); rst.title = 'Back to default'; rst.setAttribute('aria-label', 'Reset ' + d.label);
  const sync = () => { const v = TUNE.v[d.id], ch = TUNE.changed(d.id); val.textContent = fmtTune(d, v); val.classList.toggle('chg', ch); rst.classList.toggle('on', ch); };
  rst.onclick = () => { TUNE.reset(d.id); afterTune(d); if (inp) inp.value = TUNE.v[d.id]; sync(); if (d.kind) renderSettings(); };
  let inp = null;
  if (!d.kind) {
    inp = document.createElement('input'); inp.type = 'range'; inp.min = d.min; inp.max = d.max; inp.step = d.step; inp.value = TUNE.v[d.id];
    inp.setAttribute('aria-label', d.label);
    inp.oninput = () => { TUNE.set(d.id, +inp.value); sync(); };
    inp.onchange = () => afterTune(d);
    // a clicked slider keeps the keys: the arrows step it (one step, Shift ten), and they don't drive the car meanwhile.
    // Enter or Esc (or a click on the game) hands the keys back to the car
    inp.addEventListener('keydown', (e) => {
      const dir = e.code === 'ArrowRight' || e.code === 'ArrowUp' ? 1 : e.code === 'ArrowLeft' || e.code === 'ArrowDown' ? -1 : 0;
      if (!dir) { if (e.code === 'Enter' || e.code === 'Escape') { inp.blur(); e.preventDefault(); e.stopPropagation(); } return; }
      e.preventDefault(); e.stopPropagation();
      const n = Math.round((clamp(TUNE.v[d.id] + dir * d.step * (e.shiftKey ? 10 : 1), d.min, d.max) - d.min) / d.step);
      const v = clamp(+(d.min + n * d.step).toFixed(6), d.min, d.max); if (v === TUNE.v[d.id]) return;
      TUNE.set(d.id, v); inp.value = v; sync(); afterTune(d);
    });
    const dl = el('div', 'td'); dl.append(el('span', null, fmtTune(d, d.min)), el('span', null, 'default ' + fmtTune(d, d.def)), el('span', null, fmtTune(d, d.max)));
    row.append(lab, val, rst, inp, dl);
  } else {
    const box = el('div', 'choices'); box.id = 'tg_' + d.id;
    row.append(lab, box, rst);
    const items = d.kind === 'toggle' ? [{ v: true, label: 'On' }, { v: false, label: 'Off' }] : d.opts.map(o => ({ v: o[0], label: o[1] }));
    setTimeout(() => choiceGroup(box.id, items, TUNE.v[d.id], (v) => { TUNE.set(d.id, v); afterTune(d); renderSettings(); }), 0);
    val.textContent = ''; const dd = el('div', 'td'); dd.append(el('span', null, 'default ' + fmtTune(d, d.def))); row.append(dd);
  }
  sync();
  return row;
}
// after a slider is let go: things that need a rebuild
// all settings at once (Reset all, a preset): the stage is built again if what it is built from changed
const rebuildKey = () => TUNE_DEFS.filter(d => d.rebuild).map(d => TUNE.v[d.id]).join();
function afterLoad(was) {
  MP.ownSet(); medalBanner();
  if (was !== rebuildKey() && G.state === 'title' && G.sel.stageId !== 'random') { newStage(); renderTitle(); }
}
function afterTune(d) {
  if (MP.own && d.id in MP.own) { MP.ownSet(d.id); showMsg('The host sets the physics in this race', 1.6); renderSettings(); }
  medalBanner();
  if (d.rebuild && G.state === 'title' && G.sel.stageId !== 'random') { newStage(); renderTitle(); }
  else if (d.rebuild) showMsg('Applies on the next stage start', 1.4);
}
function renderSettings() {
  if ($('settings').hidden) return;
  medalBanner(); if (SET.tab === 'account' && !ACCT.on) SET.tab = 'game'; // the account is on the website only
  const P = SET.panel; $('setTitle').textContent = P ? P.title : 'Settings'; // a panel of its own (togglePanel): only its sliders, no tabs
  const tabs = $('setTabs'); tabs.innerHTML = ''; tabs.hidden = !!P;
  for (const t of TUNE_TABS) { if (t.key === 'account' && !ACCT.on) continue; const b = el('button', 'tab', t.name); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(SET.tab === t.key)); b.onclick = () => { SET.tab = t.key; renderSettings(); }; tabs.appendChild(b); }
  { const t = tabs.querySelector('[aria-selected=true]'); if (t) tabs.scrollLeft = t.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - t.offsetWidth) / 2; } // phones: the open tab in view
  const cur = presetList().find(p => p.id === SET.cur);
  const mod = cur && TUNE_DEFS.some(d => cur.values[d.id] != null && cur.values[d.id] !== TUNE.v[d.id]);
  $('setPreset').textContent = cur ? 'Preset: ' + cur.name + (mod ? ' · modified' : '') : TUNE_DEFS.some(d => TUNE.changed(d.id)) ? 'Custom settings' : 'Default settings'; $('setPreset').hidden = !!P || SET.tab === 'account' || SET.tab === 'game'; // the preset is about the sliders
  const body = $('setBody'), scroll = body.scrollTop, sheet = $('settings').scrollTop; body.innerHTML = ''; // phones scroll the whole sheet
  const grp = (name) => { const g = el('div', 'setgrp'); g.appendChild(el('div', 'kicker', name)); body.appendChild(g); return g; };
  if (P && P.groups) { for (const [name, ids] of P.groups()) { const ds = ids.map(x => typeof x === 'string' ? TUNE_BY_ID[x] : x).filter(Boolean); if (!ds.length) continue; const g = grp(name); for (const d of ds) g.appendChild(tuneRow(d)); } } // named groups of chosen sliders
  else if (P) { let g = null, gname = null; for (const d of TUNE_DEFS.filter(P.filter)) { if (d.group !== gname) { gname = d.group; g = grp(gname); } g.appendChild(tuneRow(d)); } }
  else if (SET.tab === 'account') ACCT.tab(grp);
  else if (SET.tab === 'presets') renderPresets(body, grp);
  else {
    if (SET.tab === 'audio') renderAudioExtras(grp('Sound'));
    if (SET.tab === 'game') renderGameTab(grp);
    let g = null, gname = null;
    const defs = TUNE_DEFS.filter(d => d.tab === SET.tab); // on a touch screen its own group comes first
    if (G.touchUI) defs.sort((x, y) => (y.group === 'Gamepad and touch') - (x.group === 'Gamepad and touch'));
    for (const d of defs) { if (d.group !== gname) { gname = d.group; g = grp(gname); } g.appendChild(tuneRow(d)); }
    if (SET.tab === 'controls') renderBinds(grp('Keys'));
  }
  body.scrollTop = scroll; $('settings').scrollTop = sheet;
  $('setResume').hidden = G.state !== 'paused';
  // each tab's foot has only what belongs to it
  $('setResetCamp').hidden = !!P || SET.tab !== 'game'; $('setResetAll').hidden = !!P || SET.tab === 'account'; for (const c of document.querySelectorAll('.setfoot .credits')) c.hidden = !!P || (SET.tab !== 'game' && !(SET.tab === 'account' && c.classList.contains('contact'))); // the support address: on Account too
  const ra = $('setResetAll'); ra.textContent = SET.confirmReset > performance.now() ? 'Sure? Click again to reset everything' : 'Reset all to defaults';
  $('setResetCamp').textContent = SET.confirmCamp > performance.now() ? 'Sure? Every medal, car and paint won and your ghosts go' : 'Reset campaign';
}
function renderAudioExtras(g) {
  const r1 = el('div', 'trow tg'); r1.append(el('div', 'tl', 'Sound'), Object.assign(el('div', 'choices'), { id: 'setSound' })); g.appendChild(r1);
  const r2 = el('div', 'trow tg'); r2.append(el('div', 'tl', 'Music'), Object.assign(el('div', 'choices'), { id: 'setMusic' })); g.appendChild(r2);
  setTimeout(() => {
    choiceGroup('setSound', [{ v: false, label: 'On' }, { v: true, label: 'Off' }], AU.muted, (v) => { if (v !== AU.muted) toggleMute(); renderSettings(); });
    choiceGroup('setMusic', MUSIC_MODES.map(k => ({ v: k, label: k === 'rotate' ? 'Rotate' : k === 'off' ? 'Off' : MUSIC_STYLES.find(x => x.key === k).name })), G.musicMode || 'rotate', (v) => { G.musicMode = MUSIC_MODES[(MUSIC_MODES.indexOf(v) + MUSIC_MODES.length - 1) % MUSIC_MODES.length]; cycleMusic(); renderSettings(); });
  }, 0);
}
function renderGameTab(grp) {
  if (!ACCT.on) TUT.setting(grp);
  const g = grp('Stage');
  const row = (label, id) => { const r = el('div', 'trow tg'); r.append(el('div', 'tl', label), Object.assign(el('div', 'choices'), { id })); g.appendChild(r); };
  row('Hour', 'setTod'); row('Weather', 'setWeather'); row('Race', 'setRace');
  if (stageGhosts()) row('Ghost', 'setGhost');
  setTimeout(() => {
    const reload = () => { saveSel(); if (G.state === 'title') { newStage(G.opts.seed); renderTitle(); } };
    choiceGroup('setTod', [{ v: 'sig', label: 'Stage’s own' }, { v: 0, label: 'Day' }, { v: 1, label: 'Golden' }, { v: 2, label: 'Night' }], G.sel.set.tod, (v) => { G.sel.set.tod = v; saveSel(); if (G.state === 'title') reload(); else if (MP.hostEnv()) showMsg(MP.pub ? 'The hour was voted on for this race' : 'The host sets the hour in this race', 1.6); else { G.opts.tod = todOf(G.sel.set, G.st.def); applyEnv(); MP.sendTod(); } renderSettings(); });
    choiceGroup('setWeather', [{ v: 'sig', label: 'Stage’s own' }, { v: 'clear', label: 'Clear' }, { v: 'wet', label: 'Rain / snow' }], G.sel.set.weather, (v) => { G.sel.set.weather = v; saveSel(); if (G.state === 'title') reload(); else if (MP.hostEnv()) showMsg(MP.pub ? 'The weather was voted on for this race' : 'The host sets the weather in this race', 1.6); else { G.opts.weather = weatherOf(G.sel.set.weather, G.st.def); applyEnv(G.todCur); } renderSettings(); }); // mid-run at once: rain, the wet road and its grip (puddles come with the next build); the run then doesn't count (medalWatch)
    choiceGroup('setRace', [{ v: 'solo', label: 'Time trial' }, { v: 'rivals', label: 'Rivals', sub: 'six-car grid, full contact' }], G.sel.race, (v) => { G.sel.race = v; G.opts.race = v; saveSel(); rivalsBuild(); if (G.state === 'title') resetRun(); renderSettings(); });
    choiceGroup('setGhost', [{ v: true, label: 'On', sub: 'your best run on this stage' }, { v: false, label: 'Off' }], ownGhostOn(), (v) => { setOwnGhost(v); renderSettings(); });
  }, 0);
}
const keyName = (c) => c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '↑ ').replace('↑ Up', '↑').replace('↑ Down', '↓').replace('↑ Left', '←').replace('↑ Right', '→');
function renderBinds(g) {
  for (const [k, label] of BIND_DEFS) {
    const r = el('div', 'keyrow'), keys = el('span');
    if (SET.waitKey === k) keys.appendChild(el('span', 'wait', 'Press a key… (Esc cancels)'));
    else for (const c of TUNE.binds[k] || []) keys.appendChild(el('kbd', null, keyName(c)));
    const ch = el('button', 'linkbtn', 'Change'); ch.onclick = () => { SET.waitKey = k; renderSettings(); };
    r.append(el('span', null, label), keys, ch); g.appendChild(r);
  }
  const r = el('div', 'pline'), b = el('button', 'linkbtn', 'Default keys'); b.onclick = () => { const s = TUNE.snapshot(); s.binds = TUNE.defaultBinds(); TUNE.load(s); renderSettings(); }; r.appendChild(b); g.appendChild(r);
  g.appendChild(el('div', 'pnote', 'Also: ' + (stageGhosts() ? 'G ghost · ' : '') + 'P photo mode · M mute · O settings · Esc pause. Arrows always drive too.'));
}
// a captured key during rebinding; returns true when it consumed the key
function settingsKey(e) {
  if (!SET.waitKey) return false;
  e.preventDefault();
  if (e.code !== 'Escape') {
    const s = TUNE.snapshot(), k = SET.waitKey;
    for (const a in s.binds) if (a !== k) s.binds[a] = s.binds[a].filter(c => c !== e.code); // a key does one thing
    s.binds[k] = [e.code].concat((s.binds[k] || []).filter(c => c !== e.code && c.startsWith('Arrow'))).slice(0, 2);
    TUNE.load(s); SET.cur = null; store.set('qg:presetCur', null);
  }
  SET.waitKey = null; renderSettings(); return true;
}
function renderPresets(body, grp) {
  const list = presetList();
  const g = grp('Presets');
  const st = { local: 'Saved on this device only.', connecting: 'Connecting to the shared presets…', offline: 'Shared presets can’t be reached right now; showing this device’s copies.', shared: 'Shared live with everyone who can edit this page.' }[SET.sync];
  g.appendChild(el('div', 'pnote', st + (SET.canWrite === false && SET.db ? ' You can load them, but your changes stay on this device.' : '')));
  if (!list.length) g.appendChild(el('div', 'pnote', 'None yet. Change the settings as you like them and save them here under a name.'));
  for (const p of list) {
    const r = el('div', 'prow' + (p.id === SET.cur ? ' cur' : ''));
    const n = el('div', 'pn', p.name);
    const when = p.updatedAt ? 'edited ' + new Date(p.updatedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '';
    n.appendChild(el('small', null, when + (p.id === SET.cur ? ' · in use' : '') + (tuneOff(p.values).length ? ' · times don’t count with it' : '')));
    const a = el('div', 'pa');
    const btn = (t, f, title) => { const b = el('button', 'linkbtn', t); if (title) b.title = title; b.onclick = f; a.appendChild(b); return b; };
    // the viewer has no confirm() or prompt(): a risky action asks for a second click instead, and renaming happens in the row
    const sure = (key, t, f, title) => { const on = armed(key); const b = btn(on ? 'Sure? ' + t : t, () => { if (armed(key)) { SET.arm = null; f(); } else { arm(key); } }, title); if (on) b.classList.add('danger'); };
    if (SET.renaming === p.id) {
      const ri = el('input', 'pinput'); ri.id = 'presetRename'; ri.value = p.name; ri.maxLength = 40;
      const done = () => {
        const nm = ri.value.trim(); SET.renaming = null; if (!nm || nm === p.name) { renderSettings(); return; }
        const id = presetSlug(nm); if (id !== p.id && list.some(o => o.id === id)) { SET.msg = `A preset called ${nm} exists already.`; renderSettings(); return; }
        presetWrite(id, { name: nm, values: p.values, binds: p.binds }); if (id !== p.id) presetWrite(p.id, { deleted: true });
        if (SET.cur === p.id) { SET.cur = id; store.set('qg:presetCur', id); }
      };
      ri.addEventListener('keydown', (e) => { if (e.code === 'Enter') done(); if (e.code === 'Escape') { SET.renaming = null; renderSettings(); } });
      const ok = el('button', 'linkbtn', 'Save name'); ok.onclick = done; const no = el('button', 'linkbtn', 'Cancel'); no.onclick = () => { SET.renaming = null; renderSettings(); };
      a.append(ok, no); r.append(ri, a); g.appendChild(r); setTimeout(() => { ri.focus(); ri.select(); }, 0); continue;
    }
    btn('Load', () => presetLoad(p));
    sure('ow:' + p.id, 'Overwrite', () => { SET.cur = p.id; store.set('qg:presetCur', p.id); presetWrite(p.id, Object.assign(TUNE.snapshot(), { name: p.name })); }, 'Save the current settings into this preset');
    btn('Rename', () => { SET.renaming = p.id; renderSettings(); });
    sure('del:' + p.id, 'Delete' + (SET.sync === 'shared' ? ' for everyone' : ''), () => presetWrite(p.id, { deleted: true }));
    btn('Export', async () => { const ok = await copyText(presetExportText(p), $('presetText')); SET.msg = ok ? `${p.name} copied to the clipboard as JSON.` : 'Copy the JSON from the box below.'; SET.pasteDraft = presetExportText(p); renderSettings(); });
    r.append(n, a); g.appendChild(r);
  }
  const g2 = grp('Save current settings');
  const inp = el('input', 'pinput'); inp.id = 'presetName'; inp.placeholder = 'Preset name'; inp.maxLength = 40;
  inp.value = SET.nameDraft || ''; inp.oninput = () => { SET.nameDraft = inp.value; }; // survives re-renders
  const sv = el('button', 'primary', 'Save as preset');
  sv.onclick = () => {
    const nm = inp.value.trim(); if (!nm) { inp.focus(); return; }
    const id = presetSlug(nm), ex = list.find(o => o.id === id);
    if (ex && !armed('save:' + id)) { arm('save:' + id); SET.msg = `${ex.name} exists. Click Save again to overwrite it.`; renderSettings(); return; }
    SET.arm = null; SET.msg = ''; SET.nameDraft = ''; SET.cur = id; store.set('qg:presetCur', id); presetWrite(id, Object.assign(TUNE.snapshot(), { name: ex ? ex.name : nm }));
  };
  inp.addEventListener('keydown', (e) => { if (e.code === 'Enter') sv.onclick(); });
  const l = el('div', 'pline'); l.append(inp); g2.appendChild(l); const l2 = el('div', 'pline'); l2.append(sv); g2.appendChild(l2);
  const g3 = grp('Share as JSON');
  const ta = el('textarea', 'ptext'); ta.id = 'presetText'; ta.placeholder = 'Paste a preset here, or export one above'; ta.spellcheck = false;
  ta.value = SET.pasteDraft || ''; ta.oninput = () => { SET.pasteDraft = ta.value; };
  const l3 = el('div', 'pline');
  const cp = el('button', 'linkbtn', 'Copy current settings'); cp.onclick = async () => { const t = presetExportText(Object.assign(TUNE.snapshot(), { name: (inp.value.trim() || 'My settings') })); const ok = await copyText(t, ta); ta.value = t; SET.pasteDraft = t; SET.msg = ok ? 'Copied to the clipboard.' : 'Select the text in the box and copy it.'; $('presetMsg').textContent = SET.msg; };
  const ld = el('button', 'linkbtn', 'Load pasted'); ld.onclick = () => { const p = parsePreset(ta.value); if (!p) { $('presetMsg').textContent = 'That isn’t a Quiet Gravel preset.'; return; } const was = rebuildKey(); TUNE.load(p); afterLoad(was); SET.cur = null; store.set('qg:presetCur', null); SET.msg = `Loaded ${p.name}. Save it as a preset to keep it.`; SET.nameDraft = p.name; renderSettings(); };
  const svp = el('button', 'linkbtn', 'Save pasted as preset'); svp.onclick = () => { const p = parsePreset(ta.value); if (!p) { $('presetMsg').textContent = 'That isn’t a Quiet Gravel preset.'; return; } const id = presetSlug(p.name); if (list.some(o => o.id === id) && !armed('paste:' + id)) { arm('paste:' + id); $('presetMsg').textContent = `${p.name} exists. Click again to overwrite it.`; return; } SET.arm = null; presetWrite(id, p); SET.msg = `Saved ${p.name}.`; };
  l3.append(cp, ld, svp);
  g3.append(ta, l3);
  const m = el('div', 'pnote'); m.id = 'presetMsg'; m.textContent = SET.msg; g3.appendChild(m);
}
function parsePreset(t) {
  let o; try { o = JSON.parse(t); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || !o.values || typeof o.values !== 'object') return null;
  const values = {}; for (const d of TUNE_DEFS) if (d.id in o.values) values[d.id] = o.values[d.id];
  return { name: String(o.name || 'Imported').slice(0, 40), values: Object.assign(TUNE.defaults(), values), binds: o.binds && typeof o.binds === 'object' ? o.binds : TUNE.defaultBinds() };
}
function openSettings(tab, dock, panel) { if (tab) SET.tab = tab; SET.dock = !!dock; SET.panel = panel || null; $('settings').classList.toggle('dock', SET.dock); $('settings').classList.toggle('panel', !!SET.panel); $('setClose').querySelector('.hint').textContent = panel ? panel.key : SET.dock ? 'K' : 'O'; $('settings').hidden = false; SET.open = true; renderSettings(); }
function closeSettings() { $('settings').hidden = true; SET.open = false; SET.waitKey = null; SET.dock = false; SET.panel = null; $('settings').classList.remove('dock', 'panel'); renderSettingsHead(); if (document.activeElement && $('settings').contains(document.activeElement)) document.activeElement.blur(); if (G.state === 'title') renderTitle(); }
function toggleSettings() { if ($('settings').hidden) openSettings(); else closeSettings(); }
// K (the Lab tab only): the car's physics docked on the left over a game that keeps running (no dimming, no pause), so a
// car can be driven while its numbers change. In short groups, the Kaze's nitro and suspension with them (x_nitro). K
// again (or O, Esc, Close) closes it, and so does leaving the Lab tab (LAB.render)
// Drive: the Car tab's front torque share as three choices. Every rally car is four-wheel drive with 42% to the front
// (CARP.fd); RWD sends it all to the rear, 50:50 splits it evenly (1.19 x 0.42)
const DRIVE_CHOICE = { id: 'frontDrive', kind: 'choice', label: 'Drive', def: 1, opts: [[0, 'RWD'], [1, 'AWD'], [1.19, 'AWD 50:50']] };
const CAR_PANEL = { title: 'Car physics', key: 'K', groups: () => [
  ['Engine', [DRIVE_CHOICE, 'engineMul', 'finalMul', 'upRpm', 'shiftT']],
  ['Steering', ['steerMax', 'steerMaxHi', 'steerSlide', 'assist']],
  ['Suspension', ['suspK', 'suspC', 'rollVis', 'pitchVis', 'kzSusp', 'kzLean']],
  ['Nitro', ['kzCharge', 'kzPush', 'kzDur', 'kzCap']],
  ['Braking', ['brakeMul', 'brakeBias', 'hbGrip']],
] };
function toggleDock() { togglePanel(CAR_PANEL); }
// a docked panel of a few sliders of its own (an experiment's: x_nitro's Kaze GT on J): { title, key, filter(def) }
function togglePanel(p) { if (!$('settings').hidden && SET.panel && SET.panel.title === p.title) closeSettings(); else openSettings(null, true, p); }
function renderSettingsHead() { $('setTitle').textContent = 'Settings'; $('setTabs').hidden = false; }
function wireSettings() {
  // touch: a finger that lands on a slider and then scrolls the list leaves the slider where it was (a touch jumps a
  // slider to the finger at once; the browser cancels the pointer when it takes the gesture as a scroll)
  { const box = $('settings'); let sg = null;
    box.addEventListener('pointerdown', (e) => { const t = e.target; sg = e.pointerType === 'touch' && t && t.type === 'range' ? { el: t, v: t.value, x: e.clientX, y: e.clientY, scroll: false } : null; }, true);
    box.addEventListener('pointermove', (e) => { if (sg && !sg.scroll) { const dy = Math.abs(e.clientY - sg.y); if (dy > 8 && dy > Math.abs(e.clientX - sg.x)) sg.scroll = true; } }, true);
    const end = (e) => { if (sg && (sg.scroll || e.type === 'pointercancel') && sg.el.value !== sg.v) { sg.el.value = sg.v; sg.el.dispatchEvent(new Event('input')); sg.el.dispatchEvent(new Event('change')); } sg = null; };
    box.addEventListener('pointerup', end, true); box.addEventListener('pointercancel', end, true); }
  $('setClose').onclick = closeSettings;
  // a click on the dimmed screen round the window closes it (pressed there too: a slider dragged out of the window doesn't)
  { const box = $('settings'); let down = null;
    box.addEventListener('pointerdown', (e) => { down = e.target; });
    box.addEventListener('click', (e) => { if (e.target === box && down === box) closeSettings(); down = null; }); }
  $('setResume').onclick = () => { closeSettings(); if (G.state === 'paused') setState(G.pausedFrom || 'run'); $('gl').focus(); };
  $('setResetAll').onclick = () => {
    if (SET.confirmReset > performance.now()) { const was = rebuildKey(); TUNE.resetAll(); afterLoad(was); SET.cur = null; store.set('qg:presetCur', null); SET.confirmReset = 0; renderSettings(); showMsg('Settings back to defaults', 1.4); }
    else { SET.confirmReset = performance.now() + 3000; renderSettings(); setTimeout(renderSettings, 3050); }
  };
  // the campaign from scratch: its medals (qg:camp:*) go, so do the stages, cars and paints they opened, and your own
  // ghosts on its stages (ghostsResetCampaign). Plain best times, the leader's ghost (the server's), the device id and
  // settings stay. A second click within 3 s confirms
  $('setResetCamp').onclick = () => {
    if (SET.confirmCamp > performance.now()) {
      try { for (const k of Object.keys(localStorage)) if (k.startsWith('qg:camp:')) localStorage.removeItem(k); } catch (e) { }
      ghostsResetCampaign(); ACCT.resetCampaign(); // on the account too
      SET.confirmCamp = 0; renderSettings(); showMsg('Campaign reset', 1.6);
      if (typeof CAMP !== 'undefined' && CAMP.ensure && CAMP.ensure()) newStage(); else if (!CAMP.carUnlocked(G.carKey)) setCar(G.carKey);
      if (typeof renderTitle === 'function') renderTitle();
    } else { SET.confirmCamp = performance.now() + 3000; renderSettings(); setTimeout(renderSettings, 3050); }
  };
  presetsInit();
}

/* ============================================================
   Accounts (website only): the username prompt, and an optional password (Settings, Account) that keeps your progress across devices
   (server/src/accounts.js). Logged in by an HttpOnly cookie; the browser stretches the password (PBKDF2) and never sends
   or stores it. What is shared: campaign times (qg:camp), paints, best times, ghosts with their splits, traffic bests.
   Settings and what you picked stay per device. Every saved value is a best, so two devices merge by the better one
   (sync: send ours, the server merges, take what comes back; ghosts one by one, only the faster). A campaign reset counts
   the account's epoch up: a device with an older epoch drops its campaign before it merges. A sync runs on opening, on
   logging in, when the page comes back and 1.5 s after a save (store.set is wrapped for that). Logging out clears the
   progress here (it stays in the account) and takes a new device id, so the next player on this device starts clean.
   qg:acct: { id, name, epoch, reset } of the account this device's progress belongs to. The first opening asks for a username only; passwords and signing in are in Settings, Account (tab).
   ============================================================ */
const ACCT = {
  on: false, user: null, busy: null, again: false, applying: false, t: 0,
  SHARED: /^qg:(camp:|paints$|best:|ghost:|traffic:best:)/, ITER: 200000, MIN: 8, // MIN: for a new password; older, shorter ones still sign in, and are asked to change (login)
  get own() { return store.get('qg:acct', null); },
  put(o) { store.set('qg:acct', Object.assign(this.own || {}, o)); },
  async req(path, body, opt) {
    const o = Object.assign({ cache: 'no-store', headers: { 'x-qg-dev': LB.dev() } }, opt);
    if (body) { o.method = 'POST'; o.body = JSON.stringify(body); o.headers['content-type'] = 'application/json'; }
    if (!o.keepalive && typeof AbortSignal !== 'undefined' && AbortSignal.timeout) o.signal = AbortSignal.timeout(15000);
    const r = await fetch('/api/account/' + path, o), j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || 'http ' + r.status), { code: j.error || 'http', status: r.status });
    return j;
  },
  // on the hosted website, before anything else asks for a name
  async init() {
    this.on = true;
    for (const [id, page] of [['privBtn', 'privacy'], ['anPriv', 'privacy']]) $(id).href = this.legalLink(page).href; // the website's legal pages (server/legal): only here, not in the artifact
    $('privBtn').hidden = $('anLegal').hidden = false; $('setLegal').append(' · ', this.legalLink('privacy', 'Privacy policy'), ' · ', this.legalLink('imprint', 'Imprint'));
    const set = store.set; store.set = (k, v) => { const ok = set.call(store, k, v); if (!this.applying && this.SHARED.test(k)) this.soon(); return ok; };
    document.addEventListener('visibilitychange', () => { if (this.user) { if (document.hidden) { if (this.t) this.sync(true); } else this.soon(); } });
    $('anSwap').onclick = () => this.mode(this.m === 'login' ? 'new' : 'login'); $('anLater').onclick = () => this.close();
    const o = this.own;
    try { const j = await this.req('me'); this.user = j.none ? null : j; }
    catch (e) { if (o && !o.out) this.user = { id: o.id, name: o.name, devp: o.devp }; } // the server can't be reached: as it was (devp: may wear the developers' paints, g9p_devpaint)
    if (this.user) { if (o && o.id !== this.user.id) this.clear(); this.put({ id: this.user.id, name: this.user.name, devp: !!this.user.devp }); store.set('qg:nick', this.user.name); UNI.adopt(this.user.uni); this.soon(0); }
    UNI.init(); NOTE.check(); // the university pill (g8u_uni) // a message for this player (below)
  },
  // the prompt on opening: without a name, when this device's login has run out, or when its name has an account by now
  opening(noName) {
    if (!this.on) { if (noName) this.ask('new', false); return; }
    if (this.user) return;
    if (this.own || noName) { this.ask(this.own ? 'login' : 'new', !noName); return; }
    this.req('free?name=' + encodeURIComponent(MP.nick)).then(f => { if (G.state !== 'title' || this.user || this.asking) return; if (f.why === 'account') { this.ask('login', true); $('anErr').textContent = this.why.account; } else if (!store.get('qg:acctHint', false)) this.ask('hint', true); }, () => { }); // a player from before accounts: told about them once
  },
  soon(ms = 1500) { if (!this.user) return; clearTimeout(this.t); this.t = setTimeout(() => this.sync(), ms); },

  /* ---------- the prompt ---------- */
  ask(mode, closable) {
    const box = $('askName'), inp = $('anIn'); box.hidden = false; $('title').inert = $('settings').inert = true; this.closable = closable; this.asking = true;
    if (!this.keys) this.keys = (e) => { if (document.documentElement.classList.contains('intro')) return; e.stopImmediatePropagation(); if (e.type === 'keydown' && e.code === 'Escape' && this.closable) this.close(); }; // none of the game's keys while it is up
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, this.keys, true);
    this.mo = new MutationObserver(() => { if (!document.documentElement.classList.contains('intro')) (this.m === 'hint' ? $('anGo') : inp).focus(); });
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const nick = store.get('qg:nick', '') || ''; inp.value = NAMES.bad(nick) ? '' : nick; $('anPw').value = '';
    inp.oninput = $('anPw').oninput = () => { $('anErr').textContent = ''; };
    box.querySelector('form').onsubmit = (e) => { e.preventDefault(); this.submit(); };
    this.eye($('anPw')); this.mode(mode); (mode === 'hint' ? $('anGo') : inp).focus();
  },
  mode(m) {
    this.m = m; const login = m === 'login', hint = m === 'hint'; if (hint) store.set('qg:acctHint', true);
    $('anKick').textContent = login || hint ? 'Welcome back' : 'Welcome'; $('anTitle').textContent = hint ? 'Play on every device' : login ? 'Sign in' : 'Choose a username'; $('anIn').hidden = hint;
    $('anText').textContent = hint ? `New: your progress can follow you to other devices, with one name on the leaderboards. Make an account for ${MP.nick} in Settings.` : login ? (this.own && !this.user ? 'You’ve been signed out. Sign in again to keep saving across devices.' : 'Your progress comes to this device. What you’ve driven here is added to it.')
      : this.on ? 'This is needed for leaderboards. For cross-device transfer, create a password in Settings.' : 'Others see it on the leaderboards and in online races. You can change it in the Multiplayer tab.';
    $('anPwBox').hidden = !login; $('anGo').textContent = hint ? 'Open settings' : login ? 'Sign in' : 'Continue';
    $('anSwap').hidden = !this.on || hint; $('anSwap').textContent = login ? 'New here' : 'Sign in'; $('anLater').hidden = !this.closable; $('anErr').textContent = '';
  },
  close() {
    if (!this.asking) return; this.asking = false;
    $('askName').hidden = true; $('title').inert = $('settings').inert = false; for (const k of ['keydown', 'keyup']) window.removeEventListener(k, this.keys, true);
    this.mo.disconnect(); $('anIn').blur(); $('anPw').blur(); $('anPw').value = ''; this.shown();
  },
  async stretch(pw, salt) {
    const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    return Array.from(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: this.ITER }, k, 256)), x => x.toString(16).padStart(2, '0')).join('');
  },
  why: {
    account: 'That username already exists. Sign in or choose a different username.', board: 'That username already exists. Choose a different one. If it’s yours, create a password in Settings on your other device, then sign in here.',
    bad: 'That name isn’t allowed. Pick another one.', wrong: 'Wrong username or password.', 'slow down': 'Too many tries. Wait a few minutes.', 'logged out': 'You’re signed out. Sign in again in Settings.', full: 'The server can’t take new accounts right now. Try again later.',
    unsaved: 'Not signed out: your progress couldn’t be saved.', short: 'Type a name of at least 2 letters.', nopw: 'Type your password.', pw: 'Use a password of at least 8 characters.',
  },
  err(e) { return e.quiet ? '' : this.why[e.code] || 'The server can’t be reached right now. Try again.'; },
  // signing in, or making an account of a name: the one way in for the prompt and the settings. Throws why not
  async login(n, pw) {
    n = NAMES.tidy(n); if (n.length < 2) throw { code: 'short' }; if (!pw) throw { code: 'nopw' };
    const { salt } = await this.req('salt?name=' + encodeURIComponent(n));
    this.enter(await this.req('login', { name: n, key: await this.stretch(pw, salt), dev: LB.dev() }));
    if (pw.length < this.MIN) { store.set('qg:pwShort', true); this.msg = `Your password is shorter than ${this.MIN} characters. Please choose a longer one below.`; } // from before the minimum went up
  },
  salt: () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''),
  async create(n, pw) {
    if (pw.length < this.MIN) throw { code: 'pw' };
    const salt = this.salt(), key = await this.stretch(pw, salt);
    if (this.user) await this.req('password', { salt, key }); else this.enter(await this.req('create', { name: n, salt, key, dev: LB.dev() }));
    store.set('qg:pwShort', false);
  },
  /* Delete my data (Settings, Account; the privacy policy's right to erasure): the server forgets this device and, signed
     in, its account (the password again: server/src/accounts.js, forget), then every qg: key on this device goes and the
     page starts afresh, as a player who has seen the tutorial */
  async forget(pw) {
    let key;
    if (this.user) { if (!pw) throw { code: 'nopw' }; key = await this.stretch(pw, (await this.req('salt?name=' + encodeURIComponent(this.user.name))).salt); }
    await this.req('forget', { dev: LB.dev(), key });
    const keep = !this.counted(); this.user = null; try { for (const k of Object.keys(localStorage)) if (k.startsWith('qg:')) localStorage.removeItem(k); } catch (e) { }
    store.set('qg:tut', 'done'); if (keep) store.set('qg:nocount', true); location.reload(); // a player who said not to count them isn't counted on the way back
  },
  // Include in player count (Settings, Account): off, the game sends no device id with /api/health and the public room (stats.js)
  counted: () => store.get('qg:nocount', false) !== true,
  async submit() {
    if (this.sending) return;
    if (this.m === 'hint') { this.close(); openSettings('account'); return; }
    const n = NAMES.tidy($('anIn').value); this.sending = true; $('anGo').disabled = true; $('anErr').textContent = '';
    try {
      if (n.length < 2) throw { code: 'short' };
      if (this.m === 'login') { await this.login(n, $('anPw').value); LB.step('name'); if (store.get('qg:pwShort', false)) { this.close(); openSettings('account'); } }
      else {
        if (NAMES.bad(n)) throw { code: 'bad' };
        if (this.on) { let f = null; try { f = await this.req('free?name=' + encodeURIComponent(n)); } catch (e) { } if (f && !f.free) throw { code: f.why }; }
        store.set('qg:acctHint', true); this.close(); MP.setNick(n); LB.rename(n); LB.step('name'); UNI.first(() => TUT.due()); // a new player: their university (g8u_uni), then the menu tour is offered (g9x_tutorial)
      }
    } catch (e) { $('anErr').textContent = this.err(e); if (this.asking) $(e.code === 'nopw' || e.code === 'wrong' ? 'anPw' : 'anIn').focus(); }
    this.sending = false; $('anGo').disabled = false;
  },

  /* ---------- the Account tab of the settings ---------- */
  draft: {}, msg: '',
  // an eye at the end of a password field shows what is typed; hidden again each time
  eye(i) {
    i.type = 'password';
    let b = i.parentNode.classList.contains('pwbox') && i.parentNode.querySelector('.eye');
    if (!b) { const w = el('div', 'pwbox'); i.replaceWith(w); b = el('button', 'eye'); b.type = 'button'; b.disabled = i.disabled; w.append(i, b); }
    const set = () => { const on = i.type === 'text'; b.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2 12c3-5 6.3-7 10-7s7 2 10 7c-3 5-6.3 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>${on ? '<path d="M4 20 20 4"/>' : ''}</svg>`; };
    b.onclick = () => { i.type = i.type === 'text' ? 'password' : 'text'; set(); i.focus(); }; set();
  },
  tab(grp) {
    const u = this.user, d = this.draft, menu = G.state === 'title';
    const field = (g, k, o) => { const i = Object.assign(el('input', 'pinput acin'), o); i.value = d[k] != null ? d[k] : ''; i.setAttribute('aria-label', o.placeholder); i.oninput = () => { d[k] = i.value; if (o.min) ok(i); }; if (o.min) ok(i); i.disabled = !menu; g.appendChild(i); if (o.type === 'password') this.eye(i); return i; };
    const ok = (i) => i.classList.toggle('ok', i.value.length >= this.MIN); // green once it is long enough
    const go = (g, label, f, inputs) => { // a button and its message; Enter in a field does it too
      const l = el('div', 'pline'), b = el('button', 'primary', label), m = el('div', 'pnote acmsg'); m.setAttribute('role', 'alert'); b.disabled = !menu;
      b.onclick = async () => { if (b.disabled) return; b.disabled = true; m.textContent = ''; try { const t = await f(); this.msg = t || ''; renderSettings(); } catch (e) { m.textContent = this.err(e); } b.disabled = false; };
      for (const i of inputs || []) i.onkeydown = (e) => { if (e.code === 'Enter') { e.preventDefault(); b.onclick(); } };
      l.appendChild(b); g.append(l, m); return b;
    };
    const g = grp(u ? 'Signed in' : 'Username');
    if (u) { // Sign out beside the heading: the tab stays four groups, a square of two by two
      const k = g.firstChild, b = el('button', 'linkbtn acout', 'Sign out'); b.disabled = !menu; k.classList.add('khead'); k.appendChild(b);
      let at = 0; b.onclick = async () => { if (b.disabled) return; if (at < performance.now()) { at = performance.now() + 3000; b.textContent = 'Click again to sign out'; setTimeout(() => { b.textContent = 'Sign out'; }, 3000); return; } b.disabled = true; try { await this.logout(); } catch (e) { b.disabled = false; b.textContent = 'Sign out'; popup(this.err(e)); } }; // logout reloads the page
    }
    if (!menu) g.appendChild(el('div', 'pnote', 'Go back to the menu to change your account.'));
    else if (this.msg) g.appendChild(el('div', 'pnote acok', this.msg));
    if (u) g.appendChild(el('div', 'pnote', 'Your progress is saved to your account and shared by every device you sign in on. Signing out clears it from this device.'));
    if (d.nick == null) d.nick = MP.nick;
    const ni = field(g, 'nick', { placeholder: 'Username', maxLength: 18, autocomplete: 'username', spellcheck: false });
    go(g, 'Save username', async () => {
      const n = NAMES.tidy(ni.value); if (n.length < 2) throw { code: 'short' }; if (NAMES.bad(n)) throw { code: 'bad' };
      if (n !== MP.nick) MP.setNick(await this.rename(n)); d.nick = null; return 'Username saved.';
    }, [ni]);
    UNI.setting(g, menu);
    TUT.setting(grp);
    const g2 = grp(u ? 'Change password' : 'Play on every device');
    if (!u) g2.appendChild(el('div', 'pnote', `Create a password for ${MP.nick}, then sign in with it on your other devices.`));
    if (u) g2.appendChild(el('div', 'pnote', 'Changing your password signs you out on all your other devices.'));
    const pi = field(g2, 'pw', { placeholder: u ? 'New password' : 'Password', type: 'password', maxLength: 72, autocomplete: 'new-password', min: this.MIN });
    if (u && store.get('qg:pwShort', false)) g2.appendChild(el('div', 'pnote acok', `Your password is shorter than ${this.MIN} characters. Choose a longer one.`));
    g2.appendChild(el('div', 'pnote', `At least ${this.MIN} characters. A few words in a row are easy to remember.`));
    go(g2, u ? 'Change password' : 'Create password', async () => { await this.create(MP.nick, pi.value); d.pw = null; return u ? 'Password changed. Your other devices have to sign in again.' : 'Password created. Sign in with it on your other devices.'; }, [pi]);
    if (!u) {
      const g3 = grp('Sign in'); g3.appendChild(el('div', 'pnote', 'Already have an account? Your progress comes to this device, and what you’ve driven here is added to it.'));
      const a = field(g3, 'inName', { placeholder: 'Username', maxLength: 18, autocomplete: 'username', spellcheck: false }), p = field(g3, 'inPw', { placeholder: 'Password', type: 'password', maxLength: 72, autocomplete: 'current-password' });
      go(g3, 'Sign in', async () => { await this.login(a.value, p.value); this.draft = {}; return ''; }, [a, p]);
    }
    this.dataGroup(grp, field, go, menu);
  },
  // Your data: the player count switch and Delete my data (the privacy policy and imprint are in the settings' footer)
  dataGroup(grp, field, go, menu) {
    const g = grp('Your data'), u = this.user;
    const r = el('div', 'trow tg'); r.append(el('div', 'tl', 'Include in player count'), Object.assign(el('div', 'choices'), { id: 'setCount' })); g.appendChild(r);
    setTimeout(() => choiceGroup('setCount', [{ v: true, label: 'On' }, { v: false, label: 'Off' }], this.counted(), (v) => { store.set('qg:nocount', !v); renderSettings(); }), 0);
    const p = u ? field(g, 'delPw', { placeholder: 'Your password', type: 'password', maxLength: 72, autocomplete: 'current-password' }) : null;
    let at = 0; const b = go(g, 'Delete my data', async () => { if (at < performance.now()) { at = performance.now() + 4000; b.textContent = 'Click again to delete'; setTimeout(() => { b.textContent = 'Delete my data'; }, 4000); return Promise.reject({ quiet: true }); } await this.forget(p && p.value); }, p ? [p] : []);
    b.classList.add('danger');
    g.insertBefore(el('div', 'pnote', u ? `Deletes the account ${u.name} with its progress, your leaderboard times and ghosts, and everything the game keeps on this device. It can’t be undone.`
      : 'Deletes your leaderboard times and ghosts, your visit counts and everything the game keeps on this device. It can’t be undone.'), b.parentNode.nextSibling); // right under the button, above its message
  },
  // a link to a legal page in the browser's language (English or German), in a new tab so the game stays
  legalLink(page, text) {
    const de = /^de\b/i.test(navigator.language || ''), a = el('a', null, text || '');
    a.href = '/' + (de ? { privacy: 'datenschutz', imprint: 'impressum' }[page] : page); a.target = '_blank'; a.rel = 'noopener';
    return a;
  },
  enter(u) {
    const o = this.own; if (o && o.id !== u.id) this.clear(); // progress that belongs to another account doesn't go into this one
    this.user = { id: u.id, name: u.name, devp: !!u.devp }; this.put({ id: u.id, name: u.name, devp: !!u.devp }); UNI.adopt(u.uni); // the account's university, or this device's for it
    if (typeof u.epoch === 'number' && (this.own || {}).epoch == null) this.put({ epoch: u.epoch }); // so a first sync that fails never leaves this device with no epoch to send
    if (store.get('qg:tut', null)) store.set('qg:tut', 'done'); // a player from another device
    this.close(); this.draft = {}; MP.setNick(u.name); LB.cache.clear(); this.shown(); popup(`Signed in as ${u.name}`); this.soon(0); NOTE.check();
  },
  clear() { try { for (const k of Object.keys(localStorage)) if (this.SHARED.test(k) || /^qg:(last:|traffic:last$|acct$)/.test(k)) localStorage.removeItem(k); } catch (e) { } },
  shown() { if (SET.open && SET.tab === 'account') renderSettings(); }, // signed in or out meanwhile
  async logout() {
    if (!await this.sync() && this.user) throw { code: 'unsaved' };
    await this.req('logout', {});
    this.user = null; this.clear(); try { for (const k of ['qg:device', 'qg:nick', 'qg:renamed', 'qg:uni']) localStorage.removeItem(k); } catch (e) { }
    store.set('qg:tut', 'done'); // not a new player
    location.reload();
  },
  // the name field in the Multiplayer tab: resolves to the name to use, or throws why not
  async rename(n) {
    if (!this.on) return n;
    if (!this.user) { let f = null; try { f = await this.req('free?name=' + encodeURIComponent(n)); } catch (e) { } if (f && !f.free) throw { code: f.why }; LB.rename(n); return n; }
    const u = await this.req('rename', { name: n, dev: LB.dev() }); this.user = Object.assign(u, { devp: !!(this.user && this.user.devp) }); this.put({ name: u.name }); LB.cache.clear(); LB.lg = null; LB.render(); this.shown(); return u.name;
  },
  resetCampaign() { if (this.user) { this.put({ reset: Date.now() }); this.soon(0); } },

  /* ---------- the save ---------- */
  ids(pre) { let a = []; try { a = Object.keys(localStorage).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length)); } catch (e) { } return a; },
  stageOk(id) { if (!DAILY.is(id)) return !!STAGE_BY_ID[id]; return id.slice(6) >= new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10).replace(/-/g, ''); },
  // "<stage>@<version>" back to the stage, if that is the layout this game has
  idOf(k) { const id = k.split('@')[0]; return LB.stageKey(id) === k && this.stageOk(id) ? id : null; },
  bestOf(id) { const t = store.get('qg:best:' + id, null); return { t, m: medalBest('qg:best:' + id) || null }; },
  ghTime(id) { const g = store.get('qg:ghost:' + id, null), bk = 'qg:best:' + id; return !g || !g.d || !ghostOk(g, bk) ? null : ghostTimeOf(g, bk); }, // only a ghost from a run that counted (g4_extras)
  collect() {
    const out = { camp: {}, best: {}, traffic: {}, ghosts: {}, paints: [...CAMP.paints()] }, tv = store.get('qg:ver:highway', 1);
    for (const id of this.ids('qg:camp:')) out.camp[id] = store.get('qg:camp:' + id, null);
    for (const id of this.ids('qg:best:')) if (this.stageOk(id)) out.best[LB.stageKey(id)] = this.bestOf(id);
    for (const id of this.ids('qg:ghost:')) if (this.stageOk(id)) { const t = this.ghTime(id); if (t) out.ghosts[LB.stageKey(id)] = t; }
    for (const k of this.ids('qg:traffic:best:')) out.traffic[k + '@' + tv] = store.get('qg:traffic:best:' + k, null);
    return out;
  },
  // what came back, into what is here now (it may have changed meanwhile: the better one stays). True if anything did
  apply(j) {
    let ch = false; const put = (k, v) => { store.set(k, v); ch = true; }, less = (k, v) => { const o = store.get(k, null); if (o == null || v < o) put(k, v); };
    if (j.stale) { try { for (const id of this.ids('qg:camp:')) localStorage.removeItem('qg:camp:' + id); } catch (e) { } ghostsResetCampaign(); ch = true; }
    for (const [id, t] of Object.entries(j.camp)) less('qg:camp:' + id, t);
    for (const [k, v] of Object.entries(j.best)) {
      const id = this.idOf(k); if (!id) continue;
      const key = 'qg:best:' + id, o = this.bestOf(id), t = o.t == null ? v.t : Math.min(o.t, v.t), m = o.m == null ? v.m : v.m == null ? o.m : Math.min(o.m, v.m);
      if (t !== o.t) put(key, t);
      if (m !== o.m || t !== o.t) { if (m === t) { try { localStorage.removeItem(key + ':medal'); } catch (e) { } } else put(key + ':medal', m || 0); ch = true; }
    }
    const tv = store.get('qg:ver:highway', 1);
    for (const [k, d] of Object.entries(j.traffic)) { const [p, v] = k.split('@'); if (+v === tv && d > (store.get('qg:traffic:best:' + p, null) || 0)) put('qg:traffic:best:' + p, d); }
    const own = new Set(store.get('qg:paints', []) || []), n = own.size; for (const p of j.paints) own.add(p); if (own.size !== n) put('qg:paints', [...own]);
    return ch;
  },
  // one at a time; a call while one runs makes another afterwards. Resolves to whether it all went through
  sync(leaving) {
    clearTimeout(this.t); this.t = 0;
    if (!this.user) return Promise.resolve(false);
    if (this.busy) { if (!this.next) this.next = this.busy.then(() => { this.next = null; return this.sync(); }); return this.next; }
    return (this.busy = this.run(leaving).catch(e => { if (e.status === 401) { this.user = null; this.shown(); } return false; }).then(ok => { this.busy = null; return ok; }));
  },
  async run(leaving) {
    const u = this.user, o = this.own || {}, mine = this.collect(), j = await this.req('sync', Object.assign({ epoch: o.epoch, reset: !!o.reset }, mine), leaving ? { keepalive: true } : null);
    const now = this.own || {}; if (this.user !== u) return false;
    if (now.reset && now.reset !== o.reset) { this.put({ epoch: j.epoch }); this.soon(0); return false; } // reset again meanwhile: what came back is from before it
    let ch = false; this.applying = true;
    try { ch = this.apply(j); this.put({ epoch: j.epoch, reset: 0 }); } finally { this.applying = false; }
    const fresh = () => this.user === u && !(this.own || {}).reset;
    // their faster ghosts, then ours
    for (const [k, t] of Object.entries(j.ghosts)) {
      const id = this.idOf(k), m = id && this.ghTime(id); if (!id || (m != null && m <= t) || !ghostOk({ time: t }, 'qg:best:' + id)) continue; // not one faster than the best that counted
      const r = await this.req('ghost?key=' + encodeURIComponent(k)); if (!fresh()) return false; if (r.none) continue;
      const m2 = this.ghTime(id); if (m2 != null && m2 <= r.time) continue;
      this.applying = true; try { store.set('qg:ghost:' + id, Object.assign(r.g, { time: r.time })); if (r.splits) store.set('qg:best:' + id + ':splits', r.splits); else localStorage.removeItem('qg:best:' + id + ':splits'); ch = true; } finally { this.applying = false; }
    }
    if (ch) this.refresh();
    for (const k of j.want) {
      const id = this.idOf(k), g = id && store.get('qg:ghost:' + id, null), t = id && this.ghTime(id); if (!g || !t || !fresh()) continue;
      try { await this.req('ghost', { key: k, camp: CAMPAIGN.includes(id), epoch: j.epoch, time: t, g: { car: g.car, ox: g.ox, oz: g.oz, sc: g.sc, d: g.d }, splits: store.get('qg:best:' + id + ':splits', null) }); } catch (e) { if (![400, 413, 507].includes(e.status)) throw e; } // one the server won't keep doesn't hold up the rest
    }
    return true;
  },
  refresh() {
    if (this.user && this.user.name !== MP.nick) MP.setNick(this.user.name);
    if (G.state !== 'title') return;
    if (CAMP.ensure()) newStage(); else { ghostLoad(); if (!CAMP.carUnlocked(G.carKey)) setCar(G.carKey); }
    renderTitle(); if (typeof WMAP !== 'undefined' && WMAP.sync) WMAP.sync();
  },
};

/* ---------- notices: a message for this player, shown once as a card on the title ----------
   Written by hand on the server (table notices, tools/moderate.js notice), for an account or a device: e.g. a time that
   was given a penalty. Asked for once the account is known (ACCT.init) and after signing in; shown when the title is free
   (not under the intro, the username prompt, the tutorial or the menu tour, Settings or the loading sheet); OK marks it seen.
   Fixes come with them: a run given a penalty by hand (table fixes, tools/moderate.js penalty), on a stage key, its old
   time and its new one. Wherever this device keeps that time (campaign, best, medal best, its own ghost) it becomes the new
   one, and the ghost of that run goes; the server does the same to the account's save, so neither brings it back. */
const NOTE = {
  list: [], shown: null, t: 0,
  async check() {
    if (!ACCT.on) return;
    try { const r = await fetch('/api/notice', { cache: 'no-store', headers: { 'x-qg-dev': LB.dev() } }); if (!r.ok) return; const j = await r.json(); this.list = (j.notes || []).filter(n => n && n.text); this.fix(j.fixes || []); }
    catch (e) { return; }
    if (this.list.length && !this.t) this.t = setInterval(() => this.tryShow(), 700);
  },
  fix(fixes) {
    const near = (v, f) => typeof v === 'number' && Math.abs(v - f.from) < 0.006;
    let ch = false;
    for (const f of fixes) {
      if (!f || typeof f.stage !== 'string' || !(f.to > f.from)) continue;
      const id = ACCT.idOf(f.stage); if (!id) continue; // a layout this game no longer has
      const [, v] = f.stage.split('@'), ck = 'qg:camp:' + (v === '1' ? id : f.stage), bk = 'qg:best:' + id, gk = 'qg:ghost:' + id;
      for (const k of [ck, bk, bk + ':medal']) if (near(store.get(k, null), f)) { store.set(k, f.to); ch = true; }
      const g = store.get(gk, null); if (g && near(ghostTimeOf(g, bk), f)) { try { localStorage.removeItem(gk); localStorage.removeItem(bk + ':splits'); } catch (e) { } ch = true; }
    }
    if (ch) { LB.cache.clear(); if (G.state === 'title') { if (typeof renderTitle === 'function') renderTitle(); if (typeof ghostLoad === 'function' && G.st) ghostLoad(); } }
  },
  free() {
    const h = document.documentElement.classList;
    return G.state === 'title' && !h.contains('intro') && !ACCT.asking && !UNI.asking && $('settings').hidden && $('carsel').hidden && !(typeof TUT !== 'undefined' && (TUT.touring || TUT.choosing || TUT.active() || (TUT.well && !TUT.well.hidden))) && !(typeof WIPE !== 'undefined' && WIPE.up);
  },
  tryShow() {
    if (this.shown || !this.list.length) { if (!this.shown && this.t) { clearInterval(this.t); this.t = 0; } return; }
    if (!this.free()) return;
    const n = this.shown = this.list.shift();
    $('ntText').textContent = n.text; $('notice').hidden = false; $('title').inert = true;
    this.keys = this.keys || ((e) => { e.stopImmediatePropagation(); if (e.type === 'keydown' && (e.code === 'Enter' || e.code === 'Escape' || e.code === 'NumpadEnter')) { e.preventDefault(); this.ok(); } });
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, this.keys, true);
    $('ntOk').onclick = () => this.ok(); $('ntOk').focus({ preventScroll: true });
  },
  ok() {
    const n = this.shown; if (!n) return; this.shown = null;
    $('notice').hidden = true; $('title').inert = false; for (const k of ['keydown', 'keyup']) window.removeEventListener(k, this.keys, true);
    fetch('/api/notice/seen', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-qg-dev': LB.dev() }, body: JSON.stringify({ id: n.id, dev: LB.dev() }) }).catch(() => { });
  },
};

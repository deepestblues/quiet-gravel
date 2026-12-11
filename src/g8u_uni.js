/* ============================================================
   Universities (website only, UNI): a pill beside a player's name with their university's short name in its colour
   (src/a4_unis.js), on the leaderboards, in an online room's player list and its results standings, and in Settings,
   Account. Never on the name tag over a car or the live standings while driving (Hanno, 2026-12-11). A press on a pill
   names the university.
   The prompt (#uniAsk, built here): an arch of pills over "Choose your university", a search over every university by
   name, short name or city, the list (arrows and Enter, or a click and Confirm), and a big "I'm not a student". It opens
   for a new player right after the username (UNI.first, before the menu tour is offered), and for a player from before it
   the next time the title is free (as NOTE's cards); Later or Escape asks again on the next opening. Settings, Account
   has Change.
   qg:uni: the id, '-' (not a student) or nothing (not asked yet). The server keeps it per account, else per device (table
   unis, /api/uni, server/src/index.js): the boards send it with each row (u), an account brings it to each device it
   signs in on (/api/account/me and login: uni), and presence carries it (uni; server/src/presence.js).
   ============================================================ */
const UNI = {
  asking: false, later: false, t: 0, sel: null, after: null,
  get: (id) => (typeof id === 'string' && Object.hasOwn(UNIS, id) ? UNIS[id] : null),
  mine: () => store.get('qg:uni', null),
  wear() { const u = this.get(this.mine()); return u ? u.id : undefined; }, // what this player shows (presence, standings)
  // light colours (Basel's mint, FHNW's yellow) take dark letters
  ink(c) { const n = parseInt(c.slice(1), 16), l = (0.2126 * (n >> 16) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255; return l > 0.62 ? '#1b1a17' : '#fff'; },
  pill(id, cls) {
    const u = this.get(id); if (!u) return null;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'unip' + (cls ? ' ' + cls : ''); b.textContent = u.s; b.dataset.u = u.id;
    b.style.background = u.c; b.style.color = this.ink(u.c); b.title = u.n; b.setAttribute('aria-label', u.n);
    return b;
  },
  // the pill after a name in host (a leaderboard or standings cell): the name shortens with an ellipsis, the pill stays whole
  tag(host, id) {
    const p = this.pill(id); if (!p) return;
    const t = document.createElement('span'); t.className = 'unm'; t.textContent = host.textContent; host.textContent = ''; host.classList.add('unw'); host.append(t, p);
  },
  // a press on any pill: its university's name in a bubble beside it, until the next press anywhere
  tip(b) {
    const u = this.get(b.dataset.u), t = this.tipEl || (this.tipEl = Object.assign(document.createElement('div'), { id: 'uniTip' })); if (!u) return;
    if (!t.isConnected) document.body.appendChild(t);
    t.textContent = ''; const p = this.pill(u.id); p.tabIndex = -1; t.append(p, Object.assign(document.createElement('b'), { textContent: u.n }), Object.assign(document.createElement('small'), { textContent: u.q.replace(/\s*\(.*$/, '') }));
    t.hidden = false; const r = b.getBoundingClientRect(), w = Math.min(300, innerWidth - 16); t.style.maxWidth = w + 'px';
    const tw = t.offsetWidth, th = t.offsetHeight, x = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)), y = r.top - th - 8 < 8 ? r.bottom + 8 : r.top - th - 8;
    t.style.transform = `translate(${x}px,${y}px)`; this.tipFor = b;
  },
  untip() { if (this.tipEl) this.tipEl.hidden = true; this.tipFor = null; },

  /* ---------- choosing ---------- */
  async set(v) {
    store.set('qg:uni', v);
    if (typeof LB !== 'undefined') { LB.cache.clear(); LB.lg = null; if (LB.render) LB.render(); }
    if (typeof MP !== 'undefined' && MP.send) MP.send(true);
    if (typeof ACCT !== 'undefined') ACCT.shown();
    this.push(v);
  },
  push(v) {
    if (typeof ACCT === 'undefined' || !ACCT.on) return;
    fetch('/api/uni', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-qg-dev': LB.dev() }, body: JSON.stringify({ dev: LB.dev(), uni: v }) }).catch(() => { });
  },
  // what an account has (/api/account/me, login): it wins; an account without one takes this device's
  adopt(v) {
    if (v === '-' || this.get(v)) { if (v !== this.mine()) { store.set('qg:uni', v); if (typeof LB !== 'undefined') LB.cache.clear(); } }
    else if (this.mine() != null) this.push(this.mine());
  },
  // after ACCT.init: a player from before this who has a name and no answer yet is asked when the title is free
  init() {
    if (!ACCT.on) return;
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.unip'); if (b && !b.closest('#uniTip')) { e.stopPropagation(); e.preventDefault(); if (this.tipFor === b) this.untip(); else this.tip(b); } else if (!(e.target.closest && e.target.closest('#uniTip'))) this.untip(); }, true);
    window.addEventListener('scroll', () => this.untip(), true);
    if (this.mine() == null && !this.t) this.t = setInterval(() => this.poll(), 700);
  },
  poll() {
    if (this.mine() != null || this.later) { clearInterval(this.t); this.t = 0; return; }
    const nick = store.get('qg:nick', ''); if (!nick || NAMES.bad(nick) || this.asking || NOTE.shown || !NOTE.free()) return;
    clearInterval(this.t); this.t = 0; this.ask(null);
  },
  // a new player, right after the username: this, then f (the menu tour's offer)
  first(f) { if (!ACCT.on || this.mine() != null) return f(); this.ask(f, true); },

  /* ---------- the prompt ---------- */
  ARCH: ['eth', 'lmu', 'rwth', 'epfl', 'tu-berlin', 'uzh', 'kit', 'hsg', 'tuwien', 'tum'],
  build() {
    if ($('uniAsk')) return;
    const s = document.createElement('section'); s.id = 'uniAsk'; s.className = 'overlay'; s.hidden = true;
    s.innerHTML = `<div class="card unicard" role="dialog" aria-modal="true" aria-labelledby="uniH">
      <div class="uniarc" aria-hidden="true"><svg viewBox="0 0 440 130" preserveAspectRatio="none"><path d="M30 128 A190 112 0 0 1 410 128" /></svg><div class="unikey" id="uniKey"><span>?</span></div></div>
      <div class="kicker">Rep your uni</div>
      <h2 id="uniH">Choose your university</h2>
      <p>It shows as a tag beside your name on the leaderboards and in online rooms.</p>
      <label class="unisearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg><input id="uniIn" type="search" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Search by name, short name or city" aria-label="Search universities" aria-controls="uniList"></label>
      <div class="unilist" id="uniList" role="listbox" aria-label="Universities"></div>
      <div class="cardbtns"><button class="primary" id="uniGo" disabled>Confirm</button><button class="linkbtn" id="uniLater">Later</button></div>
      <button class="uninone" id="uniNone">I’m not a student</button>
    </div>`;
    document.body.appendChild(s);
    // the arch: well-known pills along the curve, each bobbing a little out of step
    const arc = s.querySelector('.uniarc'), h = this.ARCH.length / 2;
    this.ARCH.forEach((id, i) => { // five each side, evenly round the curve, the keystone's place between them
      const a = (i < h ? 168 - i * 16 : 76 - (i - h) * 16) * Math.PI / 180, x = 50 + 44 * Math.cos(a), y = 106 - 88 * Math.sin(a), p = this.pill(id, 'arcp' + (i === h - 1 || i === h ? ' near' : '')); p.tabIndex = -1; // near: beside the keystone, left out on a phone
      p.style.left = x + '%'; p.style.top = y + 'px'; p.style.setProperty('--r', ((x - 50) * 0.55).toFixed(1) + 'deg'); p.style.animationDelay = (-i * 0.37).toFixed(2) + 's';
      arc.appendChild(p);
    });
    $('uniIn').oninput = () => this.list(true);
    $('uniGo').onclick = () => { if (this.sel) this.done(this.sel); };
    $('uniNone').onclick = () => this.done('-');
    $('uniLater').onclick = () => { if (!this.must) this.later = true; this.close(); };
  },
  // a search term as it is compared: lower case, no accents (ü is u, ß is ss)
  norm: (s) => String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, ''),
  find(q) {
    const words = this.norm(q).split(/[\s(),/-]+/).filter(Boolean);
    if (!this.idx) this.idx = UNI_LIST.map(([id]) => { const u = UNIS[id]; return { u, s: this.norm(u.s), hay: this.norm(u.s + ' ' + u.n + ' ' + u.q), w: this.norm(u.n + ' ' + u.q).split(/[\s(),/-]+/) }; });
    if (!words.length) return this.idx.map(x => x.u);
    const rank = (x) => { const w0 = words[0]; return x.s === words.join('') ? 0 : x.s.startsWith(w0) ? 1 : x.w.some(w => w.startsWith(w0)) ? 2 : 3; };
    return this.idx.filter(x => words.every(w => x.hay.includes(w))).map(x => [rank(x), x]).sort((a, b) => a[0] - b[0]).map(r => r[1].u);
  },
  list(typed) {
    const box = $('uniList'), found = this.find($('uniIn').value); box.textContent = '';
    if (typed) this.pick(found[0] ? found[0].id : null, true);
    if (!found.length) { box.appendChild(Object.assign(document.createElement('div'), { className: 'none', textContent: 'No university by that name. Try its city, or its short name.' })); return; }
    for (const u of found) {
      const r = document.createElement('div'); r.className = 'unir' + (u.id === this.sel ? ' on' : ''); r.setAttribute('role', 'option'); r.dataset.id = u.id; r.setAttribute('aria-selected', String(u.id === this.sel));
      const t = document.createElement('div'); t.append(Object.assign(document.createElement('b'), { textContent: u.n }), Object.assign(document.createElement('small'), { textContent: u.q.replace(/\s*\)\s*\S.*$/, ')') }));
      r.append(this.pill(u.id), t); r.onclick = () => this.pick(u.id); r.ondblclick = () => this.done(u.id);
      box.appendChild(r);
    }
  },
  // u highlighted in the list and shown in the arch's keystone; quiet: as the search moves it (no scrolling to it)
  pick(id, quiet) {
    this.sel = id; const u = this.get(id), k = $('uniKey');
    for (const r of $('uniList').children) { const on = r.dataset && r.dataset.id === id; r.classList.toggle('on', on); r.setAttribute('aria-selected', String(on)); if (on && !quiet) r.scrollIntoView({ block: 'nearest' }); }
    $('uniGo').disabled = !u; $('uniGo').textContent = u ? 'Wear ' + u.s : 'Confirm';
    k.classList.remove('on'); k.style.background = k.style.color = '';
    k.firstChild.textContent = u ? u.s : '?';
    if (u) { void k.offsetWidth; k.classList.add('on'); k.style.background = u.c; k.style.color = this.ink(u.c); }
  },
  move(d) {
    const rows = [...$('uniList').querySelectorAll('.unir')]; if (!rows.length) return;
    const i = rows.findIndex(r => r.dataset.id === this.sel), j = i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + d)); this.pick(rows[j].dataset.id);
  },
  ask(after, must) {
    this.build(); this.after = after; this.must = !!must; this.asking = true; this.sel = null;
    const box = $('uniAsk'); box.hidden = false; $('title').inert = $('settings').inert = true;
    $('uniIn').value = ''; this.list(false); this.pick(this.get(this.mine()) ? this.mine() : null); $('uniList').scrollTop = 0; if (this.sel) this.pick(this.sel);
    $('uniLater').hidden = !!must; // a new player answers now (Not a student is one press)
    if (!this.keys) this.keys = (e) => {
      if (document.documentElement.classList.contains('intro')) return; e.stopImmediatePropagation(); if (e.type !== 'keydown') return;
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); this.move(e.code === 'ArrowDown' ? 1 : -1); }
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (document.activeElement === $('uniIn') || document.activeElement === document.body)) { e.preventDefault(); if (this.sel) this.done(this.sel); }
      else if (e.code === 'Escape' && !$('uniLater').hidden) { e.preventDefault(); this.later = true; this.close(); }
    };
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, this.keys, true);
    setTimeout(() => { if (this.asking && !matchMedia('(pointer:coarse)').matches) $('uniIn').focus({ preventScroll: true }); }, 60); // no keyboard popping up over it on a phone
  },
  done(v) { this.set(v); this.close(); if (v !== '-') popup(`Wearing ${UNIS[v].s} · ${UNIS[v].n}`); },
  close() {
    if (!this.asking) return; this.asking = false;
    $('uniAsk').hidden = true; $('title').inert = $('settings').inert = false; $('uniIn').blur();
    for (const k of ['keydown', 'keyup']) window.removeEventListener(k, this.keys, true);
    const f = this.after; this.after = null; if (f) f();
  },
  // Settings, Account: the line under the username
  setting(g, menu) {
    const r = document.createElement('div'), u = this.get(this.mine()); r.className = 'setuni';
    r.append(Object.assign(document.createElement('span'), { textContent: 'University' }));
    if (u) r.append(this.pill(u.id)); r.append(Object.assign(document.createElement('span'), { className: 'nm', textContent: u ? u.n : this.mine() === '-' ? 'Not a student' : 'None chosen' }));
    const b = Object.assign(document.createElement('button'), { className: 'linkbtn', textContent: 'Change', type: 'button' }); b.disabled = !menu;
    b.onclick = () => { closeSettings(); this.ask(() => openSettings('account')); };
    r.append(b); g.appendChild(r);
  },
};
// the pills' and the prompt's look: at load, since pills show on boards and in rooms whether or not the prompt ever opens
{ const css = document.createElement('style'); css.textContent = `
button.unip{display:inline-flex;align-items:center;justify-content:center;font:500 9.5px/1 var(--f-mono);letter-spacing:.07em;padding:3px 6px 2px;border-radius:999px;border:0;margin:0 0 0 7px;vertical-align:1px;cursor:pointer;min-height:0;min-width:0;text-transform:none;box-shadow:inset 0 -1px 0 rgba(0,0,0,.18);white-space:nowrap;flex:none}

.unw{display:flex!important;align-items:center;min-width:0;overflow:hidden}.unw>.unm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.unw>.unip,.unw>small,.unw>button{flex:none}
button.unip:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
#uniTip{position:fixed;left:0;top:0;z-index:80;display:grid;grid-template-columns:auto 1fr;gap:1px 9px;align-items:center;background:var(--paper-solid);color:var(--ink);padding:9px 12px;border-radius:10px;box-shadow:0 8px 28px rgba(20,18,14,.24);pointer-events:auto;font-size:13px}
#uniTip[hidden]{display:none}#uniTip .unip{grid-row:span 2;margin:0;font-size:11px;padding:4px 8px 3px}#uniTip b{font-weight:400;line-height:1.25}#uniTip small{font-size:11px;color:var(--ink-3)}
#uniAsk{z-index:41;pointer-events:auto;background:rgba(20,18,14,.5);overflow-y:auto}#uniAsk[hidden]{display:none}
#uniAsk .unicard{background:var(--paper-solid);margin:auto;max-width:520px;width:calc(100% - 24px);box-sizing:border-box;position:relative;overflow:hidden}
#uniAsk h2{font-size:30px;margin:2px 0 8px}#uniAsk p{margin:0 0 14px;font-size:14px;line-height:1.45;color:var(--ink-2)}
.uniarc{position:relative;height:126px;margin:-8px -10px 2px}
.uniarc svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.uniarc path{fill:none;stroke:var(--ink-3);stroke-width:1;stroke-dasharray:2 5;vector-effect:non-scaling-stroke}
.uniarc .arcp{position:absolute;margin:0;transform:translate(-50%,-50%) rotate(var(--r));animation:uniBob 3.4s ease-in-out infinite;pointer-events:none;font-size:10.5px;padding:4px 8px 3px}
@keyframes uniBob{0%,100%{transform:translate(-50%,-50%) rotate(var(--r))}50%{transform:translate(-50%,calc(-50% - 4px)) rotate(var(--r))}}
.unikey{position:absolute;left:50%;top:20px;transform:translateX(-50%);min-width:64px;height:38px;border-radius:999px;border:1.5px dashed var(--ink-3);display:flex;align-items:center;justify-content:center;color:var(--ink-3);font:400 18px var(--f-mono)}
.unikey.on{border:0;box-shadow:0 6px 18px rgba(20,18,14,.25),inset 0 -2px 0 rgba(0,0,0,.18);animation:uniPop .38s cubic-bezier(.3,1.6,.5,1)}.unikey span{padding:0 16px;letter-spacing:.08em}
@keyframes uniPop{0%{transform:translateX(-50%) scale(.6)}100%{transform:translateX(-50%) scale(1)}}
.unisearch{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--ink-3);padding:0 2px}.unisearch:focus-within{border-color:var(--accent)}
.unisearch svg{width:18px;height:18px;fill:none;stroke:var(--ink-2);stroke-width:1.6;stroke-linecap:round;flex:none}
#uniIn{flex:1;min-width:0;font:inherit;font-size:18px;color:var(--ink);background:none;border:0;padding:9px 0;min-height:44px;outline:none;user-select:text;-webkit-user-select:text;touch-action:auto;-webkit-appearance:none;appearance:none}
#uniIn::-webkit-search-cancel-button{display:none}
.unilist{max-height:min(34vh,290px);overflow-y:auto;margin:0 -8px 14px;overscroll-behavior:contain}
.unir{display:grid;grid-template-columns:58px minmax(0,1fr);gap:0 10px;align-items:center;width:100%;text-align:left;padding:8px 8px;border-bottom:1px solid var(--hair);cursor:pointer;color:var(--ink)}
.unir .unip{margin:0;justify-self:center;pointer-events:none;font-size:10.5px;padding:4px 8px 3px}
.unir b{font-weight:400;font-size:14px;line-height:1.25;display:block}.unir small{display:block;font-size:11px;color:var(--ink-3);margin-top:1px}
.unir.on{background:rgba(181,101,63,.11);box-shadow:inset 2px 0 0 var(--accent)}@media (hover:hover){.unir:hover{background:rgba(42,40,36,.05)}.unir.on:hover{background:rgba(181,101,63,.14)}}
.unilist .none{padding:16px 8px;font-size:13px;color:var(--ink-3)}
#uniAsk .cardbtns{align-items:center}#uniGo[disabled]{opacity:.4;cursor:default}
.uninone{display:block;width:100%;margin-top:16px;padding:15px 12px;border:1px solid var(--ink-3);font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:var(--ink-2);font-weight:400;transition:border-color .2s,color .2s}
.uninone:hover,.uninone:focus-visible{border-color:var(--ink);color:var(--ink)}
@media (max-width:480px){.uniarc .arcp.near{display:none}.uniarc .arcp{font-size:9.5px;padding:3px 6px 2px}}
@media (max-height:620px){.uniarc{height:84px;margin-top:-12px}.uniarc .arcp{display:none}.unikey{top:16px}#uniAsk h2{font-size:24px;margin-bottom:4px}#uniAsk p{margin-bottom:6px;font-size:13px}.unilist{max-height:30vh}.uninone{margin-top:10px;padding:11px}}
.setuni{display:flex;align-items:center;gap:10px;margin:6px 0 4px;font-size:13px;color:var(--ink-2)}.setuni .unip{margin:0;font-size:10.5px;padding:4px 8px 3px}.setuni .nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
`; document.head.appendChild(css); }

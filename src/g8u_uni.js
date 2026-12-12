/* ============================================================
   Universities (website only, UNI): a pill beside a player's name with their university's short name in its colour
   (src/a4_unis.js), on the leaderboards, in an online room's player list and its results standings, and in Settings,
   Account. Never on the name tag over a car or the live standings while driving (Hanno, 2026-12-11). A press on a pill
   names the university.
   The prompt (#uniAsk, built here): a dark hall of pillars with the chosen pill on a lit plinth, a search over every
   university by name, short name or city, a wheel whose lit band holds the pick (scroll, arrows, a click; Enter or
   Confirm wears it), and a big "I'm not a student". It opens
   once the title has been free for UNI.WAIT (2.5 s; as NOTE's cards), zooming up from the middle, for a player with a
   username saved when the page opened: so never on a new player's first opening (UNI.fresh, Hanno 2026-12-12: the
   tutorial, username and menu tour are enough for one visit), only from the next one on; Later or Escape asks again on the next opening. Settings, Account
   has Change.
   qg:uni: the id, '-' (not a student) or nothing (not asked yet). The server keeps it per account, else per device (table
   unis, /api/uni, server/src/index.js; GET /api/uni counts who wears each, the wheel's "N others"): the boards send it with each row (u), an account brings it to each device it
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
    this.fresh = !store.get('qg:nick', ''); // no username yet as the page opens: a new player's first opening, not asked until the next
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.unip'); if (b && !b.closest('#uniTip')) { e.stopPropagation(); e.preventDefault(); if (this.tipFor === b) this.untip(); else this.tip(b); } else if (!(e.target.closest && e.target.closest('#uniTip'))) this.untip(); }, true);
    window.addEventListener('scroll', () => this.untip(), true);
    if (this.mine() == null && !this.fresh && !this.t) this.t = setInterval(() => this.poll(), 250);
  },
  WAIT: 2500, // ms the title must be free before the prompt comes (Hanno: be on the menu a couple of seconds first)
  poll() {
    if (this.mine() != null || (this.later && !this.pend)) { clearInterval(this.t); this.t = 0; return; }
    const nick = store.get('qg:nick', ''); if (!nick || NAMES.bad(nick) || this.asking || NOTE.shown || !NOTE.free()) { this.freeAt = 0; return; }
    const now = performance.now(); if (!this.freeAt) this.freeAt = now; if (now - this.freeAt < this.WAIT) return;
    clearInterval(this.t); this.t = 0; const f = this.pend; this.pend = null; this.ask(f, !!f); // a new player's: then the menu tour's offer
  },
  // right after the username: this (after the same UNI.WAIT on the menu as everyone), then f (the menu tour's offer); on a new player's first opening only f
  first(f) { if (!ACCT.on || this.mine() != null || this.fresh) return f(); this.pend = f; this.freeAt = 0; clearInterval(this.t); this.t = setInterval(() => this.poll(), 250); },

  /* ---------- the prompt: the dark hall (picked by Hanno 2026-12-11 from mockups) ----------
     A dark hall: pillars as silhouettes fading into fog on both sides, a cone of light with dust in it on a plinth where the
     chosen pill stands, and a wheel: the row in the lit band is the one. With no search the band holds "scroll or search",
     so nothing is picked until the player picks; typing puts the best match in it. */
  ROW: 44, // a wheel row's height, px (CSS .unir)
  build() {
    if ($('uniAsk')) return;
    const s = document.createElement('section'); s.id = 'uniAsk'; s.className = 'overlay'; s.hidden = true;
    s.innerHTML = `<div class="unihall" role="dialog" aria-modal="true" aria-labelledby="uniH">
      <svg class="unibg" viewBox="0 0 1180 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>
      <div class="unidust" aria-hidden="true"></div>
      <div class="unisash" aria-hidden="true">Rep your uni</div>
      <div class="uniin">
        <h2 id="uniH">Choose your university</h2>
        <div class="uniplinth" id="uniKey"></div>
        <label class="unisearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg><input id="uniIn" type="search" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="Search by name, short name or city" aria-label="Search universities" aria-controls="uniList"></label>
        <div class="uniwheel"><div class="unilist" id="uniList" role="listbox" aria-label="Universities"></div><div class="uniband" aria-hidden="true"></div></div>
        <div class="unibtns"><button class="uninone" id="uniNone">I’m not a student</button><button class="unigo" id="uniGo" disabled>Confirm</button></div>
        <button class="unilater" id="uniLater">Later</button>
      </div>
    </div>`;
    document.body.appendChild(s);
    this.hall(s.querySelector('.unibg'));
    const dust = s.querySelector('.unidust');
    for (let i = 0; i < 30; i++) { const d = document.createElement('i'); d.style.left = (8 + Math.random() * 84) + '%'; d.style.top = (20 + Math.random() * 75) + '%'; d.style.setProperty('--dx', (Math.random() * 30 - 15) + 'px'); d.style.animationDuration = (6 + Math.random() * 8) + 's'; d.style.animationDelay = (-Math.random() * 14) + 's'; dust.appendChild(d); }
    const L = $('uniList'); let t = 0;
    for (const ev of ['wheel', 'touchstart', 'pointerdown']) L.addEventListener(ev, () => { this.user = true; }, { passive: true });
    L.onscroll = () => { this.mark(); clearTimeout(t); t = setTimeout(() => { const r = this.mark(); if (r) this.at = [...L.querySelectorAll('.unir')].indexOf(r); if (!this.user) return; this.user = false; if (r) this.pick(r.dataset.id || null); }, 130); }; // the player turned the wheel: what stops in the band is theirs
    $('uniIn').oninput = () => this.list(true);
    $('uniGo').onclick = () => { if (this.sel) this.done(this.sel); };
    $('uniNone').onclick = () => this.done('-');
    $('uniLater').onclick = () => { if (!this.must) this.later = true; this.close(); };
  },
  // the hall, drawn once: A's pillar profile as dark silhouettes with a warm rim on the side facing the light, fogged with depth,
  // tops lost in a black ceiling, reflected in a polished floor; a cone of light from above onto the plinth
  hall(svg) {
    const W = 1180, H = 640, vx = W / 2, vy = H * 0.36, fy = vy + 96, BG = [9, 8, 7];
    const mix = (c, f) => 'rgb(' + c.map((v, i) => Math.round(v + (BG[i] - v) * f)).join(',') + ')';
    let defs = `<linearGradient id="uhCeil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050404"/><stop offset=".55" stop-color="#050404" stop-opacity=".85"/><stop offset="1" stop-color="#050404" stop-opacity="0"/></linearGradient>
      <linearGradient id="uhCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3c89a" stop-opacity=".2"/><stop offset=".7" stop-color="#e0a36f" stop-opacity=".07"/><stop offset="1" stop-color="#e0a36f" stop-opacity="0"/></linearGradient>
      <radialGradient id="uhPool"><stop offset="0" stop-color="#e0a36f" stop-opacity=".13"/><stop offset="1" stop-color="#e0a36f" stop-opacity="0"/></radialGradient>
      <linearGradient id="uhFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0a08"/><stop offset="1" stop-color="#16130f"/></linearGradient>
      <linearGradient id="uhRefl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="uhReflM" maskUnits="userSpaceOnUse" x="0" y="${fy}" width="${W}" height="${H - fy}"><rect x="0" y="${fy}" width="${W}" height="${H - fy}" fill="url(#uhRefl)"/></mask>
      <filter id="uhBlur"><feGaussianBlur stdDeviation="10"/></filter><filter id="uhSoft"><feGaussianBlur stdDeviation="1.4"/></filter>`;
    const pil = (x, top, bot, w, f, sd, id) => {
      const h = bot - top, cap = h * .07, base = h * .065, dark = mix([30, 27, 22], f), mid = mix([52, 46, 37], f), rim = `rgba(232,170,112,${(.55 * (1 - f)).toFixed(3)})`;
      defs += `<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${sd < 0 ? dark : mid}"/><stop offset=".5" stop-color="${dark}"/><stop offset="1" stop-color="${sd < 0 ? mid : dark}"/></linearGradient>`;
      const ri = sd < 0 ? x + w * .5 - 1.6 : x - w * .5, fl = [0, 1, 2, 3, 4].map(i => `<line x1="${x - w * .36 + i * w * .18}" y1="${top + cap}" x2="${x - w * .36 + i * w * .18}" y2="${bot - base}" stroke="rgba(0,0,0,.35)" stroke-width="${Math.max(.5, w * .03)}"/>`).join('');
      return `<g><rect x="${x - w * .85}" y="${top}" width="${w * 1.7}" height="${cap * .4}" fill="${mid}"/><path d="M${x - w * .7} ${top + cap * .4} H${x + w * .7} L${x + w * .52} ${top + cap} H${x - w * .52}Z" fill="${dark}"/>
        <rect x="${x - w * .5}" y="${top + cap}" width="${w}" height="${h - cap - base}" fill="url(#${id})"/>${fl}<rect x="${ri}" y="${top + cap}" width="1.6" height="${h - cap - base}" fill="${rim}"/>
        <path d="M${x - w * .52} ${bot - base} H${x + w * .52} L${x + w * .7} ${bot - base * .55} H${x - w * .7}Z" fill="${dark}"/><rect x="${x - w * .85}" y="${bot - base * .55}" width="${w * 1.7}" height="${base * .55}" fill="${mid}"/>
        <rect x="${sd < 0 ? x + w * .85 - 1.4 : x - w * .85}" y="${bot - base * .55}" width="1.4" height="${base * .55}" fill="${rim}"/></g>`;
    };
    let g = `<rect width="${W}" height="${H}" fill="#090807"/><rect x="0" y="${fy}" width="${W}" height="${H - fy}" fill="url(#uhFloor)"/>`;
    for (const k of [-1.4, -.9, -.55, -.28, 0, .28, .55, .9, 1.4]) g += `<line x1="${vx + k * W * .6}" y1="${H}" x2="${vx + k * 70}" y2="${fy}" stroke="rgba(239,231,214,.035)"/>`;
    g += `<ellipse cx="${vx}" cy="${fy + 120}" rx="360" ry="70" fill="url(#uhPool)"/>`;
    const D = [1, .82, .68, .57, .48, .41, .35, .3, .26]; let cols = '', refl = '';
    for (const sd of [-1, 1]) for (let i = D.length - 1; i >= 0; i--) {
      const t = D[i], f = Math.min(.95, (1 - t) * 1.35), x = vx + sd * (vx - 70) * t, top = vy - (vy + 40) * t, bot = fy + (H - 60 - fy) * t, w = 64 * t;
      const p = pil(x, top, bot, w, f, sd, `uhp${sd < 0 ? 'l' : 'r'}${i}`);
      cols += `<ellipse cx="${x}" cy="${bot}" rx="${w * 1.3}" ry="${w * .14}" fill="rgba(0,0,0,.7)"/>` + p; refl += `<g transform="translate(0 ${2 * bot}) scale(1 -1)">${p}</g>`;
    }
    g += `<g mask="url(#uhReflM)" filter="url(#uhSoft)" opacity=".8">${refl}</g>${cols}<rect width="${W}" height="${vy + 40}" fill="url(#uhCeil)"/>`;
    g += `<path d="M${vx - 70} 0 L${vx + 70} 0 L${vx + 250} ${fy + 40} L${vx - 250} ${fy + 40}Z" fill="url(#uhCone)" filter="url(#uhBlur)"/>`;
    g += `<rect width="${W}" height="${H}" fill="none" stroke="rgba(0,0,0,.6)" stroke-width="80" filter="url(#uhBlur)"/>`;
    svg.innerHTML = `<defs>${defs}</defs>${g}`;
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
  // the wheel's rows: "scroll or search" first while nothing is typed, then every match; typed: the best match into the band
  list(typed) {
    const L = $('uniList'), q = $('uniIn').value.trim(), found = this.find(q); L.textContent = '';
    const sp = () => Object.assign(document.createElement('div'), { className: 'unisp' }); L.appendChild(sp());
    const row = (id, kids, cls) => { const r = document.createElement('div'); r.className = 'unir' + (cls ? ' ' + cls : ''); r.setAttribute('role', 'option'); r.dataset.id = id; r.append(...kids); L.appendChild(r); return r; };
    if (!q) row('', [Object.assign(document.createElement('span'), { textContent: 'Scroll or search · ' + UNI_LIST.length + ' universities' })], 'ph');
    else if (!found.length) row('', [Object.assign(document.createElement('span'), { textContent: 'No university by that name. Try its city.' })], 'ph');
    for (const u of found) {
      const r = row(u.id, [this.pill(u.id), Object.assign(document.createElement('b'), { textContent: u.n }), Object.assign(document.createElement('span'), { className: 'unic', innerHTML: this.others(u.id) })]); r.title = u.n + ' · ' + u.q.replace(/\s*\(.*$/, '');
      r.onclick = () => { this.center(u.id, true); this.pick(u.id); }; r.ondblclick = () => this.done(u.id);
    }
    L.appendChild(sp());
    if (typed) { const id = q && found[0] ? found[0].id : null; this.center(id, false); this.pick(id); }
  },
  // the row for id (null: the first) into the band
  center(id, smooth) {
    const L = $('uniList'), r = (id && L.querySelector(`.unir[data-id="${id}"]`)) || L.querySelector('.unir'); if (!r) return;
    this.at = [...L.querySelectorAll('.unir')].indexOf(r); // where the wheel is going (a smooth scroll is still on its way)
    L.scrollTo({ top: r.offsetTop - (L.clientHeight - this.ROW) / 2, behavior: smooth ? 'smooth' : 'auto' }); this.mark();
  },
  // the row in the band, lit; returns it
  mark() {
    const L = $('uniList'), rows = L.querySelectorAll('.unir'), r = rows[Math.max(0, Math.min(rows.length - 1, Math.round(L.scrollTop / this.ROW)))];
    if (r !== this.mid) { if (this.mid) this.mid.classList.remove('mid'); if (r) r.classList.add('mid'); this.mid = r; }
    return r;
  },
  // id stands on the plinth (null: an empty dashed one) and is what Confirm wears
  pick(id) {
    const u = this.get(id), k = $('uniKey'); if (u && this.sel === u.id && k.firstChild && !k.firstChild.classList.contains('empty')) return;
    this.sel = u ? u.id : null; k.textContent = '';
    const p = u ? this.pill(u.id, 'unibig') : Object.assign(document.createElement('span'), { className: 'unip unibig empty', textContent: '?' }); // nothing picked yet: a grey pill with a question mark
    p.tabIndex = -1; if (u) p.classList.add('unipop'); k.appendChild(p);
    for (const r of $('uniList').querySelectorAll('.unir')) r.setAttribute('aria-selected', String(!!u && r.dataset.id === u.id));
    $('uniGo').disabled = !u; $('uniGo').textContent = u ? 'Wear ' + u.s : 'Confirm';
  },
  // the arrows: one row along the wheel, and that row is picked
  move(d) {
    const rows = [...$('uniList').querySelectorAll('.unir')], i = this.at != null ? this.at : rows.indexOf(this.mark()), r = rows[Math.max(0, Math.min(rows.length - 1, i + d))]; if (!r) return;
    this.center(r.dataset.id || null, true); this.pick(r.dataset.id || null);
  },
  // how many wear each university (GET /api/uni, cached by the server 5 minutes): once a page, filled into the wheel when it comes
  counts() {
    if (this.cnt || this.cntAsk) return; this.cntAsk = true;
    fetch('/api/uni', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => { if (!j) return; this.cnt = j; this.cntMine = this.mine(); /* the pick this player was counted under (the server's count is up to 5 minutes old) */ for (const c of document.querySelectorAll('#uniList .unic')) c.innerHTML = this.others(c.parentNode.dataset.id); }, () => { }).finally(() => { this.cntAsk = false; });
  },
  // the row's right side, as markup: how many others wear it (this player not among them)
  others(id) {
    if (!this.cnt) return '';
    const n = Math.max(0, (this.cnt[id] || 0) - (this.cntMine === id ? 1 : 0)); // not this player, where they were counted
    return n ? `<em>${n | 0}</em> other${n === 1 ? '' : 's'}` : ''; // markup: the number in white (a whole number, nothing else goes in); nobody else: nothing
  },
  ask(after, must) {
    this.build(); this.counts(); this.after = after; this.must = !!must; this.asking = true; this.sel = null; this.mid = null;
    const box = $('uniAsk'); clearTimeout(this.outT); box.classList.remove('out'); box.hidden = false; $('title').inert = $('settings').inert = true; // shown: it zooms up from the middle (CSS uniZoom)
    if (typeof TUT !== 'undefined') TUT.snd.bowl(); // the tutorial's prompt sound: a new prompt, and nothing else (no sound on a click or key)
    $('uniIn').value = ''; this.list(false); const own = this.get(this.mine()); this.center(own ? own.id : null, false); this.pick(own ? own.id : null); // Change: the wheel opens on what they wear
    $('uniLater').hidden = !!must; // a new player answers now (Not a student is one press)
    if (!this.keys) this.keys = (e) => {
      if (document.documentElement.classList.contains('intro')) return; e.stopImmediatePropagation(); if (e.type !== 'keydown') return;
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); this.move(e.code === 'ArrowDown' ? 1 : -1); }
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (document.activeElement === $('uniIn') || document.activeElement === document.body)) { e.preventDefault(); if (this.sel) this.done(this.sel); }
      else if (e.code === 'Escape' && !$('uniLater').hidden) { e.preventDefault(); this.later = true; this.close(); }
    };
    for (const k of ['keydown', 'keyup']) window.addEventListener(k, this.keys, true);
    requestAnimationFrame(() => { if (this.asking) this.center(own ? own.id : null, false); }); // laid out now: its height is known
    setTimeout(() => { if (this.asking && !matchMedia('(pointer:coarse)').matches) $('uniIn').focus({ preventScroll: true }); }, 60); // no keyboard popping up over it on a phone
  },
  done(v) { this.set(v); this.close(); if (v !== '-') popup(`Wearing ${UNIS[v].s} · ${UNIS[v].n}`); },
  close() {
    if (!this.asking) return; this.asking = false;
    const box = $('uniAsk'); box.classList.add('out'); clearTimeout(this.outT); this.outT = setTimeout(() => { box.hidden = true; box.classList.remove('out'); }, 260); // zooms back down, then goes
    $('title').inert = $('settings').inert = false; $('uniIn').blur();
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
#uniAsk{z-index:41;pointer-events:auto;background:rgba(5,4,3,.72);overflow-y:auto;display:flex;padding:12px;box-sizing:border-box;animation:uniDim .45s ease both}#uniAsk[hidden]{display:none}
#uniAsk .unihall{animation:uniZoom .7s cubic-bezier(.16,.9,.3,1.04) both}#uniAsk .uniin{animation:uniFade .5s .25s ease-out both}#uniAsk .unisash{animation:uniSash .55s .5s cubic-bezier(.2,.9,.3,1.1) both}
#uniAsk.out{animation:uniDim .26s ease reverse both;pointer-events:none}#uniAsk.out .unihall{animation:uniZoomOut .26s ease-in both}
@keyframes uniDim{from{background-color:rgba(5,4,3,0)}to{background-color:rgba(5,4,3,.72)}}
@keyframes uniZoom{0%{transform:scale(.3);opacity:0;filter:blur(10px)}55%{opacity:1;filter:blur(0)}100%{transform:scale(1);opacity:1;filter:none}}
@keyframes uniZoomOut{to{transform:scale(.6);opacity:0;filter:blur(6px)}}
@keyframes uniFade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes uniSash{from{opacity:0;translate:-60px -60px}to{opacity:1;translate:0 0}}
@media (prefers-reduced-motion:reduce){#uniAsk .unihall,#uniAsk .uniin,#uniAsk .unisash,#uniAsk.out .unihall{animation:uniFade .2s ease both}}
.unihall{position:relative;margin:auto;width:min(1180px,100%);min-height:min(640px,100%);border-radius:28px;overflow:hidden;background:#090807;color:#efe7d6;box-shadow:0 30px 90px rgba(0,0,0,.6),inset 0 0 0 1px rgba(239,231,214,.08);display:flex}
.unibg{position:absolute;inset:0;width:100%;height:100%}
.unidust{position:absolute;left:50%;top:0;width:520px;max-width:100%;height:330px;transform:translateX(-50%);pointer-events:none;overflow:hidden;-webkit-mask-image:radial-gradient(60% 80% at 50% 10%,#000,transparent);mask-image:radial-gradient(60% 80% at 50% 10%,#000,transparent)}
.unidust i{position:absolute;width:2px;height:2px;border-radius:50%;background:#f3d2ab;opacity:0;animation:uniMote linear infinite}
@keyframes uniMote{0%{opacity:0;transform:translate(0,0)}15%{opacity:.7}85%{opacity:.5}100%{opacity:0;transform:translate(var(--dx),-80px)}}
.uniin{position:relative;display:flex;flex-direction:column;align-items:center;width:min(800px,100%);margin:auto;padding:40px 20px 26px;box-sizing:border-box}
.unisash{position:absolute;left:-60px;top:58px;width:300px;transform:rotate(-45deg);background:linear-gradient(90deg,#9c6a40,#d9a06b 50%,#9c6a40);color:#140f0a;font:500 13px/1 var(--f-mono);letter-spacing:.38em;text-transform:uppercase;text-align:center;padding:11px 0 10px;box-shadow:0 6px 18px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,236,210,.45),inset 0 -1px 0 rgba(0,0,0,.3);z-index:2;pointer-events:none}
#uniAsk h2{font-weight:400;font-size:40px;letter-spacing:.2em;margin:8px -.2em 0 0;text-transform:uppercase;text-align:center;line-height:1.15;text-shadow:0 0 30px rgba(224,163,111,.18);color:#efe7d6}
.uniplinth{margin:22px 0 14px;height:96px;width:340px;max-width:100%;display:flex;align-items:center;justify-content:center;position:relative}
.uniplinth::before{content:'';position:absolute;bottom:4px;left:84px;right:84px;height:18px;background:linear-gradient(#5f5546,#211d17);clip-path:polygon(6% 0,94% 0,100% 100%,0 100%);box-shadow:0 -1px 0 rgba(224,163,111,.35)}
.uniplinth::after{content:'';position:absolute;bottom:-6px;left:24px;right:24px;height:16px;border-radius:50%;background:radial-gradient(closest-side,rgba(224,163,111,.38),transparent)}
.uniplinth .unip.unibig{position:relative;top:-12px;margin:0;font-size:23px;padding:10px 22px 9px;letter-spacing:.09em;cursor:default;box-shadow:0 0 34px rgba(224,163,111,.25),0 10px 24px rgba(0,0,0,.6),inset 0 -2px 0 rgba(0,0,0,.25)}
.uniplinth .unip.empty{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;border:0;min-width:40px;font-family:var(--f-mono);font-weight:500;background:linear-gradient(#4a453d,#34302a);color:rgba(239,231,214,.62);box-shadow:0 10px 24px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.08),inset 0 -2px 0 rgba(0,0,0,.3)}
.unipop{animation:uniPop .4s cubic-bezier(.3,1.5,.5,1)}@keyframes uniPop{0%{transform:scale(.6)}70%{transform:scale(1.08)}100%{transform:scale(1)}}
.unisearch{width:min(660px,100%);display:flex;align-items:center;gap:10px;background:rgba(9,8,7,.72);border-radius:999px;padding:2px 20px;box-sizing:border-box;box-shadow:inset 0 0 0 1px rgba(239,231,214,.14)}.unisearch:focus-within{box-shadow:inset 0 0 0 1px #e0a36f}
.unisearch svg{width:18px;height:18px;fill:none;stroke:rgba(239,231,214,.6);stroke-width:1.6;stroke-linecap:round;flex:none}
#uniIn{flex:1;min-width:0;font:inherit;font-size:17px;color:#efe7d6;background:none;border:0;padding:9px 0;min-height:44px;outline:none;user-select:text;-webkit-user-select:text;touch-action:auto;-webkit-appearance:none;appearance:none}#uniIn::placeholder{color:rgba(239,231,214,.45)}
#uniIn::-webkit-search-cancel-button{display:none}
.uniwheel{--wh:220px;position:relative;width:min(660px,100%);height:var(--wh);margin-top:12px}
.unilist{position:relative;height:100%;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;overscroll-behavior:contain;-webkit-mask-image:linear-gradient(transparent,#000 32%,#000 68%,transparent);mask-image:linear-gradient(transparent,#000 32%,#000 68%,transparent)}.unilist::-webkit-scrollbar{display:none}
.unisp{height:calc(var(--wh) / 2 - 22px)}
.unir{height:44px;scroll-snap-align:center;display:flex;align-items:center;justify-content:flex-start;gap:12px;padding:0 52px 0 44px;box-sizing:border-box;opacity:.42;transition:opacity .15s,transform .15s;cursor:pointer;color:#efe7d6}
.unir .unip{margin:0;pointer-events:none;font-size:11px;padding:4px 9px 3px;min-width:46px;box-sizing:border-box}.unir b{flex:1;font-weight:300;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;text-align:left}
.unic{flex:none;font:400 11px var(--f-mono);letter-spacing:.06em;color:rgba(239,231,214,.5);white-space:nowrap}.unir.mid .unic{color:#e0a36f}.unic em{font-style:normal;font-weight:500;color:#fff}
.unir.mid{opacity:1;transform:scale(1.03)}.unir.ph{justify-content:center;font:400 11px var(--f-mono);letter-spacing:.24em;text-transform:uppercase;color:rgba(239,231,214,.7)}
.uniband{position:absolute;left:36px;right:36px;top:calc(var(--wh) / 2 - 22px);height:44px;border-top:1px solid rgba(224,163,111,.5);border-bottom:1px solid rgba(224,163,111,.5);pointer-events:none;background:linear-gradient(90deg,transparent,rgba(224,163,111,.08),transparent)}
.unibtns{display:flex;gap:16px;margin-top:16px;flex-wrap:wrap;justify-content:center}
.unigo,.uninone{padding:16px 38px;font-size:13px;letter-spacing:.24em;text-transform:uppercase;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);transition:transform .18s cubic-bezier(.3,1.4,.5,1),background .18s,box-shadow .18s}
.unigo{background:#efe7d6;color:#14130f;font-weight:500}.unigo:not([disabled]):hover{transform:scale(1.08);background:#fff}.unigo[disabled]{opacity:.35;cursor:default}
.uninone{color:#efe7d6;box-shadow:inset 0 0 0 1px rgba(239,231,214,.45);background:rgba(9,8,7,.5)}.uninone:hover{transform:scale(1.08);background:rgba(239,231,214,.12);box-shadow:inset 0 0 0 1px #efe7d6}
.unigo:focus-visible,.uninone:focus-visible{outline:2px solid #e0a36f;outline-offset:3px}
.unilater{margin-top:12px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:rgba(239,231,214,.45);min-height:32px}.unilater:hover{color:#efe7d6}.unilater[hidden]{display:none}
@media (max-width:640px){.unisash{left:-62px;top:40px;width:250px;font-size:10.5px;padding:8px 0 7px}#uniAsk h2{font-size:24px;letter-spacing:.14em;margin-right:-.14em}.uniplinth{height:76px;margin:14px 0 10px}.uniplinth .unip.unibig{font-size:19px}.unir{padding:0 22px 0 18px;gap:9px}.unir b{font-size:13.5px}.unic{font-size:10px}.unigo,.uninone{padding:14px 24px;font-size:12px}.uniband{left:12px;right:12px}}
@media (max-height:700px){.uniin{padding:22px 16px 16px}#uniAsk h2{font-size:26px}.uniplinth{height:66px;margin:10px 0 8px}.uniplinth .unip.unibig{font-size:18px;top:-8px}.uniwheel{--wh:176px}.unibtns{margin-top:10px}.unigo,.uninone{padding:12px 26px}}
@media (max-height:460px){.uniin{padding:12px 16px 10px}#uniAsk h2{font-size:20px}.uniplinth{height:48px;margin:4px 0 4px}.uniplinth::before{height:10px}.uniplinth .unip.unibig{font-size:15px;padding:7px 16px 6px;top:-6px}.uniwheel{--wh:132px;margin-top:6px}.unibtns{margin-top:6px}.unigo,.uninone{padding:10px 22px;font-size:11.5px}.unilater{margin-top:4px;min-height:24px}.unisash{left:-56px;top:38px;width:236px;font-size:10px;padding:7px 0 6px}}
.setuni{display:flex;align-items:center;gap:10px;margin:6px 0 4px;font-size:13px;color:var(--ink-2)}.setuni .unip{margin:0;font-size:10.5px;padding:4px 8px 3px}.setuni .nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
`; document.head.appendChild(css); }

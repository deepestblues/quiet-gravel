/* ============================================================
   Menus by keyboard (`NAV`): the arrow keys move the focus to the nearest control in that direction, Enter
   presses it. W A S D and Space are left to driving: menus never take them. Only the topmost menu takes keys
   (`layer`): the username prompt, Settings, the garage, the pause card, the results card (or the tutorial's finish), the title. Never while driving, in photo mode, the
   replay or under the loading sheet; in a text field ← → stay in the text and ↑ ↓ leave it; not during the menu
   tour (it has keys of its own, g9x_tutorial); not while Settings waits for a key to bind.

   Spatial, not a list per menu: the nearest visible, enabled control in the pressed direction (by its box on
   screen), so a new button is reachable without touching this file.

   What stays as it was:
   - Nothing focused (or focus from a mouse click): Enter does what it did (start, next stage, resume), and on the
     title ← → still pick the stage on the map (g9w_worldmap). The first arrow only shows the line on the
     control the menu would press (its primary button).
   - On the map's badges ← → still step the stage (the line follows the badge); ↑ ↓ go back into the panel.
   - Sliders: ← → step them, ↑ ↓ leave them.
   - The garage: ↑ ↓ still step the cars and Enter drives the one shown (carselKey); ← → reach the list, Back, the
     paints and Drive this car, and Enter then presses what the line is under.
   - A mouse click, a touch or the wheel hides the line; the next key brings it back where the focus is.

   The look: one thin line in the accent colour under the focused control, gliding from one to the next (the intro's
   orange line), nothing else (`kbnav` on <body>, not <html>: the username prompt refocuses its field on a class change there): no box, no glow, the control's own outline is off meanwhile. One element (`#navLine`), moved by transforms; followed
   each frame only while it shows (a control in a scrolling list moves with it).
   ============================================================ */
const NAV_PERP = 2.2, NAV_FAR = 0.45, NAV_GAP = 4; // a control off to the side counts this many times its sideways distance, and one further to the side than this share of the screen's width isn't reached; the line sits this many px under its control
const NAV_SEL = 'button,[role=tab],input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])';
const NAV = {
  on: false, line: null, raf: 0, last: new WeakMap(), // last: the control each layer had, to come back to
  // the menu that takes keys now, as the roots to search (the title's map badges and leaderboard sit outside #title)
  layer() {
    if (document.documentElement.classList.contains('intro') || (typeof WIPE !== 'undefined' && WIPE.busy)) return null;
    if (typeof TUT !== 'undefined' && (TUT.touring || TUT.choosing || (TUT.well && !TUT.well.hidden))) return null;
    if (typeof SET !== 'undefined' && SET.waitKey) return null;
    if (typeof UNI !== 'undefined' && UNI.asking) return null; // the university prompt has its own keys (g8u_uni)
    const shown = (id) => { const e = $(id); return e && !e.hidden ? e : null; };
    let r;
    if ((r = shown('askName'))) return [r];
    if ((r = shown('settings'))) return [r];
    if ((r = shown('carsel'))) return [r];
    if (G.state === 'paused' && (r = shown('pause'))) return [r];
    if (G.state === 'results') return (r = shown('tutDone')) ? [r] : [$('results')];
    if (G.state === 'title') return [$('title'), $('wmBadges'), $('lbPanel')].filter(Boolean);
    return null;
  },
  inside(L, e) { return !!(e && L.some(r => r.contains(e))); },
  visible(e) {
    if (e.disabled || e.closest('[hidden],[inert]')) return false;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return !!e.closest('.setbody,.cslist,.slist,#lbPanel'); // off screen: only inside a list that scrolls
    const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05;
  },
  items(L) { const out = []; for (const r of L) for (const e of r.querySelectorAll(NAV_SEL)) if (this.visible(e)) out.push(e); return out; },
  // where the line starts: what this layer had last, else its primary button, else its first control
  home(L) {
    const k = L[0], m = this.last.get(k);
    if (m && this.inside(L, m) && this.visible(m)) return m;
    const it = this.items(L); return it.find(e => e.getAttribute('aria-selected') === 'true' && e.closest('#setTabs')) || it.find(e => e.classList.contains('primary')) || it[0] || null; // Settings: its open tab
  },
  // the nearest control from `from` in direction (dx, dy): along the way, plus NAV_PERP times off to the side
  near(L, from, dx, dy) {
    const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const e of this.items(L)) {
      if (e === from || e.contains(from) || from.contains(e)) continue;
      const b = e.getBoundingClientRect();
      // the gap between the two boxes along the direction (centres decide when they overlap)
      const along = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
      const c = dx ? (b.left + b.width / 2 - ax) * dx : (b.top + b.height / 2 - ay) * dy;
      if (c <= 1) continue; // not that way
      const side = dx ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
      if (side > NAV_FAR * innerWidth) continue; // across the screen: ↑ from the tabs isn't the full-screen button
      const s = Math.max(0, along) + NAV_PERP * side + c * 0.01;
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  },
  go(e) {
    if (!e) return;
    e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const L = this.layer(); if (L) this.last.set(L[0], e);
    this.show();
  },
  show() {
    this.on = true; document.body.classList.add('kbnav');
    if (!this.line) { const d = document.createElement('div'); d.id = 'navLine'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<i></i>'; document.body.appendChild(d); this.line = d; this.place(true); }
    if (!this.raf) this.raf = requestAnimationFrame(() => this.tick());
  },
  hide() { this.on = false; document.body.classList.remove('kbnav'); if (this.line) this.line.classList.remove('on'); },
  tick() {
    this.raf = 0; if (!this.on) return;
    const L = this.layer(), f = document.activeElement;
    if (!L && typeof WIPE !== 'undefined' && WIPE.busy) { if (this.line) this.line.classList.remove('on'); this.raf = requestAnimationFrame(() => this.tick()); return; } // under the loading sheet: back after it
    if (!L) { this.hide(); return; } // driving, a replay, photo mode: off, and no more frames
    if (!this.inside(L, f) || !this.visible(f)) { if (this.line) this.line.classList.remove('on'); } else this.place(false);
    this.raf = requestAnimationFrame(() => this.tick());
  },
  // the line under the focused control; `jump`: there at once (first showing)
  place(jump) {
    const f = document.activeElement, d = this.line; if (!d || !f || f === document.body) return;
    const r = f.getBoundingClientRect(), x = Math.round(r.left), w = Math.round(r.width), h = 2;
    let y = Math.round(r.bottom + NAV_GAP);
    const box = this.scroller(f);
    if (box) { // inside a scrolling list: kept in view when the list moves under it (a notice above appears), the line never over what is below it
      const c = box.getBoundingClientRect(); if (r.bottom > c.bottom + 1 || r.top < c.top - 1) { f.scrollIntoView({ block: 'nearest' }); return; }
      y = Math.min(y, Math.floor(c.bottom - 3));
    }
    const key = x + ',' + y + ',' + w + ',' + h; if (key === d._k && d.classList.contains('on')) return; d._k = key;
    if (jump || !d.classList.contains('on')) { d.classList.add('jump'); void d.offsetWidth; }
    d.style.transform = `translate(${x}px,${y}px)`; d.style.width = w + 'px'; d.style.height = h + 'px';
    d.classList.add('on'); if (d.classList.contains('jump')) requestAnimationFrame(() => d.classList.remove('jump'));
  },
  scroller(e) { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; } return null; },
  dir(code) { return { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code] || null; }, // the arrows only: W A S D drive
  stop(e) { e.preventDefault(); e.stopImmediatePropagation(); },
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const L = this.layer(); if (!L) { if (this.on && !(typeof WIPE !== 'undefined' && WIPE.busy)) this.hide(); return; }
    const d = this.dir(e.code), ok = e.code === 'Enter' || e.code === 'NumpadEnter'; // not Space: the handbrake
    const f = document.activeElement;
    // Space doesn't press a focused button either (the browser's own default): it stays the handbrake, which the game still sees
    if (e.code === 'Space' && f && this.inside(L, f) && /^(BUTTON|A)$/.test(f.tagName)) { e.preventDefault(); return; }
    if (!d && !ok) return;
    const mine = this.inside(L, f) && f !== document.body && this.visible(f);
    const tag = f && f.tagName, field = mine && ((tag === 'INPUT' && !/^(range|checkbox|radio|button|submit)$/.test(f.type)) || tag === 'TEXTAREA' || tag === 'SELECT');
    const range = mine && tag === 'INPUT' && f.type === 'range', garage = L[0].id === 'carsel', badge = mine && f.classList.contains('wbadge');
    // a text field keeps its keys, ↑ ↓ leave it
    if (field && !(d && d[1])) return;
    // the garage: ↑ ↓ step the cars, Enter drives (carselKey); ← → and a press on a control reached with them are ours
    if (garage && d && d[1]) return;
    if (garage && ok && !(this.on && mine)) return;
    if (ok) {
      if (!this.on || !mine) return; // focus from a click, or none: Enter does what it always did
      if (e.repeat) { this.stop(e); return; }
      this.stop(e); f.click(); return;
    }
    // a slider: ← → step it (its own handler, g5_settings)
    if (range && d[0]) {
      this.show(); return;
    }
    // the map: ← → pick the stage (g9w_worldmap, after us) and the line follows its badge; ↑ ↓ back into the panel
    if (L[0].id === 'title' && d[0] && (badge || !mine)) {
      if (badge) { this.on = true; setTimeout(() => { const b = document.querySelector(`.wbadge[data-id="${G.sel.stageId}"]`); if (b && this.visible(b)) this.go(b); }, 0); }
      return;
    }
    this.stop(e);
    if (!this.on || !mine) { this.go(mine ? f : this.home(L)); return; } // the first key: show where we are
    if (badge && d[1]) { const m = this.last.get(L[0]); this.go(m && !m.classList.contains('wbadge') && this.visible(m) ? m : $('startBtn')); return; }
    const n = this.near(L, f, d[0], d[1]); if (n) this.go(n); else this.show();
  },
  init() {
    const css = document.createElement('style');
    css.textContent = `#navLine{position:fixed;left:0;top:0;width:0;height:0;z-index:44;pointer-events:none;opacity:0;
      transition:transform .24s cubic-bezier(.2,.8,.25,1),width .24s cubic-bezier(.2,.8,.25,1),opacity .18s}
#navLine i{position:absolute;inset:0;border-radius:1px;background:var(--accent);height:1.5px}
#navLine.on{opacity:1}#navLine.jump{transition:opacity .18s}
body.kbnav #ui :focus,body.kbnav #askName :focus{scroll-margin:14px} /* room for the line inside a scrolling list */
body.kbnav #ui :focus-visible,body.kbnav #askName :focus-visible,body.kbnav #settings input[type=range]:focus{outline:none}
@media (prefers-reduced-motion:reduce){#navLine{transition:opacity .18s}}`;
    document.head.appendChild(css);
    window.addEventListener('keydown', (e) => this.key(e), true); // before the game's keys (g_game) and the map's (g9w_worldmap)
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) window.addEventListener(ev, () => { if (this.on) this.hide(); }, { capture: true, passive: true });
  },
};
NAV.init();

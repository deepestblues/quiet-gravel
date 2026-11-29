/* ============================================================
   Online races (experimental), over the artifact's `room` capability: no server.
   Everything lives in this file. To remove it: delete this file and its entry in build.sh, the two `MP` lines
   in g_game.js (boot and loop), and `room` from the published capabilities. Or set MP_ENABLED = false.

   How it works: everyone in a named room shares a "presence" object (sent ~30 times a second by the platform):
   nickname, car, stage, the race they are in, their pose, progress and finish time. Starting a race is just a new
   race id in your presence; the others see it change and start the same stage with you. Other players are drawn
   as cars without collisions (positions come late and can drop, so contact would not be fair).
   On the hosted website (server/), the same presence model runs over a WebSocket to /ws/<room> instead.
   ============================================================ */
const MP_ENABLED = true;
// is this page served by the Quiet Gravel server? (answers false for the artifact, a file, or a plain static host)
function mpHosted() {
  if (!/^https?:$/.test(location.protocol)) return Promise.resolve(false);
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 3000);
  return fetch('/api/health', { cache: 'no-store', signal: ctl.signal }).then(r => r.ok ? r.json() : null).then(j => !!(j && j.ok)).catch(() => false);
}
// the website's rooms: the same calls as the artifact's named rooms (presence, peers, onPeers, onConnection, leave),
// over a WebSocket to the server's Room object. Presence goes out at most ~30 times a second; reconnects by itself.
function wsLobby() {
  return {
    join(name) {
      return new Promise((resolve, reject) => {
        let me = null, ws = null, ok = false, left = false, pend = null, tries = 0;
        const peers = new Map(), subs = [], conn = [], mine = {};
        const self = () => ({ peer: me || 'me', by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, mine)), updatedAt: Date.now() });
        const mk = (peer, presence) => ({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(presence || {}), updatedAt: Date.now() });
        const all = () => [self(), ...peers.values()];
        const fire = (joined, gone, updated) => { const ch = { peers: all(), joined, left: gone, updated }; subs.slice().forEach(f => f(ch)); };
        const setConn = (v) => { ok = v; conn.slice().forEach(f => f(v)); };
        const flush = () => { pend = null; if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'p', p: mine })); };
        const api = {
          name,
          presence(patch) { for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; } if (!pend) pend = setTimeout(flush, 25); /* ~40 updates a second */ return Promise.resolve(); },
          peers: all,
          onPeers(f) { subs.push(f); setTimeout(() => f({ peers: all(), joined: all(), left: [], updated: [] }), 0); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; },
          onConnection(f) { conn.push(f); return () => { const i = conn.indexOf(f); if (i >= 0) conn.splice(i, 1); }; },
          connected: () => ok,
          leave() { left = true; try { ws && ws.close(1000); } catch (e) { } return Promise.resolve(); },
        };
        const open = () => {
          ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws/' + encodeURIComponent(name));
          ws.onmessage = (e) => {
            let m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (m.t === 'hello') {
              me = m.you; const gone = [...peers.values()]; peers.clear();
              for (const p of m.peers || []) peers.set(p.peer, mk(p.peer, p.presence));
              tries = 0; setConn(true); flush(); fire([...peers.values()], gone, []);
              if (resolve) { resolve(api); resolve = null; }
            } else if (m.t === 'p') { const was = peers.has(m.peer), p = mk(m.peer, m.presence); peers.set(m.peer, p); fire(was ? [] : [p], [], was ? [p] : []); }
            else if (m.t === 'left') { const p = peers.get(m.peer); if (p) { peers.delete(m.peer); fire([], [p], []); } }
          };
          ws.onclose = () => {
            setConn(false); if (left) return;
            if (resolve) { reject({ code: 'upstream_error' }); resolve = null; return; } // never got in
            tries++; setTimeout(() => { if (!left) open(); }, Math.min(8000, 500 * 2 ** tries));
          };
        };
        open();
      });
    },
  };
}
const MP_LAPS = 3; // a race on a circuit is this many laps
const MP = {
  lobby: null, r: null, code: '', nick: '', race: null, seen: new Map(), remote: new Map(), myFin: null, status: 'off', ui: null,
  async init() {
    if (!MP_ENABLED) return;
    // two homes: inside the Claude artifact (its `room` capability) or on the hosted website (our own server)
    const artifact = !!(window.claude && window.claude.use), site = !artifact && await mpHosted();
    if (!artifact && !site) return;
    this.nick = String(store.get('qg:nick', '') || 'Driver ' + (10 + Math.floor(Math.random() * 90))).slice(0, 18);
    this.code = String(store.get('qg:roomCode', '') || ('rally-' + Math.random().toString(36).slice(2, 6)));
    this.buildUI(); this.status = 'checking'; this.renderUI();
    if (site) { this.lobby = wsLobby(); this.status = 'ready'; this.renderUI(); return; }
    await this.connect();
  },
  // get the room; when this view can't have it, say why and offer the one thing that can help
  async connect() {
    let room = null; try { room = await window.claude.use('room'); } catch (e) { }
    if (room) { this.lobby = room; this.status = 'ready'; this.renderUI(); return; }
    let perm = null, st = 'unavailable'; try { perm = await window.claude.use('permissions'); if (perm) st = await perm.state('room'); } catch (e) { }
    this.perm = perm; this.permState = st; this.status = 'blocked'; this.renderUI();
  },
  async fixPermission() {
    const P = this.perm; if (!P) return;
    try {
      if (this.permState === 'prompt') await P.request(['room']);
      else if (this.permState === 'denied') await P.manage();
    } catch (e) { this.note('Open the page’s Permissions menu (top right) and switch Room on.'); }
    await this.connect();
  },
  /* ---------- lobby ---------- */
  async join(code) {
    code = String(code || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
    if (!/^[a-z0-9]/.test(code)) { this.note('Room names start with a letter or digit.'); return; }
    if (this.r) await this.leave();
    this.status = 'joining'; this.renderUI();
    try { this.r = await this.lobby.join(code); } catch (e) { this.r = null; this.status = 'ready'; this.note(e && e.code === 'not_permitted' ? 'Online races aren’t available for you on this page.' : 'Could not join the room. Try again.'); this.renderUI(); return; }
    this.code = code; store.set('qg:roomCode', code); this.status = 'in'; this.seen.clear();
    this.offPeers = this.r.onPeers((ch) => this.onPeers(ch), () => { this.status = 'ready'; this.r = null; this.clearRemote(); this.note('The room connection ended.'); this.renderUI(); });
    this.offConn = this.r.onConnection((ok) => { this.connected = ok; this.renderUI(); });
    this.send(true); this.renderUI();
  },
  async leave() {
    const r = this.r; this.r = null; this.race = null; this.clearRemote();
    try { this.offPeers && this.offPeers(); this.offConn && this.offConn(); await (r && r.leave()); } catch (e) { }
    this.status = 'ready'; this.renderUI();
  },
  // a new race: a fresh id in my presence; the others start when they see it
  start() {
    if (!this.r) return;
    this.begin({ id: Date.now(), stage: G.sel.stageId === 'random' ? STAGES[0].id : G.sel.stageId, col: this.colPref() }, true);
  },
  begin(race, mine) {
    this.race = race; this.myFin = null;
    if (G.sel.stageId !== race.stage) { G.sel.stageId = race.stage; saveSel(); }
    if (G.opts.race !== 'solo') { G.sel.race = 'solo'; G.opts.race = 'solo'; } // AI rivals off: the rivals are people now
    if (!$('carsel').hidden) closeCarSel(); if (!$('settings').hidden) closeSettings();
    newStage(); renderTitle(); startCountdown();
    this.send(true);
    if (!mine) showMsg('Race started by ' + this.nickOf(race.by) + (race.col ? ' · collisions on' : ' · no collisions'), 2.2);
  },
  onPeers(ch) {
    for (const p of ch.peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}, race = ps.race;
      // follow a race only when a peer STARTS one while I can see them (not one already running when I arrive)
      const prev = this.seen.get(p.peer);
      if (race && typeof race.id === 'number' && STAGE_BY_ID[race.stage] && prev !== undefined && prev !== race.id && (!this.race || race.id > this.race.id)) this.begin({ id: race.id, stage: race.stage, col: !!race.col, by: p.peer });
      this.seen.set(p.peer, race ? race.id : null);
    }
    for (const p of ch.left) { this.seen.delete(p.peer); this.dropRemote(p.peer); }
    this.renderUI();
  },
  nickOf(peer) { const p = this.r && this.r.peers().find(q => q.peer === peer); return p && p.presence && p.presence.nick ? String(p.presence.nick).slice(0, 18) : 'another driver'; },
  /* ---------- every frame ---------- */
  // presence: every frame while racing (the room sends ~30 a second). Outside a race (menus, results, replays) at
  // most twice a second and only when something changed: the server's free quota counts incoming messages.
  // force: send now (race start, joining, a new name).
  send(force) {
    if (!this.r) return;
    const c = G.car, root = G.carMesh && G.carMesh.root, live = ['countdown', 'run', 'finish', 'crash', 'results'].includes(G.state);
    const st = G.st, lap = st && st.loop ? (G.lap || 0) : 0;
    const prog = st ? (st.loop ? (G.progIdx - st.startIdx) / (st.N - 1) : (G.progIdx - st.startIdx) / Math.max(1, st.finishIdx - st.startIdx)) : 0;
    const P = { nick: this.nick, car: G.carKey, s: G.state, race: this.race ? { id: this.race.id, stage: this.race.stage, col: !!this.race.col } : null, prog: +prog.toFixed(4), lap, fin: this.myFin, crashed: G.state === 'crash' || G.state === 'replay' };
    if (live && root && this.race) { const q = (v) => Math.round(v * 100) / 100; P.pose = [q(root.position.x), q(root.position.y), q(root.position.z), q(root.rotation.y), q(root.rotation.x), q(root.rotation.z)]; P.v = q(c.speed()); P.vel = [q(c.vx), q(c.vz), q(c.w)]; }
    else P.pose = null;
    const racing = this.race && ['countdown', 'run', 'finish', 'crash'].includes(G.state);
    if (!racing && !force) {
      const key = JSON.stringify(P), now = performance.now();
      if (key === this.idleKey || now - (this.idleAt || 0) < 500) return;
      this.idleKey = key; this.idleAt = now;
    } else this.idleKey = null;
    this.sent = (this.sent || 0) + 1;
    this.r.presence(P).catch(() => { });
  },
  frame(dt) {
    if (!this.r) return;
    // my finish: a stage's finish line, or MP_LAPS laps on a circuit
    if (this.race && this.myFin == null && G.st && G.st.def && G.st.def.id === this.race.stage) {
      if (G.st.loop ? (G.lap || 0) >= MP_LAPS && G.state === 'run' : ['finish', 'results'].includes(G.state)) this.myFin = +(G.runTime + penTotal()).toFixed(2);
    }
    this.send();
    // other players' cars
    const mine = this.race, peers = this.r.peers();
    for (const p of peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}, show = mine && ps.race && ps.race.id === mine.id && Array.isArray(ps.pose) && G.st && G.st.def && G.st.def.id === mine.stage && G.state !== 'title';
      let R = this.remote.get(p.peer);
      if (!show) { if (R) { R.cm.root.visible = false; R.tag.hidden = true; if (R.arrow) R.arrow.hidden = true; } continue; }
      const car = CARS[ps.car] ? ps.car : 'cuneo';
      if (!R || R.car !== car) { this.dropRemote(p.peer); R = this.addRemote(p.peer, car); }
      const [x, y, z, yaw, rx, rz] = ps.pose.map(Number);
      if (![x, y, z, yaw].every(isFinite)) continue;
      // predict where the car is NOW: its last pose moved on by its velocity and yaw rate for as long as the update
      // has been travelling (time since it arrived, plus ~40 ms on the wire), then ease the drawn car onto that
      const v = +ps.v || 0, pr = this.predict(p, ps, x, z, yaw, v);
      const o = R.cm.root, k = 1 - Math.exp(-dt * 18), far = Math.hypot(o.position.x - pr.x, o.position.z - pr.z) > 8;
      o.visible = true;
      if (far || !R.placed) { o.position.set(pr.x, y, pr.z); o.rotation.set(rx || 0, pr.yaw, rz || 0, 'YXZ'); R.placed = true; }
      else { o.position.x += (pr.x - o.position.x) * k; o.position.y += (y - o.position.y) * k; o.position.z += (pr.z - o.position.z) * k; o.rotation.y += wrapA(pr.yaw - o.rotation.y) * k; o.rotation.x += ((rx || 0) - o.rotation.x) * k; o.rotation.z += ((rz || 0) - o.rotation.z) * k; }
      R.cm.wheels.forEach(w => { w.rotation.x += v / 0.34 * dt; });
      // ahead or behind me along the stage, in metres
      const gap = (+ps.prog - this.myProg()) * this.stageLen(), ahead = gap >= 0, colr = ahead ? '#e0533c' : '#3a8fd0';
      // a name tag over the car
      _mpv.set(o.position.x, o.position.y + 2.6, o.position.z).project(GFX.cam);
      const on = _mpv.z < 1 && Math.abs(_mpv.x) < 1.1 && Math.abs(_mpv.y) < 1.1;
      R.tag.hidden = !on; if (on) { R.tag.style.transform = `translate(${((_mpv.x + 1) / 2 * window.innerWidth).toFixed(0)}px,${((1 - _mpv.y) / 2 * window.innerHeight).toFixed(0)}px) translate(-50%,-100%)`; const t = String(ps.nick || 'Driver').slice(0, 18) + (ps.fin != null ? ' · ' + fmtTime(ps.fin) : ''); if (R.tag.textContent !== t) R.tag.textContent = t; R.tag.style.borderLeft = '3px solid ' + colr; }
      this.pointAt(R, on, ps, gap, colr);
    }
    if (mine && mine.col) this.collide(peers);
    // standings in the HUD and on the results card
    if (mine && G.st && G.st.def && G.st.def.id === mine.stage) {
      const rows = this.standings(peers);
      const me = rows.findIndex(r => r.me);
      if (['countdown', 'run', 'finish', 'crash'].includes(G.state) && rows.length > 1) setText('hudPos', `P${me + 1} / ${rows.length}`);
      this.renderBoard(rows);
    } else this.renderBoard(null);
  },
  predict(p, ps, x, z, yaw, v) {
    const age = Math.min(0.25, Math.max(0, (Date.now() - (p.updatedAt || Date.now())) / 1000) + 0.04);
    const vel = Array.isArray(ps.vel) ? ps.vel.map(Number) : [Math.sin(yaw) * v, Math.cos(yaw) * v, 0];
    return { x: x + (vel[0] || 0) * age, z: z + (vel[1] || 0) * age, yaw: yaw + (vel[2] || 0) * age, vx: vel[0] || 0, vz: vel[1] || 0 };
  },
  myProg() { const st = G.st; return st.loop ? (G.progIdx - st.startIdx) / (st.N - 1) : (G.progIdx - st.startIdx) / Math.max(1, st.finishIdx - st.startIdx); },
  stageLen() { const st = G.st; return (st.loop ? st.N - 1 : st.finishIdx - st.startIdx) * DS; },
  // an arrow at the screen edge toward a player who is off screen: orange if they're ahead of me, blue if behind
  pointAt(R, onScreen, ps, gap, colr) {
    if (!R.arrow) {
      R.arrow = document.createElement('div'); R.arrow.className = 'mparrow';
      R.arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12 L19 4 L14 12 L19 20 Z"/></svg><span></span>';
      $('ui').appendChild(R.arrow);
    }
    const A = R.arrow, show = !onScreen && ['countdown', 'run', 'finish', 'crash'].includes(G.state);
    A.hidden = !show; if (!show) return;
    // direction from the screen centre; a point behind the camera projects mirrored, so flip it
    _mpv.copy(R.cm.root.position).project(GFX.cam);
    let dx = _mpv.x, dy = _mpv.y; if (_mpv.z > 1) { dx = -dx; dy = -dy; }
    const W = window.innerWidth, H = window.innerHeight, m = 56, ax = W / 2 - m, ay = H / 2 - m;
    const sx = dx * W / 2, sy = -dy * H / 2, sc = Math.min(ax / Math.max(1e-3, Math.abs(sx)), ay / Math.max(1e-3, Math.abs(sy)));
    const px = W / 2 + sx * sc, py = H / 2 + sy * sc, ang = Math.atan2(sy, sx);
    A.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px)`;
    const svg = A.firstChild; svg.style.transform = `rotate(${(ang + Math.PI).toFixed(3)}rad)`; svg.style.fill = colr;
    const label = `${String(ps.nick || 'Driver').slice(0, 14)} · ${Math.round(Math.abs(gap))} m ${gap >= 0 ? 'ahead' : 'behind'}`;
    if (A.lastChild.textContent !== label) A.lastChild.textContent = label;
    A.lastChild.style.color = colr;
  },
  // my preference for races I start (the race itself carries the setting everyone uses)
  colPref() { return store.get('qg:mpCol', true) !== false; },
  /* Collisions with other players: my car bounces off where each other car is now, extrapolated from its last update
     by its speed and heading (updates are ~70 ms old). Only my own car moves here: every player's game resolves its
     own half of the hit, so both feel it. Same maths as the AI rivals (g2_rivals carsCollide). */
  collide(peers) {
    const A = G.car; if (G.state !== 'run' || A.tumble || !G.st) return;
    const now = Date.now(), sa = Math.sin(A.yaw), ca = Math.cos(A.yaw), M = CARP.m * TUNE.v.massMul, I = CARP.I * TUNE.v.massMul;
    let worst = 0;
    for (const p of peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}; if (!(ps.race && ps.race.id === this.race.id && Array.isArray(ps.pose) && ps.s === 'run')) continue;
      const [x, y, z, yaw] = ps.pose.map(Number), v = +ps.v || 0; if (![x, y, z, yaw].every(isFinite)) continue;
      const pr = this.predict(p, ps, x, z, yaw, v), bvx = pr.vx, bvz = pr.vz, bx0 = pr.x, bz0 = pr.z;
      if ((A.x - bx0) ** 2 + (A.z - bz0) ** 2 > 25 || Math.abs(A.y - y) > 1.5) continue;
      const sb = Math.sin(yaw), cb = Math.cos(yaw);
      for (const oa of CC_OFF) for (const ob of CC_OFF) {
        const ax = A.x + sa * oa, az = A.z + ca * oa, bx = bx0 + sb * ob, bz = bz0 + cb * ob;
        let dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz); const pen = 2 * CC_R - d; if (pen <= 0) continue;
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const nx = dx / d, nz = dz / d;
        A.x += nx * pen * 0.5; A.z += nz * pen * 0.5; // my half of the separation
        const px = (ax + bx) / 2, pz = (az + bz) / 2, rxa = px - A.x, rza = pz - A.z;
        const vax = A.vx + A.w * rza, vaz = A.vz - A.w * rxa, vn = (vax - bvx) * nx + (vaz - bvz) * nz;
        if (vn >= 0) continue;
        const ka = rza * nx - rxa * nz, j = -(1 + CC_E) * vn / (2 / M + ka * ka / I);
        A.vx += j * nx / M; A.vz += j * nz / M; A.w += j * ka / I;
        const tx = -nz, tz = nx, vt = (vax - bvx) * tx + (vaz - bvz) * tz, f = vt * 0.04; A.vx -= tx * f; A.vz -= tz * f;
        worst = Math.max(worst, -vn);
      }
    }
    // contact with another player bumps, shakes and crunches but never crashes you: nobody can knock a friend out
    if (worst > 0.8) { if (G.time - (this.hitT || -9) > 0.25) { this.hitT = G.time; AU.carHit(worst); } G.shake = Math.max(G.shake, Math.min(worst, 14) * 0.04); }
  },
  standings(peers) {
    const mine = this.race, rows = [];
    for (const p of peers) {
      const ps = p.presence || {}; if (!(ps.race && ps.race.id === mine.id)) continue;
      const me = p.sameTab, fin = me ? this.myFin : (typeof ps.fin === 'number' ? ps.fin : null);
      const lap = me ? (G.lap || 0) : (+ps.lap || 0), prog = me ? (G.st.loop ? (G.progIdx - G.st.startIdx) / (G.st.N - 1) : (G.progIdx - G.st.startIdx) / Math.max(1, G.st.finishIdx - G.st.startIdx)) : (+ps.prog || 0);
      rows.push({ me, nick: me ? this.nick : String(ps.nick || 'Driver').slice(0, 18), fin, prog, out: me ? G.state === 'crash' || G.state === 'replay' : !!ps.crashed });
    }
    if (!rows.some(r => r.me)) rows.push({ me: true, nick: this.nick, fin: this.myFin, prog: 0 });
    rows.sort((a, b) => (a.fin == null) - (b.fin == null) || (a.fin != null ? a.fin - b.fin : b.prog - a.prog));
    return rows;
  },
  /* ---------- other players' cars ---------- */
  addRemote(peer, car) {
    const cm = buildCarFor(car); cm.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); GFX.scene.add(cm.root);
    const tag = document.createElement('div'); tag.className = 'mptag'; tag.hidden = true; $('ui').appendChild(tag);
    const R = { cm, car, tag, placed: false }; this.remote.set(peer, R); return R;
  },
  dropRemote(peer) {
    const R = this.remote.get(peer); if (!R) return;
    GFX.scene.remove(R.cm.root); R.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
    R.tag.remove(); if (R.arrow) R.arrow.remove(); this.remote.delete(peer);
  },
  clearRemote() { for (const k of [...this.remote.keys()]) this.dropRemote(k); this.renderBoard(null); },
  /* ---------- UI: a block on the title screen, a board during and after a race ---------- */
  buildUI() {
    const css = document.createElement('style');
    css.textContent = `.mpbox{border-top:1px solid var(--hair);padding-top:12px;display:flex;flex-direction:column;gap:8px}
.mprow{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap}
.mpbox input{font:inherit;font-family:var(--f-mono);font-size:13px;color:var(--ink);background:transparent;border:0;border-bottom:1px solid var(--hair);padding:3px 0;width:9.5em}
.mppeers{font-size:12.5px;color:var(--ink-2);line-height:1.6}.mppeers b{font-weight:400;color:var(--ink)}
.mpnote{font-size:12px;color:var(--accent);min-height:1em}
.mptag{position:absolute;left:0;top:0;font-family:var(--f-mono);font-size:11px;color:var(--ink);background:var(--paper);padding:1px 6px;white-space:nowrap;pointer-events:none;z-index:3}
.mparrow{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;z-index:3;margin:-14px 0 0 -14px}
.mparrow svg{width:28px;height:28px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
.mparrow span{font-family:var(--f-mono);font-size:11px;background:var(--paper);padding:1px 6px;white-space:nowrap}
#mpBoard{position:absolute;left:max(28px,env(safe-area-inset-left,0px));top:calc(max(22px,env(safe-area-inset-top,0px)) + 96px);font-family:var(--f-mono);font-size:12px;color:var(--ink);background:var(--paper);padding:6px 10px;z-index:3;pointer-events:none;line-height:1.55;min-width:11em}
#mpBoard .me{color:var(--accent)}
.res #mpRes{margin-top:10px;font-family:var(--f-mono);font-size:12.5px;line-height:1.6}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.className = 'mpbox'; box.id = 'mpBox';
    box.innerHTML = `<div class="kicker">Race online <span class="hint">experimental</span></div>
<div class="mprow"><span class="hint">Name</span><input id="mpNick" maxlength="18" autocomplete="off" aria-label="Your name in online races"><span class="hint">Room</span><input id="mpCode" maxlength="40" autocomplete="off" aria-label="Room name"><button class="linkbtn" id="mpJoin"></button></div>
<div class="mppeers" id="mpPeers"></div><div class="mprow"><button class="linkbtn" id="mpFix" hidden></button></div><div class="mprow"><button class="linkbtn" id="mpStart">Start race for everyone</button><button class="linkbtn" id="mpCol" title="Whether cars in the race bump into each other. The player who starts the race decides."></button></div><div class="mpnote" id="mpNote"></div>`;
    const anchor = document.querySelector('.tdetail .startrow'); anchor.parentNode.insertBefore(box, anchor);
    const board = document.createElement('div'); board.id = 'mpBoard'; board.hidden = true; $('ui').appendChild(board);
    const res = document.createElement('div'); res.id = 'mpRes'; res.hidden = true; $('resDelta').parentNode.insertBefore(res, $('resDelta').nextSibling);
    $('mpNick').value = this.nick; $('mpCode').value = this.code;
    $('mpNick').onchange = () => { this.nick = $('mpNick').value.trim().slice(0, 18) || this.nick; $('mpNick').value = this.nick; store.set('qg:nick', this.nick); this.send(true); };
    $('mpJoin').onclick = () => { if (!this.lobby) return; if (this.r) this.leave(); else this.join($('mpCode').value); };
    $('mpCode').addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.stopPropagation(); this.join($('mpCode').value); } });
    $('mpStart').onclick = () => this.start();
    $('mpCol').onclick = () => { store.set('qg:mpCol', !this.colPref()); this.renderUI(); };
    $('mpFix').onclick = () => this.fixPermission();
  },
  note(t) { this.noteT = t; if ($('mpNote')) $('mpNote').textContent = t; clearTimeout(this.noteTm); this.noteTm = setTimeout(() => { if ($('mpNote')) $('mpNote').textContent = ''; }, 5000); },
  renderUI() {
    if (!$('mpBox')) return;
    const blocked = this.status === 'blocked' || this.status === 'checking';
    $('mpNick').parentNode.hidden = blocked; $('mpStart').parentNode.hidden = blocked; $('mpFix').hidden = true;
    if (blocked) {
      const why = { checking: 'Checking whether online races work here…', prompt: 'Online races need your permission on this page.', denied: 'Online races are switched off for this page in your permissions.', unavailable: 'Online races aren’t available in this view (room: unavailable). This depends on the account and app opening the page, not on the game.' };
      $('mpPeers').textContent = why[this.status === 'checking' ? 'checking' : this.permState] || why.unavailable;
      if (this.status === 'blocked' && (this.permState === 'prompt' || this.permState === 'denied')) { $('mpFix').hidden = false; $('mpFix').textContent = this.permState === 'prompt' ? 'Enable online races' : 'Open permissions'; }
      return;
    }
    $('mpJoin').textContent = this.r ? 'Leave' : this.status === 'joining' ? 'Joining…' : 'Join';
    $('mpStart').hidden = !this.r; $('mpCol').hidden = !this.r; $('mpCode').disabled = !!this.r;
    $('mpCol').textContent = 'Collisions: ' + (this.colPref() ? 'on' : 'off');
    const pe = $('mpPeers'); pe.textContent = '';
    if (!this.r) { pe.textContent = 'Share a room name with friends who can open this page, join it, then one of you starts the race.'; return; }
    const others = this.r.peers().filter(p => !p.sameTab);
    const head = document.createElement('div'); head.textContent = `In ${this.code}${this.connected === false ? ' · reconnecting…' : ''} · ${others.length ? others.length + ' other' + (others.length > 1 ? 's' : '') : 'nobody else yet'}`; pe.appendChild(head);
    for (const p of others) {
      const ps = p.presence || {}, d = document.createElement('div'), b = document.createElement('b');
      b.textContent = String(ps.nick || 'Driver').slice(0, 18); d.appendChild(b);
      const stg = ps.race && STAGE_BY_ID[ps.race.stage] ? STAGE_BY_ID[ps.race.stage].name : '', car = CARS[ps.car] ? CARS[ps.car].name : '';
      d.appendChild(document.createTextNode(` · ${car}${ps.s && ps.s !== 'title' ? ' · racing ' + stg : ' · in the menu'}${p.guest ? ' · guest' : ''}`)); pe.appendChild(d);
    }
  },
  renderBoard(rows) {
    const b = $('mpBoard'), res = $('mpRes'); if (!b) return;
    const show = rows && rows.length > 1 && ['countdown', 'run', 'finish', 'crash'].includes(G.state);
    b.hidden = !show; res.hidden = !(rows && rows.length > 1 && G.state === 'results');
    if (!rows || rows.length < 2) return;
    const key = rows.map(r => r.nick + (r.fin ?? '') + r.out + (r.prog * 50 | 0)).join('|'); if (key === this.boardKey) return; this.boardKey = key;
    for (const el of [b, res]) {
      el.textContent = '';
      rows.forEach((r, i) => { const d = document.createElement('div'); if (r.me) d.className = 'me'; d.textContent = `${i + 1}. ${r.nick}${r.fin != null ? '  ' + fmtTime(r.fin) : r.out ? '  out' : ''}`; el.appendChild(d); });
    }
  },
};
const _mpv = new THREE.Vector3();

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
          presence(patch) { for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; } if (!pend) pend = setTimeout(flush, 20); /* ~50 updates a second */ return Promise.resolve(); },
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
const MP_LAPS = 3;
const MP_COLORS = ['#e0533c', '#2f7fd0', '#3aa36b', '#c9a24f', '#9b59b6', '#1fa2a8', '#d0457e', '#7a6a5e']; // a race on a circuit is this many laps
const _mpRed = new THREE.Color('#ff6a3a');
const MP = {
  fx: [], strikeSeen: new Map(), own: null, wrecks: [],
  lobby: null, r: null, code: '', nick: '', race: null, seen: new Map(), remote: new Map(), myFin: null, status: 'off', ui: null,
  async init() {
    if (!MP_ENABLED) return;
    // two homes: inside the Claude artifact (its `room` capability) or on the hosted website (our own server)
    const artifact = !!(window.claude && window.claude.use), site = !artifact && await mpHosted();
    if (!artifact && !site) return;
    this.nick = String(store.get('qg:nick', '') || 'Driver ' + (10 + Math.floor(Math.random() * 90))).slice(0, 18);
    this.code = String(store.get('qg:roomCode', '') || ('rally-' + Math.random().toString(36).slice(2, 6)));
    this.buildUI(); this.status = 'checking'; this.renderUI();
    const inv = new URLSearchParams(location.search).get('room');
    if (inv) { this.code = inv.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40) || this.code; store.set('qg:roomCode', this.code); $('mpCode').value = this.code; if (G.sel.tab !== 'multi') { G.sel.tab = 'multi'; saveSel(); renderTitle(); } }
    if (site) { this.lobby = wsLobby(); this.status = 'ready'; this.renderUI(); if (inv) this.join(this.code); return; }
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
    const r = this.r; this.r = null; this.race = null; this.clearRemote(); this.restoreOwn();
    try { this.offPeers && this.offPeers(); this.offConn && this.offConn(); await (r && r.leave()); } catch (e) { }
    this.status = 'ready'; this.renderUI();
  },
  // a new race: a fresh id in my presence; the others start when they see it
  start() {
    if (!this.r) return;
    const def = stageDef(); if (def && def.maxPlayers && this.r.peers().length > def.maxPlayers) return; // a stage with a few places only (a helicopter start)
    this.restoreOwn(); // a host races on their own settings
    this.begin({ id: Date.now(), stage: G.sel.stageId === 'random' ? STAGES[0].id : G.sel.stageId, col: this.colPref(), phys: this.physDiff() }, true);
  },
  begin(race, mine) {
    this.race = race; this.myFin = null; this.clearWrecks();
    G.sel.tab = 'multi'; // online races ignore the campaign: they live in the Multiplayer tab
    if (!mine) this.useHost(race.phys);
    if (G.sel.stageId !== race.stage) { G.sel.stageId = race.stage; saveSel(); }
    if (G.opts.race !== 'solo') { G.sel.race = 'solo'; G.opts.race = 'solo'; } // AI rivals off: the rivals are people now
    if (!$('carsel').hidden) closeCarSel(); if (!$('settings').hidden) closeSettings();
    newStage(); renderTitle(); startCountdown(); this.gridPlace();
    this.send(true);
    const nPhys = race.phys ? Object.keys(race.phys).length : 0;
    if (!mine) showMsg('Race started by ' + this.nickOf(race.by) + (race.col ? ' · collisions on' : ' · no collisions') + (nPhys ? ` · their physics (${nPhys} changed)` : ''), 2.6);
  },
  onPeers(ch) {
    for (const p of ch.peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}, race = ps.race;
      // follow a race only when a peer STARTS one while I can see them (not one already running when I arrive)
      const prev = this.seen.get(p.peer);
      if (race && typeof race.id === 'number' && STAGE_BY_ID[race.stage] && prev !== undefined && prev !== race.id && (!this.race || race.id > this.race.id)) this.begin({ id: race.id, stage: race.stage, col: !!race.col, phys: race.phys && typeof race.phys === 'object' ? race.phys : null, by: p.peer });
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
    const P = { nick: this.nick, car: G.carKey, skin: CAMP.skinOf(G.carKey), s: G.state, race: this.race ? { id: this.race.id, stage: this.race.stage, col: !!this.race.col, phys: this.race.phys || null } : null, prog: +prog.toFixed(4), lap, fin: this.myFin, crashed: G.state === 'crash' || G.state === 'replay', jd: G.jumpDist != null ? +G.jumpDist.toFixed(1) : null }; // jd: a ski jump's distance (c4_alpine)
    const q = (v) => Math.round(v * 100) / 100;
    if (live && root && this.race) { P.pose = [q(root.position.x), q(root.position.y), q(root.position.z), q(root.rotation.y), q(root.rotation.x), q(root.rotation.z)]; P.v = q(c.speed()); P.vel = [q(c.vx), q(c.vz), q(c.w)]; this.lastPose = P.pose; }
    else if (G.state === 'replay' && this.race && this.lastPose) { P.pose = this.lastPose; P.v = 0; P.vel = [0, 0, 0]; } // my replay plays only for me: the others keep seeing the wreck
    else P.pose = null;
    // my crash, so the others can dent my car and throw the same parts (the debris comes from the seed)
    if (G.state === 'crash' && G.crash && G.crash.dmg && this.crashFor !== G.crash) { this.crashFor = G.crash; this.crashN = (this.crashN || 0) + 1; const d = G.crash.dmg; this.crashInfo = { n: this.crashN, dx: q(d.dx), dz: q(d.dz), sev: q(d.sev), roll: d.roll, seed: d.seed, vx: q(d.vx), vz: q(d.vz), imp: q(G.crash.imp), mat: G.crash.mat || null }; }
    P.crash = this.race && (G.state === 'crash' || G.state === 'replay') ? this.crashInfo : null;
    // my crane, while it lifts me back onto the road: where it stands and how far into the lift it is
    const L = G.lift; P.lift = L && this.race ? [q(L.base.x), q(L.base.y), q(L.base.z), q(L.base.ry), q(L.top), q(L.t)] : null;
    P.strike = this.strikeOut && G.time - this.strikeAt < 4 ? this.strikeOut : null;
    P.drop = this.dropOut && G.time - this.dropAt < 4 ? this.dropOut : null; // B: my last drop from the sky (g4_extras DROP)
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
    if (this.own && G.state === 'title') this.restoreOwn(); // back in the menu: my own physics again
    if (this.wrecks.length && G.state === 'title') this.clearWrecks();
    this.strikes(dt); this.drops();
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
      if (!show) { if (R) { R.cm.root.visible = false; R.tag.hidden = true; if (R.crane) R.crane.g.visible = false; } continue; }
      const car = CARS[ps.car] ? ps.car : 'cuneo';
      const skin = SKINS[ps.skin] ? ps.skin : 'factory'; // their paint job, as they see it
      if (!R || R.car !== car || R.skin !== skin) { this.dropRemote(p.peer); R = this.addRemote(p.peer, car, skin); }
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
      // their crash: dent the car and throw the same parts they see (same seed), once per crash; repaired when they restart
      const cr = ps.crash;
      if (cr && typeof cr.n === 'number' && cr.n !== R.crashN) {
        R.crashN = cr.n; o.updateMatrixWorld(true);
        const info = { dx: +cr.dx || 0, dz: +cr.dz || 1, sev: clamp(+cr.sev || 0.3, 0.15, 1), roll: cr.roll || 1, seed: cr.seed | 0, vx: +cr.vx || 0, vz: +cr.vz || 0 };
        DAMAGE.apply(R.cm, info, 1); DAMAGE.shatter(R.cm, info, { x: info.vx, z: info.vz }, GFX.scene);
        if (Math.hypot(o.position.x - G.car.x, o.position.z - G.car.z) < 120) AU.crash(+cr.imp || 15, info.sev, IMPACT_MAT[cr.mat] ? cr.mat : null);
        popup(String(ps.nick || 'Driver').slice(0, 18) + ' crashed');
      } else if (!cr && R.crashN != null) R = this.respawn(p.peer, R);
      DAMAGE.update(R.cm, dt, G.st);
      // their crane: same spot, hook on the car as I draw it; the lift time runs on from their last update
      const lf = Array.isArray(ps.lift) && ps.lift.length === 6 && ps.lift.every(n => isFinite(+n)) ? ps.lift.map(Number) : null;
      if (lf) {
        if (!R.crane) R.crane = CRANE.build();
        CRANE.place(R.crane, { x: lf[0], y: lf[1], z: lf[2], ry: lf[3] });
        CRANE.draw(R.crane, Math.min(CRANE_T, lf[5] + (Date.now() - p.updatedAt) / 1000), lf[4], o.position);
      } else if (R.crane && R.crane.g.visible) R.crane.g.visible = false;
      const colr = this.colorOf(p.peer);
      // a name tag over the car
      _mpv.set(o.position.x, o.position.y + 2.6, o.position.z).project(GFX.cam);
      const on = _mpv.z < 1 && Math.abs(_mpv.x) < 1.1 && Math.abs(_mpv.y) < 1.1;
      R.tag.hidden = !on; if (on) { R.tag.style.transform = `translate(${((_mpv.x + 1) / 2 * window.innerWidth).toFixed(0)}px,${((1 - _mpv.y) / 2 * window.innerHeight).toFixed(0)}px) translate(-50%,-100%)`; const t = String(ps.nick || 'Driver').slice(0, 18) + (ps.fin != null ? ' · ' + fmtTime(ps.fin) : ''); if (R.tag.textContent !== t) R.tag.textContent = t; R.tag.style.borderLeft = '3px solid ' + colr; }
    }
    if (mine && mine.col) this.collide(peers);
    this.renderDots(peers);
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
  // one colour per player, the same on every screen: players sorted by their room id take the palette in order
  colorOf(peer) {
    const ids = this.r ? this.r.peers().map(p => p.peer).sort() : [peer], i = Math.max(0, ids.indexOf(peer));
    return MP_COLORS[i % MP_COLORS.length];
  },
  // the progress bar at the bottom: a dot per player in the race, in their colour, mine with a ring
  renderDots(peers) {
    const track = document.querySelector('.progress .track'); if (!track) return;
    let box = $('mpDots'); if (!box) { box = document.createElement('div'); box.id = 'mpDots'; track.appendChild(box); }
    const mine = this.race, racing = mine && G.st && G.st.def && G.st.def.id === mine.stage && ['countdown', 'run', 'finish', 'crash'].includes(G.state);
    box.hidden = !racing; if (!racing) return;
    const seen = new Set();
    for (const p of peers) {
      const ps = p.presence || {}; if (!(ps.race && ps.race.id === mine.id)) continue;
      let f = p.sameTab ? this.myProg() : +ps.prog || 0; if (G.st.loop) f -= Math.floor(f); f = clamp(f, 0, 1);
      let d = box.querySelector(`[data-peer="${CSS.escape(p.peer)}"]`);
      if (!d) { d = document.createElement('i'); d.dataset.peer = p.peer; d.appendChild(document.createElement('b')); box.appendChild(d); }
      d.className = p.sameTab ? 'me' : ''; d.style.left = (f * 100).toFixed(2) + '%'; d.style.background = this.colorOf(p.peer);
      const nm = p.sameTab ? this.nick : String(ps.nick || 'Driver'); if (d.firstChild.textContent !== nm.slice(0, 10)) d.firstChild.textContent = nm.slice(0, 10);
      d.firstChild.style.color = this.colorOf(p.peer); seen.add(p.peer);
    }
    for (const d of [...box.children]) if (!seen.has(d.dataset.peer)) d.remove();
  },
  // side by side on the grid, two abreast, 8 m between rows; the order is the sorted room ids, so every screen agrees
  gridPlace() {
    const st = G.st, peers = this.r.peers(), ids = peers.map(p => p.peer).sort(), meP = peers.find(p => p.sameTab);
    const slot = Math.max(0, ids.indexOf(meP ? meP.peer : '')), row = slot >> 1, side = slot % 2 ? -1 : 1, lat = Math.min(st.half * 0.5, 2.3);
    placeCarAt(st.startIdx - 3 - row * 4);
    const c = G.car, Lx = Math.cos(c.yaw), Lz = -Math.sin(c.yaw);
    c.x += Lx * side * lat; c.z += Lz * side * lat; c.lastGy = st.heightAt(c.x, c.z, c.hint); c.y = c.lastGy;
    if (heliStartOf(st)) heliHang(c, st, HELI_ORDER[slot % 5]); // a helicopter start: five places, the middle ones first
    G.prev = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; G.camT.set(c.x, c.y, c.z);
  },
  /* Host physics: a race carries the starter's Physics and Car settings (only those that differ from the defaults).
     Everyone else races on them; their own come back when they return to the menu or leave the room. */
  physIds() { return TUNE_DEFS.filter(d => d.tab === 'physics' || d.tab === 'car').map(d => d.id); },
  physDiff() { const o = {}; for (const id of this.physIds()) if (TUNE.v[id] !== TUNE_BY_ID[id].def) o[id] = TUNE.v[id]; return Object.keys(o).length ? o : null; },
  useHost(phys) {
    const ids = this.physIds();
    if (!this.own) { this.own = {}; for (const id of ids) this.own[id] = TUNE.v[id]; }
    for (const id of ids) TUNE.set(id, phys && phys[id] != null ? phys[id] : TUNE_BY_ID[id].def, true); // set() clamps to each slider's range
  },
  restoreOwn() {
    if (!this.own) return;
    for (const id in this.own) TUNE.set(id, this.own[id], true);
    this.own = null; TUNE.save();
  },
  /* Developer cheat: Ctrl+P during an online race calls an orbital strike on the nearest other player. The strike travels
     in my presence ({ n, t: their room id }); every screen draws the beam, and the target's own game crashes its car. */
  strikeKey() {
    if (!this.r || !this.race || !['countdown', 'run', 'finish', 'crash'].includes(G.state)) return false;
    let best = null, bd = 1e9;
    for (const [peer, R] of this.remote) { if (!R.cm.root.visible) continue; const d = Math.hypot(R.cm.root.position.x - G.car.x, R.cm.root.position.z - G.car.z); if (d < bd) { bd = d; best = peer; } }
    if (!best) { showMsg('No one to strike', 1.2); return true; }
    if (G.time - (this.strikeAt || -9) < 3) return true; // the satellite needs to recharge
    this.strikeAt = G.time; this.strikeN = (this.strikeN || 0) + 1; this.strikeOut = { n: this.strikeN, t: best };
    this.fire(this.remote.get(best).cm.root.position); this.send(true);
    return true;
  },
  // B: a drop from the sky travels in my presence ({ n, s: the stage, x, z, yaw }); everyone on that stage sees it land
  dropSend(x, z, yaw) {
    if (!this.r || !G.st || !G.st.def) return;
    this.dropAt = G.time; this.dropN = (this.dropN || 0) + 1; this.dropOut = { n: this.dropN, s: G.st.def.id, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 1000) / 1000 }; this.send(true);
  },
  drops() {
    const seen = this.dropSeen || (this.dropSeen = new Map());
    for (const p of this.r.peers()) {
      if (p.sameTab) continue;
      const d = (p.presence || {}).drop, n = d && typeof d.n === 'number' ? d.n : null, was = seen.get(p.peer);
      if (was === undefined) { seen.set(p.peer, n); continue; } // don't replay old drops on arrival
      if (n == null || n === was) continue;
      seen.set(p.peer, n);
      if (G.st && G.st.def && d.s === G.st.def.id && isFinite(+d.x) && isFinite(+d.z)) DROP.spawn(+d.x, +d.z, +d.yaw || 0);
    }
  },
  strikes(dt) {
    const meP = this.r.peers().find(p => p.sameTab), me = meP ? meP.peer : null;
    for (const p of this.r.peers()) {
      if (p.sameTab) continue;
      const st = (p.presence || {}).strike, n = st && typeof st.n === 'number' ? st.n : null, seen = this.strikeSeen.get(p.peer);
      if (seen === undefined) { this.strikeSeen.set(p.peer, n); continue; } // don't replay old strikes on arrival
      if (n == null || n === seen) continue;
      this.strikeSeen.set(p.peer, n);
      if (st.t === me) { // it's me
        this.fire(G.car); showMsg('Orbital strike from ' + this.nickOf(p.peer), 2.5);
        if (G.state === 'run') setTimeout(() => { if (G.state === 'run') { G.car.vy = 7; G.car.lastHit = null; crash(38); } }, 300);
      } else { const R = this.remote.get(st.t); if (R && R.cm.root.visible) this.fire(R.cm.root.position); }
    }
    // the beams
    for (const f of this.fx.slice()) {
      f.t += dt; const u = f.t / 1.5;
      if (u >= 1) { GFX.scene.remove(f.g); f.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.fx.splice(this.fx.indexOf(f), 1); continue; }
      const k = u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82, w = u < 0.18 ? 0.25 + u * 4 : 1 + (u - 0.18) * 0.6;
      f.core.scale.set(w, 1, w); f.glow.scale.set(w * 1.4, 1, w * 1.4); f.core.material.opacity = 0.95 * k; f.glow.material.opacity = 0.35 * k;
      f.ring.scale.setScalar(1 + u * 9); f.ring.material.opacity = 0.8 * (1 - u); f.pool.material.opacity = 0.4 * k;
      if (!f.boom && f.follow) { f.x = f.follow.x; f.y = f.follow.y; f.z = f.follow.z; f.g.position.set(f.x, f.y, f.z); } // it locks on until it hits
      if (u > 0.18 && !f.boom) { f.boom = true; G.shake = Math.max(G.shake, Math.hypot(f.x - G.car.x, f.z - G.car.z) < 60 ? 0.9 : 0.25); for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, s = 2 + Math.random() * 9; emitDust(f.x, f.y + 0.3, f.z, Math.cos(a) * s, 1.5 + Math.random() * 5, Math.sin(a) * s, 1.2, 6, 1.6, 0.5, _mpRed); } }
    }
  },
  flash() {
    let el = $('mpFlash'); if (!el) { el = document.createElement('div'); el.id = 'mpFlash'; el.style.cssText = 'position:fixed;inset:0;background:#ff2a10;pointer-events:none;z-index:8;opacity:0'; document.body.appendChild(el); }
    el.style.transition = 'none'; el.style.opacity = '0.5'; void el.offsetWidth; el.style.transition = 'opacity 1s ease-out'; el.style.opacity = '0';
  },
  fire(pos) {
    const x = pos.x, y = pos.y, z = pos.z, g = new THREE.Group(), H = 400;
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, H, 12, 1, true), mat('#ff2a1a', 0)); core.position.y = H / 2;
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, H, 16, 1, true), mat('#ff5a3a', 0)); glow.position.y = H / 2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.9, 32), mat('#ff3a24', 0.8)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15;
    // no light: adding one makes three.js recompile every material, which froze the target's game
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 32), mat('#ff2a10', 0)); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.1;
    g.add(core, glow, ring, pool); g.position.set(x, y, z); GFX.scene.add(g);
    this.fx.push({ g, core, glow, ring, pool, t: 0, x, y, z, boom: false, follow: pos });
    if (pos === G.car) this.flash();
    if (AU.laser) AU.laser(clamp(1 - Math.hypot(x - G.car.x, z - G.car.z) / 300, 0.25, 1));
  },
  // my preference for races I start (the race itself carries the setting everyone uses)
  colPref() { return store.get('qg:mpCol', true) !== false; },
  /* Collisions with other players: my car bounces off where each other car is now, extrapolated from its last update
     by its speed and heading (updates are ~70 ms old). Only my own car moves here: every player's game resolves its
     own half of the hit, so both feel it. Same maths as the AI rivals (g2_rivals carsCollide). */
  collide(peers) {
    const A = G.car; if (G.state !== 'run' || A.tumble || G.lift || !G.st) return;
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
  addRemote(peer, car, skin = 'factory') {
    const cm = buildCarFor(car, CAMP.colorsOf(car, skin)); cm.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); GFX.scene.add(cm.root);
    const tag = document.createElement('div'); tag.className = 'mptag'; tag.hidden = true; $('ui').appendChild(tag);
    const R = { cm, car, skin, tag, placed: false }; this.remote.set(peer, R); return R;
  },
  dropRemote(peer) {
    const R = this.remote.get(peer); if (!R) return;
    if (R.crane) CRANE.drop(R.crane);
    DAMAGE.restore(R.cm); // puts flying parts back on the car so they are removed with it
    GFX.scene.remove(R.cm.root); R.cm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
    R.tag.remove(); this.remote.delete(peer);
  },
  clearRemote() { for (const k of [...this.remote.keys()]) this.dropRemote(k); this.clearWrecks(); this.renderBoard(null); },
  /* After a crash the player comes back on a repaired car. The parts that flew off stay where they landed for the
     rest of the race, so whoever comes past later still sees what happened. */
  respawn(peer, R) {
    const d = R.cm.dmg, keep = d.debris.map(b => b.o).concat(d.extra);
    d.debris = []; d.extra = []; this.wrecks.push(...keep); // these now belong to the road, not the car
    GFX.scene.remove(R.cm.root); R.cm.root.traverse(o => { if (o.geometry && !keep.includes(o)) o.geometry.dispose(); });
    R.tag.remove(); this.remote.delete(peer); if (R.crane) CRANE.drop(R.crane);
    const N = this.addRemote(peer, R.car, R.skin); N.crashN = null; return N;
  },
  clearWrecks() { for (const o of this.wrecks) { if (o.parent) o.parent.remove(o); if (o.geometry && o.geometry !== DAMAGE.shardGeo) o.geometry.dispose(); } this.wrecks = []; },
  /* ---------- UI: a block on the title screen, a board during and after a race ---------- */
  buildUI() {
    const css = document.createElement('style');
    css.textContent = `.mpbox{border:1px solid var(--hair);background:var(--paper);padding:12px 14px;margin:0 0 12px;display:flex;flex-direction:column;gap:9px}
.mphead{display:flex;align-items:center;gap:8px}.mpstat{font-family:var(--f-mono);font-size:12px;color:var(--ink-2);margin-left:auto}
.mpdot{width:9px;height:9px;border-radius:50%;background:#b8b3a8;display:inline-block}.mpdot.on{background:#3aa36b;box-shadow:0 0 0 3px rgba(58,163,107,.18)}.mpdot.wait{background:#e3b23c}
.mprow{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.mpfield{display:flex;gap:10px;align-items:baseline}.mpfield .hint{width:5.6em;flex:none}
.mpbox input{font:inherit;font-family:var(--f-mono);font-size:13px;color:var(--ink);background:transparent;border:0;border-bottom:1px solid var(--hair);padding:3px 0;flex:1;min-width:0}
.mpbox input:disabled{color:var(--ink-2);border-color:transparent}
.mpjoin{padding:7px 14px;font-size:11px}
.mppeers{font-size:12.5px;color:var(--ink-2);line-height:1.5;display:flex;flex-direction:column;gap:4px}
.mpcount{font-size:10.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--ink-3)}
.mpp{display:grid;grid-template-columns:12px auto 1fr;gap:0 8px;align-items:baseline}.mpp b{font-weight:400;color:var(--ink)}.mpp.me b{color:var(--accent)}
.mpp .mpc{width:9px;height:9px;border-radius:50%;align-self:center}.mpp .mpcar{color:var(--ink-3);font-size:11.5px;text-align:right}.mpp .mpdo{grid-column:2/4;font-size:11.5px;color:var(--ink-2)}
.mprace{border-top:1px solid var(--hair);padding-top:12px;display:flex;flex-direction:column;gap:10px}
.mprace .choices{display:flex;gap:4px 14px;align-items:baseline}
.mpnote{font-size:12px;color:var(--accent);min-height:1em}
.mptag{position:absolute;left:0;top:0;font-family:var(--f-mono);font-size:11px;color:var(--ink);background:var(--paper);padding:1px 6px;white-space:nowrap;pointer-events:none;z-index:3}
#mpDots{position:absolute;left:0;right:0;top:0;height:0}
#mpDots i{position:absolute;top:-5px;width:11px;height:11px;margin-left:-5.5px;border-radius:50%;box-shadow:0 0 0 1.5px var(--paper);transition:left .25s linear}
#mpDots i.me{width:13px;height:13px;margin-left:-6.5px;top:-6px;box-shadow:0 0 0 2px var(--paper),0 0 0 3px var(--ink)}
#mpDots i b{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);font:400 10px/1 var(--f-mono);white-space:nowrap;background:var(--paper);padding:1px 4px}
#mpBoard{position:absolute;left:max(28px,env(safe-area-inset-left,0px));top:calc(max(22px,env(safe-area-inset-top,0px)) + 96px);font-family:var(--f-mono);font-size:12px;color:var(--ink);background:var(--paper);padding:6px 10px;z-index:3;pointer-events:none;line-height:1.55;min-width:11em}
#mpBoard .me{color:var(--accent)}
.res #mpRes{margin-top:10px;font-family:var(--f-mono);font-size:12.5px;line-height:1.6}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.className = 'mpbox'; box.id = 'mpBox';
    // the lobby: its own card at the top of the Multiplayer tab's left column; the race box beside the stage details
    box.innerHTML = `<div class="mphead"><span class="mpdot" id="mpDot"></span><span class="kicker">Room</span><span class="mpstat" id="mpStat"></span></div>
<label class="mpfield"><span class="hint">Your name</span><input id="mpNick" maxlength="18" autocomplete="off" aria-label="Your name in online races"></label>
<div class="mpfield"><span class="hint">Room</span><input id="mpCode" maxlength="40" autocomplete="off" aria-label="Room name"><button class="linkbtn" id="mpNew" title="A fresh room name">New</button></div>
<div class="mprow"><button class="primary mpjoin" id="mpJoin"></button><button class="linkbtn" id="mpInvite" title="Copy a link that opens this game straight into the room">Copy invite link</button></div>
<div class="mppeers" id="mpPeers"></div><div class="mprow"><button class="linkbtn" id="mpFix" hidden></button></div><div class="mpnote" id="mpNote"></div>`;
    const tl = document.querySelector('.tlist'); tl.insertBefore(box, $('stageList'));
    const race = document.createElement('div'); race.className = 'mprace'; race.id = 'mpRace';
    race.innerHTML = `<div class="kicker">Race for everyone in the room</div>
<div class="choices" id="mpColGrp" role="group" aria-label="Collisions"><span class="hint">Cars collide</span><button class="choice" id="mpColOn">On</button><button class="choice" id="mpColOff">Off</button><button class="linkbtn" id="mpCol" hidden></button></div>
<div class="mprow"><button class="primary" id="mpStart">Start race for everyone</button><span class="hint" id="mpStartHint"></span></div>`;
    const anchor = document.querySelector('.tdetail .startrow'); anchor.parentNode.insertBefore(race, anchor);
    const board = document.createElement('div'); board.id = 'mpBoard'; board.hidden = true; $('ui').appendChild(board);
    const res = document.createElement('div'); res.id = 'mpRes'; res.hidden = true; $('resDelta').parentNode.insertBefore(res, $('resDelta').nextSibling);
    $('mpNick').value = this.nick; $('mpCode').value = this.code;
    $('mpNick').onchange = () => { this.nick = $('mpNick').value.trim().slice(0, 18) || this.nick; $('mpNick').value = this.nick; store.set('qg:nick', this.nick); this.send(true); this.renderUI(); };
    $('mpJoin').onclick = () => { if (!this.lobby) return; if (this.r) this.leave(); else this.join($('mpCode').value); };
    $('mpCode').addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.stopPropagation(); this.join($('mpCode').value); } });
    $('mpStart').onclick = () => this.start();
    $('mpCol').onclick = () => { store.set('qg:mpCol', !this.colPref()); this.renderUI(); };
    $('mpColOn').onclick = () => { store.set('qg:mpCol', true); this.renderUI(); }; $('mpColOff').onclick = () => { store.set('qg:mpCol', false); this.renderUI(); };
    $('mpNew').onclick = () => { if (this.r) return; this.code = 'rally-' + Math.random().toString(36).slice(2, 6); $('mpCode').value = this.code; store.set('qg:roomCode', this.code); };
    $('mpInvite').onclick = async () => {
      const code = String($('mpCode').value || this.code).toLowerCase().replace(/[^a-z0-9_.-]/g, ''), url = location.origin + location.pathname + '?room=' + encodeURIComponent(code);
      try { await navigator.clipboard.writeText(url); this.note('Invite link copied: send it to your friends.'); } catch (e) { this.note(url); }
    };
    $('mpFix').onclick = () => this.fixPermission();
  },
  note(t) { this.noteT = t; if ($('mpNote')) $('mpNote').textContent = t; clearTimeout(this.noteTm); this.noteTm = setTimeout(() => { if ($('mpNote')) $('mpNote').textContent = ''; }, 5000); },
  renderUI() {
    if (!$('mpBox')) return;
    const tab = G.sel.tab === 'multi', blocked = this.status === 'blocked' || this.status === 'checking', inRoom = !!this.r;
    $('mpBox').style.display = tab ? '' : 'none'; $('mpRace').style.display = tab && inRoom ? '' : 'none';
    if (tab) $('startBtn').textContent = inRoom ? 'Practice alone' : 'Start stage';
    for (const id of ['mpNick', 'mpCode']) $(id).parentNode.hidden = blocked;
    $('mpJoin').parentNode.hidden = blocked; $('mpFix').hidden = true;
    const dot = $('mpDot'), stat = $('mpStat');
    if (blocked) {
      const why = { checking: 'Checking whether online races work here…', prompt: 'Online races need your permission on this page.', denied: 'Online races are switched off for this page in your permissions.', unavailable: 'Online races aren’t available in this view.' };
      dot.className = 'mpdot'; stat.textContent = '';
      $('mpPeers').textContent = why[this.status === 'checking' ? 'checking' : this.permState] || why.unavailable;
      if (this.status === 'blocked' && (this.permState === 'prompt' || this.permState === 'denied')) { $('mpFix').hidden = false; $('mpFix').textContent = this.permState === 'prompt' ? 'Enable online races' : 'Open permissions'; }
      return;
    }
    const joining = this.status === 'joining', live = inRoom && this.connected !== false;
    dot.className = 'mpdot' + (live ? ' on' : inRoom || joining ? ' wait' : '');
    stat.textContent = inRoom ? (this.connected === false ? 'reconnecting…' : this.code) : joining ? 'joining…' : 'not in a room';
    $('mpJoin').textContent = inRoom ? 'Leave room' : joining ? 'Joining…' : 'Join room'; $('mpJoin').disabled = joining;
    $('mpCode').disabled = inRoom; $('mpNew').hidden = inRoom;
    $('mpColOn').setAttribute('aria-pressed', String(this.colPref())); $('mpColOff').setAttribute('aria-pressed', String(!this.colPref()));
    const pe = $('mpPeers'); pe.textContent = '';
    if (!inRoom) { pe.textContent = 'Pick a room name (or keep this one), join it, and send your friends the invite link. Anyone in the room can start a race on the stage they have selected; everyone races it together.'; return; }
    const peers = this.r.peers().slice().sort((a, b) => (b.sameTab - a.sameTab) || String(a.peer).localeCompare(String(b.peer)));
    pe.appendChild(el('div', 'mpcount', `${peers.length} in the room`));
    for (const p of peers) {
      const me = p.sameTab, ps = me ? { nick: this.nick, car: G.carKey, skin: CAMP.skinOf(G.carKey), s: G.state, fin: this.myFin, race: this.race } : (p.presence || {});
      const row = el('div', 'mpp' + (me ? ' me' : '')), c = el('i', 'mpc'); c.style.background = this.colorOf(p.peer);
      const car = CARS[ps.car] ? CARS[ps.car].name : '—', paint = ps.skin && ps.skin !== 'factory' && SKINS[ps.skin] ? ' · ' + SKINS[ps.skin].name : '';
      const stg = ps.race && STAGE_BY_ID[ps.race.stage] ? STAGE_BY_ID[ps.race.stage].name : '';
      const doing = ps.s && ps.s !== 'title' ? (typeof ps.fin === 'number' ? `finished ${stg} · ${fmtTime(ps.fin)}` : stg ? `racing ${stg}` : 'driving') : 'in the menu';
      row.append(c, el('b', null, String(ps.nick || 'Driver').slice(0, 18) + (me ? ' (you)' : '')), el('span', 'mpcar', car + paint), el('span', 'mpdo', doing));
      pe.appendChild(row);
    }
    const def = stageDef(), full = def && def.maxPlayers && peers.length > def.maxPlayers;
    $('mpStartHint').textContent = full ? `${def.name} takes at most ${def.maxPlayers} players` : def ? `on ${def.name}` : 'on this random stage';
    $('mpStart').disabled = !!full;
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

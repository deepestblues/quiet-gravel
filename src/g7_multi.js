/* ============================================================
   Online races (experimental), over the artifact's `room` capability: no server.
   Everything lives in this file. To remove it: delete this file and its entry in build.sh, the `MP` lines
   in g_game.js (boot, loop, keys), and `room` from the published capabilities. Or set MP_ENABLED = false.

   How it works: everyone in a named room shares a "presence" object (sent ~30 times a second by the platform):
   nickname, car, stage, the race they are in, their pose, progress and finish time. Starting a race is just a new
   race id in your presence; the others see it change and load the same stage. On the hosted website (server/), the
   same presence model runs over a WebSocket to /ws/<room> instead: one code path for both.

   The start, in sync: the starter (the lead) waits until every player who was in the room has loaded the stage
   (`ld` while loading, `rdy` once on the grid) or dropped out (racing a race of their own, gone, or not there after
   MP_WAIT s: they start late, with a note), then puts a GO time in its presence (`go`, on its own clock, MP_LEAD ms
   ahead). Each player knows the lead's clock from an NTP-style exchange in presence (its `t`, the lead's echo `ck`)
   and runs its 3-2-1 off the wall clock, so GO lands at the same moment on every screen. Meanwhile "Waiting for N
   players…". The host (the starter) going back to the menu, or out of the room, ends the race: everyone in it goes
   back to the menu with a note (`out` in the host's presence, `kick`), except on the highway once it has started: there
   it runs on without its host. The host restarting on the highway starts it again for everyone (`again`). The host's Next stage on the results card starts the next stage as a
   new race for the whole room (`next`); everyone else's Next waits for the host. Anyone else going to the menu only leaves it
   themselves (the others' standings show "left", or their time). A new race doesn't pull in anyone still driving
   someone else's race: they join it when they're done, if it hasn't started yet.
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
const MP_WAIT = 10000, MP_LEAD = 3500, MP_GRACE = 3000; // ms: the longest the start waits for loaders; GO this far after everyone is in; a player who hasn't answered by then isn't coming
const MP_NEXT_ARM = 4000; // ms: the host's second press of Next stage, with players still driving, counts within this long
const MP_LIVE = ['countdown', 'run', 'finish', 'crash', 'replay', 'paused'];
const MP_COLORS = ['#e0533c', '#2f7fd0', '#3aa36b', '#c9a24f', '#9b59b6', '#1fa2a8', '#d0457e', '#7a6a5e']; // a race on a circuit is this many laps
const _mpRed = new THREE.Color('#ff6a3a');
const MP = {
  fx: [], strikeSeen: new Map(), own: null, wrecks: [], hosted: new Set(), // hosted: the ids of the races I started
  lobby: null, r: null, code: '', nick: '', race: null, seen: new Map(), remote: new Map(), myFin: null, status: 'off', ui: null,
  async init() {
    if (!MP_ENABLED) return;
    // two homes: inside the Claude artifact (its `room` capability) or on the hosted website (our own server)
    const artifact = !!(window.claude && window.claude.use), site = !artifact && await mpHosted();
    if (!artifact && !site) { TUT.ready = true; TUT.boot(); return; }
    if (site) await ACCT.init(); // the account this device is logged in to (g8a_account)
    const own = NAMES.tidy(store.get('qg:nick', '')), ask = !own || NAMES.bad(own); // no name yet, or one that isn't allowed any more (a3_names): asked for below
    this.nick = String((!ask && own) || 'Driver ' + (10 + Math.floor(Math.random() * 90))).slice(0, 18);
    this.code = String(store.get('qg:roomCode', '') || (this.newCode()));
    this.buildUI(); this.status = 'checking'; this.renderUI(); TUT.ready = true; TUT.noName = ask; if (!TUT.first) ACCT.opening(ask); // a first opening: after the tutorial (TUT.land)
    const inv = new URLSearchParams(location.search).get('room');
    if (inv) { this.code = inv.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40) || this.code; store.set('qg:roomCode', this.code); $('mpCode').value = this.code; if (G.sel.tab !== 'multi') { G.sel.tab = 'multi'; saveSel(); renderTitle(); } }
    TUT.boot(); // the tour, if a new player hasn't had it yet (g9x_tutorial)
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
  newCode() { const a = new Uint32Array(1); crypto.getRandomValues(a); return 'rally-' + a[0].toString(36).padStart(7, '0').slice(-7); }, // long enough that nobody finds a room by trying names
  real(o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }, // what others send names cars, paints and stages: only real ones ('constructor' isn't)
  slow: new Map(), // `who`'s last time for something that must not come faster than every ms: true if it does
  soon(what, ms) { const t = performance.now(), l = this.slow.get(what); if (l != null && t - l < ms) return true; if (this.slow.size > 500) this.slow.clear(); this.slow.set(what, t); return false; },
  /* ---------- lobby ---------- */
  async join(code) {
    code = String(code || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
    if (!/^[a-z0-9]/.test(code)) { this.note('Room names start with a letter or digit.'); return; }
    if (this.r) await this.leave();
    this.status = 'joining'; this.renderUI();
    try { this.r = await this.lobby.join(code); } catch (e) { this.r = null; this.status = 'ready'; this.note(e && e.code === 'not_permitted' ? 'Online races aren’t available for you on this page.' : 'Could not join the room. Try again.'); this.renderUI(); return; }
    TRAFFIC.def(); // the highway is known only once made: without it a race there would pass by someone who hasn't opened the Traffic tab
    this.code = code; store.set('qg:roomCode', code); this.status = 'in'; this.seen.clear();
    this.offPeers = this.r.onPeers((ch) => this.onPeers(ch), () => { this.status = 'ready'; this.r = null; this.clearRemote(); this.note('The room connection ended.'); this.renderUI(); });
    this.offConn = this.r.onConnection((ok) => { this.connected = ok; this.renderUI(); });
    this.send(true); this.renderUI();
  },
  async leave() {
    const r = this.r; this.r = null; this.race = null; this.last = null; this.lead = null; this.pending = null; this.phase = null; this.rdy = null; clearTimeout(this.buildTm); this.clearRemote(); this.restoreOwn();
    try { this.offPeers && this.offPeers(); this.offConn && this.offConn(); await (r && r.leave()); } catch (e) { }
    this.status = 'ready'; this.renderUI(); this.restoreEnv(); this.nextUI();
  },
  // a new race: a fresh id in my presence; the others load it when they see it, and I lead its start
  start() {
    if (!this.r) return;
    const def = stageDef(); if (def && def.maxPlayers && this.r.peers().length > def.maxPlayers) return; // a stage with a few places only (a helicopter start)
    this.restoreOwn(); // a host races on their own settings
    const race = { id: Math.max(Date.now(), (this.race && this.race.id + 1) || 0), stage: G.sel.stageId === 'random' ? STAGES[0].id : G.sel.stageId, col: this.colPref(), phys: this.physDiff(), set: { tod: G.sel.set.tod, weather: G.sel.set.weather } };
    if (G.sel.tab === 'traffic') { const c = TRAFFIC.ownCfg(); race.stage = 'highway'; race.tr = { dens: c.dens, two: c.two, time: c.time, seed: (Math.random() * 1e9) >>> 0 }; } // the Traffic tab: everyone gets the same traffic (g9t_traffic)
    const exp = new Map(); for (const p of this.r.peers()) if (!p.sameTab) exp.set(p.peer, 'wait'); // everyone in the room now: who the start waits for
    this.hosted.add(race.id); this.lead = { id: race.id, t0: this.clk(), exp, go: null, wt: exp.size };
    this.begin(race, true);
  },
  // restarting (R, the pause and results cards) an online race on the highway, which runs on one clock for everyone: the
  // host starts it again for everyone, anyone else can't. True if it was handled here (elsewhere you restart alone)
  again() {
    if (!this.r || !this.race || !this.race.tr) return false;
    if (this.phase === 'load' || this.phase === 'wait') return true; // it is starting already
    if (this.race.by) popup('Only the host can restart the race'); else this.start();
    return true;
  },
  // the next stage, together: the host's Next stage (results card, Enter, the pad) starts the next stage as a new race
  // for the whole room, through the usual start (loading, grid, shared GO). Anyone else waits for the host. With players
  // still driving, a second press within NEXT_ARM ms confirms (they are pulled into the new race: it is their host's).
  // True if it was handled here (out of a room, or on the highway, nextStage carries on as before)
  next() {
    if (!this.r || !this.race || this.race.tr) return false;
    if (this.phase === 'load' || this.phase === 'wait') return true; // it is starting already
    if (this.race.by) { popup('Only the host can start the next stage'); return true; }
    const n = this.stillDriving(), t = performance.now();
    if (n && !(this.nextArm && t - this.nextArm < MP_NEXT_ARM)) { this.nextArm = t; popup(`${n} still driving · press again to start without waiting`); return true; }
    this.nextArm = 0;
    const nx = this.nextStage(); if (!nx) { popup('No stage takes this many players'); return true; }
    if (nx.skipped.length) popup(`Skipped ${nx.skipped.join(', ')}: too many players`);
    G.sel.stageId = nx.id; saveSel(); this.start();
    return true;
  },
  // the stage after this race's, in the Multiplayer tab's order (as nextStage), past any with fewer places than the room
  nextStage() {
    const n = this.r.peers().length, i = CAMPAIGN.indexOf(this.race.stage), skipped = [];
    for (let k = 1; k <= CAMPAIGN.length; k++) {
      const id = CAMPAIGN[(i + k) % CAMPAIGN.length], def = STAGE_BY_ID[id];
      if (def && def.maxPlayers && n > def.maxPlayers) { skipped.push(def.name); continue; }
      return { id, skipped };
    }
    return null;
  },
  // how many others in my race are still on the stage (not finished, not gone)
  stillDriving() { return this.race ? this.standings(this.r.peers()).filter(r => !r.me && r.fin == null && !r.left).length : 0; },
  // the results card's Next button in an online race: names the next stage for the host, waits for them otherwise
  nextUI() {
    const b = $('resNext'); if (!b) return;
    let txt = 'Next stage', off = false;
    if (this.r && this.race && !this.race.tr && G.state === 'results') {
      if (this.race.by) { txt = 'Waiting for host…'; off = true; }
      else { const nx = this.nextStage(), n = this.stillDriving(); txt = (nx ? 'Next: ' + STAGE_BY_ID[nx.id].name : 'Next stage') + (n ? ` · ${n} still driving` : ''); }
    }
    if (b.textContent !== txt) b.textContent = txt;
    b.disabled = off;
  },
  // join a race: say so at once, then load the stage (that blocks for a moment, so the room hears first)
  begin(race, mine) {
    if (!mine) this.lead = null;
    this.race = race; this.last = null; this.pending = null; this.myFin = null; this.phase = 'load'; this.rdy = null; this.goLocal = null;
    this.sync = { s: [], u: null, one: null }; this.clearWrecks();
    G.sel.tab = race.tr ? 'traffic' : 'multi'; // online races ignore the campaign: they live in the Multiplayer tab (the highway's in the Traffic tab)
    LAB.sync(); // out of the lab: your own physics first, so useHost keeps those
    if (!mine) this.useHost(race.phys);
    if (!$('carsel').hidden) closeCarSel(); if (!$('settings').hidden) closeSettings();
    this.send(true);
    clearTimeout(this.buildTm); this.buildTm = setTimeout(() => this.build(race, mine), 120);
  },
  build(race, mine) {
    if (this.race !== race) return;
    RV.close();
    if (G.sel.stageId !== race.stage) { G.sel.stageId = race.stage; saveSel(); }
    if (G.opts.race !== 'solo') { G.sel.race = 'solo'; G.opts.race = 'solo'; } // AI rivals off: the rivals are people now
    G.rp = null; GFX.bars = 0;
    newStage(); renderTitle(); startCountdown(); this.gridPlace(); this.hold();
    this.phase = 'wait'; this.rdy = race.id; this.waitT0 = this.clk(); this.send(true);
    const nPhys = race.phys ? Object.keys(race.phys).length : 0;
    if (!mine) showMsg('Race started by ' + this.nickOf(race.by) + (race.col ? ' · collisions on' : ' · no collisions') + (nPhys ? ` · their physics (${nPhys} changed)` : ''), 2.6);
  },
  // the countdown waits: 3-2-1 doesn't begin until the GO time is known
  hold() { G.cd = 4.5; G.cdShown = 5; },
  // my clock (Date.now; `skew` is for tests: it puts this player's clock ahead or behind)
  clk() { return Date.now() + (this.skew || 0); },
  myId() { const p = this.r && this.r.peers().find(q => q.sameTab); return p ? p.peer : null; },
  // still driving an online race I haven't finished: a new race from someone else doesn't pull me out of it
  busy() { return !!(this.race && this.phase === 'go' && this.myFin == null && MP_LIVE.includes(G.state)); },
  // out of the race and back to the menu: the host went there, or left the room
  kick(why) {
    this.race = null; this.last = null; this.phase = null; this.rdy = null; this.goLocal = null; this.pending = null; clearTimeout(this.buildTm);
    G.rp = null; GFX.bars = 0;
    if (G.state !== 'title') toTitle();
    this.restoreOwn(); this.clearWrecks(); this.renderBoard(null); renderTitle(); this.note(why, 10000); this.send(true);
  },
  onPeers(ch) {
    for (const p of ch.peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}, race = ps.race;
      if (this.race && this.race.by && ps.hst === this.race.id) this.race.by = p.peer; // my host, back under a new room id (it reconnected)
      // follow a race only when a peer STARTS one while I can see them (not one already running when I arrive)
      const prev = this.seen.get(p.peer);
      if (race && Number.isInteger(race.id) && race.id < 1e15 && !ps.out && this.real(STAGE_BY_ID, race.stage) && prev !== undefined && prev !== race.id && (!this.race || race.id > this.race.id)) {
        if (this.soon('race:' + p.peer, 2500)) continue; // (not marked as seen: a real host's next update starts it)
        const r = { id: race.id, stage: race.stage, col: !!race.col, phys: race.phys && typeof race.phys === 'object' ? race.phys : null, set: this.envIn(race.set), by: p.peer };
        if (race.tr && typeof race.tr === 'object') r.tr = { dens: +race.tr.dens || 0, two: !!race.tr.two, time: +race.tr.time || 120, seed: race.tr.seed >>> 0 };
        // still driving someone else's race: finish it first (the host of my race starting a new one has left mine)
        if (this.busy() && p.peer !== this.race.by) { this.pending = r; popup(this.nickOf(p.peer) + ' started a new race · finish yours to join'); }
        else this.begin(r);
      }
      // the host of my race changed the hour while it runs
      else if (race && this.race && this.race.by === p.peer && race.id === this.race.id && this.race.set) {
        const e = this.envIn(race.set);
        if (e && e.tod !== this.race.set.tod) { this.race.set.tod = e.tod; if (G.envHost) { G.opts.tod = todOf(e, G.st.def); applyEnv(); } }
      }
      this.seen.set(p.peer, race ? race.id : null);
    }
    for (const p of ch.left) { if (!ch.peers.some(q => q.peer === p.peer)) this.seen.delete(p.peer); this.dropRemote(p.peer); } // (after my own reconnect everyone has "left" and is here again)
    this.renderUI();
  },
  setNick(n) { this.nick = n; store.set('qg:nick', n); if ($('mpNick')) $('mpNick').value = n; this.send(true); this.renderUI(); },
  nickOf(peer) { const p = this.r && this.r.peers().find(q => q.peer === peer); return p && p.presence && p.presence.nick ? String(p.presence.nick).slice(0, 18) : 'another driver'; },
  /* ---------- the start ---------- */
  // the lead: wait for everyone to load (or drop out), then set GO MP_LEAD ms ahead on my clock
  leadStep() {
    const L = this.lead; if (!L) return;
    if (!this.race || this.race.id !== L.id) { this.lead = null; return; }
    const now = this.clk();
    if (L.go != null) return;
    const peers = this.r.peers(); let waiting = 0;
    for (const [peer, st] of L.exp) {
      if (st !== 'wait') continue;
      const p = peers.find(q => q.peer === peer); if (!p) { L.exp.set(peer, 'gone'); continue; }
      const ps = p.presence || {}, inR = ps.race && ps.race.id === L.id;
      if (inR && ps.rdy === L.id) { L.exp.set(peer, 'ready'); continue; }
      if (inR ? ps.ld !== L.id || ps.out : (ps.busy && !(ps.race && this.hosted.has(ps.race.id))) || now - L.t0 > MP_GRACE) { L.exp.set(peer, 'out'); continue; } // left it again, racing someone else's (mine they leave for this one), or not coming
      waiting++;
    }
    const meReady = this.phase !== 'load';
    L.wt = waiting + (meReady ? 0 : 1);
    if (meReady && (waiting === 0 || now - L.t0 > MP_WAIT)) { L.go = now + MP_LEAD; this.send(true); }
  },
  // the lead's clock minus mine, NTP style: my t that it echoes back (ck), when it got it, and its own t
  clockSample(p, ps) {
    const S = this.sync; if (p.updatedAt === S.u || typeof ps.t !== 'number') return; S.u = p.updatedAt;
    const t3 = p.updatedAt + (this.skew || 0), e = ps.ck && ps.ck[this.myId()];
    S.one = ps.t - t3 + 40; // one way, ~40 ms on the wire: only until a round trip comes back
    if (!Array.isArray(e) || e.length !== 2 || !e.every(n => typeof n === 'number')) return;
    const [t0, t1] = e, t2 = ps.t, d = (t3 - t0) - (t2 - t1);
    if (d >= 0 && d < 5000) { S.s.push({ th: ((t1 - t0) + (t2 - t3)) / 2, d }); if (S.s.length > 40) S.s.shift(); }
  },
  offset() { const S = this.sync; if (!S.s.length) return S.one || 0; let b = S.s[0]; for (const x of S.s) if (x.d < b.d) b = x; return b.th; }, // the quickest round trip is the truest
  // my side of the start: held until GO is known, then the countdown runs off the wall clock so GO lands on the lead's
  // moment. And the host leaving the race takes me back to the menu.
  startStep() {
    const R = this.race; if (!R) return;
    const now = this.clk(), peers = this.r.peers();
    const h = R.by ? peers.find(p => p.peer === R.by) : null, hs = h ? h.presence || {} : null;
    if (R.by && !(R.tr && this.phase === 'go')) { // (the highway runs on without its host)
      if (!h) { this.kick('The host left the room.'); return; }
      if (!hs.race || (hs.race.id === R.id && hs.out)) { this.kick(String(hs.nick || 'The host').slice(0, 18) + ' (the host) went back to the menu.'); return; }
    }
    if (this.phase !== 'wait') return;
    let go = null, wt = 0;
    if (!R.by) { const L = this.lead; if (L && L.id === R.id) { go = L.go; wt = L.wt; } else go = this.waitT0; }
    else {
      if (hs.race && hs.race.id === R.id) { this.clockSample(h, hs); if (typeof hs.go === 'number') go = hs.go - this.offset(); wt = +hs.wt || 0; }
      if (go == null && now - this.waitT0 > MP_WAIT + 8000) go = now + 3000; // the lead never said GO: go on alone
    }
    if (go == null) { this.hold(); const t = `Waiting for ${Math.max(1, wt)} player${wt > 1 ? 's' : ''}…`; if ($('msg').textContent !== t || G.msgT < 0.2) showMsg(t, 0.5); return; }
    this.goLocal = go;
    const cd = (go - now) / 1000;
    if (G.state === 'countdown' || (G.state === 'paused' && G.pausedFrom === 'countdown')) {
      if (/^Waiting/.test($('msg').textContent)) showMsg('');
      G.cd = cd; if (cd > 3) G.cdShown = Math.ceil(cd); // nothing shown before 3
    }
    if (cd <= 0) { this.phase = 'go'; if (cd < -0.5 && G.state === 'countdown') showMsg(`Started ${(-cd).toFixed(1)} s late`, 2.5); }
  },
  /* ---------- every frame ---------- */
  // presence: every frame while racing (the room sends ~30 a second). Outside a race (menus, results, replays) at
  // most twice a second and only when something changed: the server's free quota counts incoming messages.
  // force: send now (race start, joining, a new name).
  send(force) {
    if (!this.r) return;
    const c = G.car, root = G.carMesh && G.carMesh.root, live = ['countdown', 'run', 'finish', 'crash', 'results'].includes(G.state);
    const st = G.st, lap = st && st.loop ? (G.lap || 0) : 0;
    const prog = st ? (st.loop ? (G.progIdx - st.startIdx) / (st.N - 1) : (G.progIdx - st.startIdx) / Math.max(1, st.finishIdx - st.startIdx)) : 0;
    // a race I left (back in the menu) stays in my presence, marked out, so the others' standings keep my time
    const R = this.race || (this.last && this.last.race), out = !this.race && !!this.last;
    const P = { nick: this.nick, car: G.carKey, skin: CAMP.skinOf(G.carKey), s: RV.on ? 'results' : G.state, race: R ? { id: R.id, stage: R.stage, col: !!R.col, phys: R.phys || null, set: R.set || null, tr: R.tr || null } : null, out: out ? 1 : null, prog: out ? this.last.prog : +prog.toFixed(4), lap, fin: out ? this.last.fin : this.myFin, crashed: G.state === 'crash' || (G.state === 'replay' && !RV.on), jd: G.jumpDist != null ? +G.jumpDist.toFixed(1) : null, fl: TRAFFIC.flashOut() }; // jd: a ski jump's distance (c4_alpine); fl: my last headlight flashes on the highway (g9t_traffic)
    // the start (see the header): loading, ready, my clock until GO; as the lead also GO, who's still loading and the echoes
    const pre = this.race && (this.phase === 'load' || this.phase === 'wait'), LD = this.lead && this.race && this.lead.id === this.race.id ? this.lead : null;
    const leading = LD && (LD.go == null || this.clk() < LD.go + 1000);
    P.hst = R && !R.by ? R.id : null; P.ld = this.race && this.phase === 'load' ? this.race.id : null; P.rdy = this.race ? this.rdy : null; P.busy = this.busy() ? 1 : null;
    P.t = pre || leading ? this.clk() : null;
    P.go = LD ? LD.go : null; P.wt = LD && LD.go == null ? LD.wt : null; P.ck = null;
    if (leading) { const ck = {}; for (const p of this.r.peers()) { const ps = p.presence || {}; if (!p.sameTab && typeof ps.t === 'number' && ps.race && ps.race.id === LD.id) ck[p.peer] = [ps.t, p.updatedAt + (this.skew || 0)]; } P.ck = ck; }
    const q = (v) => Math.round(v * 100) / 100;
    if (live && root && this.race) { P.pose = [q(root.position.x), q(root.position.y), q(root.position.z), q(root.rotation.y), q(root.rotation.x), q(root.rotation.z)]; P.v = q(c.speed()); P.vel = [q(c.vx), q(c.vz), q(c.w)]; this.lastPose = P.pose; }
    else if (['replay', 'paused', 'photo'].includes(G.state) && !(this.phase === 'load' || RV.on) && this.race && this.lastPose) { P.pose = this.lastPose; P.v = 0; P.vel = [0, 0, 0]; } // my replay plays only for me: the others keep seeing the wreck (or, paused, my car standing there)
    else P.pose = null;
    // my crash, so the others can dent my car and throw the same parts (the debris comes from the seed)
    if (G.state === 'crash' && G.crash && G.crash.dmg && this.crashFor !== G.crash) { this.crashFor = G.crash; this.crashN = (this.crashN || 0) + 1; const d = G.crash.dmg; this.crashInfo = { n: this.crashN, dx: q(d.dx), dz: q(d.dz), sev: q(d.sev), roll: d.roll, seed: d.seed, vx: q(d.vx), vz: q(d.vz), imp: q(G.crash.imp), mat: G.crash.mat || null }; }
    P.crash = this.race && (G.state === 'crash' || (G.state === 'replay' && !RV.on)) ? this.crashInfo : null;
    // my crane, while it lifts me back onto the road: where it stands and how far into the lift it is
    const L = G.lift; P.lift = L && this.race ? [q(L.base.x), q(L.base.y), q(L.base.z), q(L.base.ry), q(L.top), q(L.t)] : null;
    P.strike = this.strikeOut && G.time - this.strikeAt < 4 ? this.strikeOut : null;
    const racing = (this.race && ['countdown', 'run', 'finish', 'crash'].includes(G.state)) || pre || leading;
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
    // back in the menu by my own choice: out of the race (as its host, that takes everyone else back to the menu too)
    if (G.state === 'title' && this.race && this.phase !== 'load') { this.last = { race: this.race, fin: this.myFin, prog: G.st ? +this.myProg().toFixed(4) : 0 }; this.race = null; this.lead = null; this.phase = null; this.rdy = null; this.send(true); }
    const menu = G.state === 'title' && !(this.race && this.phase === 'load'); // (a race that's loading still shows the menu for a moment)
    if (this.own && menu) this.restoreOwn(); // back in the menu: my own physics again
    if (menu) this.restoreEnv(); // and my own weather and hour
    if (this.wrecks.length && menu) this.clearWrecks();
    this.leadStep(); this.startStep();
    if (G.state === 'results') this.nextUI();
    // a race someone started while I was driving mine: join it once I'm done, if it hasn't gone yet
    if (this.pending && !this.busy()) {
      const pd = this.pending, h = this.r.peers().find(p => p.peer === pd.by), hs = h ? h.presence || {} : {}; this.pending = null;
      if (h && hs.race && hs.race.id === pd.id && !hs.out && hs.go == null) this.begin(pd); else this.note(`Missed the start of ${this.nickOf(pd.by)}’s race.`);
    }
    this.strikes(dt);
    // my finish: a stage's finish line, or MP_LAPS laps on a circuit
    if (this.race && this.phase === 'go' && this.myFin == null && G.st && G.st.def && G.st.def.id === this.race.stage) {
      if (G.st.loop ? (G.lap || 0) >= MP_LAPS && G.state === 'run' : ['finish', 'results'].includes(G.state)) this.myFin = this.race.tr ? Math.round(TRAFFIC.finalDist()) : +(G.runTime + penTotal()).toFixed(2); // the highway: metres
    }
    this.send();
    // other players' cars
    const mine = this.race, peers = this.r.peers();
    for (const p of peers) {
      if (p.sameTab) continue;
      const ps = p.presence || {}, show = mine && ps.race && ps.race.id === mine.id && Array.isArray(ps.pose) && G.st && G.st.def && G.st.def.id === mine.stage && G.state !== 'title' && !RV.on; // (the full replay draws its own)
      let R = this.remote.get(p.peer);
      if (!show) { if (R) { R.cm.root.visible = false; R.tag.hidden = true; if (R.crane) R.crane.g.visible = false; } continue; }
      let car = this.real(CARS, ps.car) ? ps.car : 'cuneo';
      let skin = this.real(SKINS, ps.skin) ? ps.skin : 'factory'; // their paint job, as they see it
      if (R && (R.car !== car || R.skin !== skin) && this.soon('car:' + p.peer, 3000)) { car = R.car; skin = R.skin; } // a car is built again at most every 3 s
      if (!R || R.car !== car || R.skin !== skin) { this.dropRemote(p.peer); R = this.addRemote(p.peer, car, skin); }
      const [x, y, z, yaw, rx, rz] = ps.pose.map(Number);
      if (![x, y, z, yaw, rx || 0, rz || 0].every(n => Math.abs(n) < 1e5)) continue;
      // predict where the car is NOW: its last pose moved on by its velocity and yaw rate for as long as the update
      // has been travelling (time since it arrived, plus ~40 ms on the wire), then ease the drawn car onto that
      const v = +ps.v || 0, pr = this.predict(p, ps, x, z, yaw, v);
      const o = R.cm.root, k = 1 - Math.exp(-dt * 18), far = Math.hypot(o.position.x - pr.x, o.position.z - pr.z) > 8;
      o.visible = true;
      if (far || !R.placed) { o.position.set(pr.x, y, pr.z); o.rotation.set(rx || 0, pr.yaw, rz || 0, 'YXZ'); R.placed = true; }
      else { o.position.x += (pr.x - o.position.x) * k; o.position.y += (y - o.position.y) * k; o.position.z += (pr.z - o.position.z) * k; o.rotation.y += wrapA(pr.yaw - o.rotation.y) * k; o.rotation.x += ((rx || 0) - o.rotation.x) * k; o.rotation.z += ((rz || 0) - o.rotation.z) * k; }
      R.cm.wheels.forEach(w => { w.rotation.x += v / 0.34 * dt; });
      R.cm.mHead.emissiveIntensity = GFX.nightF * 1.4; R.cm.mTail.emissiveIntensity = GFX.nightF * 0.9; // lamps lit after dark (on the highway their light on the road too: TRAFFIC.peerLights)
      // their crash: dent the car and throw the same parts they see (same seed), once per crash; repaired when they restart
      const cr = ps.crash;
      if (cr && typeof cr.n === 'number' && cr.n !== R.crashN && !this.soon('crash:' + p.peer, 1500)) {
        R.crashN = cr.n; o.updateMatrixWorld(true);
        const info = { dx: +cr.dx || 0, dz: +cr.dz || 1, sev: clamp(+cr.sev || 0.3, 0.15, 1), roll: clamp(+cr.roll || 1, -10, 10), seed: cr.seed | 0, vx: +cr.vx || 0, vz: +cr.vz || 0 };
        DAMAGE.apply(R.cm, info, 1); DAMAGE.shatter(R.cm, info, { x: info.vx, z: info.vz }, GFX.scene);
        if (Math.hypot(o.position.x - G.car.x, o.position.z - G.car.z) < 120) AU.crash(+cr.imp || 15, info.sev, this.real(IMPACT_MAT, cr.mat) ? cr.mat : null);
        RV.crash('p:' + p.peer, info, +cr.imp || 15, this.real(IMPACT_MAT, cr.mat) ? cr.mat : null);
        popup(String(ps.nick || 'Driver').slice(0, 18) + ' crashed');
      } else if (!cr && R.crashN != null && !this.soon('fix:' + p.peer, 1000)) R = this.respawn(p.peer, R);
      DAMAGE.update(R.cm, dt, G.st);
      // their crane: same spot, hook on the car as I draw it; the lift time runs on from their last update
      const lf = Array.isArray(ps.lift) && ps.lift.length === 6 && ps.lift.every(n => Math.abs(+n) < 1e5) ? ps.lift.map(Number) : null;
      if (lf) {
        if (!R.crane) R.crane = CRANE.build();
        RV.lift('p:' + p.peer, { x: lf[0], y: lf[1], z: lf[2], ry: lf[3] }, lf[4], lf[5]);
        CRANE.place(R.crane, { x: lf[0], y: lf[1], z: lf[2], ry: lf[3] });
        CRANE.draw(R.crane, Math.min(CRANE_T, lf[5] + (Date.now() - p.updatedAt) / 1000), lf[4], o.position);
      } else if (R.crane && R.crane.g.visible) R.crane.g.visible = false;
      const colr = this.colorOf(p.peer);
      // a name tag over the car
      _mpv.set(o.position.x, o.position.y + 2.6, o.position.z).project(GFX.cam);
      const on = _mpv.z < 1 && Math.abs(_mpv.x) < 1.1 && Math.abs(_mpv.y) < 1.1;
      R.tag.hidden = !on; if (on) { R.tag.style.transform = `translate(${((_mpv.x + 1) / 2 * window.innerWidth).toFixed(0)}px,${((1 - _mpv.y) / 2 * window.innerHeight).toFixed(0)}px) translate(-50%,-100%)`; const t = String(ps.nick || 'Driver').slice(0, 18) + (ps.fin != null ? ' · ' + this.fmtFin(ps.fin) : ''); if (R.tag.textContent !== t) R.tag.textContent = t; R.tag.style.borderLeft = '3px solid ' + colr; }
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
    for (let i = 0; i < 3; i++) vel[i] = clamp(vel[i] || 0, i < 2 ? -300 : -20, i < 2 ? 300 : 20);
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
      const ps = p.presence || {}; if (!(ps.race && ps.race.id === mine.id) || (!p.sameTab && ps.out)) continue;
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
    const c = G.car, Lx = Math.cos(c.yaw), Lz = -Math.sin(c.yaw), off = TRAFFIC.active() ? TRAFFIC.gridLat(slot) : side * lat; // the highway: two abreast in your own lanes
    c.x += Lx * off; c.z += Lz * off; c.lastGy = st.heightAt(c.x, c.z, c.hint); c.y = c.lastGy;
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
  // settings changed in someone else's race (all of them: a reset, a preset; or one slider, id): kept as your own for
  // after the race; the race's stay on until then
  ownSet(id) {
    if (!this.own) return false;
    for (const k in this.own) if (id == null || k === id) this.own[k] = TUNE.v[k];
    this.useHost(this.race && this.race.phys); TUNE.save(); return true;
  },
  restoreOwn() {
    if (!this.own) return;
    for (const id in this.own) TUNE.set(id, this.own[id], true);
    this.own = null; TUNE.save();
  },
  /* Host weather and hour: a race carries the starter's Weather and Hour settings (`set`, "stage's own" included);
     everyone else's stage is built with them (newStage, hostEnv) and built again with their own back in the menu. If the
     host changes the hour during the race, it changes for everyone. */
  envIn(s) { return s && typeof s === 'object' ? { tod: s.tod === 0 || s.tod === 1 || s.tod === 2 ? s.tod : 'sig', weather: s.weather === 'clear' || s.weather === 'wet' ? s.weather : 'sig' } : null; },
  hostEnv() { return this.race && this.race.by ? this.race.set : null; },
  sendTod() { if (this.race && !this.race.by && this.race.set) { this.race.set.tod = G.sel.set.tod; this.send(true); } },
  restoreEnv() {
    if (!G.envHost || this.race || G.state !== 'title') return;
    G.envHost = false;
    withLoader(() => { if (!this.race && G.state === 'title') { newStage(G.opts.seed); renderTitle(); } });
  },
  /* Developer cheat: Cmd+Ö (Ctrl+Ö off a Mac) during an online race calls an orbital strike on the nearest other player. The strike travels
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
  strikes(dt) {
    const meP = this.r.peers().find(p => p.sameTab), me = meP ? meP.peer : null;
    for (const p of this.r.peers()) {
      if (p.sameTab) continue;
      const st = (p.presence || {}).strike, n = st && typeof st.n === 'number' ? st.n : null, seen = this.strikeSeen.get(p.peer);
      if (seen === undefined) { this.strikeSeen.set(p.peer, n); continue; } // don't replay old strikes on arrival
      if (n == null || n === seen) continue;
      this.strikeSeen.set(p.peer, n);
      if (this.soon('strike:' + p.peer, 2500) || (st.t === me && this.soon('struck', 20000))) continue; // an altered game can't fire faster, nor anyone keep you from driving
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
      const [x, y, z, yaw] = ps.pose.map(Number), v = +ps.v || 0; if (![x, y, z, yaw].every(n => Math.abs(n) < 1e5)) continue;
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
      rows.push({ me, nick: me ? this.nick : String(ps.nick || 'Driver').slice(0, 18), fin, prog, out: me ? G.state === 'crash' || (G.state === 'replay' && !RV.on) : !!ps.crashed, left: !me && !!ps.out });
    }
    if (!rows.some(r => r.me)) rows.push({ me: true, nick: this.nick, fin: this.myFin, prog: 0 });
    if (mine.tr) { const L = this.stageLen(), far = (r) => r.fin != null ? r.fin : r.prog * L; rows.sort((a, b) => !!a.left - !!b.left || far(b) - far(a)); return rows; } // the highway: furthest first (fin is metres)
    rows.sort((a, b) => (a.fin == null) - (b.fin == null) || (a.fin != null ? a.fin - b.fin : !!a.left - !!b.left || b.prog - a.prog)); // finished, then still racing, then those who left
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
    RV.repair('p:' + peer);
    const d = R.cm.dmg, keep = d.debris.map(b => b.o).concat(d.extra);
    d.debris = []; d.extra = []; this.wrecks.push(...keep); // these now belong to the road, not the car
    for (const o of this.wrecks.splice(0, Math.max(0, this.wrecks.length - 400))) { if (o.parent) o.parent.remove(o); if (o.geometry && o.geometry !== DAMAGE.shardGeo) o.geometry.dispose(); } // the oldest go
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
.mpfield{display:flex;gap:10px;align-items:baseline}.mpfield .hint{width:5.6em;flex:none}#mpNick:disabled{color:var(--ink-3);-webkit-text-fill-color:var(--ink-3);opacity:1;cursor:not-allowed;border-bottom-style:dashed}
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
<div class="mpfield"><span class="hint">Your name</span><input id="mpNick" maxlength="18" autocomplete="off" aria-label="Your name in online races"><button class="linkbtn" id="mpName" title="Your username is set in Settings">Settings</button></div>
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
    $('mpNick').onchange = () => { const n = NAMES.tidy($('mpNick').value); if (NAMES.bad(n)) { $('mpNick').value = this.nick; this.note('That name isn’t allowed. Pick another one.'); popup('That name isn’t allowed'); return; } if (n && n !== this.nick) ACCT.rename(n).then(v => this.setNick(v), e => { $('mpNick').value = this.nick; this.note(ACCT.err(e)); popup(ACCT.err(e)); }); else $('mpNick').value = this.nick; };
    $('mpName').onclick = () => openSettings('account');
    $('mpJoin').onclick = () => { if (!this.lobby) return; if (this.r) this.leave(); else this.join($('mpCode').value); };
    $('mpCode').addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.stopPropagation(); this.join($('mpCode').value); } });
    $('mpStart').onclick = () => this.start();
    $('mpCol').onclick = () => { store.set('qg:mpCol', !this.colPref()); this.renderUI(); };
    $('mpColOn').onclick = () => { store.set('qg:mpCol', true); this.renderUI(); }; $('mpColOff').onclick = () => { store.set('qg:mpCol', false); this.renderUI(); };
    $('mpNew').onclick = () => { if (this.r) return; this.code = this.newCode(); $('mpCode').value = this.code; store.set('qg:roomCode', this.code); };
    $('mpInvite').onclick = async () => {
      const code = String($('mpCode').value || this.code).toLowerCase().replace(/[^a-z0-9_.-]/g, ''), url = location.origin + location.pathname + '?room=' + encodeURIComponent(code);
      try { await navigator.clipboard.writeText(url); this.note('Invite link copied: send it to your friends.'); } catch (e) { this.note(url); }
    };
    $('mpFix').onclick = () => this.fixPermission();
  },
  note(t, ms = 5000) { this.noteT = t; if ($('mpNote')) $('mpNote').textContent = t; clearTimeout(this.noteTm); this.noteTm = setTimeout(() => { if ($('mpNote')) $('mpNote').textContent = ''; }, ms); },
  renderUI() {
    if (!$('mpBox')) return;
    const tab = G.sel.tab === 'multi' || G.sel.tab === 'traffic', blocked = this.status === 'blocked' || this.status === 'checking', inRoom = !!this.r;
    $('mpBox').style.display = tab ? '' : 'none'; $('mpRace').style.display = tab && inRoom ? '' : 'none';
    if (tab) $('startBtn').textContent = inRoom ? (G.sel.tab === 'traffic' ? 'Play alone' : 'Practice alone') : G.sel.tab === 'traffic' ? 'Play' : 'Start stage';
    // alone in a room, "Practice alone" is only a trap (pressed by accident, you then miss your friends' race): the race button starts it, and Enter presses that (soloOff)
    $('startBtn').parentNode.style.display = this.soloOff() ? 'none' : '';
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
    $('mpNick').disabled = ACCT.on; $('mpName').hidden = !ACCT.on; // the website: the username, set in Settings → Account (the artifact has no accounts)
    $('mpCode').disabled = inRoom; $('mpNew').hidden = inRoom;
    $('mpColOn').setAttribute('aria-pressed', String(this.colPref())); $('mpColOff').setAttribute('aria-pressed', String(!this.colPref()));
    const pe = $('mpPeers'); pe.textContent = '';
    if (!inRoom) { pe.textContent = 'Pick a room name (or keep this one), join it, and send your friends the invite link. Anyone in the room can start a race on the stage they have selected; everyone races it together.'; return; }
    const peers = this.r.peers().slice().sort((a, b) => (b.sameTab - a.sameTab) || String(a.peer).localeCompare(String(b.peer)));
    pe.appendChild(el('div', 'mpcount', `${peers.length} in the room`));
    for (const p of peers) {
      const me = p.sameTab, ps = me ? { nick: this.nick, car: G.carKey, skin: CAMP.skinOf(G.carKey), s: G.state, fin: this.myFin, race: this.race } : (p.presence || {});
      const row = el('div', 'mpp' + (me ? ' me' : '')), c = el('i', 'mpc'); c.style.background = this.colorOf(p.peer);
      const car = this.real(CARS, ps.car) ? CARS[ps.car].name : '—', paint = ps.skin !== 'factory' && this.real(SKINS, ps.skin) ? ' · ' + SKINS[ps.skin].name : '';
      const stg = ps.race && this.real(STAGE_BY_ID, ps.race.stage) ? STAGE_BY_ID[ps.race.stage].name : '';
      const doing = ps.s && ps.s !== 'title' ? (typeof ps.fin === 'number' ? `finished ${stg} · ${this.fmtFin(ps.fin, ps.race && ps.race.tr)}` : stg ? `racing ${stg}` : 'driving') : 'in the menu';
      row.append(c, el('b', null, String(ps.nick || 'Driver').slice(0, 18) + (me ? ' (you)' : '')), el('span', 'mpcar', car + paint), el('span', 'mpdo', doing));
      pe.appendChild(row);
    }
    const def = stageDef(), full = def && def.maxPlayers && peers.length > def.maxPlayers;
    $('mpStartHint').textContent = full ? `${def.name} takes at most ${def.maxPlayers} players` : def ? `on ${def.name}` : 'on this random stage';
    $('mpStart').disabled = !!full;
  },
  soloOff() { return (G.sel.tab === 'multi' || G.sel.tab === 'traffic') && !!this.r && this.status !== 'blocked' && this.r.peers().length <= 1; }, // the stage card's own start button hidden: alone in a room
  fmtFin(fin, tr = this.race && this.race.tr) { return tr ? TRAFFIC.fmtKm(fin) : fmtTime(fin); }, // a finish: a time, or on the highway a distance
  renderBoard(rows) {
    const b = $('mpBoard'), res = $('mpRes'); if (!b) return;
    const show = rows && rows.length > 1 && ['countdown', 'run', 'finish', 'crash'].includes(G.state);
    b.hidden = !show; res.hidden = !(rows && rows.length > 1 && G.state === 'results');
    if (!rows || rows.length < 2) return;
    const key = rows.map(r => r.nick + (r.fin ?? '') + r.out + r.left + (r.prog * 50 | 0)).join('|'); if (key === this.boardKey) return; this.boardKey = key;
    for (const el of [b, res]) {
      el.textContent = '';
      rows.forEach((r, i) => { const d = document.createElement('div'); if (r.me) d.className = 'me'; d.textContent = `${i + 1}. ${r.nick}${r.fin != null ? '  ' + this.fmtFin(r.fin) : r.left ? '  left' : r.out ? '  out' : this.race && this.race.tr ? '  ' + TRAFFIC.fmtKm(Math.max(0, r.prog) * this.stageLen()) : ''}`; el.appendChild(d); });
    }
  },
};
const _mpv = new THREE.Vector3();

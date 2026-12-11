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

   The public room (MP_PUB, the website only; its card is above your private room's): open to everyone, at most 12 (the
   server's ROOM_MAX). It has no host and runs itself: whoever has been in it longest (the server's `j` in presence) runs
   it, unseen. When the first player finishes (or nobody is racing) it opens a vote on six stages (`pv`: round, options,
   time left), everyone votes with `vt` (stage, weather, hour), and MP_VOTE_AFTER after everyone has finished (MP_VOTE_MAX
   after it opened at most) the winner starts as a race for the whole room: anyone still driving is pulled in, anyone
   who came in during a race joins the next one. Collisions are on, physics and car settings are the defaults; the
   runner leaving hands it all to the next in line (a vote carries on, a race too). Its results show the standings with
   the gap to the car in front, and the vote beside them (`voteUI`). A driver whose car hasn't moved for MP_STALL (30 s:
   paused, a tab in the background, gone from the keys) is away (`stalled`): they don't count as driving, so the vote
   opens without them, and they don't run the room (before, one player gone mid-race held the room up for good).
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
        let me = null, myJ = null, ws = null, ok = false, left = false, pend = null, tries = 0;
        const peers = new Map(), subs = [], conn = [], mine = {};
        const self = () => ({ peer: me || 'me', by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, mine, myJ != null ? { j: myJ } : {})), updatedAt: Date.now() }); // j: when I joined, as the room says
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
          leave() { left = true; clearInterval(hb); try { ws && ws.close(1000); } catch (e) { } return Promise.resolve(); },
        };
        // still here: a player sitting in the menu sends nothing for minutes, and the room closes connections that stay silent
        // (server/src/index.js, Room.alarm); every 30 s a tiny message says otherwise (timers run in background tabs too, at worst once a minute)
        const hb = setInterval(() => { if (left) { clearInterval(hb); return; } if (ws && ws.readyState === 1) ws.send('{"t":"k"}'); }, 30000);
        const open = () => {
          const dev = mpIsPub(name) ? store.get('qg:device', '') : ''; // the public rooms count their players a day
          ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws/' + encodeURIComponent(name) + (/^[0-9a-f]{32}$/.test(dev) && ACCT.counted() ? '?d=' + dev : ''));
          ws.onmessage = (e) => {
            let m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (m.t === 'hello') {
              me = m.you; myJ = typeof m.j === 'number' ? m.j : null; const gone = [...peers.values()]; peers.clear();
              for (const p of m.peers || []) peers.set(p.peer, mk(p.peer, p.presence));
              tries = 0; setConn(true); flush(); fire([...peers.values()], gone, []);
              if (resolve) { resolve(api); resolve = null; }
            } else if (m.t === 'p') { const was = peers.has(m.peer), p = mk(m.peer, m.presence); peers.set(m.peer, p); fire(was ? [] : [p], [], was ? [p] : []); }
            else if (m.t === 'left') { const p = peers.get(m.peer); if (p) { peers.delete(m.peer); fire([], [p], []); } }
          };
          ws.onclose = () => {
            setConn(false); if (left) return;
            if (resolve) { clearInterval(hb); reject({ code: 'upstream_error' }); resolve = null; return; } // never got in (a full room, among others)
            tries++; setTimeout(() => { if (!left) open(); }, Math.min(8000, 500 * 2 ** tries));
          };
        };
        open();
      });
    },
  };
}
const MP_LAPS = 2; // an online race on a circuit: this many laps, then the finish and results as on any stage
// how far along a stage a player's progress (presence prog: a circuit counts laps) is, 0 to 1
const mpShare = (stage, prog) => { const d = STAGE_BY_ID[stage], laps = d && d.gen && d.gen.loop ? MP_LAPS : 1; return clamp((+prog || 0) / laps, 0, 1); };
/* a race in progress at a glance (the public room's card and its "running" panel): a track with a dot per car at its share
   of the stage (cars: [{ f, col }], finished at the end), filled to the front of those still driving, and a line under it. DOM writes only on change */
function mpProgBar(box, cars, label) {
  box.hidden = !cars.length; if (!cars.length) return;
  const key = cars.map(c => c.col + ':' + Math.round(c.f * 200)).join() + '|' + label; if (box._k === key) return; box._k = key;
  box.textContent = '';
  const tr = el('div', 'ptrack'), fill = el('i', 'pfill'); fill.style.width = (mpFront(cars) * 100).toFixed(1) + '%'; tr.appendChild(fill);
  for (const c of cars.slice().sort((a, b) => a.f - b.f)) { const d = el('b', 'pcar'); d.style.left = (c.f * 100).toFixed(1) + '%'; d.style.background = c.col; tr.appendChild(d); } // the leader drawn last, on top
  box.append(tr, el('div', 'plab', label));
}
// the front of the race still on the road (the furthest who hasn't finished; all finished: the end)
const mpFront = (cars) => { const d = cars.filter(c => c.f < 1); return d.length ? Math.max(...d.map(c => c.f)) : 1; };
const mpProgLabel = (cars, fin) => { const p = Math.floor(mpFront(cars) * 100) + ' %'; return fin ? `${fin} of ${cars.length} finished · next at ${p}` : `Leader at ${p}`; };
const MP_PUB = 'public', MP_ROOM_MAX = 12; // the public room's name and the server's limit on a room (server/src/index.js)
// when the public room is full, the next one opens: public-2, public-3... up to MP_PUB_ROOMS (as PUB_ROOMS on the server),
// each with a card of its own under the one before (renderPub), and you pick (Hanno: never moved into one by itself). So
// nobody can lock everyone out by filling one room (with idle connections or otherwise)
const MP_PUB_ROOMS = 10, mpPubName = (i) => i ? MP_PUB + '-' + (i + 1) : MP_PUB, mpIsPub = (n) => n === MP_PUB || /^public-\d+$/.test(n);
const mpPubIdx = (n) => n === MP_PUB ? 0 : Math.min(MP_PUB_ROOMS - 1, Math.max(0, (parseInt(String(n).slice(MP_PUB.length + 1), 10) || 1) - 1));
// a public room's card: the first keeps its ids (pubBox, pubJoin...: the menu tour and older code find it by them)
const mpPubCard = (i) => { const id = (x) => i ? '' : ` id="${x}"`; return `<div class="mphead"><span class="mpdot"${id('pubDot')}></span><span class="kicker">Public room${i ? ' ' + (i + 1) : ''}</span><span class="mpsub"${id('pubSub')} hidden></span><span class="mpstat"${id('pubStat')}></span><button class="linkbtn pgo"${id('pubGo')} hidden>Join</button></div>
<div class="pdots"${id('pubDots')}></div><div class="pnow"${id('pubNow')}></div><div class="pprog"${id('pubProg')} hidden></div><div class="mppeers"${id('pubPeers')}></div>
<div class="mprow"><button class="primary mpjoin pjoin"${id('pubJoin')}>Join public room</button><span class="hint phint"${id('pubHint')}></span><button class="linkbtn pinv"${id('pubInvite')} title="Copy a link that opens this game straight into this public room" hidden>Copy invite link</button></div>`; };
const MP_STALL = 30000; // ms: a driver in a public room race whose car hasn't moved for this long is away (paused, a tab in the background, nobody at the keys): they no longer hold up the vote or run the room
const MP_VOTE_MAX = 120000, MP_VOTE_AFTER = 30000; // ms: a vote runs at most this long after it opened, and closes this long after everyone has finished (or after it opened, with nobody racing)
// private rooms are named with three easy words, amber-fox-valley (anyone can still type their own): too many to guess, so
// nobody can find or fill other people's rooms; friends join by the invite link
const MP_WORDS = ['fox', 'owl', 'rally', 'gravel', 'dune', 'pine', 'ridge', 'comet', 'otter', 'maple', 'canyon', 'harbor', 'meadow', 'summit', 'falcon', 'badger', 'cobalt', 'ember', 'frost', 'lynx', 'marble', 'orbit', 'pebble', 'quartz', 'raven', 'saffron', 'tundra', 'willow', 'zephyr', 'alpine', 'birch', 'cedar', 'drift', 'fjord', 'glacier', 'hazel', 'juniper', 'kestrel', 'lagoon', 'mesa', 'oasis', 'prairie', 'reef', 'sierra', 'thistle', 'velvet', 'tiger', 'mango', 'cactus', 'piston'];
const MP_WX = [['clear', 'Clear'], ['wet', 'Rain · snow'], ['sig', 'Stage’s own']], MP_HR = [[0, 'Day'], [1, 'Golden'], [2, 'Night'], ['sig', 'Stage’s own']]; // the vote's weather and hour, the first of each what nobody voting for either gets
const MP_WX0 = MP_WX[0][0], MP_HR0 = MP_HR[0][0];
const MP_WAIT = 10000, MP_LEAD = 3500, MP_GRACE = 3000; // ms: the longest the start waits for loaders; GO this far after everyone is in; a player who hasn't answered by then isn't coming
// the fewest players in a room for a race: alone in one, no race starts (leave the room to drive alone). On the test site
// (rally-staging, as the TEST SITE tag in shell.html tells it) one is enough, so online races can be tried alone there
const MP_MIN = /^rally-staging\./.test(location.hostname) ? 1 : 2, MP_ALONE = 'Waiting for a second player';
const MP_NEXT_ARM = 4000; // ms: the host's second press of Next stage, with players still driving, counts within this long
const MP_LIVE = ['countdown', 'run', 'finish', 'crash', 'replay', 'paused'];
const MP_COLORS = ['#e0533c', '#2f7fd0', '#3aa36b', '#c9a24f', '#9b59b6', '#1fa2a8', '#d0457e', '#7a6a5e']; // a race on a circuit is this many laps
const MP = {
  own: null, wrecks: [], hosted: new Set(), // hosted: the ids of the races I started
  pub: false, site: false, vote: null, lastPv: null, myVote: null, pubInfo: null, // the public room: in it, the website, the vote I run, the last one I saw run, mine, its card
  lobby: null, r: null, code: '', nick: '', race: null, seen: new Map(), remote: new Map(), myFin: null, status: 'off', ui: null,
  async init() {
    if (!MP_ENABLED) return;
    // two homes: inside the Claude artifact (its `room` capability) or on the hosted website (our own server)
    const artifact = !!(window.claude && window.claude.use), site = !artifact && await mpHosted();
    if (!artifact && !site) { TUT.ready = true; TUT.boot(); return; }
    if (site) await ACCT.init(); // the account this device is logged in to (g8a_account)
    this.site = site;
    const own = NAMES.tidy(store.get('qg:nick', '')), ask = !own || NAMES.bad(own); // no name yet, or one that isn't allowed any more (a3_names): asked for below
    this.nick = String((!ask && own) || 'Driver ' + (10 + Math.floor(Math.random() * 90))).slice(0, 18);
    let code = store.get('qg:roomCode', ''); if (!code || /^rally-[a-z0-9]{7}$/.test(code) || MP_WORDS.includes(code)) { code = this.newCode(); store.set('qg:roomCode', code); } // the old generated names (rally-xxxxxxx, one word): three words instead
    this.code = String(code);
    this.buildUI(); this.status = 'checking'; this.renderUI(); TUT.ready = true; TUT.noName = ask; if (!TUT.first) ACCT.opening(ask); // a first opening: after the tutorial (TUT.land)
    const inv = new URLSearchParams(location.search).get('room');
    const invPub = this.site && !!inv && mpIsPub(inv);
    if (inv && !invPub) { this.code = inv.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40) || this.code; store.set('qg:roomCode', this.code); $('mpCode').value = this.code; if (G.sel.tab !== 'multi') { G.sel.tab = 'multi'; saveSel(); renderTitle(); } }
    if (invPub && G.sel.tab !== 'multi') { G.sel.tab = 'multi'; saveSel(); renderTitle(); }
    TUT.boot(); // the tour, if a new player hasn't had it yet (g9x_tutorial)
    if (site) { this.lobby = wsLobby(); this.status = 'ready'; this.renderUI(); this.pubPoll(true); if (invPub) this.join(MP_PUB, true, mpPubIdx(inv)); else if (inv) this.join(this.code); return; }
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
  newCode() { const a = new Uint32Array(3); let w; do { crypto.getRandomValues(a); w = Array.from(a, x => MP_WORDS[x % MP_WORDS.length]).join('-'); } while (w === this.code); return w; }, // three easy words: friends can still type them
  real(o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }, // what others send names cars, paints and stages: only real ones ('constructor' isn't)
  slow: new Map(), // `who`'s last time for something that must not come faster than every ms: true if it does
  soon(what, ms) { const t = performance.now(), l = this.slow.get(what); if (l != null && t - l < ms) return true; if (this.slow.size > 500) this.slow.clear(); this.slow.set(what, t); return false; },
  /* ---------- lobby ---------- */
  // a room: a private one by its name, or (pub) the public room
  async join(code, pub, idx = 0) {
    code = pub ? mpPubName(idx) : String(code || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
    if (!/^[a-z0-9]/.test(code)) { this.note('Room names start with a letter or digit.'); return; }
    if (!pub && this.site && code.startsWith(MP_PUB)) { this.note('That’s the public room’s name: join it with Join public room.'); return; }
    const R = pub && this.pubInfo && Array.isArray(this.pubInfo.rooms) ? this.pubInfo.rooms.find(r => r.i === idx) : null;
    if (R && R.n >= MP_ROOM_MAX) { this.note('That public room is full. Join the next one below.'); return; }
    LB.step('room'); // how far new players get (g8_board)
    if (this.r) await this.leave();
    this.status = 'joining'; this.joinPub = !!pub; this.joinIdx = idx; this.renderUI();
    try { this.r = await this.lobby.join(code); } catch (e) { this.r = null; this.status = 'ready'; this.note(e && e.code === 'not_permitted' ? 'Online races aren’t available for you on this page.' : pub ? 'Could not join the public room: it may be full. Try again.' : 'Could not join the room. Try again.'); this.renderUI(); return; }
    TRAFFIC.def(); // the highway is known only once made: without it a race there would pass by someone who hasn't opened the Traffic tab
    this.pub = !!pub; this.pubIdx = pub ? idx : null; this.vote = null; this.lastPv = null; this.myVote = null;
    if (!pub) { this.code = code; store.set('qg:roomCode', code); }
    this.status = 'in'; this.seen.clear();
    this.offPeers = this.r.onPeers((ch) => this.onPeers(ch), () => { this.status = 'ready'; this.r = null; this.clearRemote(); this.note('The room connection ended.'); this.renderUI(); });
    this.offConn = this.r.onConnection((ok) => { this.connected = ok; this.renderUI(); });
    this.send(true); this.renderUI();
  },
  async leave() {
    const r = this.r; this.r = null; this.race = null; this.last = null; this.lead = null; this.pending = null; this.phase = null; this.rdy = null; clearTimeout(this.buildTm); this.clearRemote(); this.restoreOwn();
    this.pub = false; this.pubIdx = null; this.vote = null; this.lastPv = null; this.myVote = null; this.voteUI(); this.pubPoll(true);
    try { this.offPeers && this.offPeers(); this.offConn && this.offConn(); await (r && r.leave()); } catch (e) { }
    this.status = 'ready'; this.renderUI(); this.restoreEnv(); this.nextUI();
  },
  // a new race: a fresh id in my presence; the others load it when they see it, and I lead its start. In the public room
  // only the vote starts one (pick: its stage and weather), with collisions on and the default physics
  start(pick) {
    if (!this.r || (this.pub && !pick)) return;
    if (this.r.peers().length < MP_MIN) { popup(MP_ALONE); return; } // an online race needs someone to race
    const def = pick ? STAGE_BY_ID[pick.stage] : stageDef(); if (!pick && def && def.maxPlayers && this.r.peers().length > def.maxPlayers) return; // a stage with a few places only (a helicopter start)
    this.restoreOwn(); // a host races on their own settings
    const race = pick ? { id: Math.max(Date.now(), (this.race && this.race.id + 1) || 0), stage: pick.stage, col: true, phys: null, set: pick.set }
      : { id: Math.max(Date.now(), (this.race && this.race.id + 1) || 0), stage: G.sel.stageId === 'random' ? STAGES[0].id : G.sel.stageId, col: this.colPref(), phys: this.physDiff(), set: { tod: G.sel.set.tod, weather: G.sel.set.weather } };
    if (G.sel.tab === 'traffic') { const c = TRAFFIC.ownCfg(); race.stage = 'highway'; race.tr = { dens: c.dens, two: c.two, time: c.time, seed: (Math.random() * 1e9) >>> 0 }; } // the Traffic tab: everyone gets the same traffic (g9t_traffic)
    const exp = new Map(); for (const p of this.r.peers()) if (!p.sameTab) exp.set(p.peer, 'wait'); // everyone in the room now: who the start waits for
    this.hosted.add(race.id); this.lead = { id: race.id, t0: this.clk(), exp, go: null, wt: exp.size };
    this.begin(race, true);
  },
  // restarting (R, the pause and results cards) in an online race: none on a stage (a restart alone left you behind the
  // others with your own clock); the highway, which runs on one clock for everyone, the host starts again for everyone and
  // anyone else can't. True if it was handled here (out of a race you restart alone)
  again() {
    if (this.r && this.race && this.pub) { popup('No restarts in the public room'); return true; }
    if (this.r && this.race && !this.race.tr) { popup('No restarts in an online race'); return true; }
    if (!this.r || !this.race || !this.race.tr) return false;
    if (this.phase === 'load' || this.phase === 'wait') return true; // it is starting already
    if (this.race.by) popup('Only the host can restart the race'); else this.start();
    return true;
  },
  // laps in an online race on a circuit (0 when not in one): lapDone finishes after them (g_game)
  lapsOf() { return this.r && this.race && !this.race.tr && G.st && G.st.loop && G.st.def && G.st.def.id === this.race.stage ? MP_LAPS : 0; },
  // can R and the Restart buttons restart now (no in an online race on a stage)
  canRestart() { return !(this.r && this.race && (!this.race.tr || this.pub)); },
  // the next stage, together: the host's Next stage (results card, Enter, the pad) starts the next stage as a new race
  // for the whole room, through the usual start (loading, grid, shared GO). Anyone else waits for the host. With players
  // still driving, a second press within NEXT_ARM ms confirms (they are pulled into the new race: it is their host's).
  // True if it was handled here (out of a room, or on the highway, nextStage carries on as before)
  next() {
    if (this.r && this.race && this.pub) { popup('The next stage is voted on'); return true; }
    if (!this.r || !this.race || this.race.tr) return false;
    if (this.phase === 'load' || this.phase === 'wait') return true; // it is starting already
    if (this.race.by) { popup('Only the host can start the next stage'); return true; }
    if (this.r.peers().length < MP_MIN) { popup(MP_ALONE); return true; }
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
      else if (this.r.peers().length < MP_MIN) { txt = MP_ALONE; off = true; } // everyone else has left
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
    if (!mine || this.pub) this.useHost(this.pub ? null : race.phys); // the public room: everyone on the defaults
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
    if (this.pub) showMsg(STAGE_BY_ID[race.stage].name + ' · picked by vote', 2.6);
    else if (!mine) showMsg('Race started by ' + this.nickOf(race.by) + (race.col ? ' · collisions on' : ' · no collisions') + (nPhys ? ` · their physics (${nPhys} changed)` : ''), 2.6);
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
      if (this.race && this.race.by && ps.hst === this.race.id && !ch.peers.some(q => q.peer === this.race.by)) this.race.by = p.peer; // my host, back under a new room id (it reconnected); only once the old one is gone, or anyone could claim it
      // follow a race only when its host (hst: the one leading it) STARTS one while I can see them (not one already running
      // when I arrive, nor a guest's race coming back after their reconnect), and only
      // on a stage the Multiplayer tab can start (the campaign's, or the highway with its traffic): never the tutorial or a daily
      const prev = this.seen.get(p.peer);
      if (race && Number.isInteger(race.id) && race.id < 1e15 && ps.hst === race.id && !ps.out && this.real(STAGE_BY_ID, race.stage) && (race.stage === 'highway' ? !!race.tr && typeof race.tr === 'object' : (CAMPAIGN.includes(race.stage) || MP_ONLY.includes(race.stage)) && !race.tr) && prev !== undefined && prev !== race.id && (!this.race || race.id > this.race.id) && (!this.pub || (p.peer === this.coordId() && !race.tr))) {
        if (this.soon('race:' + p.peer, 2500)) continue; // (not marked as seen: a real host's next update starts it)
        const r = { id: race.id, stage: race.stage, col: this.pub || !!race.col, phys: !this.pub && race.phys && typeof race.phys === 'object' ? race.phys : null, set: this.envIn(race.set), by: p.peer };
        if (race.tr && typeof race.tr === 'object') r.tr = { dens: +race.tr.dens || 0, two: !!race.tr.two, time: +race.tr.time || 120, seed: race.tr.seed >>> 0 };
        // still driving someone else's race: finish it first (the host of my race starting a new one has left mine)
        if (this.busy() && p.peer !== this.race.by && !this.pub) { this.pending = r; popup(this.nickOf(p.peer) + ' started a new race · finish yours to join'); }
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
    if (R.by && !(R.tr && this.phase === 'go') && !this.pub) { // (the highway runs on without its host; the public room has none)
      if (!h) { this.kick('The host left the room.'); return; }
      if (!hs.race || (hs.race.id === R.id && hs.out)) { this.kick(String(hs.nick || 'The host').slice(0, 18) + ' (the host) went back to the menu.'); return; }
    }
    if (this.phase !== 'wait') return;
    let go = null, wt = 0;
    if (!R.by) { const L = this.lead; if (L && L.id === R.id) { go = L.go; wt = L.wt; } else go = this.waitT0; }
    else {
      if (hs.race && hs.race.id === R.id) { this.clockSample(h, hs); if (typeof hs.go === 'number') go = hs.go - this.offset(); if (go != null && !(go - now < MP_LEAD + MP_WAIT + 15000)) go = null; wt = +hs.wt || 0; } // (a GO further ahead than an honest lead ever sets is ignored: the fallback below starts the race)
      if (go == null && (now - this.waitT0 > MP_WAIT + 8000 || (this.pub && !h))) { if (R.goFix == null) R.goFix = now + 3000; go = R.goFix; } // the lead never said GO (or left the public room before it): go on without it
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
    const P = { nick: this.nick, uni: UNI.wear(), car: G.carKey, skin: CAMP.skinOf(G.carKey), s: RV.on ? 'results' : G.state, race: R ? { id: R.id, stage: R.stage, col: !!R.col, phys: R.phys || null, set: R.set || null, tr: R.tr || null } : null, out: out ? 1 : null, prog: out ? this.last.prog : +prog.toFixed(4), lap, fin: out ? this.last.fin : this.myFin, crashed: G.state === 'crash' || (G.state === 'replay' && !RV.on), jd: G.jumpDist != null ? +G.jumpDist.toFixed(1) : null, fl: TRAFFIC.flashOut(), rw: railOut() }; // jd: a ski jump's distance (c4_alpine); fl: my last headlight flashes on the highway (g9t_traffic); rw: the railway's train, timed to me (c4_alpine)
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
    // the public room's vote: the one running it says which round, the stages and the time left; everyone sends their own vote
    const V = this.pub && this.vote; P.pv = V ? { r: V.r, o: V.o, left: Math.max(0, Math.round(V.end - Date.now())) } : null;
    P.vt = this.pub && this.myVote ? this.myVote : null;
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
    if (this.pub) this.pubStep();
    // my finish: a stage's finish line, or MP_LAPS laps on a circuit
    if (this.race && this.phase === 'go' && this.myFin == null && G.st && G.st.def && G.st.def.id === this.race.stage) {
      if (['finish', 'results'].includes(G.state)) this.myFin = this.race.tr ? Math.round(TRAFFIC.finalDist()) : +(G.runTime + penTotal()).toFixed(2); // the highway: metres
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
        const wet = cr.mat === 'water', near = Math.hypot(o.position.x - G.car.x, o.position.z - G.car.z) < 120; // into the water: it sinks whole, with a splash
        if (wet) { splash(o.position.x, o.position.y, o.position.z, 0, 0, 30, 1.6); if (near) AU.splash && AU.splash(1); }
        else { DAMAGE.apply(R.cm, info, 1); DAMAGE.shatter(R.cm, info, { x: info.vx, z: info.vz }, GFX.scene); if (near) AU.crash(+cr.imp || 15, info.sev, this.real(IMPACT_MAT, cr.mat) ? cr.mat : null); }
        RV.crash('p:' + p.peer, info, +cr.imp || 15, wet ? 'water' : this.real(IMPACT_MAT, cr.mat) ? cr.mat : null);
        popup(String(ps.nick || 'Driver').slice(0, 18) + ' crashed');
      } else if (!cr && R.crashN != null && !this.soon('fix:' + p.peer, 1000)) R = this.respawn(p.peer, R);
      DAMAGE.update(R.cm, dt, G.st);
      // their crane: same spot, hook on the car as I draw it; the lift time runs on from their last update
      const lf = Array.isArray(ps.lift) && ps.lift.length === 6 && ps.lift.every(n => Math.abs(+n) < 1e5) ? ps.lift.map(Number) : null;
      if (lf) {
        if (!R.crane) R.crane = CRANE.build();
        RV.lift('p:' + p.peer, { x: lf[0], y: lf[1], z: lf[2], ry: lf[3] }, lf[4], lf[5]);
        CRANE.place(R.crane, { x: lf[0], y: lf[1], z: lf[2], ry: lf[3] });
        CRANE.draw(R.crane, Math.min(CRANE_T, lf[5] + (Date.now() - p.updatedAt) / 1000), lf[4], o);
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
  hostEnv() { return this.race && (this.race.by || this.pub) ? this.race.set : null; }, // the public room's: the vote's
  sendTod() { if (this.race && !this.race.by && this.race.set) { this.race.set.tod = G.sel.set.tod; this.send(true); } },
  restoreEnv() {
    if (!G.envHost || this.race || G.state !== 'title') return;
    G.envHost = false;
    withLoader(() => { if (!this.race && G.state === 'title') { newStage(G.opts.seed); renderTitle(); } });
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
      rows.push({ me, peer: p.peer, car: me ? G.carKey : ps.car, nick: me ? this.nick : String(ps.nick || 'Driver').slice(0, 18), uni: me ? UNI.wear() : ps.uni, fin, prog, out: me ? G.state === 'crash' || (G.state === 'replay' && !RV.on) : !!ps.crashed, left: !me && !!ps.out });
    }
    if (!rows.some(r => r.me)) rows.push({ me: true, peer: this.myId(), car: G.carKey, nick: this.nick, uni: UNI.wear(), fin: this.myFin, prog: 0 });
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
  /* ---------- the public room: no host (see the header) ---------- */
  // who runs it: whoever has been in the room longest (the room's j; then the id, so every screen agrees)
  // (an away driver only if everyone is away: `stalled`)
  coordId() {
    let best = null, bj = Infinity, ps = this.r.peers();
    if (this.pub) { const here = ps.filter(p => !this.stalled(p)); if (here.length) ps = here; }
    for (const p of ps) { const j = p.presence && typeof p.presence.j === 'number' ? p.presence.j : Infinity; if (j < bj || (j === bj && (best == null || String(p.peer) < String(best)))) { bj = j; best = p.peer; } }
    return best;
  },
  // the room's newest race (null: nobody has raced) and how many in it have finished and are still driving
  roomRace(peers) {
    let R = null; for (const p of peers) { const r = (p.presence || {}).race; if (r && Number.isInteger(r.id) && (!R || r.id > R.id)) R = r; }
    if (!R) return null;
    const ps = peers.filter(p => (p.presence || {}).race && p.presence.race.id === R.id), fin = (p) => typeof p.presence.fin === 'number';
    const cars = peers.filter(p => { const q = p.presence || {}; return q.race && q.race.id === R.id && (typeof q.fin === 'number' || !q.out); })
      .map(p => { const q = p.presence || {}; return { f: typeof q.fin === 'number' ? 1 : mpShare(R.stage, q.prog), col: this.colorOf(p.peer) }; }); // each car's share of the stage: the public room's panel (pubProgUI)
    return { id: R.id, stage: R.stage, fin: ps.filter(fin).length, drv: ps.filter(p => !fin(p) && !p.presence.out && !(this.pub && this.stalled(p))).length, cars }; // an away driver isn't driving: the vote opens without them
  },
  // a player in a race they haven't finished whose car hasn't moved 3 m in MP_STALL ms: every screen tells from the
  // presence it gets (mine from my own), so they agree on who runs the room. A tab in the background sends no presence
  // (only the heartbeat), so it reads as standing still
  stalled(p) {
    const q = p.presence || {}, r = q.race, M = this.moved || (this.moved = new Map());
    if (!r || q.out || typeof q.fin === 'number') { M.delete(p.peer); return false; }
    const pos = Array.isArray(q.pose) ? [+q.pose[0] || 0, +q.pose[2] || 0] : null, m = M.get(p.peer), t = Date.now();
    if (!m || m.id !== r.id || (pos && m.pos && Math.hypot(pos[0] - m.pos[0], pos[1] - m.pos[1]) > 3)) { M.set(p.peer, { id: r.id, pos, t }); return false; }
    if (!m.pos && pos) m.pos = pos;
    return t - m.t > MP_STALL;
  },
  // the vote as the room sees it: mine if I run it, else the runner's as it last said (its end on my clock)
  shownVote() {
    if (!this.pub || !this.r) return null;
    if (this.vote) return this.vote;
    const c = this.coordId(), p = this.r.peers().find(q => q.peer === c), pv = p && !p.sameTab && p.presence && p.presence.pv;
    if (!(pv && Number.isInteger(pv.r) && Array.isArray(pv.o))) return null;
    const o = pv.o.filter(id => id === 'random' || (this.real(STAGE_BY_ID, id) && (CAMPAIGN.includes(id) || MP_ONLY.includes(id)))).slice(0, 6);
    return o.length ? (this.lastPv = { r: pv.r, o, end: p.updatedAt + clamp(+pv.left || 0, 0, MP_VOTE_MAX) }) : null;
  },
  // every frame in the public room: the one running it opens votes, closes them and starts the winner
  pubStep() {
    const peers = this.r.peers(), me = this.myId();
    if (me && this.coordId() === me) {
      const t = Date.now();
      if (!this.vote && this.lastPv && this.lastPv.end > t) { const end = Math.max(this.lastPv.end, t + 3000); this.vote = { r: this.lastPv.r, o: this.lastPv.o, open: end - MP_VOTE_MAX, done: null, end }; } // the one running it left: its vote carries on
      this.lastPv = null;
      const cur = this.roomRace(peers), starting = this.race && (this.phase === 'load' || this.phase === 'wait');
      if (peers.length < MP_MIN) { if (this.vote) { this.vote = null; this.send(true); } } // alone in it: no vote and no race (one open is called off)
      else if (!this.vote) { if (!starting && (!cur || cur.fin > 0 || cur.drv === 0)) this.openVote(peers, cur); }
      else {
        const V = this.vote;
        if (!cur || cur.drv === 0) { if (V.done == null) V.done = t; } else V.done = null;
        V.end = Math.min(V.open + MP_VOTE_MAX, V.done != null ? V.done + MP_VOTE_AFTER : Infinity);
        if (t >= V.end) this.closeVote(peers, cur);
      }
    } else if (this.vote) this.vote = null; // someone else runs it now
    this.voteUI();
    const t = performance.now(); if (t - (this.progAt || 0) > 250) { this.progAt = t; this.pubNextUI(); this.pubProgUI(); } // the race's progress, four times a second
  },
  // in the menu in the public room while a race is on: how far along it everyone is, under "… is running", or under the
  // vote's pill once a vote is open (it takes the details' place, pubNext with them)
  pubProgUI() {
    let box = $('pubRun'); if (!box) { box = el('div', 'pprog'); box.id = 'pubRun'; box.hidden = true; }
    const vote = $('pvVote'), inVote = !!vote && !vote.hidden && vote.parentNode === document.querySelector('.tdetail');
    const cur = this.pub && this.r && G.state === 'title' && G.sel.tab === 'multi' ? this.roomRace(this.r.peers()) : null, on = !!(cur && cur.drv && cur.cars.length);
    const host = inVote ? vote : $('pubNext'); if (host && box.parentNode !== host) { if (inVote) vote.insertBefore(box, vote.querySelector('.vopts')); else host.appendChild(box); box._k = null; }
    mpProgBar(box, on ? cur.cars : [], on ? (inVote ? `${STAGE_BY_ID[cur.stage] ? STAGE_BY_ID[cur.stage].name : 'The race'} · ` : '') + mpProgLabel(cur.cars, cur.fin) : '');
  },
  // stages a race can go to: the Multiplayer tab's, not the one just raced, none with fewer places than the room
  votePool(peers, cur) { const n = peers.length; return CAMPAIGN.concat(MP_ONLY).filter(id => id !== (cur && cur.stage) && !(STAGE_BY_ID[id].maxPlayers && n > STAGE_BY_ID[id].maxPlayers)); },
  openVote(peers, cur) {
    const pool = this.votePool(peers, cur), o = pool.filter(id => MP_ONLY.includes(id)); // the party stages (Meltdown) always on the ballot, unless just raced
    for (const id of o) pool.splice(pool.indexOf(id), 1);
    while (o.length < 5 && pool.length) o.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    o.push('random'); const t = Date.now();
    this.vote = { r: t, o, open: t, done: null, end: t + MP_VOTE_MAX }; this.send(true);
  },
  // the most votes wins (a tie is drawn; no votes: any of the six); the weather and the hour the same way, else Clear and Day
  closeVote(peers, cur) {
    const V = this.vote; this.vote = null; if (peers.length < MP_MIN) return;
    const votes = peers.map(p => p.sameTab ? this.myVote : (p.presence || {}).vt).filter(v => v && v.r === V.r);
    const any = (a) => a[Math.floor(Math.random() * a.length)];
    const top = (key, opts) => { const c = new Map(); for (const v of votes) if (opts.includes(v[key])) c.set(v[key], (c.get(v[key]) || 0) + 1); const m = Math.max(0, ...c.values()), best = [...c].filter(([, x]) => x === m).map(([k]) => k); return best.length ? any(best) : null; };
    let stage = top('s', V.o) || any(V.o);
    if (stage === 'random') stage = any(this.votePool(peers, cur).filter(id => !MP_ONLY.includes(id))) || CAMPAIGN[0]; // a random stage is a rally stage
    const w = top('w', MP_WX.map(x => x[0])), h = top('h', MP_HR.map(x => x[0]));
    this.start({ stage, set: { tod: h == null ? MP_HR0 : h, weather: w || MP_WX0 } });
  },
  castVote(k, v) { const V = this.shownVote(); if (!V) return; if (!this.myVote || this.myVote.r !== V.r) this.myVote = { r: V.r }; this.myVote[k] = v; this.send(true); this.voteUI(); },
  // the vote: beside the results card, or in the menu in place of the stage's details. Six stages two wide, then the weather and the hour
  voteUI() {
    const box = $('pvVote'); if (!box) return;
    const V = this.shownVote(), resO = $('results'), det = document.querySelector('.tdetail');
    const res = G.state === 'results' && !resO.hidden, menu = G.state === 'title' && G.sel.tab === 'multi' && !(this.race && (this.phase === 'load' || this.phase === 'wait'));
    if (!V || !(res || menu)) { if (!box.hidden) { box.hidden = true; resO.classList.remove('pv'); det.classList.remove('pvmenu'); this.fitRes(true); } return; }
    if (res && box.parentNode !== resO) resO.appendChild(box);
    if (menu && box.parentNode !== det) det.insertBefore(box, det.firstChild);
    box.hidden = false; resO.classList.toggle('pv', res); det.classList.toggle('pvmenu', menu);
    if (this.myVote && this.myVote.r !== V.r) this.myVote = null;
    const grid = box.querySelector('.vgrid');
    if (box._r !== V.r || box._o !== V.o.join()) { // a new round: its six cards
      box._r = V.r; box._o = V.o.join(); grid.textContent = '';
      for (const id of V.o) {
        const b = document.createElement('button'); b.className = 'scard'; b.dataset.id = id;
        const pk = document.createElement('span'); pk.className = 'pk'; const src = SCARD.canvas(id), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); pk.append(c);
        const vc = document.createElement('span'); vc.className = 'vc'; vc.hidden = true;
        const cap = document.createElement('span'); cap.className = 'cap'; cap.append(el('span', 'nm', id === 'random' ? 'Random stage' : STAGE_BY_ID[id].name), el('span', 'bt', ''));
        b.append(pk, vc, cap); b.onclick = () => this.castVote('s', id); grid.appendChild(b);
      }
    }
    const peers = this.r.peers(), votes = peers.map(p => ({ peer: p.peer, v: p.sameTab ? this.myVote : (p.presence || {}).vt })).filter(x => x.v && x.v.r === V.r), mv = this.myVote || {};
    const left = Math.max(0, Math.ceil((V.end - Date.now()) / 1000)), n = votes.filter(x => V.o.includes(x.v.s)).length;
    const key = [left, n, peers.length, votes.map(x => x.peer + x.v.s + x.v.w + x.v.h).join()].join('|');
    if (key !== box._k) {
      box._k = key;
      box.querySelector('.vt').textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`;
      box.querySelector('.vn').textContent = `${n} of ${peers.length} voted`;
      for (const b of grid.children) {
        const id = b.dataset.id, who = votes.filter(x => x.v.s === id), vc = b.querySelector('.vc');
        b.setAttribute('aria-pressed', String(mv.s === id)); b.querySelector('.bt').textContent = mv.s === id ? 'your vote' : '';
        vc.hidden = !who.length; vc.textContent = '';
        for (const x of who) { const d = document.createElement('i'); d.style.background = this.colorOf(x.peer); vc.appendChild(d); }
        if (who.length) vc.appendChild(el('span', null, String(who.length)));
      }
      for (const seg of box.querySelectorAll('.seg')) { // each pill: your vote filled, what would win now outlined (nobody voting: the first)
        const k = seg.dataset.k, bs = [...seg.querySelectorAll('button')], val = (b) => k === 'h' && b.dataset.v !== 'sig' ? +b.dataset.v : b.dataset.v;
        const cs = bs.map(b => votes.filter(x => x.v[k] === val(b)).length), top = Math.max(...cs);
        bs.forEach((b, j) => { b.setAttribute('aria-pressed', String(mv[k] === val(b))); b.classList.toggle('lead', top ? cs[j] === top : j === 0); b.textContent = b.dataset.l; if (cs[j]) b.appendChild(el('sup', null, String(cs[j]))); });
      }
    }
    if (res) this.fitRes();
  },
  // results and vote side by side, top and bottom in line (a wide screen; narrower, the vote goes under the card)
  fitRes(off) {
    const card = $('results').querySelector('.card.res'), box = $('pvVote'); if (!card || !box) return;
    if (off || box.hidden || box.parentNode !== $('results') || window.innerWidth < 900) { card.style.minHeight = ''; box.style.height = ''; return; }
    const t = performance.now(); if (t - (this.fitAt || 0) < 300) return; this.fitAt = t;
    card.style.minHeight = ''; box.style.height = '';
    const H = Math.min(Math.max(card.offsetHeight, box.offsetHeight), $('results').clientHeight - 16);
    card.style.minHeight = H + 'px'; box.style.height = H + 'px';
  },
  // the public room's card before joining: how many are in it and what they race (the server's /api/room), every 8 s on the Multiplayer tab
  pubPoll(now) {
    if (!this.site) return;
    clearTimeout(this.pollTm); this.pollTm = setTimeout(() => this.pubPoll(), 8000);
    if (!now && (this.pub || G.state !== 'title' || G.sel.tab !== 'multi' || document.hidden)) return;
    const dev = store.get('qg:device', '');
    fetch('/api/room', { cache: 'no-store', headers: /^[0-9a-f]{32}$/.test(dev) ? { 'x-qg-dev': dev } : {} }).then(r => r.ok ? r.json() : null).then(j => { if (j && typeof j.n === 'number') { this.pubInfo = j; this.renderUI(); } }).catch(() => { });
  },
  // a room race just finished: its standings instead of medals (g_game showResults); the public room has no Next or Retry
  roomRes() {
    const card = $('results').querySelector('.card.res'), room = !!(this.r && this.race && !this.race.tr); // (the highway keeps its own results)
    card.classList.toggle('room', room); card.classList.toggle('pub', room && this.pub);
    if (room) $('resKicker').textContent = `${STAGE_BY_ID[this.race.stage] ? STAGE_BY_ID[this.race.stage].name : ''} · ${this.pub ? 'Public room' + (this.pubIdx ? ' ' + (this.pubIdx + 1) : '') : 'Room ' + this.code}`;
    return room;
  },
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
.mppeers{font-size:12.5px;color:var(--ink-2);line-height:1.5;display:flex;flex-direction:column;gap:3px}
.mpp{display:flex;align-items:baseline;gap:8px;white-space:nowrap}.mpp b{font-weight:400;color:var(--ink);flex:none;max-width:55%;overflow:hidden;text-overflow:ellipsis}.mpp.me b{color:var(--accent)}
.mpp .mpc{width:9px;height:9px;border-radius:50%;align-self:center;flex:none}.mpp .mpcar{color:var(--ink-3);font-size:11.5px;flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis}.mpp .mpdo{font-size:11.5px;color:var(--ink-3);flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.mprace{border-top:1px solid var(--hair);padding-top:12px;display:flex;flex-direction:column;gap:10px}
.mprace .choices{display:flex;gap:4px 14px;align-items:baseline}
.mpnote{font-size:12px;color:var(--accent);min-height:1em}#mpBox.in .mpnote:empty{display:none}
.mptag{position:absolute;left:0;top:0;font-family:var(--f-mono);font-size:11px;color:var(--ink);background:var(--paper);padding:1px 6px;white-space:nowrap;pointer-events:none;z-index:3}
#mpDots{position:absolute;left:0;right:0;top:0;height:0}
#mpDots i{position:absolute;top:-5px;width:11px;height:11px;margin-left:-5.5px;border-radius:50%;box-shadow:0 0 0 1.5px var(--paper);transition:left .25s linear}
#mpDots i.me{width:13px;height:13px;margin-left:-6.5px;top:-6px;box-shadow:0 0 0 2px var(--paper),0 0 0 3px var(--ink)}
#mpDots i b{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);font:400 10px/1 var(--f-mono);white-space:nowrap;background:var(--paper);padding:1px 4px}
#mpBoard{position:absolute;left:max(28px,env(safe-area-inset-left,0px));top:calc(max(22px,env(safe-area-inset-top,0px)) + 96px);font-family:var(--f-mono);font-size:12px;color:var(--ink);background:var(--paper);padding:6px 10px;z-index:3;pointer-events:none;line-height:1.55;min-width:11em}
#mpBoard .me{color:var(--accent)}
.res #mpRes{margin-top:10px;font-family:var(--f-mono);font-size:12.5px;line-height:1.6}
.mpbox.tight{gap:7px;padding:10px 14px}.mpctx{font-size:12px;color:var(--ink-2);margin-top:-3px}
.pubbox{border-color:var(--accent)}.pubbox.fold{border-color:var(--hair);padding-top:9px;padding-bottom:9px}.pubbox .mpsub{flex:1;min-width:0;font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pubbox .pgo{flex:none}.pubbox .pnow{font-size:12.5px;color:var(--ink-2);line-height:1.45}.pubbox .pnow b{font-weight:400;color:var(--ink)}.pubbox .pnow .pday{display:block;color:var(--ink-3)}
.pubbox .pdots{display:flex;gap:5px}.pubbox .pdots i{width:9px;height:9px;border-radius:50%}.pubbox .pdots i.e{box-shadow:inset 0 0 0 1px var(--ink-3)}
.mpbtn2{border:1px solid var(--ink);background:transparent;color:var(--ink)}
#pubNext{background:var(--paper);border:1px solid var(--hair);padding:12px 14px;display:flex;flex-direction:column;gap:6px;margin-top:auto}
#pubNext .pn{font-size:15px;color:var(--ink)}
.pprog{display:flex;flex-direction:column;gap:5px;padding:4px 5px 0}.pprog[hidden]{display:none}
.pprog .ptrack{position:relative;height:4px;border-radius:2px;background:var(--hair)}.pprog .pfill{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--accent);transition:width .25s linear}
.pprog .pcar{position:absolute;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;box-shadow:0 0 0 1.5px var(--paper-solid,#fff);transition:left .25s linear}
.pprog .plab{font:11.5px var(--f-mono);color:var(--ink-3)}
#pvVote .pprog{align-self:stretch;background:var(--paper-solid);border-radius:12px;padding:10px 14px 8px;box-shadow:0 6px 24px rgba(20,18,14,.18)}
.card.res.room #resMedals,.card.res.room #resDelta,.card.res.room #resBest,.card.res.room #resNoMedal,.card.res.pub #resNext,.card.res.room #resRetry{display:none!important}
.card.res.room #mpRes{margin:6px 0 4px;font-family:inherit}
.rstand{display:flex;flex-direction:column;margin:0 -10px}
.rstand .r{display:grid;grid-template-columns:20px 10px minmax(0,1fr) auto 60px;gap:0 10px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--hair)}
.rstand .r:last-child{border-bottom:0}.rstand .p{font-family:var(--f-mono);font-size:12px;color:var(--ink-3)}.rstand .d{width:9px;height:9px;border-radius:50%}
.rstand .nm{font-size:14px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rstand .nm small{font-size:11px;color:var(--ink-3);margin-left:6px}
.rstand .t{font-family:var(--f-mono);font-size:13.5px;color:var(--ink);text-align:right}.rstand .g{font-family:var(--f-mono);font-size:12px;color:var(--ink-3);text-align:right}
.rstand .r.me{background:rgba(181,101,63,.09);box-shadow:inset 2px 0 0 var(--accent)}.rstand .r.me .nm{color:var(--accent)}.rstand .r.me .g{color:var(--accent)}
.rstand .r.left .nm,.rstand .r.left .t{color:var(--ink-3)}
.rstand .bar{height:3px;background:var(--hair);position:relative;width:70px;margin-left:auto}.rstand .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--ink-3)}
#pvVote{display:flex;flex-direction:column;justify-content:space-between;gap:12px;width:min(470px,100%);flex:none}#pvVote[hidden]{display:none}
#pvVote .pill{align-self:flex-start;display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 14px;background:var(--paper-solid);padding:8px 16px;border-radius:999px;box-shadow:0 6px 24px rgba(20,18,14,.18)}
#pvVote .vt{font-family:var(--f-mono);font-size:20px;color:var(--ink)}#pvVote .vn{font-size:12px;color:var(--ink-3)}
#pvVote .vgrid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#pvVote .scard{box-shadow:0 0 0 1px rgba(255,255,255,.5),0 8px 26px rgba(20,18,14,.22)}#pvVote .scard[aria-pressed="true"]{box-shadow:0 0 0 2.5px var(--accent),0 8px 26px rgba(20,18,14,.28)}
#pvVote .scard .cap{grid-template-columns:1fr auto}#pvVote .scard .bt{color:var(--accent);font-family:inherit;font-size:11.5px}
#pvVote .vc{position:absolute;right:7px;top:6px;display:flex;gap:3px;align-items:center;background:rgba(42,40,36,.5);border-radius:8px;padding:3px 6px;color:#fff;font:11px var(--f-mono)}#pvVote .vc[hidden]{display:none}
#pvVote .vc i{width:7px;height:7px;border-radius:50%;box-shadow:0 0 0 1px rgba(255,255,255,.8)}#pvVote .vc span{margin-left:2px}
#pvVote .vopts{display:flex;flex-wrap:wrap;gap:8px 10px}
#pvVote .seg{display:inline-flex;align-items:center;gap:2px;background:var(--paper-solid);border-radius:999px;padding:4px;box-shadow:0 6px 24px rgba(20,18,14,.18)}
#pvVote .seg .k{color:var(--ink-3);font-size:10.5px;letter-spacing:.18em;text-transform:uppercase;padding:0 8px 0 10px}
#pvVote .seg button{font:inherit;font-size:12.5px;color:var(--ink-2);background:none;border:0;border-radius:999px;padding:5px 11px;cursor:pointer;white-space:nowrap}
#pvVote .seg button:hover{color:var(--ink)}#pvVote .seg button.lead{color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink-3)}
#pvVote .seg button[aria-pressed="true"]{background:var(--ink);color:var(--paper-solid);box-shadow:none}
#pvVote .seg sup{font:10px var(--f-mono);margin-left:4px;vertical-align:4px;opacity:.8}
#results.pv{gap:28px}
.tlist.pubin #stageList{display:none!important}
.tdetail.pvmenu>:not(#pvVote){display:none!important}.tdetail.pvmenu #pvVote{width:100%;justify-content:flex-start}
@media (max-width:899px){#results.pv{flex-direction:column;justify-content:flex-start;overflow-y:auto}#results.pv .card.res{max-height:none;flex:none;overflow:visible}#results.pv #pvVote{margin-bottom:16px}}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.className = 'mpbox'; box.id = 'mpBox';
    // the lobby: its own card at the top of the Multiplayer tab's left column; the race box beside the stage details
    box.className = 'mpbox tight';
    box.innerHTML = `<div class="mphead"><span class="mpdot" id="mpDot"></span><span class="kicker">Private room<span id="mpN"></span></span><span class="mpstat" id="mpStat"></span></div>
<div class="mpctx" id="mpCtx">Only for friends: they type the room name or open your invite link.</div>
<div class="mpfield"><span class="hint">Your name</span><input id="mpNick" maxlength="18" autocomplete="off" aria-label="Your name in online races"><button class="linkbtn" id="mpName" title="Your username is set in Settings">Settings</button></div>
<div class="mpfield"><span class="hint">Room</span><input id="mpCode" maxlength="40" autocomplete="off" aria-label="Room name"><button class="linkbtn" id="mpNew" title="A fresh room name">New</button></div>
<div class="mppeers" id="mpPeers"></div>
<div class="mprow"><button class="primary mpjoin" id="mpJoin"></button><button class="linkbtn" id="mpInvite" title="Copy a link that opens this game straight into the room">Copy invite link</button></div>
<div class="mprow" hidden><button class="linkbtn" id="mpFix"></button></div><div class="mpnote" id="mpNote"></div>`;
    const tl = document.querySelector('.tlist'); tl.insertBefore(box, $('stageList'));
    // the public room's card, above the private one (the website only)
    const pb = document.createElement('div'); pb.className = 'mpbox pubbox'; pb.id = 'pubBox'; pb.style.display = 'none';
    pb.innerHTML = mpPubCard(0);
    tl.insertBefore(pb, box); this.pubCards = []; this.pubCard(0);
    // the vote (voteUI moves it beside the results card or into the menu) and, in the menu, what the public room is doing
    const pv = document.createElement('div'); pv.id = 'pvVote'; pv.hidden = true;
    const opt = (k, list) => list.map(([v, l]) => `<button data-k="${k}" data-v="${v}" data-l="${l}">${l}</button>`).join('');
    pv.innerHTML = `<div class="pill"><span class="kicker">Vote for the next stage</span><span class="vt"></span><span class="vn"></span></div>
<div class="vopts"><div class="seg" data-k="w"><span class="k">Weather</span>${opt('w', MP_WX)}</div><div class="seg" data-k="h"><span class="k">Time</span>${opt('h', MP_HR)}</div></div><div class="vgrid"></div>`;
    for (const b of pv.querySelectorAll('.seg button')) b.onclick = () => this.castVote(b.dataset.k, b.dataset.k === 'h' && b.dataset.v !== 'sig' ? +b.dataset.v : b.dataset.v);
    document.body.appendChild(pv);
    const nx = document.createElement('div'); nx.id = 'pubNext'; nx.style.display = 'none'; nx.innerHTML = '<span class="kicker">Next race</span><span class="pn" id="pubNextT"></span><span class="hint" id="pubNextH"></span>';
    const race = document.createElement('div'); race.className = 'mprace'; race.id = 'mpRace';
    race.innerHTML = `<div class="kicker">Race for everyone in the room</div>
<div class="choices" id="mpColGrp" role="group" aria-label="Collisions"><span class="hint">Cars collide</span><button class="choice" id="mpColOn">On</button><button class="choice" id="mpColOff">Off</button><button class="linkbtn" id="mpCol" hidden></button></div>
<div class="mprow"><button class="primary" id="mpStart">Start race for everyone</button><span class="hint" id="mpStartHint"></span></div>`;
    const anchor = document.querySelector('.tdetail .startrow'); anchor.parentNode.insertBefore(race, anchor); anchor.parentNode.insertBefore(nx, anchor);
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
  note(t, ms = 5000) { // in a room the empty note takes no room, so the stage grid is fitted again as it comes and goes
    const show = (v) => { if (!$('mpNote')) return; $('mpNote').textContent = v; if (typeof SCARD !== 'undefined') SCARD.fit(); };
    this.noteT = t; show(t); clearTimeout(this.noteTm); this.noteTm = setTimeout(() => show(''), ms);
  },
  renderUI() {
    if (!$('mpBox')) return;
    const tab = G.sel.tab === 'multi' || G.sel.tab === 'traffic', blocked = this.status === 'blocked' || this.status === 'checking', inRoom = !!this.r;
    $('mpBox').style.display = tab && !this.pub ? '' : 'none'; $('mpRace').style.display = tab && inRoom && !this.pub ? '' : 'none';
    $('pubBox').style.display = G.sel.tab === 'multi' && this.site && !blocked ? '' : 'none';
    document.querySelector('.tlist').classList.toggle('pubin', G.sel.tab === 'multi' && !!this.pub); // the public room picks its stages by vote: no list
    if (tab) $('startBtn').textContent = inRoom ? (G.sel.tab === 'traffic' ? 'Play alone' : 'Practice alone') : G.sel.tab === 'traffic' ? 'Play' : 'Start stage';
    // in any room the stage card's own start button is gone ("Practice alone" was a trap: pressed by accident, you then
    // miss your friends' race); the race button starts the stage, and Enter presses that (soloOff). To drive alone, leave the room
    $('startBtn').parentNode.style.display = this.soloOff() ? 'none' : '';
    mpOnlyBtn(); // Meltdown out of a room: 'Join a room to race' (g_game)
    const priv = inRoom && !this.pub; // in a private room its card folds: no name or room field (the header has the room, Settings the name), a line per player, Leave and the invite link at its foot
    $('mpBox').classList.toggle('in', priv); for (const id of ['mpNick', 'mpCode']) $(id).parentNode.hidden = blocked || priv;
    $('mpJoin').parentNode.hidden = blocked; $('mpFix').parentNode.hidden = true; $('mpN').textContent = '';
    const dot = $('mpDot'), stat = $('mpStat'), pe = $('mpPeers');
    if (blocked) {
      const why = { checking: 'Checking whether online races work here…', prompt: 'Online races need your permission on this page.', denied: 'Online races are switched off for this page in your permissions.', unavailable: 'Online races aren’t available in this view.' };
      dot.className = 'mpdot'; stat.textContent = ''; $('mpCtx').hidden = true; pe.hidden = false;
      pe.textContent = why[this.status === 'checking' ? 'checking' : this.permState] || why.unavailable;
      if (this.status === 'blocked' && (this.permState === 'prompt' || this.permState === 'denied')) { $('mpFix').parentNode.hidden = false; $('mpFix').textContent = this.permState === 'prompt' ? 'Enable online races' : 'Open permissions'; }
      return;
    }
    const joining = this.status === 'joining' && !this.joinPub, live = inRoom && this.connected !== false;
    dot.className = 'mpdot' + (live ? ' on' : inRoom || joining ? ' wait' : '');
    stat.textContent = inRoom && !this.pub ? (this.connected === false ? 'reconnecting…' : this.code) : joining ? 'joining…' : 'not in a room';
    $('mpJoin').textContent = priv ? 'Leave room' : joining ? 'Joining…' : 'Join room'; $('mpJoin').disabled = this.status === 'joining';
    $('mpJoin').className = priv ? 'linkbtn' : 'primary mpjoin';
    $('mpNick').disabled = ACCT.on; $('mpName').hidden = !ACCT.on; // the website: the username, set in Settings → Account (the artifact has no accounts)
    $('mpCode').disabled = priv; $('mpNew').hidden = priv;
    $('mpColOn').setAttribute('aria-pressed', String(this.colPref())); $('mpColOff').setAttribute('aria-pressed', String(!this.colPref()));
    $('mpCtx').hidden = priv; pe.hidden = !priv; pe.textContent = '';
    this.renderPub(); this.pubNextUI(); this.pubProgUI();
    if (priv) {
      const n = this.peerList(pe); $('mpN').textContent = ` · ${n} in it`;
      const def = stageDef(), full = def && def.maxPlayers && n > def.maxPlayers, alone = n < MP_MIN;
      $('mpStartHint').textContent = alone ? MP_ALONE + ' · invite a friend, or leave the room to drive alone' : full ? `${def.name} takes at most ${def.maxPlayers} players` : def ? `on ${def.name}` : 'on this random stage';
      $('mpStart').disabled = !!full || alone;
    }
    if (typeof SCARD !== 'undefined') SCARD.fit(); // last: the stage grid takes the room the cards above it leave (measured before the players were listed, its last row was cut)
  },
  // everyone in my room: colour, name, car and paint, what they are doing. Returns how many
  peerList(box) {
    const peers = this.r.peers().slice().sort((a, b) => (b.sameTab - a.sameTab) || String(a.peer).localeCompare(String(b.peer)));
    box.textContent = ''; // how many: in the card's header
    for (const p of peers) {
      const me = p.sameTab, ps = me ? { nick: this.nick, uni: UNI.wear(), car: G.carKey, skin: CAMP.skinOf(G.carKey), s: G.state, fin: this.myFin, race: this.race } : (p.presence || {});
      const row = el('div', 'mpp' + (me ? ' me' : '')), c = el('i', 'mpc'); c.style.background = this.colorOf(p.peer);
      const car = this.real(CARS, ps.car) ? CARS[ps.car].name : '—', paint = ps.skin !== 'factory' && this.real(SKINS, ps.skin) ? ' · ' + SKINS[ps.skin].name : '';
      const stg = ps.race && this.real(STAGE_BY_ID, ps.race.stage) ? STAGE_BY_ID[ps.race.stage].name : '';
      const doing = ps.s && ps.s !== 'title' ? (typeof ps.fin === 'number' ? `finished ${stg} · ${this.fmtFin(ps.fin, ps.race && ps.race.tr)}` : stg ? `racing ${stg}` : 'driving') : this.pub ? 'waiting for the next race' : 'in the menu';
      const nb = el('b', null, String(ps.nick || 'Driver').slice(0, 18) + (me ? ' (you)' : '')); UNI.tag(nb, ps.uni); // their university (g8u_uni)
      row.append(c, nb, el('span', 'mpcar', car + paint), el('span', 'mpdo', doing));
      box.appendChild(row);
    }
    return peers.length;
  },
  // a public room's card (i: which room), made once, each under the one before
  pubCard(i) {
    if (this.pubCards[i]) return this.pubCards[i];
    let box = $('pubBox');
    if (i) { box = el('div', 'mpbox pubbox'); box.style.display = 'none'; box.innerHTML = mpPubCard(i); this.pubCard(i - 1).box.after(box); }
    const q = (c) => box.querySelector('.' + c);
    const c = { box, dot: q('mpdot'), sub: q('mpsub'), stat: q('mpstat'), go: q('pgo'), dots: q('pdots'), now: q('pnow'), prog: q('pprog'), peers: q('mppeers'), join: q('pjoin'), hint: q('phint'), inv: q('pinv') };
    c.join.onclick = () => { if (!this.lobby) return; if (this.pub && this.pubIdx === i) this.leave(); else this.join(MP_PUB, true, i); };
    c.go.onclick = () => { if (this.lobby) this.join(MP_PUB, true, i); }; // the card folded (in another room): joining leaves that one
    c.inv.onclick = async () => { const url = location.origin + location.pathname + '?room=' + mpPubName(i); try { await navigator.clipboard.writeText(url); this.note('Invite link copied.'); } catch (e) { this.note(url); } };
    return this.pubCards[i] = c;
  },
  // the public rooms' cards: the first always, the next ones the server lists (each full one, then one with space, then any
  // with players in them: /api/room), and the one I'm in
  renderPub() {
    if (!$('pubBox')) return;
    const show = $('pubBox').style.display !== 'none', I = this.pubInfo;
    const rooms = I && Array.isArray(I.rooms) && I.rooms.length ? I.rooms : [Object.assign({}, I || { n: 0 }, { i: 0 })];
    const want = new Set(rooms.map(r => r.i)); want.add(0); if (this.pub && this.pubIdx != null) want.add(this.pubIdx);
    const top = Math.min(MP_PUB_ROOMS - 1, Math.max(this.pubCards.length - 1, ...want));
    for (let i = 0; i <= top; i++) {
      const c = this.pubCard(i), on = show && want.has(i); if (i) c.box.style.display = on ? '' : 'none';
      if (on) this.renderPubCard(c, i, rooms.find(r => r.i === i) || { n: 0 }, i ? null : I);
    }
  },
  // one public room's card: before joining what the server says (pubPoll), in it everyone there. I0: the first room's
  // answer, which carries the day's players of them all
  renderPubCard(c, i, R, I0) {
    const inP = this.pub && this.pubIdx === i, n = inP ? this.r.peers().length : R.n || 0, full = !inP && n >= MP_ROOM_MAX, joining = this.status === 'joining' && this.joinPub && this.joinIdx === i, I = R;
    c.dot.className = 'mpdot' + (inP ? (this.connected === false ? ' wait' : ' on') : joining ? ' wait' : n ? ' on' : '');
    c.stat.textContent = n ? `${n} / ${MP_ROOM_MAX}` : 'open to everyone';
    // in another room this card folds to one line: how many, what they are doing, and Join (which leaves that room)
    const fold = !!this.r && !inP, sub = c.sub, go = c.go;
    c.box.classList.toggle('fold', fold); c.stat.hidden = fold; sub.hidden = !fold; go.hidden = !fold; c.join.parentNode.hidden = fold;
    if (fold) {
      const what = !n ? '' : I && I.vote ? ' · voting' : I && I.stage && STAGE_BY_ID[I.stage] ? ' · racing ' + STAGE_BY_ID[I.stage].name : ' · in the menu';
      sub.textContent = (n ? `${n} / ${MP_ROOM_MAX}` : 'open to everyone') + what; go.textContent = full ? 'Full' : 'Join'; go.disabled = full;
    }
    const dots = c.dots; dots.hidden = inP || !n || fold;
    if (!dots.hidden && dots.childElementCount !== MP_ROOM_MAX + n) { dots.textContent = ''; for (let i = 0; i < MP_ROOM_MAX; i++) { const d = el('i', i < n ? null : 'e'); if (i < n) d.style.background = MP_COLORS[i % MP_COLORS.length]; dots.appendChild(d); } dots.dataset.n = n; }
    const now = c.now; now.hidden = inP || fold; now.textContent = '';
    if (!inP) {
      // two short lines: what the room is doing now, then how many raced in the public rooms today (left out at none)
      if (!n) now.append(i ? 'The room above is full. This one’s empty.' : 'Nobody’s racing right now.');
      else if (I.vote) now.append('Voting on the next stage.');
      else if (I.stage && STAGE_BY_ID[I.stage]) now.append('Racing ', el('b', null, STAGE_BY_ID[I.stage].name), ` · ${I.fin} finished, ${I.drv} driving.`);
      else now.append('Waiting in the menu.');
      if (I0 && I0.today) now.append(el('span', 'pday', `${I0.today} driver${I0.today > 1 ? 's' : ''} raced in the public rooms today.`));
    }
    // a race on: how far along it they are (the server's pr: each driver's progress; an older server sends none)
    const racing = !inP && !fold && n && !I.vote && I.stage && STAGE_BY_ID[I.stage] && Array.isArray(I.pr), cars = [];
    if (racing) { for (let k = 0; k < (I.fin || 0); k++) cars.push({ f: 1 }); for (const q of I.pr.slice(0, MP_ROOM_MAX)) cars.push({ f: mpShare(I.stage, q) }); cars.forEach((q, k) => q.col = MP_COLORS[k % MP_COLORS.length]); }
    mpProgBar(c.prog, racing ? cars : [], racing && cars.length ? mpProgLabel(cars, I.fin || 0) : '');
    const pp = c.peers; pp.hidden = !inP; if (inP) this.peerList(pp);
    const b = c.join; b.textContent = inP ? 'Leave room' : joining ? 'Joining…' : full ? 'Room full' : 'Join public room';
    b.className = 'mpjoin pjoin ' + (inP ? 'mpbtn2' : 'primary'); b.disabled = joining || full;
    c.hint.textContent = !inP && n && I && I.stage && !I.vote ? 'you join the next race' : '';
    c.inv.hidden = !inP;
  },
  // in the menu, in the public room with no vote on: what is happening and when you race
  pubNextUI() {
    const nx = $('pubNext'); if (!nx) return;
    const on = this.pub && G.state === 'title' && G.sel.tab === 'multi'; nx.style.display = on ? '' : 'none'; if (!on) return;
    const peers = this.r.peers(), cur = this.roomRace(peers), stg = cur && STAGE_BY_ID[cur.stage] ? STAGE_BY_ID[cur.stage].name : '', alone = peers.length < MP_MIN && !(cur && cur.drv);
    const t = cur && cur.drv ? `${stg} is running` : alone ? 'Waiting for players' : 'Starting soon', h = cur && cur.drv ? `${cur.drv} on the road · you join the next race, picked by vote when it ends` : alone ? 'A race starts once a second driver joins' : 'The next stage is picked by vote';
    if ($('pubNextT').textContent !== t) $('pubNextT').textContent = t; if ($('pubNextH').textContent !== h) $('pubNextH').textContent = h;
  },
  soloOff() { return (G.sel.tab === 'multi' || G.sel.tab === 'traffic') && !!this.r && this.status !== 'blocked' ; }, // the stage card's own start button hidden in any room: a private room's race button starts it, the public room's vote starts its races
  fmtFin(fin, tr = this.race && this.race.tr) { return tr ? TRAFFIC.fmtKm(fin) : fmtTime(fin); }, // a finish: a time, or on the highway a distance
  // the standings: as text in the HUD while racing; on the results card a row per player: place, colour, name and car,
  // time and the gap to the one in front (still driving: how far along), and my place as the card's title
  renderBoard(rows) {
    const b = $('mpBoard'), res = $('mpRes'); if (!b) return;
    const show = rows && rows.length > 1 && ['countdown', 'run', 'finish', 'crash'].includes(G.state), onRes = !!rows && G.state === 'results' && (rows.length > 1 || !!(this.race && !this.race.tr));
    b.hidden = !show; res.hidden = !onRes;
    if (!show && !onRes) return;
    const key = G.state + rows.map(r => r.peer + r.nick + r.car + (r.fin ?? '') + r.out + r.left + (r.prog * 50 | 0)).join('|'); if (key === this.boardKey) return; this.boardKey = key;
    b.textContent = '';
    rows.forEach((r, i) => { const d = document.createElement('div'); if (r.me) d.className = 'me'; d.textContent = `${i + 1}. ${r.nick}${r.fin != null ? '  ' + this.fmtFin(r.fin) : r.left ? '  left' : r.out ? '  out' : this.race && this.race.tr ? '  ' + TRAFFIC.fmtKm(Math.max(0, r.prog) * this.stageLen()) : ''}`; b.appendChild(d); });
    if (!onRes) return;
    const tr = this.race && this.race.tr, box = el('div', 'rstand'); let prev = null;
    rows.forEach((r, i) => {
      const fin = r.fin != null, row = el('div', 'r' + (r.me ? ' me' : '') + (r.left && !fin ? ' left' : '')), d = el('i', 'd'), f = clamp(+r.prog || 0, 0, 1);
      d.style.background = this.colorOf(r.peer);
      const nm = el('span', 'nm', r.nick); UNI.tag(nm, r.uni); nm.appendChild(el('small', null, this.real(CARS, r.car) ? CARS[r.car].name : '')); // the university only here, at the end, never while driving (g8u_uni)
      row.append(el('span', 'p', fin ? String(i + 1) : ''), d, nm);
      if (fin) row.append(el('span', 't', this.fmtFin(r.fin)), el('span', 'g', i === 0 ? 'leader' : prev != null && !tr ? '+' + (r.fin - prev).toFixed(2) : ''));
      else if (r.left) row.append(el('span', 't', 'left'), el('span', 'g', ''));
      else { const bar = el('span', 'bar'), fi = el('i'); fi.style.width = (f * 100).toFixed(0) + '%'; bar.appendChild(fi); row.append(bar, el('span', 'g', Math.round(f * 100) + ' %')); }
      if (fin) prev = r.fin; box.appendChild(row);
    });
    res.textContent = ''; res.appendChild(box);
    const me = rows.findIndex(r => r.me), sfx = (n) => ['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th';
    if (me >= 0 && rows[me].fin != null && this.race) $('resTitle').textContent = `${me + 1}${sfx(me + 1)} of ${rows.length}`;
    this.fitAt = 0;
  },
};
const _mpv = new THREE.Vector3();

/* ============================================================
   Traffic (the Traffic tab, beside Daily): a time trial on a straight six-lane highway full of traffic. You have
   TRAFFIC.cfg().time seconds (2 min unless you set it) and the score is how far you get. Concrete barriers line
   both sides; the traffic is the game's own cars in road paint (no lab cars), lorries in the two lanes
   by the verge and, your way, car transporters in the same two (VEH), each at a speed of its own whatever its lane,
   changing it now and then, overtaking and moving back to the right, blinking first (TR.BLINK). One way: all six lanes
   go your way. Both ways: the three left lanes come towards you, thinner (TR.ONC). At night (Settings, Time of day)
   the light is the vehicles' own: a soft cone on the road ahead of each, head and tail lights;
   the masts are few and dark.

   A transporter's ramp is down: drive up it from behind and you fly off the front, over the traffic ahead (ground,
   onRamp: the ramp is ground under the car, its slope scaled to the speed you close in at, capped at TR.RAMPV so
   every jump lands softly). F (the Flash pad on a phone) flashes your headlights: the cars ahead in your lane move
   over, slowly, TR.FLASH.REACT s later (online the flash travels in presence, `fl`, so every screen's traffic does
   the same).

   The traffic is not simulated live: TRAFFIC.prepare(seed) sets it up and advance() runs it a step at a time just
   ahead of the clock (TR.AHEAD; car following after the Intelligent Driver Model, lane changes when the lane beside
   is clearly better and safe), keeping each vehicle's distance along the road every TR.SAMPLE s and its lane changes.
   A vehicle's pose at any time is read from that, so the same seed, settings and flashes give the same traffic on
   every screen: an online race carries them (race.tr in g7_multi) and runs its traffic off the shared GO time.
   Apart from a flash, the traffic never reacts to you.

   Touching a vehicle bumps you; hitting one at more than TR.CRASH m/s closing speed is a crash (the usual replay, then
   back on the road TR.BACK m further back, in a clear lane, rolling; no time off, so everyone online keeps the
   same clock). A car above a vehicle (on a ramp, or flying) passes over it. The clock is the traffic's: alone it
   stops in replays, online it runs from the shared GO. Nothing here counts for the campaign. The traffic comes in five
   levels (LEVELS, a fifth of TR.RHO each), and every setting (direction, time, level) has its own leaderboard
   (`board`, g8_board: highway-<one|two>-<time>-<level>@1, the further the better) and your own best distance in
   qg:traffic:best:<way>:<time>:<level>.
   Hooks: renderTitle (the tab's card), newStage (sync: the road's length follows the time), startCountdown
   (prepare), physicsStep (step), the frame loop (frame), endReplay and the crane (respawn), showResults (results),
   updateHud (hud), updateTitleBest (renderBest), the F key and the Flash pad (flash), and g7_multi for rooms.
   ============================================================ */
const TR = {
  LANES: 6, LANE: 3.6, HALF: 10.8, // six lanes of 3.6 m; the road's half-width: the barriers stand right at the outer lanes' edge, so no car fits between one and the traffic
  V: [60, 165], // km/h: each car wants a speed of its own in this range, whatever its lane
  SLOW: 0.08, VS: [45, 75], // this share of the cars are slow ones (km/h), which hold a lane up
  VCHG: [3, 9], // s between a car's changes of mind about its speed
  VJUMP: 0.45, // the share of those changes that pick a new speed outright (the rest drift by up to ±25%)
  TAP: [12, 35], TAPLEN: [0.8, 2.2], TAPB: 2.5, // now and then (s apart) a driver brakes for a moment (s) at this many m/s²: a wave runs back down that lane only, so lanes move at different speeds and gaps open
  RHO: 50, // cars per km per lane at full density (six lanes: 300 a km): you squeeze through
  GAP0: 9, // the least gap between cars placed at the start (m, front to front)
  V0: [10, 30], // km/h: the traffic's speed at the start, building up from there
  LEN: 4.6, S0: 1.9, TH: 0.6, A: 1.5, B: 2.6, // IDM: car length, standstill gap, time headway (tight, as in dense traffic: at full density it still moves, ~40 km/h, lanes ~30 km/h apart), acceleration, comfortable braking
  LC: 2.6, // a lane change takes this many seconds
  DT: 0.25, SAMPLE: 0.5, // simulation step and the step kept for playback (s)
  T0: 0, TAIL: 40, // the simulation runs from T0 (the start) to the time limit plus TAIL
  VIEW: [-90, 130], // drawn from this far behind to this far ahead of the camera (m along the road)
  CAP: 48, // at most this many of one model drawn at once
  CRASH: 11, SIDE: 1.6, // closing speed (m/s) above which hitting a car is a crash; times SIDE on its side
  SPAWN: 80 / 3.6, // after a crash, back on the road at this speed (m/s)
  BACK: 120, // ... this far back along the road from the crash (m)
  GLOW: 160, // the most cars whose lights glow at once
  RATE: 65, // the road's length: the time limit times this (m/s), plus RUNOUT
  RUNOUT: 400,
  CLEAR: 45, // the traffic starts this far ahead of the start line, so you are on it in seconds
  ONC: 0.45, // the oncoming lanes carry this share of the traffic your way does
  TRUCK: [0.09, 0.04], // the share of lorries in the lane by the verge and the one beside it (never further over)
  CARRIER: [0.025, 0.025], // the share of car transporters in the same two lanes, your way only: their ramp is down, drive up it and jump
  VT: [70, 86], // km/h a lorry or a transporter wants
  AHEAD: 1.3, // the simulation runs this far ahead of the clock (s), so a blinker can come on before its lane change
  BLINK: 1.1, BLINKHZ: 1.5, // a blinker comes on this long (s) before a lane change, flashing at this rate
  FLASH: { REACT: 2.4, D: 170, TRY: 6, HOLD: 10, LC: 3.6, CD: 0.6 }, // flashing your lights: the cars in your lane up to D m ahead move over, REACT s later (online: everyone's screen has it by then), trying for TRY s, slowly (LC s), and stay over HOLD s; one flash every CD s
  RAMPV: 28, // a transporter's ramp lifts a car as if it closed in at no more than this (m/s): every jump off it lands softly (under ~8.7)
  CONE: [10, 8, 0.3], // a headlight cone on the road at night: length, width at its end (m), brightness
  PAINTS: ['#e63946', '#ff7b2e', '#ffbe0b', '#f2e14c', '#8ac926', '#2bc48a', '#1fb5c9', '#3a86ff', '#4361ee', '#8338ec', '#c03fd1', '#ff4d9d', '#f4f1ea', '#ff5d5d'], // bright
};
const TRAFFIC = {
  TIMES: [120, 300], LEVELS: 5, // traffic from 1 (a fifth of TR.RHO) to 5 (all of it)
  own: null, sim: null, t: 0, demoT: 0, fin: null,
  // my own settings (saved); in an online race the race's (race.tr)
  // lvl: the traffic level, 1-5; dens: what the simulation and an online race use, lvl / LEVELS (a race from an older
  // game may carry another; then its lvl is null and it has no board)
  ownCfg() {
    if (!this.own) { const o = store.get('qg:traffic', {}) || {}, lvl = +o.lvl >= 1 ? Math.round(clamp(+o.lvl, 1, this.LEVELS)) : clamp(Math.round((+o.dens >= 0 ? +o.dens : 0.5) * this.LEVELS), 1, this.LEVELS); this.own = { lvl, dens: lvl / this.LEVELS, two: !!o.two, time: this.TIMES.includes(+o.time) ? +o.time : 120 }; } // (saves from before the levels kept dens, 0-1)
    return this.own;
  },
  cfg() {
    const r = typeof MP !== 'undefined' && MP.race && MP.race.tr; if (!r) return this.ownCfg();
    const dens = clamp(+r.dens || 0, 0, 1), l = Math.round(dens * this.LEVELS);
    return { dens, lvl: l >= 1 && Math.abs(dens * this.LEVELS - l) < 1e-6 ? l : null, two: !!r.two, time: this.TIMES.includes(+r.time) ? +r.time : 120, seed: r.seed | 0 };
  },
  setOwn(k, v) { const o = this.ownCfg(); o[k] = v; if (k === 'lvl') o.dens = v / this.LEVELS; store.set('qg:traffic', { lvl: o.lvl, two: o.two, time: o.time }); },
  active() { return !!(G.st && G.st.def && G.st.def.traffic); },
  tab() { return G.sel && G.sel.tab === 'traffic'; },
  len(time) { return time * TR.RATE + TR.RUNOUT; },
  // the highway: one stage, its length set by the time limit (sync, before newStage builds it)
  def() {
    if (STAGE_BY_ID.highway) return STAGE_BY_ID.highway;
    const def = { id: 'highway', name: 'Highway', mode: 'rally', biome: 'vale', seed: 8080, tod: 0, weather: 'clear', traffic: true, board: true,
      blurb: 'Six lanes, concrete barriers, lorries, car transporters with their ramps down, and traffic to weave through (F flashes your lights). You have the clock; the score is how far you get.',
      gen: { half: TR.HALF, pad: 66, clearRoad: true, surfaces: [['tarmac', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, rivers: 0, logs: 0, relief: 1, runout: 90, setpieces: ['highway'], path: [] } };
    STAGE_BY_ID.highway = def; this.sync(def); return def;
  },
  sync(def) { const L = this.len(this.cfg().time); def.gen.path = [[0, 0, 0], [0, -L / 2, 0], [0, -L, 0]]; def.len = L; },
  // lanes right to left; both ways, the left half comes towards you
  lanes(two) { const n = TR.LANES; return Array.from({ length: n }, (_, k) => ({ k, lat: (k - (n - 1) / 2) * TR.LANE, dir: two && k >= n / 2 ? -1 : 1 })); },
  wish(R, slow, big) { const r = big ? TR.VT : slow ? TR.VS : TR.V; return R.range(r[0], r[1]) / 3.6; },
  // a lane's place counted from the verge its traffic keeps to (0: the verge lane)
  rank(L, k) { return L[k].dir > 0 ? k : L.length - 1 - k; },
  // what drives in a lane: now and then a lorry by the verge, a transporter (your way only), else a car
  pick(R, ln, rank, cars) {
    const u = R.f(), pc = ln.dir > 0 && rank < TR.CARRIER.length ? TR.CARRIER[rank] : 0, pt = rank < TR.TRUCK.length ? TR.TRUCK[rank] : 0;
    if (u < pc) return 'carrier';
    if (u < pc + pt) return 'truck';
    return cars[Math.min(cars.length - 1, Math.floor(R.f() * cars.length))];
  },
  // a lane's neighbour on the overtaking side (+1) or the side cars keep to (-1), if it runs the same way
  side(L, k, toFast) { const d = L[k].dir, n = k + (toFast ? d : -d); return n >= 0 && n < L.length && L[n].dir === d ? n : -1; },

  /* ---------- the simulation ---------- */
  prepare(seed) {
    const c = this.cfg(), st = G.st; if (!st) return;
    const t0 = performance.now(); this.build();
    const R = rngTools(mulberry32((seed >>> 0) || 1)), L = this.lanes(c.two), len = (st.N - 1) * DS, sStart = st.startIdx * DS;
    const Tend = c.time + TR.TAIL, steps = Math.ceil((Tend - TR.T0) / TR.DT), every = Math.round(TR.SAMPLE / TR.DT);
    const models = this.models();
    const cars = [];
    if (c.dens > 0) for (const ln of L) {
      // every lane starts just out of sight ahead of the start, slow (so you catch the first cars soon); the far end:
      // your way the end of the road, towards you far enough out that a fast driver still meets them at the end
      const a = sStart + TR.CLEAR, b = ln.dir > 0 ? len + 600 : len + 600 + TR.V[1] / 3.6 * Tend;
      const mean = 1000 / (TR.RHO * c.dens * (ln.dir < 0 ? TR.ONC : 1)), rank = this.rank(L, ln.k);
      for (let s = a + R.range(0, mean); s < b; s += TR.GAP0 - Math.fround(Math.log(1 - R.f() * 0.999)) * Math.max(2, mean - TR.GAP0)) {
        const model = this.pick(R, ln, rank, models), big = !!VEH[model], vl = this.dims(model).L;
        s += Math.max(0, vl - TR.LEN) / 2; // a long one takes the room it needs (front to front as for a car, plus its extra length)
        const slow = R.chance(TR.SLOW), v0 = this.wish(R, slow, big);
        cars.push({ slow, big, carrier: model === 'carrier', len: vl, lcd: TR.LC, tap: R.range(0, TR.TAP[1]), tapEnd: -1, nv: R.range(TR.VCHG[0], TR.VCHG[1]) + TR.T0, id: cars.length, dir: ln.dir, lane: ln.k, from: ln.k, lc: -99, s, v: R.range(TR.V0[0], TR.V0[1]) / 3.6, v0, S: new Float32Array(Math.ceil(steps / every) + 2), ev: [], lane0: ln.k, next: R.range(0, 1), model, paint: Math.floor(R.f() * TR.PAINTS.length), dead: 1e9, last: 0, died: false, n: 1, vEnd: 0, yld: 0, ynext: 0, hold: 0 });
        s += Math.max(0, vl - TR.LEN) / 2;
      }
      // (nothing your way starts behind you: no car comes past while you stand at the start)
    }
    for (const car of cars) { car.S[0] = car.s; car.vEnd = car.v * car.dir; }
    this.sim = { cars, L, R, seed, every, steps, len, n: 0, t: TR.T0, lists: L.map(() => []), two: c.two, ms: 0, yq: [] };
    this.fin = null; this.hitT = -9; this.t = 0; this.rpFor = null; this.flashT = -9; this.flashSeen = new Set(); this.ramps = []; this.mine = [];
    this.advance(TR.T0 + TR.AHEAD);
    this.ground(st);
    this.sim.ms = performance.now() - t0;
    if (G.W && G.W.hw) this.marks(c.two);
  },
  /* The simulation runs ahead of the clock, a step at a time as it is needed (advance), so a dense run costs nothing up
     front; the steps are always the same ones in the same order, so it is the same traffic everywhere. Only arithmetic every browser rounds alike in here (no Math.pow or Math.log: engines
     differ in the last digit, which grows into different traffic). */
  advance(tTo) {
    const S = this.sim; if (!S || S.n > S.steps || S.t > tTo) return;
    const { cars, L, R, every, len, lists } = S, NL = L.length;
    let t = S.t;
    const occ = (car, k) => car.lane === k || (car.from === k && t - car.lc < car.lcd);
    const find = (arr, s) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].s < s) lo = m + 1; else hi = m; } return lo; };
    // the car ahead of position s in lane k for a car going dir (and the one behind), skipping `me`
    const ahead = (k, s, dir, me) => { const a = lists[k]; let i = find(a, s); if (dir > 0) { while (i < a.length && (a[i] === me || a[i].s <= s)) i++; return a[i] || null; } i--; while (i >= 0 && (a[i] === me || a[i].s >= s)) i--; return i >= 0 ? a[i] : null; };
    const behind = (k, s, dir, me) => ahead(k, s, -dir, me);
    const gapTo = (car, o, s = car.s) => o ? (o.s - s) * car.dir - (o.len + car.len) / 2 : 1e9;
    const idm = (v, v0, g, dv) => { const ss = TR.S0 + Math.max(0, v * TR.TH + v * dv / (2 * Math.sqrt(TR.A * TR.B))); return TR.A * (1 - (v / v0) * (v / v0) * (v / v0) * (v / v0) - (ss / Math.max(g, 0.2)) ** 2); };
    while (S.n <= S.steps && t <= tTo) {
      const n = S.n;
      // a flash of headlights reaches the cars ahead in that lane (yieldNow), REACT s after it (or now, if it came late)
      for (const y of S.yq) if (!y.done && t >= y.at) { y.done = true; this.yieldNow(S, y, t, n, occ); }
      for (const a of lists) a.length = 0;
      for (const car of cars) if (n < car.dead) for (let k = 0; k < NL; k++) if (occ(car, k)) lists[k].push(car);
      for (const a of lists) a.sort((p, q) => p.s - q.s);
      for (const car of cars) {
        if (n >= car.dead) continue;
        // now and then a car changes its mind about how fast it wants to go
        if (t >= car.nv) { const r = car.big ? TR.VT : car.slow ? TR.VS : TR.V; car.nv = t + R.range(TR.VCHG[0], TR.VCHG[1]); car.v0 = R.chance(TR.VJUMP) ? this.wish(R, car.slow, car.big) : clamp(car.v0 * R.range(0.75, 1.25), r[0] / 3.6, r[1] / 3.6); }
        // and now and then one taps the brakes
        if (t >= car.tap) { car.tapEnd = t + R.range(TR.TAPLEN[0], TR.TAPLEN[1]); car.tap = t + R.range(TR.TAP[0], TR.TAP[1]); }
        let acc = 1e9;
        for (let k = 0; k < NL; k++) if (occ(car, k)) { const o = ahead(k, car.s, car.dir, car); acc = Math.min(acc, idm(car.v, car.v0, gapTo(car, o), o ? car.v - o.v : 0)); }
        car.acc = Math.max(-9, acc === 1e9 ? idm(car.v, car.v0, 1e9, 0) : acc);
        if (t < car.tapEnd) car.acc = Math.min(car.acc, -TR.TAPB);
        // lane changes: lorries and transporters keep to the two lanes by the verge; a car flashed at moves
        // over (either way, slowly), and then stays there a while
        const tryLane = (k, need, back = 10, dur = TR.LC) => {
          if (k < 0 || (car.big && this.rank(L, k) > 1)) return false;
          const la = ahead(k, car.s, car.dir, car), fo = behind(k, car.s, car.dir, car), gl = gapTo(car, la), gf = fo ? (car.s - fo.s) * car.dir - (fo.len + car.len) / 2 : 1e9;
          if (gl < need || gf < back + Math.max(0, (fo ? fo.v : 0) - car.v) * 2.6) return false;
          car.ev.push([t, car.lane, k, dur]); car.from = car.lane; car.lane = k; car.lc = t; car.lcd = dur; return true;
        };
        if (car.yld > t) {
          if (t >= car.ynext && t - car.lc > car.lcd) { car.ynext = t + 0.5; if (tryLane(this.side(L, car.lane, false), 8, 6, TR.FLASH.LC) || tryLane(this.side(L, car.lane, true), 8, 6, TR.FLASH.LC)) car.yld = 0; }
        }
        // otherwise once a second each (staggered), never during one or just after
        else if (t >= car.next && t - car.lc > car.lcd + 2 && car.hold <= t) {
          car.next = t + 1;
          const lead = ahead(car.lane, car.s, car.dir, car), g = gapTo(car, lead);
          if (lead && g < 70 && lead.v < car.v0 - (car.big ? 3 : 1.5)) { if (!tryLane(this.side(L, car.lane, true), Math.max(g + 8, 18))) tryLane(this.side(L, car.lane, false), Math.max(g + 12, 24)); } // overtake, on the inside if need be
          else if (g > 45 && R.chance(0.3)) tryLane(this.side(L, car.lane, false), 85);
        }
      }
      for (const car of cars) {
        if (n >= car.dead) continue;
        const v1 = Math.max(0, car.v + car.acc * TR.DT); car.s += car.dir * (car.v + v1) / 2 * TR.DT; car.v = v1;
        if (car.dir > 0 ? car.s > len + 800 : car.s < -400) { car.dead = n + 1; car.died = true; } // off the end of the road: gone
      }
      // never into the car ahead: a car that would close in further than a car length (a hard brake ahead in tight traffic) stops short of it
      for (const arr of lists) for (let j = 1; j < arr.length; j++) { // front to back (each lane runs one way)
        const d = arr[0].dir, i = d > 0 ? arr.length - 1 - j : j, c0 = arr[i];
        const o = arr[i + d]; if (o.dead <= n) continue;
        const lim = o.s - d * ((o.len + c0.len) / 2 + 0.4); if ((c0.s - lim) * d > 0) { c0.s = lim; c0.v = Math.min(c0.v, o.v); }
      }
      S.n++; t += TR.DT; S.t = t;
      if (S.n % every === 0) for (const car of cars) if (S.n < car.dead) { car.last = S.n / every; car.S[car.last] = car.s; car.n = car.last + 1; car.vEnd = car.v * car.dir; }
    }
  },
  models() { return Object.keys(CARS).filter(k => !CARS[k].lab); }, // every game car; no lab cars
  dims(model) { return VEH[model] ? VEH[model].shape : CARS[model].shape; },
  // how high a vehicle stands at lz metres along it from its middle (what a car flying over it must clear)
  top(model, lz) { return VEH[model] ? VEH[model].top(lz) : 1.45; },
  // a flash of headlights reaching the traffic: the cars in that lane, ahead within FLASH.D, try to move over
  yieldNow(S, y, t, n, occ) {
    const F = TR.FLASH, k = S.L.findIndex(l => l.dir > 0 && Math.abs(l.lat - y.lat) < TR.LANE * 0.75); if (k < 0) return;
    const s0 = y.s + (y.v || 0) * F.REACT; // where the flashing car is by now, more or less
    for (const car of S.cars) if (n < car.dead && car.dir > 0 && occ(car, k) && car.s > s0 - 6 && car.s < s0 + F.D) { car.yld = t + F.TRY; car.hold = t + F.HOLD; car.ynext = t + (car.id % 5) * 0.12; }
  },
  // roughly where a car is (its last sample before t): enough to skip the ones far away before working out a pose
  near(car, t) { const u = (t - TR.T0) / TR.SAMPLE, i = Math.max(0, Math.min(Math.floor(u), car.n - 1)); return car.S[i] + (u > car.n - 1 ? car.vEnd * (u - car.n + 1) * TR.SAMPLE : 0); },
  // where car k is at time t: its distance along the road, lateral offset, heading change and speed
  at(car, t, o) {
    const u = (t - TR.T0) / TR.SAMPLE; let s, v;
    if (u >= car.n - 1) { s = car.S[car.n - 1] + car.vEnd * (u - car.n + 1) * TR.SAMPLE; v = car.vEnd; }
    else { const i = Math.max(0, Math.floor(u)), f = Math.max(0, u - i); s = car.S[i] + (car.S[i + 1] - car.S[i]) * f; v = (car.S[i + 1] - car.S[i]) / TR.SAMPLE; }
    const L = this.sim.L; let lat = L[car.lane0].lat, dl = 0, bl = 0;
    for (const [t0, a, b, dur = TR.LC] of car.ev) {
      if (t0 - TR.BLINK > t) break;
      if (t < t0 + dur * 0.6) bl = Math.sign(L[b].lat - L[a].lat); // the blinker: on from BLINK s before the change until it is mostly done
      if (t0 > t) break;
      const w = (t - t0) / dur; if (w >= 1) lat = L[b].lat; else { lat = lerp(L[a].lat, L[b].lat, smoothstep(0, 1, w)); dl = (L[b].lat - L[a].lat) * 6 * w * (1 - w) / dur; }
    }
    o.s = s; o.lat = lat; o.v = v; o.dl = dl; o.bl = bl; o.dead = car.died && u > car.last; return o;
  },
  // a car's heading: along its velocity (a lane change turns it a little), or the road's way when it stands
  yaw(car, h, vx, vz) { return vx * vx + vz * vz > 0.25 ? Math.atan2(vx, vz) : h + (car.dir < 0 ? Math.PI : 0); },
  // world pose from road distance and lateral offset
  pose(s, lat, o) {
    const st = G.st, i = clamp(s / DS, 0, st.N - 1.001), [x, z] = st.posAt(i, 1, lat), i0 = Math.floor(i);
    o.x = x; o.z = z; o.y = lerp(st.Y[i0], st.Y[i0 + 1], i - i0); o.h = st.H[i0]; return o;
  },
  // the start: in a lane of your own way (on the middle line, traffic coming the other way would touch you); online, two
  // abreast in your two right-hand lanes
  gridLat(slot) { return slot % 2 ? -TR.LANE * 1.5 : -TR.LANE * 0.5; },
  place() { if (!(typeof MP !== 'undefined' && MP.race && MP.race.tr)) placeCarAt(G.st.startIdx - 3, this.gridLat(0)); G.camT.set(G.car.x, G.car.y, G.car.z); },
  // the traffic's clock: online, from the shared GO; alone, it runs with the game (stopped in replays and the pause)
  clock() { return typeof MP !== 'undefined' && MP.race && MP.race.tr && MP.goLocal ? (MP.clk() - MP.goLocal) / 1000 : this.t; },

  /* ---------- the game's hooks ---------- */
  // each physics step: the clock, contact with the traffic, the time limit
  step() {
    if (!this.active() || !this.sim) return;
    if (G.state === 'countdown') this.t = -Math.max(0, G.cd); else if (['run', 'crash', 'finish'].includes(G.state)) this.t += DT;
    if (this.online()) this.peerFlashes();
    this.advance(this.clock() + TR.AHEAD);
    this.rampsNear();
  },
  online() { return typeof MP !== 'undefined' && !!(MP.race && MP.race.tr); },

  /* ---------- the transporters' ramps ---------- */
  // the transporters near the car, each as where it is, which way it faces and how fast it goes
  rampsNear() {
    const t = this.clock(), A = G.car, p = A && A.prog, out = this.ramps; out.length = 0; if (!p) return;
    for (const car of this.sim.cars) {
      if (!car.carrier || Math.abs(this.near(car, t) - p.s) > 40) continue;
      const q = this.at(car, t, _trA); if (q.dead || Math.abs(q.s - p.s) > 14 || Math.abs(q.lat - p.lat) > 4) continue;
      const w = this.pose(q.s, q.lat, _trB), vx = Math.sin(w.h) * q.v + Math.cos(w.h) * q.dl, vz = Math.cos(w.h) * q.v - Math.sin(w.h) * q.dl, yaw = this.yaw(car, w.h, vx, vz);
      out.push({ x: w.x, y: w.y, z: w.z, c: Math.cos(yaw), sn: Math.sin(yaw), vx, vz });
    }
  },
  /* The ground under the car is the highway's, or a transporter's ramp where one is under it. The ramp moves, and the car
     physics takes the ground's rise from its slope times the car's own speed: over the ramp, the slope a car sees is
     scaled by its speed relative to the ramp over its own speed (about the car, so its height is exact), so it climbs
     and takes off as it would from a ramp moving at that speed. The ramp is only ground for a car that is on it or
     above it (rolling up from behind): a transporter coming into a car's side doesn't lift it, it hits it. */
  ground(st) {
    if (st._trBase) return; const base = st._trBase = st.heightAt;
    st.heightAt = (x, z, hint) => { const h = base(x, z, hint); return this.ramps.length ? this.onRamp(x, z, h) : h; };
  },
  onRamp(x, z, h) {
    const A = G.car; let best = h;
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z, lx = dx * r.c - dz * r.sn; if (Math.abs(lx) > VEH.carrier.shape.W / 2 - 0.05) continue;
      const lz = dx * r.sn + dz * r.c, cx = A.x - r.x, cz = A.z - r.z, lc = cx * r.sn + cz * r.c;
      const va = A.vx * r.sn + A.vz * r.c, vr = va - (r.vx * r.sn + r.vz * r.c), k = Math.abs(va) > 1 ? clamp(Math.min(vr, TR.RAMPV) / va, 0.02, 1) : 1;
      const lz2 = lc + (lz - lc) * k, hz = VEH.carrier.shape.L / 2; if (lz2 < -hz || lz2 > hz) continue;
      const rh = r.y + rampH(lz2); if (A.y < r.y + rampH(lc) - 0.5) continue; // not on it: the side or the front of it
      if (rh > best) best = rh;
    }
    return best;
  },
  // flashing your headlights (key F; the Flash pad on a phone): the cars ahead in your lane move over, slowly. Online,
  // the flash goes out in your presence (flashOut) and everyone's traffic moves for it at the same moment
  flash() {
    if (!this.active() || !this.sim || G.state !== 'run' || this.clock() - this.flashT < TR.FLASH.CD) return;
    const t = this.clock(), p = G.car.prog; this.flashT = t; this.flashV = performance.now();
    if (!p) return;
    const f = { t: +t.toFixed(3), s: +p.s.toFixed(1), lat: +p.lat.toFixed(2), v: +Math.max(0, Math.hypot(G.car.vx, G.car.vz)).toFixed(1) };
    this.mine = (this.mine || []).concat([f]).slice(-4); this.queue(f, 'me');
  },
  queue(f, who) { const key = who + ':' + f.t; if (this.flashSeen.has(key)) return; this.flashSeen.add(key); this.sim.yq.push({ at: f.t + TR.FLASH.REACT, s: f.s, lat: f.lat, v: f.v, done: false }); },
  flashOut() { return this.online() && this.mine && this.mine.length ? this.mine : null; }, // in my presence (g7_multi)
  peerFlashes() {
    const R = MP.r, me = MP.race, now = this.clock(); if (!R || !me) return;
    for (const p of R.peers()) { if (p.sameTab) continue; const ps = p.presence || {}; if (!(ps.race && ps.race.id === me.id) || !Array.isArray(ps.fl)) continue; for (const f of ps.fl) if (f && isFinite(f.t) && isFinite(f.s) && isFinite(f.lat) && f.t > now - TR.FLASH.REACT && f.t < now + 2 && !this.flashSeen.has(p.peer + ':' + f.t) && !MP.soon('fl:' + p.peer, 200)) this.queue( /* not one long past due or not yet flashed: a race before this one */{ t: +f.t, s: +f.s, lat: +f.lat, v: +f.v || 0 }, p.peer); }
  },
  // each live physics step, after the car has moved
  live() {
    if (!this.active() || !this.sim) return;
    this.collide();
    if (G.state === 'run' && this.left() <= 0) { this.fin = this.dist(); finish(); showMsg('Time', 1.6); }
  },
  left() { return this.cfg().time - Math.max(0, this.clock()); }, // the traffic's clock: online the same for everyone
  dist() { const st = G.st; return Math.max(0, Math.min(G.progIdx, st.finishIdx) - st.startIdx) * DS; },
  finalDist() { return this.fin != null ? this.fin : this.dist(); },
  collide() {
    if (G.safeT > 0) return; // just back on the road: the traffic can't touch you yet
    const A = G.car, t = this.clock(), p = A.prog; if (!p) return;
    const sP = p.s, M = CARP.m * TUNE.v.massMul, I = CARP.I * TUNE.v.massMul, sn = Math.sin(A.yaw), cs = Math.cos(A.yaw);
    let worst = 0, worstR = 0, hit = null;
    for (const car of this.sim.cars) {
      if (Math.abs(this.near(car, t) - sP) > 12 + car.len / 2) continue;
      const q = this.at(car, t, _trA); if (q.dead || Math.abs(q.s - sP) > 4 + car.len / 2 || Math.abs(q.lat - p.lat) > 4) continue;
      const w = this.pose(q.s, q.lat, _trB), bvx = Math.sin(w.h) * q.v + Math.cos(w.h) * q.dl, bvz = Math.cos(w.h) * q.v - Math.sin(w.h) * q.dl, yaw = this.yaw(car, w.h, bvx, bvz);
      const D = this.dims(car.model), hz = D.L / 2, hx = D.W / 2, bc = Math.cos(yaw), bs = Math.sin(yaw), up = A.y - w.y;
      for (const off of [1.35, 0, -1.35]) {
        const cx = A.x + sn * off, cz = A.z + cs * off, dx = cx - w.x, dz = cz - w.z;
        const lx = dx * bc - dz * bs, lz = dx * bs + dz * bc, qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz);
        if (up > this.top(car.model, qz) - 0.45) continue; // over it: up a transporter's ramp (its slope over the 1.35 m to this point is less than that), or flying over the traffic
        let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), lnx, lnz, pen;
        if (d > 1e-5) { pen = 0.95 - d; if (pen <= 0) continue; lnx = ex / d; lnz = ez / d; }
        else { const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); if (px < pz) { lnx = Math.sign(lx) || 1; lnz = 0; pen = px + 0.95; } else { lnx = 0; lnz = Math.sign(lz) || 1; pen = pz + 0.95; } }
        const nx = lnx * bc + lnz * bs, nz = -lnx * bs + lnz * bc;
        A.x += nx * pen; A.z += nz * pen;
        const rx = cx - A.x, rz = cz - A.z, vx = A.vx + A.w * rz, vz = A.vz - A.w * rx, vn = (vx - bvx) * nx + (vz - bvz) * nz;
        if (vn >= 0) continue;
        const k = rz * nx - rx * nz, j = -(1 + TUNE.v.bounce) * vn / (1 / M + k * k / I);
        A.vx += j * nx / M; A.vz += j * nz / M; A.w += j * k / I;
        const r = -vn / (TR.CRASH * (Math.abs(lnx) > 0.7 ? TR.SIDE : 1)); // a hit on its side counts for less
        if (r > worstR) { worstR = r; worst = -vn; hit = { nx, nz, vx: A.vx, vz: A.vz, yaw: A.yaw, t: performance.now() }; }
      }
    }
    if (!hit) return;
    if (worstR > 1) { A.lastHit = hit; crash(worst + 6, { kind: 'metal' }); return; }
    if (worst > 0.8 && G.time - this.hitT > 0.25) { this.hitT = G.time; AU.carHit(worst); G.shake = Math.max(G.shake, Math.min(worst, 14) * 0.04); }
  },
  // back on the road after a crash (`back` m further back: the cost of a crash) or the crane (where you are): the
  // clearest lane your way there, rolling at TR.SPAWN
  respawn(back = 0) {
    if (!this.active() || !this.sim) return;
    const st = G.st, t = this.clock(); this.advance(t + 2.2); // no further: a flash's REACT must still lie ahead of the simulation
    const i0 = G.car.hint - back / DS, mine = this.sim.L.filter(l => l.dir > 0), v = TR.SPAWN;
    let best = null, bestScore = -1e9;
    for (const ln of mine) for (const more of [0, 8, 16, 24]) {
      const i = clamp(i0 - more / DS, st.startIdx, st.N - 5), s0 = i * DS; let score = -more * 0.2;
      for (const car of this.sim.cars) {
        if (car.dir < 0 || Math.abs(this.near(car, t) - s0) > 160) continue;
        for (const dt of [0, 0.7, 1.4, 2.1]) { const q = this.at(car, t + dt, _trA); if (q.dead || Math.abs(q.lat - ln.lat) > 2.6) continue; const d = q.s - (s0 + v * dt); if (d > -30 && d < 40) score -= 40 - Math.abs(d) * 0.6; }
      }
      if (score > bestScore) { bestScore = score; best = { i, ln, v }; }
    }
    if (!best) return;
    placeCarAt(best.i, best.ln.lat);
    if (back) G.progIdx = Math.round(best.i); // the distance counts from here again
    const c = G.car; c.vx = Math.sin(c.yaw) * best.v; c.vz = Math.cos(c.yaw) * best.v;
    G.safeT = Math.max(G.safeT, 2);
  },
  // each frame: the title's demo clock, the instanced traffic, blinkers, lights after dark, your own flash
  frame(dt) {
    const on = this.active() && !!this.sim && !!this.R;
    if (this.R) for (const m of this.R.list) if (!on) m.visible = false;
    const tc = $('touch'); if (tc && tc.classList.contains('traffic') !== this.active()) tc.classList.toggle('traffic', this.active()); // the Flash pad
    if (!on) return;
    let t = this.clock();
    if (G.state === 'title') { this.demoT = (this.demoT + dt) % 80; t = this.demoT; }
    else if (RV.on) t = RV.trk;
    else if (G.state === 'replay' && G.rp) { if (this.rpFor !== G.rp) { this.rpFor = G.rp; this.rpT = t; } t = this.rpT - (G.rp.n - 1 - G.rp.f) / 60; } // the replay shows the traffic as it was
    this.advance(t + TR.AHEAD);
    const sC = this.camS();
    const R = this.R, cnt = R.cnt; cnt.fill(0);
    const nf = GFX.nightF || 0, lit = nf > 0.02, blinkOn = (t * TR.BLINKHZ) % 1 < 0.55; let nl = 0, nb = 0;
    for (const m of R.head) m.emissiveIntensity = nf * 1.4; for (const m of R.tail) m.emissiveIntensity = nf * 0.9;
    // which way +lat lies, for telling a car's left from its right
    const p0 = this.pose(sC, 0, _trB), ex0 = p0.x, ez0 = p0.z, p1 = this.pose(sC, 1, _trB), ex = p1.x - ex0, ez = p1.z - ez0;
    for (const car of this.sim.cars) {
      const ns = this.near(car, t); if (ns < sC + TR.VIEW[0] - 40 || ns > sC + TR.VIEW[1] + 40) continue;
      const q = this.at(car, t, _trA); if (q.dead || q.s < sC + TR.VIEW[0] || q.s > sC + TR.VIEW[1] || q.s < 0 || q.s > (G.st.N - 1) * DS) continue;
      const mi = R.idx[car.model]; if (mi == null || cnt[mi] >= TR.CAP) continue;
      const w = this.pose(q.s, q.lat, _trB), yaw = this.yaw(car, w.h, Math.sin(w.h) * q.v + Math.cos(w.h) * q.dl, Math.cos(w.h) * q.v - Math.sin(w.h) * q.dl);
      _trM.makeRotationY(yaw); _trM.setPosition(w.x, w.y, w.z);
      const n = cnt[mi]++;
      for (const part of R.models[mi]) { part.setMatrixAt(n, _trM); if (part.userData.paint) part.setColorAt(n, R.paints[car.paint]); }
      const S = this.dims(car.model);
      if (q.bl && blinkOn && nb < TR.GLOW) this.blinker(_trM, S, Math.sign(q.bl * (ex * Math.cos(yaw) - ez * Math.sin(yaw))) || 1, nb++, lit);
      if (lit && nl < TR.GLOW) this.lights(_trM, S, nl++);
    }
    // your own flash: two blinks of light ahead of your car, by day too
    const fa = this.flashLevel(), A = G.car;
    if (fa > 0 && A && nl < TR.GLOW && CARS[G.carKey]) { _trM.makeRotationY(A.yaw); _trM.setPosition(A.x, A.y, A.z); this.lights(_trM, CARS[G.carKey].shape, nl++); }
    // the other players' cars: their lights after dark, and their flash
    const fp = this.peerLights(lit, nl), flv = Math.max(fa, fp.fl); nl = fp.nl;
    const lvl = Math.max(nf, flv);
    for (const [im, k, a] of [[R.gHead, 2, 0.8], [R.gTail, 2, 0.9 * nf / Math.max(lvl, 1e-3)], [R.gCone, 1, TR.CONE[2]]]) { im.count = nl * k; im.visible = nl > 0; im.material.opacity = a * lvl; im.instanceMatrix.needsUpdate = true; }
    R.gBlink.count = nb * 2; R.gBlink.visible = nb > 0; R.gBlink.instanceMatrix.needsUpdate = true;
    R.gBlinkG.count = lit ? nb * 2 : 0; R.gBlinkG.visible = lit && nb > 0; R.gBlinkG.material.opacity = 0.9 * nf; R.gBlinkG.instanceMatrix.needsUpdate = true;
    R.models.forEach((parts, mi) => { for (const p of parts) { p.count = cnt[mi]; p.visible = cnt[mi] > 0; p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; } });
  },
  // how bright your flash is now (0-1): two short blinks
  flashLevel() { if (G.state !== 'run' && G.state !== 'finish') return 0; const e = (performance.now() - (this.flashV || -1e9)) / 1000; return e < 0.14 || (e > 0.24 && e < 0.4) ? 1 : 0; },
  // the other players' cars (g7_multi): lights as the traffic's, and a flash a moment after it arrives
  peerLights(lit, nl) {
    let fl = 0; if (!this.online() || RV.on) return { nl, fl };
    const now = this.clock();
    for (const p of MP.r.peers()) {
      const R = MP.remote.get(p.peer); if (!R || !R.cm.root.visible || nl >= TR.GLOW) continue;
      const on = (Array.isArray((p.presence || {}).fl) ? p.presence.fl : []).some(f => { const e = f ? now - f.t - 0.12 : -1; return e >= 0 && (e < 0.14 || (e > 0.24 && e < 0.4)); });
      if (on) fl = 1; if (!lit && !on) continue;
      R.cm.root.updateMatrix(); _trM.copy(R.cm.root.matrix); this.lights(_trM, CARS[R.car].shape, nl++);
    }
    return { nl, fl };
  },
  camS() { const p = G.st.project(G.camT.x, G.camT.z, RV.on ? RV.fhint : G.car.hint); return p ? p.s : G.car.hint * DS; },
  // the vehicles to draw: each model merged into one geometry per material, instanced (a car is ~32 meshes otherwise)
  build() {
    if (this.R) return;
    const R = this.R = { models: [], idx: {}, list: [], head: [], tail: [], paints: TR.PAINTS.map(c => new THREE.Color(c)) };
    const keys = this.models().concat(Object.keys(VEH));
    R.cnt = new Int32Array(keys.length);
    for (const key of keys) {
      const cm = VEH[key] ? VEH[key].build() : buildCarFor(key, { body: '#ff00ff', stripe: '#ff00ff' }); cm.root.updateMatrixWorld(true);
      const byMat = new Map();
      cm.root.traverse(o => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); let a = byMat.get(o.material); if (!a) byMat.set(o.material, a = []); a.push(g); });
      const parts = [];
      for (const [mat, gs] of byMat) {
        // Concatenate directly into typed buffers. The rally shells are
        // large enough that spreading whole attributes can exhaust the stack.
        const size = gs.reduce((n, g) => n + g.attributes.position.array.length, 0);
        const pos = new Float32Array(size), nor = new Float32Array(size), colors = mat.vertexColors && new Float32Array(size);
        let offset = 0;
        for (const g of gs) {
          pos.set(g.attributes.position.array, offset); nor.set(g.attributes.normal.array, offset);
          if (colors) colors.set(g.attributes.color.array, offset);
          offset += g.attributes.position.array.length;
          g.dispose();
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const m = mat.clone(), paint = m.color && m.color.getHexString() === 'ff00ff'; if (paint) m.color.set('#ffffff');
        if (mat.emissive && mat.emissive.getHexString() === 'fff1d0') R.head.push(m); if (mat.emissive && mat.emissive.getHexString() === 'ff3a24') R.tail.push(m);
        const im = new THREE.InstancedMesh(geo, m, TR.CAP); im.userData.paint = paint; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.count = 0; im.visible = false;
        if (paint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TR.CAP * 3).fill(1), 3); // made at full size here: setColorAt would make it for count (0) instances, and the paint never showed
        GFX.scene.add(im); parts.push(im); R.list.push(im);
      }
      cm.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => x.dispose()); } });
      R.idx[key] = R.models.length; R.models.push(parts);
    }
    // the lights: a small glow at each head and tail light, and after dark a soft cone of light on the road ahead
    const glow = (c, n, tex = GFX.glowTex) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), n); im.frustumCulled = false; im.count = 0; im.visible = false; im.renderOrder = 2; GFX.scene.add(im); R.list.push(im); return im; };
    R.gHead = glow('#ffe7bf', TR.GLOW * 2); R.gTail = glow('#ff3a22', TR.GLOW * 2); R.gCone = glow('#ffe2b8', TR.GLOW, coneTex());
    Object.assign(R.gCone.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); // the road's crown is only a little under a cone: without this it pokes through and cuts the cone off
    R.gBlinkG = glow('#ff9a1f', TR.GLOW * 2); R.gBlinkG.material.opacity = 0.9;
    // a blinker: a small orange lamp at the front and back corner of that side, lit by day as well
    R.gBlink = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.6, 0.36), new THREE.MeshBasicMaterial({ color: '#ffae1a' }), TR.GLOW * 2); R.gBlink.frustumCulled = false; R.gBlink.count = 0; R.gBlink.visible = false; GFX.scene.add(R.gBlink); R.list.push(R.gBlink);
    precompile(); // their shaders now, not the first time a car comes into view
  },
  // a car's lights, at night: added on top of its matrix M (shape S)
  lights(M, S, k) {
    const R = this.R, hz = S.L / 2, hy = S.hy != null ? S.hy : S.bodyY + S.bodyH * 0.18, ty = S.ty != null ? S.ty : S.bodyY + S.bodyH * 0.25, hx = S.hx != null ? S.hx : 0.62, [cl, cw] = TR.CONE;
    const put = (im, n, x, y, z, sx, sz) => { _trL.makeScale(sx, 1, sz); _trL.setPosition(x, y, z); _trN.multiplyMatrices(M, _trL); im.setMatrixAt(n, _trN); };
    for (const sd of [-1, 1]) { put(R.gHead, k * 2 + (sd > 0 ? 1 : 0), sd * hx, hy + 0.05, hz + 0.1, 0.8, 0.8); put(R.gTail, k * 2 + (sd > 0 ? 1 : 0), sd * (hx + 0.04), ty + 0.05, -hz - 0.12, 0.9, 0.9); }
    put(R.gCone, k, 0, 0.13, hz + 0.2 + cl / 2, cw, cl); // the cone's tip at the lamps, opening forward
  },
  // a blinker on side sd (+1: the car's +x) at its front and back corners
  blinker(M, S, sd, k, lit) {
    const R = this.R, hz = S.L / 2 - 0.2, x = sd * (S.W / 2 - 0.2), yt = S.bodyY + S.bodyH / 2 - 0.12; // standing a little proud of the body's top corners, where the camera sees them (the box is 0.6 tall)
    for (const [j, z, y] of [[0, hz, S.byF != null ? S.byF : yt - (S.noseDrop || 0)], [1, -hz, S.byR != null ? S.byR : yt]]) {
      _trL.makeTranslation(x, y, z); _trN.multiplyMatrices(M, _trL); R.gBlink.setMatrixAt(k * 2 + j, _trN);
      if (lit) { _trL.makeScale(1.3, 1, 1.3); _trL.setPosition(x, 0.1, z + Math.sign(z) * 0.3); _trN.multiplyMatrices(M, _trL); R.gBlinkG.setMatrixAt(k * 2 + j, _trN); }
    }
  },
  // the lane markings: the middle line is dashed one way, a double line both ways
  marks(two) { const h = G.W && G.W.hw; if (!h) return; h.mid.visible = !two; h.dbl.visible = two; },

  /* ---------- the title ---------- */
  renderList(box) {
    const c = this.ownCfg(), card = el('div', 'trCard');
    card.innerHTML = `<div class="kicker">Highway</div><h3>How far in <span id="trT"></span>?</h3>
<label class="trRow"><span class="hint">Traffic</span><input type="range" id="trDens" min="1" max="${this.LEVELS}" step="1" aria-label="Traffic level"><span class="mono" id="trDensV"></span></label>
<div class="trRow choices" role="group" aria-label="Traffic direction"><span class="hint">Lanes</span><button class="choice" id="trOne">One way</button><button class="choice" id="trTwo">Both ways</button></div>
<div class="trRow choices" role="group" aria-label="Time limit"><span class="hint">Time</span>${this.TIMES.map(s => `<button class="choice" data-time="${s}">${s / 60} min</button>`).join('')}</div>
<p class="trBests" id="trBests"></p>`;
    box.appendChild(card);
    const times = card.querySelectorAll('[data-time]');
    const show = () => {
      const o = this.ownCfg(), ft = (s) => `${s / 60} min`;
      $('trT').textContent = ft(o.time); $('trDens').value = o.lvl; $('trDensV').textContent = `${o.lvl} / ${this.LEVELS}`;
      for (const b of times) b.setAttribute('aria-pressed', String(+b.dataset.time === o.time));
      $('trOne').setAttribute('aria-pressed', String(!o.two)); $('trTwo').setAttribute('aria-pressed', String(o.two));
      const b = [false, true].map(two => { const d = store.get(this.bestKey(two, o.time, o.lvl), null); return d ? `${two ? 'Both ways' : 'One way'} ${this.fmtKm(d)}` : null; }).filter(Boolean);
      $('trBests').textContent = b.length ? `Your best in ${ft(o.time)}, traffic ${o.lvl}: ${b.join(' · ')}` : 'No distance set with these settings yet.';
    };
    const demo = () => { if (G.state === 'title' && this.active()) this.prepare((Math.random() * 1e9) >>> 0); };
    const board = () => { if (typeof LB !== 'undefined' && LB.on) LB.render(); }; // each setting has its own board (g8_board)
    $('trDens').oninput = () => { this.setOwn('lvl', +$('trDens').value); show(); };
    $('trDens').onchange = () => { demo(); updateTitleBest(); board(); };
    $('trOne').onclick = () => { this.setOwn('two', false); show(); demo(); updateTitleBest(); board(); };
    $('trTwo').onclick = () => { this.setOwn('two', true); show(); demo(); updateTitleBest(); board(); };
    for (const b of times) b.onclick = () => { const v = +b.dataset.time; if (v === this.ownCfg().time) return; this.setOwn('time', v); show(); withLoader(() => { newStage(); renderTitle(); }, 'Traffic'); }; // a longer road for a longer run
    show();
  },
  bestKey(two, time, lvl) { return `qg:traffic:best:${two ? 'two' : 'one'}:${time}:${lvl}`; },
  // the leaderboard for a setting (g8_board, server/src/stages.js): null for a race from an older game whose traffic isn't one of the levels
  boardKey(c = this.cfg()) { return c.lvl ? `highway-${c.two ? 'two' : 'one'}-${c.time}-${c.lvl}@1` : null; },
  boardName(c = this.cfg()) { return `${c.two ? 'Both ways' : 'One way'} · ${c.time / 60} min · traffic ${c.lvl}`; },
  fmtKm(m) { return (m / 1000).toFixed(2) + ' km'; },
  renderBest() {
    const c = this.ownCfg(), el2 = $('titleBest'), b = store.get(this.bestKey(c.two, c.time, c.lvl), null), l = store.get('qg:traffic:last', null);
    el2.className = 'best' + (b == null ? ' none' : '');
    el2.innerHTML = b == null ? `<span class="kicker">Your best</span><span class="bt">No distance yet</span>` : `<span class="kicker">Your best · ${c.two ? 'both ways' : 'one way'} · traffic ${c.lvl}</span><span class="bt mono">${this.fmtKm(b)}</span><span class="bl">${l != null ? 'last ' + this.fmtKm(l) : ''}</span>`;
  },
  hud() {
    const left = Math.max(0, this.left()), n = G.pen.rec;
    setText('hudTime', fmtTime(left)); setText('hudPen', n ? `${n} crash${n > 1 ? 'es' : ''}` : '');
    setText('hudDist', this.fmtKm(this.dist()));
    $('hudTime').classList.toggle('trLow', left < 10 && G.state === 'run');
  },
  // the results card: the distance is the score
  results() {
    const c = this.cfg(), d = this.finalDist(), key = c.lvl && this.bestKey(c.two, c.time, c.lvl), prev = key ? store.get(key, null) : null, off = medalWatch(), isBest = !!key && !off && (prev == null || d > prev), last = store.get('qg:traffic:last', null);
    if (isBest) store.set(key, d); store.set('qg:traffic:last', d);
    // cars overtaken: your way, ahead of you at GO, behind you now
    const t = Math.min(this.clock(), c.time), s1 = G.st.startIdx * DS + d; let passed = 0;
    for (const car of this.sim ? this.sim.cars : []) { if (car.dir < 0) continue; const a = this.at(car, 0, _trA).s, b = this.at(car, t, _trA).s; if (a > G.st.startIdx * DS && b < s1) passed++; }
    $('resNoMedal').hidden = !off; $('resNoMedal').textContent = off ? medalMsg(off).replace('Time', 'Distance') + ' from the default.' : '';
    const dBox = $('resDelta'); dBox.innerHTML = '';
    for (const [label, ref] of [['vs best', prev], ['vs last', last]]) {
      const tl = el('div', 'tile'), v = el('span', 'mono', ref == null ? '—' : `${d >= ref ? '+' : '−'}${(Math.abs(d - ref) / 1000).toFixed(2)} km`); tl.append(el('span', 'kicker', label), v); if (ref != null) tl.classList.add(d >= ref ? 'good' : 'bad'); dBox.append(tl);
    }
    $('resMedals').innerHTML = ''; $('resMedals').hidden = true; $('resRace').hidden = true;
    const drove = Math.max(1, c.time);
    $('resTitle').textContent = d >= (G.st.finishIdx - G.st.startIdx) * DS - 1 ? 'End of the road' : G.pen.rec ? 'Time’s up' : 'Clean run';
    $('resKicker').textContent = `Highway · ${c.two ? 'both ways' : 'one way'} · ${c.lvl ? 'traffic ' + c.lvl : Math.round(c.dens * 100) + '% traffic'} · ${CARS[G.carKey].name}`;
    $('resRows').innerHTML = `<span>Time</span><span class="mono">${fmtTime(c.time)}</span><span>Average speed</span><span class="mono">${Math.round(d / drove * 3.6)} km/h</span>`
      + `<span>Cars passed</span><span class="mono">${passed}</span><span>Crashes</span><span class="mono">${G.pen.rec}${G.pen.rec ? ` · ${TR.BACK} m back each` : ''}</span>`;
    $('resTotal').textContent = this.fmtKm(d);
    $('resBest').innerHTML = '<span class="bt">' + (isBest ? `Best: ${this.fmtKm(d)}<span class="nb">new best</span>` : prev == null ? 'No best yet' : `Best: ${this.fmtKm(prev)}`) + '</span>';
    $('resNext').hidden = true;
    setState('results'); RES.play([]);
    setTimeout(() => { $('resRetry').focus({ preventScroll: true }); const cd = $('results').querySelector('.card'); if (cd) cd.scrollTop = 0; }, 50);
  },
};
const _trA = {}, _trB = {}, _trM = new THREE.Matrix4(), _trL = new THREE.Matrix4(), _trN = new THREE.Matrix4();
/* The traffic's own vehicles beside the game's cars: a lorry (cab and box trailer) and a car transporter with its ramp
   down: one deck from the road at its tail up over the cab (TR_RAMP: [metres from its middle, height]), so a car that
   catches one up in its lane drives up it and flies off the front, over the traffic ahead. Front is +z, as the cars;
   paint '#ff00ff' is painted per vehicle, the head and tail lamps share the cars' emissive colours (TRAFFIC.build). */
const TR_RAMP = [[-8.5, 0.04], [6.5, 2.25], [8.5, 2.6]]; // one slope, a touch steeper for the last 2 m (never less steep: a car would hop off the bend)
function rampH(lz) {
  if (lz <= TR_RAMP[0][0] || lz > TR_RAMP[TR_RAMP.length - 1][0]) return 0;
  for (let i = 1; i < TR_RAMP.length; i++) if (lz <= TR_RAMP[i][0]) { const [a, ha] = TR_RAMP[i - 1], [b, hb] = TR_RAMP[i]; return ha + (hb - ha) * (lz - a) / (b - a); }
  return 0;
}
function vehKit() {
  const root = new THREE.Group(), std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.6, metalness: 0.05 }, o));
  const M = {
    paint: std('#ff00ff', { roughness: 0.45 }), white: std('#e8e5dd', { roughness: 0.7 }), steel: std('#8e9297', { roughness: 0.55, metalness: 0.3 }), dark: std('#2b2c2d', { roughness: 0.8 }),
    glass: std('#36424b', { roughness: 0.25, metalness: 0.2 }), wheel: std('#2a2928', { roughness: 0.9 }), hazard: std('#f0be2c', { roughness: 0.5 }),
    head: new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#fff1d0', emissiveIntensity: 0, roughness: 0.3 }), tail: new THREE.MeshStandardMaterial({ color: '#7a2a22', emissive: '#ff3a24', emissiveIntensity: 0, roughness: 0.4 }),
  };
  const box = (m, w, h, l, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), M[m]); o.position.set(x, y, z); o.rotation.x = rx; root.add(o); return o; };
  const wheels = (zs, r, xo) => { const g = new THREE.CylinderGeometry(r, r, 0.36, 10); g.rotateZ(Math.PI / 2); for (const z of zs) for (const sd of [-1, 1]) { const o = new THREE.Mesh(g, M.wheel); o.position.set(sd * xo, r, z); root.add(o); } };
  const lamps = (hx, hy, hz, tx, ty, tz) => { for (const sd of [-1, 1]) { box('head', 0.36, 0.2, 0.06, sd * hx, hy, hz); box('tail', 0.3, 0.18, 0.06, sd * tx, ty, tz); } };
  return { root, box, wheels, lamps };
}
const VEH = {
  truck: {
    shape: { L: 16.5, W: 2.55, hy: 0.95, ty: 1.2, hx: 0.95, bodyY: 0.6, bodyH: 1.2, byF: 3.62, byR: 3.82 }, // by: the blinkers' height on top, front and back
    top: () => 3.95,
    build() {
      const k = vehKit(), { box } = k;
      box('paint', 2.5, 2.5, 2.3, 0, 2.15, 7.1); box('paint', 2.3, 0.5, 1.6, 0, 3.6, 7.3); // cab, roof fairing
      box('glass', 2.2, 0.95, 0.06, 0, 2.75, 8.26); for (const sd of [-1, 1]) box('glass', 0.06, 0.8, 1.0, sd * 1.26, 2.75, 7.6);
      box('dark', 2.52, 0.45, 0.2, 0, 0.8, 8.2); box('dark', 1.0, 0.35, 16, 0, 0.85, 0);
      box('white', 2.55, 2.8, 12.8, 0, 2.55, -1.85); // box trailer
      for (const sd of [-1, 1]) box('paint', 0.03, 0.4, 12.8, sd * 1.29, 1.55, -1.85); // its stripe
      box('dark', 2.4, 0.3, 0.12, 0, 1.0, -8.24); box('steel', 2.4, 2.4, 0.04, 0, 2.6, -8.27); // bumper, doors
      k.wheels([7.0, 2.8, 1.6, -5.0, -6.2, -7.4], 0.5, 1.08);
      k.lamps(0.95, 0.95, 8.3, 1.0, 1.2, -8.3);
      return k;
    },
  },
  carrier: {
    shape: { L: 17, W: 2.5, hy: 0.95, ty: 0.32, hx: 0.95, bodyY: 0.6, bodyH: 1.2, byF: 2.5, byR: 0.2 },
    top: (lz) => lz > 5.9 ? Math.max(2.0, rampH(lz)) : rampH(lz),
    build() {
      const k = vehKit(), { box } = k;
      box('paint', 2.45, 1.3, 2.5, 0, 1.3, 7.25); box('glass', 2.2, 0.55, 0.06, 0, 1.55, 8.51); // low cab under the deck's lip
      box('dark', 2.47, 0.4, 0.2, 0, 0.75, 8.45); box('dark', 1.0, 0.35, 10.9, 0, 0.6, 2.95); // the chassis, under the deck's high end only
      for (let i = 1; i < TR_RAMP.length; i++) { // the deck, plate by plate, with rails along it
        const [a, ha] = TR_RAMP[i - 1], [b, hb] = TR_RAMP[i], l = Math.hypot(b - a, hb - ha), rx = -Math.atan2(hb - ha, b - a), zc = (a + b) / 2, yc = (ha + hb) / 2;
        box('steel', 2.5, 0.12, l, 0, yc - 0.06, zc, rx);
        for (const sd of [-1, 1]) box('paint', 0.1, 0.22, l, sd * 1.2, yc + 0.08, zc, rx);
      }
      for (const z of [-3.5, -0.5, 2.5, 5.4]) { const h = rampH(z); for (const sd of [-1, 1]) box('paint', 0.14, h - 0.7, 0.14, sd * 1.1, 0.7 + (h - 0.7) / 2 - 0.06, z); } // posts under the deck
      for (const z of [-8.25, -7.75]) box('hazard', 2.3, 0.03, 0.22, 0, rampH(z) + 0.01, z, -Math.atan2(rampH(z + 0.5) - rampH(z - 0.5), 1)); // the ramp's foot
      for (let z = -6.8; z < 6; z += 1.1) box('dark', 2.3, 0.03, 0.08, 0, rampH(z) + 0.005, z, -Math.atan2(rampH(z + 0.5) - rampH(z - 0.5), 1)); // grip bars
      k.wheels([7.4, 1.6, 0.5, -1.6, -2.7], 0.45, 1.06);
      k.lamps(0.95, 0.95, 8.55, 1.15, 0.32, -7.0);
      return k;
    },
  },
};
// a headlight cone on the road: bright at its tip by the lamps, fading out along it and to its soft edges
function coneTex() {
  if (coneTex.t) return coneTex.t;
  const W = 64, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), im = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = (j + 0.5) / H, u = ((i + 0.5) / W) * 2 - 1, half = 0.22 + 0.78 * v; // v: 0 at the lamps (the texture's top row: -z once the plane lies flat), 1 at the far end
    const e = Math.min(1, Math.abs(u) / half), a = Math.pow(1 - e * e, 2) * smoothstep(0, 0.15, v) * Math.pow(1 - v, 1.6); // no edge anywhere: it fades to the sides and to the end
    const o = (j * W + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255 * a; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return coneTex.t = new THREE.CanvasTexture(cv);
}

/* The highway's furniture (a set piece, so it is built with the world): concrete barriers both sides (colliders), lane
   markings (the middle line in two versions, shown by TRAFFIC.marks), the distance painted on the road every
   kilometre and a gantry over it, and lighting masts on the barriers. */
SETPIECES.highway = (c) => {
  const { W, st, R, N, H, half, getB, addBox, occAdd } = c, conc = '#b7b2a8', conc2 = '#a39e94';
  const L = (st.N - 1) * DS, at = (s, lat) => st.posAt(clamp(s / DS, 0, N - 1.001), 1, lat), yAt = (s) => { const i = clamp(s / DS, 0, N - 1.001), i0 = Math.floor(i); return lerp(st.Y[i0], st.Y[i0 + 1], i - i0); };
  // barriers: blocks of 6 m, a wide foot and a narrow top; one collider per 24 m
  for (const side of [1, -1]) {
    const lat = side * (half + 0.42);
    for (let s = 0; s < L; s += 6) {
      const [x, z] = at(s + 3, lat), h = H[Math.min(N - 1, Math.round((s + 3) / DS))], y = yAt(s + 3) - 0.05, yaw = h - Math.PI / 2;
      getB(x, z).add(P.box, mkMat(x, y, z, yaw, 5.96, 0.36, 0.66), col(conc), 0.04, R.f);
      getB(x, z).add(P.box, mkMat(x, y + 0.36, z, yaw, 5.96, 0.5, 0.3), col(conc2), 0.04, R.f);
    }
    for (let s = 0; s < L; s += 24) { const [x, z] = at(s + 12, lat), h = H[Math.min(N - 1, Math.round((s + 12) / DS))]; addBox(x, z, 12.2, 0.33, h - Math.PI / 2, 'wall'); occAdd(x, z, 12.5); }
    // a lighting mast now and then (every 500 m, the sides taking turns): at night the light is the cars' own
    for (let s = side > 0 ? 250 : 500; s < L; s += 500) {
      const [x, z] = at(s, side * (half + 0.42)), y = yAt(s) + 0.85, h = H[Math.min(N - 1, Math.round(s / DS))];
      getB(x, z).add(P.box, mkMat(x, y, z, 0, 0.16, 9, 0.16), col('#7d8186'));
      const [ax, az] = at(s, side * (half - 1.1)); getB(ax, az).add(P.box, mkMat((x + ax) / 2, y + 8.9, (z + az) / 2, h, 1.6, 0.1, 0.12), col('#7d8186'));
      getB(ax, az).add(P.box, mkMat(ax, y + 8.78, az, h, 0.5, 0.12, 0.26), col('#efe9d8'));
    }
  }
  // markings: one mesh for each kind of line
  const q = (arr, s0, s1, lat, w) => { const [ax, az] = at(s0, lat - w / 2), [bx, bz] = at(s0, lat + w / 2), [cx, cz] = at(s1, lat + w / 2), [dx, dz] = at(s1, lat - w / 2), y0 = yAt(s0) + 0.05, y1 = yAt(s1) + 0.05; arr.push(ax, y0, az, cx, y1, cz, bx, y0, bz, ax, y0, az, dx, y1, dz, cx, y1, cz); };
  const lines = { dash: [], mid: [], dbl: [] };
  for (let s = 0; s < L - 2; s += 12) for (let k = 1; k < TR.LANES / 2; k++) for (const sd of [-1, 1]) q(lines.dash, s, s + 4.5, sd * k * TR.LANE, 0.15);
  for (let s = 0; s < L - 2; s += 12) q(lines.mid, s, s + 4.5, 0, 0.15);
  for (let s = 0; s < L - 2; s += 20) for (const lat of [-0.17, 0.17]) q(lines.dbl, s, Math.min(L, s + 20), lat, 0.13);
  for (let s = 0; s < L - 2; s += 20) for (const lat of [-(TR.LANE * TR.LANES / 2 - 0.15), TR.LANE * TR.LANES / 2 - 0.15]) q(lines.dash, s, Math.min(L, s + 20), lat, 0.2); // edge lines
  const mat = new THREE.MeshLambertMaterial({ color: '#ece8dc', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; W.group.add(m); return m; };
  mk(lines.dash); W.hw = { mid: mk(lines.mid), dbl: mk(lines.dbl) }; TRAFFIC.marks(TRAFFIC.cfg().two);
  // every kilometre: the distance on the road, and a gantry with a blank sign over it
  for (let km = 1; km * 1000 < L - 60; km++) {
    const s = st.startIdx * DS + km * 1000, cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d'); g.fillStyle = '#ece8dc'; g.font = '700 92px Jost, Futura, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(km + ' km', 128, 68);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const [x, z] = at(s, -TR.LANE * 0.5 - 1.8), h = H[Math.min(N - 1, Math.round(s / DS))];
    m.rotation.set(-Math.PI / 2, h + Math.PI, 0, 'YXZ'); // flat on the road, reading the way you drive
    m.position.set(x, yAt(s) + 0.06, z); W.group.add(m);
    for (const side of [1, -1]) { const [px, pz] = at(s + 30, side * (half + 1.3)); getB(px, pz).add(P.box, mkMat(px, yAt(s + 30), pz, 0, 0.4, 7.2, 0.4), col('#8b8f93')); }
    const [gx, gz] = at(s + 30, 0); getB(gx, gz).add(P.box, mkMat(gx, yAt(s + 30) + 6.6, gz, h - Math.PI / 2, 0.5, 0.6, (half + 1.3) * 2), col('#8b8f93'));
    const [sx, sz] = at(s + 29.6, -TR.LANE); getB(sx, sz).add(P.box, mkMat(sx, yAt(s + 30) + 5.4, sz, h - Math.PI / 2, 0.12, 2.2, 6.4), col('#2f6a48'));
  }
};
{ const css = document.createElement('style'); css.textContent = `.trCard{display:flex;flex-direction:column;gap:12px;padding:14px 2px}.trCard h3{font-weight:200;font-size:30px;margin:0;line-height:1.1}
.trRow{display:flex;align-items:center;gap:12px}.trRow .hint{width:4.6em;flex:none}.trRow input[type=range]{flex:1;min-width:0;accent-color:var(--accent)}.trRow .mono{width:3.6em;text-align:right;font-size:13px}
.trCard .choices{gap:4px 14px}.trBests{margin:0;font-size:13px;color:var(--ink-2)}#hudTime.trLow{color:var(--accent)}`; document.head.appendChild(css); }

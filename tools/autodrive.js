// Scripted test driver. Paste into the page console (or eval it), then:
//   await autoDrive({ stage: 'olive-terraces', car: 'cuneo' })  -> { time, crashed, km/h avg, ... }
//   balanceTable(['olive-terraces', 'kuusi-jumps'], CARS_BY_MODE.rally) -> stage times per car
// It steps the real physics synchronously (no rendering), so it runs far faster than real time and does not
// depend on the frame rate. Steering is pure pursuit on the centre line; speed comes from the road's curvature
// and the car's own measured cornering grip and braking (measureCar), with a safety margin.
window.autoDrive = function (o) {
  o = Object.assign({ maxT: 600, latK: 0.5, brkK: 0.65, k: 1.2, kd: 0.1, l0: 8, l1: 0.5, laps: 1 }, o);
  if (o.stage && G.sel.stageId !== o.stage) { G.sel.stageId = o.stage; newStage(); }
  if (o.car && G.carKey !== o.car) setCar(o.car, true);
  const m = measureCar(G.carKey), st = G.st, c = G.car, wx = G.opts.weather;
  // cornering and braking per road sample: the car's measured tarmac numbers on tarmac, its gravel numbers scaled by
  // surface grip elsewhere, both reduced in rain or snow
  const latOf = (j) => { const sf = SURF[SURF_IDX[st.surf[j]]]; let g = sf.name === 'tarmac' ? m.latT : Math.max(0.3, m.latG) * sf.mu / SURF.gravel.mu; if (wx !== 'clear') g *= 1 - (1 - (WET_MUL[wx][sf.name] || 1)) * TUNE.v.wetMul; return Math.max(0.3, g) * o.latK * GRAV; };
  const brkOf = (j) => { const sf = SURF[SURF_IDX[st.surf[j]]]; const d = sf.name === 'tarmac' ? m.brakeT : m.brakeG * SURF.gravel.mu / sf.mu; return (100 / 3.6) ** 2 / (2 * d) * o.brkK * (wx !== 'clear' ? 0.85 : 1); };
  resetRun(); setState('run');
  const K = st.K, N = st.N, look = 160, wrap = (j) => st.loop ? ((j % N) + N) % N : Math.min(N - 1, j);
  let steps = 0, plan = 99, maxV = 0, sumV = 0, laps0 = G.lap || 0;
  while (G.state === 'run' && G.runTime < o.maxT && (!st.loop || (G.lap || 0) - laps0 < o.laps)) {
    const i = c.hint >= 0 ? c.hint : G.progIdx, v = c.speed();
    if (steps % 4 === 0) {
      plan = 99;
      for (let k = 1; k < look; k++) {
        const j = wrap(i + k), kap = Math.abs(K[j]) || 1e-5;
        const vC = Math.min(o.vMax || 90, Math.sqrt(latOf(j) / kap));
        plan = Math.min(plan, Math.sqrt(vC * vC + 2 * brkOf(j) * k * DS));
      }
      // a canyon ahead on a straight run-up: carry speed (only once no corner is left before the lip)
      for (const g of st.gaps || []) if (g.a - i > 0 && g.a - i < 90) { let straight = true; for (let q = i; q < g.a; q++) if (Math.abs(K[q]) > 0.008) { straight = false; break; } if (straight) plan = Math.max(plan, 36); }
    }
    // pure pursuit from the nose, with yaw-rate damping so a slide doesn't turn into a weave
    const ld = o.l0 + v * o.l1, j = i + ld / DS, [tx, tz] = st.posAt(st.loop ? j % (N - 1) : Math.min(N - 2, j), 1, 0);
    const al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.yaw), ex = plan - v;
    G.input = { steerAbs: clamp(al * o.k - c.w * o.kd, -1, 1), up: ex > 0.4, thrAbs: clamp(ex * 0.5, 0.15, 1), down: ex < -1.2, brkAbs: clamp(-ex * 0.35, 0, 1) };
    if (o.onStep) o.onStep(steps);
    physicsStep(); steps++;
    maxV = Math.max(maxV, v); sumV += v;
    if (c.speed() < 0.5 && G.runTime > 5 && steps % 600 === 0) resetToRoad();
  }
  G.input = {};
  const res = { stage: st.def ? st.def.id : 'random', car: G.carKey, time: +(G.runTime + penTotal()).toFixed(2), state: G.state, crashed: G.state === 'crash' || G.state === 'replay', maxKmh: +(maxV * 3.6).toFixed(0), avgKmh: +(sumV / Math.max(1, steps) * 3.6).toFixed(0), resets: G.pen.rec, best: G.bestLap };
  if (G.state !== 'title') setState('title');
  return res;
};
window.balanceTable = async function (stages, cars, o) {
  const rows = [];
  for (const s of stages) for (const k of cars) { rows.push(autoDrive(Object.assign({ stage: s, car: k }, o))); await new Promise(r => setTimeout(r, 0)); }
  return rows;
};

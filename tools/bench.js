// Frame-time benchmark. Eval in the page (after tools/autodrive.js), then: await benchAll({ crowd: 3 })
// For each stage it drives to a third of the way in, then runs the game's real frame function `loop()` for N frames
// with a fixed 1/60 s step and the car under scripted control. CPU time is the wall time of loop(); GPU time comes
// from EXT_disjoint_timer_query_webgl2 around the whole render (scene + post passes). CPU and GPU overlap, so the
// frame time is about max(CPU, GPU); fps = 1000 / that, uncapped by the display's 60 Hz. Also reported: the CPU
// split between physics, spectators, the render call and the rest, draw calls, triangles, and JS heap allocated per
// frame (a garbage estimate; GC can hide some of it).
window.benchStage = async function (id, o) {
  o = Object.assign({ frames: 150, crowd: 3, car: 'cuneo' }, o);
  TUNE.set('crowdMul', o.crowd, true);
  G.sel.stageId = id; newStage(); setCar(o.car, true);
  const st = G.st, c = G.car, gl = GFX.r.getContext();
  resetRun(); setState('run');
  // drive a third of the stage first so the camera is somewhere interesting and the crowd is close
  const m = measureCar(G.carKey), aLat = Math.max(0.5, m.latT) * 0.45 * GRAV;
  const ctl = () => {
    const i = c.hint >= 0 ? c.hint : G.progIdx, v = c.speed(); let plan = 60;
    for (let k = 1; k < 120; k++) { const j = st.loop ? (i + k) % st.N : Math.min(st.N - 1, i + k); plan = Math.min(plan, Math.sqrt(Math.min(75, Math.sqrt(aLat / (Math.abs(st.K[j]) || 1e-5))) ** 2 + 2 * 6 * k * DS)); }
    const j = i + (8 + v * 0.5) / DS, [tx, tz] = st.posAt(st.loop ? j % (st.N - 1) : Math.min(st.N - 2, j), 1, 0);
    const al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.yaw);
    G.input = { steerAbs: clamp(al * 1.2 - c.w * 0.1, -1, 1), up: v < plan, thrAbs: 0.8, down: v > plan + 2, brkAbs: 0.5 };
  };
  // start a third of the way in, at speed (placing the car is more robust than driving there)
  const i0 = Math.round(st.N / 3); placeCarAt(i0); G.progIdx = i0; c.vx = Math.sin(c.yaw) * 22; c.vz = Math.cos(c.yaw) * 22;
  for (let k = 0; k < 120; k++) { ctl(); physicsStep(); }
  if (G.state !== 'run') { resetRun(); setState('run'); placeCarAt(i0); G.progIdx = i0; }
  // timing wrappers
  const T = { phys: 0, spect: 0, render: 0 }, wrap = (name, key, finish) => { const f = window[name]; window[name] = function () { const t0 = performance.now(); const r = f.apply(this, arguments); if (finish) gl.finish(); T[key] += performance.now() - t0; return r; }; return f; };
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = [];
  const oP = wrap('physicsStep', 'phys'), oS = wrap('worldSpectUpdate', 'spect');
  const oR = window.renderFrame; window.renderFrame = function () { const t0 = performance.now(); let q = null; if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } const r = oR.apply(this, arguments); if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push(q); } T.render += performance.now() - t0; return r; };
  GFX.r.info.autoReset = false;
  // hold the game's own animation loop while measuring, so only the benchmark's frames render
  const rafKeep = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
  const times = []; let now = performance.now(), calls = 0, tris = 0;
  const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
  G.last = now; G.acc = 0;
  for (let f = 0; f < o.frames && G.state === 'run'; f++) {
    ctl(); now += 1000 / 60;
    GFX.r.info.reset();
    const t0 = performance.now(); loop(now); times.push(performance.now() - t0);
    if (f % 10 === 9) await new Promise(r => setTimeout(r, 0)); // let the GPU drain now and then, as a real frame gap would
    calls += GFX.r.info.render.calls; tris += GFX.r.info.render.triangles;
  }
  const heap1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
  window.physicsStep = oP; window.worldSpectUpdate = oS; window.renderFrame = oR; GFX.r.info.autoReset = true;
  window.requestAnimationFrame = rafKeep; rafKeep((t) => { G.last = t; loop(t); });
  G.input = {}; setState('title');
  gl.finish(); await new Promise(r => setTimeout(r, 120));
  const gpu = [];
  for (const q of queries) { for (let k = 0; k < 40 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise(r => setTimeout(r, 10)); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
  const n = times.length, pct = (a, p) => { const s2 = a.slice().sort((x, y) => x - y); return s2[Math.min(s2.length - 1, Math.floor(s2.length * p))] || 0; };
  const cpuMed = pct(times, 0.5), cpu95 = pct(times, 0.95), gpuMed = pct(gpu, 0.5), gpu95 = pct(gpu, 0.95);
  const avg = times.reduce((a, b) => a + b, 0) / n, fm = Math.max(cpuMed, gpuMed), f95 = Math.max(cpu95, gpu95);
  return { id, spect: G.W.spect.length, frames: n, cpuMs: +cpuMed.toFixed(2), gpuMs: +gpuMed.toFixed(2), fps: Math.round(1000 / fm), fps95: Math.round(1000 / f95),
    phys: +(T.phys / n).toFixed(2), spectMs: +(T.spect / n).toFixed(2), render: +(T.render / n).toFixed(2), other: +(avg - (T.phys + T.spect + T.render) / n).toFixed(2),
    calls: Math.round(calls / n), ktris: Math.round(tris / n / 1000), heapKBperFrame: heap1 && heap1 > heap0 ? +((heap1 - heap0) / n / 1024).toFixed(1) : 0 };
};
window.benchAll = async function (o) {
  const rows = [];
  for (const s of STAGES) rows.push(await benchStage(s.id, o));
  TUNE.set('crowdMul', 1);
  return rows;
};

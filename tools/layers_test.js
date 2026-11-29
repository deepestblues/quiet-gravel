// Paste/eval into the game page, then: layersTest() -> report. Checks the drawn-map plumbing on a small test stage that
// is never shipped (it is added to STAGES for the test and removed again): a road that passes over itself on a deck,
// a shortcut with a kicker, a water area and a mover. Every check drives the real physics.
window.layersTest = function () {
  const def = { id: '__layers-test', name: 'Layers test', mode: 'rally', biome: 'industrial', seed: 1, tod: 0, weather: 'clear', blurb: '',
    gen: { landmarks: 'none', half: 4.4, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      // north, round to the right, back over the first straight 10 m up, west, south, east to the finish
      path: [[0, 150, 0], [0, 0, 0], [0, -80, 1], [40, -130, 4], [100, -120, 7], [120, -60, 9], [100, 0, 10], [40, 20, 10], [-40, 20, 10], [-110, 25, 8],
        [-160, 80, 5], [-150, 160, 3], [-60, 200, 1], [60, 200, 0]],
      at: { layers: true, water: { y: -2, polys: [[[-280, 200], [-215, 200], [-215, -60], [-280, -60]]] } } } };
  STAGES.push(def); STAGE_BY_ID[def.id] = def; MEDALS[def.id] = [40, 45, 54];
  const out = [], ok = (name, pass, info) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  const near = (st, x, z) => { let b = 1e18, bi = 0; for (let i = 0; i < st.N; i++) { const d = (st.X[i] - x) ** 2 + (st.Z[i] - z) ** 2; if (d < b) { b = d; bi = i; } } return bi; };
  const prevSel = G.sel.stageId;
  try {
    // a shortcut across the corner in the south-west, with a kicker: its ends found on the generated road
    G.sel.stageId = def.id; newStage();
    let st = G.st;
    const sFrom = near(st, -160, 80) * DS, sTo = near(st, -60, 200) * DS;
    def.gen.at.shortcuts = [{ from: sFrom, to: sTo, via: [[-130, 150, 4]], kick: [{ s: 40, h: 1.2, L: 14 }], surf: 'gravel' }];
    newStage(); st = G.st;
    const W = G.W, c = G.car;
    ok('decks found where the road passes over itself', st.decks && st.decks.length >= 1 && W.decks.length === st.decks.length, `${st.decks ? st.decks.length : 0} deck(s)`);
    const dk = st.decks[0], mid = (dk.a + dk.b) >> 1, low = st.over[mid];
    ok('ground under the deck is at the lower road', Math.abs(st.YB[mid] - st.YB[low]) < 0.5 && st.Y[mid] - st.Y[low] > 8, `deck ${st.Y[mid].toFixed(1)} m over ${st.Y[low].toFixed(1)} m`);
    const [ux, uz] = [st.X[low], st.Z[low]];
    ok('heightAt picks the level by the hint', Math.abs(st.heightAt(ux, uz, low) - st.Y[low]) < 0.3 && Math.abs(st.heightAt(ux, uz, mid) - st.Y[mid]) < 0.5,
      `low ${st.heightAt(ux, uz, low).toFixed(2)} / deck ${st.heightAt(ux, uz, mid).toFixed(2)}`);
    // a scripted driver round the main line: stays on its own level everywhere, fades the deck while under it
    const drive = (pick, v, T, until) => {
      const tr = { maxOff: 0, faded: 1, crash: null, msgs: [] }, sm = window.showMsg; window.showMsg = function (t) { if (t) tr.msgs.push(t); return sm.apply(this, arguments); };
      for (let k = 0; k < T * 120 && G.state === 'run'; k++) {
        const [tx, tz] = pick(), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = tx - c.x, dz = tz - c.z, sp = c.speed();
        G.input = { steerAbs: clamp(Math.atan2(-(dx * -fz + dz * fx), dx * fx + dz * fz) * 2.2 - c.w * 0.1, -1, 1), up: sp < v, thrAbs: 0.7, down: sp > v + 2, brkAbs: 0.4 };
        physicsStep(); setpieceStep(DT);
        if (c.grounded && c.prog && Math.abs(c.prog.lat) < st.half && !st.sideRoadAt?.(c.x, c.z)) tr.maxOff = Math.max(tr.maxOff, Math.abs(c.y - c.prog.y));
        if (W.decks.length) tr.faded = Math.min(tr.faded, W.decks[0].k);
        if (until && until()) break;
      }
      window.showMsg = sm; G.input = {}; tr.state = G.state; return tr;
    };
    // parapets along the deck's edges, colliders only at the deck's height: the road below must pass under them
    for (let k = dk.a; k <= dk.b; k += 2) for (const sd of [1, -1]) {
      const [px, pz] = st.posAt(k, sd, st.half + 0.9), cl = { t: 'b', x: px, z: pz, hx: 0.9, hz: DS * 0.55, c: Math.cos(st.H[k]), s: Math.sin(st.H[k]), kind: 'wall', y0: st.Y[k] - 0.5, y1: st.Y[k] + 1.5 };
      W.colliders.insert(px, pz, 2, cl);
    }
    let hits = 0; const ev0 = EV.impact; EV.impact = function (v, kind) { if (kind === 'wall') hits++; return ev0.apply(this, arguments); };
    resetRun(); setState('run');
    let t = drive(() => st.posAt(Math.min(st.N - 2, c.hint + 7), 1, 0), 22, 120, () => G.state !== 'run');
    EV.impact = ev0;
    ok('main line: finishes, never on the wrong level', t.state === 'finish' && t.maxOff < 0.6, `${t.state}, max height off its road ${t.maxOff.toFixed(2)} m, ${G.pen.cuts} cuts`);
    ok('parapet colliders on the deck do not stop the road below', hits === 0, `${hits} wall hits`);
    ok('the deck fades while the car is under it', t.faded < 0.5, `opacity down to ${t.faded.toFixed(2)}`);
    // the shortcut: drive along it, check progress and penalties
    const o = st.shortcuts[0];
    resetRun(); setState('run'); placeCarAt(o.i0 - 30); G.progIdx = o.i0 - 30;
    let onSc = 0;
    t = drive(() => { const q = st.sideRoadAt(c.x, c.z, 3); if (q) { onSc++; return o.posAt(Math.min(o.N - 1, q.i + 6), 1, 0); } const i = c.hint; return i < o.i0 - 3 ? st.posAt(i + 7, 1, 0) : st.posAt(Math.min(st.N - 2, i + 7), 1, 0); }, 18, 30, () => G.progIdx > o.i1 + 20);
    ok('shortcut: no corner-cut penalty, progress carried to its end', G.pen.cuts === 0 && G.progIdx > o.i1 && onSc > 30 && t.state === 'run', `${onSc} steps on it, ${G.pen.cuts} cuts, progress ${G.progIdx * DS} m (shortcut ends at ${o.i1 * DS} m)`);
    // water: drive off into the water area
    resetRun(); setState('run');
    const wi = near(st, -150, 120); placeCarAt(wi); G.progIdx = wi;
    t = drive(() => [-260, 120], 15, 12);
    ok('water area: driving in is a crash', t.state !== 'run' && t.msgs.includes('Into the harbour'), t.msgs.join('; '));
    let wmeshes = 0; W.group.traverse(o => { if (o.material === W.seaMat) wmeshes++; });
    ok('water area: a surface is drawn over it', wmeshes === 1, `${wmeshes} water mesh(es)`);
    // a mover parked on the road
    const mi = near(st, 20, 200), [mx, mz] = st.posAt(mi, 1, 0), mesh = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), MAT.vc); W.group.add(mesh);
    W.movers = [{ mesh, pose: () => ({ x: mx, y: st.Y[mi], z: mz, ry: 0 }), box: { hx: 1.5, hy: 1.5, hz: 1.5 }, msg: 'Hit the test box' }];
    resetRun(); setState('run'); placeCarAt(mi - 40); G.progIdx = mi - 40;
    t = drive(() => st.posAt(Math.min(st.N - 2, c.hint + 7), 1, 0), 15, 12);
    ok('mover: touching it is a crash', t.state !== 'run' && t.msgs.includes('Hit the test box'), t.msgs.join('; '));
    W.movers = null;
  } catch (e) { out.push('ERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1]); }
  STAGES.splice(STAGES.indexOf(def), 1); delete STAGE_BY_ID[def.id]; delete MEDALS[def.id];
  G.sel.stageId = prevSel; newStage(); setState('title');
  return out.join('\n');
};

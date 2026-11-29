// Paste/eval into the game page (after tools/autodrive.js), then: alpineTest() -> report. On a small test stage that is
// never shipped, it checks the alpine plumbing with the real physics: the helicopter drop start, a widened road, a
// halfpipe with an ice floor, the helicopter transport between the two pieces of a drawn map, a ski jump's distance and
// its board, the mountains far from the road, and rivals that fly too.
// the test stage, added to STAGES (alpineTestRemove() takes it out again)
window.alpineTestStage = function () {
  const base = { id: 'alpine-test', name: 'Alpine test', mode: 'rally', biome: 'taiga', seed: 4242, tod: 0, weather: 'clear', blurb: '', maxPlayers: 5,
    gen: { setpieces: ['heliStart', 'flight', 'skiJump'], half: 4.4, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      path: [[0, 40, 60], [0, 0, 60], [0, -100, 52], [0, -200, 46], [0, -300, 42], [0, -420, 38], [0, -520, 36], [40, -600, 34], [140, -640, 32], [260, -650, 32], [340, -650, 32]],
      path2: [[-300, -200, 140], [-300, -240, 139], [-300, -290, 122], [-300, -330, 108], [-300, -380, 92], [-300, -440, 82], [-300, -520, 78], [-300, -580, 78]] } };
  const L1 = (generateStage(base.seed, base.biome, Object.assign({}, base.gen, { at: { flight: {} } })).flyIdx + 1) * DS;
  base.gen.at = {
    wide: [{ s0: 0, s1: 150, half: 28 }, { s0: L1 - 4, s1: L1 - 90, half: 20 }, { s0: L1, s1: L1 + 70, half: 20 }],
    surf: [[0, 'snow'], [200, 'ice'], [440, 'snow']],
    pipe: [{ s0: 220, s1: 420, r: 5, h: 3.2 }],
    heliStart: { s: 14 },
    flight: { T: 15, via: [[200, -400, 120], [-150, -150, 190]] },
    music: [{ x: 0, z: -100, r: 150 }],
    kick: [{ s: L1 + 150, h: 1.2, L: 14 }],
    skiJump: { lip: L1 + 150, board: [-285, -545, 0] },
    mountains: { rise: 0.45, amp: 60 },
  };
  const def = base; STAGES.push(def); STAGE_BY_ID[def.id] = def; MEDALS[def.id] = [60, 70, 84];
  return def;
};
window.alpineTestRemove = function (def) { STAGES.splice(STAGES.indexOf(def), 1); delete STAGE_BY_ID[def.id]; delete MEDALS[def.id]; };
window.alpineTest = function () {
  const out = [], ok = (name, pass, info) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  const def = alpineTestStage();
  G.sel.stageId = def.id; G.sel.race = 'solo'; newStage();
  const st = G.st, c = G.car, W = G.W;
  // the start: hanging under the middle helicopter, still in the countdown, dropped at GO without a crash
  resetRun(); startCountdown();
  const y0 = c.y, gnd = st.heightAt(c.x, c.z, c.hint);
  for (let k = 0; k < 120; k++) physicsStep();
  ok('hangs under its helicopter in the countdown', Math.abs(c.y - y0) < 1e-6 && c.y - gnd > 2.5, `${(c.y - gnd).toFixed(2)} m up`);
  setState('run'); let land = 0; for (let k = 0; k < 360; k++) { physicsStep(); if (c.landed) land = Math.max(land, c.landed); }
  ok('drops at GO and lands softly', G.state === 'run' && c.grounded && land < 9.5, `impact ${land.toFixed(1)}`);
  ok('five helicopters, they climb away', W.heliStart.helis.length === 5);
  // the wide start and the halfpipe
  const [wx, wz] = st.posAt(12, 1, 22); ok('the start funnel is road 22 m out', Math.abs(st.heightAt(wx, wz, 12) - st.Y[12]) < 0.2 && st.edge(12) > 22, `edge ${st.edge(12).toFixed(1)}`);
  const ip = Math.round(320 / DS), [px, pz] = st.posAt(ip, 1, st.half + 5);
  ok('a halfpipe wall rises 3.2 m', Math.abs(st.heightAt(px, pz, ip) - st.Y[ip] - 3.2) < 0.15, (st.heightAt(px, pz, ip) - st.Y[ip]).toFixed(2));
  placeCarAt(ip - 20); c.yaw += 0.35; c.vx = Math.sin(c.yaw) * 16; c.vz = Math.cos(c.yaw) * 16; G.state = 'run';
  let up = 0; for (let k = 0; k < 240; k++) { G.input = { up: true, thrAbs: 0.4 }; physicsStep(); if (c.prog) up = Math.max(up, c.y - c.prog.y); }
  ok('a car rides up the wall and stays on its wheels', G.state === 'run' && up > 1, `${up.toFixed(1)} m up, ${c.surface}`);
  ok('the halfpipe floor is ice', SURF_IDX[st.surf[ip]] === 'ice');
  // the mountains: far from the road the ground climbs
  const far = st.terrainAt(250, -250) - st.Y[st.nearestIdx(250, -250, 30)]; ok('mountains far from the road', far > 20, `${far.toFixed(0)} m above the nearest road at 250,-250`);
  // a full drive: the scripted driver into a cage, flown up, down the ski jump, measured, to the finish
  let flewAt = null, maxUp = 0;
  const r = autoDrive({ stage: def.id, car: 'cuneo', maxT: 200, onStep: () => { if (G.fly && flewAt == null) flewAt = G.runTime; if (G.fly) maxUp = Math.max(maxUp, c.y - st.terrainAt(c.x, c.z)); } });
  ok('drives into a cage and is flown 15 s', flewAt != null && G.flown && maxUp > 15, `at ${flewAt && flewAt.toFixed(1)} s, ${maxUp.toFixed(0)} m above the ground`);
  ok('finishes after the flight', r.state === 'finish', `${r.time} s`);
  skiJumpStep();
  ok('the ski jump is measured and on the board', G.jumpDist > 5 && W.skiBoard && W.skiBoard.key && W.skiBoard.key.includes('"d"'), G.jumpDist && G.jumpDist.toFixed(1) + ' m');
  // rivals fly too
  G.sel.race = 'rivals'; newStage();
  const r2 = autoDrive({ stage: def.id, car: 'cuneo', maxT: 260 });
  let t = 0; while (t++ < 120 * 120 && RIV.list.some(q => !q.finished)) { G.runTime += DT; rivalsStep(); }
  ok('four rivals, all flown and finished', RIV.list.length === 4 && RIV.list.every(q => q.flown && q.finished), RIV.list.map(q => (q.flown ? 'F' : '-') + (q.finished ? q.time.toFixed(0) : 'x')).join(' '));
  G.sel.race = 'solo';
  alpineTestRemove(def);
  G.sel.stageId = STAGES[0].id; newStage();
  return out.join('\n');
};

/* ============================================================
   Lab experiment "models": real 3D models (src/m_models.js, built by tools/glb2qg.js from models/) in place of the
   game's hand-coded trees, bushes and rocks, on the stages listed in MDL.STAGES (Autumn Ford for now). Only in the Lab
   tab, only while this experiment is on; the normal game builds exactly as before.
   - Same layout: the game's own builders still run (addTree, addBush, addRock in c_world), so every random number,
     collider, gap and count is as it was; what they draw goes into a sink that is thrown away (MDL.sink, through getB),
     and a model is drawn in its place, into the same chunk batches (no extra draw calls). Only the look changes.
   - Detail by distance from the road (MDL.LOD, metres from its edge): the camera sees about 30-40 m either side, so the
     trees by the road get the finest level and those beyond 40 m the coarsest.
   - Colours: each model's materials take the biome's own colours by role (leaves, trunk, rock, moss: MDL.ROLE), so a model
     sits in a stage's palette and light; a material with no role keeps the model's colour (birch bark, berries).
   - The models' own choices (which model, its size and turn) use their own random numbers (MDL.rng), never the stage's.
   Into the game: drop LAB.add and the LAB.on check in c_world (or turn it into a biome setting), credit Quaternius in
   Settings. Thrown away: delete this file, src/m_models.js, models/, tools/glb2qg.js and their lines in build.sh.
   ============================================================ */
const MDL = {
  STAGES: ['autumn-ford'],
  LOD: [18, 38], // metres from the road's edge where the next coarser level starts
  // which models stand in for what, with weights, and how tall (m, at the game's scale 1) or wide they are drawn
  SETS: {
    vale: {
      decid: [['CommonTree_Autumn_1', 3], ['CommonTree_Autumn_2', 3], ['CommonTree_Autumn_3', 3], ['CommonTree_Autumn_4', 3], ['CommonTree_Autumn_5', 3],
        ['BirchTree_Autumn_1', 2], ['BirchTree_Autumn_2', 2], ['BirchTree_Autumn_3', 2], ['Willow_Autumn_1', 1.5], ['Willow_Autumn_2', 1.5]],
      pine: [['PineTree_1', 2], ['PineTree_2', 2], ['PineTree_3', 2], ['PineTree_Autumn_1', 1.5], ['PineTree_Autumn_2', 1.5]],
      bush: [['Bush_1', 3], ['Bush_2', 3], ['BushBerries_1', 1], ['BushBerries_2', 1]],
      rock: [['Rock_Moss_1', 2], ['Rock_Moss_2', 2], ['Rock_Moss_4', 2], ['Rock_Moss_6', 2], ['Rock_1', 1], ['Rock_2', 1], ['Rock_5', 1]],
      clutter: [['TreeStump_Moss', 1], ['WoodLog_Moss', 1]], // in place of some of the small loose stones
      pineShare: 0.18, clutterShare: 0.2,
      size: { decid: 5.4, pine: 6.0, bush: 1.9, rock: 2.1, clutter: 1.6 }, // decid, pine: height; the rest: width
    },
  },
  // material name -> the biome colour it takes (a list picks one per model drawn); bright: a lighter shade of it
  ROLE: {
    Orange: 'tree', LightOrange: ['tree', 1.14], Green: 'leaf', DarkGreen: ['leaf', 0.8], Wood: 'trunk', Rock: 'rock',
  },
  cache: new Map(),
  // a model's detail level as prototypes for Batch.add (one per part: positions in model units, every triangle its own)
  get(name, li) {
    const key = name + '/' + li; let m = this.cache.get(key); if (m) return m;
    const d = MODELS[name], b = d.box, ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    const dec = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let k = 0; k < u.length; k++) u[k] = bin.charCodeAt(k); return new T(u.buffer); };
    m = {
      box: b, w: Math.max(ext[0], ext[2]), h: ext[1], parts: d.parts.map(p => {
        const [vs, is] = p.lods[Math.min(li, p.lods.length - 1)], V = dec(vs, Int16Array), I = dec(is, Uint16Array), a = new Float32Array(I.length * 3);
        for (let k = 0; k < I.length; k++) for (let c = 0; c < 3; c++) a[k * 3 + c] = b[c] + (V[I[k] * 3 + c] + 32768) / 65535 * ext[c];
        return { mat: p.mat, c: new THREE.Color(p.c), proto: { attributes: { position: { array: a } } } };
      }),
    };
    this.cache.set(key, m); return m;
  },
  sink: null,
  // c_world asks this once per stage built: the dresser for this stage, or null (not in the lab, not switched on, not a
  // stage of its own, or no models for its biome)
  dress(st, ctx) {
    const set = st.def && this.STAGES.includes(st.def.id) && this.SETS[ctx.B.key]; if (!set || typeof MODELS === 'undefined') return null;
    const { B, getB, gy, half } = ctx, R = rngTools(mulberry32((st.def.seed || 1) * 7919 + 17));
    this.sink = this.sink || new Batch();
    const pick = (list) => { let t = 0; for (const e of list) t += e[1]; let r = R.f() * t; for (const e of list) if ((r -= e[1]) <= 0) return e[0]; return list[0][0]; };
    const lod = (x, z) => { const d = st.roadDist(x, z) - half; return d < this.LOD[0] ? 0 : d < this.LOD[1] ? 1 : 2; };
    const pal = { tree: B.tree, leaf: B.bush, trunk: [B.trunk], rock: B.rock };
    const tmp = new THREE.Color();
    // one model drawn: k its scale, sy a squash of its height, its colours by role, a small shade per model
    const put = (name, x, z, k, sy, kind) => {
      const m = this.get(name, lod(x, z)), y = gy(x, z) - 0.12, b = getB(x, z), ry = R.f() * TAU, shade = R.range(0.94, 1.06);
      const chosen = {}; // one pick of a role's palette per model, so a crown is one colour
      const leafRole = kind === 'pine' ? B.cypress : null;
      for (const p of m.parts) {
        let role = this.ROLE[p.mat], mul = 1; if (Array.isArray(role)) { mul = role[1]; role = role[0]; }
        if (role === 'leaf' && leafRole && /Tree/.test(name)) role = 'pineLeaf';
        const list = role === 'pineLeaf' ? leafRole : role && pal[role];
        if (list) { if (!chosen[role]) chosen[role] = R.pick(list); tmp.set(chosen[role]).multiplyScalar(mul * shade); }
        else tmp.copy(p.c).multiplyScalar(shade);
        b.add(p.proto, mkMat(x, y, z, ry, k, k * sy, k), tmp, 0.03, R.f);
      }
      return m;
    };
    const scaleTo = (name, size, by) => { const m = this.get(name, 0); return size / Math.max(1e-3, by === 'h' ? m.h : m.w); };
    // the game's own builder runs into the sink (same random numbers, colliders, counts), then the model is drawn
    const quiet = (f) => { ctx.setSink(this.sink); try { f(); } finally { ctx.setSink(null); this.sink.p.length = 0; this.sink.c.length = 0; } };
    return {
      tree(orig, x, z, s, kind) {
        if (kind && kind !== 'pine' && kind !== 'decid' && kind !== B.treeKind) { orig(); return true; } // a kind it has no models for (a palm): the game's own
        quiet(orig);
        const pine = kind === 'pine' || R.chance(set.pineShare), nm = pick(pine ? set.pine : set.decid);
        put(nm, x, z, scaleTo(nm, (pine ? set.size.pine : set.size.decid) * s * R.range(0.88, 1.12), 'h'), 1, pine ? 'pine' : 'decid');
        return true;
      },
      bush(orig, x, z, s) { quiet(orig); const nm = pick(set.bush); put(nm, x, z, scaleTo(nm, set.size.bush * s * R.range(0.85, 1.15), 'w'), R.range(0.8, 1.05)); return true; },
      rock(orig, x, z, s, solid) {
        quiet(orig);
        if (!solid && R.chance(set.clutterShare)) { const nm = pick(set.clutter); put(nm, x, z, scaleTo(nm, set.size.clutter * R.range(0.8, 1.2), 'w'), 1); return true; }
        const nm = pick(set.rock); put(nm, x, z, scaleTo(nm, set.size.rock * s * R.range(0.9, 1.25), 'w'), R.range(0.7, 1.0)); return true;
      },
    };
  },
};
LAB.add({
  id: 'models', name: '3D models on Autumn Ford',
  desc: 'Trees, bushes and rocks from free CC0 model packs (Quaternius) instead of the hand-coded ones. Same layout, only the look changes.',
});

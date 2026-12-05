// 3D models into the game: reads the GLB files listed in models/models.json and writes src/m_models.js (MODELS), which
// build.sh puts into the page like any other source. The page loads no files of its own (one HTML file; its security
// headers allow scripts from the three.js path only), so the models go in as data, simplified to a few detail levels.
//
//   cd /tmp && npm i --no-save meshoptimizer@1.3.0   (once; the simplifier, MIT; any folder Node finds it from)
//   NODE_PATH=/tmp/node_modules node tools/glb2qg.js
//
// Only someone adding or changing a model runs this: src/m_models.js is committed, so building and CI need nothing.
//
// models/models.json:
//   { "lods": { "<group>": [tris, tris, ...] },                      the triangle budget of each detail level, finest first
//     "models": { "<name>": { "file": "<path under models/>", "lod": "<group>" } } }
// Every GLB node's transform is applied (Quaternius exports a turned root and a 100x child), the model is set on y = 0
// (its lowest point) with x and z where its author put them (a tree's trunk at the origin), and each material's base
// colour becomes a hex colour in the page's own space (glTF colours are linear: converted to sRGB, as the game's own
// colours are written). Each material is a part: its triangles, welded and simplified to its share of every level's
// budget, vertices quantised to 16 bits over the model's box. Textures are not read: models with flat material colours
// only (Quaternius; KayKit and Kenney colour by a texture atlas and need a sampler here first).
//
// MODELS.<name> = { box: [x0, y0, z0, x1, y1, z1], tris: [per level], parts: [{ mat, c: '#rrggbb', lods: [[verts, index]] }] }
//   verts: base64 Int16 x, y, z over box; index: base64 Uint16 triangles. Decoded by src/x_models.js (MDL.get).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'models'), OUT = path.join(ROOT, 'src', 'm_models.js');

let MS;
try { MS = require('meshoptimizer').MeshoptSimplifier; } catch (e) {
  console.error('needs meshoptimizer: cd /tmp && npm i --no-save meshoptimizer@1.3.0, then NODE_PATH=/tmp/node_modules node tools/glb2qg.js');
  process.exit(1);
}

// ---------- GLB reading ----------
function readGLB(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(file + ': not a GLB');
  let o = 12, json = null, bin = null;
  while (o < b.length) {
    const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4), data = b.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8')); else if (type === 0x004e4942) bin = data;
    o += 8 + len;
  }
  return { json, bin };
}
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function accessor(g, i) {
  const a = g.json.accessors[i], v = g.json.bufferViews[a.bufferView], [T, bytes] = COMP[a.componentType], n = SIZE[a.type];
  const stride = v.byteStride || bytes * n, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * n);
  const dv = new DataView(g.bin.buffer, g.bin.byteOffset, g.bin.byteLength);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](base + k * stride + c * bytes, true);
  return out;
}
// 4x4 column-major, as glTF writes them
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
function nodeMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1];
}
const srgb = (c) => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
const hex = (rgb) => '#' + rgb.slice(0, 3).map(c => Math.round(Math.min(1, Math.max(0, srgb(c))) * 255).toString(16).padStart(2, '0')).join('');

// every primitive of every mesh in the default scene, in model space, grouped by material
function parts(g) {
  const by = new Map(), J = g.json;
  const visit = (ni, parent) => {
    const n = J.nodes[ni], m = mul(parent, nodeMatrix(n));
    if (n.mesh != null) for (const pr of J.meshes[n.mesh].primitives) {
      if (pr.mode != null && pr.mode !== 4) continue; // triangles only
      const P = accessor(g, pr.attributes.POSITION), nv = P.length / 3;
      const I = pr.indices != null ? accessor(g, pr.indices) : Float64Array.from({ length: nv }, (_, k) => k);
      const mat = pr.material != null ? J.materials[pr.material] : { name: 'Default' };
      const name = mat.name || 'mat' + pr.material, c = hex(((mat.pbrMetallicRoughness || {}).baseColorFactor) || [0.8, 0.8, 0.8, 1]);
      let q = by.get(name); if (!q) { q = { mat: name, c, pos: [], idx: [] }; by.set(name, q); }
      const off = q.pos.length / 3, det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
      for (let k = 0; k < nv; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; q.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); }
      for (let k = 0; k < I.length; k += 3) det < 0 ? q.idx.push(off + I[k], off + I[k + 2], off + I[k + 1]) : q.idx.push(off + I[k], off + I[k + 1], off + I[k + 2]);
    }
    for (const c of n.children || []) visit(c, m);
  };
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of J.scenes[J.scene || 0].nodes) visit(r, I4);
  return [...by.values()];
}

// ---------- simplifying ----------
// weld equal positions (a flat-shaded export splits every face's corners for its normals; the game draws flat faces anyway)
function weld(p) {
  const key = new Map(), pos = [], remap = new Uint32Array(p.pos.length / 3);
  for (let k = 0; k < remap.length; k++) {
    const x = p.pos[k * 3], y = p.pos[k * 3 + 1], z = p.pos[k * 3 + 2], s = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
    let v = key.get(s); if (v == null) { v = pos.length / 3; key.set(s, v); pos.push(x, y, z); } remap[k] = v;
  }
  const idx = []; for (let k = 0; k < p.idx.length; k += 3) { const a = remap[p.idx[k]], b = remap[p.idx[k + 1]], c = remap[p.idx[k + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
function simplify(w, tris) {
  const n = w.idx.length / 3; if (tris >= n) return w.idx;
  // edge collapses first; still too fine: allow more error and drop small pieces (berries, leaves); then clusters
  const ok = (o) => o.length / 3 <= tris * 1.25;
  let out = MS.simplify(w.idx, w.pos, 3, tris * 3, 0.08, [])[0]; if (ok(out)) return out;
  out = MS.simplify(w.idx, w.pos, 3, tris * 3, 0.25, ['Prune'])[0]; if (ok(out)) return out;
  for (const e of [0.1, 0.2, 0.4, 0.8]) { const s = MS.simplifySloppy(w.idx, w.pos, 3, null, tris * 3, e)[0]; if (s.length >= 3 && s.length < out.length) out = s; if (ok(out)) break; }
  return out;
}

// ---------- writing ----------
const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
function convert(name, def, lods) {
  const g = readGLB(path.join(DIR, def.file)), ps = parts(g).filter(p => p.idx.length);
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of ps) for (let k = 0; k < p.pos.length; k += 3) for (let c = 0; c < 3; c++) { box[c] = Math.min(box[c], p.pos[k + c]); box[c + 3] = Math.max(box[c + 3], p.pos[k + c]); }
  const y0 = box[1]; for (const p of ps) for (let k = 1; k < p.pos.length; k += 3) p.pos[k] -= y0; box[1] = 0; box[4] -= y0; // on the ground
  const ws = ps.map(weld), total = ws.reduce((s, w) => s + w.idx.length / 3, 0), tris = lods.map(() => 0);
  const ext = [0, 1, 2].map(c => Math.max(1e-6, box[c + 3] - box[c]));
  const out = ps.map((p, j) => {
    const w = ws[j], share = w.idx.length / 3 / total;
    return {
      mat: p.mat, c: p.c, lods: lods.map((L, li) => {
        const idx = simplify(w, Math.max(8, Math.round(L * share))), used = new Map(), v = [], I = new Uint16Array(idx.length);
        for (let k = 0; k < idx.length; k++) {
          let u = used.get(idx[k]);
          if (u == null) { u = v.length / 3; used.set(idx[k], u); for (let c = 0; c < 3; c++) v.push(Math.round((w.pos[idx[k] * 3 + c] - box[c]) / ext[c] * 65535) - 32768); }
          I[k] = u;
        }
        if (v.length / 3 > 65535) throw new Error(name + ': too many vertices for 16-bit indices');
        tris[li] += idx.length / 3;
        return [b64(Int16Array.from(v)), b64(I)];
      }),
    };
  });
  return { box: box.map(x => +x.toFixed(4)), tris, src: total, parts: out };
}

const man = JSON.parse(fs.readFileSync(path.join(DIR, 'models.json'), 'utf8'));
MS.ready.then(() => {
  const M = {};
  for (const [name, def] of Object.entries(man.models)) {
    const lods = man.lods[def.lod]; if (!lods) throw new Error(name + ': no lod group ' + def.lod);
    M[name] = convert(name, def, lods);
    console.log(name.padEnd(24), String(M[name].src).padStart(5), '->', M[name].tris.join(' / '), 'tris');
  }
  for (const m of Object.values(M)) delete m.src;
  const js = '/* ============================================================\n   3D models (MODELS), generated by tools/glb2qg.js from models/ (models.json lists them; models/README.md says where\n   they come from). Do not edit: change models/ and run the tool. Decoded by src/x_models.js.\n   ============================================================ */\nconst MODELS = ' + JSON.stringify(M) + ';\n';
  fs.writeFileSync(OUT, js);
  console.log('wrote', path.relative(ROOT, OUT), (js.length / 1024).toFixed(0), 'KB');
});

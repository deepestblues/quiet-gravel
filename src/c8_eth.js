/* ============================================================
   The ETH main building (Semper's Hauptgebäude with Gull's dome), modelled for the Rämistrasse map. buildETH()
   returns a group in its own frame: x across the building (the west front, facing the Polyterrasse, at -x), z along it.
   Wings round two courtyards with a middle wing; the west front recessed between two end pavilions, so the rotunda
   stands at the back of a forecourt; the rotunda's rusticated arcade, balcony and giant columns; the drum with its
   arched windows, the brown tiled dome and the columned lantern. Facades are painted canvases (window bays,
   rustication, cornices, pilasters) repeated along the walls; roofs are brown tiled hips with skylights.
   ============================================================ */
const ETH = { L: 150, W: 116, wing: 18, eave: 21, ridge: 7, recess: 16, pav: 36, rot: { r: 15, base: 8, colTop: 20 }, drum: { r: 13.5, h: 7 }, dome: { r: 13.8, h: 15.5 } };
const _ethTex = {};
function ethTex(kind) {
  if (_ethTex[kind]) return _ethTex[kind];
  const key0 = kind;
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), op = kind === 'opera', sand = op ? '#ece4d4' : '#d0c2a4', sandD = op ? '#ddd2bc' : '#bcab8b', sandL = op ? '#f7f2e8' : '#e2d7bf', glass = '#4c565f', frame = op ? '#fbf7ef' : '#ebe0c8';
  if (op) kind = 'pav';
  const rect = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  const arch = (cx, top, w, h, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx - w / 2, top + h); x.lineTo(cx - w / 2, top + w / 2); x.arc(cx, top + w / 2, w / 2, Math.PI, 0); x.lineTo(cx + w / 2, top + h); x.closePath(); x.fill(); };
  if (kind === 'bay' || kind === 'pav') {
    // one window bay of a wing, 5 m wide, eaves 21 m: rusticated ground floor with an arched window, a string course,
    // three storeys of framed windows (the first with a cornice over it), the main cornice; pav: giant pilasters
    const S = 48; cv.width = 5 * S; cv.height = 21 * S; const Y = (m) => cv.height - m * S, X = (m) => m * S;
    rect(sand, 0, 0, cv.width, cv.height);
    rect(sandD, 0, Y(6), cv.width, 6 * S); for (let m = 0.6; m < 6; m += 0.6) rect('#b39c76', 0, Y(m), cv.width, 3); for (let k = 0; k < 10; k++) rect('#b39c76', ((k % 2) ? X(1.25) : 0) + X(k % 2 ? 0 : 2.5), Y(0.6 * (k + 1)), 2, 0.6 * S);
    arch(X(2.5), Y(5.3), X(2.2), 4.1 * S, frame); arch(X(2.5), Y(5.15), X(1.9), 3.95 * S, glass); rect(sandL, X(2.35), Y(5.45), X(0.3), 0.45 * S);
    rect(sandL, 0, Y(6.5), cv.width, 0.5 * S); rect('#a89070', 0, Y(6.0), cv.width, 3);
    for (const [y0, h, w, cor] of [[7.3, 3.4, 2.0, true], [11.8, 3.0, 1.9, false], [16.2, 2.4, 1.7, false]]) {
      rect(frame, X(2.5 - w / 2 - 0.18), Y(y0 + h + 0.18), X(w + 0.36), (h + 0.36) * S); rect(glass, X(2.5 - w / 2), Y(y0 + h), X(w), h * S);
      rect('#e6dcc4', X(2.5 - 0.04), Y(y0 + h), X(0.08), h * S); rect('#e6dcc4', X(2.5 - w / 2), Y(y0 + h * 0.62), X(w), 4); // the cross of the window
      if (cor) { rect(sandL, X(2.5 - w / 2 - 0.4), Y(y0 + h + 0.75), X(w + 0.8), 0.32 * S); rect('#a89070', X(2.5 - w / 2 - 0.4), Y(y0 + h + 0.43), X(w + 0.8), 3); }
      rect(sandL, X(2.5 - w / 2 - 0.3), Y(y0 - 0.05), X(w + 0.6), 0.25 * S); // sill
    }
    rect(sandL, 0, Y(21), cv.width, 1.4 * S); rect('#a89070', 0, Y(19.6), cv.width, 0.18 * S); for (let k = 0; k < 10; k++) rect('#efe4cc', X(k * 0.5 + 0.1), Y(19.6), X(0.25), 0.25 * S); // cornice, dentils
    if (kind === 'pav') for (const px of [0, 5]) { rect(sandL, X(px) - X(0.45), Y(19.4), X(0.9), 12.4 * S); rect('#c8b48e', X(px) + X(0.3), Y(19.4), X(0.15), 12.4 * S); rect(frame, X(px) - X(0.6), Y(19.6), X(1.2), 0.5 * S); }
    else for (const px of [0, 5]) rect('#cdb994', X(px) - X(0.2), Y(19.4), X(0.4), 12.4 * S);
  } else if (kind === 'wall') {
    // the rotunda's wall behind its columns: tall windows between pilasters, 3 m bays
    const S = 48; cv.width = 3 * S; cv.height = 12 * S; const Y = (m) => cv.height - m * S, X = (m) => m * S;
    rect('#cdb994', 0, 0, cv.width, cv.height); rect(frame, X(0.7), Y(10.4), X(1.6), 8.6 * S); rect(glass, X(0.85), Y(10.2), X(1.3), 3.8 * S); rect(glass, X(0.85), Y(5.8), X(1.3), 3.8 * S); rect('#e6dcc4', X(0.7), Y(6.1), X(1.6), 0.3 * S);
  } else if (kind === 'base') {
    // the rotunda's rusticated ground floor with its arches: 6 m bays, the doors dark wood
    const S = 40; cv.width = 6 * S; cv.height = 8 * S; const Y = (m) => cv.height - m * S, X = (m) => m * S;
    rect('#c2ab84', 0, 0, cv.width, cv.height); for (let m = 0.7; m < 8; m += 0.7) rect('#a8916c', 0, Y(m), cv.width, 3);
    arch(X(3), Y(7.2), X(3.6), 7.2 * S, '#e4d6b8'); arch(X(3), Y(6.9), X(3.0), 6.9 * S, '#6a4a34'); rect('#5a3c28', X(3) - 2, Y(5), 4, 5 * S);
  } else if (kind === 'drum') {
    // the drum: an arched window in each bay between pilasters
    const S = 32; cv.width = 5.3 * S; cv.height = 7 * S; const Y = (m) => cv.height - m * S, X = (m) => m * S;
    rect(sand, 0, 0, cv.width, cv.height); for (const px of [0, 5.3]) rect(sandL, X(px) - X(0.35), 0, X(0.7), cv.height);
    arch(X(2.65), Y(6.0), X(2.3), 5.0 * S, frame); arch(X(2.65), Y(5.8), X(1.9), 4.7 * S, glass); rect(sandL, 0, Y(7), cv.width, 0.5 * S); rect('#a89070', 0, Y(1.0), cv.width, 0.3 * S);
  } else if (kind === 'dome' || kind === 'roof') {
    // tiles in courses, a little light and shade
    const S = 16; cv.width = 8 * S; cv.height = 8 * S; const base = kind === 'dome' ? '#6c5243' : '#82634f';
    rect(base, 0, 0, cv.width, cv.height); for (let r = 0; r < 16; r++) { rect(r % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.05)', 0, r * 8, cv.width, 8); rect('rgba(0,0,0,0.18)', 0, r * 8 + 7, cv.width, 1); for (let k = 0; k < 8; k++) rect('rgba(0,0,0,0.10)', k * 16 + (r % 2) * 8, r * 8, 1, 8); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; _ethTex[op ? 'opera' : kind] = t; return t;
}
// one material per texture (its repeats go into each piece's uvs) and per colour, so ethMerge makes one mesh of each
function ethMats() {
  const mats = {};
  const mat = (kind, rep) => { if (!mats[kind]) { const t = ethTex(kind).clone(); t.needsUpdate = true; mats[kind] = new THREE.MeshLambertMaterial({ map: t }); } return { m: mats[kind], rep: rep || [1, 1] }; };
  const plain = (hex) => mats[hex] || (mats[hex] = new THREE.MeshLambertMaterial({ color: hex }));
  return { mat, plain };
}
function ethMesh(g, geo, m, x, y, z, ry) {
  if (m.rep) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * m.rep[0], uv.getY(i) * m.rep[1]); m = m.m; }
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
// all of a group's pieces merged into one mesh per material (a hundred draw calls become a dozen)
function ethMerge(g) {
  g.updateMatrixWorld(true); const by = new Map(), out = new THREE.Group();
  for (const o of g.children) { if (!o.isMesh) continue; const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(geo); o.geometry.dispose(); }
  for (const [m, geos] of by) {
    const mg = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { // a piece without uvs (the pediment) gets zeros
      let len = 0; for (const q of geos) len += q.attributes.position.count * n; const arr = new Float32Array(len); let off = 0;
      for (const q of geos) { if (q.attributes[name]) arr.set(q.attributes[name].array, off); off += q.attributes.position.count * n; } mg.setAttribute(name, new THREE.BufferAttribute(arr, n)); }
    mg.computeBoundingSphere(); const o = new THREE.Mesh(mg, m); o.castShadow = o.receiveShadow = true; out.add(o);
  }
  return out;
}
function buildETH() {
  const g = new THREE.Group(), E = ETH, { mat, plain } = ethMats();
  const mesh = (geo, m, x = 0, y = 0, z = 0, ry = 0) => ethMesh(g, geo, m, x, y, z, ry);
  const colliders = [];
  // a wall from a to b (x, z), facing out along (nx, nz), textured with whole bays
  const wall = (ax, az, bx, bz, kind, nx, nz, h = E.eave) => {
    const L = Math.hypot(bx - ax, bz - az), bays = Math.max(1, Math.round(L / 5));
    return mesh(new THREE.PlaneGeometry(L, h), mat(kind, [bays, 1]), (ax + bx) / 2, h / 2, (az + bz) / 2, Math.atan2(nx, nz));
  };
  // a wing: a block with its facades, a hipped roof of tiles with skylights
  const wing = (x0, z0, x1, z1, kinds = {}) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    wall(x0, z1, x0, z0, kinds.w || 'bay', -1, 0); wall(x1, z0, x1, z1, kinds.e || 'bay', 1, 0); wall(x0, z0, x1, z0, kinds.n || 'bay', 0, -1); wall(x1, z1, x0, z1, kinds.s || 'bay', 0, 1);
    // the roof: a hip over the block (ridge along its long side)
    const along = d >= w, rw = (along ? w : d) + 1.6, rl = (along ? d : w) + 1.6, rg = new THREE.BufferGeometry();
    const r = [-.5, 0, .5, .5, 0, .5, 0, 1, .5, .5, 0, -.5, -.5, 0, -.5, 0, 1, -.5, -.5, 0, -.5, -.5, 0, .5, 0, 1, .5, -.5, 0, -.5, 0, 1, .5, 0, 1, -.5, .5, 0, .5, .5, 0, -.5, 0, 1, -.5, .5, 0, .5, 0, 1, -.5, 0, 1, .5];
    // hip ends: pull the ridge in from the ends by half the width
    const k = Math.min(0.5, (rw / 2) / rl), pos = r.slice(); for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] === 1) pos[i + 2] = pos[i + 2] > 0 ? 0.5 - k : -0.5 + k;
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * rw / 4, (pos[i + 2] + pos[i + 1]) * rl / 4); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals();
    const ro = mesh(rg, mat('roof'), cx, E.eave, cz, along ? 0 : Math.PI / 2); ro.scale.set(rw, E.ridge, rl);
    // a flat top inside the walls under the roof's eaves (no gaps seen from above)
    mesh(new THREE.BoxGeometry(w, 0.4, d), plain('#82634f'), cx, E.eave - 0.2, cz);
    // skylights in rows on the slopes
    for (let s = -1; s <= 1; s += 2) for (let q = -rl / 2 + 6; q < rl / 2 - 6; q += 6.5) { const sx = along ? cx + s * rw * 0.2 : cx + q, sz = along ? cz + q : cz + s * rw * 0.2; mesh(new THREE.BoxGeometry(along ? 0.9 : 1.4, 0.5, along ? 1.4 : 0.9), plain('#e8e2d4'), sx, E.eave + E.ridge * 0.42, sz); }
    colliders.push({ x: cx, z: cz, hx: w / 2, hz: d / 2 });
  };
  const L2 = E.L / 2, W2 = E.W / 2, wg = E.wing, rec = E.recess, pv = E.pav;
  // the ring of wings and the middle wing; the west front recessed between its end pavilions
  wing(-W2, -L2, -W2 + wg, -L2 + pv, { w: 'pav', n: 'pav' }); wing(-W2, L2 - pv, -W2 + wg, L2, { w: 'pav', s: 'pav' });   // the end pavilions
  wing(-W2 + rec, -L2 + pv, -W2 + rec + wg, L2 - pv);                                                                  // the recessed front
  wing(-W2 + wg, -L2, W2, -L2 + wg); wing(-W2 + wg, L2 - wg, W2, L2); wing(W2 - wg, -L2 + wg, W2, L2 - wg);          // north, south, east
  wing(-W2 + rec + wg, -12, W2 - wg, 12);                                                                              // the middle wing
  // the forecourt between the pavilions: paved in big triangles, a low wall with a hedge round its open side
  { const cvs = document.createElement('canvas'); cvs.width = cvs.height = 256; const q = cvs.getContext('2d'); q.fillStyle = '#cfc5b2'; q.fillRect(0, 0, 256, 256); q.strokeStyle = '#b8ad98'; q.lineWidth = 3; q.beginPath(); q.moveTo(0, 0); q.lineTo(256, 256); q.moveTo(256, 0); q.lineTo(0, 256); q.rect(0, 0, 256, 256); q.stroke();
    const t = new THREE.CanvasTexture(cvs); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 6); const pg = new THREE.PlaneGeometry(E.recess + 14, E.L - 2 * E.pav); pg.rotateX(-Math.PI / 2);
    mesh(pg, new THREE.MeshLambertMaterial({ map: t }), -E.W / 2 + E.recess / 2 - 7, 0.06, 0); }
  // the rotunda: a half drum on the recessed front, rusticated arcade, balcony, giant columns, entablature, attic
  const R = E.rot, cx = -W2 + rec, half = (r, h, segs = 24) => new THREE.CylinderGeometry(r, r, h, segs, 1, false, Math.PI, Math.PI);
  { const b = half(R.r, R.base); const o = mesh(b, mat('base', [5, 1]), cx, R.base / 2, 0); }
  mesh(half(R.r + 1.2, 0.6), plain('#e4d6b8'), cx, R.base + 0.3, 0);                                                     // the balcony
  for (let k = 0; k <= 16; k++) { const a = Math.PI + Math.PI * k / 16; mesh(new THREE.BoxGeometry(0.25, 1.0, 0.25), plain('#efe4cc'), cx + Math.sin(a) * (R.r + 1.0), R.base + 1.1, Math.cos(a) * (R.r + 1.0)); }
  mesh(half(R.r - 2, R.colTop - R.base), mat('wall', [10, 1]), cx, (R.base + R.colTop) / 2, 0);                         // the wall behind the columns
  for (let k = 0; k <= 12; k++) { const a = Math.PI + Math.PI * k / 12; mesh(new THREE.CylinderGeometry(0.75, 0.85, R.colTop - R.base - 1.2, 10), plain('#e6dbc2'), cx + Math.sin(a) * R.r, (R.base + R.colTop) / 2 + 0.2, Math.cos(a) * R.r); mesh(new THREE.BoxGeometry(1.9, 0.5, 1.9), plain('#efe4cc'), cx + Math.sin(a) * R.r, R.colTop - 0.6, Math.cos(a) * R.r); }
  mesh(half(R.r + 0.9, 1.8), plain('#e4d6b8'), cx, R.colTop + 0.9, 0); mesh(half(R.r + 1.3, 0.5), plain('#d6c6a4'), cx, R.colTop + 2.0, 0);      // entablature, cornice
  mesh(half(R.r - 0.5, 2.6), plain('#d6c4a0'), cx, R.colTop + 3.5, 0);                                                    // attic
  // the drum, its cornice, the dome and the lantern, centred over the rotunda
  const Dm = E.drum, y0 = E.eave + 2.5;
  mesh(new THREE.CylinderGeometry(Dm.r + 0.8, Dm.r + 0.8, 2.5, 32), plain('#d6c4a0'), cx, E.eave + 1.25, 0);
  mesh(new THREE.CylinderGeometry(Dm.r, Dm.r, Dm.h, 32, 1, true), mat('drum', [16, 1]), cx, y0 + Dm.h / 2, 0);
  mesh(new THREE.CylinderGeometry(Dm.r + 0.9, Dm.r + 0.7, 1.0, 32), plain('#e4d6b8'), cx, y0 + Dm.h + 0.5, 0);
  { const dg = new THREE.SphereGeometry(E.dome.r, 32, 14, 0, TAU, 0, Math.PI / 2); const o = mesh(dg, mat('dome', [10, 4]), cx, y0 + Dm.h + 1, 0); o.scale.y = E.dome.h / E.dome.r; }
  const ly = y0 + Dm.h + 1 + E.dome.h - 0.5;
  mesh(new THREE.CylinderGeometry(3.6, 3.9, 1.0, 16), plain('#e2d7bf'), cx, ly + 0.5, 0);
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.4, 6), plain('#efe4cc'), cx + Math.sin(a) * 2.9, ly + 3.2, Math.cos(a) * 2.9); }
  mesh(new THREE.CylinderGeometry(2.3, 2.3, 4.4, 16), plain('#4a525a'), cx, ly + 3.2, 0);
  mesh(new THREE.CylinderGeometry(3.5, 3.4, 0.7, 16), plain('#e2d7bf'), cx, ly + 5.75, 0);
  { const cp = new THREE.SphereGeometry(3.0, 16, 6, 0, TAU, 0, Math.PI / 2); const o = mesh(cp, plain('#7f9486'), cx, ly + 6.1, 0); o.scale.y = 0.75; }
  mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.0, 8), plain('#7f9486'), cx, ly + 8.6, 0); mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6), plain('#3a3836'), cx, ly + 10.2, 0);
  colliders.push({ x: cx - R.r / 2, z: 0, hx: R.r / 2, hz: R.r });
  return { group: ethMerge(g), colliders };
}

/* The opera house (Zürich's Opernhaus, on Sechseläutenplatz): a cream neo-baroque block with pilasters, a green copper
   mansard, the stage house rising behind, and the front: a podium of steps, a two-storey portico of paired columns,
   its pediment, a balustrade with statues. buildOpera() returns a group facing -x (the front), w across z, d along x. */
function buildOpera(w = 44, d = 30) {
  const g = new THREE.Group(), E = ethMats(), mat = (kind, rep) => E.mat(kind, [rep, 1]), plain = E.plain;
  const mesh = (geo, m, x = 0, y = 0, z = 0, ry = 0) => ethMesh(g, geo, m, x, y, z, ry);
  const H = 19, wall = (x, z, L, nx, nz, h = H) => mesh(new THREE.PlaneGeometry(L, h), mat('opera', Math.max(1, Math.round(L / 5))), x, h / 2, z, Math.atan2(nx, nz));
  wall(-d / 2, 0, w, -1, 0); wall(d / 2, 0, w, 1, 0); wall(0, -w / 2, d, 0, -1); wall(0, w / 2, d, 0, 1);
  mesh(new THREE.BoxGeometry(d, 0.4, w), plain('#5f8a7c'), 0, H - 0.2, 0);
  // a mansard of copper: steep lower slopes, a flat top
  const mans = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 1.0, 1, 4, 1); mans.rotateY(Math.PI / 4); const mo = mesh(mans, plain('#6f9a8a'), 0, H + 2.5, 0); mo.scale.set(d * 0.92, 5, w * 0.94);
  { const top = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.78, Math.SQRT1_2, 1, 4, 1); top.rotateY(Math.PI / 4); const o = mesh(top, plain('#5f8a7c'), 0, H + 5.4, 0); o.scale.set(d * 0.92, 0.8, w * 0.94); }
  // the stage house behind
  const sx = d * 0.12, sw = w * 0.5, sd = d * 0.55; for (const [nx, nz, L, ox, oz] of [[-1, 0, sw, -sd / 2, 0], [1, 0, sw, sd / 2, 0], [0, -1, sd, 0, -sw / 2], [0, 1, sd, 0, sw / 2]]) mesh(new THREE.PlaneGeometry(L, 9), mat('opera', 2), sx + ox, H + 4.5 + 1.5, oz, Math.atan2(nx, nz));
  { const r = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.2, Math.SQRT1_2, 1, 4, 1); r.rotateY(Math.PI / 4); const o = mesh(r, plain('#6f9a8a'), sx, H + 10.5, 0); o.scale.set(sd, 4, sw); }
  // the front: steps, the portico's paired columns over two storeys, entablature, pediment, balustrade and statues
  const fx = -d / 2;
  for (let k = 0; k < 4; k++) mesh(new THREE.BoxGeometry(2.4 - k * 0.5, 0.35, w * 0.62 + 3 - k * 0.6), plain('#e8e0cf'), fx - 1.6 + k * 0.5, 0.17 + k * 0.35, 0);
  mesh(new THREE.BoxGeometry(5, 1.4, w * 0.62), plain('#ece4d4'), fx - 2.5, 0.7, 0);
  for (let k = 0; k < 6; k++) for (const o of [-0.75, 0.75]) { const z = (k - 2.5) * (w * 0.6 / 5.4) + o; mesh(new THREE.CylinderGeometry(0.55, 0.62, 13.5, 12), plain('#fbf7ef'), fx - 4.2, 1.4 + 6.75, z); mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), plain('#f7f2e8'), fx - 4.2, 15.1, z); }
  mesh(new THREE.BoxGeometry(2.8, 1.8, w * 0.66), plain('#f7f2e8'), fx - 3.6, 16.2, 0);
  { const pg = new THREE.BufferGeometry(), W2 = w * 0.33, ph = 4.2, v = [0, 0, -W2, 0, 0, W2, 0, ph, 0]; const pos = []; for (const dx of [0, -2.6]) pos.push(...v.map((q, i) => i % 3 === 0 ? q + dx : q)); pg.setAttribute('position', new THREE.Float32BufferAttribute([...pos.slice(0, 9), ...pos.slice(9, 18), 0 - 2.6, 0, -W2, 0, 0, -W2, 0, ph, 0, 0 - 2.6, 0, -W2, 0, ph, 0, -2.6, ph, 0, 0, 0, W2, -2.6, 0, W2, -2.6, ph, 0, 0, 0, W2, -2.6, ph, 0, 0, ph, 0], 3)); pg.computeVertexNormals(); const o = mesh(pg, plain('#f7f2e8'), fx - 2.3, 17.1, 0); o.material.side = THREE.DoubleSide; }
  for (let k = -8; k <= 8; k++) mesh(new THREE.BoxGeometry(0.3, 1.0, 0.3), plain('#f7f2e8'), fx + 0.2, H + 0.5, k * w / 18);
  for (const z of [-w * 0.42, -w * 0.18, w * 0.18, w * 0.42]) { mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.0, 8), plain('#e0d8c6'), fx + 0.2, H + 1.0, z); mesh(new THREE.CylinderGeometry(0.3, 0.4, 2.2, 8), plain('#d8d2c4'), fx + 0.2, H + 2.6, z); mesh(new THREE.SphereGeometry(0.4, 8, 6), plain('#d8d2c4'), fx + 0.2, H + 4.0, z); }
  return { group: ethMerge(g), colliders: [{ x: 0, z: 0, hx: d / 2, hz: w / 2 }, { x: fx - 2.5, z: 0, hx: 3, hz: w * 0.32 }] };
}

/* ============================================================
   The city's buildings (the Rämistrasse map): one painted facade atlas and the mesher that dresses a building with it.
   cityAtlas() paints 16 cells of 6.4 x 6.4 m (two window bays by two floors): plaster fronts with green shutters, plaster
   with stone surrounds, sandstone Gründerzeit, a 1950s block, ribbon windows, a glass curtain wall; ground floors (shops,
   a café, a rusticated plinth with its door, a glass lobby); a blank wall and planks; roofs (clay tiles, gravel, copper,
   a green roof), and the Zürich city map's own (an anthracite grid, rust slats, red brick, concrete panels and bands, a
   tower's balconies, solar panels, a sedum roof with panels, the ETH main building's slate and its courtyards' glass
   roofs; the ETH ML's front of rust-brown fins between cream bands, LEO's and CLA's grey walls of punched windows). The cells are painted near white where a building's own colour goes: the vertex colour tints them.
   CityMesh collects every building into a few meshes of one material (cityMaterial: a fragment shader picks each
   face's cell and repeats it, textureGrad keeps the mipmaps right at the cell's edges). cityBuilding() takes a
   building's roof faces (3D rings, from Stadt Zürich's model or a footprint's hip or flat roof) and builds its walls
   down to the ground from the roof's outer edges, floors fitted under each wall's eaves, shop fronts facing the road.
   ============================================================ */
const CITY = { M: 6.4, cell: 256, pad: 16, cols: 8, rows: 4, GF: 4.0, floor: 3.2,
  // the last ten are the Zürich city map's (c9_zurich2: the buildings round the GLC and the Gloriarank, the ETH's roofs)
  cells: ['old_a', 'old_b', 'sand', 'post', 'ribbon', 'glass', 'shop', 'cafe', 'plinth', 'lobby', 'blank', 'plank', 'tile', 'flat', 'copper', 'green',
    'grid', 'slats', 'brick', 'panel', 'band', 'tower', 'solar', 'sedsol', 'slate', 'glassroof', 'fins', 'punch', 'moss', 'brickrib'],
  // building colours: plaster, sandstone, modern; roofs
  plaster: ['#f3ead8', '#efe0c4', '#ead6bb', '#f2ecdf', '#e9e4da', '#f0d9cc', '#e2e6dc', '#f1e5c6', '#e8dccb', '#f4efe6', '#e6d2b4', '#dfe3e4'],
  sandstone: ['#efe7d8', '#e8dcc6', '#f2ead9', '#e4d8c0'], modern: ['#f2f1ee', '#e6e6e3', '#ecebe6', '#dcdcd8', '#e9e3d9'],
  tile: ['#a8644a', '#9a5a44', '#8f5a48', '#b06e52', '#7f5e52', '#8a6a5e', '#6f6a68'], flat: ['#a9a69e', '#b5b1a8', '#9e9b94'], copper: ['#76a08e', '#6f9a86'], green: ['#ffffff'] };
let _cityCv = null;
function cityAtlas() {
  if (_cityCv) return _cityCv;
  const N = CITY.cols, C = CITY.cell, PD = CITY.pad, Pp = C - 2 * PD, S = Pp / CITY.M, cv = document.createElement('canvas'); cv.width = N * C; cv.height = CITY.rows * C;
  const A = cv.getContext('2d'), R = mulberry32(41);
  const tile = document.createElement('canvas'); tile.width = tile.height = Pp; const x = tile.getContext('2d');
  // drawing in metres on one cell's period: X from the left, Y up from the bottom
  const X = (m) => m * S, Y = (m) => Pp - m * S;
  const rect = (c, m0, y0, w, h) => { x.fillStyle = c; x.fillRect(X(m0), Y(y0 + h), w * S, h * S); };
  const noise = (n, a, sz = 3) => { for (let k = 0; k < n; k++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${a * R()})`; x.fillRect(R() * Pp, R() * Pp, 1 + R() * sz, 1 + R() * sz); } };
  // a window: its stone surround, the glass with a cross, a sill; lit: a warm room behind it
  const glassC = ['#3d4852', '#46525c', '#4f5a62', '#3a434c'];
  const win = (cx, y0, w, h, o = {}) => {
    if (o.frame) rect(o.frame, cx - w / 2 - 0.14, y0 - 0.14, w + 0.28, h + 0.28);
    const g = o.glass || glassC[Math.floor(R() * glassC.length)]; rect(g, cx - w / 2, y0, w, h);
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(X(cx - w / 2), Y(y0 + h), w * S * 0.45, h * S); // the sky in the upper panes
    if (R() < 0.25) { rect('rgba(232,222,200,0.55)', cx - w / 2 + 0.05, y0 + h * 0.55, w - 0.1, h * 0.42); } // a curtain
    if (o.cross !== false) { rect(o.mull || '#ece7dc', cx - 0.035, y0, 0.07, h); rect(o.mull || '#ece7dc', cx - w / 2, y0 + h * 0.66, w, 0.06); }
    if (o.sill) rect(o.sill, cx - w / 2 - 0.12, y0 - 0.14, w + 0.24, 0.12);
    if (o.lintel) { rect(o.lintel, cx - w / 2 - 0.2, y0 + h + 0.14, w + 0.4, 0.2); rect('rgba(0,0,0,0.12)', cx - w / 2 - 0.2, y0 + h + 0.12, w + 0.4, 0.04); }
    if (o.shut) for (const s of [-1, 1]) { const sx = cx + s * (w / 2 + 0.3) - 0.27; rect(o.shut, sx, y0, 0.54, h); for (let k = 0.12; k < h; k += 0.14) rect('rgba(0,0,0,0.18)', sx + 0.05, y0 + k, 0.44, 0.03); }
    if (o.box && R() < 0.5) { rect('#7a5a44', cx - w / 2, y0 - 0.05, w, 0.22); for (let k = 0; k < 6; k++) rect(['#d8382c', '#e88aa8', '#f2f2ee', '#6f9450'][k % 4], cx - w / 2 + 0.08 + k * w / 6.2, y0 + 0.15, 0.13, 0.12); } // geraniums
  };
  // brick in courses (the Careum's): stretchers on mortar, some bricks darker or lighter
  const brickBase = () => { rect('#93493b', 0, 0, 6.4, 6.4); for (let r = 0; r < 6.4 / 0.0875; r++) { const y0 = r * 0.0875; rect('rgba(215,200,180,0.28)', 0, y0, 6.4, 0.012); for (let m = (r % 2) * 0.12; m < 6.4; m += 0.24) { rect('rgba(215,200,180,0.18)', m, y0, 0.012, 0.0875); if (R() < 0.18) rect(`rgba(${R() < 0.5 ? '60,20,12' : '200,120,95'},${0.12 + R() * 0.18})`, m + 0.012, y0 + 0.012, 0.228, 0.075); } } };
  const cells = {
    // the old town: plaster, green shutters, geraniums in the window boxes
    old_a() { rect('#f6f3ec', 0, 0, 6.4, 6.4); noise(900, 0.05); for (const f of [0, 1]) for (const b of [0, 1]) win(1.6 + 3.2 * b, f * 3.2 + 0.85, 1.0, 1.55, { frame: '#dcd5c6', sill: '#cfc7b6', shut: '#4e6e4a', box: true }); rect('rgba(0,0,0,0.05)', 0, 3.1, 6.4, 0.1); },
    // plaster with stone surrounds and a lintel over each window, a cornice band at each floor
    old_b() { rect('#f5f1e9', 0, 0, 6.4, 6.4); noise(900, 0.05); for (const f of [0, 1]) { rect('#e6dfd0', 0, f * 3.2, 6.4, 0.18); rect('rgba(0,0,0,0.10)', 0, f * 3.2 - 0.04, 6.4, 0.05); for (const b of [0, 1]) win(1.6 + 3.2 * b, f * 3.2 + 0.8, 1.1, 1.7, { frame: '#d8cfbd', sill: '#cfc5b2', lintel: '#d6ccb8', shut: R() < 0.3 ? '#7a6250' : null }); } },
    // sandstone: ashlar courses, tall windows in moulded surrounds, triangular and flat hoods, a string course
    sand() { rect('#f2eadb', 0, 0, 6.4, 6.4); for (let m = 0.5; m < 6.4; m += 0.5) rect('rgba(120,100,70,0.10)', 0, m, 6.4, 0.03); noise(700, 0.04);
      for (const f of [0, 1]) { rect('#e6dac2', 0, f * 3.2, 6.4, 0.22); rect('rgba(90,70,40,0.18)', 0, f * 3.2 - 0.03, 6.4, 0.04);
        for (const b of [0, 1]) { const cx = 1.6 + 3.2 * b, y0 = f * 3.2 + 0.7; win(cx, y0, 1.1, 1.85, { frame: '#e9dfca', sill: '#ddd0b6' });
          x.fillStyle = '#e4d8bf'; x.beginPath(); if ((f + b) % 2) { x.moveTo(X(cx - 0.8), Y(y0 + 2.1)); x.lineTo(X(cx), Y(y0 + 2.45)); x.lineTo(X(cx + 0.8), Y(y0 + 2.1)); } else x.rect(X(cx - 0.75), Y(y0 + 2.3), 1.5 * S, 0.22 * S); x.fill(); rect('rgba(90,70,40,0.2)', cx - 0.8, y0 + 2.07, 1.6, 0.03); } }
      rect('rgba(120,100,70,0.12)', 0, 0, 0.25, 6.4); rect('rgba(255,255,255,0.18)', 0.25, 0, 0.1, 6.4); },
    // a 1950s block: wide plain windows, roller-blind boxes, thin frames
    post() { rect('#f3f2ee', 0, 0, 6.4, 6.4); noise(600, 0.04); for (const f of [0, 1]) for (const b of [0, 1]) { const cx = 1.6 + 3.2 * b, y0 = f * 3.2 + 0.85; win(cx, y0, 1.6, 1.45, { frame: '#dedad1', sill: '#c9c4b8', cross: false }); rect('#cfcac0', cx - 0.8, y0 + 1.45, 1.6, 0.16); const bl = R() * 0.7; if (bl > 0.15) rect('#b8a888', cx - 0.8, y0 + 1.45 - bl, 1.6, bl); rect('#e8e4dc', cx - 0.02, y0, 0.04, 1.45); } },
    // ribbon windows: bands of glass between white spandrels
    ribbon() { rect('#f4f4f1', 0, 0, 6.4, 6.4); for (const f of [0, 1]) { rect('#3f4a54', 0, f * 3.2 + 0.95, 6.4, 1.6); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, Y(f * 3.2 + 2.55), Pp, 0.7 * S); for (let m = 0; m < 6.4; m += 1.6) rect('#d9dcdc', m - 0.04, f * 3.2 + 0.95, 0.08, 1.6); rect('#c9c9c4', 0, f * 3.2 + 0.88, 6.4, 0.07); } },
    // a glass curtain wall: mullions, floor slabs, the sky in it
    glass() { const g = x.createLinearGradient(0, 0, 0, Pp); g.addColorStop(0, '#6a7f8c'); g.addColorStop(0.5, '#4b5d6a'); g.addColorStop(1, '#6a7f8c'); x.fillStyle = g; x.fillRect(0, 0, Pp, Pp);
      for (let m = 0; m < 6.4; m += 1.6) rect('#aab2b6', m - 0.05, 0, 0.1, 6.4); for (const f of [0, 1]) rect('#8d979c', 0, f * 3.2, 6.4, 0.32); },
    // shop fronts (the ground floor's 4 m): stone pilasters, display windows, a sign band, a door
    shop() { rect('#efe8da', 0, 0, 6.4, 6.4); rect('#cfc4ae', 0, 0, 6.4, 0.45); for (const m of [0, 3.2]) rect('#e2d8c4', m - 0.22, 0, 0.44, 4.0);
      const goods = ['#c8382c', '#e3b23c', '#2f6fb0', '#f2f2ee', '#3d8a62', '#d65a7a'];
      win(1.6, 0.45, 2.5, 2.6, { cross: false, glass: '#3a454f' }); for (let k = 0; k < 7; k++) rect(goods[Math.floor(R() * goods.length)], 0.6 + R() * 2, 0.6 + R() * 0.9, 0.25 + R() * 0.3, 0.3 + R() * 0.5);
      rect('#4a3a30', 4.25, 0.1, 1.0, 2.5); rect('#3a454f', 5.35, 0.45, 0.8, 2.6); rect('#e8e2d4', 4.2, 2.6, 1.1, 0.08);
      rect(['#2f3a44', '#7a2a2a', '#2f4a3a', '#1f3f6f'][Math.floor(R() * 4)], 0.3, 3.15, 5.8, 0.55); for (let k = 0; k < 8; k++) rect('#f2ead8', 1.2 + k * 0.5, 3.3, 0.3, 0.25); rect('#d8ceb8', 0, 3.95, 6.4, 0.12); },
    // a café: warm windows, a dark wooden front, lamps
    cafe() { rect('#efe8da', 0, 0, 6.4, 6.4); rect('#5a3a2a', 0, 0, 6.4, 3.4); for (const b of [0, 1]) { const cx = 1.6 + 3.2 * b; rect('#e8c47a', cx - 1.15, 0.7, 2.3, 2.3); rect('#7a4a2a', cx - 1.15, 0.7, 2.3, 0.1); for (let k = 0; k < 4; k++) rect('rgba(90,50,30,0.6)', cx - 1.0 + R() * 1.8, 0.75, 0.35, 0.6 + R() * 0.5); rect('#5a3a2a', cx - 0.04, 0.7, 0.08, 2.3); rect('#fff2c8', cx - 0.2, 2.75, 0.4, 0.18); }
      rect('#2a2420', 0.2, 3.45, 6.0, 0.45); for (let k = 0; k < 9; k++) rect('#e3c48a', 0.8 + k * 0.55, 3.57, 0.3, 0.2); },
    // a rusticated plinth: sandstone courses, small barred windows, the house door
    plinth() { rect('#e9dfcb', 0, 0, 6.4, 6.4); for (let m = 0.55; m < 4; m += 0.55) rect('rgba(90,70,40,0.25)', 0, m, 6.4, 0.05); noise(500, 0.05);
      win(1.6, 1.3, 1.0, 1.4, { frame: '#d8cbb0', sill: '#cbbd9f' }); for (let k = -1; k <= 1; k++) rect('#3a3836', 1.6 + k * 0.3 - 0.02, 1.3, 0.04, 1.4);
      rect('#d6c8ac', 4.1, 0, 1.4, 2.9); rect(['#4a3a30', '#2f4a3a', '#6a2a2a', '#3a4a5a'][Math.floor(R() * 4)], 4.25, 0.15, 1.1, 2.55); rect('#c9a85a', 5.15, 1.2, 0.06, 0.2); rect('#e8dcc4', 0, 3.75, 6.4, 0.25); },
    // a glass lobby
    lobby() { rect('#e4e4e0', 0, 0, 6.4, 6.4); rect('#46535c', 0.2, 0.15, 6.0, 3.4); for (let m = 0.2; m <= 6.21; m += 1.5) rect('#c4c9cc', m - 0.05, 0.15, 0.1, 3.4); rect('#c4c9cc', 0.2, 2.6, 6.0, 0.08); rect('#d0d0cc', 0, 3.6, 6.4, 0.4); },
    blank() { rect('#f4f1ea', 0, 0, 6.4, 6.4); noise(1200, 0.06); rect('rgba(0,0,0,0.05)', 0, 3.2, 6.4, 0.05); },
    plank() { rect('#d8c4a4', 0, 0, 6.4, 6.4); for (let m = 0; m < 6.4; m += 0.2) rect(R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.06)', m, 0, 0.03, 6.4); },
    // clay tiles in courses (tile ends stagger), the light catching each course's top
    tile() { rect('#f4ece6', 0, 0, 6.4, 6.4); for (let r = 0; r < 16; r++) { const y0 = r * 0.4; x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(0, Y(y0 + 0.4), Pp, 0.1 * S); rect('rgba(60,30,20,0.28)', 0, y0, 6.4, 0.05);
      for (let k = 0; k < 20; k++) { const m = k * 0.32 + (r % 2) * 0.16; rect('rgba(60,30,20,0.16)', m, y0, 0.03, 0.4); if (R() < 0.15) rect(`rgba(${R() < 0.5 ? '0,0,0,0.08' : '255,255,255,0.1'})`, m, y0, 0.32, 0.4); } } },
    flat() { rect('#f0efec', 0, 0, 6.4, 6.4); noise(3500, 0.12, 2); for (let m = 0; m < 6.4; m += 1.6) rect('rgba(0,0,0,0.07)', m, 0, 0.04, 6.4); },
    copper() { rect('#eef4f0', 0, 0, 6.4, 6.4); noise(800, 0.06, 5); for (let m = 0; m < 6.4; m += 0.53) { rect('rgba(255,255,255,0.5)', m, 0, 0.05, 6.4); rect('rgba(0,0,0,0.12)', m + 0.05, 0, 0.04, 6.4); } },
    // a sedum roof: gravel with patches of green, ochre and rust, the gravel strip round its edge
    green() { rect('#c9c4b4', 0, 0, 6.4, 6.4); noise(1500, 0.12, 2); for (let k = 0; k < 420; k++) { x.fillStyle = ['rgba(120,150,80,0.45)', 'rgba(150,160,100,0.4)', 'rgba(150,120,80,0.3)', 'rgba(110,135,75,0.45)'][Math.floor(R() * 4)]; const r0 = 2 + R() * 5; x.beginPath(); x.arc(R() * Pp, R() * Pp, r0, 0, TAU); x.fill(); } },
    // a mossy flat roof (the Careum's, the UZH's beside it): olive and brown sedum, ochre, rust and green patches, bare gravel between
    moss() { rect('#7d7149', 0, 0, 6.4, 6.4); noise(3000, 0.12, 2);
      for (let k = 0; k < 340; k++) { x.fillStyle = ['rgba(98,98,52,0.5)', 'rgba(160,136,78,0.45)', 'rgba(132,92,60,0.4)', 'rgba(76,80,44,0.5)', 'rgba(112,128,62,0.45)', 'rgba(170,160,135,0.35)'][Math.floor(R() * 6)]; x.beginPath(); x.arc(R() * Pp, R() * Pp, 3 + R() * 14, 0, TAU); x.fill(); }
      for (let k = 0; k < 1600; k++) { x.fillStyle = `rgba(${['60,64,34', '150,140,90', '120,85,55'][Math.floor(R() * 3)]},${0.2 + R() * 0.3})`; x.fillRect(R() * Pp, R() * Pp, 1 + R() * 2, 1 + R() * 2); } },
    /* the Zürich city map's (c9_zurich2), painted in their own colours (tint them near white) */
    // the ETH GLC: an anthracite grid of slabs and fins, deep glass between, the sky in the upper panes
    grid() { rect('#2f3338', 0, 0, 6.4, 6.4); for (const f of [0, 1]) for (let m = 0; m < 6.4; m += 1.6) { const g = ['#27313a', '#2c3740', '#33404a'][Math.floor(R() * 3)]; rect(g, m + 0.2, f * 3.2 + 0.5, 1.2, 2.3); x.fillStyle = 'rgba(190,210,225,0.16)'; x.fillRect(X(m + 0.2), Y(f * 3.2 + 2.8), 1.2 * S, 0.8 * S); if (R() < 0.3) rect('rgba(220,215,200,0.25)', m + 0.25, f * 3.2 + 1.7, 1.1, 1.05); }
      for (let m = 0; m < 6.4; m += 1.6) { rect('#4a4f55', m - 0.1, 0, 0.3, 6.4); rect('rgba(255,255,255,0.10)', m - 0.1, 0, 0.06, 6.4); } for (const f of [0, 1]) { rect('#50555b', 0, f * 3.2 + 0.05, 6.4, 0.45); rect('rgba(0,0,0,0.25)', 0, f * 3.2 + 0.02, 6.4, 0.05); } noise(500, 0.05); },
    // the ASVZ Sport Center Gloriarank: rust-brown vertical slats over window bands
    slats() { rect('#6b3a24', 0, 0, 6.4, 6.4); for (const f of [0, 1]) rect('#2c2a28', 0, f * 3.2 + 0.9, 6.4, 1.7);
      for (let m = 0; m < 6.4; m += 0.2) { const c = ['#a85a32', '#b4663c', '#9a512d', '#bf7046'][Math.floor(R() * 4)]; rect(c, m + 0.02, 0, 0.12, 6.4); rect('rgba(0,0,0,0.25)', m + 0.14, 0, 0.03, 6.4); }
      for (const f of [0, 1]) rect('rgba(30,20,15,0.35)', 0, f * 3.2, 6.4, 0.08); noise(600, 0.06); },
    // Careum: red-brown brick in courses, tall narrow windows in deep reveals, three to a cell
    brick() { brickBase(); for (const f of [0, 1]) for (const b of [0, 1, 2]) { const cx = 1.07 + 2.133 * b, y0 = f * 3.2 + 0.75; rect('#4a2c25', cx - 0.56, y0 - 0.06, 1.12, 2.04); win(cx, y0 + 0.06, 0.9, 1.85, { cross: false, sill: '#6e5a52', glass: ['#58646c', '#4e5a62', '#66717a'][Math.floor(R() * 3)] }); rect('#3a2e2a', cx - 0.03, y0 + 0.06, 0.06, 1.85); } },
    // the Careum Bildungszentrum: the same brick, a band of grey-framed windows along each floor
    brickrib() { brickBase(); for (const f of [0, 1]) { const y0 = f * 3.2 + 0.95, h = 1.65; rect('#5a5f63', 0, y0 - 0.08, 6.4, h + 0.16); rect('#68737a', 0, y0, 6.4, h); x.fillStyle = 'rgba(210,222,230,0.22)'; x.fillRect(0, Y(y0 + h), Pp, 0.55 * S);
      for (let m = 0; m < 6.4; m += 0.8) { if (R() < 0.3) rect('rgba(225,220,205,0.35)', m + 0.05, y0 + 0.75, 0.7, 0.85); rect('#9ba1a4', m - 0.03, y0, 0.06, h); } rect('#8c9296', 0, y0 + h * 0.7, 6.4, 0.04); rect('rgba(0,0,0,0.3)', 0, y0 + h - 0.05, 6.4, 0.05); } },
    // a concrete panel block (UZH GLL): large grey panels, narrow tall windows
    panel() { rect('#d9dcdc', 0, 0, 6.4, 6.4); noise(1500, 0.07, 3); for (const f of [0, 1]) rect('rgba(0,0,0,0.18)', 0, f * 3.2, 6.4, 0.04); for (const m of [0, 3.2]) rect('rgba(0,0,0,0.16)', m, 0, 0.04, 6.4);
      for (const f of [0, 1]) for (const m of [0.55, 2.0, 3.75, 5.2]) win(m + 0.3, f * 3.2 + 0.6, 0.55, 2.1, { cross: false }); for (let k = 0; k < 12; k++) rect('rgba(60,60,60,0.05)', R() * 6.4, 0, 0.15 + R() * 0.3, 6.4); },
    // the 1960s blocks (ETH ETZ, ETF, the hospital): concrete spandrel bands with weathering, window bands in thin frames
    band() { rect('#e9e8e3', 0, 0, 6.4, 6.4); for (const f of [0, 1]) { rect('#36414a', 0, f * 3.2 + 1.0, 6.4, 1.75); x.fillStyle = 'rgba(200,215,225,0.14)'; x.fillRect(0, Y(f * 3.2 + 2.75), Pp, 0.6 * S); for (let m = 0; m < 6.4; m += 1.07) rect('#b7bab8', m - 0.03, f * 3.2 + 1.0, 0.06, 1.75); if (R() < 0.6) rect('#c9c2b0', 0.2 + R() * 4, f * 3.2 + 1.0, 1 + R() * 1.2, 0.5 + R() * 1.0);
        rect('#d4d3cd', 0, f * 3.2 + 0.92, 6.4, 0.08); for (let k = 0; k < 10; k++) rect('rgba(70,70,60,0.08)', R() * 6.4, f * 3.2 + 0.2, 0.08 + R() * 0.2, 0.75); } noise(900, 0.05); },
    // a tower block (Careum Hochhaus): white slab edges round each floor, balconies, dark windows behind
    tower() { rect('#ecebe6', 0, 0, 6.4, 6.4); for (const f of [0, 1]) { rect('#4a5258', 0.15, f * 3.2 + 0.55, 6.1, 2.25); for (let m = 0.15; m < 6.3; m += 1.525) rect('#dcdcd6', m - 0.04, f * 3.2 + 0.55, 0.08, 2.25); rect('#f4f4f0', 0, f * 3.2 + 0.25, 6.4, 0.32); rect('rgba(0,0,0,0.2)', 0, f * 3.2 + 0.22, 6.4, 0.04);
      for (let m = 0.2; m < 6.3; m += 0.12) rect('rgba(230,230,225,0.85)', m, f * 3.2 + 0.57, 0.03, 0.95); rect('#f0f0ec', 0, f * 3.2 + 1.5, 6.4, 0.05); } },
    // panels in rows on a gravel roof
    solar() { rect('#b3aea3', 0, 0, 6.4, 6.4); noise(2500, 0.12, 2); for (let r = 0; r < 4; r++) { const y0 = r * 1.6 + 0.3; rect('rgba(0,0,0,0.25)', 0, y0 - 0.15, 6.4, 0.15); for (let m = 0.1; m < 6.4; m += 1.07) { rect('#26334a', m, y0, 1.0, 1.0); rect('#3a4c66', m, y0 + 0.5, 1.0, 0.03); x.fillStyle = 'rgba(170,190,220,0.14)'; x.fillRect(X(m), Y(y0 + 1.0), 1.0 * S, 0.3 * S); } } },
    // the GLC's roof: strips of sedum in ochre and green between gravel paths, a row of panels
    sedsol() { rect('#bdb8aa', 0, 0, 6.4, 6.4); noise(1500, 0.1, 2); for (let r = 0; r < 3; r++) { const y0 = r * 2.13 + 0.25; rect('#8f8a58', 0.15, y0, 6.1, 1.6); for (let k = 0; k < 140; k++) { x.fillStyle = ['rgba(120,140,70,0.5)', 'rgba(170,130,70,0.45)', 'rgba(150,110,60,0.4)', 'rgba(100,125,60,0.5)'][Math.floor(R() * 4)]; x.beginPath(); x.arc(X(0.15 + R() * 6.1), Y(y0 + R() * 1.6), 2 + R() * 4, 0, TAU); x.fill(); } }
      rect('#26344c', 4.5, 4.55, 1.8, 1.3); rect('rgba(180,200,230,0.2)', 4.5, 5.5, 1.8, 0.35); },
    // slate (the ETH main building's roofs and dome): rectangular slates in courses, the joints staggered, some lighter or
    // darker, the light catching each course's lower edge; painted light (the tint makes it dark)
    slate() { rect('#eceef0', 0, 0, 6.4, 6.4);
      for (let r = 0; r < 20; r++) { const y0 = r * 0.32;
        for (let k = -1; k < 17; k++) { const m = k * 0.4 + (r % 2) * 0.2; rect(`rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + R() * 0.09})`, m, y0, 0.4, 0.32); rect('rgba(20,25,30,0.25)', m, y0, 0.025, 0.32); }
        rect('rgba(20,25,30,0.38)', 0, y0, 6.4, 0.035); rect('rgba(255,255,255,0.2)', 0, y0 + 0.035, 6.4, 0.03); }
      noise(900, 0.05); },
    // a glazed roof (the ETH's courtyards, its main hall): blue-green panes in a light steel grid, the sky in them; its own colours
    glassroof() { const g = x.createLinearGradient(0, 0, Pp, Pp); g.addColorStop(0, '#86a3a7'); g.addColorStop(0.5, '#5f7d85'); g.addColorStop(1, '#8aa7aa'); x.fillStyle = g; x.fillRect(0, 0, Pp, Pp);
      for (let m = 0; m < 6.4; m += 1.6) { rect('rgba(255,255,255,0.10)', 0, m + 0.08, 6.4, 0.55); rect('#b4bcbd', 0, m - 0.05, 6.4, 0.1); }
      for (let m = 0; m < 6.4; m += 0.8) rect('#cdd3d3', m - 0.035, 0, 0.07, 6.4);
      noise(400, 0.04); },
    // the ETH ML's front on Tannenstrasse: each floor a cream concrete band over a row of close rust-brown fins, dark glass between
    fins() { rect('#e8e2d6', 0, 0, 6.4, 6.4); noise(700, 0.05);
      for (const f of [0, 1]) { const y0 = f * 3.2 + 0.85, h = 2.15; rect('#2e3236', 0, y0, 6.4, h); x.fillStyle = 'rgba(200,215,225,0.12)'; x.fillRect(0, Y(y0 + h), Pp, 0.5 * S);
        for (let m = 0; m < 6.4; m += 0.4) { const c = ['#7d3a2a', '#86402e', '#733528', '#8e4a36'][Math.floor(R() * 4)]; rect(c, m + 0.06, y0, 0.2, h); rect('rgba(255,235,220,0.18)', m + 0.06, y0, 0.05, h); rect('rgba(0,0,0,0.3)', m + 0.26, y0, 0.04, h); }
        rect('rgba(0,0,0,0.28)', 0, y0 + h - 0.06, 6.4, 0.06); rect('#d6cfc0', 0, y0 - 0.1, 6.4, 0.1); } },
    // LEO and CLA: blue-grey render, square windows in a regular grid, pale where the sky catches them
    punch() { rect('#8a949e', 0, 0, 6.4, 6.4); noise(1400, 0.07, 3); for (let k = 0; k < 10; k++) rect('rgba(40,45,50,0.06)', R() * 6.4, 0, 0.1 + R() * 0.3, 6.4);
      for (const f of [0, 1]) for (const b of [0, 1]) { const cx = 1.6 + 3.2 * b, y0 = f * 3.2 + 1.0; rect('#6f7882', cx - 0.75, y0 - 0.08, 1.5, 1.56);
        rect(['#d8d4b4', '#cfcaa6', '#c4c3a8', '#e0dbbc'][Math.floor(R() * 4)], cx - 0.66, y0, 1.32, 1.4); rect('rgba(90,95,90,0.35)', cx - 0.66, y0, 1.32, 0.55); rect('#5d6670', cx - 0.03, y0, 0.06, 1.4); rect('#9aa2aa', cx - 0.72, y0 - 0.14, 1.44, 0.08); } },
  };
  CITY.cells.forEach((name, i) => {
    x.clearRect(0, 0, Pp, Pp); cells[name]();
    const cx = (i % N) * C, cy = Math.floor(i / N) * C;
    A.save(); A.beginPath(); A.rect(cx, cy, C, C); A.clip();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) A.drawImage(tile, cx + PD + dx * Pp, cy + PD + dy * Pp); // the period wraps round into the padding
    A.restore();
  });
  return (_cityCv = cv);
}
// a cell's corner in the atlas (u, v of its period's lower left)
function cityTile(name) {
  const i = CITY.cells.indexOf(name), N = CITY.cols, C = CITY.cell;
  return [((i % N) * C + CITY.pad) / (N * C), 1 - (Math.floor(i / N) * C + CITY.pad + (C - 2 * CITY.pad)) / (CITY.rows * C)];
}
// the material: the atlas, tinted by vertex colours; each face repeats its own cell
function cityMaterial() {
  const tex = new THREE.CanvasTexture(cityAtlas()); tex.anisotropy = 8;
  const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }), Pp = CITY.cell - 2 * CITY.pad, IN = `vec2(${(Pp / (CITY.cols * CITY.cell)).toFixed(6)}, ${(Pp / (CITY.rows * CITY.cell)).toFixed(6)})`;
  const gl2 = typeof GFX !== 'undefined' && GFX.r && GFX.r.capabilities.isWebGL2;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 tile;\nvarying vec2 vTile;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vTile = tile;');
    sh.fragmentShader = 'varying vec2 vTile;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 cuv = vTile + fract(vUv) * ${IN};
      vec4 texelColor = ${gl2 ? `textureGrad(map, cuv, dFdx(vUv) * ${IN}, dFdy(vUv) * ${IN})` : 'texture2D(map, cuv)'};
      texelColor = mapTexelToLinear(texelColor);
      diffuseColor *= texelColor;`);
  };
  m.customProgramCacheKey = () => 'zhcity' + (gl2 ? 2 : 1);
  return m;
}
// collects triangles (position, flat normal, uv in cell periods, the cell, a tint) in chunks of 320 m (few draw calls; the culling still drops the far ones)
class CityMesh {
  constructor() { this.ch = new Map(); this.tiles = {}; }
  part(x, z) { const k = Math.floor(x / 320) * 1000 + Math.floor(z / 320); let b = this.ch.get(k); if (!b) this.ch.set(k, b = { p: [], n: [], uv: [], t: [], c: [] }); return b; }
  tri(a, b, c, ua, ub, uc, cell, cl) {
    const B = this.part((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3), t = this.tiles[cell] || (this.tiles[cell] = cityTile(cell));
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-6) return; nx /= L; ny /= L; nz /= L;
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) { B.p.push(p[0], p[1], p[2]); B.n.push(nx, ny, nz); B.uv.push(u[0], u[1]); B.t.push(t[0], t[1]); B.c.push(cl.r, cl.g, cl.b); }
  }
  // a convex polygon as a fan (points [x, y, z], their uvs)
  poly(P, U, cell, cl) { for (let i = 1; i + 1 < P.length; i++) this.tri(P[0], P[i], P[i + 1], U[0], U[i], U[i + 1], cell, cl); }
  meshes() {
    const mat = cityMaterial(), out = [];
    for (const b of this.ch.values()) {
      if (!b.p.length) continue; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('tile', new THREE.Float32BufferAttribute(b.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; out.push(m);
    }
    return out;
  }
}
/* A building from its roof faces. faces: [[outer, hole, ...], ...], rings of [x, y, z] in the world. o: base (the ground
   the walls stand on), wall/gf (cells for the floors and the ground floor; gf 'auto' picks shops facing the road), tint,
   roof (cell), roofTint, rd (the distance to the road), shops (chance of a shop front on a wall facing the road),
   R (random), c (the landmark context: colliders and the scenery's occupancy). Returns the shop fronts' walls */
function cityBuilding(M, faces, o) {
  const base = o.base, y0 = base - 0.6, tint = col(o.tint), rtint = col(o.roofTint), key = (p) => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20) + ',' + Math.round(p[2] * 20);
  const edges = new Map(), fronts = [];
  for (const f of faces) {
    // the roof: triangulated in plan; its tiles' courses run along the contour
    const outer = f[0], holes = f.slice(1), all = f.flat();
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const nl = (Math.hypot(nx, ny, nz) || 1) * (ny < 0 ? -1 : 1); ny /= nl; const hx = nx / nl, hz = nz / nl, hl = Math.hypot(hx, hz); // facing up; (hx, hz) points down the slope
    const flatR = ny > 0.96 || hl < 1e-3, cell = flatR && o.roof === 'tile' ? 'flat' : o.roof, rc = flatR && o.roof === 'tile' ? col(R_PICK(o.R, CITY.flat)) : rtint;
    const uv = (p) => { if (flatR) return [p[0] / CITY.M, p[2] / CITY.M]; const sx = hx / hl, sz = hz / hl; return [(p[0] * -sz + p[2] * sx) / CITY.M, -(p[0] * sx + p[2] * sz) / (ny * CITY.M)]; }; // v up the slope
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(outer.map(p => new THREE.Vector2(p[0], p[2])), holes.map(h => h.map(p => new THREE.Vector2(p[0], p[2])))); } catch (e) { tris = []; }
    for (const [i, j, k] of tris) { let a = all[i], b = all[j], d = all[k]; if (!a || !b || !d) continue; if ((b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) < 0) [b, d] = [d, b]; M.tri(a, b, d, uv(a), uv(b), uv(d), cell, rc); }
    // its edges: an edge only one roof face has is an outer edge, with a wall under it
    for (const [ri, ring] of f.entries()) {
      let A2 = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; A2 += a[0] * b[2] - b[0] * a[2]; }
      const inSide = (A2 > 0 ? 1 : -1) * (ri === 0 ? 1 : -1); // the roof lies on the edge's left (+1) or right (-1)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], ka = key(a), kb = key(b); if (ka === kb) continue;
        const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = edges.get(k); if (e) e.n++; else edges.set(k, { a, b, side: inSide, n: 1, flat: flatR });
      }
    }
  }
  const c = o.c;
  for (const e of edges.values()) {
    if (e.n !== 1) continue;
    const { a, b } = e, dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 0.3) continue;
    // outward: away from the roof (the roof is on the left of a->b when side > 0; left of (dx, dz) is (-dz, dx))
    let nx = dz / L * e.side, nz = -dx / L * e.side;
    const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, dR = o.rd(mx, mz), facing = o.rd(mx + nx * 3, mz + nz * 3) < dR - 1;
    let gf = o.gf; if (gf === 'auto') gf = facing && dR < 24 && L > 4 && o.R.f() < o.shops ? (o.R.f() < 0.22 ? 'cafe' : 'shop') : o.plinth || o.wall;
    const pa = [a[0], a[2]], pb = [b[0], b[2]], eave = Math.min(a[1], b[1]) - base;
    // the wall as a polygon in (along, y), cut into the ground floor and the floors above, floors fitted to its eaves
    const bays = Math.max(1, Math.round(L / CITY.floor)), us = bays / 2 / L, up = Math.max(0, eave - CITY.GF), nf = Math.max(1, Math.round(up / CITY.floor)), fh = clamp(up / nf, 2.8, 3.8);
    const wallP = [[0, y0], [L, y0], [L, b[1]], [0, a[1]]], gy0 = base + CITY.GF;
    const emit = (Pl, cell, v0, vs) => { if (Pl.length < 3) return; const P3 = Pl.map(([u, y]) => [pa[0] + dx * u / L, y, pa[1] + dz * u / L]), U = Pl.map(([u, y]) => [u * us, (y - v0) * vs]);
      // facing out: the fan's winding follows (along, up) x outward
      if ((dx * nz - dz * nx) < 0) { P3.reverse(); U.reverse(); } M.poly(P3, U, cell, tint); };
    emit(clipY(wallP, gy0, -1), gf, base, 1 / CITY.M);
    emit(clipY(wallP, gy0, 1), o.wall, gy0, 1 / (2 * fh));
    if (gf === 'shop' || gf === 'cafe') fronts.push({ a: pa, b: pb, nx, nz, base, kind: gf, L });
    if (dR < 32 && c) c.addBox(mx - nx * 0.3, mz - nz * 0.3, 0.35, L / 2, Math.atan2(dx, dz), 'house');
    if (e.flat && o.parapet && dR < 70) o.parapet(a, b, nx, nz); // a flat roof's coping
  }
  return fronts;
}
const R_PICK = (R, a) => a[Math.floor(R.f() * a.length) % a.length];
// keep the part of a polygon [[u, y], ...] below (s -1) or above (s 1) the line y = g
function clipY(P, g, s) {
  const out = [], inn = (p) => s < 0 ? p[1] <= g : p[1] >= g;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = inn(a), ib = inn(b); if (ia) out.push(a); if (ia !== ib) { const t = (g - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, g]); } }
  return out;
}
// a hip roof over a box (x, z centre, yaw, len along yaw, wid across) at eaves y, pitch rise; as roof faces for cityBuilding
function cityHipRoof(x, z, yaw, len, wid, y, rise) {
  const s = Math.sin(yaw), cs = Math.cos(yaw), at = (u, v, h) => [x + s * u + cs * v, h, z + cs * u - s * v];
  const L2 = len / 2, W2 = wid / 2, r = Math.max(0, L2 - W2 * 0.9);
  const c = [at(-L2, -W2, y), at(L2, -W2, y), at(L2, W2, y), at(-L2, W2, y)], r0 = at(-r, 0, y + rise), r1 = at(r, 0, y + rise);
  return [[[c[0], c[1], r1, r0]], [[c[1], c[2], r1]], [[c[2], c[3], r0, r1]], [[c[3], c[0], r0]]];
}

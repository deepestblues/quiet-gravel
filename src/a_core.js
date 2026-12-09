'use strict';
/* ============================================================
   Quiet Gravel — core utilities, palettes, geometry batching
   ============================================================ */
const DT = 1 / 120, GRAV = 9.81, DS = 2, TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(ix, iz, s) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, s, o = 4) {
  let f = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { f += a * vnoise(x, z, s + i * 31); t += a; x *= 2.03; z *= 2.03; a *= 0.5; }
  return f / t;
}
function rngTools(r) {
  return {
    f: r,
    range: (a, b) => a + (b - a) * r(),
    int: (a, b) => Math.floor(a + (b - a + 1) * r()),
    pick: (arr) => arr[Math.floor(r() * arr.length) % arr.length],
    chance: (p) => r() < p,
    weighted: (list) => {
      let t = 0; for (const [, w] of list) t += w;
      let x = r() * t;
      for (const [k, w] of list) { x -= w; if (x <= 0) return k; }
      return list[list.length - 1][0];
    },
  };
}
const _cc = new Map();
// one shared THREE.Color per hex, cached: never change what it returns (clone() first), or every later user gets it changed
function col(h) { let c = _cc.get(h); if (!c) { c = new THREE.Color(h); _cc.set(h, c); } return c; }
function mixHex(a, b, t) { return col(a).clone().lerp(col(b), t); }

/* ---------- surfaces ---------- */
const SURF = {
  tarmac: { name: 'tarmac', mu: 1.30, B: 10.5, C: 1.62, roll: 26, loose: 0 },
  gravel: { name: 'gravel', mu: 1.04, B: 7.0, C: 1.45, roll: 50, loose: 1 },
  snow:   { name: 'snow',   mu: 0.76, B: 6.0, C: 1.36, roll: 62, loose: 1 },
  mud:    { name: 'mud',    mu: 0.84, B: 6.3, C: 1.38, roll: 105, loose: 1 },
  ice:    { name: 'ice',    mu: 0.45, B: 5.0, C: 1.30, roll: 30, loose: 0 }, // a frozen lake
  sand:   { name: 'sand',   mu: 0.78, B: 5.6, C: 1.34, roll: 120, loose: 1 }, // a desert piste: soft, it drags
};
const SURF_IDX = ['tarmac', 'gravel', 'snow', 'mud', 'ice', 'sand'];
const WET_MUL = {
  rain: { tarmac: 0.80, gravel: 0.86, snow: 0.95, mud: 0.8, ice: 0.85, sand: 0.95, off: 0.84 },
  snow: { tarmac: 0.84, gravel: 0.90, snow: 0.94, mud: 0.9, ice: 0.95, sand: 0.92, off: 0.92 },
};

/* ---------- biomes: one palette each ---------- */
const BIOMES = {
  sierra: {
    key: 'sierra', name: 'Sierra', desc: 'Dry Mediterranean hills',
    ground: ['#c6a676', '#b99c6c', '#cbb38a', '#ad9d6e', '#a6a27a'],
    slope: '#b0855e', shoulder: '#c9ad80',
    surf: { gravel: '#dfcca5', tarmac: '#7f7a73', mud: '#a08160', snow: '#eeeeea' },
    tree: ['#8a956a', '#7c885e', '#97a07a'], cypress: ['#5f6c4e', '#566348'], trunk: '#7d6853',
    bush: ['#97a075', '#8a946b', '#a3a67e'],
    rock: ['#d3c7ae', '#c4b79c', '#dccfb7'], wall: ['#d8cbb0', '#cbbd9f', '#e0d4bb'],
    house: ['#f1eadb', '#ebe2cf', '#f4eee3', '#e8dcc4'], roof: ['#bd8062', '#b0765a', '#c69173'], door: '#6f7f86',
    fence: '#8e7a63', hay: '#ddc386', cone: '#d07a4a', tuft: '#b4ab70', snowcap: '#ffffff',
    spect: ['#3e6676', '#b5653f', '#ece4d3', '#7c885e', '#c9a24f', '#5a5651', '#8e5b4f'],
    car: { body: '#3e6676', stripe: '#efe6d2' },
    dust: '#dcc7a0', precip: 'rain', treeKind: 'olive',
    sky: { day: '#e8dcc6', golden: '#f0c49c', night: '#151b27' },
    light: { day: { sun: 1.15, hemi: 0.7, bounce: '#6f5c40', fog: 1.5, con: 1.14, sat: 1.06 }, golden: { hemi: 1.15, exp: 1.08, con: 1.04 }, night: { hemi: 1.2, exp: 1.2 } }, // how its light differs from the shared keys (e_render, lightProfile)
    zones: [['field', 3], ['olive', 3], ['rocky', 2], ['cypress', 1.4], ['scrub', 2.2]], village: 0.9,
    surfaces: [['gravel', 3], ['tarmac', 1.2]], relief: 15,
    off: { name: 'off', mu: 0.78, B: 6.2, C: 1.35, roll: 150, loose: 1 },
    palette: ['#cfb27c', '#8a956a', '#bd8062', '#e8dcc6'],
  },
  taiga: {
    key: 'taiga', name: 'Taiga', desc: 'Snowy pine forest',
    ground: ['#eef1f1', '#e7ebec', '#f5f6f5', '#e2e7ea'],
    slope: '#c3cfd6', shoulder: '#dde3e6',
    surf: { snow: '#c9d1d6', gravel: '#b8b2a6', tarmac: '#6e7174', mud: '#8a7b6a', ice: '#86a8b8' },
    tree: ['#4c675d', '#46605a', '#557064', '#3f5a52'], cypress: ['#3f5a52'], trunk: '#66574b',
    bush: ['#5e7a6f', '#6b8479'],
    rock: ['#8d999f', '#a2acb1', '#7d898f'], wall: ['#9aa3a6', '#8c9598', '#a5adb0'],
    house: ['#a6574a', '#93503f', '#b5684f', '#c9b9a0'], roof: ['#eef1f1', '#e6ebec'], door: '#efe9dd',
    fence: '#6f6053', hay: '#b89a72', cone: '#d0743f', tuft: '#d6dee0', snowcap: '#f4f6f6',
    spect: ['#a6574a', '#2f4a52', '#e8e2d6', '#c98f3c', '#4c675d', '#5a5651'],
    car: { body: '#a8493c', stripe: '#efe6d2' },
    dust: '#f6f8f8', precip: 'snow', treeKind: 'pine',
    sky: { day: '#d6dfe5', golden: '#e8cdbf', night: '#0e1421' },
    light: { day: { sun: 1.05, hemi: 0.78, bounce: '#8796a6', bounceK: 0.55, exp: 0.95, con: 1.04, tint: [0.98, 1, 1.03] }, golden: { con: 1.04 }, night: { hemi: 1.15, exp: 1.08 } },
    zones: [['forest', 6], ['clearing', 2], ['rocky', 1.5]], village: 0.6,
    surfaces: [['snow', 4], ['gravel', 1]], relief: 12,
    off: { name: 'off', mu: 0.64, B: 5.6, C: 1.3, roll: 190, loose: 1 },
    palette: ['#eef1f1', '#4c675d', '#a6574a', '#d6dfe5'],
  },
  vale: {
    key: 'vale', name: 'Vale', desc: 'Rainy autumn valley',
    ground: ['#7d8a58', '#87905f', '#74804f', '#968f5b', '#8b7d50'],
    slope: '#6c6646', shoulder: '#7c7556',
    surf: { mud: '#8c7456', gravel: '#a69679', tarmac: '#76726c', snow: '#e0e3e3' },
    tree: ['#c47b44', '#d2a04c', '#aa5b37', '#8d6b3b', '#b98840', '#9c7a3a'], cypress: ['#4e5e48', '#475644'], trunk: '#5e4c3e',
    bush: ['#8d7d45', '#a0703f', '#6f7a4b'],
    rock: ['#9a9788', '#8a8779', '#aaa696'], wall: ['#9e9a8a', '#8f8b7c', '#aaa595'],
    house: ['#e8e0cf', '#ddd3bf', '#cfc3ab'], roof: ['#5f5b58', '#6b6159', '#7a5e4e'], door: '#5a6a55',
    fence: '#6e5b49', hay: '#cfb070', cone: '#cf7440', tuft: '#6e7a48', snowcap: '#ffffff',
    spect: ['#4f6b4c', '#c47b44', '#e8e0cf', '#3e5866', '#8d5b45', '#d2a04c'],
    car: { body: '#ebe3d1', stripe: '#4f6b4c' },
    dust: '#8a7558', precip: 'rain', treeKind: 'decid',
    sky: { day: '#b7bfbe', golden: '#d8b797', night: '#10151b' },
    light: { day: { con: 1.1 }, golden: { hemi: 1.12, exp: 1.04 }, night: { hemi: 1.5, exp: 1.2 } },
    zones: [['forest', 3.5], ['field', 3], ['orchard', 1.8], ['scrub', 1]], village: 1.0,
    surfaces: [['mud', 2], ['gravel', 2.2], ['tarmac', 1]], relief: 20,
    off: { name: 'off', mu: 0.68, B: 5.8, C: 1.32, roll: 170, loose: 1 },
    palette: ['#7d8a58', '#c47b44', '#d2a04c', '#b7bfbe'],
  },
  // the race circuit: mown grass, painted kerbs, a grandstand crowd
  circuit: {
    key: 'circuit', name: 'Circuit', desc: 'Purpose-built race track',
    ground: ['#8fa266', '#97a96c', '#89a062', '#9aab70'],
    slope: '#7d8f5a', shoulder: '#a7ab8c',
    surf: { tarmac: '#6d6b68', gravel: '#cdbd98', mud: '#8c7456', snow: '#e0e3e3' },
    tree: ['#6f8a55', '#7c9660', '#5f7a4c'], cypress: ['#4e6448'], trunk: '#6a5846',
    bush: ['#7f9460', '#8aa068'],
    rock: ['#b4b0a4', '#a8a498'], wall: ['#d9d4c8', '#cfcabd'],
    house: ['#efede6', '#e4e1d8'], roof: ['#5d6266', '#6a6e70'], door: '#3f5a6b',
    fence: '#8e8a80', hay: '#d8c48a', cone: '#e07a3c', tuft: '#8ea060', snowcap: '#ffffff',
    spect: ['#c8382c', '#2f5f8a', '#e8e4da', '#e3b23c', '#3d6b52', '#2a2824', '#d97a4a'],
    car: { body: '#c8382c', stripe: '#efe6d2' },
    dust: '#cbbf9f', precip: 'rain', treeKind: 'decid',
    sky: { day: '#d9e0e4', golden: '#efc9a2', night: '#121822' },
    light: { day: { sat: 1.12, con: 1.04 } },
    zones: [['field', 1]], village: 0,
    surfaces: [['tarmac', 1]], relief: 2,
    off: { name: 'off', mu: 0.72, B: 6.0, C: 1.34, roll: 160, loose: 1 },
    palette: ['#8fa266', '#c8382c', '#6d6b68', '#d9e0e4'],
  },
  // works, yards and docks: concrete, cinders and rust, a few birches gone wild between the sheds
  industrial: {
    key: 'industrial', name: 'Industrial', desc: 'Works, rail yards and docks',
    ground: ['#a8a294', '#b1a993', '#9d998d', '#aaa18a', '#a39f96'],
    slope: '#8b8475', shoulder: '#b7b0a0',
    surf: { tarmac: '#5f5e5c', gravel: '#9e968a', mud: '#7a6a58', snow: '#e0e3e3' },
    tree: ['#8b9a63', '#9aa56e', '#7f8f5c'], cypress: ['#5e6b4f'], trunk: '#d8d2c4',
    bush: ['#8f9762', '#9a9d6a'],
    rock: ['#a49f94', '#96918a'], wall: ['#c9c2b2', '#bdb5a3'],
    house: ['#c9c0ac', '#b9ae98', '#d3cbb9', '#a99c86'], roof: ['#6e7275', '#7a7d7c', '#8c5a44'], door: '#3f4a52',
    fence: '#6f6d68', hay: '#c9a86a', cone: '#e07a3c', tuft: '#a3a274', snowcap: '#ffffff',
    spect: ['#e07a3c', '#2f5f8a', '#e8e4da', '#e3b23c', '#3d6b52', '#2a2824', '#c8382c'],
    car: { body: '#e3b23c', stripe: '#2a2824' },
    dust: '#b4ab98', precip: 'rain', treeKind: 'decid',
    sky: { day: '#dcdcd6', golden: '#f0c69a', night: '#131821' },
    light: { day: { sun: 1.05, hemi: 0.85, bounce: '#7d786c', sat: 1.12, con: 1.1 }, golden: { exp: 1.12, sat: 1.06 } },
    zones: [['field', 2], ['scrub', 1]], village: 0,
    surfaces: [['tarmac', 2], ['gravel', 1]], relief: 3,
    off: { name: 'off', mu: 0.74, B: 6.0, C: 1.34, roll: 150, loose: 1 },
    palette: ['#a8a294', '#e3b23c', '#5f5e5c', '#8c5a44'],
  },
  // South Florida's river of grass: sawgrass marsh, cypress domes and hardwood hammocks, tea-dark water, limestone roads
  glades: {
    key: 'glades', name: 'Glades', desc: 'Sawgrass marsh and cypress swamp',
    ground: ['#8f9a5c', '#9aa264', '#848f55', '#a3a46a', '#8c8a58'],
    slope: '#6f7449', shoulder: '#b9b08a',
    surf: { gravel: '#d8cfb2', tarmac: '#6c6a66', mud: '#7d6c52', snow: '#e0e3e3' },
    tree: ['#5f7a45', '#6b8650', '#56703f', '#738c55'], cypress: ['#6f7f4c', '#7c8a52'], trunk: '#8a7a66',
    bush: ['#6f8a4c', '#7f9656', '#66804a'],
    rock: ['#d6cfb8', '#c9c1a8'], wall: ['#d9d2bf', '#cbc4b0'],
    house: ['#e9e4d6', '#d8e2dc', '#efe2c9', '#cfd9cf'], roof: ['#8a6a4e', '#5d6a6e', '#9b7b55'], door: '#4f6a6a',
    fence: '#8a7a66', hay: '#cdb47a', cone: '#e07a3c', tuft: '#b9ad6a', snowcap: '#ffffff',
    spect: ['#e07a3c', '#2f8a8a', '#f1ede4', '#e3b23c', '#3d6b52', '#d65a7a', '#2f5f8a'],
    car: { body: '#3d6b52', stripe: '#efe6d2' },
    dust: '#d8cfb2', precip: 'rain', treeKind: 'baldcypress',
    sky: { day: '#dfe4d8', golden: '#f2c48e', night: '#111a1c' },
    light: { golden: { exp: 1.05 } },
    zones: [['field', 3], ['forest', 2], ['scrub', 1.5]], village: 0.4,
    surfaces: [['gravel', 3], ['tarmac', 1]], relief: 2,
    off: { name: 'off', mu: 0.7, B: 5.9, C: 1.32, roll: 175, loose: 1 },
    palette: ['#8f9a5c', '#4f6a52', '#d8cfb2', '#f2c48e'],
  },
  // spring in the Japanese mountains: fresh green slopes, cherry blossom, dark cedar, rice terraces, grey tiled roofs
  sakura: {
    key: 'sakura', name: 'Sakura', desc: 'Cherry blossom and mountain shrines',
    ground: ['#93ad62', '#9fb86a', '#88a35a', '#a8bd74', '#8a9e5c'],
    slope: '#7d8c55', shoulder: '#c9c0a2',
    surf: { tarmac: '#66666a', gravel: '#c9bea2', mud: '#8a7458', snow: '#e8eaea', ice: '#dfe9ee' },
    tree: ['#f4b6c8', '#f7c8d6', '#efa9bf', '#fbd9e3'], cypress: ['#3f5a45', '#4a6650'], trunk: '#5a4438',
    bush: ['#6f9450', '#7fa45a', '#e88aa8', '#6a8a4a'],
    rock: ['#a9a79e', '#9c9a91', '#b8b6ad'], wall: ['#c2bfb5', '#b5b2a8'],
    house: ['#efe9dc', '#e6dfcf', '#8a6a4e', '#f4efe4'], roof: ['#737c88', '#68717d', '#7f8792', '#8a6f5e'], door: '#6a4a36',
    fence: '#7a5a42', hay: '#cdb47a', cone: '#e07a3c', tuft: '#a4b470', snowcap: '#ffffff',
    spect: ['#d8382c', '#2f4a6f', '#f6f2e8', '#e3b23c', '#3d6b52', '#d65a7a', '#2a2824'],
    car: { body: '#d8382c', stripe: '#f6f2e8' },
    dust: '#cfc4a6', precip: 'rain', treeKind: 'sakura',
    sky: { day: '#e8e6ea', golden: '#f4c8a8', night: '#121624' },
    zones: [['forest', 3], ['field', 2], ['orchard', 1.5]], village: 1.0,
    surfaces: [['tarmac', 3], ['gravel', 1]], relief: 14,
    off: { name: 'off', mu: 0.72, B: 5.9, C: 1.33, roll: 165, loose: 1 },
    palette: ['#f4b6c8', '#93ad62', '#4a4e54', '#d8382c'],
  },
  // a city in autumn (the Rämistrasse map): paving and garden courtyards, cream and sandstone facades, tiled roofs, the
  // trees turning and their leaves on the lawns and in the street (c8_zurich). Not offered for random stages (noRandom):
  // its scenery comes from a drawn map's own buildings
  zurich: {
    key: 'zurich', name: 'Zürich', desc: 'Autumn in the city: sandstone, tiled roofs, trams and falling leaves', noRandom: true,
    ground: ['#97a463', '#8e9c5c', '#a2a86a', '#8a955a', '#a09c62'], // autumn lawns: the streets, pavements and squares are paved over them
    slope: '#88884f', shoulder: '#bdb8ae',
    surf: { tarmac: '#5d5e61', gravel: '#b8b2a6', snow: '#e8eaea', mud: '#8a7b6a', ice: '#cfe1ea', sand: '#d9ad72' },
    tree: ['#c47b44', '#d2a04c', '#aa5b37', '#b98840', '#d8b04a', '#9a4a2e', '#7f8a48'], cypress: ['#4f7046'], trunk: '#5f5246', // turning: orange, gold, rust, a few still green
    bush: ['#a0703f', '#8d7d45', '#b8863a'],
    rock: ['#a9a59c', '#9c988f'], wall: ['#d6cfc0', '#c9c2b2'],
    house: ['#ece4d4', '#e2d8c4', '#efe8da', '#d9ccb2', '#cdc6b8', '#e6d9c2', '#dccaa8', '#cfd5cc', '#e9dcc4', '#f2ebdf'], roof: ['#9a5a44', '#a8644a', '#8a4e3c', '#7f5e52', '#5f6670'], door: '#4a3a30',
    fence: '#4a4c4f', hay: '#cdb47a', cone: '#e07a3c', tuft: '#a09a62', snowcap: '#ffffff',
    spect: ['#2f4a6f', '#f1ede4', '#3a3836', '#c8382c', '#6f6a62', '#d8c8a8', '#1f5aa6'],
    car: { body: '#1f5aa6', stripe: '#f2f2ee' },
    dust: '#c9c2b4', precip: 'rain', treeKind: 'tree',
    sky: { day: '#dfe6ec', golden: '#f0c9a6', night: '#121826' },
    light: { day: { hemi: 1.4, lift: [0.02, 0.02, 0.022] } },
    zones: [['field', 1]], village: 0,
    surfaces: [['tarmac', 1]], relief: 2,
    off: { name: 'off', mu: 0.98, B: 8.0, C: 1.5, roll: 40, loose: 0 },
    palette: ['#ece4d4', '#c47b44', '#1f5aa6', '#d2a04c'],
  },
  // the desert: ochre sand in dunes, a gravel plain, palms round an oasis, mud-brick walls; soft sand off the piste
  desert: {
    key: 'desert', name: 'Desert', desc: 'Dunes, oases and the rally bivouac',
    ground: ['#e2b77a', '#d9ab6c', '#e8c38a', '#d4a364', '#e0b475'],
    slope: '#cf9c5e', shoulder: '#d8b07a',
    surf: { tarmac: '#6e6a64', gravel: '#c4a274', snow: '#eeeeee', mud: '#8a6a4a', ice: '#cccccc', sand: '#d9ad72' },
    tree: ['#6f8a3a', '#7f9a44', '#5f7a32'], cypress: ['#5a6e34'], trunk: '#8a6a44',
    bush: ['#9a9a5a', '#8a8a4a', '#a8a066'],
    rock: ['#b07a4a', '#c08a58', '#9a6a40'], wall: ['#c9a06a', '#b8905c'],
    house: ['#d8b484', '#c9a070', '#e0c090'], roof: ['#c9a070', '#b89060'], door: '#6a4a30',
    fence: '#8a6a44', hay: '#d8b070', cone: '#e07a3c', tuft: '#b8a060', snowcap: '#ffffff',
    spect: ['#f1ede4', '#2f4a6f', '#c8382c', '#e3b23c', '#3a3836', '#6f4a2a'],
    car: { body: '#e8742c', stripe: '#1f2a33' },
    dust: '#e8c896', precip: 'rain', treeKind: 'palm',
    sky: { day: '#f0dcbc', golden: '#f4c08a', night: '#161420' },
    light: { day: { sun: 1.15, hemi: 0.6, hemiSky: '#9fb6d6', skyMix: 0.5, bounce: '#7a5e3c', fog: 1.4, con: 1.18 } },
    zones: [['field', 3], ['rocky', 1.2]], village: 0.3,
    surfaces: [['sand', 3], ['gravel', 1]], relief: 6,
    off: { name: 'off', mu: 0.6, B: 5.0, C: 1.3, roll: 260, loose: 1 },
    palette: ['#e2b77a', '#cf9c5e', '#e8742c', '#f0dcbc'],
  },
  // the Keys: coral sand, palms and sea grape, pastel houses on stilts, turquoise shallows all round
  keys: {
    key: 'keys', name: 'Keys', desc: 'Coral islands and turquoise sea',
    ground: ['#d9cfae', '#cfc8a2', '#bfc28f', '#e2d7b8', '#b3ba86'],
    slope: '#b5a985', shoulder: '#e6dcc0',
    surf: { tarmac: '#6f6e6b', gravel: '#e4d9bd', mud: '#9a8462', snow: '#e0e3e3' },
    tree: ['#5f9a5a', '#6aa564', '#4f8a50', '#7aae6a'], cypress: ['#4f7f4c'], trunk: '#a08a6e',
    bush: ['#6f9a58', '#7fa862', '#5f8a4f'],
    rock: ['#e3dccb', '#d6cfbc'], wall: ['#f1ece0', '#e8e1d2'],
    house: ['#f0a98c', '#8fd3c6', '#f3d36b', '#9dbcec', '#ee9fb8', '#b9dca0', '#ffffff'], roof: ['#f4f1ea', '#c7d1d4', '#d06a4a'], door: '#3f7f8a',
    fence: '#f1ece0', hay: '#d8c48a', cone: '#e07a3c', tuft: '#9fb176', snowcap: '#ffffff',
    spect: ['#e8556a', '#2fa5b0', '#f6f2e8', '#f2b43c', '#3d8a62', '#7a5ab0', '#2f6fb0'],
    car: { body: '#2fa5b0', stripe: '#f6f2e8' },
    dust: '#e9dfc4', precip: 'rain', treeKind: 'palm',
    sky: { day: '#dbeaf0', golden: '#f6c290', night: '#0f1a26' },
    light: { day: { sun: 0.92, exp: 0.92 } },
    zones: [['field', 3], ['scrub', 2], ['forest', 1]], village: 1.0,
    surfaces: [['tarmac', 3], ['gravel', 1]], relief: 2,
    off: { name: 'off', mu: 0.74, B: 6.0, C: 1.34, roll: 165, loose: 1 },
    palette: ['#3fb0b0', '#f4d6c8', '#6f6e6b', '#5f9a5a'],
  },
};

/* ---------- geometry prototypes & batching ---------- */
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _s4 = new THREE.Vector3(), _p4 = new THREE.Vector3();
function mkMat(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _e4.set(rx, ry, rz, 'YXZ'); _q4.setFromEuler(_e4); _p4.set(x, y, z); _s4.set(sx, sy, sz);
  return _m4.compose(_p4, _q4, _s4);
}
function prepProto(g) {
  const n = g.index ? g.toNonIndexed() : g;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', n.getAttribute('position').clone());
  return out;
}
const P = {};
function initProtos() {
  P.box = prepProto(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  P.boxC = prepProto(new THREE.BoxGeometry(1, 1, 1));
  P.cone6 = prepProto(new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0));
  P.cone7c = prepProto(new THREE.ConeGeometry(1, 1, 7, 1, false).translate(0, 0.5, 0));
  P.cone5 = prepProto(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0));
  P.cyl5 = prepProto(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0));
  P.cyl8 = prepProto(new THREE.CylinderGeometry(1, 1, 1, 8, 1, false).translate(0, 0.5, 0));
  P.hay = prepProto(new THREE.CylinderGeometry(0.72, 0.72, 1.25, 9, 1, false).rotateZ(Math.PI / 2).translate(0, 0.72, 0));
  P.ico = prepProto(new THREE.IcosahedronGeometry(1, 0));
  P.dodec = prepProto(new THREE.DodecahedronGeometry(1, 0));
  const r = [
    -.5, 0, .5, .5, 0, .5, 0, 1, .5,
    .5, 0, -.5, -.5, 0, -.5, 0, 1, -.5,
    -.5, 0, -.5, -.5, 0, .5, 0, 1, .5,
    -.5, 0, -.5, 0, 1, .5, 0, 1, -.5,
    .5, 0, .5, .5, 0, -.5, 0, 1, -.5,
    .5, 0, .5, 0, 1, -.5, 0, 1, .5,
  ];
  P.roof = new THREE.BufferGeometry();
  P.roof.setAttribute('position', new THREE.Float32BufferAttribute(r, 3));
}
class Batch {
  constructor() { this.p = []; this.c = []; }
  add(proto, m, c, vary = 0, rf = null) {
    const a = proto.attributes.position.array;
    let r = c.r, g = c.g, b = c.b;
    if (vary && rf) { const k = 1 + (rf() * 2 - 1) * vary; r *= k; g *= k; b *= k; }
    const e = m.elements, P_ = this.p, C_ = this.c;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      P_.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      C_.push(r, g, b);
    }
  }
  get empty() { return this.p.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
/* spatial hash for 2D (x,z) items */
class Hash2 {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  key(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
  insert(x, z, r, item) {
    const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = this.key(i, j); let a = this.m.get(k); if (!a) { a = []; this.m.set(k, a); } a.push(item);
    }
  }
  query(x, z, r, out) {
    out.length = 0;
    const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.m.get(this.key(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q++) { const it = a[q]; if (it._qs !== Hash2.stamp) { it._qs = Hash2.stamp; out.push(it); } }
    }
    Hash2.stamp++;
    return out;
  }
}
Hash2.stamp = 1;

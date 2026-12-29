/* What a player's presence in a race room may hold (src/g7_multi.js sends it). Everything a player sends goes through
   clean() before anyone else gets it: known fields only, of the right type and in a sane range. Anything else is left out. */
const n = (v, max = 1e5) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= max ? v : undefined;
const id = (v) => Number.isInteger(v) && v > 0 && v < 1e15 ? v : undefined; // a race's id: ms, as Date.now gives
const str = (re) => (v) => typeof v === 'string' && re.test(v) ? v : undefined;
const bool = (v) => v == null ? undefined : !!v;
const one = (v) => v ? 1 : undefined;
const nums = (len, max) => (v) => Array.isArray(v) && v.length === len && v.every(x => n(x, max) !== undefined) ? v : undefined;
const isO = (v) => v && typeof v === 'object' && !Array.isArray(v);
const obj = (shape, need) => (v) => {
  if (!isO(v)) return undefined;
  const o = {}; for (const k in shape) { const x = Object.hasOwn(v, k) ? shape[k](v[k]) : undefined; if (x !== undefined) o[k] = x; }
  return need.every(k => o[k] !== undefined) ? o : undefined;
};
const num = (max) => (v) => n(v, max);
const opt = (v) => typeof v === 'boolean' || n(v, 1e9) !== undefined || (typeof v === 'string' && v.length <= 24) ? v : undefined;
const dict = (re, max, f) => (v) => { if (!isO(v)) return undefined; const o = {}; for (const [k, x] of Object.entries(v).slice(0, max)) if (re.test(k)) { const y = f(x); if (y !== undefined) o[k] = y; } return o; };
const flash = obj({ t: num(1e5), s: num(1e6), lat: num(100), v: num(500) }, ['t', 's', 'lat']);
const SHAPE = {
  car: str(/^[a-z0-9]{1,20}$/), skin: str(/^[a-z0-9_-]{1,24}$/i), s: str(/^[a-z]{1,12}$/),
  race: obj({
    id, stage: str(/^[a-z0-9-]{1,40}$/), col: bool, phys: dict(/^[A-Za-z][A-Za-z0-9]{0,40}$/, 80, opt),
    set: obj({ tod: opt, weather: opt }, []), tr: obj({ dens: num(1), two: bool, time: num(3600), seed: num(1e10) }, ['dens', 'time', 'seed']),
  }, ['id', 'stage']),
  out: one, prog: num(1000), lap: num(1000), fin: num(1e6), crashed: bool, jd: num(2000),
  rw: nums(2, 1e5), // Alpine Lift's railway: [when the sender took the train, its due], seconds on the race's clock
  fl: (v) => Array.isArray(v) ? v.slice(-4).map(flash).filter(Boolean) : undefined,
  hst: id, ld: id, rdy: id, busy: one, t: num(1e14), go: num(1e14), wt: num(100),
  ck: dict(/^[0-9a-f]{12}$/, 12, nums(2, 1e14)),
  pose: nums(6, 1e5), v: num(500), vel: nums(3, 500),
  crash: obj({ n: num(1e6), dx: num(1e3), dz: num(1e3), sev: num(10), roll: num(10), seed: num(1e10), vx: num(500), vz: num(500), imp: num(1000), mat: str(/^[a-z]{1,16}$/) }, ['n']),
  lift: nums(6, 1e5),
  // the public room's vote: the one running it says which round, the six stages and how long is left (ms); everyone's own vote
  pv: obj({ r: id, o: (v) => Array.isArray(v) && v.length <= 6 && v.every(s => /^[a-z0-9-]{1,40}$/.test(s)) ? v : undefined, left: num(120000) }, ['r', 'o', 'left']),
  vt: obj({ r: id, s: str(/^[a-z0-9-]{1,40}$/), w: str(/^(sig|clear|wet)$/), h: (v) => v === 'sig' || v === 0 || v === 1 || v === 2 ? v : undefined }, ['r']),
};
const all = obj({ ...SHAPE, nick: (v) => typeof v === 'string' ? v.slice(0, 60) : undefined, uni: str(/^[a-z0-9-]{1,24}$/) }, []); // uni: the university pill (src/a4_unis.js; the game checks it is one, g8u_uni)
export const clean = (p) => all(p) || {};

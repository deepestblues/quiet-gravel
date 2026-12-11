// the stages and cars there are: stages.gen.js is read from the game's source by ../stages.js (npm run site)
import { GOLD, CARS, HIGHWAY } from './stages.gen.js';
export { CARS };
// SQL: col is one of the game's cars, bound as ...CARS after the statement's other values
export const carIn = (col) => `${col} IN (${CARS.map(() => '?').join(', ')})`;
const TEST_RE = /^(test|best|old)-[a-z0-9]{1,20}@1$/; // the tests' own stages

// the shortest time taken for a run, 0 for a stage or car that doesn't exist: well below what anyone has driven (the
// fastest so far are 0.92 of gold), so it keeps out only what can't be. A day's stage
// counts from the day before to the day after (time zones, a run over midnight). TEST_STAGES: a local server only (npm run dev)
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function dayOff(stage) {
  const m = /^daily-(\d{4})(\d\d)(\d\d)@1$/.exec(stage); if (!m) return null;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3]); return new Date(t).toISOString().slice(0, 10).replace(/-/g, '') === m[1] + m[2] + m[3] ? (Date.now() - t) / 86400e3 : null;
}
export function stageOk(stage, env) { if (own(GOLD, stage) || roadOf(stage)) return true; const d = dayOff(stage); return (d != null && d > -1 && d < 3) || (!!env.TEST_STAGES && TEST_RE.test(stage)); }
export function floorOf(stage, car, env) {
  if (!CARS.includes(car)) return 0;
  if (own(GOLD, stage)) return GOLD[stage] * 0.75;
  const d = dayOff(stage); return d != null && d > -1 && d < 2 ? 30 : env.TEST_STAGES && TEST_RE.test(stage) ? 10 : 0;
}

// the highway's boards (the Traffic tab): one per direction, time limit and traffic level (1-5),
// "highway-<one|two>-<seconds>-<level>@1". Their score is a distance in metres, the further the better (stored in the
// time column); nobody gets further than the road is long. They have no ghosts (floorOf is 0 for them)
const HW_RE = /^highway-(one|two)-(\d{1,4})-([1-5])@1$/;
function roadOf(stage) { const m = HW_RE.exec(stage); return m && HIGHWAY.times.includes(+m[2]) ? +m[2] * HIGHWAY.rate + HIGHWAY.runout : 0; }
export const further = (stage) => !!roadOf(stage);
export const isDaily = (stage) => /^daily-\d{8}@1$/.test(stage); // the daily stage (src/g9d_daily.js)
// a campaign stage's gold time (s), 0 for any other board
export const goldOf = (stage) => own(GOLD, stage) ? GOLD[stage] : 0;
export function distOk(stage, car, d) { const L = roadOf(stage); return !!L && CARS.includes(car) && d >= 50 && d <= L; }

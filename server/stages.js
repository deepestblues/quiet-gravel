// node stages.js (part of `npm run site`): writes src/stages.gen.js, what the Worker accepts times for, read from the game's
// own source: every stage's board key ("<id>@<record version>") with its gold time, the cars, and the highway's road.
// It runs in the production deploy, beside the Cloudflare key, and reads files anyone may change (src/ needs no owner
// review), so it reads them as data only: `lit` is a strict parser for the literals it needs (objects, arrays, numbers,
// stage ids as keys, comments) and throws on anything else. Never eval, `new Function` or `vm` here.
const fs = require('fs'), path = require('path'), src = (f) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');

// Parses the one literal that starts where `re` (which must end with the literal's first character) matches in `s`:
// { key: value, ... } with keys a bare word or a quoted id ('a-z', '0-9', '-'), [ value, ... ], plain decimal numbers,
// trailing commas, // and /* */ comments. Anything else (a call, a name, a string value, an operator) is an error.
function lit(s, re) {
  const m = re.exec(s);
  if (!m) throw new Error('stages.js: no match for ' + re);
  let i = m.index + m[0].length - 1;
  const fail = (what) => { throw new Error(`stages.js: ${what} at ${JSON.stringify(s.slice(i, i + 40))} (${re})`); };
  const skip = () => {
    for (;;) {
      if (/\s/.test(s[i])) i++;
      else if (s.startsWith('//', i)) { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; }
      else if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); if (e < 0) fail('unclosed comment'); i = e + 2; }
      else return;
    }
  };
  const take = (rx) => { rx.lastIndex = i; const t = rx.exec(s); if (!t) return null; i += t[0].length; return t; };
  const KEY = /'([a-z0-9-]+)'|([a-z][a-z0-9]*)/y, NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?![\w$.])/y;
  const value = (depth) => {
    if (depth > 8) fail('too deep');
    skip();
    if (s[i] === '{') {
      i++; const o = {};
      for (;;) {
        skip(); if (s[i] === '}') { i++; return o; }
        const k = take(KEY); if (!k) fail('expected a key');
        const key = k[1] || k[2];
        if (Object.prototype.hasOwnProperty.call(o, key)) fail('duplicate key ' + key);
        skip(); if (s[i] !== ':') fail('expected :'); i++;
        o[key] = value(depth + 1);
        skip(); if (s[i] === ',') i++; else if (s[i] !== '}') fail('expected , or }');
      }
    }
    if (s[i] === '[') {
      i++; const a = [];
      for (;;) {
        skip(); if (s[i] === ']') { i++; return a; }
        a.push(value(depth + 1));
        skip(); if (s[i] === ',') i++; else if (s[i] !== ']') fail('expected , or ]');
      }
    }
    const n = take(NUM); if (!n) fail('expected a number, [ or {');
    return +n[0];
  };
  return value(0);
}

const stages = src('g0_stages.js');
const ids = [...stages.slice(0, stages.indexOf('const MEDALS')).matchAll(/^  \{ id: '([a-z0-9-]+)'/gm)].map(m => m[1]);
const medals = lit(stages, /^const MEDALS = \{/m), vers = lit(src('g_game.js'), /^const RECORD_VERSIONS = \{/m);
const cars = [...src('d3_cars.js').matchAll(/^  ([a-z0-9]+): \{\n    mode: '/gm)].map(m => m[1]);
// nothing may go missing quietly: a stage left out would refuse every time driven on it
const odd = Object.keys(medals).filter(k => !ids.includes(k)).concat(ids.filter(k => !medals[k]), Object.keys(vers).filter(k => !ids.includes(k)));
if (odd.length || ids.length < 20 || !cars.includes('cuneo')) throw new Error('stages.js could not read the game: ' + (odd.join(', ') || `${ids.length} stages, cars ${cars}`));
const bad = ids.filter(id => !(Array.isArray(medals[id]) && medals[id].length === 3 && medals[id].every(t => t > 0)))
  .concat(Object.keys(vers).filter(id => !(Number.isInteger(vers[id]) && vers[id] > 0)));
if (bad.length) throw new Error('stages.js: odd medals or record versions for ' + bad.join(', '));
const gold = Object.fromEntries(ids.map(id => [`${id}@${vers[id] || 1}`, medals[id][0]]));
// the stages' and cars' names, for the stats page (Held times): plain text only (letters, digits, spaces, & . -), nothing
// else is let through, and they are only ever written out by JSON.stringify and shown escaped
const NAME_RE = /^[\p{L}\p{N} &.-]{1,40}$/u, named = (pairs, what) => { for (const [k, n] of pairs) if (!NAME_RE.test(n)) throw new Error(`stages.js: odd ${what} name for ${k}`); return Object.fromEntries(pairs); };
const names = named([...stages.matchAll(/^  \{ id: '([a-z0-9-]+)', name: '([^'\\\n]{1,40})'/gm)].filter(m => ids.includes(m[1])).map(m => [m[1], m[2]]), 'stage');
const carNames = named([...src('d3_cars.js').matchAll(/^  ([a-z0-9]+): \{\n    mode: '[a-z]+', name: '([^'\\\n]{1,40})'/gm)].filter(m => cars.includes(m[1])).map(m => [m[1], m[2]]), 'car');
if (Object.keys(names).length !== ids.length || Object.keys(carNames).length !== cars.length) throw new Error('stages.js could not read the names: ' + JSON.stringify({ names, carNames }));
// the highway (Traffic tab): its time limits and how long its road is for each (time × RATE + RUNOUT, g9t_traffic)
const tr = src('g9t_traffic.js'), trNum = (k) => +new RegExp('\\b' + k + ': (\\d+)').exec(tr)[1];
const highway = { times: lit(tr, /\bTIMES: \[/), rate: trNum('RATE'), runout: trNum('RUNOUT') };
if (!highway.times.length || !highway.times.every(t => t > 0) || !(highway.rate > 0) || !(highway.runout > 0)) throw new Error('stages.js could not read the highway: ' + JSON.stringify(highway));
fs.writeFileSync(path.join(__dirname, 'src/stages.gen.js'), `// generated by server/stages.js, never edited by hand\nexport const GOLD = ${JSON.stringify(gold)};\nexport const CARS = ${JSON.stringify(cars)};\nexport const HIGHWAY = ${JSON.stringify(highway)};\nexport const NAMES = ${JSON.stringify(names)};\nexport const CAR_NAMES = ${JSON.stringify(carNames)};\n`);
console.log(`${ids.length} stages, ${cars.length} cars`);

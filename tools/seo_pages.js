#!/usr/bin/env node
/* The website's pages for search engines and AI assistants, written into server/public by `npm run site`:
     /about       server/seo/about.html: what the game is, its modes, every stage with its blurb, the cars, the keys, questions
     /llms.txt    server/seo/llms.txt: the same in Markdown, for language models (llmstxt.org)
     /sitemap.xml server/seo/sitemap.xml
   ({{STAGES}}, {{CARS}}, {{STAGE_LIST_MD}}, {{CAR_LIST_MD}}, {{N_STAGES}}, {{N_CARS}} in the templates are filled from the game's
   own source, so the pages never fall behind it.) /robots.txt is the Worker's (server/src/index.js): the test site's says no.
   The game's page (/) carries its own title, description and structured data in server/head.html, which says
   "24 stages" and "7 cars" as plain text: this stops the build if those no longer match, so they are changed with the game.
   The deploy runs this with the Cloudflare key in its environment: it only reads src/ as text (regular expressions), never
   evaluates it. Usage: node tools/seo_pages.js <out dir> */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), out = process.argv[2];
if (!out) { console.error('usage: node tools/seo_pages.js <out dir>'); process.exit(1); }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const STR = "'((?:[^'\\\\]|\\\\.)*)'"; // a single-quoted JS string
const unq = (s) => s.replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (_, u, c) => u ? String.fromCharCode(parseInt(u, 16)) : c); // ’ and \'
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fail = (m) => { console.error('seo_pages: ' + m); process.exit(1); };

// the stages: id, name and blurb from STAGES; their order and seasons from SEASONS (g0_stages)
const g0 = read('src/g0_stages.js'), stages = {};
for (const m of g0.matchAll(new RegExp(`\\{ id: ${STR}, name: ${STR}[\\s\\S]*?blurb: ${STR}`, 'g'))) stages[unq(m[1])] = { name: unq(m[2]), blurb: unq(m[3]) };
const seasons = [...g0.matchAll(new RegExp(`\\{ key: ${STR}, name: ${STR}, stages: \\[([^\\]]*)\\]`, 'g'))]
  .map(m => ({ name: unq(m[2]), ids: [...m[3].matchAll(new RegExp(STR, 'g'))].map(x => unq(x[1])) }));
if (!seasons.length) fail('no SEASONS found in src/g0_stages.js');
for (const s of seasons) for (const id of s.ids) if (!stages[id]) fail(`stage ${id} has no name or blurb in src/g0_stages.js`);
const nStages = seasons.reduce((n, s) => n + s.ids.length, 0);

// the cars (d3_cars): name, the car it is a homage to, its role
const cars = [...read('src/d3_cars.js').matchAll(new RegExp(`mode: 'rally', name: ${STR}, homage: ${STR}[^\\n]*?role: ${STR}`, 'g'))]
  .map(m => ({ name: unq(m[1]), homage: unq(m[2]), role: unq(m[3]) }));
if (!cars.length) fail('no cars found in src/d3_cars.js');

const head = read('server/head.html');
for (const [n, what] of [[nStages, 'stages'], [cars.length, 'cars']]) if (!head.includes(`${n} ${what}`)) fail(`server/head.html doesn't say "${n} ${what}": change its description and structured data to match the game`);

const fill = (t) => t
  .replace(/\{\{STAGES\}\}/g, seasons.map(s => `<h3>${esc(s.name)}</h3>\n<dl class="stages">\n` +
    s.ids.map(id => `<dt>${esc(stages[id].name)}</dt><dd>${esc(stages[id].blurb)}</dd>`).join('\n') + '\n</dl>').join('\n'))
  .replace(/\{\{CARS\}\}/g, '<ul class="cars">\n' + cars.map(c => `<li><b>${esc(c.name)}</b> <span>${esc(c.role)}: ${esc(c.homage)}</span></li>`).join('\n') + '\n</ul>')
  .replace(/\{\{STAGE_LIST_MD\}\}/g, seasons.map(s => `### ${s.name}\n\n` + s.ids.map(id => `- **${stages[id].name}**: ${stages[id].blurb}`).join('\n')).join('\n\n'))
  .replace(/\{\{CAR_LIST_MD\}\}/g, cars.map(c => `- **${c.name}** (${c.role}): ${c.homage}`).join('\n'))
  .replace(/\{\{N_STAGES\}\}/g, String(nStages)).replace(/\{\{N_CARS\}\}/g, String(cars.length));

fs.mkdirSync(out, { recursive: true });
for (const f of ['about.html', 'llms.txt', 'sitemap.xml']) {
  const t = fill(read('server/seo/' + f));
  const left = t.match(/\{\{[A-Z_]+\}\}/); if (left) fail(`${f}: ${left[0]} not filled`);
  fs.writeFileSync(path.join(out, f), t);
}
console.log(`seo_pages: about.html, llms.txt, sitemap.xml (${nStages} stages, ${cars.length} cars)`);

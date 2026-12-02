// node tools/names_test.js: names the filter (src/a3_names.js) must refuse and must let through
const N = require('../src/a3_names.js');
const bad = ['BobRaper', 'Mr bih', 'Chud', 'bob killer', 'fuck', 'f u c k', 'FuuuCK you', 'sh1t', 'n1gg3r', 'a$$', 'big_dick', 'Hurensohn', 'Arschloch', 'xXpussyXx', 'fück', 'Rape', 'cazzo', 'b.i.t.c.h', 'BIGSLUT', 'fu ck', 'Nigggger'];
const ok = ['hanno', 'uziton', 'Amin', 'Moritz', 'Max', 'Edoardo Mazza', 'Drake', 'theBigC07', 'Driver 67', 'Driver 16', 'Driver 88', 'Driver 69', 'Grape', 'Therapist', 'Mr Apex', 'Cassandra', 'Classic', 'Dickens', 'Essex', 'Assassin', 'Titan', 'Analyst', 'Cucumber', 'Scraper', 'Marsch', 'Peacock', 'Torpedo', 'Hancock', 'Figaro', 'Sebastian', 'Matthias', 'Hannes', 'Bassist', 'Uhura', 'Jürgen', 'Matsushita', 'Schumacher', 'Kimi', 'Montenegro', 'Shanks', 'Spike', 'Rapid', 'Raphael', 'Speedo', 'Michael', 'Pass Master', 'Lukas Hitz', 'Fuchs', 'Sussex', 'Swank'];
const f = bad.filter(n => !N.bad(n)).map(n => 'let through: ' + n).concat(ok.filter(n => N.bad(n)).map(n => 'refused: ' + n));
console.log(f.length ? 'NAMES TEST FAILED\n  ' + f.join('\n  ') : 'NAMES TEST PASSED'); process.exit(f.length ? 1 : 0);

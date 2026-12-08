// node tools/moderate.js find <name> | remove <name> | ban <ip:..., dev:... or acc:<id>> [why] | unban <ip:..., dev:... or acc:<id>>
//   | penalty <stage@v> <time> <seconds> <name> | notice "<name>" "<text>"
// Writes the SQL to a file and prints the command that runs it (wrangler's --file). Never paste the SQL into a shell
// yourself: a player's name may hold $( ) and the shell runs what is inside, even within double quotes.
// Put the name in single quotes when you type it: node tools/moderate.js find 'their name'
// find: a name's runs with their device and address (ban by device first: an address can be a whole dorm). remove: takes a
// name off every board, its ghosts included (the next record brings a ghost back). A fake time: find it, remove it, ban its device.
// penalty: adds seconds to one run (that name's row on that stage with that time), takes its ghost off the stage (the next
// record brings a leader's ghost back) and records a fix (table fixes), so that player's own best, campaign time and ghost
// of that run follow on every device and in the account. notice: a message for that name's account or device, shown once
// in the game (table notices).
const [op, ...rest] = process.argv.slice(2), q = (s) => "'" + String(s).replace(/'/g, "''") + "'", name = q(rest.join(' ').trim().toLowerCase());
const key = rest[0] && /^ip:[0-9a-f.:/]+$|^dev:[0-9a-f]{32}$|^acc:\d+$/.test(rest[0]) && q(rest[0]);
const sql = op === 'find' && rest[0] ? `SELECT stage, car, name, time, datetime(created/1000,'unixepoch') AS at, 'ip:'||ip AS ip, 'dev:'||dev AS dev, acc FROM times WHERE lower(trim(name)) = ${name} ORDER BY created DESC LIMIT 100;`
  : op === 'remove' && rest[0] ? `DELETE FROM ghosts WHERE lower(trim(name)) = ${name}; DELETE FROM held_ghosts WHERE id IN (SELECT id FROM times WHERE lower(trim(name)) = ${name}); DELETE FROM times WHERE lower(trim(name)) = ${name};`
  : op === 'penalty' && rest.length >= 4 && +rest[1] > 0 && +rest[2] > 0 ? (() => { const st = q(rest[0]), t = +rest[1], s = +rest[2], n = q(rest.slice(3).join(' ').trim().toLowerCase());
    return `INSERT INTO fixes (acc, dev, stage, from_t, to_t, created) SELECT acc, dev, stage, time, round(time + ${s}, 2), ${Date.now()} FROM times WHERE stage = ${st} AND time = ${t} AND lower(trim(name)) = ${n}; UPDATE times SET time = round(time + ${s}, 2) WHERE stage = ${st} AND time = ${t} AND lower(trim(name)) = ${n}; DELETE FROM ghosts WHERE stage = ${st} AND time = ${t} AND lower(trim(name)) = ${n};`; })()
  : op === 'notice' && rest.length === 2 && rest[1].trim() ? `INSERT INTO notices (acc, dev, text, created) SELECT acc, dev, ${q(rest[1].trim())}, ${Date.now()} FROM times WHERE lower(trim(name)) = ${q(rest[0].trim().toLowerCase())} ORDER BY created DESC LIMIT 1;`
  : op === 'ban' && key ? `INSERT OR REPLACE INTO bans (k, why, created) VALUES (${key}, ${q(rest.slice(1).join(' '))}, ${Date.now()});`
  : op === 'unban' && key ? `DELETE FROM bans WHERE k = ${key};` : null;
if (!sql) { console.log('node tools/moderate.js find <name> | remove <name> | ban <ip:..., dev:... or acc:<id>> [why] | unban <ip:..., dev:... or acc:<id>> | penalty <stage@v> <time> <seconds> <name> | notice "<name>" "<text>"'); process.exit(1); }
console.log(require('./sqlfile.js')(sql, 'moderate'));

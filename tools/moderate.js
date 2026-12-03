// node tools/moderate.js find <name> | remove <name> | ban <ip:... or dev:...> [why] | unban <ip:... or dev:...>
// Prints the SQL; run it with: cd server && npx wrangler d1 execute quiet-gravel --remote --command "<SQL>"
// find: a name's runs with their device and address (ban by device first: an address can be a whole dorm). remove: takes a
// name off every board, its ghosts included (the next record brings a ghost back). A fake time: find it, remove it, ban its device.
const [op, ...rest] = process.argv.slice(2), q = (s) => "'" + String(s).replace(/'/g, "''") + "'", name = q(rest.join(' ').trim().toLowerCase());
const key = rest[0] && /^ip:[0-9a-f.:/]+$|^dev:[0-9a-f]{32}$/.test(rest[0]) && q(rest[0]);
const sql = op === 'find' && rest[0] ? `SELECT stage, car, name, time, datetime(created/1000,'unixepoch') AS at, 'ip:'||ip AS ip, 'dev:'||dev AS dev, acc FROM times WHERE lower(trim(name)) = ${name} ORDER BY created DESC LIMIT 100;`
  : op === 'remove' && rest[0] ? `DELETE FROM ghosts WHERE lower(trim(name)) = ${name}; DELETE FROM times WHERE lower(trim(name)) = ${name};`
  : op === 'ban' && key ? `INSERT OR REPLACE INTO bans (k, why, created) VALUES (${key}, ${q(rest.slice(1).join(' '))}, ${Date.now()});`
  : op === 'unban' && key ? `DELETE FROM bans WHERE k = ${key};` : null;
console.log(sql || 'node tools/moderate.js find <name> | remove <name> | ban <ip:... or dev:...> [why] | unban <ip:... or dev:...>'); process.exit(sql ? 0 : 1);

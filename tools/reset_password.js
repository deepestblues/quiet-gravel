// node tools/reset_password.js <username>: sets a new password on an account that forgot its own and logs its devices out.
// Asks for the password, writes the SQL to a file and prints the command that runs it (wrangler's --file: a name may hold
// $( ), which a shell would run if the SQL were pasted into --command "...")
const c = require('crypto'), NAMES = require('../src/a3_names.js'), name = process.argv[2];
if (!name) { console.log('node tools/reset_password.js <username>'); process.exit(1); }
const rl = require('readline').createInterface({ input: process.stdin, output: process.stderr });
rl.question('New password (at least 5 characters): ', (pw) => {
  rl.close(); if (pw.length < 5) { console.error('Too short.'); process.exit(1); }
  // as ACCT.stretch (src/g8a_account.js) and the server (server/src/accounts.js) do
  const salt = c.randomBytes(16).toString('hex'), key = c.pbkdf2Sync(pw.normalize('NFKC'), salt, 200000, 32, 'sha256').toString('hex');
  const hash = c.createHash('sha256').update(salt + key).digest('hex'), nk = NAMES.tidy(name).replace(/[A-Z]/g, x => x.toLowerCase()).replace(/'/g, "''");
  console.log(require('./sqlfile.js')(`DELETE FROM sessions WHERE acc = (SELECT id FROM accounts WHERE nk = '${nk}'); UPDATE accounts SET salt = '${salt}', hash = '${hash}' WHERE nk = '${nk}';`, 'reset'));
});

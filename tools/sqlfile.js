// For tools/moderate.js and tools/reset_password.js: writes SQL to a file of its own in the temp folder and returns what to
// print: the SQL to read, and the command that runs the file. The SQL holds players' names, which may hold $( ) or `
// that a shell runs, so it never goes into a command line: wrangler reads it from the file.
const fs = require('fs'), os = require('os'), path = require('path');
module.exports = (sql, what) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-' + what + '-')), file = path.join(dir, what + '.sql');
  fs.writeFileSync(file, sql + '\n', { mode: 0o600 });
  const q = "'" + file.replace(/'/g, "'\\''") + "'";
  return `${sql}\n\nRun it (from the repository):\n  cd server && npx wrangler d1 execute quiet-gravel --remote --file ${q}\n(the test site: DB --env staging in place of quiet-gravel)`;
};

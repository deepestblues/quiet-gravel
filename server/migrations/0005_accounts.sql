-- Accounts (src/accounts.js): an optional username + password, so one player's progress and times are shared by their
-- devices. Additive only: times gain a nullable acc column, everything else is new tables.
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  nk TEXT NOT NULL UNIQUE,   -- the name as it is compared (nkOf)
  salt TEXT NOT NULL,        -- the browser stretches the password with it (PBKDF2); the password itself is never sent
  hash TEXT NOT NULL,        -- SHA-256 of the stretched key
  epoch INTEGER NOT NULL DEFAULT 0, -- counts campaign resets
  created INTEGER NOT NULL
);
CREATE TABLE sessions (token TEXT PRIMARY KEY, acc INTEGER NOT NULL, created INTEGER NOT NULL); -- token: SHA-256 of the cookie
CREATE TABLE saves (acc INTEGER PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL);
CREATE TABLE save_ghosts (acc INTEGER NOT NULL, k TEXT NOT NULL, camp INTEGER NOT NULL, time REAL NOT NULL, data TEXT NOT NULL, PRIMARY KEY (acc, k));
CREATE TABLE attempts (k TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX attempts_k ON attempts (k, created);
ALTER TABLE times ADD COLUMN acc INTEGER;
CREATE INDEX times_dev ON times (dev);
CREATE INDEX times_name ON times (lower(trim(name)));

-- Server secrets made by the Worker itself on first use (src/guard.js secret()): random values that never leave the
-- server, so nothing has to be set by hand on a deploy. 'salt': the key for the made-up salt of a name without an account
-- (src/accounts.js). Additive only.
CREATE TABLE secrets (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;

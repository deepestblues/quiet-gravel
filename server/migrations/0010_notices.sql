-- Notices for one player (an account, a device, or both: whichever the game asks with), shown once in the game as a card
-- (src/index.js /api/notice, g8a_account NOTE): e.g. a time that was given a penalty by hand. tools/moderate.js notice prints
-- the SQL. Additive only.
CREATE TABLE notices (id INTEGER PRIMARY KEY, acc INTEGER, dev TEXT, text TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER);
CREATE INDEX notices_acc ON notices (acc);
CREATE INDEX notices_dev ON notices (dev);
-- Fixes: one run of one player that was given a penalty by hand: on that stage (key id@version) a time of from_t (to
-- 0.006) is to_t from now on, in the account's save (merged on every sync) and on the device (the game applies them when
-- it asks for notices), so neither brings the old time back. tools/moderate.js penalty writes one.
CREATE TABLE fixes (id INTEGER PRIMARY KEY, acc INTEGER, dev TEXT, stage TEXT NOT NULL, from_t REAL NOT NULL, to_t REAL NOT NULL, created INTEGER NOT NULL);
CREATE INDEX fixes_acc ON fixes (acc);
CREATE INDEX fixes_dev ON fixes (dev);

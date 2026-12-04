-- Notices for one player (an account, a device, or both: whichever the game asks with), shown once in the game as a card
-- (src/index.js /api/notice, g8a_account NOTE): e.g. a time that was given a penalty by hand. tools/moderate.js notice prints
-- the SQL. Additive only.
CREATE TABLE notices (id INTEGER PRIMARY KEY, acc INTEGER, dev TEXT, text TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER);
CREATE INDEX notices_acc ON notices (acc);
CREATE INDEX notices_dev ON notices (dev);

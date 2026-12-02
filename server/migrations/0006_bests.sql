-- Only a player's best time per stage and car is kept from now on (src/index.js: submit updates the row in place), so the
-- boards stay small. Additive only: older rows stay, the board still takes the best of them.
CREATE INDEX times_acc ON times (acc, stage) WHERE acc IS NOT NULL; -- an account's rows
-- How many times an address sent something in the minute that began at t (flood protection; it used to count the stored runs)
CREATE TABLE hits (ip TEXT PRIMARY KEY, t INTEGER NOT NULL, n INTEGER NOT NULL) WITHOUT ROWID;

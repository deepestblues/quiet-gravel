-- How many devices the counter (src/stats.js seen()) has met for the first time today from each address, so made-up
-- device ids can't fill `seen` and `devices` (or use up the day's database writes). k: the Zürich day and a keyed hash of
-- the address (never the address itself); yesterday's rows are deleted. Additive only.
CREATE TABLE newdevs (k TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;

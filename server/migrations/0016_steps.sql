-- How far new players get, as plain tallies a day (src/stats.js step()): how many started the tutorial, finished it,
-- skipped it, chose a username, started and finished stage 1, finished another run, joined an online room, finished an online race. No device, address or name: each device reports
-- each step once (the game remembers which, qg:steps), and only devices new since this table. Additive only.
CREATE TABLE steps (day TEXT NOT NULL, step TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, step)) WITHOUT ROWID;

-- Players a day (src/stats.js): every device that opens the game, once per day (Zürich time), and the day each device
-- was first seen. A device is the game's random id (qg:device), nothing else about the player. Additive only.
CREATE TABLE seen (day TEXT NOT NULL, dev TEXT NOT NULL, PRIMARY KEY (day, dev)) WITHOUT ROWID;
CREATE TABLE devices (dev TEXT PRIMARY KEY, first TEXT NOT NULL) WITHOUT ROWID;

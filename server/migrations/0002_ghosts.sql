-- The fastest run's ghost per stage ("<stage id>@<record version>", as in times): the leader's ghost players can race.
-- data is the game's own ghost encoding (Int16 poses at 20 Hz, base64; ox/oz its origin, sc its scale), a few hundred KB at most.
CREATE TABLE ghosts (
  stage TEXT PRIMARY KEY,
  car TEXT NOT NULL,
  name TEXT NOT NULL,
  time REAL NOT NULL,
  ox REAL NOT NULL,
  oz REAL NOT NULL,
  sc REAL NOT NULL DEFAULT 20,
  data TEXT NOT NULL,
  created INTEGER NOT NULL,
  ip TEXT
);

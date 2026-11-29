-- One row per finished run (a stage) or best lap (a circuit). stage is "<stage id>@<record version>",
-- so a stage whose layout changes starts a fresh board.
CREATE TABLE times (
  id INTEGER PRIMARY KEY,
  stage TEXT NOT NULL,
  car TEXT NOT NULL,
  name TEXT NOT NULL,
  time REAL NOT NULL,
  created INTEGER NOT NULL,
  ip TEXT
);
CREATE INDEX times_stage ON times (stage, time);
CREATE INDEX times_ip ON times (ip, created);

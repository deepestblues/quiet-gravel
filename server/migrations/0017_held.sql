-- Suspicious new fastest times (src/held.js): held is why ('gap' or 'gold'), NULL for a time on the public board. A held
-- time shows only to its own player until Hanno approves or rejects it on the stats page; its ghost waits in held_ghosts
-- (id: the times row) instead of becoming the leader's ghost.
ALTER TABLE times ADD COLUMN held TEXT;
CREATE TABLE held_ghosts (
  id INTEGER PRIMARY KEY,
  ox REAL NOT NULL,
  oz REAL NOT NULL,
  sc REAL NOT NULL DEFAULT 20,
  data TEXT NOT NULL,
  created INTEGER NOT NULL
);

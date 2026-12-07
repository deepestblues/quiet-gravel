-- "Beat my ghost" links (quietgravel.com/g/<id>): a run a player chose to share, for the friends they send the link to.
-- id: 10 random letters and digits, the link's only key (unguessable, never listed). stage is "<id>@<record version>",
-- data the game's own ghost encoding (as in ghosts). dev / acc: whose it is, so Delete my data takes it; ip for abuse,
-- cleared after 30 days like the others. sname / cname: the stage's and car's names for the link's preview, as the game sent
-- them (checked like a username). Every row goes 90 days after it was made (sweep.js). Additive only.
CREATE TABLE shared_ghosts (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL,
  car TEXT NOT NULL,
  name TEXT NOT NULL,
  sname TEXT,
  cname TEXT,
  time REAL NOT NULL,
  ox REAL NOT NULL,
  oz REAL NOT NULL,
  sc REAL NOT NULL,
  data TEXT NOT NULL,
  created INTEGER NOT NULL,
  dev TEXT NOT NULL,
  acc INTEGER,
  ip TEXT
);
CREATE INDEX shared_ghosts_created ON shared_ghosts (created);
CREATE INDEX shared_ghosts_dev ON shared_ghosts (dev, stage, car, time);
CREATE INDEX shared_ghosts_acc ON shared_ghosts (acc);

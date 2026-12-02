-- A name given to a device in place of one that isn't allowed: the server uses it for that device's times and the game
-- takes it over once (the player can still pick another afterwards). Additive only.
CREATE TABLE renames (dev TEXT PRIMARY KEY, name TEXT NOT NULL);

-- The paint the car wore on the leader's run (a SKINS key from d3_cars, NULL: the factory's or a run from before), so
-- watching the leader shows their car as they drove it. A held run's waits with its ghost (held.js).
ALTER TABLE ghosts ADD COLUMN skin TEXT;
ALTER TABLE held_ghosts ADD COLUMN skin TEXT;

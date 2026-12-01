-- The device a time was driven on: a random id the game makes once and keeps in its local storage (qg:device), so the
-- board shows one row per device instead of one per name and car. Additive only: rows from before it keep dev NULL
-- (the board groups those by name), nothing is deleted or rewritten.
ALTER TABLE times ADD COLUMN dev TEXT;
CREATE INDEX times_stage_dev ON times (stage, dev, time);

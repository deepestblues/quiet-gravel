-- Players a day before the counter (0008, live 2026-12-04 16:50): the days come from the leaderboard instead. Every
-- player who set a time is a player that day, new on the first day they set one (a pre-device row is its name,
-- 'name:<name>'). Fewer than really played: only the best time per stage and car is kept, and a player who never
-- finished a stage isn't there. Dates in Zürich time: all of it is winter (UTC+1). A device the counter has already
-- seen keeps its earliest day. Run once, as a migration.
INSERT OR IGNORE INTO seen (day, dev)
  SELECT DISTINCT date(created / 1000, 'unixepoch', '+1 hour'), COALESCE(dev, 'name:' || lower(trim(name))) FROM times;
INSERT INTO devices (dev, first)
  SELECT COALESCE(dev, 'name:' || lower(trim(name))), MIN(date(created / 1000, 'unixepoch', '+1 hour')) FROM times WHERE true GROUP BY 1
  ON CONFLICT (dev) DO UPDATE SET first = min(first, excluded.first);

-- Banned addresses ('ip:<address or IPv6 /64>') and devices ('dev:<id>'): no times, ghosts, names or race rooms
-- (src/guard.js; tools/moderate.js prints the SQL). Additive only.
CREATE TABLE bans (k TEXT PRIMARY KEY, why TEXT, created INTEGER NOT NULL) WITHOUT ROWID;

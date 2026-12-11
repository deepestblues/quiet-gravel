-- The university a player wears as a pill beside their name (src/g8u_uni.js): who is 'a:<account>' or 'd:<device>' (as
-- the board's view() in src/index.js keys a player), uni an id from src/a4_unis.js or '-' (not a student). Kept until the
-- player changes it or deletes their data (accounts.js, forget).
CREATE TABLE unis (who TEXT PRIMARY KEY, uni TEXT NOT NULL, at INTEGER NOT NULL);

-- The session cookie is __Host-qg_session on https now (src/accounts.js). host = 1 marks a session that has it; a session
-- from before (host NULL) is still taken under the old name qg_session, so nobody is signed out, and moves to the new
-- name on its next visit. Additive only: a nullable column.
ALTER TABLE sessions ADD COLUMN host INTEGER;

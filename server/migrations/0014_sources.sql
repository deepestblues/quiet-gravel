-- Where a device came from, kept when it is first seen (src/stats.js seen()): the code of a short link it opened
-- (quietgravel.com/w sets the cookie qg_src=w, src/index.js), else '@' and the host of the page that linked to the game
-- (document.referrer, sent by the game as x-qg-ref; WhatsApp and other apps send none), else NULL. Additive only.
ALTER TABLE devices ADD COLUMN src TEXT;

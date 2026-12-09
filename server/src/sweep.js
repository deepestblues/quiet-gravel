/* Keeping data only as long as the privacy policy says (server/legal/privacy.html and datenschutz.html: change them
   together with this). Runs once a day (the cron in wrangler.jsonc; index.js, scheduled). Each line is the policy's row:
   - an IP address kept with a leaderboard time or the leader's ghost, for finding cheats and abuse: 30 days
   - sign-in attempts: 1 hour (accounts.js also clears them as it goes)
   - rate-limit counters (hits): at most a day; new-device counters (newdevs): until the next day
   - sessions: a year after the last visit (/api/account/me moves `created` on, as the cookie's year does)
   - visit counts (seen) and the devices seen in them: 395 days (about 13 months) after the last visit
   - how far new players got (steps, tallies a day): 395 days
   - a run shared as a "Beat my ghost" link (shared_ghosts): 90 days after it was shared; its IP after 30, as above
   - a held time's ghost (held_ghosts, held.js): until it is checked; one whose time has gone (deleted by hand) goes here
   A device's own data, its account's, leaderboard rows and the leader's ghost go when the player asks (accounts.js, forget). */
import { dayOf } from './stats.js';

const DAY = 864e5, IP_DAYS = 30, VISIT_DAYS = 395, SHARE_DAYS = 90;
export async function sweep(env, now = Date.now()) {
  const today = dayOf(new Date(now)), before = (n) => new Date(Date.parse(today + 'T12:00:00Z') - n * DAY).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare('UPDATE times SET ip = NULL WHERE ip IS NOT NULL AND created < ?').bind(now - IP_DAYS * DAY),
    env.DB.prepare('UPDATE ghosts SET ip = NULL WHERE ip IS NOT NULL AND created < ?').bind(now - IP_DAYS * DAY),
    env.DB.prepare('UPDATE shared_ghosts SET ip = NULL WHERE ip IS NOT NULL AND created < ?').bind(now - IP_DAYS * DAY),
    env.DB.prepare('DELETE FROM shared_ghosts WHERE created < ?').bind(now - SHARE_DAYS * DAY),
    env.DB.prepare('DELETE FROM held_ghosts WHERE id NOT IN (SELECT id FROM times WHERE held IS NOT NULL)'),
    env.DB.prepare('DELETE FROM attempts WHERE created < ?').bind(now - 3600e3),
    env.DB.prepare('DELETE FROM hits WHERE t < ?').bind(now - DAY),
    env.DB.prepare('DELETE FROM newdevs WHERE k < ?').bind(today),
    env.DB.prepare('DELETE FROM sessions WHERE created < ?').bind(now - 365 * DAY),
    env.DB.prepare('DELETE FROM seen WHERE day < ?').bind(before(VISIT_DAYS)),
    env.DB.prepare('DELETE FROM steps WHERE day < ?').bind(before(VISIT_DAYS)),
    env.DB.prepare('DELETE FROM devices WHERE first < ?1 AND NOT EXISTS (SELECT 1 FROM seen s WHERE s.dev = devices.dev)').bind(before(VISIT_DAYS)),
  ]);
}

/* Suspicious leads, held for a check. The game runs in the player's browser, so no time can be proven real; what stands
   out is a new fastest time that is too fast: further ahead of the board's fastest than players usually get (gap), or
   under a share of the stage's gold (gold). Such a time is kept but held
   (times.held, migrations/0017): only its own player sees it on the board, so nobody can find where the line is by
   trying, and its ghost waits in held_ghosts instead of becoming the leader's ghost. Hanno checks it on the stats page
   (/api/stats?key=..., Held times): Approve puts it on the board (and its ghost, if it is the fastest), Reject deletes it.
   The thresholds are the Worker secret HOLD, e.g. {"gap": 0.03, "gold": 0.86}, so they aren't in this public
   repository; DEF applies without it. Only the lead is checked: a time behind it changes little, and a bot that stays
   level with the best humans can't be told from one anyway. The daily stage is never held (Hanno, 2026-12-11): it is
   new every day, its board starts empty, and holding its leads only hid them from everyone for the day. */
import { json } from './guard.js';
import { goldOf, isDaily } from './stages.js';

const DEF = { gap: 0.03, gold: 0.86 };
let lim = null;
function limits(env) {
  if (!lim || lim.s !== env.HOLD) { let o = {}; try { o = JSON.parse(env.HOLD || '{}') || {}; } catch (e) { } lim = { s: env.HOLD, gap: +o.gap > 0 ? +o.gap : DEF.gap, gold: +o.gold > 0 ? +o.gold : DEF.gold }; }
  return lim;
}
// why a time t that beats the board's fastest (top; null on an empty board) is held, or '' if it goes on the board
export function holdWhy(env, stage, car, t, top) {
  if (isDaily(stage)) return ''; // the daily stage: never held
  const L = limits(env), gold = goldOf(stage);
  if (top != null && t < top * (1 - L.gap)) return 'gap';
  if (gold && t < gold * L.gold) return 'gold';
  return '';
}

// the stats page's list: every held time, the board's fastest now and the gold beside it
export async function heldList(env) {
  const { results } = await env.DB.prepare(`SELECT t.id, t.stage, t.car, t.name, t.time, t.held, t.created, g.id IS NOT NULL AS ghost,
    (SELECT MIN(u.time) FROM times u WHERE u.stage = t.stage AND u.held IS NULL) AS top FROM times t LEFT JOIN held_ghosts g ON g.id = t.id
    WHERE t.held IS NOT NULL ORDER BY t.created DESC LIMIT 100`).all();
  return results.map(r => ({ ...r, ghost: !!r.ghost, gold: goldOf(r.stage) || null }));
}
// a held run's ghost, as /api/ghost gives the leader's
export async function heldGhost(env, id) {
  const g = await env.DB.prepare('SELECT t.stage, t.car, t.name, t.time, g.ox, g.oz, g.sc, g.data, g.skin FROM held_ghosts g JOIN times t ON t.id = g.id WHERE g.id = ?').bind(id).first();
  return g ? json({ stage: g.stage, car: g.car, skin: g.skin || undefined, name: g.name, time: g.time, ox: g.ox, oz: g.oz, sc: g.sc, d: g.data }) : json({ error: 'not found' }, 404);
}
// Approve (ok) or Reject one; true if it was held
export async function review(env, id, ok) {
  const r = await env.DB.prepare('SELECT stage, car, name, time FROM times WHERE id = ? AND held IS NOT NULL').bind(id).first();
  if (!r) return false;
  await env.DB.batch(ok ? [
    env.DB.prepare('UPDATE times SET held = NULL WHERE id = ?').bind(id),
    env.DB.prepare(`INSERT INTO ghosts (stage, car, name, time, ox, oz, sc, data, created, skin) SELECT ?1, ?2, ?3, ?4, ox, oz, sc, data, ?5, skin FROM held_ghosts WHERE id = ?6
      ON CONFLICT(stage) DO UPDATE SET car = excluded.car, skin = excluded.skin, name = excluded.name, time = excluded.time, ox = excluded.ox, oz = excluded.oz, sc = excluded.sc, data = excluded.data, created = excluded.created, ip = NULL WHERE excluded.time < ghosts.time`).bind(r.stage, r.car, r.name, r.time, Date.now(), id),
    env.DB.prepare('DELETE FROM held_ghosts WHERE id = ?').bind(id),
  ] : [
    env.DB.prepare('DELETE FROM held_ghosts WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM times WHERE id = ? AND held IS NOT NULL').bind(id),
  ]);
  return true;
}

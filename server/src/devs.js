/* The developers' paints (src/g8d_devpaint.js): only accounts in the Worker secret DEVS may wear them. DEVS is a comma
   separated list of account ids (`npx wrangler secret put DEVS`, and `--env staging` for the test site; locally in
   server/.dev.vars). Without it nobody has them. The game asks /api/account/me (devp), but the server is what holds it:
   a race room drops a dev paint from anyone else's presence and a leader's ghost keeps it only from a developer, so a
   changed copy of the game can show the paint on its own screen and nowhere else. */
export const DEV_SKIN = /^dev-/;
export const isDev = (env, acc) => !!acc && String(env.DEVS || '').split(',').some(s => s.trim() !== '' && s.trim() === String(acc.id));

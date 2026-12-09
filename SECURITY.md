# Security

## Reporting a problem

Found a way to break into accounts, read other players' data, cheat the leaderboards in a way the server should catch,
or take the site down? Please write to **support@quietgravel.com** (subject: *Security*) rather than opening a public
issue. Say what you found and how to reproduce it. We'll answer within a few days and fix real problems as fast as we can.

Please don't test against other players' accounts or data, and don't run anything that slows the site down for others.

## What players' data the site keeps

The privacy policy is the list: [quietgravel.com/privacy](https://quietgravel.com/privacy) (German:
[/datenschutz](https://quietgravel.com/datenschutz)). Its source is `server/legal/`; the daily clean-up that keeps its
promises is `server/src/sweep.js`. Anything that starts keeping new data changes the policy (both languages) and, if it
expires, `sweep.js` in the same pull request.

## For maintainers: if something goes wrong

**Something leaked, or someone got in** (the Cloudflare account, the GitHub repo, the database, an account's sessions):

1. **Contain it, now.** Whoever notices first:
   - Cloudflare or GitHub account taken over: sign in, change the password, sign out all sessions, check two-factor login
     is still yours, remove tokens and keys you don't recognise (Cloudflare: *My Profile → API Tokens*; GitHub:
     *Settings → Developer settings*, the repo's *Settings → Secrets*, *Deploy keys*, *Collaborators*).
   - A secret in the repo or a log (the Cloudflare API token, `STATS_KEY`, `OPERATOR`): rotate it first
     (`npx wrangler secret put <NAME>`, or a new token in Cloudflare and the GitHub environment secret), then remove it.
   - Players' sessions stolen: sign everyone out:
     `cd server && npx wrangler d1 execute quiet-gravel --remote --command "DELETE FROM sessions"`.
   - The site serving something it shouldn't: roll back to the last good deploy (Cloudflare dashboard → Workers → `rally`
     → *Deployments* → *Rollback*), then fix on a branch as usual.
2. **Tell Hanno** (the operator) straight away, and write down what happened, when, and what you did, as you go.
3. **Work out what was exposed**: which data (see the privacy policy's table), how many players, since when.
4. **Report if the law requires it.** If players' personal data leaked and that is likely to put them at high risk, the
   Swiss FADP (Art. 24) requires telling the Federal Data Protection and Information Commissioner (FDPIC,
   [edoeb.admin.ch](https://www.edoeb.admin.ch)) as soon as possible, and telling the players affected when that helps
   them protect themselves (for example, to change a password they use elsewhere). EU players: the GDPR's 72-hour rule
   (Art. 33) applies in the same case. When in doubt, ask ETH Legal Services and report.
5. **Fix the cause**, then look back: what would have stopped it sooner. Add the rule to `CLAUDE.md`.

## Standing protections

- Two-factor login on GitHub and Cloudflare for everyone with access.
- GitHub: secret scanning with push protection, Dependabot alerts; `main` takes only pull requests with passing tests
  (`.github/CODEOWNERS` for what needs Hanno's approval).
- Cloudflare secrets live only as environment secrets, never in the repository.
- Server checks: `node tools/security_test.js`, `accounts_test.js`, `names_test.js` against a local server after any
  change to `server/`.

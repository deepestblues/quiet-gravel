# Quiet Gravel on the web

One Cloudflare Worker serves everything at one address:

- the game (`public/index.html`, built from `../src` by `npm run site`; never edit it by hand),
- online race rooms at `/ws/<room>` (one Durable Object per room, WebSockets; the game's `src/g7_multi.js`),
- the public room's state at `/api/room` (`{ n, max, today, stage, fin, drv, pr, vote }`: who is in it, how many devices joined it today (Zürich day, counted in its Durable Object's storage from `/ws/public?d=<device>`), the newest race, how far along it each driver still on the road is (`pr`) and whether a vote is open). Every presence carries `j`, the time its player joined, set by the room: the public room's longest member runs its votes,
- leaderboards at `/api/lb` and the leader's ghost at `/api/ghost` (a D1 database, tables `times` and `ghosts`; the game's `src/g8_board.js`).
- "Beat my ghost" links: `/api/share/ghost` keeps a run a player shares (table `shared_ghosts`, 90 days, `sweep.js`), and `/g/<id>` serves the game with a link preview naming who, where and how fast (noindex; counted as the short link `ghost`; the game's `src/g8c_challenge.js`).

What Cloudflare's free and paid plans allow, which limit runs out first and how to watch it: `LIMITS.md`.

## Leaderboard rows: one per device

The game makes a random device id once (32 hex digits, `qg:device` in local storage) and sends it with every time
(`dev` in the POST body; migration `0003_device.sql` added the nullable `times.dev` column). The board shows one row per
device: its best time on the stage, with the name and car of that run, so changing your name or car doesn't give you a
second row. Times sent before devices existed (`dev` NULL) are grouped by name (case and spaces ignored) and join the
device that used that name on the same stage, if exactly one did. A GET sends the asking device in the `x-qg-dev`
header; its row comes back with `me: true` (and rows from before devices with `old: true`). Device ids never leave the
server. A ghost POST must carry the same device as its time.

Migrations in `migrations/` are applied to the production database by `npm run deploy` (so by every merge to main)
before the new Worker goes live: keep them additive (new tables, nullable columns, indexes), never deleting or
rewriting rows.

The same game file still works as the Claude artifact: there it uses the artifact's own rooms and shows no leaderboard.

## Accounts

Optional (`src/accounts.js`; the game's `src/g8a_account.js`; migration `0005_accounts.sql`): a username and password keep
a player's progress across devices and make their devices one board row. The browser stretches the password (PBKDF2,
200,000 rounds) and sends only the key; the server keeps its SHA-256 with a salt. Logged in by an HttpOnly cookie, a year
from the last visit; sessions are kept hashed. On https the cookie is `__Host-qg_session` (Secure, `Path=/`, no `Domain`),
so the test site, a sibling under `workers.dev`, can't plant one; the old name `qg_session` is still read there only for
sessions made before the change (`sessions.host` NULL, migration `0013`), which move to the new name on their next visit.
Plain http (a local server) keeps `qg_session`. A name without an account gets a made-up salt keyed by a server secret
(table `secrets`, made by the Worker on first use, migration `0011`). Tries are limited per name and address
(`attempts`): 10 a quarter of an hour per name and address; once a name has had 300 in an hour, 3 an hour per address
at it; the name's count never refuses by itself, so strangers can't lock its owner out. A signed-in device sets a new
password with `/password { salt, key }` (no current password asked: Hanno's call). Sign-in and create return the account's `epoch`, which
the game keeps. `saves` holds each account's merged progress, `save_ghosts` its ghosts: one is kept only if its time is
the account's own (not faster than its best on the stage, not far slower than its best, medal best or campaign time).
Creating an account and a sync that would change the save stop at the same nearly-full database as ghosts. A new time
carries `times.acc`; logging in sets it on the times the device drove before. Test on a local server: `node ../tools/accounts_test.js`. A forgotten password:
`node ../tools/reset_password.js <name>` prints the SQL that sets a new one.

## What is kept

One row per player, stage and car: a faster run takes the row's place, a slower one isn't kept (`submit`), so a board's
reads grow with its players, not with its runs. Older rows from before stay; the board takes the best. Floods are
counted in `hits` (12 a minute per device). A GET also returns `you` (your place on the whole board) and `total`.
A new username reaches the board: an account's name is read from `accounts`; without one the game POSTs `/api/lb/name`
(and any run under another name does the same), which renames that device's rows and its ghosts.

## Names

Names that aren't allowed (`../src/a3_names.js`, shared with the game) are replaced on every time, ghost and online player (`NAMES.tidy` first makes every name one plain line of at most 18 letters; a guest's name that other devices drove under, or an account's, shows as "name (2)"):
by the device's row in `renames`, else `Driver NN`. To rename a player, add their device to `renames` and update their
rows in `times` and `ghosts`; the game takes the new name over the next time it loads a leaderboard.

## The address

The game lives at **https://quietgravel.com**, a custom domain of the `rally` Worker (`routes` in `wrangler.jsonc`;
`www.quietgravel.com` redirects to it). The domain's zone must be on the same Cloudflare account as the Worker, and the
deploy token needs access to it (the "Edit Cloudflare Workers" template's Zone → Workers Routes → Edit, for that zone).
The test site keeps its `workers.dev` address (`routes: []` in `env.staging`).

The old address, https://rally.fstudents.workers.dev (`workers_dev`), still reaches the Worker, so links and bookmarks
keep working: a player's progress is in local storage, which belongs to the address, so its page (the first script in
`head.html`) stops loading, posts every `qg:*` key and the account's session to `quietgravel.com/move`, which writes
them into the new address's storage once and sets the session cookie there, then goes on to the same path, query and
hash (`src/move.js`). Its `/api` and `/ws` keep working for tabs still open on it. The two addresses are in
`wrangler.jsonc` (`SITE`, `OLD`) and in `head.html`.

## Run it locally

```sh
cd server
npm install
npm run dev          # builds the game, sets up a local database, serves http://127.0.0.1:8787
                     # (with --infer-origin-from-routes=false: else wrangler makes every request quietgravel.com)
```

Open two browser tabs, join the same room in both, and start a race to test online play.

## First deploy (once, by Hanno)

1. Make a free Cloudflare account at dash.cloudflare.com.
2. `cd server && npx wrangler login` (opens the browser to allow it).
3. `npx wrangler d1 create quiet-gravel`, then paste the `database_id` it prints into `wrangler.jsonc`, replacing the zeros.
4. `npm run deploy`. It prints the address: `https://rally.<account subdomain>.workers.dev` (the Worker is called `rally`).

## Deploy on every merge to main, and the test site

In Cloudflare: My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" template, and add the permission
Account → D1 → Edit. In GitHub the secrets live in two **environments** (Settings → Environments), never as repository
secrets: a repository secret can be read by a workflow on any branch, so anyone who can push a branch could deploy the
live site with it. Each environment only lets `main` in:

- `production` (branch `main`): `.github/workflows/deploy.yml` deploys `rally` on every change to `main`, once that
  commit's tests (`test.yml`, called first) pass; it installs wrangler in a step without the key.
- `staging` (branch `main` too): the test site `rally-staging` (https://rally-staging.fstudents.workers.dev). Anyone
  may push to the `staging` branch, but never force-push (ruleset `staging: no force-push`): merge into it, so what others
  put there stays; `.github/workflows/staging-build.yml` runs the tests on the push and builds it with
  no secrets, then `.github/workflows/deploy-staging.yml` (a `workflow_run`, so always main's copy) deploys only the
  built files with the key. Nothing on the `staging` branch runs with the key.

Both hold `CLOUDFLARE_API_TOKEN` (that token) and `CLOUDFLARE_ACCOUNT_ID` (on the dashboard's Workers page), set with
`gh secret set CLOUDFLARE_API_TOKEN --env production` (and `--env staging`).

The test site is the same Worker under another name (`env.staging` in `wrangler.jsonc`, `npm run deploy:staging`):
its own rooms, its own database (`quiet-gravel-staging`: its leaderboards and accounts start empty and never touch
the live ones), its own rate limits, and the test stages on (`TEST_STAGES`). It counts against the same free daily
limits as the live site (`LIMITS.md`); a few people testing use next to nothing. The page shows a TEST SITE tag there.

## Limits worth knowing

- Times are as honest as the players: the game runs in the browser, so the server only rejects nonsense
  (under 0.75 of a stage's gold, half for the F1; over an hour; stages and cars that don't exist: `stages.js` reads them from the game) and floods. Only runs with default Physics and
  Car settings are sent.
- A room holds 12 players, from any number of addresses (friends on ETH's wifi share one). Other players' cars have no collisions: positions arrive a few dozen milliseconds late.
- Free plan: 100,000 requests a day, which a bot can use up however we answer, because a request the Worker refuses still
  counts. Then the API stops until midnight UTC, and most likely the page too: every request runs the Worker first (`LIMITS.md`). Stopping a bot before
  the Worker takes a domain of our own with a Cloudflare rate limiting rule.

## Trolls

- **Limits a minute** (`ratelimits` in `wrangler.jsonc`, `src/guard.js`): 150 API requests and 12 times per device (requests
  that name no device share one 150 per address; `/api/health` is free). Per address only a high ceiling, as everyone on a
  university's wifi can share one: 6000 requests, 1500 posts, 600 room joins, 15000 x 50 race messages, 6000 new board rows a
  day, 1000 new accounts an hour, 5000 new devices a day counted as players (`/api/health`: a device seen before always
  counts; one never seen before counts against its address in `newdevs`, migration `0012`, a keyed hash of the address per
  day; past it no more new devices from that address are written that day), 12 players in a room, the public one too. An IPv6 /64
  counts as one address. Ban devices, not addresses.
- **Rooms:** every presence goes through `src/presence.js` (known fields, types, ranges): a new field in `MP.send` must be
  added there. Whoever keeps flooding is disconnected. The game limits what others can make it do (`MP.soon`, `MP.real`).
- **Bodies** are read up to a limit; posts from other sites are refused; ghosts stop at a 350 MB database. `_headers` is the
  page's content policy: a new outside script, font or host must be added there.
- **Suspicious leads** (`src/held.js`, migration `0017`): a new fastest time more than `gap` ahead of the board's fastest,
  or under `gold` times the stage's gold (not the F1), is held (`times.held`): only its own player sees it, and its ghost
  waits in `held_ghosts`. Check them on the stats page (Held times: its ghost, Approve, Reject). The thresholds are the
  Worker secret `HOLD` (`npx wrangler secret put HOLD`, e.g. `{"gap": 0.03, "gold": 0.86}`), never in this public repository;
  the defaults in `held.js` apply without it. Times behind the lead aren't checked: a bot as fast as the best humans can't be
  told from one.
- **By hand:** `node ../tools/moderate.js find|remove|ban|unban` prints the SQL to look up a name, clear it, ban a device;
  `penalty <stage@v> <time> <seconds> <name>` adds seconds to one run and takes its ghost off the stage, `notice "<name>" "<text>"`
  leaves a message for that player's account or device, shown once in the game as a card on the title (table `notices`,
  `/api/notice`, `NOTE` in `g8a_account`). It writes the SQL to a file and prints the `wrangler d1 execute ... --file` command that runs it:
  never paste that SQL into `--command "..."` (a name may hold `$( )`, which the shell runs).
- **Test on a local server:** `node ../tools/security_test.js`, `node ../tools/accounts_test.js`, `node ../tools/held_test.js` (stages `test-`, `best-`,
  `old-...@1` exist there only: `TEST_STAGES`, set by `npm run dev`).

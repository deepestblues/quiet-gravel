# Cloudflare limits: what we use, what runs out first, how to watch it

Written 2026-12-04 from Cloudflare's docs (pricing and limits pages, last changed 2026-10-30 to 2026-12-03) and the
account's own numbers for 2026-11-29 to 2026-12-04. Prices change: check the docs links at the end before deciding
anything on money.

## What the website uses

| Part | What it does for the game | Cloudflare product |
|---|---|---|
| The page itself (`public/`) | loading the game | Workers **static assets**, through the Worker (`run_worker_first`) |
| `/api/*` | leaderboards, ghosts, accounts, names | the **Worker** `rally` |
| `/ws/<room>` | joining an online room | the **Worker** `rally` (once per connection) |
| Race rooms | every message a player sends while in a room | **Durable Objects** (`quiet-gravel_Room`) |
| Database | times, ghosts, accounts, saves, bans | **D1** `quiet-gravel` |
| Abuse limits | per address / device a minute | **Rate Limiting** binding |

## The numbers that matter, today

Free plan, worst day of the last week (29 Nov, the day the website went up) and today (4 Dec, until about 13:00):

| Limit (free, per UTC day) | 29 Nov | 4 Dec | Used on the worst day |
|---|---|---|---|
| **Durable Object requests**: 100,000 | 313,263 messages = **15,700** billed | 68,416 = 3,400 | **16 %** |
| Durable Object duration: 13,000 GB-s | 10.6 GB-s (active time) | 2.5 GB-s | 0.1 % (18 % on the most pessimistic count, below) |
| Worker requests: 100,000 | 740 | 2,231 (3 Dec: 2,520) | 2.5 % |
| Worker CPU per request: 10 ms | 99 % of requests under 2.3 ms | under 6.0 ms | none failed |
| D1 rows read: 5,000,000 | (last 24 h) 48,546 | | 1 % |
| D1 rows written: 100,000 | (last 24 h) 1,494 | | 1.5 % |
| D1 database size: 500 MB | 2.85 MB | | 0.6 % |
| Static assets | free, but each one runs the Worker first and counts as a Worker request (`run_worker_first`, for the redirects, short links and the test site's noindex): a few per page load | | n/a |

**Durable Object requests are the one that runs out first**, about six times sooner than anything else, because they
grow with time spent racing online, not with players: a racing player sends about 50 messages a second. Everything
else grows with page loads and finished runs, which are small.

**Players who only race alone** (a campaign tab played half an hour a day, about 20 finished runs each): about 60
Worker requests and 70 rows written a player a day, so the free plan holds about 1,400 daily players. Each finished run
sends its time and gets the board back in the answer (`submit` in `src/index.js`); the board is read from the database
at most once every 10 s per stage in each isolate (`rowsOf`). Before 2026-12-06 every finish read the stage's whole board
again (`fresh=1`), so reads grew with players times runs and ran out first, at about 400 daily players.

### Why the dashboard said 69k

The dashboard (Durable Objects → `quiet-gravel_Room`) counts every message as a request: "Requests 69k" was the last
24 hours of messages. **For the limit and the bill, Cloudflare counts 20 incoming WebSocket messages as one request**
("a 20:1 ratio is applied to incoming WebSocket messages", and "The 20:1 ratio does not affect Durable Object metrics
and analytics"). So 69k on the dashboard is about 3,500 against the 100,000.

The docs don't say outright that the 20:1 also applies on the free plan (the note sits under the paid column). Our own
data settles it in practice: on 29 Nov the rooms took 313,263 messages in one UTC day, three times the 100,000, with 41
errors all day and no Worker errors. Had the cutoff counted raw messages, online races would have stopped that day.

The other dashboard numbers: **Errors** (12) are messages that failed (a handful a day, none of them from a limit: the
limit was never near); **Request wall time** (1.25 ms) is how long a message takes to
handle.

### What that means in players

At ~50 messages a second, 100,000 billed requests (2,000,000 messages) a day is about **11 hours of one player racing
online, every day**: 2 players racing an hour each is 2 of those, a room of 6 racing for an hour is 6. Menus and
the lobby send at most 2 messages a second, so they barely count. On 29 Nov it was at most about 1.7 player-hours.

Duration: a room is only billed while it is handling a message (it uses the hibernation API), so this stays tiny. The
pessimistic count (adding up the full wall time of every request, 17,886 s on 29 Nov) is 18 % of the free allowance;
Cloudflare's own "active time" is 0.1 %.

## What happens when a free limit runs out

Every free daily limit resets at **00:00 UTC (01:00 in Zürich, 02:00 in summer)**. Nothing is ever charged on the free plan.

| Runs out | What players notice | Until |
|---|---|---|
| Durable Object requests | Online rooms stop: messages fail, races freeze or nobody can join. Single player, leaderboards and accounts keep working. | 00:00 UTC |
| Worker requests | `/api` and `/ws` fail: no leaderboards, ghosts, sign-in or online. Since every request runs the Worker first (`run_worker_first`), the page itself most likely stops loading too (Cloudflare serves assets past the limit only when the Worker isn't run first). | 00:00 UTC |
| D1 rows read or written | Leaderboard, ghost and account calls fail ("you will not be able to run queries against D1"). | 00:00 UTC |
| Worker CPU (10 ms) | Only that one request fails; nothing daily. | n/a |
| D1 size (500 MB) | New times and ghosts aren't saved until something is deleted (the server already stops saving new times and ghosts at 350 MB, `full` in `src/guard.js`, so this never comes). | until data is deleted |

## The $5 plan (Workers Paid)

$5 a month for the account, and it raises every limit above at once:

| | Free (per day) | Paid: included per month | Paid: beyond that |
|---|---|---|---|
| Durable Object requests (20 messages = 1) | 100,000 | 1,000,000 | $0.15 a million |
| Durable Object duration | 13,000 GB-s | 400,000 GB-s | $12.50 a million GB-s |
| Worker requests | 100,000 | 10,000,000 | $0.30 a million |
| Worker CPU | 10 ms a request | 30,000,000 ms; up to 30 s a request | $0.02 a million ms |
| D1 rows read | 5,000,000 | 25,000,000,000 | $0.001 a million |
| D1 rows written | 100,000 | 50,000,000 | $1.00 a million |
| D1 storage | 500 MB a database, 5 GB total | 5 GB; 10 GB a database | $0.75 a GB-month |

In players: 1,000,000 billed requests a month is about **110 player-hours of online racing a month** included; after
that each further ~110 player-hours costs $0.15. That is less racing than the free plan allows across a month (11 a day,
about 330), but it never stops: the paid plan charges instead of cutting off.

### Over the included amount on the paid plan

It is billed at the end of the month, automatically. To stop that instead:

- **Durable Objects spending limit** (Billing → Spend Management): set it to $0 and only the included amount is used;
  after that new requests into rooms are refused ("Exceeded the account's spending cap for Durable Objects") until
  the next billing month. Players already in a room keep racing, so a little can still slip through: "a limit does not
  guarantee a maximum invoice amount".
- **Workers spending limit**: the same for Worker requests and CPU. Past it, `/api` and `/ws` fail with error 1103,
  and with `run_worker_first` most likely the page too.
- **D1** has no spending limit in the docs. At our use (1 % of the free daily rows) it would need a few
  thousand times more traffic to cost anything.
- **Email alerts** instead of a block: a spend policy with the action "notification" emails at 80 % and 100 % of the
  amount you set.

## How to keep an eye on it

**The stats page shows it** (`/api/stats?key=...`, the Free plan card, `src/usage.js`): today's use of each daily limit as a
bar, with yesterday's, red from 80 % on with a banner (time for the $5 plan). It asks Cloudflare's GraphQL Analytics API
for the whole account, so it needs two Worker secrets: `CF_ACCOUNT_ID` and `CF_API_TOKEN`, a token with only
"Account Analytics: Read" (My Profile → API Tokens). Online racing there is the rooms' messages divided by 20.

The free plan has no usage alerts of its own. In the Cloudflare dashboard:

1. **Durable Objects** (the one that matters): Compute → Durable Objects → `quiet-gravel_Room` → Metrics, "Last 24
   hours". **Divide Requests by 20** and compare with 100,000. Worry above about 1,000,000 on the dashboard (half the
   allowance).
2. **Worker**: Compute → Workers & Pages → `rally` → Metrics: requests (every request counts, the page and its files too: `run_worker_first`) against 100,000,
   and errors; error 1027 or 429 there means the daily limit was hit.
3. **D1**: in the sidebar under Storage & databases → D1 → `quiet-gravel` → Metrics → Row metrics: rows read against 5,000,000 a day,
   written against 100,000. Or from the terminal: `cd server && npx wrangler d1 info quiet-gravel` (last 24 hours, and the
   size).
4. **On the paid plan**: Billing → Spend Management for the limits and alerts above.

## Sources

- Workers pricing and limits: https://developers.cloudflare.com/workers/platform/pricing/,
  https://developers.cloudflare.com/workers/platform/limits/
- Static assets: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Durable Objects: https://developers.cloudflare.com/durable-objects/platform/pricing/,
  https://developers.cloudflare.com/durable-objects/platform/limits/,
  https://developers.cloudflare.com/durable-objects/platform/spend-management/
- D1: https://developers.cloudflare.com/d1/platform/pricing/, https://developers.cloudflare.com/d1/platform/limits/
- Workers spending limit: https://developers.cloudflare.com/workers/platform/spend-management/
- Our numbers: Cloudflare's GraphQL analytics (`durableObjectsInvocationsAdaptiveGroups`, `durableObjectsPeriodicGroups`,
  `workersInvocationsAdaptive`) and `wrangler d1 info`, 2026-12-04.

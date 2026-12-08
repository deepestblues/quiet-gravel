/* How close today is to the free plan's daily limits (LIMITS.md), for the stats page: Cloudflare's GraphQL Analytics API
   for the race rooms (Durable Objects), the Worker and the database, the database's size from D1 itself. Each limit is a
   bar, red from WARN of it on: within 20 % of a limit is the time for the $5 plan. Every free limit resets at 00:00 UTC.
   It needs two Worker secrets: CF_ACCOUNT_ID (the account's id, in the dashboard's address) and CF_API_TOKEN (a token
   with only "Account Analytics: Read", My Profile → API Tokens): `npx wrangler secret put CF_API_TOKEN`. Without them
   the card says so. Asked at most once a minute per isolate (the page is private, one person looks at it).
   The rooms' analytics count every WebSocket message; Cloudflare bills 20 incoming messages as one request ("The 20:1
   ratio does not affect Durable Object metrics and analytics"), and nearly all of the rooms' requests are messages, so
   the billed count is taken as a twentieth: about, and on the low side by the few plain requests (the public room's card). */
export const FREE = [
  ['rooms', 'Online racing (Durable Object requests)', 100000, true],
  ['worker', 'Worker requests (every page load and API call)', 100000],
  ['read', 'Database rows read', 5000000],
  ['written', 'Database rows written', 100000],
];
export const WARN = 0.8;
let cache = null;

// the whole account, as the free limits count (the test site's Worker, rooms and database too)
const Q = `query($a:String!,$d:Date!,$y:Date!,$t:Time!,$yt:Time!){viewer{accounts(filter:{accountTag:$a}){
 rooms:durableObjectsInvocationsAdaptiveGroups(limit:1000,filter:{date_geq:$d}){sum{requests}}
 roomsY:durableObjectsInvocationsAdaptiveGroups(limit:1000,filter:{date_geq:$y,date_lt:$d}){sum{requests}}
 worker:workersInvocationsAdaptive(limit:1000,filter:{datetime_geq:$t}){sum{requests}}
 workerY:workersInvocationsAdaptive(limit:1000,filter:{datetime_geq:$yt,datetime_lt:$t}){sum{requests}}
 d1:d1AnalyticsAdaptiveGroups(limit:1000,filter:{date_geq:$y}){sum{rowsRead rowsWritten}dimensions{date}}
}}}`;

// { today: {rooms, worker, read, written}, yesterday: {...}, size, error }
export async function usage(env) {
  if (cache && Date.now() - cache.at < 60e3) return cache.v;
  const size = await env.DB.prepare('SELECT 1').run().then(r => (r.meta && r.meta.size_after) || 0).catch(() => 0);
  let v = { size };
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) v.error = 'setup';
  else try {
    const now = new Date(), d = now.toISOString().slice(0, 10), y = new Date(now - 864e5).toISOString().slice(0, 10);
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { authorization: 'Bearer ' + env.CF_API_TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ query: Q, variables: { a: env.CF_ACCOUNT_ID, d, y, t: d + 'T00:00:00Z', yt: y + 'T00:00:00Z' } }) });
    const j = await r.json(), a = j && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
    if (!a) v.error = (j && j.errors && j.errors.map(e => e.message).join('; ')) || 'HTTP ' + r.status;
    else {
      const sum = (rows, k) => (rows || []).reduce((s, x) => s + ((x.sum && x.sum[k]) || 0), 0);
      const day = (k, dd) => sum((a.d1 || []).filter(x => x.dimensions && x.dimensions.date === dd), k);
      v.today = { rooms: Math.round(sum(a.rooms, 'requests') / 20), worker: sum(a.worker, 'requests'), read: day('rowsRead', d), written: day('rowsWritten', d) };
      v.yesterday = { rooms: Math.round(sum(a.roomsY, 'requests') / 20), worker: sum(a.workerY, 'requests'), read: day('rowsRead', y), written: day('rowsWritten', y) };
      if (j.errors && j.errors.length) v.error = j.errors.map(e => e.message).join('; ');
    }
  } catch (e) { v.error = String(e && e.message || e); }
  cache = { at: Date.now(), v }; return v;
}

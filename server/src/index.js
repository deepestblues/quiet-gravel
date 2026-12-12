/* Quiet Gravel server (Cloudflare Worker).
   /ws/<room>        WebSocket into a race room (Durable Object `Room`); ?d=<device> counts the public room's players today
   /api/room         the public room now: { n, max, today, stage, fin, drv, pr, vote } (Room.status)
   /api/step         POST { s }: one step a new player reached (tutorial, username, stage 1), counted for the day, nothing else kept (stats.js)
   /api/health       { ok: true }: the game uses it to know it's hosted; with its device id (x-qg-dev) it counts as a player today (stats.js)
   /api/stats        ?key=<STATS_KEY>: players a day, a private page (stats.js); a 404 without the key
   /api/stats/held   GET ?key=&ghost=<id>: a held time's ghost; POST { key, id, ok }: Approve or Reject it (held.js)
   /api/lb           GET ?stage=<id@ver>[&car=<key>] (header x-qg-dev) -> best time per device;  POST { stage, car, name, time, dev } -> keeps it if it is the player's best with that car
                     (the highway's boards, highway-<one|two>-<s>-<level>@1: time is the distance in metres, the further the better)
   /api/lb/name      POST { name, dev } -> a player without an account has a new name: their rows and ghosts take it
   /api/ghost        GET ?stage=<id@ver> -> the fastest run's ghost; POST { stage, car, skin, name, time, dev, ox, oz, sc, d } -> keeps it if fastest (skin: the car's paint)
   /api/share/ghost  POST { stage, car, name, time, dev, ox, oz, sc, d } -> { id }: a run shared as a "Beat my ghost" link; GET ?id= -> that run
   /g/<id>           a "Beat my ghost" link: the game, its link preview naming who, where and how fast (challenge()), noindex
   /api/account/  accounts and saves across devices (accounts.js)
   /api/plaque       GET -> { names }: the players with the Solid Gold paint, for the gold plaque on the campaign map (plaque.js)
   /api/notice       GET (header x-qg-dev, the account's cookie) -> { notes: [{ id, text }] } not yet seen, fixes: [{ stage, from, to }]; POST /api/notice/seen { id, dev } -> seen
   /manifest.webmanifest, /icon.svg   the web app's manifest and icon
   /robots.txt       for crawlers: the live site welcomes search engines and AI assistants; the test site is noindex throughout
   /about, /llms.txt, /sitemap.xml    static, written by tools/seo_pages.js (npm run site)
   /move, /move/session  the move from the old address, which redirects here (move.js)
   /privacy, /datenschutz, /imprint, /impressum   the legal pages (server/legal), the operator filled in from the OPERATOR secret, noindex (legal())
   /<code>           a short link (quietgravel.com/w): notes the code in a cookie for where new players come from, then on to the game (link())
   everything else   the game itself (static assets)
   Daily (cron, wrangler.jsonc): sweep.js deletes what the privacy policy says is kept only for a while */
import { DurableObject } from 'cloudflare:workers';
import { account, accountOf, accountNamed, claimWhy, rename } from './accounts.js';
import { json, ipOf, over, foreign, body, banned, full } from './guard.js';
import { clean } from './presence.js';
import { isDev, DEV_SKIN } from './devs.js';
import { seen, stats, dayOf, step, heldApi } from './stats.js';
import { holdWhy } from './held.js';
import { move } from './move.js';
import { plaque } from './plaque.js';
import { sweep } from './sweep.js';
import { CARS, carIn, stageOk, floorOf, further, distOk } from './stages.js';
import NAMES from '../../src/a3_names.js'; // the names that aren't allowed, shared with the game
// a university id as src/a4_unis.js writes them. Only its shape is checked: the staging deploy brings only src/a3_names.js from the push (deploy-staging.yml),
// so the Worker imports nothing new from there; the game shows no pill for an id it doesn't know (UNI.get in g8u_uni)
const UNI_ID = /^[a-z0-9-]{1,24}$/;
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;

// the web app (added to a phone's home screen): full screen, landscape; its icon is the tab's picture (src/shell.html), square so the phone rounds it
const MANIFEST = { id: '/', name: 'Quiet Gravel', short_name: 'Quiet Gravel', description: 'A low-poly, top-down rally game.', start_url: '/', scope: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#000000', theme_color: '#000000',
  icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }] };
// everyone may crawl and index the site, search engines and AI assistants alike (Content-Signal: Cloudflare's managed
// robots.txt puts its explanation of the signals above this). The test site is crawled too, so its noindex is seen
const ROBOTS = (env) => env.SITE ? `User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=yes
Allow: /
Disallow: /api/
Disallow: /ws/
Disallow: /move

Sitemap: ${env.SITE}/sitemap.xml
` : 'User-agent: *\nAllow: /\n';
const ICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' width='512' height='512'><rect width='64' height='64' fill='#5f8466'/><path d='M0 0 L30 0 L18 20Z' fill='#6f9474'/><path d='M30 0 L64 0 L64 18 L42 12Z' fill='#55785c'/><path d='M0 40 L14 30 L0 22Z' fill='#4b6c51'/><path d='M50 64 L64 40 L64 64Z' fill='#4b6c51'/><circle cx='64' cy='62' r='40' fill='none' stroke='#c9a27a' stroke-width='16' /><circle cx='64' cy='62' r='26' fill='#3d5a45'/><line x1='20.9' y1='36.4' x2='19.8' y2='38.3' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='19.8' y1='38.3' x2='18.9' y2='40.3' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='18.9' y1='40.3' x2='18' y2='42.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='18' y1='42.3' x2='17.1' y2='44.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='17.1' y1='44.3' x2='16.4' y2='46.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='16.4' y1='46.3' x2='15.8' y2='48.4' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='15.8' y1='48.4' x2='15.2' y2='50.5' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='15.2' y1='50.5' x2='14.8' y2='52.7' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.8' y1='52.7' x2='14.4' y2='54.8' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.4' y1='54.8' x2='14.2' y2='57' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.2' y1='57' x2='14' y2='59.2' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='14' y1='59.2' x2='13.9' y2='61.4' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='13.9' y1='61.4' x2='13.9' y2='63.5' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='13.9' y1='63.5' x2='14.1' y2='65.7' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='14.1' y1='65.7' x2='14.3' y2='67.9' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='14.3' y1='67.9' x2='14.6' y2='70.1' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='14.6' y1='70.1' x2='15' y2='72.2' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='15' y1='72.2' x2='15.5' y2='74.3' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='15.5' y1='74.3' x2='16.1' y2='76.4' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='16.1' y1='76.4' x2='16.7' y2='78.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='16.7' y1='78.5' x2='17.5' y2='80.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='17.5' y1='80.6' x2='18.4' y2='82.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='18.4' y1='82.6' x2='19.3' y2='84.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='19.3' y1='84.5' x2='20.3' y2='86.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='26.5' y1='50.2' x2='26' y2='51.9' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='26' y1='51.9' x2='25.6' y2='53.5' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='25.6' y1='53.5' x2='25.3' y2='55.2' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='25.3' y1='55.2' x2='25' y2='56.9' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='25' y1='56.9' x2='24.8' y2='58.6' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='24.8' y1='58.6' x2='24.7' y2='60.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='60.3' x2='24.7' y2='62' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='62' x2='24.7' y2='63.7' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='63.7' x2='24.8' y2='65.4' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.8' y1='65.4' x2='25' y2='67.1' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='25' y1='67.1' x2='25.3' y2='68.8' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='25.3' y1='68.8' x2='25.6' y2='70.5' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='25.6' y1='70.5' x2='26' y2='72.2' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='26' y1='72.2' x2='26.5' y2='73.8' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='26.5' y1='73.8' x2='27.1' y2='75.4' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='27.1' y1='75.4' x2='27.7' y2='77' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='27.7' y1='77' x2='28.4' y2='78.6' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='28.4' y1='78.6' x2='29.2' y2='80.1' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='29.2' y1='80.1' x2='30' y2='81.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='30' y1='81.6' x2='30.9' y2='83.1' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='30.9' y1='83.1' x2='31.8' y2='84.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='31.8' y1='84.5' x2='32.8' y2='85.9' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='32.8' y1='85.9' x2='33.9' y2='87.2' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='33.9' y1='87.2' x2='35.1' y2='88.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><g transform='translate(30 40.8) rotate(68)'><rect x='-9.2' y='3.8' width='3.6' height='5.9' rx='1' fill='#16181a'/><rect x='-1.8' y='-2.9' width='3.6' height='5.9' rx='1' fill='#16181a' transform='translate(-7.4 -6.8) rotate(-22)'/><rect x='5.6' y='3.8' width='3.6' height='5.9' rx='1' fill='#16181a'/><rect x='-1.8' y='-2.9' width='3.6' height='5.9' rx='1' fill='#16181a' transform='translate(7.4 -6.8) rotate(-22)'/><rect x='-7' y='-11.3' width='14' height='22.7' rx='4.2' fill='#e8742c'/><path d='M-5 -3.8 Q0 -5.9 5 -3.8 L4.3 -0.6 H-4.3Z' fill='#16181a'/><rect x='-4.3' y='-0.6' width='8.7' height='5' fill='#e8742c'/><path d='M-4.3 4.3 H4.3 L4.9 6.8 H-4.9Z' fill='#16181a' opacity='.85'/><rect x='-7.5' y='9.1' width='15' height='1.9' rx='0.7' fill='#16181a'/><rect x='-5.7' y='-11' width='3.1' height='1.2' rx='0.5' fill='#fff4d6'/><rect x='2.6' y='-11' width='3.1' height='1.2' rx='0.5' fill='#fff4d6'/></g></svg>";
// the site icon in search results (server/head.html links both): the same picture in a circle, as search engines show it, and
// a 48 px PNG in an .ico for those that only ask for /favicon.ico
const FAVICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><clipPath id='c'><circle cx='32' cy='32' r='32'/></clipPath><g clip-path='url(#c)'><rect width='64' height='64' fill='#5f8466'/><path d='M0 0 L30 0 L18 20Z' fill='#6f9474'/><path d='M30 0 L64 0 L64 18 L42 12Z' fill='#55785c'/><path d='M0 40 L14 30 L0 22Z' fill='#4b6c51'/><path d='M50 64 L64 40 L64 64Z' fill='#4b6c51'/><circle cx='64' cy='62' r='40' fill='none' stroke='#c9a27a' stroke-width='16' /><circle cx='64' cy='62' r='26' fill='#3d5a45'/><line x1='20.9' y1='36.4' x2='19.8' y2='38.3' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='19.8' y1='38.3' x2='18.9' y2='40.3' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='18.9' y1='40.3' x2='18' y2='42.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='18' y1='42.3' x2='17.1' y2='44.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='17.1' y1='44.3' x2='16.4' y2='46.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='16.4' y1='46.3' x2='15.8' y2='48.4' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='15.8' y1='48.4' x2='15.2' y2='50.5' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='15.2' y1='50.5' x2='14.8' y2='52.7' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.8' y1='52.7' x2='14.4' y2='54.8' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.4' y1='54.8' x2='14.2' y2='57' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='14.2' y1='57' x2='14' y2='59.2' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='14' y1='59.2' x2='13.9' y2='61.4' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='13.9' y1='61.4' x2='13.9' y2='63.5' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='13.9' y1='63.5' x2='14.1' y2='65.7' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='14.1' y1='65.7' x2='14.3' y2='67.9' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='14.3' y1='67.9' x2='14.6' y2='70.1' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='14.6' y1='70.1' x2='15' y2='72.2' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='15' y1='72.2' x2='15.5' y2='74.3' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='15.5' y1='74.3' x2='16.1' y2='76.4' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='16.1' y1='76.4' x2='16.7' y2='78.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='16.7' y1='78.5' x2='17.5' y2='80.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='17.5' y1='80.6' x2='18.4' y2='82.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='18.4' y1='82.6' x2='19.3' y2='84.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='19.3' y1='84.5' x2='20.3' y2='86.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='26.5' y1='50.2' x2='26' y2='51.9' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='26' y1='51.9' x2='25.6' y2='53.5' stroke='#6b4a2a' stroke-opacity='0.5' stroke-width='2.9' stroke-linecap='round'/><line x1='25.6' y1='53.5' x2='25.3' y2='55.2' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='25.3' y1='55.2' x2='25' y2='56.9' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='25' y1='56.9' x2='24.8' y2='58.6' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='24.8' y1='58.6' x2='24.7' y2='60.3' stroke='#6b4a2a' stroke-opacity='0.4' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='60.3' x2='24.7' y2='62' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='62' x2='24.7' y2='63.7' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.7' y1='63.7' x2='24.8' y2='65.4' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='24.8' y1='65.4' x2='25' y2='67.1' stroke='#6b4a2a' stroke-opacity='0.3' stroke-width='2.9' stroke-linecap='round'/><line x1='25' y1='67.1' x2='25.3' y2='68.8' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='25.3' y1='68.8' x2='25.6' y2='70.5' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='25.6' y1='70.5' x2='26' y2='72.2' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='26' y1='72.2' x2='26.5' y2='73.8' stroke='#6b4a2a' stroke-opacity='0.2' stroke-width='2.9' stroke-linecap='round'/><line x1='26.5' y1='73.8' x2='27.1' y2='75.4' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='27.1' y1='75.4' x2='27.7' y2='77' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='27.7' y1='77' x2='28.4' y2='78.6' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='28.4' y1='78.6' x2='29.2' y2='80.1' stroke='#6b4a2a' stroke-opacity='0.1' stroke-width='2.9' stroke-linecap='round'/><line x1='29.2' y1='80.1' x2='30' y2='81.6' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='30' y1='81.6' x2='30.9' y2='83.1' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='30.9' y1='83.1' x2='31.8' y2='84.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='31.8' y1='84.5' x2='32.8' y2='85.9' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='32.8' y1='85.9' x2='33.9' y2='87.2' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><line x1='33.9' y1='87.2' x2='35.1' y2='88.5' stroke='#6b4a2a' stroke-opacity='0' stroke-width='2.9' stroke-linecap='round'/><g transform='translate(30 40.8) rotate(68)'><rect x='-9.2' y='3.8' width='3.6' height='5.9' rx='1' fill='#16181a'/><rect x='-1.8' y='-2.9' width='3.6' height='5.9' rx='1' fill='#16181a' transform='translate(-7.4 -6.8) rotate(-22)'/><rect x='5.6' y='3.8' width='3.6' height='5.9' rx='1' fill='#16181a'/><rect x='-1.8' y='-2.9' width='3.6' height='5.9' rx='1' fill='#16181a' transform='translate(7.4 -6.8) rotate(-22)'/><rect x='-7' y='-11.3' width='14' height='22.7' rx='4.2' fill='#e8742c'/><path d='M-5 -3.8 Q0 -5.9 5 -3.8 L4.3 -0.6 H-4.3Z' fill='#16181a'/><rect x='-4.3' y='-0.6' width='8.7' height='5' fill='#e8742c'/><path d='M-4.3 4.3 H4.3 L4.9 6.8 H-4.9Z' fill='#16181a' opacity='.85'/><rect x='-7.5' y='9.1' width='15' height='1.9' rx='0.7' fill='#16181a'/><rect x='-5.7' y='-11' width='3.1' height='1.2' rx='0.5' fill='#fff4d6'/><rect x='2.6' y='-11' width='3.1' height='1.2' rx='0.5' fill='#fff4d6'/></g></g></svg>";
const FAVICON_ICO = Uint8Array.from(atob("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"), (c) => c.charCodeAt(0));

export default {
  async fetch(req, env, ctx) {
    try { return await route(req, env, ctx); } catch (e) { console.error(e && e.stack || e); return json({ error: 'server error' }, 500); }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(sweep(env)); }, // once a day (wrangler.jsonc, triggers)
};

/* The legal pages: who runs the site comes from the OPERATOR secret, never from the public repository:
   npx wrangler secret put OPERATOR   with   {"name": "First Last", "address": ["Postfach 123", "8000 Zürich", "Switzerland"]}
   Elements with data-op="name" or data-op="address" get it, escaped. Without the secret they say so. Never in search results. */
const LEGAL = new Set(['/privacy', '/datenschutz', '/imprint', '/impressum']);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function legal(res, env) {
  let op = null; try { op = JSON.parse(env.OPERATOR || 'null'); } catch (e) { }
  const v = { name: op && op.name ? esc(op.name) : '(operator details are being added)', address: op && Array.isArray(op.address) ? op.address.map(esc).join('<br>') : '' };
  const out = new HTMLRewriter().on('[data-op]', { element(e) { e.setInnerContent(v[e.getAttribute('data-op')] || '', { html: true }); } }).transform(res);
  const r = new Response(out.body, out); r.headers.set('x-robots-tag', 'noindex'); r.headers.set('cache-control', 'public, max-age=300'); r.headers.delete('etag');
  return r;
}
async function route(req, env, ctx) {
  const url = new URL(req.url), path = url.pathname, ws = path.startsWith('/ws/');
  if (ws || path.startsWith('/api/')) {
    // per device, and a high ceiling per address: a whole university can share one (wrangler.jsonc)
    const ip = ipOf(req), post = req.method !== 'GET';
    if (await over(ws ? env.RL_WS : env.RL_API, ip) || (post && await over(env.RL_POST, ip))) return json({ error: 'slow down' }, 429, { 'retry-after': '60' });
    if (!ws && path !== '/api/health' && await over(env.RL_DEV, ip + '|' + (devOf(req.headers.get('x-qg-dev')) || 'none'))) return json({ error: 'slow down' }, 429, { 'retry-after': '60' });
    if ((ws || post) && foreign(req, url)) return json({ error: 'forbidden' }, 403);
    if (post && req.method !== 'POST') return json({ error: 'bad request' }, 405);
  }
  // plain http on the site's own addresses: to https (HSTS in _headers keeps browsers there). Sign-in keys and session
  // cookies never travel unencrypted, and no session is made over http (accounts.js marks those host NULL)
  if (env.SITE && url.protocol === 'http:' && (url.hostname === new URL(env.SITE).hostname || url.hostname.endsWith('.' + new URL(env.SITE).hostname))) return Response.redirect('https://' + url.host + path + url.search, 301);
  const moved = await move(req, url, env); if (moved) return moved; // www. and the old address (move.js)
  if (ws) {
    let name = ''; try { name = decodeURIComponent(path.slice(4)); } catch (e) { }
    if (!ROOM_RE.test(name)) return json({ error: 'bad room name' }, 400);
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected a WebSocket' }, 426);
    const acc = await accountOf(req, env); // the sign-in cookie comes with the WebSocket's upgrade
    if (await banned(env, ipOf(req), devOf(url.searchParams.get('d')), acc && acc.id)) return json({ error: 'forbidden' }, 403);
    const h = new Headers(req.headers); h.set('x-qg-room', name); // the room tells the public one apart by it
    h.delete('x-qg-name'); if (acc) h.set('x-qg-name', encodeURIComponent(acc.name)); // signed in: the room shows the account's name, whatever the game sends (Room.nickOf)
    h.delete('x-qg-devp'); if (isDev(env, acc)) h.set('x-qg-devp', '1'); // may wear the developers' paints (devs.js)
    return env.ROOMS.getByName(name).fetch(new Request(req, { headers: h })); // one object per room name
  }
  if (path === '/api/room' && req.method === 'GET') return roomCard(env); // the public room's card on the title
  if (path === '/api/health') return health(req, env, ctx); // once per page load: a player today
  if (path === '/api/stats' && req.method === 'GET') return stats(url, env);
  if (path === '/api/stats/held') { const r = await heldApi(req, url, env); if (r.ok && req.method === 'POST') boards.clear(); return r; } // suspicious leads: their ghosts, Approve, Reject (held.js)
  if (path === '/api/step' && req.method === 'POST') return step(req, env); // how far new players get: a tally, nothing else (stats.js)
  if (path === '/api/lb') return req.method === 'POST' ? submit(req, env) : board(req, url, env);
  if (path === '/api/lb/name' && req.method === 'POST') return renamed(req, env);
  if (path === '/api/uni') return req.method === 'POST' ? uniPut(req, env) : uniCounts(req, env, ctx); // the university pill (src/g8u_uni.js)
  if (path === '/api/ghost') return req.method === 'POST' ? ghostPut(req, env) : ghostGet(url, env);
  if (path === '/api/share/ghost') return req.method === 'POST' ? sharePut(req, env) : shareGet(url, env);
  if (path === '/api/plaque' && req.method === 'GET') return plaque(req, env, ctx); // the Solid Gold plaque on the campaign map
  if (path === '/api/notice' && req.method === 'GET') return notices(req, env);
  if (path === '/api/notice/seen' && req.method === 'POST') return noticeSeen(req, env);
  if (path.startsWith('/api/account/')) { const r = await account(req, url, env); if (/\/(create|login|rename|forget)$/.test(path)) boards.clear(); return r; } // whose rows are whose has changed
  if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);
  if (path === '/manifest.webmanifest') return new Response(JSON.stringify(MANIFEST), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'max-age=3600' } });
  if (path === '/icon.svg') return new Response(ICON, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' } });
  if (path === '/favicon.svg') return new Response(FAVICON, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' } });
  if (path === '/favicon.ico') return new Response(FAVICON_ICO, { headers: { 'content-type': 'image/x-icon', 'cache-control': 'max-age=86400' } });
  if (path === '/robots.txt') return new Response(ROBOTS(env), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'max-age=3600' } });
  if (SHARE_PATH.test(path) && req.method === 'GET') return challenge(req, url, env);
  let res = await env.ASSETS.fetch(req); // the game and the static pages (every request comes through here: wrangler.jsonc, run_worker_first)
  if (res.status === 404 && CODE_RE.test(path) && req.method === 'GET') return link(url); // a path the site doesn't have: a short link
  if (LEGAL.has(path) && res.ok) return legal(res, env);
  if (env.SITE) return res;
  res = new Response(res.body, res); res.headers.set('x-robots-tag', 'noindex'); return res; // the test site: never in search results
}

/* Short links: quietgravel.com/w, /i, /hg... any code of up to 16 letters, digits and dashes, made up as needed (one per
   channel: a chat, a post, a poster's QR code). It goes on to the game at once (the address bar shows quietgravel.com)
   and leaves the code in a cookie for a day; the game's first /api/health hands it in, and a device seen for the first
   time keeps it as where it came from (devices.src, stats.js). Every other path the assets don't have lands on the game
   too. Bots and link previews never run the game, so they never count. */
const CODE_RE = /^\/[a-z0-9-]{1,16}$/i, SRC = 'qg_src';
function link(url) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return new Response(null, { status: 302, headers: { location: '/' + url.search, 'cache-control': 'no-store', 'set-cookie': `${SRC}=${url.pathname.slice(1).toLowerCase()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}` } });
}
// where a device came from: its short link's code, else '@' and the site that linked to the game (x-qg-ref: www., m. and
// l. dropped, so reddit.com, instagram.com), else null
function sourceOf(req) {
  const c = /(?:^|;\s*)qg_src=([a-z0-9-]{1,16})(?:;|$)/.exec(req.headers.get('cookie') || '');
  if (c) return c[1];
  const h = String(req.headers.get('x-qg-ref') || '').toLowerCase().replace(/^(www|m|l|lm|out|old)\./, '');
  return /^[a-z0-9.-]{1,64}$/.test(h) && h.includes('.') ? '@' + h : null;
}
function health(req, env, ctx) {
  const dev = devOf(req.headers.get('x-qg-dev'));
  if (dev) ctx.waitUntil(seen(env, dev, ipOf(req), sourceOf(req)).catch(e => console.error(e)));
  // the short link's cookie is used up: a device id made later on this browser (signing out takes a new one) isn't from it
  const h = /(?:^|;\s*)qg_src=/.test(req.headers.get('cookie') || '') ? { 'set-cookie': `${SRC}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}` } : {};
  return json({ ok: true }, 200, h);
}

// a device: a random id the game makes once (32 hex digits). Missing (a game from before devices) is null; malformed is
// undefined, which the caller rejects
const DEV_RE = /^[0-9a-f]{32}$/;
const devOf = (v) => v == null || v === '' ? null : DEV_RE.test(String(v)) ? String(v) : undefined;

// a name as it is kept: tidied, and one that isn't allowed (an old copy of the game still sends it) becomes the name this
// device was given (table renames), else 'Driver NN', the same for one device
async function nameOf(v, dev, env, acc) {
  if (acc) return acc.name; // logged in: the account's name
  const name = NAMES.tidy(v); if (!name) return '';
  // an account's name is that account's only, a name on the board that of the devices that drove under it
  if (!NAMES.bad(name)) return await claimWhy(env, name, dev, null) ? Array.from(name).slice(0, 14).join('').trim() + ' (2)' : name;
  const r = dev ? await env.DB.prepare('SELECT name FROM renames WHERE dev = ?').bind(dev).first() : null;
  return r ? r.name : NAMES.clean(name, dev || name);
}

// the board: one row per player: an account (with the account's name, whatever its devices) or else a device, its best time on the stage (with the name and car of that run), fastest first.
// Times from before devices (dev NULL) are grouped by their name, ignoring case and spaces, and join the device that
// used that name on this stage, if exactly one did. ?car= limits it to one car. The x-qg-dev header says who is asking:
// that device's row comes back with me: true. Device ids themselves never leave the server
// stage -> its rows as the query in rowsOf gives them, for 10 s, so a busy board isn't read again for every visitor or
// every time sent: a time sent through this isolate is put into them (place), and its sender gets the board in the answer
// (submit), so nobody reads the whole board again after a run (that grew with players times runs, and ran out the free
// plan's daily reads first). Another isolate's copy shows the time within 10 s. At most BOARDS_MAX stages (24 stages, 20
// highway boards, the daily stage and whatever comes: at 60 the whole map was emptied again and again)
const boards = new Map(), BOARDS_MAX = 200;
// the public room's card, the same for everyone: asked of the room at most every 2 s per isolate, so a loop on /api/room
// can't run up Durable Object requests
// The game shows a card per public room in `rooms` (Hanno: the next one appears below a full one, nobody is moved into it):
// every full one from the first, then the first with space, then the ones after it as long as players are in them (a room
// that filled up earlier and still races). The top level is the first room's, with the day's players of them all; i and
// full say where there is space (for games from before the cards)
let card = null;
async function roomCard(env) {
  if (!card || Date.now() - card.at > 2000) {
    const get = async (i) => { const { today, max, ...r } = await (await env.ROOMS.getByName(pubName(i)).fetch(new Request('https://room/status'))).json(); return { ...r, i, today }; };
    const rooms = [await get(0)]; let space = rooms[0].n < ROOM_MAX ? 0 : -1;
    for (let i = 1; i < PUB_ROOMS; i++) {
      if (space >= 0 && !rooms[rooms.length - 1].n) break; // past the one with space: on only while rooms have players
      const r = await get(i); if (space >= 0 && !r.n) break;
      rooms.push(r); if (space < 0 && r.n < ROOM_MAX) space = i;
    }
    const first = rooms[0], today = first.today;
    card = { at: Date.now(), body: JSON.stringify({ ...first, max: ROOM_MAX, today, i: space < 0 ? PUB_ROOMS - 1 : space, full: space < 0, rooms: rooms.map(({ today, ...r }) => r) }) };
  }
  return new Response(card.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
// each device's best per name and car, and each name's best per car among the runs without a device (a handful of rows
// per player); which device used which name counts over every car
async function rowsOf(env, stage) {
  const c = boards.get(stage); if (c && Date.now() - c.at < 10000) return c.rows;
  // only cars still in the game: a car taken out (the Vortex F1, 2026-12-09) takes its times off the board, kept in the table
  const rows = (await env.DB.prepare(`SELECT t.dev, t.acc, a.name AS an, lower(trim(t.name)) AS nk, t.name, t.car, ${further(stage) ? 'MAX' : 'MIN'}(t.time) AS time, t.held FROM times t LEFT JOIN accounts a ON a.id = t.acc WHERE t.stage = ? GROUP BY t.dev, t.acc, 4, t.car, t.held`).bind(stage).all()).results.filter(r => CARS.includes(r.car));
  if (boards.size >= BOARDS_MAX) boards.clear();
  boards.set(stage, { at: Date.now(), rows }); return rows;
}
// a time just written (better than any of that player's with that car) into this isolate's copy of its board, as rowsOf
// would read it now: an account's row by the account, else the device's (held: a suspicious lead, held.js)
function place(stage, p) {
  const c = boards.get(stage); if (!c) return;
  const row = { dev: p.dev, acc: p.acc, an: p.an, nk: p.name.replace(/^ +| +$/g, '').replace(/[A-Z]/g, (x) => x.toLowerCase()), name: p.name, car: p.car, time: p.time, held: p.held || null }; // (SQLite's lower and trim)
  const i = c.rows.findIndex(r => r.car === p.car && (p.acc ? r.acc === p.acc : r.dev === p.dev && !r.acc));
  if (i >= 0) c.rows[i] = row; else c.rows.push(row);
}
// the board from those rows: all cars or one (car), mine the player asking ('a:<account>' or 'd:<device>')
function view(results, far, car, mine) {
  const better = far ? (x, y) => x > y : (x, y) => x < y;
  const groups = new Map(), owners = new Map(); // group key -> best row; name key -> players that used it
  const who = (r) => r.acc ? 'a:' + r.acc : r.dev ? 'd:' + r.dev : null;
  for (const r of results) if (who(r) && !r.held) (owners.get(r.nk) || owners.set(r.nk, new Set()).get(r.nk)).add(who(r));
  const anames = new Map(results.filter(r => r.acc && r.an).map(r => ['a:' + r.acc, r.an]));
  for (const r of results) {
    if ((car && r.car !== car) || (r.held && (!mine || who(r) !== mine))) continue; // a held time shows only to its own player (held.js)
    const o = !who(r) && owners.get(r.nk), p = who(r) || (o && o.size === 1 ? [...o][0] : null), k = p || 'n:' + r.nk, g = groups.get(k);
    if (!g || better(r.time, g.time)) groups.set(k, { p, name: anames.get(p) || r.name, car: r.car, time: r.time });
  }
  const all = [...groups.values()].sort((a, b) => far ? b.time - a.time : a.time - b.time), at = mine ? all.findIndex(g => g.p === mine) : -1;
  const out = { rows: all.slice(0, 20).map(g => ({ p: g.p, name: g.name, car: g.car, time: g.time, me: !!mine && g.p === mine, old: !g.p })), total: all.length };
  if (at >= 0) out.you = { p: all[at].p, rank: at + 1, name: all[at].name, car: all[at].car, time: all[at].time }; // wherever on the board
  return out; // p: who (board() swaps it for their university, u, and drops it)
}
// each row's university (table unis): u, its id; p (who) goes, so no device id is ever sent
async function withUnis(env, out) {
  const rows = out.you ? [...out.rows, out.you] : out.rows, ws = [...new Set(rows.map(r => r.p).filter(Boolean))];
  const m = new Map(); if (ws.length) for (const r of (await env.DB.prepare(`SELECT who, uni FROM unis WHERE who IN (${ws.map((_, i) => '?' + (i + 1)).join(',')})`).bind(...ws).all()).results) if (UNI_ID.test(r.uni)) m.set(r.who, r.uni);
  for (const r of rows) { const u = m.get(r.p); if (u) r.u = u; delete r.p; }
  return out;
}
async function board(req, url, env) {
  const stage = url.searchParams.get('stage') || '', car = url.searchParams.get('car');
  if (!stageOk(stage, env) || (car && !CARS.includes(car))) return json({ error: 'bad query' }, 400);
  const me = devOf(req.headers.get('x-qg-dev')) || null, acc = await accountOf(req, env);
  const out = Object.assign({ stage }, view(await rowsOf(env, stage), further(stage), car, acc ? 'a:' + acc.id : me ? 'd:' + me : null)); await withUnis(env, out);
  // a device that was given another name: the game takes it over once (g8_board)
  const rn = me && !acc ? await env.DB.prepare('SELECT name FROM renames WHERE dev = ?').bind(me).first() : null;
  if (rn) out.rename = rn.name;
  return json(out);
}

async function submit(req, env) {
  const b = await body(req, 4000); if (!b) return json({ error: 'bad json' }, 400);
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Number(b.time), dev = devOf(b.dev), floor = floorOf(stage, car, env), ip = ipOf(req), far = further(stage);
  // the game is client-side, so this can't prove a time is real; it only keeps out nonsense and floods
  // a device is required (every game since devices sends one): a row without one would join a player's row by its name
  if (!(far ? distOk(stage, car, time) : floor && time >= floor && time < 3600) || !dev) return json({ error: 'rejected' }, 400);
  if (await flooded(req, env, dev)) return json({ error: 'slow down' }, 429);
  const acc = await accountOf(req, env);
  if (await banned(env, ip, dev, acc && acc.id)) return json({ error: 'forbidden' }, 403);
  const name = await nameOf(b.name, dev, env, acc); if (!name) return json({ error: 'rejected' }, 400);
  const now = Date.now(), t = Math.round(time * 100) / 100;
  if (dev && !acc && await rename(env, name, dev)) boards.clear(); // a name changed since (an old copy of the game doesn't say so): on every board
  // the answer carries the board as it is now, all cars and this car, so the game needn't read it again (rowsOf)
  const mine = acc ? 'a:' + acc.id : 'd:' + dev, answer = async (o) => { const rows = await rowsOf(env, stage); const board = view(rows, far, null, mine), carBoard = view(rows, far, car, mine); await withUnis(env, board); await withUnis(env, carBoard); return json(Object.assign(o, { board, carBoard })); };
  // the player's best row with this car: a faster run (on the highway: a further one) takes its place, a worse one isn't kept
  const [who, id] = acc ? ['acc = ?3', acc.id] : dev ? ['dev = ?3 AND acc IS NULL', dev] : ['dev IS NULL AND acc IS NULL AND lower(trim(name)) = lower(trim(?3))', name];
  const top = far ? { t: 0 } : await env.DB.prepare(`SELECT MIN(time) AS t FROM times WHERE stage = ? AND held IS NULL AND ${carIn('car')}`).bind(stage, ...CARS).first(); // (only a time's lead sends a ghost)
  const best = await env.DB.prepare('SELECT id, time, held FROM times WHERE stage = ?1 AND car = ?2 AND ' + who + ' ORDER BY time ' + (far ? 'DESC' : '') + ' LIMIT 1').bind(stage, car, id).first();
  if (best && (far ? best.time >= t : best.time <= t)) return answer({ ok: true, kept: false, lead: false });
  // made-up devices can't fill the boards: so many new rows a day from one address (a university's worth)
  if (!best && await count(env, 'new:' + ip, 86400e3) > 6000) return json({ error: 'slow down' }, 429);
  // a new fastest time that is too fast is held: kept, but only its player sees it until it is checked (held.js); a held
  // player's later runs stay held with it
  const lead = !far && (top.t == null || t < top.t), held = (lead && holdWhy(env, stage, car, t, top.t)) || (best && best.held) || null;
  if (best) await env.DB.prepare('UPDATE times SET name = ?, time = ?, created = ?, ip = ?, dev = ?, held = ? WHERE id = ? AND time ' + (far ? '<' : '>') + ' ?').bind(name, t, now, ip, dev, held, best.id, t).run();
  else await env.DB.prepare('INSERT INTO times (stage, car, name, time, created, ip, dev, acc, held) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(stage, car, name, t, now, ip, dev, acc && acc.id, held).run();
  place(stage, { dev, acc: acc ? acc.id : null, an: acc ? acc.name : null, name, car, time: t, held });
  return answer({ ok: true, kept: true, lead }); // lead: the fastest on the stage, the game sends its ghost (a held one's waits for the check)
}
// more than 12 a minute from one device
async function flooded(req, env, dev) {
  if (Math.random() < 0.002) await env.DB.prepare("DELETE FROM hits WHERE t < ?1 OR (t < ?2 AND ip NOT LIKE 'new:%')").bind(Date.now() - 86400e3, Date.now() - 60000).run(); // now and then, the ones that are done
  return await count(env, dev ? 'd:' + dev : ipOf(req), 60000) > (dev ? 12 : 120);
}
// counts one more under a key, in spans of ms that begin with the first
async function count(env, key, ms) {
  const now = Date.now();
  return (await env.DB.prepare('INSERT INTO hits (ip, t, n) VALUES (?1, ?2, 1) ON CONFLICT(ip) DO UPDATE SET n = CASE WHEN t > ?3 THEN n + 1 ELSE 1 END, t = CASE WHEN t > ?3 THEN t ELSE ?2 END RETURNING n').bind(key, now, now - ms).first()).n;
}
/* POST /api/uni { dev, uni }: the university this player wears (src/g8u_uni.js): an id from src/a4_unis.js (its shape checked), or '-' (not a
   student). An account's if signed in, else the device's (table unis; brought into an account at sign-in, accounts.js) */
// GET /api/uni: how many players wear each university, { id: n } (the wheel's "N others"). Cached at the edge for 5 minutes, so
// the whole table is counted at most that often per data centre, however many open the prompt
async function uniCounts(req, env, ctx) {
  const key = new Request(new URL('/api/uni', req.url).toString()), hit = await caches.default.match(key); if (hit) return hit;
  const out = {}; for (const r of (await env.DB.prepare("SELECT uni, COUNT(*) AS n FROM unis WHERE uni <> '-' GROUP BY uni").all()).results) if (UNI_ID.test(r.uni)) out[r.uni] = r.n;
  const res = new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
  ctx.waitUntil(caches.default.put(key, res.clone())); return res;
}
async function uniPut(req, env) {
  const b = await body(req, 1000); if (!b) return json({ error: 'bad json' }, 400);
  const dev = devOf(b.dev), u = b.uni; if (!dev || typeof u !== 'string' || !(u === '-' || UNI_ID.test(u))) return json({ error: 'rejected' }, 400);
  if (await flooded(req, env, dev)) return json({ error: 'slow down' }, 429);
  const acc = await accountOf(req, env);
  await env.DB.prepare('INSERT INTO unis (who, uni, at) VALUES (?1, ?2, ?3) ON CONFLICT(who) DO UPDATE SET uni = ?2, at = ?3').bind(acc ? 'a:' + acc.id : 'd:' + dev, u, Date.now()).run();
  return json({ ok: true });
}
// a player without an account took another name (one with an account: /api/account/rename)
async function renamed(req, env) {
  const b = await body(req, 4000); if (!b) return json({ error: 'bad json' }, 400);
  const dev = devOf(b.dev), raw = NAMES.tidy(b.name); if (!dev || raw.length < 2 || NAMES.bad(raw)) return json({ error: 'rejected' }, 400);
  if (await accountOf(req, env)) return json({ error: 'account' }, 409);
  if (await flooded(req, env, dev)) return json({ error: 'slow down' }, 429);
  if (await banned(env, ipOf(req), dev)) return json({ error: 'forbidden' }, 403);
  const why = await claimWhy(env, raw, dev, null); if (why) return json({ error: why }, 409);
  await rename(env, raw, dev); boards.clear();
  return json({ ok: true, name: raw });
}

// notices for this player (table notices, written by hand: tools/moderate.js notice): its account's and its device's, not yet seen
async function notices(req, env) {
  const dev = devOf(req.headers.get('x-qg-dev')) || null, acc = await accountOf(req, env);
  if (!dev && !acc) return json({ notes: [], fixes: [] });
  const [r, f] = await env.DB.batch([env.DB.prepare('SELECT id, text FROM notices WHERE seen IS NULL AND (acc = ?1 OR dev = ?2) ORDER BY id LIMIT 5').bind(acc ? acc.id : -1, dev || '-'),
    env.DB.prepare('SELECT stage, from_t AS "from", to_t AS "to" FROM fixes WHERE acc = ?1 OR dev = ?2 LIMIT 50').bind(acc ? acc.id : -1, dev || '-')]);
  return json({ notes: r.results, fixes: f.results }); // fixes: the runs given a penalty, for the game to correct its own records (g8a_account NOTE)
}
async function noticeSeen(req, env) {
  const b = await body(req, 1000); if (!b) return json({ error: 'bad json' }, 400);
  const dev = devOf(b.dev) || null, acc = await accountOf(req, env), id = Number(b.id);
  if (!Number.isInteger(id) || (!dev && !acc)) return json({ error: 'rejected' }, 400);
  await env.DB.prepare('UPDATE notices SET seen = ?1 WHERE id = ?2 AND seen IS NULL AND (acc = ?3 OR dev = ?4)').bind(Date.now(), id, acc ? acc.id : -1, dev || '-').run();
  return json({ ok: true });
}

// the leader's ghost on a stage
async function ghostGet(url, env) {
  const stage = url.searchParams.get('stage') || '';
  if (!stageOk(stage, env)) return json({ error: 'bad query' }, 400);
  const g = await env.DB.prepare('SELECT car, skin, name, time, ox, oz, sc, data FROM ghosts WHERE stage = ?').bind(stage).first();
  return json(g && CARS.includes(g.car) ? { stage, car: g.car, skin: g.skin || undefined, name: g.name, time: g.time, ox: g.ox, oz: g.oz, sc: g.sc, d: g.data } : { stage, none: true });
}
// a run's ghost: kept only if it is the fastest on that stage, and only for a time already on the board (so a ghost
// can't arrive without its time). Like the times, it keeps out nonsense, not a determined cheat
const GHOST_MAX = 400000, B64_RE = /^[A-Za-z0-9+/]*={0,2}$/, SKIN_RE = /^[a-z0-9-]{1,24}$/; // (a paint's key: the game shows the factory's for one it doesn't know)
async function ghostPut(req, env) {
  const b = await body(req, GHOST_MAX + 2000); if (!b) return json({ error: 'bad json' }, 400);
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Math.round(Number(b.time) * 100) / 100, ox = Number(b.ox), oz = Number(b.oz), sc = Number(b.sc || 20), d = String(b.d || '');
  let skin = typeof b.skin === 'string' && SKIN_RE.test(b.skin) && b.skin !== 'factory' ? b.skin : null;
  const dev = devOf(b.dev), floor = floorOf(stage, car, env);
  if (!floor || !dev || !(time >= floor && time < 3600) || !(Math.abs(ox) < 1e6 && Math.abs(oz) < 1e6) || !(sc >= 1 && sc <= 20) || d.length < 64 || d.length > GHOST_MAX || !B64_RE.test(d)) return json({ error: 'rejected' }, 400);
  // 12 bytes a pose at 20 Hz: the ghost can't run much longer than the time it claims
  if (d.length * 3 / 4 / 12 / 20 > time + 5) return json({ error: 'rejected' }, 400);
  if (await full(env)) return json({ error: 'full' }, 507);
  const acc = await accountOf(req, env), name = await nameOf(b.name, dev, env, acc);
  if (skin && DEV_SKIN.test(skin) && !isDev(env, acc)) skin = null; // the developers' paints only from a developer (devs.js)
  const run = await env.DB.prepare('SELECT id, held FROM times WHERE stage = ? AND car = ? AND name = ? AND time = ? AND dev IS ?').bind(stage, car, name, time, dev).first();
  if (!run) return json({ error: 'no such time' }, 400);
  const ip = ipOf(req), now = Date.now();
  if (await banned(env, ip, dev, acc && acc.id)) return json({ error: 'forbidden' }, 403);
  // a held time's ghost waits for the check (held.js); its player is told it was kept, as for any lead
  if (run.held) { await env.DB.prepare('INSERT OR REPLACE INTO held_ghosts (id, ox, oz, sc, data, created, skin) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(run.id, ox, oz, sc, d, now, skin).run(); return json({ ok: true, kept: true }); }
  const r = await env.DB.prepare('INSERT INTO ghosts (stage, car, name, time, ox, oz, sc, data, created, ip, skin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(stage) DO UPDATE SET car = excluded.car, skin = excluded.skin, name = excluded.name, time = excluded.time, ox = excluded.ox, oz = excluded.oz, sc = excluded.sc, data = excluded.data, created = excluded.created, ip = excluded.ip WHERE excluded.time < ghosts.time OR NOT ' + carIn('ghosts.car'))
    .bind(stage, car, name, time, ox, oz, sc, d, now, ip, skin, ...CARS).run(); // a car taken out of the game no longer holds the ghost
  return json({ ok: true, kept: !!(r.meta && r.meta.changes) });
}

/* "Beat my ghost" links: a player shares a finished run (the game's Challenge a friend button, g8c_challenge); the link
   quietgravel.com/g/<id> opens the game with that run as a ghost to beat. Kept 90 days (sweep.js), deleted with the
   player's data (accounts.js, forget). Like the leader's ghost it keeps out nonsense, not a determined cheat: the time
   can't be faster than the stage's floor, the ghost can't run much longer than its time. Sharing the same run again
   gives the same link. At most SHARE_DAY a day from one device, SHARE_MAX in all (about 40 KB each: the database is
   500 MB on the free plan, and times, accounts and the leader's ghosts come first) */
const SHARE_ID = /^[A-Za-z0-9]{10}$/, SHARE_PATH = /^\/g\/[A-Za-z0-9]{10}$/, SHARE_DAY = 30, SHARE_MAX = 4000;
// the stage's and car's names, for the link's preview only: the game sends them (the Worker doesn't know them), so they are
// held to a username's rules, and a car's name must start with its key (Cuneo HF, Fjord 245)
const label = (v, n) => { const t = String(v || '').normalize('NFC').replace(/\s+/g, ' ').trim(); return t.length >= 2 && t.length <= n && /^[\p{L}\p{N} '’·.-]+$/u.test(t) && !NAMES.bad(t) ? t : null; };
const carLabel = (v, car) => { const t = label(v, 20); return t && new RegExp('^' + car + '( [a-z0-9]{1,3})?$', 'i').test(t) ? t : null; };
const shareId = () => { const a = new Uint8Array(10), c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; crypto.getRandomValues(a); return Array.from(a, x => c[x % 62]).join(''); };
async function sharePut(req, env) {
  const b = await body(req, GHOST_MAX + 2000); if (!b) return json({ error: 'bad json' }, 400);
  const stage = String(b.stage || ''), car = String(b.car || ''), time = Math.round(Number(b.time) * 100) / 100, ox = Number(b.ox), oz = Number(b.oz), sc = Number(b.sc || 20), d = String(b.d || '');
  const dev = devOf(b.dev), floor = floorOf(stage, car, env);
  if (!floor || !dev || !(time >= floor && time < 3600) || !(Math.abs(ox) < 1e6 && Math.abs(oz) < 1e6) || !(sc >= 1 && sc <= 20) || d.length < 64 || d.length > GHOST_MAX || !B64_RE.test(d)) return json({ error: 'rejected' }, 400);
  if (d.length * 3 / 4 / 12 / 20 > time + 5) return json({ error: 'rejected' }, 400); // 12 bytes a pose at 20 Hz
  const ip = ipOf(req), acc = await accountOf(req, env);
  if (await banned(env, ip, dev, acc && acc.id)) return json({ error: 'forbidden' }, 403);
  const again = await env.DB.prepare('SELECT id FROM shared_ghosts WHERE dev = ? AND stage = ? AND car = ? AND time = ?').bind(dev, stage, car, time).first();
  if (again) return json({ ok: true, id: again.id });
  if (await flooded(req, env, dev) || await count(env, 'share:' + dev, 86400e3) > SHARE_DAY) return json({ error: 'slow down' }, 429);
  if (await full(env) || (await env.DB.prepare('SELECT COUNT(*) AS n FROM shared_ghosts').first()).n >= SHARE_MAX) return json({ error: 'full' }, 507);
  const name = await nameOf(b.name, dev, env, acc); if (!name) return json({ error: 'rejected' }, 400);
  const id = shareId();
  await env.DB.prepare('INSERT INTO shared_ghosts (id, stage, car, name, sname, cname, time, ox, oz, sc, data, created, dev, acc, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, stage, car, name, label(b.sname, 32), carLabel(b.cname, car), time, ox, oz, sc, d, Date.now(), dev, acc ? acc.id : null, ip).run();
  return json({ ok: true, id });
}
async function shareGet(url, env) {
  const id = url.searchParams.get('id') || ''; if (!SHARE_ID.test(id)) return json({ error: 'bad query' }, 400);
  const g = await env.DB.prepare('SELECT stage, car, name, time, ox, oz, sc, data FROM shared_ghosts WHERE id = ?').bind(id).first();
  if (!g) return json({ error: 'gone' }, 404);
  return json({ id, stage: g.stage, car: g.car, name: g.name, time: g.time, ox: g.ox, oz: g.oz, sc: g.sc, d: g.data });
}
// the page a link opens: the game, its preview (WhatsApp, iMessage, Discord...) saying who challenges you where, never
// in search results. It counts as the short link "ghost" for where new players come from (link(), stats.js)
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };
async function challenge(req, url, env) {
  const id = url.pathname.slice(3), page = await env.ASSETS.fetch(new Request(new URL('/', url), req));
  const g = await env.DB.prepare('SELECT stage, car, name, sname, cname, time FROM shared_ghosts WHERE id = ?').bind(id).first();
  let res = page;
  if (g && page.ok) {
    const title = `${g.name} challenges you: ${fmtT(g.time)}${g.sname ? ' on ' + g.sname : ''}`, text = `Race ${g.name}’s ghost${g.cname ? ' (' + g.cname + ')' : ''} in Quiet Gravel, a free rally game in your browser. Can you beat it?`;
    const set = (v) => ({ element(e) { e.setAttribute('content', v); } });
    res = new HTMLRewriter().on('meta[property="og:title"]', set(title)).on('meta[name="twitter:title"]', set(title))
      .on('meta[property="og:description"]', set(text)).on('meta[name="twitter:description"]', set(text)).on('meta[property="og:url"]', set(url.origin + url.pathname)).transform(page);
  }
  res = new Response(res.body, res); res.headers.set('x-robots-tag', 'noindex'); res.headers.set('cache-control', 'private, max-age=60'); res.headers.delete('etag');
  if (!/(?:^|;\s*)qg_src=/.test(req.headers.get('cookie') || '')) res.headers.append('set-cookie', `${SRC}=ghost; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${url.protocol === 'https:' ? '; Secure' : ''}`);
  return res;
}

/* A race room: every connected player has a small presence object (nickname, car, race, pose...). The room relays
   each change to everyone else, introduces newcomers to everyone present, and announces who left. It uses the
   hibernation API, so an idle room costs nothing.
   Each player's presence also carries `j`, when they joined (set here, never by the player): the public room has no host,
   and whoever has been in it longest runs its votes and starts (g7_multi). The public room (PUBLIC) also counts the
   devices that joined it today (its own storage, Zürich days) and answers /status for the card on the title screen. */
const PUBLIC = 'public', ROOM_MAX = 12; // (the entry file exports only handlers and classes)
// the public rooms: 'public', then 'public-2' ... up to PUB_ROOMS (the game's MP_PUB_ROOMS), each opened when the one before is
// full, so nobody can lock everyone out by filling one. Their players a day are all counted in 'public'
const PUB_ROOMS = 10, pubName = (i) => i ? PUBLIC + '-' + (i + 1) : PUBLIC, isPub = (n) => n === PUBLIC || /^public-\d+$/.test(n);
// a connection that never says anything (SAY_MS after joining) or goes silent (IDLE_MS: the game sends at least every 30 s,
// g7_multi's heartbeat) is closed, checked every ALARM_MS: idle connections can't hold a room full
const SAY_MS = 20000, IDLE_MS = 150000, ALARM_MS = 20000;
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.rate = new Map(); this.nicks = new Map(); } // nothing durable: presence lives on the sockets
  async fetch(req) {
    const sockets = this.ctx.getWebSockets(), ip = ipOf(req), url = new URL(req.url), room = req.headers.get('x-qg-room') || '', pub = isPub(room);
    if (url.pathname === '/status') return json(await this.status(sockets));
    if (url.pathname === '/count') { await this.count(req.headers.get('x-qg-dev') || ''); return json({ ok: true }); } // another public room's player, counted here
    if (sockets.length >= ROOM_MAX) return json({ error: 'room full' }, 429);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    const peer = crypto.randomUUID().replace(/-/g, '').slice(0, 12), j = Date.now();
    this.ctx.acceptWebSocket(server, [ip]); // the address is the socket's tag: it never goes out
    let name = null; try { name = decodeURIComponent(req.headers.get('x-qg-name') || '') || null; } catch (e) { } // a signed-in player's account name (set by the Worker, never by the player)
    const devp = req.headers.get('x-qg-devp') === '1'; // set by the Worker for a developer's account (devs.js), never by the player
    server.serializeAttachment({ peer, j, name, devp, last: j, said: false, presence: { j } });
    await this.watch();
    const peers = sockets.map(ws => ws.deserializeAttachment()).filter(Boolean).map(a => ({ peer: a.peer, presence: a.presence }));
    server.send(JSON.stringify({ t: 'hello', you: peer, j, peers }));
    this.broadcast({ t: 'p', peer, presence: { j } }, server);
    const dev = url.searchParams.get('d');
    if (pub && /^[0-9a-f]{32}$/.test(dev || '')) this.ctx.waitUntil((room === PUBLIC ? this.count(dev) : this.env.ROOMS.getByName(PUBLIC).fetch(new Request('https://room/count', { headers: { 'x-qg-dev': dev } }))).catch(e => console.error(e)));
    return new Response(null, { status: 101, webSocket: client });
  }
  // a device in the public room today (the storage holds only today's: a new day starts it empty)
  async count(dev) {
    if (!/^[0-9a-f]{32}$/.test(dev)) return;
    const S = this.ctx.storage, day = dayOf();
    if (await S.get('day') !== day) { await S.deleteAll(); await S.put('day', day); await this.watch(true); } // (deleteAll can take the alarm with it)
    if (await S.get('d:' + dev)) return;
    await S.put({ ['d:' + dev]: 1, n: ((await S.get('n')) || 0) + 1 });
  }
  // the public room as the title screen shows it before joining: how many, what they race, and how many came today
  async status(sockets) {
    const ps = sockets.map(ws => { try { return ws.deserializeAttachment(); } catch (e) { return null; } }).filter(Boolean).map(a => a.presence || {});
    let race = null; for (const p of ps) if (p.race && !p.out && (!race || p.race.id > race.id)) race = p.race;
    const inR = race ? ps.filter(p => p.race && p.race.id === race.id && !p.out) : [];
    const S = this.ctx.storage, today = await S.get('day') === dayOf() ? (await S.get('n')) || 0 : 0;
    // pr: how far each driver still on the road is (their presence's prog, a circuit's in laps), furthest first: the card's progress bar
    const pr = inR.filter(p => typeof p.fin !== 'number').map(p => Number.isFinite(p.prog) ? Math.max(0, Math.round(p.prog * 1000) / 1000) : 0).sort((a, b) => b - a);
    return { n: ps.length, max: ROOM_MAX, today, stage: race ? race.stage : null, fin: inR.filter(p => typeof p.fin === 'number').length, drv: pr.length, pr, vote: ps.some(p => p.pv) };
  }
  async webSocketMessage(ws, raw) {
    const att = ws.deserializeAttachment(); if (!att) return;
    // at most 75 updates a second per player; the game sends about 50. A burst (a network that stalled) is only dropped;
    // someone who keeps flooding is put out: each message counts towards the day's quota, dropped or not
    const now = Date.now(), r = this.rate.get(att.peer) || { t: now, n: 0, all: 0, bad: 0 }; this.rate.set(att.peer, r);
    if (now - r.t > 1000) { if (r.n > 75) r.bad++; else if (r.bad) r.bad -= 0.2; r.t = now; r.n = 0; }
    if (++r.n > 1500 || r.bad > 8) { this.out(ws); return; }
    // and everyone at one address together, whatever rooms they are in (per 50 messages, wrangler.jsonc)
    if (++r.all % 50 === 0 && await over(this.env.RL_MSG, this.ctx.getTags(ws)[0] || 'x')) { this.out(ws); return; }
    if (r.n > 75 || typeof raw !== 'string' || raw.length > 2000) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m && m.t === 'k') { att.last = now; try { ws.serializeAttachment(att); } catch (e) { } return; } // the heartbeat: still here
    if (!m || m.t !== 'p' || !m.p || typeof m.p !== 'object' || Array.isArray(m.p)) return;
    att.last = now; att.said = true;
    const p = clean(m.p); if (p.nick != null || att.name) p.nick = await this.nickOf(p.nick, att);
    if (p.skin && DEV_SKIN.test(p.skin) && !att.devp) delete p.skin; // the developers' paints: only on a developer's car (devs.js)
    p.j = att.j; // when they joined: the room's, not theirs to say
    att.presence = p; try { ws.serializeAttachment(att); } catch (e) { return; }
    this.broadcast({ t: 'p', peer: att.peer, presence: p }, ws);
  }
  out(ws) { try { ws.close(1008, 'too many messages'); } catch (e) { } }
  // the idle check: an alarm every ALARM_MS while anyone is connected (force: set it again, after the storage was emptied)
  async watch(force) { if (this.ctx.getWebSockets().length && (force || !(await this.ctx.storage.getAlarm()))) await this.ctx.storage.setAlarm(Date.now() + ALARM_MS); }
  async alarm() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      let a = null; try { a = ws.deserializeAttachment(); } catch (e) { } if (!a) continue;
      if ((!a.said && now - a.j > SAY_MS) || now - (a.last || a.j) > IDLE_MS) { this.gone(ws); } // (gone() closes it and tells the others)
    }
    if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(now + ALARM_MS);
  }
  /* A player's name in the room. Signed in: always the account's username, so nobody can race as someone else. A guest:
     the name they send, tidied and allowed, but not an account's name: that shows as "name (2)", as on the leaderboards.
     Each guest name is looked up once (presence comes ~50 times a second): the first message with it waits for the
     answer, every later one takes it from memory (a string, so their order is kept) */
  nickOf(n, att) {
    if (att.name) return att.name;
    const t = NAMES.clean(NAMES.tidy(n) || 'Driver', att.peer), k = att.peer + ' ' + t, v = this.nicks.get(k);
    if (v !== undefined) return v;
    if (this.nicks.size > 400) this.nicks.clear();
    const q = accountNamed(this.env, t).then(a => a ? Array.from(t).slice(0, 14).join('').trim() + ' (2)' : t, () => t);
    this.nicks.set(k, q); q.then(x => { if (this.nicks.get(k) === q) this.nicks.set(k, x); });
    return q;
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const att = ws.deserializeAttachment(); if (!att) return;
    this.rate.delete(att.peer);
    this.broadcast({ t: 'left', peer: att.peer }, ws);
    try { ws.close(1000, 'bye'); } catch (e) { }
  }
  broadcast(msg, except) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) { try { ws.send(s); } catch (e) { } }
  }
}

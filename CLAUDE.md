# Quiet Gravel

A stylised low-poly, top-down rally game in a single HTML file, built with three.js r128.

**Live website:** https://rally.fstudents.workers.dev (Cloudflare Worker `rally` on Hanno's account). Every merge to `main` deploys it automatically (`.github/workflows/deploy.yml`, secrets set 2026-11-29); `cd server && npm run deploy` by hand only if that run fails.

**Live page (Claude artifact, older home):** https://claude.ai/artifact/GczuXQxx66s46p7BPUM9dn

- Publish updates to that URL with the Artifact tool, passing it as `url`, so the link stays the same. A new conversation must `read` it first.
- The page is the built file `quiet-gravel.html`.
- Never edit the built file by hand: edit `src/`, run `./build.sh`, then publish.

## Working together (GitHub)

Repo: `github.com/deepestblues/quiet-gravel` (private). Hanno owns it; collaborators propose changes, Hanno approves them.

- **Hanno's own sessions: always merge and deploy directly.** Once the tests pass, merge the pull request into `main` without asking again (Hanno's standing instruction); the deploy workflow ships it, so check that its run passed. Collaborators' pull requests still wait for Hanno.
- **Never push to `main`.** Make a branch named `<your-name>/<topic>`, commit there, push it, and open a pull request with `gh pr create`. `main` is protected: a pull request needs Hanno's approval and passing tests before it can merge.
- Before opening a pull request: `sh build.sh`, `node tools/cuneo_identity.js`, `node tools/physics_test.js`, and play what you changed in the browser preview. Fill in the pull request template.
- **Don't publish the live page from a branch.** Only Hanno publishes, from `main`, after a merge (the Artifact tool, `url` as above).
- Keep pull requests to one feature each so they are easy to review and to revert.
- Reviewing (Hanno's Claude): `gh pr checkout <n>`, build, run the tests, read the diff against the rules below, play it, then report. Approve or merge only when Hanno says so.

## Website (`server/`)

A Cloudflare Worker serves the game, the online race rooms (`/ws/<room>`, Durable Objects) and the leaderboards (`/api/lb`, D1). See `server/README.md`. Local: `cd server && npm run dev` (or the `site` config in `.claude/launch.json`), then http://127.0.0.1:8787. Every merge to `main` deploys it (GitHub Actions, `deploy.yml`). The artifact keeps working alongside it.

## Build and run

- **Intro:** every page load opens on a black "Click to start" (Tap on phones; browsers only allow sound after a gesture), then a ~4 s animation (`#intro` and its inline script in `src/shell.html`): a rally car seen from above enters in its headlights, spins two donuts and leaves its tyre marks; "Quiet Gravel" comes in below them with a thin orange line. Its car sounds are real recordings (`sfx/`, CC-BY 3.0, credited in Settings and `sfx/CREDITS.md`; `build.sh` builds them in as `window.SFX`), the engine loop pitched along the run and the squeal under the donuts; the whoosh and the thud (as the name lands) are synthesised, and so is the car if the recordings fail to decode. The next key, click or tap skips it (keys do nothing else); `?introhold` keeps it on the name.
- **Build:** `./build.sh` concatenates `src/shell.html`, the three.js tag, `voice/clips.js` and the `src/*.js` files in a fixed order into `quiet-gravel.html`. It also writes `test.html`. The concatenation order is in `build.sh`.
- **Preview:** the `game` config in `.claude/launch.json` starts a server on port 8766. Open `http://localhost:8766/quiet-gravel.html`. Characters like "·" show garbled on the local server; on the live page they render fine.
- **Driving it from the browser console:** the game's globals are reachable, e.g. `G`, `G.st`, `G.car`, `newStage()`, `startCountdown()`, `STAGES`.
  - Load a stage: `G.sel.stageId = 'col-du-ciel'; newStage()`.
  - A screenshot can steal focus and pause the game: click Resume via JS or hide the pause UI.

## Source map (`src/`)

| File | What it holds |
|---|---|
| `a_core` | Constants (DT 1/120, DS 2 m per road sample), maths, biomes |
| `a2_tune` | `TUNE_DEFS`: every adjustable number (tab, label, unit, min, max, default). Live values in `TUNE.v`, key bindings in `TUNE.binds` |
| `b_stage` | Seeded stage generator: centreline, elevation, `feats` (jump, crest, canyon), `launch()` ramp profiles, rivers, gates, pace notes. Drawn maps can shape their road by metres along it (`gen.at`: `pathShapes` for decks, kickers and gaps, `pathPads` for drivable roofs and a quay), pass over and under themselves (`pathLayers`, `pathDecks`) and have shortcuts (`pathShortcut`, `st.sideRoadAt`) |
| `c2_landmarks` | `LANDMARKS.circuit` (kerbs, gravel traps, barriers, grandstand, pits), `LANDMARKS.industrial` (sheds, tanks, silos, containers for Iron Works and Carrier Run; `gen.at.themes` sets the order along the road) and the set-piece builders (`SETPIECES`). An ETH Zentrum city map was removed at the user's request |
| `c3_florida` | Everglades (`LANDMARKS.glades`) and Florida Keys (`LANDMARKS.keys`): `flTools` props (stilt houses, signs, boats, airboats, gators, birds, docks, chickees), `flFill` fills every free spot near the road, and the runtime `floridaStep` (sliding gators, airboats racing you, the crossing gator, the sea battle). `GL_JUMP`, `KY_BRIDGE`, `KY_KEY` place the set pieces |
| `c4_alpine` | Alpine plumbing, builders and runtime (`alpineStep`, from `setpieceStep`): the helicopter drop start (`gen.at.heliStart`, `SETPIECES.heliStart`, `heliHang`, five tandem-rotor helicopters, the cars hang still in the countdown and drop at GO; you take the middle one, `HELI_ORDER`), the helicopter transport (`gen.path2` + `gen.at.flight`, `SETPIECES.flight`: cages at the end of the first piece, `flightCheck`/`flightCarry`/`flightCam`, `FLIGHT.T` (10) s on the clock, rivals fly too), music near a spot (`gen.at.music`, an alpine polka, `folkStep`) and a ski jump's distance with its board (`gen.at.skiJump`, `SETPIECES.skiJump`, `skiJumpMeasure`, online `jd` in presence) |
| `c_world` | Terrain (6 m grid), road ribbon, scenery, guardrails, rivers and canyon cuts, water, `heightAt`. For drawn maps: deck meshes that fade (`W.decks`), shortcut ribbons, water areas, colliders limited to a height range (`addBox(..., [y0, y1])`) |
| `d_car` | Rally car physics, HANDLING presets (drift, carry and others) |
| `d2_damage` | Crash deformation |
| `d3_cars` | The six rally cars: `stats` (hp, mass, grip, brake kN, gearing top speed, handling) derive the physics in `carPhysFromStats`; Physics settings multiply on top. Body meshes, incl. `buildF1` |
| `g3_carlab` | `measureCar(key)`: 0–100, top speed, braking, cornering g and turn-in, measured with the real physics on a flat plane |
| `e_render` | Renderer and tilt-shift post-processing |
| `f_audio` | Engine and effect sounds |
| `f2_music` | Music styles |
| `c5_japan` | Sakura Pass (`LANDMARKS.sakura`): `jpTools` props (torii, machiya houses and shops, stone lanterns, bamboo, rice paddies, vending machines, curve mirrors, pagoda, shrine hall, swan boats), `jpFill` (fills an even grid near the road, so the outside of a hairpin doesn't thin out), `SK` (where each section is, in metres), the torii jump over the lake (`SETPIECES.toriiJump`), the torii tunnel (`SETPIECES.toriiTunnel`, its beams fade over the car) and `sakuraStep` (petals, the tunnel fade) |
| `g0_stages` | The 21 `STAGES` (seed, biome, `gen` params) and `MEDALS`. Six are drawn maps: `quiet-park` (a closed circuit, `loop: true`), `iron-works`, `carrier-run`, `everglades`, `florida-keys` and `sakura-pass` (point to point, with `gen.at` shapes) |
| `g2_rivals` | Race-mode AI rivals |
| `g4_extras` | Penalties, own-best ghost, gates, water, cliff and canyon checks, medals; Iron Works' freight trains and hazards (`worksStep`, `worksCheck`); drawn maps' timed movers (`W.movers`, `moversStep`, `paceTime`; a pose can pitch with `rx`) and fading decks (`layersStep`); Carrier Run's jets in the air (`airStep`). `CRANE`: T (back on the road) is a 5 s crane lift (`CRANE_T`, a fixed number because it counts on the clock); it uses `MAT.vc` so it compiles no new shader |
| `g5_settings` | The settings panel (O key): tabs of sliders, key rebinding, named presets (localStorage + the page's shared `db` collection `presets`), JSON export/import |
| `g6_carsel` | The garage (C on the title): turntable render, car list, stat bars from `measureCar` with a Cuneo tick |
| `g7_multi.js` | **Online races**: on the website over the server's rooms, in the artifact over its `room` capability. Lobby (the Multiplayer tab): a room card with a connection dot, name, room, Join/Leave, a new-room button and **Copy invite link** (`?room=<name>` opens the game in that room and joins), and every player with colour, car, paint and what they are doing; beside the stage details a race box (collisions on/off, Start race for everyone; the start button becomes Practice alone). Live standings. Player collisions are per race (the starter's "Collisions" switch): each game moves only its own car, using the other car's predicted position; contact bumps but never crashes. ~50 presence updates a second carry pose, velocity and yaw rate (receivers predict forward); a crash travels as its damage info + seed, so every screen shows the same dents and flying parts. Other players appear as coloured dots on the progress bar. A race carries the host's Physics and Car settings (only those off their defaults); everyone else races on them and gets their own back in the menu (`useHost`/`restoreOwn`). Developer cheat: Ctrl+P in an online race calls an orbital strike on the nearest opponent (beam on every screen, no light so no shader recompile, the target's game crashes its car). Online races start on a grid, two abreast (`gridPlace`); a crash pops a notice for everyone and its parts stay on the road until the race ends (`respawn`, `wrecks`). A crane lift travels in presence too (`lift`: base, height, time), so everyone sees the crane. Self-contained; see its header for how to remove it |
| `g8_board.js` | **Leaderboards** on the hosted website (best time per driver and car per stage). Self-contained; hooks in by wrapping `showResults`, `lapDone`, `renderTitle` |
| `g9_campaign.js` | **Campaign**: the season map on the title (Campaign tab; the Multiplayer tab lists every stage). `SEASONS`/`CAMPAIGN` in `g0_stages` fix the order; bronze on a stage unlocks the next, the random stage opens when all are beaten. Progress is its own best time per stage (`qg:camp:<id>`, `CAMP.record`), set only by runs on the default Physics and Car settings; the plain best time still counts every run. In the Multiplayer tab every car and paint is open. A one-off wipe of saved times runs on boot (`qg:campaign`). Rewards: `CAR_UNLOCKS` (bronze on a season finale, the F1 for Quiet Park), `SKIN_FOR_GOLD` (a paint job per gold; Solid Gold for gold everywhere). Paint jobs are `SKINS` in `d3_cars` (any car, `buildCarFor(key, CAMP.colorsOf(key))`; decals and a police light bar); the garage has a paint picker and shows locked cars; online races send your paint |
| `g9w_worldmap.js` | **The campaign as a 3D world** (screens wider than 900 px): a sea with an island per season (`WM_SEASON`), stone pedestals and a dotted road, HTML shield badges (number, medal stars, padlock). Built once into `GFX.scene` far from any stage (`WM_O`); on the title the camera looks at it and the stage world is hidden. Drag, wheel or arrow keys pan; a badge picks its stage. Phones keep the flat map |
| `g_game` | Game loop, states, input, menus, results, local storage. Jump cam (`jumpCam`): on take-off it predicts the flight over `heightAt`; at `jumpCamMin` s or more (default 1.0: the canyon, the container jump, Kuusi's big one, Iron Works' pipeline, Carrier Run's) it cuts to a low trackside shot in slow motion (`jumpCamSlow`, 0.4× game speed; the clock counts game time) and cuts back `jumpCamBack` s (0.35) before landing. Campaign only (never in the Multiplayer tab or an online race) |

## Testing

Prove changes before publishing.

- `node tools/physics_test.js`: rally handling. Countersteer out of a 35° drift should take about 0.68 s on the drift preset.
- `node tools/cuneo_identity.js`: the Cuneo must drive exactly as in version 29 (the user's reference car; never change its handling).
- `node tools/car_lab.js`: measured numbers per car.
- `tools/autodrive.js`: paste/eval into the page, then `autoDrive({ stage, car })` drives a stage with the real physics, synchronously. `balanceTable(stages, cars)` compares cars. Use it for balance, medal times and benchmarks.
- `tools/bench.js`: eval in the page (after `autodrive.js`), `await benchAll({ crowd: 3 })` gives per-stage CPU and GPU ms (GPU via `EXT_disjoint_timer_query_webgl2`), fps, draw calls, triangles and heap growth. It holds the game's own animation loop while measuring. In a hidden browser pane, rAF is throttled, so use this instead of the FPS counter.
- `test.html?mockroom` loads `tools/room_mock.js`, a stand-in for the `room` capability over BroadcastChannel: two local tabs act as two players. The published page never includes it.
- `tools/layers_test.js`: paste into the page, then `layersTest()`. On a small test stage that is never shipped, it checks the drawn-map plumbing with the real physics: a road over itself (the car stays on its level, the deck fades, parapets on the deck don't stop the road below), a shortcut (no corner-cut penalty), a water area and a mover (both crashes).
- `tools/alpine_test.js`: paste into the page (after `autodrive.js`), then `alpineTest()`. On a small test stage that is never shipped (`alpineTestStage()`), it checks the alpine plumbing with the real physics: the helicopter drop start, the wide start, ice, the mountains, the helicopter transport, the ski jump's distance and board, and rivals that fly too.
- `tools/jump_trial.js`: paste into the page, then run `trial(lipIdx, speedMs)`. It fires a test car at a jump or canyon and reports landing impacts. A landing impact above 9.5 is a crash. Keep landings under about 8 from 90 to 160 km/h.
- To set new medal times, use a scripted test-driver run. A stage's silver is about 0.84 × the driver's time; gold is 0.9 × silver and bronze 1.2 × silver.

## Rules learned the hard way

- **Performance:** the game is GPU-bound on pixel fill (CPU is ~0.3 ms per frame; physics ~5 µs per step). Resolution is the big lever (`pixelRatio`, auto resolution). Land and scenery use `MeshLambertMaterial` (flat faces, same look as the old rough PBR), the road stays PBR for its wet look, and headlight spotlights are only `visible` at night. Draw calls are ~100 per frame thanks to chunk batching; keep new scenery in `getB` batches.

- **Drawn maps** (`gen.path`): control points `[x, z, y]` in metres through a Catmull-Rom spline. **The game's +x is on a north-bound car's right only when z points south**, so map coordinates go in as x = east, z = south. A loop (`loop: true`) times laps: `G.progIdx` keeps counting past the end of the lap, `lapStep`/`lapDone` in `g_game`, best lap stored as the stage's best. No ghost, splits or rivals on a loop. Check a new layout never comes within ~40 m of itself (it once crossed), except where it is meant to pass over or under itself.

- **A drawn map over and under itself** (`gen.at.layers: true`): wherever the road runs 6 m or more above another stretch of itself (keep 8 m or more), that stretch is a deck. The ground under it stays at the lower road's level, `st.project` keeps a car on its own stretch by its `hint`, and the deck fades while you drive beneath it. Colliders on a deck take a height range (`addBox(x, z, hx, hz, yaw, kind, [y0, y1])`) so they don't stop the road below. Car-to-car contact already ignores cars more than 1.3 m apart in height.
- **Shortcuts** (`gen.at.shortcuts: [{ from, to, via, half, surf, kick, gap, lift }]`): short roads of their own between two points of the main line. On one, progress runs along the main line between its ends (no corner-cut penalty, splits and ghost unchanged), it counts as road for grip, and a crash puts you back on the main line. Rivals keep to the main line.
- **Alpine plumbing** (drawn maps, `c4_alpine`):
  - **Ice** is a surface (`SURF.ice`, `muIce`), appended to `SURF_IDX` so the others keep their indices.
  - **Width:** `gen.at.wide: [{ s0, s1, half }]` widens the road (that half-width at s0, easing to normal by s1, either way along the road; with `rin`/`rout`, the half-width from s0 to s1, easing in and out: a ski run). `st.halfW`, `st.edge(i)`, and `st.roadDist` keeps scenery off it.
  - **Helicopter start:** `gen.at.heliStart: { s }` plus the stage's `maxPlayers: 5` (the online start button stops at more; rivals at most 4).
  - **Two pieces and a flight:** `gen.path2` is a second piece; its samples follow the first's last one (`st.flyIdx`, a `fly` gap with no road that `project` and `posAt` never land on, each piece smoothed on its own). `gen.at` metres count along both. `gen.at.flight: { T, lanes, gap, cage, drop, via: [[x, z, y], ...] }`. No crane (T) while flying.
  - **Steep slopes:** the ground carries a grounded car down at most 14 m/s; a stage with ski-steep, fast slopes sets `gen.gvyMin` (e.g. -40), or the car lifts off them and lands hard.
  - **Mountains:** `gen.at.mountains: { rise, amp }` lifts the ground far from the road into peaks instead of the flat fill.
- **Water areas** (`gen.at.water: { y, polys: [[[x, z], ...]], bed }`) cut the ground below the surface inside each polygon, except along the road; falling in is a crash. **Movers** (`W.movers`): a set piece's timed obstacle (`pose(t)`, `box`, `msg`), timed with `paceTime(s)` like the trains; touching one is a crash.

- **Cuneo is the baseline and stays exactly as it is.** Balance other cars against it with `balanceTable` (all within about ±3% on rally stages; the Vortex F1 is a circuit car and is slow on gravel by design).

- **No magic numbers:** a new tunable goes into `TUNE_DEFS` with its current value as `def`, and the code reads `TUNE.v.<id>`. Defaults must reproduce the shipped feel; `node tools/physics_test.js` output should not change when only plumbing changes.
- **Capabilities** the page is published with: `{downloads: {}, db: {}, user: {}, room: {}}` (room only for online races). Shared presets need `db`. A friend on another account needs Editor access (an outside Viewer can only read).

- **Record versions:** when a stage's layout changes, bump its entry in `RECORD_VERSIONS` (`g_game.js`). That clears the player's old best time, last time and ghost once. Width or colour changes don't need it.
- **Maps are dense.** The game camera only shows about 30-40 m either side of the road, so a drawn map fills every metre of that strip (buildings, props, plants, people; `flFill` in `c3_florida` is the pattern). Long empty stretches, open ground or open water read as unfinished. Keep a stretch of pure water short, with land on at least one side.
- **Water** on a drawn map (`gen.at.water`): `bands` (water beyond d metres from the road, by distance along it, one side or both), `open` (water right under the road: a bridge), `far` (everything the road grid didn't reach), `dry` islands, `sheet` (one surface under the whole map), `color`, `spec`, `msg` (the crash text). Spectators never stand in it. Water given only as `polys` (no `sheet`, `far` or `bands`) is water only inside them (`underWater` in `b_stage`), so a lake can sit high on a hilly map with a town below its level (Sakura Pass).
- **Ground under the road:** a pass in `c_world` lowers any ground triangle that pokes above the road. Keep it.
- **Rivers and canyons** share one system (`st.rivers`, with `canyon: true` for gorges). A river follows the terrain and stops before it reaches another stretch of road.
- **Road gaps** (`st.gaps`): the road isn't drawn over them, `heightAt` returns the ground there, falling in crashes the car, and `gapSafeIdx` puts cars back past the gap.
- **The ElevenLabs key** lives in the macOS Keychain under `elevenlabs-api-key`. It is read only by `tools/make_voice.py` and must never be printed or put into the page. The rendered clips are already in `voice/clips.js`.

## Set pieces (one signature moment per stage)

- **Pedal to the Metal:** the canyon jump.
- **Col du Ciel:** a rock gallery (`gen.tunnel`, `SETPIECES.tunnel`): window arches to the valley, darker inside, engine echo, the roof fades so the camera sees the car. Road unchanged.
- **Harbour Gymkhana:** a container ramp over the harbour basin (`longStraight`, `canyonGap: 10`, `canyonDepth: 4.5`, `SETPIECES.containerJump`). Clears from ~65 km/h; soft landings 70-160 km/h. Layout changed in version 30 (`RECORD_VERSIONS` 2).
- **Coastal Tarmac:** a level crossing (`gen.crossing`, `SETPIECES.crossing`) with a scripted train: same timetable every run, due at the crossing 1.5 s after a silver-pace driver (`trainDue` in `g4_extras`). Barriers, lamps, bell, horn; touching it is a crash. Road unchanged.
- **Iron Works:** an industrial drawn map (biome `industrial`). Up a loading ramp onto a factory roof, a jump over the alley to the next roof, a drop onto steel plates, a pipeline jump over a trench, four freight tracks with trains on a timetable (they never touch the road; the flyover crosses them), and a harbour whose quay has no barrier: water on the right from the coast to the finish, a pier with a hairpin round a crane's foot. Its shapes are all in `gen.at` (`lift` decks, `kick`, `gap`, `pads` roofs, `quay`, `yard`); roofs and the quay apron are `st.pads`, which `heightAt` takes the highest of. Short of a gap's far side is a crash (`Short of the landing`), so is the harbour, the pipeline and a train.
- **Everglades:** gator park start, gator alley (gators on every bank, some slide in as you pass, one crosses the road on a timetable: halfway across when a silver-pace driver arrives; hitting it is a crash), the airboat channel (five airboats race you, one runs under the jump), a jump over the cross canal (`GL_JUMP`, soft landings from 110 km/h), the mangroves and the fish camp.
- **Sakura Pass:** spring, 2.3 km, silver 1:15. A hot-spring town (a street of shops and inns wall to wall, lanterns strung across), rice terraces stepping up away from the road, a ladder of hairpins through bamboo, cedar and cherry blossom, a ridge, then a jump across a mountain lake (`gen.at` kick and 24 m gap at `SK.jump`, water polygon at y 46) over a vermilion torii standing in the water: the car clears its top by 2-2.6 m and lands softly (6.4-7.1) from 90 to 170 km/h; short of the far side is the lake. Then the shore (teahouse on stilts, jetties, swan boats, an island shrine) and a tunnel of torii gates to the shrine and pagoda at the finish.
- **Florida Keys:** Key Largo, a ~450 m bridge (`KY_BRIDGE`) between two fleets, Japanese on the left and US on the right, firing over the road (spectacle only, nothing can hit the car), then the highway along a key with the US ships still on the sea side (`KY_KEY`), and Key West to Mile 0.
- **Carrier Run:** the second industrial drawn map, 5.1 km, silver 3:00. Compact passages that pass over and under themselves (`gen.at.layers`) alternate with fast ones outside the works. J1 jumps the final run, a 270° climbing loop (open, with striped walls, `gen.at.walls`, only on its last 90 m where the ground falls away beside the J2 ramp; without them rivals ran off there), J2 jumps your own run-up; a container canyon and a crane over a pit, its three containers hanging still high above the flight path (`SETPIECES.craneLift`, scenery only); the hill with two hairpins and a ridge; a drop into a steep slope; a bridge over the canyon; a jetty ramp onto an aircraft carrier (a placed pad, `gen.at.carrier`) with never-ending flight ops beside the road (movers, `CR_AIR` in `c2_landmarks`, timed with `paceTime`; touching a jet is a crash): each catapult line launches every 20 s, the port line's next jet comes up on a deck-edge lift, the starboard line's lands on the arrestor wires and rolls to the catapult (a silver-pace driver sees a landing as they leave the jetty and both launches on the deck), and its ski-jump bow back over the water; a car park spiral and a long hall (both fade over the car). Jets in the air (`airStep` in `g4_extras`, `AIR`; scenery only): two fly over the grid side by side just before GO, and within 450 m of the carrier a pair passes low over the road where the car is heading every 9 s (higher over buildings, stacks and the island); each launch, landing and pass roars (`AU.jet`). No shortcuts and no moving containers: both were taken out after play-testing (`RECORD_VERSIONS` 2). `gen.at.runoff` keeps trees and props off the outside of a fast exit (`sideDress.reserve`). Shapes are in `gen.at` (`level` puts the deck at a fixed height). The Vortex F1 takes the loop so fast that it overshoots J2; the rally cars land J2 softly from 70 to 110 km/h. Several run-ups bend just before a lip, so its rivals go flat out only once the road to the lip is straight (`rivalLipStraight`, `lipRun` in `g2_rivals`).
- Builders live in `c2_landmarks.js` (`SETPIECES[name]` builds, `.reserve` claims the ground before scenery); runtime in `g4_extras.js` (`setpieceStep`, `trainCheck`).

## Backlog

Set pieces approved, one signature moment per stage:

1. **Kuusi Jumps:** "the big one". A blind crest jump with the crowd packed up to the lip. The landing turns into a corner.
2. **Harbour Gymkhana:** a donut box. One gate needs a full 360° spin around a container (now alongside the container jump).

Possible later: a physics-settings panel so players can tune handling values themselves.

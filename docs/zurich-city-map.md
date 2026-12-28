# Zürich city map: the plan (up to phase 1)

A new map through the centre of Zürich, rebuilt 1:1 where the track runs. Its own stage, not a replacement for
Rämistrasse. This file holds what has been decided so far and the plan up to the end of phase 1.

Status: phase 1 under way. Step 1 (the terrain) is done from the GLC to the Bahnhofbrücke (see Step 1 status and the reroute of 2026-12-06). Step 4 has Stadt
Zürich's 3D buildings along the whole route, from the start to the finish (to the turn onto Rämistrasse and round the ML
as the model is; the rest modelled in Blender with 3D facades, see "The rest of the route's buildings, in Blender"); steps 3 and 4 from OpenStreetMap (streets, pavements,
trees, street furniture, the other buildings) along the whole route (see Steps 3 and 4 status). The main station (Zürich HB) remains modelled beyond the new finish (see the current route below).

**Where the work lives:** the branch `amin/zurich-map`, kept apart from `main` until the map is done (then one pull
request). Every session working on the map branches from it and merges back into it, never into `main`. Its test site is
https://zurich.quiet-gravel.workers.dev (the Cloudflare Worker `zurich`, on its own account, not the game's): nothing
deploys it by itself. After a change on `amin/zurich-map`, run `node tools/zurich_site.js`: it builds, wraps the page
so it opens on the map (skips the tutorial and the name prompt, unlocks the Lab, picks `zurich2`), uploads it and reads
it back (`--dry` only writes `zurich-site.html`, to open on the local preview server first). Its header says what it
needs: in a Claude Code cloud session connected to that Cloudflare account, nothing; by hand, `CLOUDFLARE_API_TOKEN`.
The page leaves out the two piano recordings (the Worker may be 3 MB compressed at most), so that music style is silent
there. Keep `main` merged into the branch every day or two (`git merge origin/main`), so the final pull request stays
small; `staging` (https://rally-staging.fstudents.workers.dev) can show the branch too, but it is shared by everyone.

**Source data:** `data/zurich/` (`sh data/zurich/fetch.sh`, then the commands in its `README.md`): everything the
generated `src/c9_zurich2_*.js` files are built from, so any session can rebuild them or build more of the route.

**Reference photos:** `docs/zurich-refs/` (19 Google Earth screenshots covering the whole route, from the GLC to
Central; its `README.md` says what each shows and where, in metres along the route, with the street the route follows at each stretch). Look at them before detailing facades, roofs and ground; never trace or measure from them.

---

## 1. The route

**Current Lab layout, 2026-12-17** · 2,462 m from the start line to the finish.

Drive from the GLC through the Gloriarank and past the ETH. Turn left from Tannenstrasse through the
Polyterrasse, crest the hill, descend Künstlergasse and follow Seilergraben and Zähringerstrasse to Central.
Cross Bahnhofbrücke, take the **first left** along Bahnhofquai at street level, then the **first right**.
The timing gate is on the straight on Beatenplatz, about 24 m beyond the turn.

- The orange line now turns in earlier before the ETH Link. The outside wall eases back to the portal.
- The wall opens out after the ETH Link. A 40 m profile adds 1.33 m at the brow, perpendicular to the takeoff.
  The road falls away onto a graded landing. The tyres and the visible road use the same terrain grid.
- On Rämistrasse, the landing and Zähringerstrasse, a 24 m weighted average smooths the surveyed road height
  and crossfall. The last of these straights follows the tight right off Mühlegasse.
- The final pass fits a local plane to road samples within 16 m of each terrain vertex. It follows the race
  path through the hairpins, carries the deck slope onto the approaches and leaves the river below the bridge.
  Add the jump after this pass so the filter preserves the full lip.
- **Ctrl+1** (Lab tab) starts a run at 1570 m, on Seilergraben's straight along the Zentralbibliothek, to try Central
  without driving there (`ZH2.def.spots`, `LAB.spot`). The run doesn't count, and R starts from the line again.
- Three Flexity trams at Central (2026-12-24, `ZH2CC`, `zh2CentralTrams`) meet you the same way at any pace. One comes in from
  Seilergraben under the Polybahn's truss and fills the outside of the hairpin round the valley station while you
  take it, so the line there runs 6 m inside its track (`CENTRAL` in `ZH2`). At the next hairpin one leaves down the
  Limmatquai and one comes up it. They pass each other on the route, a wall across it at 2140 m, level at about 2152 m,
  and at 2168 m their tails are 9 m to the outside of the route and 8 m to the inside. The trigger is at 1650 m. Each sets off when the
  time you need to its mark is what it needs too, and keeps correcting its pace. While you stand well short of the
  mark it waits. The bodies and collision boxes follow the same rails. The little traffic island on the new line is gone
  (`ZH2CT.gone`). Platform ramps at Platte and Central start 6 m from the line and reach full height
  at 10 m. On the quay, grade the paving and its collision triangles together.
- The forecourt, Bahnhofquai and last right have spectators behind blue and white rails. The rooftop signs
  identify the [shop at Bahnhofbrücke 1](https://www.coop.ch/de/standorte/coop-supermarkt-zuerich-bahnhofbruecke/1905_POS).
  Both signs use shared bevelled letter meshes based on the supplied reference. The start stripe and finish chequers follow the road surface.
- Künstlergasse keeps a modest flare through the long right. The widest section is 11.5 m across, down from 17.4 m.
- The old southbound underpass, both of its ramps, the station jump and the finish inside the station are retired.
  The station and its fountain remain scenery. The short finish has a 10 m gate and two catch nets.
- The survey trace in `ZH2_DEM.route` still covers the longer city loop for placing scenery. The race uses
  `ZH2.def.gen.path` in `src/c9_zurich2.js`. Use `st.finishIdx` for the timing plane and `st.startIdx` for the start.

#### Driving checks

Select Zürich · Beatenplatz in the Lab, use default tuning and clear weather, then load `tools/autodrive.js`
in the console. With the trams stepping at 60 Hz, expect the Cuneo to finish without recovery and make one
flight of roughly 50 m at about 130 km/h. Check the landing and the narrow street for extra hops.

```js
const flights = [];
const result = autoDrive({ car: 'cuneo', l0: 5, l1: 0.35, maxT: 180, onStep(n) {
  if (n % 2 === 0) setpieceStep(2 * DT);
  const c = G.car, s = c.prog?.s;
  if (c.grounded || s == null) return;
  if (!flights.length || flights.at(-1).step !== n - 1) flights.push({ start: s });
  Object.assign(flights.at(-1), { end: s, step: n });
} });
console.assert(result.state === 'finish' && !result.resets, result);
console.assert(flights.length === 1 && flights[0].start > 1160 && flights[0].end < 1250 &&
  flights[0].end - flights[0].start > 42, flights);
```

Check Zähringerstrasse across its width too. The load calculation in `d_car` samples the road 2 m ahead and
behind the car. With a 40 m/s approach, the load must stay positive even off the centreline.

```js
const st = G.st;
let minLoad = Infinity;
for (let lat = -3; lat <= 3; lat += 0.5) for (let s = 1810; s <= 2036; s += 0.25) {
  const i = s / DS, [x, z] = st.posAt(i, 1, lat), h = st.H[Math.round(i)];
  const y = d => st.heightAt(x + d * Math.sin(h), z + d * Math.cos(h), Math.floor(i));
  minLoad = Math.min(minLoad, 1 + 40 ** 2 * (y(-2) + y(2) - 2 * y(0)) / (4 * GRAV));
}
console.assert(minLoad > 0, minLoad);
```

At Central, drive slow (`latK: 0.28, brkK: 0.4, vMax: 16`), normal and fast (`latK: 0.62, brkK: 0.8`) and read
`G.W.zhCc` (each tram's nose is `sNose(worksTime())`). At 2050, 2086 and 2168 m each nose should be within about 5 m of
the same place, and no run may touch a tram.

For Central, repeat the load check from 2040 to 2250 m. Sample every 0.25 m across the clear
road out to 5 m either side and turn the velocity vector up to 0.25 radians each way. Use the recorded speed
at each point, then repeat 10% faster. The riverside edge at 2200 m and the bridge approach should stay loaded.
With a saved time, verify there is no ghost on Beatenplatz and the ghost setting returns on a standard stage.
Check the start crossing, the left into Leonhardstrasse at 990 m, the descent at 1250–1290 m, the full yellow
crossing at 1500 m and both edges of Zähringerstrasse at 1860 m in the driving camera. Check both Central
trams for clearance as they move and again during replay. From the bridge, check the lettering from both
sides and verify that the roof is visible through both o’s and the p.

### Original proposal (superseded)

About **4.1 km** (4,114 m), from **474 m** down to **406 m** (lake level). Traced in Google Earth (project "Main 2"),
saved in `tools/zurich2/main2.kml` (108 points, WGS84):

1. **Start:** the car park in front of the ETH GLC building, by the statue (Gloriastrasse).
2. Out across the tram tracks, then the hairpin round the ASVZ Sport Center at the **Gloriarank**, and down
   Gloriastrasse beside the tram line.
3. Along Rämistrasse past the **ETH main building** (dome, half-round forecourt, the tram stop opposite the USZ), then
   round the building.
4. Through the **tunnel under the Polyterrasse**.
5. Steeply down the Seilergraben **under the Polybahn bridge** to **Central**, across the square past the tram shelters.
6. Over the Limmat on the **Bahnhofbrücke** and past the **main station** (Hauptbahnhof, Bahnhofplatz).
7. Along the **Bahnhofstrasse** up to **Paradeplatz**.
8. Over the Limmat again on the **Münsterbrücke**, past the Wasserkirche and the Grossmünster, then along the
   **Limmatquai** to **Bellevue**.
9. Past the **Bellevue tram station**, the Quaibrücke beside the road, onto Sechseläutenplatz.
10. **Finish:** somewhere by the **Opera** (exact spot not decided yet).

Height profile (Google Earth): a steep first ~2 km (up to about 10%) down to the Limmat at Central, then nearly flat
for the last ~2.1 km (station, Bahnhofstrasse, the Limmatquai).

### Rough run time (an estimate, to be measured with `autoDrive` once the route exists)

Based on the average speeds of comparable stages (Rämistrasse, Dakar Dunes, Frozen Lake, Carrier Run):

$$t_\text{driver} \approx \frac{4114\ \text{m}}{90/3.6\ \text{m/s}} \approx 165\ \text{s} \quad (156\text{–}174\ \text{s})$$

| | Time |
|---|---|
| Test driver | ~2:36 – 2:54 |
| Gold | ~1:58 – 2:12 |
| Silver | ~2:11 – 2:26 |
| Bronze | ~2:37 – 2:55 |

## 2. The moments in the original proposal

Several signature moments, not just one:

| # | Moment | What it is |
|---|---|---|
| 1 | **GLC start** | The start on the car park in front of the GLC, then straight into the Gloriarank hairpin |
| 2 | **ETH main building** | Along its front past the dome |
| 3 | **Tunnel under the Polyterrasse** | A small one: under the terrace and out on the other side |
| 4 | **Polybahn bridge** | Down the Seilergraben under the Polybahn's steel bridge to Central |
| 5 | **Main station** | Over the Bahnhofbrücke and past the Hauptbahnhof |
| 6 | **Bahnhofstrasse to Paradeplatz** | The famous shopping street with its trams, up to the Paradeplatz tram junction |
| 7 | **Bellevue tram station** | Past the triangular canopy and the tram junction |

Landmarks along the way (later phases): Central, the Hauptbahnhof, Bahnhofstrasse, Paradeplatz, Fraumünster,
Wasserkirche, Grossmünster, Opera.

## 3. The concept: city maps

**Only for city maps for now.** The other maps stay exactly as they are.

Today a map is a centreline with a width: the road is a ribbon drawn along it, and the car has road grip only while it
is within that width. A city map works differently:

- **The ground of the city is the track.** What lies under the car (asphalt, tram rails, setts, pavement, square,
  water) comes from real survey data. A street is as wide as the real street; junctions and squares come for free.
- **The city's walls are the road's edge.** Building walls, kerbs, bollards, tram poles, trees and parked cars.
- **Tight to the street.** The route keeps to the real streets. Alternative lines exist only where we place them on
  purpose.
- **Showing the way belongs to the map and must look good:** barriers and fences at closed side streets, trams,
  crowds, marshals, signs and arrow boards. No painted strip and no on-screen arrow.
- **An invisible route line** stays for what needs one: progress, splits, the ghost, the co-driver's pace notes, the
  crane and the rivals.
- **Checkpoints** instead of corner-cut penalties.
- **Real proportions (1:1).** Where it gets too tight to drive, we may widen it a little.
- **The car physics stays untouched.** The Cuneo drives exactly as now.

## 4. The data

| Source | For | Verdict |
|---|---|---|
| **swisstopo swissALTI3D** (0.5 m terrain model, open data) | The terrain and the road heights | ✅ Phase 1 |
| **Stadt Zürich official survey** (Amtliche Vermessung, ground cover) | Street, pavement, island, water and building outlines | ✅ Phase 1 (street widths, building boxes) |
| **Stadt Zürich 3D city model, LoD2** (open data) | Building heights now, real roofs later | ✅ Phase 1 (heights), details later |
| **OpenStreetMap** | Street centrelines, tram tracks, markings, street furniture | ✅ Phase 1 (route), details later |
| **Stadt Zürich tree register** (Baumkataster) | Real street trees | Later |
| Google Earth / Photorealistic 3D Tiles | | ❌ Not allowed (no extraction or offline use, not even traced) and far too heavy. Only for looking at, and the route line we drew ourselves |

- The data comes in over **Google Drive**.
- The route is in the repo: `tools/zurich2/main2.kml`. Files under `tools/` need Hanno's approval in the pull request
  (`.github/CODEOWNERS`).
- Raw data stays out of git. Only the generated files go into `src/`, made by tools in `tools/` whose header gives the
  command, as with `tools/zurich_3d.js`.

## 5. How we work

- **Branch:** all work happens on its own branch, not on `main`, so current players are not disturbed. Every merge to
  `main` deploys the live website, so nothing reaches `main` until it is ready, and then only through a pull request
  that Hanno approves.
- **Testing:** in the local browser preview (see `CONTRIBUTING.md`). While it is being built, the map is a stage that
  only appears in the Lab tab (Ctrl+L on the title), so even once merged nobody sees it by accident.
- **In phases:** first a rough layout to tune the track, then detail added step by step.
- **In sections:** the layout is built **from the GLC to the ETH main building first**, not the whole route at once.

---

## 6. Phase 1: the layout

Goal: a very low-poly version of the map (terrain, buildings as plain boxes, the route) that can be driven, so the
layout can be fine-tuned before any detail goes in.

**Section 1 first: GLC → ETH main building.** The GLC start, the Gloriarank hairpin, Gloriastrasse, and along the ETH
main building. Phase 1 is done for this section, tuned, and only then extended down to the Opera.

Where things are along "Main 2" (metres from the start; LV95 from swisstopo's approximate formulas, about 1 m):

| m | Point | LV95 (E, N) |
|---|---|---|
| 0 | Start, GLC car park | 2684198, 1247970 |
| ~100–330 | Gloriarank hairpin | |
| 569 | Onto Rämistrasse | 2683902, 1247700 |
| 569–858 | **Along the ETH main building** (Rämistrasse, past the dome) | |
| 858 | Corner at the north end of the main building | 2683810, 1247973 |
| 997 | Corner at its north-west end, turning south (Polyterrasse side) | 2683676, 1247941 |
| ~1500 | Down towards the Seilergraben | 2683723, 1247513 |
| ~1960 | Central | 2683503, 1247917 |
| ~2300 | Main station (Bahnhofplatz) | 2683170, 1247930 |
| ~3150 | Paradeplatz | 2683140, 1247114 |
| ~3460 | Over the Münsterbrücke | 2683440, 1247163 |
| ~3800 | Bellevue | 2683525, 1246842 |
| 4114 | End of the line (Opera) | 2683722, 1246682 |

Proposal: **section 1 runs from 0 to about 1,000 m**, to the corner at the main building's north-west end, so it holds
the GLC start, the Gloriarank, the whole drive past the main building and the turn towards the Polyterrasse.

### Step 1: the terrain

1. **Coordinate frame:** Swiss coordinates (LV95) in metres, so all the Swiss data fits exactly without conversion
   (only OSM is converted, once):

   $$x = E - E_0, \qquad z = N_0 - N, \qquad y = H - 406\ \text{m}$$

2. **Data:** swissALTI3D GeoTIFF tiles (1 × 1 km, 0.5 m), named by their south-west corner in km (E-N). With the
   ±150 m strip:

   | | Tiles |
   |---|---|
   | **Section 1** | 2683-1247, 2683-1248, 2684-1247, 2684-1248 |
   | Whole route (adds) | 2682-1246, 2682-1247, 2682-1248, 2683-1246 |

   The download list is swisstopo's CSV of links (on Google Drive); the session environment "quiet-gravel" allows
   `data.geo.admin.ch`, so the tiles are fetched straight from it. Section 1's four tiles (release 2026) are
   Float32 GeoTIFFs, 2000 × 2000 px, LZW-compressed in 128 px tiles, about 17 MB each.

   First check against Google Earth's profile (heights read straight from the tiles at points on the route):

   | m along the route | Point | swissALTI3D |
   |---|---|---|
   | 0 | GLC start | 473.1 m |
   | 212 | Gloriarank | 460.5 m |
   | 539 | Gloriastrasse, lowest point | 447.9 m |
   | 723 | Rämistrasse at the ETH | 453.0 m |
   | 997 | North-west corner of the main building | 448.9 m |
   | 1500 | Towards the Seilergraben | 419.8 m |
3. **Tool** (`tools/zh2_terrain.js`, Node, no dependencies):
   - crop to a strip of ±150 m along the route;
   - resample to 2 m within ~40 m of the route and to 6 m beyond (the game's terrain grid);
   - smooth the road surfaces along the road, so the noise and kerb edges in the 0.5 m data don't shake the car,
     keeping the real slopes;
   - write `src/c9_zurich2_dem.js` (estimate for the whole route: 170 to 280 KB).
4. **Where the terrain model is wrong for us:**

   | Place | Problem | Phase 1 fix |
   |---|---|---|
   | Polyterrasse | It's a structure: the terrain has only the road under it | The terrace as a box deck over the road (the existing over-and-under system) |
   | Retaining walls (e.g. Seilergraben) | The grid makes a vertical wall a slope you can drive up | Detect very steep cells and put walls there |
   | Limmat, lake | Only a flat surface | Water polygons at $y = 0$; falling in is a crash |
   | Bridges | Removed | Not on the route; scenery later |

5. **In the game:** a city map takes its heights from this grid (`heightAt` samples it) and its terrain mesh from the
   same grid; no road ribbon pulls the ground. This lives in the stage and world code, not in the physics files that
   `lab_guard` watches (`a_core`, `a2_tune`, `d_car`, `d3_cars`). The other maps' built worlds are hashed before and
   after, to show they did not change.
6. **Check:**
   - a top-down picture of the terrain coloured by height, with the route on it;
   - the height profile along the route compared with Google Earth's;
   - a free drive over the bare terrain.

**Step 1 status: done for section 1** (branch `amin/zurich-map`)

- `node tools/zh2_terrain.js <tiles folder> [--to 1030]` writes `src/c9_zurich2_dem.js`: the route up to 1,030 m (32
  points) and a 2 m grid within 150 m of it, 93,000 points, 410.9–508.4 m, **134 KB**. For now one grid at 2 m
  everywhere: the 6 m grid further out is still to do (the whole route would be about 500 KB without it).
- `src/c9_zurich2.js`: the map "Zürich · Beatenplatz", only in the Lab tab (Ctrl+L on the title, row "LB" at the end of the
  list). The ground is the terrain model (`gen.dem`), no road ribbon; the route is an orange line on the ground, grey
  on the run-out.
- `buildWorld` (`c_world`) takes a terrain model when a map has one (`gen.dem`): its own grid, its heights, no ribbon.
  Every other stage builds exactly as before (all 25 hashed against main: no difference); `lab_guard` passes.
- **Checks:**
  - the route's line and the ground under it agree within 0.2 m all the way;
  - heights along the route: 472.7 m at the start, 448 m lowest on Gloriastrasse, 455 m along the ETH, 448 m at the
    end of section 1 (Google Earth: the same shape);
  - the Cuneo drives it with the test driver in **45 s** (83 km/h on average, 133 km/h at most), no crash, no reset.
- Still open from step 1: the retaining walls (steep cells as walls), the deck over the Polyterrasse tunnel and the water
  come with the sections that need them. The terrain mesh is 180,000 triangles at 2 m: measure it with `bench.js` once
  the boxes are in.

**Step 1 extended to Central** (branch `amin/zurich-map`, 2026-12-04)

- The terrain now runs to **1,990 m**: through the Polyterrasse, down the narrow lane and the Seilergraben, under the
  Polybahn to **Central**. The finish is on Central, and the 50 m run-out stops about 9 m short of the Limmat's bank: no
  Bahnhofbrücke yet (decided 2026-12-04). The same four tiles cover it. `node tools/zh2_terrain.js <tiles folder>` (default
  `--to 1990`): 139,000 points, 403.8–508.4 m, **202 KB**, 276,000 triangles in the stage.
- **The Polyterrasse: an open cut for now, no tunnel** (decided 2026-12-04). The terrain model is filled up to the terrace (451.0
  m) over the road, so the tool cuts the road back down into it (`CUTS` in the tool, `ZH2_DEM.cuts`): from 1,004 to 1,172 m
  the floor follows the cutting's own floor (448.8 m down to 445.5 m and up to 448.3 m), level under the terrace (1,053 to
  1,120 m), 8 m wide (the real cutting is about 7.5 m; on the 2 m grid the walls take a metre off each side). The tunnel's
  roof comes later.
- **The line nudged onto the streets' middles** where the traced line ran beside them (`NUDGES` in the tool): +2.25 m in
  the cutting (it ran into its left wall), +2 m in the narrow lane at 1,300–1,385 m (walls on both sides, about 7.5 m
  apart), −3 m along the Seilergraben (it ran 4.5 m from the retaining wall). The route's metres stay the traced line's.
- **Retaining walls** (`zh2Walls` in `c9_zurich2`): any step of 0.8 m or more between two neighbouring grid points is a
  wall, a box collider over the step's upper half, solid from 1 m below its foot to 0.25 m under its top (a car on the
  upper level drives off it, as off a real wall), neighbours joined along it: about 12,500 colliders. Their faces are
  painted stone (`gen.at.rockFaces`). The Seilergraben's wall (3–6 m), the cutting's and the lane's are now solid.
- **Checks:**
  - top-down picture of the terrain with the nudged route (the line in the cutting, the lane and the Seilergraben);
  - screenshots in the cutting, under the terrace, in the lane, on the Seilergraben and at the finish on Central;
  - the Cuneo with the test driver at `autoDrive({ latK: 0.4 })`: GLC to Central (1,976 m) in **85.6 s** (83 km/h on
    average, 142 at most), no crash, no reset. At the default `latK` (0.5) it runs wide out of the sharp left at 997 m
    into the cutting and clips the ledge beside its entrance at 70 km/h: a corner to look at in step 6 (tuning).
- **Flattened streets** (`FLATTEN` in the tool), where driving felt rough: Gloriastrasse round the Platte tram stop
  (345–548 m) and the straight before the sharp left into the cut (872–972 m). The model's streets ripple by 0.1–0.2 m
  every few metres (kerbs, islands, the grid's noise), and at 100 km/h that shook the car. There the ground is now the
  street's own height and cross-fall (a line fitted across it every metre, kerbs averaged away), smoothed along the road
  over 21 m, so the real slopes stay; it eases into the model over 5 m at the sides and 10 m at the ends, measured
  beside a rounded copy of the line (beside the traced line's corners a fan of points took one height: a crease). The
  bumps at 30 m/s (vertical acceleration from the height's second difference over 2 m, rms across the street): 3–4.6 →
  1.3–1.8 m/s² round the Platte, 2–9 → 1.9–4.5 m/s² on the straight. The test driver's time is unchanged (86.0 s).
  More stretches go into `FLATTEN` the same way.
- Still open: the tunnel roof over the cut, the water (Limmat) and the Bahnhofbrücke come with the next section.

**Step 4 started: the buildings round the start** (2026-12-04)

- The data: Stadt Zürich's "Bauten – Kombinierte Darstellung heute" (3D, LoD2), GeoPackage, own extent LV95 E
  2682061–2684739, N 1246201–1248839 (the whole route), 8,486 buildings. It stays out of git.
- `node tools/zh2_buildings.js <data.gpkg> [--from 0] [--to 570]` writes `src/c9_zurich2_bld.js`: every building within
  80 m of the route between those metres (the camera sees 30–40 m either side), turned to face outwards, without its
  ground faces; the largest ground face is kept as its footprint. Piers, landing stages and bridges are left out, and so
  is any building within 3 m of the route line (it stands in the street the route takes; now one shelter by the start).
  For now the start to the turn onto Rämistrasse: **62 buildings**, 8,400 faces, 211 KB, 14,000 triangles.
- In the game (`zh2Buildings` in `c9_zurich2`): the model's own walls and roofs, triangulated in their planes (courtyards
  kept), **one plain colour, no facades yet**; the points at a building's foot go 0.6 m under the ground there, so no
  building floats on a slope; each footprint edge is a collider just inside the wall, solid up to 0.3 m under the
  building's top. One mesh, one draw call. The test driver's time is unchanged (86.0 s).
- Past the Platte the model has only a few buildings within reach (the hospital's grounds): that stretch stays open.

### Step 2: the route

- The Google Earth line (`tools/zurich2/main2.kml`), snapped to OSM street centrelines, with heights from the terrain.
- The invisible route line for progress, splits, ghost and pace notes.

### Step 3: streets and water

- Street surfaces flat grey, pavements lighter, water blue, from the survey polygons. The real widths can be seen from
  the start.

### Step 4: buildings as boxes

- Footprints from the survey, heights from the 3D model, as plain boxes.
- Their walls are colliders: the edge of the drivable space.
- The ETH main building and the Polyterrasse as rough boxes too.

**Steps 3 and 4 status: done for section 1 from OpenStreetMap** (the survey and the 3D model can replace it later)

- `node tools/zh2_osm.js <osm extract>` (the download command is in its header) writes `src/c9_zurich2_osm.js` (93 KB):
  706 streets, paths and steps with their widths (`width`, else `lanes`, else the kind of road), 86 areas (squares, car
  parks and a parking bay, lawns, parks, flower beds, building sites), 211 buildings (footprints with their courtyards,
  height from `height`, else `building:levels` × 3.3 m), 25 canopies, 36 tram tracks, 32 marked crossings, 85 walls,
  hedges and fences, 169 trees and 231 pieces of street furniture (lamps, benches, bins, bicycle stands, bollards,
  fountains, post boxes, ticket machines, shelters), all within 135 m of the route.
- Left out because they stand on the route's own road: nothing built (the ETH GLC and ETH TAN stand 4 m from the line
  and stay), 10 benches, bins and ticket machines at the tram stop the route runs through, one tree.
- In the game (`zh2City` in `c9_zurich2.js`): streets asphalt, pavements and squares paved, lawns, building sites as dirt
  behind hoardings, tram rails at metre gauge, yellow zebra crossings, kerbs where a street meets its pavement; the
  buildings in `c8_city`'s facades (flat roofs, hipped ones where OSM says so); trees and furniture where OSM puts them.
  The paved ground drives as tarmac (building sites as gravel), so the real streets are drivable at their real widths;
  buildings, walls, hedges, fences, trees and poles are walls for the car.
- The route's own road is paved where OSM maps nothing paved: the start, which OSM maps as a garden in front of the GLC.
- **Checks:** the Cuneo with the test driver: still **45.0 s**, no crash, no reset, no hard contact anywhere; a car put on
  a side street 25-40 m from the route drives on tarmac, on a lawn off-road; `lab_guard` passes.
- **Cost:** the stage builds in about 1.4 s instead of 0.7 s (behind the loading sheet); about 414,000 triangles in all
  (the ground layers 150,000); in the game camera's view 105-170 draw calls and 108,000-132,000 triangles (before: 105-125
  and 35,000). Measured in a software renderer, so no milliseconds: `bench.js` on a real GPU before the next section.
- **Not yet:** the route is not snapped to OSM's centrelines (step 2): it runs up to 8.6 m off the nearest one in front of
  the ETH main building (881 m) and 14 m at the start (the garden); no road markings beyond the crossings (OSM has
  none); kerbs only where a street meets a mapped pavement.

**Detailing the start (0-350 m), matched by eye to `docs/zurich-refs/` 01-03** (December 2026)

- **OSM extract:** the whole route now (bbox `8.5395,47.3715,8.5575,47.3810`, the command in `tools/zh2_osm.js`): about
  1,240 streets and paths, 184 areas, 509 buildings, 11 sculptures. Roads and areas carry their surface (`:a` asphalt,
  `:c` concrete, `:p` paving, `:g` gravel; a footway with none is asphalt). A building's name falls back to
  `addr:housename`, then "street number", then "built YYYY" (the University's main building has only its date).
  Buildings under construction are left out (their site is drawn).
- **Facades and roofs:** the atlas (`c8_city`) is 8 × 4 cells now; the first 16 are unchanged (Rämistrasse looks the
  same, checked by screenshot). New: `grid` (the GLC's anthracite grid), `slats` (the ASVZ's rust-brown slats), `brick`
  (Careum), `panel` (UZH GLL's grey-blue panels), `band` (1960s concrete bands: ETZ, ETF, USZ), `tower` (the Careum
  tower's balconies), `solar` and `sedsol` (roofs with solar panels, on gravel or sedum).
- **Which look a building gets:** the 3D model's buildings take the most frequent OSM building inside their footprint
  (`zh2OsmAt`) and look it up by name in `ZH2_LOOKS` (`c9_zurich2.js`), else by kind and height (`zh2Look`). Walls get
  a ground floor (`CITY.GF`) and floors fitted under the eaves; flat roofs their roof cell turned to the footprint's
  long side, with roof plant (vents, boxes, skylights); slopes tile or copper. OSM-only buildings use `ZH2_LOOKS` too.
- **Ground:** asphalt, concrete slabs, paving, gravel and walkways from the OSM surfaces (`zh2Surf`). The GLC forecourt
  is asphalt as in the photos, though OSM maps a garden near it: `ZH2C.court` fills what OSM leaves unmapped within 24 m
  of the route's first 60 m on the GLC side (lawns kept), laid under everything else.
- **Building sites** (`zh2Site`, `ZH2C.site`): site huts of stacked containers, white tents, earth heaps, diggers,
  pallets and a skip; red-and-white poles along the hoarding near the route. Their dirt is draped exactly on the
  terrain, so no lawn shows through.
- **Sculptures** (OSM `tourism=artwork`): a plinth and leaning white blocks, sized by OSM's height; a collider.
- **Checks:** no page errors; the stage builds in about 2.5 s in the software renderer; the 3D model's 62 buildings make
  about 21,000 triangles; the page is 1.53 MB compressed. The test driver drives exactly as before (same time, same
  place). It crashed at 1022 m (x 176, z −417), in that build and in the one before: three retaining walls from
  `zh2Walls` (a 0.8 m step in the terrain) stood across the route there, at the start of the Polyterrasse cut (1004-1172 m).
  Fixed below (the walled streets).

**The walled streets: the crash at 1022 m fixed** (December 2026)

- **Why:** on the 2 m grid a wall is a slope from the street's last point to the first on top, so it takes a cell off the
  street beside it. In the cut under the Polyterrasse the floor ended 2-3 m from the line (the cutting is about 7.5 m wide)
  and in Künstlergasse 1.5-2 m, and `zh2Walls` made each grid step a box turned with the grid: a staircase whose corners
  stood in the street, one 0.9 m from the line at 1422 m.
- **The fix** (`ZH2.LANES` and `zh2Lanes` in `c9_zurich2.js`, no tool changed): along each walled street (Leonhardstrasse
  in the cut, 994-1180 m, half-width 3.75 m: OSM's 5 m road and 2.2 m pavement; Künstlergasse, 1288-1432 m, 3.5 m: a 4.7 m
  road, pavements, retaining walls 3-4.5 m off the line) the grid points within the half-width and 1.4 m are laid at the
  street's own height (the line's, a 5 m running mean, easing in and out over 6 m), so the floor is as wide as the street.
  Its walls are boxes turned along the line every metre where the floor ends, held to the nearest such end by at most
  0.25 m per metre (`LANE_W`), so they never stand on the slope and no corner pokes into the street: 3.2-4.6 m from the line
  in the cut. `zh2Walls` leaves out its own boxes inside them, and elsewhere any within 2.5 m of the line (one at 1223 m):
  29 of 12,335.
- **Checks:** the Cuneo with the test driver, `autoDrive({ l0: 5, l1: 0.35 })` (a shorter look-ahead for the narrow
  streets): from the GLC to Central in **81.3 s**, no crash, no reset, no wall contact anywhere, at least 2.4 m clear of
  the cut's walls and 1.7 m of Künstlergasse's (`{ l0: 6, l1: 0.4, latK: 0.4 }` and `{ l0: 4, l1: 0.3, latK: 0.45, kd:
  0.15 }` also finish, 85.2 s and 83.6 s; the earlier `{ latK: 0.4 }` too, 85.0 s, brushing the cut's right wall twice at
  63 km/h). With the default options it comes out of the 10 m corner into the cut (996-1004
  m) sliding wide, weaves along the cutting and loses its way (no crash). The old walls stopped even the careful driver,
  at 1422 m. No page errors; the page is 1.55 MB compressed; screenshots of both streets before and after.
- **Not yet:** the cutting's walls are the terrain's rock slopes (no built wall faces), and still no roof over the cut.

**The ETH main building's roofs, matched by eye to `docs/zurich-refs/` 07-09** (December 2026; replaced, see the next section)

- The 3D model (`ZH2_BLD`) stops at 570 m, before the ETH, and OSM has the main building as one outline (its two
  courtyards as holes, 4 levels). So `zh2Eth` (`c9_zurich2.js`) builds it by hand on that outline: OSM's building named
  "ETH Hauptgebäude" goes to it instead of the generic `cityBuilding`. Its plan (`ZH2E.wings`, `pav`, `courts`, in the
  outline's own frame from `zhOBB`) takes every line from the OSM ring; the depths of the wings (about 17 m, the middle
  wing 30 m) and the heights (eaves 21 m over the forecourt, as the old `c8_eth` model) are estimates, not measured.
- **Walls:** sandstone (`sand`) over a rusticated ground floor (`plinth`), along every edge of the OSM outline; a cornice
  ledge at the eaves. The courtyards' inner walls in the plaster with stone surrounds (`old_b`), lighter.
- **Roofs:** each wing a mansard: dark slate slopes 4.5 m high on its outer sides with dormers every 8.5 m, a flat grey
  top with vents and boxes; vertical slate ends where a wing steps. The four corner pavilions on the west are hipped; the
  middle wing (the Auditorium Maximum) is a raised light-grey roof with a glass ridge down its middle. The two courtyards
  are glazed 13 m up, a shallow ridge each.
- **The dome:** the rotunda's 13 giant columns and balustrade facing the forecourt, the drum (sandstone, 13.5 m), the dome
  (dark slate, 13.8 m across, 15.5 m high, 16 light ribs), the lantern (columns, copper cap, finial).
- **New atlas cells** (`c8_city`, appended after the others, so every earlier cell stays pixel-identical: checked by a
  hash of the atlas and by screenshots of Rämistrasse): `slate` (dark slate courses) and `glassroof` (glazing bars).
- **Not yet:** the forecourt's terraces and steps, the east front's details (balconies, the giant pilasters), the
  courtyards' own roofs as the photos show them in detail. (Superseded: the building is the 3D model's now, below.)
- **Checks:** no page errors; the page is 1.55 MB compressed.

**The ETH main building from the 3D model** (December 2026)

- The hand-built plan above is gone: the building is Stadt Zürich's 3D model now, face for face (`ZH2_BLD.eth`, its
  main solid, EGID 3169989, 2,442 faces; `tools/zh2_buildings.js` always writes it, whatever `--from`/`--to`, and the
  other 62 buildings rebuild byte for byte). OSM's ring lies within 0.4 m of the model's footprint (median 0.07 m), so
  it stays the collider and nothing about driving changes.
- `zh2Eth` dresses each face by what it is: walls from the ground in sandstone over the rusticated base (its top 5.5 m
  over the ground under each wall); the courtyards' walls (standing on their glass, 60.5 m) in white plaster; other
  walls on the roofs (steps between levels) grey; slopes dark slate, with dormers along their eaves; flat tops light
  grey, the hall roof (over 34 m) lighter, small raised blocks (under 30 m²) dark; the courtyards' glass roofs (their
  flat faces at 60.5 m) glazed with copper flashing round their edges; within 15.5 m of the lantern's axis (the model's
  highest point) and 25 m up, the drum in sandstone, the dome near black, the lantern's top 2.6 m copper. A cornice
  ledge runs along every facade's top edge, and the rotunda's 13 giant columns stand round its front (its radius and top
  from the model). Colours from a Google Earth view of the roofs (looked at, not traced).
- **Checks:** the whole built world hashes the same before and after with the ETH switched off (the shared reader
  `zh2BldRead`/`zh2Tris` that `zh2Buildings` now uses too); screenshots from above and from the game camera along
  Rämistrasse and round the north end; no page errors; the Zürich test page is 1.58 MB compressed (+29 KB).
- **Not yet:** the forecourt's terraces and steps, the east front's balconies and pilasters, the model's small canopies
  of the same building (four `EO13` parts at the forecourt, left out).

**Gloriastrasse past the Platte to the University junction (350-600 m), matched by eye to `docs/zurich-refs/` 04-06**
(December 2026, in progress)

- **The Universitätsspital's park** is a wood in the photos, but OSM maps only a dozen of its trees. So `zh2Woods`
  (`c9_zurich2.js`) plants the parks listed in `ZH2C.wood.at` (only this one so far): first a row of big trees along the
  route's kerb, one every 8 m in the first bare strip beyond the pavement (the photos' row between Gloriastrasse and the car
  park), then more on a jittered 7 m grid within 55 m of the route, off its paths, buildings, walls and OSM's own trees.
  These trees are made up, not measured (69 of them). The city publishes its trees as open data (CC0: the Baumkataster
  and the Bauminventar); if we take that on as a source, the real trees replace these.
- **Car parks** (`zh2Lots`): cars nose in along both sides of every parking aisle OSM maps, in 2.5 m bays marked in yellow;
  a car park without aisles (a parking lane) takes a row along its length. Each car stands wholly inside its car park, off
  every other street and path, buildings, walls and trees; 15 % of the bays stay empty; Swiss car-park colours. Parkplatz
  USZ has its rows; 206 cars on the whole map.
- **The pink house** at the junction ("USZ RAE84"): plaster with stone surrounds, salmon pink, a brown tiled roof
  (`ZH2_LOOKS`).
- The layers' meshes are now built at the end of `zh2City`, so the car parks' bay lines (marks laid after the buildings)
  are drawn too.
- **Checks:** no page errors; 1.56 MB compressed; the scripted driver still reaches Central in 81.3 s with no crash and
  no contact (`autoDrive({ l0: 5, l1: 0.35 })`).
- **Not yet:** the Platte junction itself (250-350 m), photos 04-06 compared stop by stop.

**The start and the first curve, matched to two Google Earth views (2026-12-05)** (`ZH2S`, `zh2StreetFill`, `zh2StartDress`
in `c9_zurich2`). The views were only judged by eye; every line still comes from OSM, swisstopo or the 3D model.
- **The street from kerb to kerb:** OSM draws Gloriastrasse round the hairpin 9.6 m wide, but its pavements are 13 m
  apart, so grass showed between the road and its pavements. Rays from the centreline find the kerbs (pavements, paths,
  lawns, buildings), the asphalt fills the street out to them, and a strip the photos show paved but OSM doesn't map is
  laid as pavement. Sternwartstrasse's mouth stays open. The hairpin copse every other stage gets is off here
  (`gen.copses: false`, `hairpinCopses` in `c_world`): its autumn trees and boulders weren't there.
- **Pavements** round the start are pale concrete slabs, raised, with a granite kerb; the GLC forecourt is pale concrete.
- **Markings as in the photos:** solid white edge lines along both kerbs, a dashed white line between the tram tracks
  and another between the tram's lane and the cars', the yellow dashed bike lane along the inner kerb (OSM's
  `cycleway:right`), the detector loop with its short dashes in the lane up past the GLC, give-way teeth across
  Sternwartstrasse and the yellow zebra on the south leg (OSM: unmarked; the photos: yellow).
- **The ETZ's front:** the island with its low white kerb wall, gravel and shrubs, Thalmann's sculpture (white slabs,
  10.5 m: OSM), the garage's green vent box, the 32 steps up to the entrance widening towards the street with white
  cheek walls (the terrain under them, and under the island and along the annex's front, is lowered: the 2 m grid rounded
  the terrace into them, `STAIR` and `ISLE` in `ZH2`), and the terrace on the annex's roof (3D model) in brown slabs with
  planters of ochre grass and shrubs along its two outer edges and a tactile strip at the top of the stairs.
- **Inside the hairpin:** a green bank by the ASVZ with one big lime and shrubs.
- **Checks:** no page errors; the scripted driver still reaches Central in 81.33 s with no crash.

**Behind the start, by the ASVZ and the right curve, matched to three more Google Earth views (2026-12-05)** (`zh2Garden`,
`zh2Lawn`, `zh2Junction`, `zh2JunctionDress` in `c9_zurich2`; again only judged by eye, the lines from OSM and swisstopo).
- **Behind the start:** the forecourt and the start's pavements are grey asphalt as in the photo. The wall on OSM's wall
  line is built (cream stone, a coping), with a planted bed raised behind it to the garden's height and a railing along
  the path above, shrubs and three trees; the terrain right in front of the wall is lowered to the forecourt's (`FORE`
  in `ZH2`), so the wall stands on level ground. The car starts 4-5 m from the wall: the route gets one point more at
  its start (`START`) and the stage its own start sample (`gen.startIdx`, `b_stage`); the start's crowd stands only on
  the forecourt's side (`gen.startCrowd`, `c_world`), not on Gloriastrasse.
- **Between the road and the ASVZ:** a lawn on every unpaved metre between the road, the ASVZ, the GLL and the GLM, the
  paths over it plain grey, the big bush, shrubs, and two staggered rows of shrubs along the GLL's car park under three trees.
- **The right curve (the junction):** asphalt from the main road to the pavements round the mouths of Häldeliweg and
  Moussonstrasse, and the street fill carried on along the curve (`ZH2S.street.on`). Häldeliweg's mouth is open (OSM's
  pavement across it is left out), granite kerbs line the raised pavements, give-way teeth run along the main road's
  edge at both mouths, the yellow zebra crosses Moussonstrasse, the Zone 30 chequers cross Häldeliweg; the wedge between
  the two streets is planted under three big trees with shrubs, and so is the bed between the GLL's car park and Häldeliweg.
- **Checks:** no page errors; the scripted driver reaches Central in 82.03 s with no crash (the start is 4 m further back).

**Past the Careum to the GLT and the sports field** (photos 20-23 in `docs/zurich-refs`, about 290-540 m along the route):

- **Markings:** white lane and edge lines, the dashed yellow bike-lane lines, the red bike-lane section (about 25 m,
  judged by eye), Zone 30 lettering and give-way teeth at the side streets' mouths, parking bays and
  motorcycle bays on Pestalozzistrasse, and yellow zebras with their bars square to the walking line. Four crossings the
  photos show as zebras but OSM doesn't mark are added by hand (`ZH2SF.zebras`); the bars are only drawn on asphalt.
- **Pavements:** continuous on both sides with granite kerbs, lowered at the crossings; the pavement lines OSM marks as
  disused round the building site and its footpath are drawn again as the photos show them (`ZH2SF.walks`).
- **Buildings:** the Careum Hochhaus in white panels (it is wrapped in scaffolding in photo 22), the GLT, ZZM and ZUI in
  white bands with green roofs, the GLM in its own darker bands, the PLM in orange-brown plaster over a plinth
  (`ZH2_LOOKS`).
- **The sports field** (`ZH2SF`, `zh2Sports`): OSM maps the ground as the Forum UZH building site, the photos show the
  ASVZ's open-air field, so the site's hoarding and dressing give way to it (they still draw the same random numbers, so
  nothing else moves). In a frame square to Gloriastrasse: a red tartan stadium track (six lanes, lane lines, start
  lines), the pitch inside it in mown stripes with its full markings and two goals (colliders), the long-jump run-up and
  its pit under a green cover, two throwing circles, the paved aprons and a grey pad, the low ASVZ block and its hall
  (gabled, `zh2Gable`), the white inflatable hall (a superellipse dome on a green trim with an air lock), two red
  canopies, a green container, and trees along Rämistrasse, the footpath and the field's far side.
- **The car park before the UZH** (`ZH2C.lotGreen`, from `zh2Lots`): its islands and the lawn round it planted far
  denser, trees, bushes and beds, never on a bay.
- Everything new is laid out on its own random numbers (`zh2OwnR`), so the stage's other scenery is placed exactly as
  before.
- **Not clear from the photos (estimates):** the sports field's sizes and positions (the track's radius 28.7-36 m, the
  dome about 60 x 28 m, the hall about 62 x 22 m); the Pestalozzistrasse motorcycle bays; the red lane's length. Left
  out: the Careum's stairs and ramp, the white post at its corner, a tram shelter OSM puts on the route. The lines at the
  Rämistrasse tram junction are as OSM has them.
- **Checks:** no page errors; the start is unchanged (its built triangles hash the same); the scripted driver reaches
  Central in 81.07 s with no crash.

**From measured open data: sections A and B (2026-12-05)** (`tools/zh2_survey.py`, `tools/zurich2/survey.json`,
`src/c9_zurich2_sv.js`, `zh2Survey` in `c9_zurich2`). From here on the scene is measured, not matched by eye: Google Earth
views are only a guide to what to include. Section A: Rämistrasse from Gloriastrasse past the UZH (580-720 m along the
route, with the UZH's forecourt). Section B: Rämistrasse past the ETH and the USZ, round the Tannenstrasse corner and
along Tannenstrasse to the mouth of the cut (720-1003 m). Both are 40 m either side of the route, the follow camera's view.
- **Kept as built:** `ZH2P.box` (Gloriastrasse past the Careum and the Platte), the ASVZ junction (`ZH2SF` zebras and
  walks), the cut under the Polyterrasse from s 1001 (its first wall stands at 1002). Inside the stretches, OSM's ground,
  kerbs, rails, crossings, trees and walls give way; OSM's trees, hedges and walls there still draw their random numbers
  (into nothing, `quiet` in `c_world`), and the woods and car parks plant by OSM's ground as it was, so nothing outside
  moves (checked: a top-down render of the whole area before and after differs only inside the stretches and where a
  measured tree's crown reaches past their edge).
- **Ground:** every surface of the city's survey (carriageway, pavement, island, path, yard, garden, building).
  Granite kerbs along the carriageway's edge, raised against a pavement, island or verge, lowered against a path, yard
  or car park and at every crossing. The survey's stairs with their steps; its walls, their tops from swissSURFACE3D.
- **Tram tracks:** the survey's `Bahngeleise` are the tracks' axes (measured in the photo: the grooves at -0.47 and
  +0.52 m); the game lays a rail 0.5 m either side.
- **Paint:** found in SWISSIMAGE 10 cm (2025, spring, no leaves): white lines, dashes, arrows and lettering ("30"),
  Zürich's yellow (tram lanes, bike lanes, zebras, bays, hatching) and the faded red bike lane at the Tannenstrasse
  corner. Straight strokes become clean rectangles. Where the 2025 picture has the carriageway in a building's deep
  shadow (Tannenstrasse under the ETH), the marks come from the 2022 summer picture (`shadeYear`). Trams, a car's roof and
  branch shadows that read as paint are taken out by hand (`paintFix`, each with its reason).
- **Trees:** Grün Stadt Zürich's tree inventory (positions, species) and the tree register (crowns), heights and crowns
  from swissSURFACE3D 2024 (a tree with nothing in the 2024 surface is left out and listed); autumn colours by genus,
  conifers dark. Species the inventory doesn't know: evergreen or deciduous by the 2025 picture.
- **Bushes and hedges:** from swissSURFACE3D minus swissALTI3D (0.35-3.2 m above the ground), green in the 2022 summer
  picture, inside the survey's gardens; long and thin is a hedge, the rest a bed, at the 80th percentile of its height.
- **Scale check** (`python3 tools/zh2_survey.py check`, the scene's OSM buildings against the survey's footprints):
  ETH HG 150.77/116.92 m against 150.62/116.84 (+0.09 %, +0.07 %), ETH CLA +0.06 %/+0.58 %, ETH GLC -0.51 %/+0.34 %;
  centres within 0.07-0.17 m.
- **Not confirmed / left out:** zebra bars and dashes under shadow, trams or cars are found only in part; some bike
  symbols are missed; walls under a crown have no height in the surface model (ground + 1 m); bushes under crowns
  can't be seen; the yellow zebra at the cut's mouth is in the kept cut; the 3D model's buildings (swissBUILDINGS3D /
  the city's LoD2) are not used here yet; no parked cars. Differences from what was built by eye before: the junction
  zebra by the ASVZ at x 416-424 (`ZH2SF`) has no counterpart in the 2025 picture, OSM's green islands at that junction
  don't match it (both kept as built), and the grid of small trees on the UZH forecourt is in neither the inventory nor
  the register, so the stretch has none there.
- **Checks:** no page errors; the scripted driver reaches Central in 81.07 s with no crash.

**Sections A and B, drawn clean (2026-12-06)** (`ZH2L`, `zh2SvPaint`, the bushes and trees in `zh2Survey`). Looks
first: the traced paint, inventory and surface model are only the guide to what goes where.
- **Paint:** the traced marks (`ZH2_SV.white`, `yellow`, `red`) are no longer drawn. `ZH2L` lists each line by a
  reference through the tracks' middle (R: Rämistrasse, T: Tannenstrasse), from s0 to s1 m along it, at an offset eased
  over ±4 m (bike lanes, lane lines, the lines beside the tracks), dashed 3 on 6 and always ending on a full dash. Zebras
  are given by their walking line and bar length: every bar whole and square to it, or not drawn (`gap` leaves a tram's
  lane between two islands bare); the give-way teeth at the USZ's road, three "30"s, an arrow and the red bike lane by
  Tannenstrasse's stop. Traced bits that fit nothing (stop lines at the corner, hatching, parking ticks) are dropped.
- **Sports field edge** (`ZH2P.fills.west`, about x 490): its kerbs were found in steps (kerb and open by turns), so its
  kerbs, asphalt and edge lines are eased over ±12 samples (`smooth`, `zh2Kerbs`' `ease`).
- **Hedges** are laid along their own outline, straightened to 0.5 m: a strip inside each edge as wide as the hedge, one
  height and colour; **beds** are full of round shrubs on an even staggered grid inside the outline, one colour pair; both
  stand on the lowest ground under them.
- **Trees:** three or more along a street on one side, within 1.2 m of a line and 4-12 m apart, are set in an even row
  (the row's line, even spacing); none on the carriageway; one on a pavement stands in a tree pit.
- **Checks:** no page errors; the scripted driver reaches Central in 81.07 s with no crash.

**The Gloriastrasse junction in front of the UZH, drawn clean (2026-12-06)**
- **Measured now:** section A's extra ground reaches south to z -105 (Rämistrasse's south arm past the UZH main building),
  and the junction is no longer kept as built by eye: only the ASVZ end block's forecourt is (`keep` box 428..440,
  -182..-150). So its ground, kerbs, islands, paths, pavements, beds and the inventory's trees come from the survey like
  the rest of the stretch. `zh2Sports` leaves its junction zebras out inside a measured stretch and builds its trees
  there quietly (their random numbers still drawn, so nothing outside moves).
- **Lining** (not traced: drawn to look clean, like the rest of the stretch): `ZH2L`'s R runs on along the tracks' middle
  past the UZH (to z -103; the existing lines move by less than a millimetre). Dashed lane lines 2.9 m either side of the
  tracks: the west one runs on through the junction (nothing turns across it); the east one stops where Gloriastrasse's
  tracks come in and starts again beside them after the zebra, easing in to 2.9 m. A zebra square to Rämistrasse
  across the south arm by the islands (whole bars only, so it stops at the islands), one across Gloriastrasse's mouth,
  and a "30" each way on the south arm.
- **The UZH's forecourt:** a grid of clipped plane trees, 4 by 3, square to Rämistrasse, each in its pit (`ZH2U.grid`;
  the open data has none there). One that would stand on a measured tree, a building or the carriageway is left out
  (11 stand).
- **Checks:** `python3 tools/zh2_survey.py build` rebuilt the committed file byte for byte before the change; no page
  errors; the scripted driver reaches Central in 81.07 s with no crash (as before); screenshots from above and from the
  game camera through the junction.

**Rerouted from the Seilergraben to the Bahnhofbrücke (2026-12-06)** (`tools/zurich2/main2.kml`, `tools/zh2_terrain.js`)
- **The line:** from the Seilergraben (1,530 m) it now follows OpenStreetMap's street middles down Mühlegasse and
  Zähringerstrasse, round Central's island, by the Limmatquai and onto the Bahnhofbrücke, in place of the old line down
  the Seilergraben to Central. Its corners onto and off Mühlegasse are rounded (radius 10 m and 8 m). The KML's points
  up to the Seilergraben are unchanged, so everything placed by metres before 1,500 m stays where it was (the Platte's
  gate, the ETH Link, the Polybahn). The Seilergraben's nudge (−3 m) went: the new points are on the street's middle.
  Two points sit 1 m off it so Central's tram shelters (7 and 8a) stay clear of the road and are kept.
- **The terrain** runs to **2,228 m** (`--to 2228`; the grid now starts 48 m further west). The finish is at the
  Bahnhofbrücke's east end, and the run-out goes onto the bridge.
- **The bridge and the river were unfinished** (on hold, 2026-12-06; the bridge is built since 2026-12-13, below): `BRIDGES` in the tool raises the river bed to a flat
  deck between the two banks where the road crosses (15 m either side of its line); the Limmat on either side is plain
  water (`LIMMAT` in `c9_zurich2`, `gen.at.water`, "Into the Limmat"), traced from the model's river bed, so no
  spectators stand in it. No bridge structure, parapets or quays yet.
- **OpenStreetMap** rebuilt (`node tools/zh2_osm.js`): Zähringerstrasse's street trees (2.6-3.8 m from the line) and a few
  benches, bins and ticket machines on the new road are left out. The 3D-model buildings and the survey's stretches
  rebuild byte for byte.
- **Checks:** no page errors; the scripted driver (`autoDrive({ l0: 5, l1: 0.35 })`) reaches the finish in 101.4 s with no
  crash; screenshots from above and from the game camera along Zähringerstrasse, round Central and at the finish.

**Zürich HB, the main station, modelled in Blender** (2026-12-09)

- `tools/zh2_hb.py` (Blender 5.3, `bpy`; as `tools/zh2_eth.py`) writes `src/c9_zurich2_hb.js` (`ZH2_HB`, 271 KB):
  swissBUILDINGS3D 3.0's station (tiles 1091-23 and 1091-41; Wanner's building of 1871, EGID 140889, with the main hall,
  and the platform hall's roofs; 50 members cut into `data/zurich/hb-sb3d.gml.gz`), with 3D facades as kits on its
  walls, the triumphal arch on the Südtrakt's front facing the Bahnhofplatz (columns, coffered arch, clock, SBB sign,
  statues, the Helvetia group, flags), slate and zinc roofs, the hall's gables and ridge lanterns glazed and steel columns
  under the platform hall's lanterns. The look is matched by eye to photographs on Wikimedia Commons, never traced.
  61,657 triangles.
- **Fitted to the jump into the Hauptbahnhof** (merged with `zh2Jump`): it takes `zh2_city.py`'s `CUTS` for the station
  (the city model's id 3234: the entrance 12 m wide and 13.5 m high, the Haupthalle hollowed out behind it) and cuts its
  survey shell by them with a boolean, the cut's faces in the rusticated stone; the arch is open (no lunette or bars),
  centred on the route and 0.3 m larger than the cut; kits inside the cuts are left out (not the portal, its statues and
  flags). Its floors stand on the terrain model's street at the entrance (408.3 m; the survey's wall feet are 405.1 m).
  The Alfred Escher fountain was left out here (under the landing hill); since 2026-12-11 the jump flies over it (below).
- `zh2HbModel` (`c9_zurich2.js`) builds it at its real place through `zh2KitMeshes` (shared with the ETH: 227,566
  triangles, unchanged) in 28 m chunks; while the car is in the openings the whole station fades (one `W.decks` entry,
  like the city model's chunk it replaces: `zh2CityModel` skips its own station, the footprints with a cut on the station's
  line, 35,771 triangles). Its footprints are colliders except across the openings (`zh2FootBoxes`, `zh2Opening`, shared
  with the city model) and join `ZH2.bldFoot`.
- **Checks:** no page errors; the scripted driver from 3,200 m and 3,260 m finishes as on staging (18.54 s and 16.42 s, no
  crash); game-camera shots on the landing hill with the portal beside it. **Not yet:** `bench.js` on the last stretch.


### Step 5: barriers and checkpoints

- Simple boxes across the closed side streets.
- Invisible checkpoints at the key points.

### Step 6: drive and tune

- Drive section 1, get its time from `autoDrive`, and tune the line, widths and barriers together.
- Then the same steps for the rest of the route, down to the Opera.

**The rest of the route's buildings, in Blender (2026-12-08)** (`tools/zh2_city.py`, `src/c9_zurich2_city.js`,
`zh2CityModel` in `c9_zurich2.js`; replaced on 2026-12-28 by "Every building again", below)

- Stadt Zürich's LoD2 model now covers the route to the finish: every building within 80 m of it from 570 to 860 m
  (Rämistrasse past the ETH: the USZ) and from 1040 m (the ML) to the Bahnhofbrücke (2228 m) that `ZH2_BLD` doesn't
  hold: 284, the same choice `tools/zh2_buildings.js` makes (checked: the same 284 ids); the 17 shelters among them
  (`EO13`) are left to the map's own tram stops and OSM's canopies, so **267 buildings**.
- Modelled in **Blender** (`bpy` 5.3, as `zh2_eth.py`): the model's walls and roofs (coplanar pieces merged, the foot
  0.6 m under the terrain, the ground faces gone), and 3D facades as kits placed on the walls: windows in runs along
  each floor (glass, a frame and a cross, a surround in the trim's colour, a sill; shutters folded open on half the old
  town's houses), shop fronts with mullions and some awnings on the ground floor of walls on a street, a door where an
  old house has no shop, a plinth, eaves under every slope's foot, a cornice or coping round flat roofs, chimneys and
  (on half the old houses near the route) dormers, roof plant on flat roofs. Walls further than 42 m from the route
  get a plain window (glass and a flat frame).
- **Floors from the street, not the model's base:** the model's `h_boden` is the cellar's floor, about 3 m under the
  terrain everywhere along this stretch, so the ground floor starts at the terrain's lowest point round the footprint.
  A window goes only where all of it is on the wall, above the ground there, and not against a neighbour (the old town
  stands wall to wall: a point half a metre out from it must not be inside another building under its roof).
- **Looks** from the roofs, kind, height and the OSM building it stands on (`looks()`): pitched roofs are the old
  town's (plaster in 18 colours, clay tiles or slate, 2.5 m bays); big pitched institutional ones 19th-century
  (sandstone or plaster, slate, hooded windows, a cornice); flat-roofed ETH, UZH and USZ buildings in bands of windows
  (the USZ white); other flat ones punched windows; the churches (the Predigerkirche and its tower, the Friedenskirche)
  tall arched windows; under 5.5 m plain. Colours on each building's own random numbers.
- **In the game:** one chunk of 64 m is two meshes in `MAT.vc` (the shells with eaves, dormers and chimneys, which cast
  shadows; what lies on the walls, which doesn't); the footprints are colliders as in `zh2Buildings` and go into
  `ZH2.bldFoot`, so OSM's boxes there go. About 400,000 triangles in all; in a dense view from 30 m up (the drone) a
  frame's triangles went from 585,000 to 961,000 and its draw calls from 332 to 398. The file is 883 KB (297 KB
  gzipped: delta-coded numbers, not base64). The scripted driver's time is unchanged (101.37 s, no crash, no reset);
  the Polybahn's portals still sit on Central's and the Bergstation's walls. The tool rebuilds the file byte for byte.

**The last passage: over the Bahnhofbrücke to the Hauptbahnhof (2026-12-09)** (Google Earth's "v5"; `tools/zurich2/main2.kml`,
`tools/zh2_terrain.js`, `tools/zh2_osm.js`, `tools/zh2_city.py`, `zh2Underpass`, `zh2Lindenhof`, `zh2Parapets`, `zh2Jump`)

- **The line** (3,672 m in all, from 2,228 m on: OpenStreetMap's street middles): over the Bahnhofbrücke, right onto the
  Bahnhofquai and left down into its underpass under the bridge's junction, right and left over the Lindenhofstrasse
  bridge, round by Oetenbachgasse past the Urania car park and back under that bridge along Uraniastrasse, up to
  Bahnhofstrasse and along it to the Hauptbahnhof's main entrance. (Since 2026-12-12 down Werdmühlestrasse instead, the
  loop over the Lindenhof kept as scenery: below.)
- **The data:** two more swissALTI3D tiles (2682-1247, 2682-1248) and an OpenStreetMap extract of the area
  (`osm-west.json.gz`, read after `osm-route.json.gz`); the terrain runs to the Hauptbahnhof.
- **The underpass** (`ZH2UP`, the third of `ZH2.LANES`): the Bahnhofquai's ramp down under the junction, its floor laid to
  OSM's width and widened on the left where the exit ramp opens out, concrete walls with a parapet and handrail along the
  open ramps, portal headers, and a roof that is the junction itself: OSM's streets, tram tracks and markings over the cut
  are clipped to it and fade with it while the car is under it (`W.decks`); inside, the light dims and the engine echoes
  (`W.hall`, now a list: the ETH Link's hall and this one).
- **The Lindenhofstrasse bridge** (`ZH2LB`): the terrain model is bare earth and has Uraniastrasse 7.7 m below, so the deck
  is drawn (its height from swissSURFACE3D): slab, kerbs, pavements, parapets, lamps; a car stands on it by its road sample,
  and it fades while the car drives back under it along Uraniastrasse. The Amtshaus's passage over Lindenhofstrasse is cut
  open in Blender (`CUTS` in `tools/zh2_city.py`).
- **Streets along a drop** (`ZH2PW`, `FLATTEN` in the terrain tool): a parapet on the Bahnhofquai beside the underpass's
  open ramp and on Oetenbachgasse above the car park's ramp; the street fitted on its own surface (`fit`) and laid flat out
  past the parapet, so the 2 m grid's triangles don't slope into the drop from inside it. The tool's flattening measured
  its metres along a rounded copy of the line that falls 32 m behind the route by 3.1 km; past 2,228 m it now converts
  them (`ROUND_EXACT`, `toRound`), so the older stretches are unchanged (the terrain before 2,228 m rebuilds the same).
- **Buildings in Blender:** `tools/zh2_city.py` takes the 3D model's buildings to the finish too (about 170 more), with the
  same 3D facades; the Hauptbahnhof (one building in the model: the Südtrakt and the Haupthalle) in sandstone, its main
  entrance cut through as an arch 12 m wide and 13.5 m high and the Haupthalle hollowed out behind it (a boolean
  difference); it fades while the car is inside (`fade` in its chunk).
- **The jump into the Hauptbahnhof** (`ZH2HB`, `zh2Jump`; replaced on 2026-12-11 by the jump over the Escher fountain, below): on Bahnhofstrasse a kicker 5 m high (a concave entry into an 8°
  ramp, plywood on scaffolding, red and blue kickboards, rails), a 6 m gap over Bahnhofplatz, and a landing hill that
  follows the flight of a car leaving the lip at 173 km/h less 6 % (so every slower car lands with a sink of about 6 % of
  its speed), easing onto the hall's floor on a 200 m fillet. The finish is the arch, 40 m past the lip, with a banner and
  a chequered line (the stage's path ends 16 m short of it, since the game puts the finish 6 samples into the run-out).
  Inside, two rows of crash nets and foam blocks before the end wall. `jump_trial`: it clears from 70 km/h; 130 km/h
  lands after 36 m, 140 km/h after 51 m (1.3 s in the air, through the arch), landings 2.2-2.4 up to 140 km/h, 5.3 at 150,
  7.0 at 160; faster cars land past the finish.
- **Checks:** no page errors; screenshots along the passage, through the underpass and at the jump. The scripted driver
  (Cuneo, `autoDrive({ l0: 5, l1: 0.35 })`, the start's tram kept off it, see below) cuts the inside of Oetenbachgasse's
  left bend (a 5.2 m sett lane; the line is OSM's middle) by 2.6 m, rides up onto the raised ground there and hits the
  retaining wall at the lane's edge, so the rest was driven with the car put on past that bend: no crash to the finish
  (169.0 s on the clock), crossing the finish line in the air 5.3 m up at 133 km/h and landing 47 m past the lip (2.4);
  after it the car brakes to 66 km/h and the first net stops it. Earlier runs (before the last terrain and jump changes)
  got through that bend: the Meridian to the finish in 173.5 s, the Cuneo in 177.0 s. The Escher fountain on
  Bahnhofplatz isn't in swissSURFACE3D 2024, so it was left out (the jump flies over it since 2026-12-11, below).
- **Open:** ~~the Bahnhofbrücke and the Limmat are still the terrain raised to a deck and plain water~~ (built, 2026-12-13: below); the
  scripted driver's line through Oetenbachgasse's bend (above). (The start's tram that hit the Cuneo under the scripted
  driver at 5.5 s is the Flexity now, coming down the hairpin the way you go, and the route keeps clear of it: below.)

**Central's tram stop, in Blender (2026-12-09)** (`tools/zh2_central.py`, `src/c9_zurich2_central.js`, `zh2Central` in
`c9_zurich2.js`)

- **What is there:** the six platforms (by the river, under the west, east and north canopies, the long one towards the
  Bahnhofbrücke and the northernmost along its junction), the twelve traffic islands on the square, the three curved
  canopies on their columns, the two glass shelters, and the square's road surface. A photo of the stop and a Google
  Earth view were only looked at, for what is there; nothing is measured from them.
- **The data:** the platforms', islands' and road's outlines from the city's official survey (`av-route.json.gz`:
  "Trottoir", "Verkehrsinsel", "Strasse"); the canopies' and shelters' outlines and roof heights from Stadt Zürich's 3D
  model (kind EO13); the ground from the terrain model, split into triangles as the game splits it, so every platform
  stands on the street exactly as the game lays it. The model's canopies stand only 2.4-2.9 m over the ground, so a
  roof less than 2.9 m over its platform's highest point is raised to that (by 0.1-1.3 m). The platforms and islands are
  trimmed to keep 2 m off the route's centre line (the east platform's tip was on it).
- **Designed** (no data says it): the canopies' build-up (a roof crowned a little over its spine, a white fascia, a pale
  soffit with two light lines, a steel beam along the spine on a row of columns), glass screens and poster boxes along
  the spine with benches either side, departure boards hung from the beam, ticket machines, bins, stop signs, keep-right
  posts on the islands, a granite kerb and a white line round every platform; 72 places to sit and 53 to stand.
- **In the game:** 36,195 triangles in 32 m chunks of `MAT.vc` (the kits in `cast` cast shadows); boxes with a height
  range (screens, columns, ticket machines) and poles as colliders; the road surface is a ground layer of its own
  (`ctr`, asphalt, under every other one: the terrain's lawn showed between the tracks before) and drives as tarmac;
  people on the benches and along the platforms on their own random numbers (6162). OpenStreetMap's platforms' kerbs,
  canopies, stops and their furniture there are built quietly (`c.quiet`), so the rest of the map's scenery stays put.
- **Driving onto a platform:** the ground under a car climbs to the platform's top from 1.2 m outside its kerb to 2 m
  inside it on an S-curve (`ZH2CT`). Driven straight across at 54 km/h the Platte's ramp (0.3 m, straight) throws a car
  0.55-0.72 m up; this one 0.09-0.17 m.
- **Checks:** no page errors; the scripted driver from 1,900 to 2,400 m drives the same with and without the stop (the
  Cuneo 26.97 s, the Meridian 26.62 s), never leaves the ground and never touches a platform; `zh2Central` takes 167 ms
  of the build and adds 17 draw calls in a view over the square. The tool rebuilds the file byte for byte.
- **Open:** OpenStreetMap's slab plaza at about (-24, -449) shows dark triangles (as before); OSM's fences on the platforms
  are kept.

**The hairpin onto Seilergraben, finished (2026-12-09)** (`ZH2RB`, `zh2SmoothRoute`, `zh2RbFace`, `zh2RbWalls`,
`zh2RbZone`, `zh2RbGreen` and Künstlergasse's entry in `ZH2.LANES`, all in `c9_zurich2.js`; asked for from a drone view
of the test site at about 1,380 m)

- **The line:** the traced route bent in three separate places from Künstlergasse down onto Seilergraben (radius 30 m at
  1,390-1,405 m and at 1,416 m, 22 m at the foot), so the road and its edges kinked. Its heading is now smoothed from
  1,336 to 1,532 m (a Gaussian over 11 m, eased in and out over 18 m) into one bend whose radius changes smoothly: 51 m
  at 1,405 m, opening to 105 m at 1,440 m, 26 m at 1,482 m into Seilergraben. It is never more than 1.8 m off the traced
  line. The smoothed stretch counts as long as the traced one, so nothing placed by metres after it moves. Both the map's
  line (`ZH2.line`, which gained `fr`, the direction over a metre either side) and the stage's path take it.
- **Wider on the inside:** from 1,404 to 1,494 m the floor widens on the bend's inside (`side`) out to 9.4 m from the line,
  easing in and out over 18 m, with a raised pavement 2.4 m wide along its edge. The ground under the pavement is laid
  level 2 m further back (`flat`). On cells only half levelled it was shaded in facets, saw teeth along the kerb.
- **The walls:** from 1,300 to 1,428 m (`cut`) a clean retaining wall stands wherever the ground behind the floor's edge
  rises 0.8 m or more. The ground out to 5 m behind it is raised to the ground just beyond, so the 2 m grid no longer
  rounds the slope's top into the street. Its face is one smooth line (`zh2RbFace`: its top the highest ground on a 6 m
  deck, smoothed over 1.5 m) with ivy and formwork joints, a coping and a hedge along the top, and the deck behind it in
  lawn. The floor runs on under the face for 3 m, so no grid slope comes out in front of it. Under its ends the floor is
  levelled wherever the ground within the deck rises the wall's height (a grey slope stood in front of the inside wall's
  end).
- **The house at the kerb:** Hirschengraben 40a (the 3D model's, at about 285.6, −27.0) is gone. Its footprint stays in
  `ZH2.bldFoot`, so OpenStreetMap's outline of it stays out too. Where it stood, from 1,416 to 1,452 m (`out`), a raised
  pavement 2.4 m wide runs on the outside of the bend, with a hedge behind it (`ZH2RB.wall.out`: 0.85 m thick, 0.9-1.1 m
  high, a collider) that breaks only at paved entrances. Its ground is a garden. Behind the pavement the ground rises at
  most 1 in 1 (`bank`): OSM's steps came down from the Rechberg's garden there as a 3 m mound. Past 1,452 m the corner
  building's front, 4 m off the line, is the road's edge. OSM's steps whose line lay on the road are left out.
- **The planting** (`zh2RbGreen`, its own random numbers, 6164): a bed behind the inside pavement with a tree every 10 m
  and shrubs between; trees, bushes and low shrubs on the lawns round the bend on a jittered grid, kept clear of the road;
  shrubs along the walls' decks; four cars parked along the parking aisle into the inside lawn.
- **Checks:** no page errors; screenshots from above and along the bend. The Meridian with the scripted driver
  (`autoDrive({ l0: 5, l1: 0.35 })`) reaches the finish in 172.75 s (174.52 s before), with no crash and no reset. It
  touches nothing in the hairpin: its only contacts are in Oetenbachgasse's bend, as before.
- **Open:** a small hook in the white edge line at the inside wall's end; the corner building's green awning (the city
  model's) reaches over the road's outer edge 2.6 m up.

**The jump over the Escher fountain (2026-12-11)** (`ZH2HB`, `zh2JumpFrame`, `zh2Jump`, `zh2Escher` in `c9_zurich2.js`; the
fountain from `tools/zh2_hb.py`; asked for: no landing hill, a smaller and steeper kicker, and the jump over the statue)

- **The kicker:** 5.5 m high, a concave entry (radius 20 m) into a 25° ramp, 16 m long, in the same plywood, kickboards,
  rails and scaffold. It was 5 m high, 8° and 43 m long, with a 6 m gap and a 60 m landing hill behind it; both are gone,
  and past the lip is Bahnhofplatz as it is. The lip is 36 m before the fountain and 59 m before the arch.
- **Why not lower:** the ground lifts a car at most 10 m/s (`gvy` in `d_car`, the physics), so a car leaves any kicker
  steeper than about 22° at 10 m/s up and rises at most 5.1 m over its lip, however fast it is. The statue's head is 9.5 m
  over the fountain's foot, and the street at the lip is 0.35 m below the foot, so the lip stands 5.5 m to clear the head
  by about half a metre.
- **The fountain:** the Alfred Escher fountain (basin, rock with the allegories, pedestal, statue: `make_escher` in
  `zh2_hb.py`, left out until now under the landing hill) stands at its real place, 1.5 m beside the route, its foot on
  the street's lowest point round its basin. Its parts are colliders up to their tops (`ZH2HB.escher`: radius and top),
  so a car that comes up short hits it.
- **The flight:** with 110-155 km/h at the lip the car passes 0.5-0.6 m over the statue's head (0.25 m at 100 km/h) and
  through the arch 4-9 m up, so it crosses the finish line in the air. It lands in the hall 7-41 m past the arch with an
  impact of 13-14: past the finish, where a landing is no crash. Under about 100 km/h at the lip the car lands at the
  finish line or short of it (a crash), and under about 90 km/h it hits the fountain. The finish is the chequered line in
  the arch; the banner across it went with the landing hill.
- **Checks:** no page errors; screenshots from behind the kicker, beside the fountain and from above, the car over the
  statue. Every car flat out from the corner before Bahnhofstrasse reaches the lip at 130-147 km/h (the Piuma slowest,
  the Taurus fastest), clears the head by 0.5-0.7 m, crosses the finish line 8-9 m up and lands 24-37 m past the arch.
  The Meridian with the scripted driver reaches the finish in 172.8 s, with no crash.
- **Open:** the landings in the hall are hard (13-14, a crash anywhere before the finish); a slow car that doesn't make the
  fountain crashes into it.

**The Flexity down the start's hairpin (2026-12-12)** (`zh2StartFlexity`, `ZH2FX`, `HAIRPIN` in `c9_zurich2.js`)

- **The tram:** the Tram 2000 that climbed the Gloriarank's hairpin is gone; the Flexity (VBZ Be 6/8, modelled in Blender to
  Alstom's data sheet: `tools/zh2_flexity.py` → `src/c9_zurich2_flexity.js`, `models/zurich/flexity.glb` and `.blend`) comes
  down it on the outer track, the way you go: from past the GLC round the outside of the hairpin and down the south leg, at
  4.5 m/s, its middle at the outer track's apex at 6.8 s on the set pieces' clock. The scripted driver is at the route's apex
  at 6.0 s, so the tram fills the whole outside of the bend as you take it (its tail on the way in, its nose on the way out),
  and a driver a few seconds slower still meets it there. Past the bend it brakes to a stop at the end of its line (the
  signal before the right curve, 4-5 m beside the road) and waits. Its bell rings as you come up on it. Touching it is a crash.
- **The line nearer the apex:** the route's points through the hairpin are swapped in the stage's path (as at the Platte,
  `GATE`; the traced line and everything placed by its metres stay put). From where it crosses the outer track the line runs
  straight for the turn-in, 4-5.7 m off the track's middle (it swung out to 1.9-2.9 m off it, where the car would now hit the
  tram's tail), and round the turn up to 3.3 m nearer the inner kerb (3.3-4.9 m off it, was 7.1-8.6), then back onto the old
  line down the leg (2.9 m off the inner kerb at the closest). The stage is 5.4 m shorter after it; the UZH tram's trigger
  and crossing (`ZH2UZ.trig`, `cross`, the stage's metres) moved with it.
- **Checks:** no page errors; top views and chase views at 0, 3.8, 5.4, 6.4, 20 and 60 s; `autoDrive({ l0: 5, l1: 0.35 })`
  (Meridian) passes the tram 2.3 m clear and drives on 60 s without a crash; slower (`brkK` 0.45), wider (`l0` 9,
  `l1` 0.5) and at 45 km/h (`vMax` 12) it passes 2.3-3.1 m clear.
- **Its display:** "6 BAHNHOF ENGE", line 6 (Zoo – Central – HB – Bahnhof Enge, the line down the Gloriarank) in its
  ochre brown (#be8543) with a white number, front and side displays (`DST`, `LINE_NO` and `PAL` in
  `tools/zh2_flexity.py`, run again; it was the model's "13 FRANKENTAL").

**Rerouted down Werdmühlestrasse (2026-12-12)** (asked for with a red line drawn on the drone's view: `tools/zurich2/main2.kml`,
`tools/zh2_terrain.js`, `tools/zh2_osm.js`, `ZH2.loop`, `zh2Lindenhof`, `zh2FadeAt`, `zh2Parapets` in `c9_zurich2.js`)

- **The line:** from Beatenplatz left onto Werdmühlestrasse as before (2,818 m), then on down Werdmühlestrasse (a right
  bend, a straight, a left bend) and Werdmühleplatz to Uraniastrasse, right onto it (an arc of radius 12 m, 90.6°), and
  on as before: right onto Bahnhofstrasse, the jump, the Hauptbahnhof. OSM's street middles (ways 146778074 and
  146778067, their nodes as they are), the corner joined by the arc. The drawn line was matched to the map by putting the
  drone where its readout said, raycasting the red stroke onto the terrain and laying it over OSM's streets (the finger
  was 3-5 m off them). 3,382 m in all (290 m shorter); it rejoins the old line at 2,993 m (the old 3,283 m).
- **The old loop stays as scenery:** the Amtshaus's passage, the Lindenhofstrasse bridge, Oetenbachgasse and Uraniastrasse
  under the bridge are kept as they were. It is the KML's second placemark, "Lindenhof loop" (its first and last points are
  Main 2's). The terrain tool measures its cuts and flattened streets along the old route (Main 2 with the loop in its
  place) and reaches round the loop too, so the terrain grid comes out byte for byte as before (checked); it writes the loop
  out (`ZH2_DEM.loop`: the old route's metres, from 2,818 to 3,283 m). The OSM tool counts the loop as route (its reach and
  clearance), so the city along it is the same (the file changed only in its header: nothing of OSM stands within 3-4 m of
  the new line). `tools/zh2_city.py` (and `tools/zh2_hb.py`, which uses its reader) reads the old route, the loop spliced back in
  (`read_dem`; checked: the same route as before, point for point), so running it again gives the same buildings; it was
  not run here (no Blender). The old line passes within 36 m of the new one everywhere, well inside its 80 m.
- **In the game:** `ZH2.loop` is the loop as a line in the old metres; the bridge (`ZH2LB`), its abutments (`ABUT`) and the
  parapet over the Urania car park (`ZH2PW`, `loop: true`) are placed along it with their old numbers. The deck is ground
  for your car when it is on it or level with it (by its height, as the highway's ramps: the road samples are the new
  route's), so the street below drives on under it; the deck and the Amtshaus's passage fade by where the car is
  (`zh2FadeAt`, from `W.steps`) instead of by road samples. The route's line no longer runs over the bridge (`deckPath`
  went), and the loop's bare stretches are paved as before (the apron).
- **Checks:** no page errors; the drone's view from the screenshot again, the orange line on the red one; no collider
  within 4.7 m of the new line (the nearest, a house on Werdmühleplatz); a car on the deck stays on it over the open span,
  one on Uraniastrasse drives under it with the deck faded. The scripted driver (`autoDrive({ l0: 5, l1: 0.35 })`, the
  Meridian) finishes in 156.1 s with no crash (172.8 s before), at the lip with 139 km/h (141 before). The Cuneo still
  meets the start's tram at 5.5 s, as before (above).

**Seilergraben: markings, pavement, traffic lights, dressing (2026-12-12/13)** (asked for with three Google Earth views:
`tools/zurich2/survey.json` stretch C, `tools/zh2_survey.py`, `ZH2L`, `ZH2SG`, `ZH2SIG`, `ZH2SGD` in `c9_zurich2.js`)

- **Measured:** survey stretch C runs from the Rechberg along Seilergraben to the Mühlegasse junction and down Mühlegasse
  to Zähringerstrasse (route 1,500-1,800 m, 40 m either side, the hairpin's own work kept). It touches neither A nor B, so
  it is a group of its own (`groups`): its trees, bushes and walls are written after theirs and built on random numbers of
  their own, and nothing in A or B moved (every 20 m cell's triangles hashed against the build before: only three cells on
  C's edge differ).
- **Markings** (`ZH2L`, from the orthophoto and the views): white between the tracks, yellow either side, the northbound
  lanes' dashes, turn arrows, BUS and 30, three yellow zebras across Seilergraben (Rechberg, the steps, the junction) and
  two on Mühlegasse, stop bars, the left-turn lane's line, give-way teeth at Zähringerstrasse, Hirschengraben's angled bays.
- **The east side** (`ZH2SG`, `zh2SgWall`): the old terrain stepped up the 3-6 m between Seilergraben and Hirschengraben in
  2 m facets. Now a concrete wall stands there (coping, formwork joints, a railing where the pavement behind is level with
  its top), a raised pavement at its foot behind a granite kerb (lowered at the crossings), and the steps down from
  Hirschengraben come out by the crossing at 118 m. The terrain in front of the wall is cut to the pavement (387 grid
  points), and the pavement's band is ground at its own height, so the survey's paving no longer climbs the wall.
- **Traffic lights** (`ZH2SIG`, `zh2Signals`): at the nine points OpenStreetMap marks as traffic_signals: the Rechberg's
  crossing (a pole each side; the route's on the island's tip), the crossing at the steps (white masts with arms over both
  carriageways) and the Mühlegasse junction (an arm over the northbound lanes, straight on and left, poles at both
  crossings, an amber blinker for traffic turning into Mühlegasse across its crossing). Vehicle heads red, amber, green,
  pedestrians' red and green, push buttons. The lamps run each junction's plan on the set pieces' clock (red and amber
  before green), so replays and online races see the same; they are unlit, so they glow at night. The poles are solid.
- **Dressed** (`ZH2SGD`, `zh2SgDress`): Hirschengraben's angled bays filled at their angle (OpenStreetMap maps a parking
  strip there and parked cars along it, across the paint; they are built quietly now, the same random numbers), people
  waiting at the crossings and walking both pavements of Seilergraben and Mühlegasse, bins by the lights.
- **Checks:** no page errors; the scripted Meridian still finishes in 156.1 s with no crash; screenshots from the road
  and above at each crossing.
- Zähringerstrasse, from Mühlegasse up to the Polybahn, followed on 2026-12-28 (below).

**Zähringerstrasse, Central's lines, the crossing by the Coop, the gaps in the lining (2026-12-28)** (`c9_zurich2.js`)

- **Stretches laid whole** (`zh2OwnZones`): inside each outline zh2City's own ground, paint and kerbs are left out (rails stay) and one builder
  lays everything, inside `H.own`. Every place is measured on SWISSIMAGE 2025; Google Earth was only looked at. The route,
  the ground's heights and the car's grip are unchanged. The scenery of each runs on its own random numbers.
- **Zähringerstrasse** (`ZH2ZS`, `zh2Zaehringer`, 6181; stage 1,800-2,045 m): both kerbs from one table of cross-sections,
  parking bays, the yellow no-parking lines with their crosses, loading bays, 30, bicycles, give-way teeth at Mühlegasse, the side
  street's mouth and the plaza by the Polybahn's truss. Street trees, lamps on wires between the houses, bicycles, café tables, tubs,
  people. No parked cars in the bays: they are on the road you race on.
- **The crossing by the Coop** (`ZH2CX`, `zh2CoopCross`, 6182; stage 2,300-2,500 m): kerbs round the three corners, the
  refuges, lanes with stop lines and arrows, four zebras, the bus lane, the taxi rank before the Coop with its
  taxis, the parked cars along the hotel, cycle lanes, the coaches' bay. Traffic lights (`ZH2SIG`, plan C), terraces on
  Beatenplatz and on the quay, bicycles, people. The real underpass's ramp is left out, since the route crosses it.
- **Central** (`ZH2CL`, `zh2CentralLines`): a kerb and a white line before the Polybahn's station and along the promenade, guide
  dashes where the route crosses the open square, and no more scraps of paving on the road.
- **The rest of the track** (`ZH2GL`, `zh2LineGaps`), checked from above from start to finish: guide dashes through the UZH junction, the
  Tannenstrasse corner, the Rechberg, Mühlegasse and the turn into Zähringerstrasse, dashes across side streets' mouths, and the kerbs
  that jumped or broke off at 250, 400 and 545 m.
- **Checks:** against the build before, no collider, cone or spectator moved or went (58 new ones, none within 4.8 m of the route's middle);
  the driving check's Cuneo is the same to the hundredth (112.79 s, one flight of 50 m); the load check is
  the same; no page errors. Over 32 places on the route 2 more draw calls and 8 % more triangles (at most 1.01 M).

**Central's north side: the plate and the junctions (2026-12-13)** (asked for with a drone screenshot and two Google Earth
views of Central from the north: `tools/zurich2/survey.json` stretch D, `ZH2L`, `ZH2CN`, `zh2CtrNorth` in `c9_zurich2.js`)

- **The plate:** the bus lane before Central is a concrete plate in the survey and in OpenStreetMap, and was drawn in the
  pale concrete texture. Asked for the normal street texture: a street called concrete is now drawn in asphalt like any
  other (`zh2City`'s road loop); it drives as tarmac as before.
- **Measured:** survey stretch D is no stretch of the route (the route passes 8 m off its corner, at 2,256 m): its outline
  alone (`extra`, 7,500 m²), between the Limmat, Central's platforms and the wall's model, round the mouths of
  Neumühlequai, Stampfenbachstrasse and Weinbergstrasse. A group of its own on random numbers of its own (6177). The
  survey's S-Bahn tracks under Central no longer come up as rails across the square: a track more than a fifth of its
  length under houses or the Limmat is in a tunnel (`tools/zh2_survey.py`).
- **Markings** (`ZH2L`, placed along the survey's lines, the views only saying what is there): Neumühlequai's middle line,
  edge lines, the bus stop's zigzag, BUS and TAXI bays, its parking bays, the no-stopping crosses, a turn arrow, the zebra
  across its mouth (leaning with the kerbs) and the one further up; the bus lane's yellow lines; Weinbergstrasse's lanes,
  the red cycle lane with a yellow bike curving into Central, the zebra across it, teeth, arrows; the zebra across
  Stampfenbachstrasse; the yellow zigzag along Central's front. OpenStreetMap's own crossings inside the measured
  stretches are left to these.
- **Dressed** (`zh2CtrNorth`, its own random numbers 6178): six cars in Neumühlequai's bays, the hotel's café on the corner
  under four green parasols with eight people at its tables, sixteen people waiting at the zebras, thirty standing about the
  pavements, two bins. The parasols' poles are solid.
- **Checks:** no page errors; everything outside D's box (colliders, knockables, spectators, claimed ground) hashes the
  same as before; the route never enters it, so no driving test.
- **Not yet:** the hotel's courtyard behind the café sinks into a pit of the terrain model (hidden from the street); the
  Limmat's quay slope is the terrain's facets.

**The retaining wall on Central's east side, in Blender (2026-12-12)** (`tools/zh2_wall.py`, `src/c9_zurich2_wall.js`,
`zh2Wall`, `zh2WallLid`, `zh2WallZone` in `c9_zurich2.js`; asked for from a Google Earth view of the wall, looking east)

- **What is there:** the wall that holds up Auf der Mauer and its gardens over Seilergraben, about 220 m of it: the old
  rubble wall in the north, the corner pier with its quoins, the tall ashlar wall over the street (two doors, four poster
  panels, the planter in front of it), then two tiers: a lower wall, a planted ledge and an upper wall with a railing under
  Auf der Mauer; the public stair (32 risers, two landings) climbing along the lower wall to a landing, the arched opening
  under it with a lit room behind, the low walls and the small stair round the landing, and the wall on along Seilergraben
  past the Polybahn, a parapet with a sloped coping over the stair and the level behind it.
- **The data:** every line, thickness and stair from the city's official survey (`av-route.json.gz`: its walls, stairs,
  their outlines and the stair's risers); every height from swissALTI3D 0.5 m, read at least 1.1 m off every wall line
  and smoothed over a metre (the street at each foot 3.9-7.6 m, the ledge 8.2-9.3, the landing 10.1, the level behind the
  stair 11-12.7, the gardens and Auf der Mauer 14.2-16). The ground on the levels and in front of the wall is the survey's
  ground cover. The Google Earth view was only looked at, for what is there.
- **Designed** (no data says it): the masonry, copings, railings, ivy, doors, the handrail, the bollards at the stair's foot,
  the arch's voussoirs and its room. The posters are plain blue panels: the real wall carries a brand's name and logo,
  which isn't put on the map.
- **In the game:** the terrain model's 2 m grid can't hold a vertical wall: it was a slope of rock-coloured triangles 2-4 m
  wide, with `zh2Walls`' boxes stepped along it. Now 464 grid points round the wall go down to the street (`low`), and the
  levels behind it are lids, triangles at their own heights, laid in the ground layers by the survey's cover (`lid`);
  `terrainAt` (c_world) takes the higher of the grid and a lid (`gen.dem.lid`), so trees, people and plants stand on them.
  OpenStreetMap's ground layers give way to the lids (`cut`) and its walls along the wall are built quietly; `zh2Walls`
  leaves its steps in the changed grid out (`zone`). In front of the wall the survey's road surface is laid under every
  other layer (`front`, as `ctr` and `walk`: OpenStreetMap maps only the carriageway, and the terrain's lawn showed up to
  the wall's foot) and drives as tarmac. Colliders along every wall, over the stair (nobody drives up it), at the arch;
  plants on the ledge, in the planter and in the garden on their own random numbers (6165, 6166). About 20,000 triangles
  in two meshes (the stones and the ivy cast no shadows), 4,000 ground triangles in front of it and 1,800 on the levels.
- **The Polybahn:** the tool replays the game's cut along its track (`PBCUT`), so the lids meet the grid as the game has it;
  the wall's top passes 1.9 m under the truss's cross girders, and the abutment and embankment are left as they were.
- **Checks:** no page errors; every other stage builds the same to the bit (25 stages hashed before and after: meshes'
  positions and colours, the ground along the road); the scripted driver (trams off) drives the Zürich map the same with
  and without the wall, past Central to where it stops at Oetenbachgasse; the tool rebuilds the file byte for byte;
  screenshots from above, at the stair, at the arch, at the north and south ends.
- **Open:** the wall faces west and stands in shadow under the map's day light, so it reads darker than in the afternoon
  view; the levels' asphalt (Auf der Mauer) is a little faceted where the ground model is.

**The Flexity up Tannenstrasse (2026-12-13)** (`zh2TramTannenUp`, `ZH2TU`, `TANN` in `c9_zurich2.js`; the user's drone view
from above the turn into Leonhardstrasse)

- **The tram:** a Flexity on line 6 to the Zoo (its displays "6 ZOO", `6z` in `LINES` of `tools/zh2_flexity.py`, run again;
  the other lines' parts and the GLB came out the same to the byte) comes up Tannenstrasse from Haldenegg on the eastbound
  track, towards you as you come out of the corner off Rämistrasse by the ML and run wide on the right: it passes on your
  left, the westbound stop's island on your right. Its track: OpenStreetMap's from (160, -458.7) on, through the bulge that
  crosses the route at the turn into Leonhardstrasse; before that the westbound track's line moved 3 m over (OSM's extract
  ends there). Past you it carries on at its pace, slows to 18 km/h through the junction's curve right onto Rämistrasse's
  southbound track and stops along the southbound platform. Its bell rings as its nose comes within 60 m of you. Touching it
  is a crash ('Hit by a tram').
- **Timed to you:** it waits at Haldenegg, out of sight, its nose 140 m short of where it meets you, until you pass the
  trigger (380 m), then sets off once your time to the meeting point (912 m, `zh2EtaTo`) is what it needs from rest, and
  keeps adjusting its pace (11-43 km/h) to have its nose abreast of you there. Logged as driven, so a replay sees the same.
- **The line:** the route's points from the corner's exit to the turn-in are swapped in the stage's path (as `HAIRPIN`):
  smooth, 0.4-1.1 m right of the westbound track along the island, easing out to about 2 m right of it past the island, so
  it comes to the left turn from the right (it wove from 1.4 m right of the track to 0.4 m left of it, and the eastbound
  track came within 2.4 m of it). The eastbound track is now 3.3-5 m to the line's left. The stage's metres after it are
  the same to 0.01 m, so nothing placed by them moves.
- **Checks:** no page errors; chase views at 880, 900, 918 and 935 m. `autoDrive({ l0: 5, l1: 0.35 })` (Meridian) at its own
  pace, slower (`brkK` 0.45), wider (`l0` 9, `l1` 0.5), faster (`latK` 0.65, `brkK` 0.8) and capped at 43 and 32 km/h
  (`vMax` 12, 9): every one passes the tram's nose at 913-917 m, 1.5-2.0 m clear of its side, its tail past the crossing at
  the turn by 54-79 m when the car gets there; the bell at 872-880 m. To the finish with no crash or reset: Meridian 171.2 s
  (171.4 before), Cuneo 177.4 s (174.6 before: 0.09 s ahead at 3,000 m, then nearly stalled by the scripted driver at
  3,092 m, where it already slowed to 6 km/h before).

**Phase 1 is done when** the whole route can be driven start to finish as a box layout, and we are happy with the line.

---

**The Bahnhofbrücke, in Blender (2026-12-13)** (`tools/zh2_bridge.py`, `src/c9_zurich2_bridge.js`, `zh2Bridge` in
`c9_zurich2.js`; asked for with a Google Earth view of the bridge from above and two photos: from the river upstream and
from the south pavement)

- **What is there:** the slab of 1950-52 on four rows of piers (five spans; the photo from the river shows four), its
  fascia with a drip groove, the abutments on Central's quay and on the Bahnhofquai, a concrete parapet along both edges
  with a steel railing on it (posts every 2 m, a flat handrail, a bottom rail and flat bars every 14 cm, square to the
  railing), granite kerbs, a raised pavement each side (5.7 m on the north, 5 m on the south, along the Globus
  Provisorium's front at the west end), three pairs of tall lamps at the kerbs with two flat luminaires on a short arm,
  the two carriageways and the tram zone between them with both tracks and the siding from Central, the expansion joints
  over both abutments, and the markings: the westbound lanes' dashed line and the arrow in the bus lane at the west end,
  the tram zone's edge lines (the north one broken over its first 8 m, the south one curving in from Central), the
  eastbound lanes' dashed line, white to the middle and then the bus lane's yellow, the two merge arrows, BUS and a
  bicycle in yellow, and the yellow bars of the two crossings by Central where they reach onto the bridge.
- **The data:** OpenStreetMap for the outline (the bridge's `man_made=bridge` way 300869313: its two nodes on the
  Bahnhofquai's quay give the west abutment's line) and the tram tracks (27410059, 217192009, 53275981 and the tracks
  they join); SWISSIMAGE 2025 for everything on the deck, rectified along the bridge's axis at 5 cm (`AXIS`: s metres from
  the east end towards the west, t across, positive to the south) and read off as straight lines t = a + b (s - s0) and
  points (`LAYOUT`, `TRAM_S_EAST`, `KERB_S_EAST`, `RAIL_S_EAST`, `LAMPS`, `ARROWS_*`, `BUS`); the lines are a degree off the
  bridge's edges, so the road narrows from 17.9 to 17.7 m. The city's survey would have the outlines exactly, but its
  extract stops at E 2683400 (x = -100) and its WFS refused connections from the cloud session that day. A Google Earth
  view and two photos were only looked at.
- **The deck's height:** `BRIDGES` raised the river to a plane between the banks, and the car drove on it; the tool fits
  that plane back from the grid (2.960 - 0.0062 s, within 5 mm over 220 points) and lays the road on it, so nothing about
  driving across changes: the scripted driver from 2,050 to 2,420 m takes 22.48 s (Cuneo) and 22.15 s (Meridian), as on
  staging before, no crash, the car's height along the bridge the same.
- **In the game:** the grid's points under the span and a little behind both abutments' faces (`BACK`, so its slope down
  from the quay is inside the abutment) go down to the river bed (`low`, 477 points; none where a changed triangle would
  reach onto a quay beside the deck), and where `BRIDGES` raised the river beside the deck too; the deck is a lid at the
  road's height (`zh2LidData`, with the wall's and the quays' in `zh2Lids`); the Limmat's water runs on under it (`water`, one more of
  `LIMMAT`'s polygons). The road, the pavements and the marks are laid in zh2City's own layers (`H.lay3`, which now takes a
  colour), so they look like the streets round them, and OpenStreetMap's layers give way to them (`zh2BrgZone`'s cut, in
  `zh2City`'s `triB`); 6 m past each abutment onto the quays, so the grid's changed triangles are under them. The shells
  and the railings' kits go through `zh2KitMeshes`. Colliders: the parapets and railings (a car on the deck stays on it)
  and the lamps. People walk the pavements on their own random numbers (6171, 6172).
- **Size:** about 11,000 triangles of shells and kits (the railings' 841 bars and 61 posts as kits), 3,200 laid and
  1,500 marks; the file is 0.30 MB. The tool rebuilds the file byte for byte.
- **Checks:** no page errors; the scripted driver across as above; screenshots from above, from the river upstream and
  downstream, along the south pavement and from the game camera coming off Central.
- **Open:** the pavements are drawn 10 cm over the road but the car drives on the road's height there (as on every
  pavement of the map); no overhead tram wires (none on the rest of the map either).

**The quays by the Bahnhofbrücke, the Limmat's water (2026-12-13)** (`tools/zh2_quay.py`, `src/c9_zurich2_quay.js`,
`zh2Quays` and `zh2Water` in `c9_zurich2.js`; asked for with five Google Earth views of Central's quays and the Polybahn's
valley station; the bridge's abutment by Central changed with it, `tools/zh2_bridge.py`)

- **Before:** the banks either side of the bridge were the terrain model's 2 m grid sloping into the river in rock-coloured
  triangles, a few metres behind the bank's real line; the water a flat cyan sheet with a white blot of sun on it; south
  of the bridge's east end the river was still `BRIDGES`' raised deck, green above the water, and LIMMAT's polygons left a
  wedge of it uncovered.
- **The walls:** along OpenStreetMap's bank of the Limmat (the river's outer way 148349762): Central's quay north of the
  bridge (132 m, by Hotel Central), Central's quay south of it, with the little bastion at the bridge's south-east corner and
  on along the Limmatquai (118 m), and the Bahnhofquai north of the bridge (104 m). Each is an ashlar wall from under the
  river bed to the promenade, its foot dark and wet, the stones 3.5 cm proud of the mortar in courses of random lengths, a
  coping, the bridge's railing on it, ladders every 42 m, and colliders along the railing. The promenade's height at the
  wall is the old ground where it stops rising, scanning in from the line (the grid had the bank as a slope); the bastion
  is a platform level with its walls' tops (`pad`: the lid had followed the old slope into a 1.5 m hollow there, and its
  south wall was 1.2 m lower than the rest).
- **In the game:** the grid's points in front of each wall and 2.9 m behind it go down to the river bed (`low`), and the
  ground behind is a lid at the old heights (`zh2LidData` in `zh2Lids`), so the car and everything on the quays stand
  exactly where they stood. The river reaches the walls (more of LIMMAT's polygons, `water`), and the wedge south of the
  bridge's east end goes down and is water up under the deck's edge (`DECK_S`); the points before the east abutment's face
  that the bridge's tool kept are lowered too (the quay tool reads them from `src/c9_zurich2_bridge.js`, so it runs after
  that tool). The promenades are laid in zh2City's walk layer and OpenStreetMap's layers give way to them (`zh2QuayZone`,
  `triQ`); the rest behind the walls is paved in a layer under all of OpenStreetMap's (`qwalk`; it was lawn). Lamps every
  26 m (none where OpenStreetMap has one), benches facing the river with bins, bollards by the bridge's north-east corner,
  people on their own random numbers (6173, 6174). About 40,000 triangles (the stones and bars as kits), 0.50 MB.
- **The bridge's south-east corner:** the deck's edge flares out towards Central there, but the east abutment's side ran
  straight back, so the grid's points under the flare stood in the river as dark slopes. Its south side now follows the
  deck's edge back to the bastion (`ABUT['se']`), and the parapet with its railing runs on to the bastion's railing.
- **The water** (`zh2Water`, `ZH2WT`): c_world's flat, flat-shaded Phong sheet is swapped for a material of its own (as
  Meltdown swaps it for lava), on the same polygons at the same height: the river's deep green, varying slowly in patches;
  ripples from eight waves (0.5-7 m long) carried downstream at 0.8 m/s, each faded out where a pixel spans too much of
  it, so nothing shimmers in the distance; the sky reflected at grazing angles (Schlick's fresnel, the fog's colour); the
  sun as glints on the ripples instead of one blot. Looks only: the water's height and the crash are as before.
- **Checks:** no page errors; the scripted driver from 2,050 to 2,420 m drives the same (Cuneo 22.48 s, Meridian
  22.15 s, no crash); screenshots from the river, both quays, the bastion, from above and from the game's camera.
- **Open:** south of Central the Limmatquai's street is only 0.8-1.3 m over the water in the terrain model, so the wall is
  that low there; the west bank south of the bridge (by the Globus Provisorium) still stands a little above the water.

**The Polybahn's valley station and its square (2026-12-13)** (`tools/zh2_talstation.py`, `src/c9_zurich2_talstation.js`,
`zh2Talstation` in `c9_zurich2.js`; the same views)

- **The house:** the city model's building 7803 (EGID 140004, built 1888) on Central's east side, whose ground floor is
  the Polybahn's valley station (the cars come in at the first floor from the truss over Seilergraben, `zh2Polybahn`). Its
  shell is the city's model as it is (walls, the mansard, the stair tower over the north front, the roof's top); its
  footprint's jogs are the west front's pilasters, so the bays and window axes come from it. On it, as kits: a
  rusticated sandstone ground floor of round-arched openings over a plinth, the way in under the west front's middle arch
  with the POLYBAHN sign over it (`zh2Polybahn` puts it at `ZH2_TAL.door`); a string course; windows in stone surrounds
  on three floors (straight hoods on consoles on the first, keystones on the third); the main cornice with modillions;
  dormers on the mansard. On the north front, towards the bridge, three advertising panels in plain colours (no lettering
  or logos: the real ones are brands') either side of the stair tower, glazed behind upright steel fins; the east front
  on Seilergraben has small windows in its ground floor and leaves the truss's portal free. About 10,000 triangles.
- **In the game:** `tools/zh2_city.py` now puts the building in a chunk of its own (`OWN`: `own` in the file, the rest of
  the file the same but for nine kit positions a centimetre apart from Blender's rounding), which `zh2CityModel` leaves
  out when `ZH2_TAL` is there; its footprint stays the collider it was.
- **The square:** from the west front to the street's kerb (OpenStreetMap's carriageways at their widths), and on along
  Limmatquai 142 to Niederdorfstrasse: paved in stone slabs (zh2City's paving layer on the terrain's own triangles;
  OpenStreetMap's layers give way, `zh2TalZone`, `triT`; it was lawn). On it: iron grates in granite round the trees,
  a ring bench round the southern tree, bicycle stands with bicycles along the front south of the station, bins, people on
  their own random numbers (6175, 6176); OpenStreetMap's fountain, ticket machine and bicycle stand stay. Nothing solid and
  nobody within 6.3 m of the route's line (zh2City's corridor, where it leaves OpenStreetMap's northern tree out too).
- **Checks:** no page errors; the scripted driver across Central as above, the same to the hundredth; screenshots of every
  front and the square.

**The corner up to the Polyterrasse and the Polybahn's upper station (2026-12-24)** (`ZH2PU`, `zh2PuGround`, `zh2PolyUp`,
`zh2PuHouse` in `c9_zurich2.js`; asked for with a drone screenshot and a Google Earth view: the bike lane's symbols, clean
paths, the station, asphalt with bushes instead of lawns and white stone)

- **Ground:** the survey's pavements, walls, steps and beds, heights from the terrain model, paint from SWISSIMAGE 2025.
  OpenStreetMap's layers give way inside `ZH2PU.zone`. The path and the pavement before the wall along Tannenstrasse have
  heights of their own: the 2 m grid had a trough across the path and humps against that wall.
- **Station:** Stadt Zürich's building 5335 (walls, eaves, ridge); its timbers, windows and doors are designed.
- **Skid marks** (`ZH2.SKID`): they were laid all along but hidden under this map's street layers.
- **Checks:** no page errors; top, chase and low views. Colliders, spectators, knockables and the terrain outside the corner
  are the same as before. No collider within 3.1 m of the route's line from 985 to 1,061 m; the scripted driver (Meridian and
  Cuneo, `autoDrive({ l0: 5, l1: 0.35 })`, to 1,150 m) drives through at 43-98 km/h with no crash. About 20,000 more triangles.

**Every building again (2026-12-28)** (`tools/zh2_city.py`, `src/c9_zurich2_city.js`, `zh2CityModel` and `zh2BldMat` in
`c9_zurich2.js`; asked for: every building that can be seen while driving, from OpenStreetMap, Google Earth and the city's 3D
model, "it should just look good"). It replaces both the painted facades round the start and the ML (`c8_city`'s cells on
`ZH2_BLD`) and the first Blender buildings on the rest of the route (2026-12-08, above).

- **Why the roofs came first:** the camera looks down from about 80 m up, so most of a building on screen is its roof, and
  the roofs were plain planes in guessed colours.
- **Roofs, measured:** per roof plane the median colour of SWISSIMAGE 10 cm (its shadows left out) says what it is: tiles in
  their real colour, slate, copper, sheet metal, gravel, sedum. Where swissSURFACE3D stands higher than the 3D model there is
  something on the roof: chimneys, lift heads, air handling, put where they are. Both are kept in `tools/zurich2/roofs.json`.
  Tiles are drawn warmer and sheet metal darker than measured (`drawn`), by eye.
- **Roof edges:** each edge of each plane by what lies beyond it (eave, verge, ridge, valley, a wall, a flat roof's rim) gets
  its profile: overhang and gutter, cap tiles, parapet and coping, lead flashing. One number an edge in the file.
- **Facades** by kind of house, floors and bays fitted to each wall; looks by building (`LOOK`) from photos and Google Earth
  views, looked at only.
- **The material** (`zh2BldMat`): tiles, slate, seams, gravel, plaster, ashlar and so on from one small atlas painted at load,
  times each face's colour, so a whole chunk is still two meshes. More of the sky's light on walls turned from the sun:
  most walls the camera sees are in shade here and were nearly black. The ETH main building and the Polybahn's valley station
  wear it too (`ZH2ETH_LOOK`, `ZH2TAL_LOOK`); their shapes are unchanged. The main station keeps its own: it is out of the
  driving camera's sight since the finish moved to Beatenplatz.
- **`c9_zurich2_bld`** holds only footprints and heights now (345 KB to 89 KB).
- **Checks:** colliders, claimed ground, knockables and spectators hash as before; the scripted driver does the same on both
  builds to the hundredth. Over 22 places along the route a frame has 715,000 triangles on average (624,000 before) and 227
  draw calls (218), at most 999,000 and 316 (864,000 and 314). The page is about 70 KB larger gzipped. The tool rebuilds the
  file byte for byte. Frame times on a real graphics card are not measured yet (`bench.js`).

## 7. For later (not part of phase 1)

### The event

- The map launches as an **event** in the game: players compete for the best time over **3 or 4 days**.
- **Only one car** can be driven on this map, for fairness. Which car is still open (the Cuneo is the game's baseline).
- To work out later:
  - the event's own leaderboard and its time window (start, end, time zone);
  - the map hidden until launch;
  - what happens after the event (does the map stay, frozen board, results);
  - the rules for a time to count (default settings, as for the campaign's medals);
  - announcing the winners.

### Later phases

- Real roofs and facades (the LoD2 model and `c8_city`), the hand-modelled ETH main building and Opera (moved into the
  new frame).
- Road markings, tram tracks, kerbs, setts on the Limmatquai, street furniture, trees from the tree register.
- The moments built out: trams at the Gloriarank, on the Bahnhofstrasse, at Paradeplatz and at Bellevue, the main
  station, the Polybahn and its car, the Polyterrasse tunnel,
  crowds and barriers that look good.
- Landmarks: Central, the Hauptbahnhof, Bahnhofstrasse, Paradeplatz, Fraumünster, Wasserkirche, Grossmünster, Opera.
- Lighting, sound, the co-driver's calls, medals, performance (`bench.js`).

## 8. Open questions

- The finish moved from the station to Beatenplatz on 2026-12-15 (see the current route above).
- Where section 1 ends exactly (proposal: about 1,000 m, the corner at the main building's north-west end, before
  the Polyterrasse tunnel).
- Which car for the event.
- The event's dates.

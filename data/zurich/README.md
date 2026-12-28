# The Zürich city map's source data

Everything the generated files `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js`, `src/c9_zurich2_bld.js` and
`src/c9_zurich2_sv.js` are built from, so any session (a cloud one included, whose container starts empty) can rebuild them or build more of the route.

    sh data/zurich/fetch.sh

unpacks what is in git and downloads the rest into `data/zurich/raw/` (gitignored). Then:

| Builds | Command | Source |
|---|---|---|
| `src/c9_zurich2_dem.js` (terrain, route) | `node tools/zh2_terrain.js data/zurich/raw/alti` | swissALTI3D tiles (downloaded) and `tools/zurich2/main2.kml` (the route) |
| `src/c9_zurich2_osm.js` (streets, ground, OSM buildings, trees, furniture) | `node tools/zh2_osm.js data/zurich/raw/osm/route.json data/zurich/raw/osm/west.json` | `osm-route.json.gz`, `osm-west.json.gz` |
| `src/c9_zurich2_eth.js` (the ETH main building, in Blender) | `/tmp/bpy/bin/python tools/zh2_eth.py` (see its header) | `eth-sb3d.gml.gz` and `src/c9_zurich2_dem.js` |
| `src/c9_zurich2_bld.js` (the footprints round the start and the ETH ML, and the ETH main building apart) | `node tools/zh2_buildings.js data/zurich/raw/bld/data.gpkg --range 0-570 --range 860-1040` | `bld-route.gpkg.gz` (see below) |
| `src/c9_zurich2_city.js` (every building along the route: walls, roofs, facades, what stands on the roofs, in Blender) | `/tmp/bpy/bin/python tools/zh2_city.py` (see its header) | `bld-route.gpkg.gz`, `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js`, `tools/zurich2/line.json` (the driven line, read out of the game) and `tools/zurich2/roofs.json` (the roofs' colours and what stands on them, measured once from SWISSIMAGE and swissSURFACE3D; `--measure` does it again, about 2 minutes) |
| `src/c9_zurich2_central.js` (Central's tram stop: platforms, islands, canopies, shelters, the square's road surface, in Blender) | `/tmp/bpy/bin/python tools/zh2_central.py` (see its header) | `av-route.json.gz`, `bld-route.gpkg.gz`, `src/c9_zurich2_dem.js` |
| `src/c9_zurich2_wall.js` (the retaining wall on Central's east side: walls, stairs, the arch, the levels behind it, the street in front, in Blender) | `/tmp/bpy/bin/python tools/zh2_wall.py` (see its header) | `av-route.json.gz`, swissALTI3D tile 2683-1247 (`raw/alti/`), `src/c9_zurich2_dem.js` |
| `src/c9_zurich2_bridge.js` (the Bahnhofbrücke: slab, piers, abutments, parapets and railings, lamps, the road, pavements and markings on it, in Blender) | `/tmp/bpy/bin/python tools/zh2_bridge.py` (see its header) | `osm-route.json.gz` (the outline, the tram tracks), SWISSIMAGE 2025 (the layout, read off once: its lines are in the tool), `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js` (the crossings by Central) |
| `src/c9_zurich2_quay.js` (the quays by the Bahnhofbrücke: ashlar walls, copings, railings, ladders, promenades, lamps, benches, in Blender) | `/tmp/bpy/bin/python tools/zh2_quay.py` (see its header; after `zh2_bridge.py`, whose file it reads) | `src/c9_zurich2_osm.js` (the bank's line, the streets), `src/c9_zurich2_dem.js`, `src/c9_zurich2_bridge.js` |
| `src/c9_zurich2_talstation.js` (the Polybahn's valley station at Central and its square, in Blender) | `/tmp/bpy/bin/python tools/zh2_talstation.py` (see its header) | `bld-route.gpkg.gz` (building 7803's shell), `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js` |
| `src/c9_zurich2_sv.js` (the measured stretches: ground, kerbs, rails, paint, stairs, walls, trees, bushes) | `python3 tools/zh2_survey.py build` | `av-route.json.gz`, `bauminventar/`, SWISSIMAGE, swissSURFACE3D, swissALTI3D; the stretches in `tools/zurich2/survey.json` |
| `src/c9_zurich2_hb.js` (Zürich HB, the main station, in Blender) | `/tmp/bpy/bin/python tools/zh2_hb.py` (see its header) | `hb-sb3d.gml.gz`, `src/c9_zurich2_dem.js`, `tools/zh2_city.py` (its `CUTS`) |

Checked 2026-12-04 (the buildings 2026-12-06, `c9_zurich2_city.js` 2026-12-08, `c9_zurich2_central.js` 2026-12-09, `c9_zurich2_wall.js` 2026-12-12, `c9_zurich2_bridge.js`, `c9_zurich2_quay.js` and `c9_zurich2_talstation.js` 2026-12-13; `c9_zurich2_city.js` 2026-12-13 but for nine kit
positions a centimetre apart): each rebuilds its committed file byte for byte. Rebuild the terrain first: the others
read the route from it.

**One frame for everything:** `tools/zurich2/frame.json` (LV95, EPSG:2056; x = E − 2683500, z = 1247500 − N,
y = H − 406, scale 1). `tools/zh2_ortho.py` and `tools/zh2_survey.py` read it; the three older tools still have the same
numbers written in. `python3 tools/zh2_survey.py check` measures the scale against the survey (2026-12-05: within
0.6 %, see `docs/zurich-city-map.md`).

**Google Earth** is only a guide to what to include: nothing is measured, traced or textured from it any more. Made
from it before: the route line (`tools/zurich2/main2.kml`) and the dressing matched by eye at the start, the Platte and
the ASVZ (`ZH2S`, `ZH2P`, `ZH2SF`).

## The sources

- **swissBUILDINGS3D 3.0** (swisstopo), LoD2, the 2025 edition, tile 1091-41 (CityGML, 258 MB zipped, from
  data.geo.admin.ch): only the ETH main building's `cityObjectMember` (EGID 3169989) is kept, as `eth-sb3d.gml.gz`
  (cut out of the tile as published, nothing changed). Open data, "© swisstopo".
- **swissBUILDINGS3D 3.0** again, tiles 1091-23 and 1091-41 (the station straddles them; 185 and 258 MB zipped,
  `https://data.geo.admin.ch/ch.swisstopo.swissbuildings3d_3_0/swissbuildings3d_3_0_2025_<tile>/swissbuildings3d_3_0_2025_<tile>_2056_5728.citygml.zip`):
  Zürich HB's `cityObjectMember`s, 50 of them (Wanner's building of 1871, EGID 140889, with the main hall, and the
  platform hall's roofs west of it), are kept as `hb-sb3d.gml.gz`, cut out by `tools/zh2_hb.py --cut <the two tiles'
  .gml>` (as published, nothing changed; `CUT_*` in the tool say which). The Alfred Escher fountain stands where
  OpenStreetMap has it (node of `historic=memorial` on the Bahnhofplatz, `ESCHER` in the tool). The look of the facades,
  the triumphal arch and the fountain is matched by eye to photographs on Wikimedia Commons; nothing is traced from them.

- **swissALTI3D** (swisstopo), 0.5 m, the 2026 edition, tiles 2682-1247, 2682-1248 (the last passage, from the
  Bahnhofquai to the Hauptbahnhof), 2683-1247, 2683-1248, 2684-1247, 2684-1248 (about 17 MB
  each, so not in git: `fetch.sh` downloads them from data.geo.admin.ch). Open data: free use, source must be given
  ("© swisstopo").
- **OpenStreetMap**: `osm-route.json.gz`, the extract of 2026-12-04 over bbox 8.5395,47.3715,8.5575,47.3810 (the route
  from the GLC to Central with 150 m either side; it also covers the reroute to the Bahnhofbrücke), from api.openstreetmap.org. Kept in git because OpenStreetMap keeps
  changing: a new extract gives a different map. `fetch.sh --fresh-osm` downloads a new one as `raw/osm/route-fresh.json`;
  to use it, build from it, check the map (and the test driver) and then replace `osm-route.json.gz` with it
  (`gzip -9 -n -c raw/osm/route-fresh.json > osm-route.json.gz`). © OpenStreetMap contributors, ODbL.
  `osm-west.json.gz`, the extract of 2026-12-08 over bbox 8.5355,47.3715,8.5425,47.3810, for the last passage (the
  Bahnhofquai, Lindenhof, Uraniastrasse, Bahnhofstrasse and the Hauptbahnhof); `tools/zh2_osm.js` reads it after
  `osm-route.json.gz` and takes only what that doesn't hold (`fetch.sh --fresh-osm` downloads a new one as
  `raw/osm/west-fresh.json`).
- **Stadt Zürich's 3D buildings**: "Bauten – Kombinierte Darstellung heute" (LoD2), a GeoPackage (table
  `geoz.kombi_lod1_2_heute_3d`) ordered from the city's geodata shop (www.stadt-zuerich.ch/geodaten) on 2026-12-04 with
  the extent LV95 E 2682061–2684739, N 1246201–1248839 (the whole route), 8,486 buildings; it comes as a zip by
  e-mail (`data/data.gpkg`, `metadata/metadaten.pdf`, `bestellung.txt`). Open Government Data: free use, source must be
  given ("© Stadt Zürich"). The shop needs an order and an e-mail address, and its hosts are not reachable from the
  cloud sessions, so it is in git: `bld-route.gpkg.gz` (the GeoPackage as ordered, gzipped), `bld-metadaten.pdf` (the
  city's documentation of the data set: contents, attributes, the building kinds, licence) and `bld-bestellung.txt`
  (the order: data set, extent, time). Checked 2026-12-06: `src/c9_zurich2_bld.js` rebuilds from it byte for byte.
- `alti-tiles.csv`: swisstopo's download list for the four swissALTI3D tiles (the same URLs `fetch.sh` uses).

- **Stadt Zürich's official survey** (amtliche Vermessung): `av-route.json.gz`, from the city's WFS
  `Amtliche_Vermessung_Stadt_Zuerich` (layers `av_bo_boflaeche_a` surfaces, `av_ei_flaechenelement_a` walls and
  stairs, `av_ei_linienelement` rails and steps) and the tree register `Baumkataster` (positions, crown diameters),
  downloaded 2026-12-05 over LV95 E 2683400–2684400, N 1247300–1248150. `fetch.sh --fresh-av` downloads them again.
  Open Government Data: "Quelle: Stadt Zürich".
- **Grün Stadt Zürich's tree inventory** (Bauminventar): `bauminventar/` (see its README), data of 2022-12-15. CC0,
  "Quelle: Stadt Zürich".
- **SWISSIMAGE 10 cm** (swisstopo): the 2025 flight (spring, bare trees) for the paint and the 2022 flight (summer) for
  the bushes and the paint in deep shadow. `tools/zh2_ortho.py` reads only the tiles it needs from data.geo.admin.ch
  (cached in `raw/ortho/`). "© swisstopo".
- **swissSURFACE3D Raster** (swisstopo), 0.5 m, the 2024 edition (`fetch.sh`): with swissALTI3D, the height above
  ground of trees, bushes, hedges and walls. "© swisstopo".
- **swissBUILDINGS3D** is used only for the ETH main building (`eth-sb3d.gml.gz`, above); the other buildings are the
  city's LoD2 model (above).

The Rämistrasse stage's own Zürich data (`src/c8_zurich_data.js`, `src/c8_zurich_3d.js`, from `tools/zurich_osm.js` and
`tools/zurich_3d.js`) came from other extracts and is not here.

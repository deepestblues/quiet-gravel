# The Zürich city map's source data

Everything the generated files `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js` and `src/c9_zurich2_bld.js` are built
from, so any session (a cloud one included, whose container starts empty) can rebuild them or build more of the route.

    sh data/zurich/fetch.sh

unpacks what is in git and downloads the rest into `data/zurich/raw/` (gitignored). Then:

| Builds | Command | Source |
|---|---|---|
| `src/c9_zurich2_dem.js` (terrain, route) | `node tools/zh2_terrain.js data/zurich/raw/alti --to 1990` | swissALTI3D tiles (downloaded) and `tools/zurich2/main2.kml` (the route) |
| `src/c9_zurich2_osm.js` (streets, ground, OSM buildings, trees, furniture) | `node tools/zh2_osm.js data/zurich/raw/osm/route.json` | `osm-route.json.gz` |
| `src/c9_zurich2_eth.js` (the ETH main building, in Blender) | `/tmp/bpy/bin/python tools/zh2_eth.py` (see its header) | `eth-sb3d.gml.gz` and `src/c9_zurich2_dem.js` |
| `src/c9_zurich2_hb.js` (Zürich HB, the main station, in Blender) | `/tmp/bpy/bin/python tools/zh2_hb.py` (see its header) | `hb-sb3d.gml.gz` |
| `src/c9_zurich2_bld.js` (the 3D model's buildings) | `node tools/zh2_buildings.js data/zurich/raw/bld/data.gpkg --from 0 --to 570` | `bld-route.gpkg.gz` (see below) |

Checked 2026-12-04: the first two rebuild the committed files byte for byte. Rebuild the terrain first: the other two
read the route from it.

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

- **swissALTI3D** (swisstopo), 0.5 m, the 2026 edition, tiles 2683-1247, 2683-1248, 2684-1247, 2684-1248 (about 17 MB
  each, so not in git: `fetch.sh` downloads them from data.geo.admin.ch). Open data: free use, source must be given
  ("© swisstopo").
- **OpenStreetMap**: `osm-route.json.gz`, the extract of 2026-12-04 over bbox 8.5395,47.3715,8.5575,47.3810 (the route
  from the GLC to Central with 150 m either side), from api.openstreetmap.org. Kept in git because OpenStreetMap keeps
  changing: a new extract gives a different map. `fetch.sh --fresh-osm` downloads a new one as `raw/osm/route-fresh.json`;
  to use it, build from it, check the map (and the test driver) and then replace `osm-route.json.gz` with it
  (`gzip -9 -n -c raw/osm/route-fresh.json > osm-route.json.gz`). © OpenStreetMap contributors, ODbL.
- **Stadt Zürich's 3D buildings**: "Bauten – Kombinierte Darstellung heute" (LoD2), a GeoPackage (table
  `geoz.kombi_lod1_2_heute_3d`) ordered from the city's geodata shop (www.stadt-zuerich.ch/geodaten) on 2026-12-04 with
  the extent LV95 E 2682061–2684739, N 1246201–1248839 (the whole route), 8,486 buildings; it comes as a zip by
  e-mail (`data/data.gpkg`, `metadata/metadaten.pdf`, `bestellung.txt`). Open Government Data: free use, source must be
  given ("© Stadt Zürich"). The shop needs an order and an e-mail address, and its hosts are not reachable from the
  cloud sessions, so it goes into git as `bld-route.gpkg.gz` (the GeoPackage as ordered, gzipped).
  **Not in git yet:** that session's upload is gone. Upload the zip again to a session and have it saved here
  (`gzip -9 -n -c data/data.gpkg > data/zurich/bld-route.gpkg.gz`, then rebuild `src/c9_zurich2_bld.js` with the
  command above and check it is unchanged).

The Rämistrasse stage's own Zürich data (`src/c8_zurich_data.js`, `src/c8_zurich_3d.js`, from `tools/zurich_osm.js` and
`tools/zurich_3d.js`) came from other extracts and is not here.

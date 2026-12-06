# The Zürich city map's source data

Everything the generated files `src/c9_zurich2_dem.js`, `src/c9_zurich2_osm.js` and `src/c9_zurich2_bld.js` are built
from, so any session (a cloud one included, whose container starts empty) can rebuild them or build more of the route.

    sh data/zurich/fetch.sh

unpacks what is in git and downloads the rest into `data/zurich/raw/` (gitignored). Then:

| Builds | Command | Source |
|---|---|---|
| `src/c9_zurich2_dem.js` (terrain, route) | `node tools/zh2_terrain.js data/zurich/raw/alti --to 1990` | swissALTI3D tiles (downloaded) and `tools/zurich2/main2.kml` (the route) |
| `src/c9_zurich2_osm.js` (streets, ground, OSM buildings, trees, furniture) | `node tools/zh2_osm.js data/zurich/raw/osm/route.json` | `osm-route.json.gz` |
| `src/c9_zurich2_bld.js` (the 3D model's buildings, and the ETH main building apart) | `node tools/zh2_buildings.js data/zurich/raw/bld/data.gpkg --from 0 --to 570` | `bld-route.gpkg.gz` (see below) |

Checked 2026-12-04 (the buildings 2026-12-06): all three rebuild the committed files byte for byte. Rebuild the terrain first: the other two
read the route from it.

## The sources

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
  cloud sessions, so it is in git: `bld-route.gpkg.gz` (the GeoPackage as ordered, gzipped), `bld-metadaten.pdf` (the
  city's documentation of the data set: contents, attributes, the building kinds, licence) and `bld-bestellung.txt`
  (the order: data set, extent, time). Checked 2026-12-06: `src/c9_zurich2_bld.js` rebuilds from it byte for byte.
- `alti-tiles.csv`: swisstopo's download list for the four swissALTI3D tiles (the same URLs `fetch.sh` uses).

The Rämistrasse stage's own Zürich data (`src/c8_zurich_data.js`, `src/c8_zurich_3d.js`, from `tools/zurich_osm.js` and
`tools/zurich_3d.js`) came from other extracts and is not here.

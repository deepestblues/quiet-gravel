#!/bin/sh
# The Zürich city map's source data, ready for the tools that build src/c9_zurich2_*.js (see data/zurich/README.md).
#   sh data/zurich/fetch.sh               unpack what is in git, download what is not, all into data/zurich/raw/ (gitignored)
#   sh data/zurich/fetch.sh --fresh-osm   also download a new OpenStreetMap extract (raw/osm/route-fresh.json; the
#                                         committed one is what the map is built from: see the README before swapping)
# Hosts it needs: data.geo.admin.ch (swisstopo), and api.openstreetmap.org for --fresh-osm only.
set -e
cd "$(dirname "$0")"
R=raw
mkdir -p "$R/alti" "$R/osm" "$R/bld"

# swissALTI3D 2026, 0.5 m, the four 1 km tiles the route needs (about 17 MB each; these rebuild c9_zurich2_dem.js exactly)
for t in 2683-1247 2683-1248 2684-1247 2684-1248; do
  f="swissalti3d_2026_${t}_0.5_2056_5728.tif"
  if [ ! -s "$R/alti/$f" ]; then
    echo "swissALTI3D $t"
    curl -sfL --retry 3 -o "$R/alti/$f.part" "https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_2026_${t}/$f"
    mv "$R/alti/$f.part" "$R/alti/$f"
  fi
done

# OpenStreetMap: the extract c9_zurich2_osm.js was built from (in git)
gunzip -c osm-route.json.gz > "$R/osm/route.json"
if [ "$1" = "--fresh-osm" ]; then
  echo "OpenStreetMap: a fresh extract"
  curl -sfL -A "Mozilla/5.0" -o "$R/osm/route-fresh.json" "https://api.openstreetmap.org/api/0.6/map.json?bbox=8.5395,47.3715,8.5575,47.3810"
fi

# Stadt Zürich's 3D buildings (in git once added; see the README)
if [ -f bld-route.gpkg.gz ]; then gunzip -c bld-route.gpkg.gz > "$R/bld/data.gpkg"
else echo "note: no bld-route.gpkg.gz yet: the 3D buildings can't be rebuilt (see data/zurich/README.md)"; fi

echo "done: data/zurich/raw/"
ls -R "$R" | sed 's/^/  /'

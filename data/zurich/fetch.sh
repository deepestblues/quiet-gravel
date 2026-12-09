#!/bin/sh
# The Zürich city map's source data, ready for the tools that build src/c9_zurich2_*.js (see data/zurich/README.md).
#   sh data/zurich/fetch.sh               unpack what is in git, download what is not, all into data/zurich/raw/ (gitignored)
#   sh data/zurich/fetch.sh --fresh-osm   also download a new OpenStreetMap extract (raw/osm/route-fresh.json; the
#                                         committed one is what the map is built from: see the README before swapping)
#   sh data/zurich/fetch.sh --fresh-av    also download the city's survey and tree register again (raw/av/)
# Hosts it needs: data.geo.admin.ch (swisstopo), api.openstreetmap.org for --fresh-osm, www.ogd.stadt-zuerich.ch for --fresh-av.
set -e
cd "$(dirname "$0")"
R=raw
mkdir -p "$R/alti" "$R/osm" "$R/bld" "$R/dsm" "$R/bauminventar"

# swissALTI3D 2026, 0.5 m, the six 1 km tiles the route needs (about 17 MB each; these rebuild c9_zurich2_dem.js exactly;
# 2682-1247 and 2682-1248 for the last passage, Bahnhofquai to the Hauptbahnhof)
for t in 2682-1247 2682-1248 2683-1247 2683-1248 2684-1247 2684-1248; do
  f="swissalti3d_2026_${t}_0.5_2056_5728.tif"
  if [ ! -s "$R/alti/$f" ]; then
    echo "swissALTI3D $t"
    curl -sfL --retry 3 -o "$R/alti/$f.part" "https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_2026_${t}/$f"
    mv "$R/alti/$f.part" "$R/alti/$f"
  fi
done

# swissSURFACE3D Raster 2024, 0.5 m, the same six tiles (about 14 MB each): the surface (roofs, crowns, bushes), for
# tools/zh2_survey.py (bushes, hedges, wall tops, tree heights and crowns)
for t in 2682-1247 2682-1248 2683-1247 2683-1248 2684-1247 2684-1248; do
  f="swisssurface3d-raster_2024_${t}_0.5_2056_5728.tif"
  if [ ! -s "$R/dsm/$f" ]; then
    echo "swissSURFACE3D $t"
    curl -sfL --retry 3 -o "$R/dsm/$f.part" "https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/swisssurface3d-raster_2024_${t}/$f"
    mv "$R/dsm/$f.part" "$R/dsm/$f"
  fi
done

# Grün Stadt Zürich's tree inventory (in git): for tools/zh2_survey.py
gunzip -c bauminventar/bauminventar.gpkg.gz > "$R/bauminventar/data.gpkg"
# Stadt Zürich's official survey and tree register (av-route.json.gz, in git) are read by tools/zh2_survey.py as they are;
# --fresh-av downloads them again from the city's WFS into raw/av/ (then: python3 tools/zh2_survey.py extract data/zurich/raw/av
# data/zurich/av-route.json.gz, check the map, commit)
if [ "$1" = "--fresh-av" ]; then
  mkdir -p "$R/av"; B="bbox=2683400,1247300,2684400,1248150&srsName=EPSG:2056&outputFormat=GeoJSON"
  for L in av_bo_boflaeche_a av_ei_flaechenelement_a av_ei_linienelement; do
    echo "survey: $L"; curl -sfL -o "$R/av/$L.json" "https://www.ogd.stadt-zuerich.ch/wfs/geoportal/Amtliche_Vermessung_Stadt_Zuerich?service=WFS&version=1.1.0&request=GetFeature&typename=$L&$B"
  done
  for L in baumkataster_baumstandorte baumkataster_kronendurchmesser; do
    echo "tree register: $L"; curl -sfL -o "$R/av/$L.json" "https://www.ogd.stadt-zuerich.ch/wfs/geoportal/Baumkataster?service=WFS&version=1.1.0&request=GetFeature&typename=$L&$B"
  done
fi
# SWISSIMAGE 10 cm (the orthophoto): tools/zh2_ortho.py reads only the tiles it needs, by HTTP, into raw/ortho/

# OpenStreetMap: the extracts c9_zurich2_osm.js was built from (in git): the route to Central, then the last passage's
# area (only what the first doesn't hold; tools/zh2_osm.js reads them in this order)
gunzip -c osm-route.json.gz > "$R/osm/route.json"
gunzip -c osm-west.json.gz > "$R/osm/west.json"
if [ "$1" = "--fresh-osm" ]; then
  echo "OpenStreetMap: a fresh extract"
  curl -sfL -A "Mozilla/5.0" -o "$R/osm/route-fresh.json" "https://api.openstreetmap.org/api/0.6/map.json?bbox=8.5395,47.3715,8.5575,47.3810"
  curl -sfL -A "Mozilla/5.0" -o "$R/osm/west-fresh.json" "https://api.openstreetmap.org/api/0.6/map.json?bbox=8.5355,47.3715,8.5425,47.3810"
fi

# Stadt Zürich's 3D buildings (in git once added; see the README)
if [ -f bld-route.gpkg.gz ]; then gunzip -c bld-route.gpkg.gz > "$R/bld/data.gpkg"
else echo "note: no bld-route.gpkg.gz yet: the 3D buildings can't be rebuilt (see data/zurich/README.md)"; fi

echo "done: data/zurich/raw/"
ls -R "$R" | sed 's/^/  /'

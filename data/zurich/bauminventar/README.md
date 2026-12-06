# Grün Stadt Zürich's tree inventory (Bauminventar)

The city's inventory of the trees it looks after, for the Zürich city map (and any other session that needs Zürich's
trees). `tools/zh2_survey.py` reads it for the trees along the route; `sh data/zurich/fetch.sh` unpacks it to
`data/zurich/raw/bauminventar/data.gpkg`.

- `bauminventar.gpkg.gz`: the GeoPackage as ordered (gzipped), 2,710 trees, LV95 (EPSG:2056). Table `gsz.bauminventar`:
  one point per tree with `baumnummer` (matches the city's tree register, `Baumkataster`, in `../av-route.json.gz`; the
  register has the crown diameters), `baumart_lat` and `baumart_deu` (species, often "unbekannt"), `status`,
  `genauigkeit`, `pflanzjahr` (planting year), `hoehe` (height), `uuid_tlm3d`, `datenstand`, `x`, `y`; table
  `gsz.bauminventar_3d` the same trees in 3D.
- `metadaten.pdf`: the dataset's description from the geodata shop; `bestellung.txt`: the order (extent LV95
  E 2682842–2684368, N 1247347–1248345, ordered 2026-12-05).
- Data of 2022-12-15; heights from the canton's lidar of 2018 (`tools/zh2_survey.py` measures them again in
  swissSURFACE3D 2024, and lists the trees gone since).
- Licence: CC0. Source: "Quelle: Stadt Zürich" (Grün Stadt Zürich).

Read it with Python's `sqlite3` (a GeoPackage is SQLite; the geometry is a GeoPackage binary point), e.g. as in
`tools/zh2_survey.py`.

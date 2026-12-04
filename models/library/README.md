# The model library

Free 3D models the game can use. The models themselves stay out of git: `sh tools/fetch_models.sh` downloads them into `asset-candidates/` (gitignored) from the GitHub repositories below. A map takes the ones it uses into `models/` (see `models/README.md`).

All 524 models are **CC0**: free to use, including commercially, with no credit required. A credit line in Settings would still be a nice touch.
Every model loads in three.js r128 (`GLTFLoader`). Each pack has a preview sheet in `previews/`, and `previews/stats.json` lists every model's triangle count and size.

On the sheets, the triangle count is green under 1,000, yellow from 1,000 to 3,000 and red above 3,000. Sizes are the models' own units, not metres, so every pack needs scaling (see the end of this file).

## How well each pack fits

| Pack | Models | Median triangles | Fit | Good for |
|---|---|---|---|---|
| `quaternius/nature_pack` | 150 | 1,346 | ★★★ | Trees in summer, autumn, snow and dead versions; pine, birch, willow, palm, cactus, rocks (~100 triangles), stumps, logs. The seasonal versions match the regions: **autumn** for Rämistrasse, **snow** for Alpine Lift and Frozen Lake, **palm** for Florida, **cactus** for Dakar Dunes |
| `kaykit/medieval_nature` | 42 | 266 | ★★★ | Very cheap trees, tree clumps, rocks, mountains, reeds and water lilies. Good filler for dense roadsides. One shared texture (`hexagons_medieval.png`), so it batches well |
| `kaykit/city_builder_bits` | 41 | 586 | ★★★ | Town buildings, parked cars (hatchback, sedan, taxi, police), street lights, traffic lights, hydrants, benches, bins. One texture atlas (`citybits_texture.png`) |
| `kenney/racing_kit` | 13 | 960 | ★★☆ | Spectator tents, forest decoration and trucks for a service park or the start area |
| `quaternius/simple_nature_pack` | 13 | 172 | ★★☆ | Cheap bushes, grass, rocks and trees |
| `quaternius/animals_pack` | 12 | 2,096 | ★★☆ | Cows, horses, deer, alpacas, wolves for alpine meadows and farms. Use a few, not hundreds |
| `quaternius/crops_pack` | 102 | 323 | ★★☆ | Field crops and vegetables for farmland stages |
| `quaternius/ships_pack` | 6 | 1,020 | ★★☆ | Boats and a cruise ship for Florida Keys and Harbour Gymkhana |
| `kaykit/medieval_props` | 26 | 132 | ★★☆ | Barrels, crates, carts, fences, haystacks |
| `quaternius/street_pack` | 25 | 394 | ★☆☆ | Street lights, signs, traffic lights. The road pieces don't fit, because the game draws its own road |
| `quaternius/medieval_village_pack` | 44 | 784 | ★☆☆ | The props (well, market stalls, bonfire, cart) are fine. The houses are heavy (3,000-12,000 triangles) |
| `kenney/city_builder` | 15 | 190 | ★☆☆ | Small houses, trees and a fountain |
| `quaternius/buildings_pack_3` | 26 | 4,062 | ★☆☆ | Town houses, but heavy |
| `quaternius/buildings_pack_2` | 9 | 15,072 | ✗ | Far too heavy for the game |

## Where they come from

| Pack | Author | Source | Licence file |
|---|---|---|---|
| Quaternius packs | Quaternius ([quaternius.com](https://quaternius.com)) | GLB mirror of the official packs: [github.com/trebeljahr/quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase) (`public/glb/`) | CC0 on Quaternius's site |
| KayKit packs | Kay Lousberg ([kaylousberg.com](https://kaylousberg.com)) | Official: [github.com/KayKit-Game-Assets](https://github.com/KayKit-Game-Assets) | `kaykit/LICENSE_*.txt` |
| Kenney kits | Kenney ([kenney.nl](https://kenney.nl)) | Official: [Starter-Kit-Racing](https://github.com/KenneyNL/Starter-Kit-Racing), [Starter-Kit-City-Builder](https://github.com/KenneyNL/Starter-Kit-City-Builder) | Models CC0 (the READMEs say so); the kits' code is MIT |

## Larger libraries I couldn't download here

These sites have more CC0 models that fit (a cloud session reaches only the hosts its environment allows; GitHub always works):

- **Kenney:** [Nature Kit](https://kenney.nl/assets/nature-kit) (330 models), [Car Kit](https://kenney.nl/assets/car-kit), [City Kit Roads](https://kenney.nl/assets/city-kit-roads), [City Kit Suburban](https://kenney.nl/assets/city-kit-suburban), [City Kit Industrial](https://kenney.nl/assets/city-kit-industrial), [Racing Kit](https://kenney.nl/assets/racing-kit). All CC0, with glTF included.
- **Quaternius:** [Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html) and [Ultimate Platformer Pack](https://quaternius.itch.io/ultimate-platformer-pack). Both CC0 and glTF.
- **Poly Pizza** ([poly.pizza](https://poly.pizza)): more than 10,000 low-poly GLB models. Most are **CC-BY**, which requires a credit; some are CC0. Check each model's licence.
- **OpenGameArt:** [CC0 low-poly 3D collection](https://opengameart.org/content/cc0-assets-3d-low-poly).
- **itch.io:** [CC0 low-poly asset listings](https://itch.io/game-assets/assets-cc0/tag-low-poly).

To use one of these: download it and put it in Google Drive or in `models/`, or allow the site in the cloud environment's network settings so a session can download it.

## Before they can go into the game

- **Scale:** the game works in metres. Quaternius trees are 2.5-5 units tall, so they need about 2-3x. KayKit and Kenney tiles are about 1-2 units across and need about 4-6x.
- **Triangle budget:** a stage places hundreds of trees. Below about 300 triangles a model can be used freely. Models of 1,000-3,000 triangles are best drawn with instancing or kept for set pieces near the road.
- **Batching:** models have to be merged into the game's scenery batches, not added as separate objects, so the game stays at about 100 draw calls per frame. Packs that share one texture (KayKit, Kenney) make this easy. Quaternius uses plain material colours, which can become vertex colours.
- **Pipeline:** `tools/glb2qg.js` turns the GLBs listed in `models/models.json` into `src/m_models.js` (flat material colours only for now, i.e. Quaternius; KayKit and Kenney need a texture sampler in it first). `src/x_models.js` (`MDL.get`) decodes a model for `Batch.add`.

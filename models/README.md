# 3D models

GLB files that `tools/glb2qg.js` builds into the game as `src/m_models.js`. The page never loads them itself.
`models.json` lists the models and their detail levels; the tool's header says how to run it.

| Folder | Author | Licence | Source |
|---|---|---|---|
| `quaternius/` | Quaternius ([quaternius.com](https://quaternius.com)) | CC0 (public domain; credit welcome, not required) | Ultimate Nature Pack, as GLB from [github.com/trebeljahr/quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase) (`public/glb/nature_pack`) |
| `zurich/` | Made here: `tools/zh2_flexity.py` (Blender), to the measurements of Alstom's Flexity Zürich data sheet | The repository's own | `flexity.glb` and `flexity.blend` (marked as an asset), Zürich's Flexity tram; not in `models.json`: the game reads its own form, `src/c9_zurich2_flexity.js`, which the same run writes |

Only models a stage uses belong here; keep each one small (a few thousand triangles at most before simplifying).
Models coloured by plain material colours work as they are. Models coloured by a texture atlas (KayKit, Kenney) need a
texture sampler in the tool first.

More models: `models/library/README.md` lists 524 free CC0 models (nature, street furniture, town houses, cars, boats,
animals) with preview sheets; `sh tools/fetch_models.sh` downloads them into `asset-candidates/` (gitignored). Copy the
ones a map uses from there into a folder here, list them in `models.json` and run the tool.

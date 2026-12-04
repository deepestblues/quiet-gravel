#!/bin/sh
# Downloads the free model library (524 CC0 models, ~70 MB) into asset-candidates/ (gitignored), from the same public
# GitHub repositories it first came from. models/library/README.md lists the packs, how well each fits the game and
# where it comes from; models/library/previews/ shows every model. Copy the ones a map uses into models/, list them in
# models/models.json and run tools/glb2qg.js (see its header).
#
#   sh tools/fetch_models.sh            (from the repo's root; needs git and network access to github.com)
#
# The library itself stays out of git: only the models a map uses go into models/.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
A="$ROOT/asset-candidates"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$A"
cd "$T"

echo "Quaternius (GLB mirror of the official packs, CC0)"
git clone -q --depth 1 --filter=blob:none --no-checkout https://github.com/trebeljahr/quaternius-showcase.git qs
QP="nature_pack simple_nature_pack street_pack animals_pack buildings_pack_2 buildings_pack_3 medieval_village_pack crops_pack ships_pack"
(cd qs && git sparse-checkout set --no-cone $(for p in $QP; do printf 'public/glb/%s/ ' "$p"; done) && git checkout -q)
for p in $QP; do mkdir -p "$A/quaternius/$p"; cp qs/public/glb/$p/*.glb "$A/quaternius/$p/"; done

echo "KayKit (official, CC0)"
for r in KayKit-City-Builder-Bits-1.0 KayKit-Medieval-Hexagon-Pack-1.0; do
  git clone -q --depth 1 --filter=blob:limit=5m https://github.com/KayKit-Game-Assets/$r.git
done
K=KayKit-City-Builder-Bits-1.0/addons/kaykit_city_builder_bits/Assets
mkdir -p "$A/kaykit/city_builder_bits"
cp $K/gltf/* "$A/kaykit/city_builder_bits/"
[ -f "$A/kaykit/city_builder_bits/citybits_texture.png" ] || cp $K/texture/citybits_texture.png "$A/kaykit/city_builder_bits/"
cp KayKit-City-Builder-Bits-1.0/LICENSE.txt "$A/kaykit/LICENSE_city_builder_bits.txt"
M=KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf
TEX=$(find KayKit-Medieval-Hexagon-Pack-1.0 -name hexagons_medieval.png | head -1)
mkdir -p "$A/kaykit/medieval_nature" "$A/kaykit/medieval_props"
for d in nature props; do
  cp $M/decoration/$d/* "$A/kaykit/medieval_$d/"
  [ -f "$A/kaykit/medieval_$d/hexagons_medieval.png" ] || cp "$TEX" "$A/kaykit/medieval_$d/"
done
cp KayKit-Medieval-Hexagon-Pack-1.0/LICENSE.txt "$A/kaykit/LICENSE_medieval_hexagon.txt"

echo "Kenney starter kits (official; models CC0)"
for r in Starter-Kit-Racing Starter-Kit-City-Builder; do git clone -q --depth 1 https://github.com/KenneyNL/$r.git; done
for k in racing_kit:Starter-Kit-Racing city_builder:Starter-Kit-City-Builder; do
  d=${k%%:*}; r=${k#*:}
  mkdir -p "$A/kenney/$d/Textures"
  cp $r/models/*.glb "$A/kenney/$d/"
  cp $r/models/Textures/*.png "$A/kenney/$d/Textures/"
done

echo "$(find "$A" -name '*.glb' -o -name '*.gltf' | wc -l) models in $A"

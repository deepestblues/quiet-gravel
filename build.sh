#!/bin/sh
cd "$(dirname "$0")"
{
  cat src/shell.html
  echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
  echo '<script>'
  [ -f voice/clips.js ] && cat voice/clips.js
  cat src/a_core.js src/b_stage.js src/c_world.js src/d_car.js src/d2_damage.js src/d3_cars.js src/e_render.js src/f_audio.js src/f2_music.js src/g0_stages.js src/g2_rivals.js src/g4_extras.js src/t_truck.js src/t_trail.js src/t_mode.js src/g_game.js
  echo '</script>'
} > quiet-gravel.html
# local test page with a real document wrapper
{ echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>'; cat quiet-gravel.html; echo '</body></html>'; } > test.html
wc -c quiet-gravel.html

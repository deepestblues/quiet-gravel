#!/bin/sh
cd "$(dirname "$0")"
{
  # the real recordings (sfx/, credits in sfx/CREDITS.md): the intro's engine and squeal, the crowd's cheers; built in as data URLs ahead of the page so the intro has them
  echo '<script>'; printf 'window.SFX = { engine: "data:audio/mpeg;base64,%s", squeal: "data:audio/mpeg;base64,%s", crowd: "data:audio/mpeg;base64,%s", piano: ["data:audio/mpeg;base64,%s", "data:audio/mpeg;base64,%s"] };\n' "$(base64 < sfx/engine.mp3 | tr -d '\n')" "$(base64 < sfx/squeal.mp3 | tr -d '\n')" "$(base64 < sfx/crowd.mp3 | tr -d '\n')" "$(base64 < sfx/piano.mp3 | tr -d '\n')" "$(base64 < sfx/piano2.mp3 | tr -d '\n')"
  # a jet's engine, when there is a recording of one (sfx/jet.mp3, credited in sfx/CREDITS.md): Carrier Run's jets play it (AU.jets); without it they are synthesised
  [ -f sfx/jet.mp3 ] && printf 'window.SFX.jet = "data:audio/mpeg;base64,%s";\n' "$(base64 < sfx/jet.mp3 | tr -d '\n')"
  echo '</script>'
  cat src/shell.html
  echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" integrity="sha512-dLxUelApnYxpLt6K2iomGngnHO83iUvZytA3YjDUCjT0HDOHKXnVYdf3hU4JjM8uEhxf9nD1/ey98U3t2vZ0qQ==" crossorigin="anonymous"></script>'
  echo '<script>'
  [ -f voice/clips.js ] && cat voice/clips.js
  cat src/a_core.js src/a2_tune.js src/a3_names.js src/b_stage.js src/c_world.js src/c2_landmarks.js src/c1_ice.js src/c3_florida.js src/c4_alpine.js src/c5_japan.js src/c6_ice.js src/c7_desert.js src/c8_zurich_data.js src/c8_zurich_3d.js src/c8_city.js src/c8_eth.js src/c8_zurich.js src/c9_zurich2_dem.js src/c9_zurich2_bld.js src/c9_zurich2_osm.js src/c9_zurich2_sv.js src/c9_zurich2.js src/d_car.js src/d2_damage.js src/d3_cars.js src/d3b_bodies.js src/g3_carlab.js src/e_render.js src/f_audio.js src/f2_music.js src/g0_stages.js src/g2_rivals.js src/g4_extras.js src/g5_settings.js src/g5n_menunav.js src/g6_carsel.js src/g7_multi.js src/g8_board.js src/g8a_account.js src/g9_campaign.js src/g9w_worldmap.js src/g9d_daily.js src/g9t_traffic.js src/g9r_replay.js src/g9r_light.js src/g9u_unlock.js src/g9x_tutorial.js src/g9f_freecam.js src/gl_lab.js src/m_models.js src/x_nitro.js src/x_models.js src/g_game.js
  echo '</script>'
} > quiet-gravel.html
# local test page with a real document wrapper
{ echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"></head><body>'; echo '<script>if (location.search.includes("mockroom")) document.write("<script src=\\"tools/room_mock.js\\"><\\/script>")</script>'; cat quiet-gravel.html; echo '</body></html>'; } > test.html
wc -c quiet-gravel.html

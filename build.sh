#!/bin/sh
cd "$(dirname "$0")"
{
  # the real recordings (sfx/, credits in sfx/CREDITS.md): the intro's engine and squeal, the crowd's cheers, the piano and
  # a jet's engine (Carrier Run's jets; without sfx/jet.mp3 they are synthesised). Links to the files, not the files: the
  # website serves sfx/*.mp3 at /sfx/ (tools/site.js), and the page stays small enough for search engines to read. Each
  # link carries its file's checksum (?v=), so browsers may keep them for good (server/_headers) and a new recording
  # gets a new link. Everything that plays them fetch()es the link when it needs it; the intro's two start loading here.
  v() { printf '/sfx/%s?v=%s' "$1" "$(cksum < "sfx/$1" | cut -d' ' -f1)"; }
  echo '<script>'; printf 'window.SFX = { engine: "%s", squeal: "%s", crowd: "%s", piano: ["%s", "%s"] };\n' "$(v engine.mp3)" "$(v squeal.mp3)" "$(v crowd.mp3)" "$(v piano.mp3)" "$(v piano2.mp3)"
  [ -f sfx/jet.mp3 ] && printf 'window.SFX.jet = "%s";\n' "$(v jet.mp3)"
  echo 'if (typeof fetch === "function") for (const u of [window.SFX.engine, window.SFX.squeal]) fetch(u).catch(() => { });'
  echo '</script>'
  cat src/shell.html
  echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" integrity="sha512-dLxUelApnYxpLt6K2iomGngnHO83iUvZytA3YjDUCjT0HDOHKXnVYdf3hU4JjM8uEhxf9nD1/ey98U3t2vZ0qQ==" crossorigin="anonymous"></script>'
  echo '<script>'
  [ -f voice/clips.js ] && cat voice/clips.js
  cat src/a_core.js src/a2_tune.js src/a3_names.js src/a4_unis.js src/b_stage.js src/c_world.js src/c2_landmarks.js src/c1_ice.js src/c3_florida.js src/c4_alpine.js src/c5_japan.js src/c6_ice.js src/c7_desert_models.js src/c7_desert.js src/c8_zurich_data.js src/c8_zurich_3d.js src/c8_city.js src/c8_eth.js src/c8_zurich_models.js src/c8_zurich.js src/c9_meltdown_models.js src/c9_meltdown.js src/c9_zurich2_dem.js src/c9_zurich2_bld.js src/c9_zurich2_city.js src/c9_zurich2_osm.js src/c9_zurich2_sv.js src/c9_zurich2_eth.js src/c9_zurich2_hb.js src/c9_zurich2_tram.js src/c9_zurich2_flexity.js src/c9_zurich2_central.js src/c9_zurich2_wall.js src/c9_zurich2_bridge.js src/c9_zurich2_quay.js src/c9_zurich2_talstation.js src/c9_zurich2.js src/d_car.js src/d2_damage.js src/d3_cars.js src/d3b_bodies.js src/g3_carlab.js src/e_render.js src/f_audio.js src/f2_music.js src/g0_stages.js src/g2_rivals.js src/g4_extras.js src/g5_settings.js src/g5n_menunav.js src/g6_carsel.js src/g7_multi.js src/g8_board.js src/g8a_account.js src/g8u_uni.js src/g8c_challenge.js src/g9_campaign.js src/g9p_devpaint.js src/g9w_worldmap.js src/g9d_daily.js src/g9t_traffic.js src/g9r_replay.js src/g9r_film.js src/g9r_light.js src/g9u_unlock.js src/g9x_tutorial.js src/g9f_freecam.js src/gl_lab.js src/m_models.js src/x_nitro.js src/x_models.js src/g_game.js
  echo '</script>'
} > quiet-gravel.html
# local test page with a real document wrapper
{ echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"></head><body>'; echo '<script>if (location.search.includes("mockroom")) document.write("<script src=\\"tools/room_mock.js\\"><\\/script>")</script>'; cat quiet-gravel.html; echo '</body></html>'; } > test.html
wc -c quiet-gravel.html

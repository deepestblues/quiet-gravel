# Recorded sounds

Converted to mono 44.1 kHz MP3 with ffmpeg; `build.sh` builds them into the page as `window.SFX`. The game credits them in Settings.

- `squeal.mp3` (intro): "Car tire squeal skid loop" by audible-edge (Tom Haigh), submitted by qubodup. CC-BY 3.0 (credit required).
  https://opengameart.org/content/car-tire-squeal-skid-loop (original: tires_squal_loop.wav, 3 s, 96 kHz)
- `engine.mp3` (intro): "motor v8 plymouth barracuda encendido acelerada marcha" by karlosdearma, Pixabay (Pixabay
  Content License), file 243224. Cut to 8.55-12.40 s of the original (idle into the rev burst and off) at 96 kbps, so it
  plays in time with the intro's animation.
- `crowd.mp3` (crowd cheers and the crowd bed in the game): "crowd cheering" by voicebosch, Pixabay (Pixabay Content
  License), file 198411. Three cheers cut from the original (3.5-12.5, 18.0-24.0 and 29.0-42.5 s) with short fades,
  back to back with 0.25 s of silence between, at 64 kbps; `CROWD_TAKES` in `src/f_audio.js` says where each sits.
- `piano.mp3` (the Piano music style, looped): "A melody so beautiful it doesn't feel real" by Lisztopher, YouTube
  (https://www.youtube.com/watch?v=hmrt-cHLIW8). Silence trimmed at both ends, loudness-normalised to -20 LUFS, a 0.4 s
  fade in and a 2.5 s fade out, 64 kbps mono (as loud on both speakers as the stereo original). Used in a non-commercial game at Hanno's request; no licence obtained.

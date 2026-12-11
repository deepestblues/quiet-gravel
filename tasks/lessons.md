# Lessons

- Maps must be dense and lived-in: fill the ~40 m the camera sees on both sides; no long open ground or pure-water stretches (keep land on at least one side). (Hanno, 2026-11-29)
- Don't run `node tools/lab_guard.js` (or the physics tests) locally unless the change touches the lab (`gl_lab.js`, `src/x_*.js`) or physics (`d_car`, `d3_cars` stats, physics/car tunables); CI runs them on every pull request anyway. (Hanno, 2026-12-01)
- Merge with `gh pr merge <n> --merge --admin` only, never `--delete-branch`: branches stay on GitHub, they do no harm. (Hanno, 2026-12-04)
- Don't reset a stage's records (`RECORD_VERSIONS`) for small changes to how it drives (a surface through a tunnel, a smoother crest): only for a real layout change or scenery on the leaders' lines, and ask when in doubt. (Hanno, 2026-12-07)
- The Zürich map (zurich2) is Zürich 1:1: never move, fill, cut or remove real things (ramps, buildings, trees, bridges) to fit a route. Change only what is asked; a new feature that isn't real (a jump, a spiral) is a temporary structure on top, e.g. a sand pile on a construction site. (Hanno, 2026-12-11)

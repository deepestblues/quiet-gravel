# Lessons

- Maps must be dense and lived-in: fill the ~40 m the camera sees on both sides; no long open ground or pure-water stretches (keep land on at least one side). (Hanno, 2026-11-29)
- Don't run `node tools/lab_guard.js` (or the physics tests) locally unless the change touches the lab (`gl_lab.js`, `src/x_*.js`) or physics (`d_car`, `d3_cars` stats, physics/car tunables); CI runs them on every pull request anyway. (Hanno, 2026-12-01)
- Merge with `gh pr merge <n> --merge --admin` only, never `--delete-branch`: branches stay on GitHub, they do no harm. (Hanno, 2026-12-04)
- Don't reset a stage's records (`RECORD_VERSIONS`) for small changes to how it drives (a surface through a tunnel, a smoother crest): only for a real layout change or scenery on the leaders' lines, and ask when in doubt. (Hanno, 2026-12-07)
- On Zürich, check jump distance and the whole landing at race speed. Sweep tyre load off the centreline too, especially on Zähringerstrasse after the Mühlegasse hairpin. A centreline finish can miss repeated hops. (Hanno, 2026-12-17)
- Use solid, extruded letters with counters, sidewalls and brackets for the Coop roof signs. Check both from street level and the racing camera. Verify tyre contact across the entire course including Central’s inside cuts and platform edges, not just the scripted line. (Hanno, 2026-12-17)
- Inspect Zürich at full driving-camera scale before calling it polished. Check for stepped kerbs, clipped crossings, tiles intruding into the lane, stray colliders and abrupt material changes at the joins. Test with a saved ghost. (Hanno, 2026-12-17)
- Review the whole driving-camera frame on Zürich. Follow the verges, lawns, paths and parking areas through each turn. A clean centreline still fails if the scenery ends in a diagonal cut or a paving patch covers a crossing. (Hanno, 2026-12-18)

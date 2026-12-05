# Building and contributing

## Build and run

The game is the `src/` files concatenated into one page; there is nothing to install for it.

```sh
sh build.sh                  # writes quiet-gravel.html (the game) and test.html (the same, with a page wrapper)
python3 -m http.server 8766  # then open http://localhost:8766/test.html
```

The website (the game, online race rooms and leaderboards on a Cloudflare Worker) lives in `server/`:

```sh
cd server && npm install && npm run dev   # http://127.0.0.1:8787
```

See [`server/README.md`](server/README.md). Every merge to `main` deploys it.

## Tests

CI runs the build and the physics checks on every pull request:

```sh
node tools/physics_test.js    # rally handling
node tools/cuneo_identity.js  # the Cuneo, the reference car, must drive exactly as it always has
node tools/car_lab.js cuneo   # measured numbers per car
node tools/lab_guard.js       # the lab and its experiments leave the normal game unchanged
```

The browser tools (`tools/autodrive.js`, `jump_trial.js`, `bench.js` and others) are pasted into the page's console;
`CLAUDE.md` says which to run for which kind of change.

## Contributing

`main` is protected. Make a branch named `<your-name>/<topic>`, commit there, push it and open a pull request
(`gh pr create`) with the template filled in: one feature per pull request, built with `sh build.sh` and played in the
browser. A pull request can be merged once its tests pass (changes to the workflows, tools, `build.sh`, the physics,
`server/package.json`, its lockfile, `server/stages.js` or `server/wrangler.jsonc` also need Hanno's approval,
`.github/CODEOWNERS`); the merge deploys the
site, which is live with players on it. `CLAUDE.md` holds the source map and the rules learned
the hard way.

The README's banner is drawn by `tools/banner.py` (`python3 tools/banner.py`; needs `rsvg-convert` from Homebrew's
librsvg).

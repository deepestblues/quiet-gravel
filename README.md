<img src="docs/banner.jpg" alt="Quiet Rally: the rally car drifting a gravel corner, seen from above" width="100%">

A slow rally, seen from above. Quiet Gravel is a stylised low-poly, top-down rally game that runs in the browser:
25 stages across six seasons, from olive terraces and blind crests to a frozen lake that breaks up behind you, a
helicopter drop onto an alpine ski-flying hill, trams on Zürich's Rämistrasse and a jump over an airliner in the
Dakar dunes. Six cars, a co-driver calling the pace notes, ghosts, online races and leaderboards. It is one HTML file
built with three.js.

**Play it: [rally.fstudents.workers.dev](https://rally.fstudents.workers.dev)**

| | |
|---|---|
| ![Rämistrasse: a VBZ tram coming the other way](docs/screens/raemistrasse-tram.jpg) | ![Dakar Dunes: the jump over the buried airliner](docs/screens/dakar-dunes-airliner-jump.jpg) |
| ![The campaign: an island per season, a medal per stage](docs/screens/campaign-world-map.jpg) | ![The results screen: gold on Rämistrasse wins the ETH paint](docs/screens/results-new-paint.jpg) |

## How to play

The **campaign** takes you through the seasons in order: bronze on a stage opens the next one, bronze on a few of them
wins a new car, and gold on a stage with a look of its own wins a paint job. **Multiplayer** races friends in a
room (send them the invite link; every car and paint is open there), **Daily** is one generated stage a day, the
same for everyone, and **Traffic** is a four-lane highway full of traffic against the clock (2 minutes unless you set
it): weave through it, one way or both ways, alone or with a room, and see how far you get.

| Keys | |
|---|---|
| W A S D or the arrow keys | drive |
| Space | handbrake |
| T | back on the road |
| R | restart the stage |
| Enter | start |
| C | garage (cars and paints) |
| O | settings (physics, camera, sound, graphics, keys, presets) |
| G · P · M | ghost · photo mode · sound |
| Esc | pause |

Every key can be rebound in Settings → Controls. A gamepad works too.

**On a phone or tablet**, turn it sideways: the left thumb steers (a floating pad, or the arrow buttons), the right
thumb has gas, brake and the handbrake. Pressing low on gas or brake gives part throttle or part brake.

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
```

The browser tools (`tools/autodrive.js`, `jump_trial.js`, `bench.js` and others) are pasted into the page's console;
`CLAUDE.md` says which to run for which kind of change.

## Contributing

`main` is protected. Make a branch named `<your-name>/<topic>`, commit there, push it and open a pull request
(`gh pr create`) with the template filled in: one feature per pull request, built with `sh build.sh` and played in the
browser. Hanno reviews and merges; the merge deploys the site. `CLAUDE.md` holds the source map and the rules learned
the hard way.

## Credits

- [three.js](https://threejs.org) r128 (MIT).
- Rämistrasse's streets, buildings and tram tracks: map data © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors, under the Open Database License (ODbL).
- Rämistrasse's 3D buildings: © Stadt Zürich, Open Government Data.
- Sounds: tyre squeal "Car tire squeal skid loop" by audible-edge (Tom Haigh), CC-BY 3.0, via
  [OpenGameArt](https://opengameart.org/content/car-tire-squeal-skid-loop); V8 engine by karlosdearma and crowd cheering
  by voicebosch, via Pixabay (Pixabay Content License).
- Music: the Piano style plays "A melody so beautiful it doesn't feel real" by Lisztopher (YouTube). Details in [`sfx/CREDITS.md`](sfx/CREDITS.md).
- Fonts: Jost and DM Mono, via Google Fonts.

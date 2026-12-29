# Architecture

```
forge/  Blood + Bloodshot  ->  web/assets/*.glb
sim/    Blood              ->  web/assets/dread.wasm
web/src/sim.js             wraps the module; also runs in Node for tests and bots
web/src/main.js            the frame loop: input -> step -> drain -> draw -> interface
web/src/gpu.js             uploads instances and draws them
web/src/ui.js              every screen, from the module's catalog
web/src/audio.js           watches the game and passes it to the audio thread; see sound.md
web/src/hud.js             what is on the glass during a run
web/src/stage.js           the models that stand on the menu pages
web/src/sigils.js          every icon, drawn from paths; etchings.js has the Refuge and small ornaments
```

The module never calls out. Each frame the host steps it, reads what happened from its outboxes, and asks it to fill a buffer with everything visible. That is why the same file runs in the browser, in tests and under the bots, and why the same seed and inputs always give the same run.

Inside `sim/`:

- `world/`: noise, terrain, places. Height is a function of position, baked into tiles around the player.
- `content/`: data only. Regions, creatures, abilities, fusions, stats, boons.
- `engine/`: state, the spatial grid, drawing.
- `game/`: combat, abilities, the horde, colossi, the player, the director, progression.

Abilities are rows that pick one of eleven behaviours. A fusion is a row whose behaviour also triggers another row, which is how a lightning strike comes to leave a tornado.

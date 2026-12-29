# Performance

The target is 60 frames a second at 1920 × 1080 on high, on an Apple M5 Max, with about 20,000 alive. A frame at that rate has 16.7 ms.

## What a frame costs

Held to 60 frames a second on high, in the real game, with the horde packed around the player:

| Alive | Middle frame | 95th in 100 | Later than 20 ms | Simulation | Submission |
|---|---|---|---|---|---|
| 10,000 | 16.7 ms | 17.3 ms | none | 1.5 ms | 1.7 ms |
| 24,576 | 16.8 ms | 21.5 ms | 6.9% | 3.0 ms | 2.4 ms |

24,576 is the most the simulation holds one by one. Run it with `VSYNC=1 node tools/bench.mjs high 10000,20000`. `bench-60hz.json` and `bench.json` are from an older renderer.

The machine was busy with other work the whole time, on the processor and on the graphics chip, so these are pessimistic. For the same reason the next table holds one crowd still, draws it again and again at each quality in turns, and gives the shortest time: 1920 × 1080, 24,576 alive, `node tools/still.mjs`.

| Quality | Whole frame | Main pass | Sun map | Triangles | Drawn |
|---|---|---|---|---|---|
| Low | 2.6 ms | 1.8 ms | 0.6 ms | 11.6 M | 45,000 |
| Medium | 6.2 ms | 3.2 ms | 1.4 ms | 13.3 M | 51,000 |
| High | 7.8 ms | 4.8 ms | 1.1 ms | 16.7 M | 54,000 |
| Ultra | 12.1 ms | 7.8 ms | 1.8 ms | 20.2 M | 55,000 |

**Not measured:** a quiet machine, any other graphics chip, and any browser but Chrome.

### Close detail has a budget

The horde used to straggle, with about a hundred creatures within twenty metres. Now it packs in and there are about three thousand, and the distances that suited the first put 25 million triangles in a frame on high and 49 on ultra. So each quality has a number of triangles to spend on creatures nearer than the coarsest detail, `near` in `web/src/gpu.js`, and the distance closes in until they fit. Timed in turns on one frozen crowd, without it and with it:

| Quality | Whole frame without | With | Main pass without | With |
|---|---|---|---|---|
| High | 14.0 ms | 8.8 ms | 9.4 ms | 4.1 ms |
| Ultra | 38.1 ms | 22.7 ms | 28.4 ms | 12.8 ms |

Heroes, colossi and scenery are left out of it.

## Quality levels

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Pixels, samples | 0.7 of each side, 1 | 0.85 of each side, 1 | full, 4 | full, 4 |
| Never more pixels than | 1.05 M | 2 M | 3.7 M | 8.3 M |
| Edges | smoothed afterwards | smoothed afterwards | multisampled | multisampled |
| Sun map, reads per pixel | 1536, 4 | 2048, 8 | 3072, 12 | 4096, 16 |
| Wide sun map | none | 220 m | 300 m | 360 m |
| Grass | painted on the ground | to 38 m | to 62 m | to 84 m |
| Contact shade and lit haze | none | yes | yes | yes |
| Mirror in water | none | none | half size | three quarters |
| Detail changes | at once | at once | cross-faded | cross-faded |

## Where the time goes

- The solid mesh shader must never `discard`. On a tile-based GPU one `discard` anywhere in it turns hidden-surface removal off, and every creature behind the front rank is shaded for nothing. Things that need holes or a see-through body are drawn by `fsGhost`, last.
- Shadows blur by a fixed disc of soft reads, wider and from a coarser copy of the map the farther the caster is. Past 46 m, on faces turned from the sun and on low, one width does for everything.
- A level is a budget of pixels, not only a share of the screen, so 4K and Retina screens cost what the level promises. At 1080p nothing is held back.
- The near sun map uses each caster's own level of detail, and colossi their finest. From a coarser model the sunlit side of a house or a colossus falls into its own shadow.
- The wide sun map holds scenery only and is redrawn every third frame. The simulation keeps scenery in the list while its shadow is in view, not only itself.
- Whatever is changing detail or drawn see-through has left the ordinary lists. `lifted` draws it into the wide sun map and the mirror, or its shadow and reflection would blink out.
- See-through things are drawn far to near, each finished before the next. They come after the haze and so work out their own.
- Hill shadows follow the sun a strip of sixteen rows a frame, the whole map twice a second. A sun that leaps gets a new map at once.
- The mirror is drawn only when open water is in view with no hill in front of it, and leaves out creatures at the coarsest detail.
- Solid things are drawn near detail first, then grass, then ground, then sky. Apple's GPUs do not care; the ones that shade in the order given do.
- Pipelines are kept once made, and on auto the next level down is compiled in the background, so stepping down in the middle of a fight compiles nothing.
- Behind a pause menu the picture is drawn once in twelve frames.
- Grass is never stored. Patches in view are chosen on the CPU, blades grow from a hash in the vertex shader and are lit there, and triangles of a blade share their corners.
- A vertex is 20 bytes: position in the mesh's own box (3 × 16 bits), limb and material (16), a folded normal (2 × 16), colour (4 × 8) and pivot (3 × 10). The four packs are 11.9 MB together, from 23.4. Older 40-byte packs still load; they are converted on arrival.
- Creatures live in parallel arrays. A counting-sort grid is rebuilt each step, so neighbours cost a cell lookup.
- Near creatures steer and separate every step. Farther ones take turns. Armies beyond that are a position, a count and a speed.
- The simulation sorts what is visible into 294 mesh and detail bins, so a frame is under 140 draws whatever the size of the crowd.
- Legs move in the vertex shader. No skeleton is uploaded.
- Damage per step and triggered casts have budgets, so a chain reaction spreads over frames.
- Particles are a birth time and a velocity. The shader works out the rest.

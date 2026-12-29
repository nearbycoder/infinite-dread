# Performance

The target is 60 frames a second at 1920 × 1080 on high, on an Apple M5 Max, with about 20,000 alive. A frame at that rate has 16.7 ms.

## What the renderer costs

The machine these were taken on was busy with other work, so frame times on it say more about the neighbours than about the game. Instead the renderer before this rewrite and the one after it drew the same frozen crowd in turns, a few frames each, and the shortest time of each pass is the one shown: the one nobody interrupted. 1920 × 1080, 19,600 alive.

| Quality | Main pass before | Main pass now | Sun map | Triangles | Instances |
|---|---|---|---|---|---|
| Low | 1.01 ms | 0.87 ms | 0.05 ms | 1.6 M | 7,400 |
| Medium | 1.59 ms | 1.31 ms | 0.14 ms | 2.9 M | 13,400 |
| High | 2.79 ms | 2.25 ms | 0.29 ms | 4.5 M | 20,800 |
| Ultra | 3.76 ms | 3.27 ms | 0.52 ms | 7.0 M | 30,900 |

A second round, timed the same way against the build above:

| Quality | Whole frame before | Now | Main pass before | Now |
|---|---|---|---|---|
| Low | 1.24 ms | 1.06 ms | 0.98 ms | 0.84 ms |
| Medium | 2.30 ms | 2.09 ms | 1.37 ms | 1.32 ms |
| High | 3.93 ms | 3.40 ms | 2.34 ms | 2.25 ms |

Most of what high gained is the softened copies of the sun map, now read four texels at a time (0.5 ms). Beside a lake with 11,800 alive the mirror went from 1.09 to about 0.20 ms. Redrawing the hills' shadows went from 0.15 ms in one frame of 24 to 0.03 ms in every frame.

With 3,000 alive on high, the main pass went from 1.91 to 1.61 ms in the Hollowwood and from 1.37 to 1.11 ms in open meadow. The meadow frame as a whole went from 1.96 to 2.37 ms: the wide sun map, its softened copies and the exposure meter are extra passes.

Uncapped in the real game with 20,000 alive on high, the median frame was 3.7 ms (3.8 before), the simulation 1.4 ms and submission 1.8 ms.

**Not measured:** the held-to-60 run, `VSYNC=1 node tools/bench.mjs high 10000,20000`. With this much else running it cannot draw enough frames for a GPU time, and neither can the old renderer. Low has not been tried on a real integrated GPU. `bench-60hz.json` and `bench.json` are from the renderer before this one.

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

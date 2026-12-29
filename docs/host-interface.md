# Host interface

`sim/api.blood` exports these. `web/src/sim.js` is the reference host and names every offset (`H`), verb (`DO`) and mode (`MODE`).

Slices cross as a pointer and a length. Allocate them with `blood_alloc(bytes, align)`. Memory can grow in any call, so make typed-array views after the call, not before. `dr_open` returns a 64-bit handle, a BigInt in JavaScript.

| Export | |
|---|---|
| `dr_root` | Interface version. Refuse to run if it is not the one you know. |
| `dr_open`, `dr_close` | Start and end a world: seed, hero, mode, Refuge level |
| `dr_overview`, `dr_tile`, `dr_scatter` | Terrain for the whole world, missing tiles near the player, scenery |
| `dr_step` | Advance: seconds, move x/z, aim x/z, buttons (1 jump, 2 dash, 4 glide, 8 manual aim). Does nothing while a choice is open. |
| `dr_draw` | Takes 32 floats of view, fills instances and draw bins |
| `dr_decals` | Ground effects, 8 floats each |
| `dr_drain` | Outboxes: 0 bursts, 1 arcs, 2 lights, 3 damage numbers, 4 notes, 5 timeline |
| `dr_sfx` | How often each of 24 sounds was asked for since the last call |
| `dr_hud` | Everything the interface shows |
| `dr_places`, `dr_radar` | Map pins and minimap dots |
| `dr_do` | Menu verbs, sandbox and development commands |
| `dr_catalog` | All names, lines and prices as JSON |

An instance is 12 floats: `x y z yaw | scale phase flash rise | tint tint-amount pitch motion`. Tint amount 1 is pure light and -1 is a black hole.

A note is `code, a, b`: 2 fusion made, 3 colossus wakes, 4 colossus falls, 5 and 6 event starts and ends, 7 region entered, 9 place found, 10 place used, 11 chest reward, 12 boon triggered.

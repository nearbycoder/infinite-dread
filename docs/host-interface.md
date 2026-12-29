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
| `dr_decals` | Ground effects, 8 floats each (below) |
| `dr_drain` | Outboxes: 0 bursts, 1 arcs, 2 lights, 3 damage numbers, 4 notes, 5 timeline |
| `dr_sfx` | How often each of 32 sounds was asked for since the last call. 24 is a landing (or ice breaking), 25 a footstep. |
| `dr_hud` | Everything the interface shows. 182 to 185 are for the camera and the clock and are spent by reading them: push x/z, jolt (seconds of stillness), punch (zoom). 186 is how bright your own magic may be, 187 glory, 188 the streak, 189 to 191 a colossus climbing out of the ground: how far, and where. |
| `dr_places`, `dr_radar` | Map pins and minimap dots |
| `dr_do` | Menu verbs, sandbox and development commands |
| `dr_catalog` | All names, lines and prices as JSON |

`dr_do` verb 5 with a negative amount takes an ability away. Verb 14 moves the hero to `(x + 2048) * 4096 + (z + 2048)`.

An instance is 12 floats: `x y z yaw | scale phase flash rise | tint tint-amount pitch motion`.

- **flash**: 0 to 1 lights the edges, above 1 is the hero hurt, below 0 is how far gone a dead body is.
- **rise**: below 0 is still under the ground, 0 to 1 a squash, 2 to 3 a stretch.
- **tint amount**: up to 0.9 is paint. 1 is pure light, 0.99 a blade, 0.97 a funnel, 0.96 the hero's echo after a dash (the last three are drawn see-through). -1 is a black hole.
- **pitch** also carries the roll: `pitch + 10 * round(roll * 100)`.

A burst is 16 floats: `x y z count | kind tint spread size | life up wind-x wind-z | wide round out spare`. Kinds: 0 glow, 1 spark, 2 smoke, 3 ember, 4 chunk, 5 flame, 6 flare, 7 cut, 8 leaf, 9 mote, 10 streak pulled inwards, 11 pillar, 12 spike, 13 droplet, 14 spore. Tints 0 to 7 are the schools, 8 an enemy, 9 gold, 10 white, 11 healing, 12 experience, 13 dust, and above that what a creature is made of. One step asks for at most 900 particles; tints 8 to 12 keep a share that your own magic cannot use up.

An arc is 12 floats: `x y z width | x y z kind | tint life seed 0`. Kinds: 0 lightning, 1 beam, 2 tether, 3 a streak that tapers.

A decal is 8 floats: `x z radius kind | tint progress seed strength`. Kinds: 0 nova, 1 pool, 2 swirl, 3 own mark, 4 enemy warning, 5 scorch, 6 aura, 7 place, 8 beam, 9 shock ring, 10 sigil, 11 broken ground, 12 the hero's ring.

A note is `code, a, b`: 2 fusion made, 3 colossus wakes, 4 colossus falls, 5 and 6 event starts and ends, 7 region entered, 9 place found, 10 place used, 11 chest reward, 12 boon triggered.

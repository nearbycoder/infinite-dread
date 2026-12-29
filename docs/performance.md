# Performance

Measured in the real game in headless Chrome, 1920 × 1080, high quality, Apple M5 Max, with other work running on the machine. `bench-60hz.json` and `bench.json` hold the numbers.

Held to 60 frames a second (`VSYNC=1 node tools/bench.mjs high 5000,10000,20000`):

| Alive | Instances drawn | Simulation p50 / p95 | GPU p50 / p95 | Frames over 20 ms |
|---|---|---|---|---|
| 5,000 | 11,696 | 0.3 / 0.4 ms | 6.2 / 11.0 ms | none |
| 11,442 | 22,567 | 0.8 / 1.0 ms | 7.1 / 10.1 ms | none |
| 23,050 | 34,747 | 1.5 / 2.0 ms | 9.1 / 11.1 ms | none |

The GPU lowers its clock when it is held to 60, so those times overstate the cost. Uncapped, the median frame with 23,720 alive took 2.7 ms and the 95th percentile 21.6 ms. Most of the slow frames wait in submission for the GPU to catch up.

## Where the time goes

- Creatures live in parallel arrays. A counting-sort grid is rebuilt each step, so neighbours cost a cell lookup.
- Near creatures steer and separate every step. Farther ones take turns. Armies beyond that are a position, a count and a speed.
- The simulation sorts what is visible into 294 mesh and detail bins, so the renderer makes under 100 draws whatever the crowd.
- Legs move in the vertex shader. No skeleton is uploaded.
- Damage per step and triggered casts have budgets, so a chain reaction spreads over frames.
- Particles are a birth time and a velocity. The shader works out the rest.

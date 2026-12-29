# Adding content

**A creature.** Model it in `forge/creatures.blood` from the kit's parts and tag each part with how it moves. Add its row to `sim/content/creatures.blood` and its id to a region's `foes`. Creature ids are also mesh ids, so add before the colossi and shift the ids above it.

**An ability.** Add a row to `ABILITY` in `sim/content/abilities.blood`, with a name and a line. Run `node bench/abilities.mjs`. A base ability should land between half and one and a half times the median.

**A fusion.** Add the result as an ability and the recipe to `FUSION`. `blood test` checks that recipes are unique and point upward. Give it something its parents could not do.

**A region.** Add a row to `REGION`, a palette to `web/src/env.js` and its music to `SONG` in `web/src/audio/songs.js` (see [sound](sound.md)). Its footsteps and weather are in `web/src/audio/fx.js`.

After any of these: `tools/build-sim.sh`, `npm test`, `node bench/bot.mjs 16 8`. Most bots should reach minute ten, and few should be bored there.

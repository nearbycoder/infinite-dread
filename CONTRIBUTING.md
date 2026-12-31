# Contributing

1. `npm test` needs only Node. Changing the simulation needs Blood 0.0.28, plus clang and `wasm-ld` that can target wasm32. `tools/env.sh` shows the paths it expects and the variables that override them.
2. If you change `sim/`, commit the rebuilt `web/assets/dread.wasm` too. The game and tests run the committed file.
3. If you change numbers, put the bot results from before and after in your description.
4. If you change drawing, include a picture and `node tools/bench.mjs` results.
5. Everything must be yours to give under the MIT licence: no characters, names, models, sounds or text from other games.

Words in the game are short and dry. The narrator is tired, not cruel.

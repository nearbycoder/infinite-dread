# Sound

Everything is synthesised in the browser when the game starts. Nothing is recorded, downloaded or borrowed.

```
web/src/audio.js            what the game talks to; sends one short row of numbers a frame
web/src/audio/bake.js       a worker that draws every instrument once
web/src/audio/bank.js       the instruments: strings, choirs, horns, bells, drums
web/src/audio/noises.js     the effects: gems, blows, spells, weather
web/src/audio/songs.js      the music as written: the theme, ten regions, eight colossi
web/src/audio/score.js      the conductor: who plays which part, bar by bar
web/src/audio/fx.js         the foley artist: what is worth hearing, where, and in which key
web/src/audio/engine.js     voices, buses, reverb, ducking, limiter
web/src/audio/worklet.js    runs the last four on the audio thread, in a single node
```

**One node.** The page makes one `AudioWorkletNode` and never another, so nothing can leak in a long run. There are 64 voices. When they run out, the least important and quietest one fades over a few milliseconds. It always runs at 48 kHz, whatever the headphones do; the browser converts.

**The theme.** Each leap is a step wider than the last, a fifth, a sixth, a seventh, an octave, and then it sighs down. Every region bends it to its own scale and has a melody of its own beside it. When a colossus falls, or the night is won, the last step resolves the other way.

**Danger.** There are five levels. Parts join at once and leave slowly, always on a bar line. `NEED` in `songs.js` says which part waits for which level in which passage. Killing fast counts as danger as much as being surrounded does.

**Crowds.** Up to about a hundred deaths a second are heard one by one. Above that they fuse into a moving roar, with accents that fall on the music's own beats. Gems, wounds and warnings sit where the roar is thin, and grow with it.

**Where things are.** `near` and `hits` in `audio.js` read the simulation's particle bursts (16 numbers each) and damage numbers (6 each) by position. If either layout changes, `tests/audio.test.mjs` says so.

## Changing it

A region's music is one entry in `SONG`: key, tempo, metre, who leads, a tune of eight bars with its chords, and patterns for the strings and drums. `tests/audio.test.mjs` checks that it adds up. To judge it without ears, or before trusting them:

```sh
node tools/listen.mjs .work/audio music:4 cue:fusion fx:gem horde:0   # WAV files, spectrograms and loudness
JOBS=4 node tools/listen.mjs .work/audio all-cues all-fx all-mass    # everything, four at a time
IN=node node tools/listen.mjs .work/audio run:9:30                   # the real simulation, half a minute up to minute nine
```

Aim for about -16 LUFS in heavy fighting and true peaks under -1 dB.

# What is done and what is not

The design asks for a very large game. This is its first milestone: one complete loop, tuned until the power curve worked, on an engine that carries the target crowd.

| | Long-term target | Now |
|---|---|---|
| Regions | 12 | 10, in one seamless 4 km world |
| Creatures | 150 | 26, plus elites and champions |
| Colossi | 30 | 8 |
| Characters | 30 | 8 |
| Abilities | 200 | 54: 32 base, 18 fusions, 4 final fusions |
| Fusions | 300 | 22 |
| Upgrades | 1,000 | 22 stats in several rarities, 18 rule-changing boons |
| World events | 50 | 6 |
| Achievements | 250 | 24 |
| Modes | 10 | 6 |
| Equipment | 500 | none |
| Dungeons | 100 | none; rifts and lairs in the open world only |
| Music | 30 tracks | a title, ten regions, eight colossi and two endings on one theme, played live and adapting to danger |
| Visible crowd | 10,000 | reached; see [performance](performance.md) |
| Simulated crowd | 100,000 | not reached: 24,576 as individuals, the rest as marching groups |

Not started: equipment and its rarities, dungeons, prestige beyond the Refuge, quests, cloud saves, co-op, screen reader support for the fight itself. Key binding, text size, contrast, danger circles in a second colour, shake and reduced motion are in, and every menu works by keyboard or controller.

## Tested, and not

Everything was tested in Chrome on one Apple M5 Max. Touch and controller input were tested with simulated events, not real devices. Safari, Firefox, Windows, phones and slower graphics chips have not been tried. Quality drops by itself when the frame rate does, but nobody has seen how far down that reaches.

The sound was tuned from loudness meters, spectrograms and masking tests, not by ear. It needs people to listen to it. Whether slow machines drop out has not been tested.

Balance was tuned with bots that step out of danger circles and pick upgrades sensibly. It needs people.

// What is played: the theme, a tune for every region, their harmony, and who plays what. All of it was written for this game.
// Pitches are semitones above the region's home note. Lengths are sixteenths of a bar and bend to fit other metres.

/** Chords by scale degree, spelled from the home note. */
export const CHORD = {
  i: [0, 3, 7], I: [0, 4, 7], i9: [0, 3, 7, 14], I9: [0, 4, 7, 14], sus: [0, 5, 7], sus2: [0, 2, 7], bII: [1, 5, 8], II: [2, 6, 9], ii: [2, 5, 9], iio: [2, 5, 8], III: [3, 7, 10], iii: [3, 6, 10], iv: [5, 8, 12], IV: [5, 9, 12], v: [7, 10, 14], V: [7, 11, 14], Vs: [7, 12, 14], V7: [7, 11, 14, 17],
  VI: [8, 12, 15], VIM: [8, 12, 15, 19], VII: [10, 14, 17], vii: [10, 13, 17], d4: [6, 9, 12, 15], sharp: [6, 9, 13], six: [9, 13, 16], vi: [9, 12, 16], five: [0, 7, 12], cl: [0, 1, 7],
}
/**
 * The Dread's own theme. Each time it speaks it leaps a little further from home (a fifth, a sixth,
 * a seventh, an octave), and each time it sighs back down by a step.
 */
export const THEME = [[0, 6], [7, 2], [6, 8], [7, 4], [3, 4], [2, 8], [0, 6], [8, 2], [7, 8], [5, 4], [3, 4], [2, 8], [0, 6], [10, 2], [8, 8], [7, 4], [5, 4], [7, 8], [0, 6], [12, 2], [11, 8], [8, 4], [7, 4], [0, 8]]
const THEME_A = 'i,d4/0 i/7,V VI VII iv III bII,V V,i'
/** The answer: long lines from above, for choir and strings. */
export const BRIDGE = [[15, 12], [14, 4], [12, 8], [10, 8], [8, 12], [10, 4], [7, 16], [8, 12], [7, 4], [5, 8], [8, 8], [7, 8], [9, 4], [11, 4], [12, 16]]
const BRIDGE_A = 'III VI iv v/10 bII iv V VI'
/** The same leaps with the sigh healed: every one of them keeps rising. Kept for winning. */
export const HEALED = [[0, 6], [7, 2], [9, 8], [7, 4], [5, 4], [4, 8], [0, 6], [9, 2], [11, 8], [12, 12], [7, 4], [12, 6], [14, 2], [16, 8], [17, 4], [16, 4], [14, 8], [12, 6], [19, 2], [17, 8], [16, 16]]

// Tables of who may play in each kind of passage: the lowest danger (0..5) at which a part joins, '-' for never.
//                 drone pad choir arp ostinato high bass drums tick metal brass lead double counter sub
export const NEED = {
  intro: /*   */ '0 0 3 0 4 - 4 3 5 - - 0 - - 3', groove: /*  */ '1 1 5 1 1 4 1 1 2 3 4 - - - 2', tune: /*    */ '1 0 4 1 1 5 1 1 2 4 5 0 4 - 2', theme: /*   */ '0 0 3 2 1 4 1 1 2 3 4 0 3 5 2',
  bridge: /*  */ '1 0 2 0 3 4 2 2 3 - 5 0 2 4 2', break: /*   */ '0 0 1 0 - - - 4 - - - 0 - 3 4', build: /*   */ '0 1 3 2 1 2 1 1 1 3 4 - - - 1', climax: /*  */ '0 0 2 3 1 3 1 1 2 3 3 0 2 3 1',
  solo: /*    */ '0 0 4 0 2 - 2 1 2 - - 0 - 4 3', hunt: /*    */ '0 1 2 - 0 2 0 0 0 1 0 0 1 3 0', toll: /*    */ '0 0 0 - 1 3 1 0 2 2 1 0 1 1 0', dread: /*   */ '0 0 0 3 - - - 0 - 3 2 0 - - 0', turn: /*    */ '0 0 3 - 2 - 1 1 1 - 4 - - - 1',
}
export const PARTS = 'drone pad choir arp ost high bass drum tick metal brass lead dbl ctr sub'.split(' ')

// Drum writing: one row per voice, one variant per level of danger. X loud, x firm, o soft, comma barely there.
const drums = (o) => o
/**
 * A region: home note, tempo, steps in a bar and where its beats fall. `tune` is its own melody; `bend` retunes
 * the theme and bridge to its mode. Figures read a chord from the bottom: 0 root, 1 third, 2 fifth, 3 the octave and so on.
 */
export const SONG = [
  { // The Forgotten Kingdom: bells nobody pulls, a horn that remembers the war
    key: 38, bpm: 92, steps: 16, beat: 4, hall: [3.4, .4], lead: 'horn', second: 'fiddle', bells: 'bell', arp: 'harp', choir: 'ooh',
    tune: [[12, 4], [10, 4], [7, 8], [8, 4], [7, 4], [3, 8], [5, 4], [7, 4], [8, 4], [5, 4], [7, 16], [12, 4], [14, 4], [15, 8], [14, 4], [10, 4], [12, 8], [8, 4], [7, 4], [5, 4], [2, 4], [0, 16]], tuneBy: 'i VI iv v i VII iv,V i', vamp: 'i i VI VII i i iv,VII V', theme: THEME_A, bridge: BRIDGE_A,
    ost: ['0..00.0.2..02.0.', '0.003.002.002.10', '0.0030022.003210'], high: ['3.4.5.4.3.4.5.4.', '3454345434543545'], arpf: ['0.2.3.4.5.4.3.2.', '0.3.2.4.3.5.4.2.'], low: ['0.......0.....0.', '0..0..0.0..0.0..', '0.00..0.0.00.0.0'], stab: 'X.....x.........',
    drums: drums({ taiko: ['X.......o.......', 'X.....x.X.......', 'X..x..X...x.X...', 'X..x..X.x.xx..X.'], tom: ['............x.,.', '....x.......x.x.', '....x..o....x.xo', '..x.x..x..x.x.xx'], frame: ['x..,..o.x..,..o,', 'x.,x..o,x.,x.oo,'], tick: ['....,.......,...', 'o.,.x.,.o.,.x.,.', 'x,,,x,,,x,,,x,x,'], metal: ['............x...', '....x.......x...'] }), with: 'shaker', air: 'kingdom',
  },
  { // The Hollowwood: a lilting walk through trees that lean in
    key: 31, bpm: 74, steps: 12, beat: 3, hall: [2.4, .55], lead: 'flute', second: 'fiddle', bells: 'celesta', arp: 'pluck', choir: 'ooh',
    tune: [[7, 6], [10, 2], [9, 8], [7, 4], [5, 4], [3, 8], [2, 6], [5, 2], [3, 8], [0, 16], [7, 6], [10, 2], [12, 8], [14, 4], [12, 4], [9, 8], [10, 4], [9, 4], [5, 4], [8, 4], [7, 16]], tuneBy: 'i IV III i i ii VII v', vamp: 'i IV i VII i IV bII v', theme: 'i,d4/0 i/7,v IV VII IV III ii,V V,i', bridge: 'III IV,VII IV v/10 IV IV V IV', bend: { 8: 9 },
    ost: ['0.....2..0..', '0..2.0.3.2.1', '0.23.20.2321'], high: ['3..4..5..4..', '345434543454'], arpf: ['0.2.3.4.3.2.', '0.3.2.4.5.3.'], low: ['0.....0.....', '0..0.00..0..', '0.00.00.00.0'], stab: 'X....x......',
    drums: drums({ taiko: ['X...........', 'X.....x.....', 'X....xX...x.', 'X..x.xX..xx.'], tom: ['.........x..', '...x.....x.,', '...x.o...xox', '..xx.x..xxox'], frame: ['x.,o.,x.,o.,', 'x,oo,xx,oo,x'], tick: ['..,..,..,..,', 'o.,x.,o.,x.,', 'x,ox,ox,ox,o'], metal: ['.........o..', '...o.....o..'] }), with: 'rim', air: 'wood',
  },
  { // The Bone Wastes: a reed over frame drums, heat on the horizon
    key: 33, bpm: 100, steps: 16, beat: 4, hall: [2.0, .5], lead: 'reed', second: 'lute', bells: 'lute', arp: 'lute', choir: 'aah',
    tune: [[0, 6], [1, 2], [4, 8], [5, 4], [4, 4], [1, 8], [0, 4], [1, 4], [4, 4], [5, 4], [7, 16], [8, 6], [7, 2], [5, 8], [7, 4], [5, 4], [4, 8], [5, 4], [4, 4], [1, 4], [4, 4], [0, 16]], tuneBy: 'I bII I I bII I bII,I I', vamp: 'I I bII I I vii bII I', theme: 'I,vii I,vii bII,I vii iv I bII,vii vii,I', bridge: 'I/4 iv bII I bII iv I,vii iv', bend: { 2: 1, 3: 4, 6: 5, 11: 10, 9: 8, 14: 13, 15: 16 },
    ost: ['0...0.0...2.0...', '0.02..0.3.2.0.2.', '0.02.00.3020.021'], high: ['3..34..45..4....', '3.4345.43.4345.4'], arpf: ['0..23.2.4..32.0.', '3.20..3.45.42.0.'], low: ['0.....0...0.....', '0..0..0...0.0...', '0..0.00.0.0.0.0.'], stab: 'X.........x.....',
    drums: drums({ taiko: ['X.........o.....', 'X.....x...X.....', 'X..x..x...X..x..', 'X..x.xX..xX..xx.'], tom: ['....,.......x...', '....x..,....x.,,', '....x..xo...x.ox', '..o.x.xxo.o.x.xx'], frame: ['X..x..x.X...x.,.', 'X,.x,.x.X.,.x,oo', 'X,ox,ox,X,oox,oo'], tick: [',...,...,...,...', 'o.,,x.,,o.,,x.,,', 'x,,ox,,ox,,ox,oo'], metal: ['..............o.', '......o.......o.'] }), with: 'shaker', air: 'sand', skin: 'frame',
  },
  { // Ashfall Mountains: an engine of war, low brass and anvils
    key: 36, bpm: 112, steps: 16, beat: 4, hall: [2.8, .42], lead: 'brass', second: 'horn', bells: 'bell', arp: 'pluck', choir: 'aah',
    tune: [[0, 8], [1, 4], [0, 4], [3, 8], [1, 8], [0, 8], [1, 4], [3, 4], [5, 8], [3, 8], [7, 8], [8, 4], [7, 4], [5, 8], [3, 4], [1, 4], [3, 6], [1, 2], [0, 4], [-2, 4], [0, 16]], tuneBy: 'i bII i iv i bII vii i', vamp: 'i i bII i i i vii bII', theme: 'i,d4/0 i,bII VI vii iv III bII,vii bII,i', bridge: 'III VI iv i bII iv vii VI', bend: { 2: 1, 14: 13, 9: 8, 11: 10 },
    ost: ['0..0..0..0..0.0.', '0..00.0..00.0.10', '0020020020020010'], high: ['5..5..5..5..4.4.', '5354535453545354'], arpf: ['0..2..3..2..0.2.', '0.0.2.0.3.0.2.1.'], low: ['0..0..0..0..0...', '0..0..0..0..0.0.', '00.00.00.00.0.0.'], stab: 'X..x..X.......x.',
    drums: drums({ taiko: ['X.....X.........', 'X..x..X..x..X...', 'X..X..X..X..X.x.', 'X.xX.xX.xX.xX.xx'], tom: ['............o.o.', '..x..x..x..x..x.', '.xo.xo.xo.xo.xox', 'oxoxoxoxoxoxxxxx'], frame: ['x.....x.....x...', 'x..x..x..x..x.x.'], tick: ['....,.......,...', '..o..o..o..o..o.', 'x.ox.ox.ox.ox.ox'], metal: ['....x.......x...', '..x..x....x...x.'] }), with: 'hat', air: 'ember',
  },
  { // The Frozen Expanse: high, wide and nearly empty; one voice on the wind
    key: 35, bpm: 84, steps: 16, beat: 4, hall: [4.6, .24], lead: 'voice', second: 'fiddle', bells: 'ice', arp: 'ice', choir: 'ooh', pad: 'glass',
    tune: [[12, 8], [7, 8], [10, 8], [3, 8], [8, 8], [2, 8], [7, 16], [12, 8], [14, 4], [15, 4], [14, 8], [10, 8], [8, 4], [10, 4], [3, 8], [2, 16]], tuneBy: 'i9 III iio v i VII VI v', vamp: 'i9 VIM i9 v VI III iv v', theme: THEME_A, bridge: BRIDGE_A,
    ost: ['0.......2.......', '0..0..2...0..2..', '0..00.2..00.2.10'], high: ['5...4...3...4...', '5.4.3.4.5.4.3.4.'], arpf: ['5..4..3...4.5...', '3.5.4.6.5.4.7.5.'], low: ['0...............', '0.......0..0....', '0..0....0..0..0.'], stab: 'X...............',
    drums: drums({ taiko: ['X...............', 'X.......x.......', 'X.....x.X.......', 'X..x..x.X..x..x.'], tom: ['................', '............o...', '....x.......x..o', '....x..x..o.x.xx'], frame: ['o.......,.......', 'o...,...o...,.,.'], tick: ['....,.......,...', '..,...,...,...,.', 'o.,.o.,.o.,.o.,,'], metal: ['........o.......', '....o.......o...'] }), with: 'hat', air: 'ice',
  },
  { // The Drowned Kingdom: the tide in six, harp waves over a low bell
    key: 29, bpm: 62, steps: 12, beat: 3, hall: [3.8, .5], lead: 'fiddle', second: 'voice', bells: 'bell', arp: 'harp', choir: 'ooh',
    tune: [[3, 12], [2, 4], [0, 16], [3, 12], [5, 4], [7, 16], [9, 8], [7, 4], [5, 4], [7, 8], [3, 8], [5, 4], [3, 4], [2, 4], [-2, 4], [0, 16]], tuneBy: 'i IV/0 i v IV III VII i', vamp: 'i IV i VII i VI IV v', theme: 'i,d4/0 i/7,V VI VII iv III iio,V V,i', bridge: 'III VI iv v/10 iv iv V VI', bend: {},
    ost: ['0.....2.....', '0..2..3..2..', '0.23.23.23.2'], high: ['3.4.5.4.5.4.', '345654345654'], arpf: ['023454323454', '024565420245'], low: ['0...........', '0.....0..0..', '0..0..0.00..'], stab: 'X...........',
    drums: drums({ taiko: ['X...........', 'X.......x...', 'X....xX.....', 'X..x.xX..x.x'], tom: ['............', '......x....,', '...x.....x.o', '..ox.x..ox.x'], frame: ['o.....,..,..', 'o..,.,o..,.,'], tick: ['...,.....,..', ',.,o.,,.,o.,', 'o,,x,,o,,x,,'], metal: ['......o.....', '......o....,'] }), with: 'shaker', air: 'tide',
  },
  { // The Crimson City: a waltz behind lit windows, organ and fiddle
    key: 30, bpm: 144, steps: 12, beat: 4, hall: [3.0, .4], lead: 'fiddle', second: 'organ', bells: 'celesta', arp: 'celesta', choir: 'aah', pad: 'organ',
    tune: [[7, 4], [8, 4], [11, 8], [12, 4], [11, 4], [8, 8], [7, 4], [8, 4], [5, 8], [3, 16], [2, 4], [3, 4], [5, 8], [8, 4], [7, 4], [3, 8], [5, 4], [2, 4], [-1, 8], [0, 16]], tuneBy: 'V VI iv i V7 i V7 i', vamp: 'i i iv i VI bII V V', theme: THEME_A, bridge: BRIDGE_A, bend: {},
    ost: ['0...2...2...', '0...2.1.2.1.', '0.002.1.2.12'], high: ['....5...5...', '3.4.5.4.5.4.'], arpf: ['3...5...4...', '3.4.5.6.5.4.'], low: ['0...........', '0.......0...', '0.....0.0...'], stab: 'X...........',
    drums: drums({ taiko: ['X...........', 'X.........o.', 'X.....x...x.', 'X..x..X.x.x.'], tom: ['....,...,...', '....x...x...', '....x...x.o.', '..o.x.o.x.ox'], frame: ['x...o...o...', 'x..,o.,.o.,.'], tick: ['....,...,...', 'o...x...x.,.', 'x.,.x.,.x.,,'], metal: ['............', '........o...'] }), with: 'rim', air: 'city',
  },
  { // The Endless Night: chords that slide by minor thirds and never land
    key: 27, bpm: 80, steps: 16, beat: 4, hall: [5.2, .42], lead: 'voice', second: 'horn', bells: 'celesta', arp: 'glass', choir: 'aah', pad: 'metal',
    tune: [[0, 8], [3, 8], [1, 16], [3, 8], [6, 8], [4, 16], [7, 6], [6, 2], [3, 8], [4, 8], [1, 8], [0, 4], [1, 4], [3, 4], [1, 4], [0, 16]], tuneBy: 'i six iii I i six sharp i', vamp: 'i i iii iii sharp sharp six i', theme: 'i,sharp i,six vi iii,sharp iii,six III vi,iii six,i', bridge: 'iii vi,III six i vi sharp III vi', bend: { 5: 6, 8: 9, 11: 10, 2: 1, 14: 13 },
    ost: ['0.......0...0...', '0...00..0...0.1.', '0..00.0.0..00.10'], high: ['3.....4.....5...', '3..4..5..4..3.4.'], arpf: ['3...5...4...6...', '3..5..4..6..5.7.'], low: ['0...............', '0......00.......', '0..0...00..0....'], stab: 'X.........x.....',
    drums: drums({ taiko: ['X...............', 'X......x........', 'X......xX.......', 'X..x...xX..x..x.'], tom: ['................', '........o.......', '....o.......x...', '...xo..o...xx.xo'], frame: ['o...............', 'o......,o...,...'], tick: ['................', '....,.......,..,', '..,.o..,..,.o.,,'], metal: ['....o...........', '....o.......x...'] }), with: 'tick', air: 'void',
  },
  { // The Fungal Deep: seven beats, wooden bubbles, a scale that glows
    key: 40, bpm: 118, steps: 14, beat: 4, hall: [2.6, .45], lead: 'flute', second: 'wood', bells: 'wood', arp: 'wood', choir: 'ooh',
    tune: [[4, 4], [6, 4], [7, 8], [6, 4], [4, 4], [2, 8], [4, 4], [6, 4], [9, 8], [7, 16], [10, 6], [9, 2], [7, 8], [7, 4], [4, 4], [2, 8], [0, 4], [2, 4], [4, 4], [6, 4], [4, 16]], tuneBy: 'I II II I v I II I', vamp: 'I I II II I v II I', theme: 'I,II I,II II,I II v,II I II,v v,I', bridge: 'I v II I II II v II', bend: { 3: 4, 5: 6, 8: 9, 11: 10, 15: 16, 17: 18 },
    ost: ['0...0...0.2...', '0..02.0.3.2.0.', '0.02.02.302.02'], high: ['3...4...5.4...', '3.4.5.4.5.4.5.'], arpf: ['0.3.2.4.3.5.4.', '0325430254352.'], low: ['0.......0.....', '0...0...0..0..', '0..0..0.0..0.0'], stab: 'X.......x.....',
    drums: drums({ taiko: ['X.............', 'X.......x.....', 'X..x....X..x..', 'X..x..x.X..x.x'], tom: ['............,.', '....x.....x...', '....x.o...x..o', '..x.x.xo..x.xx'], frame: ['x...o...x..,..', 'x..,o.,.x.,o.,'], tick: ['....,.....,...', 'o.,.x.,.o.x.,.', 'x,,ox,,ox,xo,,'], metal: ['..............', '..........o...'] }), with: 'rim', air: 'spore',
  },
  { // The Iron Cathedral: a hymn for machines, prayed in shifts
    key: 37, bpm: 120, steps: 16, beat: 4, hall: [4.4, .36], lead: 'organ', second: 'horn', bells: 'bell', arp: 'pluck', choir: 'aah', pad: 'organ',
    tune: [[0, 4], [2, 4], [3, 8], [5, 4], [3, 4], [2, 8], [3, 4], [5, 4], [7, 8], [8, 8], [7, 8], [12, 4], [11, 4], [8, 8], [7, 4], [5, 4], [3, 8], [5, 4], [3, 4], [2, 4], [-1, 4], [0, 16]], tuneBy: 'i V III iv,V iv III iv,V i', vamp: 'i i VI VI iv iv V V', theme: THEME_A, bridge: BRIDGE_A,
    ost: ['0.0.2.0.3.0.2.0.', '0.0020003.002010', '0010020010030020'], high: ['5.5.4.4.5.5.4.4.', '5545454554545454'], arpf: ['0.3.0.4.0.5.0.4.', '0.30.40.50.40.3.'], low: ['0...0...0...0...', '0.0.0.0.0.0.0.0.', '0.000.000.000.00'], stab: 'X.......X...x...',
    drums: drums({ taiko: ['X.......X.......', 'X...x...X...x...', 'X...X...X..xX...', 'X..xX..xX..xX.xx'], tom: ['............o...', '....x.......x...', '..x...x...x...xo', '..xo..xo..xo.xxx'], frame: ['x...x...x...x...', 'x.,.x.,.x.,.x.,,'], tick: ['x...x...x...x...', 'x.o.x.o.x.o.x.o.', 'x,o,x,o,x,o,xoxo'], metal: ['....x.......x...', '..o.x..o..o.x..x'] }), with: 'tick', air: 'clock',
  },
]
/** The title screen: the theme at a walk, by lamplight. */
export const TITLE = { ...SONG[0], bpm: 66, hall: [4.2, .36], lead: 'celesta', second: 'horn', third: 'voice', arp: 'harp' }

/** Each colossus announces itself. Two bars, low brass unless it says otherwise. */
export const GIANT = {
  26: { by: 'braam', line: [[0, 4], [0, 2], [1, 2], [0, 8], [-2, 4], [1, 4], [0, 8]] }, // the castle takes a step
  27: { by: 'aah', line: [[7, 6], [3, 2], [6, 8], [5, 6], [2, 2], [0, 8]] }, // a lullaby with something wrong in it
  28: { by: 'brass', line: [[-5, 4], [0, 4], [1, 8], [4, 4], [1, 4], [0, 8]], hunt: 'I I bII I I I bII V', toll: 'I I bII I' }, // up out of the sand and down again, in the desert's own bright third
  29: { by: 'brass', line: [[0, 2], [0, 2], [3, 4], [6, 8], [5, 2], [5, 2], [3, 4], [0, 8]] }, // hammer, hammer, blaze
  30: { by: 'horn', line: [[12, 8], [11, 8], [6, 8], [7, 8]] }, // a long cold breath out
  31: { by: 'aah', line: [[0, 4], [1, 4], [0, 4], [1, 4], [3, 8], [1, 8]] }, // the doors open and shut
  32: { by: 'bell', line: [[0, 16], [0, 8], [-4, 8]] }, // one toll for every ship
  33: { by: 'brass', line: [[0, 12], [6, 4], [7, 12], [1, 4]] }, // it does not blink
}

/** Orders of passages, eight bars each unless given. Long enough that nothing comes round for minutes. */
export const FORM = [
  'intro groove tune groove theme tune bridge break build climax groove solo theme bridge tune break build climax',
  'intro tune groove theme solo groove bridge tune break build climax groove tune theme break bridge build climax',
  'intro solo groove tune theme groove tune bridge break solo build climax groove theme tune bridge build climax',
]
export const HUNT = 'hunt toll hunt dread hunt climax toll hunt dread climax'

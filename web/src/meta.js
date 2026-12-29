// Words and rules that live outside a run: the settlement, modes, places, events, feats, and the sums printed on contracts.
import { KIT } from './kit.js'
export const REFUGE = [
  ['The Bakery', 'Bread, and the smell of bread.'], ['The Lamplighter', 'Someone has to go first.'], ['The Smithy', 'She makes one shape: sharp.'], ['The Well', 'Clean again. Nobody asks how.'],
  ['The Chapel Bell', 'It rings on its own. It means well.'], ['The Apothecary', 'Everything in a jar. Some of it waves.'], ['The Watchtower', 'You can see them coming now.'], ['The School', 'Six children and a very patient ghost.'],
  ['The Tailor', 'Blood comes out with cold water.'], ['The Gothic House', 'It was not here yesterday. It is welcome.'], ['The Market', 'Turnips, mostly.'], ['The Statue', 'It looks like you. It looked like you before you came.'], ['The Library', 'Half the books are about tonight.'], ['The Great Hall', 'Room for everyone. That is the idea.'],
]
export const refugeCost = (n) => 30 + n * 30 + n * n * 6
export const MODES = [{ id: 0, name: 'Survival', line: 'Last twenty minutes.' }, { id: 1, name: 'Endless', line: 'It only gets worse.' }, { id: 2, name: 'Overpowered', line: 'Start strong. So do they.' }, { id: 4, name: 'Colossus Hunt', line: 'One giant after another.' }, { id: 3, name: 'Daily', line: 'Same world for everyone today.' }, { id: 5, name: 'Sandbox', line: 'Break it on purpose.' }]
export const PLACE = [{ name: 'The Refuge', color: '#ffd884', pin: 1 }, { name: 'Waystone', color: '#7cc8ff', pin: 1, say: 'Stand here to light it' }, { name: 'Shrine', color: '#ffb03a', pin: 1, say: 'Hold the circle for a boon' }, { name: 'Chest', color: '#ffe08a', pin: 1 }, { name: 'Rift', color: '#b06bff', pin: 1, say: 'Step in to open it. Things will come out' }, { name: 'Lair', color: '#ff3a28', pin: 1 }, { name: 'Merchant', color: '#8fdc4a', pin: 1, say: 'Stand close to trade' }, { name: 'Village' }, { name: 'Castle' }, { name: 'Graveyard' }, { name: 'Old bones' }]
export const EVENT = [{}, { name: 'Invasion', line: 'They have agreed on a direction. It is you.' }, { name: 'Meteor Storm', line: 'It will hit them too.' }, { name: 'Eclipse', line: 'The Hollow Sun opens its eye.' }, { name: 'Treasure Storm', line: 'Do not ask where it was.' }, { name: 'Migration', line: 'They are not hunting you. You are just in the way.' }, { name: 'The Rift is open', line: 'Forty-five seconds. Hold.' }]
export const QUALITIES = [['auto', 'Automatic', 'Starts high and steps down if the picture stutters.'], ['low', 'Low', 'Soft picture, bare ground, thin crowds. For small or old machines.'], ['medium', 'Medium', 'Grass, mist and longer shadows.'], ['high', 'High', 'Clean edges, water that reflects, full crowds.'], ['ultra', 'Ultra', 'Sharper shadows, and detail that carries further. Costs the most.']]
/** What a number of dead amounts to, said once as it goes by. */
export const TOLL = [[100, 'A wedding party'], [500, 'A hamlet'], [1000, 'A village'], [2500, 'A market town'], [5000, 'A garrison'], [10000, 'A town'], [25000, 'A bishopric'], [50000, 'A city'], [100000, 'A capital'], [250000, 'A small kingdom'], [500000, 'A large kingdom'], [1000000, 'A chapter of history']]
const F = (id, name, line, pay, test) => ({ id, name, line, pay, test })
/** r: finished run. s: save after it was added. */
export const FEATS = [
  F('first', 'First Night', 'Finish a run.', 10, () => true), F('k1', 'A Thousand Names', 'Slay 1,000 in one run.', 15, (r) => r.kills >= 1e3), F('k2', 'Ten Thousand', 'Slay 10,000 in one run.', 40, (r) => r.kills >= 1e4), F('k3', 'Walking Weather', 'Slay 100,000 in one run.', 150, (r) => r.kills >= 1e5), F('k4', 'Extinction', 'Slay 1,000,000 across all runs.', 300, (r, s) => s.kills >= 1e6),
  F('t1', 'Five Minutes', 'Survive 5 minutes.', 15, (r) => r.time >= 300), F('t2', 'Ten Minutes', 'Survive 10 minutes.', 40, (r) => r.time >= 600), F('t3', 'Dawn', 'Survive 20 minutes.', 150, (r) => r.time >= 1200),
  F('l1', 'Quick Study', 'Reach level 20.', 20, (r) => r.level >= 20), F('l2', 'Overgrown', 'Reach level 50.', 80, (r) => r.level >= 50),
  F('b1', 'Giant Killer', 'Fell a colossus.', 30, (r) => r.slain >= 1), F('b2', 'Three Giants', 'Fell three colossi in one run.', 90, (r) => r.slain >= 3), F('b3', 'Full House', 'Fell every colossus at least once.', 400, (r, s) => Object.keys(s.bosses).length >= 8),
  F('f1', 'Chemistry', 'Make a fusion.', 25, (r) => r.fused >= 1), F('f2', 'Final Form', 'Make a final fusion.', 120, (r, s) => s.fusions.some((x) => x >= 50)), F('f3', 'The Whole Book', 'Discover every fusion.', 500, (r, s) => s.fusions.length >= 22),
  F('p1', 'Crowd Work', 'Have 1,000 enemies around you.', 30, (r) => r.peak >= 1e3), F('p2', 'Standing Room', 'Have 10,000 enemies around you.', 200, (r) => r.peak >= 1e4),
  F('w1', 'Tourist', 'Visit five regions.', 40, (r, s) => s.regions.length >= 5), F('w2', 'Cartographer', 'Visit every region.', 200, (r, s) => s.regions.length >= 10),
  F('g1', 'Pockets', 'Hold 1,000 gold.', 25, (r) => r.gold >= 1e3), F('h1', 'Full Table', 'Recruit everyone.', 200, (r, s) => s.heroes.length >= 8), F('r1', 'Every Lamp', 'Rebuild the whole Refuge.', 300, (r, s) => s.refuge >= 14), F('m1', 'Hunter', 'Fell four colossi in Colossus Hunt.', 120, (r) => r.mode === 4 && r.slain >= 4),
]

// ---- the sums. These mirror `level_power`, `force` and `drive_slots` in sim/game/abilities.blood.
/** What each ability calls one of the things it makes. An aura makes nothing you can count. */
export const NOUN = ['Embers', 'Rocks', 'Twisters', 'Waves', 'Shards', 'Glaives', '', 'Blooms', 'Lashes', 'Strikes', 'Motes', 'Rings', 'Wisps', 'Cuts', 'Pools', 'Twins', 'Bursts', 'Clouds', 'Hornets', 'Roots', 'Stars', 'Beams', 'Wells', 'Satellites', 'Turrets', 'Drones', 'Saws', 'Pulses', 'Soldiers', 'Dogs', 'Swords', 'Titans', 'Vortices', 'Suns', 'Soldiers', 'Blooms', 'Blades', 'Meteors', 'Holes', 'Waves', 'Drones', 'Suns', '', 'Hornets', 'Saws', 'Turrets', 'Swords', 'Beams', 'Shades', 'Titans', 'Suns', 'Singers', 'Waves', 'Drones']
const power = (l) => 1 + .34 * Math.min(l - 1, 7) + .28 * Math.max(0, l - 8)
/** Damage per hit, how many, seconds between casts and width of an ability at a level. `st`: the 22 stats. */
export function sums(id, beh, lvl, st, fury = 1) {
  const [dmg, cd, count, radius] = KIT[id], extra = (lvl >= 3) + (lvl >= 5) + (lvl >= 7) + Math.floor(Math.max(0, lvl - 8) / 3), pets = beh === 8 || beh === 9
  const more = st[2] * (pets ? .5 : 1) + (pets ? st[18] : 0), n = Math.min(60, Math.max(1, Math.floor(count + (count >= 3 ? extra * 1.5 : extra) + more * Math.max(1, count * .34))))
  const hit = dmg * power(lvl) * st[0] * fury * (beh === 1 ? .5 : beh === 10 ? 1 + .25 * (n - 1) : 1)
  return { hit, n: beh === 2 ? Math.min(4, n) : beh === 11 ? n + 3 : n, every: beh === 1 || beh === 10 || beh === 8 ? 0 : Math.max(.12, cd * .955 ** Math.min(14, lvl - 1)) / st[1], wide: beh === 9 ? 0 : radius * (1 + .055 * (Math.min(lvl, 20) - 1)) * Math.sqrt(st[3]) }
}
export const fusionNeed = (a) => (a >= 32 ? 3 : 5)
export const fusionLevel = (a, b) => Math.max(2, Math.floor((a + b) / 2) - 1)
/** What walking away from a level pays. */
export const skipPay = (time) => Math.floor(10 + time * .03)

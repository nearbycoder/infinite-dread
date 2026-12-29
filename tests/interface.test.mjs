import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { open, H, DO } from '../bench/sim.mjs'
import { rows } from '../tools/kit.mjs'
import { KIT } from '../web/src/kit.js'
import { sums, fusionLevel, fusionNeed, skipPay, NOUN } from '../web/src/meta.js'
import { packMeshes } from '../web/src/assets.js'
import { sigil, statIcon, boonIcon, crest } from '../web/src/sigils.js'
const PLAIN = [1, 1, 0, 1, 1, 1, 0, .05, 2, 0, 1, 1, 1, 1, 0, 100, .4, 0, 0, 1, 0, 1]
test('the numbers on the cards are the simulation\'s own (run tools/kit.mjs if this fails)', () => assert.deepEqual(KIT, rows))
test('a level never makes an ability worse, whatever the card says', async () => {
  const C = (await open({ seed: 3, mode: 6 })).catalog()
  C.abilities.slice(0, 54).forEach((a, id) => { let was; for (const l of [1, 2, 3, 5, 8, 12, 20]) { const v = sums(id, a.beh, l, PLAIN, 1); for (const k of ['hit', 'n', 'every', 'wide']) assert.ok(v[k] === undefined || v[k] === null || Number.isFinite(v[k]), `${a.name} ${k} at ${l}`); if (was) { assert.ok(v.hit >= was.hit, `${a.name} hits at ${l}`); assert.ok((v.n ?? 0) >= (was.n ?? 0), a.name); assert.ok((v.every || 0) <= (was.every || 0) + 1e-6, a.name) } was = v } })
  assert.equal(NOUN.length, 54)
})
test('a fusion arrives at the level its contract promises, and walking away pays what it says', async () => {
  const s = await open({ seed: 5, mode: 0, hero: 0 }), C = s.catalog(), h = () => s.hud(), [a, b] = C.fusions[4], till = () => { for (let i = 0; i < 9000 && !h()[H.offers]; i++) s.step(1 / 30, Math.cos(i * .004), Math.sin(i * .004)); assert.ok(h()[H.offers], 'no level came') }
  s.do(DO.heal, 0, 9e4); till(); const gold = h()[H.gold], pay = skipPay(h()[H.time]); s.do(DO.skip); assert.ok(Math.abs(h()[H.gold] - gold - pay) < 1.01, `${h()[H.gold] - gold} for ${pay}`)
  const lvl = (id) => { for (let i = 0; i < 6; i++) if (h()[H.slot + i * 6] === id) return h()[H.slot + i * 6 + 1]; return 0 }; s.do(DO.ability, a, 8 - lvl(a)); s.do(DO.ability, b, 6 - lvl(b)); assert.ok(Math.min(lvl(a), lvl(b)) >= fusionNeed(a)); till(); const want = fusionLevel(lvl(a), lvl(b)), o = [...Array(h()[H.offers])].findIndex((_, i) => h()[H.offer + i * 5] === 5); assert.ok(o >= 0, 'no fusion was offered'); s.do(DO.take, o); assert.equal(lvl(C.fusions[4][2]), want)
})
test('every ability, stat, boon and colossus has a picture of its own', async () => {
  const C = (await open({ seed: 3, mode: 6 })).catalog(), uniq = (a, n) => { assert.equal(new Set(a).size, n); for (const x of a) assert.ok(x.startsWith('<svg') && !x.includes('undefined') && !x.includes('NaN'), x.slice(0, 120)) }
  uniq(C.abilities.slice(0, 54).map((a, i) => sigil(i, a)), 54); uniq(C.stats.map((_, i) => statIcon(i)), 22); uniq(C.boons.map((_, i) => boonIcon(i)), 18); uniq([...Array(8)].map((_, i) => crest(i)), 8)
})
test('the home page and the game only use paths that work below a folder', () => { for (const f of ['web/index.html', 'web/site.css', 'web/game.css', 'web/play/index.html']) for (const [, u] of fs.readFileSync(f, 'utf8').matchAll(/(?:src|href|url)\s*[=(]\s*"?([^")\s>]+)/g)) assert.ok(!u.startsWith('/'), `${f}: ${u}`) })
test('a mesh says how big it is as a corner and a size, which the stand for figures and the press cameras count on', () => {
  const { table, names } = packMeshes(['creatures', 'colossi', 'heroes', 'props'].map((n) => new Uint8Array(fs.readFileSync(`web/assets/${n}.glb`))))
  assert.equal(table.length, names.length); for (const k of [26, 30, 34, 41]) { const [, y, , w, h, d] = table[k * 3].box; assert.ok(w > .3 && h > 1.5 && d > .1 && y + h > 1.5 && y > -3, `mesh ${k} is ${[y, w, h, d].map((v) => v.toFixed(2))}`) }
})

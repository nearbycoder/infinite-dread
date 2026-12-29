// The shipped WebAssembly module, driven the way the browser drives it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { open, imports, stream, H, DO, MODE } from '../bench/sim.mjs'
const run = async (o, secs, f = () => {}) => { const s = await open(o); for (let i = 0; i < secs * 60; i++) { if (s.hud()[H.offers]) s.do(DO.take, 0); f(s, i); s.step(1 / 60, Math.cos(i * .01), Math.sin(i * .01), 0); if (i % 4 === 0) stream(s); if (i % 30 === 0) for (const k of [0, 1, 2, 3, 4]) s.drain(k) } return s }
const strong = (s) => { s.do(DO.minute, 0, 12); s.do(DO.population, 0, 20000); for (const a of [33, 37, 40, 46, 52]) s.do(DO.ability, a, 12) }
test('the module asks nothing of the host', () => assert.equal(imports.length, 0))
test('the same seed and inputs give the same run', async () => { const a = await run({ seed: 11 }, 40), b = await run({ seed: 11 }, 40), c = await run({ seed: 12 }, 40); assert.deepEqual([...a.hud()], [...b.hud()]); assert.notDeepEqual([...a.hud()], [...c.hud()]) })
test('a new run starts small and grows', async () => { const s = await run({ seed: 3 }, 5, (s) => s.do(DO.heal, 0, 1)); assert.ok(s.hud()[H.foes] < 60); const t = await run({ seed: 3 }, 150, (s) => s.do(DO.heal, 0, 1)); assert.ok(t.hud()[H.kills] > 200, `${t.hud()[H.kills]} kills`); assert.ok(t.hud()[H.level] > 6) })
test('twenty thousand monsters and five high fusions stay finite and in bounds', async () => {
  const s = await open({ seed: 5, mode: MODE.sandbox }); strong(s); for (let i = 0; i < 1200; i++) { s.do(DO.heal, 0, 1); if (s.hud()[H.offers]) s.do(DO.skip); s.step(1 / 60, 1, 0, 0); for (const k of [0, 1, 2, 3, 4]) s.drain(k) }
  const h = [...s.hud()]; assert.ok(h.every(Number.isFinite), 'HUD has a number that is not finite'); assert.ok(h[H.foes] <= 24576); assert.ok(h[H.peak] > 8000, `peak ${h[H.peak]}`); assert.ok(Math.abs(h[H.x]) <= 2048 && Math.abs(h[H.z]) <= 2048)
})
test('two level-five parents offer their fusion and taking it frees a slot', async () => {
  const s = await open({ seed: 8, mode: MODE.sandbox }), cat = s.catalog(), [a, b, r] = cat.fusions[0]; s.do(DO.ability, a, 5); s.do(DO.ability, b, 5); let seen = false
  for (let i = 0; i < 60 * 240 && !seen; i++) { s.do(DO.heal, 0, 1); const h = s.hud(); for (let k = 0; k < h[H.offers]; k++) if (h[H.offer + k * 5] === 5) { const i0 = [0, 1, 2, 3, 4, 5].filter((q) => h[H.slot + q * 6] >= 0).length; s.do(DO.take, k); seen = true; const g = s.hud(), held = [0, 1, 2, 3, 4, 5].map((q) => g[H.slot + q * 6]); assert.ok(held.includes(r)); assert.ok(!held.includes(a) && !held.includes(b)); assert.equal(held.filter((x) => x >= 0).length, i0 - 1) } if (!seen && s.hud()[H.offers]) s.do(DO.skip); s.step(1 / 60, Math.cos(i * .01), Math.sin(i * .01), 0) }
  assert.ok(seen, 'fusion never offered')
})
test('nothing moves while a choice is open', async () => { const s = await open({ seed: 2, mode: MODE.overpowered }); for (let i = 0; i < 120 && !s.hud()[H.offers]; i++) s.step(1 / 60, 0, 0, 0); assert.ok(s.hud()[H.offers] > 0); const t = s.hud()[H.time]; for (let i = 0; i < 60; i++) s.step(1 / 60, 1, 0, 0); assert.equal(s.hud()[H.time], t) })
test('every hero, mode and colossus runs', async () => { for (let i = 0; i < 8; i++) { const s = await open({ seed: 20 + i, hero: i, mode: i % 7 }); s.do(DO.boss, 26 + i, 1); for (let k = 0; k < 900; k++) { s.do(DO.heal, 0, 1); if (s.hud()[H.offers]) s.do(DO.take, 0); s.step(1 / 60, .5, .5, k % 90 === 0 ? 2 : 0) } assert.ok(s.hud()[H.alive]) } })

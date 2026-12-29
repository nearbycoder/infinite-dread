// How it feels to play, as rules: what a press does, how foes behave round you, and what the spectacle may cost.
import test from 'node:test'
import assert from 'node:assert/strict'
import { open, settle, H, DO, MODE } from '../bench/sim.mjs'
import { fill } from '../web/src/fx.js'
const JUMP = 1, DASH = 2, DT = 1 / 60
const quiet = (s) => { s.do(DO.heal, 0, 1); if (s.hud()[H.offers]) s.do(DO.skip) }
const near = (s, r) => { const h = s.hud(), x = h[H.x], z = h[H.z], v = s.radar(700); let n = 0, all = 0; for (let k = 0; k < v.length; k += 3) if (v[k + 2] < 10) { all++; if (Math.hypot(x - v[k], z - v[k + 1]) < r) n++ } return n * Math.max(1, h[H.foes] / Math.max(1, all)) }
/** Whether the hero is off the ground at each step, after a jump, the second jump in the air, and a third press `early` steps before landing. */
const hops = async (early) => {
  const s = await open({ seed: 4, mode: MODE.sandbox }), air = []; for (let i = 0; i < 30; i++) { quiet(s); s.step(DT, 0, 0, 0) }
  const land = early == null ? -1 : (await hops(null)).lastIndexOf(1) + 1
  for (let i = 0; i < 150; i++) { quiet(s); s.step(DT, 0, 0, i === 0 || i === 10 || i === land - early ? JUMP : 0); air.push(s.hud()[H.air] ? 1 : 0) } return air
}
test('a jump asked for just before landing still happens, and one asked for long before does not', async () => {
  const once = await hops(null), land = once.lastIndexOf(1) + 1; assert.ok(land > 30 && land < 120, `airborne for ${land} steps`)
  assert.ok((await hops(5)).slice(land + 3, land + 15).every(Boolean), 'the early press was lost'); assert.ok(!(await hops(16)).slice(land + 3, land + 15).some(Boolean), 'a stale press was kept')
})
test('a dash asked for just before it is ready goes off the moment it is', async () => {
  const s = await open({ seed: 4, mode: MODE.sandbox }), go = (b) => { quiet(s); s.step(DT, 1, 0, b); return s.hud()[H.dashCd] }
  for (let i = 0; i < 20; i++) go(0); let top = 0; assert.ok(go(DASH) > 1); for (let i = 0; i < 12; i++) { go(0); top = Math.max(top, Math.hypot(s.hud()[H.vx], s.hud()[H.vz])) } assert.ok(top > 18, `dash reached ${top.toFixed(1)} m/s`)
  while (go(0) > 5 * DT); go(DASH); let again = 0; for (let i = 0; i < 8; i++) again = Math.max(again, go(0)); assert.ok(again > 1, 'the early press was lost')
})
test('the first choice comes within fifteen seconds for most heroes and twenty-five for all', async () => {
  const at = []; for (let hero = 0; hero < 8; hero++) { const s = await open({ seed: 40 + hero, hero }); let i = 0; for (; i < 1800 && !s.hud()[H.offers]; i++) { s.do(DO.heal, 0, 1); const a = i * .02; s.step(DT, Math.cos(a) * .7, Math.sin(a) * .7, 0) } at.push(i / 60) }
  at.sort((a, b) => a - b); assert.ok(at[4] <= 15, `first choices at ${at.map((t) => t.toFixed(0))}`); assert.ok(at[7] <= 25, `first choices at ${at.map((t) => t.toFixed(0))}`)
})
test('running flat out never leaves the horde behind', async () => {
  const s = await open({ seed: 9 }); s.do(DO.minute, 0, 3); let least = 1e9; for (let i = 0; i < 60 * 45; i++) { quiet(s); s.step(DT, 1, .2, 0); if (i % 10 === 0) for (const k of [0, 1, 2, 3, 4]) s.drain(k); if (i > 60 * 15 && i % 60 === 0) least = Math.min(least, near(s, 60)) } assert.ok(least >= 8, `only ${least.toFixed(0)} foes within sixty metres`)
})
test('Force throws foes farther', async () => {
  const reach = async (force) => { const s = await open({ seed: 6, mode: MODE.sandbox }); s.do(DO.ability, 0, -1); s.do(DO.minute, 0, 6); s.do(DO.population, 0, 200); for (let i = 0; i < 480; i++) { quiet(s); s.step(DT, 0, 0, 0) } s.do(DO.stat, 10, force); s.do(DO.ability, 11, 3); let sum = 0; for (let i = 0; i < 480; i++) { quiet(s); s.step(DT, 0, 0, 0); sum += near(s, 7) } return sum / 480 }
  const weak = await reach(0), strong = await reach(6); assert.ok(strong < weak * .9, `${weak.toFixed(1)} foes within reach, ${strong.toFixed(1)} with Force`)
})
test('a colossus climbs out before it can fight, and says where', async () => {
  const s = await open({ seed: 7, mode: MODE.sandbox }); s.do(DO.population, 0, 0); s.do(DO.boss, 28, 1); let up = 0, last = 0
  for (let i = 0; i < 240; i++) { quiet(s); s.step(DT, 0, 0, 0); const h = s.hud(); if (h[H.rise] > 0) { up++; last = i; assert.ok(Math.abs(Math.hypot(h[H.riseX] - h[H.x], h[H.riseZ] - h[H.z]) - 46) < 6) } }
  assert.ok(up > 120 && up < 180, `rising for ${up} steps`); assert.equal(last, up - 1, 'it rises once, at once')
})
test('spectacle keeps to its budget at twenty thousand', async () => {
  const s = await open({ seed: 5, mode: MODE.sandbox }); s.do(DO.minute, 0, 12); s.do(DO.population, 0, 20000); for (const a of [33, 37, 40, 46, 52]) s.do(DO.ability, a, 12); let most = 0
  for (let i = 0; i < 600; i++) { quiet(s); s.step(DT, 1, 0, 0); const b = s.drain(0); assert.equal(b.length % 16, 0); let n = 0; for (let k = 0; k < b.length; k += 16) n += b[k + 3]; assert.ok(b.every(Number.isFinite)); most = Math.max(most, n); const d = s.decals(); assert.ok(d.length / 8 <= 480 && d.every(Number.isFinite)); for (const k of [1, 2, 3, 4]) s.drain(k) }
  assert.ok(most > 100 && most <= 1000, `${most.toFixed(0)} particles asked for in one step`)
})
test('bursts fill the particle ring without running past its end', () => {
  const size = 64, P = new Float32Array(size * 12), rec = [1, 2, 3, 40, 1, 0, 2, .1, .5, 1, 0, 0, .5, 0, 0, 0], n = fill(P, 50, size, new Float32Array([...rec, ...rec]), 9, 1)
  assert.equal(n, 80); assert.equal(P.length, size * 12); assert.ok(P.every(Number.isFinite)); for (let k = 0; k < size; k++) assert.equal(P[k * 12 + 3], 9)
  assert.equal(fill(P, 0, size, new Float32Array(rec), 9, .5), 20, 'low quality draws its share')
})
test('running off a cliff still leaves a moment to jump, and the jump in the air after it', async () => {
  const s = await open({ seed: 4, mode: MODE.sandbox }), far = s.f32(s.far[0]).slice(), steep = []
  for (let j = 2; j < 510; j++) for (let i = 2; i < 510; i++) { const dx = far[j * 512 + i + 1] - far[j * 512 + i - 1], dz = far[(j + 1) * 512 + i] - far[(j - 1) * 512 + i], m = Math.hypot(dx, dz); if (m > 14 && far[j * 512 + i] > 4) steep.push([m, i * 8 - 2044, j * 8 - 2044, -dx / m, -dz / m]) }
  steep.sort((a, b) => b[0] - a[0])
  /** Run downhill from above one steep place, then press jump twice: `wait` steps after leaving the ground, and 14 steps later. How many times did it go up? */
  const leaps = ([, x, z, ux, uz], wait) => {
    s.put(x - ux * 14, z - uz * 14); settle(s); let n = 0; do { quiet(s); s.step(DT, 0, 0, 0) } while (s.hud()[H.air] && n++ < 200); let off = -1, ups = 0, y = 0, was = 0
    for (let i = 0; i < 240 && (off < 0 || i < off + wait + 24); i++) { quiet(s); s.step(DT, ux, uz, off >= 0 && (i === off + wait || i === off + wait + 14) ? JUMP : 0); const h = s.hud(); if (off < 0 && h[H.air]) off = i + 1; const v = h[H.y] - y; if (off >= 0 && i > off && v > .1 && v > was + .1) ups++; was = v; y = h[H.y]; if (off >= 0 && i > off + 1 && !h[H.air]) return -1 }
    return off < 0 ? -1 : ups
  }
  const edge = steep.slice(0, 400).find((e) => leaps(e, 3) >= 0 && leaps(e, 9) >= 0); assert.ok(edge, 'no cliff to run off')
  assert.equal(leaps(edge, 3), 2, 'a late jump at the edge cost the jump in the air'); assert.equal(leaps(edge, 9), 1, 'well past the edge only the jump in the air is left')
})
test('every chest reward names a rarity that exists, however lucky the hero', async () => {
  let n = 0; for (const seed of [1, 2, 3, 4]) {
    const s = await open({ seed, mode: MODE.sandbox }); s.do(DO.stat, 14, 999)
    for (const p of s.places().filter((p) => p.kind === 3)) {
      s.do(14, Math.round(p.x + 2048) * 4096 + Math.round(p.z + 2048)); settle(s)
      for (let i = 0; i < 40; i++) { quiet(s); s.step(1 / 30, 0, 0, 0); const q = s.drain(4); for (let k = 0; k < q.length; k += 3) if (q[k] === 11) { n++; const r = Math.floor(q[k + 2] / 100); assert.ok(r >= 0 && r <= 5, `reward ${q[k + 1]} came with rarity ${r}`) } }
    }
  } assert.ok(n > 40, `only ${n} rewards`)
})

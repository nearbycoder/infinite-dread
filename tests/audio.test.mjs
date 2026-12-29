// The sound engine without a browser: the music is well formed, the voices stay within their number, and nothing is ever not a number.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.window ??= globalThis; globalThis.document ??= { hidden: false }; globalThis.addEventListener ??= () => {}; globalThis.Worker ??= class { postMessage() {} } // nothing here needs the real instruments
const { Player } = await import('../web/src/audio/worklet.js'), { ORDER } = await import('../web/src/audio/bake.js'), { AT, STATE } = await import('../web/src/audio/fx.js'), { SONG, GIANT, NEED, PARTS, THEME, BRIDGE, HEALED } = await import('../web/src/audio/songs.js'), { Audio } = await import('../web/src/audio.js'), { open, H, DO } = await import('../bench/sim.mjs')
const SR = 48000, LOOPS = new Set(['strings', 'ooh', 'aah', 'drone', 'horn', 'fiddle', 'flute', 'reed', 'voice', 'organ', 'metal', 'glass', 'sub', 'crush', 'quake', 'wind']), PITCHED = new Set([...LOOPS, 'bell', 'celesta', 'harp', 'pluck', 'spicc', 'brass', 'bass', 'lute', 'wood', 'ice', 'gem', 'braam'].filter((k) => !['crush', 'quake', 'wind'].includes(k)))
/** Stand-ins for the drawn instruments, so the test takes a moment and not half a minute. */
const stub = (k) => { const n = LOOPS.has(k) ? 4800 : 12000, l = Int16Array.from({ length: n }, (_, i) => 20000 * Math.sin(i * .05) * (LOOPS.has(k) ? 1 : Math.exp(-i / 3000))), z = { l, g: 1, ...(PITCHED.has(k) ? { m: 60 } : {}), ...(LOOPS.has(k) ? { loop: [0, n] } : {}) }; return { sr: SR, zones: PITCHED.has(k) ? [z] : Array.from({ length: 18 }, () => ({ ...z })) } }
const player = () => { const p = new Player(SR); for (const k of ORDER) p.tell({ add: k, inst: stub(k) }); p.tell({ region: 0 }); return p }
const row = (o = {}, c = {}) => { const r = new Float32Array(AT.size); r[AT.hp] = 1; r[AT.state] = STATE.play; for (const k in o) r[AT[k]] = o[k]; for (const k in c) r[k] = c[k]; return r }
/** Runs for `secs`, asking `f(t, frame)` for a message sixty times a second. Returns the loudest sample. */
function play(p, secs, f = () => null) { const l = new Float32Array(128), r = new Float32Array(128); let top = 0, frame = 0; for (let i = 0; i < secs * SR / 128; i++) { const t = i * 128 / SR; if (t * 60 >= frame) { const m = f(t, frame++); if (m) p.tell(m) } p.process(l, r, 128); let sum = 0; for (let k = 0; k < 128; k++) { const a = Math.abs(l[k]), b = Math.abs(r[k]); sum += a + b; if (a > top) top = a; if (b > top) top = b } if (!Number.isFinite(sum)) assert.fail('not a number at ' + t) } return top }
/** The page's side wired to a real player, with a screen of numbers to fill in: `tick` is one frame of play, `still` one behind a menu. */
function page() {
  const p = player(), a = new Audio({}), h = new Float32Array(192), sent = []; h[H.hp] = h[H.maxHp] = 100; h[H.alive] = 1; for (let k = 0; k < 6; k++) h[H.slot + k * 6] = -1; for (let k = 0; k < 3; k++) h[H.boss + k * 6] = -1
  a.ac = { state: 'running' }; a.node = { port: { postMessage: (m) => { m = structuredClone(m); if (m instanceof Float32Array) sent.push(m); p.tell(m) } } }; a.frame('play', h, H, 0, false, []) // the page has always sent a frame before the first counts
  return { p, a, h, sent, tick(c = {}) { a.effects(Object.assign(new Uint32Array(32), c)); a.frame('play', h, H, 0, false, []); return null }, still(state) { a.frame(state, h, H, 0, false, []); return null } }
}

test('every region has a whole song', () => {
  assert.equal(SONG.length, 10); const beats = (l) => l.reduce((a, [, d]) => a + d, 0)
  for (const [i, s] of SONG.entries()) { assert.equal(beats(s.tune), 128, `tune ${i} is eight bars`); for (const k of ['tuneBy', 'theme', 'bridge', 'vamp']) assert.equal(s[k].split(' ').length, 8, `${k} ${i}`); for (const f of [...s.ost, ...s.high, ...s.arpf, ...s.low, s.stab, ...Object.values(s.drums).flat()]) assert.equal(f.length, s.steps, `a figure in song ${i}: ${f}`) }
  for (const l of [THEME, BRIDGE, HEALED]) assert.equal(beats(l) % 16, 0); for (const g of Object.values(GIANT)) assert.equal(beats(g.line), 32); for (const n of Object.values(NEED)) assert.equal(n.split(' ').length, PARTS.length)
  assert.equal(new Set(SONG.map((s) => s.key + '/' + s.bpm)).size, 10, 'no two regions share both key and tempo')
})
test('five thousand kills a second stay inside the voices there are', () => {
  const p = player(), top = play(p, 9, (t, i) => row({ killRate: 5000, heat: 1, hits: 60, crits: 20, killPan: Math.sin(t), casts: 1 + (i % 7) + 16 * (i % 8), school: i % 8, boss: t > 4 ? 26 : 0 }, { 0: 9, 2: 80, 3: 6, 7: 4, 8: 2, 9: i % 40 === 0 ? 1 : 0, 10: 1, 11: 1, 12: 1, 13: 5, 14: i === 241 ? 1 : 0, 15: 1, 21: 2, 24: 9 }))
  assert.ok(p.eng.most <= 64, `${p.eng.most} voices`); assert.ok(top <= .9, `peak ${top}`); play(p, 1, () => row({ state: STATE.loading })); play(p, 5); assert.ok(p.eng.live <= 40, 'the crowd falls silent afterwards')
})
test('every region, colossus, passage and ending plays', () => {
  for (let r = 0; r < 10; r++) { const p = player(); p.tell({ region: r }); play(p, 1.6, (t) => row({ heat: r / 9, killRate: 10 ** (r / 3), boss: t > .6 ? 26 + (r % 8) : 0, hp: .2 }, { 14: 0 })); assert.equal(p.score.region, r); assert.ok(p.eng.started > 20) }
  const p = player(); let st = STATE.title; for (const [name, o, c] of [['title'], ['play'], ['offer', {}, { 1: 1 }], ['play', {}, { 1: 1 }], ['pause'], ['play', { fused: 1 }], ['play', { event: 3 }, { 20: 1 }], ['play', {}, { 16: 1, 17: 1, 22: 1, 23: 1 }], ['dead', {}, { 5: 1 }], ['title'], ['play'], ['won'], ['play']]) { st = STATE[name]; let once = true; play(p, .5, () => { const m = row({ state: st, ...(once ? o : {}) }, once ? c : {}); once = false; return m }) } assert.equal(p.score.mode, 'play')
})
test('a crossing is made on a bar line, takes one bar, and the music goes on', () => {
  const p = player(); p.score.log = []; play(p, 24, (t) => { if (t > 3 && p.score.want !== 6) return { region: 6 }; return row({ heat: .6 }) }); assert.equal(p.score.region, 6); assert.equal(p.score.key, SONG[6].key); const turns = () => p.score.log.filter((b) => b.sec === 'turn').length
  assert.equal(turns(), 1, 'the crossing is one bar long'); assert.notEqual(p.score.sec, 'turn'); assert.ok(p.score.tune.length || p.score.log.some((b) => b.region === 6 && b.sec !== 'groove'), 'tunes come back on the other side')
  p.tell({ region: 0 }); let back = false; play(p, 14, () => { if (!back && p.score.sec === 'turn') { back = true; return { region: 6 } } return row({ heat: .6 }) }); assert.ok(back); assert.equal(turns(), 2); assert.equal(p.score.region, 6, 'a hero who turns round stays'); assert.notEqual(p.score.sec, 'turn')
})
test('a choice or a pause in front of a colossus leaves its music playing', () => {
  for (const menu of ['offer', 'pause']) {
    const { p, h, tick, still } = page(); play(p, 1, () => tick()); h.set([26, 1000, 1000, 15, 0], H.boss); let first = true; play(p, 6, () => { const c = first ? { 14: 1 } : {}; first = false; return tick(c) }); assert.equal(p.score.boss, 26)
    play(p, 1, () => still(menu)); play(p, 3, () => tick({ 2: 1 })); assert.equal(p.score.boss, 26, 'after ' + menu) // a click ends the menu between two frames, so play comes back with the counts first
  }
})
test('damage numbers are read as school, then critical', () => {
  const { p, a, sent, tick } = page(); a.hits(Float32Array.of(5, 1, 0, 9, 1, 0, -5, 1, 0, 30, 0, 1, 0, 2, 0, 20, 11, 0)); tick(); const r = sent.at(-1)
  assert.equal(r[AT.hits], 1, 'the ice hit, and not the healing'); assert.equal(r[AT.hitSchool], 1); assert.ok(r[AT.hitPan] > 0); assert.equal(r[AT.crits], 1, 'the fire critical'); assert.ok(r[AT.critPan] < 0)
})
test('an explosion is heard where it is and as what it is', () => {
  const burst = (x, count, kind, tint) => [x, 1, 0, count, kind, tint, 3, .2, 1, 0, 0, 0, 0, 0, 0, 0], hear = (...b) => { const { a, sent, tick } = page(); a.near(Float32Array.from(b.flat())); tick({ 13: 1 }); return sent.at(-1) }
  let r = hear(...Array.from({ length: 12 }, () => burst(12, 20, 3, 4))); assert.ok(Math.abs(r[AT.boomFar] - 12) < .01, `heard at ${r[AT.boomFar]} m`); assert.ok(r[AT.boomPan] > .3); assert.equal(r[AT.school], 4); assert.ok(Math.abs(r[AT.killFar] - 12) < .01)
  r = hear(burst(-12, 40, 1, 8)); assert.ok(Math.abs(r[AT.boomFar] - 12) < .01, 'a slam has a place though it has no school'); assert.ok(r[AT.boomPan] < -.3)
})
test('the page reads the records the simulation writes', async () => {
  const s = await open({ seed: 3 }), { a, sent, still } = page(); s.do(DO.minute, 0, 4); let bursts = 0, plain = 0, crits = 0, healed = 0, h = 0, c = 0
  for (let i = 0; i < 900; i++) {
    s.do(DO.heal, 0, 1); if (s.hud()[H.offers]) s.do(DO.skip); s.step(1 / 60, Math.cos(i * .02) * .6, Math.sin(i * .02) * .6, 0); const b = s.drain(0).slice(), n = s.drain(3).slice(); for (const k of [1, 4]) s.drain(k); assert.equal(b.length % 16, 0); for (let k = 0; k < b.length; k += 16) { bursts++; assert.ok(Number.isInteger(b[k + 4]) && b[k + 4] < 32 && Number.isInteger(b[k + 5]) && b[k + 5] < 40, `kind ${b[k + 4]}, tint ${b[k + 5]}`) }
    for (let k = 0; k < n.length; k += 6) if (n[k + 4] > 7) healed++; else if (n[k + 5]) crits++; else plain++; a.near(b); a.hits(n); still('play'); h += sent.at(-1)[AT.hits]; c += sent.at(-1)[AT.crits]
  }
  assert.ok(bursts > 50 && plain > 50 && crits > 0, `${bursts} bursts, ${plain} hits, ${crits} criticals`); assert.deepEqual([h, c], [plain, crits])
})
test('the page can call everything before there is any sound', () => {
  const a = new Audio({ master: .5 }), sent = []; a.effects(new Uint32Array(24)); a.set('music', .2); a.duck(true); a.duck(false); a.ui(1); a.region = 3; a.near(new Float32Array(32)); a.zaps(new Float32Array(12)); a.hits(new Float32Array(12)); assert.equal(a.region, 3)
  a.ac = { state: 'running' }; a.node = { port: { postMessage: (m) => sent.push(structuredClone(m)) } }; const c = new Uint32Array(24); c[2] = 5; a.effects(c); assert.equal(sent.at(-1)[2], 5, 'counts alone are enough'); assert.equal(sent.at(-1)[AT.state], STATE.play); a.effects(new Uint32Array(32)); assert.equal(sent.at(-1)[2], 0, 'and are not sent twice')
})

// The sound engine without a browser: the music is well formed, the voices stay within their number, and nothing is ever not a number.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.window ??= globalThis; globalThis.document ??= { hidden: false }; globalThis.addEventListener ??= () => {}
const { Player } = await import('../web/src/audio/worklet.js'), { ORDER } = await import('../web/src/audio/bake.js'), { AT, STATE } = await import('../web/src/audio/fx.js'), { SONG, GIANT, NEED, PARTS, THEME, BRIDGE, HEALED } = await import('../web/src/audio/songs.js'), { Audio } = await import('../web/src/audio.js')
const SR = 48000, LOOPS = new Set(['strings', 'ooh', 'aah', 'drone', 'horn', 'fiddle', 'flute', 'reed', 'voice', 'organ', 'metal', 'glass', 'sub', 'crush', 'quake', 'wind']), PITCHED = new Set([...LOOPS, 'bell', 'celesta', 'harp', 'pluck', 'spicc', 'brass', 'bass', 'lute', 'wood', 'ice', 'gem', 'braam'].filter((k) => !['crush', 'quake', 'wind'].includes(k)))
/** Stand-ins for the drawn instruments, so the test takes a moment and not half a minute. */
const stub = (k) => { const n = LOOPS.has(k) ? 4800 : 12000, l = Int16Array.from({ length: n }, (_, i) => 20000 * Math.sin(i * .05) * (LOOPS.has(k) ? 1 : Math.exp(-i / 3000))), z = { l, g: 1, ...(PITCHED.has(k) ? { m: 60 } : {}), ...(LOOPS.has(k) ? { loop: [0, n] } : {}) }; return { sr: SR, zones: PITCHED.has(k) ? [z] : Array.from({ length: 18 }, () => ({ ...z })) } }
const player = () => { const p = new Player(SR); for (const k of ORDER) p.tell({ add: k, inst: stub(k) }); p.tell({ region: 0 }); return p }
const row = (o = {}, c = {}) => { const r = new Float32Array(AT.size); r[AT.hp] = 1; r[AT.state] = STATE.play; for (const k in o) r[AT[k]] = o[k]; for (const k in c) r[k] = c[k]; return r }
/** Runs for `secs`, asking `f(t, frame)` for a message sixty times a second. Returns the loudest sample. */
function play(p, secs, f = () => null) { const l = new Float32Array(128), r = new Float32Array(128); let top = 0, frame = 0; for (let i = 0; i < secs * SR / 128; i++) { const t = i * 128 / SR; if (t * 60 >= frame) { const m = f(t, frame++); if (m) p.tell(m) } p.process(l, r, 128); let sum = 0; for (let k = 0; k < 128; k++) { const a = Math.abs(l[k]), b = Math.abs(r[k]); sum += a + b; if (a > top) top = a; if (b > top) top = b } if (!Number.isFinite(sum)) assert.fail('not a number at ' + t) } return top }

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
test('a crossing is made on a bar line and arrives', () => { const p = player(); play(p, 24, (t) => { if (t > 3 && p.score.want !== 6) return { region: 6 }; return row({ heat: .6 }) }); assert.equal(p.score.region, 6); assert.equal(p.score.key, SONG[6].key) })
test('the page can call everything before there is any sound', () => {
  const a = new Audio({ master: .5 }), sent = []; a.effects(new Uint32Array(24)); a.set('music', .2); a.duck(true); a.duck(false); a.ui(1); a.region = 3; a.near(new Float32Array(24)); a.zaps(new Float32Array(12)); a.hits(new Float32Array(12)); assert.equal(a.region, 3)
  a.ac = { state: 'running' }; a.node = { port: { postMessage: (m) => sent.push(structuredClone(m)) } }; const c = new Uint32Array(24); c[2] = 5; a.effects(c); assert.equal(sent.at(-1)[2], 5, 'counts alone are enough'); assert.equal(sent.at(-1)[AT.state], STATE.play); a.effects(new Uint32Array(32)); assert.equal(sent.at(-1)[2], 0, 'and are not sent twice')
})

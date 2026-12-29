import test from 'node:test'
import assert from 'node:assert/strict'
const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }
const { load, store, exportText, importText } = await import('../web/src/save.js')
test('a first visit gets a blank save', () => { const s = load(); assert.equal(s.embers, 0); assert.deepEqual(s.heroes, [0, 1, 2]) })
test('progress survives storage, export and import', () => { const s = load(); s.embers = 321; s.fusions.push(33, 41); s.settings.sens = 1.7; s.settings.binds = { up: 'KeyI' }; s.best = { m0: { kills: 9, time: 3 } }; store(s); assert.deepEqual(load(), s); assert.deepEqual(importText(exportText(s)), s) })
test('damaged storage does not lock the player out', () => { box.set('infinite-dread/1', '{nope'); assert.equal(load().embers, 0) })
test('text that is not a save is refused', () => { assert.throws(() => importText('hello')); assert.throws(() => importText(btoa('{"v":2}'))) })
test('a hostile save cannot smuggle markup', () => { const s = load(); const bad = { ...s, embers: 5, feats: ['<img src=x onerror=alert(1)>'], best: { m0: { kills: '<b>' }, '<i>': {} }, settings: { ...s.settings, quality: '<b>', binds: { up: '<img>' } } }; const out = importText(exportText(bad)); assert.equal(out.embers, 5); assert.ok(!JSON.stringify(out).includes('<')) })

// Damage and kills per ability at equal level against the same horde. node bench/abilities.mjs [level] [minute]
import { fork } from 'node:child_process'
import { open, H, DO } from './sim.mjs'
const lvl = +(process.argv[2] ?? 6), min = +(process.argv[3] ?? 6), out = []
const cat = (await open({ seed: 1, mode: 5 })).catalog()
const part = process.argv[4] === '--json' ? undefined : process.argv[4], N = 6
if (part === undefined) out.push(...(await Promise.all([...Array(N).keys()].map((i) => new Promise((ok) => fork(process.argv[1], [lvl, min, i]).on('message', ok))))).flat())
else for (let a = +part; a < 54; a += N) {
  let kills = 0, dealt = 0; for (const seed of [5, 9]) {
    const s = await open({ seed, hero: 0, mode: 5 }); s.do(DO.minute, 0, min); s.do(DO.population, 0, 900); s.do(DO.ability, a, a === 13 ? lvl - 1 : lvl)
    for (let i = 0; i < 1500; i++) { const h = s.hud(); if (h[H.offers]) s.do(DO.skip); s.do(DO.heal, 0, 1); const t = i / 60 * .5; s.step(1 / 60, Math.cos(t) * .6, Math.sin(t) * .6, 0); if (i % 30 === 0) for (const k of [0, 1, 3, 4]) s.drain(k) }
    const h = s.hud(); for (let k = 0; k < 6; k++) if (h[H.slot + k * 6] === a) { dealt += h[H.slot + k * 6 + 3] / 50; kills += h[H.slot + k * 6 + 4] / 50 }
  }
  out.push({ id: a, name: cat.abilities[a].name, tier: a < 32 ? 'base' : a < 50 ? 'fusion' : 'final', dps: Math.round(dealt), 'kills/s': +kills.toFixed(1) })
}
if (part !== undefined) { process.send(out); process.disconnect() } else for (const t of ['base', 'fusion', 'final']) { const L = out.filter((o) => o.tier === t).sort((a, b) => b.dps - a.dps), med = L[L.length >> 1].dps; console.log(t, 'median', med); console.log(L.map((o) => `  ${String(o.id).padStart(2)} ${o.name.padEnd(24)} ${String(o.dps).padStart(6)}  ${(o.dps / med).toFixed(2)}x  ${o['kills/s']}/s`).join('\n')) }
if (part === undefined && process.argv.includes('--json')) (await import('node:fs')).writeFileSync('/tmp/ab.json', JSON.stringify(out))

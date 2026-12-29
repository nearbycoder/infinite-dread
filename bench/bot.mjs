// Plays whole runs headlessly and prints the power curve. Step times are processor time: on a busy machine
// the clock on the wall mostly measures the neighbours. `[JOBS=1] node bench/bot.mjs [minutes] [runs] [skill]`
import { open, stream } from './sim.mjs'
const pct = (a, q) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * q)].toFixed(3)
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0
/** How many are close enough to see: the radar only lists a sample, so scale by how many it stands for. */
const around = (s, r) => { const h = s.hud(), v = s.radar(700), c = v.length / 3; let n = 0, all = 0; for (let k = 0; k < c; k++) if (v[k * 3 + 2] < 10) { all++; if (Math.hypot(h[22] - v[k * 3], h[24] - v[k * 3 + 1]) < r) n++ } return Math.round(n * Math.max(1, h[9] / Math.max(1, all))) }
export async function play({ seed, hero = 0, minutes = 20, mode = 0, god = false, skill = 1, watch }) {
  const s = await open({ seed, hero, mode }), cat = s.catalog()
  const dt = 1 / 60, rows = []
  let ang = 0, mx = 0, mz = 0, ts = [], sum = 0, n = 0, lastKills = 0, fused = [], flee = null, seen = [], ups = [], hot = []
  const parents = new Set(cat.fusions.flatMap(f => [f[0], f[1]]))
  for (let i = 0; i < minutes * 3600; i++) {
    let h = s.hud().slice()
    let g = 0; if (h[17] > 0) ups.push(h[5])
    while (h[17] > 0 && g++ < 8) {
      let best = 0, bs = -1
      const held = new Set(); for (let k = 0; k < 6; k++) if (h[48 + k * 6] >= 0) held.add(h[48 + k * 6])
      for (let k = 0; k < h[17]; k++) {
        const [kind, id, r, amt, price] = h.slice(84 + k * 5, 89 + k * 5)
        let v = { 1: 5, 2: 5, 3: 2.5, 4: 6, 5: 100, 6: 0 }[kind] + r * 0.9 + (kind == 2 ? amt : 0)
        if (kind == 3 && [0, 1, 2, 3].includes(id)) v += 2.5
        if (kind == 1) { if (held.size < 4) v += 4; if (cat.fusions.some(f => (f[0] == id && held.has(f[1])) || (f[1] == id && held.has(f[0])))) v += 4 }
        if (kind == 2 && parents.has(id)) v += 1.5
        if (skill < 1) v = Math.random() * 10
        if (price > h[7]) v = -1
        if (v > bs) { bs = v; best = k }
      }
      if (bs < 0) s.do(3); else { if (h[84 + best * 5] == 5) fused.push(cat.abilities[cat.fusions[h[85 + best * 5]][2]].name + '@' + (h[5] / 60).toFixed(1)); s.do(0, best) }
      h = s.hud().slice()
    }
    if (!h[21]) break
    if (i % 8 == 0) {
      const v = s.radar(700), c = v.length / 3; hot.push(h[30])
      let fx = 0, fz = 0, near = 0
      for (let k = 0; k < c; k++) if (v[k * 3 + 2] < 10) { const dx = h[22] - v[k * 3], dz = h[24] - v[k * 3 + 1], d = Math.hypot(dx, dz) + .1; if (d < 6) { const q = 1 / (d * d); fx += dx * q; fz += dz * q; near++ } }
      ang += 0.02
      const m = Math.hypot(fx, fz)
      const px = -h[22] * .004, pz = -h[24] * .004
      mx = Math.cos(ang) * .3 + (m > .05 ? fx / m * 1.3 : 0) + px; mz = Math.sin(ang) * .3 + (m > .05 ? fz / m * 1.3 : 0) + pz
      const l = Math.max(1, Math.hypot(mx, mz)); mx /= l; mz /= l
    }
    // Step out of danger circles, with a human's delay: they are only looked at a few times a second.
    if (i % 15 == 0) {
      const d = s.decals(); let ox = 0, oz = 0; flee = null
      for (let k = 0; k < d.length; k += 8) if (d[k + 3] == 4) { const dx = h[22] - d[k], dz = h[24] - d[k + 1], l = Math.hypot(dx, dz) + .01; if (l < d[k + 2] + 1.5) { const q = (d[k + 2] + 1.5 - l) / l + .2; ox += dx * q; oz += dz * q } }
      for (let k = 0; k < 3; k++) if (h[104 + k * 6] >= 0) { const dx = h[22] - h[107 + k * 6], dz = h[24] - h[108 + k * 6], l = Math.hypot(dx, dz) + .01; if (l < 15) { ox += dx / l * 3; oz += dz / l * 3 } }
      const l = Math.hypot(ox, oz); if (l > .05) flee = [ox / l, oz / l]
    }
    if (flee) [mx, mz] = flee
    if (god) s.do(13, 0, 1)
    const t = process.cpuUsage()
    s.step(dt, mx, mz, (h[29] > .7 || flee) && h[13] <= 0 ? 2 : 0)
    const u = process.cpuUsage(t), e = (u.user + u.system) / 1000; sum += e; n++; ts.push(e)
    watch?.(s.hud(), s)
    if (i % 4 == 0) stream(s, 1)
    if (i % 30 == 0) for (const k of [0, 1, 3, 4]) s.drain(k)
    if (i % 60 == 0) seen.push(around(s, 45))
    if ((i + 1) % 3600 == 0) {
      rows.push({ choices: ups.filter((t) => t > i / 60 - 60).length, min: (i + 1) / 3600, lvl: h[2], hp: `${h[0] | 0}/${h[1] | 0}`, foes: h[9], 'in 24m': med(hot), 'in 45m': med(seen), 'kills/s': +((h[6] - lastKills) / 60).toFixed(1), kills: h[6], menace: +h[31].toFixed(1), bosses: h[12], slain: h[34], shots: h[36], pets: h[37], 'ms p50': pct(ts, .5), 'ms p95': pct(ts, .95) })
      lastKills = h[6]; sum = n = 0; ts.length = hot.length = seen.length = 0
    }
  }
  const h = s.hud(), build = []
  for (let k = 0; k < 6; k++) if (h[48 + k * 6] >= 0) build.push(`${cat.abilities[h[48 + k * 6]].name} ${h[49 + k * 6]} (${(h[51 + k * 6] / h[32] * 100).toFixed(0)}%)`)
  const gaps = ups.slice(1).map((t, k) => t - ups[k]), early = gaps.filter((_, k) => ups[k] < 300)
  return { ups, gaps: early, rows, build, fused, died: !h[21], time: h[5] / 60, kills: h[6], level: h[2], peak: h[10], slain: h[34], sim: s }
}
if (import.meta.url === 'file://' + process.argv[1]) {
  const minutes = +(process.argv[2] ?? 18), runs = +(process.argv[3] ?? 6), skill = +(process.argv[4] ?? 1), god = process.argv[5] == 'god', only = process.argv[6]
  if (only === undefined) {
    // One process per run, side by side.
    const { execFile } = await import('node:child_process')
    // JOBS=1 on a machine that is busy with something else.
    const all = Math.min(runs, 8), jobs = Math.min(+(process.env.JOBS ?? 8), all), out = []; let next = 0
    const one = (i) => new Promise(r => execFile(process.execPath, [process.argv[1], minutes, 1, skill, god ? 'god' : 'mortal', i], (e, o, x) => r(o + x)))
    await Promise.all([...Array(jobs)].map(async () => { while (next < all) { const i = next++; out[i] = await one(i) } }))
    const runs_ = out.map((o) => JSON.parse(o.match(/^#(.*)$/m)?.[1] ?? '[]')), mid = []
    for (let k = 0; k < minutes; k++) { const r = runs_.map((q) => q[k]).filter(Boolean); if (r.length) mid.push(Object.fromEntries(['min', 'lvl', 'foes', 'in 24m', 'in 45m', 'kills/s', 'kills', 'choices', 'ms p50', 'ms p95'].map((c) => [c, +med(r.map((q) => q[c])).toFixed(2)]).concat([['alive', r.length]]))) }
    console.table(mid); console.log(out.join('').replace(/^#.*\n/gm, ''))
  } else {
    const i = +only, r = await play({ seed: 100 + i, hero: i % 8, minutes, skill, god })
    console.log('#' + JSON.stringify(r.rows))
    const w = r.rows.reduce((a, b) => Math.max(a, b['ms p95']), 0)
    console.log(`run ${i} hero ${i % 8}: ${r.died ? 'died' : 'alive'} at ${r.time.toFixed(1)} min, level ${r.level}, kills ${r.kills}, peak ${r.peak}, colossi ${r.slain}, worst minute p95 ${w} ms\n  first choice ${r.ups[0]?.toFixed(1)} s, second ${r.ups[1]?.toFixed(1)} s; first five minutes: every ${med(r.gaps).toFixed(0)} s, longest wait ${Math.max(0, ...r.gaps).toFixed(0)} s\n  ${r.build.join(', ')}\n  fusions: ${r.fused.join(', ') || 'none'}`)
  }
}

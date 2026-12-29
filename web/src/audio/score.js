// The conductor. Every step of a bar it decides who plays what, from the region, the danger and where the piece has got to.
import { BUS } from './engine.js'
import { CHORD, THEME, BRIDGE, HEALED, NEED, PARTS, SONG, TITLE, GIANT, FORM, HUNT } from './songs.js'
const { bed, lead, low, drum } = BUS, HIT = { X: 1, x: .72, o: .46, ',': .26 }, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
/** Where a sixteenth lands in other metres. */
const BEND = { 12.3: [0, 1, 2, 2, 3, 4, 5, 5, 6, 7, 8, 8, 9, 10, 11, 11, 12], 12.4: [0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12], 14.4: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 12, 13, 13, 14] }
/** Comfortable range and natural loudness of each player when carrying a tune. */
const VOICE = { horn: [50, 70, 1, .30], fiddle: [62, 86, .9, .26], flute: [67, 89, .95, .22], reed: [55, 77, .95, .24], voice: [59, 81, .95, .5], brass: [41, 62, 1, .3], organ: [54, 78, .7, .2], celesta: [67, 90, 1, .5], bell: [52, 74, .9, .55], ice: [69, 93, .9, .5], wood: [57, 82, 1, .3], lute: [54, 77, 1, .3], harp: [54, 84, 1, .4], glass: [64, 86, .8, .5], aah: [55, 77, .9, .5], ooh: [55, 77, 1, .5], strings: [58, 84, 1, .4], braam: [26, 44, 1, .4] }, STRUCK = new Set(['celesta', 'bell', 'ice', 'wood', 'lute', 'harp', 'pluck'])
const parse = (s) => s.split(' ').map((bar) => bar.split(',').map((c) => { const [n, b] = c.split('/'), t = CHORD[n]; if (!t) throw new Error('no chord ' + n); return { t, root: b != null ? +b : t[0], name: c } }))
/** How big each passage is meant to feel, so full battle still has valleys in it. */
const SIZE = { intro: .8, groove: .84, tune: .9, theme: .98, bridge: .94, break: .74, build: .9, climax: 1.12, solo: .76, hunt: 1.05, toll: .9, dread: .8, dawn: 1.1, rest: .8, felled: 1.1 }
/** The same once more after the compressors, which would otherwise iron it flat. */
const LEVEL = { intro: .85, groove: .88, tune: .92, bridge: .94, break: .7, build: .86, climax: 1.03, solo: .8, hunt: .94, toll: .84, dread: .7, rest: .72 }
const DAWN = parse('I,vi I IV,V I I IV,V vi,IV I')
/**
 * Small turns on a written figure, rhythm kept, so no passage comes back quite the same: 0 as written, 1 fifths and
 * octaves trade places in the second half, 2 the notes of the second half run backwards, 3 answers itself a step higher every other bar.
 */
const TURNED = new Map(), turned = (f, how, odd) => {
  if (!how || (how === 3 && !odd)) return f; const id = how + f; let g = TURNED.get(id); if (g) return g; const c = [...f], h = c.length >> 1; if (how === 1) for (let i = h; i < c.length; i++) c[i] = { 2: '3', 3: '2', 4: '5', 5: '4' }[c[i]] ?? c[i]; else if (how === 2) { const at = []; for (let i = h; i < c.length; i++) if (c[i] !== '.') at.push(i); const n = at.map((i) => c[i]).reverse(); at.forEach((i, j) => (c[i] = n[j])) } else for (let i = h; i < c.length; i++) if (c[i] !== '.' && c[i] !== '0') c[i] = String(Math.min(8, +c[i] + 1))
  TURNED.set(id, g = c.join('')); return g
}
const need = Object.fromEntries(Object.entries(NEED).map(([k, v]) => [k, Object.fromEntries(v.split(' ').map((x, i) => [PARTS[i], x === '-' ? 9 : +x]))]))
/** Chords a colossus brings with it, for the one whose line would fight the usual ones. */
const OWN = Object.fromEntries(Object.entries(GIANT).map(([k, g]) => [k, { hunt: g.hunt && parse(g.hunt), toll: g.toll && parse(g.toll) }]))

export class Score {
  constructor(eng) {
    this.e = eng; this.songs = SONG.map((s) => this.ready(s)); this.title = this.ready(TITLE); this.mode = 'off'; this.region = 0; this.song = this.songs[0]; this.key = this.song.key; this.heat = 0; this.tier = 0; this.fall = 0; this.boss = 0; this.passes = 0; this.next = 0; this.k = 0; this.bar = 0; this.i = 0; this.form = []; this.sec = 'intro'; this.len = 8; this.bpm = this.song.bpm; this.chord = parse('i')[0][0]; this.pad = [50, 57, 62, 65]; this.cho = [62, 65, 69]; this.tune = []; this.log = null; this.low = 1; this.pulse = 0; this.want = 0; this.waited = 0; this.script = []
  }
  ready(s) { return { ...s, P: { tune: parse(s.tuneBy), theme: parse(s.theme), bridge: parse(s.bridge), vamp: parse(s.vamp), hold: parse('i i i i'), rise: parse('Vs Vs V V Vs Vs V V7'), hunt: parse('i i bII i i i bII V'), dread: parse('i cl/0 sharp cl/0'), toll: parse('i VI bII i') }, map: s.steps === 16 ? null : BEND[s.steps + '.' + s.beat] } }
  get step() { return 60 / this.bpm / this.song.beat } get barLen() { return this.step * this.song.steps } get rnd() { return this.e.rnd() }
  at(p) { return this.song.map ? this.song.map[Math.round(clamp(p, 0, 16))] : p }

  // ---- what the game asks for
  go(mode, region = this.region) { if (mode === this.mode && mode !== 'over' && mode !== 'dawn') return; const was = this.mode; this.mode = mode; this.region = this.want = region; this.waited = 0; this.script.length = 0; this.boss = 0; if (was !== 'off') this.e.hush(bed, drum, mode === 'play' ? .9 : 1.6); this.song = mode === 'title' ? this.title : this.songs[region]; this.key = this.song.key; this.bpm = this.song.bpm; this.passes = 0; this.begin(mode === 'title' ? 'dream' : mode === 'over' ? 'ash' : mode === 'dawn' ? 'dawn' : 'intro'); this.k = 0; this.next = (mode === 'over' ? 2.2 : mode === 'dawn' ? .7 : mode === 'play' && was === 'title' ? .5 : .06) * this.e.sr; this.space() }
  space() { const [rt, damp] = this.song.hall; this.e.hall.set(rt, damp); this.e.echoLen = Math.round(clamp(this.step * (this.song.beat === 3 ? 3 : 3) * this.e.sr, 4000, this.e.sr * 1.9)) }
  begin(kind) {
    this.passes = kind === 'again' ? this.passes + 1 : 0; const f = { dream: 'title title2 title', ash: 'ash ash2', dawn: 'dawn rest title title2', hunt: HUNT }[this.boss ? 'hunt' : kind] ?? FORM[(this.region + this.passes) % FORM.length]
    this.form = f.split(' '); if (kind === 'enter' || (kind === 'intro' && this.heat > .3)) this.form = this.form.slice(1); this.i = -1; this.bar = 1e9
  }
  wake(kind) { this.boss = kind; this.begin('hunt'); this.k = 0; this.form.unshift('wake'); this.cut() }
  fell() { this.boss = 0; this.begin('enter'); this.form.unshift('felled'); this.k = 0; this.cut() }
  /** Stop the current bar where it stands and start the next thing on the coming beat. */
  cut() { this.e.hush(bed, lead, .5); this.next = Math.max(this.next, .02 * this.e.sr) }

  // ---- time
  run(n) { if (this.mode === 'off') return; this.next -= n; while (this.next < 0) { const at = (this.next + n) / this.e.sr; this.tick(Math.max(0, at)); this.next += this.step * this.e.sr } for (let i = 0; i < this.script.length; i++) { const s = this.script[i]; s.t -= n / this.e.sr; if (s.t <= 0) { this.script.splice(i--, 1); s.f() } } }
  after(t, f) { this.script.push({ t, f }) }
  tick(at) {
    const S = this.song; if (this.k === 0) this.onBar(at); if (this.k === this.half && this.chords.length > 1) { this.chord = this.chords[1]; this.change(at, this.barLen - this.half * this.step) }
    this.play(at); this.struck = this.k; this.k++; if (this.k >= S.steps) { this.k = 0; this.bar++ }
  }
  onBar(at) {
    // Danger joins at once and leaves slowly, always on a bar line.
    const lv = [.10, .24, .40, .58, .76]; let t = 0; while (t < 5 && this.heat > lv[t]) t++; if (t > this.tier) { this.tier = t; this.fall = 0 } else if (t < this.tier && this.heat < lv[this.tier - 1] - .03) { if (++this.fall >= 3) { this.tier--; this.fall = 0 } } else this.fall = 0
    if (this.mode === 'play' && this.want !== this.region && !this.boss) { this.waited++; if (this.sec === 'turn') { this.region = this.want; this.waited = 0; this.song = this.songs[this.region]; this.bpm = this.song.bpm; this.space(); this.begin('enter') } else if (this.waited > 1 && (this.bar % 4 === 3 || this.waited > 3)) { const to = this.songs[this.want]; this.key = to.key; this.sec = 'turn'; this.len = 1; this.bar = 0; this.prog = parse('Vs,V'); this.tune = []; this.air = need.turn; this.held = 0; this.lift(at) } } else { this.waited = 0; if (this.sec === 'turn') { this.key = this.song.key; this.bar = 1e9 } }
    if (this.bar >= this.len) this.section(at)
    this.bpm += clamp((this.song.bpm * (1 + (this.boss ? .05 : 0) + (this.tier > 3 ? .02 : 0)) - this.bpm) * .5, -6, 6)
    const c = this.chords = this.prog[this.bar % this.prog.length], S = this.song; this.half = S.steps === 14 ? 8 : S.steps === 12 && S.beat === 4 ? 8 : S.steps / 2; this.chord = c[0]
    // A chord that stays is held, not struck again, unless somebody new has come in. One cut short is let go first.
    if (c.length === 1 && this.held > 0 && this.heldAt === this.tier) this.held--; else { if (this.heldTo - this.e.time > this.barLen * this.e.sr * .5) this.e.hush(bed, bed, .35); let j = 1; if (c.length === 1) while (j < 4 && this.bar + j < this.len) { const q = this.prog[(this.bar + j) % this.prog.length]; if (q.length > 1 || q[0].name !== c[0].name) break; j++ } this.held = j - 1; this.heldAt = this.tier; this.heldTo = this.e.time + j * this.barLen * this.e.sr; this.change(at, c.length > 1 ? this.half * this.step : this.barLen * j) }
    if (this.log) this.log.push({ t: this.e.time / this.e.sr + at, bar: this.bar, sec: this.sec, tier: this.tier, region: this.region, chord: c.map((x) => x.name).join(','), bpm: this.bpm })
  }
  section(at) {
    this.i++; if (this.i >= this.form.length) { if (this.mode === 'over') { this.i = 1 } else { this.begin('again'); this.i = 0 } } const S = this.song, s = this.sec = this.form[this.i], P = S.P, was = this.air; this.bar = 0; this.held = 0; this.len = { build: 4, wake: 3, felled: 6, turn: 1, dread: 8, title: 16, title2: 16, dawn: 8 }[s] ?? 8; this.air = need[{ title: 'intro', title2: 'intro', ash: 'break', ash2: 'break', dawn: 'climax', rest: 'intro', wake: 'dread', felled: 'climax' }[s] ?? s] ?? need.groove; this.nth = (this.nth ?? 0) + 1; this.e.size = LEVEL[s] ?? 1; this.soft = this.mode === 'title' || this.mode === 'over' || s === 'rest' || s === 'title'
    const pick = { tune: P.tune, solo: P.tune, theme: P.theme, climax: P.theme, bridge: P.bridge, break: this.passes & 1 ? P.bridge : P.theme, build: P.rise, hunt: OWN[this.boss]?.hunt ?? P.hunt, dread: P.dread, toll: OWN[this.boss]?.toll ?? P.toll, title: P.theme, title2: [...P.bridge, ...P.theme], ash: parse('i,d4/0 i iv VI VI V i i'), ash2: parse('i VI iv i'), wake: parse('i i cl/0'), felled: parse('I I IV,V I I I'), dawn: DAWN, rest: DAWN }[s]; this.prog = pick ?? [P.vamp, P.tune, P.vamp, P.theme][this.vamps = ((this.vamps ?? -1) + 1) % 4]
    // This passage's own habits: how its figures turn, two or three ghost strokes, and perhaps one bar where the drums hold their breath.
    const die = (n) => Math.floor(this.rnd * n), was2 = this.way; do this.way = { ost: die(4), high: die(4), arp: die(4), ghosts: Array.from({ length: 2 + die(2) }, () => [1 + die(S.steps - 1), .14 + .12 * this.rnd, die(3)]), stop: this.rnd < .4 && this.len === 8 ? 3 : -1 }; while (was2 && this.way.ost === was2.ost && this.way.arp === was2.arp)
    this.key = this.song.key; this.cast(s); if (s === 'climax' || s === 'theme' || (s === 'groove' && was?.bass > 4)) this.land(at, s === 'climax' ? 1 : .6)
  }
  /** Who sings, what, and how it is varied this time. */
  cast(s) {
    const S = this.song, odd = (this.nth + this.passes) & 1, B = S.bend ?? {}, bend = (l) => l.map(([p, d]) => [p in B ? B[p] : p - 12 in B ? B[p - 12] + 12 : p, d]); let line = null, by = S.lead, two = S.second, how = 'plain'
    if (s === 'tune') { line = S.tune; [by, two] = odd ? [S.lead, S.second] : [S.second, S.lead]; how = this.passes ? 'turned' : 'plain' } else if (s === 'solo') { line = S.tune; how = 'turned'; by = odd ? S.second : S.lead } else if (s === 'theme') { line = bend(THEME); how = odd ? 'plain' : 'echo'; if (this.tier > 3 && !odd) by = 'horn' }
    else if (s === 'climax') { line = bend(THEME); by = 'horn'; two = S.lead === 'horn' ? 'fiddle' : S.lead } else if (s === 'bridge') { line = bend(BRIDGE); by = S.choir; two = S.lead } else if (s === 'intro') { line = bend(THEME); by = S.bells; how = 'broken' } else if (s === 'break') { line = this.passes & 1 ? bend(BRIDGE) : bend(THEME); by = odd ? 'voice' : S.lead; two = S.bells; how = 'broken' }
    else if (s === 'title') { line = THEME; by = this.i ? 'horn' : 'celesta'; two = 'celesta' } else if (s === 'title2') { line = [...BRIDGE, ...THEME]; by = 'voice'; two = 'horn' } else if (s === 'ash') { line = [[12, 6], [5, 2], [6, 8], [7, 16], [12, 6], [4, 2], [5, 8], [3, 16], [12, 6], [2, 2], [3, 8], [2, 16], [0, 16], [0, 16]]; by = 'voice'; two = 'bell' } else if (s === 'rest') { line = HEALED; by = 'flute'; two = 'harp' } else if (s === 'ash2') { line = bend(THEME); by = 'celesta'; how = 'broken' } else if (s === 'dawn' || s === 'felled') { line = s === 'dawn' ? HEALED : HEALED.slice(0, 10).concat([[12, 4]]); by = 'horn'; two = 'fiddle' }
    else if (this.boss && (s === 'hunt' || s === 'wake' || s === 'toll' || s === 'dread')) { const G = GIANT[this.boss] ?? GIANT[26]; line = s === 'wake' ? [['-', 16], ...G.line] : G.line; by = s === 'wake' ? 'braam' : G.by; two = 'brass'; how = 'giant' }
    this.by = by; this.two = two; this.tune = line ? this.write(line, how, s) : []
  }
  /** Turn a written line into timed notes: metre, register, ornament. */
  write(line, how, s) {
    const S = this.song, out = [], R = VOICE[this.by] ?? VOICE.horn; let p = 0; for (const [n, d] of line) { if (n === '-') { p += d; continue } const bar = Math.floor(p / 16), a = this.at(p % 16), q = p + d, b = q % 16 ? this.at(q % 16) + S.steps * (Math.floor(q / 16) - bar) : S.steps * (q / 16 - bar); out.push({ bar, k: a, d: Math.max(1, b - a), n }); p = q }
    const bars = Math.ceil(p / 16), mean = out.reduce((v, q) => v + q.n * q.d, 0) / out.reduce((v, q) => v + q.d, 0), mid = (R[0] + R[1]) / 2; let up = this.key; while (up + mean + 6 < mid) up += 12; while (up + mean - 6 > mid) up -= 12; const hi = Math.max(...out.map((q) => q.n)); if (up + hi > R[1] + 3) up -= 12
    for (const q of out) q.m = up + q.n; this.repeat = bars; if (how === 'broken') return out.filter((q) => ((q.bar >> 1) + (this.nth >> 1)) % 2 === 0); if (how === 'giant') return out
    if (how === 'turned') { const extra = []; out.forEach((q, i) => { const nx = out[i + 1]; if (q.d >= 6 && nx && this.rnd < .62) { const gap = nx.m - q.m, st = Math.max(1, Math.round(S.beat / 2)), via = this.scale(nx.m, gap > 0 ? -1 : 1); if (Math.abs(gap) > 1 && via !== q.m) { q.d -= st; extra.push({ bar: q.bar, k: q.k + q.d, d: st, m: via, soft: 1 }) } else if (q.d >= 8) { const nb = this.scale(q.m, 1); q.d -= st * 2; extra.push({ bar: q.bar, k: q.k + q.d, d: st, m: nb, soft: 1 }, { bar: q.bar, k: q.k + q.d + st, d: st, m: q.m, soft: 1 }) } } }); out.push(...extra) }
    if (how === 'echo') out.filter((q) => q.bar % 2 === 0 && q.k > 0).forEach((q) => out.push({ bar: q.bar + 1, k: q.k, d: Math.min(4, q.d), m: q.m, reply: 1 })); return out
  }
  /** Next note of the region's own scale above or below a pitch. */
  scale(m, dir) { const S = this.song, set = S.set ??= [...new Set([...S.tune.map((q) => ((q[0] % 12) + 12) % 12), 0, 7])]; for (let i = 1; i < 5; i++) if (set.includes((((m + dir * i - S.key) % 12) + 12) % 12)) return m + dir * i; return m + dir * 2 }
  /** Pitch class set of the harmony sounding now, for effects that want to be in tune. */
  near(m, dir = 1) { const c = this.chord.t.map((t) => (this.key + t) % 12), five = [...c, (this.key + this.chord.t[0] + 14) % 12]; let q = Math.round(m); for (let i = 0; i < 12; i++) if (five.includes((((q + i * dir) % 12) + 12) % 12)) return q + i * dir; return q }

  // ---- harmony
  voices(old, t, lo, hi) {
    let best = null, cost = 1e9; const n = old.length, pcs = t.map((x) => (((this.key + x) % 12) + 12) % 12).slice(0, 4), use = pcs.length > n ? pcs.slice(pcs.length - n) : pcs
    for (let base = lo; base < lo + 12; base++) for (let inv = 0; inv < use.length; inv++) { const v = []; let m = base; for (let i = 0; i < n; i++) { const pc = use[(inv + i) % use.length]; while (((m % 12) + 12) % 12 !== pc) m++; v.push(m); m++ } for (const w of n > 3 ? [v, [v[0] - 0, v[1], v[2] + 12, v[3]].sort((a, b) => a - b), [v[0], v[1] + 12, v[2], v[3]].sort((a, b) => a - b)] : [v]) { let c = 0; for (let i = 0; i < n; i++) { c += Math.abs(w[i] - old[i]); if (w[i] > hi) c += (w[i] - hi) * 3; if (i && w[i] === w[i - 1]) c += 20; if (i && w[i] < 53 && w[i] - w[i - 1] < 5) c += 5 } if (c < cost) { cost = c; best = w } } } return best
  }
  bassOf(c = this.chord) { let r = this.key + c.root; while (r > 39) r -= 12; while (r < 28) r += 12; return r }
  on(part) { return this.tier >= (this.air?.[part] ?? 9) }
  change(at, secs) {
    const e = this.e, S = this.song, T = this.tier, c = this.chord, s = this.sec, r = this.bassOf(c), quiet = this.soft, arc = Math.min(1, .8 + .2 * this.bar / this.len) * (SIZE[s] ?? 1), g = (quiet ? .8 : .62 + .09 * T) * arc, L = secs + .06
    this.pad = this.voices(this.pad, c.t, 50, 71); this.cho = this.voices(this.cho, c.t, 57, 77)
    if (this.on('drone')) { e.play(S.air === 'clock' || S.air === 'city' ? 'organ' : 'drone', r, .26 * g, { bus: bed, a: .3, d: L, r: .7, cut: 260 + 160 * T, hall: .12, prio: 4 }); if (s === 'dread' || s === 'wake' || s === 'break') e.play('metal', r + 24 + (this.bar & 1 ? 7 : 0), .10 * g, { bus: bed, a: secs * .5, d: L, r: 1.2, hall: .7, prio: 2 }) }
    if (this.on('pad')) { const inst = T < 3 && S.pad ? S.pad : 'strings', soft = inst === 'metal' ? .55 : inst === 'glass' ? .6 : inst === 'organ' ? .72 : 1; this.pad.forEach((m, i) => e.play(i < 2 ? 'strings' : inst, m + (inst === 'glass' && i > 1 ? 12 : 0), (.25 - .012 * i) * g * (i < 2 ? 1 : soft), { bus: bed, a: T > 3 ? .12 : .45, d: L, r: .55, cut: 750 + 620 * T + 500 * (s === 'climax'), cutTo: 1000 + 900 * T + 900 * (s === 'climax'), cutT: secs, hall: .34, pan: [-.35, .35, -.15, .2][i], prio: 4 })) }
    if (this.on('choir') && this.by !== S.choir) { const big = s === 'climax' || s === 'hunt' || s === 'dread'; this.cho.forEach((m, i) => e.play(big ? 'aah' : S.choir, m, (.19 + .02 * T) * g * (big ? 1.1 : 1), { bus: bed, a: big ? .09 : .5, d: L, r: .6, cut: 1400 + 700 * T, hall: .55, pan: [-.4, .1, .45][i], prio: 3.6 })) }
    if (this.on('brass') && (s !== 'hunt' || this.bar % 4 === 0) && S.stab && this.air.brass < 6 && (this.bar % 2 === 0 || s === 'climax')) this.stabs = c; else this.stabs = null
    // An inner line that moves against the tune, chord tone to chord tone.
    if (this.on('ctr')) { const top = this.tune.find((q) => q.bar === this.bar % (this.repeat || 8))?.m ?? 70; let best = 60, bc = 99; for (const t of c.t) for (let m = ((this.key + t) % 12) + 48; m < 72; m += 12) { const d = Math.abs(m - (this.last ?? 60)) + (m % 12 === top % 12 ? 4 : 0) + (m === this.last ? 2 : 0); if (d < bc) { bc = d; best = m } } this.last = best; e.play(this.by === 'horn' ? 'strings' : 'horn', best, .2 * g, { bus: lead, a: .12, d: L * .96, r: .3, cut: 2600, hall: .4, pan: -.25, prio: 3 }) }
  }

  // ---- figures
  play(at) {
    const e = this.e, S = this.song, k = this.k, T = this.tier, s = this.sec, c = this.chord, st = this.step, b = this.bar, beat = k % S.beat === 0, half = this.soft, hum = () => at + this.rnd * .009, P = this.passes & 1, pick = (l, t) => l[clamp(t, 0, l.length - 1)], tone = (d, base) => { const t = c.t, n = Math.min(3, t.length), o = Math.floor(d / n); return base + t[d % n] + o * 12 }, lastBar = b === this.len - 1, way = this.way, held = b === way.stop && k >= S.beat && T > 1, dyn = (.62 + .076 * T) * (SIZE[s] ?? 1), grow = s === 'build' ? .55 + .45 * (b * S.steps + k) / (this.len * S.steps) : 1
    if (k === 0 && (lastBar || s === 'turn') && T > 0 && !half && s !== 'turn') this.lift(at)
    // low strings: the engine of the thing
    if (this.on('ost')) { const q = turned(pick(S.ost, T < 2 ? 0 : T < 4 ? 1 : 2), way.ost, b & 1)[k]; if (q !== '.') { let base = this.key; while (base > 42) base -= 12; while (base < 31) base += 12; const m = tone(+q, base), v = (beat ? .30 : .2) * dyn * grow * (.92 + this.rnd * .16); e.play(T < 2 ? 'pluck' : 'spicc', m, v * (T < 2 ? 1.25 : 1), { bus: low, at: hum(), cut: 900 + 900 * T, hall: .16, pan: .18, prio: 4 }); if (T > 2 && beat) e.play('spicc', m + 12, v * .62, { bus: low, at: hum(), hall: .2, pan: -.2, prio: 3 }) } }
    if (this.on('high')) { const q = turned(pick(S.high, T > 4 || s === 'build' ? 1 : 0), way.high, b & 1)[k]; if (q !== '.') { let base = this.key; while (base < 45) base += 12; while (base > 54) base -= 12; e.play('spicc', tone(+q, base), (beat ? .15 : .098) * dyn * grow, { bus: low, at: hum(), cut: 3800 + 800 * T, hall: .3, pan: -.38, prio: 2 }) } }
    if (this.on('arp') && !(T > 3 && s !== 'climax' && s !== 'build')) { const q = turned(pick(S.arpf, (this.nth + (P ? 1 : 0)) & 1), way.arp, b & 1)[k]; if (q !== '.') { let base = this.key; const lo = { harp: 48, pluck: 38, lute: 48, celesta: 60, glass: 60, ice: 67, wood: 50 }[S.arp] ?? 48; while (base < lo) base += 12; while (base >= lo + 12) base -= 12; const m = tone(+q, base); if (S.arp === 'glass') e.play('glass', m, .07, { bus: bed, at: hum(), a: .02, d: st * 1.5, r: .8, hall: .7, echo: .4, pan: this.rnd - .5, prio: 1 }); else e.play(S.arp, m, (beat ? .19 : .14) * (half ? .9 : 1) * (.9 + this.rnd * .2), { bus: bed, at: hum(), cut: 2200 + 700 * T, hall: .42, echo: .22, pan: .5 * Math.sin(k * 1.3 + b), prio: 2 }) } }
    // bass and sub
    if (this.on('bass')) { const q = pick(S.low, T < 3 ? 0 : T < 5 ? 1 : 2)[k]; if (q !== '.') { const r = this.bassOf(), acc = k === 0 ? 1 : .8; e.play('bass', r, .36 * dyn * acc * grow, { bus: low, at, d: st * 2.2, r: .09, cut: 320 + 260 * T, cutTo: 180 + 90 * T, cutT: .16, q: 1.1, prio: 5, tag: 'bass', max: 2 }) } }
    if (this.on('sub') && k === 0) e.play('sub', this.bassOf(), .34 * dyn * grow, { bus: low, at, a: .012, d: this.barLen * .92, r: .12, prio: 5, tag: 'sub', max: 2 })
    // drums
    const D = S.drums, fill = lastBar && T > 1 && k >= S.steps - S.beat * (T > 3 ? 2 : 1), lvl = clamp(T - 1 + (s === 'climax' ? 1 : 0) - (s === 'solo' || s === 'tune' ? 1 : 0), 0, 3)
    if (this.on('drum') && !half && !held) {
      if (T > 1 && !fill) for (const [g, w, i] of way.ghosts) if (g === k && (b + i) % 2 === 0) e.play(i ? 'tom' : 'frame', i * 2, w * dyn * grow, { bus: drum, at: hum(), hall: .24, pan: i - 1 || .1, prio: 2 })
      const v = (HIT[pick(D.taiko, lvl)[k]] ?? 0) * (fill ? .4 : 1), w = HIT[pick(D.tom, lvl)[k]] ?? 0, f = HIT[pick(D.frame, T > 2 ? 1 : 0)[k]] ?? 0; if (v) { e.play(v > .9 && k === 0 && T > 2 ? 'crowd' : 'taiko', 0, .62 * v * dyn * grow, { bus: drum, at: hum() * .6 + at * .4, hall: .2, prio: 5 }); if (v > .6) e.push('kick', .55 * v * dyn) }
      if (w && !fill) e.play('tom', w > .7 ? 0 : 2, .4 * w * dyn * grow, { bus: drum, at: hum(), hall: .22, pan: k % 3 === 1 ? -.35 : .3, prio: 3 }); if (f && (T < 4 || S.skin)) e.play('frame', k % 4 ? 2 : 0, .34 * f * (T < 2 ? 1 : .8), { bus: drum, at: hum(), hall: .2, pan: .22, prio: 3 })
      if (fill || s === 'turn' && k >= S.steps / 2) { const n = (k - (S.steps - S.beat * 2)) / (S.beat * 2); e.play(k & 1 ? 'tom' : 'taiko', k & 1 ? 3 : 1, (.24 + .34 * n) * dyn, { bus: drum, at: hum(), hall: .25, pan: k & 1 ? .4 : -.4, prio: 4 }) }
      if (s === 'build' && b > 1) e.play('tom', 1 + (k & 1) * 2, (.1 + .3 * (((b - 2) * S.steps + k) / (2 * S.steps)) ** 1.5) * dyn, { bus: drum, at: hum(), hall: .3, pan: k & 1 ? .3 : -.3, prio: 3 })
    }
    if (this.on('tick') && !half) { const v = HIT[pick(D.tick, clamp(T - 2, 0, 2))[k]] ?? 0; if (v) e.play(S.with, S.with === 'rim' ? 2 : 0, v * (S.with === 'rim' ? .14 : S.with === 'tick' ? .15 : .1) * (.8 + this.rnd * .4), { bus: drum, at: hum(), pan: k % 4 === 2 ? .42 : .28, hall: .08, prio: 2.2 }) }
    if (this.on('metal') && !half) { const v = HIT[pick(D.metal, T > 4 ? 1 : 0)[k]] ?? 0; if (v) e.play(S.air === 'ice' ? 'ice' : 'anvil', S.air === 'ice' ? this.near(84) : [-5, -3, 0][k % 3], v * .16, { bus: drum, at: hum(), pan: -.45, hall: .4, prio: 2 }) }
    if (this.stabs && S.stab[k] !== '.') { const v = HIT[S.stab[k]] * dyn, r = this.bassOf(); for (const [i, d] of [0, 7, 12 + (this.stabs.t[1] - this.stabs.t[0])].entries()) e.play('brass', r + 12 + d, .23 * v * (i ? .75 : 1), { bus: low, at: hum(), d: k === 0 ? st * S.beat * 1.6 : st * 2, r: .22, cut: 900 + 700 * T, hall: .35, pan: [.1, .3, -.2][i], prio: 4 }) }
    if (s === 'hunt' && k === 0 && b % 4 === 0) e.play('gong', -5, .22, { bus: drum, at, hall: .4, prio: 3 })
    this.sing(at)
  }
  sing(at) {
    const e = this.e, b = this.repeat ? this.bar % this.repeat : this.bar, T = this.tier, s = this.sec, k = this.k, st = this.step, calm = this.soft; if (!this.tune.length || !(this.on('lead') || calm || s === 'wake')) return; if (s === 'hunt' && (this.bar >> 1) & 1) return
    for (const q of this.tune) if (q.bar === b && q.k === k) {
      const who = q.reply ? this.two : this.by, V = VOICE[who] ?? VOICE.horn; let m = q.m; if (q.reply) { while (m < V[0]) m += 12; while (m > V[1]) m -= 12 } const v = V[3] * (.84 + .075 * T) * Math.max(.9, SIZE[s] ?? 1) * (q.soft ? .7 : 1) * (q.reply ? .6 : 1) * (.94 + this.rnd * .12) * (calm ? .85 : 1), d = q.d * st, hit = STRUCK.has(who), o = { bus: lead, at: at + this.rnd * .008, a: hit ? 0 : who === 'aah' || who === 'ooh' ? .16 : .02, d: hit ? undefined : d * .97, r: hit ? .3 : .22, hall: .4, echo: calm || T < 3 ? .34 : .16, pan: { horn: -.18, fiddle: .16, flute: .12, reed: .08, brass: .2 }[who] ?? 0, prio: 6, cut: who === 'horn' || who === 'brass' || who === 'braam' ? 1500 + 800 * T : 0 }
      e.play(who, m, v, o); if ((who === 'aah' || who === 'ooh') && s === 'bridge') e.play('strings', m, .22, { ...o, a: .1, cut: 4200 }); if (who === 'aah' && this.boss) e.play('brass', m - 12, .2, { ...o, a: 0, cut: 1400 }); if (who === 'bell' && this.boss && !q.reply) { e.play('bell', m + 12, .34, { ...o, pan: .2, prio: 5 }); for (const [n, i, w] of [[0, 'aah', .42], [-12, 'brass', .3], [7, 'aah', .24]]) e.play(i, m + n, w, { ...o, a: .03, d: Math.min(3, d * .7), r: 1.2, cut: i === 'brass' ? 1700 : 0, pan: n / 30, prio: 5 }) } // a drowned choir answers each toll
      if (this.on('dbl') && !q.reply) { const W = this.two, U = VOICE[W] ?? VOICE.fiddle; let n = m; while (n < U[0]) n += 12; while (n > U[1]) n -= 12; if (n === m && s === 'climax') n += n + 12 <= U[1] + 4 ? 12 : 0; e.play(W, n, U[3] * .66 * (.8 + .07 * T), { ...o, a: STRUCK.has(W) ? 0 : .03, d: STRUCK.has(W) ? undefined : d * .97, pan: -(o.pan || -.2), cut: W === 'brass' ? 2400 : 0, prio: 4 }) }
      if (s === 'climax' && T > 3) e.play('brass', m - (m > 58 ? 12 : 0), .2, { ...o, a: 0, cut: 1200 + 700 * T, pan: .28, prio: 4 }); if ((s === 'theme' || s === 'climax' || s === 'title') && q.k === 0) { let n = m; while (n < 55) n += 12; e.play(this.song.bells, n, .2, { ...o, a: 0, d: undefined, pan: .3, echo: .3, prio: 2, cut: 0 }) }
      if (s === 'dawn' || s === 'felled') { e.play('brass', m - 12, .2, { ...o, a: 0, cut: 2600, prio: 4 }) }
    }
  }
  /** The bar before something: a breath drawn in, landing exactly on the next downbeat. */
  lift(at) { const e = this.e, L = this.barLen, T = this.tier, m = this.sec === 'turn' ? 0 : -2, W = 2.17 * 2 ** (-m / 12); if (T < 2 && this.sec !== 'turn') return; e.play('swell', m, .1 + .03 * T, { bus: drum, at: at + Math.max(0, L - W), from: L < W ? 1 - L / W : 0, hall: .3, prio: 3 }) }
  land(at, v) { const e = this.e, T = this.tier; if (T < 2) return; e.play('crash', 0, .13 * v * (1 + .1 * T), { bus: drum, at, hall: .35, pan: -.2, prio: 3 }); if (T > 2) { e.play('crowd', -2, .5 * v, { bus: drum, at, hall: .35, prio: 5 }); e.push('kick', .7) } if (v > .9 && T > 3) e.play('gong', 0, .16, { bus: drum, at, hall: .4, prio: 3 }) }
}

// The foley artist. It hears how often things happened, where, and in what key the music is, and decides what is worth playing.
import { BUS } from './engine.js'
const { mass, cast, key, amb } = BUS, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
/** What the host sends each frame, as one row of numbers. Counts come first: ids 0..31 are the simulation's sounds. */
export const AT = { killRate: 32, hp: 33, heat: 34, fused: 35, killPan: 36, killFar: 37, boomPan: 38, boomFar: 39, zapPan: 40, zapFar: 41, bossPan: 42, bossFar: 43, school: 44, hits: 45, crits: 46, hitPan: 47, hitSchool: 48, critPan: 49, casts: 50, speed: 56, air: 57, fell: 58, ground: 59, boss: 60, bossHp: 61, event: 62, state: 63, glory: 64, size: 72 }
export const STATE = { title: 0, play: 1, offer: 2, pause: 3, dead: 4, won: 5, loading: 6 }
/** Weather: how loud and how bright the air is, how it moves, and which small lives are in it. */
const AIR = {
  kingdom: { v: .11, cut: 520, sway: .4, slow: 6, life: 0, every: 2.2, lv: .05, far: 26 }, wood: { v: .1, cut: 800, sway: .5, slow: 4, life: 12, every: 5, lv: .07, far: 0 }, sand: { v: .17, cut: 1700, sway: .6, slow: 5, life: 15, every: 11, lv: .05, up: 5 }, ember: { v: .13, cut: 330, sway: .3, slow: 3, life: 3, every: .4, lv: .07 }, ice: { v: .16, cut: 2300, sway: .7, slow: 7, life: 6, every: 4.5, lv: .07 },
  tide: { v: .2, cut: 1100, sway: .85, slow: 7.5, life: 9, every: 1.3, lv: .06, up: -2 }, city: { v: .07, cut: 380, sway: .3, slow: 5, life: 15, every: 5, lv: .06, up: -5 }, void: { v: .14, cut: 240, sway: .5, slow: 11, life: 15, every: 8, lv: .05, up: -12 }, spore: { v: .08, cut: 640, sway: .4, slow: 5, life: 9, every: .6, lv: .055, up: -7 }, clock: { v: .08, cut: 300, sway: .2, slow: 4, life: -1, every: 1, lv: .05 },
}
const GROUND = [0, 0, 1, 2, 3, 4, 2, 2, 0, 5] // footsteps by region: grass, sand, stone, snow, water, iron
const near = (d) => 1 / (1 + (Math.max(0, d) / 24) ** 1.6), dull = (d) => (d > 14 ? 14000 / (1 + (d - 14) / 14) : 0)

export class Fx {
  constructor(eng, score) { this.e = eng; this.s = score; this.last = new Float64Array(72).fill(-9); this.rate = 0; this.state = STATE.loading; this.chain = 0; this.pitch = 0; this.school = { nova: 0, vortex: 5, zone: 3, strike: 0 }; this.busy = 0; this.foot = 0; this.beat = -1; this.sum = 0; this.hp = 1; this.beds = {}; this.airT = 0; this.lifeT = 1; this.farT = 9; this.air = null; this.event = 0; this.bossKind = 0; this.gain = this.up = 1 }
  get now() { return this.e.time / this.e.sr }
  /** True if enough time has gone by since this sort of sound last played. */
  ok(i, gap) { const t = this.now; if (t - this.last[i] < gap) return false; this.last[i] = t; return true }
  r(a = 1) { return (this.e.rnd() * 2 - 1) * a }
  p(name, m, v, o) { return this.e.play(name, m, v * this.gain, o) }
  /** Play a cue, more gently the sooner it comes after the last of its kind. Ten levels at once should not be ten fanfares. */
  cue(i, span, f) { const t = this.now, gap = t - this.last[i]; if (gap < .09) return; this.last[i] = t; this.gain = gap < span ? .42 + .58 * gap / span : 1; f(); this.gain = 1 }

  frame(a) {
    const e = this.e, S = this.s, st = a[AT.state], was = this.state; if (st !== was) this.enter(st, was, a[AT.heat]); const t = this.now, dt = Math.min(.1, t - (this.rowAt ?? t)); this.rowAt = t; this.busy *= Math.exp(-3.7 * dt)
    this.rate += (a[AT.killRate] - this.rate) * (1 - Math.exp(-5 * dt)); S.heat = a[AT.heat]; const big = Math.log10(1 + this.rate) / 3.7 // 0 quiet, 1 at five thousand a second
    this.big = clamp(big, 0, 1.05); e.carveTo = clamp((this.rate - 60) / 1500, 0, 1); const hurt = st === STATE.play && a[AT.hp] < .35 ? 1 - a[AT.hp] / .35 : 0; e.bus[mass].to = 10 ** ((-1.5 + 7.2 * this.big - 5 * hurt) / 20); e.bus[key].to = 1.45; const up = this.up = 1 + .8 * this.big // near death the crowd draws back; small sounds that matter rise with the noise
    // what the slots just did: which school and which shape
    for (let k = 0; k < 6; k++) { const q = a[AT.casts + k]; if (q > 0) this.fire((q - 1) % 16, Math.floor((q - 1) / 16)) }
    const kp = a[AT.killPan], kf = a[AT.killFar], bp = a[AT.boomPan], bf = a[AT.boomFar], sch = clamp(a[AT.school] | 0, 0, 7)
    if (a[0]) this.gem(a[0]); if (a[2]) this.kill(a[2], kp, kf); if (a[3]) this.killBig(a[3], kp, kf); if (a[AT.hits]) this.hit(a[AT.hits], a[AT.hitPan], a[AT.hitSchool]); if (a[AT.crits]) this.crit(a[AT.crits], a[AT.critPan])
    if (a[6] && !a[AT.casts] && !a[AT.casts + 1] && !a[AT.casts + 2] && !a[AT.casts + 3] && !a[AT.casts + 4] && !a[AT.casts + 5]) this.fire(0, sch)
    if (a[7] && this.ok(7, .06)) { const n = Math.min(3, a[7]); this.p('land', this.r(2.5), .3 * near(a[AT.zapFar]) * (.8 + .1 * n), { take: 4 + (e.rnd() * 2 | 0), bus: cast, pan: a[AT.zapPan] + this.r(.2), room: .3, prio: 2.6, tag: 'zap', max: 5, cut: dull(a[AT.zapFar]) }); if (n > 1) this.p('swing', this.r(4), .16, { take: 4 + (e.rnd() * 2 | 0), at: .03 + e.rnd() * .04, bus: cast, pan: -a[AT.zapPan], room: .3, prio: 1.6, tag: 'zap2', max: 3 }) }
    if (a[8] && this.ok(8, .09)) this.p('ring', this.r(1.2), .3 / (1 + this.busy * .25), { take: this.school.nova, bus: cast, room: .25, prio: 2.8, tag: 'ring', max: 4 })
    if (a[9] && !a[1] && !a[AT.fused] && this.ok(9, .3)) { this.p('boom', this.r(1), .5, { bus: cast, hall: .12, room: .3, prio: 5, tag: 'boom', max: 3 }); this.p('ring', -5, .3, { take: this.school.nova, bus: cast, room: .4, prio: 4 }); e.push('big', .55) }
    if (a[10] && this.ok(10, .22)) this.p('churn', this.r(1.5), .3 / (1 + this.busy * .2), { take: this.school.vortex, bus: cast, a: .06, room: .25, pan: this.r(.4), prio: 2.4, tag: 'churn', max: 3 })
    if (a[11] && this.ok(11, .3)) this.p('ray', S.near(50) - 50, .25, { bus: cast, cut: 6500, room: .3, prio: 3, tag: 'ray', max: 2 })
    if (a[12] && this.ok(12, .35)) { this.p('tear', this.r(1), .46, { bus: cast, room: .3, hall: .1, prio: 4.5, tag: 'tear', max: 2 }); e.push('big', .35) }
    if (a[13] && this.ok(13, .055)) { const n = a[13]; this.p('land', this.r(2.4), .36 * near(bf) * Math.min(1.35, .75 + .2 * Math.log2(1 + n)) / (1 + this.busy * .12), { take: sch * 2 + (e.rnd() * 2 | 0), bus: cast, pan: bp + this.r(.15), room: .3, prio: 2.7, tag: 'land', max: 7, cut: dull(bf) }); this.busy += .35 }
    if (a[15] && this.ok(15, .35)) { this.p('warn', S.near(60, -1), .27 * up, { bus: key, pan: a[AT.bossPan] * .5, room: .25, prio: 8, tag: 'warn', max: 2 }); this.p('roar', 5 + this.r(2), .16 * near(a[AT.bossFar] * .5), { bus: cast, pan: a[AT.bossPan], room: .4, prio: 4, tag: 'growl', max: 1 }); e.push('key', .8) }
    if (a[5]) return this.death(); if (a[4] && this.ok(4, .16)) { this.p('hurt', this.r(1), .38 * up * (1.15 - .3 * a[AT.hp]), { bus: key, room: .2, prio: 9, tag: 'hurt', max: 2 }); e.push('key', 1) }
    if (a[18]) this.p('dash', this.r(1.5), .22 - .08 * this.big, { bus: key, room: .15, pan: this.r(.2), prio: 6 }); if (a[19]) this.p('jump', this.r(1.5), .15, { bus: key, room: .1, prio: 5 }); if (a[AT.fell] > .5) this.p('touch', this.r(1.5), Math.min(.3, .06 + .018 * a[AT.fell]), { bus: key, room: .15, prio: 5 })
    if (a[21] && this.ok(21, .06)) { const n = Math.min(3, a[21]); for (let i = 0; i < n; i++) this.p('coin', [0, 2, 4][i] + this.r(.3), .1 * up, { at: i * .045, bus: key, room: .2, pan: .3 + this.r(.2), prio: 4, tag: 'coin', max: 4 }) }
    if (a[22]) this.cue(22, 2.5, () => { const n = S.near(65); this.p('wood', n, .22, { bus: key, room: .3, prio: 6 }); this.p('wood', S.near(n + 3), .24, { at: .09, bus: key, room: .3, prio: 6 }); this.p('ooh', S.near(n + 3), .12, { at: .05, a: .1, d: .3, r: .5, bus: key, room: .5, prio: 5 }) })
    if (a[AT.fused]) { this.fusion(); if (a[23]) this.p('lid', 0, .34, this.o(0, 0, .1)) } else if (a[23]) this.cue(60, 5, () => this.chest()); else if (a[AT.glory]) { this.lit = t; this.cue(61, 8, () => this.levelUp()) } else if (a[1]) { if (was === STATE.offer || t - (this.chose ?? -9) < .25) this.cue(62, 4, () => this.taken()); else if (t - (this.lit ?? -9) < 2.5) this.open(); else this.cue(61, 8, () => this.levelUp()) } if (a[17]) this.cue(63, 6, () => this.stone(st !== STATE.play))
    if (a[14] || (a[AT.boss] && a[AT.boss] !== this.bossKind && st === STATE.play && this.bossKind === 0 && was === STATE.play)) this.wake(a[AT.boss] || 26); else if (a[16]) this.felled(); this.bossKind = a[AT.boss]; if (!a[AT.boss] && S.boss && !a[16] && t - (this.woke ?? 0) > 4) { S.boss = 0; S.begin('enter'); S.bar = 1e9 }
    else if (st === STATE.play && S.mode === 'play' && a[AT.boss] && a[AT.bossHp] > 0 && !S.boss && t - (this.downAt ?? -99) > 6) S.wake(a[AT.boss]) // one fell, another is still standing
    if (a[24] > (a[AT.fell] > .5 ? 1 : 0) && this.ok(24, .06)) this.p('life', -7 + this.r(4), .3 * near(kf), { take: 6 + (e.rnd() * 3 | 0), bus: mass, pan: clamp(kp + this.r(.4), -.8, .8), room: .25, prio: 2, tag: 'shatter', max: 3 }) // a frozen body breaking
    if (a[25]) { this.paced = true; this.step(a[AT.heat]) } if (a[20]) this.happening(a[AT.event]); this.hp = a[AT.hp]; this.walk(a, dt)
  }
  /** Moving between play, choices, pause and the end. */
  enter(st, was, heat) {
    const e = this.e, S = this.s, T = STATE; this.state = st; if (was === T.offer) this.chose = this.now; e.muffle = st === T.offer ? .34 : st === T.pause ? .16 : 1; e.musicTo = st === T.offer ? .8 : st === T.pause ? .55 : 1; e.fxTo = st === T.pause ? .3 : st === T.offer ? .8 : 1
    if (st === T.title) S.go('title', 0); else if ((st === T.play || st === T.offer) && (S.mode !== 'play' || was === T.loading)) { this.rate = 0; if (was !== T.won || heat < .2) S.heat = S.tier = S.fall = 0; S.mode = 'title'; S.go('play', S.want) } else if (st === T.dead) { if (S.mode !== 'over') this.death() } else if (st === T.won) S.go('dawn'); else if (st === T.loading) e.hush(0, 3, .8)
    if (st !== T.play) this.rate *= .2
  }

  // ---- the crowd
  kill(n, pan, far) {
    this.sum += n; if (!this.ok(2, .034 + .05 * this.big)) return; const v = (.2 + .035 * Math.log2(n)) * (1 - .42 * this.big) * near(far * .6), k = Math.min(3, 1 + (n > 3) + (n > 14)); for (let i = 0; i < k; i++) this.p('kill', this.r(3) - 3 * this.big - i, v * (1 - i * .2), { at: i * (.008 + this.e.rnd() * .018), bus: mass, pan: clamp(pan + this.r(.45), -.9, .9), room: .12 + .1 * this.big, prio: 1.6, tag: 'kill', max: 9, cut: dull(far) })
  }
  killBig(n, pan, far) { this.sum += n * 4; if (this.ok(3, .08)) { this.p('killBig', this.r(2) - this.big, (.36 + .04 * Math.log2(n)) * near(far * .6), { bus: mass, pan: clamp(pan + this.r(.3), -.8, .8), room: .25, prio: 2.6, tag: 'killBig', max: 5, cut: dull(far) }); this.e.push('kick', .4) } }
  hit(n, pan, sch) { if (this.big < .75 && this.ok(40, .045)) this.p('hit', this.r(3) + [0, 5, 7, -4, -1, 4, 2, -2][clamp(sch | 0, 0, 7)], .11 * (1 - .5 * this.big), { bus: mass, pan: clamp(pan + this.r(.3), -.8, .8), room: .06, prio: 1, tag: 'hit', max: 4 }) }
  crit(n, pan) { if (this.ok(41, .07)) this.p('crit', this.r(1) + [0, 2, 4][this.e.rnd() * 3 | 0], (.2 + .02 * Math.min(4, n)) * (1 - .4 * this.big), { bus: mass, pan: clamp(pan + this.r(.25), -.8, .8), room: .2, prio: 2.4, tag: 'crit', max: 4 }) }
  /** Every pickup in a chain is the next note up of the chord that is sounding, so a sweep of the field becomes a run. */
  gem(n) {
    const t = this.now, gap = t - this.last[0]; if (gap < .052) return; this.last[0] = t; if (gap > .5) { this.chain = 0; this.pitch = this.s.near(74 + 11 * clamp(this.big * 1.6 - .5, 0, 1)) } const k = n > 8 ? 3 : n > 2 ? 2 : 1
    for (let i = 0; i < k; i++) { this.chain++; const top = this.pitch > 97; this.pitch = this.s.near(top ? 86 + (this.chain % 3) * 4 : this.pitch + 1); this.p('gem', this.pitch, .115 * this.up * (1 - .15 * i) * (1 - clamp((this.pitch - 84) / 40, 0, .35)), { at: i * .03, bus: key, room: .22, hall: .06, pan: clamp(.12 * Math.sin(this.chain * .9), -.5, .5), prio: 4.4, tag: 'gem', max: 6 }) } this.e.push('key', .22 + .3 * this.big)
    if (this.chain === 12 || this.chain === 28) this.p('celesta', this.s.near(86), .2, { bus: key, hall: .4, prio: 4.4 })
  }
  fire(beh, sch) {
    const e = this.e, S = this.school; if (beh === 2) S.nova = sch; if (beh === 6) S.vortex = sch; if (beh === 3) S.strike = sch; const crowd = 1 / (1 + this.busy * .35), o = { bus: cast, pan: this.r(.3), room: .18, prio: 2.1, tag: 'swing', max: 5 }; if (beh === 0 || beh === 4) { if (this.ok(42 + sch, .1)) this.p('swing', this.r(2), .24 * crowd, { ...o, take: sch * 2 + (e.rnd() * 2 | 0) }) } else if (beh === 3) { if (this.ok(50 + sch, .2)) this.p('swing', 5 + this.r(2), .11 * crowd, { ...o, take: sch * 2, hall: .1 }) }
    else if (beh === 5) { if (this.ok(58, .3)) this.p('churn', 2 + this.r(2), .2 * crowd, { ...o, take: sch, tag: 'churn', max: 3, a: .05, d: .8, r: .5 }) } else if (beh === 9) { if (this.ok(59, .3)) this.p('land', 3, .2, { ...o, take: 12 }) } this.busy += .5
  }

  // ---- moments
  o(t, pan = 0, hall = .4) { return { at: t, bus: key, pan, hall, room: .15, prio: 7 } }
  levelUp() { const S = this.s; let base = S.key + S.chord.t[0]; while (base < 58) base += 12; while (base > 69) base -= 12; [0, 7, 12, 14, 19, 24].forEach((n, i) => { this.p('celesta', base + n, .24 + i * .012, this.o(i * .052, -.4 + i * .16)); this.p('harp', base + n - 12, .2, this.o(i * .052, .4 - i * .16)) }); for (const n of [0, 7, 14]) this.p('strings', base + n, .13, { ...this.o(.12), a: .22, d: .55, r: .9, cut: 3800 }); this.p('taiko', -3, .3, this.o(0)); this.p('gem', base + 36, .1, this.o(.34)); this.e.push('big', .4) }
  /** The choice itself, when the burst of light came first. */
  open() { const m = this.s.near(62); this.p('harp', m, .2, this.o(0, -.2)); this.p('harp', this.s.near(m + 4), .2, this.o(.06, .2)); this.p('tap', -4, .2, this.o(0)) }
  taken() { const S = this.s; let base = S.key + S.chord.t[0]; while (base < 55) base += 12; while (base > 66) base -= 12; this.p('harp', base, .28, this.o(0, -.2)); this.p('harp', base + 7, .26, this.o(.045, .1)); this.p('celesta', base + 19, .18, this.o(.09, .25)); this.p('frame', -3, .34, this.o(0)); this.p('tap', 0, .3, this.o(0)) }
  /** Four leaps in a breath, the last one landing in the major. */
  fusion() { const S = this.s; let b = S.key; while (b < 48) b += 12; while (b > 58) b -= 12; [[0, 7], [0, 8], [0, 10], [0, 12]].forEach(([x, y], i) => { this.p('brass', b + x, .2 + .03 * i, { ...this.o(i * .15, -.2), d: .1, r: .12, cut: 2400 + 500 * i }); this.p('celesta', b + y + 12, .26, this.o(i * .15 + .072, .25)); this.p('spicc', b + y, .24, this.o(i * .15 + .072, .1)) }); const t = .62; this.p('swell', 0, .16, { ...this.o(0), from: .7 }); for (const [n, w] of [[-12, .26], [0, .26], [7, .22], [16, .2]]) this.p('brass', b + n, w, { ...this.o(t, n > 0 ? .25 : -.1), d: .8, r: .6, cut: 4200 }); for (const n of [12, 16, 19, 24]) this.p('aah', b + n, .15, { ...this.o(t, (n - 18) / 14), a: .05, d: .9, r: 1.2 }); [12, 19, 24, 28, 31].forEach((n, i) => this.p('celesta', b + n + 12, .2, this.o(t + .05 + i * .05, -.4 + i * .2))); this.p('crash', 0, .2, this.o(t)); this.p('boom', 0, .42, this.o(t, 0, .2)); this.p('crowd', 0, .5, this.o(t)); this.e.push('big', 1); this.s.after(.62, () => this.e.push('big', 1)) }
  chest() { const S = this.s; this.p('lid', this.r(1), .34, this.o(0, 0, .1)); let m = S.near(67); for (let i = 0; i < 9; i++) { this.p(i % 3 === 2 ? 'ice' : 'celesta', m, .2 - i * .006, this.o(.27 + i * .055 + this.r(.008), -.5 + i * .12)); m = S.near(m + 1 + (i & 1)) } for (let i = 0; i < 5; i++) this.p('coin', this.r(2), .09, this.o(.32 + i * .07 + this.r(.02), this.r(.6), .1)); for (const n of [0, 7]) this.p('ooh', S.near(62) + n, .14, { ...this.o(.27), a: .12, d: .6, r: .8 }); this.e.push('big', .35) }
  stone(small) { const S = this.s; let b = S.key + S.chord.t[0]; while (b < 48) b += 12; while (b > 59) b -= 12; this.p('bell', b, small ? .2 : .34, this.o(0)); [0, 7, 12, 14, 19, 24].slice(0, small ? 3 : 6).forEach((n, i) => this.p('harp', b + n, .22, this.o(.04 + i * .07, -.4 + i * .16))); if (!small) { for (const n of [0, 7, 12, 14]) this.p('ooh', b + n, .15, { ...this.o(.05, n / 14 - .5), a: .35, d: 1, r: 1.4 }); this.p('swell', 2, .1, { ...this.o(0), from: .5 }); this.e.push('big', .5) } }
  wake(kind) { this.woke = this.now; const e = this.e, up = { 26: -2, 27: 3, 28: -4, 29: 0, 30: 5, 31: 2, 32: -1, 33: 1 }[kind] ?? 0; e.push('big', 1); this.p('roar', up, .6, { bus: key, room: .3, hall: .3, prio: 9 }); this.p('boom', -3, .5, this.o(0, 0, .3)); this.p('gong', -7, .4, this.o(.04, 0, .5)); this.p('crowd', -4, .7, this.o(0)); if (kind === 30) this.p('ring', -5, .4, { ...this.o(.4), take: 1 }); if (kind === 32) this.p('bell', 38, .5, this.o(.5)); this.s.wake(kind) }
  felled() {
    const e = this.e, t = this.downAt = this.now; e.push('big', 1.1); if (t - (this.fellAt ?? -99) < 8) { this.p('boom', -7, .55, this.o(0, 0, .3)); this.p('rubble', -3, .5, this.o(.04, 0, .2)); this.fellAt = -99; return } this.fellAt = t // first the blow, later the body reaching the ground
    this.p('boom', -5, .6, this.o(0, 0, .3)); this.p('rubble', 0, .5, this.o(.1, 0, .2)); this.p('roar', -7, .34, { ...this.o(.05), d: .9, r: 1.2 }); this.p('gong', -3, .42, this.o(.1, 0, .5)); this.p('crash', -2, .26, this.o(.02)); this.p('tear', -5, .3, this.o(.35)); this.s.fell(); this.s.next = Math.max(this.s.next, 1.7 * e.sr)
  }
  /** Something is announced: each kind of night has its own signal. */
  happening(k) {
    const S = this.s; let b = S.key; while (b < 45) b += 12; while (b > 56) b -= 12; const horn = (n, t, d) => { this.p('brass', b + n, .26, { ...this.o(t, -.15), d, r: .4, cut: 2300 }); this.p('horn', b + n + 12, .24, { ...this.o(t, .2), a: .05, d, r: .4 }) }; this.e.push('big', .7)
    if (k === 2) { for (let i = 0; i < 4; i++) this.p('ring', 9 - i * 4, .2, { ...this.o(i * .24, .8 - i * .5), take: 0, glide: -9, glideT: .7 }); this.p('boom', -2, .4, this.o(1.05)); horn(1, .1, .5); horn(0, .7, .8) } else if (k === 3) { this.p('gong', -9, .42, this.o(0, 0, .7)); for (const n of [0, 1, 6, 7]) this.p('aah', b + n + 6, .17, { ...this.o(.1, (n - 3) / 6), a: .8, d: 2.2, r: 1.6 }); this.p('metal', b, .2, { ...this.o(0), a: .5, d: 2, r: 1.5 }) }
    else if (k === 4) { this.chest(); for (let i = 0; i < 8; i++) this.p('coin', this.r(4), .1, this.o(.6 + i * .09, this.r(.7))) } else if (k === 5) { for (let i = 0; i < 10; i++) this.p(i % 3 ? 'frame' : 'taiko', -2, .2 + .03 * i, this.o(i * .13, .7 - i * .14)); horn(-5, .1, .7) } else if (k === 6) { this.p('tear', -3, .44, this.o(0)); this.p('metal', b + 1, .2, { ...this.o(.4), a: .1, d: 1.4, r: 1.2 }); horn(6, .5, .9) } else { horn(0, 0, .28); horn(7, .32, .28); horn(6, .64, 1); for (let i = 0; i < 6; i++) this.p('taiko', 0, .24 + .06 * i, this.o(.64 + i * .11, i & 1 ? .4 : -.4)) }
  }
  death() { const e = this.e; e.hush(BUS.mass, amb, .8); this.beds = {}; e.push('big', 1.2); this.p('boom', -7, .5, this.o(0, 0, .4)); this.p('swell', -7, .2, { ...this.o(0), from: .55 }); this.p('bell', this.s.key + (this.s.key < 36 ? 12 : 0), .4, this.o(1)); this.p('heart', 0, .5, this.o(.5, 0, .1)); this.p('heart', -3, .3, this.o(1.5, 0, .1)); this.s.go('over') }
  ui(k) { this.p('tap', k ? 2 : -3, .2, { bus: key, room: .12, prio: 6 }); if (k) this.p('gem', this.s.near(77), .045, { bus: key, room: .2, prio: 5 }) }

  // ---- feet, breath, weather and the roar of the crowd: called every block
  walk(a, dt) { if (this.paced) return; if (this.state !== STATE.play || a[AT.air] || a[AT.speed] < 1.5) { this.foot = .6; return } this.foot += a[AT.speed] * dt / 1.75; if (this.foot >= 1) { this.foot -= 1; this.step(a[AT.heat]) } }
  step(heat) { const g = GROUND[this.s.region] ?? 0; this.side = !this.side; this.p('step', this.r(2), .075 * (1 - .6 * clamp(heat, 0, 1)), { take: g * 3 + (this.e.rnd() * 3 | 0), bus: amb, pan: this.side ? .14 : -.14, room: .06, prio: .9, tag: 'step', max: 2 }) }
  bed(name, bus, v, cut, m = 0, extra) { const e = this.e, b = this.beds[name]; if (b && e.ride(b.q, b.id, v, .22, cut)) return; if (v < .01) return; const q = e.play(name.split(':')[0], m, 1, { bus, cut: cut ?? 0, a: .3, d: 1e6, r: .5, prio: 6, tag: name, from: e.rnd(), ...extra }); if (q) { q.lev = q.amp = 0; q.levTo = v; q.levK = .01; this.beds[name] = { q, id: q.id } } }
  run(n) {
    if (this.state === STATE.loading) return; const dt = n / this.e.sr, S = this.s, e = this.e, on = this.state === STATE.play ? 1 : 0, b = this.big ?? 0
    // Hundreds a second fuse into one moving thing: grain on top, weight below, and accents that fall in with the drums.
    if ((this.tick = (this.tick ?? 0) + 1) % 8 === 0) { const crowd = on * clamp((b - .34) / .66, 0, 1); this.bed('crush', mass, .36 * crowd ** 1.1, 900 + 5200 * crowd, -2); this.bed('quake', mass, on * .34 * clamp((b - .5) / .5, 0, 1), 200 + 260 * crowd); this.weather(dt * 8, on || this.state === STATE.title ? 1 : .4) }
    if (S.mode === 'play' && S.struck != null && S.struck !== this.beat) { this.beat = S.struck; const B = S.song.beat, acc = S.struck % B === 0 ? 1 : S.struck % (B >> 1 || 1) === 0 ? .72 : .5; if (on && this.sum > 7 && b > .4) { const v = clamp(Math.log2(this.sum) / 11, .2, .85) * acc; this.p('killBig', -4 + this.r(1.5), v * .5, { bus: mass, pan: this.r(.5), room: .3, prio: 2.5, tag: 'grid', max: 4 }); if (acc === 1 && this.sum > 60) this.p('boom', -1 + this.r(1), v * .26, { bus: mass, pan: this.r(.3), room: .3, prio: 3, tag: 'gridboom', max: 2 }) } this.sum = 0; if (on && this.hp < .35 && this.hp > 0 && S.struck % (B * (S.bpm > 100 ? 2 : 1)) === 0) { const v = .3 + .5 * (1 - this.hp / .35); this.p('heart', 0, v, { take: 0, bus: key, prio: 8, tag: 'heart', max: 2 }); this.p('heart', -2, v * .8, { take: 1, at: .17, bus: key, prio: 8, tag: 'heart2', max: 2 }); const m = S.near(86); for (const n of [0, 1]) this.p('glass', m + n, this.up * (.1 + .13 * (1 - this.hp / .35)), { a: .01, d: .1, r: .3, bus: key, room: .2, prio: 7, tag: 'dread', max: 4, pan: n ? .25 : -.25 }); e.push('big', .22 + .3 * (1 - this.hp / .35)) } }
    if (on) e.muffle = this.hp < .35 && this.hp > 0 ? .5 + .22 * (this.hp / .35) : 1
  }
  weather(dt, k) {
    const S = this.s, e = this.e, name = S.song.air, A = AIR[name] ?? AIR.kingdom, t = this.now, hush = k * (1 - .55 * clamp(S.heat, 0, 1)), sway = 1 + A.sway * (Math.sin(t * 6.283 / A.slow) * .6 + Math.sin(t * 2.1 / A.slow + 1) * .4); this.bed('wind', amb, A.v * hush * sway, A.cut * (.75 + .5 * sway * .5)); if (this.air !== name) { this.air = name; this.lifeT = 1; this.farT = 6 }
    if ((this.lifeT -= dt) < 0) { this.lifeT = A.every * (.4 + 1.2 * e.rnd()); if (A.life >= 0) this.p('life', (A.up ?? 0) + this.r(3), A.lv * hush * (.5 + e.rnd()), { take: A.life + (e.rnd() * 3 | 0), bus: amb, pan: this.r(.9), room: .35, hall: .12, prio: .8, tag: 'life', max: 3 }); else this.p('tick', this.r(1) - 5, A.lv * hush, { bus: amb, pan: this.r(.8), room: .5, prio: .8, tag: 'life', max: 3 }) }
    if (A.far && (this.farT -= dt) < 0) { this.farT = A.far * (.6 + .8 * e.rnd()); this.p('bell', S.key + 12, .07 * hush, { bus: amb, pan: this.r(.7), hall: .9, cut: 900, prio: .8 }) }
  }
}

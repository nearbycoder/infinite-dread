// The mixer. It runs on the audio thread, owns every voice, and allocates nothing while it plays.
// Voices go to buses, buses are shaped and ducked, and one limiter guards the end.
export const BUS = { bed: 0, lead: 1, low: 2, drum: 3, mass: 4, cast: 5, key: 6, amb: 7 }
const BUSES = 8, BLOCK = 128, LIVE = 64, SPARE = 16, dB = (x) => 10 ** (x / 20)

class Voice {
  constructor() { this.on = false; this.pos = this.rate = this.wait = this.amp = this.gl = this.gr = this.t = this.off = this.rel = this.atk = this.hall = this.room = this.echo = this.cut = this.cutTo = this.cutK = this.z1 = this.z2 = this.y1 = this.y2 = this.end = this.ls = this.le = this.prio = this.group = this.bus = this.pow = this.slide = this.id = 0; this.lev = this.levTo = this.levK = 1; this.l = this.r = this.tag = null; this.q = .7; this.dying = false }
}
/** Second-order filter with fixed coefficients for one stereo bus. */
class Eq {
  constructor(sr, type, f, q, g = 0) { this.s = new Float64Array(8); this.set(sr, type, f, q, g) }
  set(sr, type, f, q, g = 0) {
    const w = 2 * Math.PI * Math.min(f, sr * .45) / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), A = 10 ** (g / 40); let b0, b1, b2, a0, a1, a2
    if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a }
    else if (type === 'bell') { b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * c; a2 = 1 - a / A } else { const k = 2 * Math.sqrt(A) * a; b0 = A * ((A + 1) + (A - 1) * c + k); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - k); a0 = (A + 1) - (A - 1) * c + k; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - k }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this
  }
  run(L, R, n) { const { b0, b1, b2, a1, a2, s } = this; let a = s[0], b = s[1], c = s[2], d = s[3]; for (let i = 0; i < n; i++) { const x = L[i], y = b0 * x + a; a = b1 * x - a1 * y + b; b = b2 * x - a2 * y; L[i] = y; const u = R[i], v = b0 * u + c; c = b1 * u - a1 * v + d; d = b2 * u - a2 * v; R[i] = v } s[0] = Math.abs(a) < 1e-20 ? 0 : a; s[1] = Math.abs(b) < 1e-20 ? 0 : b; s[2] = Math.abs(c) < 1e-20 ? 0 : c; s[3] = Math.abs(d) < 1e-20 ? 0 : d }
}
/** Smooth level control: anything above the threshold is leaned on, never slapped. */
class Squeeze {
  constructor(sr, { at = -20, ratio = 3, a = .01, r = .2, make = 0 }) { this.at = at; this.k = 1 - 1 / ratio; this.a = 1 - Math.exp(-BLOCK / sr / a); this.r = 1 - Math.exp(-BLOCK / sr / r); this.make = dB(make); this.gr = 0; this.g = this.make }
  run(L, R, n) { let e = 0; for (let i = 0; i < n; i++) e += L[i] * L[i] + R[i] * R[i]; const over = 10 * Math.log10(e / (2 * n) + 1e-12) - this.at, want = over > 3 ? over * this.k : over > -3 ? (over + 3) ** 2 / 12 * this.k : 0; this.gr += (want - this.gr) * (want > this.gr ? this.a : this.r); const to = dB(-this.gr) * this.make, d = (to - this.g) / n; let g = this.g; for (let i = 0; i < n; i++) { g += d; L[i] *= g; R[i] *= g } this.g = to }
}
/** Reverb: four diffusers into eight delays that keep feeding each other, two of them drifting so it never rings. */
class Hall {
  constructor(sr, { size = 1, rt = 3, damp = .35, low = 160, pre = .018 }) {
    this.sr = sr; this.len = [.0297, .0371, .0411, .0437, .0533, .0617, .0683, .0797].map((t) => Math.round(t * size * sr)); this.line = this.len.map((n) => new Float32Array(n + 64)); this.at = new Int32Array(8); this.lp = new Float64Array(8); this.g = new Float64Array(8); this.x = new Float64Array(8)
    this.ap = [.0051, .0077, .0112, .0141].map((t) => new Float32Array(Math.round(t * sr * Math.sqrt(size)))); this.ai = new Int32Array(4); this.pre = new Float32Array(Math.max(1, Math.round(pre * sr))); this.pi = 0; this.hp = 0; this.hk = 1 - Math.exp(-2 * Math.PI * low / sr); this.ph = 0; this.set(rt, damp)
  }
  set(rt, damp) { this.rt = rt; this.damp = damp; for (let i = 0; i < 8; i++) this.g[i] = 10 ** (-3 * this.len[i] / this.sr / rt) }
  run(I, L, R, n, wet) {
    const { len, line, at, lp, g, x, ap, ai, pre, damp } = this; for (let i = 0; i < n; i++) {
      let v = pre[this.pi]; pre[this.pi] = I[i]; if (++this.pi >= pre.length) this.pi = 0; this.hp += (v - this.hp) * this.hk; v -= this.hp
      for (let k = 0; k < 4; k++) { const b = ap[k], j = ai[k], d = b[j], w = v + d * .62; b[j] = w; v = d - w * .62; ai[k] = j + 1 < b.length ? j + 1 : 0 }
      let s = 0; for (let k = 0; k < 8; k++) { const b = line[k], N = b.length; let p = at[k] - len[k]; if (k === 2 || k === 5) { const m = 9 + 8 * Math.sin(this.ph + k), j = Math.floor(p - m), f = p - m - j, a = j < 0 ? j + N : j, c = a + 1 < N ? a + 1 : 0; p = b[a] + (b[c] - b[a]) * f } else p = b[p < 0 ? p + N : p]; lp[k] += (p - lp[k]) * (1 - damp); x[k] = lp[k] * g[k]; s += x[k] } s *= .25
      for (let k = 0; k < 8; k++) { const b = line[k]; b[at[k]] = v * (k & 1 ? -.5 : .5) + x[k] - s + 1e-18; if (++at[k] >= b.length) at[k] = 0 }
      this.ph += 4.4 / this.sr; L[i] += (x[0] - x[2] + x[4] - x[6] + .4 * (x[1] - x[5])) * wet; R[i] += (x[1] - x[3] + x[5] - x[7] + .4 * (x[2] - x[4])) * wet
    }
  }
}

export class Engine {
  constructor(sr) {
    this.sr = sr; this.time = 0; this.bank = new Map(); this.v = Array.from({ length: LIVE + SPARE }, () => new Voice()); this.live = 0; this.most = 0; this.started = 0; this.stolen = 0; this.serial = 0; const f = () => new Float32Array(BLOCK)
    this.bus = Array.from({ length: BUSES }, () => ({ l: f(), r: f(), g: 1, to: 1 })); this.hallIn = f(); this.roomIn = f(); this.echoIn = f(); this.tl = f(); this.tr = f(); this.ml = f(); this.mr = f(); this.sl = f(); this.sr2 = f(); this.zero = f(); this.seed = 7
    this.hall = new Hall(sr, { size: 1.25, rt: 3.2, damp: .38 }); this.room = new Hall(sr, { size: .55, rt: 1.1, damp: .3, low: 220, pre: .004 }); this.wetHall = .34; this.wetRoom = .3
    this.echoL = new Float32Array(sr * 2); this.echoR = new Float32Array(sr * 2); this.ei = 0; this.echoLen = this.echoAt = this.echoWas = Math.round(sr * .4); this.ex = 1; this.e1 = this.e2 = this.e3 = this.e4 = 0
    this.vol = { master: 1, music: 1, sfx: 1 }; this.g = { master: 0, music: 1, sfx: 1, muffle: 1, mus: 1, fxs: 1 }; this.muffle = 1; this.musicTo = 1; this.fxTo = 1; this.size = 1; this.mf = new Float64Array(4)
    // Ducks: how far each thing pushes the others down, in decibels by bus.
    this.duck = { kick: { v: 0, r: .16, by: [2.6, .6, 1.4, 0, .8, 0, 0, 1] }, big: { v: 0, r: .75, by: [7, 5.5, 6, 4, 6, 2.5, 0, 6] }, key: { v: 0, r: .28, by: [2.4, 2.2, 1.2, 1.4, 5.5, 4, 0, 3] } }
    const E = (...a) => new Eq(sr, ...a)
    this.eq = [[E('hp', 85, .7), E('bell', 330, .8, -2.2), E('bell', 2900, .8, -2.5)], [E('hp', 110, .7), E('bell', 3000, .9, -1)], [E('hp', 26, .7), E('bell', 260, .9, -2)], [E('hp', 28, .7), E('bell', 420, .9, -2.4)], [E('hp', 48, .7), E('bell', 3100, .7, -4.5), E('shelf', 7000, .7, -4)], [E('hp', 40, .7), E('bell', 2700, .9, -2)], [E('hp', 90, .7)], [E('hp', 60, .7), E('shelf', 6000, .7, -3)]]
    this.air = E('shelf', 5200, .7, 2.5); this.side = E('hp', 130, .7); this.carve = E('bell', 2800, .7, 0); this.carved = 0; this.carveTo = 0
    this.sq = [null, null, new Squeeze(sr, { at: -21, ratio: 3, a: .02, r: .18 }), new Squeeze(sr, { at: -18, ratio: 2.5, a: .03, r: .14 }), new Squeeze(sr, { at: -24, ratio: 5, a: .006, r: .16 }), new Squeeze(sr, { at: -23, ratio: 3.5, a: .008, r: .2 }), new Squeeze(sr, { at: -17, ratio: 3.5, a: .012, r: .22, make: .8 }), null]; this.glue = new Squeeze(sr, { at: -17, ratio: 1.8, a: .04, r: .35 }); this.sum = new Squeeze(sr, { at: -15, ratio: 3, a: .03, r: .3, make: 3.2 })
    // Limiter: 32-sample steps, eight ahead, so the gain is already down when the peak arrives.
    this.lk = 8; this.dl = new Float32Array(32 * (this.lk + 1) + BLOCK); this.dr = new Float32Array(this.dl.length); this.di = 0; this.need = new Float64Array(this.lk + 2).fill(1); this.box = new Float64Array(this.lk).fill(1); this.ni = this.bi = 0; this.lg = 1; this.lgTo = 1; this.hold = 1; this.lastL = this.lastR = 0; this.ceil = .8; this.gr = 1
  }
  rnd() { let t = this.seed = (this.seed + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  add(name, inst) { inst.last = -1; this.bank.set(name, inst) }
  has(name) { return this.bank.has(name) }
  push(k, v) { const d = this.duck[k]; if (v > d.v) d.v = v }
  /** Start a voice. `m` is a pitch for pitched instruments, or a transposition in semitones for takes. */
  play(name, m, v, o = {}) {
    const b = this.bank.get(name); if (!b || !(v > .0008)) return null; const sfx = (o.bus ?? 0) >= BUS.mass; let z, k = 0
    if (b.zones[0].m != null) { let best = 1e9; const step = b.alt ?? 1; for (let i = 0; i < b.zones.length; i += step) { const d = Math.abs(b.zones[i].m - m); if (d < best) { best = d; k = i } } if (step > 1) { b.last = (b.last + 1) % step; k += b.last } z = b.zones[k]; m -= z.m } else { const n = b.zones.length; k = o.take ?? Math.floor(this.rnd() * n); if (k === b.last && n > 1 && o.take == null) k = (k + 1) % n; b.last = k; z = b.zones[k % n] }
    const q = this.slot(o.prio ?? 3, v, o.tag, o.max ?? 99, sfx); if (!q) return null; const sr = this.sr, pan = Math.min(1, Math.max(-1, o.pan ?? 0)), g = v * z.g
    q.on = true; q.dying = false; q.l = z.l; q.r = z.r ?? null; q.loop = !!z.loop; q.ls = z.loop ? z.loop[0] : 0; q.le = z.loop ? z.loop[1] : z.l.length; q.rate = 2 ** (m / 12) * b.sr / sr; q.slide = o.glide ? 2 ** (o.glide / 12 / ((o.glideT ?? .1) * sr / BLOCK)) : 1; q.slideN = o.glide ? Math.ceil((o.glideT ?? .1) * sr / BLOCK) : 0
    q.pos = o.from ? q.ls + o.from * (q.le - q.ls) : 0; q.wait = Math.round((o.at ?? 0) * sr); q.gl = g * (q.r ? Math.min(1, 1 - pan) : Math.cos((pan + 1) * .7854) * 1.2); q.gr = g * (q.r ? Math.min(1, 1 + pan) : Math.sin((pan + 1) * .7854) * 1.2)
    q.atk = o.a ? 1 / Math.max(1, o.a * sr) : 1; q.amp = q.env = o.a ? 0 : 1; q.lev = q.levTo = 1; q.levK = 0; q.off = o.d ? Math.round(o.d * sr) : Infinity; q.rel = Math.exp(-6.9 * BLOCK / sr / (o.r ?? .12)); q.t = 0; q.bus = o.bus ?? 0; q.hall = o.hall ?? 0; q.room = o.room ?? 0; q.echo = o.echo ?? 0
    q.cut = o.cut ?? 0; q.cutTo = o.cutTo ?? q.cut; q.cutK = o.cut ? 1 - Math.exp(-BLOCK / sr / Math.max(.004, o.cutT ?? .1)) : 0; q.q = 1 / (o.q ?? .7); q.z1 = q.z2 = q.y1 = q.y2 = 0; q.prio = o.prio ?? 3; q.tag = o.tag ?? name; q.pow = v; q.sfx = sfx; q.id = ++this.serial; this.started++; return q
  }
  /** Find room. Full means the least important, quietest, oldest voice bows out over a few milliseconds. */
  slot(prio, v, tag, max, sfx) {
    let free = null, worst = null, low = Infinity, same = 0, old = null, live = 0, mine = 0; for (const q of this.v) { if (!q.on) { free ??= q; continue } if (q.dying) continue; live++; if (q.sfx === sfx) mine++; if (tag && q.tag === tag) { same++; if (!old || q.id < old.id) old = q } const s = q.prio + q.pow * q.env * .6 - Math.min(1, q.t / this.sr) * .9; if (s < low) { low = s; worst = q } }
    if (same >= max) { this.fade(old); live-- } else if (live >= LIVE || mine >= (sfx ? 34 : 46)) { if (low > prio + .6 || !worst) return null; this.fade(worst); this.stolen++ }
    if (free) return free; let soft = null; for (const q of this.v) { if (!q.on) return q; if (q.dying && (!soft || q.amp * q.pow < soft.amp * soft.pow)) soft = q } return soft ?? worst
  }
  /** Lean on a sounding voice: new loudness, and maybe a new filter, reached over about `s` seconds. */
  ride(q, id, v, s = .3, cut) { if (!q || !q.on || q.id !== id) return false; q.levTo = v; q.levK = 1 - Math.exp(-BLOCK / this.sr / s); if (cut) { q.cutTo = cut; q.cutK = q.levK } return true }
  /** Out quickly but without a click. One that has not begun yet just goes. */
  fade(q, s = .012) { if (q.wait > 0) { q.on = false; q.l = q.r = null; return } q.dying = true; q.off = 0; q.rel = Math.exp(-6.9 * BLOCK / this.sr / s) }
  release(q, id, r) { if (q && q.on && q.id === id) { q.off = Math.min(q.off, q.t); if (r) q.rel = Math.exp(-6.9 * BLOCK / this.sr / r) } }
  hush(from, to, s = .3) { for (const q of this.v) if (q.on && q.bus >= from && q.bus <= to) { q.off = 0; q.rel = Math.min(q.rel, Math.exp(-6.9 * BLOCK / this.sr / s)) } }

  render(q, n) {
    if (q.wait >= n) { q.wait -= n; return } const o = q.wait; q.wait = 0; let a = q.amp; const t1 = q.t + n; q.env = q.t >= q.off ? q.env * q.rel : Math.min(1, q.env + q.atk * (n - o)); if (q.levK) q.lev += (q.levTo - q.lev) * q.levK; const to = q.env * q.lev; const { l, r, le, ls, loop } = q; let p = q.pos; const rate = q.rate, d = (to - a) / (n - o), tl = this.tl, tr = this.tr, gl = q.gl, gr = q.gr, K = 1 / 32768; let i = o, done = false
    if (o) { tl.fill(0, 0, o); tr.fill(0, 0, o) } const last = l.length - 3
    for (; i < n; i++) {
      let j = p | 0; if (j >= le) { if (loop) { p -= le - ls; j = p | 0 } else { done = true; break } } const f = p - j; let s0, s1, s2, s3; if (j > 0 && j < last && (!loop || j + 2 < le)) { s0 = l[j - 1]; s1 = l[j]; s2 = l[j + 1]; s3 = l[j + 2] } else { const w = (k) => (k >= le ? loop ? k - le + ls : -1 : k < 0 ? loop ? le - 1 : 0 : k); s0 = l[w(j - 1)] ?? 0; s1 = l[w(j)] ?? 0; s2 = l[w(j + 1)] ?? 0; s3 = l[w(j + 2)] ?? 0 }
      a += d; const e = a * K, x = (s1 + .5 * f * (s2 - s0 + f * (2 * s0 - 5 * s1 + 4 * s2 - s3 + f * (3 * (s1 - s2) + s3 - s0)))) * e; tl[i] = x * gl
      if (r) { if (j > 0 && j < last && (!loop || j + 2 < le)) { s0 = r[j - 1]; s1 = r[j]; s2 = r[j + 1]; s3 = r[j + 2] } else { const w = (k) => (k >= le ? loop ? k - le + ls : -1 : k < 0 ? loop ? le - 1 : 0 : k); s0 = r[w(j - 1)] ?? 0; s1 = r[w(j)] ?? 0; s2 = r[w(j + 1)] ?? 0; s3 = r[w(j + 2)] ?? 0 } tr[i] = (s1 + .5 * f * (s2 - s0 + f * (2 * s0 - 5 * s1 + 4 * s2 - s3 + f * (3 * (s1 - s2) + s3 - s0)))) * e * gr } else tr[i] = x * gr
      p += rate
    }
    if (done) { tl.fill(0, i, n); tr.fill(0, i, n) } q.pos = p; q.amp = to; q.t = t1; if (q.slideN > 0) { q.rate *= q.slide; q.slideN-- }
    if (q.cut) {
      q.cut += (q.cutTo - q.cut) * q.cutK; const g = Math.tan(Math.PI * Math.min(.45, q.cut / this.sr)), k = q.q, D = 1 / (1 + g * (g + k)); let { z1, z2, y1, y2 } = q
      for (let j = o; j < n; j++) { let v3 = tl[j] - z2, v1 = D * (z1 + g * v3), v2 = z2 + g * v1; z1 = 2 * v1 - z1; z2 = 2 * v2 - z2; tl[j] = v2; v3 = tr[j] - y2; v1 = D * (y1 + g * v3); v2 = y2 + g * v1; y1 = 2 * v1 - y1; y2 = 2 * v2 - y2; tr[j] = v2 } q.z1 = z1; q.z2 = z2; q.y1 = y1; q.y2 = y2
    }
    const B = this.bus[q.bus], L = B.l, R = B.r, h = q.hall * .5, m = q.room * .5, c = q.echo * .5; for (let j = o; j < n; j++) { L[j] += tl[j]; R[j] += tr[j] }
    if (h) { const H = this.hallIn; for (let j = o; j < n; j++) H[j] += (tl[j] + tr[j]) * h } if (m) { const H = this.roomIn; for (let j = o; j < n; j++) H[j] += (tl[j] + tr[j]) * m } if (c) { const H = this.echoIn; for (let j = o; j < n; j++) H[j] += (tl[j] + tr[j]) * c }
    if (done || (q.t >= q.off && q.env < .0006)) { q.on = false; q.l = q.r = null }
  }

  /** Fill up to 128 frames. */
  process(outL, outR, n) {
    for (const b of this.bus) { b.l.fill(0); b.r.fill(0) } this.hallIn.fill(0); this.roomIn.fill(0); this.echoIn.fill(0); let live = 0; for (const q of this.v) if (q.on) { this.render(q, n); if (!q.dying) live++ } this.live = live; if (live > this.most) this.most = live
    const { ml, mr, sl, sr2: fr, g } = this; ml.fill(0); mr.fill(0); sl.fill(0); fr.fill(0); let any = 0, D = this.duck; for (const k in D) { D[k].v *= Math.exp(-n / this.sr / D[k].r); if (D[k].v < .001) D[k].v = 0 }
    for (let k = 0; k < BUSES; k++) {
      const b = this.bus[k], to = b.to * dB(-(D.kick.v * D.kick.by[k] + D.big.v * D.big.by[k] + D.key.v * D.key.by[k])); for (const e of this.eq[k]) e.run(b.l, b.r, n); this.sq[k]?.run(b.l, b.r, n)
      const d = (to - b.g) / n, L = k < 4 ? ml : sl, R = k < 4 ? mr : fr; let v = b.g; for (let i = 0; i < n; i++) { v += d; L[i] += b.l[i] * v; R[i] += b.r[i] * v } b.g = to
    }
    { const E = this.echoIn, A = this.echoL, B = this.echoR, N = A.length; let i0 = this.ei, { e1, e2, e3, e4 } = this; if (this.echoAt !== this.echoLen && this.ex >= 1) { this.echoWas = this.echoAt; this.echoAt = this.echoLen; this.ex = 0 } const dx = 1 / (this.sr * .05) // a new length fades in over the old one
      for (let i = 0; i < n; i++) { let p = i0 - this.echoAt; if (p < 0) p += N; let a = A[p], b = B[p]; if (this.ex < 1) { let o = i0 - this.echoWas; if (o < 0) o += N; a = A[o] + (a - A[o]) * this.ex; b = B[o] + (b - B[o]) * this.ex; this.ex = Math.min(1, this.ex + dx) } e1 += (b * .42 + E[i] - e1) * .3; e2 += (a * .42 - e2) * .3; e3 += (e1 - e3) * .03; e4 += (e2 - e4) * .03; A[i0] = e1 - e3 + 1e-18; B[i0] = e2 - e4 + 1e-18; ml[i] += a * .5; mr[i] += b * .5; this.hallIn[i] += (a + b) * .12; if (++i0 >= N) i0 = 0 } this.ei = i0; this.e1 = e1; this.e2 = e2; this.e3 = e3; this.e4 = e4 }
    const wet = dB(-(D.big.v * 3 + D.kick.v * .8)); this.hall.run(this.hallIn, ml, mr, n, this.wetHall * wet); this.room.run(this.roomIn, sl, fr, n, this.wetRoom)
    this.carved += (this.carveTo - this.carved) * .01; if (this.carved > .02) { if (!(this.serial & 1) || !this.carve.init) { this.carve.set(this.sr, 'bell', 2800, .7, -5.5 * this.carved); this.carve.init = 1 } this.carve.run(ml, mr, n) } this.air.run(ml, mr, n); this.glue.run(ml, mr, n)
    // A choice on screen puts the music behind a door.
    this.g.muffle += (this.muffle - this.g.muffle) * Math.min(1, n / this.sr / .09); if (this.g.muffle < .995) { const k = 1 - Math.exp(-2 * Math.PI * (380 * 40 ** this.g.muffle) / this.sr), s = this.mf; for (let i = 0; i < n; i++) { s[0] += (ml[i] - s[0]) * k; s[1] += (s[0] - s[1]) * k; ml[i] = s[1]; s[2] += (mr[i] - s[2]) * k; s[3] += (s[2] - s[3]) * k; mr[i] = s[3] } }
    const k = Math.min(1, n / this.sr / .06), m0 = g.mus * g.master, s0 = g.fxs * g.master; g.master += (this.vol.master - g.master) * k; g.mus += (this.vol.music * this.musicTo * this.size - g.mus) * k; g.fxs += (this.vol.sfx * this.fxTo - g.fxs) * k * .5; const m1 = (g.mus * g.master - m0) / n, s1 = (g.fxs * g.master - s0) / n; let a = m0, c = s0
    for (let i = 0; i < n; i++) { a += m1; c += s1; ml[i] = ml[i] * a + sl[i] * c; mr[i] = mr[i] * a + fr[i] * c } for (let i = 0; i < n; i++) { const x = (ml[i] + mr[i]) * .5, y = (ml[i] - mr[i]) * .5; ml[i] = x; mr[i] = y } this.side.run(this.zero, mr, n); for (let i = 0; i < n; i++) { const x = ml[i], y = mr[i]; ml[i] = x + y; mr[i] = x - y; this.zero[i] = 0 } // bass in the middle
    this.sum.run(ml, mr, n); this.limit(ml, mr, outL, outR, n); this.time += n
  }
  limit(L, R, oL, oR, n) {
    const { dl, dr, need, box, lk } = this, N = dl.length, C = this.ceil; for (let s = 0; s < n; s += 32) {
      const e = Math.min(n, s + 32); let p = 0, a = this.lastL, b = this.lastR; for (let i = s; i < e; i++) { const x = L[i], y = R[i], u = Math.abs(x), v = Math.abs(y), hu = Math.abs((x + a) * .5) * 1.08, hv = Math.abs((y + b) * .5) * 1.08; if (u > p) p = u; if (v > p) p = v; if (hu > p) p = hu; if (hv > p) p = hv; a = x; b = y } this.lastL = a; this.lastR = b
      need[this.ni] = p > C ? C / p : 1; if (++this.ni >= lk + 2) this.ni = 0; let m = 1; for (let i = 0; i < lk + 2; i++) if (need[i] < m) m = need[i]; this.hold = m < this.hold ? m : Math.min(m, this.hold + (1 - this.hold) * .012 + 1e-6); box[this.bi] = this.hold; if (++this.bi >= lk) this.bi = 0; let t = 0; for (let i = 0; i < lk; i++) t += box[i]; const from = this.lg, to = t / lk, d = (to - from) / (e - s); let g = from
      for (let i = s; i < e; i++) { dl[this.di] = L[i]; dr[this.di] = R[i]; let q = this.di - 32 * lk; if (q < 0) q += N; g += d; oL[i] = Math.max(-.89, Math.min(.89, dl[q] * g)); oR[i] = Math.max(-.89, Math.min(.89, dr[q] * g)); if (++this.di >= N) this.di = 0 } this.lg = to; if (to < this.gr) this.gr = to
    }
  }
}

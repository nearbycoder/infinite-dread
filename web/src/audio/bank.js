// The orchestra. Every instrument is drawn or simulated here, once, into short buffers that the engine
// then plays back. No recordings: spectra, plucked-string loops, drum modes and FM, from a fixed seed.
import { hz, TAU, seeded, buf, sin1, ifft, filt, peak, noise, pink, env, ad, mix, drive, level, trim, ping, room } from './dsp.js'
const R = 32000, F = 48000, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), dB = (x) => 10 ** (x / 20)
const hump = (t, at, w) => Math.exp(-(((t - at) / w) ** 2))
const bump = (f, at, w, g) => g / (1 + ((f - at) / w) ** 2)
/** A named instrument. `zones` are recordings at a pitch `m`; without pitches they are alternate takes. */
const inst = (sr, zones, o = {}) => ({ sr, zones, ...o })

// ---- sustained ensembles: draw a spectrum with every partial smeared a little, transform it, loop it for ever
function smear(m, r, { size = 17, amp, cents = 30, grow = 1, ratio = (n) => n, floor = 0, wide = 1, rms = .17, top = 13000 }) {
  const N = 1 << size, f0 = hz(m), re = [new Float64Array(N), new Float64Array(N)], im = [new Float64Array(N), new Float64Array(N)], mag = new Float64Array(N >> 1), df = R / N
  for (let n = 1; n < 400; n++) {
    const f = f0 * ratio(n); if (!(f < top)) break; const a = amp(n, f); if (a < 1e-5) continue
    const bw = Math.max(df * .7, (2 ** (cents / 1200) - 1) * f0 * ratio(n) ** grow), c = f / df, s = bw / df, lo = Math.max(1, Math.floor(c - s * 3.2)), hi = Math.min((N >> 1) - 1, Math.ceil(c + s * 3.2))
    for (let i = lo; i <= hi; i++) mag[i] += a * Math.exp(-(((i - c) / s) ** 2)) / Math.sqrt(s)
  }
  if (floor) for (let i = Math.ceil(f0 * .8 / df); i < N >> 1; i++) { const f = i * df; if (f < top) mag[i] += floor * amp(Math.max(1, f / f0), f) * .0012 * Math.sqrt(f / f0) }
  for (let i = 1; i < N >> 1; i++) { const p = r() * TAU, f = i * df, w = wide * clamp((f - 110) / 260, 0, 1), q = p + (r() - .5) * TAU * w; re[0][i] = mag[i] * Math.cos(p); im[0][i] = mag[i] * Math.sin(p); re[1][i] = mag[i] * Math.cos(q); im[1][i] = mag[i] * Math.sin(q) }
  const out = [0, 1].map((c) => { ifft(re[c], im[c]); return Float32Array.from(re[c]) }); let e = 0; for (const v of out[0]) e += v * v; const g = rms / Math.sqrt(e / N); for (const x of out) for (let i = 0; i < N; i++) x[i] *= g
  return { m, l: out[0], r: out[1], loop: [0, N] }
}
const roots = (list, f) => list.map(f), big = (m) => (m < 60 ? 17 : 16)
const STRING = (n, f) => n ** -1.02 * (.55 + bump(f, 270, 90, .8) + bump(f, 520, 160, .6) + bump(f, 1150, 320, .55) + bump(f, 2700, 900, .7)) / (1 + (f / 5200) ** 3)
const vowel = (F1, F2, F3, F4) => (n, f) => n ** -.55 / (1 + (f / 900) ** .9) * (bump(f, F1, 95, 1) + bump(f, F2, 120, .62) + bump(f, F3, 190, .30) + bump(f, F4, 260, .2) + .012)

// ---- one player: harmonics that move with vibrato through a fixed body, a breath or bow, then a seamless loop
function solo(m, r, { tilt = 1, body = () => 1, vib = 5.2, depth = 22, wake = .5, bloom = .1, breath = 0, breathAt = 2, odd = 1, bright = 9, scoop = 0, trem = .06, max = 44 }) {
  const s = Math.round(.6 * R), cyc = Math.max(3, Math.round(vib * 2.1)), N = Math.round(cyc / vib * R), e = s + N, f0 = Math.round(hz(m) * N / R) * R / N, n = e, x = new Float32Array(n), H = Math.min(max, Math.floor(R * .46 / f0)), g = new Float64Array(H + 1), g1 = new Float64Array(H + 1), knots = Array.from({ length: 90 }, () => r() * 2 - 1)
  const rough = (f) => { const q = Math.log2(f / 40) * 9, i = Math.floor(q), t = q - i; return dB(5 * ((knots[i % 90] ?? 0) * (1 - t) + (knots[(i + 1) % 90] ?? 0) * t)) }, wob = r(), ph = Array.from({ length: H + 1 }, () => r())
  const lfoAt = (i) => sin1((i - s) / N * cyc), bend = (i) => 2 ** ((depth * clamp((i / R - .1) / Math.min(wake, .48), 0, 1) * lfoAt(i) - scoop * Math.exp(-i / R * 24) * (i < s ? 1 : 0)) / 1200); let sum = 0; for (let i = s; i < e; i++) sum += f0 * bend(i - i % 32) / R; const fix = Math.round(sum) / sum
  let p = 0; for (let i = 0; i < n; i += 32) {
    const t = i / R, on = Math.min(1, t / bloom), turn = (i - s) / N, lfo = lfoAt(i), slow = sin1(turn * 2 + wob) * .5 + sin1(turn * 3 + .3) * .5, amp = (on * on * (3 - 2 * on)) * (1 + trem * lfo + .05 * slow), f = f0 * bend(i) * fix, B = bright * (.35 + .65 * on) * (1 + .12 * lfo + .1 * slow)
    for (let h = 1; h <= H; h++) g1[h] = amp * h ** -tilt * Math.exp(-h / B) * (h & 1 ? 1 : odd) * body(f * h) * rough(f * h)
    for (let j = 0; j < 32 && i + j < n; j++) { p += f / R; let v = 0; const k = j / 32; for (let h = 1; h <= H; h++) v += sin1(p * h + ph[h]) * (g[h] + (g1[h] - g[h]) * k); x[i + j] = v }
    g.set(g1)
  }
  // The loop is a whole number of cycles of pitch and vibrato, so only the breath needs a crossfade.
  if (breath) { const b = filt(filt(noise(n, r), R, 'bp', clamp(f0 * breathAt, 300, 6000), .8), R, 'hp', 250), X = Math.round(.12 * R); for (let i = 0; i < X; i++) { const k = i / X; b[e - X + i] = b[e - X + i] * Math.sqrt(1 - k) + b[s - X + i] * Math.sqrt(k) } env(b, R, (t) => Math.min(1, t / .03) * (1 + 2.2 * Math.exp(-t * 14))); let q = 0; for (const v of x) q += Math.abs(v); mix(x, b, breath * q / n * 2.4) }
  let q = 0; for (let i = s; i < e; i++) q += x[i] * x[i]; const k = .2 / Math.sqrt(q / (e - s)); for (let i = 0; i < n; i++) x[i] *= k
  return { m: 69 + 12 * Math.log2(f0 / 440), l: x.slice(0, e), loop: [s, e] }
}
const FIDDLE = (f) => .25 + bump(f, 285, 40, 1) + bump(f, 460, 60, .9) + bump(f, 1050, 200, .7) + bump(f, 2700, 800, 1.2), REED = (f) => .12 + bump(f, 560, 150, 1) + bump(f, 1250, 250, .7) + bump(f, 2600, 500, .35), VOICE = (f) => .02 + bump(f, 640, 90, 1) + bump(f, 1080, 110, .6) + bump(f, 2800, 260, .4)

// ---- FM brass: the harder it is blown the brighter it gets, so the index follows the breath
function brass(m, r, { secs = 3, players = 5, index = 4.2, push = .09, hold = .7, grit = 1.6, body = 420 }) {
  const out = [buf(secs, R), buf(secs, R)], n = out[0].length
  for (let v = 0; v < players; v++) {
    const f = hz(m) * 2 ** ((r() - .5) * 16 / 1200), pan = players > 1 ? v / (players - 1) : .5, a = push * (.8 + r() * .5), vr = 4.4 + r(), v0 = r(), late = r() * .018; let c = r(), q = r()
    for (let i = 0; i < n; i++) { const t = i / R - late; if (t < 0) continue; const u = Math.min(1, t / a), blow = u * u * (3 - 2 * u) * (t < hold ? 1 - .18 * t / hold : .82 * Math.exp(-(t - hold) * 2.1)), fr = f * (1 + .0035 * sin1(vr * t + v0) * Math.min(1, t * 2) - .012 * Math.exp(-t * 30)); c += fr / R; q += fr / R; const s = sin1(c + index * blow * .159 * sin1(q) + index * .06 * blow * sin1(q * 3 + .2)) * blow; out[0][i] += s * Math.cos(pan * 1.57); out[1][i] += s * Math.sin(pan * 1.57) }
  }
  for (const x of out) { drive(level([x], 1)[0], grit); peak(x, R, body, 1.1, 5); peak(x, R, 1250, 1.2, 3); filt(x, R, 'lp', 6200, .6) } level(out, .85)
  const [l, rr] = trim(out, R); return { m, l, r: rr }
}

// ---- strings under a finger: a noisy pluck running round a loop as long as the note
function pluck(m, r, { secs = 2.4, damp = .5, at = .17, hard = .6, body = [[110, 1, 4], [230, 1.4, 3], [420, 1.2, 2]], twin = 0, sr = R, ring = .9965 }) {
  const out = buf(secs, sr)
  for (let s = 0; s <= (twin ? 1 : 0); s++) {
    const f = hz(m) * 2 ** (s * twin / 1200), w = TAU * f / sr, a = clamp(damp * (.55 + .45 * Math.min(1, 220 / f)), 0, .95), lag = Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w, D = sr / f - lag, L = Math.ceil(D) + 4, line = new Float32Array(L); let lp = 0, ex = filt(noise(Math.ceil(D), r), sr, 'lp', 700 + hard * 7000 * Math.min(1, .35 + f / 500), .6), ap = Math.max(1, Math.round(D * at)), k = Math.pow(ring, 110 / f * .55 + .45)
    for (let i = 0, w0 = 0, off = s * Math.round(sr * .004); i + off < out.length; i++, w0 = (w0 + 1) % L) { let p = w0 - D; if (p < 0) p += L; const j = Math.floor(p), t = p - j, y0 = line[(j - 1 + L) % L], y1 = line[j % L], y2 = line[(j + 1) % L], y3 = line[(j + 2) % L], y = y1 + .5 * t * (y2 - y0 + t * (2 * y0 - 5 * y1 + 4 * y2 - y3 + t * (3 * (y1 - y2) + y3 - y0))); lp = y * (1 - a) + lp * a; const e = i < ex.length ? ex[i] - (i >= ap ? ex[i - ap] * .85 : 0) : i - ex.length < ap ? -ex[i - ap] * .85 : 0; line[w0] = lp * k + e; out[i + off] += line[w0] * (s ? .8 : 1) }
  }
  for (const [f, q, g] of body) peak(out, sr, f, q, g); filt(out, sr, 'hp', Math.min(60, hz(m) * .6)); env(out, sr, (t) => Math.min(1, (secs - t) * 5)); level([out], .8); const [l] = trim([out], sr); return { m, l }
}

// ---- short bows: eight players, each slightly late and slightly wrong, digging in and letting go
function spicc(m, r, { secs = .52, players = 8, dig = .013, fall = .2, bite = 1, amp = STRING }) {
  const f0 = hz(m), H = Math.min(60, Math.floor(R * .46 / f0)), T = 2048, table = new Float32Array(T + 1); for (let h = 1; h <= H; h++) { const a = amp(h, h * f0) * (h < 4 ? 1 : 1.25), p = r(); for (let i = 0; i <= T; i++) table[i] += a * sin1(h * i / T + p * .12) }
  const out = [buf(secs, R), buf(secs, R)], n = out[0].length, bow = [filt(noise(n, r), R, 'bp', 2600, .7), filt(noise(n, r), R, 'bp', 3100, .7)]
  for (let v = 0; v < players; v++) { const f = f0 * 2 ** ((r() - .5) * 20 / 1200), late = r() * .012, pan = .2 + .6 * v / (players - 1), a = dig * (.7 + r() * .7), d = fall * (.8 + r() * .5), g = .8 + r() * .4, L = Math.cos(pan * 1.57) * g, Q = Math.sin(pan * 1.57) * g; let p = r(); for (let i = Math.round(late * R); i < n; i++) { const t = i / R - late, e = t < a ? t / a : Math.exp(-(t - a) * 4.4 / d); p += f * (1 + .012 * Math.exp(-t * 90)) / R; p -= Math.floor(p); const q = p * T, j = q | 0, s = (table[j] + (table[j + 1] - table[j]) * (q - j)) * e; out[0][i] += s * L; out[1][i] += s * Q } }
  level(out, 1); for (let c = 0; c < 2; c++) { mix(out[c], env(bow[c], R, (t) => .55 * bite * (Math.exp(-t * 95) + .16 * Math.exp(-t * 16)) * Math.min(1, t / .002))); filt(out[c], R, 'hp', f0 * .7) } level(out, .85)
  const [l, rr] = trim(out, R); return { m, l, r: rr }
}

// ---- skins, wood and metal: the modes of the thing, the stick, and the room it is in
const SKIN = [[1, 1, 1], [1.593, .55, .46], [2.136, .36, .34], [2.296, .3, .3], [2.653, .22, .22], [2.918, .16, .2], [3.5, .11, .14], [4.06, .07, .1]]
function drum(r, { f, d, drop = .7, dropT = .035, stick = .5, tone = 1700, slap = .5, shell = 190, hall = .8, wet = .26, push = 1.5, far = 3000 }) {
  const n = F * (d * 1.2 + .1), x = new Float32Array(n), w = .94 + r() * .12; for (const [k, g, t] of SKIN) ping(x, F, f * k * (1 + (r() - .5) * .02), g * (k > 1 ? w : 1), d * t, { drop: drop * (k > 1 ? .5 : 1), dropT, a: .0012 })
  mix(x, env(filt(noise(n, r), F, 'bp', tone * w, .8), F, ad(.0004, .045)), stick * 1.8); mix(x, env(filt(noise(n, r), F, 'lp', 520, .8), F, ad(.001, .16)), slap); peak(x, F, shell, 1.4, 4); drive(level([x], 1)[0], push); return trim(level(room(x, F, r, { secs: hall, g: wet, lp: far, pre: .009 }), .92), F)
}
const takes = (n, f) => Array.from({ length: n }, (_, i) => { const [l, r] = f(i); return { l, r } })
/** Several people hitting several drums at nearly the same time. */
function crowd(r, make, n, late) { const parts = Array.from({ length: n }, () => make()), len = Math.max(...parts.map((p) => p[0].length)) + F * late, o = [new Float32Array(len), new Float32Array(len)]; parts.forEach((p, i) => { const at = Math.round((i ? r() : 0) * late * F), pan = n > 1 ? .15 + .7 * i / (n - 1) : .5; mix(o[0], p[0], Math.cos(pan * 1.57), at); mix(o[1], p[1], Math.sin(pan * 1.57), at) }); return level(o, .95) }
function struck(r, { f, modes, d, secs = d * 1.2, split = .3, tick = .3, tickAt = 4000, soft = .0006, sr = F, wet = 0, hall = 1 }) {
  const x = buf(secs, sr); for (const [k, g, t] of modes) { const s = split * (.6 + r() * .8) / 2; ping(x, sr, f * k - s, g * .55, d * t, { a: soft, ph: r() }); ping(x, sr, f * k + s, g * .45, d * t * .93, { a: soft, ph: r() }) }
  if (tick) mix(x, env(filt(noise(x.length, r), sr, 'bp', tickAt, .9), sr, ad(.0003, .02)), tick); level([x], .85); return wet ? trim(level(room(x, sr, r, { secs: hall, g: wet, lp: 5000 }), .85), sr) : trim([x], sr)
}
const BELL = [[.5, .55, 1], [1, .5, .72], [1.189, .52, .56], [1.5, .2, .42], [2, .62, .46], [2.51, .14, .3], [2.67, .18, .27], [3.01, .2, .22], [4.17, .16, .15], [5.43, .1, .1], [6.8, .06, .07]], CELESTA = [[1, 1, 1], [2.002, .2, .62], [3.01, .07, .4], [3.98, .2, .36], [6.24, .06, .2], [10.1, .06, .1]], GLASS = [[1, 1, 1], [2.756, .34, .5], [5.404, .16, .26], [8.93, .07, .14]], WOOD = [[1, 1, 1], [3.93, .28, .26], [9.6, .09, .09]], IRON = [[1, .5, 1], [1.47, .4, .8], [2.09, .5, .7], [2.56, .42, .6], [3.39, .5, .5], [4.08, .35, .45], [5.12, .3, .34], [6.63, .22, .25], [8.21, .15, .18]]
const pitched = (list, r, f) => list.map((m) => { const [l, rr] = f(m); return rr ? { m, l, r: rr } : { m, l } })
/** Breathing metal: a crowd of modes, the high ones arriving late, as in a gong or a big cymbal. */
function wash(r, { secs, lo, hi, n = 110, bloom = .25, d = 3, sr = R }) { const out = [buf(secs, sr), buf(secs, sr)]; for (let i = 0; i < n; i++) { const f = lo * (hi / lo) ** (i / n + r() * .01), k = (i / n), g = (.35 + r()) * (1 - .45 * k); for (const x of out) ping(x, sr, f * (1 + (r() - .5) * .002), g * (.4 + r() * .6), d * (1.1 - .75 * k) * (.7 + r() * .6), { a: .002 + bloom * k * r(), ph: r() }) } return trim(level(out, .85), sr) }
const flip = (xs) => xs.map((x) => x.slice().reverse())

/** Order matters: the first few are enough for the title, and each is sent the moment it is ready. */
export const BANK = {
  sub: () => { const n = Math.round(R / hz(36)) * 16, f = 16 * R / n, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = .72 * sin1(i / n * 16) + .11 * sin1(i / n * 32 + .1) + .035 * sin1(i / n * 48); return inst(R, [{ m: 69 + 12 * Math.log2(f / 440), l: x, loop: [0, n] }]) },
  strings: (r) => inst(R, roots([33, 40, 47, 54, 61, 68, 75, 82], (m) => smear(m, r, { size: big(m), amp: STRING, cents: 26, grow: .92, floor: .4 }))),
  bell: (r) => inst(R, pitched([43, 53, 63, 73], r, (m) => struck(r, { f: hz(m), modes: BELL, d: 7.5 - (m - 43) * .1, secs: 5.4 - (m - 43) * .06, split: .7, tick: .12, tickAt: 2600, soft: .002, sr: R }))),
  ooh: (r) => inst(R, roots([43, 50, 57, 64, 71, 78], (m) => smear(m, r, { size: big(m), amp: vowel(390, 780, 2450, 3300), cents: 44, grow: .9, floor: 2.2 }))),
  aah: (r) => inst(R, roots([43, 50, 57, 64, 71, 78], (m) => smear(m, r, { size: big(m), amp: vowel(690, 1140, 2750, 3500), cents: 46, grow: .9, floor: 1.6 }))),
  celesta: (r) => inst(R, pitched([64, 72, 80, 88], r, (m) => struck(r, { f: hz(m), modes: CELESTA, d: 2.8 - (m - 64) * .045, split: .5, tick: .16, tickAt: 3200, soft: .0015, sr: R }))),
  pluck: (r) => inst(R, roots([26, 32, 38, 44, 50, 56, 62], (m) => pluck(m, r, { damp: .42, hard: .55 }))),
  taiko: (r) => inst(F, takes(4, () => drum(r, { f: 56 + r() * 4, d: 1.35, drop: .75, dropT: .04 }))),
  spicc: (r) => ({ ...inst(R, [31, 37, 43, 49, 55, 61, 67, 73, 79].flatMap((m) => [0, 1].map(() => spicc(m, r, {})))), alt: 2 }),
  horn: (r) => inst(R, roots([41, 47, 53, 59, 65, 71], (m) => solo(m, r, { tilt: .55, bright: 520 / hz(m) + 1.6, body: (f) => .5 + bump(f, 430, 200, 1), vib: 4.6, depth: 7, bloom: .16, wake: 1, breath: .05, trem: .03 }))),
  tom: (r) => inst(F, takes(4, () => drum(r, { f: 92 + r() * 8, d: .8, drop: .6, dropT: .03, tone: 2100, shell: 260, hall: .7 }))),
  frame: (r) => inst(F, takes(4, () => drum(r, { f: 108 + r() * 6, d: .62, drop: .3, dropT: .02, stick: .28, tone: 1200, slap: .7, shell: 330, push: 1.1, hall: .55, wet: .2 }))),
  rim: (r) => inst(F, takes(4, () => { const x = buf(.22, F); for (const [f, g, d] of [[430, .5, .07], [810, .9, .05], [1340, .8, .035], [2210, .5, .024], [3400, .3, .015]]) ping(x, F, f * (.96 + r() * .08), g, d); mix(x, env(filt(noise(x.length, r), F, 'hp', 1800), F, ad(.0003, .012)), .7); return trim(level(room(level([x], 1)[0], F, r, { secs: .5, g: .22 }), .85), F) })),
  shaker: (r) => inst(F, takes(4, () => { const f = () => env(filt(filt(noise(F * .13, r), F, 'hp', 5200), F, 'lp', 11500), F, (t) => (.35 * hump(t, .012, .008) + hump(t, .038, .013)) * (.7 + .3 * r())); return level([f(), f()], .7) })),
  hat: (r) => inst(F, takes(3, () => { const f = () => { const x = buf(.12, F); for (const k of [2053, 3167, 4219, 5413, 6271, 7919]) { let p = r(); for (let i = 0; i < x.length; i++) { p += k / F; x[i] += p % 1 < .5 ? .3 : -.3 } } mix(x, noise(x.length, r), .8); return env(filt(filt(x, F, 'hp', 7200, .8), F, 'lp', 13000), F, ad(.0005, .075)) }; return level([f(), f()], .7) })),
  brass: (r) => inst(R, roots([26, 32, 38, 44, 50, 56, 62], (m) => brass(m, r, {}))),
  anvil: (r) => inst(F, takes(3, () => struck(r, { f: 415 + r() * 30, modes: IRON, d: 1.1, split: 2.2, tick: .5, tickAt: 5200, wet: .3, hall: .9 }))),
  bass: (r) => inst(R, roots([24, 29, 34, 39, 44], (m) => { const x = buf(1.1, R), f = hz(m), H = Math.floor(R * .45 / f); for (const [c, g] of [[-7, .5], [6, .5], [0, .45]]) { const p0 = r() * .2; for (let h = 1; h <= Math.min(H, 90); h++) { const q = f * h * 2 ** (c / 1200), a = g / h * (c ? 1 : h & 1 ? 1.2 : .1); let p = p0 * h, e = 1; const k = Math.exp(-(1.6 + h * .32) / R), i1 = x.length; for (let i = 0; i < i1; i++) { p += q / R; x[i] += a * e * sin1(p); e *= k } } } env(x, R, (t) => Math.min(1, t / .004) * Math.min(1, (1.1 - t) * 8)); drive(level([x], 1)[0], 1.7); return { m, l: level([x], .85)[0] } })),
  gong: (r) => inst(R, takes(1, () => wash(r, { secs: 4.2, lo: 70, hi: 6500, n: 130, bloom: .5, d: 4.6 }))),
  crash: (r) => inst(R, takes(2, () => wash(r, { secs: 2.6, lo: 420, hi: 14000, n: 200, bloom: .05, d: 2.4 }))),
  swell: (r) => inst(R, takes(1, () => flip(wash(r, { secs: 2.2, lo: 260, hi: 12000, n: 170, bloom: .02, d: 2.3 })))),
  crowd: (r) => inst(F, takes(3, () => trim(crowd(r, () => drum(r, { f: 50 + r() * 34, d: 1.3, drop: .7, dropT: .04, tone: 1500, hall: 1.1, wet: .34 }), 5, .017), F))),
  fiddle: (r) => inst(R, roots([55, 60, 65, 70, 75, 80, 85], (m) => solo(m, r, { tilt: .85, bright: 16, body: FIDDLE, vib: 5.6, depth: 26, bloom: .085, wake: .35, breath: .12, breathAt: 5, scoop: 40, trem: .1 }))),
  flute: (r) => inst(R, roots([60, 66, 72, 78, 84], (m) => solo(m, r, { tilt: 1.5, bright: 5, odd: .55, vib: 4.9, depth: 13, bloom: .06, wake: .5, breath: .3, breathAt: 1.5, scoop: 30, trem: .13, max: 14 }))),
  reed: (r) => inst(R, roots([50, 56, 62, 68, 74], (m) => solo(m, r, { tilt: .45, bright: 9, odd: .5, body: REED, vib: 5, depth: 24, bloom: .09, wake: .6, breath: .1, breathAt: 3, scoop: 90, trem: .08 }))),
  voice: (r) => inst(R, roots([57, 62, 67, 72, 77, 82], (m) => solo(m, r, { tilt: .7, bright: 14, body: VOICE, vib: 5.3, depth: 34, bloom: .14, wake: .7, breath: .09, breathAt: 4, scoop: 60, trem: .07 }))),
  glass: (r) => inst(R, roots([62, 70, 78, 86], (m) => smear(m, r, { size: 16, amp: (n) => [0, 1, .16, .2, .05, .05, .02][n] ?? 0, cents: 5, grow: .5, ratio: (n) => [0, 1, 2.003, 3.01, 4.02, 5.05, 6.1][n] ?? NaN, wide: .8 }))),
  metal: (r) => inst(R, roots([45, 57, 69], (m) => smear(m, r, { size: 17, amp: (n) => [0, .7, .9, 1, .8, .5, .6, .35, .3, .2, .16][n] ?? 0, cents: 7, grow: .7, ratio: (n) => [0, 1, 1.503, 2.02, 2.83, 3.02, 4.11, 5.37, 6.05, 7.7, 9.3][n] ?? NaN }))),
  organ: (r) => inst(R, roots([36, 46, 56, 66, 76], (m) => smear(m, r, { size: big(m), cents: 4, grow: .55, amp: (n, f) => ([0, .8, 1, .32, .75, .1, .3, .05, .5, .04, .1, 0, .16, 0, 0, 0, .24][n] ?? 0) / (1 + (f / 4800) ** 2), floor: .5, wide: .9 }))),
  lute: (r) => inst(R, roots([45, 51, 57, 63, 69, 75], (m) => pluck(m, r, { secs: 1.7, damp: .2, hard: 1, at: .11, twin: 6, body: [[210, 1.4, 5], [480, 1.6, 4], [1100, 1.4, 3]] }))),
  harp: (r) => inst(R, roots([48, 55, 62, 69, 76, 83], (m) => pluck(m, r, { secs: 2.6, damp: .3, hard: .7, at: .32, body: [[180, 1, 3], [330, 1.2, 2]] }))),
  wood: (r) => inst(R, pitched([45, 53, 61, 69, 77, 85], r, (m) => struck(r, { f: hz(m), modes: WOOD, d: 1.5 - (m - 45) * .022, split: .2, tick: .2, tickAt: 900, soft: .001, sr: R }))),
  ice: (r) => inst(R, pitched([67, 75, 83, 91], r, (m) => struck(r, { f: hz(m), modes: GLASS, d: 2.6 - (m - 67) * .05, split: 1.1, tick: .22, tickAt: 6500, sr: R }))),
  drone: (r) => inst(R, roots([26, 33, 40], (m) => smear(m, r, { amp: (n, f) => n ** -.7 * (.4 + bump(f, 140, 60, 1) + bump(f, 330, 80, .7) + bump(f, 620, 120, .5)) / (1 + (f / 1100) ** 3), cents: 14, grow: 1.05, floor: 3 }))),
  braam: (r) => inst(R, roots([26, 33, 40], (m) => { const a = brass(m, r, { secs: 3.6, players: 7, index: 7, push: .05, hold: .55, grit: 3, body: 300 }), n = a.l.length, s = buf(n / R, R); ping(s, R, hz(m), .9, 3.4, { a: .02, drop: .3, dropT: .05 }); for (const x of [a.l, a.r]) mix(x, s, .55); level([a.l, a.r], .92); return a })),
  tick: (r) => inst(F, takes(4, (i) => { const x = buf(.18, F), f = i & 1 ? 1650 : 2150; for (const [k, g, d] of [[1, .8, .05], [1.71, .6, .035], [2.9, .5, .025], [4.6, .3, .02], [.31, .5, .06]]) ping(x, F, f * k * (.98 + r() * .04), g, d); mix(x, env(noise(x.length, r), F, ad(.0002, .006)), .5); return trim(level(room(x, F, r, { secs: .45, g: .2, lp: 6000 }), .8), F) })),
}

/** Weigh each recording the way ears do and store it small: 16-bit samples plus the gain that makes it as loud as the rest. */
export function finish(b) {
  for (const z of b.zones) {
    const x = filt(z.l.slice(), b.sr, 'hp', 55, .6); peak(x, b.sr, 3500, .5, 3.5); const w = z.loop ? x.length : Math.round(b.sr * .3), hop = Math.max(1, w >> 2); let top = 1e-9; for (let at = 0; at === 0 || at + w <= x.length; at += hop) { let e = 0; const n = Math.min(x.length, at + w); for (let i = at; i < n; i++) e += x[i] * x[i]; top = Math.max(top, e / w) }
    z.g = Math.min(4, .12 / Math.sqrt(top)); for (const k of ['l', 'r']) if (z[k]) { const s = z[k], o = new Int16Array(s.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(clamp(s[i], -1, 1) * 32767); z[k] = o }
  }
  return b
}
/** The seed belongs to the name, so adding an instrument never changes the others. */
export const bake = (name, make) => { let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return finish(make(seeded(h))) }

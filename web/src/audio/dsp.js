// Small signal tools used to render the instruments once, before anything plays. Nothing here runs per note.
export const hz = (m) => 440 * 2 ** ((m - 69) / 12)
export const TAU = Math.PI * 2
/** Seeded noise, so every visit gets the same instruments. */
export const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export const buf = (secs, sr) => new Float32Array(Math.ceil(secs * sr))
const SIN = new Float32Array(16385); for (let i = 0; i < 16385; i++) SIN[i] = Math.sin(i / 16384 * TAU)
/** Sine of a phase counted in turns. */
export const sin1 = (p) => { p = (p - Math.floor(p)) * 16384; const i = p & 16383; return SIN[i] + (SIN[i + 1] - SIN[i]) * (p - (p | 0)) }

/** In-place inverse FFT, then keep the real part: turns a drawn spectrum into sound. */
export function ifft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, wr = new Float64Array(h), wi = new Float64Array(h); for (let k = 0; k < h; k++) { wr[k] = Math.cos(TAU * k / len); wi[k] = Math.sin(TAU * k / len) }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, xr = re[b] * wr[k] - im[b] * wi[k], xi = re[b] * wi[k] + im[b] * wr[k]; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi }
  }
}

/** State-variable filter over a whole buffer. `f` may be a number or a function of seconds. Modes: lp, bp, hp, notch. */
export function filt(x, sr, mode, f, q = .7) {
  let a = 0, b = 0; const fn = typeof f === 'function', k = 1 / q; let g = 0, d = 0
  for (let i = 0; i < x.length; i++) {
    if (fn ? !(i & 15) : !i) { g = Math.tan(Math.PI * Math.min(.49, Math.max(5, fn ? f(i / sr) : f) / sr)); d = 1 / (1 + g * (g + k)) }
    const v3 = x[i] - b, v1 = d * (a + g * v3), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b
    x[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : mode === 'hp' ? x[i] - k * v1 - v2 : x[i] - k * v1
  }
  return x
}
/** Bell-shaped boost or cut, in decibels. */
export function peak(x, sr, f, q, db) { const y = filt(x.slice(), sr, 'bp', f, q), g = 10 ** (db / 20) - 1; for (let i = 0; i < x.length; i++) x[i] += y[i] * g; return x }
export const noise = (n, r) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r() * 2 - 1; return o }
/** Noise that falls 3 dB an octave, like wind and water do. */
export function pink(n, r) { const o = new Float32Array(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = .99765 * a + w * .099; b = .963 * b + w * .2965; c = .57 * c + w * 1.0527; o[i] = (a + b + c + w * .1848) * .18 } return o }
export const env = (x, sr, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i / sr); return x }
/** Attack in seconds, then fall by 60 dB over `d` seconds. */
export const ad = (a, d) => (t) => (t < a ? t / a : Math.exp(-6.9 * (t - a) / d))
export const mix = (to, x, g = 1, at = 0) => { for (let i = 0, n = Math.min(x.length, to.length - at); i < n; i++) to[at + i] += x[i] * g; return to }
export const drive = (x, k) => { const n = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) * n; return x }
export const loudest = (...xs) => { let m = 1e-9; for (const x of xs) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v } return m }
export const level = (xs, to = .9) => { const g = to / loudest(...xs); for (const x of xs) for (let i = 0; i < x.length; i++) x[i] *= g; return xs }
/** Drop the silent end and fade the last few milliseconds so nothing clicks. */
export function trim(xs, sr, floor = 6e-4) {
  const top = loudest(...xs) * floor; let n = xs[0].length; while (n > 64 && xs.every((x) => Math.abs(x[n - 1]) < top)) n--
  const out = xs.map((x) => x.slice(0, n)), f = Math.min(n >> 1, Math.round(sr * .012)); for (const x of out) for (let i = 0; i < f; i++) x[n - 1 - i] *= i / f
  return out
}
/** A cycle-exact sine partial with exponential decay and an optional pitch drop, added to `to`. */
export function ping(to, sr, f, g, d, { at = 0, drop = 0, dropT = .03, a = .0006, ph = 0 } = {}) {
  const s0 = Math.round(at * sr), n = Math.min(to.length - s0, Math.ceil((d * 1.15 + a) * sr)); if (f > sr * .47 || n <= 0) return to; let p = ph, e = 1; const k = Math.exp(-6.9 / (d * sr)), up = 1 / Math.max(1, a * sr), dk = Math.exp(-1 / (dropT * sr)); let dr = drop
  for (let i = 0; i < n; i++) { p += f * (1 + dr) / sr; dr *= dk; const at0 = i * up; to[s0 + i] += SIN[((p - Math.floor(p)) * 16384) | 0] * g * e * (at0 < 1 ? at0 : 1); e *= k }
  return to
}
/** Short room baked into a one-shot: eight taps and a diffuse tail, different left and right. */
export function room(x, sr, r, { secs = .5, g = .25, lp = 3500, pre = .006, width = 1 } = {}) {
  const n = x.length + Math.ceil(secs * sr * .7), out = [new Float32Array(n), new Float32Array(n)], src = filt(x.slice(), sr, 'lp', lp, .6)
  const taps = [0, 1].map(() => Array.from({ length: 26 }, (_, i) => { const t = pre + secs * .5 * (i / 26) ** 1.5 * (1 + r() * .3); return [Math.round(t * sr), (r() < .5 ? -1 : 1) * Math.exp(-6.9 * t / secs) * (1 - .35 * r())] }))
  for (let c = 0; c < 2; c++) { mix(out[c], x); for (const [d, v] of taps[c]) mix(out[c], src, v * g * (c && width < 1 ? width : 1), d) }
  return out
}

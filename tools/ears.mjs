// What a deaf reviewer can still check about a sound: spectrogram and piano-roll pictures, loudness, balance, width, attacks.
import fs from 'node:fs'
import zlib from 'node:zlib'
export function writeWav(file, chs, sr) {
  const n = chs[0].length, c = chs.length, b = Buffer.alloc(44 + n * c * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40)
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(chs[k][i] * 32767))), 44 + (i * c + k) * 2); fs.writeFileSync(file, b)
}
export function readWav(file) { const b = fs.readFileSync(file), c = b.readUInt16LE(22), sr = b.readUInt32LE(24), at = b.indexOf('data') + 8, n = (b.length - at) / 2 / c | 0, chs = Array.from({ length: c }, () => new Float32Array(n)); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) chs[k][i] = b.readInt16LE(at + (i * c + k) * 2) / 32768; return { chs, sr } }
/** Power spectrum of a windowed slice. */
export function power(x, at, N) {
  const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = (x[at + i] ?? 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / N))
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t } }
  for (let len = 2; len <= N; len <<= 1) { const h = len >> 1, a = -2 * Math.PI / len; for (let k = 0; k < h; k++) { const wr = Math.cos(a * k), wi = Math.sin(a * k); for (let i = k; i < N; i += len) { const q = i + h, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[i] - xr; im[q] = im[i] - xi; re[i] += xr; im[i] += xi } } }
  const o = new Float64Array(N >> 1); for (let i = 0; i < N >> 1; i++) o[i] = (re[i] * re[i] + im[i] * im[i]) / (N * N) * 16 / 1.5; return o
}
// ---- pictures
const crc = (() => { const t = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n }); return (b) => { let c = ~0; for (const v of b) c = t[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0 } })()
export function writePng(file, w, h, rgb) {
  const chunk = (k, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(k, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b }, hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
const FONT = 'abcdefghijklmnopqrstuvwxyz0123456789-.:+/ '.split(''), BITS = '25755 65656 34443 65556 74647 74644 34553 55755 72227 11152 55655 44447 57755 65555 25552 65644 25563 65655 34216 72222 55557 55552 55775 55255 55222 71247 25552 26227 61247 61216 55711 74616 34652 71122 25252 25316 00700 00002 02020 02720 11244 00000'.split(' ')
export class Canvas {
  constructor(w, h, bg = [12, 10, 16]) { this.w = w; this.h = h; this.d = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) this.d.set(bg, i * 3) }
  px(x, y, c, a = 1) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 3; for (let k = 0; k < 3; k++) this.d[i + k] = this.d[i + k] * (1 - a) + c[k] * a }
  box(x, y, w, h, c, a = 1) { for (let j = Math.max(0, y | 0); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x | 0); i < Math.min(this.w, x + w); i++) this.px(i, j, c, a) }
  text(x, y, s, c = [235, 230, 220], z = 2) { for (const ch of String(s).toLowerCase()) { const b = BITS[FONT.indexOf(ch)] ?? BITS[41]; for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (+b[r] >> (2 - k) & 1) this.box(x + k * z, y + r * z, z, z, c); x += 4 * z } }
  save(f) { writePng(f, this.w, this.h, this.d) }
}
const heat = (v) => { v = Math.min(1, Math.max(0, v)); return [255 * Math.min(1, v * 1.9) ** 1.1, 255 * Math.min(1, Math.max(0, v * 1.7 - .62)), 255 * (v < .5 ? .1 + v * 1.0 : Math.max(.25, 1.1 - v) + Math.max(0, v - .85) * 4)] }
/** Log-frequency spectrogram, 30 Hz to 16 kHz, 80 dB deep, with a line every octave of A. */
export function spectro(c, chs, sr, x0, y0, w, h, { from = 0, to = chs[0].length / sr, N = 4096, range = 80, top = null, label = '' } = {}) {
  const x = new Float32Array(chs[0].length); for (const q of chs) for (let i = 0; i < x.length; i++) x[i] += q[i] / chs.length; const cols = [], lo = 30, hi = Math.min(16000, sr * .48); let m = 1e-12
  for (let i = 0; i < w; i++) { const t = from + (to - from) * (i + .5) / w, p = power(x, Math.max(0, Math.round(t * sr - N / 2)), N), col = new Float64Array(h); for (let j = 0; j < h; j++) { const f0 = lo * (hi / lo) ** (j / h), f1 = lo * (hi / lo) ** ((j + 1) / h), a = f0 * N / sr, b = f1 * N / sr; let v = 0; if (b - a < 1) { const k = Math.floor((a + b) / 2), q = (a + b) / 2 - k; v = p[k] * (1 - q) + (p[k + 1] ?? 0) * q } else for (let k = Math.ceil(a); k <= b; k++) v = Math.max(v, p[k] ?? 0); col[j] = v; if (v > m) m = v } cols.push(col) }
  const T = top ?? 10 * Math.log10(m); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) c.px(x0 + i, y0 + h - 1 - j, heat(1 + (10 * Math.log10(cols[i][j] + 1e-15) - T) / range)); for (const f of [55, 110, 220, 440, 880, 1760, 3520, 7040, 14080]) if (f < hi) { const y = y0 + h - 1 - h * Math.log(f / lo) / Math.log(hi / lo); for (let i = 0; i < w; i += 6) c.px(x0 + i, y, [255, 255, 255], .35) } if (label) { c.box(x0, y0, label.length * 8 + 6, 14, [0, 0, 0], .6); c.text(x0 + 3, y0 + 2, label) }
}
/** Many short files as one contact sheet. */
export function sheet(out, files, { cols = 5, w = 300, h = 190, N = 2048, range = 80, secs } = {}) { const rows = Math.ceil(files.length / cols), c = new Canvas(cols * (w + 4), rows * (h + 4), [60, 60, 60]); files.forEach((f, i) => { const { chs, sr } = typeof f === 'string' ? readWav(f) : f; spectro(c, chs, sr, (i % cols) * (w + 4), (i / cols | 0) * (h + 4), w, h, { N, range, to: secs ?? chs[0].length / sr, label: (typeof f === 'string' ? f.split('/').pop().replace('.wav', '') : f.name) + ' ' + (chs[0].length / sr).toFixed(1) + 's' }) }); c.save(out) }
// ---- numbers
/** Loudness after EBU R128 and ITU-R BS.1770: integrated, range, true peak, and momentary ten times a second. */
export function r128({ chs, sr }) {
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v } return y }
  const weigh = (x) => { let K = Math.tan(Math.PI * 1681.974450955533 / sr), Q = .7071752369554196, V = 10 ** (3.999843853973347 / 20), W = V ** .4996667741545416, d = 1 + K / Q + K * K; x = biquad(x, (V + W * K / Q + K * K) / d, 2 * (K * K - V) / d, (V - W * K / Q + K * K) / d, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d); K = Math.tan(Math.PI * 38.13547087602444 / sr); Q = .5003270373238773; d = 1 + K / Q + K * K; return biquad(x, 1, -2, 1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d) }
  const hop = Math.round(sr / 10), n = Math.floor(chs[0].length / hop), e = new Float64Array(n); for (const c of chs) { const y = weigh(c); for (let k = 0; k < n; k++) { let s = 0; for (let i = k * hop; i < (k + 1) * hop; i++) s += y[i] * y[i]; e[k] += s / hop } }
  const db = (v) => -.691 + 10 * Math.log10(v + 1e-13), over = (w) => Array.from({ length: Math.max(0, n - w + 1) }, (_, k) => { let s = 0; for (let i = 0; i < w; i++) s += e[k + i]; return s / w }), mean = (a) => a.reduce((q, v) => q + v, 0) / a.length, gate = (a, rel) => { const loud = a.filter((v) => db(v) > -70); if (!loud.length) return []; const t = db(mean(loud)) - rel; return loud.filter((v) => db(v) > t) }
  const m = over(4), g = gate(m, 10), t = gate(over(30), 20).map(db).sort((a, b) => a - b), at = (q) => t[Math.min(t.length - 1, Math.round(q * (t.length - 1)))]
  // True peak: the wave between the samples, from a windowed sinc at the three quarter points. Only near loud samples, where it can matter.
  let top = 0; for (const c of chs) for (const v of c) { const a = Math.abs(v); if (a > top) top = a } const T = [.25, .5, .75].map((f) => Array.from({ length: 24 }, (_, i) => { const x = i - 11 - f; return Math.sin(Math.PI * x) / (Math.PI * x) * (.5 + .5 * Math.cos(Math.PI * x / 12.5)) })), near = top * .5; let peak = top
  for (const c of chs) for (let i = 12; i < c.length - 13; i++) if (Math.abs(c[i]) > near || Math.abs(c[i + 1]) > near) for (const h of T) { let s = 0; for (let k = 0; k < 24; k++) s += c[i - 11 + k] * h[k]; s = Math.abs(s); if (s > peak) peak = s }
  const r = (v) => +v.toFixed(1); return { lufs: g.length ? r(db(mean(g))) : -Infinity, lra: t.length ? r(at(.95) - at(.1)) : 0, peak: r(20 * Math.log10(peak + 1e-9)), momentary: [-120, -120, -120, ...m.map((v) => r(db(v)))] }
}
export const BANDS = [[20, 60, 'sub'], [60, 120, 'bass'], [120, 250, 'low'], [250, 500, 'lowmid'], [500, 1000, 'mid'], [1000, 2000, 'upmid'], [2000, 4000, 'pres'], [4000, 8000, 'brill'], [8000, 16000, 'air']]
/** Share of energy per band in dB relative to the loudest, plus width (side over mid) per band. */
export function balance(chs, sr, from = 0, to = chs[0].length / sr) {
  const N = 8192, n = Math.floor((to - from) * sr), mid = new Float32Array(n), side = new Float32Array(n), o = Math.round(from * sr), L = chs[0], R = chs[1] ?? L; for (let i = 0; i < n; i++) { mid[i] = (L[o + i] + R[o + i]) / 2; side[i] = (L[o + i] - R[o + i]) / 2 }
  const M = new Float64Array(9), S = new Float64Array(9); let cen = 0, tot = 0; for (let at = 0; at + N < n; at += N * (n > sr * 60 ? 4 : 1)) { const a = power(mid, at, N), b = power(side, at, N); BANDS.forEach(([lo, hi], k) => { for (let i = Math.ceil(lo * N / sr); i < hi * N / sr && i < a.length; i++) { M[k] += a[i]; S[k] += b[i]; cen += (a[i] + b[i]) * i * sr / N; tot += a[i] + b[i] } }) }
  const e = M.map((v, i) => v + S[i]), m = Math.max(...e); return { bands: Object.fromEntries(BANDS.map((b, i) => [b[2], +(10 * Math.log10(e[i] / m + 1e-12)).toFixed(1)])), width: Object.fromEntries(BANDS.map((b, i) => [b[2], +Math.sqrt(S[i] / (M[i] + 1e-15)).toFixed(2)])), centroid: Math.round(cen / tot) }
}
/** Attacks per second, from jumps in spectral energy. */
export function onsets(chs, sr, from = 0, to = chs[0].length / sr) {
  const N = 1024, hop = 512, x = chs[0], y = chs[1] ?? x, m = new Float32Array(Math.round((to - from) * sr)); for (let i = 0; i < m.length; i++) m[i] = (x[i + Math.round(from * sr)] + y[i + Math.round(from * sr)]) / 2; let last = null; const flux = []
  for (let at = 0; at + N < m.length; at += hop) { const p = power(m, at, N).map((v) => Math.log10(1e-9 + v)); let s = 0; if (last) for (let i = 1; i < p.length; i++) s += Math.max(0, p[i] - last[i]); flux.push(s / p.length); last = p }
  let n = 0; for (let i = 8; i < flux.length - 4; i++) { const w = flux.slice(i - 8, i + 8), a = w.reduce((q, v) => q + v, 0) / w.length; if (flux[i] > a * 1.5 + .04 && flux[i] === Math.max(...flux.slice(i - 3, i + 4))) n++ } return +(n / (to - from)).toFixed(2)
}

// All sound is synthesised here: an adaptive score that thickens with the horde, and effects that
// are played once per frame per kind, however many thousand times they happened.
const N = (m) => 440 * 2 ** ((m - 69) / 12)
const PROG = [[0, 3, 7], [-4, 0, 3], [5, 8, 12], [-5, -1, 2], [0, 3, 7], [-2, 2, 5], [-4, 0, 3], [1, 5, 8]]
const REGION_ROOT = [38, 36, 40, 35, 41, 37, 39, 34, 36, 33]
const MOTIF = [[0, 12], [6, 15], [8, 14], [14, 12], [16, 7], [24, 10], [28, 8], [32, 7], [40, 12], [46, 13], [48, 12], [56, 8]]
export class Audio {
  constructor(vol) { this.vol = { master: .8, music: .55, sfx: .7, ...vol }; this.intensity = 0; this.boss = 0; this.calm = 1; this.region = 0; this.last = {}; this.step = 0 }
  start() {
    if (this.ac) { this.ac.resume(); return }
    const ac = this.ac = new (window.AudioContext ?? window.webkitAudioContext)({ latencyHint: 'interactive' }), g = (v, to) => { const n = ac.createGain(); n.gain.value = v; n.connect(to); return n }
    this.lim = ac.createDynamicsCompressor(); this.lim.threshold.value = -14; this.lim.ratio.value = 8; this.lim.attack.value = .004; this.lim.connect(ac.destination)
    this.master = g(this.vol.master, this.lim); this.music = g(this.vol.music * .5, this.master); this.fx = g(this.vol.sfx * .6, this.master)
    const len = ac.sampleRate * 3.4, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .42 * t); d[i] = lp * (1 - t) ** 2.6 } }
    const cv = ac.createConvolver(); cv.buffer = ir; cv.connect(g(1.1, this.music)); this.hall = g(.5, cv); const cv2 = ac.createConvolver(); cv2.buffer = ir; cv2.connect(g(.9, this.fx)); this.room = g(.3, cv2)
    const nb = this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
    this.next = ac.currentTime + .1; this.timer = setInterval(() => this.schedule(), 40)
  }
  set(k, v) { this.vol[k] = v; if (!this.ac) return; const t = this.ac.currentTime; this.master.gain.setTargetAtTime(this.vol.master, t, .05); this.music.gain.setTargetAtTime(this.vol.music * .5, t, .05); this.fx.gain.setTargetAtTime(this.vol.sfx * .6, t, .05) }
  duck(on) { if (this.ac) this.fx.gain.setTargetAtTime(this.vol.sfx * (on ? .15 : .6), this.ac.currentTime, .12) }
  tone(f, t, d, { type = 'sine', g = .2, to = this.fx, a = .004, end = f, lp, send = 0, det = 0 } = {}) {
    const ac = this.ac, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (end !== f) o.frequency.exponentialRampToValueAtTime(Math.max(12, end), t + d); o.detune.value = det
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0004, t + d); let n = o; if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, t); q.frequency.exponentialRampToValueAtTime(Math.max(60, lp * .25), t + d); o.connect(q); n = q } n.connect(v); v.connect(to); if (send) { const s = ac.createGain(); s.gain.value = send; v.connect(s); s.connect(to === this.music ? this.hall : this.room) } o.start(t); o.stop(t + d + .02)
  }
  hiss(t, d, { f = 1200, end = f, q = .8, g = .2, type = 'bandpass', to = this.fx, a = .002, send = 0 } = {}) {
    const ac = this.ac, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + d); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(b); b.connect(v); v.connect(to); if (send) { const z = ac.createGain(); z.gain.value = send; v.connect(z); z.connect(to === this.music ? this.hall : this.room) } s.start(t, Math.random()); s.stop(t + d + .02)
  }
  schedule() { if (this.ac.state !== 'running') return; const bpm = 84 + this.intensity * 46 + this.boss * 14, d = 60 / bpm / 4; if (this.next < this.ac.currentTime - .5) this.next = this.ac.currentTime + .05; while (this.next < this.ac.currentTime + .16) { this.bar(this.step++, this.next, d); this.next += d } }
  bar(s, t, d) {
    const to = this.music, i = this.intensity, b = this.boss, root = REGION_ROOT[this.region] ?? 38, ch = PROG[(s >> 4) % 8], k = s % 16, hall = .7
    if (k === 0) { // drone, choir, low strings
      const L = d * 17; for (const [n, det] of [[root + ch[0], -6], [root + ch[0], 7], [root + ch[0] + 12, 3], [root + ch[2], -4]]) this.tone(N(n), t, L, { type: 'sawtooth', g: .055 + .02 * i, to, a: L * .25, lp: 240 + 500 * i, send: hall, det })
      if (i > .22 || b) for (const n of ch) for (const det of [-9, 8]) this.tone(N(root + 24 + n), t, L, { type: 'triangle', g: .022 + .03 * i, to, a: L * .3, lp: 900 + 900 * i, send: 1, det })
      if (i > .6 || b) for (const n of ch) this.tone(N(root + 36 + n), t, L, { type: 'sawtooth', g: .012 + .012 * b, to, a: L * .2, lp: 1500, send: 1, det: 5 })
    }
    const w = s % 64, m = MOTIF.find((q) => q[0] === w); if (m && (s >> 6) % 2 === (this.calm > .5 ? 0 : 1) || (m && b)) { const f = N(root + 24 + m[1]); this.tone(f, t, 2.6, { g: .085, to, send: 1.1 }); this.tone(f * 2.76, t, 1.1, { g: .02, to, send: .8 }); this.tone(f * 5.4, t, .4, { g: .008, to, send: .5 }) }
    if (i > .12 || b) { const pat = b ? 0xb6db : i > .55 ? 0xb6b6 : 0x9292; if (pat >> (15 - k) & 1) this.tone(N(root + 12 + ch[(k * 5) % 3]), t, d * 1.7, { type: 'sawtooth', g: .05 + .05 * i, to, lp: 420 + 1500 * i, send: .25 }) }
    if (i > .08 || b) { const kick = b ? [0, 3, 6, 8, 11, 14] : i > .5 ? [0, 6, 8, 14] : i > .25 ? [0, 8, 11] : [0]; if (kick.includes(k)) { const v = (k === 0 ? 1 : .72) * (.26 + .3 * i + .1 * b); this.tone(118, t, .42, { g: v, end: 38, to, send: .28 }); this.hiss(t, .09, { f: 320, g: v * .4, to, type: 'lowpass' }) } }
    if (i > .38 || b) { if (k % 8 === 4) this.hiss(t, .2, { f: 1700, end: 700, g: .09 + .06 * i, to, send: .5 }); if (k % 2 === 0 || i > .8) this.hiss(t, .04, { f: 7600, g: .022 * (k % 4 ? .6 : 1) + .012 * i, type: 'highpass', to }) }
    if (i > .72) this.tone(N(root + 36 + [0, 3, 7, 12, 7, 3][s % 6] + (ch[0] > 0 ? ch[0] : 0)), t, d * 1.3, { type: 'square', g: .013 + .01 * i, to, lp: 2600, send: .5 })
    if (s % 128 === 0 && i > .3) { this.hiss(t, 3, { f: 2600, end: 400, g: .1, to, send: 1 }); this.tone(N(root - 12), t, 3.2, { g: .3, to, send: .6 }) }
  }
  /** counts: how often each effect happened since the last frame. */
  effects(c) {
    if (!this.ac || this.ac.state !== 'running') return; const t = this.ac.currentTime + .002
    const can = (i, gap) => { if (!c[i] || t - (this.last[i] ?? 0) < gap) return 0; this.last[i] = t; return Math.min(1.6, .55 + Math.log10(c[i]) * .45) }, r = () => .92 + Math.random() * .16; let v
    if ((v = can(0, .045))) { this.xpn = t - (this.xpt ?? 0) < .4 ? Math.min((this.xpn ?? 0) + 1, 14) : 0; this.xpt = t; this.tone(N(74 + [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22, 24][this.xpn]), t, .13, { g: .035 * v, type: 'triangle', send: .2 }) }
    if (c[1]) for (const [k, n] of [[0, 62], [1, 69], [2, 74], [3, 77]]) this.tone(N(n), t + k * .055, 1.1, { g: .09, type: 'triangle', send: .8 })
    if ((v = can(2, .05))) { this.hiss(t, .13, { f: 900 * r(), end: 240, g: .13 * v, q: .7 }); this.tone(170 * r(), t, .1, { g: .07 * v, end: 60 }) }
    if ((v = can(3, .09))) { this.hiss(t, .34, { f: 520 * r(), end: 90, g: .24 * v, type: 'lowpass', send: .3 }); this.tone(96 * r(), t, .36, { g: .22 * v, end: 34 }) }
    if ((v = can(4, .16))) { this.tone(210, t, .2, { g: .22, end: 70, type: 'sawtooth', lp: 900 }); this.hiss(t, .1, { f: 2400, g: .12 }) }
    if (c[5]) { this.tone(130, t, 3.2, { g: .5, end: 22, type: 'sawtooth', lp: 700, send: 1 }); this.hiss(t, 2.6, { f: 800, end: 60, g: .3, type: 'lowpass', send: 1 }) }
    if ((v = can(6, .07))) this.hiss(t, .1, { f: 2100 * r(), end: 900, g: .06 * v, q: 2 })
    if ((v = can(7, .07))) { this.hiss(t, .2, { f: 5200 * r(), end: 900, g: .13 * v, type: 'highpass', send: .3 }); this.tone(1700 * r(), t, .09, { type: 'square', g: .025 * v, end: 190 }) }
    if ((v = can(8, .1))) { this.hiss(t, .42, { f: 320 * r(), end: 1500, g: .12 * v, send: .3 }); this.tone(120 * r(), t, .3, { g: .14 * v, end: 52 }) }
    if ((v = can(9, .25))) { this.tone(72, t, 1.5, { g: .5, end: 24, send: .7 }); this.hiss(t, 1.3, { f: 1900, end: 90, g: .3, type: 'lowpass', send: .9 }) }
    if ((v = can(10, .2))) this.hiss(t, .9, { f: 260, end: 1100, g: .09, q: 3, a: .3, send: .4 })
    if ((v = can(11, .25))) { this.tone(330 * r(), t, .9, { type: 'sawtooth', g: .05, lp: 2600, end: 290, a: .05, send: .5 }); this.tone(662, t, .8, { type: 'square', g: .02, lp: 3000, a: .05 }) }
    if ((v = can(12, .2))) { this.hiss(t, .5, { f: 3600, end: 240, g: .24, send: .7 }); this.tone(260, t, .5, { g: .2, end: 44 }) }
    if ((v = can(13, .06))) { this.tone(105 * r(), t, .42, { g: .2 * v, end: 30 }); this.hiss(t, .36, { f: 900 * r(), end: 110, g: .17 * v, type: 'lowpass', send: .25 }) }
    if (c[14]) { for (const f of [48, 51, 73]) this.tone(f, t, 3.4, { type: 'sawtooth', g: .24, end: f * .7, lp: 700, a: .35, send: 1 }); this.hiss(t, 3, { f: 240, end: 90, g: .3, a: .5, type: 'lowpass', send: 1 }) }
    if ((v = can(15, .3))) this.tone(66, t, .9, { type: 'sawtooth', g: .16, end: 92, lp: 420, a: .2, send: .5 })
    if (c[16]) { this.tone(58, t, 4, { g: .6, end: 18, send: 1 }); this.hiss(t, 3.6, { f: 2400, end: 60, g: .36, type: 'lowpass', send: 1 }); for (const [k, n] of [[0, 50], [1, 57], [2, 62], [3, 65], [4, 69]]) this.tone(N(n + 12), t + .5 + k * .12, 3, { type: 'triangle', g: .1, send: 1.2 }) }
    if (c[17]) for (const [k, n] of [[0, 69], [1, 74], [2, 81]]) this.tone(N(n), t + k * .07, 1.4, { g: .1, send: 1 })
    if (c[18]) this.hiss(t, .24, { f: 700, end: 3200, g: .14, q: 1.4 })
    if (c[19]) this.hiss(t, .15, { f: 420, end: 900, g: .07 })
    if (c[20]) for (const n of [38, 45, 50]) this.tone(N(n), t, 2.2, { type: 'sawtooth', g: .15, lp: 900, a: .18, send: 1 })
    if ((v = can(21, .06))) { this.tone(N(88) * r(), t, .1, { type: 'square', g: .018 }); this.tone(N(93), t + .05, .2, { type: 'triangle', g: .035 }) }
    if (c[22]) this.tone(N(65), t, .5, { g: .12, end: N(77), send: .4 })
    if (c[23]) for (const [k, n] of [[0, 57], [1, 62], [2, 65], [3, 69], [4, 74], [5, 77], [6, 81]]) this.tone(N(n), t + k * .06, 1.3, { type: 'triangle', g: .085, send: .9 })
  }
  ui(k = 0) { if (this.ac?.state === 'running') this.tone(k ? 520 : 380, this.ac.currentTime, .07, { type: 'triangle', g: .05 }) }
}

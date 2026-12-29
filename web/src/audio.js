// All sound is synthesised, none is recorded or loaded. This side only watches the game and passes on one short
// row of numbers a frame; the playing happens on the audio thread (audio/worklet.js), from instruments a worker
// draws once (audio/bake.js), following music written for this game (audio/songs.js).
import { AT, STATE } from './audio/fx.js'
const curve = (v, at) => (v / at) ** 1.5, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), IDS = 32
export class Audio {
  constructor(vol) {
    this.vol = { master: .8, music: .55, sfx: .7, ...vol }; this.intensity = 0; this.boss = 0; this.calm = 1; this._region = 0; this.row = new Float32Array(AT.size); this.shelf = []; this.cds = new Float32Array(6); this.right = [1, 0]; this.at = [0, 0]; this.fresh = true; this.ducked = false; this.was = { fused: -1, air: 0, vy: 0 }; this.blank()
    try { for (let part = 0; part < 2; part++) { const w = new Worker(new URL('./audio/bake.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => this.stock(data); w.onerror = () => this.bakeHere(); w.postMessage({ part, of: 2 }) } } catch { this.bakeHere() }
  }
  /** No worker: draw the instruments here instead, one at a time between frames. */
  async bakeHere() { if (this.here) return; this.here = true; const { ORDER, ALL } = await import('./audio/bake.js'), { bake } = await import('./audio/bank.js'); for (const k of ORDER) { this.stock({ add: k, inst: bake(k, ALL[k]) }); await new Promise((r) => setTimeout(r, 30)) } }
  stock(m) { if (this.node) this.node.port.postMessage(m, m.inst.zones.flatMap((z) => (z.r ? [z.l.buffer, z.r.buffer] : [z.l.buffer]))); else this.shelf.push(m) }
  /** Must be called from a click, tap or key. Safe to call again. */
  start() {
    if (this.ac) { if (this.ac.state !== 'running' && !document.hidden) this.ac.resume().catch(() => {}); return } const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return
    // One rate everywhere: a headset in call mode runs at 8 kHz, below what the filters are made for, and a studio card at 192 costs four times the work.
    const ac = this.ac = new AC({ latencyHint: 'interactive', sampleRate: 48000 }); ac.resume?.().catch?.(() => {}); this.attach(ac).catch((e) => { console.warn('No sound: ' + e.message); ac.close?.()?.catch?.(() => {}); if (this.ac === ac) this.ac = null }) // the next run tries again
    // Phones take the sound away for calls and locks. The next touch asks for it back.
    const wake = () => { if (ac.state !== 'running' && ac.state !== 'closed' && !document.hidden) ac.resume().catch(() => {}) }; for (const k of ['pointerdown', 'keydown', 'touchend']) addEventListener(k, wake, { passive: true })
  }
  async attach(ac) { await ac.audioWorklet.addModule(new URL('./audio/worklet.js', import.meta.url)); const n = new AudioWorkletNode(ac, 'dread', { numberOfInputs: 0, outputChannelCount: [2] }); n.connect(ac.destination); this.node = n; this.volume(); this.say({ region: this._region }); for (const m of this.shelf.splice(0)) this.stock(m); this.fresh = true; if (this.last != null) { this.row[AT.state] = this.last; this.post() } }
  say(m) { this.node?.port.postMessage(m) }
  volume() { const v = this.vol; this.say({ vol: { master: curve(v.master, .8), music: curve(v.music, .55), sfx: curve(v.sfx, .7) } }) }
  set(k, v) { this.vol[k] = v; this.volume() }
  get region() { return this._region } set region(r) { if (r !== this._region) { this._region = r; this.say({ region: r }) } }
  duck(on) { this.ducked = on; if (!this.framed) this.say({ duck: !!on }) }
  ui(k = 0) { this.say({ ui: k }) }
  blank() { const r = this.row; r.fill(0); r[AT.hp] = 1 }
  /** counts: how often each effect happened since the last frame. They wait in the row for `frame`, which knows the rest; a row without the colossus in it would end its music. */
  effects(c) { const r = this.row; for (let i = 0; i < c.length && i < IDS; i++) r[i] += c[i]; if (!this.framed) { r[AT.state] = STATE.play; r[AT.heat] = this.intensity; this.post() } }
  post() { if (this.node && this.ac.state === 'running') this.node.port.postMessage(this.row); this.blank() }

  // ---- optional: where things are. Without these calls everything still plays, from the middle.
  /** Left to right in -1..1, and how far, for a spot in the world. */
  place(x, z) { const dx = x - this.at[0], dz = z - this.at[1], d = Math.hypot(dx, dz); return [clamp((dx * this.right[0] + dz * this.right[1]) / (d + 7), -.85, .85), d] }
  /** Particle bursts, `size` floats each: where, how many, which kind, which tint. The biggest of the frame says where the explosions and the dying are. */
  near(b, size = 16) {
    const r = this.row; let sx = 0, sz = 0, n = 0, top = 0, at = -1, best = 0; for (let i = 0; i + size <= b.length; i += size) { const k = b[i + 4], w = b[i + 3]; if (k === 0 || k === 2 || k === 6 || k === 11 || Math.abs(b[i] - this.at[0]) + Math.abs(b[i + 2] - this.at[1]) < 1.5) continue; sx += b[i] * w; sz += b[i + 2] * w; n += w; if (w > top) { top = w; at = i } if (k !== 4 && b[i + 5] < 8 && w > best) { best = w; r[AT.school] = b[i + 5] } } // tints from 8 up belong to no school, but a slam still has a place
    if (n) { const [p, d] = this.place(sx / n, sz / n); r[AT.killPan] = p; r[AT.killFar] = d } if (at >= 0) { const [p, d] = this.place(b[at], b[at + 2]); r[AT.boomPan] = p; r[AT.boomFar] = d }
  }
  /** Lightning, 12 floats each. */
  zaps(b) { if (b.length < 12) return; const [p, d] = this.place(b[4], b[6]); this.row[AT.zapPan] = p; this.row[AT.zapFar] = d }
  /** Damage numbers, 6 floats each: where, how much, which school, whether critical. Tints above 7 are healing. */
  hits(b) { const r = this.row; let h = 0, c = 0; for (let i = 0; i + 5 < b.length; i += 6) { if (b[i + 4] > 7) continue; if (b[i + 5] > 0) { if (!c++) r[AT.critPan] = this.place(b[i], b[i + 2])[0] } else if (!h++) { r[AT.hitPan] = this.place(b[i], b[i + 2])[0]; r[AT.hitSchool] = b[i + 4] } } r[AT.hits] += h; r[AT.crits] += c }
  /** Once a frame, after everything else: the state of the game, the numbers on the screen, and how long the frame was. */
  frame(state, h, H, yaw, won, book, raw = 1 / 60) {
    const r = this.row, w = this.was; this.framed = true; const st = state === 'over' ? (won ? STATE.won : STATE.dead) : STATE[state] ?? STATE.loading, changed = st !== this.last; this.last = st; this.state = state; this.right[0] = Math.cos(yaw); this.right[1] = -Math.sin(yaw); this.at[0] = h[H.x]; this.at[1] = h[H.z]; 
    // Said again whenever play begins: the end of a run forgets a crossing that was still waiting.
    if (state === 'play' || state === 'offer') { if (changed) this._region = -1; this.region = h[H.region] }
    r[AT.state] = st; r[AT.killRate] = h[H.killRate];
    // A strong hero keeps the ground around them empty, so killing fast counts as danger as much as being surrounded.
    r[AT.heat] = state === 'title' ? this.intensity : Math.max(this.intensity, this.fury = (this.fury ?? 0) + (clamp(Math.log10(1 + h[H.killRate]) * .29, 0, 1) - (this.fury ?? 0)) * (1 - Math.exp(-1.2 * raw))); r[AT.hp] = state === 'play' && h[H.alive] ? h[H.hp] / Math.max(1, h[H.maxHp]) : 1; r[AT.event] = h[H.event]; if (h[H.event] === 6 && w.event !== 6 && r[17]) r[20] = 1; w.event = h[H.event]; r[AT.speed] = state === 'play' ? Math.hypot(h[H.vx], h[H.vz]) : 0; r[AT.air] = h[H.air] // a rift does not say so itself: it is the event that begins as a place is used
    if (w.fused >= 0 && h[H.fused] > w.fused) r[AT.fused] = 1; w.fused = h[H.fused]; const lit = h[H.glory] ?? 0; if (lit > (w.lit ?? 0) + .1) r[AT.glory] = 1; w.lit = lit; const vy = (h[H.y] - w.y) / raw; if (w.air && !h[H.air] && state === 'play') r[AT.fell] = clamp(Math.max(-vy, -w.vy), 1, 20); w.air = h[H.air]; w.vy = vy; w.y = h[H.y]
    // Of several colossi, the one that just woke, else the nearest still standing.
    let near = Infinity; const up = []; for (let k = 0; k < 3; k++) { const o = H.boss + k * 6; if (h[o] >= 0) { up.push(h[o]); const [p, d] = this.place(h[o + 3], h[o + 4]), rank = r[14] && !w.up?.includes(h[o]) ? -1 : h[o + 1] > 0 ? d : d + 1e6; if (rank < near) { near = rank; r[AT.boss] = h[o]; r[AT.bossPan] = p; r[AT.bossFar] = d; r[AT.bossHp] = h[o + 1] / Math.max(1, h[o + 2]) } } } w.up = up
    // A cooldown that jumps back up is an ability that just fired.
    for (let k = 0; k < 6; k++) { const o = H.slot + k * 6, cd = h[o + 2]; if (h[o] >= 0 && cd > .4 && cd > this.cds[k] + .1 && book && state === 'play') { const a = book[h[o]]; if (a) r[AT.casts + k] = 1 + a.beh + 16 * a.school } this.cds[k] = h[o] >= 0 ? cd : 0 }
    if (state === 'title') { r.fill(0, AT.hits, AT.speed); r[AT.glory] = r[AT.fused] = 0 } // the battle behind the title is a picture
    let any = changed; if (!any) for (let i = 0; i < IDS && !any; i++) any = r[i] > 0; if (any || state === 'play' || (this.n = (this.n ?? 0) + 1) % 8 === 0) this.post(); else this.blank()
  }
}

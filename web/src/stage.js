// A stand for one figure. Borrows the world that is already running, sends everyone else away, and walks the lens around whoever is left.
import { Sim } from './sim.js'
import { clamp, lerp } from './math.js'
import { TINTS } from './gpu.js'
const MODELS = 59, BINS = 294, FOV = .5
export class Stage {
  constructor(game) { this.g = game; this.on = false; this.turn = 0; this.t = 0 }
  /** who: { mesh, tall, dark, walk }. The model says how big it is; colossi are shown at a size that fits the yard, from low down. spot: where on the glass it stands, as fractions, and how much of the height it may fill. */
  show(who, spot = {}) {
    const g = this.g, s = g.sim; if (!s) return; const q = g.R.table[who.mesh * 3]?.box ?? [-who.tall * .4, 0, -who.tall * .4, who.tall * .8, who.tall, who.tall * .8], b = [q[0], q[1], q[2], q[0] + q[3], q[1] + q[4], q[2] + q[5]], lo = Math.max(0, b[1]), k = Math.min(1, 9 / Math.max(b[4] - lo, (b[3] - b[0]) * .7, (b[5] - b[2]) * .5)); this.who = { ...who, k, tall: (b[4] - lo) * k, mid: (b[4] + lo) / 2 * k, cx: (b[0] + b[3]) / 2 * k, cz: (b[2] + b[5]) / 2 * k, hx: (b[3] - b[0]) / 2 * k, hz: (b[5] - b[2]) / 2 * k }; g.R.F.set(who.dark ? [.012, .01, .012] : TINTS[3], 112); this.spot = { x: .5, y: .5, fill: .7, ...spot }; this.turn = 0
    const h = s.hud(); if (this.on === s) return this.face(); this.hide(); this.on = s; this.p = [h[22], h[23], h[24]]; this.yaw = 2.4; this.t = 0; this.far = 0; g.R.arcs = []; g.R.nums = []; g.R.partCpu.fill(-1e9); g.R.dev.queue.writeBuffer(g.R.part, 0, g.R.partCpu)
    s.draw = (v) => this.fill(Sim.prototype.draw.call(s, v)); s.decals = () => new Float32Array(0); s.drain = (k) => (k === 2 ? new Float32Array(0) : Sim.prototype.drain.call(s, k))
    const self = this; let v; g.view = { get eye() { v = self.lens(); return v.eye }, get at() { return v.at }, get fov() { return FOV } }
    g.env = { solid: 1, sunCol: [2.05, 1.68, 1.3], hurt: 0, low_hp: 0, fogD: .004 }; this.face()
  }
  /** Stand the lens where the ground is lower than the view: a big figure is seen from far off, and there may be a hill there. Stay put if the present side will do. */
  face() {
    const [x, y, z] = this.p, d = this.back(), hill = (a) => { let m = 0; for (let k = .3; k < 1.25; k += .1) m = Math.max(m, this.g.ground(x + Math.sin(a) * d * k, z + Math.cos(a) * d * k) - y); return m }
    if (d > 9 && hill(this.yaw) > .5) { let low = 1e9, pick = this.yaw; for (let i = 0; i < 32; i++) { const a = this.yaw + i * .19635, v = hill(a); if (v < low - .05) { low = v; pick = a } } this.yaw = pick }
    const a = this.yaw + .7; this.g.env.sun = [Math.sin(a) * .75, .6, Math.cos(a) * .75]
  }
  /** How far back the lens must stand for the figure to fill its share of the glass. */
  back() { const w = this.who, q = this.spot, asp = innerWidth / innerHeight, tan = Math.tan(FOV / 2), side = w.hz > w.hx * 2 ? .82 : .45, wide = 2 * (w.hx * Math.cos(side) + w.hz * Math.sin(side)); return Math.max(w.tall / (2 * tan * q.fill), wide / (2 * tan * asp * (q.span ?? .5))) + (w.hz > w.hx * 2 ? w.hz * .7 : Math.min(w.hx, w.hz) * .8) }
  hide() { const s = this.on; if (!s) return; for (const k of ['draw', 'decals', 'drain']) delete s[k]; this.on = false; this.g.view = null; this.g.env = null; this.g.cam.at = null; this.g.R.F.set(TINTS[3], 112) }
  spin(dx) { this.turn += dx * .011 }
  /** Everyone out but one, and no trees in the way. Someone not met yet is a full coat of near-black with the light catching only the edge. */
  fill(n) {
    const s = this.on, f = s.f32(s.inst), b = s.u32(s.bins), [x, y, z] = this.p, w = this.who, clear = Math.max(Math.max(w.tall, w.hx, w.hz) * 2.6 + 9, this.back() * 1.2) ** 2
    for (let i = 0; i < MODELS * 3; i++) b[i * 2 + 1] = b[(BINS + i) * 2 + 1] = 0
    for (let i = MODELS * 3; i < BINS * 2; i++) { if (i >= BINS && i < BINS + MODELS * 3) continue; for (let k = b[i * 2], e = k + b[i * 2 + 1]; k < e; k++) { const o = k * 12; if ((f[o] - x) ** 2 + (f[o + 2] - z) ** 2 < clear) f[o + 1] = -900 } }
    const at = Math.min(n, 59999), t = this.t += 1 / 60, a = this.yaw + (w.hz > w.hx * 2 ? .95 : .35) + Math.sin(t * .35) * .2 + this.turn, S = Math.sin(a), C = Math.cos(a); f.set([x - w.cx * C - w.cz * S, y, z - w.cz * C + w.cx * S, a, w.k, w.walk ? t * w.walk : 0, w.dark ? .36 : 0, 0, w.dark ? 3 : 10, w.dark ? 1.334 : 0, 0, w.walk ? .5 : 0], at * 12)
    b[w.mesh * 6] = at; b[w.mesh * 6 + 1] = 1; b[(BINS + w.mesh * 3 + 1) * 2] = at; b[(BINS + w.mesh * 3 + 1) * 2 + 1] = 1; return at + 1
  }
  lens() {
    const w = this.who, q = this.spot, asp = innerWidth / innerHeight, tan = Math.tan(FOV / 2), want = this.back(), k = this.far ? .14 : 1
    this.far = lerp(this.far, want, k); this.mid = lerp(this.mid ?? w.mid, w.mid, k); const d = this.far, s = Math.sin(this.yaw), c = Math.cos(this.yaw), ox = (.5 - q.x) * 2 * tan * asp * d, oy = (q.y - .5) * 2 * tan * d, [x, y, z] = this.p
    const at = [x + c * ox, y + this.mid + oy, z - s * ox], rise = w.k < 1 ? .8 - w.mid : clamp(d * .1, .1, 9); const ex = at[0] + s * d, ez = at[2] + c * d; return { at, eye: [ex, Math.max(at[1] + rise, y + .25, this.g.ground(ex, ez) + clamp(d * .1, .7, 2.4)), ez] }
  }
}

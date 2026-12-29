import { lerp, clamp } from './math.js'
export const CAMS = [{ name: 'Chase', pitch: 0.6, dist: 14.5 }, { name: 'Tactical', pitch: 1.02, dist: 36 }, { name: 'Close', pitch: 0.28, dist: 8.5 }]
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
/** Third-person rig: a sprung follow that looks where you are going, is knocked about by blows, and backs off as the horde grows. */
export class Camera {
  constructor() { this.yaw = 0.6; this.pitch = 0.6; this.dist = 14.5; this.want = 14.5; this.mode = 0; this.at = null; this.fov = 0.92; this.t = 0; this.lead = [0, 0]; this.off = [0, 0, 0]; this.vel = [0, 0, 0]; this.punch = 0; this.eyeing = 0; this.rough = 0 }
  cycle() { this.mode = (this.mode + 1) % CAMS.length; const c = CAMS[this.mode]; this.want = c.dist; this.pitchTo = c.pitch; return c.name }
  /** `kick` is a shove in metres a second, `punch` a 0..1 push in, `focus` something worth a glance: { x, z, k }. `shake` already carries the player's setting. */
  update(p, inp, dt, { sens = 1, invert = false, shake = 0, speed = 0, vel = [0, 0], kick = [0, 0], punch = 0, focus = null, steady = 1, ground = () => -1e9, crowd = 0 } = {}) {
    this.t += dt; const ease = (k) => 1 - Math.exp(-dt * k); if (still?.matches) { steady *= 0.2; shake *= 0.3 }
    if (inp) { this.yaw -= inp.look[0] * 0.0024 * sens; this.pitch = clamp(this.pitch + inp.look[1] * 0.002 * sens * (invert ? -1 : 1), -0.12, 1.45); if (inp.look[1]) this.pitchTo = null; this.want = clamp(this.want * Math.exp(inp.zoom * 0.0011), 5, 70) }
    if (this.pitchTo != null) this.pitch = lerp(this.pitch, this.pitchTo, ease(6))
    if (!this.at || Math.hypot(p[0] - this.at[0], p[2] - this.at[2]) > 40) { this.at = [...p]; this.lead = [0, 0]; this.off.fill(0); this.vel.fill(0) }
    // Height follows slowly, so a jump is something the hero does and not something the world does.
    this.at = [lerp(this.at[0], p[0], ease(13)), lerp(this.at[1], p[1], ease(p[1] < this.at[1] ? 9 : 5)), lerp(this.at[2], p[2], ease(13))]
    const m = Math.hypot(...vel) || 1, far = Math.min(m * 0.26, 2.6) * Math.min(1, this.dist / 14); for (const k of [0, 1]) this.lead[k] = lerp(this.lead[k], vel[k] / m * far, ease(2.4))
    // Blows: a damped spring, so the picture is shoved the way the blow went and comes straight back.
    for (const [k, v] of [[0, kick[0]], [2, kick[1]]]) this.vel[k] += clamp(v, -2.2, 2.2) * 9 * steady; this.vel[1] -= Math.min(1.2, Math.hypot(...kick)) * 3 * steady
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { this.vel[k] += (-240 * this.off[k] - 22 * this.vel[k]) * h; this.off[k] += this.vel[k] * h }
    this.punch = Math.max(this.punch * Math.exp(-dt * 3.2), punch * steady)
    this.dist = lerp(this.dist, this.want * (1 + crowd * 0.95), ease(3.5)); this.fov = lerp(this.fov, 0.92 + clamp((speed - 7) / 60, 0, 0.13) * steady, ease(speed > 12 ? 12 : 4))
    const dist = this.dist * (1 - 0.13 * Math.sin(Math.min(1, this.punch) * Math.PI / 2)), cp = Math.cos(this.pitch), head = [this.at[0] + this.lead[0], this.at[1] + 1.5, this.at[2] + this.lead[1]]
    // A glance towards something rising, never a cut: the hero stays in the picture.
    this.eyeing = lerp(this.eyeing, focus ? focus.k * steady : 0, ease(2.2)); if (focus) this.seen = [focus.x, focus.z]; if (this.eyeing > 0.002 && this.seen) for (const [i, k] of [[0, 0], [1, 2]]) head[k] += clamp((this.seen[i] - this.at[k]) * 0.2, -9, 9) * this.eyeing
    // Rumble: smooth noise, squared so small knocks stay small, slowest where it is widest.
    const s = shake * shake * 0.32, j = (f, o) => (Math.sin(this.t * f + o) + 0.6 * Math.sin(this.t * f * 1.83 + o * 2.7)) * s
    const eye = [head[0] + Math.sin(this.yaw) * cp * dist + this.off[0] * 0.5 + j(31, 1), head[1] + Math.sin(this.pitch) * dist * (1 + this.eyeing * 0.12) + this.off[1] * 0.5 + j(37, 2), head[2] + Math.cos(this.yaw) * cp * dist + this.off[2] * 0.5 + j(29, 3)]
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.8); this.last = { eye, at: [head[0] + this.off[0] + j(27, 4), head[1] + this.off[1] + j(33, 5), head[2] + this.off[2]], fov: this.fov }; return this.last
  }
  /** Camera-relative stick to world direction. */
  world(x, y) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [x * c + y * s, y * c - x * s] }
}

import { lerp, clamp } from './math.js'
export const CAMS = [{ name: 'Chase', pitch: 0.62, dist: 17 }, { name: 'Tactical', pitch: 1.02, dist: 36 }, { name: 'Close', pitch: 0.28, dist: 8.5 }]
/** Third-person rig: smooth follow, shake, and a slow pull back as the horde grows. */
export class Camera {
  constructor() { this.yaw = 0.6; this.pitch = 0.62; this.dist = 17; this.want = 17; this.mode = 0; this.at = null; this.fov = 0.92; this.t = 0 }
  cycle() { this.mode = (this.mode + 1) % CAMS.length; const c = CAMS[this.mode]; this.want = c.dist; this.pitchTo = c.pitch; return c.name }
  update(p, inp, dt, { sens = 1, invert = false, shake = 0, speed = 0, ground = () => -1e9, crowd = 0 } = {}) {
    this.t += dt
    if (inp) { this.yaw -= inp.look[0] * 0.0024 * sens; this.pitch = clamp(this.pitch + inp.look[1] * 0.002 * sens * (invert ? -1 : 1), -0.12, 1.45); if (inp.look[1]) this.pitchTo = null; this.want = clamp(this.want * Math.exp(inp.zoom * 0.0011), 5, 70) }
    if (this.pitchTo != null) this.pitch = lerp(this.pitch, this.pitchTo, 1 - Math.exp(-dt * 6))
    this.dist = lerp(this.dist, this.want * (1 + crowd * 0.75), 1 - Math.exp(-dt * 3.5)); this.fov = lerp(this.fov, 0.92 + clamp(speed / 40, 0, 0.16), 1 - Math.exp(-dt * 4))
    const k = 1 - Math.exp(-dt * 14); this.at ??= [...p]; if (Math.hypot(p[0] - this.at[0], p[2] - this.at[2]) > 40) this.at = [...p]
    this.at = [lerp(this.at[0], p[0], k), lerp(this.at[1], p[1], 1 - Math.exp(-dt * 9)), lerp(this.at[2], p[2], k)]
    const cp = Math.cos(this.pitch), head = [this.at[0], this.at[1] + 1.7, this.at[2]], s = shake * shake * 0.55, j = (f, o) => (Math.sin(this.t * f + o) + Math.sin(this.t * f * 1.7 + o * 2)) * s * 0.5
    const eye = [head[0] + Math.sin(this.yaw) * cp * this.dist + j(47, 1), head[1] + Math.sin(this.pitch) * this.dist + j(53, 2), head[2] + Math.cos(this.yaw) * cp * this.dist + j(43, 3)]
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.8); return { eye, at: [head[0] + j(41, 4), head[1] + j(37, 5), head[2]], fov: this.fov }
  }
  /** Camera-relative stick to world direction. */
  world(x, y) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [x * c + y * s, y * c - x * s] }
}

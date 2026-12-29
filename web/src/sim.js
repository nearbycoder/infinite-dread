// Host side of the Blood simulation. Works in the browser and in Node; knows nothing about drawing.
export const H = { hp: 0, maxHp: 1, level: 2, xp: 3, need: 4, time: 5, kills: 6, gold: 7, embers: 8, foes: 9, peak: 10, killRate: 11, bosses: 12, dashCd: 13, region: 14, event: 15, eventT: 16, offers: 17, offerKind: 18, rerolls: 19, banishes: 20, alive: 21, x: 22, y: 23, z: 24, yaw: 25, vx: 26, vz: 27, shake: 28, hurt: 29, heat: 30, menace: 31, dealt: 32, far: 33, slain: 34, fused: 35, shots: 36, pets: 37, gems: 38, zones: 39, slots: 40, air: 41, stride: 42, bossNext: 43, pending: 44, crowd: 45, drawn: 46, guard: 47, slot: 48, offer: 84, boss: 104, stat: 122, boon: 144, seen: 162, blend: 172, kickX: 182, kickZ: 183, jolt: 184, punch: 185, calm: 186, glory: 187, streak: 188, rise: 189, riseX: 190, riseZ: 191 }
export const DO = { take: 0, reroll: 1, banish: 2, skip: 3, travel: 4, ability: 5, boon: 6, stat: 7, boss: 8, event: 9, minute: 10, known: 11, population: 12, heal: 13, place: 14 }
export const MODE = { survival: 0, endless: 1, overpowered: 2, daily: 3, bosses: 4, sandbox: 5, attract: 6 }
const BINS = 588
export class Sim {
  /** Stand anywhere in the world. Development, demos and pictures only. */
  put(x, z) { this.do(DO.place, Math.round(x + 2048) * 4096 + Math.round(z + 2048)) }
  /** Open a world. Terrain near the player still has to be streamed: call `settle` or `stream`. */
  static async open(mod, { seed = 1, hero = 0, mode = 0, refuge = 0, instances = 60000 } = {}) {
    const s = new Sim(); s.e = (await WebAssembly.instantiate(mod, {})).exports
    if (s.e.dr_root() !== 1) throw new Error('dread.wasm does not match this page. Reload to get the current version.')
    s.h = s.e.dr_open(seed, hero, mode, refuge); s.seed = seed; s.hero = hero; s.mode = mode
    s.tile = [s.buf(1024), s.buf(1024), s.buf(1024)]; s.far = [s.buf(262144), s.buf(262144), s.buf(262144)]
    s.view = s.buf(32); s.inst = s.buf(instances * 12); s.bins = s.buf(BINS * 2); s.dec = s.buf(480 * 8); s.out = s.buf(65536); s.hudBuf = s.buf(200); s.sfxBuf = s.buf(32)
    return s
  }
  buf(n) { return { p: this.e.blood_alloc(n * 4, 16) >>> 0, n } }
  f32(b, n = b.n) { return new Float32Array(this.e.memory.buffer, b.p, n) }
  u32(b, n = b.n) { return new Uint32Array(this.e.memory.buffer, b.p, n) }
  overview(row, rows) { const [a, b, c] = this.far; this.e.dr_overview(this.h, row, rows, a.p, a.n, b.p, b.n, c.p, c.n) }
  /** One 32 m height tile. Returns its ring slot, or -1 when the window is complete. */
  nextTile() { const [a, b, c] = this.tile; return this.e.dr_tile(this.h, a.p, a.n, b.p, b.n, c.p, c.n) - 1 }
  scatter(n) { return this.e.dr_scatter(this.h, n) }
  step(dt, mx, mz, buttons = 0, ax = 0, az = 1) { this.e.dr_step(this.h, dt, mx, mz, ax, az, buttons) }
  draw(view) { this.f32(this.view).set(view); this.count = this.e.dr_draw(this.h, this.view.p, this.view.n, this.inst.p, this.inst.n, this.bins.p, this.bins.n); return this.count }
  decals() { return this.f32(this.dec, this.e.dr_decals(this.h, this.dec.p, this.dec.n) * 8) }
  hud() { this.e.dr_hud(this.h, this.hudBuf.p, this.hudBuf.n); const h = this.f32(this.hudBuf); this.calm = h[H.calm]; return h }
  /** 0 bursts, 1 arcs, 2 lights, 3 numbers, 4 notes, 5 timeline. Copy before the next call. */
  drain(k) { return this.f32(this.out, this.e.dr_drain(this.h, k, this.out.p, this.out.n)) }
  sfx() { this.e.dr_sfx(this.h, this.sfxBuf.p, this.sfxBuf.n); return this.u32(this.sfxBuf) }
  places() { const n = this.e.dr_places(this.h, this.out.p, this.out.n); const v = this.f32(this.out, n * 6), r = []; for (let i = 0; i < n; i++) r.push({ kind: v[i * 6], x: v[i * 6 + 1], z: v[i * 6 + 2], seen: !!v[i * 6 + 3], used: !!v[i * 6 + 4], region: v[i * 6 + 5], id: i }); return r }
  radar(n = 600) { return this.f32(this.out, this.e.dr_radar(this.h, this.out.p, n * 3) * 3) }
  do(verb, i = 0, v = 0) { return !!this.e.dr_do(this.h, verb, i, v) }
  catalog() { const n = this.e.dr_catalog(this.out.p, this.out.n * 4); return JSON.parse(new TextDecoder().decode(new Uint8Array(this.e.memory.buffer, this.out.p, n).slice())) }
}

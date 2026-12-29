// The game shell: loading, runs, the frame loop and everything that outlives a run.
import { Sim, H, DO, MODE } from './sim.js'
import { Renderer, createGpu } from './gpu.js'
import { fetchBytes, packMeshes } from './assets.js'
import { mood } from './env.js'
import { Camera } from './camera.js'
import { Input } from './input.js'
import { Audio } from './audio.js'
import { UI, ONE } from './ui.js'
import { load, store } from './save.js'
import { FEATS, PLACE, EVENT } from './meta.js'
import { sigil, statIcon, boonIcon, RARITY } from './sigils.js'
import { clamp } from './math.js'
const SHADERS = ['common', 'light', 'terrain', 'mesh', 'grass', 'sky', 'water', 'decal', 'particle', 'arc', 'splat', 'post', 'digits', 'bake', 'deep', 'air', 'flat']
const MB = { 'creatures.glb': 4.0, 'colossi.glb': 10.6, 'heroes.glb': 4.4, 'props.glb': 6.4, 'dread.wasm': .39 }
/** Where 'auto' starts: phones low, the rest high. It only ever steps down from there. */
const autoQuality = () => (matchMedia('(pointer: coarse)').matches ? 'low' : 'high')
export class Game {
  constructor(el) { this.canvas = el.canvas; this.save = load(); this.state = 'boot'; this.mode = 0; this.pop = 62; this.clock = 1; this.frame = 0; this.mood = {}; this.cam = new Camera(); this.perf = { fps: 60, sim: 0, cpu: 0 }; this.slow = 0; this.root = new URL('..', import.meta.url).href }
  async boot(progress = () => {}) {
    const total = Object.values(MB).reduce((a, b) => a + b) * 1e6; let got = 0; const tick = (n) => progress(Math.min(.86, (got += n) / total * .86), 'Waking them up')
    const get = (f) => fetchBytes(`${this.root}assets/${f}`, tick), gpu = await createGpu()
    await Promise.all([document.fonts.load('700 40px "Grenze Gotisch"'), document.fonts.load('400 20px Grenze')]).catch(() => {})
    const [wasm, c, b, h, p, sh] = await Promise.all([get('dread.wasm').then((b) => WebAssembly.compile(b)), get('creatures.glb'), get('colossi.glb'), get('heroes.glb'), get('props.glb'), Promise.all(SHADERS.map((n) => fetch(`${this.root}shaders/${n}.wgsl`).then((r) => r.text())))])
    this.mod = wasm; progress(.9, 'Lighting the sky'); await 0
    const q = this.save.settings.quality; this.auto = q === 'auto'; this.quality = this.auto ? autoQuality() : q
    this.R = new Renderer(gpu, this.canvas, Object.fromEntries(SHADERS.map((n, i) => [n, sh[i]])), packMeshes([c, b, h, p]), this.quality)
    this.R.onShort = () => { const L = ['low', 'medium', 'high', 'ultra'], at = L.indexOf(this.quality); if (at > 0) this.R.setQuality(this.quality = L[at - 1]); else this.onFatal?.('This graphics card ran out of memory. Close other tabs and reload the page. Your save is safe.') }
    if (this.auto) this.R.warm('medium')
    gpu.dev.lost.then((i) => { if (i.reason !== 'destroyed') this.onFatal?.('The graphics device was lost. Reload the page to carry on. Your save is safe.') })
    const s = await Sim.open(this.mod, { mode: MODE.attract }); this.cat = s.catalog(); this.audio = new Audio(this.save.settings); this.input = new Input(this.canvas, this.save.settings.binds)
  }
  async world(o) {
    const s = await Sim.open(this.mod, { ...o, refuge: this.save.refuge }); s.overview(0, 512); this.R.uploadFar(s); let k; while ((k = s.nextTile()) >= 0) this.R.uploadTile(s, k); while (s.scatter(64));
    for (const f of this.save.fusions) s.do(DO.known, f); this.sim = s; this.places = s.places(); this.cam.at = null; this.mood = {}; this.R.stood = null; this.R.nums = []; this.R.arcs = []; this.map = this.chart(s); this.h = s.hud().slice(); return s
  }
  /** Shaded relief of the whole world, for the map and minimap. */
  chart(s) {
    const c = new OffscreenCanvas(512, 512), x = c.getContext('2d'), im = x.createImageData(512, 512), z = s.f32(s.far[0]), a = new Uint8Array(s.e.memory.buffer, s.far[1].p, 1048576), d = im.data
    for (let i = 0; i < 262144; i++) { const l = clamp(.78 + (z[i] - z[Math.min(262143, i + 513)]) * .055, .3, 1.5), w = z[i] < 0; for (let k = 0; k < 3; k++) d[i * 4 + k] = w ? [22, 52, 60][k] : a[i * 4 + k] * l * 1.05; d[i * 4 + 3] = 255 } x.putImageData(im, 0, 0); return c
  }
  // ---- states
  popFrom(v) { return Math.round(Math.exp(Math.log(40) + (Math.log(18000) - Math.log(40)) * v / 100)) }
  population(v) { this.pop = v; this.sim?.do(DO.population, 0, this.popFrom(v)) }
  async toTitle() {
    this.state = 'loading'; this.input.active = false; document.exitPointerLock?.(); await this.world({ seed: 7, hero: Math.floor(Math.random() * 8), mode: MODE.attract }); const s = this.sim, sets = [[46, 43, 35], [44, 40, 34], [36, 48, 46], [34, 46, 35]], set = sets[Math.floor(Math.random() * sets.length)]
    s.do(DO.skip); for (const a of set) s.do(DO.ability, a, 5); for (const [i, v] of [[3, .5], [0, 2], [2, 1]]) s.do(DO.stat, i, v); this.population(this.pop); s.do(DO.minute, 0, 1.2); for (let i = 0; i < 260; i++) { s.step(1 / 30, Math.cos(i * .007) * .5, Math.sin(i * .007) * .5); if (i % 20 === 19) for (const k of [0, 1, 3]) s.drain(k) }
    this.state = 'title'; this.ui.setHud(false); this.R.canvas.focus(); this.demo ? this.ui.demo() : this.ui.title(); this.cam.pitch = .36; this.cam.want = this.cam.dist = 19; this.cam.pitchTo = null
  }
  async play() {
    const daily = this.mode === MODE.daily, d = new Date(), seed = daily ? d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate() : (Math.random() * 2 ** 31) >>> 0, hero = daily ? seed % 8 : this.save.hero
    this.audio.start(); this.state = 'loading'; this.ui.show('wait', '<h1>Walking out</h1>'); await new Promise((r) => setTimeout(r, 30)); await this.world({ seed, hero, mode: this.mode })
    this.tl = []; this.grow = 0; this.meta = { embers: 0, feats: [] }; this.dead = 0; this.won = false; this.audio.intensity = this.audio.fury = 0; this.cam.pitch = .6; this.cam.want = 14.5; this.cam.dist = 30; this.stop = 0; this.slow = 0; this.cam.yaw = .6; this.ui.hide(); this.ui.setHud(true); this.ui.last = {}; this.resume(); store(this.save)
    if (this.mode === MODE.sandbox) this.population(28)
    for (const f of this.cat.regions[0].foes) this.save.foes[f] = 1; if (!this.save.runs) this.guide = 14; this.ui.banner(this.cat.heroes[hero].title, this.cat.heroes[hero].name, this.cat.heroes[hero].line); if (this.mode === MODE.sandbox) this.openSandbox()
  }
  resume() { this.ui.hide(); this.state = 'play'; this.input.active = true; this.input.read(); this.audio.duck(false); if (!this.input.touch && document.hasFocus()) this.canvas.requestPointerLock?.()?.catch?.(() => {}) }
  free() { this.input.active = false; document.exitPointerLock?.() }
  pause(back) { if (!back && this.state !== 'play') return; this.state = 'pause'; this.free(); this.audio.duck(true); this.ui.pause(this.h) }
  openMap() { this.state = 'pause'; this.free(); this.ui.mapView(this.h) }
  openSandbox() { this.state = 'pause'; this.free(); this.ui.sandbox(this.h) }
  travel(id) { if (this.sim.do(DO.travel, id)) { this.cam.at = null; this.drainTiles(256); this.resume() } }
  drainTiles(n) { let k; while (n-- > 0 && (k = this.sim.nextTile()) >= 0) this.R.uploadTile(this.sim, k) }
  setting(k, v) { const s = this.save.settings; s[k] = v; if (['master', 'music', 'sfx'].includes(k)) this.audio.set(k, v); if (k === 'quality') { this.auto = v === 'auto'; this.quality = this.auto ? autoQuality() : v; this.R.setQuality(this.quality); this.hold = 9; if (this.auto) this.R.warm('medium') } if (k === 'contrast') document.body.classList.toggle('contrast', v); store(s && this.save) }
  offer() { this.state = 'offer'; this.free(); this.ui.offers(this.h) }
  offerVerb(v, i = 0) { if (performance.now() - this.ui.openAt < 160 || !this.sim.do(v, i)) return; this.h = this.sim.hud().slice(); this.after() }
  choose(i) { if (this.state !== 'offer' || performance.now() - this.ui.openAt < 220) return; if (this.sim.do(DO.take, i)) { this.ui.sign(i); this.h = this.sim.hud().slice(); this.events(); this.after() } }
  after() { if (this.h[H.offers]) this.ui.offers(this.h); else this.resume() }
  endRun() { this.finish(false) }
  finish(won) {
    const h = this.h, s = this.save, r = { kills: h[H.kills], time: h[H.time], level: h[H.level], slain: h[H.slain], peak: h[H.peak], fused: h[H.fused], gold: h[H.gold], mode: this.mode }; this.state = 'over'; this.free(); this.audio.duck(true)
    const tl = this.sim.drain(5).slice(), m = this.meta, earned = this.mode === MODE.sandbox ? 0 : Math.max(0, Math.round(h[H.embers] + h[H.kills] / 400 + h[H.time] / 20 - (this.banked ?? 0))); this.banked = won ? earned : 0
    s.embers += earned; s.earned += earned; m.embers += earned; if (!won || !this.won) { s.runs++; s.kills += r.kills; s.time += r.time; if (!h[H.alive]) s.deaths++ } const key = 'm' + this.mode, best = s.best[key]; m.record = !best || r.kills > best.kills; if (m.record) s.best[key] = r
    if (this.mode !== MODE.sandbox) for (const f of FEATS) if (!s.feats.includes(f.id) && f.test(r, s)) { s.feats.push(f.id); s.embers += f.pay; m.feats.push(f); m.embers += f.pay } if (!store(s)) this.ui.toast('', 'Could not save', 'This browser is blocking storage.'); this.ui.summary(h, tl, m); if (won) h[H.alive] = 1
  }
  // ---- what the simulation has to say
  events() {
    const n = this.sim.drain(4).slice(), C = this.cat, ui = this.ui, s = this.save; if (this.state === 'title') return
    for (let i = 0; i < n.length; i += 3) {
      const [k, a, b] = n.slice(i, i + 3)
      if (k === 1) this.slow = Math.max(this.slow, .22)
      else if (k === 2) { const q = C.abilities[a]; if (b) { s.fusions.includes(a) || s.fusions.push(a); store(s) } ui.banner(b ? 'New fusion discovered. +40 embers' : 'Fusion', q.name, q.line, 'gold'); this.slow = .9 }
      else if (k === 3) { ui.banner('A colossus wakes', C.creatures[a].name, C.creatures[a].line, 'red'); this.slow = .5 }
      else if (k === 4) { s.bosses[a] = (s.bosses[a] ?? 0) + 1; ui.banner('Felled', C.creatures[a].name, 'Its army goes with it.', 'gold'); this.slow = 1.6 }
      else if (k === 5) ui.banner('It changes', EVENT[a].name, EVENT[a].line, 'red')
      else if (k === 7) { if (!s.regions.includes(a)) s.regions.push(a); for (const f of C.regions[a].foes) s.foes[f] = 1; if (this.h[H.time] > 4) ui.banner(b ? 'You have not been here before' : 'You enter', C.regions[a].name, C.regions[a].line); this.audio.region = a }
      else if (k === 9) { this.places = this.sim.places(); if (PLACE[a].pin && a > 0 && this.h[H.time] > 3) ui.toast(pin(PLACE[a].color), PLACE[a].name + ' nearby', PLACE[a].say ?? '') }
      else if (k === 10) { this.places = this.sim.places(); if (a === 1) ui.toast(pin(PLACE[1].color), 'Waystone lit', 'You can travel here from the map.') }
      else if (k === 11) { const kind = Math.floor(a / 1000), id = a % 1000, r = clamp(Math.floor(b / 100), 0, RARITY.length - 1), v = b - r * 100; if (kind === 2) ui.toast(sigil(id, C.abilities[id]), C.abilities[id].name, `${RARITY[r][0]}: +${v} level${v > 1 ? 's' : ''}`); else if (kind === 3) ui.toast(statIcon(id, RARITY[r][1]), C.stats[id].name, RARITY[r][0]); else if (kind === 4) ui.toast(boonIcon(id), C.boons[id].name, C.boons[id].line) }
      else if (k === 12) { ui.banner('The clause applies', 'Phoenix', 'Not tonight.', 'gold'); this.slow = 1.2 }
    }
  }
  prompts(h) {
    let t = ''; const near = this.places.find((p) => p.kind && PLACE[p.kind].say && !p.used && Math.hypot(p.x - h[H.x], p.z - h[H.z]) < 9), key = (k) => (this.input.binds[k] ?? '').replace(/^Key|Left$/, '')
    if (near) t = PLACE[near.kind].say; else if (this.guide > 0) t = this.input.touch ? 'Left thumb moves, right thumb looks. You attack on your own.' : `<kbd>${key('up')}${key('left')}${key('down')}${key('right')}</kbd> move <kbd>${key('dash')}</kbd> dash <kbd>${key('jump')}</kbd> jump, hold to glide <kbd>${key('map')}</kbd> map. You attack on your own.`; this.ui.hint(t)
  }
  start() { this.lastT = performance.now(); const f = (t) => { this.raf = requestAnimationFrame(f); try { this.tick(t) } catch (e) { cancelAnimationFrame(this.raf); console.error(e); this.onFatal?.('Something broke. Reload the page to carry on. Your save is safe.') } }; this.raf = requestAnimationFrame(f) }
  tick(t) {
    const raw = clamp((t - this.lastT) / 1000, .0005, .1); this.lastT = t; this.frame++; if (!this.sim || this.state === 'loading') return
    this.ui.steer(); const P = this.perf; P.fps += (1 / raw - P.fps) * .05; const i = this.input.read(raw), ease = (k) => 1 - Math.exp(-raw * k), s = this.sim, live = this.state === 'play' || (this.state === 'title' && !this.view) || (this.state === 'over' && this.dead), press = i.press
    if (press.has('F3')) document.body.classList.toggle('perf')
    if (this.state === 'offer') { for (let k = 0; k < 4; k++) if (press.has('Digit' + (k + 1))) this.choose(k); if (press.has('KeyR')) this.offerVerb(DO.reroll); if (press.has('KeyX')) this.offerVerb(DO.skip); if (press.has('KeyB')) this.ui.act('banish'); const nav = i.pad.nav + (press.has('ArrowRight') || press.has('KeyD') ? 1 : 0) - (press.has('ArrowLeft') || press.has('KeyA') ? 1 : 0); if (nav) this.ui.focus(this.ui.sel + nav); if (i.pad.ok || press.has('Enter') && document.activeElement === document.body) this.choose(this.ui.sel) }
    else if (this.state === 'pause') { if (press.has('Escape') && performance.now() - (this.pausedAt ?? 0) > 250 || i.pad.start || i.pad.back || (i.map && this.ui.name === 'map')) i.pad.start ? this.resume() : this.ui.leave() }
    else if (this.state === 'play') { if (press.has('Escape') || i.pad.start || (this.wasLocked && !this.input.locked && document.hasFocus())) { this.pausedAt = performance.now(); this.pause() } else if (i.map) this.openMap(); else if (i.build) this.mode === MODE.sandbox ? this.openSandbox() : this.pause(); if (i.cam) this.ui.toast('', this.cam.cycle()) }
    this.wasLocked = this.input.locked && this.state === 'play'
    this.slow = Math.max(0, this.slow - raw); this.stop = Math.max(0, (this.stop ?? 0) - raw); this.sinceStop = (this.sinceStop ?? 9) + raw
    // Two brakes on time: a stop of a few frames when something heavy lands, and a long lean for the big moments.
    const dt = raw * (this.stop > 0 ? .04 : this.slow > 0 ? .35 + .65 * (1 - Math.min(1, this.slow * 2.5)) : 1); this.clock += live || this.view || this.state === 'offer' ? dt * (this.state === 'offer' ? .12 : 1) : 0
    const a = performance.now()
    if (live) {
      let mx = 0, mz = 0, ax = 0, az = 1, b = 0
      if (this.state === 'play') { [mx, mz] = this.cam.world(i.x, i.y); ax = -Math.sin(this.cam.yaw); az = -Math.cos(this.cam.yaw); b = (i.jump ? 1 : 0) | (i.dash ? 2 : 0) | (i.glide ? 4 : 0) | (i.aim ? 8 : 0) }
      else if (this.state === 'title') { const h = this.h; const g = this.clock * .22; mx = Math.cos(g) * .5 - h[H.x] * .01; mz = Math.sin(g) * .5 - h[H.z] * .01; s.do(DO.heal, 0, 1); if (h[H.offers]) s.do(DO.skip) }
      const n = Math.ceil(dt / .034); for (let k = 0; k < n; k++) { s.step(dt / n, mx, mz, k ? b & 12 : b, ax, az); const bursts = s.drain(0).slice(); if (bursts.length) { this.R.spawn(bursts, this.clock); this.audio.near(bursts) } }
      const arcs = s.drain(1).slice(); this.R.addArcs(arcs); this.audio.zaps(arcs); const nums = s.drain(3).slice(); this.audio.hits(nums); if (this.save.settings.numbers && this.state !== "title") { const room = 70 - this.R.nums.length; this.R.addNumbers(nums.length / 6 > room ? nums.slice(0, Math.max(6, room * 6)) : nums) }; this.events(); const fx = s.sfx(); if (this.state !== 'title') this.audio.effects(fx)
      if (this.frame % 2) this.drainTiles(1); s.scatter(1)
    }
    const h = this.h = s.hud().slice(); if (h[H.jolt] > 0 && this.sinceStop > .35 && this.state === 'play') { this.stop = Math.min(.15, h[H.jolt]); this.sinceStop = 0 } P.sim += (performance.now() - a - P.sim) * .05
    if (this.state === 'play') {
      if (h[H.offers]) this.offer(); this.guide = Math.max(0, (this.guide ?? 0) - raw); if (this.frame % 10 === 0) this.prompts(h)
      if (!h[H.alive]) { this.dead = (this.dead || 0) + raw; this.slow = .5; if (this.dead > 1.9) this.finish(false) } else if (this.mode === MODE.survival && !this.won && h[H.time] >= 1200) { this.finish(true); this.won = true }
      this.ui.hud(h, this.frame, this.cam, raw)
    }
    const A = this.audio, calm = this.state === 'title' ? .3 : 0; A.intensity += (clamp(Math.log10(1 + h[H.heat]) / 3 + h[H.time] / 2600, 0, 1) - calm - A.intensity) * ease(.6); A.boss = [0, 1, 2].some((k) => h[H.boss + k * 6] >= 0) ? 1 : 0; A.calm = h[H.heat] < 14 ? 1 : 0; A.frame(this.state, h, H, this.cam.yaw, this.won && h[H.alive], this.cat.abilities, raw)
    const p = [h[H.x], h[H.y], h[H.z]], c = performance.now(), still = !live && !this.view && this.state !== 'offer'; if (still) h[H.shake] = 0
    if (this.state === 'title') { this.cam.yaw += raw * .05; this.cam.want = 19 + 5 * Math.sin(this.clock * .13); this.cam.pitch = .33 + .12 * Math.sin(this.clock * .09) }
    const view = this.cam.update(p, this.state === 'play' ? i : null, raw, { sens: this.save.settings.sens, invert: this.save.settings.invert, shake: h[H.shake] * this.save.settings.shake * (this.state === 'title' ? .3 : 1), speed: Math.hypot(h[H.vx], h[H.vz]), vel: [h[H.vx], h[H.vz]], steady: this.state === 'title' ? 0 : this.save.settings.shake, kick: [h[H.kickX], h[H.kickZ]], punch: h[H.punch], focus: h[H.rise] > 0 ? { x: h[H.riseX], z: h[H.riseZ], k: 1 } : null, crowd: this.grow = (this.grow ?? 0) + (clamp(Math.max(h[H.level] / 45, h[H.heat] / 900), 0, 1) - (this.grow ?? 0)) * ease(.3), ground: (x, z) => this.ground(x, z) })
    if (this.view) Object.assign(view, this.view)
    if (this.state === 'title' && !this.demo && !this.view && innerWidth > 900) { const s = Math.sin(this.cam.yaw), q = Math.cos(this.cam.yaw), o = this.cam.dist * .26; view.eye[0] -= q * o; view.eye[2] += s * o; view.at[0] -= q * o; view.at[2] += s * o }
    // A frozen picture behind a menu needs no drawing, only a look now and then in case the menu changed something.
    if (!still) this.hold = 30; if (this.hold-- > 0 || this.frame % 12 === 0) this.R.frame(s, view, { ...mood(h, H, this.clock, this.mood, ease(1.2)), ...(this.state === 'title' ? { low_hp: 0, hurt: 0 } : {}), ...this.env }, p, this.clock, live ? dt : 0); P.cpu += (performance.now() - c - P.cpu) * .05
    if (this.auto && this.state === 'play' && this.frame % 90 === 0) { const L = ['low', 'medium', 'high']; this.lagging = P.fps < 48 ? (this.lagging ?? 0) + 1 : 0; const at = L.indexOf(this.quality); if (this.lagging >= 3 && at > 0 && this.R.ready(L[at - 1])) { this.quality = L[at - 1]; this.R.setQuality(this.quality); this.lagging = 0 } }
    if (document.body.classList.contains('perf') && this.frame % 15 === 0) { const g = this.R.gpuMs ?? {}, r = this.R.stats; document.getElementById('perf').textContent = `${P.fps.toFixed(0)} fps  ${this.quality}  ${this.R.w}x${this.R.h}\nsim ${P.sim.toFixed(2)} ms  submit ${P.cpu.toFixed(2)} ms\ngpu ${(g.total ?? 0).toFixed(2)} ms (shadow ${(g.shadow ?? 0).toFixed(2)}, main ${(g.main ?? 0).toFixed(2)}, post ${(g.post ?? 0).toFixed(2)})\nfoes ${h[H.foes]}  marching ${Math.round(h[H.far])}  crowd ${h[H.crowd]}\ninstances ${r.instances}  draws ${r.draws}  tris ${(r.tris / 1e6).toFixed(2)}M\nshots ${h[H.shots]}  pets ${h[H.pets]}  gems ${h[H.gems]}  zones ${h[H.zones]}  lights ${r.lights}` }
  }
  ground(x, z) { const s = this.sim, v = s.farView ??= null, i = clamp((x + 2048) / 8, 0, 510) | 0, j = clamp((z + 2048) / 8, 0, 510) | 0, a = s.f32(s.far[0]); const u = clamp((x + 2048) / 8 - i, 0, 1), w = clamp((z + 2048) / 8 - j, 0, 1), k = j * 512 + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - w) + (a[k + 512] * (1 - u) + a[k + 513] * u) * w }
}
const pin = (c) => `<svg viewBox="0 0 24 24" class="sig"><path d="M12 2l7 10-7 10-7-10Z" fill="${c}"/></svg>`
export async function launch() {
  const $ = (s) => document.querySelector(s), g = window.game = new Game({ canvas: $('#view') }), bar = $('#load i'), say = $('#load p'); g.onFatal = (m) => { g.broken = true; cancelAnimationFrame(g.raf); g.audio?.ac?.suspend(); $('#load').className = 'err'; $('#load').innerHTML = `<h1>Infinite Dread</h1><p>${m}</p>` }
  try { await g.boot((k, t) => { bar.style.setProperty('--k', k); say.textContent = t }) } catch (e) { console.error(e); return g.onFatal(e.message === 'no-webgpu' ? 'This game needs WebGPU. It works in current Chrome and Edge, and in Safari 26 or newer. If you already have one of those, check that hardware acceleration is switched on.' : `The game could not load. ${e.message}`) }
  document.body.classList.toggle('contrast', g.save.settings.contrast); g.ui = new UI(g); g.demo = new URLSearchParams(location.search).has('demo'); await g.toTitle(); if (g.broken) return; g.start(); $('#load').classList.add('gone'); addEventListener('pointerdown', () => g.audio.start(), { once: true }); addEventListener('keydown', () => g.audio.start(), { once: true })
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (g.state === 'play') g.pause(); g.audio.ac?.suspend() } else g.audio.ac?.resume() })
  for (const b of document.querySelectorAll('#touch button')) b.addEventListener('touchstart', (e) => { e.preventDefault(); if (b.dataset.k === 'pause') return g.pause(); const c = g.input.binds[b.dataset.k]; g.input.press.add(c); g.input.held.add(c); b.addEventListener('touchend', () => g.input.held.delete(c), { once: true }) }, { passive: false })
  window.ready = true
}

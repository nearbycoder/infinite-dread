// What sits on the glass during a run. Soot and bone, still until something changes.
import { H } from './sim.js'
import { sigil, boonIcon, crest, CREST, MARK } from './sigils.js'
import { COIN, EMBER, BOOT } from './etchings.js'
import { fmt } from './gpu.js'
import { PLACE, EVENT, TOLL, fusionNeed } from './meta.js'
const $ = (s, r) => r.querySelector(s), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), full = (v) => Math.floor(v).toLocaleString('en'), big = (v) => (v < 1e4 ? full(v) : fmt(v))
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const PATH = MARK.map((d) => new Path2D(d)), STEADY = new Set([1, 8, 10]) // orbits, servants and auras have no cooldown worth watching
export class Hud {
  constructor(game, el) {
    this.g = game; this.c = game.cat; this.el = el
    el.innerHTML = `<div class="burn"></div><div class="gashes"><i></i><i></i><i></i></div><div class="thread"><i></i></div>
      <div class="watch"><div class="time">0:00</div><div class="tally"><b></b> slain<span class="rate"></span></div><div class="toll"></div><div class="ev"></div><div class="bosses"></div></div>
      <div class="purse"><div class="coins"><span>${COIN}<b class="gold">0</b></span><span>${EMBER}<b class="emb">0</b></span></div><div class="boons"></div></div>
      <div class="mini"><canvas width="360" height="360"></canvas><p></p></div>
      <div class="foot"><div class="slots">${'<div class="slot"></div>'.repeat(6)}</div><div class="vital"><div class="lvl"><i></i><b>1</b></div><div class="coffin"><u></u><i></i><span></span></div><div class="dash">${BOOT}<i></i></div></div></div><div class="hint"></div>`
    const q = (s) => $(s, el); this.q = { thread: q('.thread i'), time: q('.time'), kills: q('.tally b'), rate: q('.rate'), toll: q('.toll'), ev: q('.ev'), bosses: q('.bosses'), gold: q('.gold'), emb: q('.emb'), boons: q('.boons'), reg: q('.mini p'), slots: [...el.querySelectorAll('.slot')], lvl: q('.lvl'), ring: q('.lvl i'), num: q('.lvl b'), hp: q('.coffin i'), lag: q('.coffin u'), hpn: q('.coffin span'), coffin: q('.coffin'), dash: q('.dash'), dashI: q('.dash i'), burn: q('.burn'), hint: q('.hint') }
    this.gash = [...el.querySelectorAll('.gashes i')]; this.gashAt = 0; this.x = $('.mini canvas', el).getContext('2d'); this.begin()
  }
  /** A new run starts from nothing. */
  begin() { this.last = {}; this.shown = 0; this.lag = 1; this.hurt = 0; this.tolled = -1; this.sig = ['', '', '', '', '', '']; this.cd = [0, 0, 0, 0, 0, 0]; this.q.slots.forEach((s) => { s.className = 'slot'; s.innerHTML = '' }); this.q.toll.textContent = ''; this.q.kills.replaceChildren() }
  get still() { return document.body.classList.contains('still') }
  text(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.q[k].textContent = v; return true } }
  html(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.q[k].innerHTML = v; return true } }
  move(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.q[k].style.transform = v } }
  bump(el, s = 1.16, ms = 260) { if (!this.still) el.animate([{ transform: `scale(${s})` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,1.6,.4,1)' }) }
  /** Digits keep their places, so the number rolls instead of jittering. */
  count(v) { const s = full(v), el = this.q.kills; if (this.last.kills === s) return; this.last.kills = s; while (el.children.length < s.length) el.prepend(document.createElement('i')); while (el.children.length > s.length) el.firstChild.remove(); for (let i = 0; i < s.length; i++) { const d = el.children[i]; if (d.textContent !== s[i]) { d.textContent = s[i]; d.className = s[i] === ',' ? 'c' : '' } } }
  tick(h, frame, cam, dt = 1 / 60) {
    const q = this.q, hp = clamp(h[H.hp] / h[H.maxHp]); this.move('hp', `scaleX(${hp.toFixed(3)})`); this.lag = Math.max(hp, this.lag - .32 * dt); this.move('lag', `scaleX(${this.lag.toFixed(3)})`); this.move('thread', `scaleX(${clamp(h[H.xp] / h[H.need]).toFixed(4)})`)
    if (h[H.hurt] > this.hurt + .3) this.wounded(h, cam); this.hurt = h[H.hurt]
    this.shown += (h[H.kills] - this.shown) * (1 - Math.exp(-dt * 8)); if (h[H.kills] - this.shown < .6) this.shown = h[H.kills]
    if (frame % 2) return; this.count(this.shown); this.cooldowns(h)
    // The page starts to burn below a third, and closes in.
    const low = clamp(1 - hp / .36), k = h[H.alive] ? low : 1; if (this.last.burn !== k) { this.last.burn = k; q.burn.style.opacity = k ? .6 + k * .4 : 0; q.burn.style.transform = `scale(${(1.15 - k * .15).toFixed(3)})`; this.el.classList.toggle('low', k > 0) }
    if (frame % 4) return
    if (this.text('num', h[H.level]) && h[H.level] > 1) this.bump(q.lvl, 1.3, 420)
    const up = clamp(h[H.xp] / h[H.need]).toFixed(2); if (this.last.up !== up) { this.last.up = up; q.ring.style.setProperty('--p', up) }
    this.text('time', clock(h[H.time])); this.text('rate', h[H.killRate] > 20 ? `${big(h[H.killRate])} a second` : ''); if (this.text('gold', big(h[H.gold]))) this.g.ui.poor = 0; this.text('emb', big(h[H.embers])); this.text('hpn', `${Math.max(0, Math.ceil(h[H.hp]))} / ${Math.round(h[H.maxHp])}`)
    const d = clamp(h[H.dashCd] / 2); this.move('dashI', `scaleY(${d.toFixed(2)})`); if ((d === 0) !== this.last.fresh) { this.last.fresh = d === 0; q.dash.classList.toggle('ready', d === 0); if (d === 0) this.bump(q.dash) }
    this.html('ev', h[H.event] ? `<b>${EVENT[h[H.event]].name}</b> ${Math.ceil(h[H.eventT])}` : ''); this.slots(h); this.bosses(h, cam); this.toll(h[H.kills])
    this.html('boons', this.c.boons.map((x, i) => (h[H.boon + i] ? `<span>${boonIcon(i)}</span>` : '')).join('')); this.text('reg', this.c.regions[h[H.region]].name)
    if (frame % 8 === 0) this.minimap(h, cam)
  }
  toll(k) { let i = -1; while (TOLL[i + 1] && k >= TOLL[i + 1][0]) i++; if (i > this.tolled) { const q = this.q.toll; q.textContent = `${full(TOLL[i][0])}. ${TOLL[i][1]}.`; q.getAnimations().forEach((a) => a.cancel()); q.animate([{ opacity: 0, transform: this.still ? 'none' : 'scale(1.5)' }, { opacity: 1, transform: 'none', offset: .06 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: 3600, fill: 'forwards' }) } this.tolled = i }
  held(h) { const o = {}; for (let i = 0; i < 6; i++) { const a = h[H.slot + i * 6]; if (a >= 0) o[a] = h[H.slot + i * 6 + 1] } return o }
  slots(h) {
    const own = this.held(h), ready = new Set(); for (const [a, b] of this.c.fusions) if (own[a] >= fusionNeed(a) && own[b] >= fusionNeed(a)) ready.add(a).add(b)
    this.q.slots.forEach((el, i) => {
      const o = H.slot + i * 6, a = h[o], lv = h[o + 1], sig = a < 0 ? '' : `${a}:${lv}:${ready.has(a)}`; if (sig === this.sig[i]) return; const was = this.sig[i].split(':')[0]; this.sig[i] = sig
      if (a < 0) { el.className = 'slot'; el.innerHTML = ''; return } el.className = `slot held${a >= 50 ? ' last' : a >= 32 ? ' fused' : ''}${ready.has(a) ? ' ready' : ''}`; el.dataset.id = a
      el.innerHTML = `${sigil(a, this.c.abilities[a])}<i></i><b>${lv}</b>`; if (this.last.time) this.bump(el, was === String(a) ? 1.2 : 1.5, 340)
    })
  }
  cooldowns(h) { this.q.slots.forEach((el, i) => { const o = H.slot + i * 6; if (h[o] < 0 || !el.children[1]) return; const cd = STEADY.has(this.c.abilities[h[o]].beh) ? 0 : h[o + 2], v = cd.toFixed(2); if (el.v !== v) { el.v = v; el.children[1].style.transform = `scaleY(${v})` } if (cd > this.cd[i] + .5 && !this.still) el.firstChild.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 160 }); this.cd[i] = cd }) }
  bosses(h, cam) {
    const ids = [0, 1, 2].map((i) => h[H.boss + i * 6]).filter((b) => b >= 0), C = this.c.creatures
    if (this.html('bosses', ids.map((b) => `<div class="boss" style="--b:${CREST[b - 26][0]}">${crest(b - 26)}<div><p><b>${C[b].name}</b><span><i>➤</i><em></em></span></p><div class="bar"><u></u><i></i></div></div></div>`).join(''))) { this.bossLag = [1, 1, 1]; this.q.bosses.classList.toggle('many', ids.length > 1) }
    let n = 0; for (let i = 0; i < 3; i++) { const o = H.boss + i * 6; if (h[o] < 0) continue; const el = this.q.bosses.children[n], p = clamp(h[o + 1] / h[o + 2]); if (!el) continue; const l = this.bossLag[n] = Math.max(p, this.bossLag[n] - .012), dx = h[o + 3] - h[H.x], dz = h[o + 4] - h[H.z]; n++; $('.bar i', el).style.transform = `scaleX(${p.toFixed(3)})`; $('.bar u', el).style.transform = `scaleX(${l.toFixed(3)})`; $('span i', el).style.transform = `rotate(${(this.bearing(dx, dz, cam) * 57.3 - 90).toFixed(0)}deg)`; $('em', el).textContent = `${Math.round(Math.hypot(dx, dz))} m` }
  }
  /** 0 is ahead of the lens, clockwise. */
  bearing(dx, dz, cam) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); return Math.atan2(dx * c - dz * s, -dx * s - dz * c) }
  /** The simulation says that you were hit, not by whom. The nearest one is the likely one. */
  wounded(h, cam) {
    if (!h[H.alive]) return; const r = this.g.sim.radar(700), x = h[H.x], z = h[H.z]; let best = 81, to = null; for (let i = 0; i < r.length; i += 3) { if (r[i + 2] >= 10) continue; const dx = r[i] - x, dz = r[i + 1] - z, d = dx * dx + dz * dz; if (d < best) { best = d; to = [dx, dz] } }
    if (!to) for (let i = 0; i < 3; i++) { const o = H.boss + i * 6; if (h[o] >= 0) to = [h[o + 3] - x, h[o + 4] - z] }
    if (!this.still) this.q.coffin.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 150 }); if (!to) return
    const el = this.gash[this.gashAt = (this.gashAt + 1) % 3]; el.style.transform = `rotate(${(this.bearing(...to, cam) * 57.3).toFixed(0)}deg) translateY(calc(-1 * min(33vh, 40vw)))`; el.getAnimations().forEach((a) => a.cancel()); el.animate([{ opacity: .95 }, { opacity: .7, offset: .3 }, { opacity: 0 }], { duration: 620 })
  }
  minimap(h, cam) {
    const x = this.x, R = 110, px = h[H.x], pz = h[H.z]; x.setTransform(360 / 220, 0, 0, 360 / 220, 0, 0); x.save(); x.clearRect(0, 0, 220, 220); x.beginPath(); x.arc(R, R, 108, 0, 7); x.clip(); x.fillStyle = '#141011'; x.fillRect(0, 0, 220, 220); x.translate(R, R); x.rotate(cam.yaw); x.scale(1.15, 1.15)
    if (this.g.map) { const k = 1 / 8, v = 100; x.globalAlpha = .62; x.drawImage(this.g.map, (px + 2048 - v) * k, (pz + 2048 - v) * k, v * 2 * k, v * 2 * k, -v, -v, v * 2, v * 2); x.globalAlpha = 1 }
    const r = this.g.sim.radar(700), dots = [[], [], []]; for (let i = 0; i < r.length; i += 3) { const dx = r[i] - px, dz = r[i + 1] - pz, k = r[i + 2]; if (k < 10) dots[k].push(dx, dz); else { const d = Math.hypot(dx, dz); if (d > 92) { x.fillStyle = '#ff5b4588'; const f = 88 / d, z = Math.min(6, 1.5 + Math.sqrt(k - 10) * .07); x.fillRect(dx * f - z / 2, dz * f - z / 2, z, z) } } }
    dots.forEach((a, k) => { if (!a.length) return; const z = k ? 3.6 : 2; x.fillStyle = ['#ff6a50', '#ffce5c', '#d3a0ff'][k]; x.beginPath(); for (let i = 0; i < a.length; i += 2) x.rect(a[i] - z / 2, a[i + 1] - z / 2, z, z); x.fill() })
    for (const p of this.g.places) { const d = Math.hypot(p.x - px, p.z - pz); if (d > 170 || p.used || !PLACE[p.kind].pin) continue; const f = d > 84 ? 84 / d : 1; x.save(); x.translate((p.x - px) * f, (p.z - pz) * f); x.rotate(-cam.yaw); x.scale(.56, .56); x.translate(-12, -12); x.strokeStyle = '#0d0a0b'; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke(PATH[p.kind]); x.fillStyle = PLACE[p.kind].color; x.fill(PATH[p.kind], 'evenodd'); x.restore() }
    for (let i = 0; i < 3; i++) { const o = H.boss + i * 6; if (h[o] < 0) continue; const dx = h[o + 3] - px, dz = h[o + 4] - pz, d = Math.hypot(dx, dz), f = d > 82 ? 82 / d : 1; x.fillStyle = '#e02a24'; x.strokeStyle = '#fff3dc'; x.lineWidth = 1.6; x.beginPath(); x.arc(dx * f, dz * f, 7, 0, 7); x.fill(); x.stroke() }
    { const a = -cam.yaw; x.save(); x.translate(0, -86); x.rotate(a); x.font = '700 15px "Grenze Gotisch"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#0d0a0b'; x.lineWidth = 4; x.strokeText('N', 0, 0); x.fillStyle = '#f0e6cf'; x.fillText('N', 0, 0); x.restore() }
    x.rotate(-h[H.yaw]); x.fillStyle = '#fff'; x.strokeStyle = '#0d0a0b'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 8); x.lineTo(5.5, -6); x.lineTo(0, -3); x.lineTo(-5.5, -6); x.closePath(); x.stroke(); x.fill(); x.restore()
  }
}

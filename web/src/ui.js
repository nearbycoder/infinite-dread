// Every screen and the HUD. Plain DOM over the canvas; words and numbers come from the simulation's catalog.
import { H, DO, MODE } from './sim.js'
import { sigil, statIcon, boonIcon, SCHOOLS, RARITY } from './sigils.js'
import { fmt } from './gpu.js'
import { CAMS } from './camera.js'
import { exportText, importText, store } from './save.js'
import { BINDS } from './input.js'
import { FEATS, REFUGE, PLACE, EVENT, MODES, refugeCost } from './meta.js'
const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const big = (v) => (v < 1e4 ? Math.round(v).toLocaleString('en') : fmt(v)), PCT = new Set([0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14, 19, 20, 21])
export const statText = (id, v) => (v < 0 ? '−' : '+') + (PCT.has(id) ? Math.round(Math.abs(v) * 100) + '%' : +Math.abs(v).toFixed(1))
export class UI {
  constructor(game) {
    this.g = game; this.c = game.cat; this.scr = $('#screen'); this.hudEl = $('#hud'); this.sel = 0; this.stack = []
    this.hudEl.innerHTML = `<div class="xp"><i></i></div><div class="lvl"><b>1</b></div>
      <div class="top"><div class="time">0:00</div><div class="tally"><b class="kills">0</b> slain<span class="rate"></span></div><div class="ev"></div><div class="bosses"></div></div>
      <div class="purse"><div><i class="coin"></i><b class="gold">0</b></div><div><i class="ember"></i><b class="emb">0</b></div><div class="boons"></div></div>
      <div class="mini"><canvas width="220" height="220"></canvas><p></p></div>
      <div class="foot"><div class="slots"></div><div class="life"><i></i><u></u><span></span></div><div class="dash"><i></i></div></div><div class="hint"></div>`
    this.mini = $('.mini canvas', this.hudEl).getContext('2d'); this.last = {}
    this.scr.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) { this.g.audio.ui(1); this.act(b.dataset.do, b.dataset.v, b) } })
    this.scr.addEventListener('mouseover', (e) => { const b = e.target.closest('.card[data-do]'); if (b) this.focus([...this.scr.querySelectorAll('.card[data-do]')].indexOf(b)) })
    this.scr.addEventListener('input', (e) => { const i = e.target; if (i.dataset.set) this.g.setting(i.dataset.set, i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value); if (i.dataset.pop) { this.g.population(+i.value); const o = $('#popn'); if (o) o.textContent = big(this.g.popFrom(+i.value)) } })
  }
  show(name, html, cls = '') { this.name = name; this.scr.className = `on ${name} ${cls}`; this.scr.innerHTML = html; this.sel = 0; this.hudEl.classList.toggle('dim', !['offer', ''].includes(name)); const f = this.scr.querySelector('[autofocus]'); f?.focus({ preventScroll: true }) }
  hide() { this.name = ''; this.scr.className = ''; this.scr.innerHTML = ''; this.hudEl.classList.remove('dim') }
  setHud(on) { this.hudEl.classList.toggle('on', on) }
  text(k, el, v) { if (this.last[k] !== v) { this.last[k] = v; el.textContent = v } }
  html(k, el, v) { if (this.last[k] !== v) { this.last[k] = v; el.innerHTML = v } }

  // ---- HUD
  hud(h, frame, cam, dt = 1 / 60) {
    const E = this.hudEl, q = (s) => (this['q' + s] ??= $(s, E)), w = (s, p) => { q(s).style.transform = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(4)})` }
    w('.xp i', h[H.xp] / h[H.need]); w('.life i', h[H.hp] / h[H.maxHp]); this.lag = Math.max(h[H.hp] / h[H.maxHp], (this.lag ?? 1) - .36 * dt); w('.life u', this.lag); w('.dash i', 1 - h[H.dashCd] / 2)
    if (frame % 4) return
    this.text('lvl', q('.lvl b'), h[H.level]); this.text('time', q('.time'), clock(h[H.time])); this.text('kills', q('.kills'), big(h[H.kills])); this.text('rate', q('.rate'), h[H.killRate] > 20 ? ` · ${big(h[H.killRate])}/s` : ''); this.text('gold', q('.gold'), big(h[H.gold])); this.text('emb', q('.emb'), big(h[H.embers])); this.text('hp', q('.life span'), `${Math.ceil(h[H.hp])} / ${Math.round(h[H.maxHp])}`)
    this.text('ev', q('.ev'), h[H.event] ? `${EVENT[h[H.event]].name} ${Math.ceil(h[H.eventT])}s` : ''); E.classList.toggle('low', h[H.hp] < h[H.maxHp] * .3)
    let s = ''; for (let i = 0; i < 6; i++) { const o = H.slot + i * 6, ab = h[o]; s += ab < 0 ? '<div class="slot empty"></div>' : `<div class="slot${ab >= 50 ? ' myth' : ab >= 32 ? ' fused' : ''}">${sigil(ab, this.c.abilities[ab])}<b>${h[o + 1]}</b></div>` } this.html('slots', q('.slots'), s)
    let b = ''; for (let i = 0; i < 3; i++) { const o = H.boss + i * 6; if (h[o] >= 0) b += `<div class="boss" data-i="${i}"><span>${this.c.creatures[h[o]].name}</span><div><i></i></div></div>` } this.html('bosses', q('.bosses'), b); for (const el of q('.bosses').children) { const o = H.boss + el.dataset.i * 6; $('i', el).style.transform = `scaleX(${h[o + 1] / h[o + 2]})` }
    this.html('boons', q('.boons'), this.c.boons.map((x, i) => (h[H.boon + i] ? `<span title="${esc(x.name)}: ${esc(x.line)}">${boonIcon(i)}</span>` : '')).join(''))
    this.text('reg', $('.mini p', E), this.c.regions[h[H.region]].name)
    if (frame % 8 === 0) this.minimap(h, cam)
  }
  minimap(h, cam) {
    const x = this.mini, R = 110, S = 1.15, px = h[H.x], pz = h[H.z]; x.save(); x.clearRect(0, 0, 220, 220); x.beginPath(); x.arc(R, R, 106, 0, 7); x.clip(); x.fillStyle = '#0b090c'; x.fillRect(0, 0, 220, 220); x.translate(R, R); x.rotate(cam.yaw); x.scale(S, S)
    if (this.g.map) { const k = 1 / 8, v = 100; x.globalAlpha = .75; x.imageSmoothingEnabled = true; x.drawImage(this.g.map, (px + 2048 - v) * k, (pz + 2048 - v) * k, v * 2 * k, v * 2 * k, -v, -v, v * 2, v * 2); x.globalAlpha = 1 }
    const r = this.g.sim.radar(700); x.fillStyle = '#ff5b45'; for (let i = 0; i < r.length; i += 3) { const dx = r[i] - px, dz = r[i + 1] - pz, k = r[i + 2]; if (k >= 10) { const d = Math.hypot(dx, dz); if (d > 92) { x.fillStyle = '#ff5b4566'; const f = 88 / d, z = Math.min(6, 1.5 + Math.sqrt(k - 10) * .07); x.fillRect(dx * f - z / 2, dz * f - z / 2, z, z); x.fillStyle = '#ff5b45' } } else { if (k) x.fillStyle = k > 1 ? '#c98bff' : '#ffce5c'; x.fillRect(dx - .9, dz - .9, k ? 3.4 : 1.8, k ? 3.4 : 1.8); if (k) x.fillStyle = '#ff5b45' } }
    for (const p of this.g.places) { const d = Math.hypot(p.x - px, p.z - pz); if (d > 170 || p.used || !PLACE[p.kind].pin) continue; const f = d > 86 ? 86 / d : 1; x.save(); x.translate((p.x - px) * f, (p.z - pz) * f); x.rotate(-cam.yaw); x.fillStyle = PLACE[p.kind].color; x.beginPath(); x.moveTo(0, -5); x.lineTo(4, 0); x.lineTo(0, 5); x.lineTo(-4, 0); x.fill(); x.restore() }
    for (let i = 0; i < 3; i++) { const o = H.boss + i * 6; if (h[o] < 0) continue; const dx = h[o + 3] - px, dz = h[o + 4] - pz, d = Math.hypot(dx, dz), f = d > 84 ? 84 / d : 1; x.fillStyle = '#ff2a1a'; x.beginPath(); x.arc(dx * f, dz * f, 7, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.stroke() }
    x.rotate(-h[H.yaw]); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 7); x.lineTo(4.5, -5); x.lineTo(0, -2.5); x.lineTo(-4.5, -5); x.fill(); x.restore()
  }
  hint(t = '') { this.html('hint', $('.hint', this.hudEl), t) }
  banner(over, title, line = '', tone = '') { const b = $('#banner'), q = document.createElement('div'); q.className = 'ban ' + tone; q.innerHTML = `<small>${esc(over)}</small><h2>${esc(title)}</h2>${line ? `<p>${esc(line)}</p>` : ''}`; b.replaceChildren(q); clearTimeout(this.bt); this.bt = setTimeout(() => q.remove(), 4300) }
  toast(icon, title, line = '') { const t = $('#toasts'), q = document.createElement('div'); q.innerHTML = `${icon}<span><b>${esc(title)}</b>${line ? `<small>${esc(line)}</small>` : ''}</span>`; t.append(q); while (t.children.length > 5) t.firstChild.remove(); setTimeout(() => q.classList.add('out'), 3400); setTimeout(() => q.remove(), 3900) }

  // ---- offers
  offerView(o, h) {
    const C = this.c, lv = (id) => { for (let i = 0; i < 6; i++) if (h[H.slot + i * 6] === id) return h[H.slot + i * 6 + 1]; return 0 }, held = (id) => lv(id) > 0
    if (o.kind === 1 || o.kind === 2) {
      const a = C.abilities[o.id], f = C.fusions.find((x) => (x[0] === o.id || x[1] === o.id) && (held(x[0] === o.id ? x[1] : x[0]))), other = f && (f[0] === o.id ? f[1] : f[0]), known = f && this.g.save.fusions.includes(f[2])
      return { icon: sigil(o.id, a), name: a.name, tag: o.kind === 1 ? `New · ${SCHOOLS[a.school][0]}` : `Level ${lv(o.id)} → ${lv(o.id) + o.amount}`, line: a.line, extra: f ? `<em class="fuse">With ${esc(C.abilities[other].name)}: ${known ? esc(C.abilities[f[2]].name) : 'something new'}${lv(other) >= (f[0] >= 32 ? 3 : 5) ? '' : ` at level ${f[0] >= 32 ? 3 : 5}`}</em>` : '' }
    }
    if (o.kind === 3) return { icon: statIcon(o.id, RARITY[o.rarity][1]), name: C.stats[o.id].name, tag: RARITY[o.rarity][0], line: `${statText(o.id, o.amount)} ${C.stats[o.id].line}`, plain: true }
    if (o.kind === 4) return { icon: boonIcon(o.id), name: C.boons[o.id].name, tag: 'Boon', line: C.boons[o.id].line }
    if (o.kind === 5) { const f = C.fusions[o.id], a = C.abilities[f[2]], known = this.g.save.fusions.includes(f[2]); return { icon: sigil(f[2], a), name: known ? a.name : '? ? ?', tag: f[2] >= 50 ? 'Final fusion' : 'Fusion', line: known ? a.line : 'You have never made this before.', extra: `<em class="fuse">${esc(C.abilities[f[0]].name)} + ${esc(C.abilities[f[1]].name)}. Frees a slot.</em>`, cls: 'fusion' } }
    return { icon: statIcon(21), name: 'A purse', tag: 'Gold', line: `${o.amount} gold` }
  }
  offers(h) {
    const L = [], n = h[H.offers]; for (let i = 0; i < n; i++) { const o = H.offer + i * 5; L.push({ kind: h[o], id: h[o + 1], rarity: h[o + 2], amount: h[o + 3], price: h[o + 4] }) }
    const kind = h[H.offerKind], head = [`Level ${h[H.level]}`, 'Chest', 'The merchant', 'The shrine answers'][kind], sub = ['Choose one', 'Choose one', `You have ${Math.floor(h[H.gold])} gold`, 'Boons change the rules'][kind]
    this.show('offer', `<header><small>${sub}</small><h1>${head}</h1></header><div class="cards">${L.map((o, i) => { const v = this.offerView(o, h); return `<button class="card r${o.rarity} ${v.cls ?? ''}" style="--r:${RARITY[o.rarity][1]};--i:${i}" data-do="take" data-v="${i}" ${o.price > h[H.gold] ? 'disabled' : ''}><kbd>${i + 1}</kbd><div class="ico">${v.icon}</div><small>${esc(v.tag)}</small><h3>${esc(v.name)}</h3><p>${esc(v.line)}</p>${v.extra ?? ''}${o.price ? `<strong>${o.price} gold</strong>` : ''}</button>` }).join('')}</div>
      <footer><button data-do="reroll" ${h[H.rerolls] ? '' : 'disabled'}><kbd>R</kbd>Reroll <b>${h[H.rerolls]}</b></button><button data-do="banish" ${h[H.banishes] && L.some((o) => o.kind === 1) ? '' : 'disabled'}><kbd>B</kbd>Banish new ability <b>${h[H.banishes]}</b></button><button data-do="skip"><kbd>X</kbd>${kind === 2 ? 'Leave' : 'Skip'}</button></footer>`); this.list = L; this.openAt = performance.now(); this.focus(0)
  }
  focus(i) { const c = [...this.scr.querySelectorAll('.card[data-do]')]; if (!c.length) return; this.sel = (i + c.length) % c.length; c.forEach((e, k) => e.classList.toggle('sel', k === this.sel)) }

  // ---- screens
  title() {
    const s = this.g.save; this.show('title', `<div class="logo"><h1>Infinite<br>Dread</h1><p>One of you. All of them.</p></div><nav>
      <button autofocus data-do="heroes" class="main">Begin</button><button data-do="refuge">The Refuge <b>${big(s.embers)} embers</b></button><button data-do="codex">Codex</button><button data-do="feats">Feats <b>${s.feats.length} / ${FEATS.length}</b></button><button data-do="settings">Settings</button><a href="../">About the game</a></nav>
      <label class="pop"><span>The horde behind this menu is live</span><input type="range" min="0" max="100" value="${this.g.pop}" data-pop="1" aria-label="Horde size"><b><i id="popn">${big(this.g.popFrom(this.g.pop))}</i> monsters</b></label>`)
  }
  /** Just the horde and a slider, for the frame on the home page. */
  demo() { this.show('demo', `<label class="pop"><span>How many?</span><input type="range" min="0" max="100" value="${this.g.pop}" data-pop="1" aria-label="Horde size"><b><i id="popn">${big(this.g.popFrom(this.g.pop))}</i> monsters</b></label>`) }
  heroes() {
    const s = this.g.save, C = this.c, h = C.heroes[s.hero], own = s.heroes.includes(s.hero), a = C.abilities[h.start], m = this.g.mode
    this.show('heroes', `<header><button data-do="title" class="back">Back</button><h1>Who goes out tonight?</h1></header><div class="pick">${C.heroes.map((q, i) => `<button data-do="hero" data-v="${i}" class="${i === s.hero ? 'on' : ''} ${s.heroes.includes(i) ? '' : 'locked'}">${sigil(q.start, C.abilities[q.start])}<span>${esc(q.name)}<small>${esc(q.title)}</small></span></button>`).join('')}</div>
      <section class="who"><small>${esc(h.title)}</small><h2>${esc(h.name)}</h2><p>${esc(h.line)}</p><dl><dt>Starts with</dt><dd>${sigil(h.start, a)} <b>${esc(a.name)}</b> ${esc(a.line)}</dd><dt>Gift</dt><dd>${h.stats.map(([i, v]) => `${statText(i, v)} ${C.stats[i].line}`).join(', ')}${h.boon < 255 ? `, and ${C.boons[h.boon].name}` : ''}</dd></dl>
      <div class="modes">${MODES.map((q) => `<button data-do="mode" data-v="${q.id}" class="${q.id === m ? 'on' : ''}"><b>${q.name}</b><small>${q.line}</small></button>`).join('')}</div>
      ${own ? '<button class="main" autofocus data-do="play">Start the run</button>' : `<button class="main" data-do="unlock" ${s.embers >= h.price ? '' : 'disabled'}>Recruit for ${h.price} embers</button>`}</section>`)
  }
  refuge() {
    const s = this.g.save, n = s.refuge, cost = refugeCost(n)
    this.show('refuge', `<header><button data-do="title" class="back">Back</button><h1>The Refuge</h1><p>Embers come home with you, however you come home.</p></header><div class="purse2"><i class="ember"></i>${big(s.embers)}</div><ol>${REFUGE.map((q, i) => `<li class="${i < n ? 'done' : i === n ? 'next' : ''}"><b>${q[0]}</b><span>${i <= n ? q[1] : 'Still rubble.'}</span></li>`).join('')}</ol>
      ${n < REFUGE.length ? `<button class="main" data-do="build" ${s.embers >= cost ? '' : 'disabled'}>Rebuild ${REFUGE[n][0].replace(/^The /, 'the ')} for ${cost} embers</button>` : '<p class="full">Every lamp is lit.</p>'}<p class="gain">Each building: +4 health and +2% damage in every run. Every third adds a reroll. You are at +${n * 4} health, +${n * 2}% damage, ${Math.floor(n / 3)} extra rerolls.</p>`)
  }
  codex(tab = 'fusions') {
    const C = this.c, s = this.g.save, T = { fusions: 'Fusions', abilities: 'Abilities', bestiary: 'Bestiary', regions: 'Regions' }; let b = ''
    if (tab === 'fusions') b = C.fusions.map((f) => { const k = s.fusions.includes(f[2]), a = C.abilities[f[2]]; return `<article class="fus ${k ? '' : 'un'}"><div>${sigil(f[0], C.abilities[f[0]])}<i>+</i>${sigil(f[1], C.abilities[f[1]])}<i>=</i>${k ? sigil(f[2], a) : '<span class="q">?</span>'}</div><h3>${k ? esc(a.name) : 'Undiscovered'}</h3><p>${k ? esc(a.line) : `${f[0] >= 32 && !s.fusions.includes(f[0]) ? 'Two fusions' : esc(C.abilities[f[0]].name) + ' and ' + esc(C.abilities[f[1]].name)}, both level ${f[0] >= 32 ? 3 : 5}.`}</p></article>` }).join('')
    if (tab === 'abilities') b = C.abilities.slice(0, 32).map((a, i) => `<article>${sigil(i, a)}<small style="color:${SCHOOLS[a.school][1]}">${SCHOOLS[a.school][0]}</small><h3>${esc(a.name)}</h3><p>${esc(a.line)}</p></article>`).join('')
    if (tab === 'bestiary') b = C.creatures.map((q, i) => { const boss = i >= 26, k = boss ? s.bosses[i] : s.foes[i]; return `<article class="${k ? '' : 'un'} ${boss ? 'col' : ''}"><small>${boss ? 'Colossus' : 'Creature'}${boss && k ? ` · felled ${k}` : ''}</small><h3>${k ? esc(q.name) : 'Not yet met'}</h3><p>${k ? esc(q.line) : boss ? 'Something large. Somewhere.' : 'Go and find it. Or wait.'}</p>${k ? `<small>${q.hp} health · ${q.dmg} damage · ${q.tall} m tall</small>` : ''}</article>` }).join('')
    if (tab === 'regions') b = C.regions.map((q, i) => { const k = s.regions.includes(i); return `<article class="${k ? '' : 'un'}"><small>Danger ${'◆'.repeat(1 + Math.round(q.tier / 1.3))}</small><h3>${k ? esc(q.name) : 'Unvisited'}</h3><p>${k ? esc(q.line) : `${Math.round(Math.hypot(q.x, q.z))} metres from the Refuge.`}</p></article>` }).join('')
    this.show('codex', `<header><button data-do="back" class="back">Back</button><h1>Codex</h1><nav>${Object.entries(T).map(([k, v]) => `<button data-do="codex" data-v="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('')}</nav></header><div class="grid ${tab}">${b}</div>`)
  }
  feats() { const s = this.g.save; this.show('codex', `<header><button data-do="title" class="back">Back</button><h1>Feats</h1></header><div class="grid">${FEATS.map((f) => { const k = s.feats.includes(f.id); return `<article class="${k ? 'got' : 'un'}"><small>${k ? 'Done' : `${f.pay} embers`}</small><h3>${f.name}</h3><p>${f.line}</p></article>` }).join('')}</div>`) }
  settings() {
    const s = this.g.save.settings, r = (k, n, a, b, st) => `<label><span>${n}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${s[k]}" data-set="${k}"></label>`, c = (k, n) => `<label><span>${n}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`
    this.show('settings', `<header><button data-do="back" class="back">Back</button><h1>Settings</h1></header><div class="cols"><section><h3>Picture</h3><label><span>Quality</span><select data-set="quality">${['auto', 'low', 'medium', 'high', 'ultra'].map((q) => `<option ${q === s.quality ? 'selected' : ''}>${q}</option>`).join('')}</select></label>${r('shake', 'Screen shake', 0, 1.5, .1)}${c('numbers', 'Damage numbers')}${c('contrast', 'Plain, high-contrast HUD')}<button data-do="full">Full screen</button></section>
      <section><h3>Sound</h3>${r('master', 'Everything', 0, 1, .05)}${r('music', 'Music', 0, 1, .05)}${r('sfx', 'Effects', 0, 1, .05)}<h3>Camera</h3>${r('sens', 'Look speed', .2, 3, .1)}${c('invert', 'Invert up and down')}</section>
      <section><h3>Keys</h3>${Object.keys(BINDS).map((k) => `<label><span>${{ up: 'Forward', down: 'Back', left: 'Left', right: 'Right', jump: 'Jump, hold to glide', dash: 'Dash', camera: 'Change camera', map: 'Map', build: 'Build', aim: 'Hold to aim' }[k]}</span><button class="bind" data-do="bind" data-v="${k}">${(s.binds[k] ?? BINDS[k]).replace(/^Key|Left$/, '')}</button></label>`).join('')}</section>
      <section><h3>Save</h3><p>Progress lives in this browser. Take it with you as text.</p><textarea id="savetext" rows="3" spellcheck="false" aria-label="Save text"></textarea><div class="row"><button data-do="export">Export</button><button data-do="import">Import</button></div><p id="savemsg" role="status"></p></section></div>`)
  }
  build(h) {
    const C = this.c, rows = []; for (let i = 0; i < 6; i++) { const o = H.slot + i * 6; if (h[o] >= 0) rows.push({ id: h[o], lvl: h[o + 1], dealt: h[o + 3], kills: h[o + 4] }) } const max = Math.max(1, ...rows.map((r) => r.dealt)), tot = h[H.dealt] || 1
    const st = C.stats.map((s, i) => { const v = h[H.stat + i]; return `<li><span>${s.name}</span><b>${PCT.has(i) ? Math.round(v * 100) + '%' : +v.toFixed(1)}</b></li>` }).join('')
    return `<div class="build"><section><h3>Abilities</h3>${rows.sort((a, b) => b.dealt - a.dealt).map((r) => `<div class="ab">${sigil(r.id, C.abilities[r.id])}<span><b>${esc(C.abilities[r.id].name)}</b> level ${r.lvl}<i style="width:${r.dealt / max * 100}%"></i><small>${big(r.dealt)} damage (${Math.round(r.dealt / tot * 100)}%), ${big(r.kills)} kills</small></span></div>`).join('')}</section>
      <section><h3>Boons</h3>${C.boons.map((b, i) => (h[H.boon + i] ? `<div class="ab">${boonIcon(i)}<span><b>${esc(b.name)}</b><small>${esc(b.line)}</small></span></div>` : '')).join('') || '<p>None yet. Shrines give them.</p>'}</section><section><h3>Stats</h3><ul>${st}</ul></section></div>`
  }
  pause(h) { this.show('pause', `<header><h1>Paused</h1><nav><button autofocus data-do="resume" class="main">Resume</button><button data-do="map">Map</button><button data-do="codex">Codex</button><button data-do="settings">Settings</button><button data-do="quit">End the run</button></nav></header>${this.build(h)}`) }
  mapView(h) {
    this.show('map', `<header><button data-do="resume" class="back">Back</button><h1>${esc(this.c.regions[h[H.region]].name)}</h1><p>Lit waystones and the Refuge will carry you. Click one.</p></header><canvas width="1024" height="1024"></canvas>`); const cv = $('canvas', this.scr), x = cv.getContext('2d'), k = 1024 / 4096, X = (v) => (v + 2048) * k
    x.drawImage(this.g.map, 0, 0, 1024, 1024); const pins = this.g.sim.places(); x.textAlign = 'center'
    this.c.regions.forEach((r, i) => { const s = h[H.seen + i]; x.font = `${s ? 700 : 500} 25px "Grenze Gotisch"`; x.fillStyle = s ? '#fff3d6' : '#fff3d680'; x.strokeStyle = '#0b090ccc'; x.lineWidth = 5; x.strokeText(s ? r.name : '?', X(r.x), X(r.z)); x.fillText(s ? r.name : '?', X(r.x), X(r.z)) })
    for (const p of pins) { if (!p.seen || (p.used && p.kind !== 1)) continue; const P = PLACE[p.kind], on = p.kind === 0 || (p.kind === 1 && p.used); x.fillStyle = on ? '#7ff0ff' : P.color; x.strokeStyle = '#0b090c'; x.lineWidth = 2; x.beginPath(); x.arc(X(p.x), X(p.z), on ? 9 : 5, 0, 7); x.fill(); x.stroke() }
    x.save(); x.translate(X(h[H.x]), X(h[H.z])); x.rotate(-h[H.yaw]); x.fillStyle = '#fff'; x.strokeStyle = '#b3202a'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 15); x.lineTo(10, -11); x.lineTo(0, -5); x.lineTo(-10, -11); x.closePath(); x.stroke(); x.fill(); x.restore()
    cv.onclick = (e) => { const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * 4096 - 2048, mz = (e.clientY - r.top) / r.height * 4096 - 2048, p = pins.filter((q) => q.kind === 0 || (q.kind === 1 && q.used)).sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz))[0]; if (p && Math.hypot(p.x - mx, p.z - mz) < 90) this.g.travel(p.id) }
  }
  summary(h, tl, meta) {
    const won = h[H.alive]; this.show('summary', `<header><small>${won ? 'Dawn' : esc(this.c.heroes[this.g.sim.hero].name) + ' fell in ' + esc(this.c.regions[h[H.region]].name)}</small><h1>${won ? 'You are still here' : 'The Dread is patient'}</h1></header><div class="nums">${[[clock(h[H.time]), 'survived'], [big(h[H.kills]), 'slain'], [h[H.level], 'level'], [big(h[H.peak]), 'at once'], [h[H.slain], 'colossi'], [big(h[H.dealt]), 'damage']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>
      <figure><canvas width="1200" height="250"></canvas><figcaption><span><i style="background:#ffb03a"></i>Kills per second</span><span><i style="background:#7ff0ff"></i>Enemies around you</span><span><i style="background:#ff5b45"></i>Health</span></figcaption></figure><p class="pay"><i class="ember"></i>${big(meta.embers)} embers carried home${meta.feats.length ? `. New feats: ${meta.feats.map((f) => f.name).join(', ')}` : ''}${meta.record ? '. A new best.' : ''}</p>
      <nav><button autofocus class="main" data-do="${won ? 'endless' : 'again'}">${won ? 'Stay out' : 'Again'}</button><button data-do="heroes2">Choose someone else</button><button data-do="toTitle">Go home</button></nav>${this.build(h)}`); this.timeline($('figure canvas', this.scr), tl)
  }
  timeline(cv, t) {
    const x = cv.getContext('2d'), n = t.length / 6, W = 1200, HH = 210; if (n < 3) return; const T = t[(n - 1) * 6], rate = [], foes = [], hp = []; for (let i = 1; i < n; i++) { rate.push((t[i * 6 + 1] - t[i * 6 - 5]) / Math.max(.1, t[i * 6] - t[i * 6 - 6])); foes.push(t[i * 6 + 3]); hp.push(t[i * 6 + 5]) }
    const X = (i) => 50 + (W - 110) * i / (rate.length - 1), line = (a, m, c, fill) => { x.beginPath(); a.forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](X(i), 12 + (HH - 24) * (1 - v / m))); x.strokeStyle = c; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke(); if (fill) { x.lineTo(X(a.length - 1), HH - 12); x.lineTo(X(0), HH - 12); x.fillStyle = fill; x.fill() } }
    x.font = '19px Grenze'; x.fillStyle = '#e9dfc899'; x.textAlign = 'center'; const st = T > 900 ? 300 : T > 300 ? 120 : 30; for (let s = st; s < T; s += st) { const q = 50 + (W - 110) * s / T; x.fillRect(q, 8, 1, HH - 20); x.fillText(clock(s), q, HH + 24) }
    const mr = Math.max(1, ...rate), mf = Math.max(1, ...foes); line(rate, mr, '#ffb03a', '#ffb03a22'); line(foes, mf, '#7ff0ff'); line(hp, 1.02, '#ff5b45'); x.textAlign = 'left'; x.fillStyle = '#ffb03a'; x.fillText(big(mr) + '/s', 2, 26); x.textAlign = 'right'; x.fillStyle = '#7ff0ff'; x.fillText(big(mf), W - 4, 26)
  }
  sandbox(h) {
    const C = this.c, opt = (a, o = 0) => a.map((q, i) => `<option value="${i + o}">${esc(q.name)}</option>`).join('')
    this.show('sandbox', `<header><h1>Sandbox</h1><button data-do="resume" class="main">Go</button></header><div class="cols"><section><h3>Give</h3><div class="row"><select id="sb-ab">${opt(C.abilities)}</select><button data-do="sb" data-v="5,sb-ab,1">+1 level</button><button data-do="sb" data-v="5,sb-ab,10">+10</button></div><div class="row"><select id="sb-bo">${opt(C.boons)}</select><button data-do="sb" data-v="6,sb-bo,1">Give</button></div><div class="row"><select id="sb-st">${opt(C.stats)}</select><button data-do="sb" data-v="7,sb-st,1">+1</button></div></section>
      <section><h3>Summon</h3><div class="row"><select id="sb-bs">${C.creatures.slice(26).map((q, i) => `<option value="${i + 26}">${esc(q.name)}</option>`).join('')}</select><button data-do="sb" data-v="8,sb-bs,0">Wake it</button></div><div class="row"><select id="sb-ev">${EVENT.slice(1).map((q, i) => `<option value="${i + 1}">${q.name}</option>`).join('')}</select><button data-do="sb" data-v="9,sb-ev,0">Begin</button></div><label><span>Horde size</span><input type="range" min="0" max="100" value="${this.g.pop}" data-pop="1"><b id="popn">${big(this.g.popFrom(this.g.pop))}</b></label></section></div><p>Press ${(this.g.save.settings.binds.build ?? 'Tab')} to come back here.</p>`)
  }

  // ---- verbs
  act(k, v, b) {
    const g = this.g, s = g.save
    switch (k) {
      case 'title': return this.title(); case 'heroes': return this.heroes(); case 'refuge': return this.refuge(); case 'codex': if (this.name !== 'codex') this.from = this.name; return this.codex(v); case 'feats': return this.feats(); case 'settings': this.from = this.name; return this.settings()
      case 'back': return g.state === 'title' ? this.title() : g.pause(true)
      case 'hero': s.hero = +v; g.audio.ui(); return this.heroes(); case 'mode': g.mode = +v; return this.heroes(); case 'unlock': { const p = this.c.heroes[s.hero].price; if (s.embers >= p) { s.embers -= p; s.heroes.push(s.hero); store(s); g.audio.effects(ONE(23)) } return this.heroes() }
      case 'build': { const c = refugeCost(s.refuge); if (s.embers >= c && s.refuge < REFUGE.length) { s.embers -= c; s.refuge++; store(s); g.audio.effects(ONE(17)) } return this.refuge() }
      case 'play': case 'again': return g.play(); case 'heroes2': g.toTitle(); return this.heroes(); case 'toTitle': return g.toTitle(); case 'endless': return g.resume()
      case 'take': return g.choose(+v); case 'reroll': return g.offerVerb(DO.reroll); case 'skip': return g.offerVerb(DO.skip); case 'banish': { const i = this.list[this.sel]?.kind === 1 ? this.sel : this.list.findIndex((o) => o.kind === 1); return i >= 0 && g.offerVerb(DO.banish, i) }
      case 'resume': return g.resume(); case 'map': return g.openMap(); case 'quit': return g.endRun()
      case 'full': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
      case 'export': { const t = $('#savetext'); t.value = exportText(s); t.select(); navigator.clipboard?.writeText(t.value).then(() => { $('#savemsg').textContent = 'Copied.' }, () => {}); return }
      case 'import': try { Object.assign(s, importText($('#savetext').value)); store(s); $('#savemsg').textContent = 'Loaded.' } catch { $('#savemsg').textContent = 'That text is not an Infinite Dread save.' } return
      case 'bind': b.textContent = 'Press a key'; addEventListener('keydown', (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') { s.settings.binds[v] = e.code; g.input.binds[v] = e.code; store(s) } this.settings() }, { once: true, capture: true }); return
      case 'sb': { const [verb, sel, n] = v.split(','); g.sim.do(+verb, +$('#' + sel).value, +n); return }
    }
  }
}
export const ONE = (i) => { const a = new Uint32Array(24); a[i] = 1; return a }

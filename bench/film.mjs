// Films the real game a frame at a time and lays the frames out on one sheet, so motion can be judged.
//   node bench/film.mjs OUTDIR scene...      `node bench/film.mjs` lists the scenes.
// The page's own loop is stopped and driven at a fixed sixtieth of a second with seeded dice, so the
// same scene gives the same frames on a busy machine. Frames are copied off the canvas inside the page:
// the interface is not in them. HUD=1 also saves a normal screenshot of the last frame.
import { open } from '../tools/browser.mjs'
import fs from 'node:fs'
const [out, ...names] = process.argv.slice(2)

/** Runs in the page. */
function studio() {
  const g = window.game, real = g.R.frame.bind(g.R), DT = 1000 / 60; let T = 1e6, show = false, seed = 1
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  cancelAnimationFrame(g.raf)
  // Undrawn frames still age what the renderer ages.
  g.R.frame = (...a) => { if (show) return real(...a); const dt = a[6]; g.R.arcs = g.R.arcs.filter((q) => (q.t += dt) < q.d[9]); g.R.nums = g.R.nums.filter((q) => (q.t += dt) < 0.9) }
  const F = window.F = { move: [0, 0], look: [0, 0], press: {}, pilot: false, god: true, log: [], ang: 0, n: 0 }
  g.input.read = () => {
    const [wx, wz] = F.move, s = Math.sin(g.cam.yaw), c = Math.cos(g.cam.yaw), p = F.press, look = F.look; F.press = {}; F.look = [0, 0]
    return { x: wx * c - wz * s, y: wx * s + wz * c, jump: !!p.jump, glide: !!F.glide, dash: !!p.dash, aim: false, look, zoom: 0, press: new Set(), pad: { nav: 0 } }
  }
  const pick = () => { // what a sensible player would take
    const h = g.sim.hud(); let b = 0, bs = -1
    for (let k = 0; k < h[17]; k++) { const o = 84 + k * 5, kind = h[o], v = h[o + 4] > h[7] ? -1 : ({ 1: 7, 2: 6, 3: 3, 4: 6, 5: 99, 6: 0 }[kind] ?? 0) + h[o + 2] + (kind === 2 ? h[o + 3] : 0); if (v > bs) { bs = v; b = k } }
    g.sim.do(bs < 0 ? 3 : 0, b); g.h = g.sim.hud().slice(); g.ui.hide(); g.state = 'play'
  }
  const steer = () => {
    const s = g.sim, h = s.hud().slice(); let mx = 0, mz = 0
    if (F.n % 8 === 0) {
      F.ang += .02; const v = s.radar(700); let fx = 0, fz = 0; for (let k = 0; k < v.length; k += 3) if (v[k + 2] < 10) { const dx = h[22] - v[k], dz = h[24] - v[k + 1], d = Math.hypot(dx, dz) + .1; if (d < 6) { fx += dx / d / d / d; fz += dz / d / d / d } }
      const m = Math.hypot(fx, fz); mx = Math.cos(F.ang) * .6 + (m > .05 ? fx / m * 1.3 : 0) - h[22] * .004; mz = Math.sin(F.ang) * .6 + (m > .05 ? fz / m * 1.3 : 0) - h[24] * .004; const l = Math.hypot(mx, mz) || 1; F.move = [mx / l, mz / l]
      const d = s.decals(); let ox = 0, oz = 0; for (let k = 0; k < d.length; k += 8) if (d[k + 3] === 4) { const dx = h[22] - d[k], dz = h[24] - d[k + 1], q = Math.hypot(dx, dz) + .01; if (q < d[k + 2] + 1.5) { ox += dx / q; oz += dz / q } } const q = Math.hypot(ox, oz); if (q > .05) F.move = [ox / q, oz / q]
    }
  }
  F.tick = (draw = false) => {
    if (F.pilot) steer(); if (F.god) g.sim.do(13, 0, 1); show = draw; g.lastT = T; T += DT; g.tick(T); show = false; F.n++
    if (g.state === 'offer' && !F.hold) pick(); const h = g.h; F.log.push([h[5], h[22], h[23], h[24], h[26], h[27], g.cam.last?.eye?.[0] ?? 0, g.cam.last?.eye?.[1] ?? 0, g.cam.last?.eye?.[2] ?? 0, h[28], g.cam.fov])
  }
  /** Run until someone is within `d` metres. */
  F.until = (d, max = 900) => { for (let i = 0; i < max; i++) { F.tick(); const v = g.sim.radar(700); let m = 99; for (let k = 0; k < v.length; k += 3) if (v[k + 2] < 10) m = Math.min(m, Math.hypot(g.h[22] - v[k], g.h[24] - v[k + 1])); if (m < d) return m } }
  F.run = (n) => { for (let i = 0; i < n; i++) F.tick() }
  /** Skip ahead without the frame loop: thousands of steps a second. */
  F.skip = (min) => { const s = g.sim; while (s.hud()[5] < min * 60) { if (s.hud()[17]) pick(); steer(); s.do(13, 0, 1); s.step(1 / 60, ...F.move, 0); if (++F.n % 4 === 0) { g.drainTiles(1); s.scatter(1) } if (F.n % 20 === 0) for (const k of [0, 1, 3]) s.drain(k) } g.h = s.hud().slice(); g.events(); g.cam.at = null; g.drainTiles(256); while (s.scatter(64)); g.slow = 0 }
  F.start = async (mode = 0, hero = 0, sd = 5) => { seed = sd; g.mode = mode; g.save.hero = hero; g.save.heroes = [0, 1, 2, 3, 4, 5, 6, 7]; await g.play(); g.guide = 0; g.state = 'play'; g.ui.hide(); F.n = 0; F.ang = 0; F.log.length = 0; F.move = [0, 0]; F.pilot = false; F.god = true; g.cam.dist = 17; g.cam.at = null }
  F.cam = (yaw, pitch, dist) => { Object.assign(g.cam, { yaw, pitch, dist, want: dist, pitchTo: null }); g.cam.at = null }
  /** Look across the line to the nearest foe, so a blow travels from left to right. */
  F.face = (pitch, dist, turn = .35) => { const v = g.sim.radar(700); let m = 99, x = 1, z = 0; for (let k = 0; k < v.length; k += 3) if (v[k + 2] < 10) { const dx = v[k] - g.h[22], dz = v[k + 1] - g.h[24], d = Math.hypot(dx, dz); if (d < m) { m = d; x = dx; z = dz } } F.cam(Math.atan2(-z, x) + turn, pitch, dist) }
  /** Put the colossus that is climbing out beyond the hero, `turn` round from straight ahead. */
  F.loom = (pitch, dist, turn = .5) => { for (let i = 0; i < 30 && !g.sim.hud()[189]; i++) F.tick(); const h = g.sim.hud(); F.cam(Math.atan2(h[22] - h[190], h[24] - h[191]) + turn, pitch, dist) }
  /** One spell on a quiet field with `ring` foes closing in and no other weapon: how every spell is judged. */
  F.stage = async (id, { lvl = id < 32 ? 5 : 6, min = id < 32 ? .8 : 5, crowd = id < 32 ? 220 : 700, ring = id < 32 ? 9 : 30, near = id < 32 ? 9 : 15, dist = id < 32 ? 15 : 24, pitch = .62, warm = 0 } = {}) => {
    await F.start(5, 0, 5); const s = g.sim; s.do(5, 13, -1); s.do(7, 13, -1); s.do(10, 0, min); s.do(12, 0, crowd); F.move = [.4, .3]; F.run(50); F.move = [0, 0]
    for (let i = 0; i < 1500; i++) { F.tick(); if (i % 5) continue; const v = s.radar(700); let n = 0; for (let k = 0; k < v.length; k += 3) if (v[k + 2] < 10 && Math.hypot(g.h[22] - v[k], g.h[24] - v[k + 1]) < near) n++; if (n >= ring) break }
    const quiet = () => { const h = g.sim.hud(); return !(h[39] || h[36] || h[37]) }
    s.do(5, id, lvl); F.cam(.8, pitch, dist); for (let k = 0; k < 260 && quiet(); k++) F.tick()
    // Things that fall take a moment to land, and things that walk a moment to get going.
    const due = () => { const d = s.decals(); let n = 0; for (let k = 3; k < d.length; k += 8) if (d[k] === 3) n++; return n }
    if (due()) { let n = due(); for (let k = 0; k < 120; k++) { F.tick(); const m = due(); if (m < n) break; n = m } F.run(2) } else F.run(g.sim.hud()[37] ? Math.max(warm, 70) : warm)
  }
  /** Spells `from`..`to`, a few frames after they go off and again a little later, eight to a row. */
  F.board = async (from, to, o = {}) => {
    const cv = g.canvas, W = 512, H = 320, C = 8, n = to - from, sheet = new OffscreenCanvas(C * W, Math.ceil(n * 2 / C) * H), x = sheet.getContext('2d'); x.font = '600 20px sans-serif'
    for (let i = 0; i < n; i++) {
      await F.stage(from + i, { warm: 6, ...o })
      for (let k = 0; k < 2; k++) { F.run(k ? 11 : 0); F.tick(true); const cw = cv.width * .8, ch = cw * H / W, j = i * 2 + k, X = j % C * W, Y = (j / C | 0) * H; x.drawImage(cv, (cv.width - cw) / 2, (cv.height - ch) / 2, cw, ch, X, Y, W, H); x.fillStyle = '#000a'; x.fillRect(X, Y, W, 26); x.fillStyle = '#fff'; x.fillText(`${from + i} ${g.cat.abilities[from + i].name}`, X + 8, Y + 20) }
      await g.R.dev.queue.onSubmittedWorkDone()
    }
    return F.pack(sheet)
  }
  F.pack = async (sheet) => { const b = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/jpeg', quality: .9 })).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
  /** `n` pictures `every` ticks apart; `crop` is the share of the frame kept, centred `at` (x, y in 0..1). */
  F.film = async ({ n = 12, every = 2, cols = 4, w = 640, crop = 1, at = [.5, .5], each = () => {} }) => {
    const cv = g.canvas; F.tick(true); const W = cv.width, H = cv.height, cw = W * crop, ch = H * crop, h = Math.round(w * ch / cw), sheet = new OffscreenCanvas(cols * w, Math.ceil(n / cols) * h), x = sheet.getContext('2d'); x.font = '600 20px sans-serif'
    for (let i = 0; i < n; i++) {
      for (let k = 1; k < every; k++) { each(i, k); F.tick() } each(i, 0); F.tick(true); const X = i % cols * w, Y = (i / cols | 0) * h
      x.drawImage(cv, Math.max(0, Math.min(W - cw, W * at[0] - cw / 2)), Math.max(0, Math.min(H - ch, H * at[1] - ch / 2)), cw, ch, X, Y, w, h); x.fillStyle = '#000a'; x.fillRect(X, Y, 78, 26); x.fillStyle = '#fff'; x.fillText(g.h[5].toFixed(2), X + 8, Y + 20)
      if (i % 4 === 3) await g.R.dev.queue.onSubmittedWorkDone()
    }
    return F.pack(sheet)
  }
}

export const SCENES = {
  minutes: `await F.start();F.pilot=true;return F.film({n:24,every:300,cols:4,w:640})`,
  first: `await F.start();F.pilot=true;F.run(360);return F.film({n:16,every:4,cols:4,w:640,crop:.6})`,
  m5: `await F.start();F.skip(5);F.pilot=true;F.run(90);return F.film({n:12,every:6,cols:3,w:860})`,
  m9: `await F.start();F.skip(9);F.pilot=true;F.run(240);return F.film({n:12,every:6,cols:3,w:860})`,
  m13: `await F.start();F.skip(13);F.pilot=true;F.run(240);return F.film({n:12,every:6,cols:3,w:860})`,
  hit: `await F.start(5,0);const s=game.sim;s.do(12,0,40);F.until(6.5);F.face(.42,9.5);return F.film({n:16,every:2,cols:4,w:640,crop:.62,at:[.62,.56]})`,
  mass: `await F.start(5);const s=game.sim;s.do(10,0,5);s.do(12,0,1500);F.run(420);F.cam(.8,.6,24);s.do(5,53,1);s.do(7,0,4);s.do(5,33,8);return F.film({n:16,every:4,cols:4,w:640})`,
  dash: `await F.start(5);const s=game.sim;s.do(12,0,1);F.run(60);F.cam(.2,.42,9);F.move=[1,.1];F.run(50);F.press.dash=true;return F.film({n:16,every:2,cols:4,w:640,crop:.8})`,
  jump: `await F.start(5);const s=game.sim;s.do(12,0,1);F.run(60);F.cam(.2,.3,8);F.move=[1,.1];F.run(50);F.press.jump=true;return F.film({n:16,every:4,cols:4,w:640,crop:.8})`,
  run: `await F.start(5);const s=game.sim;s.do(12,0,1);F.run(60);F.cam(.2,.3,7);return F.film({n:16,every:4,cols:4,w:640,crop:.8,each:(i)=>{F.move=i<8?[1,0]:i<12?[-1,0]:[0,0]}})`,
  level: `await F.start(5);const s=game.sim;s.do(12,0,60);F.run(240);F.cam(.8,.6,17);F.hold=true;s.do(7,13,60);return F.film({n:16,every:3,cols:4,w:640})`,
  m9c: `await F.start();F.skip(9);F.pilot=true;F.run(260);return F.film({n:4,every:10,cols:2,w:1000,crop:.4,at:[.5,.5]})`,
  shrine: `await F.start(5);const s=game.sim,p=s.places().find((p)=>p.kind===2);s.do(14,Math.round(p.x+2050)*4096+Math.round(p.z+2048));F.run(90);F.cam(.8,.75,15);return F.film({n:8,every:52,cols:4,w:640})`,
  boss: `await F.start(5);const s=game.sim;s.do(10,0,4);s.do(12,0,300);F.run(240);s.do(8,26,1);F.loom(.34,24);return F.film({n:16,every:12,cols:4,w:640})`,
  bossfall: `await F.start(5);const s=game.sim;s.do(10,0,4);s.do(12,0,500);F.run(240);s.do(8,28,1);F.loom(.36,30,.7);F.run(230);s.do(7,13,-1);s.do(5,13,30);s.do(7,0,4e4);return F.film({n:16,every:16,cols:4,w:640})`,
  threats: `await F.start(5);const s=game.sim;s.do(10,0,6);s.do(12,0,500);for(const a of [33,40])s.do(5,a,6);F.run(200);s.do(8,29,1);F.pilot=true;F.run(300);return F.film({n:12,every:14,cols:3,w:860})`,
  // Every spell twice. `night` shows the same at the other end of the day.
  base: `return F.board(0,32)`,
  fused: `return F.board(32,54)`,
  night: `return F.board(0,32,{min:7.4})`,
  ...Object.fromEntries([...Array(54).keys()].map((i) => ['a' + i, `await F.stage(${i});return F.film({n:8,every:4,cols:4,w:640,crop:${i < 32 ? .9 : 1}})`])),
}
if (import.meta.url === 'file://' + process.argv[1]) {
  if (!names.length) { console.log(Object.keys(SCENES).join(' ')); process.exit() }
  fs.mkdirSync(out, { recursive: true }); const t0 = Date.now(), p = await open('/play/', { width: +(process.env.W ?? 1600), height: +(process.env.H ?? 900) })
  try {
    await p.until('window.ready', 45000); await p.eval(`(${studio})()`)
    for (const n of names) {
      const t = Date.now(); try { const b = await p.eval(`(async()=>{${SCENES[n] ?? process.env.JS}})()`); fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(b, 'base64')); if (process.env.HUD) await p.shot(`${out}/${n}-hud.jpg`); if (process.env.LOG) fs.writeFileSync(`${out}/${n}.json`, await p.eval('JSON.stringify(F.log)')); console.log(n, ((Date.now() - t) / 1000).toFixed(1) + 's') } catch (e) { console.log(n, 'FAILED', String(e.message).slice(0, 900)) }
    }
  } catch (e) { console.log(String(e.message).slice(0, 2000)) }
  const l = [...new Set(p.logs.filter((q) => !/404|Autofocus/.test(q)))]; if (l.length) console.log(l.slice(0, 8).join('\n').slice(0, 3000)); await p.close(); console.log('total', ((Date.now() - t0) / 1000).toFixed(1) + 's')
}

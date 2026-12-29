// Walks through every screen of the real game in headless Chrome and saves pictures.
// node tools/tour.mjs outdir [part ...] [WxH ...]   parts: menus, play, late. With no size it uses all five we care about. Run the parts side by side to save time.
import { open } from './browser.mjs'
import fs from 'node:fs'
const arg = process.argv.slice(2), sizes = arg.filter((a) => /^\d+x\d+$/.test(a)), PARTS = ['menus', 'play', 'late'], parts = arg.filter((a) => PARTS.includes(a)), out = arg.find((a) => !sizes.includes(a) && !parts.includes(a)) ?? '.work/tour', only = process.env.ONLY?.split(',')
const SIZES = (sizes.length ? sizes : ['1600x900', '1280x720', '2560x1440', '844x390', '390x844']).map((s) => s.split('x').map(Number)), wait = (ms) => new Promise((r) => setTimeout(r, ms)); fs.mkdirSync(out, { recursive: true }); let bad = 0
for (const part of parts.length ? parts : PARTS) {
  const [w0, h0] = SIZES[0], p = await open('/play/', { width: w0, height: h0 }), ev = (s) => p.eval(s), tap = async (k) => { await p.key(k); await p.key(k, false) }, click = (s) => ev(`(()=>{const b=document.querySelector(${JSON.stringify(s)});if(!b)throw Error('missing '+${JSON.stringify(s)});b.click()})()`)
  const size = async ([w, h]) => { const m = Math.min(w, h) < 500; await p.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: m ? 2 : 1, mobile: false }); await ev(`document.body.classList.toggle('touch',${m});document.body.classList.toggle('fingers',${m})`) }
  /** One screen at every size. `again` redraws it, because a few layouts are chosen when the screen opens. */
  const shot = async (name, f, again, pause = 260) => { if (only && !only.includes(name)) { if (f) await f(); return } try { await f?.(); for (const s of SIZES) { await size(s); if (again) await ev(again); await wait(pause); await p.shot(`${out}/${name}-${s.join('x')}.jpg`) } await size(SIZES[0]) } catch (e) { bad++; console.log('FAIL', part, name, String(e.message).slice(0, 300)) } }
  const play = async (mode = 0) => { await ev(`game.mode=${mode};game.play()`); await p.until('game.state==="play"||game.state==="pause"', 20000); await ev('game.sim.do(13,0,99999)') }
  /** Live through some seconds at once, taking whatever is offered. */
  const skip = (sec) => ev(`(()=>{const g=game,s=g.sim;g.ui.hide();g.state='play';for(let i=0;i<${sec}*30;i++){const h=s.hud();if(h[17])s.do(0,i%h[17]);const a=i*.004;s.step(1/30,Math.cos(a),Math.sin(a),0,0,1);if(i%15===0){for(const k of [0,1,3])s.drain(k);g.h=s.hud().slice();g.events()}}g.R.nums=[];g.R.arcs=[];while(s.hud()[17])s.do(3);g.h=s.hud().slice()})()`)
  /** Walk until the next level comes with a choice. */
  const level = async () => { await ev(`(()=>{const g=game,s=g.sim;g.ui.hide();for(let i=0;i<5400&&!s.hud()[17];i++){s.step(1/30,Math.cos(i*.004),Math.sin(i*.004),0,0,1);if(i%15===0)for(const k of [0,1,3])s.drain(k)}g.h=s.hud().slice();g.state='play'})()`); await p.until('game.state==="offer"', 9000) }
  /** Nothing is offered while a picture of the fight is taken. */
  const quiet = (on) => ev(on ? 'game.offer=()=>{while(game.sim.hud()[17])game.sim.do(3)};0' : 'delete game.offer')
  const clear = () => ev('(()=>{for(let i=0;i<40&&game.state==="offer";i++){game.ui.openAt=0;game.offerVerb(3)}})()')
  try {
    await p.until('window.ready', 40000)
    if (part === 'menus') {
      await shot('title', () => wait(900), null, 500)
      await ev('Object.assign(game.save,{embers:640,refuge:5,heroes:[0,1,2,3],fusions:[32,33,36,40,41,50],feats:["first","hour","kills"],regions:[0,1,2,5]});game.save.foes={0:1,1:1,2:1,3:1,4:1,6:1,9:1,12:1};game.save.bosses={26:2,28:1};game.save.best={m0:{kills:18422,time:742}};true')
      await shot('heroes', null, 'game.ui.heroes()', 900); await shot('locked', () => ev('game.save.hero=6'), 'game.ui.heroes()', 900); await ev('game.save.hero=0')
      await shot('refuge', null, 'game.ui.refuge()'); for (const t of ['fusions', 'abilities', 'regions']) await shot('codex-' + t, null, `game.ui.codex("${t}")`); await shot('bestiary', () => ev('game.ui.look.bestiary=9'), 'game.ui.codex("bestiary")', 900); await shot('colossus', () => ev('game.ui.look.bestiary=28'), 'game.ui.codex("bestiary")', 900)
      await shot('feats', null, 'game.ui.feats()'); await shot('settings', null, 'game.ui.settings()')
    }
    if (part === 'play') {
      await play(); await shot('start', null, null, 500); await p.key('KeyW'); await wait(1600); await p.key('KeyW', false); await shot('walking')
      await ev('game.sim.do(5,0,3);game.sim.do(5,1,2);game.sim.do(5,7,4);game.sim.do(5,12,1);game.sim.do(6,2,1);game.sim.do(6,5,1);true'); await skip(3); await level(); await shot('offer')
      await ev('game.ui.openAt=0'); await tap('Digit1'); await wait(500); await clear(); await ev('game.sim.do(5,0,8);game.sim.do(5,1,8);true'); await ev('game.sim.do(5,13,6);game.sim.do(5,14,5)'); await quiet(1); await wait(300); await quiet(0); await level(); await shot('offer-fusion'); await clear()
      await p.until('game.state==="play"', 6000); await tap('Escape'); await p.until('game.state==="pause"', 6000); await shot('pause', null, 'game.ui.pause(game.h)'); await ev('game.h[162]=game.h[163]=game.h[164]=game.h[167]=1'); await shot('map', null, 'game.ui.mapView(game.h)'); await ev('game.resume()')
    }
    if (part === 'late') {
      await play(); await quiet(1); await ev('(()=>{const s=game.sim;for(const [a,l] of [[34,5],[46,5],[36,4]])s.do(5,a,l);for(const b of [1,4,6])s.do(6,b,1)})()'); await skip(110); await ev('game.sim.do(8,26)'); await skip(4); await shot('boss', null, null, 400); await skip(60); await ev('game.sim.do(8,29)'); await skip(50); await wait(200)
      await shot('low', () => ev('(()=>{const t=game.ui.hud;game.ui.hud=function(h,...a){h=h.slice();if(window.faint)h[0]=h[1]*.14;t.call(this,h,...a)};window.faint=1})()'), null, 700)
      await ev('window.faint=0;game.h[21]=0;game.finish(false)'); await shot('summary'); await quiet(0); await ev('game.mode=5'); await play(5); await shot('sandbox', null, 'game.ui.sandbox(game.h)')
    }
    const logs = [...new Set(p.logs)].filter((l) => !/Autofocus/.test(l)); if (logs.length) console.log(part, logs.slice(0, 12).join('\n').slice(0, 2500))
  } catch (e) { bad++; console.log('FAIL', part, String(e.message).slice(0, 400), [...new Set(p.logs)].slice(0, 6).join('\n').slice(0, 1500)) } finally { await p.close() }
}
process.exit(bad ? 1 : 0)

// What one frame of a big crowd costs the GPU at each quality. node tools/still.mjs [alive] [rounds]
// Holds one crowd still and draws the same frame over and over, two seconds a quality, in turns, so that whatever else the
// machine is doing hits them all alike. On a busy machine the shortest time says most about the game.
import { open } from './browser.mjs'
import os from 'node:os'
const [alive = 20000, rounds = 5] = process.argv.slice(2).map(Number)
const p = await open('/play/', { width: 1920, height: 1080 }); await p.until('window.ready', 30000)
const r = await p.eval(`(async()=>{const g=game;g.mode=5;await g.play();g.ui.hide();g.resume();const s=g.sim,R=g.R;s.do(10,0,11);for(const [a,l] of [[33,6],[37,6],[40,6],[46,6]])s.do(5,a,l);g.cam.pitch=.34;g.cam.want=30
  s.do(12,0,${alive});s.do(7,0,-s.hud()[122]+.0001);for(let i=0;i<2400&&s.hud()[9]<${alive}*.98;i++){s.do(13,0,1);s.step(1/60,0,0,0);for(const k of [0,1,3])s.drain(k);if(s.hud()[17])s.do(3)}
  const draw=R.frame.bind(R),out={};let args,seen;R.frame=(...a)=>{args=a;draw(...a)};for(let i=0;i<40;i++)await new Promise(requestAnimationFrame);R.frame=()=>{}
  for(let k=0;k<${rounds};k++)for(const level of ['low','medium','high','ultra']){g.setting('quality',level);const m=(out[level]??={ms:{}}).ms
    for(let i=0;i<40;i++){draw(...args);await R.dev.queue.onSubmittedWorkDone()}
    await new Promise(q=>setTimeout(q,30));seen=R.gpuMs;const end=performance.now()+2000
    while(performance.now()<end){R.fc=19;draw(...args);await R.dev.queue.onSubmittedWorkDone();await new Promise(q=>setTimeout(q,1));if(R.gpuMs!==seen){seen=R.gpuMs;for(const[a,v]of Object.entries(seen))(m[a]??=[]).push(v)}}
    out[level].tris=R.stats.tris;out[level].inst=R.stats.instances;out[level].size=R.w+'x'+R.h}
  delete R.frame;return{alive:s.hud()[9],out}})()`)
const q = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)].toFixed(2)
console.log(`${os.cpus()[0].model}, load ${os.loadavg()[0].toFixed(0)}, ${r.alive} alive. Shortest / quickest tenth / median, ms`)
for (const [level, o] of Object.entries(r.out)) console.log(`${level.padEnd(7)} ${o.size} x${o.ms.total.length} | ${['total', 'main', 'shadow', 'air'].map((k) => `${k} ${[0, .1, .5].map((f) => q(o.ms[k], f)).join(' / ')}`).join(' | ')} | ${(o.tris / 1e6).toFixed(1)} M triangles, ${o.inst} drawn`)
const said = p.logs.filter((l) => !/Autofocus/.test(l)); if (said.length) console.log([...new Set(said)].slice(0, 5).join('\n')); await p.close()

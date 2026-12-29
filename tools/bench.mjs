// Frame cost against horde size in the real renderer. node tools/bench.mjs [quality] [sizes]
// Vsync is off, so frame time is the real interval between frames, not a multiple of the display's.
import { open } from './browser.mjs'
import fs from "node:fs"
import os from 'node:os'
const [q = 'high', sizes = '1000,5000,10000,20000', w = 1920, h = 1080] = process.argv.slice(2)
console.log(`${os.cpus()[0].model}, load ${os.loadavg()[0].toFixed(1)}, ${w}x${h}, ${q}`)
const p = await open('/play/', { width: +w, height: +h }); await p.until('window.ready', 30000)
await p.eval(`(async()=>{game.mode=5;await game.play();game.ui.hide();game.resume();game.setting('quality','${q}');game.sim.do(10,0,11);for(const [a,l] of [[33,6],[37,6],[40,6],[46,6]])game.sim.do(5,a,l);game.cam.pitch=.34;game.cam.want=30})()`)
const rows = []
for (const n of sizes.split(',').map(Number)) {
  // Weak hits: the horde must stay the size being measured.
  const r = await p.eval(`(async()=>{const g=game,s=g.sim;s.do(12,0,${n});s.do(7,0,-s.hud()[122]+.0001);for(let i=0;i<2400&&s.hud()[9]<${n}*.98;i++){s.do(13,0,1);s.step(1/60,0,0,0);for(const k of [0,1,3])s.drain(k);if(s.hud()[17])s.do(3)}
  const T=[],S=[],C=[];let last=performance.now(),t0=last;const step=s.step.bind(s),fr=g.R.frame.bind(g.R);s.step=(...a)=>{const t=performance.now();step(...a);S.push(performance.now()-t)};g.R.frame=(...a)=>{const t=performance.now();fr(...a);C.push(performance.now()-t)};
  const G=[];await new Promise(ok=>{const f=(t)=>{const now=performance.now();T.push(now-last);last=now;s.do(13,0,1);if(g.state==='offer')g.offerVerb(3);G.push(g.R.gpuMs.total);now-t0>6000?ok():requestAnimationFrame(f)};requestAnimationFrame(f)});s.step=step;g.R.frame=fr;
  const q=(a,k)=>a.sort((x,y)=>x-y)[Math.floor(a.length*k)];return{foes:s.hud()[9],crowd:s.hud()[10],n:T.length,f50:q(T,.5),f95:q(T,.95),f99:q(T,.99),late:T.filter(t=>t>20).length/T.length,s50:q(S,.5),s95:q(S,.95),c50:q(C,.5),c95:q(C,.95),g50:q(G,.5),g95:q(G,.95),inst:g.R.stats.instances,tris:g.R.stats.tris,draws:g.R.stats.draws,mem:s.e.memory.buffer.byteLength/1048576}})()`)
  rows.push(r); console.log(`${String(n).padStart(6)} asked, ${r.foes} alive, ${r.inst} drawn | frame p50 ${r.f50.toFixed(2)} p95 ${r.f95.toFixed(2)} p99 ${r.f99.toFixed(2)} | sim ${r.s50.toFixed(2)}/${r.s95.toFixed(2)} | submit ${r.c50.toFixed(2)}/${r.c95.toFixed(2)} | gpu ${r.g50.toFixed(2)}/${r.g95.toFixed(2)} ms | over 20 ms ${(r.late*100).toFixed(1)}% | ${r.draws} draws ${(r.tris / 1e6).toFixed(2)}M tris | wasm ${r.mem.toFixed(0)} MB`)
}
if (process.argv[6]) fs.writeFileSync(process.argv[6], JSON.stringify(rows, null, 1)); console.log([...new Set(p.logs)].filter((l) => !/Autofocus/.test(l)).slice(0, 5).join('\n')); await p.close()

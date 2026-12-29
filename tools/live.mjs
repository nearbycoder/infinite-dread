// Plays the real game in headless Chrome with a simple pilot, fast-forwarding between pictures.
// node tools/live.mjs outdir "1,3,6,10" [hero] [seed] : reports frame cost at each stop.
import { open } from './browser.mjs'
import fs from 'node:fs'
const [out, mins = '1,4,8,12', hero = 0, w = 1600, h = 900] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true })
const p = await open('/play/', { width: +w, height: +h }); await p.until('window.ready', 30000)
await p.eval(`(async()=>{game.save.hero=${hero};game.save.heroes=[0,1,2,3,4,5,6,7];await game.play();game.guide=0;
window.pilot=(to)=>{const g=game,s=g.sim;let ang=0,mx=0,mz=0,flee=null;for(let i=0;;i++){let h=s.hud();if(h[5]>=to*60||!h[21])break;let n=0;while(h[17]>0&&n++<9){let b=0,bs=-1;for(let k=0;k<h[17];k++){const o=84+k*5,kind=h[o];let v={1:7,2:6,3:3,4:6,5:99,6:0}[kind]+h[o+2]+(kind==2?h[o+3]:0);if(h[o+4]>h[7])v=-1;if(v>bs){bs=v;b=k}}s.do(bs<0?3:0,b);h=s.hud()}
if(i%8==0){ang+=.02;const v=s.radar(700);let fx=0,fz=0;for(let k=0;k<v.length;k+=3)if(v[k+2]<10){const dx=h[22]-v[k],dz=h[24]-v[k+1],d=Math.hypot(dx,dz)+.1;if(d<6){fx+=dx/d/d/d;fz+=dz/d/d/d}}const m=Math.hypot(fx,fz);mx=Math.cos(ang)*.3+(m>.05?fx/m*1.3:0)-h[22]*.004;mz=Math.sin(ang)*.3+(m>.05?fz/m*1.3:0)-h[24]*.004;const l=Math.max(1,Math.hypot(mx,mz));mx/=l;mz/=l}
if(i%15==0){const d=s.decals();let ox=0,oz=0;flee=null;for(let k=0;k<d.length;k+=8)if(d[k+3]==4){const dx=h[22]-d[k],dz=h[24]-d[k+1],l=Math.hypot(dx,dz)+.01;if(l<d[k+2]+1.5){ox+=dx/l;oz+=dz/l}}const l=Math.hypot(ox,oz);if(l>.05)flee=[ox/l,oz/l]}
if(flee)[mx,mz]=flee;s.do(13,0,1);s.step(1/60,mx,mz,0);if(i%4==0)g.drainTiles(1),s.scatter(1);if(i%20==0){s.drain(0);s.drain(1);s.drain(3);g.h=s.hud().slice();g.events()}}g.ui.hide();g.state='play';g.input.active=true;g.cam.at=null;g.drainTiles(256);return s.hud()[5]}})()`)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (const m of mins.split(',')) {
  await p.eval(`pilot(${m})`); await p.eval(`(async()=>{let n=0,t0=performance.now(),F=[],last=t0,sim=0,cpu=0;const g=game;await new Promise(ok=>{const f=(t)=>{F.push(t-last);last=t;if(g.state==='offer')g.offerVerb(3);g.sim.do(13,0,1);if(performance.now()-t0>3200)ok();else requestAnimationFrame(f)};requestAnimationFrame(f)});F.sort((a,b)=>a-b);window.R=[F.length,F[F.length>>1],F[Math.floor(F.length*.95)]]})()`)
  await p.eval('if(game.state==="offer")game.offerVerb(3)'); await p.eval('document.querySelector("#banner").innerHTML="";game.R.nums.length>90&&(game.R.nums.length=90)'); await wait(250); await p.eval('document.querySelector("#banner").innerHTML=""'); await p.shot(`${out}/m${String(m).padStart(2, '0')}.jpg`)
  const r = await p.eval('({R,h:Array.from(game.h.slice(0,14)),perf:game.perf,gpu:game.R.gpuMs,st:game.R.stats})')
  console.log(`min ${m}: lvl ${r.h[2]} foes ${r.h[9]} marching ${Math.round(r.h[11])} kills ${r.h[6]} | frame p50 ${r.R[1].toFixed(2)} p95 ${r.R[2].toFixed(2)} ms | sim ${r.perf.sim.toFixed(2)} submit ${r.perf.cpu.toFixed(2)} gpu ${r.gpu.total.toFixed(2)} | inst ${r.st.instances} draws ${r.st.draws} tris ${(r.st.tris / 1e6).toFixed(2)}M`)
}
console.log([...new Set(p.logs)].slice(0, 6).join('\n')); await p.close()
